#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(ROOT, "website-dist");
const DOWNLOADS = path.join(OUTPUT, "download");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "version.json"), "utf8")).version;

fs.rmSync(OUTPUT, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });
fs.cpSync(path.join(ROOT, "website"), OUTPUT, { recursive: true });
fs.cpSync(path.join(ROOT, "assets"), path.join(OUTPUT, "assets"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "version.json"), path.join(OUTPUT, "version.json"));

const requestedFile = process.env.APK_FILE;
const candidates = requestedFile
  ? [requestedFile]
  : ["VOID-BREAK-Cyber-Phantom-debug.apk", "VOIDBREAK-offline.apk"];
const apkPath = candidates
  .map((candidate) => path.resolve(ROOT, candidate))
  .find((candidate) => candidate.startsWith(`${ROOT}${path.sep}`) && fs.existsSync(candidate));

let build = {
  available: false,
  version: VERSION,
  channel: "Unavailable",
  file: "download/latest.apk",
  sizeBytes: 0,
  sha256: "",
  builtAt: new Date().toISOString(),
  commit: process.env.BUILD_COMMIT || "",
};

if (apkPath) {
  const apk = fs.readFileSync(apkPath);
  const file = path.join(DOWNLOADS, "latest.apk");
  fs.copyFileSync(apkPath, file);
  build = {
    ...build,
    available: true,
    channel: process.env.APK_CHANNEL || "Debug",
    sizeBytes: apk.length,
    sha256: crypto.createHash("sha256").update(apk).digest("hex"),
    builtAt: process.env.BUILD_TIME || new Date().toISOString(),
  };
}

fs.writeFileSync(path.join(DOWNLOADS, "latest.json"), `${JSON.stringify(build, null, 2)}\n`);
console.log(`Website assembled at ${path.relative(ROOT, OUTPUT)}`);
if (build.available) {
  console.log(`Latest ${build.channel.toLowerCase()} APK: ${build.sizeBytes} bytes, SHA-256 ${build.sha256}`);
} else {
  console.log("No APK found; built a site preview without an active download.");
}
