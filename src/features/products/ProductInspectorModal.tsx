'use client';

import { useEffect, useState } from 'react';
import { StoreProduct, imageUrl } from '@/features/products/catalog';
import { useCart } from '@/features/cart/CartContext';

interface ProductInspectorModalProps {
  product: StoreProduct | null;
  onClose: () => void;
  onBuyNow?: (product: StoreProduct, quantity: number) => void;
}

export function ProductInspectorModal({
  product,
  onClose,
  onBuyNow,
}: ProductInspectorModalProps) {
  const { addToCart } = useCart();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedIndex(0);
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const activeAngle = product.angles[selectedIndex];
  const activeFile = activeAngle?.file ?? product.cardImage;

  const handleAddToCart = () => {
    addToCart(product, quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      onClick={onClose}
    >
      <div
        className="grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-2xl border border-white/15 bg-[#0b1f1a] text-white shadow-2xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col justify-between bg-black/40 p-4">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-black/60">
            <img
              src={imageUrl(activeFile)}
              alt={`${product.name} — ${activeAngle?.label ?? 'View'}`}
              className="h-full w-full object-cover"
            />
          </div>

          {product.angles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.angles.map((angle, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={`${angle.file}-${idx}`}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      isSelected
                        ? 'border-[#e6c97a] bg-[#e6c97a]/15 text-[#e6c97a]'
                        : 'border-white/15 bg-white/5 text-white/75 hover:border-white/35'
                    }`}
                  >
                    <img
                      src={imageUrl(angle.file)}
                      alt={angle.label}
                      className="h-7 w-7 rounded object-cover"
                    />
                    <span>{angle.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-6 p-6">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e6c97a]">
                  {product.category}
                </p>
                <h2 className="mt-1 text-2xl font-semibold text-white">
                  {product.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/75 transition hover:bg-white/10 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-semibold text-[#e6c97a]">
                ₹{product.price}
              </span>
              {product.originalPrice > product.price && (
                <span className="text-sm text-white/45 line-through">
                  ₹{product.originalPrice}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-white/75">
              {product.tagline}
            </p>

            <div className="flex items-center gap-3 pt-2">
              <span className="text-xs uppercase tracking-wider text-white/60">
                Quantity
              </span>
              <div className="inline-flex items-center rounded-full border border-white/20">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3 py-1 text-sm text-white hover:text-[#e6c97a]"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="min-w-[2rem] text-center text-sm font-medium">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="px-3 py-1 text-sm text-white hover:text-[#e6c97a]"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleAddToCart}
              className="rounded-full border border-[#e6c97a] px-5 py-3 text-sm font-semibold text-[#e6c97a] transition hover:bg-[#e6c97a]/15"
            >
              Add to Cart (₹{product.price * quantity})
            </button>

            <button
              type="button"
              onClick={() => {
                if (onBuyNow) {
                  onBuyNow(product, quantity);
                } else {
                  handleAddToCart();
                }
              }}
              className="rounded-full bg-[#e6c97a] px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#d8b863]"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProductInspectorModal;
