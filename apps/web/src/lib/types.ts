export type ListingKind = 'rent' | 'sale';
export type ListingStatus = 'pending' | 'published' | 'rejected' | 'draft';
export type Role = 'customer' | 'homeowner' | 'admin';
export type PropertyType = 'Apartment' | 'House' | 'Studio';

export interface Owner {
  id: string;
  name: string;
  verified: boolean;
}

export interface Listing {
  id: string;
  title: string;
  kind: ListingKind;
  property_type: PropertyType;
  price_bdt: number;
  area: string;
  address: string;
  beds: number;
  baths: number;
  size_sqft: number;
  description: string;
  amenities: string[];
  images: string[];
  /** Nullable: the API returns null when coordinates were not provided. */
  lat: number | null;
  lng: number | null;
  status: ListingStatus;
  owner: Owner;
  created_at: string;
  featured?: boolean;
  promoted_until?: string | null;
}

export interface User {
  id: string;
  phone: string;
  name: string;
  roles: Role[];
  verified: boolean;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

export interface OtpRequestResult {
  sent: boolean;
  dev_code?: string;
}

export interface ListingFilters {
  kind?: ListingKind;
  area?: string;
  q?: string;
  min_price?: number;
  max_price?: number;
  beds?: number;
  property_type?: PropertyType;
  page?: number;
}

export interface PaginatedListings {
  items: Listing[];
  total: number;
}

export interface NewListing {
  title: string;
  kind: ListingKind;
  property_type: PropertyType;
  price_bdt: number;
  area: string;
  address: string;
  beds: number;
  baths: number;
  size_sqft: number;
  description: string;
  amenities: string[];
  images?: string[];
}

export interface Viewing {
  id: string;
  listing_id: string;
  listing_title?: string;
  scheduled_at?: string;
  message?: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string;
  listing_title?: string;
  owner_name?: string;
  last_message?: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  body: string;
  sender: 'me' | 'owner';
  created_at: string;
}

export interface AdminStats {
  total_listings: number;
  pending: number;
  users: number;
  published: number;
}

export const AREAS = [
  'Dhanmondi',
  'Mirpur',
  'Uttara',
  'Bashundhara',
  'Banani',
  'Mohammadpur'
] as const;

export const PROPERTY_TYPES: PropertyType[] = ['Apartment', 'House', 'Studio'];

export const AMENITIES = [
  'Lift',
  'Generator',
  'Titas gas',
  'Parking',
  'Security',
  'Veranda'
] as const;

export type PaymentStatus = 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export interface Payment {
  id: string;
  user_id: string;
  listing_id: string;
  purpose: 'promotion';
  amount_bdt: number;
  currency: 'BDT';
  status: PaymentStatus;
  tran_id: string;
  gateway_session_id: string | null;
  gateway_transaction_id: string | null;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  listing_id: string;
  customer_id: string;
  rating: number;
  comment: string;
  response: string | null;
  response_at: string | null;
  hidden: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewList {
  items: Review[];
  total: number;
  average_rating: number;
}

export type OfferStatus = 'pending' | 'countered' | 'accepted' | 'declined' | 'withdrawn';

export interface Offer {
  id: string;
  listing_id: string;
  customer_id: string;
  amount_bdt: number;
  message: string | null;
  status: OfferStatus;
  counter_amount_bdt: number | null;
  created_at: string;
  updated_at: string;
  decided_at: string | null;
}
