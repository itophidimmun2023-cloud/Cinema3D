import crypto from 'crypto';
import fs from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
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
  PlatformSettingsModel,
  ReviewModel,
  ShowModel,
  UserModel,
} from './models/schemas.js';
import { buildAuditoriumSeats, createSeedData } from './seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../.data');
const DATA_FILE = path.join(DATA_DIR, 'phidim-cinema-store.json');
const QR_HMAC_SECRET = process.env.QR_HMAC_SECRET || crypto.randomBytes(32).toString('hex');

const BOOTSTRAP_ADMIN = {
  uid: 'bootstrap-admin',
  email: 'itophidimmun2023@gmail.com',
  displayName: 'Platform Admin',
  role: 'admin',
  createdAt: new Date().toISOString(),
  lastLoginAt: new Date().toISOString(),
};

class PhidimCinemaStore {
  constructor() {
    this.mongoConnected = false;
    this.state = this.loadInitialState();
  }

  loadInitialState() {
    const seed = createSeedData();
    const initial = {
      ...seed,
      bookings: [],
      notifications: [],
      users: [{ ...BOOTSTRAP_ADMIN }],
    };

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        const hasPhidimCinema =
          Array.isArray(parsed.cinemas) &&
          parsed.cinemas.some((c) => c.id === 'cin-phidim-hall');
        if (
          hasPhidimCinema &&
          Array.isArray(parsed.movies) &&
          parsed.movies.length > 0 &&
          Array.isArray(parsed.auditoriums) &&
          parsed.auditoriums.length > 0 &&
          Array.isArray(parsed.shows) &&
          parsed.shows.length > 0
        ) {
          return {
            movies: parsed.movies,
            cinemas: parsed.cinemas,
            auditoriums: parsed.auditoriums,
            shows: parsed.shows,
            foodItems:
              Array.isArray(parsed.foodItems) && parsed.foodItems.length > 0
                ? parsed.foodItems
                : initial.foodItems,
            coupons:
              Array.isArray(parsed.coupons) && parsed.coupons.length > 0
                ? parsed.coupons
                : initial.coupons,
            bookings: parsed.bookings || [],
            reviews:
              Array.isArray(parsed.reviews) && parsed.reviews.length > 0
                ? parsed.reviews
                : initial.reviews,
            notifications: parsed.notifications || [],
            users:
              Array.isArray(parsed.users) && parsed.users.length > 0
                ? parsed.users
                : initial.users,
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

  persistSync(targetState = this.state) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(targetState, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist store file:', err);
    }
  }

  async initMongoIfConfigured() {
    const uri = process.env.MONGODB_URI;
    if (!uri) return false;
    try {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(uri);
      }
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
        platformSettings,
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
        PlatformSettingsModel.findOne({ id: 'platform' }).lean(),
      ]);

      const hasPhidimCinema = cinemas.some((c) => c.id === 'cin-phidim-hall');
      const needsCatalogReseed =
        movies.length === 0 ||
        !hasPhidimCinema ||
        auditoriums.length === 0 ||
        shows.length === 0;

      if (needsCatalogReseed) {
        const fresh = createSeedData();
        await Promise.all([
          MovieModel.deleteMany({}),
          CinemaModel.deleteMany({}),
          AuditoriumModel.deleteMany({}),
          ShowModel.deleteMany({}),
          FoodItemModel.deleteMany({}),
          CouponModel.deleteMany({}),
          ReviewModel.deleteMany({}),
        ]);
        await MovieModel.insertMany(fresh.movies);
        await CinemaModel.insertMany(fresh.cinemas);
        await AuditoriumModel.insertMany(fresh.auditoriums);
        await ShowModel.insertMany(fresh.shows);
        await FoodItemModel.insertMany(fresh.foodItems);
        await CouponModel.insertMany(fresh.coupons);
        await ReviewModel.insertMany(fresh.reviews);

        this.state.movies = fresh.movies;
        this.state.cinemas = fresh.cinemas;
        this.state.auditoriums = fresh.auditoriums;
        this.state.shows = fresh.shows;
        this.state.foodItems = fresh.foodItems;
        this.state.coupons = fresh.coupons;
        this.state.reviews = fresh.reviews;
        this.state.settings = fresh.settings;
      } else {
        this.state.movies = movies;
        this.state.cinemas = cinemas;
        this.state.auditoriums = auditoriums;
        this.state.shows = shows;

        if (foodItems.length === 0) {
          await FoodItemModel.insertMany(this.state.foodItems);
        } else {
          this.state.foodItems = foodItems;
        }

        if (coupons.length === 0) {
          await CouponModel.insertMany(this.state.coupons);
        } else {
          this.state.coupons = coupons;
        }

        if (reviews.length > 0) {
          this.state.reviews = reviews;
        }
      }

      if (bookings.length > 0) this.state.bookings = bookings;
      if (notifications.length > 0) this.state.notifications = notifications;
      if (users.length > 0) {
        const hasBootstrap = users.some(
          (u) => String(u.email || '').toLowerCase() === 'itophidimmun2023@gmail.com'
        );
        this.state.users = hasBootstrap ? users : [{ ...BOOTSTRAP_ADMIN }, ...users];
      }
      if (platformSettings?.settings) {
        this.state.settings = { ...this.state.settings, ...platformSettings.settings };
      } else {
        await PlatformSettingsModel.updateOne(
          { id: 'platform' },
          { $set: { settings: this.state.settings } },
          { upsert: true }
        );
      }

      this.persistSync();
      console.log('Connected to MongoDB and synchronized Phidim Cinema Hall collections.');
      return true;
    } catch (err) {
      console.warn('MongoDB sync error, continuing with local persistent store:', err);
      this.mongoConnected = false;
      return false;
    }
  }

  isMongoActive() {
    return this.mongoConnected;
  }

  pruneExpiredLocks() {
    const now = Date.now();
    const changedShows = [];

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

  getMovies(status) {
    if (status === 'now_showing' || status === 'upcoming') {
      return this.state.movies.filter((m) => m.status === status);
    }
    return this.state.movies;
  }

  getMovieById(idOrSlug) {
    return this.state.movies.find((m) => m.id === idOrSlug || m.slug === idOrSlug);
  }

  getCinemas(city) {
    if (city && city !== 'All Cities') {
      return this.state.cinemas.filter((c) => c.city.toLowerCase() === city.toLowerCase());
    }
    return this.state.cinemas;
  }

  getAuditoriums(cinemaId) {
    if (cinemaId) {
      return this.state.auditoriums.filter((a) => a.cinemaId === cinemaId);
    }
    return this.state.auditoriums;
  }

  getAuditoriumById(id) {
    return this.state.auditoriums.find((a) => a.id === id);
  }

  getShows(filters) {
    this.pruneExpiredLocks();
    return this.state.shows.filter((s) => {
      if (filters?.movieId && s.movieId !== filters.movieId) return false;
      if (filters?.cinemaId && s.cinemaId !== filters.cinemaId) return false;
      if (filters?.date && s.date !== filters.date) return false;
      return true;
    });
  }

  getShowById(id) {
    this.pruneExpiredLocks();
    return this.state.shows.find((s) => s.id === id);
  }

  getFoodItems() {
    return this.state.foodItems.filter((f) => f.available);
  }

  getSettings() {
    return this.state.settings;
  }

  async updateSettings(patch) {
    const updatedSettings = { ...this.state.settings, ...patch };
    if (this.mongoConnected) {
      await PlatformSettingsModel.updateOne(
        { id: 'platform' },
        { $set: { settings: updatedSettings } },
        { upsert: true }
      );
    }
    this.state.settings = updatedSettings;
    this.persistSync();
    return this.state.settings;
  }

  validateCoupon(code, subtotalNpr) {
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

  lockSeat(showId, seatId, userId, sessionId) {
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

  unlockSeat(showId, seatId, userId, sessionId) {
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

  unlockSessionSeats(sessionId) {
    const changed = [];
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

  computeOrderTotals(showId, seatIds, foodCart, couponCode) {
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

    const foodItems = [];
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

  async createBooking(params) {
    this.pruneExpiredLocks();
    const show = this.state.shows.find((s) => s.id === params.showId);
    if (!show) throw new Error('Show not found');
    const movie = this.getMovieById(show.movieId);
    const cinema = this.state.cinemas.find((c) => c.id === show.cinemaId);
    const aud = this.getAuditoriumById(show.auditoriumId);
    if (!movie || !cinema || !aud) throw new Error('Show references invalid movie or venue');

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

    const booking = {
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
      status:
        params.status ||
        (params.paymentStatus === 'pending' || params.paymentStatus === 'pending_cash'
          ? 'pending_payment'
          : 'confirmed'),
      createdAt: new Date().toISOString(),
    };

    if (booking.status !== 'cancelled') {
      show.bookedSeats = Array.from(new Set([...show.bookedSeats, ...params.seatIds]));
      show.lockedSeats = show.lockedSeats.filter((l) => !params.seatIds.includes(l.seatId));
    }
    this.state.bookings.unshift(booking);

    const notification = {
      id: `notif-${crypto.randomUUID()}`,
      userId: params.userId,
      title:
        booking.status === 'pending_payment'
          ? 'Payment Required'
          : booking.status === 'cancelled'
            ? 'Booking Cancelled'
            : 'Booking Confirmed',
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

  getBookingsByUser(uid) {
    return this.state.bookings.filter((b) => b.userId === uid);
  }

  getBookingByCodeOrId(ref) {
    const clean = ref.trim();
    return this.state.bookings.find(
      (b) => b.id === clean || b.bookingCode === clean || b.qrPayload === clean
    );
  }

  getAllBookings() {
    return this.state.bookings;
  }

  async updateAdminBooking(bookingId, patch) {
    const booking = this.state.bookings.find((item) => item.id === bookingId);
    if (!booking) return undefined;
    const contact = {
      customerName: String(patch.customerName || '').trim(),
      customerEmail: String(patch.customerEmail || '').trim(),
      customerPhone: String(patch.customerPhone || '').trim(),
    };
    if (!contact.customerName || !contact.customerEmail || !contact.customerPhone) {
      throw new Error('Customer name, email, and phone are required.');
    }
    if (
      patch.paymentMethod &&
      !['esewa', 'khalti'].includes(patch.paymentMethod) &&
      !(patch.paymentMethod === 'cash' && booking.paymentMethod === 'cash')
    ) {
      throw new Error('Payment method must be eSewa, Khalti, or cash on hand.');
    }
    const allowedStatuses = ['confirmed', 'pending_payment', 'cancelled', 'checked_in'];
    const allowedPaymentStatuses = [
      'verified',
      'pending',
      'pending_cash',
      'refunded',
      'failed',
      'cancelled',
    ];
    const status = patch.status || booking.status;
    const paymentStatus = patch.paymentStatus || booking.paymentStatus;
    if (!allowedStatuses.includes(status)) throw new Error('Invalid booking status.');
    if (!allowedPaymentStatuses.includes(paymentStatus)) {
      throw new Error('Invalid payment confirmation status.');
    }
    const paymentMethod = patch.paymentMethod || booking.paymentMethod;
    if (paymentStatus === 'pending_cash' && paymentMethod !== 'cash') {
      throw new Error('Cash due status is only valid for cash-on-hand bookings.');
    }
    if (paymentMethod === 'cash' && paymentStatus === 'pending') {
      throw new Error('Cash-on-hand bookings must be marked cash due or received.');
    }
    if (['confirmed', 'checked_in'].includes(status) && paymentStatus !== 'verified') {
      throw new Error('A booking must have verified payment before it can be confirmed or checked in.');
    }
    if (status === 'pending_payment' && !['pending', 'pending_cash'].includes(paymentStatus)) {
      throw new Error('Pending-payment bookings must use a pending payment status.');
    }

    const show = this.state.shows.find((item) => item.id === booking.showId);
    let bookedSeats;
    if (show && booking.status === 'cancelled' && status !== 'cancelled') {
      const seatIds = booking.seats.map((seat) => seat.seatId);
      if (seatIds.some((seatId) => show.bookedSeats.includes(seatId))) {
        throw new Error('One or more seats have since been booked and cannot be restored.');
      }
      bookedSeats = Array.from(new Set([...show.bookedSeats, ...seatIds]));
    } else if (show && booking.status !== 'cancelled' && status === 'cancelled') {
      const seatIds = new Set(booking.seats.map((seat) => seat.seatId));
      bookedSeats = show.bookedSeats.filter((seatId) => !seatIds.has(seatId));
    }

    const updates = {
      ...contact,
      status,
      paymentStatus,
      ...(patch.paymentMethod ? { paymentMethod: patch.paymentMethod } : {}),
    };
    if (this.mongoConnected) {
      await Promise.all([
        BookingModel.updateOne({ id: bookingId }, { $set: updates }),
        show && bookedSeats
          ? ShowModel.updateOne({ id: show.id }, { $set: { bookedSeats } })
          : Promise.resolve(),
        PaymentModel.updateOne(
          { bookingId: booking.id },
          {
            $set: {
              method: updates.paymentMethod || booking.paymentMethod,
              status: paymentStatus,
            },
          }
        ),
      ]);
    }
    Object.assign(booking, updates);
    if (show && bookedSeats) show.bookedSeats = bookedSeats;
    this.persistSync();
    return { booking, show: bookedSeats ? show : undefined };
  }

  async voidAdminBooking(bookingId) {
    const booking = this.state.bookings.find(
      (item) => item.id === bookingId || item.bookingCode === bookingId
    );
    if (!booking || booking.status === 'checked_in') return undefined;
    if (booking.status === 'cancelled') return { booking };

    const paymentStatus = ['verified', 'refunded', 'failed'].includes(booking.paymentStatus)
      ? booking.paymentStatus
      : 'cancelled';
    const show = this.state.shows.find((item) => item.id === booking.showId);
    const bookingSeatIds = new Set((booking.seats || []).map((seat) => seat.seatId));
    const bookedSeats = show
      ? (show.bookedSeats || []).filter((seatId) => !bookingSeatIds.has(seatId))
      : undefined;

    if (this.mongoConnected) {
      await Promise.all([
        BookingModel.updateOne(
          { id: booking.id },
          { $set: { status: 'cancelled', paymentStatus } }
        ),
        show ? ShowModel.updateOne({ id: show.id }, { $set: { bookedSeats } }) : Promise.resolve(),
        PaymentModel.updateOne(
          { bookingId: booking.id },
          { $set: { status: paymentStatus } }
        ),
      ]);
    }

    booking.status = 'cancelled';
    booking.paymentStatus = paymentStatus;
    if (show && bookedSeats) show.bookedSeats = bookedSeats;
    this.persistSync();
    return { booking, show: bookedSeats ? show : undefined };
  }

  async cancelOrRefundBooking(bookingId, refund) {
    const booking = this.state.bookings.find((b) => b.id === bookingId || b.bookingCode === bookingId);
    if (!booking) return { ok: false };

    const paymentStatus = refund ? 'refunded' : 'cancelled';
    const show = this.state.shows.find((s) => s.id === booking.showId);
    const bookedSeats = show
      ? show.bookedSeats.filter((id) => !booking.seats.some((seat) => seat.seatId === id))
      : null;
    if (this.mongoConnected) {
      await Promise.all([
        BookingModel.updateOne(
          { id: booking.id },
          { $set: { status: 'cancelled', paymentStatus } }
        ),
        show ? ShowModel.updateOne({ id: show.id }, { $set: { bookedSeats } }) : Promise.resolve(),
        PaymentModel.updateOne(
          { bookingId: booking.id },
          { $set: { status: paymentStatus } }
        ),
      ]);
    }
    booking.status = 'cancelled';
    booking.paymentStatus = paymentStatus;
    if (show) {
      show.bookedSeats = bookedSeats;
    }
    this.persistSync();
    return { ok: true, booking, show };
  }

  async verifyAndCheckInQr(qrOrCode) {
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
    if (booking.paymentStatus !== 'verified') {
      return {
        valid: false,
        message: `Payment for booking ${booking.bookingCode} has not been confirmed.`,
        booking,
      };
    }
    if (this.mongoConnected) {
      await BookingModel.updateOne({ id: booking.id }, { $set: { status: 'checked_in' } });
    }
    booking.status = 'checked_in';
    this.persistSync();
    return {
      valid: true,
      message: `Verified & Checked In: ${booking.movieTitle} (${booking.seats.map((s) => s.seatId).join(', ')})`,
      booking,
    };
  }

  getReviews(movieId) {
    return this.state.reviews.filter((r) => r.movieId === movieId);
  }

  addReview(review) {
    const item = {
      ...review,
      id: `rev-${crypto.randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    this.state.reviews.unshift(item);
    this.persistSync();
    return item;
  }

  getNotifications(uid) {
    return this.state.notifications.filter((n) => n.userId === uid);
  }

  markNotificationRead(id) {
    const n = this.state.notifications.find((item) => item.id === id);
    if (n) {
      n.read = true;
      this.persistSync();
    }
  }

  async upsertUser(user) {
    const existing = this.state.users.find((u) => u.uid === user.uid || u.email === user.email);
    const isBootstrapAdmin = user.email.toLowerCase() === 'itophidimmun2023@gmail.com';
    if (existing) {
      const updated = {
        ...existing,
        uid: user.uid,
        displayName: user.displayName || existing.displayName,
        lastLoginAt: new Date().toISOString(),
      };
      if (isBootstrapAdmin) updated.role = 'admin';
      if (this.mongoConnected) {
        await UserModel.replaceOne({ uid: existing.uid }, updated, { upsert: true });
      }
      Object.assign(existing, updated);
      this.persistSync();
      return existing;
    }
    const created = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: isBootstrapAdmin ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
    if (this.mongoConnected) await UserModel.create(created);
    this.state.users.push(created);
    this.persistSync();
    return created;
  }

  getUsers() {
    return this.state.users;
  }

  getUserByUid(uid) {
    return this.state.users.find((user) => user.uid === uid);
  }

  async createManagedUser(user) {
    const email = user.email.toLowerCase();
    if (this.state.users.some((existing) => existing.email.toLowerCase() === email)) {
      const error = new Error('A user with this email already exists.');
      error.code = 'USER_EMAIL_EXISTS';
      throw error;
    }

    const created = {
      uid: user.uid,
      email,
      displayName: user.displayName,
      role: user.role,
      createdAt: user.createdAt || new Date().toISOString(),
      lastLoginAt: user.lastLoginAt ?? null,
    };
    if (this.mongoConnected) await UserModel.create(created);
    this.state.users.push(created);
    this.persistSync();
    return created;
  }

  async updateManagedUser(uid, patch) {
    const user = this.getUserByUid(uid);
    if (!user) return undefined;
    const normalizedPatch = { ...patch };
    if (normalizedPatch.email) {
      normalizedPatch.email = normalizedPatch.email.toLowerCase();
      if (
        this.state.users.some(
          (existing) =>
            existing.uid !== uid && existing.email.toLowerCase() === normalizedPatch.email
        )
      ) {
        const error = new Error('A user with this email already exists.');
        error.code = 'USER_EMAIL_EXISTS';
        throw error;
      }
    }
    if (this.mongoConnected) {
      await UserModel.updateOne({ uid }, { $set: normalizedPatch });
    }
    Object.assign(user, normalizedPatch);
    this.persistSync();
    return user;
  }

  async deleteManagedUser(uid) {
    const index = this.state.users.findIndex((user) => user.uid === uid);
    if (index < 0) return undefined;
    const deleted = this.state.users[index];
    if (this.mongoConnected) await UserModel.deleteOne({ uid });
    this.state.users.splice(index, 1);
    this.persistSync();
    return deleted;
  }

  isAdminUser(email, uid) {
    if (email && email.toLowerCase() === 'itophidimmun2023@gmail.com') return true;
    const found = this.state.users.find(
      (u) => (uid && u.uid === uid) || (email && u.email.toLowerCase() === email.toLowerCase())
    );
    return found?.role === 'admin';
  }

  async setUserRole(uid, role) {
    const user = this.state.users.find((u) => u.uid === uid);
    if (!user) return undefined;
    if (this.mongoConnected) {
      await UserModel.updateOne({ uid }, { $set: { role } });
    }
    user.role = role;
    this.persistSync();
    return user;
  }

  async addMovie(movie) {
    const slug = movie.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const created = {
      ...movie,
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
    };
    if (this.mongoConnected) await MovieModel.create(created);
    this.state.movies.unshift(created);
    this.persistSync();
    return created;
  }

  async updateMovie(id, patch) {
    const idx = this.state.movies.findIndex((m) => m.id === id);
    if (idx === -1) return undefined;
    const updated = { ...this.state.movies[idx], ...patch };
    if (patch.title) {
      const slug = patch.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      updated.slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }
    if (this.mongoConnected) await MovieModel.replaceOne({ id }, updated);
    this.state.movies[idx] = updated;
    this.persistSync();
    return this.state.movies[idx];
  }

  async deleteMovie(id) {
    if (this.state.shows.some((show) => show.movieId === id)) return false;
    if (this.mongoConnected) await MovieModel.deleteOne({ id });
    const before = this.state.movies.length;
    this.state.movies = this.state.movies.filter((m) => m.id !== id);
    this.persistSync();
    return this.state.movies.length < before;
  }

  async addCinema(cinema) {
    const created = {
      ...cinema,
      id: `cin-${crypto.randomUUID().slice(0, 8)}`,
      auditoriumIds: [],
      isDemoData: true,
    };
    if (this.mongoConnected) await CinemaModel.create(created);
    this.state.cinemas.push(created);
    this.persistSync();
    return created;
  }

  async updateCinema(id, patch) {
    const c = this.state.cinemas.find((item) => item.id === id);
    if (!c) return undefined;
    const updated = { ...c, ...patch };
    if (this.mongoConnected) await CinemaModel.replaceOne({ id }, updated);
    Object.assign(c, updated);
    this.persistSync();
    return c;
  }

  async deleteCinema(id) {
    if (this.state.shows.some((show) => show.cinemaId === id)) return false;
    if (this.mongoConnected) {
      await Promise.all([
        CinemaModel.deleteOne({ id }),
        AuditoriumModel.deleteMany({ cinemaId: id }),
      ]);
    }
    const before = this.state.cinemas.length;
    this.state.cinemas = this.state.cinemas.filter((c) => c.id !== id);
    this.state.auditoriums = this.state.auditoriums.filter((a) => a.cinemaId !== id);
    this.persistSync();
    return this.state.cinemas.length < before;
  }

  async upsertAuditorium(input) {
    const id = input.id || `aud-${crypto.randomUUID().slice(0, 8)}`;
    const seats = buildAuditoriumSeats(input.dimensions, id);
    const aud = {
      ...input,
      id,
      seats,
    };
    const existingIdx = this.state.auditoriums.findIndex((a) => a.id === id);
    const previousCinemaId =
      existingIdx >= 0 ? this.state.auditoriums[existingIdx].cinemaId : null;
    if (this.mongoConnected) await AuditoriumModel.replaceOne({ id }, aud, { upsert: true });
    if (existingIdx >= 0) {
      const previous = this.state.auditoriums[existingIdx];
      if (previous.cinemaId !== aud.cinemaId) {
        const previousCinema = this.state.cinemas.find((c) => c.id === previous.cinemaId);
        if (previousCinema) {
          previousCinema.auditoriumIds = previousCinema.auditoriumIds.filter((audId) => audId !== id);
        }
      }
      this.state.auditoriums[existingIdx] = aud;
    } else this.state.auditoriums.push(aud);
    const cinema = this.state.cinemas.find((c) => c.id === aud.cinemaId);
    if (cinema && !cinema.auditoriumIds.includes(id)) {
      cinema.auditoriumIds.push(id);
    }
    if (this.mongoConnected) {
      await Promise.all(
        this.state.cinemas
          .filter((item) => item.id === aud.cinemaId || item.id === previousCinemaId)
          .map((item) => CinemaModel.replaceOne({ id: item.id }, item))
      );
    }
    this.persistSync();
    return aud;
  }

  async deleteAuditorium(id) {
    if (this.state.shows.some((show) => show.auditoriumId === id)) return false;
    const auditorium = this.state.auditoriums.find((item) => item.id === id);
    if (!auditorium) return false;
    if (this.mongoConnected) await AuditoriumModel.deleteOne({ id });
    this.state.auditoriums = this.state.auditoriums.filter((item) => item.id !== id);
    const cinema = this.state.cinemas.find((item) => item.id === auditorium.cinemaId);
    if (cinema) cinema.auditoriumIds = cinema.auditoriumIds.filter((audId) => audId !== id);
    if (this.mongoConnected && cinema) await CinemaModel.replaceOne({ id: cinema.id }, cinema);
    this.persistSync();
    return true;
  }

  async addShow(input) {
    const created = {
      ...input,
      id: `show-${crypto.randomUUID().slice(0, 8)}`,
      bookedSeats: [],
      lockedSeats: [],
    };
    if (this.mongoConnected) await ShowModel.create(created);
    this.state.shows.push(created);
    this.persistSync();
    return created;
  }

  async updateShow(id, patch) {
    const show = this.state.shows.find((item) => item.id === id);
    if (!show) return undefined;
    if (this.state.bookings.some((booking) => booking.showId === id && booking.status !== 'cancelled')) {
      return null;
    }
    const updated = {
      ...show,
      movieId: patch.movieId,
      cinemaId: patch.cinemaId,
      auditoriumId: patch.auditoriumId,
      date: patch.date,
      startTime: patch.startTime,
      endTime: patch.endTime || show.endTime,
      format: patch.format || show.format,
      language: patch.language || show.language,
      basePriceNpr: Number(patch.basePriceNpr || show.basePriceNpr),
      bookingOpen:
        typeof patch.bookingOpen === 'boolean' ? patch.bookingOpen : show.bookingOpen,
    };
    if (this.mongoConnected) await ShowModel.replaceOne({ id }, updated);
    Object.assign(show, updated);
    this.persistSync();
    return show;
  }

  async deleteShow(id) {
    if (this.state.bookings.some((booking) => booking.showId === id && booking.status !== 'cancelled')) {
      return false;
    }
    const before = this.state.shows.length;
    if (this.mongoConnected) await ShowModel.deleteOne({ id });
    this.state.shows = this.state.shows.filter((s) => s.id !== id);
    this.persistSync();
    return this.state.shows.length < before;
  }

  getAdminStats() {
    const today = new Date().toISOString().slice(0, 10);
    const confirmedBookings = this.state.bookings.filter((b) => b.status !== 'cancelled');
    const totalRevenueNpr = confirmedBookings.reduce((sum, b) => sum + b.grandTotalNpr, 0);
    const todaysBookings = confirmedBookings.filter((b) => b.createdAt.slice(0, 10) === today).length;

    const movieCounts = new Map();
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

export const store = new PhidimCinemaStore();
