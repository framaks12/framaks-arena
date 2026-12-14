/**
 * Cross-Platform Production Build & Namecheap cPanel Packager
 * Runs cleanly on Windows, macOS, and Linux via: npm run build:cpanel
 *
 * Produces:
 *   1. ./dist-cpanel/                           — Complete self-contained Passenger deployment folder
 *   2. ./framaks-arena-namecheap-cpanel.zip     — Ready-to-upload ZIP for cPanel File Manager
 *
 * Zero @next/swc native compiler binaries are included.
 * No `next build`, no `npm install`, and no cPanel Terminal access are required on Namecheap!
 */

import fs from "fs";
import path from "path";
import { execSync, spawnSync } from "child_process";

const rootDir = process.cwd();
const standaloneDir = path.join(rootDir, ".next", "standalone");
const staticDir = path.join(rootDir, ".next", "static");
const publicDir = path.join(rootDir, "public");
const outDir = path.join(rootDir, "dist-cpanel");
const outZip = path.join(rootDir, "framaks-arena-namecheap-cpanel.zip");

const skipBuild = process.argv.includes("--skip-build");

function log(msg) {
  console.log(`[pack-cpanel] ${msg}`);
}

function copyRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else if (entry.isSymbolicLink()) {
      const target = fs.readlinkSync(srcPath);
      fs.symlinkSync(target, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function walkFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, result);
    else result.push(full);
  }
  return result;
}

if (!skipBuild) {
  log("Running clean Next.js standalone production build...");
  fs.rmSync(path.join(rootDir, ".next"), { recursive: true, force: true });
  const env = {
    ...process.env,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = spawnSync(npmCmd, ["run", "build"], {
    cwd: rootDir,
    stdio: "inherit",
    env,
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

if (!fs.existsSync(standaloneDir)) {
  console.error("ERROR: .next/standalone not found. Ensure output: 'standalone' is set in next.config.mjs.");
  process.exit(1);
}

log("Assembling self-contained dist-cpanel/ deployment directory...");
fs.rmSync(outDir, { recursive: true, force: true });
copyRecursive(standaloneDir, outDir);

// Copy required static assets & public imagery
copyRecursive(staticDir, path.join(outDir, ".next", "static"));
copyRecursive(publicDir, path.join(outDir, "public"));

// Replace generated Next standalone server.js with our Phusion Passenger-compatible server.js
fs.copyFileSync(path.join(rootDir, "server.js"), path.join(outDir, "server.js"));

// Copy docs, env template, and Supabase schema
for (const file of [".env.example", "CPANEL_INSTALL.txt", "DEPLOYMENT.md", "README.md"]) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, file));
}
if (fs.existsSync(path.join(rootDir, "supabase"))) {
  copyRecursive(path.join(rootDir, "supabase"), path.join(outDir, "supabase"));
}

// Create clean empty data/ folder (SQLite DB initializes cleanly on first request)
fs.mkdirSync(path.join(outDir, "data"), { recursive: true });
fs.writeFileSync(
  path.join(outDir, "data", ".gitkeep"),
  "# Framaks Arena SQLite database (framaks-arena.db) is stored here.\n"
);

// Write a minimal runtime package.json so cPanel Setup Node.js App does NOT attempt
// to compile or download incompatible native dependencies on shared hosting.
const runtimePkg = {
  name: "framaks-arena",
  version: "0.1.0",
  private: true,
  description: "Framaks Arena pre-built standalone production bundle for Namecheap cPanel (Node 22 + Passenger)",
  engines: { node: ">=22.0.0" },
  scripts: {
    start: "node server.js",
  },
};
fs.writeFileSync(path.join(outDir, "package.json"), JSON.stringify(runtimePkg, null, 2) + "\n");

// Remove non-Linux or GLIBC-2.29+ native prebuilds that cannot load on Namecheap Stellar Plus
// (Note: src/lib/db.ts automatically uses Node 22 built-in node:sqlite when better-sqlite3 is absent!)
const betterSqlitePrebuilds = path.join(outDir, "node_modules", "better-sqlite3", "prebuilds");
if (fs.existsSync(betterSqlitePrebuilds)) {
  fs.rmSync(betterSqlitePrebuilds, { recursive: true, force: true });
  log("Removed GLIBC_2.34 better-sqlite3 prebuilds (runtime uses Node 22 built-in node:sqlite cleanly).");
}

// Remove unused @img and sharp native image binaries (images.unoptimized = true in next.config.mjs)
// This achieves ZERO native .node binaries in the entire Namecheap deployment bundle!
for (const unused of ["sharp", "@img"]) {
  const target = path.join(outDir, "node_modules", unused);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    log(`Removed unused native image package node_modules/${unused} (images.unoptimized = true).`);
  }
}

// Strict compatibility audit on dist-cpanel/
const allFiles = walkFiles(outDir);
const forbiddenSwc = allFiles.filter((f) => /@next[\\/]swc|next-swc\..*\.node$/i.test(f));
if (forbiddenSwc.length > 0) {
  console.error("FATAL: Incompatible @next/swc binary leaked into dist-cpanel:", forbiddenSwc);
  process.exit(1);
}
const remainingNodeBinaries = allFiles.filter((f) => f.endsWith(".node"));
log(`Verified ZERO @next/swc binaries in dist-cpanel/ (${allFiles.length} total files).`);
log(
  `Remaining .node binaries in dist-cpanel/: ${
    remainingNodeBinaries.length === 0
      ? "NONE"
      : remainingNodeBinaries.map((f) => path.relative(outDir, f)).join(", ")
  }`
);

// Build ZIP archive cross-platform (Windows PowerShell, or Python3 / zip on Linux & macOS)
if (fs.existsSync(outZip)) fs.rmSync(outZip, { force: true });
log(`Creating ${path.basename(outZip)}...`);

if (process.platform === "win32") {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${outDir}\\*' -DestinationPath '${outZip}' -Force"`,
    { stdio: "inherit" }
  );
} else {
  const pyCmd = `
import os, zipfile
out_dir = ${JSON.stringify(outDir)}
out_zip = ${JSON.stringify(outZip)}
with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, dirs, files in os.walk(out_dir):
        for f in files:
            full = os.path.join(root, f)
            arc = os.path.relpath(full, out_dir)
            zf.write(full, arc)
`;
  const py = spawnSync("python3", ["-c", pyCmd], { stdio: "inherit" });
  if (py.status !== 0) {
    execSync(`zip -qr "${outZip}" .`, { cwd: outDir, stdio: "inherit" });
  }
}

const sizeMb = (fs.statSync(outZip).size / (1024 * 1024)).toFixed(2);
log(`SUCCESS: Built ${outZip} (${sizeMb} MB)`);
