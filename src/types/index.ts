export type UserRole = "student" | "parent" | "tutor" | "admin";

export type LessonStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed"
  | "rescheduled";

export type TutorStatus = "pending" | "approved" | "rejected" | "suspended";

export type MessageType = "text" | "homework" | "file" | "system";

export type PaymentStatus = "pending" | "paid" | "refunded" | "failed";

// ─── User / Profile ──────────────────────────────────────────────────────────

export interface Profile {
  id: string;
  user_id: string;
  role: UserRole;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentProfile {
  id: string;
  user_id: string;
  profile_id: string;
  year_group: string | null;
  school: string | null;
  notes: string | null;
}

export interface ParentProfile {
  id: string;
  user_id: string;
  profile_id: string;
}

export interface TutorProfile {
  id: string;
  user_id: string;
  profile_id: string;
  bio: string | null;
  headline: string | null;
  hourly_rate: number;
  subjects: string[];
  qualifications: string | null;
  experience_years: number;
  status: TutorStatus;
  stripe_account_id: string | null;
  average_rating: number;
  total_reviews: number;
  total_lessons: number;
}

export interface AdminProfile {
  id: string;
  user_id: string;
  profile_id: string;
}

// ─── Parent-Student Link ──────────────────────────────────────────────────────

export interface ParentStudentLink {
  id: string;
  parent_id: string;
  student_id: string;
  created_at: string;
}

// ─── Tutor Availability ───────────────────────────────────────────────────────

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface TutorAvailability {
  id: string;
  tutor_id: string;
  day_of_week: DayOfWeek;
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  is_recurring: boolean;
  specific_date: string | null; // ISO date for one-off slots
}

// ─── Lessons / Bookings ───────────────────────────────────────────────────────

export interface Lesson {
  id: string;
  tutor_id: string;
  student_id: string;
  booked_by_parent_id: string | null;
  subject: string;
  scheduled_at: string; // ISO datetime
  duration_minutes: number;
  status: LessonStatus;
  video_room_url: string | null;
  video_room_name: string | null;
  notes: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  // Relations
  tutor?: Profile & { tutor_profile: TutorProfile };
  student?: Profile;
  payment?: Payment;
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

export interface ChatRoom {
  id: string;
  tutor_id: string;
  student_id: string;
  created_at: string;
  last_message_at: string | null;
  // Relations
  tutor?: Profile;
  student?: Profile;
  last_message?: ChatMessage;
}

export interface ChatMessage {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  message_type: MessageType;
  file_url: string | null;
  file_name: string | null;
  homework_due_date: string | null;
  is_read: boolean;
  created_at: string;
  // Relations
  sender?: Profile;
}

// ─── Homework ─────────────────────────────────────────────────────────────────

export interface Homework {
  id: string;
  message_id: string;
  lesson_id: string | null;
  tutor_id: string;
  student_id: string;
  title: string;
  description: string;
  due_date: string;
  file_url: string | null;
  submitted: boolean;
  submitted_at: string | null;
  created_at: string;
}

// ─── Resources ────────────────────────────────────────────────────────────────

export type ResourceType = "past_paper" | "worksheet" | "video" | "link" | "document";

export interface Resource {
  id: string;
  uploaded_by: string;
  title: string;
  description: string | null;
  subject: string;
  resource_type: ResourceType;
  file_url: string | null;
  external_url: string | null;
  is_public: boolean;
  created_at: string;
  // Relations
  uploader?: Profile;
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

export interface Review {
  id: string;
  tutor_id: string;
  parent_id: string;
  student_id: string;
  lesson_id: string;
  rating: number; // 1-5
  comment: string | null;
  is_public: boolean;
  created_at: string;
  // Relations
  parent?: Profile;
  student?: Profile;
}

// ─── Payments ─────────────────────────────────────────────────────────────────

export interface Payment {
  id: string;
  lesson_id: string;
  payer_id: string; // parent or student user_id
  tutor_id: string;
  amount_pence: number;
  platform_fee_pence: number;
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  status: PaymentStatus;
  paid_at: string | null;
  refunded_at: string | null;
  created_at: string;
}

// ─── Admin Logs ───────────────────────────────────────────────────────────────

export type LogAction =
  | "lesson_booked"
  | "lesson_cancelled"
  | "lesson_rescheduled"
  | "lesson_completed"
  | "tutor_applied"
  | "tutor_approved"
  | "tutor_rejected"
  | "payment_received"
  | "payment_refunded"
  | "review_posted"
  | "profile_updated";

export interface AdminLog {
  id: string;
  action: LogAction;
  actor_id: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  // Relations
  actor?: Profile;
}

// ─── API Response types ───────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  count: number;
  page: number;
  pageSize: number;
}

// ─── Form types ───────────────────────────────────────────────────────────────

export interface RegisterFormData {
  email: string;
  password: string;
  full_name: string;
  role: UserRole;
  phone?: string;
}

export interface BookLessonFormData {
  tutor_id: string;
  student_id: string;
  subject: string;
  scheduled_at: string;
  duration_minutes: number;
  notes?: string;
}

export interface TutorProfileFormData {
  full_name: string;
  headline: string;
  bio: string;
  hourly_rate: number;
  subjects: string[];
  qualifications: string;
  experience_years: number;
}
