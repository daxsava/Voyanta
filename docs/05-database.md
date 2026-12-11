# 05 · Database — schema, relationships and Row Level Security

Voyanta uses **Supabase**, which is a hosted **PostgreSQL** database plus Auth, with an auto-generated
REST API that `supabase-js` talks to.

SQL files, in the order they're applied (`database/`):

1. `schema.sql` — tables, indexes, first RLS policies
2. `seed.sql` — 125 places (25 per city)
3. `migration_hotels_and_fixes.sql` — `hotels` table (30 hotels), `popularity` + `is_hidden_gem` on places (15 gems), more policies
4. `fix_rls_recursion.sql` — fixes an infinite-recursion bug in the policies (explained below)

## 1. Entity-relationship diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| USERS : "same id"
  USERS ||--o{ TRIPS : creates
  TRIPS ||--o{ TRIP_MEMBERS : has
  USERS ||--o{ TRIP_MEMBERS : joins
  TRIPS ||--o{ WISHLIST : has
  PLACES ||--o{ WISHLIST : "added as"
  TRIPS ||--o{ VOTES : has
  PLACES ||--o{ VOTES : "voted on"
  TRIPS ||--o{ ITINERARY : has
  PLACES ||--o{ ITINERARY : "scheduled as"
  TRIPS ||--o{ EXPENSES : has
  USERS ||--o{ EXPENSES : pays

  USERS {
    uuid id PK "= auth.users.id"
    text email UK
    text full_name
    text avatar_url
  }
  TRIPS {
    uuid id PK
    text title
    text destination_city
    int days
    numeric budget
    text invite_code UK
    uuid created_by FK
  }
  TRIP_MEMBERS {
    uuid id PK
    uuid trip_id FK
    uuid user_id FK
    text role "admin|member"
  }
  PLACES {
    serial id PK
    text name
    text city
    text category
    float latitude
    float longitude
    numeric rating
    numeric average_visit_duration_hours
    text best_time_of_day
    int popularity
    bool is_hidden_gem
  }
  HOTELS {
    serial id PK
    text name
    text city
    text area
    float latitude
    float longitude
    numeric rating
    int price_per_night
    text price_category
  }
  WISHLIST {
    uuid id PK
    uuid trip_id FK
    int place_id FK
    uuid added_by FK
  }
  VOTES {
    uuid id PK
    uuid trip_id FK
    int place_id FK
    uuid user_id FK
    int vote "-1 or 1"
  }
  ITINERARY {
    uuid id PK
    uuid trip_id FK
    int day_number
    int place_id FK
    text time_of_day
    int order
    text notes
  }
  EXPENSES {
    uuid id PK
    uuid trip_id FK
    uuid paid_by FK
    text description
    numeric amount
    uuid_array split_among
  }
```

## 2. Tables, one line each

| Table          | What a row means                    | Notable constraints                                                                     |
| -------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `users`        | Profile for a Supabase Auth user    | `id` references `auth.users(id)`; created on first login by `ensureUserProfile()`       |
| `trips`        | One trip                            | `days > 0`, `invite_code` unique                                                        |
| `trip_members` | User X is in trip Y                 | `UNIQUE(trip_id, user_id)`, `role IN ('admin','member')`                                |
| `places`       | A curated tourist place             | `category` in 7 values, `best_time_of_day` in 4 slots, rating 1–5                       |
| `hotels`       | A curated hotel                     | `price_category IN ('budget','mid-range','luxury')`                                     |
| `wishlist`     | User added place to trip's wishlist | `UNIQUE(trip_id, place_id, added_by)`                                                   |
| `votes`        | User's vote on a place in a trip    | `vote IN (-1, 1)`, `UNIQUE(trip_id, place_id, user_id)` → one vote per person per place |
| `itinerary`    | One stop: day N, position K         | `UNIQUE(trip_id, day_number, "order")`                                                  |
| `expenses`     | Someone paid for something          | `amount > 0`                                                                            |

**Design points to mention:**

- **`ON DELETE CASCADE`** on every `trip_id` foreign key → deleting a trip removes its members, votes,
  wishlist, itinerary and expenses automatically. The API's delete route is one query.
- **UNIQUE constraints enforce business rules** in the database (one vote per user per place), not just in code.
- **CHECK constraints** keep data valid even if a client bypasses the UI.
- **Indexes** on the columns we filter by: `trip_id` everywhere, `(trip_id, place_id)` on votes,
  `invite_code`, `user_id` on members.
- `places` and `hotels` use `SERIAL` integer ids (small numbers are easier for the AI to copy correctly);
  user-created rows use **UUIDs** (unguessable, safe to expose in URLs).

## 3. Row Level Security (RLS) — the database's own access control

RLS lets Postgres decide, **per row**, whether the current user may see or change it.
Supabase passes the logged-in user's id into SQL as `auth.uid()`.

Because the browser talks to Supabase directly for simple reads/writes, **RLS is what actually
protects the data** — the anon key in the browser is public.

### The policies, in plain English

| Table              | Read                                             | Write                                                     |
| ------------------ | ------------------------------------------------ | --------------------------------------------------------- |
| `places`, `hotels` | Everyone                                         | Nobody (seeded by admin)                                  |
| `users`            | Any logged-in user (needed to show member names) | Insert / update **your own** profile only                 |
| `trips`            | Trips **you're a member of**                     | Create with `created_by = you`; creator can update/delete |
| `trip_members`     | Members of **your** trips                        | Insert yourself only (`user_id = you`)                    |
| `wishlist`         | Your trips' wishlist                             | Add as yourself to your trips; delete your own items      |
| `votes`            | Your trips' votes                                | Vote as yourself in your trips; change your own votes     |
| `itinerary`        | Your trips' itinerary                            | Members can save / delete                                 |
| `expenses`         | Your trips' expenses                             | Add with `paid_by = you` in your trips                    |

Typical policy:

```sql
CREATE POLICY "Members can cast votes" ON votes FOR INSERT WITH CHECK (
  auth.uid() = user_id                         -- you can only vote as yourself
  AND trip_id IN (SELECT get_my_trip_ids())    -- only in trips you belong to
);
```

`USING (...)` filters which existing rows are visible/changeable; `WITH CHECK (...)` validates new rows.

### The infinite-recursion bug (great interview story)

**Problem.** The original policy on `trip_members` was:

```sql
CREATE POLICY "Members read members" ON trip_members FOR SELECT USING (
  trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
);
```

To check if you may read a `trip_members` row, Postgres runs a query **on `trip_members`** — which
triggers the same policy again → _"infinite recursion detected in policy for relation trip_members"_.

**Fix** (`fix_rls_recursion.sql`): a `SECURITY DEFINER` function that runs with the owner's rights
(so RLS doesn't re-apply inside it), and every policy uses it:

```sql
CREATE FUNCTION get_my_trip_ids() RETURNS SETOF UUID
LANGUAGE SQL SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT trip_id FROM trip_members WHERE user_id = auth.uid();
$$;

CREATE POLICY "Members read members" ON trip_members FOR SELECT
  USING (trip_id IN (SELECT get_my_trip_ids()));
```

Why it's safe: the function only ever returns **the caller's own** trip ids (`auth.uid()`), and
`SET search_path` prevents search-path hijacking.

## 4. Defence in depth: RLS + app checks

| Layer                       | Where              | Protects against                                                       |
| --------------------------- | ------------------ | ---------------------------------------------------------------------- |
| RLS policies                | Postgres           | Anyone using the public anon key directly (browser, curl)              |
| `requireAuth`               | Express            | Unauthenticated API calls                                              |
| `requireTripMember/Admin`   | Express            | Logged-in users touching other people's trips (IDOR)                   |
| Per-request client `req.db` | Express            | Server bugs: even server queries run as the user, so RLS still applies |
| Zod + CHECK constraints     | Express + Postgres | Malformed or out-of-range data                                         |

## 5. Known limitation: joining by invite code

The "Join with code" flow looks up the trip by `invite_code` from the browser — but the trips
SELECT policy only shows trips **you're already a member of**, so a new user can't find the trip.

Good fix (and a good "what would you improve?" answer): a server endpoint `POST /api/trips/join`
that looks the code up with elevated rights (or a `SECURITY DEFINER` SQL function `join_trip(code)`),
inserts the membership, and rate-limits attempts so codes can't be brute-forced. Also generate codes with
`crypto.randomBytes` instead of `Math.random()`.
