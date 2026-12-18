/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AuthModal } from './components/common/AuthModal.js';
import { Navbar } from './components/layout/Navbar.js';
import { AuthProvider } from './context/AuthContext.js';
import { useOnlineStatus } from './hooks/useOnlineStatus.js';
import { AdminDashboardPage } from './pages/AdminDashboardPage.js';
import { BookingExperiencePage } from './pages/BookingExperiencePage.js';
import { CinemasPage } from './pages/CinemasPage.js';
import { MovieDetailsPage } from './pages/MovieDetailsPage.js';
import { MoviesPage } from './pages/MoviesPage.js';
import { MyTicketsPage } from './pages/MyTicketsPage.js';
import { OffersPage } from './pages/OffersPage.js';

const OfflineBanner = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 rounded-lg border border-amber-400/40 bg-amber-500/90 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg">
      Offline Mode — Cached views active
    </div>
  );
};

const AppShell = () => {
  const location = useLocation();
  const [selectedCity, setSelectedCity] = useState('All Cities');
  const [searchQuery, setSearchQuery] = useState('');

  const isImmersiveBooking =
    location.pathname === '/' || location.pathname.startsWith('/book/');

  return (
    <div className="flex min-h-screen flex-col bg-[#07080d] text-[#f1f5f9]">
      {!isImmersiveBooking && (
        <Navbar
          selectedCity={selectedCity}
          onSelectCity={setSelectedCity}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />
      )}

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<BookingExperiencePage isHomePage />} />
          <Route
            path="/movies"
            element={
              <MoviesPage
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            }
          />
          <Route
            path="/movies/:id"
            element={<MovieDetailsPage selectedCity={selectedCity} />}
          />
          <Route
            path="/cinemas"
            element={<CinemasPage selectedCity={selectedCity} />}
          />
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/book/:showId" element={<BookingExperiencePage />} />
          <Route path="/my-tickets" element={<MyTicketsPage />} />
          <Route path="/admin" element={<AdminDashboardPage />} />
        </Routes>
      </main>

      {!isImmersiveBooking && (
        <footer className="border-t border-white/10 bg-[#07080d] py-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:px-6">
            <div>
              <span className="font-display font-semibold text-white">PHIDIM CINEMA HALL</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Panchthar, Koshi Province · Nepali Cinema & 3D Seat Booking.</span>
            </div>
            <div className="flex items-center gap-5">
              <Link to="/movies" className="hover:text-white">Movies</Link>
              <Link to="/cinemas" className="hover:text-white">Cinemas</Link>
              <Link to="/offers" className="hover:text-white">Offers</Link>
              <Link to="/my-tickets" className="hover:text-white">My Tickets</Link>
              <Link to="/admin" className="hover:text-white">Admin</Link>
            </div>
          </div>
        </footer>
      )}

      <AuthModal />
      <OfflineBanner />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
