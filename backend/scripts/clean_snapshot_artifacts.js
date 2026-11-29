import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");

const pathsToRemove = [
  path.join(repoRoot, "web", "dist"),
  path.join(repoRoot, "mobile", "dist"),
  path.join(repoRoot, "backend", "dist"),
];

const applyCleanup = process.argv.includes("--apply");

console.log(`SNAPSHOT_CLEANUP_MODE=${applyCleanup ? "APPLY" : "REPORT_ONLY"}`);
if (!applyCleanup) {
  console.log("SNAPSHOT_CLEANUP_NOT_APPLIED=1");
  console.log("To remove only the three generated dist paths, run this script with the explicit --apply flag.");
}

for (const target of pathsToRemove) {
  if (!applyCleanup) {
    if (fs.existsSync(target)) {
      console.log(`WOULD_REMOVE ${path.relative(repoRoot, target).replace(/\\/g, "/")}`);
    }
    continue;
  }

  try {
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
      console.log(`OK removed ${path.relative(repoRoot, target).replace(/\\/g, "/")}`);
    }
  } catch (error) {
    console.warn(`WARN failed to remove ${path.relative(repoRoot, target).replace(/\\/g, "/")}: ${String(error?.message || error)}`);
  }
}

