'use client';

import { useState } from 'react';
import { StoreProduct, imageUrl } from '@/features/products/catalog';
import { useCart } from '@/features/cart/CartContext';

interface ProductCardProps {
  product: StoreProduct;
  wished?: boolean;
  onToggleWishlist?: (id: string) => void;
  onInspect?: (product: StoreProduct) => void;
  onBuy?: (product: StoreProduct) => void;
}

export function ProductCard({
  product,
  wished = false,
  onToggleWishlist,
  onInspect,
  onBuy,
}: ProductCardProps) {
  const { addToCart } = useCart();
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [imgSrc, setImgSrc] = useState(() => imageUrl(product.cardImage));

  const discountPct =
    product.originalPrice > product.price
      ? Math.round(
          ((product.originalPrice - product.price) / product.originalPrice) *
            100
        )
      : 0;

  const handleAddToCart = () => {
    addToCart(product, 1);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1200);
  };

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0b1f1a]/90 transition hover:border-[#e6c97a]/45">
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/50">
          <button
            type="button"
            onClick={() => onInspect?.(product)}
            className="block h-full w-full text-left"
            aria-label={`Inspect ${product.name}`}
          >
            <img
              src={imgSrc}
              alt={product.name}
              loading="lazy"
              onError={() => {
                if (product.angles[0]?.file) {
                  const fallback = imageUrl(product.angles[0].file);
                  if (imgSrc !== fallback) setImgSrc(fallback);
                }
              }}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          </button>

          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {product.badge && (
                <span className="rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#e6c97a] backdrop-blur-sm">
                  {product.badge}
                </span>
              )}
              {discountPct > 0 && (
                <span className="rounded-full bg-[#e6c97a] px-2 py-0.5 text-[10px] font-semibold text-black">
                  {discountPct}% OFF
                </span>
              )}
            </div>

            {onToggleWishlist && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWishlist(product.id);
                }}
                aria-label={
                  wished
                    ? `Remove ${product.name} from wishlist`
                    : `Add ${product.name} to wishlist`
                }
                aria-pressed={wished}
                className="pointer-events-auto z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/75 text-sm backdrop-blur-sm transition hover:bg-black/95"
              >
                <span className={wished ? 'text-[#e6c97a]' : 'text-white/75'}>
                  {wished ? '♥' : '♡'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5 p-4 pb-2">
          <button
            type="button"
            onClick={() => onInspect?.(product)}
            className="text-left"
          >
            <h3 className="line-clamp-1 text-base font-semibold text-white transition group-hover:text-[#e6c97a]">
              {product.name}
            </h3>
          </button>
          <p className="line-clamp-2 text-xs leading-relaxed text-white/65">
            {product.tagline}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-4 pt-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-[#e6c97a]">
              ₹{product.price}
            </span>
            {product.originalPrice > product.price && (
              <span className="text-xs text-white/40 line-through">
                ₹{product.originalPrice}
              </span>
            )}
          </div>

          {onInspect && (
            <button
              type="button"
              onClick={() => onInspect(product)}
              className="text-[11px] font-medium text-white/65 underline-offset-4 hover:text-[#e6c97a] hover:underline"
            >
              Angles ({product.angles.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleAddToCart}
            className="rounded-full border border-[#e6c97a]/65 px-3 py-2 text-xs font-medium text-[#e6c97a] transition hover:bg-[#e6c97a]/15"
          >
            {addedFeedback ? 'Added' : 'Add to Cart'}
          </button>

          <button
            type="button"
            onClick={() => (onBuy ? onBuy(product) : handleAddToCart())}
            className="rounded-full bg-[#e6c97a] px-3 py-2 text-xs font-semibold text-black transition hover:bg-[#d8b863]"
          >
            Buy
          </button>
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
