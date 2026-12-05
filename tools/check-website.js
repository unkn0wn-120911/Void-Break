#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const SITE = path.join(ROOT, "website-dist");
const html = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
const requiredSections = ["download", "how-to-play", "about", "opportunities"];
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));

assert.match(html, /<html lang="en">/, "site declares its language");
assert.match(html, /<meta name="viewport"/, "site supports mobile viewports");
assert.match(html, /download\/latest\.apk/, "site links to a stable latest-APK URL");
assert.match(html, /Play on PC/, "site offers the desktop browser game");
assert.match(html, /Android/, "site includes Android installation instructions");
assert.match(html, /Contact \/ hire me/, "site includes a hiring/contact link");

for (const section of requiredSections) {
  assert.ok(ids.has(section), `site contains the #${section} section`);
}

for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  const value = match[1];
  if (value.startsWith("#")) {
    assert.ok(ids.has(value.slice(1)), `${value} points to a page section`);
  } else if (!/^https?:\/\//.test(value)) {
    const relativePath = value.split(/[?#]/, 1)[0];
    if (relativePath) {
      assert.ok(fs.existsSync(path.join(SITE, relativePath)), `${value} exists in the deployed site`);
    }
  }
}

const metadataPath = path.join(SITE, "download", "latest.json");
const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
const remoteVersion = JSON.parse(fs.readFileSync(path.join(SITE, "version.json"), "utf8"));
assert.ok(metadata.version, "download metadata includes a game version");
assert.ok(metadata.file === "download/latest.apk", "metadata uses the stable APK path");
assert.equal(remoteVersion.version, metadata.version, "update check and APK metadata use the same version");

if (metadata.available) {
  const apk = fs.readFileSync(path.join(SITE, metadata.file));
  assert.equal(apk.length, metadata.sizeBytes, "APK metadata has the correct file size");
  assert.equal(
    crypto.createHash("sha256").update(apk).digest("hex"),
    metadata.sha256,
    "APK metadata has the correct SHA-256 checksum"
  );
}

console.log("Website sections, download links, static assets, and APK metadata passed.");
