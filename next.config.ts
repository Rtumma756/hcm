import type { NextConfig } from "next";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The build's short commit SHA, baked into the client so the stale-tab
// banner (components/VersionCheck.tsx) can compare it with the live
// version.json. Single source of truth: public/version.json, written by
// scripts/write-version.mjs in the prebuild step.
let appVersion = "dev";
try {
  const versionPath = join(process.cwd(), "public", "version.json");
  if (existsSync(versionPath)) {
    const data = JSON.parse(readFileSync(versionPath, "utf8")) as { sha?: string };
    if (data.sha) appVersion = data.sha;
  }
} catch {
  // keep "dev" — the banner stays hidden for local builds
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
};

export default nextConfig;
