import { existsSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "src/data/playlists.json";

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

function plain(text) {
  return String(text ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function playlistId(value) {
  const trimmed = String(value ?? "").trim();
  const fromUrl = trimmed.match(/playlist[/:]([A-Za-z0-9]+)/);
  if (fromUrl) return fromUrl[1];
  if (/^[A-Za-z0-9]{10,}$/.test(trimmed)) return trimmed;
  return null;
}

async function enrichExisting(current) {
  const next = [];
  for (const entry of current.playlists ?? []) {
    const id = playlistId(entry.id);
    if (!id) {
      console.warn(`Skipping unrecognised playlist value: ${entry.id}`);
      continue;
    }
    const url = `https://open.spotify.com/playlist/${id}`;
    const response = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
    );
    if (!response.ok) {
      console.warn(`oEmbed ${response.status} for ${id}; keeping the existing name.`);
      next.push({ ...entry, id, url: entry.url || url });
      continue;
    }
    const body = await response.json();
    next.push({
      id,
      name: plain(body.title) || entry.name || "Playlist",
      description: entry.description || "",
      url,
      owner: plain(body.author_name) || entry.owner || "Jezz",
    });
  }
  return {
    userId: current.userId || "",
    playlists: next,
  };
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

async function requestToken(clientId, clientSecret, params) {
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
  });
  if (!response.ok) {
    throw new Error(`Spotify token request failed (${response.status}). Check the app credentials.`);
  }
  return response.json();
}

async function pagePlaylists(firstUrl, accessToken, ownerId) {
  const found = [];
  let url = firstUrl;
  while (url) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Spotify playlist request failed (${response.status}): ${detail}`);
    }
    const body = await response.json();
    for (const item of body.items ?? []) {
      if (!item?.id) continue;
      if (item.owner?.id && item.owner.id !== ownerId) continue;
      found.push({
        id: item.id,
        public: item.public !== false,
        name: plain(item.name) || "Playlist",
        description: plain(item.description),
        url: item.external_urls?.spotify || `https://open.spotify.com/playlist/${item.id}`,
        owner: plain(item.owner?.display_name) || "Jezz",
      });
    }
    url = body.next;
  }
  return found;
}

/** Jezz's own playlists via the refresh token saved by npm run spotify-login. */
async function pullMine(clientId, clientSecret, refreshToken) {
  const token = await requestToken(clientId, clientSecret, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  if (token.refresh_token && token.refresh_token !== refreshToken) {
    saveEnvValue("SPOTIFY_REFRESH_TOKEN", token.refresh_token);
  }
  const meResponse = await fetch("https://api.spotify.com/v1/me", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!meResponse.ok) throw new Error(`Spotify profile request failed (${meResponse.status}).`);
  const me = await meResponse.json();
  const found = await pagePlaylists(
    "https://api.spotify.com/v1/me/playlists?limit=50",
    token.access_token,
    me.id,
  );
  return { userId: me.id, found };
}

async function pullUser(userId, clientId, clientSecret) {
  const token = await requestToken(clientId, clientSecret, { grant_type: "client_credentials" });
  const found = await pagePlaylists(
    `https://api.spotify.com/v1/users/${encodeURIComponent(userId)}/playlists?limit=50`,
    token.access_token,
    userId,
  );
  return { userId, found };
}

/** Keeps every entry on file in place, refreshes names, and puts new public ids on top. */
function mergeCatalog(current, pulled) {
  const byId = new Map(pulled.found.map((entry) => [entry.id, entry]));
  const known = new Set();
  const kept = [];
  for (const entry of current.playlists ?? []) {
    const id = playlistId(entry.id);
    if (!id || known.has(id)) continue;
    known.add(id);
    const fresh = byId.get(id);
    if (fresh && !fresh.public) continue;
    kept.push(
      fresh
        ? {
            ...entry,
            id,
            name: fresh.name || entry.name,
            description: entry.description || fresh.description,
            url: entry.url || fresh.url,
          }
        : entry,
    );
  }
  const added = [];
  for (const entry of pulled.found) {
    if (!entry.public || known.has(entry.id)) continue;
    known.add(entry.id);
    const { public: _public, ...rest } = entry;
    added.push(rest);
  }
  return {
    catalog: { userId: current.userId || pulled.userId, playlists: [...added, ...kept] },
    added,
  };
}

loadEnvFile();

const clientId = process.env.SPOTIFY_CLIENT_ID || "";
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || "";
const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN || "";
const current = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { userId: "", playlists: [] };
const userId = process.env.SPOTIFY_USER_ID || current.userId || "";

let catalog;
let pulled = null;
if (clientId && clientSecret && refreshToken) {
  try {
    pulled = await pullMine(clientId, clientSecret, refreshToken);
  } catch (error) {
    const reason = String(error.message ?? "failed").slice(0, 180);
    console.warn(`Spotify login list failed (${reason}).`);
  }
}
if (!pulled && clientId && clientSecret && userId) {
  try {
    pulled = await pullUser(userId, clientId, clientSecret);
  } catch (error) {
    const reason = String(error.message ?? "failed").slice(0, 180);
    console.warn(`Spotify playlist list failed (${reason}).`);
  }
}

if (pulled) {
  const merged = mergeCatalog(current, pulled);
  catalog = merged.catalog;
  console.log(
    `Pulled ${pulled.found.length} playlists owned by ${pulled.userId}; ${merged.added.length} new.`,
  );
  for (const entry of merged.added) console.log(`New playlist: ${entry.name} (${entry.id})`);
} else if ((current.playlists ?? []).length > 0) {
  if (clientId && clientSecret && !refreshToken) {
    console.warn("No SPOTIFY_REFRESH_TOKEN. Run npm run spotify-login once so new playlists are found.");
  }
  catalog = await enrichExisting(current);
  console.log(`Refreshed titles for ${catalog.playlists.length} playlists via Spotify oEmbed.`);
} else {
  console.error(
    [
      "Nothing to sync yet.",
      "",
      "Either paste Jezz's public playlist URLs into src/data/playlists.json",
      "or create a Spotify app and add this to .env:",
      "",
      "SPOTIFY_CLIENT_ID=",
      "SPOTIFY_CLIENT_SECRET=",
      "SPOTIFY_USER_ID=",
      "",
      "The user id is the last part of open.spotify.com/user/…",
      "Then run npm run spotify again. Only public playlists he owns are written.",
    ].join("\n"),
  );
  process.exit(1);
}

writeFileSync(OUT, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Wrote ${OUT}`);
