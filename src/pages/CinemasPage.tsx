import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Monitor, Ticket } from 'lucide-react';
import { Auditorium, Cinema, Movie, Show } from '../../shared/types';

interface CinemasPageProps {
  selectedCity: string;
}

export const CinemasPage: React.FC<CinemasPageProps> = ({ selectedCity }) => {
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [auditoriums, setAuditoriums] = useState<Auditorium[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [city, setCity] = useState(selectedCity);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCity(selectedCity);
  }, [selectedCity]);

  useEffect(() => {
    Promise.all([
      fetch('/api/cinemas').then((r) => r.json()),
      fetch('/api/shows').then((r) => r.json()),
      fetch('/api/movies').then((r) => r.json()),
    ])
      .then(([cRes, sRes, mRes]) => {
        setCinemas(cRes.cinemas || []);
        setAuditoriums(cRes.auditoriums || []);
        setShows(sRes.shows || []);
        setMovies(mRes.movies || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredCinemas = useMemo(
    () => cinemas.filter((c) => city === 'All Cities' || c.city === city),
    [cinemas, city]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Phidim Cinema Hall</h1>
          <p className="mt-1 text-sm text-slate-400">
            Panchthar’s premier 3D cinema hall with Nepali films, interactive seat view, and NPR pricing.
          </p>
        </div>

        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d14] p-1">
          {['All Cities', 'Phidim, Panchthar'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(c)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                city === c ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-8 space-y-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-[#111420]" />
          ))}
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {filteredCinemas.map((cinema) => {
            const cinemaAuds = auditoriums.filter((a) => a.cinemaId === cinema.id);
            const cinemaShows = shows.filter((s) => s.cinemaId === cinema.id);

            return (
              <div
                key={cinema.id}
                className="rounded-2xl border border-white/10 bg-[#111420] p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-violet-300">
                      <Building2 className="h-4 w-4" />
                      <span>{cinema.city} · Demo Venue</span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
                      {cinema.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{cinema.address}</span>
                    </div>
                  </div>
                  <div className="text-left text-xs text-slate-300 sm:text-right">
                    <div className="font-mono-num text-amber-300">{cinema.rating.toFixed(1)} ★</div>
                    <div className="mt-1 text-slate-400">{cinema.facilities.join(' · ')}</div>
                  </div>
                </div>

                {/* Auditoriums */}
                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {cinemaAuds.map((aud) => (
                    <div
                      key={aud.id}
                      className="rounded-xl border border-white/10 bg-[#0b0d14] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Monitor className="h-4 w-4 text-sky-400" />
                          <span className="font-semibold text-white">{aud.name}</span>
                        </div>
                        <span className="text-xs font-medium text-violet-300">
                          {aud.screenType}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono-num text-xs text-slate-400">
                        <span>{aud.seats.length} Seats</span>
                        <span>{aud.dimensions.rows} Rows</span>
                        <span>
                          Screen {aud.dimensions.screenWidth}m × {aud.dimensions.screenHeight}m
                        </span>
                      </div>
                      <div className="mt-2 text-xs text-slate-400">
                        Pricing: Standard NPR 400–450 · Premium NPR 680 · VIP NPR 950 · Recliner NPR 1,250
                      </div>
                    </div>
                  ))}
                </div>

                {/* Upcoming Showtimes at this Venue */}
                {cinemaShows.length > 0 && (
                  <div className="mt-5 border-t border-white/10 pt-4">
                    <div className="mb-3 text-xs font-semibold text-slate-300">
                      Available Showtimes (Enter 3D Auditorium)
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {cinemaShows.slice(0, 8).map((show) => {
                        const movie = movies.find((m) => m.id === show.movieId);
                        return (
                          <Link
                            key={show.id}
                            to={`/book/${show.id}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b0d14] px-3.5 py-2 text-xs transition-colors hover:border-violet-500 hover:bg-violet-600/15"
                          >
                            <Ticket className="h-3.5 w-3.5 text-violet-400" />
                            <span className="font-medium text-white">
                              {movie?.title || 'Movie'}
                            </span>
                            <span className="font-mono-num text-sky-300">
                              {show.date.slice(5)} · {show.startTime}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
