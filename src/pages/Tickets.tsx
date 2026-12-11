import { Link } from "react-router-dom";

export default function TicketsPage() {
  return (
    <section className="block">
      <div className="wrap">
        <div className="tickets-poster">
          <p className="kicker">Box Office · 2027 World Tour</p>
          <h1 className="section-title">Tickets</h1>
          <p className="tbc">TBC</p>
          <p className="lede">
            Official box-office links drop ahead of the 2027 Glasgow launch. In the meantime, browse all ten
            tour dates and test the browser ticket hold on the Gigs page.
          </p>
          <Link className="btn-pill is-primary" to="/gigs">
            View 2027 Gigs →
          </Link>
        </div>
      </div>
    </section>
  );
}
