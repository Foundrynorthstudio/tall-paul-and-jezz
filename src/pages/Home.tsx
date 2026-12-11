import { Link } from "react-router-dom";
import { gigs } from "../data/gigs";
import { paulYoutubeUrl } from "../data/paul";
import { playlists, youtubeVideoId } from "../data/playlists";
import { weekTrackIds } from "../data/week";
import { trackById, eachPlaylistTracks, tracksFor, type CrateTrack } from "../data/tracks";
import type { RadioTrack } from "../Radio";
import { WeekBoard } from "./Week";

export default function Home({
  nowVideoId,
  nowTrack,
  onPlayTrack,
}: {
  nowVideoId: string;
  nowTrack?: RadioTrack | null;
  onPlayTrack: (track: RadioTrack, startSeconds?: number, queue?: RadioTrack[]) => void;
}) {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-inner">
          <div className="hero-eyebrow-row">
            <p className="mono-meta">GLASGOW · HOUSE &amp; TECHNO · EST. ON THE DANCEFLOOR</p>
            {nowTrack ? (
              <Link
                className="on-air-pill"
                to={
                  nowTrack.playlistId && nowTrack.trackId
                    ? `/playlists?crate=${encodeURIComponent(nowTrack.playlistId)}&track=${encodeURIComponent(nowTrack.trackId)}`
                    : "/playlists"
                }
              >
                <span className="on-air-dot" aria-hidden="true" />
                <span>ON AIR: {nowTrack.title}</span>
              </Link>
            ) : null}
          </div>

          <div className="hero-split">
            <div className="hero-copy-col">
              <h1 className="wordmark">
                <span className="wordmark-line">
                  <span>Tall</span> <span>Paul</span>
                </span>
                <span className="wordmark-line">
                  <span className="and">And</span> <span>Jezz</span>
                </span>
              </h1>
              <p className="hero-line">
                <span>Helping you</span> <span>cut mad</span>{" "}
                <span className="hit">
                  shape
                  <span className="mark">
                    s<span className="copy">©</span>
                  </span>
                  .
                </span>
              </p>
              <p className="hero-sub">
                Fifty tracks apiece from Tall Paul (YouTube Music) and Jezz (Spotify). The best rise to
                the joint set — stream live from the dark deck above.
              </p>
              <div className="hero-actions">
                <Link className="btn-pill is-primary" to="/playlists">
                  Explore crates →
                </Link>
                <Link className="btn-pill is-outline" to="/gigs">
                  2027 World Tour
                </Link>
              </div>
            </div>

            <div className="hero-art-frame">
              <img
                className="hero-art"
                src="/brand/hero.jpg"
                alt="Tall Paul and Jezz, two silhouettes in headphones."
              />
              <span className="hero-art-caption">TALL PAUL &amp; JEZZ · GLASGOW</span>
            </div>
          </div>
        </div>
      </section>

      <section className="band-alt week-band" aria-label="Tracks of the week">
        <div className="wrap">
          <WeekBoard nowVideoId={nowVideoId} onPlayTrack={onPlayTrack} />
        </div>
      </section>

      <section className="block tour-teaser" aria-labelledby="tour-teaser-title">
        <div className="wrap">
          <div className="section-head-row">
            <div>
              <p className="kicker">2027 World Tour · {gigs.length} Cities</p>
              <h2 className="section-title" id="tour-teaser-title">
                On the road
              </h2>
            </div>
            <Link className="text-arrow-link" to="/gigs">
              Full schedule &amp; holds →
            </Link>
          </div>
          <ol className="teaser-tour-list">
            {gigs.slice(0, 5).map((gig) => (
              <li key={gig.id}>
                <Link className="teaser-tour-row" to="/gigs">
                  <span className="mono-meta">
                    {gig.weekday.slice(0, 3).toUpperCase()} {gig.day} {gig.month} 2027
                  </span>
                  <span className="teaser-tour-city">{gig.city}</span>
                  <span className="teaser-tour-place">{gig.place}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}

export function About({
  profileUrl,
  nowVideoId,
  onPlayTrack,
}: {
  profileUrl: string;
  nowVideoId: string;
  onPlayTrack: (track: RadioTrack, startSeconds?: number, queue?: RadioTrack[]) => void;
}) {
  const ten = jezzTopTen();
  const listed = ten.filter((track): track is CrateTrack => track !== null);
  const runtimeMs = listed.reduce((sum, track) => sum + track.durationMs, 0);
  return (
    <section className="block" id="about" aria-labelledby="about-title">
      <div className="wrap">
        <div className="section-head-row">
          <div>
            <p className="kicker">Glasgow · Origin Story</p>
            <h1 className="section-title" id="about-title">
              About
            </h1>
          </div>
          <p className="mono-meta">DOOM DOOM DOOM DOOM</p>
        </div>

        <article className="about-group">
          <div className="about-group-media">
            <img src="/brand/hero.jpg" alt="Tall Paul and Jezz, two silhouettes in headphones." />
          </div>
          <div className="about-copy">
            <p className="kicker">The Duo</p>
            <h2 className="profile-name">
              Tall Paul <span className="and">and</span> Jezz
            </h2>
            <p className="about-statement">
              House and techno. Tall Paul and Jezz curate the crates. Fifty tracks apiece, and the best
              rise to the top of the joint set.
            </p>
          </div>
        </article>

        <div className="about-pair">
          <div className="about-col">
            <article className="profile">
              <div className="profile-frame">
                <img src="/brand/about-paul.jpg" alt="Tall Paul, silhouette with headphones around his neck." />
              </div>
              <div className="profile-body">
                <p className="kicker">Curator 01 · YouTube Music</p>
                <h2 className="profile-name">Tall Paul</h2>
                <p>Tall Paul builds his crates on YouTube Music.</p>
                <a className="profile-link" href={paulYoutubeUrl} target="_blank" rel="noreferrer">
                  Tall Paul on YouTube →
                </a>
              </div>
            </article>
          </div>
          <div className="about-col">
            <article className="profile">
              <div className="profile-frame">
                <img src="/brand/about-jezz.jpg" alt="Jezz, silhouette with headphones on and glasses." />
              </div>
              <div className="profile-body">
                <p className="kicker">Curator 02 · Spotify</p>
                <h2 className="profile-name">Jezz</h2>
                <p>Jezz builds his crates on Spotify.</p>
                <p>
                  For me it&apos;s all about cutting mad shapes on the dance floor whilst being on the right side of
                  f*cked. I enjoy it myself, I enjoy it even more with friends. I listen to music to
                  build playlists. Repeat, over and over, learn the track - the favourites become
                  memorised. Doom doom doom doom....Always with a big night out in mind when
                  listening. Glasgow is where I went clubbing as a student, and where I met Tall
                  Paul....doom doom doom doom
                </p>
                {profileUrl ? (
                  <a className="profile-link" href={profileUrl} target="_blank" rel="noreferrer">
                    Jezz on Spotify →
                  </a>
                ) : null}
              </div>
            </article>
          </div>
        </div>

        {ten.length > 0 ? (
          <div className="jezz-top">
            <div className="section-head-row">
              <div>
                <p className="kicker">Jezz&apos;s Selections</p>
                <h2 className="section-title is-sub">Top 10</h2>
              </div>
              <p className="mono-meta">
                {listed.length} {listed.length === 1 ? "track" : "tracks"}
                {runtimeMs ? ` · ${formatTuneTime(runtimeMs)}` : ""}
              </p>
            </div>
            <ol className="top-list">
              {ten.map((track, index) =>
                track ? (
                  <TopCell
                    key={track.id}
                    track={track}
                    rank={index + 1}
                    active={nowVideoId !== "" && youtubeVideoId(track.youtubeMusicUrl) === nowVideoId}
                    onPlay={onPlayTrack}
                  />
                ) : (
                  <ComingSoon key={`soon-${index + 1}`} rank={index + 1} />
                ),
              )}
            </ol>
          </div>
        ) : null}
      </div>
    </section>
  );
}

const CHANGE_ID = "6dMZduF6Qs2WiSzQs7gqk5";
const RIP_IT_UP_ID = "0rivtQllV53TOaMlPIkKsx";
const NEVER_B_MINE_ID = "0bp1n629hFdAlF6CMl4WnD";
const CRAVE_YOU_ID = "5mdzg7ZwebXNb90LPRusAs";
const FLYING_AWAY_ID = "0GxkWCaowNJxbaCdrcAPFe";
const HEAVEN_ID = "030VTvfbjjn3Lnrif6tLcy";

const SPACE_COWBOY: CrateTrack = {
  id: "4SauVG68Oqmznmm04IQ0rm",
  isrc: "GBBBL9500001",
  title: "Space Cowboy (Classic Radio)",
  artists: "Jamiroquai, David Morales",
  durationMs: 243913,
  artwork: "https://i.scdn.co/image/ab67616d00001e02449878b23d93b2772906f48c",
  spotifyUrl: "https://open.spotify.com/track/4SauVG68Oqmznmm04IQ0rm",
  appleUrl: null,
  youtubeMusicUrl: "https://music.youtube.com/watch?v=IV8ujbsIJgk",
  fieldNote: "",
  timedNotes: [],
};

const BE_YOUR_GIRL: CrateTrack = {
  id: "3zp3Mq8krAb1067UL94zJq",
  isrc: null,
  title: "BE YOUR GIRL - KAYTRANADA REMIX",
  artists: "Teedra Moses, KAYTRANADA",
  durationMs: 268087,
  artwork: "https://i.scdn.co/image/ab67616d0000b2732c540a9b80a0a61d1541d6ab",
  spotifyUrl: "https://open.spotify.com/track/3zp3Mq8krAb1067UL94zJq",
  appleUrl: null,
  youtubeMusicUrl: "https://music.youtube.com/watch?v=2OooRsERqyY",
  fieldNote: "",
  timedNotes: [],
};

const PRADA: CrateTrack = {
  id: "59NraMJsLaMCVtwXTSia8i",
  isrc: "GBCEN2300147",
  title: "Prada",
  artists: "cassö, RAYE, D-Block Europe",
  durationMs: 132359,
  artwork: "https://i.scdn.co/image/ab67616d0000b273e4b7dccdfd54375ded9ccc5c",
  spotifyUrl: "https://open.spotify.com/track/59NraMJsLaMCVtwXTSia8i",
  appleUrl: null,
  youtubeMusicUrl: "https://music.youtube.com/watch?v=zFMYL0XQ3lA",
  fieldNote: "",
  timedNotes: [],
};

function playlistIdForTrack(id: string): string {
  for (const { playlistId, tracks } of eachPlaylistTracks()) {
    if (tracks.some((track) => track.id === id)) return playlistId;
  }
  return "";
}

function jezzTopTen(): (CrateTrack | null)[] {
  const crave = trackById(CRAVE_YOU_ID);
  const slots: (CrateTrack | null)[] = [
    trackById(weekTrackIds.jezz) ?? null,
    SPACE_COWBOY,
    trackById(BE_YOUR_GIRL.id) ?? BE_YOUR_GIRL,
    trackById(CHANGE_ID) ?? null,
    trackById(RIP_IT_UP_ID) ?? null,
    trackById(NEVER_B_MINE_ID) ?? null,
    crave
      ? {
          ...crave,
          artwork:
            crave.artwork ??
            "https://i.scdn.co/image/ab67616d0000b273bb0ba14641d1c0b6b61a5234",
        }
      : null,
    PRADA,
    trackById(FLYING_AWAY_ID) ?? null,
    trackById(HEAVEN_ID) ?? null,
  ];
  while (slots.length < 10) slots.push(null);
  return slots;
}

function ComingSoon({ rank }: { rank: number }) {
  return (
    <li>
      <div className="top-row is-soon">
        <span className="top-rank">{String(rank).padStart(2, "0")}</span>
        <span className="top-cover" aria-hidden="true" />
        <span className="top-info">
          <span className="track-title">Coming soon</span>
        </span>
      </div>
    </li>
  );
}

function TopCell({
  track,
  rank,
  active,
  onPlay,
}: {
  track: CrateTrack;
  rank: number;
  active: boolean;
  onPlay: (track: RadioTrack, startSeconds?: number, queue?: RadioTrack[]) => void;
}) {
  const videoId = youtubeVideoId(track.youtubeMusicUrl);
  const duration = track.durationMs > 0 ? formatTuneTime(track.durationMs) : "";
  const copy = (
    <>
      <span className="top-rank">{String(rank).padStart(2, "0")}</span>
      {track.artwork ? (
        <img className="top-cover" src={track.artwork} alt="" />
      ) : (
        <span className="top-cover" aria-hidden="true" />
      )}
      <span className="top-info">
        <span className="track-title">{track.title}</span>
        {track.artists ? <span className="track-artists">{track.artists}</span> : null}
      </span>
      <span className="top-right">
        {duration ? <span className="mono-meta">{duration}</span> : null}
        <span className="top-play-pill">{active ? "Playing" : videoId ? "Play" : "Spotify"}</span>
      </span>
    </>
  );
  if (!videoId) {
    return (
      <li>
        <a className="top-row" href={track.spotifyUrl} target="_blank" rel="noreferrer">
          {copy}
        </a>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        className={active ? "top-row is-on" : "top-row"}
        aria-pressed={active}
        onClick={() => {
          const playlistId = playlistIdForTrack(track.id);
          const playlist = playlists.find((row) => row.id === playlistId);
          const queue = (playlist ? tracksFor(playlist.id) : []).flatMap((item) => {
            const id = youtubeVideoId(item.youtubeMusicUrl);
            if (!id) return [];
            return [
              {
                videoId: id,
                title: item.title,
                artists: item.artists,
                artwork: item.artwork,
                crate: playlist?.name ?? "Top 10",
                playlistId: playlist?.id,
                trackId: item.id,
                durationMs: item.durationMs,
              },
            ];
          });
          const radio = queue.find((item) => item.trackId === track.id) ?? {
            videoId,
            title: track.title,
            artists: track.artists,
            artwork: track.artwork,
            crate: playlist?.name ?? "Top 10",
            playlistId,
            trackId: track.id,
            durationMs: track.durationMs,
          };
          onPlay(radio, undefined, queue);
        }}
      >
        {copy}
      </button>
    </li>
  );
}

function formatTuneTime(ms: number): string {
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
