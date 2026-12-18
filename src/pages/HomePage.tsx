import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, MapPin, Play, Sparkles, Ticket, X } from 'lucide-react';
import { Auditorium, Cinema, Movie, Show } from '../../shared/types';
import { MoviePosterCard } from '../components/common/MoviePosterCard';

interface HomePageProps {
  selectedCity: string;
}

export const HomePage: React.FC<HomePageProps> = ({ selectedCity }) => {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [auditoriums, setAuditoriums] = useState<Auditorium[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [loading, setLoading] = useState(true);
  const [trailerUrl, setTrailerUrl] = useState<string | null>(null);
  const [activeGenre, setActiveGenre] = useState<string>('All');

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetch('/api/movies').then((r) => r.json()),
      fetch(`/api/cinemas?city=${encodeURIComponent(selectedCity)}`).then((r) => r.json()),
      fetch('/api/shows').then((r) => r.json()),
    ])
      .then(([mRes, cRes, sRes]) => {
        if (!mounted) return;
        setMovies(mRes.movies || []);
        setCinemas(cRes.cinemas || []);
        setAuditoriums(cRes.auditoriums || []);
        setShows(sRes.shows || []);
      })
      .catch((err) => console.error('Failed loading homepage catalog:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedCity]);

  const nowShowing = movies.filter((m) => m.status === 'now_showing');
  const upcoming = movies.filter((m) => m.status === 'upcoming');
  const featuredMovie = nowShowing.find((m) => m.featured) || nowShowing[0];

  const genres = ['All', 'Sci-Fi', 'Action', 'Drama', 'Thriller'];
  const filteredNowShowing =
    activeGenre === 'All'
      ? nowShowing
      : nowShowing.filter((m) => m.genre.includes(activeGenre));

  const firstFeaturedShow = shows.find((s) => s.movieId === featuredMovie?.id) || shows[0];

  return (
    <div className="min-h-screen bg-[#07080d]">
      {/* Full-Screen Cinematic Hero */}
      <section className="relative flex min-h-[82vh] items-end overflow-hidden border-b border-white/10">
        <img
          src="/src/assets/images/hero_cinema_auditorium_1797525920700.jpg"
          alt="Phidim Cinema Hall 3D Auditorium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080d] via-[#07080d]/60 to-[#07080d]/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07080d] via-[#07080d]/50 to-transparent" />

        {/* Subtle Atmospheric Particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-40" aria-hidden="true">
          <div className="absolute top-1/4 left-1/5 h-1.5 w-1.5 rounded-full bg-violet-400" />
          <div className="absolute top-1/3 left-2/3 h-1 w-1 rounded-full bg-sky-300" />
          <div className="absolute top-1/2 left-1/3 h-1 w-1 rounded-full bg-violet-300" />
          <div className="absolute top-2/3 left-3/4 h-1.5 w-1.5 rounded-full bg-indigo-400" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-28 pb-14 sm:px-6 lg:pb-20">
          {featuredMovie ? (
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Featured Premiere</span>
                <span aria-hidden="true">·</span>
                <span>{featuredMovie.formats.join(' / ')}</span>
              </div>

              <h1
                className="mt-3 font-display font-bold tracking-tight text-white [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.25rem, 4.5vw, 3.85rem)', lineHeight: 1.06 }}
              >
                {featuredMovie.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-300">
                <span>{featuredMovie.genre.join(' / ')}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {Math.floor(featuredMovie.durationMinutes / 60)}h{' '}
                  {featuredMovie.durationMinutes % 60}m
                </span>
                <span aria-hidden="true">·</span>
                <span>{featuredMovie.rating}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-300">
                  {featuredMovie.imdbScore.toFixed(1)} IMDb
                </span>
              </div>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {featuredMovie.description}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to={
                    firstFeaturedShow
                      ? `/book/${firstFeaturedShow.id}`
                      : `/movies/${featuredMovie.slug}`
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
                >
                  <Ticket className="h-4 w-4" />
                  Book Tickets in 3D
                </Link>

                <button
                  type="button"
                  onClick={() => setTrailerUrl(featuredMovie.trailerUrl)}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-[#111420]/80 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <Play className="h-4 w-4 text-sky-400" />
                  Watch Trailer
                </button>
              </div>
            </div>
          ) : (
            <div className="h-48 animate-pulse rounded-xl bg-white/5" />
          )}
        </div>
      </section>

      {/* Now Showing Section */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Now Showing
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Preview every auditorium sightline in interactive 3D before choosing your seats.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#0b0d14] p-1">
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setActiveGenre(g)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  activeGenre === g
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-xl border border-white/10 bg-[#111420]" />
            ))}
          </div>
        ) : filteredNowShowing.length === 0 ? (
          <div className="mt-8 rounded-xl border border-white/10 bg-[#111420] p-10 text-center text-sm text-slate-400">
            No titles match the {activeGenre} filter right now.
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredNowShowing.map((movie) => (
              <MoviePosterCard key={movie.id} movie={movie} />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Movies Horizontal Carousel */}
      {upcoming.length > 0 && (
        <section className="border-t border-white/10 bg-[#0b0d14] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Upcoming Releases
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Coming soon to IMAX Laser and Dolby Atmos auditoriums.
                </p>
              </div>
              <Link
                to="/movies"
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                All Movies <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-6 flex gap-5 overflow-x-auto pb-4">
              {upcoming.map((movie) => (
                <div key={movie.id} className="w-64 shrink-0 sm:w-72">
                  <MoviePosterCard movie={movie} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured Cinemas */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Featured Cinemas
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Demonstration venues with sample Nepalese NPR pricing and interactive 3D auditorium twins.
            </p>
          </div>
          <Link
            to="/cinemas"
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"
          >
            Explore All Venues <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {cinemas.map((cinema) => {
            const cinemaAuds = auditoriums.filter((a) => a.cinemaId === cinema.id);
            const cinemaShow = shows.find((s) => s.cinemaId === cinema.id);
            return (
              <div
                key={cinema.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111420] p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-violet-300">
                      <Building2 className="h-4 w-4" />
                      <span>Demo Cinema</span>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-amber-300">
                      {cinema.rating.toFixed(1)} ★
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-xl font-semibold text-white">
                    {cinema.name}
                  </h3>
                  <div className="mt-1 flex items-start gap-1.5 text-xs text-slate-400">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span>{cinema.address}</span>
                  </div>

                  <div className="mt-4 border-t border-white/10 pt-3">
                    <div className="text-xs font-medium text-slate-300">
                      Screens ({cinemaAuds.length})
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {cinemaAuds.map((a) => `${a.name} (${a.screenType})`).join(' · ')}
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-400">
                    {cinema.facilities.join(' · ')}
                  </div>
                </div>

                <div className="mt-6 flex gap-2">
                  <Link
                    to="/cinemas"
                    className="flex-1 rounded-lg border border-white/15 bg-white/5 py-2 text-center text-xs font-medium text-white hover:bg-white/10"
                  >
                    View Screens
                  </Link>
                  {cinemaShow && (
                    <Link
                      to={`/book/${cinemaShow.id}`}
                      className="flex-1 rounded-lg bg-violet-600 py-2 text-center text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      Enter 3D Hall
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trailer Player Modal */}
      {trailerUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]">
            <button
              type="button"
              aria-label="Close trailer"
              onClick={() => setTrailerUrl(null)}
              className="absolute top-3 right-3 z-10 rounded-lg bg-black/70 p-2 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="aspect-video w-full">
              <iframe
                src={`${trailerUrl}?autoplay=1`}
                title="Movie Trailer"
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
