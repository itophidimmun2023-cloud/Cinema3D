import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Popcorn,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { DigitalTicketCard } from '../components/booking/DigitalTicketCard.js';
import { FoodSelector } from '../components/booking/FoodSelector.js';
import { SeatMap2D } from '../components/booking/SeatMap2D.js';
import { useAuth } from '../context/AuthContext.js';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import { useSocketShow } from '../hooks/useSocketShow.js';
import { getTopRecommendedSeatIds } from '../utils/seatRecommendation.js';
import { apiUrl } from '../utils/api.js';

const LazyCinemaCanvas = lazy(() =>
  import('../components/cinema3d/CinemaCanvas.js').then((m) => ({
    default: m.CinemaCanvas,
  }))
);

export const BookingExperiencePage = ({ isHomePage = false }) => {
  const { showId: routeShowId } = useParams();
  const navigate = useNavigate();
  const { user, authReady, setAuthModalOpen } = useAuth();

  const [activeShowId, setActiveShowId] = useState(routeShowId);
  const [show, setShow] = useState(null);
  const [movie, setMovie] = useState(null);
  const [allMovies, setAllMovies] = useState([]);
  const [allShows, setAllShows] = useState([]);
  const [allCinemas, setAllCinemas] = useState([]);
  const [cinema, setCinema] = useState(null);
  const [auditorium, setAuditorium] = useState(null);
  const [foodItems, setFoodItems] = useState([]);
  const [settings, setSettings] = useState({
    seatLockTimeoutSeconds: 300,
    taxRatePercent: 13,
    convenienceFeePerTicketNpr: 35,
  });
  const [paymentCaps, setPaymentCaps] = useState(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('3d');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('cart');
  const [foodCart, setFoodCart] = useState({});
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState(null);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('esewa');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [countdownSec, setCountdownSec] = useState(0);
  const paymentReturnHandledRef = useRef(false);

  useEffect(() => {
    if (routeShowId) {
      setActiveShowId(routeShowId);
    }
  }, [routeShowId]);

  const {
    connected,
    sessionId,
    bookedSeats,
    myLockedSeats,
    otherLockedSeats,
    earliestExpiry,
    lockError,
    setLockError,
    toggleSeatLock,
    setInitialShowSeats,
  } = useSocketShow(activeShowId, user?.uid);

  useEffect(() => {
    if (user) {
      if (!customerName && user.displayName) setCustomerName(user.displayName);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(apiUrl('/api/movies')).then((r) => r.json()),
      fetch(apiUrl('/api/shows')).then((r) => r.json()),
      fetch(apiUrl('/api/cinemas')).then((r) => r.json()),
      fetch(apiUrl('/api/food-items')).then((r) => r.json()),
      fetch(apiUrl('/api/health')).then((r) => r.json()),
    ])
      .then(([moviesData, showsData, cinemasData, foodData, healthData]) => {
        if (cancelled) return;
        const moviesList = moviesData.movies || [];
        const showsList = showsData.shows || [];
        setAllMovies(moviesList);
        setAllShows(showsList);
        setAllCinemas(cinemasData.cinemas || []);
        setFoodItems(foodData.foodItems || []);
        if (healthData.settings) setSettings(healthData.settings);
        if (healthData.payments) {
          setPaymentCaps(healthData.payments);
          setPaymentMethod((current) => {
            if (healthData.payments[current]?.enabled) return current;
            return Object.entries(healthData.payments).find(([, capability]) => capability.enabled)?.[0]
              || 'esewa';
          });
        }

        if (!routeShowId && !activeShowId) {
          const featured = moviesList.find((m) => m.featured && m.status === 'now_showing') || moviesList[0];
          const defaultShow =
            showsList.find((s) => s.movieId === featured?.id && s.bookingOpen) || showsList[0];
          if (defaultShow) {
            setActiveShowId(defaultShow.id);
          } else {
            setLoading(false);
          }
        }
      })
      .catch((err) => {
        console.error('Failed loading hall catalog:', err);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeShowId]);

  useEffect(() => {
    if (!activeShowId) return;
    let cancelled = false;
    setLoading(true);
    fetch(apiUrl(`/api/shows/${encodeURIComponent(activeShowId)}`))
      .then((r) => r.json())
      .then((showData) => {
        if (cancelled) return;
        if (showData.show) {
          setShow(showData.show);
          setMovie(showData.movie);
          setCinema(showData.cinema);
          setAuditorium(showData.auditorium);
          setInitialShowSeats(showData.show.bookedSeats || [], showData.show.lockedSeats || []);
        }
      })
      .catch((err) => {
        console.error('Failed loading showtime:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeShowId]);

  useEffect(() => {
    if (!earliestExpiry) {
      setCountdownSec(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.floor((earliestExpiry - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [earliestExpiry]);

  const mySelectedSeatIds = useMemo(
    () => myLockedSeats.map((l) => l.seatId),
    [myLockedSeats]
  );

  const otherReservedSeatIds = useMemo(
    () => otherLockedSeats.map((l) => l.seatId),
    [otherLockedSeats]
  );

  const selectedSeatObjects = useMemo(() => {
    if (!auditorium) return [];
    const set = new Set(mySelectedSeatIds);
    return auditorium.seats.filter((s) => set.has(s.id));
  }, [auditorium, mySelectedSeatIds]);

  const ticketSubtotalNpr = useMemo(
    () => selectedSeatObjects.reduce((sum, s) => sum + s.priceNpr, 0),
    [selectedSeatObjects]
  );

  const foodSubtotalNpr = useMemo(() => {
    return Object.entries(foodCart).reduce((sum, [id, qty]) => {
      const item = foodItems.find((f) => f.id === id);
      return sum + (item ? item.priceNpr * qty : 0);
    }, 0);
  }, [foodCart, foodItems]);

  const discountNpr = appliedCoupon?.discountNpr || 0;
  const convenienceFeeNpr = selectedSeatObjects.length * settings.convenienceFeePerTicketNpr;
  const taxableBase = Math.max(0, ticketSubtotalNpr + foodSubtotalNpr - discountNpr);
  const vatNpr = Math.round((taxableBase * settings.taxRatePercent) / 100);
  const taxesAndFeesNpr = vatNpr + convenienceFeeNpr;
  const grandTotalNpr = taxableBase + taxesAndFeesNpr;

  const handleSwitchShow = (nextShowId) => {
    if (nextShowId === activeShowId) return;
    setConfirmedBooking(null);
    setAppliedCoupon(null);
    setActiveShowId(nextShowId);
    if (!isHomePage) {
      navigate(`/book/${encodeURIComponent(nextShowId)}`);
    }
  };

  const handleAddSeatToCart = async (seat) => {
    if (!mySelectedSeatIds.includes(seat.id)) {
      await toggleSeatLock(seat.id);
    }
  };

  const handleRemoveSeatFromCart = async (seat) => {
    if (mySelectedSeatIds.includes(seat.id)) {
      await toggleSeatLock(seat.id);
    }
  };

  const handleToggleSeat2D = async (seat) => {
    await toggleSeatLock(seat.id);
  };

  const handlePickBestSeat2D = async () => {
    if (!auditorium) return;
    const unavailable = new Set([
      ...bookedSeats,
      ...otherReservedSeatIds,
      ...mySelectedSeatIds,
    ]);
    const recIds = getTopRecommendedSeatIds(auditorium.seats, auditorium.dimensions, unavailable, 1);
    const firstRecId = Array.from(recIds)[0];
    if (firstRecId) {
      await toggleSeatLock(firstRecId);
    } else {
      setLockError('All top-rated seats are currently occupied.');
    }
  };

  const handleApplyCoupon = async () => {
    setCouponError(null);
    if (!couponInput.trim()) return;
    const resp = await fetch(apiUrl('/api/coupons/validate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: couponInput.trim(),
        subtotalNpr: ticketSubtotalNpr + foodSubtotalNpr,
      }),
    });
    const data = await resp.json();
    if (data.valid) {
      setAppliedCoupon({
        code: data.coupon.code,
        discountNpr: data.discountNpr,
        message: data.message,
      });
    } else {
      setAppliedCoupon(null);
      setCouponError(data.message || 'Invalid coupon.');
    }
  };

  const handleBookingCreated = async (booking) => {
    setConfirmedBooking(booking);
    setCheckoutOpen(false);

    try {
      const key = 'cineverse_recent_bookings';
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([booking.bookingCode, ...existing].slice(0, 20)));
    } catch {
      // ignore storage errors
    }

    if (user && user.emailVerified) {
      try {
        await setDoc(doc(db, 'bookings', booking.id), {
          id: booking.id,
          bookingCode: booking.bookingCode,
          qrPayload: booking.qrPayload,
          userId: user.uid,
          movieTitle: booking.movieTitle,
          cinemaName: booking.cinemaName,
          auditoriumName: booking.auditoriumName,
          date: booking.date,
          startTime: booking.startTime,
          seatLabels: booking.seats.map((s) => s.seatId),
          grandTotalNpr: booking.grandTotalNpr,
          paymentMethod: booking.paymentMethod,
          status: booking.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `bookings/${booking.id}`);
      }
    }
  };

  useEffect(() => {
    if (!authReady) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('paymentReturn') !== '1' || paymentReturnHandledRef.current) return;
    paymentReturnHandledRef.current = true;

    const clearPaymentReturn = () => navigate(url.pathname, { replace: true });
    const pendingCheckout = (() => {
      try {
        return JSON.parse(sessionStorage.getItem('cineverse_pending_checkout') || 'null');
      } catch {
        return null;
      }
    })();
    if (!pendingCheckout) {
      setCheckoutError('Could not restore the pending checkout. Please select your seats again.');
      setCheckoutOpen(true);
      clearPaymentReturn();
      return;
    }

    const khaltiPidx = url.searchParams.get('pidx');
    const esewaData = url.searchParams.get('data')?.replace(/ /g, '+');
    if (pendingCheckout.paymentMethod === 'khalti') {
      const status = url.searchParams.get('status');
      if (!khaltiPidx || (status && status.toLowerCase() !== 'completed')) {
        sessionStorage.removeItem('cineverse_pending_checkout');
        setCheckoutError('Khalti payment was not completed. Your booking was not confirmed.');
        setCheckoutOpen(true);
        clearPaymentReturn();
        return;
      }
    } else if (!esewaData) {
      sessionStorage.removeItem('cineverse_pending_checkout');
      setCheckoutError('eSewa did not return a payment confirmation. Your booking was not confirmed.');
      setCheckoutOpen(true);
      clearPaymentReturn();
      return;
    }

    let cancelled = false;
    setSubmitting(true);
    (async () => {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
        const response = await fetch(apiUrl('/api/bookings'), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ...pendingCheckout,
            khaltiPidx: khaltiPidx || undefined,
            esewaData: esewaData || undefined,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Payment verification failed.');
        sessionStorage.removeItem('cineverse_pending_checkout');
        clearPaymentReturn();
        await handleBookingCreated(result.booking);
      } catch (error) {
        sessionStorage.removeItem('cineverse_pending_checkout');
        setCheckoutError(error instanceof Error ? error.message : 'Payment verification failed.');
        setCheckoutOpen(true);
        clearPaymentReturn();
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, navigate]);

  const handleCompleteBooking = async (e) => {
    e.preventDefault();
    if (!show || selectedSeatObjects.length === 0) return;
    setCheckoutError(null);
    setSubmitting(true);

    try {
      const foodCartArr = Object.entries(foodCart).map(([foodItemId, quantity]) => ({
        foodItemId,
        quantity,
      }));

      const initResp = await fetch(apiUrl('/api/payments/initiate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          showId: show.id,
          seatIds: mySelectedSeatIds,
          foodCart: foodCartArr,
          couponCode: appliedCoupon?.code,
          method: paymentMethod,
          customerName,
          customerEmail,
          customerPhone,
          returnUrl: `${window.location.origin}${window.location.pathname}?paymentReturn=1`,
        }),
      });
      const initData = await initResp.json();
      if (!initResp.ok) {
        throw new Error(initData.error || 'Could not initiate payment.');
      }

      const pendingCheckout = {
        sessionId,
        customerName,
        customerEmail,
        customerPhone,
        showId: show.id,
        seatIds: mySelectedSeatIds,
        foodCart: foodCartArr,
        couponCode: appliedCoupon?.code,
        paymentMethod,
        bookingRef: initData.bookingRef,
      };
      if (initData.mode === 'live' || initData.mode === 'test') {
        sessionStorage.setItem('cineverse_pending_checkout', JSON.stringify(pendingCheckout));
        if (paymentMethod === 'khalti' && initData.paymentUrl) {
          window.location.assign(initData.paymentUrl);
          return;
        }
        if (paymentMethod === 'esewa' && initData.paymentUrl && initData.paymentFields) {
          const form = document.createElement('form');
          form.method = 'POST';
          form.action = initData.paymentUrl;
          Object.entries(initData.paymentFields).forEach(([name, value]) => {
            const input = document.createElement('input');
            input.type = 'hidden';
            input.name = name;
            input.value = String(value);
            form.appendChild(input);
          });
          document.body.appendChild(form);
          form.submit();
          return;
        }
        throw new Error(`Unable to redirect to ${paymentMethod} checkout.`);
      }

      const headers = { 'Content-Type': 'application/json' };
      if (user) {
        headers.Authorization = `Bearer ${await user.getIdToken()}`;
      }
      const bookResp = await fetch(apiUrl('/api/bookings'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...pendingCheckout,
          userId: user?.uid || sessionId,
          providerToken: initData.sandboxToken,
        }),
      });
      const bookData = await bookResp.json();
      if (!bookResp.ok) {
        throw new Error(bookData.error || 'Booking confirmation failed.');
      }

      await handleBookingCreated(bookData.booking);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout error.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && (!show || !movie || !cinema || !auditorium)) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#07080d] text-sm text-slate-300">
        Entering Phidim Cinema Hall...
      </div>
    );
  }

  if (!show || !movie || !cinema || !auditorium) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Showtime Not Found</h1>
        <Link to="/movies" className="mt-4 inline-block text-sm text-[#2ee57b] hover:underline">
          Browse Movies
        </Link>
      </div>
    );
  }

  const mm = String(Math.floor(countdownSec / 60)).padStart(2, '0');
  const ss = String(countdownSec % 60).padStart(2, '0');
  const countdownLabel = countdownSec > 0 ? `${mm}:${ss}` : null;

  if (confirmedBooking) {
    return (
      <div className="min-h-screen bg-[#07080d] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setConfirmedBooking(null);
                setDrawerTab('cart');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> Return to 3D Cinema Hall
            </button>
            <Link to="/my-tickets" className="text-xs font-medium text-[#2ee57b] hover:underline">
              Open My Tickets
            </Link>
          </div>

          <div
            className={`flex items-center gap-3 rounded-xl border p-4 text-sm ${
              confirmedBooking.paymentStatus === 'pending_cash'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {confirmedBooking.paymentStatus === 'pending_cash' ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            )}
            <div>
              {confirmedBooking.paymentStatus === 'pending_cash' ? (
                <>
                  <strong>Reservation saved — payment due at the counter.</strong> Pay at the cinema
                  before entry; your QR ticket becomes valid after staff confirms payment.{' '}
                  <Link to="/my-tickets" className="underline">View reservation</Link>.
                </>
              ) : (
                <>
                  <strong>Booking Confirmed!</strong> Your QR ticket pass is ready below and saved to{' '}
                  <Link to="/my-tickets" className="underline">
                    My Tickets
                  </Link>
                  .
                </>
              )}
            </div>
          </div>
          <DigitalTicketCard booking={confirmedBooking} />
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-[#07080d]">
      {lockError && (
        <div className="fixed top-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-amber-400/50 bg-black/80 px-4 py-2.5 text-xs text-amber-200 shadow-xl backdrop-blur-md">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{lockError}</span>
          <button type="button" onClick={() => setLockError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {viewMode === '3d' ? (
        <Suspense
          fallback={
            <div className="flex h-screen w-screen items-center justify-center bg-[#07080d] text-sm text-slate-300">
              Loading Phidim Cinema Hall...
            </div>
          }
        >
          <LazyCinemaCanvas
            isHomePage={isHomePage}
            auditorium={auditorium}
            movie={movie}
            show={show}
            allMovies={allMovies.length > 0 ? allMovies : [movie]}
            allShows={allShows.length > 0 ? allShows : [show]}
            allCinemas={allCinemas.length > 0 ? allCinemas : [cinema]}
            cinemaName={cinema.name}
            showDate={show.date}
            showTime={show.startTime}
            format={show.format}
            bookedSeats={bookedSeats}
            mySelectedSeats={mySelectedSeatIds}
            otherReservedSeats={otherReservedSeatIds}
            countdownLabel={countdownLabel}
            onSwitchShow={handleSwitchShow}
            onAddSeatToCart={handleAddSeatToCart}
            onRemoveSeatFromCart={handleRemoveSeatFromCart}
            onOpenCheckout={() => {
              setDrawerTab('cart');
              setCheckoutOpen(true);
            }}
            onBack={() => navigate(`/movies/${movie.slug}`)}
            onFallbackTo2D={() => setViewMode('2d')}
          />
        </Suspense>
      ) : (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <Eye className="h-4 w-4" /> Back to Full-Screen 3D Hall
              </button>
              <div>
                <h1 className="font-display text-lg font-bold text-white">{movie.title}</h1>
                <div className="text-xs text-slate-400">
                  {cinema.name} · {auditorium.name} · {show.date} {show.startTime}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePickBestSeat2D}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15"
              >
                <Sparkles className="h-3.5 w-3.5" /> Pick Best Seat
              </button>
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="rounded-lg bg-[#2ee57b] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#46ee8c]"
              >
                Your Tickets ({mySelectedSeatIds.length})
              </button>
            </div>
          </div>

          <SeatMap2D
            auditorium={auditorium}
            bookedSeats={bookedSeats}
            mySelectedSeats={mySelectedSeatIds}
            otherReservedSeats={otherReservedSeatIds}
            onToggleSeat={handleToggleSeat2D}
          />
        </div>
      )}

      {/* HIGH-TRANSPARENCY FLOATING CART, SNACKS & CHECKOUT POPUP */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-end bg-black/40 p-3 backdrop-blur-[2px] sm:p-6">
          <div className="flex max-h-[calc(100vh-24px)] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-white/35 bg-black/58 text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/15 px-5 py-4">
              <div>
                <div className="text-[11px] font-medium tracking-wider text-white/65 uppercase">
                  {movie.title} · {show.date} {show.startTime}
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  Your Tickets & Checkout
                </h2>
              </div>

              <div className="flex items-center gap-3">
                {countdownLabel && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#2ee57b]/40 bg-[#2ee57b]/15 px-2.5 py-1 font-mono-num text-[11px] font-semibold text-[#2ee57b]">
                    <Clock className="h-3 w-3" /> {countdownLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(false)}
                  className="rounded border border-white/25 p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
                  aria-label="Close checkout popup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex border-b border-white/15 px-5 pt-2">
              {[
                { id: 'cart', label: `1. Seats (${selectedSeatObjects.length})` },
                { id: 'food', label: '2. Snacks & Drinks' },
                { id: 'payment', label: '3. Checkout & Pay' },
              ].map((t) => {
                const disabled = t.id !== 'cart' && selectedSeatObjects.length === 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setDrawerTab(t.id)}
                    className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
                      drawerTab === t.id
                        ? 'border-[#2ee57b] text-[#2ee57b]'
                        : 'border-transparent text-white/65 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {drawerTab === 'cart' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-white/75">
                    <span>
                      {cinema.name} · {auditorium.name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wifi className={`h-3.5 w-3.5 ${connected ? 'text-[#2ee57b]' : 'text-white/40'}`} />
                      {connected ? 'Live Sync' : 'Connecting'}
                    </span>
                  </div>

                  {selectedSeatObjects.length === 0 ? (
                    <div className="rounded border border-white/20 bg-white/5 p-6 text-center">
                      <p className="text-sm font-medium text-white">Your ticket cart is empty</p>
                      <p className="mt-1 text-xs text-white/65">
                        Click any seat in the 3D movie hall to preview the screen & trailer and tap Add to Cart.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCheckoutOpen(false)}
                        className="mt-4 rounded bg-[#2ee57b] px-4 py-2 text-xs font-bold text-slate-950"
                      >
                        Explore 3D Hall Seats
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        {selectedSeatObjects.map((seat) => (
                          <div
                            key={seat.id}
                            className="flex items-center justify-between rounded border border-white/20 bg-white/5 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <div className="font-display text-sm font-bold text-white">
                                SEAT {seat.id}
                              </div>
                              <div className="text-[11px] text-white/70">
                                Row {seat.rowLabel} · {seat.category}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono-num text-sm font-semibold text-white">
                                NPR {seat.priceNpr}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSeatFromCart(seat)}
                                className="rounded p-1 text-white/60 hover:bg-red-500/20 hover:text-red-300"
                                aria-label={`Remove seat ${seat.id}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Promo code (e.g. PHIDIM15)"
                          className="min-w-0 flex-1 rounded border border-white/25 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#2ee57b] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="rounded border border-white/35 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          Apply
                        </button>
                      </div>
                      {appliedCoupon && (
                        <div className="text-xs text-[#2ee57b]">
                          {appliedCoupon.message} (−NPR {appliedCoupon.discountNpr})
                        </div>
                      )}
                      {couponError && <div className="text-xs text-red-300">{couponError}</div>}
                    </>
                  )}
                </div>
              )}

              {drawerTab === 'food' && (
                <FoodSelector foodItems={foodItems} cart={foodCart} onChangeCart={setFoodCart} />
              )}

              {drawerTab === 'payment' && (
                <form id="overlay-checkout-form" onSubmit={handleCompleteBooking} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/85">Guest Information</span>
                    {!user && (
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="text-xs font-medium text-[#2ee57b] hover:underline"
                      >
                        Sign in for faster checkout
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Full Name"
                      className="rounded border border-white/25 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#2ee57b] focus:outline-none"
                    />
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="Email Address"
                      className="rounded border border-white/25 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#2ee57b] focus:outline-none"
                    />
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+977 98XXXXXXXX"
                      className="rounded border border-white/25 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#2ee57b] focus:outline-none"
                    />
                  </div>

                  <div className="border-t border-white/15 pt-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <CreditCard className="h-3.5 w-3.5 text-[#2ee57b]" /> Payment Method
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-white/70">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#2ee57b]" /> Server-Verified
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {['esewa', 'khalti', 'cash'].map((method) => {
                        const cap = paymentCaps?.[method];
                        if (!cap?.enabled) return null;
                        const label =
                          cap.label ||
                          (method === 'esewa' ? 'eSewa' : method === 'khalti' ? 'Khalti' : 'Cash at counter');
                        const isSandbox = cap.mode === 'sandbox';
                        const isTestGateway = cap.mode === 'test';
                        return (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPaymentMethod(method)}
                            className={`flex flex-col items-start rounded border p-3 text-left transition-colors ${
                              paymentMethod === method
                                ? 'border-[#2ee57b] bg-[#2ee57b]/15'
                                : 'border-white/20 bg-white/5 hover:border-white/40'
                            }`}
                          >
                            <span className="text-xs font-semibold text-white">{label}</span>
                            <span className="mt-0.5 text-[10px] text-white/65">
                              {isTestGateway
                                ? 'eSewa Test Gateway'
                                : isSandbox
                                  ? 'Sandbox Demo Mode'
                                  : cap.mode === 'counter'
                                    ? 'Pay at cinema'
                                  : cap?.region || 'Live'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {paymentCaps &&
                      !['esewa', 'khalti', 'cash'].some((method) => paymentCaps[method]?.enabled) && (
                        <div className="mt-2.5 rounded border border-red-400/35 bg-red-500/15 p-2.5 text-[11px] text-red-200">
                          eSewa and Khalti are currently unavailable. Please contact the cinema.
                        </div>
                      )}

                    {paymentCaps?.[paymentMethod]?.mode === 'sandbox' && (
                      <div className="mt-2.5 rounded border border-amber-400/35 bg-amber-500/15 p-2.5 text-[11px] text-amber-200">
                        Sandbox / Demo Payment Mode: no real funds are charged until merchant keys are configured.
                      </div>
                    )}
                    {paymentCaps?.[paymentMethod]?.mode === 'test' && (
                      <div className="mt-2.5 rounded border border-amber-400/35 bg-amber-500/15 p-2.5 text-[11px] text-amber-200">
                        eSewa test gateway: use test credentials only. This will not charge real funds.
                      </div>
                    )}
                    {paymentCaps?.[paymentMethod]?.mode === 'counter' && (
                      <div className="mt-2.5 rounded border border-amber-400/35 bg-amber-500/15 p-2.5 text-[11px] text-amber-200">
                        Reserve your seats now and pay cash at the cinema counter before the show. Your QR ticket remains pending until staff confirms payment.
                      </div>
                    )}
                  </div>

                  {checkoutError && (
                    <div className="rounded border border-red-400/40 bg-red-500/15 p-2.5 text-xs text-red-200">
                      {checkoutError}
                    </div>
                  )}
                </form>
              )}
            </div>

            {selectedSeatObjects.length > 0 && (
              <div className="border-t border-white/15 bg-black/45 px-5 py-4">
                <div className="mb-3 space-y-1 text-xs">
                  <div className="flex justify-between text-white/70">
                    <span>Tickets ({selectedSeatObjects.length}) + Snacks</span>
                    <span className="font-mono-num text-white">
                      NPR {ticketSubtotalNpr + foodSubtotalNpr}
                    </span>
                  </div>
                  {discountNpr > 0 && (
                    <div className="flex justify-between text-[#2ee57b]">
                      <span>Promo Discount</span>
                      <span className="font-mono-num">−NPR {discountNpr}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-white/70">
                    <span>VAT ({settings.taxRatePercent}%) & Fees</span>
                    <span className="font-mono-num">NPR {taxesAndFeesNpr}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/15 pt-2 text-sm font-bold text-white">
                    <span>Grand Total</span>
                    <span className="font-mono-num text-[#2ee57b]">NPR {grandTotalNpr}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {drawerTab === 'cart' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('food')}
                        className="inline-flex items-center gap-1.5 rounded border border-white/40 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
                      >
                        <Popcorn className="h-3.5 w-3.5" /> Add Snacks
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('payment')}
                        className="flex-1 rounded bg-[#2ee57b] py-2.5 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-[#46ee8c]"
                      >
                        Proceed to Checkout
                      </button>
                    </>
                  )}
                  {drawerTab === 'food' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('cart')}
                        className="rounded border border-white/40 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('payment')}
                        className="flex-1 rounded bg-[#2ee57b] py-2.5 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-[#46ee8c]"
                      >
                        Continue to Pay · NPR {grandTotalNpr}
                      </button>
                    </>
                  )}
                  {drawerTab === 'payment' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('food')}
                        className="rounded border border-white/40 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        form="overlay-checkout-form"
                        disabled={
                          submitting ||
                          !paymentCaps ||
                          !Object.values(paymentCaps).some((capability) => capability.enabled)
                        }
                        className="flex-1 rounded bg-[#2ee57b] py-2.5 text-xs font-bold tracking-wider text-slate-950 uppercase hover:bg-[#46ee8c] disabled:opacity-50"
                      >
                        {submitting
                          ? 'Confirming...'
                          : paymentMethod === 'cash'
                            ? `Reserve & Pay at Counter · NPR ${grandTotalNpr}`
                            : `Confirm & Pay NPR ${grandTotalNpr}`}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
