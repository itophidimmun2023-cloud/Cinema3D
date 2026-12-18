import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { fileURLToPath, pathToFileURL } from 'url';
import { verifyFirebaseIdToken } from './firebaseAuth.js';
import { getPaymentCapabilities, verifyPaymentWithProvider } from './payments.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createBackendApp() {
  dotenv.config({ path: path.resolve(__dirname, '.env') });
  const { store } = await import('./store.js');

  if (process.env.NODE_ENV === 'production') {
    const missingConfig = [];
    if (!process.env.MONGODB_URI) missingConfig.push('MONGODB_URI');
    if (!process.env.QR_HMAC_SECRET) missingConfig.push('QR_HMAC_SECRET');
    if (!(process.env.FRONTEND_URL || '').trim()) missingConfig.push('FRONTEND_URL');
    if (missingConfig.length > 0) {
      throw new Error(`Missing required production environment variables: ${missingConfig.join(', ')}`);
    }
  }
  await store.initMongoIfConfigured();
  if (process.env.NODE_ENV === 'production' && !store.isMongoActive()) {
    throw new Error('MongoDB is required in production but could not be connected.');
  }

  const app = express();
  const server = http.createServer(app);
  const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const isAllowedOrigin = (origin) =>
    !origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin);
  const io = new SocketIOServer(server, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      credentials: true,
    },
  });

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isAllowedOrigin(origin)) {
        res.status(403).json({ error: 'Origin is not allowed.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Periodically prune expired 5-minute seat locks and broadcast updates
  const pruneTimer = setInterval(() => {
    const expiredUpdates = store.pruneExpiredLocks();
    for (const update of expiredUpdates) {
      io.to(`show:${update.showId}`).emit('seats:updated', update);
    }
  }, 5000);
  pruneTimer.unref?.();

  // Socket.IO Real-Time Seat Synchronization
  io.on('connection', (socket) => {
    const sessionId = String(socket.handshake.auth?.sessionId || socket.id);
    const userId = String(socket.handshake.auth?.userId || sessionId);

    socket.on('join:show', (showId) => {
      if (!showId || typeof showId !== 'string') return;
      socket.join(`show:${showId}`);
      const show = store.getShowById(showId);
      if (show) {
        socket.emit('seats:sync', {
          showId: show.id,
          bookedSeats: show.bookedSeats,
          lockedSeats: show.lockedSeats,
        });
      }
    });

    socket.on('leave:show', (showId) => {
      if (!showId || typeof showId !== 'string') return;
      socket.leave(`show:${showId}`);
    });

    socket.on('seat:lock', (payload, ack) => {
      if (!payload?.showId || !payload?.seatId) {
        ack?.({ ok: false, error: 'Invalid seat lock payload.' });
        return;
      }
      const res = store.lockSeat(payload.showId, payload.seatId, userId, sessionId);
      if (res.ok && res.show) {
        io.to(`show:${payload.showId}`).emit('seats:updated', {
          showId: res.show.id,
          bookedSeats: res.show.bookedSeats,
          lockedSeats: res.show.lockedSeats,
        });
        ack?.({ ok: true, expiresAt: res.expiresAt });
      } else {
        ack?.({ ok: false, error: res.error || 'Unable to lock seat.' });
      }
    });

    socket.on('seat:unlock', (payload, ack) => {
      if (!payload?.showId || !payload?.seatId) {
        ack?.({ ok: false });
        return;
      }
      const res = store.unlockSeat(payload.showId, payload.seatId, userId, sessionId);
      if (res.ok && res.show) {
        io.to(`show:${payload.showId}`).emit('seats:updated', {
          showId: res.show.id,
          bookedSeats: res.show.bookedSeats,
          lockedSeats: res.show.lockedSeats,
        });
      }
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const updates = store.unlockSessionSeats(sessionId);
      for (const upd of updates) {
        io.to(`show:${upd.showId}`).emit('seats:updated', upd);
      }
    });
  });

  // Admin Guard Middleware (cryptographically verifies Firebase ID token)
  async function requireAdmin(req, res, next) {
    try {
      const verified = await verifyFirebaseIdToken(req.headers.authorization);
      if (!verified) {
        res.status(401).json({ error: 'Valid Firebase authentication token required.' });
        return;
      }
      if (!store.isAdminUser(verified.email, verified.uid)) {
        res.status(403).json({ error: 'Admin privileges required for this operation.' });
        return;
      }
      req.verifiedUser = verified;
      next();
    } catch {
      res.status(401).json({ error: 'Authentication verification failed.' });
    }
  }

  const asyncRoute = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
  const hasValidShowReferences = (body) => {
    const auditorium = store.getAuditoriumById(String(body.auditoriumId || ''));
    return (
      Boolean(store.getMovieById(String(body.movieId || ''))) &&
      store.getCinemas().some((cinema) => cinema.id === String(body.cinemaId || '')) &&
      auditorium?.cinemaId === String(body.cinemaId)
    );
  };

  // Health & Config
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mongoActive: store.isMongoActive(),
      settings: store.getSettings(),
      payments: getPaymentCapabilities(store.getSettings()),
    });
  });

  // Auth user sync (requires verified Firebase ID token)
  app.post('/api/users/sync', async (req, res) => {
    try {
      const verified = await verifyFirebaseIdToken(req.headers.authorization);
      if (!verified || !verified.email) {
        res.status(401).json({ error: 'Valid authentication token required.' });
        return;
      }
      const { displayName } = req.body || {};
      const user = await store.upsertUser({
        uid: verified.uid,
        email: verified.email,
        displayName: String(displayName || verified.name || ''),
      });
      res.json({ user });
    } catch {
      res.status(401).json({ error: 'Unable to verify user identity.' });
    }
  });

  // Public Catalog
  app.get('/api/movies', (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ movies: store.getMovies(status) });
  });

  app.get('/api/movies/:id', (req, res) => {
    const movie = store.getMovieById(req.params.id);
    if (!movie) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    const shows = store.getShows({ movieId: movie.id });
    const reviews = store.getReviews(movie.id);
    res.json({ movie, shows, reviews });
  });

  app.get('/api/cinemas', (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    res.json({
      cinemas: store.getCinemas(city),
      auditoriums: store.getAuditoriums(),
    });
  });

  app.get('/api/auditoriums/:id', (req, res) => {
    const aud = store.getAuditoriumById(req.params.id);
    if (!aud) {
      res.status(404).json({ error: 'Auditorium not found.' });
      return;
    }
    res.json({ auditorium: aud });
  });

  app.get('/api/shows', (req, res) => {
    const movieId = typeof req.query.movieId === 'string' ? req.query.movieId : undefined;
    const cinemaId = typeof req.query.cinemaId === 'string' ? req.query.cinemaId : undefined;
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    res.json({ shows: store.getShows({ movieId, cinemaId, date }) });
  });

  app.get('/api/shows/:id', (req, res) => {
    const show = store.getShowById(req.params.id);
    if (!show) {
      res.status(404).json({ error: 'Show not found.' });
      return;
    }
    const movie = store.getMovieById(show.movieId);
    const cinema = store.getCinemas().find((c) => c.id === show.cinemaId);
    const auditorium = store.getAuditoriumById(show.auditoriumId);
    res.json({ show, movie, cinema, auditorium });
  });

  app.get('/api/food-items', (_req, res) => {
    res.json({ foodItems: store.getFoodItems() });
  });

  app.post('/api/coupons/validate', (req, res) => {
    const { code, subtotalNpr } = req.body || {};
    if (!code || typeof code !== 'string') {
      res.status(400).json({ valid: false, discountNpr: 0, message: 'Enter a promo code.' });
      return;
    }
    res.json(store.validateCoupon(code, Number(subtotalNpr || 0)));
  });

  // REST fallbacks for seat lock/unlock
  app.post('/api/seats/lock', (req, res) => {
    const { showId, seatId, userId, sessionId } = req.body || {};
    const result = store.lockSeat(String(showId), String(seatId), String(userId || 'guest'), String(sessionId || 'rest'));
    if (result.ok && result.show) {
      io.to(`show:${showId}`).emit('seats:updated', {
        showId: result.show.id,
        bookedSeats: result.show.bookedSeats,
        lockedSeats: result.show.lockedSeats,
      });
      res.json({ ok: true, expiresAt: result.expiresAt });
    } else {
      res.status(409).json({ ok: false, error: result.error });
    }
  });

  app.post('/api/seats/unlock', (req, res) => {
    const { showId, seatId, userId, sessionId } = req.body || {};
    const result = store.unlockSeat(String(showId), String(seatId), String(userId || 'guest'), String(sessionId || 'rest'));
    if (result.ok && result.show) {
      io.to(`show:${showId}`).emit('seats:updated', {
        showId: result.show.id,
        bookedSeats: result.show.bookedSeats,
        lockedSeats: result.show.lockedSeats,
      });
    }
    res.json({ ok: true });
  });

  // Payment Initiation
  app.post('/api/payments/initiate', (req, res) => {
    const { showId, seatIds, foodCart, couponCode, method } = req.body || {};
    if (!showId || !Array.isArray(seatIds) || seatIds.length === 0) {
      res.status(400).json({ error: 'Show ID and at least one seat are required.' });
      return;
    }
    try {
      const totals = store.computeOrderTotals(
        String(showId),
        seatIds.map(String),
        Array.isArray(foodCart) ? foodCart : [],
        couponCode ? String(couponCode) : undefined
      );
      const capabilities = getPaymentCapabilities(store.getSettings());
      const selectedCap = capabilities[method];
      if (!selectedCap || !selectedCap.enabled) {
        res.status(400).json({ error: 'Selected payment method is not enabled.' });
        return;
      }

      const bookingRef = `REF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const sandboxToken =
        selectedCap.mode === 'sandbox'
          ? `SANDBOX-${String(method).toUpperCase()}-${bookingRef}`
          : undefined;

      res.json({
        bookingRef,
        amountNpr: totals.grandTotalNpr,
        totals,
        mode: selectedCap.mode,
        sandboxToken,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to initiate payment.' });
    }
  });

  // Booking Creation with Server-Side Payment Verification
  app.post('/api/bookings', async (req, res) => {
    const {
      sessionId,
      customerName,
      customerEmail,
      customerPhone,
      showId,
      seatIds,
      foodCart,
      couponCode,
      paymentMethod,
      bookingRef,
      providerToken,
      esewaData,
    } = req.body || {};

    if (!showId || !Array.isArray(seatIds) || seatIds.length === 0) {
      res.status(400).json({ error: 'Please select at least one seat.' });
      return;
    }
    if (!customerName || !customerEmail || !customerPhone) {
      res.status(400).json({ error: 'Customer name, email, and phone are required.' });
      return;
    }

    try {
      const totals = store.computeOrderTotals(
        String(showId),
        seatIds.map(String),
        Array.isArray(foodCart) ? foodCart : [],
        couponCode ? String(couponCode) : undefined
      );

      const verification = await verifyPaymentWithProvider({
        method: paymentMethod,
        amountNpr: totals.grandTotalNpr,
        bookingRef: String(bookingRef || `BK-${Date.now()}`),
        providerToken: providerToken ? String(providerToken) : undefined,
        esewaData: esewaData ? String(esewaData) : undefined,
        cashEnabled: store.getSettings().cashAtCounterEnabled,
        esewaEnabled: store.getSettings().esewaEnabled,
      });

      if (!verification.verified) {
        res.status(402).json({ error: verification.error || 'Payment verification failed.' });
        return;
      }

      const verified = await verifyFirebaseIdToken(req.headers.authorization).catch(() => null);
      const effectiveUserId = verified?.uid || `guest:${String(sessionId || 'web')}`;

      const booking = await store.createBooking({
        userId: effectiveUserId,
        sessionId: String(sessionId || 'web'),
        customerName: String(customerName).trim(),
        customerEmail: String(customerEmail).trim(),
        customerPhone: String(customerPhone).trim(),
        showId: String(showId),
        seatIds: seatIds.map(String),
        foodCart: Array.isArray(foodCart) ? foodCart : [],
        couponCode: couponCode ? String(couponCode).trim() : undefined,
        paymentMethod,
        paymentMode: verification.mode,
        paymentStatus: verification.status,
        transactionId: verification.transactionId,
      });

      const updatedShow = store.getShowById(String(showId));
      if (updatedShow) {
        io.to(`show:${updatedShow.id}`).emit('seats:updated', {
          showId: updatedShow.id,
          bookedSeats: updatedShow.bookedSeats,
          lockedSeats: updatedShow.lockedSeats,
        });
      }

      res.status(201).json({ booking });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Booking failed.' });
    }
  });

  app.get('/api/bookings/user/:uid', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization).catch(() => null);
    if (!verified || (verified.uid !== req.params.uid && !store.isAdminUser(verified.email, verified.uid))) {
      res.status(403).json({ error: 'Not authorized to view these bookings.' });
      return;
    }
    res.json({ bookings: store.getBookingsByUser(req.params.uid) });
  });

  app.get('/api/bookings/ref/:ref', (req, res) => {
    const booking = store.getBookingByCodeOrId(req.params.ref);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    res.json({ booking });
  });

  app.post('/api/bookings/:id/cancel', asyncRoute(async (req, res) => {
    const existing = store.getBookingByCodeOrId(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(req.headers.authorization).catch(() => null);
    const providedCode = String(req.body?.bookingCode || '').trim().toUpperCase();
    const isOwner = verified && verified.uid === existing.userId;
    const isAdmin = verified && store.isAdminUser(verified.email, verified.uid);
    const isGuestWithCode = existing.userId.startsWith('guest') && providedCode === existing.bookingCode;
    if (!isOwner && !isAdmin && !isGuestWithCode) {
      res.status(403).json({ error: 'Not authorized to cancel this reservation.' });
      return;
    }

    const result = await store.cancelOrRefundBooking(req.params.id, false);
    if (!result.ok) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (result.show) {
      io.to(`show:${result.show.id}`).emit('seats:updated', {
        showId: result.show.id,
        bookedSeats: result.show.bookedSeats,
        lockedSeats: result.show.lockedSeats,
      });
    }
    res.json({ booking: result.booking });
  }));

  // Reviews & Notifications
  app.post('/api/reviews', (req, res) => {
    const { movieId, userId, userName, rating, comment } = req.body || {};
    if (!movieId || !userId || !comment) {
      res.status(400).json({ error: 'Movie ID, user, and review comment are required.' });
      return;
    }
    const review = store.addReview({
      movieId: String(movieId),
      userId: String(userId),
      userName: String(userName || 'Movie Fan'),
      rating: Math.min(5, Math.max(1, Number(rating || 5))),
      comment: String(comment).slice(0, 1000),
    });
    res.status(201).json({ review });
  });

  app.get('/api/notifications/:uid', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization).catch(() => null);
    if (!verified || (verified.uid !== req.params.uid && !store.isAdminUser(verified.email, verified.uid))) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    res.json({ notifications: store.getNotifications(req.params.uid) });
  });

  app.post('/api/notifications/:id/read', async (req, res) => {
    const verified = await verifyFirebaseIdToken(req.headers.authorization).catch(() => null);
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    store.markNotificationRead(req.params.id);
    res.json({ ok: true });
  });

  // Admin API Routes
  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    res.json({
      stats: store.getAdminStats(),
      settings: store.getSettings(),
    });
  });

  app.post('/api/admin/movies', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.title) {
      res.status(400).json({ error: 'Movie title is required.' });
      return;
    }
    const movie = await store.addMovie({
      title: String(body.title),
      status: body.status === 'upcoming' ? 'upcoming' : 'now_showing',
      genre: Array.isArray(body.genre) ? body.genre : ['Drama'],
      language: String(body.language || 'Nepali'),
      durationMinutes: Number(body.durationMinutes || 145),
      rating: String(body.rating || 'U'),
      imdbScore: Number(body.imdbScore || 8.2),
      releaseDate: String(body.releaseDate || new Date().toISOString().slice(0, 10)),
      director: String(body.director || 'Unknown Director'),
      cast: Array.isArray(body.cast) ? body.cast : [],
      description: String(body.description || 'Cinematic presentation at Phidim Cinema Hall.'),
      posterUrl: String(body.posterUrl || ''),
      backdropUrl: String(body.backdropUrl || '/assets/images/hero_cinema_auditorium_1797525920700.jpg'),
      trailerUrl: String(body.trailerUrl || 'https://www.youtube.com/embed/ezVWwTbDyjE'),
      formats: Array.isArray(body.formats) ? body.formats : ['Dolby Atmos'],
      accentColor: String(body.accentColor || '#D97706'),
    });
    res.status(201).json({ movie });
  }));

  app.put('/api/admin/movies/:id', requireAdmin, asyncRoute(async (req, res) => {
    const updated = await store.updateMovie(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    res.json({ movie: updated });
  }));

  app.delete('/api/admin/movies/:id', requireAdmin, asyncRoute(async (req, res) => {
    const ok = await store.deleteMovie(req.params.id);
    if (!ok) {
      res.status(store.getMovieById(req.params.id) ? 409 : 404).json({
        error: store.getMovieById(req.params.id)
          ? "Delete this movie's showtimes before deleting the movie."
          : 'Movie not found.',
      });
      return;
    }
    res.json({ ok });
  }));

  app.post('/api/admin/cinemas', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.name || !body.city) {
      res.status(400).json({ error: 'Cinema name and city are required.' });
      return;
    }
    const cinema = await store.addCinema({
      name: String(body.name),
      city: String(body.city),
      address: String(body.address || `${body.city} Entertainment District`),
      facilities: Array.isArray(body.facilities) ? body.facilities : ['Dolby Atmos', '3D Projection'],
      rating: Number(body.rating || 4.8),
    });
    res.status(201).json({ cinema });
  }));

  app.put('/api/admin/cinemas/:id', requireAdmin, asyncRoute(async (req, res) => {
    const updated = await store.updateCinema(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Cinema not found.' });
      return;
    }
    res.json({ cinema: updated });
  }));

  app.delete('/api/admin/cinemas/:id', requireAdmin, asyncRoute(async (req, res) => {
    const ok = await store.deleteCinema(req.params.id);
    if (!ok) {
      const cinemaExists = store.getCinemas().some((cinema) => cinema.id === req.params.id);
      res.status(cinemaExists ? 409 : 404).json({
        error: cinemaExists
          ? "Delete this cinema's showtimes before deleting the cinema."
          : 'Cinema not found.',
      });
      return;
    }
    res.json({ ok });
  }));

  app.post('/api/admin/auditoriums', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.cinemaId || !body.name || !body.dimensions) {
      res.status(400).json({ error: 'cinemaId, name, and dimensions are required.' });
      return;
    }
    if (!store.getCinemas().some((cinema) => cinema.id === String(body.cinemaId))) {
      res.status(400).json({ error: 'Cinema not found.' });
      return;
    }
    const auditorium = await store.upsertAuditorium(body);
    res.status(201).json({ auditorium });
  }));

  app.put('/api/admin/auditoriums/:id', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (store.getAllBookings().some((booking) => booking.auditoriumId === req.params.id)) {
      res.status(409).json({ error: 'A hall with existing bookings cannot be reconfigured.' });
      return;
    }
    if (!store.getCinemas().some((cinema) => cinema.id === String(body.cinemaId || ''))) {
      res.status(400).json({ error: 'Cinema not found.' });
      return;
    }
    const auditorium = await store.upsertAuditorium({ ...body, id: req.params.id });
    res.json({ auditorium });
  }));

  app.delete('/api/admin/auditoriums/:id', requireAdmin, asyncRoute(async (req, res) => {
    const ok = await store.deleteAuditorium(req.params.id);
    if (!ok) {
      const auditoriumExists = Boolean(store.getAuditoriumById(req.params.id));
      res.status(auditoriumExists ? 409 : 404).json({
        error: auditoriumExists
          ? "Delete this hall's showtimes before deleting the hall."
          : '3D hall not found.',
      });
      return;
    }
    res.json({ ok });
  }));

  app.post('/api/admin/shows', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.movieId || !body.cinemaId || !body.auditoriumId || !body.date || !body.startTime) {
      res.status(400).json({ error: 'Movie, cinema, auditorium, date, and startTime are required.' });
      return;
    }
    if (!hasValidShowReferences(body)) {
      res.status(400).json({ error: 'The selected movie, cinema, and hall do not match.' });
      return;
    }
    const show = await store.addShow({
      movieId: String(body.movieId),
      cinemaId: String(body.cinemaId),
      auditoriumId: String(body.auditoriumId),
      date: String(body.date),
      startTime: String(body.startTime),
      endTime: String(body.endTime || '23:30'),
      format: String(body.format || 'Dolby Atmos'),
      language: String(body.language || 'Nepali'),
      basePriceNpr: Number(body.basePriceNpr || 450),
      bookingOpen: body.bookingOpen !== false,
    });
    res.status(201).json({ show });
  }));

  app.put('/api/admin/shows/:id', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.movieId || !body.cinemaId || !body.auditoriumId || !body.date || !body.startTime) {
      res.status(400).json({ error: 'Movie, cinema, auditorium, date, and startTime are required.' });
      return;
    }
    if (!hasValidShowReferences(body)) {
      res.status(400).json({ error: 'The selected movie, cinema, and hall do not match.' });
      return;
    }
    const updated = await store.updateShow(req.params.id, body);
    if (updated === null) {
      res.status(409).json({ error: 'A showtime with existing bookings cannot be edited.' });
      return;
    }
    if (!updated) {
      res.status(404).json({ error: 'Showtime not found.' });
      return;
    }
    res.json({ show: updated });
  }));

  app.delete('/api/admin/shows/:id', requireAdmin, asyncRoute(async (req, res) => {
    const ok = await store.deleteShow(req.params.id);
    if (!ok) {
      res.status(store.getShowById(req.params.id) ? 409 : 404).json({
        error: store.getShowById(req.params.id)
          ? 'Cancel or remove this show bookings before deleting the showtime.'
          : 'Showtime not found.',
      });
      return;
    }
    res.json({ ok });
  }));

  app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
    res.json({ bookings: store.getAllBookings() });
  });

  app.post('/api/admin/bookings', requireAdmin, asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (!body.customerName || !body.customerEmail || !body.customerPhone ||
        !body.showId || !Array.isArray(body.seatIds) || body.seatIds.length === 0) {
      res.status(400).json({ error: 'Customer details, showtime, and at least one seat are required.' });
      return;
    }
    if (!store.getSettings().cashAtCounterEnabled) {
      res.status(409).json({ error: 'Cash at the cinema counter is disabled.' });
      return;
    }
    const show = store.getShowById(String(body.showId));
    if (!show || !show.bookingOpen) {
      res.status(409).json({ error: 'This showtime is not open for booking.' });
      return;
    }
    try {
      const booking = await store.createBooking({
        userId: `admin-manual:${req.verifiedUser.uid}`,
        sessionId: `admin-manual:${req.verifiedUser.uid}`,
        customerName: String(body.customerName).trim(),
        customerEmail: String(body.customerEmail).trim(),
        customerPhone: String(body.customerPhone).trim(),
        showId: String(body.showId),
        seatIds: body.seatIds.map(String),
        foodCart: [],
        paymentMethod: 'cash',
        paymentMode: 'live',
        paymentStatus: 'pending_cash',
        transactionId: `CASH-ADMIN-${crypto.randomUUID()}`,
      });
      io.to(`show:${show.id}`).emit('seats:updated', {
        showId: show.id,
        bookedSeats: show.bookedSeats,
        lockedSeats: show.lockedSeats,
      });
      res.status(201).json({ booking });
    } catch (error) {
      res.status(409).json({
        error: error instanceof Error ? error.message : 'Unable to create manual booking.',
      });
    }
  }));

  app.put('/api/admin/bookings/:id', requireAdmin, asyncRoute(async (req, res) => {
    try {
      const booking = await store.updateBookingContact(req.params.id, req.body || {});
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      res.json({ booking });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to update booking details.',
      });
    }
  }));

  app.post('/api/admin/bookings/:id/refund', requireAdmin, asyncRoute(async (req, res) => {
    const booking = store.getAllBookings().find((item) => item.id === req.params.id);
    const isPendingCash = booking?.paymentMethod === 'cash' && booking.paymentStatus === 'pending_cash';
    const result = await store.cancelOrRefundBooking(req.params.id, !isPendingCash);
    if (!result.ok) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (result.show) {
      io.to(`show:${result.show.id}`).emit('seats:updated', {
        showId: result.show.id,
        bookedSeats: result.show.bookedSeats,
        lockedSeats: result.show.lockedSeats,
      });
    }
    res.json({ booking: result.booking });
  }));

  app.post('/api/admin/bookings/verify-qr', requireAdmin, asyncRoute(async (req, res) => {
    const { qrPayload } = req.body || {};
    if (!qrPayload) {
      res.status(400).json({ valid: false, message: 'QR payload is required.' });
      return;
    }
    res.json(await store.verifyAndCheckInQr(String(qrPayload)));
  }));

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ users: store.getUsers() });
  });

  app.put('/api/admin/users/:uid/role', requireAdmin, asyncRoute(async (req, res) => {
    const { role } = req.body || {};
    if (role !== 'user' && role !== 'admin') {
      res.status(400).json({ error: 'Role must be user or admin.' });
      return;
    }
    const user = await store.setUserRole(req.params.uid, role);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  }));

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      const settings = await store.updateSettings(req.body || {});
      res.json({ settings });
    } catch (error) {
      console.error('Unable to persist platform settings:', error);
      res.status(500).json({ error: 'Unable to save platform settings.' });
    }
  });

  app.use((error, _req, res, _next) => {
    console.error('Unhandled API request error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'The server could not complete this request.' });
  });

  return { app, server, io };
}

// Standalone launch when running `npm start` inside /backend
const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  createBackendApp()
    .then(({ app, server }) => {
      const frontendDist = path.resolve(__dirname, '../frontend/dist');
      if (process.env.NODE_ENV === 'production' && fs.existsSync(frontendDist)) {
        app.use(express.static(frontendDist));
        app.get('*', (_req, res) => {
          res.sendFile(path.join(frontendDist, 'index.html'));
        });
      } else {
        app.get('/', (_req, res) => {
          res.json({
            service: 'Phidim Cinema Hall Backend API',
            status: 'running',
            health: '/api/health',
          });
        });
      }

      const PORT = Number(process.env.PORT || 5000);
      server.listen(PORT, '0.0.0.0', () => {
        console.log(`Phidim Cinema Hall backend running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Fatal backend startup error:', err);
      process.exit(1);
    });
}
