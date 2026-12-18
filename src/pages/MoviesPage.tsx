import React, { useEffect, useMemo, useState } from 'react';
import { Movie } from '../../shared/types';
import { MoviePosterCard } from '../components/common/MoviePosterCard';

interface MoviesPageProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

export const MoviesPage: React.FC<MoviesPageProps> = ({
  searchQuery,
  onSearchChange,
}) => {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'now_showing' | 'upcoming'>('all');
  const [genreFilter, setGenreFilter] = useState('All');

  useEffect(() => {
    fetch('/api/movies')
      .then((r) => r.json())
      .then((data) => setMovies(data.movies || []))
      .finally(() => setLoading(false));
  }, []);

  const allGenres = useMemo(() => {
    const set = new Set<string>(['All']);
    movies.forEach((m) => m.genre.forEach((g) => set.add(g)));
    return Array.from(set);
  }, [movies]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movies.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (genreFilter !== 'All' && !m.genre.includes(genreFilter)) return false;
      if (q) {
        const hay = `${m.title} ${m.director} ${m.genre.join(' ')} ${m.language}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movies, statusFilter, genreFilter, searchQuery]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Movies</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse all Now Showing and Upcoming cinema presentations.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by title or director..."
            className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none sm:w-56"
          />

          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d14] p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'now_showing', label: 'Now Showing' },
              { id: 'upcoming', label: 'Upcoming' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by genre"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-[#0b0d14] px-3 py-2 text-xs text-white focus:outline-none sm:w-auto"
          >
            {allGenres.map((g) => (
              <option key={g} value={g}>
                Genre: {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-96 animate-pulse rounded-xl bg-[#111420]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-white/10 bg-[#111420] p-12 text-center text-sm text-slate-400">
          No movies match your search criteria.
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((movie) => (
            <MoviePosterCard key={movie.id} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
};
