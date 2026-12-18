export type SeatCategory =
  | 'Standard'
  | 'Premium'
  | 'VIP'
  | 'Recliner'
  | 'Couple'
  | 'Accessible';

export type SeatStatus = 'available' | 'selected' | 'booked' | 'reserved';

export type SeatQualityRating = 'Best View' | 'Excellent' | 'Good' | 'Standard';

export type PaymentMethod = 'esewa' | 'cash';

export type PaymentMode = 'live' | 'sandbox';

export interface Movie {
  id: string;
  title: string;
  slug: string;
  status: 'now_showing' | 'upcoming';
  genre: string[];
  language: string;
  durationMinutes: number;
  rating: string;
  imdbScore: number;
  releaseDate: string;
  director: string;
  cast: { name: string; role: string }[];
  description: string;
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string;
  formats: string[];
  featured?: boolean;
  accentColor: string;
}

export interface Cinema {
  id: string;
  name: string;
  city: string;
  address: string;
  facilities: string[];
  rating: number;
  auditoriumIds: string[];
  isDemoData: boolean;
}

export interface AuditoriumSeatConfig {
  id: string;
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  colIndex: number;
  category: SeatCategory;
  priceNpr: number;
  x: number;
  y: number;
  z: number;
  isAisleLeft?: boolean;
  isAisleRight?: boolean;
  isCouplePrimary?: boolean;
}

export interface AuditoriumDimensions {
  width: number;
  depth: number;
  height: number;
  screenWidth: number;
  screenHeight: number;
  screenZ: number;
  screenCenterY: number;
  screenCurve: number;
  tierRise: number;
  rowSpacing: number;
  seatSpacing: number;
  rows: number;
  seatsPerRow: number;
  aisleAfterColumns: number[];
}

export interface Auditorium {
  id: string;
  cinemaId: string;
  name: string;
  screenType: 'IMAX Laser 3D' | 'Dolby Atmos' | '4DX Cyber Dome' | 'RealD 3D' | 'VIP Recliner Suite';
  dimensions: AuditoriumDimensions;
  seats: AuditoriumSeatConfig[];
}

export interface SeatLock {
  seatId: string;
  userId: string;
  sessionId: string;
  expiresAt: number;
}

export interface Show {
  id: string;
  movieId: string;
  cinemaId: string;
  auditoriumId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // e.g. "18:30"
  endTime: string;
  format: string;
  language: string;
  basePriceNpr: number;
  bookedSeats: string[];
  lockedSeats: SeatLock[];
  bookingOpen: boolean;
}

export interface FoodItem {
  id: string;
  name: string;
  category: 'Popcorn' | 'Soft Drinks' | 'Combos' | 'Snacks' | 'Other Items';
  description: string;
  priceNpr: number;
  calories?: string;
  available: boolean;
}

export interface FoodOrderItem {
  foodItemId: string;
  name: string;
  quantity: number;
  unitPriceNpr: number;
  totalPriceNpr: number;
}

export interface Coupon {
  code: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  maxDiscountNpr?: number;
  minSpendNpr?: number;
  active: boolean;
  description: string;
}

export interface Booking {
  id: string;
  bookingCode: string;
  qrPayload: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  showId: string;
  movieId: string;
  movieTitle: string;
  cinemaId: string;
  cinemaName: string;
  auditoriumId: string;
  auditoriumName: string;
  date: string;
  startTime: string;
  format: string;
  seats: {
    seatId: string;
    rowLabel: string;
    seatNumber: number;
    category: SeatCategory;
    priceNpr: number;
  }[];
  foodItems: FoodOrderItem[];
  ticketSubtotalNpr: number;
  foodSubtotalNpr: number;
  discountNpr: number;
  taxesAndFeesNpr: number;
  grandTotalNpr: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentMode: PaymentMode;
  paymentStatus: 'verified' | 'pending_cash' | 'refunded' | 'cancelled';
  transactionId: string;
  status: 'confirmed' | 'cancelled' | 'checked_in';
  createdAt: string;
}

export interface Review {
  id: string;
  movieId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface PlatformUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  createdAt: string;
  lastLoginAt: string;
}

export interface PlatformSettings {
  cashAtCounterEnabled: boolean;
  seatLockTimeoutSeconds: number;
  taxRatePercent: number;
  convenienceFeePerTicketNpr: number;
}

export interface SeatViewingMetrics {
  seatId: string;
  distanceMeters: number;
  horizontalAngleDeg: number;
  verticalAngleDeg: number;
  qualityScore: number;
  qualityRating: SeatQualityRating;
  isRecommended: boolean;
}
