import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { Auditorium, AuditoriumSeatConfig } from '../../../shared/types';
import { getTopRecommendedSeatIds } from '../../utils/seatRecommendation';

interface SeatMap2DProps {
  auditorium: Auditorium;
  bookedSeats: string[];
  mySelectedSeats: string[];
  otherReservedSeats: string[];
  onToggleSeat: (seat: AuditoriumSeatConfig) => void;
}

export const SeatMap2D: React.FC<SeatMap2DProps> = ({
  auditorium,
  bookedSeats,
  mySelectedSeats,
  otherReservedSeats,
  onToggleSeat,
}) => {
  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const mySelectedSet = useMemo(() => new Set(mySelectedSeats), [mySelectedSeats]);
  const otherReservedSet = useMemo(() => new Set(otherReservedSeats), [otherReservedSeats]);

  const unavailableSet = useMemo(() => {
    const s = new Set<string>(bookedSeats);
    otherReservedSeats.forEach((id) => s.add(id));
    return s;
  }, [bookedSeats, otherReservedSeats]);

  const recommendedSet = useMemo(
    () => getTopRecommendedSeatIds(auditorium.seats, auditorium.dimensions, unavailableSet, 6),
    [auditorium.seats, auditorium.dimensions, unavailableSet]
  );

  const rowsGrouped = useMemo(() => {
    const map = new Map<string, AuditoriumSeatConfig[]>();
    for (const seat of auditorium.seats) {
      const list = map.get(seat.rowLabel) || [];
      list.push(seat);
      map.set(seat.rowLabel, list);
    }
    return Array.from(map.entries());
  }, [auditorium.seats]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#0b0d14] p-3 sm:p-6">
      <div className="mb-5 flex flex-col items-center sm:mb-6">
        <div className="h-2.5 w-full max-w-xl rounded-b-full bg-gradient-to-r from-violet-600/30 via-sky-400/80 to-violet-600/30 shadow-[0_4px_24px_rgba(56,189,248,0.3)]" />
        <span className="mt-2 text-center text-[11px] font-medium tracking-wider text-slate-400 sm:text-xs">
          PROJECTION SCREEN · {auditorium.screenType}
        </span>
        <span className="mt-1 text-[11px] text-slate-500 sm:hidden">
          Swipe left/right to see all seats · Tap to select
        </span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="mx-auto flex w-fit flex-col gap-1.5 sm:gap-2">
          {rowsGrouped.map(([rowLabel, seats]) => {
            const firstSeat = seats[0];
            return (
              <div key={rowLabel} className="flex items-center gap-2 sm:gap-3">
                <span className="sticky left-0 z-10 w-6 bg-[#0b0d14] pr-1 text-right font-mono-num text-[11px] font-semibold text-slate-400 sm:static sm:bg-transparent sm:pr-0 sm:text-xs">
                  {rowLabel}
                </span>
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {seats.map((seat) => {
                    const isBooked = bookedSet.has(seat.id);
                    const isSelected = mySelectedSet.has(seat.id);
                    const isReserved = otherReservedSet.has(seat.id);
                    const isRec = recommendedSet.has(seat.id) && !isBooked && !isReserved;
                    const hasAisleAfter = auditorium.dimensions.aisleAfterColumns.includes(
                      seat.seatNumber
                    );

                    let btnClasses =
                      'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/30';
                    if (seat.category === 'Premium' || seat.category === 'VIP' || seat.category === 'Recliner') {
                      btnClasses =
                        'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30';
                    }
                    if (seat.category === 'Couple') {
                      btnClasses =
                        'border-pink-400/45 bg-pink-500/15 text-pink-200 hover:bg-pink-500/30';
                    }
                    if (seat.category === 'Accessible') {
                      btnClasses =
                        'border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/30';
                    }
                    if (isRec && !isSelected) {
                      btnClasses =
                        'border-cyan-400 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/50 hover:bg-cyan-500/35';
                    }
                    if (isSelected) {
                      btnClasses =
                        'border-violet-400 bg-violet-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.6)]';
                    } else if (isBooked) {
                      btnClasses =
                        'cursor-not-allowed border-red-500/30 bg-red-900/30 text-red-400/60';
                    } else if (isReserved) {
                      btnClasses =
                        'cursor-not-allowed border-orange-500/40 bg-orange-900/30 text-orange-300/70';
                    }

                    return (
                      <React.Fragment key={seat.id}>
                        <button
                          type="button"
                          disabled={isBooked || isReserved}
                          onClick={() => onToggleSeat(seat)}
                          title={`${seat.id} · ${seat.category} · NPR ${seat.priceNpr}`}
                          aria-label={`Row ${seat.rowLabel} Seat ${seat.seatNumber}, ${seat.category}, NPR ${seat.priceNpr}, ${isBooked ? 'Booked' : isReserved ? 'Reserved' : isSelected ? 'Selected' : 'Available'}`}
                          className={`relative flex h-7 w-7 items-center justify-center rounded-md border font-mono-num text-[10px] font-medium transition-transform active:scale-95 sm:h-9 sm:w-9 sm:text-[11px] ${btnClasses}`}
                        >
                          {seat.seatNumber}
                          {isRec && !isSelected && (
                            <Sparkles className="absolute -top-1.5 -right-1.5 h-3 w-3 text-cyan-300" />
                          )}
                        </button>
                        {hasAisleAfter && <div className="w-3 shrink-0 sm:w-5" aria-hidden="true" />}
                      </React.Fragment>
                    );
                  })}
                </div>
                <span className="hidden w-20 text-left text-[11px] text-slate-500 sm:inline">
                  {firstSeat?.category}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs border border-emerald-500/60 bg-emerald-500/25" /> Standard
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs border border-amber-400/60 bg-amber-500/25" /> Premium / VIP / Recliner
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs border border-cyan-400 bg-cyan-500/25" /> Recommended Best View
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-violet-600" /> Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs border border-orange-500/50 bg-orange-900/40" /> Reserved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs border border-red-500/40 bg-red-900/40" /> Booked
        </span>
      </div>
    </div>
  );
};
