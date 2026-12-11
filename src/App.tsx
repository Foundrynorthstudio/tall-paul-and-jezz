import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import GigsPage from "./pages/Gigs";
import Home, { About } from "./pages/Home";
import { playlists, spotifyProfileUrl } from "./data/playlists";
import { Playlists } from "./Playlists";
import MerchPage from "./pages/Merch";
import TicketsPage from "./pages/Tickets";
import WeekPage from "./pages/Week";
import Radio, { type RadioTrack } from "./Radio";
import { useStored, type BagLine } from "./storage";

const NAV = [
  { to: "/playlists", label: "Playlists" },
  { to: "/week", label: "Tracks of the week" },
  { to: "/gigs", label: "Gigs" },
  { to: "/merch", label: "Merch" },
  { to: "/about", label: "About" },
] as const;

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bag, setBag] = useStored<BagLine[]>("tpj-bag", []);
  const [soundOn, setSoundOn] = useState(true);
  const [nowVideoId, setNowVideoId] = useState("");
  const [nowTrack, setNowTrack] = useState<RadioTrack | null>(null);
  const [nowSeconds, setNowSeconds] = useState(0);
  const playTrack = useRef<(track: RadioTrack, startSeconds?: number, queue?: RadioTrack[]) => void>(
    () => {},
  );
  const seekTo = useRef<(seconds: number) => void>(() => {});
  const applySound = useRef<(on: boolean) => void>(() => {});
  const { pathname, hash } = useLocation();
  const bagCount = bag.reduce((sum, line) => sum + line.qty, 0);

  useEffect(() => {
    setMenuOpen(false);
    if (hash) {
      const id = hash.slice(1);
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  function toggleSound() {
    setSoundOn((current) => {
      const next = !current;
      applySound.current(next);
      return next;
    });
  }

  return (
    <div className="app-shell">
      <Link className="skip" to="/playlists">
        Skip to playlists
      </Link>
      <header className="site-header" id="top">
        <div className="wrap header-inner">
          <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
            <img src="/brand/logo-header.jpg" alt="" />
            <span className="brand-name">
              Tall Paul <span className="and">and</span> Jezz
            </span>
          </Link>
          <nav id="site-nav" className={menuOpen ? "nav-links is-open" : "nav-links"} aria-label="Primary">
            {NAV.map((item) => {
              const current = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={current ? "is-on" : undefined}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                  {item.to === "/merch" && bagCount > 0 ? (
                    <span className="nav-badge" aria-label={`${bagCount} items in bag`}>
                      {bagCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          <div className="header-tools">
            <button
              type="button"
              className={soundOn ? "sound-btn is-on" : "sound-btn"}
              aria-pressed={soundOn}
              onClick={toggleSound}
            >
              <span className="sound-dot" aria-hidden="true" />
              {soundOn ? "Sound on" : "Sound off"}
            </button>
            <button
              className="menu-btn"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="site-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? "Close" : "Menu"}
            </button>
          </div>
        </div>
      </header>

      <main className="site-main">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                nowVideoId={nowVideoId}
                nowTrack={nowTrack}
                onPlayTrack={(track, startSeconds, queue) => playTrack.current(track, startSeconds, queue)}
              />
            }
          />
          <Route
            path="/playlists"
            element={
              <Playlists
                playlists={playlists}
                profileUrl={spotifyProfileUrl}
                nowVideoId={nowVideoId}
                nowSeconds={nowSeconds}
                onSeek={(seconds) => seekTo.current(seconds)}
                onPlayTrack={(track, startSeconds, queue) => playTrack.current(track, startSeconds, queue)}
              />
            }
          />
          <Route
            path="/about"
            element={
              <About
                profileUrl={spotifyProfileUrl}
                nowVideoId={nowVideoId}
                onPlayTrack={(track, startSeconds, queue) => playTrack.current(track, startSeconds, queue)}
              />
            }
          />
          <Route
            path="/week"
            element={
              <WeekPage
                nowVideoId={nowVideoId}
                onPlayTrack={(track, startSeconds, queue) => playTrack.current(track, startSeconds, queue)}
              />
            }
          />
          <Route path="/gigs" element={<GigsPage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/tickets/:city" element={<Navigate to="/tickets" replace />} />
          <Route path="/merch" element={<MerchPage bag={bag} setBag={setBag} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <div className="wrap footer-inner">
          <div className="footer-brand">
            <p className="footer-name">
              Tall Paul <span className="and">and</span> Jezz
            </p>
            <p className="footer-meta">
              Glasgow · House &amp; techno
              <span className="flag" aria-hidden="true" />
            </p>
          </div>
          <nav className="footer-nav" aria-label="Footer">
            <Link to="/playlists">Playlists</Link>
            <Link to="/week">Tracks of the week</Link>
            <Link to="/gigs">2027 Gigs</Link>
            <Link to="/tickets">Tickets</Link>
            <Link to="/merch">Merch</Link>
            <Link to="/about">About</Link>
          </nav>
          <p className="footer-meta footer-domain">
            <Link to="/">tallpaulandjezz.com</Link>
          </p>
        </div>
      </footer>

      <Radio
        soundOn={soundOn}
        onToggleSound={toggleSound}
        playTrack={playTrack}
        seekTo={seekTo}
        applySound={applySound}
        onNow={setNowVideoId}
        onNowTrack={setNowTrack}
        onTime={setNowSeconds}
      />
    </div>
  );
}
