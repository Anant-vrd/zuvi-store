'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  useMotionValue,
  useSpring,
  useMotionTemplate,
  useVelocity,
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

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.7,
      delay: i * 0.08,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

const cardReveal = {
  hidden: { opacity: 0, y: 36, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export default function ZuviStore() {
  const { items: cartItems, totalItems, subtotal, addToCart, openCart, clearCart } = useCart();

  const { scrollY, scrollYProgress } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, { damping: 50, stiffness: 400 });
  const skewFromVelocity = useTransform(smoothVelocity, [-1200, 0, 1200], [1.2, 0, -1.2]);

  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '8%']);

  // Soft cursor spotlight (desktop)
  const cursorX = useMotionValue(-400);
  const cursorY = useMotionValue(-400);
  const smoothX = useSpring(cursorX, { stiffness: 90, damping: 28, mass: 0.55 });
  const smoothY = useSpring(cursorY, { stiffness: 90, damping: 28, mass: 0.55 });
  const glowBg = useMotionTemplate`radial-gradient(520px circle at ${smoothX}px ${smoothY}px, rgba(230, 201, 122, 0.065), rgba(16, 185, 129, 0.04) 42%, transparent 72%)`;

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [cursorX, cursorY]);

  // Hero scroll choreography
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroSmooth = useSpring(heroProgress, { stiffness: 90, damping: 30 });
  const heroScale = useTransform(heroSmooth, [0, 1], [1, 1.12]);
  const heroY = useTransform(heroSmooth, [0, 1], ['0%', '14%']);
  const heroTextOpacity = useTransform(heroSmooth, [0, 0.55], [1, 0]);
  const heroTextY = useTransform(heroSmooth, [0, 0.6], [0, -32]);

  // Anatomy scroll choreography
  const anatomyRef = useRef<HTMLElement>(null);
  const { scrollYProgress: anatomyProgress } = useScroll({
    target: anatomyRef,
    offset: ['start end', 'end start'],
  });
  const anatomySmooth = useSpring(anatomyProgress, { stiffness: 80, damping: 28 });
  const anatomyScale = useTransform(anatomySmooth, [0, 0.5, 1], [0.92, 1.04, 0.96]);
  const anatomyRotate = useTransform(anatomySmooth, [0, 1], [-4, 4]);

  // Exploded layers scroll choreography
  const layersRef = useRef<HTMLElement>(null);
  const { scrollYProgress: layersProgress } = useScroll({
    target: layersRef,
    offset: ['start end', 'end start'],
  });
  const layerSpread = useTransform(layersProgress, [0.15, 0.65], [0, 1]);
  const layer1Y = useTransform(layerSpread, [0, 1], [28, -14]);
  const layer2Y = useTransform(layerSpread, [0, 1], [12, 0]);
  const layer3Y = useTransform(layerSpread, [0, 1], [-8, 14]);
  const layer4Y = useTransform(layerSpread, [0, 1], [-24, 28]);

  // Campus showcase ref
  const eventRef = useRef<HTMLElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    pincode: '',
    city: '',
  });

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

  const [tiltDeg, setTiltDeg] = useState(0);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [activeGalleryItem, setActiveGalleryItem] = useState<StoreProduct>(featuredRing);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const dragStartX = useRef<number | null>(null);
  const startTilt = useRef<number>(0);

  const [activeVideo, setActiveVideo] = useState('video1.mp4');
  const [videoFramedCircular, setVideoFramedCircular] = useState(true);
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
    if (openDrawerAfter) {
      openCart();
    }
  };

  const openItemGallery = (item: StoreProduct, index = 0) => {
    setActiveGalleryItem(item);
    setGalleryIndex(index);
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartX.current = e.clientX;
    startTilt.current = tiltDeg;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const deltaX = e.clientX - dragStartX.current;
    const clamped = Math.max(-24, Math.min(24, startTilt.current + deltaX * 0.22));
    setTiltDeg(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const movedDistance = Math.abs(e.clientX - dragStartX.current);
    dragStartX.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (movedDistance < 6 && activeHeroRing) {
      openItemGallery(activeHeroRing, 0);
    }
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
    <div className="min-h-screen bg-[#07120e] text-[#eef6f2] font-sans selection:bg-amber-200 selection:text-[#07120e] overflow-x-hidden relative">
      {/* Deep emerald atmospheric background */}
      <motion.div
        style={{ y: bgY }}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 h-[130%]"
          style={{
            background: `
              radial-gradient(ellipse 75% 50% at 50% 10%, rgba(28, 84, 58, 0.45) 0%, transparent 60%),
              radial-gradient(ellipse 65% 45% at 15% 45%, rgba(20, 62, 44, 0.35) 0%, transparent 58%),
              radial-gradient(ellipse 70% 50% at 85% 70%, rgba(16, 52, 38, 0.38) 0%, transparent 62%),
              linear-gradient(180deg, #060f0b 0%, #091712 40%, #0b1c15 75%, #060e0b 100%)
            `,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          }}
        />
      </motion.div>

      {/* Cursor glow — desktop */}
      <div aria-hidden="true" className="hidden md:block fixed inset-0 pointer-events-none z-[1]">
        <motion.div style={{ background: glowBg }} className="absolute inset-0" />
      </div>

      {/* Minimal Floating Header */}
      <header className="fixed top-0 left-0 right-0 z-40 border-b border-white/[0.06] bg-[#07120e]/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <nav className="hidden md:flex items-center gap-7 text-[10px] tracking-[0.2em] uppercase text-emerald-100/60">
            <a href="#anatomy" className="hover:text-amber-200 transition-colors">
              Anatomy
            </a>
            <a href="#craft" className="hover:text-amber-200 transition-colors">
              Craft
            </a>
            <a href="#collections" className="hover:text-amber-200 transition-colors">
              Shop
            </a>
          </nav>

          <a
            href="/"
            className="text-lg sm:text-xl tracking-[0.38em] text-amber-200 font-light uppercase md:absolute md:left-1/2 md:-translate-x-1/2"
          >
            ZUVI
          </a>

          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setIsWishlistOpen(true)}
              className="text-[11px] tracking-wide text-emerald-100/70 hover:text-amber-200 transition-colors"
              aria-label="Open wishlist"
            >
              ♥{wishlistIds.length > 0 && <span className="ml-1 text-amber-200">{wishlistIds.length}</span>}
            </button>

            <button
              type="button"
              onClick={openCart}
              className="text-[10px] tracking-[0.16em] uppercase text-emerald-100/80 hover:text-amber-200 border border-white/15 rounded-full px-3 py-1.5 transition-colors"
            >
              Bag{totalItems > 0 && <span className="ml-1 text-amber-200 font-medium">({totalItems})</span>}
            </button>

            {!authLoading && user ? (
              <button
                type="button"
                onClick={() => {
                  fetchUserOrders(user.uid);
                  setIsOrdersOpen(true);
                }}
                className="hidden sm:inline text-[10px] tracking-[0.16em] uppercase text-emerald-100/60 hover:text-amber-200 transition-colors"
              >
                Orders
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="hidden sm:inline text-[10px] tracking-[0.16em] uppercase text-emerald-100/60 hover:text-amber-200 transition-colors"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 1. CINEMATIC HERO */}
      <section
        ref={heroRef}
        className="relative z-10 min-h-[100svh] flex flex-col justify-end pt-20 pb-10 sm:pb-14 px-4 sm:px-8 max-w-7xl mx-auto"
      >
        <motion.div
          style={{ scale: heroScale, y: heroY }}
          className="absolute inset-0 flex items-center justify-center pointer-events-none px-6"
        >
          <div className="relative w-full max-w-[680px] aspect-square flex items-center justify-center">
            <div className="absolute inset-12 rounded-full bg-emerald-400/[0.08] blur-[120px]" />
            <div className="absolute inset-28 rounded-full bg-amber-200/[0.06] blur-[90px]" />
            <motion.div
              style={{ rotate: tiltDeg }}
              transition={{ type: 'spring', stiffness: 180, damping: 26 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="relative z-10 pointer-events-auto cursor-grab active:cursor-grabbing select-none touch-pan-y"
            >
              <img
                src={imageUrl(activeHeroRing.cardImage)}
                alt={activeHeroRing.name}
                className="w-[78vw] max-w-[520px] max-h-[56vh] object-contain drop-shadow-[0_40px_90px_rgba(0,0,0,0.85)] pointer-events-none"
              />
            </motion.div>
          </div>
        </motion.div>

        <motion.div
          style={{ opacity: heroTextOpacity, y: heroTextY }}
          className="relative z-20 flex flex-col md:flex-row md:items-end justify-between gap-6"
        >
          <div className="max-w-md space-y-4">
            <motion.p
              custom={0}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-[10px] tracking-[0.26em] uppercase text-amber-200/80"
            >
              18K PVD Gold · Anti-Tarnish
            </motion.p>
            <motion.h1
              custom={1}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="font-serif text-4xl sm:text-5xl md:text-6xl leading-[1.04] text-white font-light tracking-tight"
            >
              Golden shine,
              <br />
              <span className="italic text-amber-200/95">built to stay.</span>
            </motion.h1>
            <motion.div
              custom={2}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={() => handleAddItemToCart(activeHeroRing, 1, true)}
                className="bg-amber-200 hover:bg-amber-100 text-[#07120e] text-[11px] font-semibold tracking-[0.12em] uppercase px-6 py-3 rounded-full transition-colors"
              >
                {addedFeedbackId === activeHeroRing.id
                  ? 'Added to Bag'
                  : `Add to Bag · ₹${activeHeroRing.price}`}
              </button>
              <a
                href="#collections"
                className="text-[11px] tracking-[0.14em] uppercase text-emerald-100/80 hover:text-amber-200 border border-white/15 hover:border-amber-200/40 px-5 py-3 rounded-full transition-colors"
              >
                Explore Pieces
              </a>
            </motion.div>
          </div>

          <motion.div
            custom={3}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-start md:items-end gap-2"
          >
            <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
              {ringCatalog.slice(0, 6).map((ring) => {
                const isSelected = ring.id === activeHeroRing.id;
                return (
                  <button
                    key={ring.id}
                    type="button"
                    onClick={() => {
                      setHeroRingId(ring.id);
                      setTiltDeg(0);
                    }}
                    title={ring.name}
                    className={`w-10 h-10 rounded-full overflow-hidden border shrink-0 transition-all bg-[#0b1c15] ${
                      isSelected
                        ? 'border-amber-200 scale-105'
                        : 'border-white/15 opacity-55 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imageUrl(ring.cardImage)}
                      alt={ring.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] tracking-[0.18em] uppercase text-emerald-100/45">
              {activeHeroRing.name} · Drag to tilt · Tap for angles
            </p>
          </motion.div>
        </motion.div>
      </section>

      {/* 2. ANATOMY CALLOUT SECTION */}
      <section
        id="anatomy"
        ref={anatomyRef}
        className="relative z-10 py-24 sm:py-32 px-4 sm:px-8 border-t border-white/[0.06] bg-gradient-to-b from-[#081510] to-[#0b1f17]"
      >
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14 sm:mb-20">
            <p className="text-[10px] tracking-[0.26em] uppercase text-amber-200/75 mb-3">
              The Architecture
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-light text-white tracking-tight">
              Precision in every detail
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-6 items-center">
            <div className="space-y-10 lg:space-y-24 order-2 lg:order-1 lg:text-right">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.6 }}
                className="space-y-1.5"
              >
                <p className="text-xs tracking-[0.18em] uppercase text-amber-200">
                  Vacuum PVD Finish
                </p>
                <p className="text-xs text-emerald-100/60 leading-relaxed max-w-xs lg:ml-auto">
                  18k gold color bonded over surgical steel so daily water, sweat, and perfume never dull the luster.
                </p>
                <div className="hidden lg:block h-px w-20 bg-gradient-to-l from-amber-200/50 to-transparent ml-auto mt-3" />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="space-y-1.5"
              >
                <p className="text-xs tracking-[0.18em] uppercase text-amber-200">
                  Skin-Safe Core
                </p>
                <p className="text-xs text-emerald-100/60 leading-relaxed max-w-xs lg:ml-auto">
                  Hypoallergenic 316L stainless steel base engineered for all-day comfort without green marks.
                </p>
                <div className="hidden lg:block h-px w-20 bg-gradient-to-l from-amber-200/50 to-transparent ml-auto mt-3" />
              </motion.div>
            </div>

            <motion.div
              style={{ scale: anatomyScale, rotate: anatomyRotate }}
              className="order-1 lg:order-2 flex items-center justify-center relative py-6"
            >
              <div className="absolute w-64 h-64 rounded-full bg-emerald-400/[0.09] blur-[75px]" />
              <img
                src={imageUrl(activeHeroRing.cardImage)}
                alt={activeHeroRing.name}
                onClick={() => openItemGallery(activeHeroRing, 0)}
                className="relative z-10 w-64 sm:w-80 object-contain drop-shadow-[0_30px_70px_rgba(0,0,0,0.75)] cursor-pointer"
              />
            </motion.div>

            <div className="space-y-10 lg:space-y-24 order-3">
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.6 }}
                className="space-y-1.5"
              >
                <p className="text-xs tracking-[0.18em] uppercase text-amber-200">
                  Water-Resistant
                </p>
                <p className="text-xs text-emerald-100/60 leading-relaxed max-w-xs">
                  Designed for lectures, commutes, handwashing, and evening plans without removing your stack.
                </p>
                <div className="hidden lg:block h-px w-20 bg-gradient-to-r from-amber-200/50 to-transparent mt-3" />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="space-y-1.5"
              >
                <p className="text-xs tracking-[0.18em] uppercase text-amber-200">
                  Direct Pricing
                </p>
                <p className="text-xs text-emerald-100/60 leading-relaxed max-w-xs">
                  Free delivery on orders ₹{FREE_DELIVERY_THRESHOLD}+ (flat ₹{DELIVERY_FEE_BELOW_THRESHOLD} below), verified instantly via Razorpay.
                </p>
                <div className="hidden lg:block h-px w-20 bg-gradient-to-r from-amber-200/50 to-transparent mt-3" />
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. STORY & METRICS BAND */}
      <section className="relative z-10 py-20 sm:py-28 px-4 sm:px-8 border-t border-white/[0.06] bg-[#0d2219]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.7 }}
            className="rounded-2xl border border-white/[0.08] bg-[#07140f] p-8 sm:p-12 flex items-center justify-center relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(230,201,122,0.08),transparent_65%)]" />
            <img
              src={imageUrl((ringCatalog[1] ?? activeHeroRing).cardImage)}
              alt="Signature ZUVI design"
              className="relative z-10 max-h-64 sm:max-h-80 object-contain drop-shadow-[0_24px_50px_rgba(0,0,0,0.65)]"
            />
          </motion.div>

          <div className="space-y-6">
            <p className="text-[10px] tracking-[0.26em] uppercase text-amber-200/75">
              Our Promise
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-light text-white leading-[1.1]">
              Crafted to outlast
              <br />
              <span className="italic text-amber-200/90">the season.</span>
            </h2>
            <p className="text-sm text-emerald-100/65 leading-relaxed max-w-md">
              Every ZUVI piece is selected for weight, mirror finish, and daily resilience—so you can wear it every day and keep its original tone over time.
            </p>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/10 max-w-md">
              <div>
                <p className="font-serif text-2xl sm:text-3xl text-amber-200 font-light">18k</p>
                <p className="text-[10px] tracking-[0.16em] uppercase text-emerald-100/45 mt-1">
                  PVD Tone
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl sm:text-3xl text-amber-200 font-light">316L</p>
                <p className="text-[10px] tracking-[0.16em] uppercase text-emerald-100/45 mt-1">
                  Steel Core
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl sm:text-3xl text-amber-200 font-light">₹{FREE_DELIVERY_THRESHOLD}</p>
                <p className="text-[10px] tracking-[0.16em] uppercase text-emerald-100/45 mt-1">
                  Free Ship
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. EXPLODED LAYERS */}
      <section
        id="craft"
        ref={layersRef}
        className="relative z-10 py-24 sm:py-32 px-4 sm:px-8 border-t border-white/[0.06] bg-[#081510]"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div className="space-y-4">
            <p className="text-[10px] tracking-[0.26em] uppercase text-amber-200/75">
              Zero Compromise
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-light text-white leading-[1.08]">
              Every layer,
              <br />
              <span className="italic text-amber-200/90">in the open.</span>
            </h2>
            <p className="text-sm text-emerald-100/60 leading-relaxed max-w-sm">
              What makes anti-tarnish jewelry actually hold up is what sits beneath the shine. Four engineered stages keep every ring, pendant, and bracelet bright.
            </p>
          </div>

          <div className="space-y-3">
            {[
              {
                num: '01',
                title: 'Anti-Tarnish Seal Coat',
                desc: 'Invisible protective barrier resisting perfume, humidity, and skin oils.',
                y: layer1Y,
              },
              {
                num: '02',
                title: '18k PVD Gold Layer',
                desc: 'Physical vapor deposition for rich, fade-resistant color depth.',
                y: layer2Y,
              },
              {
                num: '03',
                title: 'Precision Hand Setting',
                desc: 'Low-profile stone prongs and smooth edges that never snag fabrics.',
                y: layer3Y,
              },
              {
                num: '04',
                title: '316L Stainless Foundation',
                desc: 'Hypoallergenic, rust-free structural band built for everyday wear.',
                y: layer4Y,
              },
            ].map((layer) => (
              <motion.div
                key={layer.num}
                style={{ y: layer.y }}
                className="flex items-start gap-4 p-4 sm:p-5 rounded-xl border border-white/[0.08] bg-[#0d2118]/90 backdrop-blur-sm"
              >
                <span className="font-serif text-lg text-amber-200/90 shrink-0">{layer.num}</span>
                <div>
                  <h3 className="text-sm font-medium text-white tracking-wide">{layer.title}</h3>
                  <p className="text-xs text-emerald-100/55 mt-1 leading-relaxed">{layer.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. COLLECTIONS GRID */}
      <section
        id="collections"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-20 sm:py-28 border-t border-white/[0.06]"
      >
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-8% 0px' }}
          transition={{ duration: 0.55 }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-10"
        >
          <div>
            <p className="text-[10px] tracking-[0.26em] uppercase text-amber-200/75 mb-2">
              Curated Edit
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-light text-white tracking-tight">
              Collections
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 py-1.5 rounded-full text-[11px] tracking-[0.08em] uppercase transition-colors shrink-0 ${
                    active
                      ? 'bg-amber-200 text-[#07120e] font-semibold'
                      : 'text-emerald-100/55 hover:text-white border border-transparent hover:border-white/10'
                  }`}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              );
            })}
          </div>
        </motion.div>

        {visibleCategoryItems.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0b1c15]/60 p-12 text-center">
            <p className="font-serif text-2xl text-amber-200/90">
              {CATEGORY_LABELS[selectedCategory]} — Coming Soon
            </p>
            <p className="text-xs text-emerald-100/50 mt-2">
              New anti-tarnish pieces are being staged for this collection.
            </p>
          </div>
        ) : (
          <motion.div
            style={{ skewY: skewFromVelocity }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 origin-center"
          >
            <AnimatePresence mode="popLayout">
              {visibleCategoryItems.map((item, i) => {
                const isWishlisted = wishlistIds.includes(item.id);
                const isAdded = addedFeedbackId === item.id;
                return (
                  <motion.article
                    key={item.id}
                    layout
                    variants={cardReveal}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ delay: Math.min(i * 0.05, 0.25) }}
                    className="group border border-white/[0.07] rounded-2xl bg-[#0c1d16]/75 hover:border-amber-200/25 transition-all overflow-hidden flex flex-col"
                  >
                    <div
                      onClick={() => openItemGallery(item, 0)}
                      className="relative h-60 bg-[#08130f] flex items-center justify-center cursor-pointer overflow-hidden"
                    >
                      <img
                        src={imageUrl(item.cardImage)}
                        alt={item.name}
                        className="max-h-[82%] max-w-[82%] object-contain transition-transform duration-500 group-hover:scale-[1.06]"
                      />
                      {item.badge && (
                        <span className="absolute top-3.5 left-3.5 text-[9px] tracking-[0.14em] uppercase text-amber-200/85 bg-[#07120e]/85 border border-amber-200/15 px-2.5 py-0.5 rounded-full">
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
                        className={`absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center text-sm transition-colors ${
                          isWishlisted
                            ? 'bg-amber-200/20 text-amber-200'
                            : 'bg-[#07120e]/70 text-emerald-100/50 hover:text-amber-200'
                        }`}
                      >
                        {isWishlisted ? '♥' : '♡'}
                      </button>
                    </div>

                    <div className="p-5 flex flex-col flex-1 gap-3">
                      <div>
                        <h3 className="font-serif text-xl text-white font-light leading-snug">
                          {item.name}
                        </h3>
                        <p className="text-xs text-emerald-100/55 mt-1.5 leading-relaxed line-clamp-2">
                          {item.tagline}
                        </p>
                      </div>

                      <div className="mt-auto pt-4 border-t border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-base text-amber-200 font-medium">₹{item.price}</span>
                          <span className="text-[11px] line-through text-emerald-100/30">
                            ₹{item.originalPrice}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {item.angles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => openItemGallery(item, 0)}
                              className="text-[10px] tracking-wide uppercase text-emerald-100/45 hover:text-amber-200 transition-colors px-2 py-1.5"
                            >
                              Angles
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAddItemToCart(item, 1, false)}
                            className="text-[10px] tracking-wide uppercase border border-amber-200/50 text-amber-200 hover:bg-amber-200/15 px-3 py-1.5 rounded-full transition-colors"
                          >
                            {isAdded ? 'Added' : 'Add to Cart'}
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
                            className="text-[10px] font-semibold tracking-wide uppercase bg-amber-200 hover:bg-amber-100 text-[#07120e] px-3.5 py-1.5 rounded-full transition-colors"
                          >
                            Buy
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </section>

      {/* 6. CAMPUS EVENT REELS (Circular Medallion + Widescreen Toggle) */}
      <section
        id="event"
        ref={eventRef}
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-24 border-t border-white/[0.06]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-[10px] tracking-[0.26em] uppercase text-amber-200/75">
              Community
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-light text-white tracking-tight">
              IMS Ghaziabad Showcase
            </h2>
            <p className="text-sm text-emerald-100/60 leading-relaxed max-w-md">
              Over 80 pieces found homes at our campus event. Switch reels, toggle the circular
              medallion, or open full screen.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {['video1.mp4', 'video2.mp4', 'video3.mp4'].map((vid, idx) => (
                <button
                  key={vid}
                  type="button"
                  onClick={() => setActiveVideo(vid)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] tracking-wide transition-colors ${
                    activeVideo === vid
                      ? 'bg-amber-200 text-[#07120e] font-medium'
                      : 'text-emerald-100/55 border border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Reel {idx + 1}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setVideoFramedCircular((prev) => !prev)}
                className="px-3.5 py-1.5 rounded-full text-[11px] tracking-wide text-emerald-100/75 border border-white/15 hover:border-amber-200/40 transition-colors"
              >
                {videoFramedCircular ? 'Widescreen' : 'Circle Frame'}
              </button>
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full text-[11px] tracking-wide text-amber-200/85 border border-amber-200/25 hover:bg-amber-200/10 transition-colors"
              >
                Expand
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex justify-center">
            <div
              className={`relative overflow-hidden border border-amber-200/25 bg-[#08130f] shadow-[0_30px_90px_rgba(0,0,0,0.75)] transition-all duration-500 ${
                videoFramedCircular
                  ? 'w-72 h-72 sm:w-[420px] sm:h-[420px] lg:w-[480px] lg:h-[480px] rounded-full ring-1 ring-emerald-400/20'
                  : 'w-full aspect-video rounded-2xl'
              }`}
            >
              <video
                key={activeVideo}
                src={encodeURI(`/videos/${activeVideo}`)}
                controls
                playsInline
                className="w-full h-full object-cover scale-105"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 7. FINALE */}
      <section className="relative z-10 py-28 sm:py-36 px-4 sm:px-8 border-t border-white/[0.06] bg-gradient-to-b from-[#0a1a14] to-[#050c09]">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <p className="text-[10px] tracking-[0.28em] uppercase text-amber-200/75">
            ZUVI · Anti-Tarnish
          </p>
          <h2 className="font-serif text-4xl sm:text-6xl font-light text-white leading-[1.08]">
            Yours, <span className="italic text-amber-200">when you&apos;re ready.</span>
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/55 max-w-md mx-auto">
            Free delivery on orders ₹{FREE_DELIVERY_THRESHOLD}+ · Flat ₹{DELIVERY_FEE_BELOW_THRESHOLD} below · Secure Razorpay checkout.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleAddItemToCart(activeHeroRing, 1, true)}
              className="bg-amber-200 hover:bg-amber-100 text-[#07120e] text-[11px] font-semibold tracking-[0.14em] uppercase px-7 py-3.5 rounded-full transition-colors"
            >
              Add Signature Piece
            </button>
            <button
              type="button"
              onClick={openCart}
              className="text-[11px] tracking-[0.14em] uppercase text-emerald-100/80 hover:text-amber-200 border border-white/15 hover:border-amber-200/40 px-6 py-3.5 rounded-full transition-colors"
            >
              View Bag ({totalItems})
            </button>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] py-8 bg-[#050c09]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-[10px] tracking-[0.2em] uppercase text-emerald-100/40">
          <span>ZUVI · zuvis.in</span>
          <span>18K PVD · Anti-Tarnish · Free Delivery ₹{FREE_DELIVERY_THRESHOLD}+</span>
        </div>
      </footer>

      <CartDrawer onCheckout={handleCartCheckout} />

      {/* Wishlist Drawer */}
      <AnimatePresence>
        {isWishlistOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
            onClick={() => setIsWishlistOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#0b1c15] border-l border-white/10 h-full p-5 sm:p-6 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70">
                    Saved ({wishlistedItems.length})
                  </p>
                  <h3 className="font-serif text-2xl text-white font-light mt-0.5">Wishlist</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsWishlistOpen(false)}
                  className="text-sm text-emerald-100/50 hover:text-white transition-colors"
                >
                  Close
                </button>
              </div>

              {wishlistedItems.length === 0 ? (
                <p className="text-sm text-emerald-100/50">
                  Nothing saved yet. Tap the heart on any piece to keep it here.
                </p>
              ) : (
                <div className="space-y-3">
                  {wishlistedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-3 rounded-xl border border-white/[0.07] bg-[#07140f]"
                    >
                      <img
                        src={imageUrl(item.cardImage)}
                        alt={item.name}
                        className="w-14 h-14 rounded-lg object-contain bg-[#0c1d16] shrink-0 p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-white truncate">{item.name}</p>
                        <p className="text-xs text-amber-200/85 mt-0.5">₹{item.price}</p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsWishlistOpen(false);
                            handleAddItemToCart(item, 1, true);
                          }}
                          className="text-[10px] border border-amber-200/50 text-amber-200 px-2.5 py-1 rounded-full"
                        >
                          Add Cart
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
                          className="text-[10px] font-medium bg-amber-200 text-[#07120e] px-2.5 py-1 rounded-full"
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(item.id)}
                          className="text-[10px] text-emerald-100/40 hover:text-rose-300 transition-colors"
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

      {/* Gallery Modal */}
      <AnimatePresence>
        {isGalleryOpen && activeGalleryItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsGalleryOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#0b1c15] border border-white/10 rounded-2xl max-w-2xl w-full p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70">
                    {activeGalleryItem.angles[galleryIndex]?.label || 'View'}
                  </p>
                  <h3 className="font-serif text-2xl text-white font-light mt-0.5">
                    {activeGalleryItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGalleryOpen(false)}
                  className="text-sm text-emerald-100/50 hover:text-white transition-colors"
                >
                  Close
                </button>
              </div>

              <div className="h-56 sm:h-72 rounded-xl bg-[#07140f] border border-white/[0.06] flex items-center justify-center p-4 mb-4">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeGalleryItem.angles[galleryIndex]?.file || activeGalleryItem.cardImage}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.25 }}
                    src={imageUrl(
                      activeGalleryItem.angles[galleryIndex]?.file || activeGalleryItem.cardImage
                    )}
                    alt={activeGalleryItem.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </AnimatePresence>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {activeGalleryItem.angles.map((ang, idx) => (
                    <button
                      key={`${ang.file}-${idx}`}
                      type="button"
                      onClick={() => setGalleryIndex(idx)}
                      className={`px-3 py-1.5 rounded-full text-[11px] tracking-wide shrink-0 transition-colors ${
                        galleryIndex === idx
                          ? 'bg-amber-200 text-[#07120e] font-medium'
                          : 'text-emerald-100/55 border border-white/10 hover:text-white'
                      }`}
                    >
                      {ang.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleWishlist(activeGalleryItem.id)}
                    className="text-[11px] text-emerald-100/60 hover:text-amber-200 border border-white/10 px-3 py-2 rounded-full transition-colors"
                  >
                    {wishlistIds.includes(activeGalleryItem.id) ? 'Saved' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = activeGalleryItem;
                      setIsGalleryOpen(false);
                      handleAddItemToCart(item, 1, true);
                    }}
                    className="text-[11px] font-medium border border-amber-200/60 text-amber-200 hover:bg-amber-200/15 px-3.5 py-2 rounded-full transition-colors"
                  >
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = activeGalleryItem;
                      setIsGalleryOpen(false);
                      handleBuyNow({
                        name: item.name,
                        price: item.price,
                        originalPrice: item.originalPrice,
                      });
                    }}
                    className="text-[11px] font-semibold bg-amber-200 hover:bg-amber-100 text-[#07120e] px-4 py-2 rounded-full transition-colors"
                  >
                    Buy · ₹{activeGalleryItem.price}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Video Modal */}
      <AnimatePresence>
        {isVideoModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsVideoModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#0b1c15] border border-white/10 rounded-2xl max-w-3xl w-full p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-lg text-white font-light">IMS Ghaziabad reel</h3>
                <button
                  type="button"
                  onClick={() => setIsVideoModalOpen(false)}
                  className="text-sm text-emerald-100/50 hover:text-white transition-colors"
                >
                  Close
                </button>
              </div>
              <div className="aspect-video rounded-xl overflow-hidden bg-black">
                <video
                  src={encodeURI(`/videos/${activeVideo}`)}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Checkout Modal */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => !isProcessingPayment && setIsCheckoutOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#0b1c15] border border-white/10 rounded-2xl max-w-md w-full p-5 sm:p-6 my-6"
            >
              <div className="flex items-start justify-between mb-5">
                <div>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70">
                    Checkout · Razorpay
                  </p>
                  <h3 className="font-serif text-2xl text-white font-light mt-0.5">
                    {selectedItem.name}
                  </h3>
                  <div className="text-xs text-emerald-100/60 mt-1.5 space-y-0.5">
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
                    <p className="text-sm text-amber-200 font-medium pt-0.5">
                      Total: ₹{checkoutTotal}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isProcessingPayment}
                  onClick={() => setIsCheckoutOpen(false)}
                  className="text-sm text-emerald-100/50 hover:text-white transition-colors disabled:opacity-40"
                >
                  ✕
                </button>
              </div>

              {step === 'form' && (
                <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
                  {!user && (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-white/[0.06] bg-[#07140f] text-xs">
                      <span className="text-emerald-100/55">
                        Sign in to save address &amp; track orders
                      </span>
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        className="shrink-0 bg-amber-200 text-[#07120e] font-medium px-3 py-1.5 rounded-full text-[11px]"
                      >
                        Google
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] tracking-[0.12em] uppercase text-emerald-100/45 mb-1.5">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Your name"
                      className="w-full bg-[#07140f] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] tracking-[0.12em] uppercase text-emerald-100/45 mb-1.5">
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
                      className="w-full bg-[#07140f] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                    />
                    {errors.phone && (
                      <p className="text-[11px] text-rose-300/90 mt-1">{errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] tracking-[0.12em] uppercase text-emerald-100/45 mb-1.5">
                      Delivery address
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Hostel / House, Street, Landmark"
                      className="w-full bg-[#07140f] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] tracking-[0.12em] uppercase text-emerald-100/45 mb-1.5">
                        City
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        placeholder="Ghaziabad"
                        className="w-full bg-[#07140f] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] tracking-[0.12em] uppercase text-emerald-100/45 mb-1.5">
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
                        className="w-full bg-[#07140f] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                      />
                      {errors.pincode && (
                        <p className="text-[11px] text-rose-300/90 mt-1">{errors.pincode}</p>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-emerald-100/40 leading-relaxed pt-0.5">
                    Free delivery on orders ₹{FREE_DELIVERY_THRESHOLD}+; ₹{DELIVERY_FEE_BELOW_THRESHOLD} below.
                    Verified automatically via Razorpay.
                  </p>

                  {paymentError && (
                    <p className="text-[11px] text-rose-300/90 bg-rose-950/30 border border-rose-800/30 rounded-lg px-3 py-2">
                      {paymentError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessingPayment}
                    className="w-full bg-amber-200 hover:bg-amber-100 disabled:opacity-50 text-[#07120e] font-semibold py-3 rounded-full text-sm transition-colors mt-1"
                  >
                    {isProcessingPayment ? 'Opening Razorpay…' : `Pay ₹${checkoutTotal}`}
                  </button>
                </form>
              )}

              {step === 'success' && (
                <div className="text-center space-y-3 py-2">
                  <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70">
                    Payment verified
                  </p>
                  <h4 className="font-serif text-3xl text-white font-light">
                    Thank you, {formData.name}
                  </h4>
                  <p className="text-xs text-emerald-100/50 leading-relaxed font-mono break-all">
                    {selectedItem.name} · Items ₹{selectedItem.price} + Delivery ₹{selectedItem.deliveryFee} = ₹{checkoutTotal}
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
                        className="text-[11px] text-emerald-100/60 border border-white/10 px-4 py-2 rounded-full hover:text-white transition-colors"
                      >
                        My orders
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsCheckoutOpen(false)}
                      className="text-[11px] font-semibold bg-amber-200 text-[#07120e] px-5 py-2 rounded-full"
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

      {/* Orders Drawer */}
      <AnimatePresence>
        {isOrdersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
            onClick={() => setIsOrdersOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#0b1c15] border-l border-white/10 h-full p-5 sm:p-6 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-[10px] tracking-[0.18em] uppercase text-amber-200/70 truncate max-w-[200px]">
                    {user?.email || 'Account'}
                  </p>
                  <h3 className="font-serif text-2xl text-white font-light mt-0.5">Orders</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOrdersOpen(false)}
                  className="text-sm text-emerald-100/50 hover:text-white transition-colors"
                >
                  Close
                </button>
              </div>

              {loadingOrders ? (
                <p className="text-sm text-emerald-100/45">Loading…</p>
              ) : userOrders.length === 0 ? (
                <p className="text-sm text-emerald-100/50">
                  No orders yet. Buy any piece to start checkout.
                </p>
              ) : (
                <div className="space-y-3">
                  {userOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 rounded-xl border border-white/[0.07] bg-[#07140f] space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm text-white font-medium">{ord.productName}</span>
                        <span className="text-amber-200 shrink-0">₹{ord.price}</span>
                      </div>
                      {typeof ord.deliveryFee === 'number' && (
                        <p className="text-emerald-100/40 text-[11px]">
                          Delivery: {ord.deliveryFee === 0 ? 'FREE' : `₹${ord.deliveryFee}`}
                        </p>
                      )}
                      <p className="text-emerald-100/50">
                        Status: <span className="text-amber-200/80">{ord.status}</span>
                      </p>
                      {ord.razorpayOrderId && (
                        <p className="text-emerald-100/35 font-mono break-all text-[10px]">
                          {ord.razorpayOrderId}
                        </p>
                      )}
                      <p className="text-emerald-100/35">
                        {ord.city} · {ord.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
