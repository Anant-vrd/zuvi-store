'use client';

import React from 'react';
import { StoreProduct, imageUrl } from './catalog';

interface ProductCardProps {
  product: StoreProduct;
  wished: boolean;
  onToggleWishlist: (id: string) => void;
  onInspect: (product: StoreProduct) => void;
  onBuy: (product: StoreProduct) => void;
}

export function ProductCard({
  product,
  wished,
  onToggleWishlist,
  onInspect,
  onBuy,
}: ProductCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-2xl border border-emerald-900/60 bg-[#0a1f18] p-4">
      <div>
        <div className="relative overflow-hidden rounded-xl bg-[#05120d]">
          <span className="absolute top-3 left-3 z-10 rounded bg-[#061510]/85 px-2 py-0.5 text-[10px] tracking-wider text-[#d6b36a] uppercase">
            {product.badge}
          </span>
          <button
            type="button"
            aria-label={`Wishlist ${product.name}`}
            onClick={() => onToggleWishlist(product.id)}
            className="absolute top-3 right-3 z-10 rounded-full bg-[#061510]/85 px-2.5 py-1 text-xs text-[#f3efe6]"
          >
            {wished ? 'Saved' : 'Save'}
          </button>
          <button type="button" onClick={() => onInspect(product)} className="block w-full">
            <img
              src={imageUrl(product.cardImage)}
              alt={product.name}
              className="aspect-[4/3] w-full object-cover"
            />
          </button>
        </div>

        <h2 className="mt-4 text-lg font-medium">{product.name}</h2>
        <p className="mt-1 text-xs leading-relaxed text-emerald-100/70">{product.tagline}</p>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-semibold text-[#d6b36a]">₹{product.price}</span>
          <span className="text-xs text-emerald-200/50 line-through">₹{product.originalPrice}</span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onInspect(product)}
            className="rounded-full border border-emerald-700/80 px-3 py-1.5 text-xs text-emerald-100"
          >
            Angles
          </button>
          <button
            type="button"
            onClick={() => onBuy(product)}
            className="rounded-full bg-[#d6b36a] px-4 py-1.5 text-xs font-semibold text-[#061510]"
          >
            Buy
          </button>
        </div>
      </div>
    </article>
  );
}
