-- Supabase RLS & Performance Setup for Qelto Lyne

-- 1. Enable RLS on all tables
ALTER TABLE "Profile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Branch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Booking" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Stylist" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SupportTicket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SystemConfig" ENABLE ROW LEVEL SECURITY;

-- 2. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_profile_company_id ON "Profile"(company_id);
CREATE INDEX IF NOT EXISTS idx_branch_company_id ON "Branch"(company_id);
CREATE INDEX IF NOT EXISTS idx_booking_branch_id ON "Booking"(branch_id);
CREATE INDEX IF NOT EXISTS idx_booking_created_at ON "Booking"(created_at);
CREATE INDEX IF NOT EXISTS idx_stylist_branch_id ON "Stylist"(branch_id);

-- 3. RLS Policies

-- Profile: Users can only see their own profile
CREATE POLICY "Users can view own profile" ON "Profile"
FOR SELECT USING (auth.uid()::text = id);

-- Company: Owners can view/update their own company
-- Note: Requires profile linkage or email match
CREATE POLICY "Owners can view own company" ON "Company"
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM "Profile" 
    WHERE "Profile".id = auth.uid()::text 
    AND "Profile".company_id = "Company".id
  )
);

-- Branch: Public can view approved branches
CREATE POLICY "Public can view approved branches" ON "Branch"
FOR SELECT USING (status = 'approved');

-- Branch: Owners can manage their company's branches
CREATE POLICY "Owners can manage own branches" ON "Branch"
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM "Profile" 
    WHERE "Profile".id = auth.uid()::text 
    AND "Profile".company_id = "Branch".company_id
  )
);

-- Booking: Public can create bookings
CREATE POLICY "Public can create bookings" ON "Booking"
FOR INSERT WITH CHECK (true);

-- Booking: Customers can view their own booking via ref (shared secret)
-- (Open policy for ref-based tracking)
CREATE POLICY "Public can view booking via ref" ON "Booking"
FOR SELECT USING (true);

-- Booking: Owners can manage bookings for their branches
CREATE POLICY "Owners can manage branch bookings" ON "Booking"
FOR ALL USING (
  EXISTS (
    SELECT 1 FROM "Branch"
    JOIN "Profile" ON "Branch".company_id = "Profile".company_id
    WHERE "Profile".id = auth.uid()::text
    AND "Branch".id = "Booking".branch_id
  )
);

-- SystemConfig: Everyone can read
CREATE POLICY "Public can read system config" ON "SystemConfig"
FOR SELECT USING (true);

-- 4. Master Admin Bypass (Optional: apply to specific role if exists)
-- (In this POC, we rely on server-side Master Key which bypasses RLS via service_role usage if needed)
