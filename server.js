/**
 * Framaks Arena — Production Server Entrypoint for Namecheap cPanel / Phusion Passenger
 * Domain: https://arena.framaks.online
 *
 * Compatible with:
 * - Namecheap Stellar Plus Shared Hosting (cPanel Setup Node.js App + Phusion Passenger)
 * - Next.js 16.5.1 standalone production output (ZERO @next/swc binary required at runtime)
 * - Node.js 22 (with automatic built-in node:sqlite fallback when GLIBC < 2.29)
 *
 * In cPanel -> Setup Node.js App:
 *   Application startup file: server.js
 */

const fs = require("fs");
const path = require("path");
const http = require("http");

const dir = __dirname;

// Ensure working directory is always the application root (critical under Phusion Passenger)
process.chdir(dir);

// Load .env file if present (zero external dependency, works on Node 18/20/22)
const envPath = path.join(dir, ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

process.env.NODE_ENV = "production";
process.env.NEXT_PUBLIC_APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online";

// Load pre-compiled Next.js config from required-server-files.json so Next.js
// NEVER invokes SWC or TypeScript config transpilation at startup on Namecheap.
const requiredFilesPath = path.join(dir, ".next", "required-server-files.json");
let nextConfig = undefined;
if (fs.existsSync(requiredFilesPath)) {
  try {
    const requiredFiles = JSON.parse(fs.readFileSync(requiredFilesPath, "utf8"));
    if (requiredFiles && requiredFiles.config) {
      nextConfig = requiredFiles.config;
      process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(nextConfig);
    }
  } catch (err) {
    console.warn("[Framaks Server] Could not read required-server-files.json:", err.message);
  }
}

const isPassenger = typeof PhusionPassenger !== "undefined";
if (isPassenger && typeof PhusionPassenger.configure === "function") {
  PhusionPassenger.configure({ autoInstall: false });
}

const next = require("next");
const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOSTNAME || "0.0.0.0";

const app = next({
  dev: false,
  dir,
  hostname,
  port,
  conf: nextConfig,
});

const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      handle(req, res).catch((err) => {
        console.error("[Framaks Server] Unhandled request error:", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end("Internal Server Error");
        }
      });
    });

    const keepAliveTimeout = parseInt(process.env.KEEP_ALIVE_TIMEOUT || "", 10);
    if (!Number.isNaN(keepAliveTimeout) && keepAliveTimeout >= 0) {
      server.keepAliveTimeout = keepAliveTimeout;
    }

    const onReady = () => {
      console.log(
        `> Framaks Arena ready (${isPassenger ? "Phusion Passenger" : `http://${hostname}:${port}`}) -> ${process.env.NEXT_PUBLIC_APP_URL}`
      );
    };

    if (isPassenger && !process.env.PORT) {
      server.listen("passenger", onReady);
    } else if (isPassenger) {
      server.listen(port, onReady);
    } else {
      server.listen(port, hostname, onReady);
    }
  })
  .catch((err) => {
    console.error("[Framaks Server] Startup failed:", err);
    process.exit(1);
  });
