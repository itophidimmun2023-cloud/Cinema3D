import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Download, Printer, QrCode, CheckCircle2 } from 'lucide-react';
import { Booking } from '../../../shared/types';

interface DigitalTicketCardProps {
  booking: Booking;
}

export const DigitalTicketCard: React.FC<DigitalTicketCardProps> = ({ booking }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(booking.qrPayload, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('QR generation error:', err));
    return () => {
      active = false;
    };
  }, [booking.qrPayload]);

  const handleDownloadPdf = () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a5',
    });

    doc.setFillColor(11, 13, 20);
    doc.rect(0, 0, 148, 210, 'F');

    doc.setTextColor(167, 139, 250);
    doc.setFontSize(11);
    doc.text('PHIDIM CINEMA HALL · DIGITAL ADMIT PASS', 14, 18);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text(booking.movieTitle, 14, 30);

    doc.setTextColor(148, 163, 184);
    doc.setFontSize(10);
    doc.text(`${booking.cinemaName} · ${booking.auditoriumName}`, 14, 39);
    doc.text(`Date: ${booking.date} · Showtime: ${booking.startTime} · ${booking.format}`, 14, 46);

    doc.setDrawColor(51, 65, 85);
    doc.line(14, 52, 134, 52);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.text(`Booking Ref: ${booking.bookingCode}`, 14, 62);
    doc.text(`Guest: ${booking.customerName}`, 14, 69);
    doc.text(
      `Seats: ${booking.seats.map((s) => `${s.seatId} (${s.category})`).join(', ')}`,
      14,
      76,
      { maxWidth: 120 }
    );

    if (booking.foodItems.length > 0) {
      doc.setTextColor(203, 213, 225);
      doc.setFontSize(9);
      doc.text(
        `Concessions: ${booking.foodItems.map((f) => `${f.quantity}x ${f.name}`).join(', ')}`,
        14,
        90,
        { maxWidth: 120 }
      );
    }

    doc.setTextColor(56, 189, 248);
    doc.setFontSize(12);
    doc.text(`Total Paid: NPR ${booking.grandTotalNpr}`, 14, 106);
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Payment: ${booking.paymentMethod.toUpperCase()} (${booking.paymentStatus}) · Mode: ${booking.paymentMode.toUpperCase()}`,
      14,
      113
    );

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 49, 124, 50, 50);
    }

    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Present this QR pass at the auditorium entrance.', 74, 184, { align: 'center' });
    doc.save(`PhidimCinema-${booking.bookingCode}.pdf`);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#111420] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0b0d14] px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <span className="text-xs font-medium text-violet-400">
            Digital Pass · {booking.format}
          </span>
          <h3 className="font-display text-lg font-bold text-white sm:text-xl">
            {booking.movieTitle}
          </h3>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xs text-slate-400">Booking ID</div>
          <div className="font-mono-num text-sm font-semibold text-white">
            {booking.bookingCode}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 p-4 sm:p-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs text-slate-400">Cinema & Hall</div>
              <div className="mt-0.5 font-medium text-white">{booking.cinemaName}</div>
              <div className="text-xs text-slate-300">{booking.auditoriumName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Date & Showtime</div>
              <div className="mt-0.5 font-mono-num font-medium text-white">
                {booking.date} · {booking.startTime}
              </div>
              <div className="text-xs text-slate-300">{booking.customerName}</div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <div className="text-xs text-slate-400">Confirmed Seats</div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {booking.seats.map((s) => (
                <span
                  key={s.seatId}
                  className="rounded-md border border-violet-500/40 bg-violet-600/20 px-2.5 py-1 font-mono-num text-xs font-semibold text-violet-200"
                >
                  {s.seatId} · {s.category}
                </span>
              ))}
            </div>
          </div>

          {booking.foodItems.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">Pre-ordered Concessions</div>
              <div className="mt-1 text-xs text-slate-200">
                {booking.foodItems.map((f) => `${f.quantity}× ${f.name}`).join(' · ')}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="text-xs text-slate-400">Total Payment</div>
              <div className="font-mono-num text-lg font-bold text-white">
                NPR {booking.grandTotalNpr}
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {booking.paymentStatus === 'pending_cash'
                  ? 'Pay at Box Office'
                  : booking.paymentStatus === 'refunded'
                    ? 'Refunded'
                    : 'Payment Verified'}
              </div>
              <div className="mt-0.5 text-slate-400">
                {booking.paymentMethod.toUpperCase()} ({booking.paymentMode})
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0b0d14] p-4 text-center">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Ticket QR code for ${booking.bookingCode}`}
              className="h-36 w-36 rounded-lg bg-white p-1.5"
            />
          ) : (
            <div className="flex h-36 w-36 items-center justify-center rounded-lg bg-white/5">
              <QrCode className="h-10 w-10 text-slate-500" />
            </div>
          )}
          <div className="mt-2 font-mono-num text-[11px] text-slate-400">
            Scan at auditorium gate
          </div>
          <div className="mt-4 flex w-full gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500"
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
