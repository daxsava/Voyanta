import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { DESTINATIONS, DESTINATION_LIST } from "../data/destinations";
import "./landing.css";

const SIGNUP = "/login?mode=signup";

const STEPS = [
  {
    icon: "heart",
    title: "Collect places",
    text: "Everyone adds the forts, cafés and beaches they actually want to see to one shared wishlist.",
  },
  {
    icon: "vote",
    title: "Vote as a group",
    text: "Upvote, downvote, settle it. The places your group loves rise to the top.",
  },
  {
    icon: "route",
    title: "Get a real route",
    text: "AI turns the winners into a day-by-day plan, then checks every stop against real distances.",
  },
  {
    icon: "wallet",
    title: "Split it fairly",
    text: "Log expenses as you go and see exactly who owes whom, settled in the fewest payments.",
  },
];

const FEATURES = [
  {
    icon: "sparkle",
    title: "Itineraries that hold up",
    text: "Every plan is checked for real places, sensible hours and short hops. Anything broken gets fixed before you see it.",
  },
  {
    icon: "bed",
    title: "Stays within budget",
    text: "Hotel picks near your plan that fit your budget, with ratings and areas.",
  },
  {
    icon: "map",
    title: "Map, Street View & weather",
    text: "See each day's route on the map, drop into Street View, and check the 5-day forecast.",
  },
  {
    icon: "ticket",
    title: "Invite with one code",
    text: "Share a six-character code and your friends are in. No spreadsheets, no group-chat archaeology.",
  },
];

const STATS = [
  { label: "Valid itineraries", from: "0%", to: "96%" },
  { label: "Invented places", from: "6%", to: "0%" },
  { label: "Travel per day", from: "63.6 km", to: "33.0 km" },
  { label: "Rule breaks / plan", from: "4.6", to: "0.04" },
];

// Fade sections in as they scroll into view.
function useReveal() {
  const root = useRef(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll("[data-reveal]") ?? [];
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.15 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return root;
}

export default function LandingPage() {
  const root = useReveal();
  const hero = DESTINATIONS.udaipur;
  const finale = DESTINATIONS.kerala;

  return (
    <div className="lp" ref={root}>
      {/* ── Nav ─────────────────────────────────────────── */}
      <header className="lp-nav">
        <Link to="/" className="lp-brand">
          <Icon name="plane" size={20} />
          Voyanta
        </Link>
        <nav className="lp-links" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#places">Destinations</a>
          <a href="#proof">Why it works</a>
        </nav>
        <div className="lp-nav-cta">
          <Link to="/login" className="lp-link-quiet">
            Sign in
          </Link>
          <Link to={SIGNUP} className="lp-btn lp-btn-dark lp-btn-sm">
            Start planning
          </Link>
        </div>
      </header>

      {/* ── Hero ────────────────────────────────────────── */}
      <section className="lp-hero">
        <div className="lp-hero-copy">
          <span className="eyebrow">AI trip planner · for groups</span>
          <h1 className="lp-h1">
            Plan the trip.
            <br />
            <em>Not</em> the group chat.
          </h1>
          <p className="lp-lede">
            Voyanta turns everyone&apos;s wishlist into one shared, day-by-day itinerary — voted on by your group,
            routed by AI and checked against real distances.
          </p>
          <div className="lp-hero-actions">
            <Link to={SIGNUP} className="lp-btn lp-btn-accent">
              Start planning — it&apos;s free
              <Icon name="arrow" size={18} />
            </Link>
            <a href="#how" className="lp-btn lp-btn-ghost">
              See how it works
            </a>
          </div>
          <ul className="lp-hero-facts">
            <li>
              <strong>96%</strong> of plans pass every check
            </li>
            <li>
              <strong>0</strong> made-up places
            </li>
            <li>
              <strong>5</strong> Indian destinations
            </li>
          </ul>
        </div>

        <div className="lp-hero-art" aria-hidden="true">
          <svg className="lp-flight" viewBox="0 0 600 420" preserveAspectRatio="none">
            <path id="lp-route" d="M10 380 C 140 300, 160 80, 330 120 S 560 40, 590 20" />
            <g className="lp-flight-plane">
              <path d="M-9 -3 L 9 0 L -9 3 L -6 0 Z" />
              <animateMotion dur="9s" repeatCount="indefinite" rotate="auto">
                <mpath href="#lp-route" />
              </animateMotion>
            </g>
          </svg>

          <figure className="lp-photo">
            <img src={hero.photo(900)} alt="" loading="eager" />
            <figcaption>
              <span className="mono">{hero.coords}</span>
              <span>
                {hero.name}, {hero.region}
              </span>
            </figcaption>
          </figure>

          <div className="lp-pass lp-float">
            <div className="lp-pass-top">
              <span className="mono">VOYANTA · BOARDING PASS</span>
              <span className="mono">7MF014</span>
            </div>
            <div className="lp-pass-route">
              <div>
                <small>FROM</small>
                <b>YOU</b>
              </div>
              <Icon name="plane" size={20} />
              <div>
                <small>TO</small>
                <b>{hero.code}</b>
              </div>
            </div>
            <div className="lp-pass-fields">
              <div>
                <small>DAYS</small>03
              </div>
              <div>
                <small>CREW</small>04
              </div>
              <div>
                <small>BUDGET</small>₹18k
              </div>
            </div>
            <div className="lp-pass-barcode" />
          </div>

          <div className="lp-chip-card lp-vote lp-float lp-float-2">
            <span className="lp-vote-count">
              <Icon name="vote" size={14} /> 4
            </span>
            <div>
              <b>City Palace</b>
              <small>3 of 4 voted yes</small>
            </div>
          </div>

          <div className="lp-chip-card lp-day lp-float lp-float-3">
            <span className="lp-day-badge mono">DAY 1</span>
            <div>
              <b>3 stops · 9.4 km</b>
              <small>Route checked ✓</small>
            </div>
          </div>
        </div>
      </section>

      {/* ── Destination ticker ──────────────────────────── */}
      <div className="lp-ticker" aria-hidden="true">
        <div className="lp-ticker-track">
          {[0, 1].map((rep) => (
            <div className="lp-ticker-group" key={rep}>
              {DESTINATION_LIST.map((d) => (
                <span key={d.code} className="lp-ticker-item">
                  <b className="mono">{d.code}</b> {d.name}
                  <Icon name="plane" size={14} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ── How it works ────────────────────────────────── */}
      <section className="lp-section" id="how">
        <div className="lp-section-head" data-reveal>
          <span className="eyebrow">How it works</span>
          <h2 className="lp-h2">From &ldquo;we should go somewhere&rdquo; to a plan everyone agreed on.</h2>
        </div>
        <ol className="lp-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="lp-step" data-reveal style={{ "--d": `${i * 90}ms` }}>
              <span className="lp-step-num mono">0{i + 1}</span>
              <span className="lp-step-icon">
                <Icon name={s.icon} size={22} />
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Destinations ────────────────────────────────── */}
      <section className="lp-section" id="places">
        <div className="lp-section-head lp-section-head-row" data-reveal>
          <div>
            <span className="eyebrow">Destinations</span>
            <h2 className="lp-h2">Five places. Hundreds of hand-picked spots.</h2>
          </div>
          <Link to={SIGNUP} className="lp-link-arrow">
            Plan one now <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="lp-places">
          {DESTINATION_LIST.map((d, i) => (
            <Link
              key={d.code}
              to={SIGNUP}
              className={`lp-place ${i === 0 ? "lp-place-big" : ""}`}
              data-reveal
              style={{ "--d": `${i * 70}ms` }}
            >
              <img src={d.photo(i === 0 ? 1100 : 700)} alt={`${d.name}, ${d.region}`} loading="lazy" />
              <span className="lp-place-code mono">{d.code}</span>
              <span className="lp-place-text">
                <b>{d.name}</b>
                <small>{d.tagline}</small>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Proof / departure board ─────────────────────── */}
      <section className="lp-board" id="proof">
        <div className="lp-board-inner">
          <div className="lp-board-copy" data-reveal>
            <span className="eyebrow lp-eyebrow-light">Why it works</span>
            <h2 className="lp-h2 lp-h2-light">
              AI that gets <em>checked</em>, not trusted.
            </h2>
            <p>
              A plain chatbot invents places and plans 60&nbsp;km days. Voyanta runs every itinerary through a rule
              checker — real places, right city, sensible hours, short hops, your group&apos;s top votes — and repairs
              anything that fails.
            </p>
            <p className="lp-board-note mono">Measured on 50 test trips vs. a plain GPT-4o-mini planner.</p>
          </div>
          <div className="lp-board-panel" data-reveal role="table" aria-label="Before and after Voyanta">
            <div className="lp-board-row lp-board-head" role="row">
              <span role="columnheader">Metric</span>
              <span role="columnheader">Plain AI</span>
              <span role="columnheader">Voyanta</span>
            </div>
            {STATS.map((s) => (
              <div className="lp-board-row" role="row" key={s.label}>
                <span role="cell">{s.label}</span>
                <span role="cell" className="lp-board-from">
                  {s.from}
                </span>
                <span role="cell" className="lp-board-to">
                  {s.to.split("").map((ch, i) => (
                    <i key={i}>{ch}</i>
                  ))}
                </span>
              </div>
            ))}
            <div className="lp-board-foot mono">
              <span className="lp-board-light" /> ON TIME
            </div>
          </div>
        </div>
      </section>

      {/* ── Features ────────────────────────────────────── */}
      <section className="lp-section">
        <div className="lp-section-head" data-reveal>
          <span className="eyebrow">Everything in one place</span>
          <h2 className="lp-h2">The whole trip, packed into one app.</h2>
        </div>
        <div className="lp-features">
          {FEATURES.map((f, i) => (
            <article key={f.title} className="lp-feature" data-reveal style={{ "--d": `${i * 80}ms` }}>
              <span className="lp-feature-icon">
                <Icon name={f.icon} size={22} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── Final CTA ───────────────────────────────────── */}
      <section className="lp-final" style={{ "--bg": `url(${finale.photo(1600)})` }}>
        <div className="lp-final-inner" data-reveal>
          <span className="eyebrow lp-eyebrow-light">Now boarding</span>
          <h2 className="lp-h2 lp-h2-light lp-final-title">
            Your next trip is <em>one link</em> away.
          </h2>
          <p>Start a trip, share the code, and let the group decide together.</p>
          <Link to={SIGNUP} className="lp-btn lp-btn-accent">
            Start planning — it&apos;s free
            <Icon name="arrow" size={18} />
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <span className="lp-brand lp-brand-sm">
          <Icon name="plane" size={16} />
          Voyanta
        </span>
        <span className="lp-footer-meta">Built with React, Express, Supabase &amp; OpenAI · Photos from Unsplash</span>
        <Link to="/login" className="lp-link-quiet">
          Sign in
        </Link>
      </footer>
    </div>
  );
}
