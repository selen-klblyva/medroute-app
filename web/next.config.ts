import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The monorepo keeps one .env at the repo root (Next only reads web/.env by itself).
// Copy its NEXT_PUBLIC_* values into process.env so Next inlines them; real env vars win.
const rootEnv = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(rootEnv)) {
  for (const line of fs.readFileSync(rootEnv, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(NEXT_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

const nextConfig: NextConfig = { reactStrictMode: true };

export default nextConfig;
