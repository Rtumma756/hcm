// Writes public/version.json at build time: the commit this build was made
// from, so a phone on an older open tab can be told a newer version exists.
// Vercel sets VERCEL_GIT_COMMIT_SHA during the build; locally, fall back
// to git. Run via the "prebuild" script (npm runs it before `next build`).
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let sha = (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);
if (!sha) {
  try {
    sha = execSync("git rev-parse --short HEAD", { cwd: root, encoding: "utf8" }).trim();
  } catch {
    sha = "dev";
  }
}
writeFileSync(
  join(root, "public", "version.json"),
  JSON.stringify({ sha, builtAt: new Date().toISOString() }),
);
console.log(`version.json: ${sha}`);
