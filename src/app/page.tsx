'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  AnimatePresence,
} from 'framer-motion';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, googleProvider, db } from '@/lib/firebase';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  catalogItems,
  imageUrl,
  type CategoryName,
  type StoreProduct,
} from '@/features/products';
import { useCart } from '@/features/cart/CartContext';
import { CartDrawer } from '@/features/cart/CartDrawer';
import {
  FREE_DELIVERY_THRESHOLD,
  DELIVERY_FEE_BELOW_THRESHOLD,
  getDeliveryQuote,
} from '@/features/cart/delivery';
import { JewelryViewer360 } from '@/components/JewelryViewer360';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface OrderRecord {
  id: string;
  productName: string;
  subtotal?: number;
  deliveryFee?: number;
  price: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: string;
  city: string;
  pincode: string;
  createdAt?: { seconds?: number };
}

interface CheckoutItem {
  name: string;
  price: number;
  originalPrice: number;
  deliveryFee: number;
  itemsSummary?: { id: string; name: string; quantity: number; price: number }[];
}

const MERCHANT_NAME = 'ZUVI Jewelry';
const WISHLIST_STORAGE_KEY = 'zuvi_wishlist_ids_v1';
const LOGO_SRC = '/images/zuvi-logo.jpg';

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function BlendedZuviLogo({ className = 'h-9 w-auto sm:h-10' }: { className?: string }) {
  return (
    <span className="relative inline-flex items-center justify-center px-3 py-1">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full bg-[#07120e]/90 blur-md"
      />
      <span
        className="relative inline-flex items-center justify-center overflow-hidden"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 74% 68% at 50% 50%, #000 42%, rgba(0,0,0,0.65) 70%, transparent 100%)',
          maskImage:
            'radial-gradient(ellipse 74% 68% at 50% 50%, #000 42%, rgba(0,0,0,0.65) 70%, transparent 100%)',
        }}
      >
        <img
          src={LOGO_SRC}
          alt="ZUVI — Made to Be Seen"
          className={`${className} object-contain mix-blend-lighten brightness-95 contrast-125 saturate-110`}
        />
      </span>
    </span>
  );
}

export default function ZuviStore() {
  const { items: cartItems, totalItems, subtotal, addToCart, openCart, clearCart } = useCart();

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroSmooth = useSpring(heroProgress, { stiffness: 100, damping: 28 });
  const heroImageY = useTransform(heroSmooth, [0, 1], ['0%', '12%']);
  const heroTextOpacity = useTransform(heroSmooth, [0, 0.6], [1, 0]);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);
  const [copyrightYear, setCopyrightYear] = useState(2026);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    pincode: '',
    city: '',
  });

  useEffect(() => {
    setCopyrightYear(new Date().getFullYear());
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setWishlistIds(parsed.filter((v): v is string => typeof v === 'string'));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const persistWishlist = async (nextIds: string[], currentUser: User | null) => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(nextIds));
    } catch {
      // ignore
    }
    if (currentUser) {
      try {
        await setDoc(
          doc(db, 'users', currentUser.uid),
          { wishlist: nextIds, updatedAt: serverTimestamp() },
          { merge: true }
        );
      } catch (err) {
        console.error('Failed to sync wishlist:', err);
      }
    }
  };

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      void persistWishlist(next, user);
      return next;
    });
  };

  const fetchUserOrders = async (uid: string) => {
    setLoadingOrders(true);
    try {
      const q = query(collection(db, 'orders'), where('userId', '==', uid));
      const snap = await getDocs(q);
      const list: OrderRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setUserOrders(list);
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        try {
          const profileRef = doc(db, 'users', currentUser.uid);
          const profileSnap = await getDoc(profileRef);
          if (profileSnap.exists()) {
            const saved = profileSnap.data();
            setFormData((prev) => ({
              name: saved.name || currentUser.displayName || prev.name,
              phone: saved.phone || prev.phone,
              address: saved.address || prev.address,
              city: saved.city || prev.city,
              pincode: saved.pincode || prev.pincode,
            }));
            if (Array.isArray(saved.wishlist)) {
              const cloudIds = saved.wishlist.filter((v): v is string => typeof v === 'string');
              setWishlistIds((localPrev) => {
                const merged = Array.from(new Set([...localPrev, ...cloudIds]));
                try {
                  localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(merged));
                } catch {
                  // ignore
                }
                return merged;
              });
            }
          } else if (currentUser.displayName) {
            setFormData((prev) => ({ ...prev, name: currentUser.displayName || prev.name }));
          }
          await fetchUserOrders(currentUser.uid);
        } catch (err) {
          console.error('Profile load error:', err);
        }
      } else {
        setUserOrders([]);
      }
    });

    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Google sign-in failed:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setIsOrdersOpen(false);
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const [selectedCategory, setSelectedCategory] = useState<CategoryName>('RINGS');

  const ringCatalog = useMemo(
    () => catalogItems.filter((item) => item.category === 'RINGS'),
    []
  );
  const visibleCategoryItems = useMemo(
    () => catalogItems.filter((item) => item.category === selectedCategory),
    [selectedCategory]
  );
  const wishlistedItems = useMemo(
    () => catalogItems.filter((item) => wishlistIds.includes(item.id)),
    [wishlistIds]
  );

  const featuredRing = ringCatalog[0] ?? catalogItems[0];
  const [heroRingId, setHeroRingId] = useState<string>(featuredRing?.id ?? '');
  const activeHeroRing = ringCatalog.find((r) => r.id === heroRingId) ?? featuredRing;

  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [galleryMode, setGalleryMode] = useState<'angles' | '360'>('360');
  const [activeGalleryItem, setActiveGalleryItem] = useState<StoreProduct>(featuredRing);
  const [galleryIndex, setGalleryIndex] = useState(0);

  const [activeVideo, setActiveVideo] = useState('video1.mp4');
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const defaultPrice = activeHeroRing?.price ?? 349;
  const [selectedItem, setSelectedItem] = useState<CheckoutItem>({
    name: activeHeroRing?.name ?? 'Imperial Emerald Ring',
    price: defaultPrice,
    originalPrice: activeHeroRing?.originalPrice ?? 599,
    deliveryFee: getDeliveryQuote(defaultPrice).deliveryFee,
  });
  const [errors, setErrors] = useState<{ phone?: string; pincode?: string }>({});
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [completedPayment, setCompletedPayment] = useState<{
    razorpayOrderId: string;
    razorpayPaymentId: string;
  } | null>(null);

  const checkoutTotal = selectedItem.price + selectedItem.deliveryFee;

  const handleAddItemToCart = (product: StoreProduct, qty = 1, openDrawerAfter = false) => {
    addToCart(product, qty);
    setAddedFeedbackId(product.id);
    window.setTimeout(() => {
      setAddedFeedbackId((prev) => (prev === product.id ? null : prev));
    }, 1200);
    if (openDrawerAfter) openCart();
  };

  const openItemGallery = (
    item: StoreProduct,
    index = 0,
    mode: 'angles' | '360' = '360'
  ) => {
    setActiveGalleryItem(item);
    setGalleryIndex(index);
    setGalleryMode(mode);
    setIsGalleryOpen(true);
  };

  const handleBuyNow = (
    item: Omit<CheckoutItem, 'deliveryFee'> & { deliveryFee?: number } = {
      name: activeHeroRing?.name ?? 'Imperial Emerald Ring',
      price: activeHeroRing?.price ?? 349,
      originalPrice: activeHeroRing?.originalPrice ?? 599,
    }
  ) => {
    setSelectedItem({
      ...item,
      deliveryFee: item.deliveryFee ?? getDeliveryQuote(item.price).deliveryFee,
    });
    setErrors({});
    setPaymentError('');
    setCompletedPayment(null);
    setIsProcessingPayment(false);
    setStep('form');
    setIsCheckoutOpen(true);
  };

  const handleCartCheckout = () => {
    if (cartItems.length === 0) return;

    const originalTotal = cartItems.reduce(
      (sum, entry) => sum + entry.product.originalPrice * entry.quantity,
      0
    );
    const summaryLabel =
      cartItems.length === 1
        ? `${cartItems[0].product.name} × ${cartItems[0].quantity}`
        : `ZUVI Cart (${totalItems} items)`;

    handleBuyNow({
      name: summaryLabel,
      price: subtotal,
      originalPrice: Math.max(originalTotal, subtotal),
      deliveryFee: getDeliveryQuote(subtotal).deliveryFee,
      itemsSummary: cartItems.map((entry) => ({
        id: entry.product.id,
        name: entry.product.name,
        quantity: entry.quantity,
        price: entry.product.price,
      })),
    });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: { phone?: string; pincode?: string } = {};
    if (!/^\d{10}$/.test(formData.phone)) {
      newErrors.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (!/^\d{6}$/.test(formData.pincode)) {
      newErrors.pincode = 'Enter a valid 6-digit pincode.';
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setPaymentError('');

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!keyId) {
      setPaymentError('Razorpay key is not configured.');
      return;
    }

    setIsProcessingPayment(true);

    try {
      if (user) {
        try {
          await setDoc(
            doc(db, 'users', user.uid),
            {
              name: formData.name,
              phone: formData.phone,
              address: formData.address,
              city: formData.city,
              pincode: formData.pincode,
              email: user.email,
              wishlist: wishlistIds,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          console.error('Error saving address:', err);
        }
      }

      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        setPaymentError('Could not load Razorpay. Check your network and try again.');
        setIsProcessingPayment(false);
        return;
      }

      const orderRes = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: checkoutTotal,
          subtotal: selectedItem.price,
          deliveryFee: selectedItem.deliveryFee,
          itemTitle: selectedItem.name,
          items: selectedItem.itemsSummary,
          customerName: formData.name.trim(),
          customerEmail: user?.email || '',
          customerPhone: formData.phone.trim(),
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.orderId) {
        setPaymentError(orderData.error || 'Could not create order.');
        setIsProcessingPayment(false);
        return;
      }

      const razorpayPopup = new window.Razorpay({
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: MERCHANT_NAME,
        description: selectedItem.name,
        order_id: orderData.orderId,
        prefill: {
          name: formData.name.trim(),
          email: user?.email || '',
          contact: formData.phone.trim(),
        },
        notes: {
          address: `${formData.address.trim()}, ${formData.city.trim()} - ${formData.pincode.trim()}`,
          deliveryFee: String(selectedItem.deliveryFee),
        },
        theme: {
          color: '#10241c',
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(response),
            });
            const verifyData = await verifyRes.json();

            if (!verifyRes.ok || !verifyData.verified) {
              setPaymentError(
                verifyData.error || 'Payment verification failed. Please contact support.'
              );
              setIsProcessingPayment(false);
              return;
            }

            if (user) {
              await addDoc(collection(db, 'orders'), {
                userId: user.uid,
                customerEmail: user.email,
                customerName: formData.name.trim(),
                phone: formData.phone.trim(),
                address: formData.address.trim(),
                city: formData.city.trim(),
                pincode: formData.pincode.trim(),
                productName: selectedItem.name,
                items: selectedItem.itemsSummary ?? null,
                subtotal: selectedItem.price,
                deliveryFee: selectedItem.deliveryFee,
                price: checkoutTotal,
                paymentMethod: 'razorpay',
                paymentStatus: 'paid',
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                status: 'Paid & Confirmed',
                createdAt: serverTimestamp(),
              });
              await fetchUserOrders(user.uid);
            }

            if (selectedItem.itemsSummary && selectedItem.itemsSummary.length > 0) {
              clearCart();
            }

            setCompletedPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
            });
            setIsProcessingPayment(false);
            setStep('success');
          } catch (verifyErr) {
            console.error('Error verifying or saving order:', verifyErr);
            setPaymentError(
              'Payment completed, but order recording failed. Keep your Payment ID and contact support.'
            );
            setIsProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaymentError('Payment window was closed.');
            setIsProcessingPayment(false);
          },
        },
      });

      razorpayPopup.on('payment.failed', (failResp: Record<string, unknown>) => {
        const errObj = (failResp?.error as { description?: string } | undefined) || {};
        setPaymentError(errObj.description || 'Payment failed. Please try again.');
        setIsProcessingPayment(false);
      });

      razorpayPopup.open();
    } catch (err) {
      console.error('Razorpay checkout error:', err);
      setPaymentError('Unable to start checkout right now.');
      setIsProcessingPayment(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07120e] text-[#e8f1ec] selection:bg-amber-200/30 selection:text-amber-100">
      {/* Top bar */}
      <div className="border-b border-emerald-400/15 bg-[#050d0a] px-4 py-2 text-center text-[11px] tracking-wide text-emerald-100/80">
        Free delivery on orders ₹{FREE_DELIVERY_THRESHOLD}+
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-emerald-400/15 bg-[#07120e]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <nav className="hidden items-center gap-6 text-[13px] text-emerald-100/70 md:flex">
            <a href="#collections" className="hover:text-amber-200">
              Shop
            </a>
            <a href="#story" className="hover:text-amber-200">
              Story
            </a>
            <a href="#craft" className="hover:text-amber-200">
              Details
            </a>
          </nav>

          <a href="/" aria-label="ZUVI Home" className="absolute left-1/2 -translate-x-1/2">
            <BlendedZuviLogo className="h-9 w-auto sm:h-10" />
          </a>

          <div className="ml-auto flex items-center gap-4 sm:gap-5">
            {!authLoading && user ? (
              <button
                type="button"
                onClick={() => {
                  fetchUserOrders(user.uid);
                  setIsOrdersOpen(true);
                }}
                className="hidden text-[13px] text-emerald-100/70 hover:text-amber-200 sm:block"
              >
                Account
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="hidden text-[13px] text-emerald-100/70 hover:text-amber-200 sm:block"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsWishlistOpen(true)}
              aria-label="Wishlist"
              className="text-[15px] text-amber-200/80 hover:text-amber-100"
            >
              ♡
              {wishlistIds.length > 0 && (
                <span className="ml-0.5 align-top text-[11px]">{wishlistIds.length}</span>
              )}
            </button>
            <button
              type="button"
              onClick={openCart}
              className="text-[13px] text-emerald-50 hover:text-amber-200"
            >
              Bag ({totalItems})
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero — deep emerald radial */}
        <section
          ref={heroRef}
          className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#134e37_0%,#0b1f17_55%,#07120e_100%)] text-[#f2f7f4]"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
            <motion.div style={{ opacity: heroTextOpacity }} className="relative z-10 order-2 lg:order-1">
              <p className="mb-3 text-[12px] uppercase tracking-[0.2em] text-amber-200/80">
                ZUVI · Anti-tarnish everyday
              </p>
              <h1 className="font-serif text-[clamp(2.75rem,6vw,4.75rem)] font-normal leading-[1.05] tracking-tight">
                A golden
                <br />
                kind of
                <br />
                <span className="italic text-amber-200">everyday.</span>
              </h1>
              <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-emerald-100/70">
                Premium anti-tarnish pieces with an 18K PVD gold finish. Built for real days, not just occasions.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href="#collections"
                  className="inline-flex h-11 items-center bg-amber-200 px-6 text-[12px] font-semibold tracking-wide text-[#07120e] transition hover:bg-amber-100"
                >
                  Shop the collection
                </a>
                {activeHeroRing && (
                  <button
                    type="button"
                    onClick={() => openItemGallery(activeHeroRing, 0, '360')}
                    className="inline-flex h-11 items-center border border-emerald-300/35 px-5 text-[12px] tracking-wide text-emerald-100 transition hover:border-amber-200 hover:text-amber-200"
                  >
                    View in 360°
                  </button>
                )}
              </div>
              <div className="mt-10 flex flex-wrap gap-x-5 gap-y-1 text-[11px] tracking-wide text-emerald-200/55">
                <span>18K PVD</span>
                <span>·</span>
                <span>316L steel</span>
                <span>·</span>
                <span>Made to be seen</span>
              </div>
            </motion.div>

            <div className="relative order-1 flex min-h-[320px] items-center justify-center lg:order-2 lg:min-h-[480px]">
              <div className="absolute inset-[8%] rounded-full bg-[#0f3828]/80 ring-1 ring-emerald-400/20" />
              {activeHeroRing && (
                <motion.div
                  style={{ y: heroImageY }}
                  className="relative z-10 flex w-full cursor-pointer items-center justify-center"
                  onClick={() => openItemGallery(activeHeroRing, 0, '360')}
                >
                  <img
                    src={imageUrl(activeHeroRing.cardImage)}
                    alt={activeHeroRing.name}
                    className="max-h-[360px] w-[75%] object-contain drop-shadow-[0_28px_42px_rgba(0,0,0,0.65)] sm:max-h-[440px] lg:max-h-[500px]"
                    draggable={false}
                  />
                </motion.div>
              )}
              <div className="absolute bottom-2 right-0 z-20 flex max-w-[90%] gap-1.5 overflow-x-auto pb-1">
                {ringCatalog.slice(0, 6).map((ring) => (
                  <button
                    key={ring.id}
                    type="button"
                    onClick={() => setHeroRingId(ring.id)}
                    aria-label={`View ${ring.name}`}
                    className={`h-11 w-11 shrink-0 overflow-hidden rounded-full border bg-[#0d241b] p-1 transition ${
                      ring.id === activeHeroRing?.id
                        ? 'border-amber-200 ring-1 ring-amber-200/50'
                        : 'border-emerald-400/20 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imageUrl(ring.cardImage)}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <section className="border-y border-emerald-400/15 bg-[#0b1c15]">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-5 text-center sm:grid-cols-4 sm:px-6 lg:px-8">
            {[
              ['Considered design', 'Quiet silhouettes'],
              ['Everyday comfort', 'Light to wear'],
              ['18K PVD finish', 'Anti-tarnish shine'],
              ['Easy gifting', 'Ready to send'],
            ].map(([title, sub]) => (
              <div key={title}>
                <p className="text-[13px] font-medium text-emerald-50">{title}</p>
                <p className="mt-0.5 text-[11px] text-emerald-200/55">{sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Collections */}
        <section id="collections" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mb-8 flex flex-col gap-5 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-[12px] uppercase tracking-[0.18em] text-amber-200/75">
                Find your piece
              </p>
              <h2 className="font-serif text-4xl tracking-tight text-white sm:text-5xl">
                The collection
              </h2>
            </div>
            <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 px-3.5 py-2 text-[12px] transition ${
                    selectedCategory === category
                      ? 'bg-amber-200 font-medium text-[#07120e]'
                      : 'border border-emerald-400/20 bg-[#0b1c15] text-emerald-100/70 hover:border-amber-200/50 hover:text-amber-200'
                  }`}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              ))}
            </div>
          </div>

          {visibleCategoryItems.length === 0 ? (
            <div className="border border-emerald-400/15 bg-[#0b1c15] px-6 py-16 text-center">
              <p className="font-serif text-2xl text-amber-200">
                {CATEGORY_LABELS[selectedCategory]} — coming soon
              </p>
              <p className="mt-2 text-sm text-emerald-100/60">A new edit is on its way.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 sm:gap-y-12 lg:grid-cols-3">
              {visibleCategoryItems.map((item) => {
                const isWishlisted = wishlistIds.includes(item.id);
                const isAdded = addedFeedbackId === item.id;
                return (
                  <article key={item.id} className="group min-w-0">
                    <div
                      onClick={() => openItemGallery(item, 0, '360')}
                      className="relative flex aspect-[4/5] cursor-pointer items-center justify-center overflow-hidden border border-emerald-400/15 bg-[#0d241b]"
                    >
                      <img
                        src={imageUrl(item.cardImage)}
                        alt={item.name}
                        className="relative z-10 max-h-[78%] max-w-[78%] object-contain transition duration-500 group-hover:scale-[1.04]"
                      />
                      {item.badge && (
                        <span className="absolute left-2.5 top-2.5 z-20 border border-amber-200/30 bg-[#07120e]/90 px-2 py-0.5 text-[10px] tracking-wide text-amber-200">
                          {item.badge}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWishlist(item.id);
                        }}
                        aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                        className="absolute right-2.5 top-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-emerald-400/20 bg-[#07120e]/90 text-base text-amber-200 transition hover:border-amber-200"
                      >
                        {isWishlisted ? '♥' : '♡'}
                      </button>
                    </div>
                    <div className="pt-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-lg leading-snug text-white sm:text-xl">
                          {item.name}
                        </h3>
                        <span className="shrink-0 pt-0.5 text-sm text-amber-200">₹{item.price}</span>
                      </div>
                      {item.tagline && (
                        <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-emerald-100/60">
                          {item.tagline}
                        </p>
                      )}
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddItemToCart(item, 1, false)}
                          className="flex-1 border border-emerald-300/30 py-2 text-[11px] tracking-wide text-emerald-100 transition hover:border-amber-200 hover:text-amber-200"
                        >
                          {isAdded ? 'Added' : 'Add to bag'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleBuyNow({
                              name: item.name,
                              price: item.price,
                              originalPrice: item.originalPrice,
                            })
                          }
                          className="flex-1 bg-amber-200 py-2 text-[11px] font-medium tracking-wide text-[#07120e] transition hover:bg-amber-100"
                        >
                          Buy now
                        </button>
                      </div>
                      {item.originalPrice > item.price && (
                        <p className="mt-1.5 text-[11px] text-emerald-200/45">
                          <span className="line-through">₹{item.originalPrice}</span>
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Story */}
        <section id="story" className="border-y border-emerald-400/15 bg-[#0b1c15] text-[#f2f7f4]">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-8">
            <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden border border-emerald-400/15 bg-[#0f3828] sm:min-h-[420px]">
              <img
                src={imageUrl((ringCatalog[1] ?? activeHeroRing)?.cardImage)}
                alt="ZUVI jewellery"
                className="relative z-10 max-h-[320px] max-w-[70%] object-contain"
              />
            </div>
            <div className="max-w-md">
              <p className="mb-3 text-[12px] uppercase tracking-[0.18em] text-amber-200/80">
                About ZUVI
              </p>
              <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-5xl">
                The beauty is
                <br />
                <span className="italic text-amber-200">in the details.</span>
              </h2>
              <p className="mt-5 text-[15px] leading-relaxed text-emerald-100/70">
                Anti-tarnish jewellery that stays luminous through daily wear. Warm 18K PVD gold
                tone over a 316L stainless steel core.
              </p>
              <div className="mt-8 grid grid-cols-2 gap-6 border-t border-emerald-400/15 pt-6">
                <div>
                  <p className="font-serif text-2xl text-amber-200">18K</p>
                  <p className="mt-1 text-[11px] tracking-wide text-emerald-100/55">PVD gold tone</p>
                </div>
                <div>
                  <p className="font-serif text-2xl text-amber-200">316L</p>
                  <p className="mt-1 text-[11px] tracking-wide text-emerald-100/55">Stainless steel</p>
                </div>
              </div>
              <a
                href="#craft"
                className="mt-8 inline-block border-b border-amber-200/50 pb-1 text-[12px] tracking-wide text-amber-200 transition hover:border-white hover:text-white"
              >
                See the details →
              </a>
            </div>
          </div>
        </section>

        {/* Craft */}
        <section id="craft" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto mb-10 max-w-xl text-center">
            <p className="mb-2 text-[12px] uppercase tracking-[0.18em] text-amber-200/80">
              Why ZUVI
            </p>
            <h2 className="font-serif text-4xl tracking-tight text-white sm:text-5xl">
              Made for every day
            </h2>
          </div>
          <div className="grid gap-px bg-emerald-400/15 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['18K PVD finish', 'A rich anti-tarnish golden tone through physical vapour deposition.'],
              ['316L stainless steel', 'A durable core that holds up to daily wear.'],
              ['Easy to style', 'Silhouettes that work with what you already own.'],
              ['Fair pricing', 'Considered design without the markup.'],
            ].map(([title, desc]) => (
              <div key={title} className="bg-[#07120e] px-6 py-8">
                <h3 className="font-serif text-xl text-white">{title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-emerald-100/60">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Community / video */}
        <section id="event" className="border-y border-emerald-400/15 bg-[#0b1c15]">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8">
            <div>
              <p className="mb-2 text-[12px] uppercase tracking-[0.18em] text-amber-200/80">
                In the real world
              </p>
              <h2 className="font-serif text-3xl leading-tight tracking-tight text-white sm:text-4xl">
                A moment with
                <br />
                our community
              </h2>
              <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-emerald-100/65">
                Campus showcase and the people who showed up.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['video1.mp4', 'video2.mp4', 'video3.mp4'].map((vid, idx) => (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setActiveVideo(vid)}
                    className={`px-3 py-1.5 text-[11px] tracking-wide transition ${
                      activeVideo === vid
                        ? 'bg-amber-200 font-medium text-[#07120e]'
                        : 'border border-emerald-400/20 text-emerald-100/70 hover:border-amber-200/50'
                    }`}
                  >
                    Film 0{idx + 1}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(true)}
                  className="px-3 py-1.5 text-[11px] tracking-wide text-amber-200 hover:underline"
                >
                  Full screen
                </button>
              </div>
            </div>
            <div className="relative aspect-video overflow-hidden border border-emerald-400/15 bg-[#050d0a]">
              <video
                key={activeVideo}
                src={encodeURI(`/videos/${activeVideo}`)}
                controls
                playsInline
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="px-4 py-20 text-center sm:px-6 sm:py-24">
          <p className="mb-3 text-[12px] uppercase tracking-[0.18em] text-amber-200/80">
            Your next piece
          </p>
          <h2 className="font-serif text-4xl leading-tight tracking-tight text-white sm:text-5xl">
            A little shine.
            <br />
            <span className="italic text-amber-200">A lot of you.</span>
          </h2>
          <a
            href="#collections"
            className="mt-8 inline-flex h-11 items-center bg-amber-200 px-7 text-[12px] font-semibold tracking-wide text-[#07120e] transition hover:bg-amber-100"
          >
            Shop the collection
          </a>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-emerald-400/15 bg-[#050d0a] text-[#e8f1ec]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <BlendedZuviLogo className="h-8 w-auto sm:h-9" />
            <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-emerald-100/55">
              Anti-tarnish jewellery for the days that make you, you.
            </p>
          </div>
          <div>
            <p className="mb-3 text-[11px] uppercase tracking-wide text-amber-200/80">Explore</p>
            <div className="flex flex-col gap-2 text-[13px] text-emerald-100/70">
              <a href="#collections" className="hover:text-amber-200">
                Shop
              </a>
              <a href="#story" className="hover:text-amber-200">
                Story
              </a>
              <a href="#craft" className="hover:text-amber-200">
                Details
              </a>
            </div>
          </div>
          <div>
            <p className="mb-3 text-[11px] uppercase tracking-wide text-amber-200/80">Essentials</p>
            <p className="text-[13px] leading-relaxed text-emerald-100/60">
              18K PVD · 316L steel
              <br />
              Free delivery on ₹{FREE_DELIVERY_THRESHOLD}+
              <br />
              Secure checkout with Razorpay
            </p>
          </div>
        </div>
        <div className="border-t border-emerald-400/10 px-4 py-4 text-center text-[11px] tracking-wide text-emerald-100/40">
          © {copyrightYear} ZUVI · zuvis.in
        </div>
      </footer>

      <CartDrawer onCheckout={handleCartCheckout} />

      {/* Wishlist drawer */}
      <AnimatePresence>
        {isWishlistOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
            onClick={() => setIsWishlistOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md overflow-y-auto border-l border-emerald-400/15 bg-[#0b1c15] p-5 sm:p-6"
            >
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-amber-200/75">
                    Saved ({wishlistedItems.length})
                  </p>
                  <h3 className="mt-0.5 font-serif text-2xl font-light text-white">Wishlist</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsWishlistOpen(false)}
                  className="text-sm text-emerald-100/55 hover:text-white"
                >
                  Close
                </button>
              </div>

              {wishlistedItems.length === 0 ? (
                <p className="text-sm text-emerald-100/55">
                  Nothing saved yet. Tap the heart on any piece.
                </p>
              ) : (
                <div className="space-y-3">
                  {wishlistedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-lg border border-emerald-400/15 bg-[#07140f] p-3"
                    >
                      <img
                        src={imageUrl(item.cardImage)}
                        alt={item.name}
                        className="h-14 w-14 shrink-0 rounded bg-[#0d241b] object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-white">{item.name}</p>
                        <p className="mt-0.5 text-xs text-amber-200">₹{item.price}</p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setIsWishlistOpen(false);
                            handleAddItemToCart(item, 1, true);
                          }}
                          className="rounded-full border border-amber-200/50 px-2.5 py-1 text-[10px] text-amber-200"
                        >
                          Bag
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsWishlistOpen(false);
                            handleBuyNow({
                              name: item.name,
                              price: item.price,
                              originalPrice: item.originalPrice,
                            });
                          }}
                          className="rounded-full bg-amber-200 px-2.5 py-1 text-[10px] font-medium text-[#07120e]"
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(item.id)}
                          className="text-[10px] text-emerald-100/45 hover:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Gallery + 360 modal */}
      <AnimatePresence>
        {isGalleryOpen && activeGalleryItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setIsGalleryOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-emerald-400/15 bg-[#0b1c15] p-5 sm:p-6"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-amber-200/75">
                    {galleryMode === '360'
                      ? '360° view'
                      : activeGalleryItem.angles[galleryIndex]?.label || 'View'}
                  </p>
                  <h3 className="mt-0.5 font-serif text-2xl font-light text-white">
                    {activeGalleryItem.name}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGalleryMode((m) => (m === '360' ? 'angles' : '360'))}
                    className="rounded-full border border-amber-200/40 px-3 py-1.5 text-[11px] tracking-wide text-amber-200 hover:bg-amber-200/10"
                  >
                    {galleryMode === '360' ? 'Angles' : '360°'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGalleryOpen(false)}
                    className="text-sm text-emerald-100/55 hover:text-white"
                  >
                    Close
                  </button>
                </div>
              </div>

              {galleryMode === '360' ? (
                <div className="mb-4">
                  <JewelryViewer360
                    product={activeGalleryItem}
                    onAddToCart={(item) => {
                      setIsGalleryOpen(false);
                      handleAddItemToCart(item, 1, true);
                    }}
                    onBuyNow={(item) => {
                      setIsGalleryOpen(false);
                      handleBuyNow({
                        name: item.name,
                        price: item.price,
                        originalPrice: item.originalPrice,
                      });
                    }}
                  />
                </div>
              ) : (
                <>
                  <div className="mb-4 flex h-56 items-center justify-center rounded-lg border border-emerald-400/15 bg-[#07140f] p-4 sm:h-72">
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={
                          activeGalleryItem.angles[galleryIndex]?.file ||
                          activeGalleryItem.cardImage
                        }
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        src={imageUrl(
                          activeGalleryItem.angles[galleryIndex]?.file ||
                            activeGalleryItem.cardImage
                        )}
                        alt={activeGalleryItem.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </AnimatePresence>
                  </div>
                  <div className="mb-4 flex gap-1.5 overflow-x-auto">
                    {activeGalleryItem.angles.map((ang, idx) => (
                      <button
                        key={`${ang.file}-${idx}`}
                        type="button"
                        onClick={() => setGalleryIndex(idx)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] tracking-wide transition ${
                          galleryIndex === idx
                            ? 'bg-amber-200 font-medium text-[#07120e]'
                            : 'border border-emerald-400/20 text-emerald-100/60 hover:text-white'
                        }`}
                      >
                        {ang.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => toggleWishlist(activeGalleryItem.id)}
                  className="rounded-full border border-emerald-400/20 px-3 py-2 text-[11px] text-emerald-100/65 hover:text-amber-200"
                >
                  {wishlistIds.includes(activeGalleryItem.id) ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsGalleryOpen(false);
                    handleAddItemToCart(activeGalleryItem, 1, true);
                  }}
                  className="rounded-full border border-amber-200/60 px-3.5 py-2 text-[11px] font-medium text-amber-200 hover:bg-amber-200/10"
                >
                  Add to bag
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsGalleryOpen(false);
                    handleBuyNow({
                      name: activeGalleryItem.name,
                      price: activeGalleryItem.price,
                      originalPrice: activeGalleryItem.originalPrice,
                    });
                  }}
                  className="rounded-full bg-amber-200 px-4 py-2 text-[11px] font-semibold text-[#07120e] hover:bg-amber-100"
                >
                  Buy · ₹{activeGalleryItem.price}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Video modal */}
      <AnimatePresence>
        {isVideoModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
            onClick={() => setIsVideoModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl rounded-xl border border-emerald-400/15 bg-[#0b1c15] p-4 sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg font-light text-white">Campus reel</h3>
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(false)}
                  className="text-sm text-emerald-100/55 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="aspect-video overflow-hidden rounded-lg bg-black">
                <video
                  src={encodeURI(`/videos/${activeVideo}`)}
                  controls
                  autoPlay
                  playsInline
                  className="h-full w-full object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Checkout modal */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => !isProcessingPayment && setIsCheckoutOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="my-6 w-full max-w-md rounded-xl border border-emerald-400/15 bg-[#0b1c15] p-5 sm:p-6"
            >
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-amber-200/75">
                    Checkout · Razorpay
                  </p>
                  <h3 className="mt-0.5 font-serif text-2xl font-light text-white">
                    {selectedItem.name}
                  </h3>
                  <div className="mt-1.5 space-y-0.5 text-xs text-emerald-100/60">
                    <p>
                      Items: ₹{selectedItem.price}{' '}
                      <span className="line-through text-emerald-100/25">
                        ₹{selectedItem.originalPrice}
                      </span>
                    </p>
                    <p>
                      Delivery:{' '}
                      {selectedItem.deliveryFee === 0 ? (
                        <span className="text-amber-200">FREE (₹{FREE_DELIVERY_THRESHOLD}+)</span>
                      ) : (
                        <span>₹{selectedItem.deliveryFee}</span>
                      )}
                    </p>
                    <p className="pt-0.5 text-sm font-medium text-amber-200">
                      Total: ₹{checkoutTotal}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isProcessingPayment}
                  onClick={() => setIsCheckoutOpen(false)}
                  className="text-sm text-emerald-100/55 hover:text-white disabled:opacity-40"
                >
                  ✕
                </button>
              </div>

              {step === 'form' && (
                <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
                  {!user && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-400/15 bg-[#07140f] p-3 text-xs">
                      <span className="text-emerald-100/60">
                        Sign in to save address &amp; track orders
                      </span>
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        className="shrink-0 rounded-full bg-amber-200 px-3 py-1.5 text-[11px] font-medium text-[#07120e]"
                      >
                        Google
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-emerald-100/50">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Your name"
                      className="w-full rounded-lg border border-emerald-400/15 bg-[#07140f] px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:border-amber-200/50 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-emerald-100/50">
                      Mobile (10 digits)
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                        })
                      }
                      placeholder="9876543210"
                      className="w-full rounded-lg border border-emerald-400/15 bg-[#07140f] px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:border-amber-200/50 focus:outline-none"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-[11px] text-rose-300/90">{errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-emerald-100/50">
                      Delivery address
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Hostel / House, Street, Landmark"
                      className="w-full rounded-lg border border-emerald-400/15 bg-[#07140f] px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:border-amber-200/50 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-emerald-100/50">
                        City
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        placeholder="Ghaziabad"
                        className="w-full rounded-lg border border-emerald-400/15 bg-[#07140f] px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:border-amber-200/50 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-emerald-100/50">
                        Pincode
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.pincode}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                          })
                        }
                        placeholder="201001"
                        className="w-full rounded-lg border border-emerald-400/15 bg-[#07140f] px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:border-amber-200/50 focus:outline-none"
                      />
                      {errors.pincode && (
                        <p className="mt-1 text-[11px] text-rose-300/90">{errors.pincode}</p>
                      )}
                    </div>
                  </div>

                  <p className="pt-0.5 text-[11px] leading-relaxed text-emerald-100/45">
                    Free delivery on ₹{FREE_DELIVERY_THRESHOLD}+; ₹{DELIVERY_FEE_BELOW_THRESHOLD}{' '}
                    below. Paid securely via Razorpay.
                  </p>

                  {paymentError && (
                    <p className="rounded-lg border border-rose-800/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300/90">
                      {paymentError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessingPayment}
                    className="mt-1 w-full rounded-full bg-amber-200 py-3 text-sm font-semibold text-[#07120e] transition hover:bg-amber-100 disabled:opacity-50"
                  >
                    {isProcessingPayment ? 'Opening Razorpay…' : `Pay ₹${checkoutTotal}`}
                  </button>
                </form>
              )}

              {step === 'success' && (
                <div className="space-y-3 py-2 text-center">
                  <p className="text-[11px] uppercase tracking-wide text-amber-200/75">
                    Payment verified
                  </p>
                  <h4 className="font-serif text-3xl font-light text-white">
                    Thank you, {formData.name}
                  </h4>
                  <p className="break-all font-mono text-xs leading-relaxed text-emerald-100/55">
                    {selectedItem.name} · Items ₹{selectedItem.price} + Delivery ₹
                    {selectedItem.deliveryFee} = ₹{checkoutTotal}
                    <br />
                    Order: {completedPayment?.razorpayOrderId}
                    <br />
                    Payment: {completedPayment?.razorpayPaymentId}
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-3">
                    {user && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCheckoutOpen(false);
                          setIsOrdersOpen(true);
                        }}
                        className="rounded-full border border-emerald-400/20 px-4 py-2 text-[11px] text-emerald-100/70 hover:text-white"
                      >
                        My orders
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsCheckoutOpen(false)}
                      className="rounded-full bg-amber-200 px-5 py-2 text-[11px] font-semibold text-[#07120e]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Orders drawer */}
      <AnimatePresence>
        {isOrdersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
            onClick={() => setIsOrdersOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md overflow-y-auto border-l border-emerald-400/15 bg-[#0b1c15] p-5 sm:p-6"
            >
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <p className="max-w-[200px] truncate text-[11px] uppercase tracking-wide text-amber-200/75">
                    {user?.email || 'Account'}
                  </p>
                  <h3 className="mt-0.5 font-serif text-2xl font-light text-white">Orders</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOrdersOpen(false)}
                  className="text-sm text-emerald-100/55 hover:text-white"
                >
                  Close
                </button>
              </div>

              {loadingOrders ? (
                <p className="text-sm text-emerald-100/50">Loading…</p>
              ) : userOrders.length === 0 ? (
                <p className="text-sm text-emerald-100/55">No orders yet.</p>
              ) : (
                <div className="space-y-3">
                  {userOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="space-y-1.5 rounded-lg border border-emerald-400/15 bg-[#07140f] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-white">{ord.productName}</span>
                        <span className="shrink-0 text-amber-200">₹{ord.price}</span>
                      </div>
                      {typeof ord.deliveryFee === 'number' && (
                        <p className="text-[11px] text-emerald-100/45">
                          Delivery: {ord.deliveryFee === 0 ? 'FREE' : `₹${ord.deliveryFee}`}
                        </p>
                      )}
                      <p className="text-emerald-100/55">
                        Status: <span className="text-amber-200/85">{ord.status}</span>
                      </p>
                      {ord.razorpayOrderId && (
                        <p className="break-all font-mono text-[10px] text-emerald-100/40">
                          {ord.razorpayOrderId}
                        </p>
                      )}
                      <p className="text-emerald-100/40">
                        {ord.city} · {ord.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="mt-6 w-full rounded-full border border-emerald-400/20 py-2 text-[12px] text-emerald-100/60 hover:text-white"
                >
                  Sign out
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
