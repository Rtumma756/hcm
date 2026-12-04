// Deploy HCM to Vercel via the connector CLI (project is NOT Git-linked).
// Uploads binary assets with upload_file, inlines text files, then
// creates a production deployment with create_deployment.
// Usage: node scripts/deploy-vercel.mjs
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEAM_ID = "team_RioNrdga3Q1JDQxnbYBPW1HM";
const PROJECT_ID = "prj_ugR8dFbek0V6b67LQrG0t834XIYY";
const VERCEL_CLI = "/opt/hatch/bin/vercel";

const BINARY = new Set([".jpg", ".jpeg", ".png", ".ico", ".webp"]);
// Linux caps a single argv string at 128KB, and create_deployment inlines
// every text file into one --arguments-json argument. Files over this
// threshold are uploaded with upload_file first and referenced by sha
// instead (page.tsx alone is ~92KB in 2.0 — inlining everything trips
// spawn E2BIG).
const INLINE_LIMIT = 32 * 1024;
const EXCLUDE_DIRS = new Set(["node_modules", ".next", ".git", "tests"]);
const EXCLUDE_FILES = new Set(["scripts/deploy-vercel.mjs"]);

function listFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);
    if (entry.isDirectory()) {
      if (!EXCLUDE_DIRS.has(entry.name)) listFiles(full, out);
    } else if (!EXCLUDE_FILES.has(rel)) {
      out.push(rel);
    }
  }
  return out;
}

function callTool(name, args) {
  return new Promise((resolve, reject) => {
    execFile(
      VERCEL_CLI,
      ["call-tool", "--name", name, "--arguments-json", JSON.stringify(args)],
      { maxBuffer: 64 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(`${name} failed: ${stderr || err.message}`));
        try {
          const outer = JSON.parse(stdout);
          const text = outer?.content?.[0]?.text;
          resolve(text ? JSON.parse(text) : outer);
        } catch (e) {
          reject(new Error(`${name} unparsable output: ${stdout.slice(0, 500)}`));
        }
      }
    );
  });
}

const files = listFiles(ROOT).sort();
console.log(`Uploading ${files.length} files...`);
const deploymentFiles = [];
for (const rel of files) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  const ext = path.extname(rel).toLowerCase();
  if (BINARY.has(ext) || buf.length > INLINE_LIMIT) {
    const sha = createHash("sha1").update(buf).digest("hex");
    const res = await callTool("upload_file", {
      teamId: TEAM_ID,
      xVercelDigest: sha,
      contentLength: buf.length,
      requestBody: buf.toString("base64"),
    });
    console.log(`  uploaded ${rel} (${buf.length} bytes, sha ${sha.slice(0, 8)}) ->`, JSON.stringify(res).slice(0, 200));
    deploymentFiles.push({ file: rel, sha, size: buf.length });
  } else {
    deploymentFiles.push({ file: rel, data: buf.toString("utf-8"), encoding: "utf-8" });
  }
}

console.log("Creating production deployment...");
const dep = await callTool("create_deployment", {
  teamId: TEAM_ID,
  requestBody: {
    name: "hcm",
    project: PROJECT_ID,
    target: "production",
    files: deploymentFiles,
  },
});
console.log(JSON.stringify(dep, null, 2));
