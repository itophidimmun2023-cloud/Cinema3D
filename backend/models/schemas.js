import mongoose from 'mongoose';

const { Schema } = mongoose;

const UserSchema = new Schema(
  {
    uid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, index: true },
    displayName: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const MovieSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    status: { type: String, enum: ['now_showing', 'upcoming'], default: 'now_showing' },
    genre: [{ type: String }],
    language: { type: String, required: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    rating: { type: String, required: true },
    imdbScore: { type: Number, min: 0, max: 10 },
    releaseDate: { type: String, required: true },
    director: { type: String, required: true },
    cast: [{ name: String, role: String }],
    description: { type: String, required: true },
    posterUrl: { type: String, required: true },
    backdropUrl: { type: String, required: true },
    trailerUrl: { type: String, required: true },
    formats: [{ type: String }],
    featured: { type: Boolean, default: false },
    accentColor: { type: String, default: '#7C3AED' },
  },
  { timestamps: true }
);

const CinemaSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    city: { type: String, required: true, index: true },
    address: { type: String, required: true },
    facilities: [{ type: String }],
    rating: { type: Number, default: 4.8 },
    auditoriumIds: [{ type: String }],
    isDemoData: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const SeatSchema = new Schema({
  id: { type: String, required: true },
  auditoriumId: { type: String, index: true },
  rowLabel: { type: String, required: true },
  rowIndex: { type: Number, required: true },
  seatNumber: { type: Number, required: true },
  colIndex: { type: Number, required: true },
  category: {
    type: String,
    enum: ['Standard', 'Premium', 'VIP', 'Recliner', 'Couple', 'Accessible'],
    required: true,
  },
  priceNpr: { type: Number, required: true, min: 0 },
  x: { type: Number, required: true },
  y: { type: Number, required: true },
  z: { type: Number, required: true },
  isAisleLeft: Boolean,
  isAisleRight: Boolean,
  isCouplePrimary: Boolean,
});

const AuditoriumSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    cinemaId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    screenType: { type: String, required: true },
    dimensions: {
      width: Number,
      depth: Number,
      height: Number,
      screenWidth: Number,
      screenHeight: Number,
      screenZ: Number,
      screenCenterY: Number,
      screenCurve: Number,
      tierRise: Number,
      rowSpacing: Number,
      seatSpacing: Number,
      rows: Number,
      seatsPerRow: Number,
      aisleAfterColumns: [Number],
    },
    seats: [SeatSchema],
  },
  { timestamps: true }
);

const ShowSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    movieId: { type: String, required: true, index: true },
    cinemaId: { type: String, required: true, index: true },
    auditoriumId: { type: String, required: true },
    date: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    format: { type: String, required: true },
    language: { type: String, required: true },
    basePriceNpr: { type: Number, required: true },
    bookedSeats: [{ type: String }],
    lockedSeats: [
      {
        seatId: String,
        userId: String,
        sessionId: String,
        expiresAt: Number,
      },
    ],
    bookingOpen: { type: Boolean, default: true },
  },
  { timestamps: true }
);
ShowSchema.index({ movieId: 1, date: 1, cinemaId: 1 });

const FoodItemSchema = new Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: {
    type: String,
    enum: ['Popcorn', 'Soft Drinks', 'Combos', 'Snacks', 'Other Items'],
    required: true,
  },
  description: String,
  priceNpr: { type: Number, required: true, min: 0 },
  calories: String,
  available: { type: Boolean, default: true },
});

const FoodOrderSchema = new Schema(
  {
    bookingId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    items: [
      {
        foodItemId: String,
        name: String,
        quantity: Number,
        unitPriceNpr: Number,
        totalPriceNpr: Number,
      },
    ],
    subtotalNpr: { type: Number, required: true },
  },
  { timestamps: true }
);

const PaymentSchema = new Schema(
  {
    bookingId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    method: { type: String, enum: ['esewa', 'khalti', 'cash'], required: true },
    mode: { type: String, enum: ['live', 'test', 'sandbox', 'counter', 'manual'], required: true },
    amountNpr: { type: Number, required: true },
    transactionId: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['verified', 'pending', 'pending_cash', 'cancelled', 'refunded', 'failed'],
      required: true,
    },
    verificationPayload: Schema.Types.Mixed,
  },
  { timestamps: true }
);

const BookingSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    bookingCode: { type: String, required: true, unique: true, index: true },
    qrPayload: { type: String, required: true },
    userId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    showId: { type: String, required: true, index: true },
    movieId: { type: String, required: true },
    movieTitle: { type: String, required: true },
    cinemaId: { type: String, required: true },
    cinemaName: { type: String, required: true },
    auditoriumId: { type: String, required: true },
    auditoriumName: { type: String, required: true },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    format: { type: String, required: true },
    seats: [
      {
        seatId: String,
        rowLabel: String,
        seatNumber: Number,
        category: String,
        priceNpr: Number,
      },
    ],
    foodItems: [
      {
        foodItemId: String,
        name: String,
        quantity: Number,
        unitPriceNpr: Number,
        totalPriceNpr: Number,
      },
    ],
    ticketSubtotalNpr: Number,
    foodSubtotalNpr: Number,
    discountNpr: Number,
    taxesAndFeesNpr: Number,
    grandTotalNpr: Number,
    couponCode: String,
    paymentMethod: { type: String, enum: ['esewa', 'khalti', 'cash'] },
    paymentMode: { type: String, enum: ['live', 'test', 'sandbox', 'counter', 'manual'] },
    paymentStatus: {
      type: String,
      enum: ['verified', 'pending', 'pending_cash', 'refunded', 'cancelled', 'failed'],
    },
    transactionId: String,
    status: {
      type: String,
      enum: ['confirmed', 'pending_payment', 'cancelled', 'checked_in'],
      default: 'confirmed',
    },
  },
  { timestamps: true }
);

const CouponSchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  discountType: { type: String, enum: ['percent', 'flat'], required: true },
  discountValue: { type: Number, required: true },
  maxDiscountNpr: Number,
  minSpendNpr: Number,
  active: { type: Boolean, default: true },
  description: String,
});

const ReviewSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    movieId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, maxlength: 1000 },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const PlatformSettingsSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    settings: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const MovieModel = mongoose.models.Movie || mongoose.model('Movie', MovieSchema);
export const CinemaModel = mongoose.models.Cinema || mongoose.model('Cinema', CinemaSchema);
export const AuditoriumModel = mongoose.models.Auditorium || mongoose.model('Auditorium', AuditoriumSchema);
export const SeatModel = mongoose.models.Seat || mongoose.model('Seat', SeatSchema);
export const ShowModel = mongoose.models.Show || mongoose.model('Show', ShowSchema);
export const BookingModel = mongoose.models.Booking || mongoose.model('Booking', BookingSchema);
export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
export const FoodItemModel = mongoose.models.FoodItem || mongoose.model('FoodItem', FoodItemSchema);
export const FoodOrderModel = mongoose.models.FoodOrder || mongoose.model('FoodOrder', FoodOrderSchema);
export const CouponModel = mongoose.models.Coupon || mongoose.model('Coupon', CouponSchema);
export const ReviewModel = mongoose.models.Review || mongoose.model('Review', ReviewSchema);
export const NotificationModel = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const PlatformSettingsModel =
  mongoose.models.PlatformSettings || mongoose.model('PlatformSettings', PlatformSettingsSchema);
