'use client';

import React, { useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_LABELS, CategoryName, StoreProduct, catalogItems } from './catalog';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  wishlist: string[];
  onToggleWishlist: (id: string) => void;
  onInspect: (product: StoreProduct) => void;
  onBuy: (product: StoreProduct) => void;
}

export function ProductGrid({
  wishlist,
  onToggleWishlist,
  onInspect,
  onBuy,
}: ProductGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryName>('RINGS');

  const visibleProducts = useMemo(
    () => catalogItems.filter((item) => item.category === selectedCategory),
    [selectedCategory]
  );

  return (
    <section className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-900/50 pb-5">
        <h1 className="text-3xl font-light tracking-wide">Collections</h1>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-full px-4 py-1.5 text-sm transition ${
                  active
                    ? 'bg-[#d6b36a] font-medium text-[#061510]'
                    : 'border border-emerald-800/70 text-emerald-100/80 hover:border-[#d6b36a]/60'
                }`}
              >
                {CATEGORY_LABELS[category]}
              </button>
            );
          })}
        </div>
      </div>

      {visibleProducts.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-emerald-900/60 bg-[#0a1f18] p-10 text-center">
          <p className="text-lg text-[#d6b36a]">{CATEGORY_LABELS[selectedCategory]} — Coming Soon</p>
          <p className="mt-2 text-sm text-emerald-100/70">
            New anti-tarnish pieces are being staged for this collection.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              wished={wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onInspect={onInspect}
              onBuy={onBuy}
            />
          ))}
        </div>
      )}
    </section>
  );
}
