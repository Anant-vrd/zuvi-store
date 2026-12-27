import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { catalogItems } from '@/features/products';
import { getDeliveryQuote } from '@/features/cart/delivery';

interface OrderItemInput {
  id: string;
  quantity: number;
}

interface CreateOrderBody {
  amount?: number;
  subtotal?: number;
  deliveryFee?: number;
  itemTitle?: string;
  items?: OrderItemInput[];
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}

export async function POST(req: NextRequest) {
  try {
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: 'Razorpay server keys are not configured.' },
        { status: 500 }
      );
    }

    const body = (await req.json()) as CreateOrderBody;

    let computedSubtotal = 0;

    if (Array.isArray(body.items) && body.items.length > 0) {
      const priceMap = new Map(catalogItems.map((item) => [item.id, item.price]));

      for (const entry of body.items) {
        const unitPrice = priceMap.get(entry.id);
        const qty = Math.floor(Number(entry.quantity));
        if (typeof unitPrice !== 'number' || !Number.isFinite(qty) || qty <= 0) {
          return NextResponse.json(
            { error: 'Invalid cart item in order payload.' },
            { status: 400 }
          );
        }
        computedSubtotal += unitPrice * qty;
      }
    } else if (typeof body.subtotal === 'number' && Number.isFinite(body.subtotal) && body.subtotal > 0) {
      computedSubtotal = Math.round(body.subtotal);
    } else if (typeof body.amount === 'number' && Number.isFinite(body.amount) && body.amount > 0) {
      // Fallback for legacy single-item calls that only passed `amount`
      computedSubtotal = Math.round(body.amount);
    } else {
      return NextResponse.json({ error: 'Invalid order amount.' }, { status: 400 });
    }

    const { deliveryFee, totalWithDelivery } = getDeliveryQuote(computedSubtotal);

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const order = await razorpay.orders.create({
      amount: totalWithDelivery * 100, // paise
      currency: 'INR',
      receipt: `zuvi_${Date.now()}`,
      notes: {
        itemTitle: (body.itemTitle || 'ZUVI Order').slice(0, 120),
        subtotal: String(computedSubtotal),
        deliveryFee: String(deliveryFee),
        customerName: (body.customerName || '').slice(0, 100),
        customerPhone: (body.customerPhone || '').slice(0, 20),
      },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      subtotal: computedSubtotal,
      deliveryFee,
      total: totalWithDelivery,
    });
  } catch (error) {
    console.error('Razorpay order creation failed:', error);
    return NextResponse.json(
      { error: 'Failed to create Razorpay order.' },
      { status: 500 }
    );
  }
}
