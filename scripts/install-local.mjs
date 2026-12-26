#!/usr/bin/env node
/**
 * Install / update `wide-fold-ux` into ~/.codexhost/host-extensions/
 * with exact CodexHost package integrity hashes and private permissions,
 * and build a distributable zip package in outputs/wide-fold-ux.zip.
 */

import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const EXTENSION_ID = "wide-fold-ux";
const PACKAGE_FILES = [
  "assets/icon.png",
  "assets/screen-inner-landscape.png",
  "assets/screen-stats-popover.png",
  "assets/screen-outer-dark.png",
  "manifest.json",
  "web/index.mjs",
  "web/style.css",
];

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function ensurePrivateDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  fs.chmodSync(dirPath, 0o700);
}

function writePrivateFile(filePath, content) {
  ensurePrivateDir(path.dirname(filePath));
  const tmp = filePath + "." + randomUUID() + ".tmp";
  fs.writeFileSync(tmp, content, {mode:0o600, flag:"wx"});
  fs.renameSync(tmp, filePath);
}

function buildZip() {
  const outDir = path.join(projectRoot, "outputs");
  fs.mkdirSync(outDir, { recursive: true });
  const zipPath = path.join(outDir, `${EXTENSION_ID}.zip`);
  const tmpZip = path.join(outDir, `.${EXTENSION_ID}-${randomUUID()}.zip`);
  execFileSync("/usr/bin/zip", ["-q", "-X", tmpZip, ...PACKAGE_FILES], {
    cwd: projectRoot,
    stdio: "inherit",
  });
  execFileSync("/usr/bin/unzip", ["-tq", tmpZip]);
  for (const rel of PACKAGE_FILES) {
    const packaged = execFileSync("/usr/bin/unzip", ["-p", tmpZip, rel]);
    if (!packaged.equals(fs.readFileSync(path.join(projectRoot, rel)))) throw new Error("Package mismatch: " + rel);
  }
  fs.renameSync(tmpZip, zipPath);
  return zipPath;
}

function installLocal({ enable = true } = {}) {
  const hostRoot = path.join(os.homedir(), ".codexhost", "host-extensions");
  ensurePrivateDir(hostRoot);
  const enabledPath = path.join(hostRoot, "enabled.json");
  const config = fs.existsSync(enabledPath)
    ? JSON.parse(fs.readFileSync(enabledPath, "utf8"))
    : { revision: 0, enabled: [] };
  if (!Number.isInteger(config?.revision) || !Array.isArray(config?.enabled)) {
    throw new Error("Cannot safely update invalid host extension configuration");
  }

  const extRoot = path.join(hostRoot, EXTENSION_ID);
  ensurePrivateDir(extRoot);

  const generation = randomUUID();
  const activationId = randomUUID();
  const genDir = path.join(extRoot, generation);
  ensurePrivateDir(genDir);

  const indexEntries = [];
  for (const rel of [...PACKAGE_FILES].sort()) {
    const src = path.join(projectRoot, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required package file: ${rel}`);
    }
    const bytes = fs.readFileSync(src);
    writePrivateFile(path.join(genDir, rel), bytes);
    indexEntries.push([rel, sha256(bytes)]);
  }

  const indexJson = Buffer.from(JSON.stringify(indexEntries), "utf8");
  writePrivateFile(path.join(genDir, ".host-extension-generation.json"), indexJson);
  const digest = sha256(indexJson);

  const activePayload = {
    activationId,
    digest,
    installedAt: new Date().toISOString(),
    source: { type: "localDir" },
    generation,
  };
  writePrivateFile(
    path.join(extRoot, "active.json"),
    Buffer.from(JSON.stringify(activePayload), "utf8"),
  );

  // Leave previous generations intact so a running host can finish using
  // its original assets and a local rollback remains possible.
  if (enable && !config.enabled.includes(EXTENSION_ID)) {
    config.enabled.push(EXTENSION_ID);
    config.revision += 1;
    writePrivateFile(enabledPath, Buffer.from(JSON.stringify(config), "utf8"));
  }

  return { extRoot, generation, activationId, digest, enabled: config.enabled.includes(EXTENSION_ID), revision: config.revision };
}

const args = new Set(process.argv.slice(2));
const skipEnable = args.has("--no-enable");
const zipOnly = args.has("--zip-only");

const zipPath = buildZip();
console.log(`Built package: ${zipPath}`);

if (!zipOnly) {
  const result = installLocal({ enable: !skipEnable });
  console.log("Installed local CodexHost extension:");
  console.log(JSON.stringify(result, null, 2));
}
