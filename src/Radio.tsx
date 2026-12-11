import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Link } from "react-router-dom";
import { DUO_NAME, DUO_WEEK_ID, playlists, youtubePlaylistEmbed, youtubeVideoId } from "./data/playlists";
import { eachPlaylistTracks, trackById, tracksFor } from "./data/tracks";
import { duoWeekTrackId } from "./data/week";
import { armPlayer, postToPlayer, widgetMessage } from "./Playlists";
import WaveformSeek from "./WaveformSeek";

export type RadioTrack = {
  videoId: string;
  title: string;
  artists: string;
  artwork: string | null;
  crate: string;
  playlistId?: string;
  trackId?: string;
  durationMs: number;
};

type RadioMode = "latest" | "playlist" | "shuffle" | "track";
type LoopMode = "off" | "song" | "playlist";
type PlayPrompt = "none" | "tap" | "sound";

function duoItems(): RadioTrack[] {
  const crate = DUO_NAME;
  return tracksFor(DUO_WEEK_ID).flatMap((track) => {
    const videoId = youtubeVideoId(track.youtubeMusicUrl);
    if (!videoId) return [];
    return [
      {
        videoId,
        title: track.title,
        artists: track.artists,
        artwork: track.artwork,
        crate,
        playlistId: DUO_WEEK_ID,
        trackId: track.id,
        durationMs: track.durationMs,
      },
    ];
  });
}

function weekFirst(items: RadioTrack[]): RadioTrack[] {
  const videoId = youtubeVideoId(trackById(duoWeekTrackId)?.youtubeMusicUrl ?? null);
  if (!videoId) return items;
  const index = items.findIndex((item) => item.videoId === videoId);
  if (index <= 0) return items;
  return [items[index], ...items.filter((_, itemIndex) => itemIndex !== index)];
}

function holdVolume(frame: HTMLIFrameElement | null, on: boolean) {
  if (!frame) return;
  if (on) {
    postToPlayer(frame, "unMute");
    postToPlayer(frame, "setVolume", [100]);
    return;
  }
  postToPlayer(frame, "mute");
}

function libraryItems(): RadioTrack[] {
  const seen = new Set<string>();
  const items: RadioTrack[] = [];
  for (const { playlistId, tracks } of eachPlaylistTracks()) {
    const crate = playlists.find((row) => row.id === playlistId)?.name ?? "Library";
    for (const track of tracks) {
      const videoId = youtubeVideoId(track.youtubeMusicUrl);
      if (!videoId || seen.has(videoId)) continue;
      seen.add(videoId);
      items.push({
        videoId,
        title: track.title,
        artists: track.artists,
        artwork: track.artwork,
        crate,
        playlistId,
        trackId: track.id,
        durationMs: track.durationMs,
      });
    }
  }
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

export default function Radio({
  soundOn,
  onToggleSound,
  playTrack,
  seekTo,
  applySound,
  onNow,
  onNowTrack,
  onTime,
}: {
  soundOn: boolean;
  onToggleSound?: () => void;
  playTrack: MutableRefObject<(track: RadioTrack, startSeconds?: number, queue?: RadioTrack[]) => void>;
  seekTo: MutableRefObject<(seconds: number) => void>;
  applySound: MutableRefObject<(on: boolean) => void>;
  onNow: (videoId: string) => void;
  onNowTrack?: (track: RadioTrack | null) => void;
  onTime: (seconds: number) => void;
}) {
  const latestQueue = useMemo(() => weekFirst(duoItems()), []);
  const [mode, setMode] = useState<RadioMode>("latest");
  const [queue, setQueue] = useState(latestQueue);
  const [startAt, setStartAt] = useState(0);
  const [nowId, setNowId] = useState(latestQueue[0]?.videoId ?? "");
  const [current, setCurrent] = useState(0);
  const [loop, setLoop] = useState<LoopMode>("off");
  const [minimized, setMinimized] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const queueListRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef(nowId);
  const ignoreUntil = useRef(0);
  const pendingStart = useRef<number | null>(null);
  const armStart = useRef<number | null>(null);
  const loopRef = useRef(loop);
  const queueRef = useRef(latestQueue);
  const loopSongRef = useRef("");
  const goToRef = useRef<(index: number) => void>(() => {});
  const brokenRef = useRef(new Set<string>());
  const soundOnRef = useRef(soundOn);
  const [playing, setPlaying] = useState(false);
  const [prompt, setPrompt] = useState<PlayPrompt>("none");
  const playingRef = useRef(false);
  const forcedMuteRef = useRef(false);
  const watchTimer = useRef<number | null>(null);

  nowRef.current = nowId;
  loopRef.current = loop;
  soundOnRef.current = soundOn;
  const now = queue.find((item) => item.videoId === nowId) ?? queue[0] ?? null;
  const embedQueue = startAt > 0 ? [...queue.slice(startAt), ...queue.slice(0, startAt)] : queue;
  const queueKey = `${mode}:${embedQueue.map((item) => item.videoId).join(",")}`;
  // IDs actually loaded in the iframe right now. Player reports for anything else
  // (e.g. the previous document still reporting during a src swap) are ignored.
  const embedIdsRef = useRef<Set<string>>(new Set());
  embedIdsRef.current = new Set(embedQueue.map((item) => item.videoId));
  const place = queue.findIndex((item) => item.videoId === now?.videoId);
  const position = place < 0 ? 1 : place + 1;
  queueRef.current = queue;
  const weekQueue = latestQueue.map((item) => item.videoId).join(",");
  const onWeek =
    queue.map((item) => item.videoId).join(",") === weekQueue && now?.videoId === latestQueue[0]?.videoId;

  playTrack.current = (track, startSeconds, playlist) => {
    if (!track.videoId) return;
    const items = playlist && playlist.length > 0 ? playlist : [track];
    const index = items.findIndex((item) => item.videoId === track.videoId);
    const safeIndex = index < 0 ? 0 : index;
    const start = Math.max(0, startSeconds ?? 0);
    const sameList =
      items.length === queue.length && items.every((item, itemIndex) => queue[itemIndex]?.videoId === item.videoId);
    if (sameList && track.videoId === nowRef.current) {
      if (startSeconds != null) seek(start);
      return;
    }
    pendingStart.current = start;
    armStart.current = start;
    ignoreUntil.current = Date.now() + 1500;
    if (!sameList) setQueue(items);
    setStartAt(safeIndex);
    setNowId(items[safeIndex]?.videoId ?? track.videoId);
    setCurrent(start);
    setMode(items.length > 1 ? "playlist" : "track");
    if (loopRef.current === "song") loopSongRef.current = items[safeIndex]?.videoId ?? track.videoId;
    brokenRef.current.clear();
  };

  function goTo(index: number) {
    const items = queueRef.current;
    if (items.length === 0) return;
    const next = Math.max(0, Math.min(items.length - 1, index));
    const item = items[next];
    if (!item) return;
    if (loopRef.current === "song") loopSongRef.current = item.videoId;
    if (next === place) {
      replay();
      return;
    }
    ignoreUntil.current = Date.now() + 1500;
    setNowId(item.videoId);
    setCurrent(0);
    if (next === startAt) {
      const frame = frameRef.current;
      armPlayer(frame);
      postToPlayer(frame, "playVideoAt", [0]);
      holdVolume(frame, soundOnRef.current);
      postToPlayer(frame, "playVideo");
      return;
    }
    pendingStart.current = 0;
    armStart.current = null;
    setStartAt(next);
  }

  goToRef.current = goTo;

  function step(delta: number) {
    const count = queue.length;
    if (count === 0 || place < 0) return;
    const next = place + delta;
    if (loop === "playlist") {
      goTo((next + count) % count);
      return;
    }
    if (next < 0 || next >= count) return;
    goTo(next);
  }

  function replay() {
    ignoreUntil.current = Date.now() + 700;
    setCurrent(0);
    const frame = frameRef.current;
    armPlayer(frame);
    postToPlayer(frame, "seekTo", [0, true]);
    holdVolume(frame, soundOnRef.current);
    postToPlayer(frame, "playVideo");
  }

  function clearWatch() {
    if (watchTimer.current != null) window.clearTimeout(watchTimer.current);
    watchTimer.current = null;
  }

  /** Browsers (mostly mobile) can refuse playback started outside the YouTube frame. */
  function watchPlayback(afterTap: boolean) {
    clearWatch();
    watchTimer.current = window.setTimeout(() => {
      watchTimer.current = null;
      if (playingRef.current) return;
      if (!afterTap) {
        setPrompt("tap");
        return;
      }
      const frame = frameRef.current;
      forcedMuteRef.current = true;
      postToPlayer(frame, "mute");
      postToPlayer(frame, "playVideo");
      setPrompt("sound");
    }, 1500);
  }

  function pressPlay() {
    const frame = frameRef.current;
    if (!frame) return;
    armPlayer(frame);
    if (prompt === "sound") {
      forcedMuteRef.current = false;
      postToPlayer(frame, "unMute");
      postToPlayer(frame, "setVolume", [100]);
      setPrompt("none");
      return;
    }
    if (playing) {
      clearWatch();
      postToPlayer(frame, "pauseVideo");
      return;
    }
    forcedMuteRef.current = false;
    holdVolume(frame, soundOnRef.current);
    postToPlayer(frame, "playVideo");
    setPrompt("none");
    watchPlayback(true);
  }

  function cycleLoop() {
    const next: LoopMode = loop === "off" ? "song" : loop === "song" ? "playlist" : "off";
    if (next === "song") loopSongRef.current = nowRef.current;
    setLoop(next);
    postToPlayer(frameRef.current, "setLoop", [next === "playlist"]);
  }

  useEffect(() => {
    onNow(nowId);
  }, [nowId, onNow]);

  useEffect(() => {
    onNowTrack?.(now);
  }, [now, onNowTrack]);

  useEffect(() => {
    onTime(current);
  }, [current, onTime]);

  useEffect(() => {
    const start = pendingStart.current ?? 0;
    pendingStart.current = null;
    setCurrent(start);
    clearWatch();
    playingRef.current = false;
    forcedMuteRef.current = false;
    setPlaying(false);
    setPrompt("none");
  }, [queueKey]);

  useEffect(() => clearWatch, []);

  // Global keyboard shortcuts when not editing inputs
  const pressPlayRef = useRef(pressPlay);
  const stepRef = useRef(step);
  const toggleSoundRef = useRef(onToggleSound);
  pressPlayRef.current = pressPlay;
  stepRef.current = step;
  toggleSoundRef.current = onToggleSound;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
        if (event.code === "Space" && (tag === "BUTTON" || tag === "A" || target.getAttribute("role") === "slider")) {
          return;
        }
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Space") {
        event.preventDefault();
        pressPlayRef.current();
      } else if (event.shiftKey && event.key === "ArrowRight") {
        event.preventDefault();
        stepRef.current(1);
      } else if (event.shiftKey && event.key === "ArrowLeft") {
        event.preventDefault();
        stepRef.current(-1);
      } else if (event.key === "m" || event.key === "M") {
        toggleSoundRef.current?.();
      } else if (event.key === "Escape") {
        setQueueOpen(false);
        setVideoOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function skipBroken(videoId: string) {
      if (!videoId || brokenRef.current.has(videoId)) return;
      brokenRef.current.add(videoId);
      const items = queueRef.current;
      const at = items.findIndex((item) => item.videoId === videoId);
      let next = items.findIndex((item, index) => index > at && !brokenRef.current.has(item.videoId));
      if (next < 0 && loopRef.current === "playlist") {
        next = items.findIndex((item) => !brokenRef.current.has(item.videoId));
      }
      if (next >= 0 && items[next]?.videoId !== videoId) goToRef.current(next);
    }
    function apply(frame: HTMLIFrameElement, ready = false) {
      armPlayer(frame);
      holdVolume(frame, soundOnRef.current);
      postToPlayer(frame, "playVideo");
      if (ready && armStart.current != null && armStart.current > 0.25) {
        ignoreUntil.current = Date.now() + 1200;
        postToPlayer(frame, "seekTo", [armStart.current, true]);
        armStart.current = null;
      }
    }
    function onMessage(event: MessageEvent) {
      const frame = frameRef.current;
      if (!frame) return;
      if (event.origin !== "https://www.youtube-nocookie.com") return;
      if (event.source !== frame.contentWindow) return;
      const data = widgetMessage(event.data);
      if (data?.event === "onReady") apply(frame, true);
      const info = data?.info;
      if (data?.event === "onError") {
        const code = typeof info === "number" ? info : 0;
        if (code === 2 || code === 5 || code === 100 || code === 101 || code === 150) skipBroken(nowRef.current);
        return;
      }
      const state =
        data?.event === "onStateChange" && typeof info === "number"
          ? info
          : info && typeof info === "object" && typeof info.playerState === "number"
            ? info.playerState
            : null;
      if (state != null) {
        const on = state === 1 || state === 3;
        playingRef.current = on;
        setPlaying(on);
        if (on) setPrompt((value) => (value === "tap" ? "none" : value));
      }
      if (data?.event === "onStateChange" && soundOnRef.current && !forcedMuteRef.current) {
        holdVolume(frame, true);
      }
      if (data?.event === "onStateChange" && info === 0) {
        if (loopRef.current === "song") {
          ignoreUntil.current = Date.now() + 700;
          postToPlayer(frame, "seekTo", [0, true]);
          holdVolume(frame, soundOnRef.current);
          postToPlayer(frame, "playVideo");
        } else if (loopRef.current === "playlist") {
          const items = queueRef.current;
          const at = items.findIndex((item) => item.videoId === nowRef.current);
          if (at < 0 || at >= items.length - 1) goToRef.current(0);
        }
      }
      if (typeof info === "number" && Number.isFinite(info)) {
        if (data?.event !== "onStateChange" && Date.now() >= ignoreUntil.current) setCurrent(info);
        return;
      }
      if (!info || typeof info !== "object") return;
      const videoId = typeof info.videoData?.video_id === "string" ? info.videoData.video_id : null;
      if (videoId && videoId !== nowRef.current) {
        if (loopRef.current === "song" && loopSongRef.current && videoId !== loopSongRef.current) {
          postToPlayer(frame, "loadVideoById", [loopSongRef.current, 0]);
          holdVolume(frame, soundOnRef.current);
          postToPlayer(frame, "playVideo");
          return;
        }
        if (embedIdsRef.current.has(videoId)) setNowId(videoId);
      }
      if (typeof info.currentTime === "number" && Date.now() >= ignoreUntil.current) {
        setCurrent(info.currentTime);
      }
    }
    window.addEventListener("message", onMessage);
    const videoTimer = window.setInterval(() => {
      const frame = frameRef.current;
      armPlayer(frame);
      postToPlayer(frame, "getVideoData");
    }, 1000);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(videoTimer);
    };
  }, []);

  useEffect(() => {
    forcedMuteRef.current = false;
    setPrompt((value) => (value === "sound" ? "none" : value));
    holdVolume(frameRef.current, soundOn);
  }, [soundOn]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const frame = frameRef.current;
      armPlayer(frame);
      postToPlayer(frame, "getCurrentTime");
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!queueOpen) return;
    const activeRow = queueListRef.current?.querySelector<HTMLElement>(".is-on");
    activeRow?.scrollIntoView({ block: "nearest" });
  }, [queueOpen, place]);

  function load(next: RadioTrack[], nextMode: RadioMode) {
    pendingStart.current = null;
    armStart.current = null;
    setMode(nextMode);
    setQueue(next);
    setStartAt(0);
    setNowId(next[0]?.videoId ?? "");
    setCurrent(0);
    brokenRef.current.clear();
  }

  function seek(seconds: number) {
    ignoreUntil.current = Date.now() + 700;
    setCurrent(seconds);
    postToPlayer(frameRef.current, "seekTo", [seconds, true]);
  }

  seekTo.current = seek;

  applySound.current = (on) => {
    const frame = frameRef.current;
    if (!frame) return;
    armPlayer(frame);
    holdVolume(frame, on);
    postToPlayer(frame, "playVideo");
  };

  const kicker = mode === "shuffle" ? "Shuffle library" : onWeek ? "Track of the week" : "On the radio";
  const playlistLabel = mode === "shuffle" ? "Shuffle library" : now?.crate || DUO_NAME;
  const trackHref =
    now?.playlistId && now.trackId
      ? `/playlists?crate=${encodeURIComponent(now.playlistId)}&track=${encodeURIComponent(now.trackId)}`
      : "";

  const length = now && now.durationMs > 0 ? now.durationMs / 1000 : 0;
  const miniClock = length > 0 ? `${tuneClock(current)} / ${tuneClock(length)}` : tuneClock(current);

  if (!now) return null;

  return (
    <aside
      className={`radio-dock${minimized ? " is-mini" : ""}${playing ? " is-playing" : ""}`}
      aria-label="Radio player"
    >
      {/* Minimized floating pill vs Expanded floating studio console */}
      {minimized ? (
        <div className="dock-mini-pill">
          <button
            type="button"
            className={prompt !== "none" ? "dock-play-btn is-sm is-prompt" : "dock-play-btn is-sm"}
            aria-pressed={playing}
            aria-label={prompt === "sound" ? "Turn the sound on" : playing ? "Pause" : "Play"}
            onClick={pressPlay}
          >
            {playing && prompt !== "sound" ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div className="dock-mini-meta">
            <span className="dock-mini-title">{now.title}</span>
            <span className="dock-mini-clock">{miniClock}</span>
          </div>
          <button
            type="button"
            className="dock-chip"
            aria-expanded={false}
            onClick={() => setMinimized(false)}
          >
            Expand
          </button>
        </div>
      ) : (
        <div className="dock-console">
          <div className="dock-track">
            {now.artwork ? (
              <img className="dock-art" src={now.artwork} alt="" />
            ) : (
              <span className="dock-art is-empty" aria-hidden="true" />
            )}
            <div className="dock-track-copy">
              <p className="dock-kicker">
                <span className={playing ? "dock-led is-live" : "dock-led"} aria-hidden="true" />
                {kicker} · {playlistLabel}
              </p>
              <p className="dock-title">
                {trackHref ? <Link to={trackHref}>{now.title}</Link> : now.title}
              </p>
              <p className="dock-artist">{now.artists}</p>
            </div>
          </div>

          <div className="dock-center">
            <div className="dock-transport">
              <button
                type="button"
                className="dock-icon-btn"
                aria-label="Previous track"
                onClick={() => step(-1)}
                disabled={place <= 0 && loop !== "playlist"}
              >
                <PrevIcon />
              </button>
              <button
                type="button"
                className={prompt !== "none" ? "dock-play-btn is-prompt" : "dock-play-btn"}
                aria-pressed={playing}
                aria-label={prompt === "sound" ? "Turn the sound on" : playing ? "Pause" : "Play"}
                onClick={pressPlay}
              >
                {playing && prompt !== "sound" ? <PauseIcon /> : <PlayIcon />}
                {prompt === "sound" ? (
                  <span className="dock-prompt-label">Tap for sound</span>
                ) : prompt === "tap" ? (
                  <span className="dock-prompt-label">Tap to play</span>
                ) : null}
              </button>
              <button
                type="button"
                className="dock-icon-btn"
                aria-label="Next track"
                onClick={() => step(1)}
                disabled={place < 0 || (place >= queue.length - 1 && loop !== "playlist")}
              >
                <NextIcon />
              </button>
              <button type="button" className="dock-icon-btn" aria-label="Replay track" onClick={replay}>
                <ReplayIcon />
              </button>
              <button
                type="button"
                className={loop !== "off" ? "dock-icon-btn is-on" : "dock-icon-btn"}
                aria-pressed={loop !== "off"}
                aria-label={
                  loop === "song" ? "Looping this song" : loop === "playlist" ? "Looping this playlist" : "Loop off"
                }
                title={loop === "song" ? "Loop song" : loop === "playlist" ? "Loop playlist" : "Loop off"}
                onClick={cycleLoop}
              >
                <LoopIcon />
                {loop !== "off" ? <span className="dock-loop-tag">{loop === "song" ? "1" : "ALL"}</span> : null}
              </button>
            </div>
            <div className="dock-wave-wrap">
              <WaveformSeek
                videoId={now.videoId}
                currentTime={current}
                duration={length}
                onSeek={seek}
                variant="dark"
                compact
              />
            </div>
          </div>

          <div className="dock-utils">
            <button
              type="button"
              className={mode === "shuffle" ? "dock-chip is-on" : "dock-chip"}
              aria-pressed={mode === "shuffle"}
              onClick={() =>
                load(mode === "shuffle" ? latestQueue : libraryItems(), mode === "shuffle" ? "latest" : "shuffle")
              }
            >
              Shuffle
            </button>
            <button
              type="button"
              className={queueOpen ? "dock-chip is-on" : "dock-chip"}
              aria-expanded={queueOpen}
              onClick={() => {
                setQueueOpen((open) => !open);
                setVideoOpen(false);
              }}
            >
              Queue {String(position).padStart(2, "0")}/{String(queue.length).padStart(2, "0")}
            </button>
            <button
              type="button"
              className={videoOpen ? "dock-chip is-on" : "dock-chip"}
              aria-expanded={videoOpen}
              onClick={() => {
                setVideoOpen((open) => !open);
                setQueueOpen(false);
              }}
            >
              Video
            </button>
            <button
              type="button"
              className="dock-chip is-quiet"
              aria-expanded
              aria-label="Minimise player"
              onClick={() => {
                setQueueOpen(false);
                setVideoOpen(false);
                setMinimized(true);
              }}
            >
              —
            </button>
          </div>
        </div>
      )}

      {/* Always-mounted YouTube iframe — revealed cleanly below the dock when Video peek is toggled */}
      <div className={videoOpen && !minimized ? "dock-video-popover is-open" : "dock-video-popover"}>
        <div className="dock-popover-head">
          <span className="dock-mono-label">YOUTUBE DECK · LIVE</span>
          <button
            type="button"
            className="dock-chip"
            onClick={() => setVideoOpen(false)}
            aria-label="Hide video"
          >
            Hide
          </button>
        </div>
        <div className="dock-video-frame">
          <iframe
            ref={frameRef}
            title={`${now.title} on YouTube`}
            src={youtubePlaylistEmbed(
              embedQueue.map((item) => item.videoId),
              window.location.origin,
            )}
            allow="autoplay; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            onLoad={() => {
              const frame = frameRef.current;
              if (!frame) return;
              armPlayer(frame);
              holdVolume(frame, soundOnRef.current);
              postToPlayer(frame, "playVideo");
              if (armStart.current != null && armStart.current > 0.25) {
                ignoreUntil.current = Date.now() + 1200;
                postToPlayer(frame, "seekTo", [armStart.current, true]);
                armStart.current = null;
              }
              watchPlayback(false);
            }}
          />
        </div>
      </div>

      {/* Expandable Up-Next Queue Drawer */}
      {queueOpen && !minimized ? (
        <div className="dock-queue-drawer" role="region" aria-label="Up next queue">
          <div className="dock-popover-head">
            <div>
              <span className="dock-mono-label is-red">UP NEXT · {playlistLabel}</span>
              <span className="dock-mono-muted">
                {" "}
                · {position} / {queue.length}
              </span>
            </div>
            <div className="dock-queue-head-actions">
              <button
                type="button"
                className={mode === "shuffle" ? "dock-chip is-on" : "dock-chip"}
                aria-pressed={mode === "shuffle"}
                onClick={() =>
                  load(mode === "shuffle" ? latestQueue : libraryItems(), mode === "shuffle" ? "latest" : "shuffle")
                }
              >
                {mode === "shuffle" ? "Back to crate" : "Shuffle all"}
              </button>
              <button type="button" className="dock-chip" onClick={() => setQueueOpen(false)}>
                Close
              </button>
            </div>
          </div>
          <div className="dock-queue-list" ref={queueListRef}>
            {queue.map((item, index) => {
              const active = index === place;
              const secs = item.durationMs > 0 ? item.durationMs / 1000 : 0;
              return (
                <button
                  key={`${item.trackId ?? item.videoId}-${index}`}
                  type="button"
                  className={active ? "dock-queue-row is-on" : "dock-queue-row"}
                  aria-current={active ? "true" : undefined}
                  onClick={() => goTo(index)}
                >
                  <span className="dock-queue-idx">{String(index + 1).padStart(2, "0")}</span>
                  {item.artwork ? (
                    <img className="dock-queue-art" src={item.artwork} alt="" />
                  ) : (
                    <span className="dock-queue-art is-empty" aria-hidden="true" />
                  )}
                  <span className="dock-queue-meta">
                    <span className="dock-queue-title">{item.title}</span>
                    <span className="dock-queue-artist">{item.artists}</span>
                  </span>
                  {secs > 0 ? <span className="dock-queue-dur">{tuneClock(secs)}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function tuneClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

function PlayIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
    </svg>
  );
}

function PrevIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" fill="currentColor" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" fill="currentColor" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 5V2L7 6l5 4V7a5 5 0 1 1-4.6 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LoopIcon() {
  return (
    <svg className="radio-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M17 7H8a4 4 0 0 0 0 8h1M7 17h9a4 4 0 0 0 0-8h-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M14 4l3 3-3 3M10 20l-3-3 3-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
