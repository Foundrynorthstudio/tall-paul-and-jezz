import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function run(script) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, script)], {
      cwd: root,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${script} exited ${code}`));
    });
  });
}

async function step(script) {
  try {
    await run(script);
    return true;
  } catch (error) {
    console.error(`${error.message}. Carrying on with the next step.`);
    return false;
  }
}

console.log(`\n=== Sync started ${new Date().toISOString()} ===`);
const spotify = await step("scripts/sync-spotify.mjs");
const tracks = await step("scripts/sync-tracks.mjs");
await step("scripts/sync-paul.mjs");
await step("scripts/sync-beatport.mjs");
await step("scripts/sync-rekordbox.mjs");

if (process.argv.includes("--no-publish")) {
  console.log("--no-publish: data left in place.");
} else if (spotify && tracks) {
  await step("scripts/publish-data.mjs");
} else {
  console.log("Publish skipped: the Spotify or tracks step failed.");
}
console.log(`=== Sync finished ${new Date().toISOString()} ===`);
