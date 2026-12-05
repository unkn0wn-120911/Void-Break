#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const PIXEL = {
  outline: "#050912",
  shade: "#101a28",
  armor: "#263d52",
  plate: "#3b5870",
  light: "#66869d",
  cyan: "#35e7ff",
  cyanLight: "#b9fbff",
  white: "#ecfdff",
  red: "#ff566b",
  darkRed: "#401321",
  blue: "#378cff",
  gold: "#ffd85c",
  goldLight: "#fff2ba",
};

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, checksum]);
}

function savePNG(file, width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;

  const rows = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const offset = y * (width * 4 + 1);
    rows[offset] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + y * width * 4, width * 4).copy(
      rows,
      offset + 1
    );
  }

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", zlib.deflateSync(rows, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ])
  );
}

class PixelCanvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height * 4);
  }

  rect(x, y, w, h, color) {
    const match = /^#([0-9a-f]{6})$/i.exec(color);
    if (!match) throw new Error("Unsupported sprite color: " + color);
    const value = Number.parseInt(match[1], 16);
    const r = (value >>> 16) & 255;
    const g = (value >>> 8) & 255;
    const b = value & 255;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.width + px) * 4;
        this.pixels[i] = r;
        this.pixels[i + 1] = g;
        this.pixels[i + 2] = b;
        this.pixels[i + 3] = 255;
      }
    }
  }

  polygon(points, color) {
    const minY = Math.max(0, Math.floor(Math.min(...points.map((p) => p[1]))));
    const maxY = Math.min(this.height, Math.ceil(Math.max(...points.map((p) => p[1]))));
    for (let y = minY; y < maxY; y++) {
      const intersections = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          intersections.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i + 1 < intersections.length; i += 2) {
        this.rect(intersections[i], y, intersections[i + 1] - intersections[i], 1, color);
      }
    }
  }

  write(file) {
    savePNG(file, this.width, this.height, this.pixels);
  }
}

function setFor(canvas, x, y, ox, oy) {
  return (a, b, w, h, color) => canvas.rect(x + a + ox, y + b + oy, w, h, color);
}

const ANIMATIONS = [
  ["idle", 6],
  ["walk", 8],
  ["run", 8],
  ["shoot", 6],
  ["reload", 6],
  ["dash", 6],
  ["damage", 3],
  ["death", 7],
];

function drawPhantom(canvas, x, y, state, frame) {
  const f = frame / Math.max(1, ANIMATIONS.find(([name]) => name === state)[1] - 1);
  const bob = state === "idle" ? [0, 1, 1, 0, -1, -1][frame] :
    state === "walk" ? [0, 1, 2, 1, 0, -1, -2, -1][frame] :
    state === "run" ? [0, 2, 3, 2, 0, -2, -3, -2][frame] : 0;
  const drop = state === "death" ? Math.round(frame * 2.7) : 0;
  const tilt = state === "dash" ? Math.round(Math.sin(f * Math.PI) * 4) : 0;
  const bodyY = bob + drop + (state === "dash" ? [0, -1, -2, -1, 0, 1][frame] : 0);
  const recoil = state === "shoot" ? [0, -1, -2, -1, 0, 1][frame] : 0;
  const r = setFor(canvas, x, y, recoil, bodyY);
  const armor = state === "damage" && frame === 1 ? PIXEL.darkRed : PIXEL.armor;
  const plate = state === "damage" && frame === 1 ? "#7a2632" : PIXEL.plate;
  const trim = state === "damage" && frame === 1 ? PIXEL.red : PIXEL.cyan;
  const legs = state === "walk" || state === "run";
  const leftStep = legs ? [0, 2, 3, 2, 0, -2, -3, -2][frame] : 0;
  const rightStep = legs ? [0, -2, -3, -2, 0, 2, 3, 2][frame] : 0;
  const reloadArm = state === "reload" ? [0, 1, 2, 1, 0, -1][frame] : 0;
  const dashPose = state === "dash";
  const dying = state === "death" && frame >= 6;

  if (dying) return;

  r(4, 45, 37, 3, "#08101b");

  // Boots and segmented greaves move independently for a readable run cycle.
  r(18 + leftStep, 39, 8, 8, PIXEL.outline);
  r(20 + leftStep, 40, 6, 7, plate);
  r(17 + leftStep, 46, 11, 5, PIXEL.outline);
  r(18 + leftStep, 46, 9, 3, PIXEL.light);
  r(31 + rightStep, 39, 8, 8, PIXEL.outline);
  r(32 + rightStep, 40, 6, 7, plate);
  r(30 + rightStep, 46, 11, 5, PIXEL.outline);
  r(31 + rightStep, 46, 9, 3, PIXEL.light);
  r(20 + leftStep, 41, 5, 1, trim);
  r(32 + rightStep, 41, 5, 1, trim);

  // Rear stealth pack and cyan vent.
  r(11 - tilt, 24, 13, 20, PIXEL.outline);
  r(13 - tilt, 25, 10, 17, PIXEL.shade);
  r(14 - tilt, 28, 8, 11, plate);
  r(13 - tilt, 30, 2, 7, trim);
  r(15 - tilt, 41, 5, 2, PIXEL.light);
  r(11 - tilt, 27, 2, 11, PIXEL.light);

  // Torso silhouette with layered chest armor.
  r(20, 25, 25, 20, PIXEL.outline);
  r(22, 26, 21, 17, armor);
  r(24, 27, 17, 13, plate);
  r(23, 28, 3, 11, PIXEL.light);
  r(28, 29, 11, 2, armor);
  r(28, 32, 10, 3, PIXEL.shade);
  r(28, 36, 11, 2, armor);
  r(26, 30, 3, 9, trim);
  r(29, 31, 7, 1, PIXEL.cyanLight);
  r(29, 32, 7, 2, trim);
  r(29, 34, 7, 1, PIXEL.cyanLight);
  r(37, 27, 4, 2, PIXEL.light);
  r(40, 29, 2, 8, PIXEL.light);
  r(23, 41, 18, 3, PIXEL.shade);

  // Articulated shoulders and forward arm.
  r(19, 27, 8, 9, PIXEL.outline);
  r(20, 28, 7, 6, plate);
  r(21, 29, 5, 2, PIXEL.light);
  r(39, 27, 8, 8, PIXEL.outline);
  r(40, 28, 6, 6, plate);
  r(42, 29, 5, 3, armor);
  r(46, 30, 5, 4, PIXEL.light);
  if (state === "reload") {
    r(34 + reloadArm, 24 - reloadArm, 5, 8, PIXEL.outline);
    r(35 + reloadArm, 24 - reloadArm, 3, 6, trim);
  }
  if (state === "shoot") {
    r(47, 28, 5, 3, PIXEL.cyanLight);
    r(45, 32, 4, 2, PIXEL.light);
    if (frame >= 1 && frame <= 4) {
      r(53, 29, frame % 2 ? 3 : 2, 1, PIXEL.cyanLight);
      r(54, 32, 2, 1, PIXEL.cyan);
    }
  }

  // Distinctive swept helmet, dark visor and bright cyan optical slit.
  r(27, 10, 20, 19, PIXEL.outline);
  r(29, 11, 16, 15, PIXEL.shade);
  r(31, 12, 14, 3, armor);
  r(29, 14, 17, 10, plate);
  r(32, 15, 13, 3, PIXEL.light);
  r(35, 17, 13, 6, PIXEL.outline);
  r(37, 18, 10, 3, trim);
  r(38, 18, 7, 1, PIXEL.cyanLight);
  r(45, 18, 3, 3, PIXEL.white);
  r(30, 13, 3, 2, trim);
  r(28, 19, 2, 5, PIXEL.light);
  r(33, 24, 12, 2, PIXEL.shade);
  r(43, 12, 4, 2, PIXEL.light);
  r(40, 9, 2, 3, trim);
  r(39, 8, 4, 1, PIXEL.cyanLight);

  if (dashPose) {
    r(1, 34, 8, 2, PIXEL.cyan);
    r(4, 38, 5, 1, PIXEL.cyanLight);
  }
  if (state === "damage") {
    r(47, 24, 3, 3, frame === 1 ? PIXEL.red : PIXEL.darkRed);
    r(49, 26, 2, 2, frame === 1 ? PIXEL.red : PIXEL.darkRed);
    r(46, 38, 3, 2, PIXEL.red);
    if (frame === 0) r(51, 22, 2, 1, PIXEL.cyanLight);
    if (frame === 2) r(44, 23, 3, 1, PIXEL.red);
  }
  if (state === "death") {
    r(16, 43 + Math.round(f * 3), 24, 2, PIXEL.red);
    if (frame > 2) r(8, 38 + Math.round(f * 4), 5, 1, PIXEL.cyan);
  }
}

function drawWeapon(canvas, name) {
  const r = (x, y, w, h, color) => canvas.rect(x, y, w, h, color);
  const palettes = {
    "neon-pulse": { primary: "#092337", mid: "#13516c", bright: "#20dfff", pale: "#c5fbff" },
    hellfire: { primary: "#160c14", mid: "#55202c", bright: "#ff493d", pale: "#ffb05b" },
    thunderstrike: { primary: "#0a1837", mid: "#204d9a", bright: "#46adff", pale: "#d1f6ff" },
    "nova-king": { primary: "#332611", mid: "#b98720", bright: "#ffd85c", pale: "#fff2ba" },
  };
  const p = palettes[name];

  // Stock, receiver, barrel and energy rail; every edge lands on whole pixels.
  r(2, 8, 13, 10, PIXEL.outline);
  r(3, 9, 10, 7, p.primary);
  r(4, 10, 7, 2, p.mid);
  r(5, 14, 7, 2, p.bright);
  r(12, 6, 31, 14, PIXEL.outline);
  r(14, 7, 27, 11, p.primary);
  r(16, 8, 23, 4, p.mid);
  r(16, 14, 19, 3, p.mid);
  r(18, 9, 12, 2, p.bright);
  r(19, 11, 10, 2, p.pale);
  r(17, 17, 6, 5, PIXEL.outline);
  r(18, 18, 4, 5, p.mid);
  r(18, 21, 5, 2, p.bright);
  r(26, 17, 9, 3, PIXEL.outline);
  r(27, 18, 7, 4, p.mid);
  r(29, 20, 4, 2, p.bright);
  r(28, 4, 10, 5, PIXEL.outline);
  r(30, 5, 6, 3, p.mid);
  r(31, 5, 4, 1, p.pale);
  r(38, 9, 20, 8, PIXEL.outline);
  r(41, 10, 15, 5, p.mid);
  r(45, 9, 10, 2, p.bright);
  r(48, 12, 11, 2, p.pale);
  r(57, 10, 5, 6, p.primary);
  r(60, 11, 2, 4, p.bright);
  r(37, 6, 3, 3, p.bright);
  r(39, 5, 5, 2, p.pale);
  r(15, 12, 3, 2, p.pale);
}

function drawMuzzle(canvas, palette, frame) {
  const cx = 12;
  const cy = 12;
  const reach = [5, 9, 11, 6][frame];
  const width = [3, 6, 5, 3][frame];
  canvas.rect(cx - 2, cy - width / 2, reach + 4, width, palette.bright);
  canvas.rect(cx + 1, cy - 1, reach, 2, palette.pale);
  canvas.rect(cx + reach, cy - 2, 2, 4, palette.bright);
  if (frame === 1 || frame === 2) {
    canvas.rect(cx + 3, cy - 5, 2, 2, palette.pale);
    canvas.rect(cx + 4, cy + 3, 2, 2, palette.pale);
    canvas.rect(cx + reach - 1, cy - 4, 2, 1, palette.bright);
    canvas.rect(cx + reach, cy + 4, 1, 2, palette.bright);
  }
}

function drawProjectile(canvas, palette) {
  canvas.rect(2, 6, 12, 4, palette.bright);
  canvas.rect(5, 5, 8, 6, palette.bright);
  canvas.rect(8, 6, 6, 4, palette.pale);
  canvas.rect(0, 7, 4, 2, palette.mid);
}

function generate() {
  const dir = path.join(ROOT, "assets");
  const atlas = new PixelCanvas(512, 512);
  for (let row = 0; row < ANIMATIONS.length; row++) {
    const [state, frames] = ANIMATIONS[row];
    for (let frame = 0; frame < frames; frame++) {
      drawPhantom(atlas, frame * 64, row * 64, state, frame);
    }
  }
  atlas.write(path.join(dir, "sprites", "cyber-phantom.png"));

  const palettes = {
    "neon-pulse": { primary: "#092337", mid: "#13516c", bright: "#20dfff", pale: "#c5fbff" },
    hellfire: { primary: "#160c14", mid: "#55202c", bright: "#ff493d", pale: "#ffb05b" },
    thunderstrike: { primary: "#0a1837", mid: "#204d9a", bright: "#46adff", pale: "#d1f6ff" },
    "nova-king": { primary: "#332611", mid: "#b98720", bright: "#ffd85c", pale: "#fff2ba" },
  };
  for (const [name, palette] of Object.entries(palettes)) {
    const weapon = new PixelCanvas(64, 24);
    drawWeapon(weapon, name);
    weapon.write(path.join(dir, "weapons", name + ".png"));

    const muzzle = new PixelCanvas(96, 24);
    for (let frame = 0; frame < 4; frame++) {
      const frameCanvas = new PixelCanvas(24, 24);
      drawMuzzle(frameCanvas, palette, frame);
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 24; x++) {
          const src = (y * 24 + x) * 4;
          const dst = (y * 96 + frame * 24 + x) * 4;
          muzzle.pixels.set(frameCanvas.pixels.subarray(src, src + 4), dst);
        }
      }
    }
    muzzle.write(path.join(dir, "weapons", name + "-muzzle.png"));

    const projectile = new PixelCanvas(16, 16);
    drawProjectile(projectile, palette);
    projectile.write(path.join(dir, "weapons", name + "-projectile.png"));
  }

  const files = [
    path.join(dir, "sprites", "cyber-phantom.png"),
    ...Object.keys(palettes).flatMap((name) => [
      path.join(dir, "weapons", name + ".png"),
      path.join(dir, "weapons", name + "-muzzle.png"),
      path.join(dir, "weapons", name + "-projectile.png"),
    ]),
  ];
  for (const file of files) {
    const bytes = fs.readFileSync(file);
    if (bytes.length < 100 || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      throw new Error("Invalid generated PNG: " + path.relative(ROOT, file));
    }
    console.log(path.relative(ROOT, file) + " (" + bytes.length + " bytes)");
  }
}

generate();
