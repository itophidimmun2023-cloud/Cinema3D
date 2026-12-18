import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { getTopRecommendedSeatIds } from '../../utils/seatRecommendation.js';

export const SeatMap2D = ({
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
    const s = new Set(bookedSeats);
    otherReservedSeats.forEach((id) => s.add(id));
    return s;
  }, [bookedSeats, otherReservedSeats]);

  const recommendedSet = useMemo(
    () => getTopRecommendedSeatIds(auditorium.seats, auditorium.dimensions, unavailableSet, 6),
    [auditorium.seats, auditorium.dimensions, unavailableSet]
  );

  const rowsGrouped = useMemo(() => {
    const map = new Map();
    for (const seat of auditorium.seats) {
      const list = map.get(seat.rowLabel) || [];
      list.push(seat);
      map.set(seat.rowLabel, list);
    }
    return Array.from(map.entries());
  }, [auditorium.seats]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#0b0d14] p-4 sm:p-6">
      <div className="mb-6 flex flex-col items-center">
        <div className="h-2.5 w-full max-w-xl rounded-b-full bg-gradient-to-r from-violet-600/30 via-sky-400/80 to-violet-600/30 shadow-[0_4px_24px_rgba(56,189,248,0.3)]" />
        <span className="mt-2 text-xs font-medium tracking-wider text-slate-400">
          PROJECTION SCREEN · {auditorium.screenType}
        </span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="mx-auto flex w-fit flex-col gap-2">
          {rowsGrouped.map(([rowLabel, seats]) => {
            const firstSeat = seats[0];
            return (
              <div key={rowLabel} className="flex items-center gap-3">
                <span className="w-6 text-right font-mono-num text-xs font-semibold text-slate-400">
                  {rowLabel}
                </span>
                <div className="flex items-center gap-1.5">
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
                    if (isBooked) {
                      btnClasses =
                        'cursor-not-allowed border-red-500/70 bg-red-700/70 text-red-100';
                    } else if (isReserved) {
                      btnClasses =
                        'cursor-not-allowed border-orange-500/40 bg-orange-900/30 text-orange-300/70';
                    } else if (isSelected) {
                      btnClasses =
                        'border-violet-400 bg-violet-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.6)]';
                    }

                    return (
                      <React.Fragment key={seat.id}>
                        <button
                          type="button"
                          disabled={isBooked || isReserved}
                          onClick={() => onToggleSeat(seat)}
                          title={`${seat.id} · ${seat.category} · NPR ${seat.priceNpr}`}
                          aria-label={`Row ${seat.rowLabel} Seat ${seat.seatNumber}, ${seat.category}, NPR ${seat.priceNpr}, ${isBooked ? 'Booked' : isReserved ? 'Reserved' : isSelected ? 'Selected' : 'Available'}`}
                          className={`relative flex h-8 w-8 items-center justify-center rounded-md border font-mono-num text-[11px] font-medium transition-transform active:scale-95 sm:h-9 sm:w-9 ${btnClasses}`}
                        >
                          {seat.rowLabel}{seat.seatNumber}
                          {isRec && !isSelected && (
                            <Sparkles className="absolute -top-1.5 -right-1.5 h-3 w-3 text-cyan-300" />
                          )}
                        </button>
                        {hasAisleAfter && <div className="w-5 shrink-0" aria-hidden="true" />}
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
