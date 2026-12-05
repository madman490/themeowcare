export type Lang = "sq" | "en";
/** Cat sitting services (priced on the provider profile). */
export type SitService = "short" | "long" | "night";
/** Everything a booking or job request can be for. */
export type Service = SitService | "grooming";
/** Grooming services, each priced by the groomer (provider_services table). */
export type GroomService = "groom_full" | "groom_bath" | "groom_cut" | "groom_nails" | "groom_ears" | "groom_brush";
export type GroomLocation = "client_home" | "provider_place";
export type BookingStatus = "pending" | "accepted" | "declined" | "cancelled" | "completed";
export type Skill = "pills" | "drops" | "injections" | "fluids";
export type SpokenLanguage = "sq" | "en" | "it" | "el" | "de";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  language: Lang;
  email_notifications: boolean;
  is_admin: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  created_at: string;
  /** what they chose at onboarding; null until they have */
  account_type: "client" | "provider" | null;
  onboarded_at: string | null;
}

export interface Sitter {
  id: string;
  display_name: string;
  tagline: string;
  bio: string;
  city: string;
  areas: string;
  /** only present where the viewer may see it (own profile, admin, accepted booking) */
  whatsapp?: string;
  years_experience: number;
  max_cats: number;
  languages: SpokenLanguage[];
  skills: Skill[];
  has_own_cats: boolean;
  works_holidays: boolean;
  is_listed: boolean;
  price_short: number | null;
  price_long: number | null;
  price_night: number | null;
  price_meds: number | null;
  extra_cat_price: number;
  weekdays: number[];
  verified: boolean;
  photo_path: string | null;
  offers_sitting: boolean;
  offers_grooming: boolean;
  groom_at_home: boolean;
  groom_at_place: boolean;
  groom_place_area: string;
  /** providers apply; only approved profiles are public, bookable and can apply to jobs */
  approval_status: "draft" | "pending" | "interview" | "approved" | "rejected";
  approval_note: string | null;
  reviewed_at: string | null;
  /** grooming prices, loaded from provider_services where needed */
  grooming?: Partial<Record<GroomService, number>>;
  created_at: string;
  updated_at: string;
}

export interface Rating {
  sitter_id: string;
  average: number;
  count: number;
}

export interface Booking {
  id: string;
  client_id: string;
  sitter_id: string;
  service: Service;
  start_date: string;
  end_date: string;
  cats: number;
  visits_per_day: number;
  medication: boolean;
  client_name: string;
  /** only present where the viewer may see it (own booking, admin, accepted booking) */
  client_phone?: string;
  notes: string;
  estimated_total: number;
  status: BookingStatus;
  request_id: string | null;
  appointment_time: string | null;
  grooming_services: GroomService[];
  location: GroomLocation | null;
  /** both sides mark a booking as done; when both have, it is completed */
  sitter_done_at: string | null;
  client_done_at: string | null;
  problem_at: string | null;
  problem_reason: string | null;
  created_at: string;
  updated_at: string;
}

export type JobStatus = "open" | "filled" | "closed";
export type ApplicationStatus = "pending" | "accepted" | "declined";

export interface JobRequest {
  id: string;
  client_id: string;
  client_first_name: string;
  service: Service;
  city: string;
  area: string;
  start_date: string;
  end_date: string;
  cats: number;
  visits_per_day: number;
  medication: boolean;
  budget: number | null;
  notes: string;
  status: JobStatus;
  appointment_time: string | null;
  grooming_services: GroomService[];
  location_pref: GroomLocation | "either";
  created_at: string;
  updated_at: string;
}

export interface JobApplication {
  id: string;
  request_id: string;
  sitter_id: string;
  price: number;
  message: string;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}

export interface Review {
  booking_id: string;
  sitter_id: string;
  client_id: string;
  reviewer_name: string;
  stars: number;
  body: string;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

export type NotificationKind =
  | "booking_new"
  | "booking_accepted"
  | "booking_declined"
  | "booking_completed"
  | "booking_cancelled"
  | "announcement"
  | "sitter_verified"
  | "job_application"
  | "job_hired"
  | "job_declined"
  | "message_new"
  | "chat_report"
  | "account_suspended"
  | "account_reactivated"
  | "account_deleted"
  | "booking_done_by_sitter"
  | "booking_done_by_client"
  | "booking_problem"
  | "welcome_client"
  | "application_received"
  | "application_approved"
  | "application_rejected"
  | "application_interview"
  | "admin_new_user"
  | "admin_new_application"
  | "admin_application_resubmitted"
  | "admin_account_deleted";

export interface AppNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  data: Record<string, unknown>;
  booking_id: string | null;
  read_at: string | null;
  created_at: string;
}

/** One row of conversation_details(): a conversation with the names, photo and latest message. */
export interface Conversation {
  id: string;
  client_id: string;
  sitter_id: string;
  client_name: string;
  sitter_name: string;
  sitter_photo: string | null;
  blocked_by: string | null;
  contact_allowed: boolean;
  last_message_at: string | null;
  last_body: string | null;
  last_has_attachment: boolean | null;
  last_sender: string | null;
  unread: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  body: string;
  attachment_path: string | null;
  attachment_type: "image" | "video" | null;
  contact_hidden: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ChatReport {
  id: string;
  conversation_id: string;
  reporter_id: string | null;
  reason: string;
  resolved_at: string | null;
  created_at: string;
}

/** One row of admin_accounts(): an account with its email and sitter details, for the admin lists. */
export interface AdminAccount {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  language: Lang;
  created_at: string;
  last_sign_in_at: string | null;
  is_admin: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  is_sitter: boolean;
  sitter_name: string | null;
  sitter_city: string | null;
  verified: boolean;
  is_listed: boolean;
  bookings_as_client: number;
  bookings_as_sitter: number;
}

/** A client's own public-profile row (client_profiles). */
export interface ClientProfile {
  id: string;
  photo_path: string | null;
  city: string | null;
  area: string;
  about: string;
  cats: number | null;
  cats_about: string;
  languages: SpokenLanguage[];
  updated_at: string;
}

/** What sitters see of a client (client_public): first name and the public fields. */
export interface ClientPublic {
  id: string;
  first_name: string;
  photo_path: string | null;
  city: string | null;
  area: string;
  about: string;
  cats: number | null;
  cats_about: string;
  languages: SpokenLanguage[];
  member_since: string;
}

/** A photo of past work on a provider's profile (provider_photos). */
export interface ProviderPhoto {
  id: string;
  sitter_id: string;
  path: string;
  caption: string;
  service: "sitting" | "grooming" | null;
  created_at: string;
}

/** A sitter/groomer's application (provider_applications); documents are paths in the private applicant-docs bucket. */
export interface ProviderApplication {
  id: string;
  date_of_birth: string | null;
  answers: Partial<Record<"experience" | "not_eating" | "medication" | "escape" | "grooming_stress", string>>;
  id_front_path: string | null;
  id_back_path: string | null;
  selfie_path: string | null;
  record_path: string | null;
  cert_paths: string[];
  interview_slots: string[];
  interview_mode: "in_person" | "video" | null;
  agreed_conduct: boolean;
  agreed_truth: boolean;
  agreed_checks: boolean;
  submitted_at: string | null;
  interview_at: string | null;
  updated_at: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title_sq: string;
  title_en: string;
  excerpt_sq: string;
  excerpt_en: string;
  body_sq: string;
  body_en: string;
  cover_path: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}
