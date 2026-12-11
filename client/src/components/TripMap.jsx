/* global google -- loaded at runtime by the Google Maps script */
import { useState, useCallback, useEffect, useRef } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
  Pin,
  useMap,
} from "@vis.gl/react-google-maps";

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

/* ── city centres ──────────────────────────── */
const CITY_COORDS = {
  Udaipur: { lat: 24.5854, lng: 73.7125 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
  Goa: { lat: 15.2993, lng: 74.124 },
  Manali: { lat: 32.2396, lng: 77.1887 },
  Kerala: { lat: 10.8505, lng: 76.2711 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.7041, lng: 77.1025 },
  Bangalore: { lat: 12.9716, lng: 77.5946 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Agra: { lat: 27.1767, lng: 78.0081 },
  Varanasi: { lat: 25.3176, lng: 82.9739 },
  Shimla: { lat: 31.1048, lng: 77.1734 },
};

const DAY_COLORS = [
  "#2563EB",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
];

const HOTEL_COLOR = "#D97706";

/* ── polyline sub-component ────────────────── */
function RoutePolylines({ places, activeDay }) {
  const map = useMap();
  const polylinesRef = useRef([]);

  useEffect(() => {
    if (!map || !places || places.length === 0) return;

    polylinesRef.current.forEach((pl) => pl.setMap(null));
    polylinesRef.current = [];

    const dayGroups = {};
    places.forEach((p) => {
      const day = p.day_number || 1;
      if (!dayGroups[day]) dayGroups[day] = [];
      dayGroups[day].push(p);
    });

    Object.entries(dayGroups).forEach(([day, dayPlaces]) => {
      const dayNum = Number(day);
      if (activeDay && activeDay !== dayNum) return;

      const path = dayPlaces
        .filter((p) => p.lat && p.lng)
        .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));
      if (path.length < 2) return;

      const polyline = new google.maps.Polyline({
        path,
        strokeColor: DAY_COLORS[dayNum - 1] || DAY_COLORS[0],
        strokeOpacity: 0.8,
        strokeWeight: 3,
        geodesic: true,
        map,
      });
      polylinesRef.current.push(polyline);

      const arrowLine = new google.maps.Polyline({
        path,
        strokeColor: DAY_COLORS[dayNum - 1] || DAY_COLORS[0],
        strokeOpacity: 0,
        strokeWeight: 0,
        geodesic: true,
        icons: [
          {
            icon: {
              path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
              scale: 3,
              fillColor: DAY_COLORS[dayNum - 1] || DAY_COLORS[0],
              fillOpacity: 0.8,
              strokeWeight: 1,
              strokeColor: "#fff",
            },
            offset: "50%",
            repeat: "120px",
          },
        ],
        map,
      });
      polylinesRef.current.push(arrowLine);
    });

    return () => {
      polylinesRef.current.forEach((pl) => pl.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, places, activeDay]);

  return null;
}

/* ── main component ────────────────────────── */
export default function TripMap({
  city,
  places = [],
  hotels = [],
  routeStats = {},
}) {
  const [selectedMarker, setSelectedMarker] = useState(null);
  const [mapCenter, setMapCenter] = useState(null);
  const [activeDay, setActiveDay] = useState(null);

  useEffect(() => {
    if (!city) return;
    const normalized =
      Object.keys(CITY_COORDS).find(
        (k) => k.toLowerCase() === city.toLowerCase()
      ) || city;
    if (CITY_COORDS[normalized]) {
      setMapCenter(CITY_COORDS[normalized]);
    } else {
      setMapCenter({ lat: 20.5937, lng: 78.9629 });
    }
  }, [city]);

  const handleMarkerClick = useCallback((marker) => {
    setSelectedMarker(marker);
  }, []);

  const days = [...new Set(places.map((p) => p.day_number || 1))].sort();

  if (!MAPS_KEY) {
    return (
      <div className="trip-map-container" style={{ textAlign: "center", padding: "2rem" }}>
        <p>🗺️ Google Maps API key not configured.</p>
        <p style={{ fontSize: "0.8rem", color: "#888" }}>
          Add <code>VITE_GOOGLE_MAPS_API_KEY</code> to your <code>.env</code>
        </p>
      </div>
    );
  }

  if (!mapCenter) return null;

  /* build marker data */
  const allMarkers = [];

  const dayCounters = {};
  places.forEach((p, idx) => {
    const day = p.day_number || 1;
    if (activeDay && activeDay !== day) return;
    if (!dayCounters[day]) dayCounters[day] = 0;
    dayCounters[day]++;

    if (p.lat && p.lng) {
      allMarkers.push({
        id: `place-${idx}`,
        position: { lat: Number(p.lat), lng: Number(p.lng) },
        label: p.place || p.name,
        type: "place",
        day,
        order: dayCounters[day],
        time: p.time_of_day || "",
        notes: p.notes || "",
        color: DAY_COLORS[day - 1] || DAY_COLORS[0],
      });
    }
  });

  hotels.forEach((h, idx) => {
    if (h.lat && h.lng) {
      allMarkers.push({
        id: `hotel-${idx}`,
        position: { lat: Number(h.lat), lng: Number(h.lng) },
        label: h.name,
        type: "hotel",
        area: h.area || "",
        rating: h.rating || 0,
        price: h.price_per_night || 0,
        color: HOTEL_COLOR,
      });
    }
  });

  return (
    <div className="trip-map-container">
      <APIProvider apiKey={MAPS_KEY}>
        <Map
          defaultCenter={mapCenter}
          defaultZoom={12}
          mapId="voyanta-trip-map"
          gestureHandling="greedy"
          disableDefaultUI={false}
          style={{ width: "100%", height: "100%" }}
        >
          <RoutePolylines places={places} activeDay={activeDay} />

          {allMarkers.map((m) => (
            <AdvancedMarker
              key={m.id}
              position={m.position}
              title={m.label}
              onClick={() => handleMarkerClick(m)}
            >
              {m.type === "place" ? (
                <div
                  className="map-numbered-marker"
                  style={{ background: m.color }}
                >
                  {m.order}
                </div>
              ) : (
                <Pin
                  background={m.color}
                  borderColor={m.type === "hotel" ? "#92400E" : "#1E3A5F"}
                  glyphColor="white"
                  scale={m.type === "hotel" ? 1.2 : 1}
                />
              )}
            </AdvancedMarker>
          ))}

          <AdvancedMarker
            position={mapCenter}
            title={`${city} Center`}
            onClick={() =>
              handleMarkerClick({
                id: "center",
                position: mapCenter,
                label: `📍 ${city}`,
                type: "center",
              })
            }
          >
            <div style={{ fontSize: "1.5rem" }}>📍</div>
          </AdvancedMarker>

          {selectedMarker && (
            <InfoWindow
              position={selectedMarker.position}
              onCloseClick={() => setSelectedMarker(null)}
            >
              <div style={{ maxWidth: 220, fontFamily: "Inter, sans-serif" }}>
                <strong>{selectedMarker.label}</strong>
                {selectedMarker.type === "place" && (
                  <>
                    <div style={{ fontSize: "0.78rem", color: "#555", marginTop: 4 }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 8px",
                          borderRadius: 8,
                          color: "#fff",
                          background: selectedMarker.color,
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          marginRight: 6,
                        }}
                      >
                        Day {selectedMarker.day} · #{selectedMarker.order}
                      </span>
                      {selectedMarker.time && <span>🕐 {selectedMarker.time}</span>}
                    </div>
                    {selectedMarker.notes && (
                      <p style={{ fontSize: "0.76rem", color: "#666", marginTop: 4 }}>
                        💡 {selectedMarker.notes}
                      </p>
                    )}
                  </>
                )}
                {selectedMarker.type === "hotel" && (
                  <>
                    {selectedMarker.area && (
                      <p style={{ fontSize: "0.78rem", color: "#666", marginTop: 4 }}>
                        📍 {selectedMarker.area}
                      </p>
                    )}
                    <div style={{ fontSize: "0.78rem", marginTop: 4 }}>
                      {selectedMarker.rating > 0 && (
                        <span>{"⭐".repeat(Math.round(selectedMarker.rating))} </span>
                      )}
                      {selectedMarker.price > 0 && (
                        <span style={{ color: "#D97706", fontWeight: 600 }}>
                          ₹{selectedMarker.price.toLocaleString()}/night
                        </span>
                      )}
                    </div>
                  </>
                )}
                {selectedMarker.type === "center" && (
                  <p style={{ color: "#888", fontSize: "0.78rem" }}>City center</p>
                )}
              </div>
            </InfoWindow>
          )}
        </Map>
      </APIProvider>

      {/* day filter buttons */}
      {days.length > 0 && (
        <div className="map-day-filters">
          <button
            className={`map-day-btn ${activeDay === null ? "map-day-btn--active" : ""}`}
            onClick={() => setActiveDay(null)}
          >
            All
          </button>
          {days.map((d) => (
            <button
              key={d}
              className={`map-day-btn ${activeDay === d ? "map-day-btn--active" : ""}`}
              style={{
                borderColor: activeDay === d ? DAY_COLORS[d - 1] : undefined,
                background: activeDay === d ? DAY_COLORS[d - 1] : undefined,
                color: activeDay === d ? "white" : undefined,
              }}
              onClick={() => setActiveDay(activeDay === d ? null : d)}
            >
              Day {d}
            </button>
          ))}
        </div>
      )}

      {/* legend */}
      <div className="map-legend">
        {days.map((d) => {
          const dayKey = `day${d}`;
          const stats = routeStats[dayKey];
          return (
            <span key={d} className="map-legend-item">
              <span
                className="map-legend-dot"
                style={{ background: DAY_COLORS[d - 1] || DAY_COLORS[0] }}
              />
              Day {d}
              {stats && (
                <span className="map-legend-distance">
                  {stats.totalKm} km
                </span>
              )}
            </span>
          );
        })}
        {hotels.length > 0 && (
          <span className="map-legend-item">
            <span className="map-legend-dot" style={{ background: HOTEL_COLOR }} />
            Hotels
          </span>
        )}
      </div>
    </div>
  );
}
