import type { Metadata } from 'next';
import { Inter, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import { CartProvider } from '@/features/cart/CartContext';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cormorant',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ZUVI | Luxury Anti-Tarnish Jewellery',
  description:
    'Anti-tarnish gold kadas, bracelets, rings, earrings, jhumkas, and pendants crafted for lasting shine.',
  metadataBase: new URL('https://www.zuvis.in'),
  openGraph: {
    title: 'ZUVI | Luxury Anti-Tarnish Jewellery',
    description:
      'Anti-tarnish gold kadas, bracelets, rings, earrings, jhumkas, and pendants crafted for lasting shine.',
    url: 'https://www.zuvis.in',
    siteName: 'ZUVI',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${cormorant.variable}`}>
      <body className="min-h-screen bg-[#071511] text-white antialiased selection:bg-[#e6c97a]/30 selection:text-[#f5e3ab]">
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
