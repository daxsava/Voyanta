import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { supabase } from "../services/supabaseClient";
import { getDestination } from "../data/destinations";

export default function Sidebar() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const avatarUrl = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  const displayName = user?.user_metadata?.full_name || user?.email || "Traveler";
  const initial = displayName[0].toUpperCase();

  // Detect if inside a trip
  const tripMatch = location.pathname.match(/^\/trip\/([^/]+)/);
  const tripId = tripMatch ? tripMatch[1] : null;

  const mainLinks = [{ path: "/", label: "My trips", icon: "compass" }];

  const tripLinks = tripId
    ? [
        { path: `/trip/${tripId}`, label: "Overview", icon: "home" },
        { path: `/trip/${tripId}/wishlist`, label: "Wishlist", icon: "heart" },
        { path: `/trip/${tripId}/voting`, label: "Voting", icon: "vote" },
        { path: `/trip/${tripId}/itinerary`, label: "AI Itinerary", icon: "route" },
        { path: `/trip/${tripId}/expenses`, label: "Expenses", icon: "wallet" },
        { path: `/trip/${tripId}/explore`, label: "Explore", icon: "map" },
      ]
    : [];

  const isActive = (path) => location.pathname === path;

  // Small cover of the current trip, shown above the trip links
  const [tripInfo, setTripInfo] = useState(null);
  useEffect(() => {
    if (!tripId) return;
    let alive = true;
    supabase
      .from("trips")
      .select("title, destination_city")
      .eq("id", tripId)
      .single()
      .then(({ data }) => alive && setTripInfo(data));
    return () => {
      alive = false;
    };
  }, [tripId]);
  const tripDest = tripId && tripInfo ? getDestination(tripInfo.destination_city) : null;

  return (
    <>
      {/* Mobile hamburger */}
      <button className="sidebar-mobile-btn" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle menu">
        {collapsed ? "✕" : "☰"}
      </button>

      {/* Backdrop for mobile */}
      {collapsed && <div className="sidebar-backdrop" onClick={() => setCollapsed(false)} />}

      <aside className={`sidebar${collapsed ? " sidebar--open" : ""}`}>
        {/* Brand */}
        <Link to="/" className="sidebar-brand" onClick={() => setCollapsed(false)}>
          <Icon name="plane" size={22} /> Voyanta
        </Link>

        {/* Profile */}
        <div className="sidebar-profile">
          {avatarUrl ? (
            <img src={avatarUrl} alt={displayName} className="sidebar-avatar" referrerPolicy="no-referrer" />
          ) : (
            <div className="sidebar-avatar sidebar-avatar--fallback">{initial}</div>
          )}
          <div className="sidebar-profile-info">
            <div className="sidebar-name">{displayName}</div>
            <div className="sidebar-role">Traveler</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav">
          <div className="sidebar-label">Menu</div>
          {mainLinks.map((l) => (
            <Link
              key={l.path}
              to={l.path}
              className={`sidebar-item${isActive(l.path) ? " sidebar-item--active" : ""}`}
              onClick={() => setCollapsed(false)}
            >
              <span className="sidebar-icon">
                <Icon name={l.icon} />
              </span>
              <span>{l.label}</span>
            </Link>
          ))}

          {tripId && (
            <>
              <div className="sidebar-label" style={{ marginTop: "1.5rem" }}>
                This trip
              </div>
              {tripDest && (
                <Link
                  to={`/trip/${tripId}`}
                  className="sidebar-trip-card"
                  style={{ backgroundImage: `url(${tripDest.photo(520)})` }}
                  onClick={() => setCollapsed(false)}
                >
                  <span>
                    <small>{tripDest.code}</small>
                    {tripInfo.title}
                  </span>
                </Link>
              )}
              {tripLinks.map((l) => (
                <Link
                  key={l.path}
                  to={l.path}
                  className={`sidebar-item${isActive(l.path) ? " sidebar-item--active" : ""}`}
                  onClick={() => setCollapsed(false)}
                >
                  <span className="sidebar-icon">
                    <Icon name={l.icon} />
                  </span>
                  <span>{l.label}</span>
                </Link>
              ))}
            </>
          )}
        </nav>

        {/* Bottom */}
        <div className="sidebar-footer">
          <button className="sidebar-item" onClick={signOut}>
            <span className="sidebar-icon">
              <Icon name="logout" />
            </span>
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
