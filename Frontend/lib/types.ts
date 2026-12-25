export type UserRole = 'Student' | 'Guest' | 'Staff' | 'Admin' | 'Master Admin' | string;

export interface User {
  id: number | string;
  email: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  role: UserRole;
  studentId?: string;
  phone?: string;
  personalEmail?: string;
  joinDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  message?: string;
  redirectPath?: string;
  otp?: {
    message?: string;
    expiresIn?: number;
  };
}

export interface ConsentPreferences {
  essential: boolean;
  analytics: boolean;
  email: boolean;
  payment: boolean;
  ai: boolean;
}

export interface EventItem {
  id: number;
  title: string;
  type: string;
  date: string;
  venue: string;
  description: string;
  start_time?: string | null;
  capacity?: number | null;
  rsvp_count?: number;
  is_going?: boolean;
  is_past?: boolean;
  image_url?: string | null;
  created_at?: string;
}

export interface Competition {
  id: number;
  title: string;
  hosts?: string[] | null;
  description: string;
  reward?: string | null;
  venue?: string | null;
  max_participants?: number | null;
  due?: string | null;
  isOpen: boolean;
  isRegistered: boolean;
  participantsCount: number;
  rewardPoints: number;
  participationToken?: string;
  rewardToken?: string;
}

export interface NewsItem {
  id: number;
  title: string;
  summary?: string;
  content?: string;
  date?: string;
  category?: string;
  image_url?: string;
}

export interface PollOption {
  id: number;
  name: string;
  label?: string;
  vote_count: number;
  voteCount?: number;
  percentage?: number;
  percent?: number;
  color?: string;
}

export interface PollItem {
  id: number;
  title: string;
  description?: string;
  options: PollOption[];
  totalVotes?: number;
  is_active?: boolean;
  expires_at?: string;
  userVotedOptionId?: number | null;
}

export interface CommunityComment {
  id: number;
  post_id: number;
  parent_id?: number | null;
  author_id?: number | string | null;
  author_name: string;
  author_role?: string;
  resolved_name?: string;
  resolved_role?: string;
  content: string;
  created_at: string;
}

export interface StudyPod {
  podId: string;
  podName: string;
  building: string;
  level: string;
  capacity: number;
  facilities: string[];
  description: string;
}

export interface StudyPodReservation {
  id: number;
  building: string;
  pod_id: string;
  pod_name: string;
  level: string;
  reservation_date: string;
  time_slot: string;
  capacity: number;
  booking_ref?: string;
  created_at?: string;
}

export interface StudyPodSlot {
  id: number;
  pod_id: string;
  reservation_date: string;
  time_slot: string;
  is_mine: boolean;
}

export interface CommunityPost {
  id: number;
  title: string;
  description: string;
  category: string;
  tags?: string[];
  author_id?: number | string;
  author_name?: string;
  author_role?: string;
  image_url?: string | null;
  created_at?: string;
  likes_count?: number;
  upvotes?: number;
  has_upvoted?: boolean;
  comments_count?: number;
  moderation_status?: 'publish' | 'pending' | 'flagged' | 'rejected' | string;
  moderation_score?: number;
}

export interface MerchProduct {
  id: number;
  sku?: string;
  name: string;
  category: string;
  price: number;
  description?: string;
  image_url?: string | null;
  stock?: number;
  is_active?: boolean;
  sizes?: string[];
}

export interface CartItem {
  product: MerchProduct;
  quantity: number;
  selectedSize?: string;
}

export interface MerchOrderItem {
  id: number;
  order_id: number;
  product_id: number;
  quantity: number;
  selected_size?: string | null;
  unit_price: number;
  line_total: number;
  product_name?: string | null;
  product_image_url?: string | null;
}

export interface MerchOrder {
  id: number;
  purchaser_user_id?: number | null;
  purchaser_name?: string;
  purchaser_email?: string;
  purchaser_phone?: string;
  pickup_option?: string;
  status: 'pending' | 'ready_for_pickup' | 'fulfilled' | 'cancelled' | string;
  is_paid: boolean;
  is_cancelled: boolean;
  is_fulfilled: boolean;
  pickup_ready_at?: string | null;
  subtotal: number;
  tax_total: number;
  total: number;
  notes?: string;
  created_at: string;
  updated_at?: string;
  items?: MerchOrderItem[];
}

export interface FeedbackSubmission {
  id?: number;
  userId?: number | null;
  contactEmail?: string | null;
  category: string;
  rating?: number | null;
  comments?: string;
  message?: string;
  facilityLocation?: string;
  isAnonymous?: boolean;
  attachmentBase64?: string;
  attachmentName?: string;
  attachmentOriginalName?: string | null;
  attachmentMimeType?: string | null;
  status?: 'pending' | 'reviewed' | 'in_review' | 'resolved' | 'skipped' | string;
  moderatorResponse?: string | null;
  createdAt?: string;
}

export interface AuditLogEntry {
  timestamp: string;
  userId?: string;
  userEmail?: string;
  action: string;
  endpoint: string;
  ip?: string;
  status?: number;
  details?: string;
}

export interface UserStats {
  totalUsers: number;
  activeStaff: number;
  studentAccounts: number;
  guestAccounts: number;
  adminAccounts: number;
}

interface GuildOfferDetails {
  id: string;
  name: string;
  location: string;
  discount: string;
  detail: string;
}

export type GuildOffer = GuildOfferDetails &
  (
    | { status: 'available' | 'unavailable' }
    | { status: 'active'; code: string; expiresAt: string }
    | { status: 'used'; usedAt: string }
    | { status: 'staff'; usedToday: number }
  );
