export type UserRole = 'student' | 'parent' | 'tutor' | 'admin'
export type ApplicationStatus = 'pending_interview' | 'approved' | 'rejected'
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed'
export type MessageType = 'text' | 'homework' | 'file'
export type ResourceType = 'past_paper' | 'worksheet' | 'video' | 'other'
export type LinkStatus = 'pending' | 'accepted' | 'rejected'
export type ConversationType = 'direct' | 'group'
export type ConversationMessageType = 'text' | 'file'

export interface Profile {
  id: string
  role: UserRole
  full_name: string
  avatar_url: string | null
  email: string | null
  username: string | null
  created_at: string
}

export interface ParentStudentLink {
  id: string
  parent_id: string
  student_id: string
  status: LinkStatus
  created_at: string
}

export interface TutorProfile {
  user_id: string
  bio: string | null
  subjects: string[]
  hourly_rate: number
  is_verified: boolean
  is_active: boolean
  pending_changes: Partial<TutorProfileChanges> | null
  application_status: ApplicationStatus
  interview_answers: Record<string, string> | null
  created_at: string
  profile?: Profile
}

export interface TutorProfileChanges {
  bio: string
  subjects: string[]
  hourly_rate: number
  avatar_url: string | null
}

export interface AvailabilitySlot {
  id: string
  tutor_id: string
  start_time: string
  end_time: string
  is_booked: boolean
  created_at: string
  tutor?: TutorProfile & { profile?: Profile }
}

export interface Booking {
  id: string
  tutor_id: string
  student_id: string
  booked_by_parent_id: string | null
  slot_id: string
  status: BookingStatus
  lesson_url: string | null       // Microsoft Teams meeting link
  recording_url: string | null    // Link or path to lesson recording (required after lesson)
  stripe_session_id: string | null
  created_at: string
  updated_at: string
  slot?: AvailabilitySlot
  tutor?: Profile
  student?: Profile
  parent?: Profile
}

export interface Message {
  id: string
  booking_id: string
  sender_id: string
  content: string
  type: MessageType
  file_url: string | null
  created_at: string
  sender?: Profile
}

export interface Review {
  id: string
  tutor_id: string
  parent_id: string
  booking_id: string
  rating: number
  comment: string | null
  created_at: string
  parent?: Profile
}

export interface Resource {
  id: string
  uploaded_by: string
  title: string
  subject: string
  file_url: string
  type: ResourceType
  created_at: string
  uploader?: Profile
}

export interface Conversation {
  id: string
  type: ConversationType
  name: string | null
  created_by: string
  created_at: string
}

export interface ConversationMember {
  id: string
  conversation_id: string
  user_id: string
  joined_at: string
  profile?: Profile
}

export interface ConversationMessage {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  type: ConversationMessageType
  file_url: string | null
  created_at: string
  sender?: Profile
}

export interface AdminLog {
  id: string
  actor_id: string
  action: string
  target_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  actor?: Profile
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Omit<Profile, 'created_at'>
        Update: Partial<Omit<Profile, 'id' | 'created_at'>>
      }
      parent_student_links: {
        Row: ParentStudentLink
        Insert: Omit<ParentStudentLink, 'id' | 'created_at'>
        Update: Partial<Omit<ParentStudentLink, 'id' | 'created_at' | 'parent_id' | 'student_id'>>
      }
      tutor_profiles: {
        Row: TutorProfile
        Insert: Omit<TutorProfile, 'created_at'>
        Update: Partial<Omit<TutorProfile, 'user_id' | 'created_at'>>
      }
      availability_slots: {
        Row: AvailabilitySlot
        Insert: Omit<AvailabilitySlot, 'id' | 'created_at'>
        Update: Partial<Omit<AvailabilitySlot, 'id' | 'created_at'>>
      }
      bookings: {
        Row: Booking
        Insert: Omit<Booking, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Booking, 'id' | 'created_at'>>
      }
      messages: {
        Row: Message
        Insert: Omit<Message, 'id' | 'created_at'>
        Update: Partial<Omit<Message, 'id' | 'created_at'>>
      }
      reviews: {
        Row: Review
        Insert: Omit<Review, 'id' | 'created_at'>
        Update: Partial<Omit<Review, 'id' | 'created_at'>>
      }
      resources: {
        Row: Resource
        Insert: Omit<Resource, 'id' | 'created_at'>
        Update: Partial<Omit<Resource, 'id' | 'created_at'>>
      }
      admin_logs: {
        Row: AdminLog
        Insert: Omit<AdminLog, 'id' | 'created_at'>
        Update: Partial<Omit<AdminLog, 'id' | 'created_at'>>
      }
    }
  }
}
