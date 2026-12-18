import crypto from 'crypto';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import {
  AppNotification,
  Auditorium,
  Booking,
  Cinema,
  Coupon,
  FoodItem,
  FoodOrderItem,
  Movie,
  PaymentMethod,
  PlatformSettings,
  PlatformUser,
  Review,
  SeatLock,
  Show,
} from '../shared/types.ts';
import {
  AuditoriumModel,
  BookingModel,
  CinemaModel,
  CouponModel,
  FoodItemModel,
  FoodOrderModel,
  MovieModel,
  NotificationModel,
  PaymentModel,
  ReviewModel,
  ShowModel,
  UserModel,
} from './models/schemas.ts';
import { buildAuditoriumSeats, createSeedData } from './seed.ts';

interface StoreState {
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: Auditorium[];
  shows: Show[];
  foodItems: FoodItem[];
  coupons: Coupon[];
  bookings: Booking[];
  reviews: Review[];
  notifications: AppNotification[];
  users: PlatformUser[];
  settings: PlatformSettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'phidim-cinema-store.json');
const QR_HMAC_SECRET = process.env.QR_HMAC_SECRET || crypto.randomBytes(32).toString('hex');

class CineverseStore {
  private state: StoreState;
  private mongoConnected = false;

  constructor() {
    this.state = this.loadInitialState();
  }

  private loadInitialState(): StoreState {
    const seed = createSeedData();
    const initial: StoreState = {
      ...seed,
      bookings: [],
      notifications: [],
      users: [
        {
          uid: 'bootstrap-admin',
          email: 'itophidimmun2023@gmail.com',
          displayName: 'Platform Admin',
          role: 'admin',
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
        },
      ],
    };

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreState>;
        if (parsed.movies && parsed.movies.length > 0 && parsed.auditoriums && parsed.shows) {
          const syncedAuditoriums = parsed.auditoriums.map((aud) => {
            const seedAud = initial.auditoriums.find((s) => s.id === aud.id);
            if (
              seedAud &&
              (aud.dimensions?.screenCenterY !== seedAud.dimensions.screenCenterY ||
                aud.dimensions?.tierRise !== seedAud.dimensions.tierRise ||
                aud.dimensions?.height !== seedAud.dimensions.height)
            ) {
              return seedAud;
            }
            return aud;
          });
          return {
            movies: parsed.movies,
            cinemas: parsed.cinemas || initial.cinemas,
            auditoriums: syncedAuditoriums,
            shows: parsed.shows,
            foodItems: parsed.foodItems || initial.foodItems,
            coupons: parsed.coupons || initial.coupons,
            bookings: parsed.bookings || [],
            reviews: parsed.reviews || initial.reviews,
            notifications: parsed.notifications || [],
            users: parsed.users || initial.users,
            settings: parsed.settings || initial.settings,
          };
        }
      }
    } catch (err) {
      console.warn('Could not read persisted store file, seeding fresh data:', err);
    }

    this.persistSync(initial);
    return initial;
  }

  private persistSync(targetState: StoreState = this.state) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(targetState, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist store file:', err);
    }
  }

  async initMongoIfConfigured(): Promise<boolean> {
    const uri = process.env.MONGODB_URI;
    if (!uri) return false;
    try {
      await mongoose.connect(uri);
      this.mongoConnected = true;

      const [
        movies,
        cinemas,
        auditoriums,
        shows,
        foodItems,
        coupons,
        bookings,
        reviews,
        notifications,
        users,
      ] = await Promise.all([
        MovieModel.find().lean(),
        CinemaModel.find().lean(),
        AuditoriumModel.find().lean(),
        ShowModel.find().lean(),
        FoodItemModel.find().lean(),
        CouponModel.find().lean(),
        BookingModel.find().lean(),
        ReviewModel.find().lean(),
        NotificationModel.find().lean(),
        UserModel.find().lean(),
      ]);

      if (movies.length === 0) {
        await MovieModel.insertMany(this.state.movies, { ordered: false }).catch((e) =>
          console.warn('MovieModel seed warning:', e)
        );
      } else {
        this.state.movies = movies as unknown as Movie[];
      }

      if (cinemas.length === 0) {
        await CinemaModel.insertMany(this.state.cinemas, { ordered: false }).catch((e) =>
          console.warn('CinemaModel seed warning:', e)
        );
      } else {
        this.state.cinemas = cinemas as unknown as Cinema[];
      }

      if (auditoriums.length === 0) {
        await AuditoriumModel.insertMany(this.state.auditoriums, { ordered: false }).catch((e) =>
          console.warn('AuditoriumModel seed warning:', e)
        );
      } else {
        const loaded = auditoriums as unknown as Auditorium[];
        const upgraded: Auditorium[] = [];
        for (const aud of loaded) {
          const seedAud = this.state.auditoriums.find((s) => s.id === aud.id);
          if (
            seedAud &&
            (aud.dimensions?.screenCenterY !== seedAud.dimensions.screenCenterY ||
              aud.dimensions?.tierRise !== seedAud.dimensions.tierRise ||
              aud.dimensions?.height !== seedAud.dimensions.height)
          ) {
            upgraded.push(seedAud);
            await AuditoriumModel.updateOne(
              { id: seedAud.id },
              { $set: { dimensions: seedAud.dimensions, seats: seedAud.seats } }
            ).catch((e) => console.warn('AuditoriumModel upgrade warning:', e));
          } else {
            upgraded.push(aud);
          }
        }
        this.state.auditoriums = upgraded;
      }

      const validMovieIds = new Set(this.state.movies.map((m) => m.id));
      const validAudIds = new Set(this.state.auditoriums.map((a) => a.id));
      const validShows = (shows as unknown as Show[]).filter(
        (s) => validMovieIds.has(s.movieId) && validAudIds.has(s.auditoriumId)
      );

      if (validShows.length === 0) {
        const freshSeed = createSeedData();
        const seededShows = freshSeed.shows.filter(
          (s) => validMovieIds.has(s.movieId) && validAudIds.has(s.auditoriumId)
        );
        if (seededShows.length > 0) {
          this.state.shows = seededShows;
        }
        await ShowModel.deleteMany({}).catch(() => {});
        await ShowModel.insertMany(this.state.shows, { ordered: false }).catch((e) =>
          console.warn('ShowModel seed warning:', e)
        );
      } else {
        this.state.shows = validShows;
      }

      if (foodItems.length === 0) {
        await FoodItemModel.insertMany(this.state.foodItems, { ordered: false }).catch((e) =>
          console.warn('FoodItemModel seed warning:', e)
        );
      } else {
        this.state.foodItems = foodItems as unknown as FoodItem[];
      }

      if (coupons.length === 0) {
        await CouponModel.insertMany(this.state.coupons, { ordered: false }).catch((e) =>
          console.warn('CouponModel seed warning:', e)
        );
      } else {
        this.state.coupons = coupons as unknown as Coupon[];
      }

      if (reviews.length === 0) {
        await ReviewModel.insertMany(this.state.reviews, { ordered: false }).catch((e) =>
          console.warn('ReviewModel seed warning:', e)
        );
      } else {
        this.state.reviews = reviews as unknown as Review[];
      }

      if (bookings.length > 0) {
        this.state.bookings = bookings as unknown as Booking[];
      }
      if (notifications.length > 0) {
        this.state.notifications = notifications as unknown as AppNotification[];
      }
      if (users.length > 0) {
        this.state.users = users as unknown as PlatformUser[];
      }
      if (!this.state.users.some((u) => u.email.toLowerCase() === 'itophidimmun2023@gmail.com')) {
        this.state.users.unshift({
          uid: 'bootstrap-admin',
          email: 'itophidimmun2023@gmail.com',
          displayName: 'Platform Admin',
          role: 'admin',
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
        });
      }

      this.persistSync();
      console.log(
        `Connected to MongoDB and synchronized Phidim Cinema Hall (${this.state.movies.length} movies, ${this.state.auditoriums.length} halls, ${this.state.shows.length} shows).`
      );
      return true;
    } catch (err) {
      console.warn('MongoDB connection unavailable, continuing with built-in persistent store:', err);
      this.mongoConnected = false;
      return false;
    }
  }

  isMongoActive(): boolean {
    return this.mongoConnected;
  }

  pruneExpiredLocks(): { showId: string; lockedSeats: SeatLock[]; bookedSeats: string[] }[] {
    const now = Date.now();
    const changedShows: { showId: string; lockedSeats: SeatLock[]; bookedSeats: string[] }[] = [];

    for (const show of this.state.shows) {
      const before = show.lockedSeats.length;
      show.lockedSeats = show.lockedSeats.filter((l) => l.expiresAt > now);
      if (show.lockedSeats.length !== before) {
        changedShows.push({
          showId: show.id,
          lockedSeats: show.lockedSeats,
          bookedSeats: show.bookedSeats,
        });
      }
    }
    if (changedShows.length > 0) {
      this.persistSync();
    }
    return changedShows;
  }

  getMovies(status?: string): Movie[] {
    if (status === 'now_showing' || status === 'upcoming') {
      return this.state.movies.filter((m) => m.status === status);
    }
    return this.state.movies;
  }

  getMovieById(idOrSlug: string): Movie | undefined {
    return this.state.movies.find((m) => m.id === idOrSlug || m.slug === idOrSlug);
  }

  getCinemas(city?: string): Cinema[] {
    if (city && city !== 'All Cities') {
      return this.state.cinemas.filter((c) => c.city.toLowerCase() === city.toLowerCase());
    }
    return this.state.cinemas;
  }

  getAuditoriums(cinemaId?: string): Auditorium[] {
    if (cinemaId) {
      return this.state.auditoriums.filter((a) => a.cinemaId === cinemaId);
    }
    return this.state.auditoriums;
  }

  getAuditoriumById(id: string): Auditorium | undefined {
    return this.state.auditoriums.find((a) => a.id === id);
  }

  getShows(filters?: { movieId?: string; cinemaId?: string; date?: string }): Show[] {
    this.pruneExpiredLocks();
    return this.state.shows.filter((s) => {
      if (filters?.movieId && s.movieId !== filters.movieId) return false;
      if (filters?.cinemaId && s.cinemaId !== filters.cinemaId) return false;
      if (filters?.date && s.date !== filters.date) return false;
      return true;
    });
  }

  getShowById(id: string): Show | undefined {
    this.pruneExpiredLocks();
    return this.state.shows.find((s) => s.id === id);
  }

  getFoodItems(): FoodItem[] {
    return this.state.foodItems.filter((f) => f.available);
  }

  getSettings(): PlatformSettings {
    return this.state.settings;
  }

  updateSettings(patch: Partial<PlatformSettings>): PlatformSettings {
    this.state.settings = { ...this.state.settings, ...patch };
    this.persistSync();
    return this.state.settings;
  }

  validateCoupon(code: string, subtotalNpr: number): { valid: boolean; discountNpr: number; coupon?: Coupon; message: string } {
    const clean = code.trim().toUpperCase();
    const coupon = this.state.coupons.find((c) => c.code.toUpperCase() === clean && c.active);
    if (!coupon) {
      return { valid: false, discountNpr: 0, message: 'Invalid or expired promo code.' };
    }
    if (coupon.minSpendNpr && subtotalNpr < coupon.minSpendNpr) {
      return {
        valid: false,
        discountNpr: 0,
        message: `Minimum spend of NPR ${coupon.minSpendNpr} required for ${coupon.code}.`,
      };
    }
    let discountNpr =
      coupon.discountType === 'percent'
        ? Math.round((subtotalNpr * coupon.discountValue) / 100)
        : coupon.discountValue;
    if (coupon.maxDiscountNpr && discountNpr > coupon.maxDiscountNpr) {
      discountNpr = coupon.maxDiscountNpr;
    }
    return {
      valid: true,
      discountNpr,
      coupon,
      message: `${coupon.description} applied.`,
    };
  }

  lockSeat(
    showId: string,
    seatId: string,
    userId: string,
    sessionId: string
  ): { ok: boolean; error?: string; show?: Show; expiresAt?: number } {
    this.pruneExpiredLocks();
    const show = this.state.shows.find((s) => s.id === showId);
    if (!show) return { ok: false, error: 'Show not found.' };
    if (!show.bookingOpen) return { ok: false, error: 'Booking is closed for this show.' };

    const aud = this.getAuditoriumById(show.auditoriumId);
    const seatExists = aud?.seats.some((st) => st.id === seatId);
    if (!seatExists) return { ok: false, error: 'Invalid seat ID for this auditorium.' };

    if (show.bookedSeats.includes(seatId)) {
      return { ok: false, error: `Seat ${seatId} is already booked.` };
    }

    const existingLock = show.lockedSeats.find((l) => l.seatId === seatId);
    if (existingLock && existingLock.sessionId !== sessionId && existingLock.userId !== userId) {
      return { ok: false, error: `Seat ${seatId} is temporarily held by another guest.` };
    }

    const timeoutMs = this.state.settings.seatLockTimeoutSeconds * 1000;
    const expiresAt = Date.now() + timeoutMs;

    if (existingLock) {
      existingLock.expiresAt = expiresAt;
      existingLock.userId = userId;
      existingLock.sessionId = sessionId;
    } else {
      show.lockedSeats.push({ seatId, userId, sessionId, expiresAt });
    }

    this.persistSync();
    if (this.mongoConnected) {
      ShowModel.updateOne({ id: showId }, { lockedSeats: show.lockedSeats }).catch(() => {});
    }
    return { ok: true, show, expiresAt };
  }

  unlockSeat(
    showId: string,
    seatId: string,
    userId: string,
    sessionId: string
  ): { ok: boolean; show?: Show } {
    const show = this.state.shows.find((s) => s.id === showId);
    if (!show) return { ok: false };

    const before = show.lockedSeats.length;
    show.lockedSeats = show.lockedSeats.filter(
      (l) => !(l.seatId === seatId && (l.sessionId === sessionId || l.userId === userId))
    );
    if (show.lockedSeats.length !== before) {
      this.persistSync();
      if (this.mongoConnected) {
        ShowModel.updateOne({ id: showId }, { lockedSeats: show.lockedSeats }).catch(() => {});
      }
    }
    return { ok: true, show };
  }

  unlockSessionSeats(sessionId: string): { showId: string; lockedSeats: SeatLock[]; bookedSeats: string[] }[] {
    const changed: { showId: string; lockedSeats: SeatLock[]; bookedSeats: string[] }[] = [];
    for (const show of this.state.shows) {
      const before = show.lockedSeats.length;
      show.lockedSeats = show.lockedSeats.filter((l) => l.sessionId !== sessionId);
      if (show.lockedSeats.length !== before) {
        changed.push({
          showId: show.id,
          lockedSeats: show.lockedSeats,
          bookedSeats: show.bookedSeats,
        });
      }
    }
    if (changed.length > 0) this.persistSync();
    return changed;
  }

  computeOrderTotals(
    showId: string,
    seatIds: string[],
    foodCart: { foodItemId: string; quantity: number }[],
    couponCode?: string
  ) {
    const show = this.getShowById(showId);
    if (!show) throw new Error('Show not found');
    const aud = this.getAuditoriumById(show.auditoriumId);
    if (!aud) throw new Error('Auditorium not found');

    const selectedSeats = seatIds.map((sid) => {
      const s = aud.seats.find((item) => item.id === sid);
      if (!s) throw new Error(`Seat ${sid} does not exist in auditorium`);
      return s;
    });

    const ticketSubtotalNpr = selectedSeats.reduce((sum, s) => sum + s.priceNpr, 0);

    const foodItems: FoodOrderItem[] = [];
    let foodSubtotalNpr = 0;
    for (const cartItem of foodCart) {
      if (cartItem.quantity <= 0) continue;
      const item = this.state.foodItems.find((f) => f.id === cartItem.foodItemId);
      if (!item) continue;
      const totalPriceNpr = item.priceNpr * cartItem.quantity;
      foodSubtotalNpr += totalPriceNpr;
      foodItems.push({
        foodItemId: item.id,
        name: item.name,
        quantity: cartItem.quantity,
        unitPriceNpr: item.priceNpr,
        totalPriceNpr,
      });
    }

    let discountNpr = 0;
    if (couponCode) {
      const res = this.validateCoupon(couponCode, ticketSubtotalNpr + foodSubtotalNpr);
      if (res.valid) discountNpr = res.discountNpr;
    }

    const convenienceFee = selectedSeats.length * this.state.settings.convenienceFeePerTicketNpr;
    const taxableBase = Math.max(0, ticketSubtotalNpr + foodSubtotalNpr - discountNpr);
    const vatNpr = Math.round((taxableBase * this.state.settings.taxRatePercent) / 100);
    const taxesAndFeesNpr = vatNpr + convenienceFee;
    const grandTotalNpr = taxableBase + taxesAndFeesNpr;

    return {
      selectedSeats,
      foodItems,
      ticketSubtotalNpr,
      foodSubtotalNpr,
      discountNpr,
      taxesAndFeesNpr,
      grandTotalNpr,
    };
  }

  async createBooking(params: {
    userId: string;
    sessionId: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    showId: string;
    seatIds: string[];
    foodCart: { foodItemId: string; quantity: number }[];
    couponCode?: string;
    paymentMethod: PaymentMethod;
    paymentMode: 'live' | 'sandbox';
    paymentStatus: 'verified' | 'pending_cash';
    transactionId: string;
  }): Promise<Booking> {
    this.pruneExpiredLocks();
    const show = this.state.shows.find((s) => s.id === params.showId);
    if (!show) throw new Error('Show not found');
    const movie = this.getMovieById(show.movieId);
    const cinema = this.state.cinemas.find((c) => c.id === show.cinemaId);
    const aud = this.getAuditoriumById(show.auditoriumId);
    if (!movie || !cinema || !aud) throw new Error('Show references invalid movie or venue');

    // Verify all requested seats are available or locked by this user/session
    for (const seatId of params.seatIds) {
      if (show.bookedSeats.includes(seatId)) {
        throw new Error(`Seat ${seatId} was just booked by another guest.`);
      }
      const lock = show.lockedSeats.find((l) => l.seatId === seatId);
      if (lock && lock.sessionId !== params.sessionId && lock.userId !== params.userId) {
        throw new Error(`Seat ${seatId} is currently reserved by another guest.`);
      }
    }

    const totals = this.computeOrderTotals(
      params.showId,
      params.seatIds,
      params.foodCart,
      params.couponCode
    );

    const bookingCode = `CV3D-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const sig = crypto
      .createHmac('sha256', QR_HMAC_SECRET)
      .update(`${bookingCode}:${show.id}:${params.seatIds.join(',')}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase();

    const qrPayload = `PHIDIM:${bookingCode}:${sig}`;

    const booking: Booking = {
      id: `bk-${crypto.randomUUID()}`,
      bookingCode,
      qrPayload,
      userId: params.userId,
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      customerPhone: params.customerPhone,
      showId: show.id,
      movieId: movie.id,
      movieTitle: movie.title,
      cinemaId: cinema.id,
      cinemaName: cinema.name,
      auditoriumId: aud.id,
      auditoriumName: aud.name,
      date: show.date,
      startTime: show.startTime,
      format: show.format,
      seats: totals.selectedSeats.map((s) => ({
        seatId: s.id,
        rowLabel: s.rowLabel,
        seatNumber: s.seatNumber,
        category: s.category,
        priceNpr: s.priceNpr,
      })),
      foodItems: totals.foodItems,
      ticketSubtotalNpr: totals.ticketSubtotalNpr,
      foodSubtotalNpr: totals.foodSubtotalNpr,
      discountNpr: totals.discountNpr,
      taxesAndFeesNpr: totals.taxesAndFeesNpr,
      grandTotalNpr: totals.grandTotalNpr,
      couponCode: params.couponCode,
      paymentMethod: params.paymentMethod,
      paymentMode: params.paymentMode,
      paymentStatus: params.paymentStatus,
      transactionId: params.transactionId,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    // Commit seat booking & clear locks atomically
    show.bookedSeats = Array.from(new Set([...show.bookedSeats, ...params.seatIds]));
    show.lockedSeats = show.lockedSeats.filter((l) => !params.seatIds.includes(l.seatId));
    this.state.bookings.unshift(booking);

    // Notification
    const notification: AppNotification = {
      id: `notif-${crypto.randomUUID()}`,
      userId: params.userId,
      title: 'Booking Confirmed',
      message: `${booking.movieTitle} (${booking.seats.map((s) => s.seatId).join(', ')}) at ${booking.cinemaName} — Ref ${booking.bookingCode}`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.state.notifications.unshift(notification);
    this.persistSync();

    if (this.mongoConnected) {
      try {
        const session = await mongoose.startSession();
        await session.withTransaction(async () => {
          await ShowModel.updateOne(
            { id: show.id },
            { bookedSeats: show.bookedSeats, lockedSeats: show.lockedSeats },
            { session }
          );
          await BookingModel.create([booking], { session });
          await PaymentModel.create(
            [
              {
                bookingId: booking.id,
                userId: booking.userId,
                method: booking.paymentMethod,
                mode: booking.paymentMode,
                amountNpr: booking.grandTotalNpr,
                transactionId: booking.transactionId,
                status: booking.paymentStatus,
              },
            ],
            { session }
          );
          if (booking.foodItems.length > 0) {
            await FoodOrderModel.create(
              [
                {
                  bookingId: booking.id,
                  userId: booking.userId,
                  items: booking.foodItems,
                  subtotalNpr: booking.foodSubtotalNpr,
                },
              ],
              { session }
            );
          }
          await NotificationModel.create([notification], { session });
        });
        session.endSession();
      } catch (err) {
        console.warn('Mongo transaction skipped or failed (standalone Mongo):', err);
      }
    }

    return booking;
  }

  getBookingsByUser(uid: string): Booking[] {
    return this.state.bookings.filter((b) => b.userId === uid);
  }

  getBookingByCodeOrId(ref: string): Booking | undefined {
    const clean = ref.trim();
    return this.state.bookings.find(
      (b) => b.id === clean || b.bookingCode === clean || b.qrPayload === clean
    );
  }

  getAllBookings(): Booking[] {
    return this.state.bookings;
  }

  cancelOrRefundBooking(bookingId: string, refund: boolean): { ok: boolean; booking?: Booking; show?: Show } {
    const booking = this.state.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
    if (!booking) return { ok: false };

    booking.status = 'cancelled';
    booking.paymentStatus = refund ? 'refunded' : 'cancelled';

    const show = this.state.shows.find((s) => s.id === booking.showId);
    if (show) {
      const seatIds = new Set(booking.seats.map((s) => s.seatId));
      show.bookedSeats = show.bookedSeats.filter((id) => !seatIds.has(id));
    }
    this.persistSync();
    return { ok: true, booking, show };
  }

  verifyAndCheckInQr(qrOrCode: string): { valid: boolean; message: string; booking?: Booking } {
    const booking = this.getBookingByCodeOrId(qrOrCode);
    if (!booking) {
      return { valid: false, message: 'No booking matches this QR code or reference.' };
    }
    if (booking.status === 'cancelled') {
      return { valid: false, message: `Booking ${booking.bookingCode} was cancelled.`, booking };
    }
    if (booking.status === 'checked_in') {
      return {
        valid: true,
        message: `Ticket ${booking.bookingCode} already checked in.`,
        booking,
      };
    }
    booking.status = 'checked_in';
    this.persistSync();
    return {
      valid: true,
      message: `Verified & Checked In: ${booking.movieTitle} (${booking.seats.map((s) => s.seatId).join(', ')})`,
      booking,
    };
  }

  // Reviews
  getReviews(movieId: string): Review[] {
    return this.state.reviews.filter((r) => r.movieId === movieId);
  }

  addReview(review: Omit<Review, 'id' | 'createdAt'>): Review {
    const item: Review = {
      ...review,
      id: `rev-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    this.state.reviews.unshift(item);
    this.persistSync();
    return item;
  }

  // Notifications
  getNotifications(uid: string): AppNotification[] {
    return this.state.notifications.filter((n) => n.userId === uid);
  }

  markNotificationRead(id: string) {
    const n = this.state.notifications.find((item) => item.id === id);
    if (n) {
      n.read = true;
      this.persistSync();
    }
  }

  // Users & Admin
  upsertUser(user: { uid: string; email: string; displayName: string }): PlatformUser {
    const existing = this.state.users.find((u) => u.uid === user.uid || u.email === user.email);
    const isBootstrapAdmin = user.email.toLowerCase() === 'itophidimmun2023@gmail.com';
    if (existing) {
      existing.uid = user.uid;
      existing.displayName = user.displayName || existing.displayName;
      existing.lastLoginAt = new Date().toISOString();
      if (isBootstrapAdmin) existing.role = 'admin';
      this.persistSync();
      return existing;
    }
    const created: PlatformUser = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: isBootstrapAdmin ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    this.state.users.push(created);
    this.persistSync();
    return created;
  }

  getUsers(): PlatformUser[] {
    return this.state.users;
  }

  isAdminUser(email?: string, uid?: string): boolean {
    if (email && email.toLowerCase() === 'itophidimmun2023@gmail.com') return true;
    const found = this.state.users.find((u) => (uid && u.uid === uid) || (email && u.email.toLowerCase() === email.toLowerCase()));
    return found?.role === 'admin';
  }

  setUserRole(uid: string, role: 'user' | 'admin'): PlatformUser | undefined {
    const user = this.state.users.find((u) => u.uid === uid);
    if (!user) return undefined;
    user.role = role;
    this.persistSync();
    return user;
  }

  // Admin Movie CRUD
  addMovie(movie: Omit<Movie, 'id' | 'slug'>): Movie {
    const slug = movie.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const created: Movie = {
      ...movie,
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
    };
    this.state.movies.unshift(created);
    this.persistSync();
    return created;
  }

  updateMovie(id: string, patch: Partial<Movie>): Movie | undefined {
    const idx = this.state.movies.findIndex((m) => m.id === id);
    if (idx === -1) return undefined;
    this.state.movies[idx] = { ...this.state.movies[idx], ...patch };
    this.persistSync();
    return this.state.movies[idx];
  }

  deleteMovie(id: string): boolean {
    const before = this.state.movies.length;
    this.state.movies = this.state.movies.filter((m) => m.id !== id);
    this.state.shows = this.state.shows.filter((s) => s.movieId !== id);
    this.persistSync();
    return this.state.movies.length < before;
  }

  // Admin Cinema CRUD
  addCinema(cinema: Omit<Cinema, 'id' | 'auditoriumIds' | 'isDemoData'>): Cinema {
    const created: Cinema = {
      ...cinema,
      id: `cin-${crypto.randomUUID().slice(0, 8)}`,
      auditoriumIds: [],
      isDemoData: true,
    };
    this.state.cinemas.push(created);
    this.persistSync();
    return created;
  }

  updateCinema(id: string, patch: Partial<Cinema>): Cinema | undefined {
    const c = this.state.cinemas.find((item) => item.id === id);
    if (!c) return undefined;
    Object.assign(c, patch);
    this.persistSync();
    return c;
  }

  deleteCinema(id: string): boolean {
    const before = this.state.cinemas.length;
    this.state.cinemas = this.state.cinemas.filter((c) => c.id !== id);
    this.state.auditoriums = this.state.auditoriums.filter((a) => a.cinemaId !== id);
    this.state.shows = this.state.shows.filter((s) => s.cinemaId !== id);
    this.persistSync();
    return this.state.cinemas.length < before;
  }

  // Admin Auditorium CRUD
  upsertAuditorium(input: Omit<Auditorium, 'seats'> & { id?: string }): Auditorium {
    const seats = buildAuditoriumSeats(input.dimensions);
    const id = input.id || `aud-${crypto.randomUUID().slice(0, 8)}`;
    const aud: Auditorium = {
      ...input,
      id,
      seats,
    };
    const existingIdx = this.state.auditoriums.findIndex((a) => a.id === id);
    if (existingIdx >= 0) {
      this.state.auditoriums[existingIdx] = aud;
    } else {
      this.state.auditoriums.push(aud);
      const cinema = this.state.cinemas.find((c) => c.id === aud.cinemaId);
      if (cinema && !cinema.auditoriumIds.includes(id)) {
        cinema.auditoriumIds.push(id);
      }
    }
    this.persistSync();
    return aud;
  }

  // Admin Show CRUD
  addShow(input: Omit<Show, 'id' | 'bookedSeats' | 'lockedSeats'>): Show {
    const created: Show = {
      ...input,
      id: `show-${crypto.randomUUID().slice(0, 8)}`,
      bookedSeats: [],
      lockedSeats: [],
    };
    this.state.shows.push(created);
    this.persistSync();
    return created;
  }

  deleteShow(id: string): boolean {
    const before = this.state.shows.length;
    this.state.shows = this.state.shows.filter((s) => s.id !== id);
    this.persistSync();
    return this.state.shows.length < before;
  }

  getAdminStats() {
    const today = new Date().toISOString().slice(0, 10);
    const confirmedBookings = this.state.bookings.filter((b) => b.status !== 'cancelled');
    const totalRevenueNpr = confirmedBookings.reduce((sum, b) => sum + b.grandTotalNpr, 0);
    const todaysBookings = confirmedBookings.filter((b) => b.createdAt.slice(0, 10) === today).length;

    const movieCounts = new Map<string, { title: string; tickets: number; revenueNpr: number }>();
    for (const b of confirmedBookings) {
      const curr = movieCounts.get(b.movieId) || { title: b.movieTitle, tickets: 0, revenueNpr: 0 };
      curr.tickets += b.seats.length;
      curr.revenueNpr += b.grandTotalNpr;
      movieCounts.set(b.movieId, curr);
    }

    return {
      totalBookings: confirmedBookings.length,
      totalRevenueNpr,
      totalMovies: this.state.movies.length,
      totalCinemas: this.state.cinemas.length,
      registeredUsers: this.state.users.length,
      todaysBookings,
      popularMovies: Array.from(movieCounts.values()).sort((a, b) => b.tickets - a.tickets),
      mongoActive: this.mongoConnected,
    };
  }
}

export const store = new CineverseStore();
