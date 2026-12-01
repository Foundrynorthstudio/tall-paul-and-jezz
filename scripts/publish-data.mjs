import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bin = dirname(process.execPath);
const dryRun = process.argv.includes("--dry-run");
const DATA_FILE = /^src\/data\/[^/]+\.json$/;

function run(command, args, { quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}` },
  });
  if (result.error) throw result.error;
  return { code: result.status ?? 1, out: (result.stdout ?? "").trimEnd(), err: (result.stderr ?? "").trim() };
}

function git(...args) {
  return run("git", args, { quiet: true });
}

function skip(reason) {
  console.log(`Publish skipped: ${reason}`);
  process.exit(0);
}

function fail(reason) {
  console.error(`Publish stopped: ${reason}`);
  process.exit(1);
}

const branch = git("rev-parse", "--abbrev-ref", "HEAD").out;
if (branch !== "main") skip(`on branch ${branch || "unknown"}, not main.`);

if (git("fetch", "--quiet", "origin", "main").code !== 0) fail("could not fetch origin/main.");
const head = git("rev-parse", "HEAD").out;
const remote = git("rev-parse", "origin/main").out;
if (head !== remote) skip("local main and origin/main differ. Push or pull by hand first.");

const changed = git("status", "--porcelain", "--untracked-files=all")
  .out.split("\n")
  .filter(Boolean)
  .map((line) => line.slice(3).replace(/^"|"$/g, ""));
if (changed.length === 0) skip("no changes.");
const other = changed.filter((path) => !DATA_FILE.test(path));
if (other.length > 0) {
  skip(`code changes present (${other.slice(0, 5).join(", ")}${other.length > 5 ? ", ..." : ""}).`);
}

console.log(`Data changed: ${changed.join(", ")}`);
if (dryRun) {
  console.log("Dry run: would build, commit these files, push main, and deploy to Cloudflare Pages.");
  process.exit(0);
}

if (run(join(bin, "npm"), ["run", "build"]).code !== 0) fail("build failed. Files are left in place.");

const day = new Date().toISOString().slice(0, 10);
if (git("add", "--", ...changed).code !== 0) fail("git add failed.");
const commit = git("commit", "-m", `Daily sync ${day}`, "--", ...changed);
if (commit.code !== 0) fail(`git commit failed: ${commit.err.slice(0, 200)}`);
const push = git("push", "origin", "main");
if (push.code !== 0) fail(`git push failed: ${push.err.slice(0, 200)}`);
console.log(`Pushed Daily sync ${day}.`);

const deploy = run(join(bin, "npx"), [
  "--yes",
  "wrangler",
  "pages",
  "deploy",
  "dist",
  "--project-name",
  "tall-paul-and-jezz",
  "--branch",
  "main",
  "--commit-dirty=true",
]);
if (deploy.code !== 0) fail("wrangler deploy failed. The commit is pushed; deploy again by hand.");
console.log("Deployed to Cloudflare Pages.");
