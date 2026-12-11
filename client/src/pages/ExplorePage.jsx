import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../services/supabaseClient";
import { fetchHotels, calculateRouteDistance } from "../services/api";
import WeatherWidget from "../components/WeatherWidget";
import TripMap from "../components/TripMap";
import LoadingSpinner from "../components/LoadingSpinner";

export default function ExplorePage() {
  const { tripId } = useParams();
  const [trip, setTrip] = useState(null);
  const [places, setPlaces] = useState([]);
  const [hotels, setHotels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("map");
  const [routeStats, setRouteStats] = useState({});
  const [totalDistance, setTotalDistance] = useState(0);

  useEffect(() => {
    loadData();
  }, [tripId]);

  async function loadData() {
    setLoading(true);
    let itinData = null;
    try {
      // Load trip info
      const { data: tripData } = await supabase
        .from("trips")
        .select("*")
        .eq("id", tripId)
        .single();
      setTrip(tripData);

      // Load itinerary places with place details
      ({ data: itinData } = await supabase
        .from("itinerary")
        .select("*, places(name, category, latitude, longitude)")
        .eq("trip_id", tripId)
        .order("day_number")
        .order("order"));

      if (itinData) {
        const mappedPlaces = itinData.map((item) => ({
          place: item.places?.name || `Place #${item.place_id}`,
          name: item.places?.name || `Place #${item.place_id}`,
          category: item.places?.category || "",
          lat: item.places?.latitude || null,
          lng: item.places?.longitude || null,
          day_number: item.day_number,
          time_of_day: item.time_of_day,
          notes: item.notes || "",
        }));
        setPlaces(mappedPlaces);
      }

      // Load hotels for the destination city
      if (tripData?.destination_city) {
        try {
          const hotelData = await fetchHotels(tripData.destination_city);
          setHotels(hotelData || []);
        } catch {
          setHotels([]);
        }
      }
    } catch (err) {
      console.error("Failed to load explore data:", err);
    }
    setLoading(false);

    // Calculate route distances per day
    if (itinData && itinData.length > 0) {
      try {
        const dayGroups = {};
        itinData.forEach(item => {
          const day = `day${item.day_number}`;
          if (!dayGroups[day]) dayGroups[day] = [];
          dayGroups[day].push({
            name: item.places?.name || `Place #${item.place_id}`,
            place_id: item.place_id,
            latitude: item.places?.latitude,
            longitude: item.places?.longitude,
          });
        });

        const stats = {};
        let total = 0;
        for (const [dayKey, dayPlaces] of Object.entries(dayGroups)) {
          if (dayPlaces.length < 2) continue;
          try {
            const result = await calculateRouteDistance(dayPlaces);
            stats[dayKey] = result;
            total += result.totalKm;
          } catch { /* ignore */ }
        }
        setRouteStats(stats);
        setTotalDistance(Math.round(total * 100) / 100);
      } catch { /* ignore */ }
    }
  }

  if (loading) return <LoadingSpinner message="Loading explore data..." />;
  if (!trip) return <div className="card">Trip not found.</div>;

  return (
    <>
      {/* Page Header */}
      <div className="page-header">
        <div className="eyebrow">Map &amp; weather</div>
        <h1>Explore {trip.destination_city}</h1>
        <p>Interactive map & live weather for your trip</p>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="explore-tabs">
        <button
          className={`explore-tab ${activeTab === "map" ? "explore-tab--active" : ""}`}
          onClick={() => setActiveTab("map")}
        >
          🗺️ Map
        </button>
        <button
          className={`explore-tab ${activeTab === "weather" ? "explore-tab--active" : ""}`}
          onClick={() => setActiveTab("weather")}
        >
          🌤️ Weather
        </button>
      </div>

      {/* Explore Layout */}
      <div className="explore-layout">
        {/* Map Section */}
        <div className={`explore-map-section ${activeTab !== "map" ? "explore-hidden-mobile" : ""}`}>
          <TripMap
            city={trip.destination_city}
            places={places}
            hotels={hotels}
            routeStats={routeStats}
          />
        </div>

        {/* Weather Sidebar */}
        <div className={`explore-weather-section ${activeTab !== "weather" ? "explore-hidden-mobile" : ""}`}>
          <WeatherWidget city={trip.destination_city} />

          {/* Quick Stats */}
          <div className="explore-stats-card">
            <h3>📊 Trip Overview</h3>
            <div className="explore-stats-grid">
              <div className="explore-stat">
                <span className="explore-stat-value">{trip.days}</span>
                <span className="explore-stat-label">Days</span>
              </div>
              <div className="explore-stat">
                <span className="explore-stat-value">{places.length}</span>
                <span className="explore-stat-label">Places</span>
              </div>
              <div className="explore-stat">
                <span className="explore-stat-value">{hotels.length}</span>
                <span className="explore-stat-label">Hotels</span>
              </div>
              {trip.budget && (
                <div className="explore-stat">
                  <span className="explore-stat-value">₹{Number(trip.budget).toLocaleString()}</span>
                  <span className="explore-stat-label">Budget</span>
                </div>
              )}
              {totalDistance > 0 && (
                <div className="explore-stat">
                  <span className="explore-stat-value" style={{ color: '#2563EB' }}>{totalDistance} km</span>
                  <span className="explore-stat-label">Total Route</span>
                </div>
              )}
            </div>
          </div>

          {/* Places List */}
          {places.length > 0 && (
            <div className="explore-places-card">
              <h3>📍 Itinerary Places</h3>
              <div className="explore-places-list">
                {places.map((p, i) => (
                  <div key={i} className="explore-place-item">
                    <span className="explore-place-day" style={{
                      background: ["#2563EB", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4"][(p.day_number || 1) - 1] || "#2563EB"
                    }}>
                      D{p.day_number}
                    </span>
                    <div className="explore-place-info">
                      <strong>{p.place}</strong>
                      <span>{p.time_of_day}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
