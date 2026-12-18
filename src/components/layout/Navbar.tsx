import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MapPin, Menu, Search, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface NavbarProps {
  selectedCity: string;
  onSelectCity: (city: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const CITIES = ['All Cities', 'Phidim, Panchthar'];

export const Navbar: React.FC<NavbarProps> = ({
  selectedCity,
  onSelectCity,
  searchQuery,
  onSearchChange,
}) => {
  const { user, isAdmin, logout, setAuthModalOpen } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Home' },
    { to: '/movies', label: 'Movies' },
    { to: '/cinemas', label: 'Cinemas' },
    { to: '/offers', label: 'Offers' },
    { to: '/my-tickets', label: 'My Tickets' },
  ];

  if (isAdmin) {
    navItems.push({ to: '/admin', label: 'Admin' });
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    if (location.pathname !== '/movies') {
      navigate('/movies');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07080d]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-element Brand Wordmark */}
        <Link
          to="/"
          className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-lg"
        >
          PHIDIM <span className="text-violet-400">CINEMA HALL</span>
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-white underline decoration-violet-500 decoration-2 underline-offset-8'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Compact Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden items-center gap-1 text-xs text-slate-300 sm:flex">
            <MapPin className="h-3.5 w-3.5 text-violet-400" />
            <select
              aria-label="Select City"
              value={selectedCity}
              onChange={(e) => onSelectCity(e.target.value)}
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
            >
              {CITIES.map((city) => (
                <option key={city} value={city} className="bg-[#0b0d14]">
                  {city}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            aria-label="Search movies"
            onClick={() => setSearchOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="hidden lg:block">
            <PWAInstallButton />
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/my-tickets"
                className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap hover:bg-white/10 sm:inline-flex"
              >
                <UserIcon className="h-3.5 w-3.5 text-violet-400" />
                <span className="max-w-[110px] truncate">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 whitespace-nowrap hover:bg-white/10 hover:text-white"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-violet-500"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Search Drawer */}
      {searchOpen && (
        <div className="border-t border-white/10 bg-[#0b0d14] px-4 py-3">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl gap-2">
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search movies, directors, genres..."
              className="flex-1 rounded-lg border border-white/15 bg-[#07080d] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {/* Mobile Navigation Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#0b0d14] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/5"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-2">
              <span className="text-xs text-slate-400">City</span>
              <select
                value={selectedCity}
                onChange={(e) => onSelectCity(e.target.value)}
                className="rounded-md border border-white/15 bg-[#07080d] px-2 py-1 text-xs text-white"
              >
                {CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
