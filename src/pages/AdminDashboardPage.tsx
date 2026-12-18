import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  Film,
  QrCode,
  Settings,
  ShieldAlert,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import {
  Auditorium,
  Booking,
  Cinema,
  Movie,
  PlatformSettings,
  PlatformUser,
  Show,
} from '../../shared/types';
import { useAuth } from '../context/AuthContext';

type AdminTab =
  | 'overview'
  | 'movies'
  | 'cinemas'
  | 'auditoriums'
  | 'shows'
  | 'bookings'
  | 'users';

export const AdminDashboardPage: React.FC = () => {
  const { user, isAdmin, authReady, setAuthModalOpen } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');

  const [stats, setStats] = useState<{
    totalBookings: number;
    totalRevenueNpr: number;
    totalMovies: number;
    totalCinemas: number;
    registeredUsers: number;
    todaysBookings: number;
    popularMovies: { title: string; tickets: number; revenueNpr: number }[];
    mongoActive: boolean;
  } | null>(null);

  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [auditoriums, setAuditoriums] = useState<Auditorium[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>({
    cashAtCounterEnabled: true,
    seatLockTimeoutSeconds: 300,
    taxRatePercent: 13,
    convenienceFeePerTicketNpr: 35,
  });

  // Forms state
  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieDirector, setNewMovieDirector] = useState('');
  const [newMovieGenre, setNewMovieGenre] = useState('Sci-Fi');
  const [newMovieDuration, setNewMovieDuration] = useState(145);
  const [newMovieTrailer, setNewMovieTrailer] = useState('https://www.youtube.com/embed/d9MyW72ELq0');

  const [newCinemaName, setNewCinemaName] = useState('');
  const [newCinemaCity, setNewCinemaCity] = useState('Phidim, Panchthar');
  const [newCinemaAddress, setNewCinemaAddress] = useState('');

  // Auditorium Builder
  const [audCinemaId, setAudCinemaId] = useState('');
  const [audName, setAudName] = useState('Cyber Laser Hall');
  const [audScreenType, setAudScreenType] = useState<Auditorium['screenType']>('IMAX Laser 3D');
  const [audRows, setAudRows] = useState(12);
  const [audSeatsPerRow, setAudSeatsPerRow] = useState(16);
  const [audScreenWidth, setAudScreenWidth] = useState(16.8);
  const [audScreenHeight, setAudScreenHeight] = useState(7.4);

  // Show creator
  const [showMovieId, setShowMovieId] = useState('');
  const [showCinemaId, setShowCinemaId] = useState('');
  const [showAudId, setShowAudId] = useState('');
  const [showDate, setShowDate] = useState(new Date().toISOString().slice(0, 10));
  const [showTime, setShowTime] = useState('18:00');

  // Booking search & QR scanner
  const [bookingSearch, setBookingSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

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
      fetch('/api/admin/stats', { headers }).then((r) => r.json()),
      fetch('/api/movies').then((r) => r.json()),
      fetch('/api/cinemas').then((r) => r.json()),
      fetch('/api/shows').then((r) => r.json()),
      fetch('/api/admin/bookings', { headers }).then((r) => r.json()),
      fetch('/api/admin/users', { headers }).then((r) => r.json()),
    ]);

    setStats(statsR.stats || null);
    if (statsR.settings) setSettings(statsR.settings);
    const loadedMovies: Movie[] = movR.movies || [];
    const loadedCinemas: Cinema[] = cinR.cinemas || [];
    const loadedAuds: Auditorium[] = cinR.auditoriums || [];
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

  const flash = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 3500);
  };

  const handleAddMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/movies', {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        title: newMovieTitle,
        director: newMovieDirector,
        genre: [newMovieGenre],
        durationMinutes: newMovieDuration,
        trailerUrl: newMovieTrailer,
      }),
    });
    if (resp.ok) {
      setNewMovieTitle('');
      setNewMovieDirector('');
      flash('Movie added to catalog.');
      loadAll();
    }
  };

  const handleDeleteMovie = async (id: string) => {
    await fetch(`/api/admin/movies/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAdminHeaders(),
    });
    flash('Movie removed.');
    loadAll();
  };

  const handleAddCinema = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/cinemas', {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        name: newCinemaName,
        city: newCinemaCity,
        address: newCinemaAddress,
      }),
    });
    if (resp.ok) {
      setNewCinemaName('');
      setNewCinemaAddress('');
      flash('Cinema created.');
      loadAll();
    }
  };

  const handleCreateAuditorium = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/auditoriums', {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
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
    });
    if (resp.ok) {
      flash('3D Auditorium generated with dynamic seat coordinates.');
      loadAll();
    }
  };

  const handleCreateShow = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/shows', {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({
        movieId: showMovieId,
        cinemaId: showCinemaId,
        auditoriumId: showAudId,
        date: showDate,
        startTime: showTime,
      }),
    });
    if (resp.ok) {
      flash('Showtime published.');
      loadAll();
    }
  };

  const handleRefundBooking = async (id: string) => {
    await fetch(`/api/admin/bookings/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      headers: await getAdminHeaders(),
    });
    flash('Booking cancelled and marked refunded.');
    loadAll();
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/bookings/verify-qr', {
      method: 'POST',
      headers: await getAdminHeaders(),
      body: JSON.stringify({ qrPayload: qrInput }),
    });
    const data = await resp.json();
    setQrResult(data);
    loadAll();
  };

  const handleToggleUserRole = async (uid: string, nextRole: 'user' | 'admin') => {
    await fetch(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify({ role: nextRole }),
    });
    flash('User role updated.');
    loadAll();
  };

  const handleSaveSettings = async (patch: Partial<PlatformSettings>) => {
    const resp = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: await getAdminHeaders(),
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      const data = await resp.json();
      setSettings(data.settings);
      flash('Platform settings saved.');
    }
  };

  const filteredBookings = bookings.filter((b) => {
    if (!bookingSearch.trim()) return true;
    const q = bookingSearch.toLowerCase();
    return (
      b.bookingCode.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.movieTitle.toLowerCase().includes(q)
    );
  });

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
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

        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d14] p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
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
            onSubmit={handleAddMovie}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">Add New Movie</h2>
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
              Publish Movie
            </button>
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
                <button
                  type="button"
                  onClick={() => handleDeleteMovie(m.id)}
                  className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10"
                  aria-label={`Delete ${m.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cinemas Tab */}
      {tab === 'cinemas' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddCinema}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">Add Cinema</h2>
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
              Add Cinema
            </button>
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
                <span className="font-mono-num text-xs text-amber-300">{c.rating} ★</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3D Auditoriums Tab */}
      {tab === 'auditoriums' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateAuditorium}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-5"
          >
            <h2 className="font-display text-lg font-semibold text-white">
              3D Auditorium Generator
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
              onChange={(e) => setAudScreenType(e.target.value as Auditorium['screenType'])}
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
              Create 3D Auditorium
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {auditoriums.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-white/10 bg-[#111420] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{a.name}</span>
                  <span className="text-xs text-violet-300">{a.screenType}</span>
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
            onSubmit={handleCreateShow}
            className="space-y-3 rounded-xl border border-white/10 bg-[#111420] p-5 lg:col-span-4"
          >
            <h2 className="font-display text-lg font-semibold text-white">Schedule Showtime</h2>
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
              Add Showtime
            </button>
          </form>

          <div className="space-y-2 lg:col-span-8">
            {shows.slice(0, 18).map((s) => {
              const m = movies.find((item) => item.id === s.movieId);
              const c = cinemas.find((item) => item.id === s.cinemaId);
              const a = auditoriums.find((item) => item.id === s.auditoriumId);
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111420] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{m?.title}</span>
                    <span className="mx-2 text-slate-500">·</span>
                    <span className="text-slate-300">{c?.name} ({a?.name})</span>
                  </div>
                  <span className="font-mono-num text-sky-300">
                    {s.date} · {s.startTime}
                  </span>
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
            onSubmit={handleVerifyQr}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-500/30 bg-[#111420] p-4"
          >
            <QrCode className="h-5 w-5 text-violet-400" />
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan or paste QR Payload / Booking Code (e.g. CV3D-...)"
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 font-mono-num text-xs text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 sm:w-auto"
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-white">All Bookings</h2>
            <input
              type="search"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="Search booking ID, customer, movie..."
              className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white sm:w-64"
            />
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
                        <div>{b.customerName}</div>
                        <div className="text-slate-500">{b.customerEmail}</div>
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
                        {b.status} ({b.paymentStatus})
                      </td>
                      <td className="px-4 py-3">
                        {b.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleRefundBooking(b.id)}
                            className="rounded-md border border-red-500/40 px-2.5 py-1 text-red-300 hover:bg-red-500/15"
                          >
                            Cancel & Refund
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
              Checkout & Seat Lock Settings
            </h2>
            <label className="flex items-center justify-between text-sm text-slate-300">
              <span>Allow Cash at Counter</span>
              <input
                type="checkbox"
                checked={settings.cashAtCounterEnabled}
                onChange={(e) =>
                  handleSaveSettings({ cashAtCounterEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-violet-600"
              />
            </label>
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
            {users.map((u) => (
              <div
                key={u.uid}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111420] p-4 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{u.displayName}</div>
                  <div className="text-slate-400">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-violet-300">{u.role}</span>
                  {u.email !== 'itophidimmun2023@gmail.com' && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleUserRole(u.uid, u.role === 'admin' ? 'user' : 'admin')
                      }
                      className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/10"
                    >
                      {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
