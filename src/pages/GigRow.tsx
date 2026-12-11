import type { Gig } from "../data/gigs";

export function GigRow({ gig, selected, onSelect }: { gig: Gig; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      className={selected ? "gig is-on" : "gig"}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="gig-date">
        {gig.weekday.slice(0, 3).toUpperCase()} {gig.day} {gig.month}
      </span>
      <span className="gig-city">{gig.city}</span>
      <span className="gig-place">{gig.place}</span>
    </button>
  );
}
