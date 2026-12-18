import crypto from 'crypto';
import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { verifyFirebaseIdToken } from './server/firebaseAuth.ts';
import { getPaymentCapabilities, verifyPaymentWithProvider } from './server/payments.ts';
import { store } from './server/store.ts';
import { PaymentMethod } from './shared/types.ts';

async function bootstrap() {
  await store.initMongoIfConfigured();

  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Periodically prune expired 5-minute seat locks and broadcast updates
  setInterval(() => {
    const expiredUpdates = store.pruneExpiredLocks();
    for (const update of expiredUpdates) {
      io.to(`show:${update.showId}`).emit('seats:updated', update);
    }
  }, 5000);

  // Socket.IO Real-Time Seat Synchronization
  io.on('connection', (socket) => {
    const sessionId = String(socket.handshake.auth?.sessionId || socket.id);
    const userId = String(socket.handshake.auth?.userId || sessionId);

    socket.on('join:show', (showId: string) => {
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

    socket.on('leave:show', (showId: string) => {
      if (!showId || typeof showId !== 'string') return;
      socket.leave(`show:${showId}`);
    });

    socket.on('seat:lock', (payload: { showId: string; seatId: string }, ack?: (res: unknown) => void) => {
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

    socket.on('seat:unlock', (payload: { showId: string; seatId: string }, ack?: (res: unknown) => void) => {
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
  async function requireAdmin(req: Request, res: Response, next: NextFunction) {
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
      (req as Request & { verifiedUser?: typeof verified }).verifiedUser = verified;
      next();
    } catch {
      res.status(401).json({ error: 'Authentication verification failed.' });
    }
  }

  // Health & Config
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mongoActive: store.isMongoActive(),
      settings: store.getSettings(),
      payments: getPaymentCapabilities(store.getSettings().cashAtCounterEnabled),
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
      const user = store.upsertUser({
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

  // Payment Initiation (returns gateway capabilities & sandbox or live checkout session)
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
      const capabilities = getPaymentCapabilities(store.getSettings().cashAtCounterEnabled);
      const selectedCap = capabilities[method as PaymentMethod];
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
      userId,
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
        method: paymentMethod as PaymentMethod,
        amountNpr: totals.grandTotalNpr,
        bookingRef: String(bookingRef || `BK-${Date.now()}`),
        providerToken: providerToken ? String(providerToken) : undefined,
        esewaData: esewaData ? String(esewaData) : undefined,
        cashEnabled: store.getSettings().cashAtCounterEnabled,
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
        paymentMethod: paymentMethod as PaymentMethod,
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

  app.post('/api/bookings/:id/cancel', async (req, res) => {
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

    const result = store.cancelOrRefundBooking(req.params.id, false);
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
  });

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

  app.post('/api/admin/movies', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.title) {
      res.status(400).json({ error: 'Movie title is required.' });
      return;
    }
    const movie = store.addMovie({
      title: String(body.title),
      status: body.status === 'upcoming' ? 'upcoming' : 'now_showing',
      genre: Array.isArray(body.genre) ? body.genre : ['Sci-Fi'],
      language: String(body.language || 'English'),
      durationMinutes: Number(body.durationMinutes || 150),
      rating: String(body.rating || 'PG-13'),
      imdbScore: Number(body.imdbScore || 8.0),
      releaseDate: String(body.releaseDate || new Date().toISOString().slice(0, 10)),
      director: String(body.director || 'Unknown Director'),
      cast: Array.isArray(body.cast) ? body.cast : [],
      description: String(body.description || 'Cinematic presentation in Cineverse 3D.'),
      posterUrl: String(body.posterUrl || ''),
      backdropUrl: String(body.backdropUrl || '/src/assets/images/hero_cinema_auditorium_1797525920700.jpg'),
      trailerUrl: String(body.trailerUrl || 'https://www.youtube.com/embed/d9MyW72ELq0'),
      formats: Array.isArray(body.formats) ? body.formats : ['IMAX 3D'],
      accentColor: String(body.accentColor || '#7C3AED'),
    });
    res.status(201).json({ movie });
  });

  app.put('/api/admin/movies/:id', requireAdmin, (req, res) => {
    const updated = store.updateMovie(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }
    res.json({ movie: updated });
  });

  app.delete('/api/admin/movies/:id', requireAdmin, (req, res) => {
    const ok = store.deleteMovie(req.params.id);
    res.json({ ok });
  });

  app.post('/api/admin/cinemas', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.name || !body.city) {
      res.status(400).json({ error: 'Cinema name and city are required.' });
      return;
    }
    const cinema = store.addCinema({
      name: String(body.name),
      city: String(body.city),
      address: String(body.address || `${body.city} Entertainment District`),
      facilities: Array.isArray(body.facilities) ? body.facilities : ['Dolby Atmos', '3D Projection'],
      rating: Number(body.rating || 4.8),
    });
    res.status(201).json({ cinema });
  });

  app.put('/api/admin/cinemas/:id', requireAdmin, (req, res) => {
    const updated = store.updateCinema(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Cinema not found.' });
      return;
    }
    res.json({ cinema: updated });
  });

  app.delete('/api/admin/cinemas/:id', requireAdmin, (req, res) => {
    res.json({ ok: store.deleteCinema(req.params.id) });
  });

  app.post('/api/admin/auditoriums', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.cinemaId || !body.name || !body.dimensions) {
      res.status(400).json({ error: 'cinemaId, name, and dimensions are required.' });
      return;
    }
    const auditorium = store.upsertAuditorium(body);
    res.status(201).json({ auditorium });
  });

  app.put('/api/admin/auditoriums/:id', requireAdmin, (req, res) => {
    const body = req.body || {};
    const auditorium = store.upsertAuditorium({ ...body, id: req.params.id });
    res.json({ auditorium });
  });

  app.post('/api/admin/shows', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.movieId || !body.cinemaId || !body.auditoriumId || !body.date || !body.startTime) {
      res.status(400).json({ error: 'Movie, cinema, auditorium, date, and startTime are required.' });
      return;
    }
    const show = store.addShow({
      movieId: String(body.movieId),
      cinemaId: String(body.cinemaId),
      auditoriumId: String(body.auditoriumId),
      date: String(body.date),
      startTime: String(body.startTime),
      endTime: String(body.endTime || '23:30'),
      format: String(body.format || 'IMAX 3D'),
      language: String(body.language || 'English'),
      basePriceNpr: Number(body.basePriceNpr || 450),
      bookingOpen: body.bookingOpen !== false,
    });
    res.status(201).json({ show });
  });

  app.delete('/api/admin/shows/:id', requireAdmin, (req, res) => {
    res.json({ ok: store.deleteShow(req.params.id) });
  });

  app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
    res.json({ bookings: store.getAllBookings() });
  });

  app.post('/api/admin/bookings/:id/refund', requireAdmin, (req, res) => {
    const result = store.cancelOrRefundBooking(req.params.id, true);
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
  });

  app.post('/api/admin/bookings/verify-qr', requireAdmin, (req, res) => {
    const { qrPayload } = req.body || {};
    if (!qrPayload) {
      res.status(400).json({ valid: false, message: 'QR payload is required.' });
      return;
    }
    res.json(store.verifyAndCheckInQr(String(qrPayload)));
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ users: store.getUsers() });
  });

  app.put('/api/admin/users/:uid/role', requireAdmin, (req, res) => {
    const { role } = req.body || {};
    if (role !== 'user' && role !== 'admin') {
      res.status(400).json({ error: 'Role must be user or admin.' });
      return;
    }
    const user = store.setUserRole(req.params.uid, role);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const settings = store.updateSettings(req.body || {});
    res.json({ settings });
  });

  // Vite / Static Frontend Serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cineverse 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
