import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Calendar, Clock, Film, MapPin, Play, Star, Ticket, X } from 'lucide-react';
import { Auditorium, Cinema, Movie, Review, Show } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';

interface MovieDetailsPageProps {
  selectedCity: string;
}

export const MovieDetailsPage: React.FC<MovieDetailsPageProps> = ({ selectedCity }) => {
  const { id } = useParams<{ id: string }>();
  const { user, setAuthModalOpen } = useAuth();

  const [movie, setMovie] = useState<Movie | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [auditoriums, setAuditoriums] = useState<Auditorium[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [trailerOpen, setTrailerOpen] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [cityFilter, setCityFilter] = useState<string>(selectedCity);

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setCityFilter(selectedCity);
  }, [selectedCity]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      fetch(`/api/movies/${encodeURIComponent(id)}`).then((r) => r.json()),
      fetch('/api/cinemas').then((r) => r.json()),
    ])
      .then(([mData, cData]) => {
        setMovie(mData.movie || null);
        const loadedShows: Show[] = mData.shows || [];
        setShows(loadedShows);
        setReviews(mData.reviews || []);
        setCinemas(cData.cinemas || []);
        setAuditoriums(cData.auditoriums || []);

        const uniqueDates = Array.from(new Set(loadedShows.map((s) => s.date))).sort();
        if (uniqueDates.length > 0) setSelectedDate(uniqueDates[0]);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const availableDates = useMemo(
    () => Array.from(new Set(shows.map((s) => s.date))).sort(),
    [shows]
  );

  const cinemasWithShows = useMemo(() => {
    return cinemas
      .filter((c) => cityFilter === 'All Cities' || c.city === cityFilter)
      .map((cinema) => {
        const matchingShows = shows.filter(
          (s) => s.cinemaId === cinema.id && (!selectedDate || s.date === selectedDate)
        );
        return { cinema, shows: matchingShows };
      })
      .filter((entry) => entry.shows.length > 0);
  }, [cinemas, shows, cityFilter, selectedDate]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!movie || !comment.trim()) return;
    setSubmittingReview(true);
    try {
      const resp = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movieId: movie.id,
          userId: user.uid,
          userName: user.displayName || user.email?.split('@')[0] || 'Member',
          rating,
          comment: comment.trim(),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setReviews((prev) => [data.review, ...prev]);
        setComment('');
      }
      if (user.emailVerified) {
        try {
          await addDoc(collection(db, 'reviews'), {
            id: `rev-${Date.now()}`,
            movieId: movie.id,
            userId: user.uid,
            userName: (user.displayName || 'Member').slice(0, 100),
            rating,
            comment: comment.trim().slice(0, 1000),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'reviews');
        }
      }
    } catch (err) {
      console.warn('Review submit error:', err);
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="h-96 animate-pulse rounded-2xl bg-[#111420]" />
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Movie Not Found</h1>
        <Link to="/movies" className="mt-4 inline-block text-sm text-violet-400 hover:underline">
          Return to Movies
        </Link>
      </div>
    );
  }

  const hours = Math.floor(movie.durationMinutes / 60);
  const mins = movie.durationMinutes % 60;

  return (
    <div className="min-h-screen bg-[#07080d]">
      {/* Backdrop Header */}
      <div className="relative border-b border-white/10">
        {movie.backdropUrl && (
          <img
            src={movie.backdropUrl}
            alt={movie.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080d] via-[#07080d]/85 to-[#07080d]/70" />

        <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:gap-8 sm:px-6 sm:py-12 lg:grid-cols-12">
          <div className="lg:col-span-4 xl:col-span-3">
            <div className="mx-auto aspect-[3/4] max-w-[230px] overflow-hidden rounded-2xl border border-white/15 bg-[#111420] shadow-2xl sm:max-w-[270px] lg:max-w-none">
              {movie.posterUrl ? (
                <img
                  src={movie.posterUrl}
                  alt={movie.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col justify-between bg-gradient-to-br from-[#0e1222] to-[#171c36] p-6">
                  <Film className="h-8 w-8 text-sky-400" />
                  <div>
                    <div className="font-display text-2xl font-bold text-white">{movie.title}</div>
                    <div className="mt-1 text-xs text-slate-400">Dir. {movie.director}</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-8 xl:col-span-9">
            <div className="flex flex-wrap items-center gap-2 text-xs text-violet-300">
              <span>{movie.status === 'upcoming' ? 'Upcoming Release' : 'Now Showing'}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.formats.join(' / ')}</span>
            </div>

            <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-5xl">
              {movie.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-300">
              <span>{movie.genre.join(' / ')}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {hours}h {mins}m
              </span>
              <span aria-hidden="true">·</span>
              <span>{movie.language}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.rating}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {movie.imdbScore.toFixed(1)}
              </span>
            </div>

            <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {movie.description}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-400">Director</div>
                <div className="mt-0.5 text-sm font-medium text-white">{movie.director}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Release Date</div>
                <div className="mt-0.5 font-mono-num text-sm font-medium text-white">
                  {movie.releaseDate}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs text-slate-400">Cast</div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-200">
                  {movie.cast.map((c) => (
                    <span key={c.name}>
                      {c.name} <span className="text-xs text-slate-500">as {c.role}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              {shows.length > 0 && (
                <a
                  href="#showtimes"
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  <Ticket className="h-4 w-4" />
                  Select Showtime
                </a>
              )}
              <button
                type="button"
                onClick={() => setTrailerOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                <Play className="h-4 w-4 text-sky-400" />
                Watch Trailer
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Showtimes Section */}
      <section id="showtimes" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Select Cinema & Showtime
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Demo showtimes & NPR ticket pricing. Click any showtime to enter the 3D auditorium.
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
            <select
              aria-label="Filter cinemas by city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white"
            >
              {['All Cities', 'Phidim, Panchthar'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d14] p-1">
              {availableDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 font-mono-num text-xs font-medium whitespace-nowrap ${
                    selectedDate === d
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {cinemasWithShows.length === 0 ? (
          <div className="mt-6 rounded-xl border border-white/10 bg-[#111420] p-10 text-center text-sm text-slate-400">
            {movie.status === 'upcoming'
              ? 'Bookings for this upcoming title will open closer to its release date.'
              : 'No showtimes available for the selected city and date.'}
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {cinemasWithShows.map(({ cinema, shows: cShows }) => (
              <div
                key={cinema.id}
                className="rounded-xl border border-white/10 bg-[#111420] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {cinema.name}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5 text-violet-400" />
                      <span>{cinema.address}</span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">
                    {cinema.facilities.slice(0, 3).join(' · ')}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:flex-wrap">
                  {cShows.map((show) => {
                    const aud = auditoriums.find((a) => a.id === show.auditoriumId);
                    const totalSeats = aud?.seats.length || 160;
                    const availableCount = Math.max(0, totalSeats - show.bookedSeats.length);
                    return (
                      <Link
                        key={show.id}
                        to={`/book/${show.id}`}
                        className="group flex flex-col rounded-lg border border-white/15 bg-[#0b0d14] px-4 py-3 transition-colors hover:border-violet-500 hover:bg-violet-600/10 md:min-w-[175px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-base font-bold text-white group-hover:text-violet-300">
                            {show.startTime}
                          </span>
                          <span className="text-[11px] font-medium text-sky-400">
                            {show.format}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {aud?.name || 'Auditorium'}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px]">
                          <span className="text-emerald-400">
                            {availableCount} seats open
                          </span>
                          <span className="font-mono-num text-slate-300">
                            From NPR {show.basePriceNpr}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Audience Reviews */}
      <section className="mx-auto max-w-7xl border-t border-white/10 px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-xl font-bold text-white">Audience Reviews</h2>
            <p className="mt-1 text-xs text-slate-400">
              Share your auditorium sightline and sound experience.
            </p>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#111420] p-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">Rating</label>
                <div className="mt-1 flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRating(num)}
                      className={`rounded-md border px-2.5 py-1 font-mono-num text-xs ${
                        rating >= num
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                          : 'border-white/10 text-slate-500'
                      }`}
                    >
                      {num} ★
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Your Review</label>
                <textarea
                  rows={3}
                  required
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How was the visual clarity and audio?"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b0d14] p-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReview}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
              >
                {user ? 'Post Review' : 'Sign In to Review'}
              </button>
            </form>
          </div>

          <div className="space-y-3 lg:col-span-7">
            {reviews.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#111420] p-6 text-sm text-slate-400">
                Be the first viewer to review this presentation.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-white/10 bg-[#111420] p-4"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">{rev.userName}</span>
                    <span className="font-mono-num text-amber-300">{rev.rating} / 5 ★</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {trailerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]">
            <button
              type="button"
              aria-label="Close trailer"
              onClick={() => setTrailerOpen(false)}
              className="absolute top-3 right-3 z-10 rounded-lg bg-black/70 p-2 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="aspect-video w-full">
              <iframe
                src={`${movie.trailerUrl}?autoplay=1`}
                title={`${movie.title} Trailer`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
