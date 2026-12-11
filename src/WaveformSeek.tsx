import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const BARS = 90;

export type WaveNote = { at: number; text: string };

function peaks(videoId: string): number[] {
  let hash = 2166136261;
  for (let index = 0; index < videoId.length; index += 1) {
    hash = Math.imul(hash ^ videoId.charCodeAt(index), 16777619);
  }
  const raw: number[] = [];
  for (let index = 0; index < BARS; index += 1) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    raw.push(0.22 + (((hash >>> 0) % 1000) / 1000) * 0.78);
  }
  return raw.map((value, index) => {
    const prev = raw[index - 1] ?? value;
    const next = raw[index + 1] ?? value;
    return (prev + value * 2 + next) / 4;
  });
}

function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

function noteAt(seconds: number, notes: WaveNote[]): WaveNote | null {
  let matched: WaveNote | null = null;
  for (const note of notes) {
    if (note.at <= seconds + 0.05 && (!matched || note.at >= matched.at)) {
      matched = note;
    }
  }
  return matched;
}

export default function WaveformSeek({
  videoId,
  currentTime,
  duration,
  onSeek,
  notes,
  followPlayhead = false,
  variant = "light",
  compact = false,
}: {
  videoId: string;
  currentTime: number;
  duration: number;
  onSeek: (seconds: number) => void;
  notes?: WaveNote[];
  followPlayhead?: boolean;
  variant?: "light" | "dark";
  compact?: boolean;
}) {
  const bars = useMemo(() => peaks(videoId || "radio"), [videoId]);
  const barsRef = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const timeRef = useRef(currentTime);
  const seekRef = useRef(onSeek);
  timeRef.current = currentTime;
  seekRef.current = onSeek;
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const canSeek = duration > 0;
  const liveRatio = canSeek ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const ratio = dragRatio ?? liveRatio;
  const previewRatio = dragRatio ?? hoverRatio;
  const shownSeconds = (previewRatio ?? liveRatio) * duration;
  const noteSeconds = previewRatio ?? (followPlayhead ? liveRatio : null);
  const activeNote = notes && noteSeconds != null ? noteAt(noteSeconds * duration, notes) : null;

  useEffect(() => {
    const node = barsRef.current;
    if (!node) return;
    function onWheel(event: WheelEvent) {
      if (duration <= 0) return;
      event.preventDefault();
      const step = event.shiftKey ? 10 : 5;
      const direction = event.deltaY > 0 ? 1 : -1;
      const next = Math.min(duration, Math.max(0, timeRef.current + direction * step));
      seekRef.current(next);
    }
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [duration]);

  function ratioFrom(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0) return 0;
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!canSeek) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const next = ratioFrom(event);
    drag.current = next;
    setDragRatio(next);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!canSeek) return;
    const next = ratioFrom(event);
    if (drag.current != null) {
      drag.current = next;
      setDragRatio(next);
      return;
    }
    setHoverRatio(next);
  }

  function onPointerLeave() {
    if (drag.current != null) return;
    setHoverRatio(null);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current == null || !canSeek) return;
    const next = ratioFrom(event);
    drag.current = null;
    setDragRatio(null);
    setHoverRatio(null);
    onSeek(next * duration);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!canSeek) return;
    const step = event.shiftKey ? 10 : 5;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      onSeek(Math.min(duration, currentTime + step));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      onSeek(Math.max(0, currentTime - step));
    }
  }

  const playedFill = variant === "dark" ? "#ffffff" : "var(--ink)";
  const unplayedFill = variant === "dark" ? "#3f3f46" : "#c8c8c4";
  const hoverStroke = variant === "dark" ? "#a1a1aa" : "#71717a";
  const noteStroke = variant === "dark" ? "#f5f5f5" : "var(--ink)";

  return (
    <div className={`waveform-seek is-${variant}${compact ? " is-compact" : ""}`}>
      <div className="waveform-row">
        <div
          ref={barsRef}
          className="waveform-bars"
          role="slider"
          tabIndex={0}
          aria-label="Track position"
          aria-valuemin={0}
          aria-valuemax={canSeek ? Math.round(duration) : 0}
          aria-valuenow={canSeek ? Math.round(shownSeconds) : 0}
          aria-valuetext={canSeek ? clock(shownSeconds) : "Position unavailable"}
          aria-disabled={canSeek ? undefined : true}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={onPointerLeave}
          onKeyDown={onKeyDown}
        >
          {canSeek && previewRatio != null ? (
            <span
              className="waveform-tooltip"
              style={{ left: `${Math.min(94, Math.max(6, previewRatio * 100))}%` }}
              aria-hidden="true"
            >
              {clock(previewRatio * duration)}
            </span>
          ) : null}
          <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" aria-hidden="true">
            {bars.map((height, index) => {
              const barHeight = height * 84;
              const played = (index + 0.5) / BARS <= ratio;
              return (
                <rect
                  key={index}
                  x={index + 0.18}
                  y={(100 - barHeight) / 2}
                  width={0.62}
                  height={barHeight}
                  rx={0.25}
                  fill={played ? playedFill : unplayedFill}
                />
              );
            })}
            {notes?.map((note) => {
              const x = duration > 0 ? Math.min(BARS, Math.max(0, (note.at / duration) * BARS)) : 0;
              return (
                <g key={`${note.at}-${note.text}`}>
                  <line x1={x} y1={70} x2={x} y2={98} stroke={noteStroke} strokeWidth={0.9} />
                  <circle cx={x} cy={70} r={1.3} fill="var(--red)" />
                </g>
              );
            })}
            {previewRatio != null && dragRatio == null ? (
              <line
                x1={previewRatio * BARS}
                y1={4}
                x2={previewRatio * BARS}
                y2={96}
                stroke={hoverStroke}
                strokeWidth={0.55}
              />
            ) : null}
            <line
              x1={ratio * BARS}
              y1={2}
              x2={ratio * BARS}
              y2={98}
              stroke="var(--red)"
              strokeWidth={0.9}
            />
          </svg>
        </div>
        <p className="waveform-clock">
          <span>{canSeek ? clock(shownSeconds) : "0:00"}</span>
          {canSeek ? <span className="waveform-clock-sep"> / {clock(duration)}</span> : null}
        </p>
      </div>
      {notes && notes.length > 0 && canSeek ? (
        <div className="waveform-note-pins" role="group" aria-label="Timed DJ notes">
          {notes.map((note) => {
            const isCurrent = activeNote?.at === note.at && activeNote?.text === note.text;
            return (
              <button
                key={`${note.at}-${note.text}`}
                type="button"
                className={isCurrent ? "waveform-pin is-on" : "waveform-pin"}
                onClick={() => onSeek(note.at)}
              >
                <span className="waveform-pin-time">@{clock(note.at)}</span>
                <span className="waveform-pin-text">{note.text}</span>
              </button>
            );
          })}
        </div>
      ) : activeNote ? (
        <p className="waveform-note">
          <span className="waveform-pin-time">@{clock(activeNote.at)}</span> {activeNote.text}
        </p>
      ) : null}
    </div>
  );
}
