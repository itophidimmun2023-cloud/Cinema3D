import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Tag } from 'lucide-react';

const OFFERS = [
  {
    code: 'PHIDIM15',
    title: '15% Off Phidim Cinema Hall Tickets',
    description:
      'Enjoy 15% off up to NPR 400 on your ticket and snack order when spending NPR 600 or more at Phidim Cinema Hall.',
    validThrough: '2027-03-31',
  },
  {
    code: 'PANCHTHAR200',
    title: 'Flat NPR 200 Instant Discount',
    description:
      'Valid on weekend VIP, Recliner, and Couple Seat bookings above NPR 1,000 in Phidim, Panchthar.',
    validThrough: '2027-03-31',
  },
];

export const OffersPage: React.FC = () => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">Offers & Promo Codes</h1>
      <p className="mt-1 text-sm text-slate-400">
        Apply any promo code during checkout after selecting your seats in the 3D auditorium.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        {OFFERS.map((offer) => (
          <div
            key={offer.code}
            className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111420] p-6"
          >
            <div>
              <div className="flex items-center gap-2 text-xs text-violet-300">
                <Tag className="h-3.5 w-3.5" />
                <span>Promo Offer · Valid until {offer.validThrough}</span>
              </div>
              <h2 className="mt-2 font-display text-xl font-semibold text-white">
                {offer.title}
              </h2>
              <p className="mt-2 text-sm text-slate-300">{offer.description}</p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0d14] px-4 py-3">
              <span className="font-mono-num text-base font-bold tracking-wider text-violet-300">
                {offer.code}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(offer.code)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
              >
                {copiedCode === offer.code ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy Code
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-white/10 bg-[#0b0d14] p-6 text-center">
        <p className="text-sm text-slate-300">
          Ready to test your promo code inside the 3D auditorium checkout?
        </p>
        <Link
          to="/movies"
          className="mt-3 inline-block rounded-lg bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
        >
          Browse Now Showing Movies
        </Link>
      </div>
    </div>
  );
};
