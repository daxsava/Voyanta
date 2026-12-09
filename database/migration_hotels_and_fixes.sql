-- ============================================
-- Voyanta — Migration: Hotels table, missing columns, RLS fixes
-- Run this in Supabase SQL Editor AFTER schema.sql and seed.sql
-- ============================================

-- ──────────────────────────────────────────────
-- 1. Add missing columns to `places`
-- ──────────────────────────────────────────────
ALTER TABLE places ADD COLUMN IF NOT EXISTS popularity INTEGER DEFAULT 50;
ALTER TABLE places ADD COLUMN IF NOT EXISTS is_hidden_gem BOOLEAN DEFAULT false;

-- Set popularity values (higher = more popular, 1-100)
-- Goa
UPDATE places SET popularity = 95 WHERE id = 1;  -- Baga Beach
UPDATE places SET popularity = 90 WHERE id = 2;  -- Calangute Beach
UPDATE places SET popularity = 85 WHERE id = 3;  -- Anjuna Beach
UPDATE places SET popularity = 80 WHERE id = 4;  -- Fort Aguada
UPDATE places SET popularity = 75 WHERE id = 5;  -- Basilica of Bom Jesus
UPDATE places SET popularity = 60 WHERE id = 6;  -- Se Cathedral
UPDATE places SET popularity = 70 WHERE id = 7;  -- Dudhsagar Falls
UPDATE places SET popularity = 65 WHERE id = 8;  -- Anjuna Flea Market
UPDATE places SET popularity = 85 WHERE id = 9;  -- Tito's Lane
UPDATE places SET popularity = 55 WHERE id = 10; -- Club Cubana
UPDATE places SET popularity = 60 WHERE id = 11; -- Palolem Beach
UPDATE places SET popularity = 75 WHERE id = 12; -- Chapora Fort
UPDATE places SET popularity = 40 WHERE id = 13; -- Mapusa Market
UPDATE places SET popularity = 35 WHERE id = 14; -- Shri Mangeshi Temple
UPDATE places SET popularity = 25 WHERE id = 15; -- Reis Magos Fort
UPDATE places SET popularity = 30 WHERE id = 16; -- Morjim Beach
UPDATE places SET popularity = 45 WHERE id = 17; -- Curlies Beach Shack
UPDATE places SET popularity = 40 WHERE id = 18; -- Martin's Corner
UPDATE places SET popularity = 35 WHERE id = 19; -- Spice Plantation Tour
UPDATE places SET popularity = 50 WHERE id = 20; -- Casino Pride
UPDATE places SET popularity = 55 WHERE id = 21; -- Vagator Beach
UPDATE places SET popularity = 20 WHERE id = 22; -- Museum of Christian Art
UPDATE places SET popularity = 45 WHERE id = 23; -- Dona Paula Viewpoint
UPDATE places SET popularity = 30 WHERE id = 24; -- Fontainhas Latin Quarter
UPDATE places SET popularity = 60 WHERE id = 25; -- Saturday Night Market

-- Jaipur
UPDATE places SET popularity = 95 WHERE id = 26; -- Amber Fort
UPDATE places SET popularity = 95 WHERE id = 27; -- Hawa Mahal
UPDATE places SET popularity = 85 WHERE id = 28; -- City Palace
UPDATE places SET popularity = 75 WHERE id = 29; -- Jantar Mantar
UPDATE places SET popularity = 70 WHERE id = 30; -- Nahargarh Fort
UPDATE places SET popularity = 50 WHERE id = 31; -- Jaigarh Fort
UPDATE places SET popularity = 60 WHERE id = 32; -- Albert Hall Museum
UPDATE places SET popularity = 65 WHERE id = 33; -- Jal Mahal
UPDATE places SET popularity = 55 WHERE id = 34; -- Birla Mandir
UPDATE places SET popularity = 70 WHERE id = 35; -- Johari Bazaar
UPDATE places SET popularity = 55 WHERE id = 36; -- Bapu Bazaar
UPDATE places SET popularity = 60 WHERE id = 37; -- Chokhi Dhani
UPDATE places SET popularity = 50 WHERE id = 38; -- Patrika Gate
UPDATE places SET popularity = 35 WHERE id = 39; -- Galtaji Temple
UPDATE places SET popularity = 20 WHERE id = 40; -- Sisodia Rani Garden
UPDATE places SET popularity = 45 WHERE id = 41; -- Elefantastic
UPDATE places SET popularity = 30 WHERE id = 42; -- Panna Meena ka Kund
UPDATE places SET popularity = 40 WHERE id = 43; -- Raj Mandir Cinema
UPDATE places SET popularity = 15 WHERE id = 44; -- Anokhi Museum
UPDATE places SET popularity = 35 WHERE id = 45; -- 1135 AD Restaurant
UPDATE places SET popularity = 30 WHERE id = 46; -- Tapri Central
UPDATE places SET popularity = 40 WHERE id = 47; -- Bar Palladio
UPDATE places SET popularity = 25 WHERE id = 48; -- Blackout Jaipur
UPDATE places SET popularity = 45 WHERE id = 49; -- Central Park
UPDATE places SET popularity = 55 WHERE id = 50; -- Rambagh Palace

-- Manali
UPDATE places SET popularity = 90 WHERE id = 51; -- Solang Valley
UPDATE places SET popularity = 85 WHERE id = 52; -- Rohtang Pass
UPDATE places SET popularity = 80 WHERE id = 53; -- Hadimba Temple
UPDATE places SET popularity = 75 WHERE id = 54; -- Old Manali
UPDATE places SET popularity = 45 WHERE id = 55; -- Manu Temple
UPDATE places SET popularity = 60 WHERE id = 56; -- Vashisht Hot Springs
UPDATE places SET popularity = 50 WHERE id = 57; -- Jogini Waterfall
UPDATE places SET popularity = 40 WHERE id = 58; -- Tibetan Monastery
UPDATE places SET popularity = 70 WHERE id = 59; -- Mall Road
UPDATE places SET popularity = 55 WHERE id = 60; -- Beas River Rafting
UPDATE places SET popularity = 35 WHERE id = 61; -- Naggar Castle
UPDATE places SET popularity = 25 WHERE id = 62; -- Nehru Kund
UPDATE places SET popularity = 20 WHERE id = 63; -- Jana Waterfall
UPDATE places SET popularity = 75 WHERE id = 64; -- Atal Tunnel
UPDATE places SET popularity = 30 WHERE id = 65; -- Hampta Pass
UPDATE places SET popularity = 20 WHERE id = 66; -- Roerich Art Gallery
UPDATE places SET popularity = 35 WHERE id = 67; -- Lazy Dog Lounge
UPDATE places SET popularity = 45 WHERE id = 68; -- Johnson's Cafe
UPDATE places SET popularity = 25 WHERE id = 69; -- Drifters' Inn
UPDATE places SET popularity = 40 WHERE id = 70; -- Club House
UPDATE places SET popularity = 35 WHERE id = 71; -- Van Vihar
UPDATE places SET popularity = 30 WHERE id = 72; -- Manali Gompa
UPDATE places SET popularity = 30 WHERE id = 73; -- Cafe 1947
UPDATE places SET popularity = 20 WHERE id = 74; -- The Manali Inn
UPDATE places SET popularity = 25 WHERE id = 75; -- Gulaba Viewpoint

-- Udaipur
UPDATE places SET popularity = 95 WHERE id = 76; -- City Palace
UPDATE places SET popularity = 90 WHERE id = 77; -- Lake Pichola
UPDATE places SET popularity = 70 WHERE id = 78; -- Jag Mandir
UPDATE places SET popularity = 85 WHERE id = 79; -- Taj Lake Palace
UPDATE places SET popularity = 55 WHERE id = 80; -- Saheliyon ki Bari
UPDATE places SET popularity = 60 WHERE id = 81; -- Jagdish Temple
UPDATE places SET popularity = 65 WHERE id = 82; -- Fateh Sagar Lake
UPDATE places SET popularity = 50 WHERE id = 83; -- Monsoon Palace
UPDATE places SET popularity = 45 WHERE id = 84; -- Bagore ki Haveli
UPDATE places SET popularity = 30 WHERE id = 85; -- Shilpgram
UPDATE places SET popularity = 25 WHERE id = 86; -- Vintage Car Museum
UPDATE places SET popularity = 55 WHERE id = 87; -- Ambrai Ghat
UPDATE places SET popularity = 50 WHERE id = 88; -- Hathi Pol Bazaar
UPDATE places SET popularity = 40 WHERE id = 89; -- Bada Bazaar
UPDATE places SET popularity = 45 WHERE id = 90; -- Ambrai Restaurant
UPDATE places SET popularity = 35 WHERE id = 91; -- Upre by 1559 AD
UPDATE places SET popularity = 30 WHERE id = 92; -- Savage Garden
UPDATE places SET popularity = 40 WHERE id = 93; -- Night Boat Ride
UPDATE places SET popularity = 35 WHERE id = 94; -- Panera Bar
UPDATE places SET popularity = 15 WHERE id = 95; -- Ahar Cenotaphs
UPDATE places SET popularity = 30 WHERE id = 96; -- Nehru Garden
UPDATE places SET popularity = 50 WHERE id = 97; -- Karni Mata Ropeway
UPDATE places SET popularity = 25 WHERE id = 98; -- Eklingji Temple
UPDATE places SET popularity = 20 WHERE id = 99; -- Moti Magri
UPDATE places SET popularity = 25 WHERE id = 100; -- Doodh Talai

-- Kerala
UPDATE places SET popularity = 95 WHERE id = 101; -- Alleppey Backwaters
UPDATE places SET popularity = 90 WHERE id = 102; -- Munnar Tea Gardens
UPDATE places SET popularity = 70 WHERE id = 103; -- Fort Kochi Beach
UPDATE places SET popularity = 65 WHERE id = 104; -- Chinese Fishing Nets
UPDATE places SET popularity = 75 WHERE id = 105; -- Athirapally Falls
UPDATE places SET popularity = 60 WHERE id = 106; -- Periyar Wildlife
UPDATE places SET popularity = 70 WHERE id = 107; -- Kovalam Beach
UPDATE places SET popularity = 55 WHERE id = 108; -- Varkala Cliff
UPDATE places SET popularity = 50 WHERE id = 109; -- Padmanabhaswamy Temple
UPDATE places SET popularity = 35 WHERE id = 110; -- Mattancherry Palace
UPDATE places SET popularity = 30 WHERE id = 111; -- Jewish Synagogue
UPDATE places SET popularity = 40 WHERE id = 112; -- Eravikulam
UPDATE places SET popularity = 30 WHERE id = 113; -- Kumarakom Bird
UPDATE places SET popularity = 40 WHERE id = 114; -- Jew Street
UPDATE places SET popularity = 45 WHERE id = 115; -- Lulu Mall
UPDATE places SET popularity = 15 WHERE id = 116; -- Beypore Beach
UPDATE places SET popularity = 50 WHERE id = 117; -- Kathakali Centre
UPDATE places SET popularity = 35 WHERE id = 118; -- Paragon Restaurant
UPDATE places SET popularity = 25 WHERE id = 119; -- Kayees Rahmathulla
UPDATE places SET popularity = 30 WHERE id = 120; -- Dal Roti Restaurant
UPDATE places SET popularity = 35 WHERE id = 121; -- Wayanad Tree House
UPDATE places SET popularity = 20 WHERE id = 122; -- Napier Museum
UPDATE places SET popularity = 40 WHERE id = 123; -- Marari Beach
UPDATE places SET popularity = 15 WHERE id = 124; -- Thalassery Fort
UPDATE places SET popularity = 35 WHERE id = 125; -- Papanasam Beach

-- Set hidden gems (high rating but low popularity — local secrets)
UPDATE places SET is_hidden_gem = true WHERE id IN (
  15,  -- Reis Magos Fort (Goa) — rating 4.3, less known
  18,  -- Martin's Corner (Goa) — rating 4.5, local favorite
  24,  -- Fontainhas Latin Quarter (Goa) — rating 4.4, heritage gem
  42,  -- Panna Meena ka Kund (Jaipur) — rating 4.3, photogenic stepwell
  44,  -- Anokhi Museum (Jaipur) — rating 4.1, cultural gem
  45,  -- 1135 AD Restaurant (Jaipur) — rating 4.6, fine dining in fort
  63,  -- Jana Waterfall (Manali) — rating 4.2, secluded
  66,  -- Roerich Art Gallery (Manali) — rating 4.3, hidden cultural spot
  75,  -- Gulaba Viewpoint (Manali) — rating 4.4, panoramic views
  86,  -- Vintage Car Museum (Udaipur) — rating 4.1, quirky
  91,  -- Upre by 1559 AD (Udaipur) — rating 4.5, rooftop dining
  95,  -- Ahar Cenotaphs (Udaipur) — rating 4.0, quiet historical site
  116, -- Beypore Beach (Kerala) — rating 4.2, untouched
  119, -- Kayees Rahmathulla (Kerala) — rating 4.4, legendary biryani
  124  -- Thalassery Fort (Kerala) — rating 4.1, quiet coastal fort
);

-- ──────────────────────────────────────────────
-- 2. Create `hotels` table
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS hotels (
  id                SERIAL PRIMARY KEY,
  name              TEXT NOT NULL,
  city              TEXT NOT NULL,
  area              TEXT NOT NULL,
  latitude          DOUBLE PRECISION NOT NULL,
  longitude         DOUBLE PRECISION NOT NULL,
  rating            NUMERIC(2, 1) CHECK (rating >= 1 AND rating <= 5),
  price_per_night   INTEGER NOT NULL,
  price_category    TEXT NOT NULL CHECK (price_category IN ('budget', 'mid-range', 'luxury')),
  amenities         TEXT[] DEFAULT '{}',
  description       TEXT
);

CREATE INDEX IF NOT EXISTS idx_hotels_city ON hotels(city);
CREATE INDEX IF NOT EXISTS idx_hotels_price ON hotels(price_category);

-- ──────────────────────────────────────────────
-- 3. Seed hotel data
-- ──────────────────────────────────────────────
INSERT INTO hotels (name, city, area, latitude, longitude, rating, price_per_night, price_category, amenities, description)
VALUES
-- GOA HOTELS (6)
('OYO Rooms Calangute', 'Goa', 'Calangute', 15.5440, 73.7555, 3.5, 1200, 'budget',
 ARRAY['wifi', 'ac', 'parking'], 'Clean budget stay near Calangute beach, ideal for backpackers.'),
('Hotel Mandovi', 'Goa', 'Panaji', 15.4989, 73.8278, 3.8, 1800, 'budget',
 ARRAY['wifi', 'ac', 'restaurant', 'parking'], 'Heritage budget hotel in the heart of Panaji overlooking the Mandovi river.'),
('Resort Rio', 'Goa', 'Arpora', 15.5672, 73.7615, 4.2, 4500, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar'], 'Popular resort near Baga with large pool and entertainment options.'),
('Novotel Goa Shrem Hotel', 'Goa', 'Candolim', 15.5180, 73.7640, 4.3, 5500, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'kids_area'], 'Modern mid-range hotel with excellent amenities near Candolim beach.'),
('Taj Fort Aguada Resort', 'Goa', 'Sinquerim', 15.4930, 73.7740, 4.8, 15000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'beach_access', 'butler_service'], 'Iconic luxury resort built within a 16th-century Portuguese fort with private beach.'),
('W Goa', 'Goa', 'Vagator', 15.5980, 73.7360, 4.7, 18000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'beach_access', 'nightclub'], 'Ultra-modern luxury beachfront property with vibrant nightlife and sunset views.'),

-- JAIPUR HOTELS (6)
('Hotel Pearl Palace', 'Jaipur', 'Hathroi Fort', 26.9110, 75.7980, 4.0, 1500, 'budget',
 ARRAY['wifi', 'ac', 'restaurant', 'rooftop'], 'Award-winning budget hotel with rooftop restaurant and colorful decor.'),
('Zostel Jaipur', 'Jaipur', 'MI Road', 26.9150, 75.8040, 3.7, 800, 'budget',
 ARRAY['wifi', 'common_kitchen', 'lounge'], 'Vibrant backpacker hostel near MI Road with social atmosphere.'),
('Clarks Amer', 'Jaipur', 'JLN Marg', 26.8950, 75.8030, 4.2, 4800, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'banquet'], 'Well-established mid-range hotel with large grounds and multiple dining options.'),
('Samode Haveli', 'Jaipur', 'Gangapole', 26.9310, 75.8190, 4.5, 6000, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'restaurant', 'heritage'], 'Restored 175-year-old haveli with heritage charm, courtyard pool, and royal Rajasthani cuisine.'),
('Rambagh Palace', 'Jaipur', 'Bhawani Singh Road', 26.8970, 75.8050, 4.9, 25000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'polo_ground', 'butler_service'], 'Former residence of the Maharaja, now an ultra-luxury palace hotel with stunning gardens.'),
('The Oberoi Rajvilas', 'Jaipur', 'Goner Road', 26.8500, 75.8600, 4.8, 22000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'yoga', 'butler_service'], 'Sprawling luxury resort set in 32 acres of landscaped gardens with Rajasthani architecture.'),

-- MANALI HOTELS (6)
('Backpacker Panda', 'Manali', 'Old Manali', 32.2560, 77.1870, 3.8, 600, 'budget',
 ARRAY['wifi', 'common_kitchen', 'lounge', 'mountain_view'], 'Cozy backpacker hostel in Old Manali with stunning valley views.'),
('Hotel Ibex', 'Manali', 'Mall Road', 32.2400, 77.1890, 3.6, 1400, 'budget',
 ARRAY['wifi', 'ac', 'restaurant', 'parking'], 'Centrally located budget hotel on Mall Road with easy access to attractions.'),
('Johnson Lodge', 'Manali', 'Circuit House Road', 32.2420, 77.1880, 4.3, 4000, 'mid-range',
 ARRAY['wifi', 'restaurant', 'garden', 'mountain_view', 'bonfire'], 'Charming colonial-style lodge surrounded by apple orchards with excellent restaurant.'),
('Manu Allaya Resort', 'Manali', 'Sunny Side', 32.2470, 77.1850, 4.4, 5500, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'mountain_view'], 'Hillside resort with panoramic valley views, heated pool, and Ayurvedic spa.'),
('The Himalayan', 'Manali', 'Hadimba Road', 32.2440, 77.1860, 4.7, 12000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'mountain_view', 'butler_service'], 'Luxury mountain retreat near Hadimba Temple with cedar-paneled rooms and Himalayan views.'),
('Taj Resorts Manali', 'Manali', 'Haripur', 32.2350, 77.1920, 4.6, 14000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'river_view', 'yoga'], 'Riverside luxury resort with world-class spa and gourmet dining amidst deodar forests.'),

-- UDAIPUR HOTELS (6)
('Nukkad Guest House', 'Udaipur', 'Lal Ghat', 24.5760, 73.6880, 3.9, 900, 'budget',
 ARRAY['wifi', 'rooftop', 'lake_view'], 'Popular budget guesthouse at Lal Ghat with rooftop lake views.'),
('Hotel Gangaur Palace', 'Udaipur', 'Gangaur Ghat', 24.5770, 73.6870, 3.7, 1500, 'budget',
 ARRAY['wifi', 'ac', 'restaurant', 'lake_view'], 'Affordable haveli-style hotel overlooking Lake Pichola.'),
('Amet Haveli', 'Udaipur', 'Hanuman Ghat', 24.5740, 73.6850, 4.3, 4500, 'mid-range',
 ARRAY['wifi', 'restaurant', 'lake_view', 'heritage', 'rooftop'], 'Heritage lakeside haveli with the famous Ambrai restaurant and stunning palace views.'),
('Fateh Prakash Palace', 'Udaipur', 'City Palace Complex', 24.5760, 73.6910, 4.5, 6500, 'mid-range',
 ARRAY['wifi', 'restaurant', 'heritage', 'museum', 'lake_view', 'bar'], 'Grand heritage hotel within City Palace complex with antique-filled rooms.'),
('Taj Lake Palace', 'Udaipur', 'Lake Pichola', 24.5756, 73.6826, 4.9, 30000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'lake_view', 'butler_service', 'boat_transfer'], 'Iconic floating palace on Lake Pichola, consistently rated among the world''s most romantic hotels.'),
('The Oberoi Udaivilas', 'Udaipur', 'Haridasji Ki Magri', 24.5680, 73.6670, 4.8, 28000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'lake_view', 'butler_service', 'yoga'], 'Palatial luxury resort on Lake Pichola''s banks with semi-private pools and mewar-inspired architecture.'),

-- KERALA HOTELS (6)
('Vedanta Wake Up Kochi', 'Kerala', 'Fort Kochi', 9.9640, 76.2430, 3.8, 1000, 'budget',
 ARRAY['wifi', 'ac', 'common_area'], 'Modern budget stay in heritage Fort Kochi area, walking distance to Chinese nets.'),
('Greenix Village Resort', 'Kerala', 'Alleppey', 9.4930, 76.3370, 3.6, 1600, 'budget',
 ARRAY['wifi', 'ac', 'restaurant', 'backwater_view', 'parking'], 'Affordable resort near Alleppey backwaters with traditional Kerala architecture.'),
('Spice Tree Munnar', 'Kerala', 'Munnar', 10.0850, 77.0600, 4.3, 4500, 'mid-range',
 ARRAY['wifi', 'restaurant', 'tea_garden_view', 'trekking', 'bonfire'], 'Boutique resort nestled in Munnar tea plantations with guided tea walks.'),
('Marari Beach Resort', 'Kerala', 'Mararikulam', 9.5940, 76.2920, 4.4, 5800, 'mid-range',
 ARRAY['wifi', 'pool', 'spa', 'restaurant', 'beach_access', 'yoga', 'ayurveda'], 'Eco-friendly beachfront resort with Ayurvedic treatments and organic garden.'),
('Kumarakom Lake Resort', 'Kerala', 'Kumarakom', 9.5920, 76.4290, 4.7, 18000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'houseboat', 'ayurveda', 'butler_service'], 'Award-winning luxury resort on Vembanad Lake with private houseboats and infinity pool.'),
('Taj Bekal Resort', 'Kerala', 'Bekal', 12.3970, 75.0330, 4.8, 20000, 'luxury',
 ARRAY['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'beach_access', 'ayurveda', 'butler_service'], 'Stunning cliff-top luxury resort overlooking the Arabian Sea with world-class Jiva Spa.');

-- ──────────────────────────────────────────────
-- 4. RLS Policies
-- ──────────────────────────────────────────────

-- Hotels: publicly readable (like places)
ALTER TABLE hotels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Hotels are public" ON hotels FOR SELECT USING (true);

-- Users: allow INSERT for new signups (ensureUserProfile)
CREATE POLICY "Users can insert own profile"
  ON users FOR INSERT WITH CHECK (auth.uid() = id);

-- Users: allow reading other users' profiles (for member lists, expense names, etc.)
CREATE POLICY "Authenticated users can read all profiles"
  ON users FOR SELECT USING (auth.role() = 'authenticated');
-- Drop the restrictive policy first
DROP POLICY IF EXISTS "Users read own profile" ON users;

-- Trips: allow authenticated users to create trips
CREATE POLICY "Authenticated users can create trips"
  ON trips FOR INSERT WITH CHECK (auth.uid() = created_by);

-- Trip Members: allow INSERT (for joining trips)
CREATE POLICY "Users can join trips"
  ON trip_members FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Wishlist policies
CREATE POLICY "Members can view trip wishlist"
  ON wishlist FOR SELECT USING (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can add to wishlist"
  ON wishlist FOR INSERT WITH CHECK (
    auth.uid() = added_by AND
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can remove own wishlist items"
  ON wishlist FOR DELETE USING (auth.uid() = added_by);

-- Votes policies
CREATE POLICY "Members can view trip votes"
  ON votes FOR SELECT USING (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can cast votes"
  ON votes FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can update own votes"
  ON votes FOR UPDATE USING (auth.uid() = user_id);

-- Itinerary policies
CREATE POLICY "Members can view trip itinerary"
  ON itinerary FOR SELECT USING (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can save itinerary"
  ON itinerary FOR INSERT WITH CHECK (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can delete itinerary"
  ON itinerary FOR DELETE USING (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );

-- Expenses policies
CREATE POLICY "Members can view trip expenses"
  ON expenses FOR SELECT USING (
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );
CREATE POLICY "Members can add expenses"
  ON expenses FOR INSERT WITH CHECK (
    auth.uid() = paid_by AND
    trip_id IN (SELECT trip_id FROM trip_members WHERE user_id = auth.uid())
  );

-- ============================================
-- Verify
-- ============================================
-- Uncomment to verify:
-- SELECT COUNT(*) as hotel_count FROM hotels;
-- SELECT city, COUNT(*) FROM hotels GROUP BY city;
-- SELECT id, name, popularity, is_hidden_gem FROM places WHERE is_hidden_gem = true;
