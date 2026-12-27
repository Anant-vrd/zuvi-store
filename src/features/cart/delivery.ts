export const FREE_DELIVERY_THRESHOLD = 799;
export const DELIVERY_FEE_BELOW_THRESHOLD = 50;

export interface DeliveryQuote {
  qualifiesForFree: boolean;
  deliveryFee: number;
  remainingForFree: number;
  totalWithDelivery: number;
}

export function getDeliveryQuote(subtotal: number): DeliveryQuote {
  if (subtotal <= 0) {
    return {
      qualifiesForFree: false,
      deliveryFee: 0,
      remainingForFree: FREE_DELIVERY_THRESHOLD,
      totalWithDelivery: 0,
    };
  }

  const qualifiesForFree = subtotal >= FREE_DELIVERY_THRESHOLD;
  const deliveryFee = qualifiesForFree ? 0 : DELIVERY_FEE_BELOW_THRESHOLD;

  return {
    qualifiesForFree,
    deliveryFee,
    remainingForFree: Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal),
    totalWithDelivery: subtotal + deliveryFee,
  };
}
