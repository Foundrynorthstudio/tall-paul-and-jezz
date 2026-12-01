import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const PORT = 8888;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "playlist-read-private";

function loadEnvFile() {
  if (!existsSync(".env")) return;
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function saveEnvValue(key, value) {
  const lines = existsSync(".env") ? readFileSync(".env", "utf8").split("\n") : [];
  let replaced = false;
  const next = lines.map((line) => {
    if (line.trim().startsWith(`${key}=`)) {
      replaced = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!replaced) {
    if (next.length > 0 && next[next.length - 1] === "") next.pop();
    next.push(`${key}=${value}`, "");
  }
  writeFileSync(".env", next.join("\n"));
}

loadEnvFile();

const clientId = process.env.SPOTIFY_CLIENT_ID || "";
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || "";
if (!clientId || !clientSecret) {
  console.error("Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to .env first.");
  process.exit(1);
}

const state = randomBytes(16).toString("hex");
const authorize = new URL("https://accounts.spotify.com/authorize");
authorize.searchParams.set("client_id", clientId);
authorize.searchParams.set("response_type", "code");
authorize.searchParams.set("redirect_uri", REDIRECT_URI);
authorize.searchParams.set("scope", SCOPE);
authorize.searchParams.set("state", state);

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", REDIRECT_URI);
  if (url.pathname !== "/callback") {
    response.writeHead(404).end();
    return;
  }
  const finish = (status, message) => {
    response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end(message);
    server.close();
  };
  if (url.searchParams.get("state") !== state) {
    finish(400, "State did not match. Run npm run spotify-login again.");
    console.error("State did not match.");
    process.exitCode = 1;
    return;
  }
  const code = url.searchParams.get("code");
  if (!code) {
    finish(400, `Spotify said: ${url.searchParams.get("error") ?? "no code"}`);
    console.error(`Spotify login failed: ${url.searchParams.get("error") ?? "no code"}`);
    process.exitCode = 1;
    return;
  }
  const tokenResponse = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
    }),
  });
  const body = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !body.refresh_token) {
    finish(500, "Token exchange failed. Check the terminal.");
    console.error(`Token exchange failed (${tokenResponse.status}).`);
    process.exitCode = 1;
    return;
  }
  saveEnvValue("SPOTIFY_REFRESH_TOKEN", body.refresh_token);
  finish(200, "Spotify is connected. You can close this tab.");
  console.log("Saved SPOTIFY_REFRESH_TOKEN to .env. The daily sync can now list new playlists.");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Add ${REDIRECT_URI} as a Redirect URI in the Spotify app dashboard if you have not yet.`);
  console.log("Opening Spotify. Log in as Jezz and approve.");
  console.log(authorize.toString());
  spawn("open", [authorize.toString()], { stdio: "ignore", detached: true }).unref();
});
