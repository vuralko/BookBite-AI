-- BookBite-AI: Restaurant Reservation SaaS - Initial Schema
-- Migration 001: Complete database schema

-- Users table (extends Supabase auth)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  phone text DEFAULT '',
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'staff')),
  subscription_tier text DEFAULT 'free',
  subscription_status text DEFAULT 'active',
  is_trial_active boolean DEFAULT true,
  trial_start_date timestamptz DEFAULT now(),
  trial_end_date timestamptz DEFAULT (now() + interval '14 days'),
  trial_days integer DEFAULT 14,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Businesses table
CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  phone text,
  address text,
  cuisine_type text,
  description text,
  logo_url text,
  status text DEFAULT 'active',
  onboarding_completed boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Business-User junction (multi-tenant)
CREATE TABLE IF NOT EXISTS public.business_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'manager', 'staff')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, business_id)
);

-- Branches
CREATE TABLE IF NOT EXISTS public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  phone text,
  working_hours jsonb DEFAULT '{}',
  timezone text DEFAULT 'Europe/Istanbul',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Tables (restaurant tables)
CREATE TABLE IF NOT EXISTS public.tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id),
  name text NOT NULL,
  capacity integer NOT NULL DEFAULT 4,
  section text,
  status text DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'occupied', 'maintenance')),
  position_x real DEFAULT 0,
  position_y real DEFAULT 0,
  rotation real DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Menu Categories
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_en text,
  description text,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- Menu Items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_en text,
  description text,
  price numeric(10,2) NOT NULL DEFAULT 0,
  is_available boolean DEFAULT true,
  dietary_tags text[] DEFAULT '{}',
  allergens text[] DEFAULT '{}',
  image_url text,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Chat Customers (from messaging platforms)
CREATE TABLE IF NOT EXISTS public.chat_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text,
  phone text,
  email text,
  platform_type text NOT NULL CHECK (platform_type IN ('whatsapp', 'instagram')),
  platform_user_id text NOT NULL,
  dietary_preferences text[] DEFAULT '{}',
  allergies text[] DEFAULT '{}',
  favorite_dishes text[] DEFAULT '{}',
  preferred_seating text,
  special_dates jsonb DEFAULT '{}',
  lifecycle_stage text DEFAULT 'new',
  value_tier text DEFAULT 'bronze',
  engagement_level text DEFAULT 'silent',
  total_bookings integer DEFAULT 0,
  total_spent numeric(10,2) DEFAULT 0,
  last_booking_date timestamptz,
  churn_risk_score real DEFAULT 0,
  preferred_services text[] DEFAULT '{}',
  preferences jsonb DEFAULT '{}',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(business_id, platform_type, platform_user_id)
);

-- Reservations
CREATE TABLE IF NOT EXISTS public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id),
  customer_id uuid,
  chat_customer_id uuid REFERENCES public.chat_customers(id),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  party_size integer NOT NULL DEFAULT 2,
  reservation_date date NOT NULL,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  duration_minutes integer DEFAULT 120,
  status text DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show')),
  table_ids uuid[] DEFAULT '{}',
  special_requests text,
  dietary_notes text,
  occasion text,
  source text DEFAULT 'manual' CHECK (source IN ('manual', 'whatsapp', 'instagram', 'website', 'phone', 'walk_in')),
  reservation_code text,
  booked_by text,
  booked_by_platform text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Reservation-Tables junction
CREATE TABLE IF NOT EXISTS public.reservation_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid REFERENCES public.reservations(id) ON DELETE CASCADE,
  table_id uuid REFERENCES public.tables(id) ON DELETE CASCADE,
  UNIQUE(reservation_id, table_id)
);

-- Chat Messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.chat_customers(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_from_business boolean DEFAULT false,
  platform_type text,
  created_at timestamptz DEFAULT now()
);

-- Conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.chat_customers(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('whatsapp', 'instagram')),
  status text DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  auto_mode boolean DEFAULT true,
  last_message_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Branch Knowledge Base
CREATE TABLE IF NOT EXISTS public.branch_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id),
  title text NOT NULL,
  content text NOT NULL,
  knowledge_type text DEFAULT 'general_info' CHECK (knowledge_type IN ('faq', 'policy', 'promotion', 'announcement', 'general_info')),
  is_active boolean DEFAULT true,
  priority integer DEFAULT 0,
  tags text[] DEFAULT '{}',
  start_date timestamptz,
  end_date timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Messaging Platforms
CREATE TABLE IF NOT EXISTS public.messaging_platforms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  platform_type text NOT NULL CHECK (platform_type IN ('whatsapp', 'instagram')),
  platform_details jsonb DEFAULT '{}',
  is_connected boolean DEFAULT false,
  webhook_verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- AI Usage Logs
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id uuid,
  model text,
  input_tokens integer DEFAULT 0,
  output_tokens integer DEFAULT 0,
  total_tokens integer DEFAULT 0,
  estimated_cost_usd numeric(10,6) DEFAULT 0,
  message_type text,
  created_at timestamptz DEFAULT now()
);

-- Waitlist Entries
CREATE TABLE IF NOT EXISTS public.waitlist_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  customer_phone text,
  party_size integer DEFAULT 2,
  requested_date timestamptz,
  estimated_wait_minutes integer,
  status text DEFAULT 'waiting' CHECK (status IN ('waiting', 'seated', 'left', 'cancelled')),
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Analytics Cache
CREATE TABLE IF NOT EXISTS public.analytics_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  date date NOT NULL,
  metrics jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_business_users_user ON public.business_users(user_id);
CREATE INDEX IF NOT EXISTS idx_business_users_business ON public.business_users(business_id);
CREATE INDEX IF NOT EXISTS idx_branches_business ON public.branches(business_id);
CREATE INDEX IF NOT EXISTS idx_tables_business ON public.tables(business_id);
CREATE INDEX IF NOT EXISTS idx_reservations_business ON public.reservations(business_id);
CREATE INDEX IF NOT EXISTS idx_reservations_date ON public.reservations(reservation_date);
CREATE INDEX IF NOT EXISTS idx_reservations_status ON public.reservations(status);
CREATE INDEX IF NOT EXISTS idx_reservations_code ON public.reservations(reservation_code);
CREATE INDEX IF NOT EXISTS idx_chat_customers_business ON public.chat_customers(business_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_customer ON public.chat_messages(customer_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_business ON public.chat_messages(business_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_business ON public.menu_items(business_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON public.menu_items(category_id);

-- RLS Policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messaging_platforms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_cache ENABLE ROW LEVEL SECURITY;

-- Users: own row
CREATE POLICY "Users can view own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- Business Users: can see their own associations
CREATE POLICY "Users can view own business associations" ON public.business_users FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Owners can manage business users" ON public.business_users FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users bu WHERE bu.user_id = auth.uid() AND bu.business_id = business_users.business_id AND bu.role IN ('owner', 'admin'))
);

-- Businesses: via business_users
CREATE POLICY "Users can view their businesses" ON public.businesses FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = businesses.id)
);
CREATE POLICY "Owners can update businesses" ON public.businesses FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = businesses.id AND role IN ('owner', 'admin'))
);

-- Branches
CREATE POLICY "Business members can view branches" ON public.branches FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = branches.business_id)
);
CREATE POLICY "Business admins can manage branches" ON public.branches FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = branches.business_id AND role IN ('owner', 'admin', 'manager'))
);

-- Tables
CREATE POLICY "Business members can view tables" ON public.tables FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = tables.business_id)
);
CREATE POLICY "Business admins can manage tables" ON public.tables FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = tables.business_id AND role IN ('owner', 'admin', 'manager'))
);

-- Menu Categories
CREATE POLICY "Business members can view menu categories" ON public.menu_categories FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = menu_categories.business_id)
);
CREATE POLICY "Business admins can manage menu categories" ON public.menu_categories FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = menu_categories.business_id AND role IN ('owner', 'admin', 'manager'))
);

-- Menu Items
CREATE POLICY "Business members can view menu items" ON public.menu_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = menu_items.business_id)
);
CREATE POLICY "Business admins can manage menu items" ON public.menu_items FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = menu_items.business_id AND role IN ('owner', 'admin', 'manager'))
);

-- Reservations
CREATE POLICY "Business members can view reservations" ON public.reservations FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = reservations.business_id)
);
CREATE POLICY "Business members can manage reservations" ON public.reservations FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = reservations.business_id)
);

-- Chat Customers
CREATE POLICY "Business members can view chat customers" ON public.chat_customers FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = chat_customers.business_id)
);
CREATE POLICY "Business members can manage chat customers" ON public.chat_customers FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = chat_customers.business_id)
);

-- Chat Messages
CREATE POLICY "Business members can view messages" ON public.chat_messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = chat_messages.business_id)
);
CREATE POLICY "Business members can manage messages" ON public.chat_messages FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = chat_messages.business_id)
);

-- Conversations
CREATE POLICY "Business members can view conversations" ON public.conversations FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = conversations.business_id)
);
CREATE POLICY "Business members can manage conversations" ON public.conversations FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = conversations.business_id)
);

-- Branch Knowledge
CREATE POLICY "Business members can view knowledge" ON public.branch_knowledge FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = branch_knowledge.business_id)
);
CREATE POLICY "Business admins can manage knowledge" ON public.branch_knowledge FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = branch_knowledge.business_id AND role IN ('owner', 'admin', 'manager'))
);

-- Messaging Platforms
CREATE POLICY "Business members can view platforms" ON public.messaging_platforms FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = messaging_platforms.business_id)
);
CREATE POLICY "Business admins can manage platforms" ON public.messaging_platforms FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = messaging_platforms.business_id AND role IN ('owner', 'admin'))
);

-- Waitlist
CREATE POLICY "Business members can view waitlist" ON public.waitlist_entries FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = waitlist_entries.business_id)
);
CREATE POLICY "Business members can manage waitlist" ON public.waitlist_entries FOR ALL USING (
  EXISTS (SELECT 1 FROM public.business_users WHERE user_id = auth.uid() AND business_id = waitlist_entries.business_id)
);

-- Trigger for auto-creating user profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'role', 'admin')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to check if user is platform admin
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid()
    AND role = 'admin'
    AND email IN (SELECT unnest(string_to_array(current_setting('app.admin_emails', true), ',')))
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
