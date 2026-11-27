export type Lang = "sq" | "en";
export type Service = "short" | "long" | "night";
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
  created_at: string;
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
  | "job_declined";

export interface AppNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  data: Record<string, unknown>;
  booking_id: string | null;
  read_at: string | null;
  created_at: string;
}
