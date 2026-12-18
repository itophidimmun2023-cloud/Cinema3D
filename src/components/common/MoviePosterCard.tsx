import React from 'react';
import { Link } from 'react-router-dom';
import { Film, Star } from 'lucide-react';
import { Movie } from '../../../shared/types';

interface MoviePosterCardProps {
  movie: Movie;
}

export const MoviePosterCard: React.FC<MoviePosterCardProps> = ({ movie }) => {
  const hours = Math.floor(movie.durationMinutes / 60);
  const mins = movie.durationMinutes % 60;

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#111420] transition-colors hover:border-violet-500/40">
      <Link to={`/movies/${movie.slug}`} className="relative aspect-[3/4] w-full overflow-hidden bg-[#0b0d14]">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          /* Intentional custom geometric SVG fallback for secondary/non-generated slot */
          <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0e1222] via-[#171c36] to-[#080a12] p-5">
            <svg
              viewBox="0 0 240 320"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
              aria-hidden="true"
            >
              <circle cx="120" cy="145" r="78" fill="none" stroke={movie.accentColor} strokeWidth="1.5" />
              <circle cx="120" cy="145" r="52" fill="none" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 6" />
              <polygon points="120,45 190,195 50,195" fill="none" stroke={movie.accentColor} strokeWidth="1.2" />
            </svg>
            <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
              <span>{movie.formats[0] || 'IMAX'}</span>
              <Film className="h-4 w-4 text-sky-400" />
            </div>
            <div className="relative z-10">
              <div className="font-display text-2xl font-bold tracking-tight text-white">
                {movie.title}
              </div>
              <div className="mt-1 text-xs text-slate-400">Dir. {movie.director}</div>
            </div>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#07080d] via-[#07080d]/50 to-transparent" />
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 text-xs font-medium text-amber-300">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          <span className="font-mono-num">{movie.imdbScore.toFixed(1)}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <Link
            to={`/movies/${movie.slug}`}
            className="line-clamp-1 font-display text-lg font-semibold text-white hover:text-violet-300"
          >
            {movie.title}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400">
            <span>{movie.genre.slice(0, 2).join(' / ')}</span>
            <span aria-hidden="true">·</span>
            <span>{movie.language}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {hours}h {mins}m
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <span>{movie.rating}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{movie.releaseDate}</span>
          </div>
        </div>

        <div className="mt-4">
          <Link
            to={`/movies/${movie.slug}`}
            className="block w-full rounded-lg bg-violet-600 py-2 text-center text-xs font-semibold text-white transition-colors hover:bg-violet-500"
          >
            {movie.status === 'upcoming' ? 'View Details' : 'Book Now'}
          </Link>
        </div>
      </div>
    </div>
  );
};
