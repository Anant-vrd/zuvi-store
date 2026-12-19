export type CategoryName = 'RINGS' | 'EARINGS' | 'JUMKA' | 'BRACELTS' | 'PENDANTS';

export interface ProductAngle {
  file: string;
  label: string;
}

export interface StoreProduct {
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

export const CATEGORIES: CategoryName[] = ['RINGS', 'EARINGS', 'JUMKA', 'BRACELTS', 'PENDANTS'];

export const CATEGORY_LABELS: Record<CategoryName, string> = {
  RINGS: 'Rings',
  EARINGS: 'Earrings',
  JUMKA: 'Jhumkas',
  BRACELTS: 'Bracelets',
  PENDANTS: 'Pendants',
};

export const imageUrl = (file: string) => `/images/${encodeURIComponent(file)}`;

export const catalogItems: StoreProduct[] = [
  {
    id: 'imperial-emerald',
    category: 'RINGS',
    name: 'Imperial Emerald Ring',
    price: 349,
    originalPrice: 599,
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
    price: 249,
    originalPrice: 299,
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
    price: 299,
    originalPrice: 399,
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
    price: 249,
    originalPrice: 299,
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
    price: 219,
    originalPrice: 299,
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
    price: 249,
    originalPrice: 299,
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
    price: 249,
    originalPrice: 299,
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
    price: 249,
    originalPrice: 299,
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
    id: 'cluster-sunburst-gold-studs',
    category: 'EARINGS',
    name: 'Cluster Sunburst Gold Studs',
    price: 349,
    originalPrice: 499,
    badge: 'Multi-angle',
    tagline: 'Floral sunburst crystal studs in anti-tarnish 18k PVD gold finish.',
    cardImage: 'b02b0e38-d343-422f-a239-d4742c5ab6e6.png',
    angles: [
      { file: 'b02b0e38-d343-422f-a239-d4742c5ab6e6.png', label: 'Front' },
      { file: 'dc348387-5143-4bab-8799-a0e2b64dda0e.png', label: 'Velvet' },
      { file: 'ccac2ad2-4302-4d14-b1b8-c5f6fb6a4f2e.png', label: 'Worn' },
    ],
  },
  {
    id: 'geometric-triangle-drop-hoops',
    category: 'EARINGS',
    name: 'Geometric Triangle Drop Hoops',
    price: 349,
    originalPrice: 499,
    badge: 'Multi-angle',
    tagline: 'Sleek huggie hoops with dual-chain geometric triangle drops in 18k PVD gold.',
    cardImage: '9cd2dfab-ab54-4734-8893-cad23abe56c0.png',
    angles: [
      { file: '9cd2dfab-ab54-4734-8893-cad23abe56c0.png', label: 'Front' },
      { file: 'b3c06edf-df7a-4d10-b7dd-88496bb177ec.png', label: 'Velvet' },
      { file: '1243c489-0132-445f-ab17-aaeebca0a1e5.png', label: 'Worn' },
    ],
  },
  {
    id: 'quatrefoil-pave-hoop-drops',
    category: 'EARINGS',
    name: 'Quatrefoil Pavé Hoop Drops',
    price: 339,
    originalPrice: 459,
    badge: 'Multi-angle',
    tagline: 'Pavé-lined gold huggie hoops with detachable quatrefoil crystal charms.',
    cardImage: '211567a0-852c-4e75-a99c-1cfc37b2f3ac.png',
    angles: [
      { file: '211567a0-852c-4e75-a99c-1cfc37b2f3ac.png', label: 'Front' },
      { file: '46f50c8c-90d9-4668-8c79-e1803f91e846.png', label: 'Worn' },
    ],
  },
  {
    id: 'emerald-butterfly-hoops',
    category: 'EARINGS',
    name: 'Emerald Butterfly Hoops',
    price: 319,
    originalPrice: 499,
    badge: 'Multi-angle',
    tagline: 'Sculpted 18k PVD gold butterfly hoops set with emerald and crystal stones.',
    cardImage: '414334af-c93b-47ac-ba92-68e8714f301d.png',
    angles: [
      { file: '414334af-c93b-47ac-ba92-68e8714f301d.png', label: 'Front' },
      { file: '79111a77-41df-4289-b0b2-566984970428.png', label: 'Detail' },
      { file: 'faaea770-2483-4249-87ec-1b9a55be9d62.png', label: 'Worn' },
    ],
  },
  {
    id: 'all-emerald-butterfly-hoops',
    category: 'EARINGS',
    name: 'Verdant Butterfly Hoops',
    price: 349,
    originalPrice: 499,
    badge: 'Multi-angle',
    tagline: 'All-emerald marquise butterfly hoops in durable anti-tarnish gold.',
    cardImage: '08f678af-bf66-459b-9cb3-f79a6bf751e7.png',
    angles: [
      { file: '08f678af-bf66-459b-9cb3-f79a6bf751e7.png', label: 'Emerald' },
      { file: '7d4e4629-8ec6-4359-b13f-e04ee3c93d34.png', label: 'Angle' },
      { file: '442e2613-a18f-46c5-b112-89e404485e16.png', label: 'Worn' },
    ],
  },
  {
    id: 'bow-post-solitaire-studs',
    category: 'EARINGS',
    name: 'Bow-Post Solitaire Studs',
    price: 279,
    originalPrice: 349,
    badge: 'Multi-angle',
    tagline: 'Prong-set crystal solitaire studs with sculptural ribbon-bow posts in 18k PVD gold.',
    cardImage: '16372f4e-3aa9-447f-bb88-00721d95f52c.png',
    angles: [
      { file: '16372f4e-3aa9-447f-bb88-00721d95f52c.png', label: 'Velvet' },
      { file: '7118d3d0-a7af-4737-b3f0-c029bc4181cf.png', label: 'Portrait' },
      { file: '9f5e4d29-1287-4900-b71b-79bb4047635d.png', label: 'Close-Up' },
    ],
  },
  {
    id: 'pave-solitaire-huggie-hoops',
    category: 'EARINGS',
    name: 'Pavé Solitaire Huggie Hoops',
    price: 419,
    originalPrice: 699,
    badge: 'Multi-angle',
    tagline: 'Multi-row pavé crystal hoops finished with a bezel-set solitaire accent.',
    cardImage: '3fe322ec-b7cb-46ac-95fa-7bd000799de6.png',
    angles: [
      { file: '3fe322ec-b7cb-46ac-95fa-7bd000799de6.png', label: 'Velvet' },
      { file: 'b7088964-317f-459b-aaa8-ed6e1c9df515.png', label: 'Side' },
      { file: '31a967ca-4738-4d80-933b-af58d47fd1eb.png', label: 'Front' },
    ],
  },
  {
    id: 'butterfly-pearl-blossom-drops',
    category: 'EARINGS',
    name: 'Butterfly Pearl Blossom Drops',
    price: 309,
    originalPrice: 399,
    badge: 'Multi-angle',
    tagline: 'Crystal butterfly tops paired with sculpted gold flower drops and pearl centers.',
    cardImage: '29fbb720-1877-40bb-91ae-ddf0ed622a26.png',
    angles: [
      { file: '29fbb720-1877-40bb-91ae-ddf0ed622a26.png', label: 'Velvet' },
      { file: '52fd73b3-2e02-46d1-8478-132aff719b3b.png', label: 'Angle' },
      { file: '8edc673b-f314-429f-96e6-108a7093e693.png', label: 'Worn' },
    ],
  },
  {
    id: 'crown-textured-gold-studs',
    category: 'EARINGS',
    name: 'Crown Textured Gold Studs',
    price: 349,
    originalPrice: 499,
    badge: 'Multi-angle',
    tagline: 'Sculpted fluted gold statement studs topped with crown detailing in anti-tarnish finish.',
    cardImage: '9cd0d33d-8317-4516-b23f-1360daad72a6.png',
    angles: [
      { file: '9cd0d33d-8317-4516-b23f-1360daad72a6.png', label: 'Velvet' },
      { file: '8537fcb3-68ae-40de-96e4-cf9cf3a1df37.png', label: 'Worn' },
    ],
  },
  {
    id: 'six-prong-solitaire-studs',
    category: 'EARINGS',
    name: 'Six-Prong Solitaire Studs',
    price: 259,
    originalPrice: 299,
    badge: 'Multi-angle',
    tagline: 'Classic round crystal solitaire studs set in a six-prong 18k PVD gold basket.',
    cardImage: '858ee2ad-661e-4e07-8643-85d8757c6e69.png',
    angles: [
      { file: '858ee2ad-661e-4e07-8643-85d8757c6e69.png', label: 'Velvet' },
      { file: '6a892e57-997d-477a-94dd-784fbc135a21.png', label: 'Worn' },
      { file: 'a70e5d82-044e-4896-8d97-887589d9641a.png', label: 'Post' },
    ],
  },
];

