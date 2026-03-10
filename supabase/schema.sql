-- ─────────────────────────────────────────────────────────────────────────────
-- Tutor Platform - Supabase Schema
-- Run this in your Supabase SQL editor to set up the database
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable required extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ─── ENUMS ───────────────────────────────────────────────────────────────────

create type user_role as enum ('student', 'parent', 'tutor', 'admin');
create type lesson_status as enum ('pending', 'confirmed', 'cancelled', 'completed', 'rescheduled');
create type tutor_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type message_type as enum ('text', 'homework', 'file', 'system');
create type payment_status as enum ('pending', 'paid', 'refunded', 'failed');
create type resource_type as enum ('past_paper', 'worksheet', 'video', 'link', 'document');
create type log_action as enum (
  'lesson_booked', 'lesson_cancelled', 'lesson_rescheduled', 'lesson_completed',
  'tutor_applied', 'tutor_approved', 'tutor_rejected',
  'payment_received', 'payment_refunded',
  'review_posted', 'profile_updated'
);

-- ─── PROFILES ────────────────────────────────────────────────────────────────

create table profiles (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  role          user_role not null,
  full_name     text not null,
  avatar_url    text,
  phone         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id)
);

create table student_profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  year_group  text,
  school      text,
  notes       text,
  unique (user_id)
);

create table parent_profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  unique (user_id)
);

create table tutor_profiles (
  id                  uuid primary key default uuid_generate_v4(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  profile_id          uuid not null references profiles(id) on delete cascade,
  bio                 text,
  headline            text,
  hourly_rate         numeric(10,2) not null default 0,
  subjects            text[] not null default '{}',
  qualifications      text,
  experience_years    int not null default 0,
  status              tutor_status not null default 'pending',
  stripe_account_id   text,
  average_rating      numeric(3,2) not null default 0,
  total_reviews       int not null default 0,
  total_lessons       int not null default 0,
  unique (user_id)
);

create table admin_profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  unique (user_id)
);

-- ─── PARENT-STUDENT LINKS ────────────────────────────────────────────────────

create table parent_student_links (
  id          uuid primary key default uuid_generate_v4(),
  parent_id   uuid not null references auth.users(id) on delete cascade,
  student_id  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (parent_id, student_id)
);

-- ─── TUTOR AVAILABILITY ──────────────────────────────────────────────────────

create table tutor_availability (
  id              uuid primary key default uuid_generate_v4(),
  tutor_id        uuid not null references auth.users(id) on delete cascade,
  day_of_week     smallint check (day_of_week between 0 and 6),
  start_time      time not null,
  end_time        time not null,
  is_recurring    boolean not null default true,
  specific_date   date,
  created_at      timestamptz not null default now()
);

-- ─── LESSONS ─────────────────────────────────────────────────────────────────

create table lessons (
  id                    uuid primary key default uuid_generate_v4(),
  tutor_id              uuid not null references auth.users(id),
  student_id            uuid not null references auth.users(id),
  booked_by_parent_id   uuid references auth.users(id),
  subject               text not null,
  scheduled_at          timestamptz not null,
  duration_minutes      int not null default 60,
  status                lesson_status not null default 'pending',
  video_room_url        text,
  video_room_name       text,
  notes                 text,
  cancellation_reason   text,
  cancelled_at          timestamptz,
  completed_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ─── CHAT ────────────────────────────────────────────────────────────────────

create table chat_rooms (
  id                uuid primary key default uuid_generate_v4(),
  tutor_id          uuid not null references auth.users(id),
  student_id        uuid not null references auth.users(id),
  created_at        timestamptz not null default now(),
  last_message_at   timestamptz,
  unique (tutor_id, student_id)
);

create table chat_messages (
  id                  uuid primary key default uuid_generate_v4(),
  room_id             uuid not null references chat_rooms(id) on delete cascade,
  sender_id           uuid not null references auth.users(id),
  content             text not null,
  message_type        message_type not null default 'text',
  file_url            text,
  file_name           text,
  homework_due_date   date,
  is_read             boolean not null default false,
  created_at          timestamptz not null default now()
);

-- ─── HOMEWORK ────────────────────────────────────────────────────────────────

create table homework (
  id              uuid primary key default uuid_generate_v4(),
  message_id      uuid references chat_messages(id),
  lesson_id       uuid references lessons(id),
  tutor_id        uuid not null references auth.users(id),
  student_id      uuid not null references auth.users(id),
  title           text not null,
  description     text not null,
  due_date        date not null,
  file_url        text,
  submitted       boolean not null default false,
  submitted_at    timestamptz,
  created_at      timestamptz not null default now()
);

-- ─── RESOURCES ───────────────────────────────────────────────────────────────

create table resources (
  id              uuid primary key default uuid_generate_v4(),
  uploaded_by     uuid not null references auth.users(id),
  title           text not null,
  description     text,
  subject         text not null,
  resource_type   resource_type not null,
  file_url        text,
  external_url    text,
  is_public       boolean not null default true,
  created_at      timestamptz not null default now()
);

-- ─── REVIEWS ─────────────────────────────────────────────────────────────────

create table reviews (
  id          uuid primary key default uuid_generate_v4(),
  tutor_id    uuid not null references auth.users(id),
  parent_id   uuid not null references auth.users(id),
  student_id  uuid not null references auth.users(id),
  lesson_id   uuid not null references lessons(id),
  rating      smallint not null check (rating between 1 and 5),
  comment     text,
  is_public   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (lesson_id, parent_id)
);

-- ─── PAYMENTS ────────────────────────────────────────────────────────────────

create table payments (
  id                          uuid primary key default uuid_generate_v4(),
  lesson_id                   uuid not null references lessons(id),
  payer_id                    uuid not null references auth.users(id),
  tutor_id                    uuid not null references auth.users(id),
  amount_pence                int not null,
  platform_fee_pence          int not null default 0,
  stripe_payment_intent_id    text,
  stripe_charge_id            text,
  status                      payment_status not null default 'pending',
  paid_at                     timestamptz,
  refunded_at                 timestamptz,
  created_at                  timestamptz not null default now(),
  unique (lesson_id)
);

-- ─── ADMIN LOGS ──────────────────────────────────────────────────────────────

create table admin_logs (
  id          uuid primary key default uuid_generate_v4(),
  action      log_action not null,
  actor_id    uuid not null references auth.users(id),
  target_id   uuid,
  metadata    jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

-- ─── FUNCTIONS & TRIGGERS ────────────────────────────────────────────────────

-- Auto-update updated_at
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on profiles
  for each row execute function update_updated_at();

create trigger lessons_updated_at before update on lessons
  for each row execute function update_updated_at();

-- Update last_message_at on chat_rooms when a message is inserted
create or replace function update_room_last_message()
returns trigger language plpgsql as $$
begin
  update chat_rooms set last_message_at = new.created_at where id = new.room_id;
  return new;
end;
$$;

create trigger chat_messages_last_message after insert on chat_messages
  for each row execute function update_room_last_message();

-- Update tutor average rating when a review is inserted/updated
create or replace function update_tutor_rating()
returns trigger language plpgsql as $$
begin
  update tutor_profiles
  set
    average_rating = (select avg(rating)::numeric(3,2) from reviews where tutor_id = new.tutor_id),
    total_reviews  = (select count(*)                  from reviews where tutor_id = new.tutor_id)
  where user_id = new.tutor_id;
  return new;
end;
$$;

create trigger reviews_update_rating after insert or update on reviews
  for each row execute function update_tutor_rating();

-- Increment tutor total_lessons on lesson completion
create or replace function increment_tutor_lessons()
returns trigger language plpgsql as $$
begin
  if new.status = 'completed' and old.status != 'completed' then
    update tutor_profiles set total_lessons = total_lessons + 1
    where user_id = new.tutor_id;
  end if;
  return new;
end;
$$;

create trigger lessons_increment_tutor_lessons after update on lessons
  for each row execute function increment_tutor_lessons();

-- ─── ROW LEVEL SECURITY ──────────────────────────────────────────────────────

alter table profiles              enable row level security;
alter table student_profiles      enable row level security;
alter table parent_profiles       enable row level security;
alter table tutor_profiles        enable row level security;
alter table admin_profiles        enable row level security;
alter table parent_student_links  enable row level security;
alter table tutor_availability    enable row level security;
alter table lessons               enable row level security;
alter table chat_rooms            enable row level security;
alter table chat_messages         enable row level security;
alter table homework              enable row level security;
alter table resources             enable row level security;
alter table reviews               enable row level security;
alter table payments              enable row level security;
alter table admin_logs            enable row level security;

-- Helper: get current user's role
create or replace function get_my_role()
returns user_role language sql stable security definer as $$
  select role from profiles where user_id = auth.uid();
$$;

-- Helper: is current user an admin?
create or replace function is_admin()
returns boolean language sql stable security definer as $$
  select exists (select 1 from profiles where user_id = auth.uid() and role = 'admin');
$$;

-- profiles: users can read all profiles, only own write
create policy "Profiles readable by all authenticated" on profiles
  for select using (auth.role() = 'authenticated');
create policy "Users update own profile" on profiles
  for update using (user_id = auth.uid());
create policy "Users insert own profile" on profiles
  for insert with check (user_id = auth.uid());
create policy "Admins full access profiles" on profiles
  for all using (is_admin());

-- tutor_profiles: public read for approved tutors, own write
create policy "Approved tutor profiles public" on tutor_profiles
  for select using (status = 'approved' or user_id = auth.uid() or is_admin());
create policy "Tutors manage own profile" on tutor_profiles
  for all using (user_id = auth.uid());
create policy "Admins manage tutor profiles" on tutor_profiles
  for all using (is_admin());

-- student_profiles
create policy "Student own profile" on student_profiles
  for all using (user_id = auth.uid() or is_admin());
create policy "Parent reads linked student" on student_profiles
  for select using (
    exists (
      select 1 from parent_student_links
      where parent_id = auth.uid() and student_id = student_profiles.user_id
    )
  );

-- parent_profiles
create policy "Parent own profile" on parent_profiles
  for all using (user_id = auth.uid() or is_admin());

-- parent_student_links
create policy "Parents manage own links" on parent_student_links
  for all using (parent_id = auth.uid() or is_admin());
create policy "Students see their links" on parent_student_links
  for select using (student_id = auth.uid());

-- tutor_availability: public read, tutors manage own
create policy "Availability public read" on tutor_availability
  for select using (true);
create policy "Tutors manage own availability" on tutor_availability
  for all using (tutor_id = auth.uid());
create policy "Admins manage availability" on tutor_availability
  for all using (is_admin());

-- lessons: tutor/student/parent can read, students/parents create
create policy "Lesson participants can view" on lessons
  for select using (
    tutor_id = auth.uid()
    or student_id = auth.uid()
    or booked_by_parent_id = auth.uid()
    or is_admin()
  );
create policy "Students and parents book lessons" on lessons
  for insert with check (
    student_id = auth.uid()
    or booked_by_parent_id = auth.uid()
    or (
      get_my_role() = 'parent'
      and exists (
        select 1 from parent_student_links
        where parent_id = auth.uid() and student_id = lessons.student_id
      )
    )
  );
create policy "Participants update lessons" on lessons
  for update using (
    tutor_id = auth.uid()
    or student_id = auth.uid()
    or booked_by_parent_id = auth.uid()
    or is_admin()
  );

-- chat_rooms
create policy "Chat participants view room" on chat_rooms
  for select using (tutor_id = auth.uid() or student_id = auth.uid() or is_admin());
create policy "Create chat rooms" on chat_rooms
  for insert with check (tutor_id = auth.uid() or student_id = auth.uid());

-- chat_messages
create policy "Room participants read messages" on chat_messages
  for select using (
    exists (
      select 1 from chat_rooms
      where id = chat_messages.room_id
      and (tutor_id = auth.uid() or student_id = auth.uid())
    ) or is_admin()
  );
create policy "Room participants send messages" on chat_messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from chat_rooms
      where id = chat_messages.room_id
      and (tutor_id = auth.uid() or student_id = auth.uid())
    )
  );

-- homework
create policy "Homework visible to tutor and student" on homework
  for select using (tutor_id = auth.uid() or student_id = auth.uid() or is_admin());
create policy "Tutors create homework" on homework
  for insert with check (tutor_id = auth.uid());
create policy "Tutors and students update homework" on homework
  for update using (tutor_id = auth.uid() or student_id = auth.uid());

-- resources
create policy "Public resources readable" on resources
  for select using (is_public = true or uploaded_by = auth.uid() or is_admin());
create policy "Tutors and admins manage resources" on resources
  for all using (
    uploaded_by = auth.uid()
    or is_admin()
    or get_my_role() = 'tutor'
  );

-- reviews
create policy "Public reviews readable" on reviews
  for select using (is_public = true or tutor_id = auth.uid() or parent_id = auth.uid() or is_admin());
create policy "Parents create reviews" on reviews
  for insert with check (parent_id = auth.uid() and get_my_role() = 'parent');

-- payments
create policy "Payment participants view" on payments
  for select using (payer_id = auth.uid() or tutor_id = auth.uid() or is_admin());

-- admin_logs
create policy "Admins view logs" on admin_logs
  for select using (is_admin());
create policy "System inserts logs" on admin_logs
  for insert with check (true);

-- ─── STORAGE BUCKETS ─────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
insert into storage.buckets (id, name, public) values ('resources', 'resources', true);
insert into storage.buckets (id, name, public) values ('homework', 'homework', false);
insert into storage.buckets (id, name, public) values ('chat-files', 'chat-files', false);

create policy "Avatars public read" on storage.objects for select using (bucket_id = 'avatars');
create policy "Users upload own avatar" on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Resources public read" on storage.objects for select using (bucket_id = 'resources');
create policy "Authenticated upload resources" on storage.objects for insert
  with check (bucket_id = 'resources' and auth.role() = 'authenticated');

create policy "Homework authenticated read" on storage.objects for select
  using (bucket_id = 'homework' and auth.role() = 'authenticated');
create policy "Tutors upload homework" on storage.objects for insert
  with check (bucket_id = 'homework' and auth.role() = 'authenticated');

create policy "Chat files authenticated read" on storage.objects for select
  using (bucket_id = 'chat-files' and auth.role() = 'authenticated');
create policy "Authenticated upload chat files" on storage.objects for insert
  with check (bucket_id = 'chat-files' and auth.role() = 'authenticated');
