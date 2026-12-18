import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, User as UserIcon } from 'lucide-react';
import { Booking } from '../../shared/types';
import { DigitalTicketCard } from '../components/booking/DigitalTicketCard';
import { useAuth } from '../context/AuthContext';

export const MyTicketsPage: React.FC = () => {
  const { user, authReady, setAuthModalOpen } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const results: Booking[] = [];
      if (user) {
        const token = await user.getIdToken();
        const resp = await fetch(`/api/bookings/user/${encodeURIComponent(user.uid)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const data = await resp.json();
          results.push(...(data.bookings || []));
        }
      }

      // Also include guest bookings created in this browser session
      const recentCodes = JSON.parse(
        localStorage.getItem('cineverse_recent_bookings') || '[]'
      ) as string[];
      for (const code of recentCodes.slice(0, 8)) {
        if (results.some((b) => b.bookingCode === code)) continue;
        const r = await fetch(`/api/bookings/ref/${encodeURIComponent(code)}`);
        if (r.ok) {
          const d = await r.json();
          if (d.booking) results.push(d.booking);
        }
      }

      setBookings(results);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady) {
      loadBookings();
    }
  }, [authReady, user?.uid]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    if (!lookupCode.trim()) return;
    const resp = await fetch(`/api/bookings/ref/${encodeURIComponent(lookupCode.trim())}`);
    if (!resp.ok) {
      setLookupError('No ticket found matching that booking code.');
      return;
    }
    const data = await resp.json();
    if (data.booking && !bookings.some((b) => b.id === data.booking.id)) {
      setBookings((prev) => [data.booking, ...prev]);
    }
    setLookupCode('');
  };

  const handleCancel = async (bookingId: string, bookingCode: string) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (user) {
      headers.Authorization = `Bearer ${await user.getIdToken()}`;
    }
    const resp = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ bookingCode }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? data.booking : b))
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">My Tickets & Profile</h1>
          <p className="mt-1 text-sm text-slate-400">
            Access your QR movie passes, PDF downloads, and booking history.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex w-full gap-2 sm:w-auto">
          <input
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="Lookup Booking Code..."
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none sm:w-52"
          />
          <button
            type="submit"
            className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
          >
            Find
          </button>
        </form>
      </div>

      {lookupError && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {lookupError}
        </div>
      )}

      {/* User Account Banner */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111420] p-4">
        {user ? (
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-600/25 text-violet-300">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">
                {user.displayName || 'Phidim Cinema Member'}
              </div>
              <div className="text-xs text-slate-400">
                {user.email} · {user.emailVerified ? 'Verified Account' : 'Email Pending Verification'}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Sign in with Google or Email to sync your tickets permanently across devices.
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Sign In / Register
            </button>
          </div>
        )}
      </div>

      {/* Tickets List */}
      <div className="mt-8 space-y-6">
        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-[#111420]" />
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#111420] p-12 text-center">
            <Ticket className="mx-auto h-10 w-10 text-slate-500" />
            <h2 className="mt-3 font-display text-lg font-semibold text-white">
              No Tickets Yet
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Explore our 3D auditoriums and reserve your seats to receive a digital QR pass.
            </p>
            <Link
              to="/movies"
              className="mt-5 inline-block rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Browse Now Showing
            </Link>
          </div>
        ) : (
          bookings.map((booking) => (
            <div key={booking.id} className="space-y-2">
              <DigitalTicketCard booking={booking} />
              {booking.status === 'confirmed' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCancel(booking.id, booking.bookingCode)}
                    className="text-xs text-slate-400 hover:text-red-400"
                  >
                    Cancel Reservation
                  </button>
                </div>
              )}
              {booking.status === 'cancelled' && (
                <div className="text-right text-xs font-medium text-red-400">
                  Booking Cancelled ({booking.paymentStatus})
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
