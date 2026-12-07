import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PIN = "fbb58eb919247b492e35a38d32336a7f9aa88cc1";
const root = fileURLToPath(new URL("..", import.meta.url));
const checkout = process.argv[2] && resolve(process.argv[2]);
if (!checkout) {
  console.error("Usage: node scripts/prepare-shared-ui.mjs /path/to/vrc-booth-ui");
  process.exit(1);
}

const git = (...args) => execFileSync("git", ["-C", checkout, ...args]);
const manifest = JSON.parse(git("show", `${PIN}:package.json`));
if (manifest.name !== "@vrc-booth/ui" || manifest.version !== "0.0.1") {
  throw new Error("Unexpected shared UI package identity");
}
const localRoot = join(root, ".local-ui");
mkdirSync(localRoot, { recursive: true });
const staged = mkdtempSync(join(localRoot, "stage-"));
try {
  const source = git("archive", "--format=tar", PIN, "src/lib");
  execFileSync("tar", ["-xf", "-", "-C", staged], { input: source });
  const { name, version, type, exports, dependencies, peerDependencies } = manifest;
  writeFileSync(join(staged, "package.json"), JSON.stringify({
    name, version, type, exports, dependencies, peerDependencies, private: true,
  }, null, 2) + "\n");
  const destination = join(localRoot, "package");
  rmSync(destination, { force: true, recursive: true });
  renameSync(staged, destination);
} finally {
  rmSync(staged, { force: true, recursive: true });
}
