import React, { useState } from 'react';
import { Minus, Plus, Popcorn, Trash2 } from 'lucide-react';
import { FoodItem } from '../../../shared/types';

interface FoodSelectorProps {
  foodItems: FoodItem[];
  cart: Record<string, number>;
  onChangeCart: (next: Record<string, number>) => void;
}

const CATEGORIES: FoodItem['category'][] = [
  'Popcorn',
  'Combos',
  'Soft Drinks',
  'Snacks',
  'Other Items',
];

export const FoodSelector: React.FC<FoodSelectorProps> = ({
  foodItems,
  cart,
  onChangeCart,
}) => {
  const [activeCategory, setActiveCategory] = useState<'All' | FoodItem['category']>('All');

  const filtered =
    activeCategory === 'All'
      ? foodItems
      : foodItems.filter((item) => item.category === activeCategory);

  const updateQty = (id: string, delta: number) => {
    const current = cart[id] || 0;
    const nextQty = Math.max(0, Math.min(10, current + delta));
    const next = { ...cart };
    if (nextQty === 0) delete next[id];
    else next[id] = nextQty;
    onChangeCart(next);
  };

  const cartEntries = Object.entries(cart)
    .map(([id, qty]) => {
      const item = foodItems.find((f) => f.id === id);
      return item ? { item, qty } : null;
    })
    .filter(Boolean) as { item: FoodItem; qty: number }[];

  const foodTotal = cartEntries.reduce((sum, e) => sum + e.item.priceNpr * e.qty, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-white">
            Food & Beverages
          </h3>
          <p className="text-xs text-slate-400">
            Pre-order snacks delivered directly to your seat or express pickup counter.
          </p>
        </div>

        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-[#0b0d14] p-1">
          <button
            type="button"
            onClick={() => setActiveCategory('All')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeCategory === 'All'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeCategory === cat
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filtered.map((item) => {
          const qty = cart[item.id] || 0;
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111420] p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Popcorn className="h-3.5 w-3.5 text-violet-400" />
                  <span>{item.category}</span>
                  {item.calories && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.calories}</span>
                    </>
                  )}
                </div>
                <h4 className="mt-1 truncate text-sm font-semibold text-white">
                  {item.name}
                </h4>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                  {item.description}
                </p>
                <div className="mt-2 font-mono-num text-sm font-semibold text-violet-300">
                  NPR {item.priceNpr}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => updateQty(item.id, 1)}
                    className="rounded-lg border border-violet-500/40 bg-violet-600/20 px-3.5 py-2 text-xs font-medium text-violet-200 hover:bg-violet-600 hover:text-white"
                  >
                    Add
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b0d14] p-1">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.name}`}
                      onClick={() => updateQty(item.id, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center font-mono-num text-xs font-semibold text-white">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.name}`}
                      onClick={() => updateQty(item.id, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {cartEntries.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0b0d14] p-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs font-medium text-slate-300">
            <span>Concessions Cart ({cartEntries.reduce((s, e) => s + e.qty, 0)} items)</span>
            <span className="font-mono-num text-violet-300">NPR {foodTotal}</span>
          </div>
          <div className="mt-2 space-y-1.5">
            {cartEntries.map(({ item, qty }) => (
              <div key={item.id} className="flex items-center justify-between text-xs text-slate-300">
                <span>
                  {qty} × {item.name}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num">NPR {item.priceNpr * qty}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => updateQty(item.id, -qty)}
                    className="text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
