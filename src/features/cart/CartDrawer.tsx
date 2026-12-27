'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { imageUrl } from '@/features/products';
import { useCart } from '@/features/cart/CartContext';
import { getDeliveryQuote, FREE_DELIVERY_THRESHOLD } from '@/features/cart/delivery';

interface CartDrawerProps {
  onCheckout?: () => void;
}

export function CartDrawer({ onCheckout }: CartDrawerProps) {
  const {
    items,
    totalItems,
    subtotal,
    isOpen,
    closeCart,
    addToCart,
    removeFromCart,
    clearCart,
  } = useCart();

  const { qualifiesForFree, deliveryFee, remainingForFree, totalWithDelivery } =
    getDeliveryQuote(subtotal);

  const progressPct = Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100));

  const handleQuantityChange = (productId: string, nextQty: number) => {
    const entry = items.find((item) => item.product.id === productId);
    if (!entry) return;

    if (nextQty <= 0) {
      removeFromCart(productId);
      return;
    }

    const delta = nextQty - entry.quantity;
    if (delta !== 0) {
      addToCart(entry.product, delta);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={closeCart}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
            aria-label="Shopping cart"
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0f1c17]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.15em] text-amber-200/70">
                  Bag ({totalItems})
                </p>
                <h2 className="text-xl font-light text-white">Your Cart</h2>
              </div>
              <button
                type="button"
                onClick={closeCart}
                className="text-sm text-emerald-100/60 transition-colors hover:text-white"
              >
                Close
              </button>
            </div>

            {/* Free delivery meter */}
            <div className="border-b border-white/[0.06] bg-[#0a1410]/70 px-5 py-3">
              <p className="text-xs text-amber-200/90">
                {items.length === 0
                  ? `Free delivery on orders ₹${FREE_DELIVERY_THRESHOLD}+ (₹50 below)`
                  : qualifiesForFree
                    ? `Unlocked: Free delivery (₹${FREE_DELIVERY_THRESHOLD}+)`
                    : `Add ₹${remainingForFree} more for free delivery (₹50 fee applies)`}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-amber-200 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Items */}
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm text-emerald-100/55">Your cart is empty.</p>
                  <button
                    type="button"
                    onClick={closeCart}
                    className="mt-4 rounded-full border border-amber-200/50 px-4 py-2 text-xs text-amber-200 transition-colors hover:bg-amber-200/10"
                  >
                    Continue browsing
                  </button>
                </div>
              ) : (
                items.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="flex gap-3 rounded-xl border border-white/[0.07] bg-[#0a1410]/70 p-3"
                  >
                    <img
                      src={imageUrl(product.cardImage)}
                      alt={product.name}
                      className="h-16 w-16 shrink-0 rounded-lg bg-[#0c1612] object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-medium text-white">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(product.id)}
                          className="text-[11px] text-emerald-100/45 hover:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-amber-200/85">
                        ₹{product.price * quantity}{' '}
                        <span className="text-emerald-100/40">(₹{product.price} each)</span>
                      </p>

                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(product.id, quantity - 1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 text-xs text-white hover:border-amber-200/60"
                        >
                          −
                        </button>
                        <span className="min-w-5 text-center text-xs text-white">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 text-xs text-white hover:border-amber-200/60"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div className="space-y-3 border-t border-white/[0.08] bg-[#0a1410]/90 px-5 py-4">
                <div className="space-y-1.5 text-xs text-emerald-100/70">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="text-white">₹{subtotal}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery</span>
                    <span className={deliveryFee === 0 ? 'text-amber-200' : 'text-white'}>
                      {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-medium text-white">
                    <span>Total</span>
                    <span className="text-amber-200">₹{totalWithDelivery}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="rounded-full border border-white/15 px-4 py-2.5 text-xs text-emerald-100/65 transition-colors hover:text-white"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeCart();
                      onCheckout?.();
                    }}
                    className="flex-1 rounded-full bg-amber-200 px-5 py-2.5 text-xs font-semibold text-[#0c1612] transition-colors hover:bg-amber-100"
                  >
                    Checkout · ₹{totalWithDelivery}
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default CartDrawer;
