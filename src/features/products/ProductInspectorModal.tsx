'use client';

import React, { useEffect, useState } from 'react';
import { StoreProduct, imageUrl } from './catalog';

interface ProductInspectorModalProps {
  product: StoreProduct | null;
  onClose: () => void;
  onAddToBag: (product: StoreProduct) => void;
}

export function ProductInspectorModal({
  product,
  onClose,
  onAddToBag,
}: ProductInspectorModalProps) {
  const [angleIdx, setAngleIdx] = useState(0);

  useEffect(() => {
    setAngleIdx(0);
  }, [product?.id]);

  if (!product) return null;

  const currentFile = product.angles[angleIdx]?.file ?? product.cardImage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-emerald-800/80 bg-[#0a1f18] p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-medium">{product.name}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-emerald-700 px-3 py-1 text-xs"
          >
            Close
          </button>
        </div>
        <img
          src={imageUrl(currentFile)}
          alt={product.name}
          className="mt-4 max-h-[60vh] w-full rounded-xl bg-[#05120d] object-contain"
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {product.angles.map((angle, idx) => (
              <button
                key={`${angle.file}-${idx}`}
                type="button"
                onClick={() => setAngleIdx(idx)}
                className={`rounded-full px-3 py-1 text-xs ${
                  idx === angleIdx
                    ? 'bg-[#d6b36a] font-medium text-[#061510]'
                    : 'border border-emerald-800 text-emerald-100'
                }`}
              >
                {angle.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onAddToBag(product);
              onClose();
            }}
            className="rounded-full bg-[#d6b36a] px-5 py-2 text-sm font-semibold text-[#061510]"
          >
            Add to Bag · ₹{product.price}
          </button>
        </div>
      </div>
    </div>
  );
}
