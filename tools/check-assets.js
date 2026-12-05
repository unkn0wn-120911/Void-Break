#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readPNG(relativePath) {
  const file = path.join(ROOT, relativePath);
  const data = fs.readFileSync(file);
  assert.ok(data.subarray(0, 8).equals(PNG_SIGNATURE), relativePath + " has a PNG signature");
  let offset = 8;
  let width;
  let height;
  let colorType;
  let bitDepth;
  const compressed = [];
  while (offset < data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("ascii", offset + 4, offset + 8);
    const body = data.subarray(offset + 8, offset + 8 + length);
    const expectedCRC = data.readUInt32BE(offset + 8 + length);
    const actualCRC = crc32(data.subarray(offset + 4, offset + 8 + length));
    assert.equal(actualCRC, expectedCRC, relativePath + " has a valid " + type + " checksum");
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      bitDepth = body[8];
      colorType = body[9];
    } else if (type === "IDAT") {
      compressed.push(body);
    }
    offset += length + 12;
    if (type === "IEND") break;
  }
  assert.equal(bitDepth, 8, relativePath + " uses 8-bit pixels");
  assert.equal(colorType, 6, relativePath + " uses RGBA transparency");
  const decoded = zlib.inflateSync(Buffer.concat(compressed));
  const stride = width * 4;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    assert.equal(decoded[rowStart], 0, relativePath + " uses supported PNG row filters");
    decoded.copy(pixels, y * stride, rowStart + 1, rowStart + 1 + stride);
  }
  let opaque = 0;
  let transparent = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] === 0) transparent++;
    if (pixels[i] === 255) opaque++;
  }
  assert.ok(opaque > 0, relativePath + " contains visible pixels");
  assert.ok(transparent > 0, relativePath + " retains a transparent background");
  return { width, height, pixels };
}

function frameHash(sheet, sx, sy, width, height) {
  const bytes = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const start = ((sy + y) * sheet.width + sx) * 4;
    sheet.pixels.copy(bytes, y * width * 4, start, start + width * 4);
  }
  return crypto.createHash("sha1").update(bytes).digest("hex");
}

function frameVisible(sheet, sx, sy, width, height) {
  for (let y = sy; y < sy + height; y++) {
    for (let x = sx; x < sx + width; x++) {
      if (sheet.pixels[(y * sheet.width + x) * 4 + 3] !== 0) return true;
    }
  }
  return false;
}

const context = {
  window: {},
  console,
  Image: class {
    set src(value) {
      this.source = value;
    }
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/utils.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/assets.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/entities.js"), "utf8"), context);
const VB = context.window.VB;

const playerSheet = readPNG("assets/sprites/cyber-phantom.png");
assert.deepEqual([playerSheet.width, playerSheet.height], [512, 512]);
const animationStates = Object.entries(VB.ASSETS.animations);
const requiredFrames = {
  idle: [4, 6],
  walk: [6, 8],
  run: [6, 8],
  shoot: [4, 6],
  reload: [4, 6],
  dash: [4, 6],
  damage: [2, 4],
  death: [5, 8],
};
assert.deepEqual(animationStates.map(([state]) => state), Object.keys(requiredFrames));
for (const [state, spec] of animationStates) {
  assert.ok(
    spec.frames >= requiredFrames[state][0] && spec.frames <= requiredFrames[state][1],
    state + " frame count meets the animation requirements"
  );
  const hashes = new Set();
  for (let frame = 0; frame < spec.frames; frame++) {
    const hash = frameHash(playerSheet, frame * 64, spec.row * 64, 64, 64);
    hashes.add(hash);
    if (state !== "death" || frame < spec.frames - 1) {
      assert.ok(
        frameVisible(playerSheet, frame * 64, spec.row * 64, 64, 64),
        state + " frame " + frame + " contains visible pixels"
      );
    }
  }
  assert.ok(hashes.size >= 3, state + " animation has multiple distinct frames");
}

for (const [id, skin] of Object.entries(VB.ASSETS.weaponSkins)) {
  assert.ok(skin.name && skin.rarity && skin.color, id + " has display metadata");
  for (const [kind, relativePath, size] of [
    ["weapon", skin.image, [64, 24]],
    ["muzzle", skin.muzzle, [96, 24]],
    ["projectile", skin.projectile, [16, 16]],
  ]) {
    const image = readPNG(relativePath);
    assert.deepEqual([image.width, image.height], size, id + " " + kind + " dimensions");
  }
}

assert.ok(VB.CHARACTERS.cyberPhantom, "Cyber Phantom is a registered operator");
assert.ok(VB.CHAR_ORDER.includes("cyberPhantom"), "Cyber Phantom is selectable");
for (const existing of ["rook", "vyper", "bastion", "sable", "nyx", "orbit", "volt", "harlow"]) {
  assert.ok(VB.CHARACTERS[existing] && VB.CHAR_ORDER.includes(existing), existing + " remains selectable");
}
assert.equal(VB.CHARACTERS.cyberPhantom.gun, VB.WEAPONS.plasmaDriver);
assert.equal(VB.CHARACTERS.cyberPhantom.skill.type, "phase");
assert.equal(VB.CHARACTERS.cyberPhantom.ult.type, "surge");

const drawCalls = [];
const drawContext = {
  imageSmoothingEnabled: true,
  drawImage(...args) {
    drawCalls.push(args);
  },
};
const playerImage = VB.ASSETS.images.cyberPhantom;
playerImage.loaded = true;
playerImage.naturalWidth = 512;
playerImage.naturalHeight = 512;
for (const [state, spec] of animationStates) {
  drawCalls.length = 0;
  const frame = Math.min(2, spec.frames - 1);
  assert.ok(VB.ASSETS.drawPlayer(drawContext, { animationState: state }, frame / spec.fps));
  assert.equal(drawCalls[0][1], frame * 64);
  assert.equal(drawCalls[0][2], spec.row * 64);
  assert.deepEqual(drawCalls[0].slice(5), [-40, -40, 80, 80]);
  assert.equal(drawContext.imageSmoothingEnabled, false);
}

for (const [id, skin] of Object.entries(VB.ASSETS.weaponSkins)) {
  for (const source of [skin.image, skin.muzzle, skin.projectile]) {
    Object.assign(VB.ASSETS.images[source], { loaded: true });
  }
  drawCalls.length = 0;
  assert.ok(VB.ASSETS.drawWeapon(drawContext, id, true, 0.1));
  assert.equal(drawCalls.length, 2, id + " draws weapon and muzzle frames");
  assert.equal(drawCalls[0][3], 40, id + " weapon uses the game-scale width");
  drawCalls.length = 0;
  assert.ok(VB.ASSETS.drawProjectile(drawContext, id));
  assert.equal(drawCalls.length, 1, id + " projectile asset is drawable");
}

const player = new VB.Player(0, 0, "cyberPhantom");
const states = [
  ["idle", () => {}],
  ["walk", () => { player.moving = true; player.movementScale = 0.4; }],
  ["run", () => { player.moving = true; player.movementScale = 1; }],
  ["shoot", () => { player.firingTimer = 0.1; }],
  ["reload", () => { player.fireCooldown = 0.1; }],
  ["dash", () => { player.dashTime = 0.1; }],
  ["damage", () => { player.hitFlash = 0.1; }],
  ["death", () => { player.dead = true; }],
];
for (const [expected, setup] of states) {
  Object.assign(player, {
    dead: false,
    moving: false,
    movementScale: 0,
    firingTimer: 0,
    fireCooldown: 0,
    dashTime: 0,
    hitFlash: 0,
  });
  setup();
  player.updateAnimation(1 / 60);
  assert.equal(player.animationState, expected, "animation state " + expected);
}

for (const [id, skin] of Object.entries(VB.ASSETS.weaponSkins)) {
  const shooter = new VB.Player(0, 0, "rook");
  shooter.weaponSkinId = id;
  const bullets = [];
  shooter.shoot({
    enemies: [],
    barrels: [],
    playerBullets: bullets,
    audio: { gun() {} },
    particles: { muzzle() {} },
    shake() {},
  });
  assert.equal(bullets.length, 1, id + " still fires the original weapon");
  assert.equal(bullets[0].skinId, id);
  assert.equal(bullets[0].color, skin.color);
  assert.equal(bullets[0].damage, shooter.gun.dmg, id + " does not change weapon damage");
  assert.equal(shooter.gun.rate, VB.WEAPONS.plasmaDriver.rate, id + " keeps weapon cadence");
}

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
assert.ok(html.includes('id="weapon-grid"'), "weapon skin selector is present");
assert.ok(html.includes('id="char-grid"'), "operator selector is present");
assert.ok(html.indexOf('src="js/assets.js"') < html.indexOf('src="js/entities.js"'));
console.log("Asset paths, PNG transparency/dimensions, animation frames, operators, skins, and selectors passed.");
