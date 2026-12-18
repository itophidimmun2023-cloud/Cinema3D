import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  Film,
  QrCode,
  Pencil,
  Settings,
  ShieldAlert,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { apiUrl } from '../utils/api.js';

export const AdminDashboardPage = () => {
  const { user, isAdmin, authReady, setAuthModalOpen } = useAuth();
  const [tab, setTab] = useState('overview');

  const [stats, setStats] = useState(null);
  const [movies, setMovies] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [auditoriums, setAuditoriums] = useState([]);
  const [shows, setShows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserDisplayName, setNewUserDisplayName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('user');
  const [editingUser, setEditingUser] = useState(null);
  const [settings, setSettings] = useState({
    seatLockTimeoutSeconds: 300,
    taxRatePercent: 13,
    convenienceFeePerTicketNpr: 35,
    cashAtCounterEnabled: true,
  });

  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieDirector, setNewMovieDirector] = useState('');
  const [newMovieGenre, setNewMovieGenre] = useState('Sci-Fi');
  const [newMovieDuration, setNewMovieDuration] = useState(145);
  const [newMovieTrailer, setNewMovieTrailer] = useState('https://www.youtube.com/embed/d9MyW72ELq0');
  const [editingMovie, setEditingMovie] = useState(null);

  const [newCinemaName, setNewCinemaName] = useState('');
  const [newCinemaCity, setNewCinemaCity] = useState('Phidim, Panchthar');
  const [newCinemaAddress, setNewCinemaAddress] = useState('');
  const [editingCinema, setEditingCinema] = useState(null);

  const [audCinemaId, setAudCinemaId] = useState('');
  const [audName, setAudName] = useState('Cyber Laser Hall');
  const [audScreenType, setAudScreenType] = useState('IMAX Laser 3D');
  const [audRows, setAudRows] = useState(12);
  const [audSeatsPerRow, setAudSeatsPerRow] = useState(16);
  const [audScreenWidth, setAudScreenWidth] = useState(16.8);
  const [audScreenHeight, setAudScreenHeight] = useState(7.4);
  const [editingAuditorium, setEditingAuditorium] = useState(null);

  const [showMovieId, setShowMovieId] = useState('');
  const [showCinemaId, setShowCinemaId] = useState('');
  const [showAudId, setShowAudId] = useState('');
  const [showDate, setShowDate] = useState(new Date().toISOString().slice(0, 10));
  const [showTime, setShowTime] = useState('18:00');
  const [editingShow, setEditingShow] = useState(null);

  const [bookingSearch, setBookingSearch] = useState('');
  const [showVoidedBookings, setShowVoidedBookings] = useState(false);
  const [manualBookingShowId, setManualBookingShowId] = useState('');
  const [manualBookingSeats, setManualBookingSeats] = useState('');
  const [manualBookingPaymentMethod, setManualBookingPaymentMethod] = useState('esewa');
  const [manualBookingPaymentStatus, setManualBookingPaymentStatus] = useState('pending');
  const [manualBookingStatus, setManualBookingStatus] = useState('pending_payment');
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualCustomerEmail, setManualCustomerEmail] = useState('');
  const [manualCustomerPhone, setManualCustomerPhone] = useState('');
  const [editingBooking, setEditingBooking] = useState(null);
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);
  const [statusBanner, setStatusBanner] = useState(null);

  const getAdminHeaders = async () => {
    const token = user ? await user.getIdToken() : '';
    return {
      'Content-Type': 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    };
  };

  const loadAll = async () => {
    if (!user || !isAdmin) return;
    const headers = await getAdminHeaders();
    const [statsR, movR, cinR, shoR, bkR, usrR] = await Promise.all([
      fetch(apiUrl('/api/admin/stats'), { headers }).then((r) => r.json()),
      fetch(apiUrl('/api/movies')).then((r) => r.json()),
      fetch(apiUrl('/api/cinemas')).then((r) => r.json()),
      fetch(apiUrl('/api/shows')).then((r) => r.json()),
      fetch(apiUrl('/api/admin/bookings'), { headers }).then((r) => r.json()),
      fetch(apiUrl('/api/admin/users'), { headers }).then((r) => r.json()),
    ]);

    setStats(statsR.stats || null);
    if (statsR.settings) setSettings(statsR.settings);
    const loadedMovies = movR.movies || [];
    const loadedCinemas = cinR.cinemas || [];
    const loadedAuds = cinR.auditoriums || [];
    setMovies(loadedMovies);
    setCinemas(loadedCinemas);
    setAuditoriums(loadedAuds);
    setShows(shoR.shows || []);
    setBookings(bkR.bookings || []);
    setUsers(usrR.users || []);

    if (loadedCinemas[0] && !audCinemaId) setAudCinemaId(loadedCinemas[0].id);
    if (loadedMovies[0] && !showMovieId) setShowMovieId(loadedMovies[0].id);
    if (loadedCinemas[0] && !showCinemaId) setShowCinemaId(loadedCinemas[0].id);
    if (loadedAuds[0] && !showAudId) setShowAudId(loadedAuds[0].id);
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      loadAll();
    }
  }, [authReady, isAdmin, user?.uid]);

  if (!authReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <div className="h-64 animate-pulse rounded-2xl bg-[#111420]" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-white/10 bg-[#111420] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-3 font-display text-2xl font-bold text-white">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with an authorized administrator account to manage movies, 3D auditoriums, showtimes, and QR ticket verification.
          </p>
          {!user && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="mt-5 rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    );
  }

  const flash = (msg) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 3500);
  };

  const handleSaveMovie = async (e) => {
    e.preventDefault();
    const resp = await fetch(
      apiUrl(editingMovie ? `/api/admin/movies/${encodeURIComponent(editingMovie.id)}` : '/api/admin/movies'),
      {
      method: editingMovie ? 'PUT' : 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        title: newMovieTitle,
        director: newMovieDirector,
        genre: newMovieGenre.split(',').map((genre) => genre.trim()).filter(Boolean),
        durationMinutes: newMovieDuration,
        trailerUrl: newMovieTrailer,
      }),
      }
    );
    if (resp.ok) {
      setNewMovieTitle('');
      setNewMovieDirector('');
      setEditingMovie(null);
      flash(editingMovie ? 'Movie updated.' : 'Movie added to catalog.');
      loadAll();
    } else {
      const data = await resp.json();
      flash(data.error || 'Unable to save movie.');
    }
  };

  const handleDeleteMovie = async (id) => {
    if (!window.confirm('Delete this movie? Delete its showtimes first.')) return;
    const resp = await fetch(apiUrl(`/api/admin/movies/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    if (!resp.ok) {
      const data = await resp.json();
      flash(data.error || 'Unable to delete movie.');
      return;
    }
    flash('Movie removed.');
    loadAll();
  };

  const handleDeleteCinema = async (id) => {
    if (!window.confirm('Delete this cinema and its halls? Delete its showtimes first.')) return;
    const resp = await fetch(apiUrl(`/api/admin/cinemas/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    if (!resp.ok) {
      const data = await resp.json();
      flash(data.error || 'Unable to delete cinema.');
      return;
    }
    flash('Cinema removed.');
    loadAll();
  };

  const handleDeleteAuditorium = async (id) => {
    if (!window.confirm('Delete this hall? Remove its showtimes first.')) return;
    const resp = await fetch(apiUrl(`/api/admin/auditoriums/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    if (!resp.ok) {
      const data = await resp.json();
      flash(data.error || 'Unable to delete 3D hall.');
      return;
    }
    flash('3D hall removed.');
    loadAll();
  };

  const handleDeleteShow = async (id) => {
    if (!window.confirm('Delete this showtime?')) return;
    const resp = await fetch(apiUrl(`/api/admin/shows/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    if (!resp.ok) {
      const data = await resp.json();
      flash(data.error || 'Unable to delete showtime.');
      return;
    }
    flash('Showtime removed.');
    loadAll();
  };

  const handleSaveCinema = async (e) => {
    e.preventDefault();
    const resp = await fetch(
      apiUrl(editingCinema ? `/api/admin/cinemas/${encodeURIComponent(editingCinema.id)}` : '/api/admin/cinemas'),
      {
      method: editingCinema ? 'PUT' : 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        name: newCinemaName,
        city: newCinemaCity,
        address: newCinemaAddress,
      }),
      }
    );
    if (resp.ok) {
      setNewCinemaName('');
      setNewCinemaAddress('');
      setEditingCinema(null);
      flash(editingCinema ? 'Cinema updated.' : 'Cinema created.');
      loadAll();
    } else {
      const data = await resp.json();
      flash(data.error || 'Unable to save cinema.');
    }
  };

  const handleSaveAuditorium = async (e) => {
    e.preventDefault();
    const resp = await fetch(
      apiUrl(
        editingAuditorium
          ? `/api/admin/auditoriums/${encodeURIComponent(editingAuditorium.id)}`
          : '/api/admin/auditoriums'
      ),
      {
      method: editingAuditorium ? 'PUT' : 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        ...(editingAuditorium ? { id: editingAuditorium.id } : {}),
        cinemaId: audCinemaId,
        name: audName,
        screenType: audScreenType,
        dimensions: {
          width: 24,
          depth: 26,
          height: 11.5,
          screenWidth: audScreenWidth,
          screenHeight: audScreenHeight,
          screenZ: -11.2,
          screenCenterY: 4.8,
          screenCurve: 1.15,
          tierRise: 0.34,
          rowSpacing: 1.28,
          seatSpacing: 0.98,
          rows: audRows,
          seatsPerRow: audSeatsPerRow,
          aisleAfterColumns: [Math.floor(audSeatsPerRow * 0.25), Math.floor(audSeatsPerRow * 0.75)],
        },
      }),
      }
    );
    if (resp.ok) {
      setEditingAuditorium(null);
      flash(editingAuditorium ? '3D Hall updated.' : '3D Auditorium generated with dynamic seat coordinates.');
      loadAll();
    } else {
      const data = await resp.json();
      flash(data.error || 'Unable to save 3D hall.');
    }
  };

  const handleSaveShow = async (e) => {
    e.preventDefault();
    const resp = await fetch(
      apiUrl(editingShow ? `/api/admin/shows/${encodeURIComponent(editingShow.id)}` : '/api/admin/shows'),
      {
      method: editingShow ? 'PUT' : 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        movieId: showMovieId,
        cinemaId: showCinemaId,
        auditoriumId: showAudId,
        date: showDate,
        startTime: showTime,
      }),
      }
    );
    if (resp.ok) {
      setEditingShow(null);
      flash(editingShow ? 'Showtime updated.' : 'Showtime published.');
      loadAll();
    } else {
      const data = await resp.json();
      flash(data.error || 'Unable to save showtime.');
    }
  };

  const handleDeleteBooking = async (id) => {
    if (!window.confirm('Void this ticket and release its seats? This keeps the booking in history.')) {
      return;
    }
    let resp;
    try {
      resp = await fetch(apiUrl(`/api/admin/bookings/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: await getAdminHeaders(),
      });
    } catch (error) {
      flash(error instanceof Error ? error.message : 'Unable to reach the booking service.');
      return;
    }
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      flash(data.error || 'Unable to void booking.');
      return;
    }
    flash('Booking voided. Payment refund, if required, must be processed separately.');
    await loadAll();
  };

  const handleCreateManualBooking = async (e) => {
    e.preventDefault();
    const resp = await fetch(apiUrl('/api/admin/bookings'), {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        showId: manualBookingShowId,
        seatIds: manualBookingSeats.split(',').map((seat) => seat.trim()).filter(Boolean),
        customerName: manualCustomerName,
        customerEmail: manualCustomerEmail,
        customerPhone: manualCustomerPhone,
        paymentMethod: manualBookingPaymentMethod,
        paymentStatus: manualBookingPaymentStatus,
        status: manualBookingStatus,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flash(data.error || 'Unable to create manual booking.');
      return;
    }
    setManualBookingSeats('');
    setManualCustomerName('');
    setManualCustomerEmail('');
    setManualCustomerPhone('');
    setManualBookingPaymentStatus(
      manualBookingPaymentMethod === 'cash' ? 'pending_cash' : 'pending'
    );
    setManualBookingStatus('pending_payment');
    flash(`Booking ${data.booking.bookingCode} created.`);
    loadAll();
  };

  const handleSaveBookingContact = async (e) => {
    e.preventDefault();
    if (!editingBooking) return;
    const resp = await fetch(apiUrl(`/api/admin/bookings/${encodeURIComponent(editingBooking.id)}`), {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        customerName: editingBooking.customerName,
        customerEmail: editingBooking.customerEmail,
        customerPhone: editingBooking.customerPhone,
        paymentMethod: editingBooking.paymentMethod,
        paymentStatus: editingBooking.paymentStatus,
        status: editingBooking.status,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flash(data.error || 'Unable to update booking.');
      return;
    }
    setEditingBooking(null);
    flash('Booking contact details updated.');
    loadAll();
  };

  const handleVerifyQr = async (e) => {
    e.preventDefault();
    const resp = await fetch(apiUrl('/api/admin/bookings/verify-qr'), {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({ qrPayload: qrInput }),
    });
    const data = await resp.json();
    setQrResult(data);
    loadAll();
  };

  const handleToggleUserRole = async (uid, nextRole) => {
    const resp = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(uid)}/role`), {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify({ role: nextRole }),
    });
    if (!resp.ok) {
      const data = await resp.json();
      flash(data.error || 'Unable to update user role.');
      return;
    }
    flash('User role updated.');
    loadAll();
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    const resp = await fetch(apiUrl('/api/admin/users'), {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        email: newUserEmail,
        displayName: newUserDisplayName,
        password: newUserPassword,
        role: newUserRole,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flash(data.error || 'Unable to create user.');
      return;
    }
    setNewUserEmail('');
    setNewUserDisplayName('');
    setNewUserPassword('');
    setNewUserRole('user');
    flash('User account created.');
    loadAll();
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    const resp = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(editingUser.uid)}`), {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        email: editingUser.email,
        displayName: editingUser.displayName,
        role: editingUser.role,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flash(data.error || 'Unable to update user.');
      return;
    }
    setEditingUser(null);
    flash('User account updated.');
    loadAll();
  };

  const handleDeleteUser = async (targetUser) => {
    if (!window.confirm(`Permanently delete ${targetUser.email} and their sign-in account?`)) {
      return;
    }
    const resp = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(targetUser.uid)}`), {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flash(data.error || 'Unable to delete user.');
      return;
    }
    flash('User account deleted.');
    loadAll();
  };

  const handleSaveSettings = async (patch) => {
    const resp = await fetch(apiUrl('/api/admin/settings'), {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      const data = await resp.json();
      setSettings(data.settings);
      flash('Platform settings saved.');
    } else {
      const data = await resp.json();
      flash(data.error || 'Unable to save platform settings.');
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (!showVoidedBookings && b.status === 'cancelled') return false;
    if (!bookingSearch.trim()) return true;
    const q = bookingSearch.toLowerCase();
    return (
      b.bookingCode.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.movieTitle.toLowerCase().includes(q)
    );
  });

  const tabs = [
    { id: 'overview', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'movies', label: 'Movies', icon: <Film className="h-4 w-4" /> },
    { id: 'cinemas', label: 'Cinemas', icon: <Building2 className="h-4 w-4" /> },
    { id: 'auditoriums', label: '3D Halls', icon: <Settings className="h-4 w-4" /> },
    { id: 'shows', label: 'Showtimes', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'bookings', label: 'Bookings & QR', icon: <Ticket className="h-4 w-4" /> },
    { id: 'users', label: 'Users & Config', icon: <Users className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Phidim Cinema Hall Admin Console
          </h1>
          <p className="text-xs text-slate-400">
            Signed in as {user.email} · {stats?.mongoActive ? 'MongoDB Connected' : 'Persistent Local Store Active'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#0b0d14] p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === t.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {statusBanner && (
        <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {statusBanner}
        </div>
      )}

      {/* Overview Tab */}
      {tab === 'overview' && stats && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Bookings', value: stats.totalBookings },
              { label: 'Total Revenue', value: `NPR ${stats.totalRevenueNpr}` },
              { label: "Today's Bookings", value: stats.todaysBookings },
              { label: 'Movies', value: stats.totalMovies },
              { label: 'Cinemas', value: stats.totalCinemas },
              { label: 'Users', value: stats.registeredUsers },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-white/10 bg-[#111420] p-4"
              >
                <div className="text-xs text-slate-400">{kpi.label}</div>
                <div className="mt-1 font-mono-num text-xl font-bold text-white">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111420] p-6">
            <h2 className="font-display text-lg font-semibold text-white">
              Popular Movies by Tickets Sold
            </h2>
            {stats.popularMovies.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                Ticket sales analytics will populate as bookings are confirmed.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {stats.popularMovies.map((item) => (
                  <div key={item.title} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-white">{item.title}</span>
                      <span className="font-mono-num text-slate-300">
                        {item.tickets} tickets · NPR {item.revenueNpr}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#0b0d14]">
                      <div
                        className="h-full bg-violet-500"
                        style={{ width: `${Math.min(100, item.tickets * 12)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Movies Tab */}
      {tab === 'movies' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveMovie}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              {editingMovie ? 'Edit Movie' : 'Add New Movie'}
            </h2>
            <input
              type="text"
              required
              placeholder="Movie Title"
              value={newMovieTitle}
              onChange={(e) => setNewMovieTitle(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="Director"
              value={newMovieDirector}
              onChange={(e) => setNewMovieDirector(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Genre"
                value={newMovieGenre}
                onChange={(e) => setNewMovieGenre(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                min={30}
                value={newMovieDuration}
                onChange={(e) => setNewMovieDuration(Number(e.target.value))}
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
              />
            </div>
            <input
              type="url"
              placeholder="Trailer Embed URL"
              value={newMovieTrailer}
              onChange={(e) => setNewMovieTrailer(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {editingMovie ? 'Save Movie' : 'Publish Movie'}
            </button>
            {editingMovie && (
              <button
                type="button"
                onClick={() => {
                  setEditingMovie(null);
                  setNewMovieTitle('');
                  setNewMovieDirector('');
                }}
                className="w-full rounded-lg border border-white/15 py-2 text-xs text-slate-300"
              >
                Cancel Edit
              </button>
            )}
          </form>

          <div className="space-y-3 lg:col-span-8">
            {movies.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111420] p-4"
              >
                <div>
                  <div className="font-semibold text-white">{m.title}</div>
                  <div className="text-xs text-slate-400">
                    {m.director} · {m.genre.join('/')} · {m.durationMinutes} min · {m.status}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMovie(m);
                      setNewMovieTitle(m.title);
                      setNewMovieDirector(m.director || '');
                      setNewMovieGenre((m.genre || []).join(', '));
                      setNewMovieDuration(m.durationMinutes || 120);
                      setNewMovieTrailer(m.trailerUrl || '');
                    }}
                    className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10"
                    aria-label={`Edit ${m.title}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMovie(m.id)}
                    className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cinemas Tab */}
      {tab === 'cinemas' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveCinema}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              {editingCinema ? 'Edit Cinema' : 'Add Cinema'}
            </h2>
            <input
              type="text"
              required
              placeholder="Cinema Name"
              value={newCinemaName}
              onChange={(e) => setNewCinemaName(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="City (e.g. Phidim, Panchthar)"
              value={newCinemaCity}
              onChange={(e) => setNewCinemaCity(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="Address"
              value={newCinemaAddress}
              onChange={(e) => setNewCinemaAddress(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {editingCinema ? 'Save Cinema' : 'Add Cinema'}
            </button>
            {editingCinema && (
              <button
                type="button"
                onClick={() => {
                  setEditingCinema(null);
                  setNewCinemaName('');
                  setNewCinemaAddress('');
                }}
                className="w-full rounded-lg border border-white/15 py-2 text-xs text-slate-300"
              >
                Cancel Edit
              </button>
            )}
          </form>

          <div className="space-y-3 lg:col-span-8">
            {cinemas.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111420] p-4"
              >
                <div>
                  <div className="font-semibold text-white">{c.name}</div>
                  <div className="text-xs text-slate-400">
                    {c.city} · {c.address}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs text-amber-300">{c.rating} ★</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCinema(c);
                      setNewCinemaName(c.name);
                      setNewCinemaCity(c.city);
                      setNewCinemaAddress(c.address);
                    }}
                    className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCinema(c.id)}
                    className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3D Auditoriums Tab */}
      {tab === 'auditoriums' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveAuditorium}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-5"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              {editingAuditorium ? 'Edit 3D Hall' : '3D Auditorium Generator'}
            </h2>
            <p className="text-xs text-slate-400">
              Automatically computes stadium row heights, curve offsets, and 3D seat coordinates.
            </p>
            <select
              value={audCinemaId}
              onChange={(e) => setAudCinemaId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={audName}
              onChange={(e) => setAudName(e.target.value)}
              placeholder="Auditorium Name"
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <select
              value={audScreenType}
              onChange={(e) => setAudScreenType(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              <option value="IMAX Laser 3D">IMAX Laser 3D</option>
              <option value="Dolby Atmos">Dolby Atmos</option>
              <option value="4DX Cyber Dome">4DX Cyber Dome</option>
              <option value="RealD 3D">RealD 3D</option>
              <option value="VIP Recliner Suite">VIP Recliner Suite</option>
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Rows (10–15)</label>
                <input
                  type="number"
                  min={8}
                  max={16}
                  value={audRows}
                  onChange={(e) => setAudRows(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Seats / Row (12–20)</label>
                <input
                  type="number"
                  min={10}
                  max={20}
                  value={audSeatsPerRow}
                  onChange={(e) => setAudSeatsPerRow(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Screen Width (m)</label>
                <input
                  type="number"
                  step="0.2"
                  value={audScreenWidth}
                  onChange={(e) => setAudScreenWidth(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Screen Height (m)</label>
                <input
                  type="number"
                  step="0.2"
                  value={audScreenHeight}
                  onChange={(e) => setAudScreenHeight(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {editingAuditorium ? 'Save 3D Hall' : 'Create 3D Auditorium'}
            </button>
            {editingAuditorium && (
              <button
                type="button"
                onClick={() => setEditingAuditorium(null)}
                className="w-full rounded-lg border border-white/15 py-2 text-xs text-slate-300"
              >
                Cancel Edit
              </button>
            )}
          </form>

          <div className="space-y-3 lg:col-span-7">
            {auditoriums.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-white/10 bg-[#111420] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{a.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-violet-300">{a.screenType}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAuditorium(a);
                        setAudCinemaId(a.cinemaId);
                        setAudName(a.name);
                        setAudScreenType(a.screenType);
                        setAudRows(a.dimensions.rows);
                        setAudSeatsPerRow(a.dimensions.seatsPerRow);
                        setAudScreenWidth(a.dimensions.screenWidth);
                        setAudScreenHeight(a.dimensions.screenHeight);
                      }}
                      className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10"
                      aria-label={`Edit ${a.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAuditorium(a.id)}
                      className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                      aria-label={`Delete ${a.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-1 font-mono-num text-xs text-slate-400">
                  {a.dimensions.rows} rows × {a.dimensions.seatsPerRow} seats ({a.seats.length} 3D seats) · Screen {a.dimensions.screenWidth}m × {a.dimensions.screenHeight}m
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shows Tab */}
      {tab === 'shows' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveShow}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              {editingShow ? 'Edit Showtime' : 'Schedule Showtime'}
            </h2>
            <select
              value={showMovieId}
              onChange={(e) => setShowMovieId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <select
              value={showCinemaId}
              onChange={(e) => setShowCinemaId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={showAudId}
              onChange={(e) => setShowAudId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              {auditoriums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={showDate}
                onChange={(e) => setShowDate(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
              />
              <input
                type="time"
                value={showTime}
                onChange={(e) => setShowTime(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              {editingShow ? 'Save Showtime' : 'Add Showtime'}
            </button>
            {editingShow && (
              <button
                type="button"
                onClick={() => setEditingShow(null)}
                className="w-full rounded-lg border border-white/15 py-2 text-xs text-slate-300"
              >
                Cancel Edit
              </button>
            )}
          </form>

          <div className="space-y-2 lg:col-span-8">
            {shows.map((s) => {
              const m = movies.find((item) => item.id === s.movieId);
              const c = cinemas.find((item) => item.id === s.cinemaId);
              const a = auditoriums.find((item) => item.id === s.auditoriumId);
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111420] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{m?.title}</span>
                    <span className="mx-2 text-slate-500">·</span>
                    <span className="text-slate-300">{c?.name} ({a?.name})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sky-300">
                      {s.date} · {s.startTime}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingShow(s);
                        setShowMovieId(s.movieId);
                        setShowCinemaId(s.cinemaId);
                        setShowAudId(s.auditoriumId);
                        setShowDate(s.date);
                        setShowTime(s.startTime);
                      }}
                      className="rounded-lg border border-white/15 p-2 text-slate-300 hover:bg-white/10"
                      aria-label="Edit showtime"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShow(s.id)}
                      className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                      aria-label="Delete showtime"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bookings & QR Verifier Tab */}
      {tab === 'bookings' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleCreateManualBooking}
            className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#111420] p-4 md:grid-cols-2"
          >
            <h2 className="font-display text-lg font-semibold text-white md:col-span-2">
              Create Admin Booking
            </h2>
            <select
              required
              value={manualBookingShowId}
              onChange={(e) => setManualBookingShowId(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            >
              <option value="">Select showtime</option>
              {shows.map((show) => {
                const movie = movies.find((item) => item.id === show.movieId);
                return (
                  <option key={show.id} value={show.id}>
                    {movie?.title || 'Movie'} · {show.date} · {show.startTime}
                  </option>
                );
              })}
            </select>
            <input
              required
              value={manualBookingSeats}
              onChange={(e) => setManualBookingSeats(e.target.value)}
              placeholder="Seat IDs (comma-separated, e.g. C5,C6)"
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              required
              value={manualCustomerName}
              onChange={(e) => setManualCustomerName(e.target.value)}
              placeholder="Customer name"
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              required
              type="email"
              value={manualCustomerEmail}
              onChange={(e) => setManualCustomerEmail(e.target.value)}
              placeholder="Customer email"
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <input
              required
              value={manualCustomerPhone}
              onChange={(e) => setManualCustomerPhone(e.target.value)}
              placeholder="Customer phone"
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
            />
            <select
              value={manualBookingPaymentMethod}
              onChange={(e) => {
                const paymentMethod = e.target.value;
                setManualBookingPaymentMethod(paymentMethod);
                setManualBookingPaymentStatus((current) =>
                  current === 'pending' || current === 'pending_cash'
                    ? paymentMethod === 'cash'
                      ? 'pending_cash'
                      : 'pending'
                    : current
                );
              }}
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              aria-label="Booking payment method"
            >
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="cash">Cash on hand</option>
            </select>
            <select
              value={manualBookingStatus}
              onChange={(e) => {
                const status = e.target.value;
                setManualBookingStatus(status);
                if (status === 'pending_payment') {
                  setManualBookingPaymentStatus(
                    manualBookingPaymentMethod === 'cash' ? 'pending_cash' : 'pending'
                  );
                }
                if (status === 'confirmed' || status === 'checked_in') {
                  setManualBookingPaymentStatus('verified');
                }
              }}
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              aria-label="Manual booking status"
            >
              <option value="pending_payment">Awaiting payment</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked in</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={manualBookingPaymentStatus}
              onChange={(e) => {
                const paymentStatus = e.target.value;
                setManualBookingPaymentStatus(paymentStatus);
                setManualBookingStatus((current) => {
                  if (current === 'cancelled') return current;
                  if (paymentStatus === 'pending' || paymentStatus === 'pending_cash') {
                    return 'pending_payment';
                  }
                  return current === 'checked_in' ? current : 'confirmed';
                });
              }}
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              aria-label="Payment confirmation"
            >
              {manualBookingPaymentMethod === 'cash' ? (
                <>
                  <option value="pending_cash">Cash due at cinema</option>
                  <option value="verified">Cash received on hand</option>
                </>
              ) : (
                <>
                  <option value="pending">Awaiting online payment</option>
                  <option value="verified">Payment received and confirmed</option>
                </>
              )}
            </select>
            <button
              type="submit"
              disabled={shows.length === 0}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Create Booking
            </button>
            <p className="text-xs text-slate-400 md:col-span-2">
              Mark payment received only after confirming it. Cash due at cinema stays pending.
            </p>
          </form>

          <form
            onSubmit={handleVerifyQr}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-500/30 bg-[#111420] p-4"
          >
            <QrCode className="h-5 w-5 text-violet-400" />
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan or paste QR Payload / Booking Code (e.g. CV3D-...)"
              className="min-w-[240px] flex-1 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Verify & Check-In Ticket
            </button>
            {qrResult && (
              <div
                className={`w-full rounded-lg p-2.5 text-xs ${
                  qrResult.valid
                    ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border border-red-500/30 bg-red-500/10 text-red-300'
                }`}
              >
                {qrResult.message}
              </div>
            )}
          </form>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-white">All Bookings</h2>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={showVoidedBookings}
                  onChange={(e) => setShowVoidedBookings(e.target.checked)}
                  className="accent-violet-600"
                />
                Show voided
              </label>
              <input
                type="search"
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                placeholder="Search booking ID, customer, movie..."
                className="w-64 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#111420]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-[#0b0d14] text-slate-400">
                <tr>
                  <th className="px-4 py-3">Booking Code</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Movie & Seats</th>
                  <th className="px-4 py-3">Total (NPR)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No bookings found.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono-num text-white">{b.bookingCode}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {editingBooking?.id === b.id ? (
                          <form onSubmit={handleSaveBookingContact} className="space-y-1.5">
                            <input
                              required
                              value={editingBooking.customerName}
                              onChange={(e) =>
                                setEditingBooking((current) => ({ ...current, customerName: e.target.value }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Customer name"
                            />
                            <input
                              required
                              type="email"
                              value={editingBooking.customerEmail}
                              onChange={(e) =>
                                setEditingBooking((current) => ({ ...current, customerEmail: e.target.value }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Customer email"
                            />
                            <input
                              required
                              value={editingBooking.customerPhone}
                              onChange={(e) =>
                                setEditingBooking((current) => ({ ...current, customerPhone: e.target.value }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Customer phone"
                            />
                            <select
                              value={editingBooking.status}
                              onChange={(e) =>
                                setEditingBooking((current) => ({ ...current, status: e.target.value }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Booking confirmation status"
                            >
                              <option value="pending_payment">Awaiting Payment</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="checked_in">Checked In</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                            <select
                              value={editingBooking.paymentStatus}
                              onChange={(e) =>
                                setEditingBooking((current) => ({
                                  ...current,
                                  paymentStatus: e.target.value,
                                  ...(e.target.value === 'pending' || e.target.value === 'pending_cash'
                                    ? { status: 'pending_payment' }
                                    : e.target.value === 'verified' && current.status === 'pending_payment'
                                      ? { status: 'confirmed' }
                                      : {}),
                                }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Payment confirmation status"
                            >
                              {editingBooking.paymentMethod === 'cash' && (
                                <option value="pending_cash">Cash due at cinema</option>
                              )}
                              {editingBooking.paymentMethod !== 'cash' && (
                                <option value="pending">Payment Pending</option>
                              )}
                              <option value="verified">Payment Verified</option>
                              <option value="refunded">Refunded externally</option>
                              <option value="failed">Payment Failed</option>
                              <option value="cancelled">Payment Cancelled</option>
                            </select>
                            <select
                              value={editingBooking.paymentMethod}
                              onChange={(e) =>
                                setEditingBooking((current) => ({ ...current, paymentMethod: e.target.value }))
                              }
                              className="w-full rounded border border-white/15 bg-[#0b0d14] px-2 py-1 text-xs text-white"
                              aria-label="Booking payment gateway"
                            >
                              <option value="esewa">eSewa</option>
                              <option value="khalti">Khalti</option>
                              {editingBooking.paymentMethod === 'cash' && (
                                <option value="cash">Legacy Cash</option>
                              )}
                            </select>
                            <div className="flex gap-2">
                              <button type="submit" className="text-emerald-300">Save</button>
                              <button type="button" onClick={() => setEditingBooking(null)} className="text-slate-400">
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div>{b.customerName}</div>
                            <div className="text-slate-500">{b.customerEmail}</div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <div>{b.movieTitle}</div>
                        <div className="font-mono-num text-violet-300">
                          {b.seats.map((s) => s.seatId).join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-white">
                        NPR {b.grandTotalNpr}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {b.status} · {b.paymentMethod} (
                          {b.paymentStatus === 'verified' && b.paymentMode !== 'manual'
                            ? 'Payment done online'
                            : b.paymentStatus === 'verified'
                              ? 'Payment received'
                              : b.paymentStatus === 'pending_cash'
                                ? 'Cash due at cinema'
                              : b.paymentStatus}
                        )
                      </td>
                      <td className="px-4 py-3">
                        {editingBooking?.id !== b.id && (
                          <button
                            type="button"
                            onClick={() => setEditingBooking({ ...b })}
                            className="mr-2 rounded-md border border-white/15 px-2.5 py-1 text-slate-300 hover:bg-white/10"
                          >
                            Edit
                          </button>
                        )}
                        {b.status !== 'cancelled' && b.status !== 'checked_in' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBooking(b.id)}
                            className="rounded-md border border-red-500/40 px-2.5 py-1 text-red-300 hover:bg-red-500/15"
                          >
                            Delete / Void
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users & Platform Settings Tab */}
      {tab === 'users' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-5">
            <h2 className="font-display text-lg font-semibold text-white">
              Payment Methods
            </h2>
            <label className="flex items-center justify-between text-sm text-slate-300">
              <span>Enable eSewa</span>
              <input
                type="checkbox"
                checked={settings.esewaEnabled !== false}
                onChange={(e) => handleSaveSettings({ esewaEnabled: e.target.checked })}
                className="h-4 w-4 accent-violet-600"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-slate-300">
              <span>Enable Khalti</span>
              <input
                type="checkbox"
                checked={settings.khaltiEnabled !== false}
                onChange={(e) => handleSaveSettings({ khaltiEnabled: e.target.checked })}
                className="h-4 w-4 accent-violet-600"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-slate-300">
              <span>Enable cash at counter</span>
              <input
                type="checkbox"
                checked={settings.cashAtCounterEnabled !== false}
                onChange={(e) => handleSaveSettings({ cashAtCounterEnabled: e.target.checked })}
                className="h-4 w-4 accent-violet-600"
              />
            </label>
            <p className="text-xs text-slate-400">
              Cash-at-counter bookings stay pending until cinema staff confirms payment.
            </p>
            <h2 className="border-t border-white/10 pt-4 font-display text-lg font-semibold text-white">
              Checkout & Seat Lock Settings
            </h2>
            <div>
              <label className="block text-xs text-slate-400">
                Seat Reservation Timeout (seconds)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="number"
                  min={60}
                  max={900}
                  value={settings.seatLockTimeoutSeconds}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      seatLockTimeoutSeconds: Number(e.target.value),
                    }))
                  }
                  className="w-32 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-1.5 font-mono-num text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleSaveSettings({
                      seatLockTimeoutSeconds: settings.seatLockTimeoutSeconds,
                    })
                  }
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-lg font-semibold text-white">
              Registered Users ({users.length})
            </h2>
            <form
              onSubmit={handleCreateUser}
              className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#111420] p-4 sm:grid-cols-2"
            >
              <h3 className="font-semibold text-white sm:col-span-2">Create User Account</h3>
              <input
                required
                type="text"
                maxLength={100}
                value={newUserDisplayName}
                onChange={(e) => setNewUserDisplayName(e.target.value)}
                placeholder="Full name"
                aria-label="New user's full name"
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              />
              <input
                required
                type="email"
                maxLength={254}
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="Email address"
                aria-label="New user's email address"
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              />
              <input
                required
                type="password"
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Initial password"
                aria-label="New user's initial password"
                className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
              />
              <div className="flex gap-2">
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  aria-label="New user's role"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  Create User
                </button>
              </div>
              <p className="text-xs text-slate-400 sm:col-span-2">
                User account management requires Firebase Admin credentials configured on the backend.
              </p>
            </form>
            {users.map((u) => (
              editingUser?.uid === u.uid ? (
                <form
                  key={u.uid}
                  onSubmit={handleSaveUser}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-violet-400/30 bg-[#111420] p-4 sm:grid-cols-[1fr_1fr_auto_auto]"
                >
                  <input
                    required
                    type="text"
                    maxLength={100}
                    value={editingUser.displayName}
                    onChange={(e) =>
                      setEditingUser((current) => ({ ...current, displayName: e.target.value }))
                    }
                    aria-label="Edit user's full name"
                    className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
                  />
                  <input
                    required
                    type="email"
                    maxLength={254}
                    value={editingUser.email}
                    onChange={(e) =>
                      setEditingUser((current) => ({ ...current, email: e.target.value }))
                    }
                    aria-label="Edit user's email address"
                    className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
                  />
                  <select
                    value={editingUser.role}
                    onChange={(e) =>
                      setEditingUser((current) => ({ ...current, role: e.target.value }))
                    }
                    aria-label="Edit user's role"
                    className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-sm text-white"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-md bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="rounded-md border border-white/15 px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111420] p-4 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{u.displayName}</div>
                    <div className="text-slate-400">{u.email}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-violet-300">{u.role}</span>
                    {u.email.toLowerCase() !== 'itophidimmun2023@gmail.com' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleUserRole(u.uid, u.role === 'admin' ? 'user' : 'admin')
                          }
                          className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/10"
                        >
                          {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUser({ ...u })}
                          className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/10"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={u.uid === user.uid}
                          onClick={() => handleDeleteUser(u)}
                          className="rounded-md border border-red-400/30 bg-red-500/10 px-2.5 py-1 text-red-200 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            ))}
            {users.length === 0 && (
              <p className="rounded-xl border border-white/10 bg-[#111420] p-4 text-sm text-slate-400">
                No registered users yet.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
