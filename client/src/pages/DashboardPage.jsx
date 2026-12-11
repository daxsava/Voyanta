import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../services/supabaseClient";
import { useAuth } from "../context/AuthContext";
import LoadingSpinner from "../components/LoadingSpinner";
import Icon from "../components/Icon";
import { DESTINATION_LIST, getDestination } from "../data/destinations";

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [loading, setLoading] = useState(true);

  // Create form
  const [title, setTitle] = useState("");
  const [city, setCity] = useState("");
  const [days, setDays] = useState(3);
  const [budget, setBudget] = useState("");

  // Join form
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState("");

  useEffect(() => {
    loadTrips();
  }, []);

  async function loadTrips() {
    const { data: memberRows } = await supabase.from("trip_members").select("trip_id").eq("user_id", user.id);

    if (memberRows?.length > 0) {
      const tripIds = memberRows.map((m) => m.trip_id);
      const { data } = await supabase
        .from("trips")
        .select("*")
        .in("id", tripIds)
        .order("created_at", { ascending: false });
      setTrips(data || []);
    }
    setLoading(false);
  }

  async function createTrip(e) {
    e.preventDefault();
    const invite_code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const { data: trip, error } = await supabase
      .from("trips")
      .insert({
        title,
        destination_city: city,
        days: Number(days),
        budget: budget ? Number(budget) : null,
        created_by: user.id,
        invite_code,
      })
      .select()
      .single();
    if (error) {
      alert(error.message);
      return;
    }

    await supabase.from("trip_members").insert({
      trip_id: trip.id,
      user_id: user.id,
      role: "admin",
    });

    setShowCreate(false);
    setTitle("");
    setCity("");
    setDays(3);
    setBudget("");
    navigate(`/trip/${trip.id}`);
  }

  async function joinTrip(e) {
    e.preventDefault();
    setJoinError("");
    const { data: trip } = await supabase
      .from("trips")
      .select("id")
      .eq("invite_code", joinCode.trim().toUpperCase())
      .single();

    if (!trip) {
      setJoinError("Invalid invite code");
      return;
    }

    await supabase.from("trip_members").insert({
      trip_id: trip.id,
      user_id: user.id,
      role: "member",
    });

    setShowJoin(false);
    setJoinCode("");
    navigate(`/trip/${trip.id}`);
  }

  if (loading) return <LoadingSpinner message="Loading your trips..." />;

  const firstName = (user?.user_metadata?.full_name || "").split(" ")[0];

  function startTripTo(cityName) {
    setCity(cityName);
    setShowCreate(true);
  }

  return (
    <>
      {/* Hero */}
      <section className="journal-hero">
        <div className="journal-hero-copy rise">
          <div className="eyebrow">AI trip planner · for groups</div>
          <h1>
            Where to next{firstName ? `, ${firstName}` : ""}? <em>Decide it together.</em>
          </h1>
          <p>
            Collect places, vote as a group, and get a day-by-day route that actually fits — checked against real
            distances and opening hours.
          </p>
          <div className="journal-hero-actions">
            <button className="btn btn-primary btn-lg" onClick={() => setShowCreate(true)}>
              <Icon name="sparkle" size={18} /> Plan a new trip
            </button>
            <button className="btn btn-secondary btn-lg" onClick={() => setShowJoin(true)}>
              <Icon name="ticket" size={18} /> Join with code
            </button>
          </div>
        </div>

        <div className="dest-strip rise rise-2">
          {DESTINATION_LIST.map((d, i) => (
            <button
              key={d.code}
              type="button"
              className={`dest-strip-item${i === 0 ? " dest-strip-item--featured" : ""}`}
              style={{ backgroundImage: `url(${d.photo(900)})` }}
              onClick={() => startTripTo(d.name)}
              title={`Plan a trip to ${d.name}`}
            >
              <span className="dest-strip-code">{d.code}</span>
              <span className="dest-strip-label">
                <strong>{d.name}</strong>
                <span>{d.tagline}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Trips */}
      <div className="section">
        <div className="section-header">
          <div>
            <div className="eyebrow">Your boarding passes</div>
            <h2>Trips</h2>
          </div>
          {trips.length > 0 && (
            <span className="mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {String(trips.length).padStart(2, "0")} {trips.length === 1 ? "trip" : "trips"}
            </span>
          )}
        </div>

        {trips.length === 0 ? (
          <div className="empty-state">
            <div className="emoji">🧭</div>
            <p>No trips yet — pick a destination above to start your first one.</p>
          </div>
        ) : (
          <div className="pass-grid">
            {trips.map((trip, i) => {
              const d = getDestination(trip.destination_city);
              return (
                <button
                  key={trip.id}
                  type="button"
                  className="pass rise"
                  style={{ animationDelay: `${Math.min(i, 8) * 0.05}s` }}
                  onClick={() => navigate(`/trip/${trip.id}`)}
                >
                  <div className="pass-photo" style={{ backgroundImage: `url(${d.photo(700)})` }}>
                    <div className="pass-airline">
                      <span>Voyanta</span>
                      <span>No. {trip.invite_code || trip.id.slice(0, 6)}</span>
                    </div>
                  </div>
                  <div className="pass-body">
                    <div className="pass-title">{trip.title}</div>
                    <div className="pass-route">
                      <b>YOU</b>
                      <span className="pass-route-line">
                        <Icon name="plane" size={16} />
                      </span>
                      <b>{d.code}</b>
                    </div>
                    <div className="pass-fields">
                      <div className="pass-field">
                        <small>Destination</small>
                        <span>{d.name}</span>
                      </div>
                      <div className="pass-field">
                        <small>Days</small>
                        <span>{String(trip.days).padStart(2, "0")}</span>
                      </div>
                      <div className="pass-field">
                        <small>Budget</small>
                        <span>{trip.budget ? `₹${Number(trip.budget).toLocaleString("en-IN")}` : "Open"}</span>
                      </div>
                    </div>
                    <div className="pass-barcode" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow">New trip</div>
            <h2 style={{ marginBottom: "1.25rem" }}>Where are you headed?</h2>
            <form onSubmit={createTrip}>
              <div className="form-group">
                <label>Trip Name</label>
                <input
                  className="form-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Weekend in Udaipur"
                  required
                />
              </div>
              <div className="form-group">
                <label>Destination</label>
                <select className="form-input" value={city} onChange={(e) => setCity(e.target.value)} required>
                  <option value="">Select a destination</option>
                  {DESTINATION_LIST.map((d) => (
                    <option key={d.code} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", gap: "1rem" }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Days</label>
                  <input
                    className="form-input"
                    type="number"
                    min={1}
                    max={14}
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Budget (₹)</label>
                  <input
                    className="form-input"
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                <button type="submit" className="btn btn-primary">
                  Create Trip
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Modal */}
      {showJoin && (
        <div className="modal-overlay" onClick={() => setShowJoin(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow">Invite code</div>
            <h2 style={{ marginBottom: "1.25rem" }}>Join your group</h2>
            <form onSubmit={joinTrip}>
              <div className="form-group">
                <label>Invite Code</label>
                <input
                  className="form-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="e.g. KI4XZW"
                  required
                  style={{ letterSpacing: "0.15em", fontWeight: 700, textTransform: "uppercase" }}
                />
              </div>
              {joinError && (
                <p style={{ color: "var(--danger)", fontSize: "0.82rem", marginBottom: "0.75rem" }}>{joinError}</p>
              )}
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button type="submit" className="btn btn-primary">
                  Join Trip
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowJoin(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
