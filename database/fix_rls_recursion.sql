-- ============================================
-- Fix: Infinite recursion in trip_members RLS
-- Run this in Supabase SQL Editor
-- ============================================

-- Step 1: Create a SECURITY DEFINER function that bypasses RLS
-- This lets policies check membership without triggering trip_members' own policy
CREATE OR REPLACE FUNCTION get_my_trip_ids()
RETURNS SETOF UUID
LANGUAGE SQL
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT trip_id FROM trip_members WHERE user_id = auth.uid();
$$;

-- Step 2: Drop the recursive trip_members policy (from schema.sql)
DROP POLICY IF EXISTS "Members read members" ON trip_members;

-- Step 3: Recreate trip_members SELECT policy using the function
CREATE POLICY "Members read members"
  ON trip_members FOR SELECT USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

-- Step 4: Fix trips policy too (also references trip_members)
DROP POLICY IF EXISTS "Members read trips" ON trips;
CREATE POLICY "Members read trips"
  ON trips FOR SELECT USING (
    id IN (SELECT get_my_trip_ids())
  );

-- Step 5: Update all other policies to use the function instead of subquery
-- Wishlist
DROP POLICY IF EXISTS "Members can view trip wishlist" ON wishlist;
CREATE POLICY "Members can view trip wishlist"
  ON wishlist FOR SELECT USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

DROP POLICY IF EXISTS "Members can add to wishlist" ON wishlist;
CREATE POLICY "Members can add to wishlist"
  ON wishlist FOR INSERT WITH CHECK (
    auth.uid() = added_by AND
    trip_id IN (SELECT get_my_trip_ids())
  );

-- Votes
DROP POLICY IF EXISTS "Members can view trip votes" ON votes;
CREATE POLICY "Members can view trip votes"
  ON votes FOR SELECT USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

DROP POLICY IF EXISTS "Members can cast votes" ON votes;
CREATE POLICY "Members can cast votes"
  ON votes FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    trip_id IN (SELECT get_my_trip_ids())
  );

-- Itinerary
DROP POLICY IF EXISTS "Members can view trip itinerary" ON itinerary;
CREATE POLICY "Members can view trip itinerary"
  ON itinerary FOR SELECT USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

DROP POLICY IF EXISTS "Members can save itinerary" ON itinerary;
CREATE POLICY "Members can save itinerary"
  ON itinerary FOR INSERT WITH CHECK (
    trip_id IN (SELECT get_my_trip_ids())
  );

DROP POLICY IF EXISTS "Members can delete itinerary" ON itinerary;
CREATE POLICY "Members can delete itinerary"
  ON itinerary FOR DELETE USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

-- Expenses
DROP POLICY IF EXISTS "Members can view trip expenses" ON expenses;
CREATE POLICY "Members can view trip expenses"
  ON expenses FOR SELECT USING (
    trip_id IN (SELECT get_my_trip_ids())
  );

DROP POLICY IF EXISTS "Members can add expenses" ON expenses;
CREATE POLICY "Members can add expenses"
  ON expenses FOR INSERT WITH CHECK (
    auth.uid() = paid_by AND
    trip_id IN (SELECT get_my_trip_ids())
  );
