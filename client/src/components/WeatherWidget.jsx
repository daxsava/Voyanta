import { useEffect, useState } from "react";
import axios from "axios";

const API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;
const BASE = "https://api.openweathermap.org/data/2.5";

const WEATHER_ICONS = {
  "01d": "☀️", "01n": "🌙",
  "02d": "⛅", "02n": "☁️",
  "03d": "☁️", "03n": "☁️",
  "04d": "☁️", "04n": "☁️",
  "09d": "🌧️", "09n": "🌧️",
  "10d": "🌦️", "10n": "🌧️",
  "11d": "⛈️", "11n": "⛈️",
  "13d": "❄️", "13n": "❄️",
  "50d": "🌫️", "50n": "🌫️",
};

function getIcon(code) {
  return WEATHER_ICONS[code] || "🌤️";
}

function getDayName(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", { weekday: "short" });
}

export default function WeatherWidget({ city }) {
  const [current, setCurrent] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!city) return;
    loadWeather();
  }, [city]);

  async function loadWeather() {
    setLoading(true);
    setError(null);
    try {
      const [curRes, foreRes] = await Promise.all([
        axios.get(`${BASE}/weather`, {
          params: { q: `${city},IN`, appid: API_KEY, units: "metric" },
        }),
        axios.get(`${BASE}/forecast`, {
          params: { q: `${city},IN`, appid: API_KEY, units: "metric" },
        }),
      ]);

      setCurrent(curRes.data);

      // Extract one forecast per day (noon entries)
      const daily = [];
      const seen = new Set();
      foreRes.data.list.forEach((item) => {
        const day = new Date(item.dt * 1000).toDateString();
        if (!seen.has(day) && daily.length < 5) {
          seen.add(day);
          daily.push(item);
        }
      });
      setForecast(daily);
    } catch (err) {
      console.error("Weather fetch error:", err);
      setError("Could not load weather data");
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="weather-widget">
        <div className="weather-loading">
          <div className="weather-loading-spinner" />
          <span>Loading weather…</span>
        </div>
      </div>
    );
  }

  if (error || !current) {
    return (
      <div className="weather-widget">
        <div className="weather-error">
          <span>🌧️</span>
          <p>{error || "Weather unavailable"}</p>
          <button className="btn btn-sm btn-secondary" onClick={loadWeather}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const iconCode = current.weather[0]?.icon || "01d";

  return (
    <div className="weather-widget">
      {/* Header */}
      <div className="weather-header">
        <span className="weather-label">🌤️ Weather</span>
        <span className="weather-city">{current.name}</span>
      </div>

      {/* Current Weather */}
      <div className="weather-current">
        <div className="weather-current-left">
          <span className="weather-big-icon">{getIcon(iconCode)}</span>
          <div>
            <div className="weather-temp">{Math.round(current.main.temp)}°C</div>
            <div className="weather-desc">{current.weather[0]?.description}</div>
          </div>
        </div>
        <div className="weather-current-right">
          <div className="weather-detail">
            <span className="weather-detail-label">Feels like</span>
            <span className="weather-detail-value">{Math.round(current.main.feels_like)}°C</span>
          </div>
          <div className="weather-detail">
            <span className="weather-detail-label">Humidity</span>
            <span className="weather-detail-value">{current.main.humidity}%</span>
          </div>
          <div className="weather-detail">
            <span className="weather-detail-label">Wind</span>
            <span className="weather-detail-value">{Math.round(current.wind.speed * 3.6)} km/h</span>
          </div>
        </div>
      </div>

      {/* 5-Day Forecast */}
      {forecast.length > 0 && (
        <>
          <div className="weather-divider" />
          <div className="weather-forecast-label">5-Day Forecast</div>
          <div className="weather-forecast">
            {forecast.map((f, i) => (
              <div key={i} className="weather-forecast-day">
                <span className="forecast-day-name">{getDayName(f.dt)}</span>
                <span className="forecast-icon">{getIcon(f.weather[0]?.icon)}</span>
                <span className="forecast-temp">
                  {Math.round(f.main.temp_max)}°
                  <span className="forecast-temp-low">{Math.round(f.main.temp_min)}°</span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
