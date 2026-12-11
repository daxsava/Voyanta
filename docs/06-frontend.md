# 06 · Frontend — React app, auth flow and design system

Stack: **React 19**, **Vite**, **React Router 7**, **axios**, **supabase-js**, **@vis.gl/react-google-maps**.
Code: `client/src/`.

## 1. How the app boots

`main.jsx`:

```jsx
<StrictMode>
  <BrowserRouter>
    {" "}
    // URL-based routing
    <AuthProvider>
      {" "}
      // makes `user` available everywhere
      <App />
    </AuthProvider>
  </BrowserRouter>
</StrictMode>
```

It also imports `index.css` (base styles + design tokens) and then `theme.css` (the "travel journal"
theme, which overrides the base styles using the same class names).

## 2. Routing — `App.jsx`

| URL                                              | Page                                                         | Who can see it                                   |
| ------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------ |
| `/` (signed out)                                 | `LandingPage`                                                | Everyone                                         |
| `/login` (`?mode=signup` opens the sign-up form) | `LoginPage`                                                  | Everyone (redirects to `/` if already signed in) |
| `/` (signed in)                                  | `DashboardPage` — your trips                                 | Signed-in users                                  |
| `/trip/:tripId`                                  | `TripDashboardPage` — overview, members, invite code, hotels | Signed in                                        |
| `/trip/:tripId/wishlist`                         | `WishlistPage`                                               | Signed in                                        |
| `/trip/:tripId/voting`                           | `VotingPage`                                                 | Signed in                                        |
| `/trip/:tripId/itinerary`                        | `ItineraryPage` — generate / edit / optimise                 | Signed in                                        |
| `/trip/:tripId/expenses`                         | `ExpensePage`                                                | Signed in                                        |
| `/trip/:tripId/explore`                          | `ExplorePage` — map + weather                                | Signed in                                        |

`ProtectedRoute` decides:

```jsx
if (loading) return <LoadingSpinner />; // still checking the session
if (user) return children; // signed in → the app (sidebar + page)
return pathname === "/" ? <LandingPage /> : <Navigate to="/login" />;
```

## 3. Authentication flow

`context/AuthContext.jsx` is a **React Context** — global state for "who is logged in".

On load:

1. `supabase.auth.getSession()` restores the session from `localStorage` (or reads the OAuth result from the URL after a Google redirect).
2. `onAuthStateChange` keeps `user` in sync on sign-in, sign-out and token refresh.
3. `ensureUserProfile()` upserts a row in the `users` table (name, email, avatar) so other members can see your name.

Sign-in options:

| Method           | Code                                                                        | What happens                                                                     |
| ---------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Email + password | `supabase.auth.signInWithPassword`                                          | Supabase returns a session (JWT access token + refresh token)                    |
| Sign up          | `supabase.auth.signUp`                                                      | Creates the auth user; may require email confirmation                            |
| Google           | `supabase.auth.signInWithOAuth({ provider: "google", redirectTo: origin })` | Browser → Supabase → Google → Supabase callback → back to the app with a session |

**Google OAuth set-up (what had to be configured):**
Google Cloud OAuth client with the redirect URI `https://<project>.supabase.co/auth/v1/callback`;
Supabase Google provider enabled with the client id/secret; Supabase **Site URL** and **Redirect URLs**
allow-listing the app's domains (otherwise Supabase sends users to its default `localhost:3000`).

## 4. Talking to the backend — `services/api.js`

One axios instance with two **interceptors**:

```js
// before every request: attach the current access token
api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession(); // refreshes an expired token automatically
  if (data?.session) config.headers.Authorization = `Bearer ${data.session.access_token}`;
  return config;
});

// after every response: if the server says 401, sign out (→ redirected to /login)
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401) await supabase.auth.signOut();
    return Promise.reject(error);
  }
);
```

`baseURL` is `VITE_API_URL || "/api"`. Locally, Vite's dev server **proxies** `/api` to `localhost:3001`
(`vite.config.js`); on Vercel, `/api/*` is rewritten to the serverless function. Same code, no CORS.

### Which page uses what

| Page          | Supabase directly                                  | Our API                                                |
| ------------- | -------------------------------------------------- | ------------------------------------------------------ |
| Dashboard     | list trips, create trip + membership, join by code | —                                                      |
| Trip overview | trip, counts                                       | members, hotels, AI hotel picks, update / delete trip  |
| Wishlist      | add / remove items                                 | places catalogue, who-wishlisted-what                  |
| Voting        | cast / change votes                                | vote totals with names                                 |
| Itinerary     | load / save itinerary rows                         | **generate**, **edit**, distance, optimise             |
| Expenses      | add expenses                                       | split / settlements                                    |
| Explore       | —                                                  | hotels, route distance; plus Google Maps + OpenWeather |

## 5. Notable components

| Component            | What it does                                                                                                         | Interesting detail                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TripMap.jsx`        | Google Map with numbered markers per day, coloured route polylines with arrows, hotel pins, info windows, day filter | Polylines are created with the raw `google.maps.Polyline` API inside a `useEffect`, and cleaned up on re-render                                      |
| `WeatherWidget.jsx`  | Current weather + 5-day forecast from OpenWeather                                                                    | Picks the noon entry from the 3-hourly forecast for each day                                                                                         |
| `Sidebar.jsx`        | Dark navigation rail with the current trip's cover photo                                                             | Fetches the trip title/city for the card                                                                                                             |
| `LoadingSpinner.jsx` | "Now boarding" flight animation                                                                                      | Pure SVG: `animateMotion` moves the plane along the arc with `rotate="auto"`; the trail uses `stroke-dashoffset`; `role="status"` for screen readers |
| `Icon.jsx`           | Inline SVG icon set                                                                                                  | No icon library → smaller bundle                                                                                                                     |
| `LandingPage.jsx`    | Public marketing page                                                                                                | Sections fade in with `IntersectionObserver`; all motion off when `prefers-reduced-motion`                                                           |

## 6. Design system ("travel journal")

| Token          | Value                                                             | Use                                               |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| `--paper`      | `#F4EEE3`                                                         | Background (with a faint SVG noise "paper grain") |
| `--ink`        | `#14181F`                                                         | Text, dark surfaces                               |
| `--terracotta` | `#C2492B`                                                         | Primary accent, buttons                           |
| `--saffron`    | `#E8A33D`                                                         | Highlights, "departure board" text                |
| `--lake`       | `#1E6B73`                                                         | Secondary accent                                  |
| `--forest`     | `#2F5D3A`                                                         | Success / nature                                  |
| Fonts          | Fraunces (display serif), DM Sans (body), JetBrains Mono (labels) |                                                   |

Signature UI ideas: trips shown as **boarding passes** (CSS `mask` with radial gradients makes the ticket
notches), a destination photo strip that expands on hover (container queries flip labels vertical when narrow),
and a split-flap "departure board" on the landing page. Destination photos are hot-linked from Unsplash's CDN
with size parameters (`?w=…&q=75`) so each card downloads only the size it needs.

Responsive breakpoints: 1024 px and 768 px in the app; 1024 / 880 / 560 px on the landing page.

## 7. React concepts you should be able to explain from this code

- **Context** (`AuthContext`) — avoid passing `user` through every component.
- **`useEffect` with dependencies** — reload trip data when `tripId` in the URL changes.
- **Cleanup functions** — unsubscribe from auth changes; remove map polylines; disconnect the IntersectionObserver.
- **Controlled inputs** — form fields bound to `useState`.
- **Protected routes** — render based on auth state, redirect otherwise.
- **Environment variables in Vite** — only `VITE_*` variables reach the browser, and they're public.
