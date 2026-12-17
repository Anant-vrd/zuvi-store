'use client';

import React, { useState, useRef, useEffect } from 'react';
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

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface ProductAngle {
  file: string;
  label: string;
}

type CategoryName = 'RINGS' | 'EARINGS' | 'JUMKA' | 'BRACELTS' | 'PENDANTS';

interface StoreProduct {
  id: string;
  category: CategoryName;
  name: string;
  price: number;
  originalPrice: number;
  badge: string;
  tagline: string;
  cardImage: string;
  angles: ProductAngle[];
}

interface OrderRecord {
  id: string;
  productName: string;
  price: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: string;
  city: string;
  pincode: string;
  createdAt?: { seconds?: number };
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
  hidden: { opacity: 0, y: 36 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      delay: i * 0.06,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

const cardReveal = {
  hidden: { opacity: 0, y: 40, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export default function ZuviStore() {
  const { scrollY, scrollYProgress } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, { damping: 50, stiffness: 400 });
  const skewFromVelocity = useTransform(smoothVelocity, [-1200, 0, 1200], [1.5, 0, -1.5]);

  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '10%']);

  // Soft cursor spotlight (desktop)
  const cursorX = useMotionValue(-400);
  const cursorY = useMotionValue(-400);
  const smoothX = useSpring(cursorX, { stiffness: 90, damping: 28, mass: 0.55 });
  const smoothY = useSpring(cursorY, { stiffness: 90, damping: 28, mass: 0.55 });
  const glowBg = useMotionTemplate`radial-gradient(420px circle at ${smoothX}px ${smoothY}px, rgba(212, 175, 55, 0.06), rgba(52, 120, 85, 0.04) 40%, transparent 72%)`;

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [cursorX, cursorY]);

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroSmooth = useSpring(heroProgress, { stiffness: 100, damping: 30 });

  const heroTextY = useTransform(heroSmooth, [0, 1], ['0%', '-18%']);
  const heroTextOpacity = useTransform(heroSmooth, [0, 0.6, 1], [1, 0.85, 0.3]);
  const heroProductY = useTransform(heroSmooth, [0, 1], ['0%', '22%']);
  const heroProductScale = useTransform(heroSmooth, [0, 1], [1, 0.9]);
  const heroProductOpacity = useTransform(heroSmooth, [0, 0.75, 1], [1, 0.9, 0.4]);

  const proofRef = useRef<HTMLElement>(null);
  const { scrollYProgress: proofProgress } = useScroll({
    target: proofRef,
    offset: ['start end', 'end start'],
  });
  const proofSmooth = useSpring(proofProgress, { stiffness: 90, damping: 28 });
  const proofOpacity = useTransform(proofSmooth, [0, 0.2, 0.8, 1], [0.3, 1, 1, 0.4]);
  const proofY = useTransform(proofSmooth, [0, 0.3, 0.7, 1], [40, 0, 0, -20]);

  const eventRef = useRef<HTMLElement>(null);
  const { scrollYProgress: eventProgress } = useScroll({
    target: eventRef,
    offset: ['start end', 'end start'],
  });
  const eventSmooth = useSpring(eventProgress, { stiffness: 90, damping: 28 });
  const eventVideoScale = useTransform(eventSmooth, [0, 0.35, 0.65, 1], [0.94, 1, 1, 0.96]);
  const eventVideoOpacity = useTransform(eventSmooth, [0, 0.25, 0.75, 1], [0.4, 1, 1, 0.5]);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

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

  const categories: CategoryName[] = ['RINGS', 'EARINGS', 'JUMKA', 'BRACELTS', 'PENDANTS'];
  const [selectedCategory, setSelectedCategory] = useState<CategoryName>('RINGS');

  const catalogItems: StoreProduct[] = [
    {
      id: 'imperial-emerald',
      category: 'RINGS',
      name: 'Imperial Emerald Ring',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Pear & baguette emeralds in 18k PVD gold over steel. Built for daily wear.',
      cardImage: '360 Gold Emerald Ring Rotation.gif',
      angles: [
        { file: '360 Gold Emerald Ring Rotation.gif', label: '360°' },
        { file: 'Emerald-Set Gold Ring on Velvet.png', label: 'Front' },
        { file: 'Emerald and Gold Ring on Velvet.png', label: 'Side' },
        { file: 'Emerald Gold Ring on Velvet.png', label: 'Band' },
      ],
    },
    {
      id: 'baguette-cluster',
      category: 'RINGS',
      name: 'Baguette Cluster Ring',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Stepped baguette clusters with pavé accents in durable 18k PVD gold.',
      cardImage: 'Rotating Gold Diamond Ring Grid.gif',
      angles: [
        { file: 'Rotating Gold Diamond Ring Grid.gif', label: '360°' },
        { file: 'Stepped Gold Baguette Ring on Green Velvet.png', label: 'Velvet' },
        { file: 'Baguette Cluster Gold Ring.png', label: 'Studio' },
        { file: 'Gold Ring on Emerald Velvet.png', label: 'Profile' },
      ],
    },
    {
      id: 'golden-double-wrap',
      category: 'RINGS',
      name: 'Golden Double-Wrap',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Multi-row pavé spiral with marquise and baguette stones.',
      cardImage: 'Golden Double-Wrap Ring on Green Velvet-1.png',
      angles: [
        { file: 'Golden Double-Wrap Ring on Green Velvet-1.png', label: 'Studio' },
        { file: 'Rotating Diamond Ring on Velvet.gif', label: '360°' },
      ],
    },
    {
      id: 'pave-crossover-cuff',
      category: 'RINGS',
      name: 'Pavé Crossover Cuff',
      price: 350,
      originalPrice: 999,
      badge: 'Multi-angle',
      tagline: 'Intertwined open cuff lined with pavé stones over stainless steel.',
      cardImage: 'Gold Pav Crossover Ring on Green Velvet.png',
      angles: [
        { file: 'Gold Pav Crossover Ring on Green Velvet.png', label: 'Velvet' },
        { file: 'Golden Diamond Cuff on Emerald Velvet.png', label: 'Cuff' },
        { file: 'Intertwined Gold Diamond Ring on Emerald Velvet.png', label: 'Weave' },
      ],
    },
    {
      id: 'woven-gold-open',
      category: 'RINGS',
      name: 'Woven Gold Open Ring',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Multi-band crossover with open adjustable fit and 18k PVD shine.',
      cardImage: 'Animated Gold Open Ring Rotation Grid.gif',
      angles: [
        { file: 'Animated Gold Open Ring Rotation Grid.gif', label: '360°' },
        { file: 'Gold Multi-Band Ring on Emerald Velvet.png', label: 'Sheet' },
        { file: 'Gold Crossover Ring on Green Satin.png', label: 'Worn' },
      ],
    },
    {
      id: 'butterfly-solitaire',
      category: 'RINGS',
      name: 'Butterfly Pavé Ring',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Pavé butterfly motif with teardrop stone in warm 18k PVD gold.',
      cardImage: 'Rotating Gold Butterfly Ring on Velvet.gif',
      angles: [
        { file: 'Rotating Gold Butterfly Ring on Velvet.gif', label: '360°' },
        { file: 'Butterfly Gold Ring on Emerald Velvet.png', label: 'Front' },
        { file: 'Pear Gemstone Butterfly Ring on Velvet.png', label: 'Pear' },
        { file: 'Golden Butterfly Teardrop Ring on Velvet.png', label: 'Side' },
      ],
    },
    {
      id: 'crown-leaf-solitaire',
      category: 'RINGS',
      name: 'Crown Leaf Solitaire',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Raised center stone above sculpted leaf and pavé gallery work.',
      cardImage: 'Rotating Gold Ring on Emerald Velvet (2).gif',
      angles: [
        { file: 'Rotating Gold Ring on Emerald Velvet (2).gif', label: '360°' },
        { file: 'Four-View Gold Leaf Ring on Velvet.png', label: '4-View' },
      ],
    },
    {
      id: 'fan-cluster',
      category: 'RINGS',
      name: 'Fan Cluster Ring',
      price: 350,
      originalPrice: 999,
      badge: '360°',
      tagline: 'Dual fan-cut clusters along a pavé-lined 18k PVD gold band.',
      cardImage: 'Gold Fan-Cluster Ring Rotation (1).gif',
      angles: [
        { file: 'Gold Fan-Cluster Ring Rotation (1).gif', label: '360°' },
        { file: 'Golden Sunburst Ring on Forest Velvet.png', label: 'Forest' },
        { file: 'Ornate Gold Ring on Emerald Velvet.png', label: 'Side' },
      ],
    },
    {
      id: 'emerald-twin-band',
      category: 'RINGS',
      name: 'Emerald Twin-Stone Band',
      price: 350,
      originalPrice: 999,
      badge: 'Multi-angle',
      tagline: 'Clean gold band with emerald-toned stones for everyday styling.',
      cardImage: 'Gold Ring on Forest Green Velvet-3.png',
      angles: [
        { file: 'Gold Ring on Forest Green Velvet-3.png', label: 'Velvet' },
        { file: 'ring1.jpeg', label: 'Angle 1' },
        { file: 'ring2.jpeg', label: 'Angle 2' },
        { file: 'ring3.jpeg', label: 'Angle 3' },
        { file: 'ring4.jpeg', label: 'Angle 4' },
      ],
    },
    {
      id: 'emerald-drop-earrings',
      category: 'EARINGS',
      name: 'Emerald Drop Earrings',
      price: 350,
      originalPrice: 999,
      badge: '18K PVD',
      tagline: 'Lightweight anti-tarnish drops in 18k PVD gold over stainless steel.',
      cardImage: 'earring-emerald-drop.png',
      angles: [{ file: 'earring-emerald-drop.png', label: 'Drop' }],
    },
    {
      id: 'baguette-stud-earrings',
      category: 'EARINGS',
      name: 'Baguette Cluster Studs',
      price: 350,
      originalPrice: 999,
      badge: 'Anti-tarnish',
      tagline: 'Crisp baguette-cut studs finished in vacuum-plated 18k gold.',
      cardImage: 'earring-baguette-studs.png',
      angles: [{ file: 'earring-baguette-studs.png', label: 'Stud' }],
    },
    {
      id: 'imperial-emerald-jumka',
      category: 'JUMKA',
      name: 'Imperial Emerald Jumka',
      price: 399,
      originalPrice: 1199,
      badge: 'Campus',
      tagline: 'Modern anti-tarnish dome jumka in 18k PVD gold over steel.',
      cardImage: 'jumka-imperial-emerald.png',
      angles: [{ file: 'jumka-imperial-emerald.png', label: 'Front' }],
    },
    {
      id: 'sunburst-gold-jumka',
      category: 'JUMKA',
      name: 'Sunburst Gold Jumka',
      price: 399,
      originalPrice: 1199,
      badge: '18K PVD',
      tagline: 'Detailed gold-tone jumka that keeps its shine without tarnishing.',
      cardImage: 'jumka-sunburst-gold.png',
      angles: [{ file: 'jumka-sunburst-gold.png', label: 'Front' }],
    },
    {
      id: 'crossover-pave-bracelet',
      category: 'BRACELTS',
      name: 'Crossover Pavé Bracelet',
      price: 449,
      originalPrice: 1299,
      badge: '18K PVD',
      tagline: 'Sleek anti-tarnish wrist piece with pavé shimmer over steel core.',
      cardImage: 'bracelet-crossover-pave.png',
      angles: [{ file: 'bracelet-crossover-pave.png', label: 'Wrist' }],
    },
    {
      id: 'woven-gold-bracelet',
      category: 'BRACELTS',
      name: 'Woven Multi-Band Bracelet',
      price: 449,
      originalPrice: 1299,
      badge: 'Anti-tarnish',
      tagline: 'Layered gold-tone chain for everyday stack or solo wear.',
      cardImage: 'bracelet-woven-gold.png',
      angles: [{ file: 'bracelet-woven-gold.png', label: 'Chain' }],
    },
    {
      id: 'gold-vine-hand-bracelet',
      category: 'BRACELTS',
      name: 'Gold Vine Hand Bracelet',
      price: 449,
      originalPrice: 1299,
      badge: 'Multi-angle',
      tagline: 'Botanical vine hand bracelet and floral hathphool styling.',
      cardImage: 'Gold Vine Hand Bracelet on Emerald Velvet.png',
      angles: [
        { file: 'Gold Vine Hand Bracelet on Emerald Velvet.png', label: 'Velvet' },
        { file: 'Gold Floral Hathphool on Green Velvet.png', label: 'Floral' },
      ],
    },
    {
      id: 'emerald-heart-hand-chain',
      category: 'BRACELTS',
      name: 'Emerald Heart Hand Chain',
      price: 449,
      originalPrice: 1299,
      badge: 'Multi-angle',
      tagline: 'Delicate hand chain with emerald heart motifs for daily wear.',
      cardImage: 'Elegant Emerald Heart Hand Chain Jewelry-2.png',
      angles: [
        { file: 'Elegant Emerald Heart Hand Chain Jewelry-2.png', label: 'Portrait' },
        { file: 'Emerald Heart Gold Hand Chain-1.png', label: 'Chain' },
      ],
    },
    {
      id: 'emerald-velvet-hand-harness',
      category: 'BRACELTS',
      name: 'Emerald Velvet Hand Harness',
      price: 449,
      originalPrice: 1299,
      badge: 'Multi-angle',
      tagline: 'Structured gold hand harness crafted for durable daily shine.',
      cardImage: 'Emerald Velvet Gold Hand Harness-1.png',
      angles: [
        { file: 'Emerald Velvet Gold Hand Harness-1.png', label: 'Harness' },
        { file: 'Elegant Gold Hand Chain Portrait-2.png', label: 'Portrait' },
      ],
    },
    {
      id: 'teardrop-pave-pendant',
      category: 'PENDANTS',
      name: 'Teardrop Pavé Pendant',
      price: 350,
      originalPrice: 999,
      badge: '18K PVD',
      tagline: 'Everyday anti-tarnish neck pendant in rich 18k PVD gold.',
      cardImage: 'pendant-teardrop-pave.png',
      angles: [{ file: 'pendant-teardrop-pave.png', label: 'Necklace' }],
    },
    {
      id: 'crown-leaf-pendant',
      category: 'PENDANTS',
      name: 'Crown Leaf Pendant',
      price: 350,
      originalPrice: 999,
      badge: 'Anti-tarnish',
      tagline: 'Sculpted leaf and crystal pendant built for campus wear.',
      cardImage: 'pendant-crown-leaf.png',
      angles: [{ file: 'pendant-crown-leaf.png', label: 'Pendant' }],
    },
  ];

  const ringCatalog = catalogItems.filter((item) => item.category === 'RINGS');
  const visibleCategoryItems = catalogItems.filter((item) => item.category === selectedCategory);
  const wishlistedItems = catalogItems.filter((item) => wishlistIds.includes(item.id));

  const featuredRing = ringCatalog[0];
  const [heroRingId, setHeroRingId] = useState<string>(featuredRing.id);
  const activeHeroRing = ringCatalog.find((r) => r.id === heroRingId) ?? featuredRing;

  const [tiltDeg, setTiltDeg] = useState(0);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [activeGalleryItem, setActiveGalleryItem] = useState<StoreProduct>(featuredRing);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const dragStartX = useRef<number | null>(null);
  const startTilt = useRef<number>(0);

  const [activeVideo, setActiveVideo] = useState('video1.mp4');
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState({
    name: activeHeroRing.name,
    price: activeHeroRing.price,
    originalPrice: activeHeroRing.originalPrice,
  });
  const [errors, setErrors] = useState<{ phone?: string; pincode?: string }>({});
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [completedPayment, setCompletedPayment] = useState<{
    razorpayOrderId: string;
    razorpayPaymentId: string;
  } | null>(null);

  const getImageUrl = (fileName: string) => encodeURI(`/images/${fileName}`);

  const openItemGallery = (item: StoreProduct, index = 0) => {
    setActiveGalleryItem(item);
    setGalleryIndex(index);
    setIsGalleryOpen(true);
  };

  const handleBuyNow = (
    item = {
      name: activeHeroRing.name,
      price: activeHeroRing.price,
      originalPrice: activeHeroRing.originalPrice,
    }
  ) => {
    setSelectedItem(item);
    setErrors({});
    setPaymentError('');
    setCompletedPayment(null);
    setIsProcessingPayment(false);
    setStep('form');
    setIsCheckoutOpen(true);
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
    if (movedDistance < 6) {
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
          amount: selectedItem.price,
          itemTitle: selectedItem.name,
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
        },
        theme: {
          color: '#1a2e24',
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
                price: selectedItem.price,
                paymentMethod: 'razorpay',
                paymentStatus: 'paid',
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                status: 'Paid & Confirmed',
                createdAt: serverTimestamp(),
              });
              await fetchUserOrders(user.uid);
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

  const categoryLabel = (c: CategoryName) => {
    const map: Record<CategoryName, string> = {
      RINGS: 'Rings',
      EARINGS: 'Earrings',
      JUMKA: 'Jhumkas',
      BRACELTS: 'Bracelets',
      PENDANTS: 'Pendants',
    };
    return map[c];
  };

  return (
    <div className="min-h-screen bg-[#0a1511] text-[#f0f7f3] font-sans selection:bg-amber-300/80 selection:text-[#0c1612] overflow-x-hidden relative">
      {/* Atmospheric depth field — layered light, no ripples */}
      <motion.div
        style={{ y: bgY }}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      >
        {/* Base gradient */}
        <div
          className="absolute inset-0 h-[130%]"
          style={{
            background: `
              radial-gradient(ellipse 80% 55% at 12% 18%, rgba(36, 95, 68, 0.42) 0%, transparent 58%),
              radial-gradient(ellipse 70% 50% at 88% 28%, rgba(28, 78, 56, 0.32) 0%, transparent 55%),
              radial-gradient(ellipse 90% 60% at 50% 95%, rgba(18, 55, 40, 0.55) 0%, transparent 60%),
              linear-gradient(165deg, #0a1511 0%, #0e1c16 35%, #0b1813 70%, #08120e 100%)
            `,
          }}
        />

        {/* Slow drifting emerald bloom — top left */}
        <motion.div
          animate={{
            x: ['-6%', '8%', '-6%'],
            y: ['0%', '12%', '0%'],
            scale: [1, 1.08, 1],
          }}
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -left-[10%] top-[8%] w-[55vw] max-w-[640px] h-[45vh] rounded-full bg-emerald-500/[0.07] blur-[100px]"
        />

        {/* Slow drifting teal bloom — mid right */}
        <motion.div
          animate={{
            x: ['5%', '-8%', '5%'],
            y: ['0%', '-10%', '0%'],
            scale: [1, 1.06, 1],
          }}
          transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -right-[8%] top-[38%] w-[50vw] max-w-[560px] h-[40vh] rounded-full bg-teal-400/[0.06] blur-[110px]"
        />

        {/* Soft gold accent — lower center */}
        <motion.div
          animate={{
            opacity: [0.35, 0.55, 0.35],
            scale: [1, 1.12, 1],
          }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute left-1/2 -translate-x-1/2 bottom-[5%] w-[40vw] max-w-[480px] h-[30vh] rounded-full bg-amber-300/[0.04] blur-[90px]"
        />

        {/* Fine grain overlay for depth */}
        <div
          className="absolute inset-0 opacity-[0.035] mix-blend-overlay"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          }}
        />
      </motion.div>

      {/* Cursor spotlight — desktop only */}
      <div aria-hidden="true" className="hidden md:block fixed inset-0 pointer-events-none z-[1]">
        <motion.div style={{ background: glowBg }} className="absolute inset-0" />
      </div>

      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0c1612]/90 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="text-xl sm:text-2xl tracking-[0.2em] text-amber-200 font-medium">
              ZUVI
            </a>
            <span className="hidden sm:inline text-[10px] tracking-[0.15em] uppercase text-emerald-200/50 border-l border-white/10 pl-3">
              Anti-tarnish
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-8 text-[11px] tracking-[0.12em] uppercase text-emerald-100/60">
            <a href="#collections" className="hover:text-amber-200 transition-colors">
              Shop
            </a>
            <a href="#proof" className="hover:text-amber-200 transition-colors">
              Why ZUVI
            </a>
            <a href="#event" className="hover:text-amber-200 transition-colors">
              Campus
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsWishlistOpen(true)}
              className="text-[11px] tracking-wide text-emerald-100/70 hover:text-amber-200 transition-colors px-2 py-1.5"
            >
              ♡ {wishlistIds.length > 0 && <span className="text-amber-200">{wishlistIds.length}</span>}
            </button>

            {!authLoading && user ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    fetchUserOrders(user.uid);
                    setIsOrdersOpen(true);
                  }}
                  className="text-[11px] tracking-wide text-emerald-100/70 hover:text-amber-200 transition-colors px-2 py-1.5 hidden sm:inline"
                >
                  Orders
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-[11px] tracking-wide text-emerald-100/50 hover:text-amber-200 transition-colors px-2 py-1.5 hidden md:inline"
                  title={user.email || undefined}
                >
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="text-[11px] tracking-wide text-emerald-100/70 hover:text-amber-200 transition-colors px-2 py-1.5"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                handleBuyNow({
                  name: activeHeroRing.name,
                  price: activeHeroRing.price,
                  originalPrice: activeHeroRing.originalPrice,
                })
              }
              className="bg-amber-200 hover:bg-amber-100 text-[#0c1612] text-[11px] sm:text-xs font-medium tracking-wide px-3.5 sm:px-4 py-2 rounded-full transition-colors"
            >
              Order · ₹{activeHeroRing.price}
            </button>
          </div>
        </div>
      </header>

      <section
        ref={heroRef}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-12 sm:pb-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <motion.div
            style={{ y: heroTextY, opacity: heroTextOpacity }}
            className="order-2 lg:order-1 space-y-6"
          >
            <motion.p
              custom={0}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-[11px] tracking-[0.2em] uppercase text-amber-200/80"
            >
              Launch pricing · From ₹{activeHeroRing.price}
            </motion.p>

            <motion.h1
              custom={1}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-3xl sm:text-4xl md:text-[2.75rem] leading-[1.15] text-white font-light tracking-tight"
            >
              Jewelry that holds
              <br />
              <span className="text-amber-200/90">its finish</span>
            </motion.h1>

            <motion.p
              custom={2}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="text-sm sm:text-base text-emerald-100/65 leading-relaxed max-w-md"
            >
              18k PVD gold over stainless steel. Water-resistant, skin-safe, and made for
              everyday campus and work wear — without the tarnish.
            </motion.p>

            <motion.div
              custom={3}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={() =>
                  handleBuyNow({
                    name: activeHeroRing.name,
                    price: activeHeroRing.price,
                    originalPrice: activeHeroRing.originalPrice,
                  })
                }
                className="bg-amber-200 hover:bg-amber-100 text-[#0c1612] text-sm font-medium px-6 py-3 rounded-full transition-colors"
              >
                Order {activeHeroRing.name.split(' ').slice(0, 2).join(' ')} · ₹
                {activeHeroRing.price}
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(activeHeroRing.id)}
                className={`text-sm px-4 py-3 rounded-full border transition-colors ${
                  wishlistIds.includes(activeHeroRing.id)
                    ? 'border-amber-200/50 text-amber-200 bg-amber-200/10'
                    : 'border-white/10 text-emerald-100/70 hover:border-white/20 hover:text-white'
                }`}
              >
                {wishlistIds.includes(activeHeroRing.id) ? 'Saved' : 'Save'}
              </button>
            </motion.div>

            <motion.div
              custom={4}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="flex items-baseline gap-3 pt-2 text-sm text-emerald-100/50"
            >
              <span className="text-xl text-amber-200 font-medium">₹{activeHeroRing.price}</span>
              <span className="line-through text-emerald-100/30">₹{activeHeroRing.originalPrice}</span>
              <span className="text-[11px] tracking-wide uppercase">· Free campus delivery</span>
            </motion.div>
          </motion.div>

          <motion.div
            style={{ y: heroProductY, scale: heroProductScale, opacity: heroProductOpacity }}
            className="order-1 lg:order-2"
          >
            <div className="relative rounded-2xl border border-white/[0.07] bg-[#0f1c17]/80 overflow-hidden">
              <div
                className="relative h-72 sm:h-80 md:h-[400px] flex flex-col items-center justify-center cursor-grab active:cursor-grabbing select-none touch-pan-y"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              >
                <motion.div
                  style={{ rotate: tiltDeg }}
                  transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                  className="relative z-10 flex flex-col items-center"
                >
                  <img
                    src={getImageUrl(activeHeroRing.cardImage)}
                    alt={activeHeroRing.name}
                    className="max-h-48 sm:max-h-56 md:max-h-64 w-auto object-contain drop-shadow-[0_20px_40px_rgba(0,0,0,0.5)] pointer-events-none"
                  />
                </motion.div>
                <p className="absolute bottom-4 left-0 right-0 text-center text-[10px] tracking-wide text-emerald-100/40">
                  Drag to tilt · Tap for angles
                </p>
              </div>

              <div className="flex items-center gap-2 px-4 pb-4 overflow-x-auto">
                {ringCatalog.slice(0, 7).map((ring) => {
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
                      className={`w-11 h-11 rounded-lg overflow-hidden border shrink-0 transition-all ${
                        isSelected
                          ? 'border-amber-200/70 ring-1 ring-amber-200/30'
                          : 'border-white/10 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={getImageUrl(ring.cardImage)}
                        alt={ring.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => openItemGallery(activeHeroRing, 0)}
                  className="ml-auto text-[10px] tracking-wide uppercase text-emerald-100/50 hover:text-amber-200 transition-colors shrink-0 px-2"
                >
                  {activeHeroRing.angles.length} angles →
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section
        id="collections"
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-white/[0.06]"
      >
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-8% 0px' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8"
        >
          <div>
            <p className="text-[11px] tracking-[0.2em] uppercase text-amber-200/70 mb-1">
              Shop
            </p>
            <h2 className="text-2xl sm:text-3xl font-light text-white tracking-tight">
              Collections
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0">
            {categories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] tracking-wide transition-colors shrink-0 ${
                    active
                      ? 'bg-amber-200 text-[#0c1612] font-medium'
                      : 'text-emerald-100/55 hover:text-white border border-transparent hover:border-white/10'
                  }`}
                >
                  {categoryLabel(category)}
                </button>
              );
            })}
          </div>
        </motion.div>

        <motion.div
          style={{ skewY: skewFromVelocity }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 origin-center"
        >
          <AnimatePresence mode="popLayout">
            {visibleCategoryItems.map((item, i) => {
              const isWishlisted = wishlistIds.includes(item.id);
              return (
                <motion.article
                  key={item.id}
                  layout
                  variants={cardReveal}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.25, margin: '0px 0px -5% 0px' }}
                  transition={{ delay: Math.min(i * 0.05, 0.3) }}
                  className="group border border-white/[0.06] rounded-xl bg-[#0f1c17]/50 hover:border-white/12 transition-colors overflow-hidden flex flex-col"
                >
                  <div
                    onClick={() => openItemGallery(item, 0)}
                    className="relative h-52 sm:h-56 bg-[#0a1410]/80 flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={getImageUrl(item.cardImage)}
                      alt={item.name}
                      className="max-h-[85%] max-w-[85%] object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {item.badge && (
                      <span className="absolute top-3 left-3 text-[9px] tracking-[0.12em] uppercase text-amber-200/80 bg-[#0c1612]/80 px-2 py-0.5 rounded">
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
                      className={`absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-sm transition-colors ${
                        isWishlisted
                          ? 'bg-amber-200/20 text-amber-200'
                          : 'bg-[#0c1612]/60 text-emerald-100/50 hover:text-amber-200'
                      }`}
                    >
                      {isWishlisted ? '♥' : '♡'}
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col flex-1 gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg text-white font-medium leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-xs text-emerald-100/50 mt-1.5 leading-relaxed line-clamp-2">
                        {item.tagline}
                      </p>
                    </div>

                    <div className="mt-auto pt-3 border-t border-white/[0.05] flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base text-amber-200 font-medium">₹{item.price}</span>
                        <span className="text-[11px] line-through text-emerald-100/25">
                          ₹{item.originalPrice}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {item.angles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => openItemGallery(item, 0)}
                            className="text-[11px] text-emerald-100/45 hover:text-amber-200 transition-colors px-2 py-1.5"
                          >
                            Angles
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleBuyNow({
                              name: item.name,
                              price: item.price,
                              originalPrice: item.originalPrice,
                            })
                          }
                          className="text-[11px] font-medium bg-amber-200/90 hover:bg-amber-100 text-[#0c1612] px-3.5 py-1.5 rounded-full transition-colors"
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
      </section>

      <section
        id="proof"
        ref={proofRef}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-white/[0.06]"
      >
        <motion.div style={{ opacity: proofOpacity, y: proofY }}>
          <p className="text-[11px] tracking-[0.2em] uppercase text-amber-200/70 mb-1">Craft</p>
          <h2 className="text-2xl sm:text-3xl font-light text-white tracking-tight mb-8 sm:mb-10">
            Why it lasts
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {[
              {
                title: '18k PVD gold',
                body: 'Vacuum-deposited gold over surgical-grade steel. Resists sweat, water, and everyday wear without turning skin green.',
              },
              {
                title: 'Built for real days',
                body: 'Proportioned for lectures, work, and evenings out. Comfortable bands that don’t snag or dig in.',
              },
              {
                title: 'Direct pricing',
                body: 'Transparent launch prices from ₹350. Instant Razorpay checkout and order history under your account.',
              },
            ].map((block, i) => (
              <motion.div
                key={block.title}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{
                  duration: 0.5,
                  delay: i * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="space-y-2"
              >
                <h3 className="text-base sm:text-lg text-amber-200/90 font-medium">{block.title}</h3>
                <p className="text-sm text-emerald-100/55 leading-relaxed">{block.body}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      <section
        id="event"
        ref={eventRef}
        className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-white/[0.06]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <p className="text-[11px] tracking-[0.2em] uppercase text-amber-200/70">Campus</p>
            <h2 className="text-2xl sm:text-3xl font-light text-white tracking-tight">
              IMS Ghaziabad
            </h2>
            <p className="text-sm text-emerald-100/55 leading-relaxed max-w-md">
              Over 80 pieces found homes at our campus event. Watch the reels or open full
              screen.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {['video1.mp4', 'video2.mp4', 'video3.mp4'].map((vid, idx) => (
                <button
                  key={vid}
                  type="button"
                  onClick={() => setActiveVideo(vid)}
                  className={`px-3 py-1.5 rounded-full text-[11px] tracking-wide transition-colors ${
                    activeVideo === vid
                      ? 'bg-amber-200 text-[#0c1612] font-medium'
                      : 'text-emerald-100/50 border border-white/10 hover:border-white/20 hover:text-white'
                  }`}
                >
                  Reel {idx + 1}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="px-3 py-1.5 rounded-full text-[11px] tracking-wide text-amber-200/80 border border-amber-200/20 hover:bg-amber-200/10 transition-colors"
              >
                Expand
              </button>
            </div>
          </motion.div>

          <motion.div
            style={{ scale: eventVideoScale, opacity: eventVideoOpacity }}
            className="rounded-xl overflow-hidden border border-white/[0.07] bg-[#0a1410] aspect-video"
          >
            <video
              key={activeVideo}
              src={encodeURI(`/videos/${activeVideo}`)}
              controls
              playsInline
              className="w-full h-full object-cover"
            />
          </motion.div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06] py-8 mt-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] tracking-wide text-emerald-100/40">
          <span>ZUVI · zuvis.in</span>
          <span>18k PVD gold · Anti-tarnish · Razorpay</span>
        </div>
      </footer>

      <AnimatePresence>
        {isWishlistOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
            onClick={() => setIsWishlistOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#0f1c17] border-l border-white/10 h-full p-5 sm:p-6 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-[10px] tracking-[0.15em] uppercase text-amber-200/70">
                    Saved ({wishlistedItems.length})
                  </p>
                  <h3 className="text-xl text-white font-light mt-0.5">Wishlist</h3>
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
                      className="flex items-center gap-3 p-3 rounded-lg border border-white/[0.06] bg-[#0a1410]/50"
                    >
                      <img
                        src={getImageUrl(item.cardImage)}
                        alt={item.name}
                        className="w-14 h-14 rounded-md object-cover bg-[#0c1612] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-white truncate">{item.name}</p>
                        <p className="text-xs text-amber-200/80 mt-0.5">₹{item.price}</p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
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
                          className="text-[10px] font-medium bg-amber-200 text-[#0c1612] px-2.5 py-1 rounded-full"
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

      <AnimatePresence>
        {isGalleryOpen && (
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
              className="bg-[#0f1c17] border border-white/10 rounded-2xl max-w-2xl w-full p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <p className="text-[10px] tracking-[0.15em] uppercase text-amber-200/70">
                    {activeGalleryItem.angles[galleryIndex]?.label || 'View'}
                  </p>
                  <h3 className="text-xl text-white font-light mt-0.5">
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

              <div className="h-56 sm:h-72 rounded-xl bg-[#0a1410] border border-white/[0.06] flex items-center justify-center p-4 mb-4">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={activeGalleryItem.angles[galleryIndex]?.file || activeGalleryItem.cardImage}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.25 }}
                    src={getImageUrl(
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
                          ? 'bg-amber-200 text-[#0c1612] font-medium'
                          : 'text-emerald-100/50 border border-white/10 hover:text-white'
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
                      handleBuyNow({
                        name: item.name,
                        price: item.price,
                        originalPrice: item.originalPrice,
                      });
                    }}
                    className="text-[11px] font-medium bg-amber-200 hover:bg-amber-100 text-[#0c1612] px-4 py-2 rounded-full transition-colors"
                  >
                    Buy · ₹{activeGalleryItem.price}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
              className="bg-[#0f1c17] border border-white/10 rounded-2xl max-w-3xl w-full p-4 sm:p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base text-white font-light">IMS Ghaziabad reel</h3>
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
              className="bg-[#0f1c17] border border-white/10 rounded-2xl max-w-md w-full p-5 sm:p-6 my-6"
            >
              <div className="flex items-start justify-between mb-5">
                <div>
                  <p className="text-[10px] tracking-[0.15em] uppercase text-amber-200/70">
                    Checkout · Razorpay
                  </p>
                  <h3 className="text-xl text-white font-light mt-0.5">{selectedItem.name}</h3>
                  <p className="text-sm text-emerald-100/50 mt-1">
                    ₹{selectedItem.price}{' '}
                    <span className="line-through text-emerald-100/25">
                      ₹{selectedItem.originalPrice}
                    </span>
                  </p>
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
                    <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-white/[0.06] bg-[#0a1410]/60 text-xs">
                      <span className="text-emerald-100/50">
                        Sign in to save address & track orders
                      </span>
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        className="shrink-0 bg-amber-200 text-[#0c1612] font-medium px-3 py-1.5 rounded-full text-[11px]"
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
                      className="w-full bg-[#0a1410] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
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
                      className="w-full bg-[#0a1410] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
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
                      className="w-full bg-[#0a1410] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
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
                        className="w-full bg-[#0a1410] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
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
                        className="w-full bg-[#0a1410] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-emerald-100/25 focus:outline-none focus:border-amber-200/40 transition-colors"
                      />
                      {errors.pincode && (
                        <p className="text-[11px] text-rose-300/90 mt-1">{errors.pincode}</p>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-emerald-100/40 leading-relaxed pt-0.5">
                    Pay via UPI, QR, cards, or netbanking. Verified automatically — no UTR
                    needed.
                  </p>

                  {paymentError && (
                    <p className="text-[11px] text-rose-300/90 bg-rose-950/30 border border-rose-800/30 rounded-lg px-3 py-2">
                      {paymentError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessingPayment}
                    className="w-full bg-amber-200 hover:bg-amber-100 disabled:opacity-50 text-[#0c1612] font-medium py-3 rounded-full text-sm transition-colors mt-1"
                  >
                    {isProcessingPayment
                      ? 'Opening Razorpay…'
                      : `Pay ₹${selectedItem.price}`}
                  </button>
                </form>
              )}

              {step === 'success' && (
                <div className="text-center space-y-3 py-2">
                  <p className="text-[10px] tracking-[0.15em] uppercase text-amber-200/70">
                    Payment verified
                  </p>
                  <h4 className="text-2xl text-white font-light">Thank you, {formData.name}</h4>
                  <p className="text-xs text-emerald-100/50 leading-relaxed font-mono break-all">
                    {selectedItem.name} · ₹{selectedItem.price}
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
                      className="text-[11px] font-medium bg-amber-200 text-[#0c1612] px-5 py-2 rounded-full"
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

      <AnimatePresence>
        {isOrdersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
            onClick={() => setIsOrdersOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#0f1c17] border-l border-white/10 h-full p-5 sm:p-6 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-[10px] tracking-[0.15em] uppercase text-amber-200/70 truncate max-w-[200px]">
                    {user?.email || 'Account'}
                  </p>
                  <h3 className="text-xl text-white font-light mt-0.5">Orders</h3>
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
                      className="p-4 rounded-lg border border-white/[0.06] bg-[#0a1410]/50 space-y-1.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm text-white font-medium">{ord.productName}</span>
                        <span className="text-amber-200 shrink-0">₹{ord.price}</span>
                      </div>
                      <p className="text-emerald-100/50">
                        Status:{' '}
                        <span className="text-amber-200/80">{ord.status}</span>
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
