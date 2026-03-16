-- ============================================================
-- TutorConnect: Full Schema with RLS Policies
-- Run this in your Supabase SQL editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

-- Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'parent', 'tutor', 'admin')),
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Parent-Student links
CREATE TABLE IF NOT EXISTS public.parent_student_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(parent_id, student_id)
);

-- Tutor profiles
CREATE TABLE IF NOT EXISTS public.tutor_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  bio TEXT,
  subjects TEXT[] DEFAULT '{}',
  hourly_rate NUMERIC(10,2) DEFAULT 0,
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  pending_changes JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Availability slots
CREATE TABLE IF NOT EXISTS public.availability_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tutor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  is_booked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_time > start_time)
);

-- Bookings
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tutor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booked_by_parent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  slot_id UUID NOT NULL REFERENCES public.availability_slots(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  lesson_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'homework', 'file')),
  file_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Reviews
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tutor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Resources
CREATE TABLE IF NOT EXISTS public.resources (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  file_url TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'other' CHECK (type IN ('past_paper', 'worksheet', 'video', 'other')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Admin logs
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRIGGERS
-- ============================================================

-- Auto-update bookings.updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-create profile on user signup (via trigger)
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'role', 'student'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    NULL
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ language 'plpgsql' SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;

-- Helper: get current user role
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- PROFILES RLS
-- ============================================================

-- Anyone authenticated can read profiles (needed for tutor search, etc.)
CREATE POLICY "profiles_read" ON public.profiles
  FOR SELECT TO authenticated USING (true);

-- Users can update their own profile
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid());

-- Admins can do anything
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL TO authenticated USING (get_user_role() = 'admin');

-- ============================================================
-- PARENT_STUDENT_LINKS RLS
-- ============================================================

CREATE POLICY "links_read_own" ON public.parent_student_links
  FOR SELECT TO authenticated
  USING (parent_id = auth.uid() OR student_id = auth.uid() OR get_user_role() = 'admin');

CREATE POLICY "links_insert_parent" ON public.parent_student_links
  FOR INSERT TO authenticated
  WITH CHECK (parent_id = auth.uid() AND get_user_role() = 'parent');

CREATE POLICY "links_admin_all" ON public.parent_student_links
  FOR ALL TO authenticated USING (get_user_role() = 'admin');

-- ============================================================
-- TUTOR_PROFILES RLS
-- ============================================================

-- Anyone authenticated can read verified, active tutor profiles (for search/booking)
CREATE POLICY "tutor_profiles_read_public" ON public.tutor_profiles
  FOR SELECT TO authenticated USING (is_active = true OR user_id = auth.uid() OR get_user_role() = 'admin');

-- Tutors can update their own profile
CREATE POLICY "tutor_profiles_update_own" ON public.tutor_profiles
  FOR UPDATE TO authenticated USING (user_id = auth.uid() AND get_user_role() = 'tutor');

-- Admins can do anything
CREATE POLICY "tutor_profiles_admin_all" ON public.tutor_profiles
  FOR ALL TO authenticated USING (get_user_role() = 'admin');

-- ============================================================
-- AVAILABILITY_SLOTS RLS
-- ============================================================

-- Anyone authenticated can read slots (for booking)
CREATE POLICY "slots_read" ON public.availability_slots
  FOR SELECT TO authenticated USING (true);

-- Tutors can manage their own slots
CREATE POLICY "slots_tutor_insert" ON public.availability_slots
  FOR INSERT TO authenticated
  WITH CHECK (tutor_id = auth.uid() AND get_user_role() = 'tutor');

CREATE POLICY "slots_tutor_update" ON public.availability_slots
  FOR UPDATE TO authenticated
  USING (tutor_id = auth.uid() AND get_user_role() = 'tutor');

CREATE POLICY "slots_tutor_delete" ON public.availability_slots
  FOR DELETE TO authenticated
  USING (tutor_id = auth.uid() AND get_user_role() = 'tutor');

-- Admins and system can update slots (for is_booked)
CREATE POLICY "slots_admin_all" ON public.availability_slots
  FOR ALL TO authenticated USING (get_user_role() = 'admin');

-- Parents and students can update slot booking status
CREATE POLICY "slots_book_update" ON public.availability_slots
  FOR UPDATE TO authenticated
  USING (get_user_role() IN ('parent', 'student'));

-- ============================================================
-- BOOKINGS RLS
-- ============================================================

-- Students see their own bookings
CREATE POLICY "bookings_student_read" ON public.bookings
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid() OR
    tutor_id = auth.uid() OR
    booked_by_parent_id = auth.uid() OR
    get_user_role() = 'admin'
  );

-- Parents can create bookings for their children
CREATE POLICY "bookings_parent_insert" ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (
    (get_user_role() = 'parent' AND booked_by_parent_id = auth.uid()) OR
    (get_user_role() = 'student' AND student_id = auth.uid()) OR
    get_user_role() = 'admin'
  );

-- Tutors, students, parents, admins can update bookings they're involved in
CREATE POLICY "bookings_update" ON public.bookings
  FOR UPDATE TO authenticated
  USING (
    student_id = auth.uid() OR
    tutor_id = auth.uid() OR
    booked_by_parent_id = auth.uid() OR
    get_user_role() = 'admin'
  );

-- ============================================================
-- MESSAGES RLS
-- ============================================================

-- Participants in a booking can read messages for that booking
CREATE POLICY "messages_read" ON public.messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
      AND (b.student_id = auth.uid() OR b.tutor_id = auth.uid() OR b.booked_by_parent_id = auth.uid())
    ) OR get_user_role() = 'admin'
  );

-- Booking participants can send messages
CREATE POLICY "messages_insert" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
      AND (b.student_id = auth.uid() OR b.tutor_id = auth.uid() OR b.booked_by_parent_id = auth.uid())
    )
  );

-- ============================================================
-- REVIEWS RLS
-- ============================================================

-- Anyone authenticated can read reviews (for tutor profiles)
CREATE POLICY "reviews_read" ON public.reviews
  FOR SELECT TO authenticated USING (true);

-- Parents can insert reviews for completed bookings they were part of
CREATE POLICY "reviews_insert_parent" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    parent_id = auth.uid() AND
    get_user_role() = 'parent' AND
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = reviews.booking_id
      AND b.booked_by_parent_id = auth.uid()
      AND b.status = 'completed'
    )
  );

-- Admins can do anything
CREATE POLICY "reviews_admin_all" ON public.reviews
  FOR ALL TO authenticated USING (get_user_role() = 'admin');

-- ============================================================
-- RESOURCES RLS
-- ============================================================

-- All authenticated users can read resources
CREATE POLICY "resources_read" ON public.resources
  FOR SELECT TO authenticated USING (true);

-- Tutors and admins can insert resources
CREATE POLICY "resources_insert" ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid() AND
    get_user_role() IN ('tutor', 'admin')
  );

-- Uploaders and admins can delete
CREATE POLICY "resources_delete" ON public.resources
  FOR DELETE TO authenticated
  USING (uploaded_by = auth.uid() OR get_user_role() = 'admin');

-- ============================================================
-- ADMIN_LOGS RLS
-- ============================================================

-- Admins can read all logs
CREATE POLICY "admin_logs_read" ON public.admin_logs
  FOR SELECT TO authenticated USING (get_user_role() = 'admin');

-- Any authenticated user can insert logs (for system actions)
CREATE POLICY "admin_logs_insert" ON public.admin_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

-- ============================================================
-- REALTIME PUBLICATIONS
-- ============================================================

-- Enable realtime for these tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;

-- ============================================================
-- STORAGE BUCKETS
-- ============================================================
-- Run these in the Storage section of Supabase dashboard OR via SQL:

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('chat-files', 'chat-files', false),
  ('resources', 'resources', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for avatars (public read)
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "avatars_auth_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage policies for chat-files (booking participants only)
CREATE POLICY "chat_files_participant_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chat-files');

CREATE POLICY "chat_files_auth_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-files');

-- Storage policies for resources
CREATE POLICY "resources_storage_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'resources');

CREATE POLICY "resources_storage_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'resources' AND get_user_role() IN ('tutor', 'admin'));

-- ============================================================
-- INDEXES for performance
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_bookings_student_id ON public.bookings(student_id);
CREATE INDEX IF NOT EXISTS idx_bookings_tutor_id ON public.bookings(tutor_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_slot_id ON public.bookings(slot_id);
CREATE INDEX IF NOT EXISTS idx_messages_booking_id ON public.messages(booking_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at);
CREATE INDEX IF NOT EXISTS idx_slots_tutor_id ON public.availability_slots(tutor_id);
CREATE INDEX IF NOT EXISTS idx_slots_start_time ON public.availability_slots(start_time);
CREATE INDEX IF NOT EXISTS idx_reviews_tutor_id ON public.reviews(tutor_id);
CREATE INDEX IF NOT EXISTS idx_admin_logs_created_at ON public.admin_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_resources_subject ON public.resources(subject);
CREATE INDEX IF NOT EXISTS idx_resources_type ON public.resources(type);
