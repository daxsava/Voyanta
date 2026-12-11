import axios from "axios";
import { supabase } from "./supabaseClient";

const API_URL = import.meta.env.VITE_API_URL || "/api";

const api = axios.create({ baseURL: API_URL });

// Attach the current Supabase access token to every request.
// getSession() refreshes an expired token automatically.
api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the server rejects the token, sign out; AuthContext then redirects to /login.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401) {
      const { data } = await supabase.auth.getSession();
      if (data?.session) await supabase.auth.signOut();
    }
    return Promise.reject(error);
  }
);

/* ── Places ─────────────────────────────────── */
export const fetchPlaces = (city, category) =>
  api.get("/places", { params: { city, category } }).then((r) => r.data);

/* ── Itinerary (AI) ─────────────────────────── */
export const generateItinerary = (payload) =>
  api.post("/itinerary/generate", payload).then((r) => r.data);

export const editItinerary = (payload) =>
  api.post("/itinerary/edit", payload).then((r) => r.data);

/* ── Votes ──────────────────────────────────── */
export const fetchVoteResults = (tripId) =>
  api.get(`/votes/${tripId}`).then((r) => r.data);

/* ── Expenses ───────────────────────────────── */
export const fetchExpenseSplit = (tripId) =>
  api.get(`/expenses/split/${tripId}`).then((r) => r.data);

/* ── Members ────────────────────────────────── */
export const fetchMembers = (tripId) =>
  api.get(`/members/${tripId}`).then((r) => r.data);

/* ── Wishlist Users ────────────────────────── */
export const fetchWishlistUsers = (tripId) =>
  api.get(`/wishlist/${tripId}`).then((r) => r.data);

/* ── Hotels ─────────────────────────────────── */
export const fetchHotels = (city, budget) =>
  api.get("/hotels", { params: { city, budget } }).then((r) => r.data);

export const getHotelRecommendations = (tripId, message) =>
  api.post("/hotels/recommend", { trip_id: tripId, message }).then((r) => r.data);

/* ── Trips ──────────────────────────────────── */
export const updateTrip = (tripId, payload) =>
  api.put(`/trips/${tripId}`, payload).then((r) => r.data);

export const deleteTrip = (tripId) =>
  api.delete(`/trips/${tripId}`).then((r) => r.data);

/* ── Route Optimization ────────────────────── */
export const optimizeRoute = (places) =>
  api.post("/optimize", { places }).then((r) => r.data);

export const calculateRouteDistance = (places) =>
  api.post("/optimize/distance", { places }).then((r) => r.data);

export const optimizeTripRoute = (tripId, itinerary) =>
  api.post("/optimize/trip", { trip_id: tripId, itinerary }).then((r) => r.data);

