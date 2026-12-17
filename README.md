# ZUVI — Anti-Tarnish Jewelry Storefront

Live at [zuvis.in](https://www.zuvis.in)

Built and maintained by **Chitranjan Vikram Singh** (`chitranjanvrd-win`) for **ZUVI** (founded by **Anant Pratap Singh**).

A fast, mobile-first Next.js e-commerce storefront for durable, anti-tarnish jewelry whose finish does not fade over time. Designed for smooth multi-angle inspection, campus social proof, and automated Razorpay checkout.

---

## Features

- **Multi-Category Catalog:** Browse **Rings**, **Earrings**, **Jhumkas**, **Bracelets** (including the Gold Vine Hand Bracelet, Emerald Heart Hand Chain, and Emerald Velvet Hand Harness), and **Pendants**.
- **Interactive Product Stage & Multi-Angle Gallery:** Drag-to-tilt hero preview, 360° rotating GIFs, and a full-screen multi-angle inspector modal.
- **Automated Razorpay Checkout:** Server-side order creation (`/api/razorpay/order`) and cryptographic signature verification (`/api/razorpay/verify`) supporting UPI, QR, cards, and netbanking—replacing the legacy manual UTR flow.
- **Firebase Auth & Cloud Firestore:** Google Sign-In, saved delivery addresses, synced wishlists (`localStorage` + Firestore), and live order history (`/orders`) protected by strict Firestore security rules.
- **IMS Ghaziabad Offline Event Showcase:** Embedded campus event reels with a full-screen video lightbox.
- **Responsive Aesthetic:** Deep emerald and metallic gold palette powered by Tailwind CSS and smooth Framer Motion scroll choreography.

---

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript
- **Styling & Motion:** Tailwind CSS, Framer Motion
- **Payments:** Razorpay Checkout + Node.js crypto signature verification
- **Backend & Auth:** Firebase Authentication (Google Sign-In), Cloud Firestore
- **Hosting & CI/CD:** Vercel (`zuvi-store-2qh6`), GitHub (`Anant-vrd/zuvi-store`)

---

## Environment Variables

Create a `.env.local` file in the root directory (and mirror these in Vercel Project Settings → Environment Variables):

```env
NEXT_PUBLIC_RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
