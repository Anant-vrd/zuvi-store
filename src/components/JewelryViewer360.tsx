'use client';

import React, { useEffect, useRef, useState } from 'react';
import { imageUrl, type StoreProduct } from '@/features/products';

interface JewelryViewer360Props {
  product: StoreProduct;
  onBuyNow?: (product: StoreProduct) => void;
  onAddToCart?: (product: StoreProduct) => void;
}

export function JewelryViewer360({
  product,
  onBuyNow,
  onAddToCart,
}: JewelryViewer360Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; rotY: number; rotX: number }>({
    active: false,
    startX: 0,
    startY: 0,
    rotY: 0,
    rotX: 0,
  });

  const angles = product.angles.length > 0 ? product.angles : [{ label: 'Front', file: product.cardImage }];

  const [angleIdx, setAngleIdx] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [rotX, setRotX] = useState(6);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(false);
  const [lightAngle, setLightAngle] = useState(35);
  const [showControls, setShowControls] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setAngleIdx(0);
    setRotY(0);
    setRotX(6);
    setZoom(1);
  }, [product.id]);

  useEffect(() => {
    if (!autoSpin) return;
    let raf = 0;
    const tick = () => {
      setRotY((prev) => (prev + 0.45) % 360);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setAutoSpin(false);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      rotY,
      rotX,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    const nextRotY = dragRef.current.rotY + dx * 0.35;
    const nextRotX = Math.max(-22, Math.min(22, dragRef.current.rotX - dy * 0.18));

    setRotY(nextRotY);
    setRotX(nextRotX);

    // Cycle through captured product angles as the user orbits horizontally
    if (angles.length > 1) {
      const normalized = ((nextRotY % 360) + 360) % 360;
      const bucket = Math.floor((normalized / 360) * angles.length) % angles.length;
      setAngleIdx(bucket);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const resetView = () => {
    setAutoSpin(false);
    setAngleIdx(0);
    setRotY(0);
    setRotX(6);
    setZoom(1);
    setLightAngle(35);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const currentFile = angles[angleIdx]?.file ?? product.cardImage;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[420px] sm:h-[500px] rounded-2xl overflow-hidden border border-amber-200/20 select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #2b6e52 0%, #123527 58%, #07140f 100%)',
      }}
    >
      {/* Top-left brand badge */}
      <div className="absolute top-4 left-4 z-20 w-10 h-10 rounded-full bg-[#07120e]/85 border border-amber-200/35 flex items-center justify-center text-[10px] tracking-[0.2em] text-amber-200 font-medium">
        ZUVI
      </div>

      {/* Top-right quick actions */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          title="Toggle drag / auto-spin"
          className={`h-9 px-3 rounded-full text-[11px] border backdrop-blur-md transition-colors ${
            autoSpin
              ? 'bg-amber-200 text-[#07120e] border-amber-200 font-semibold'
              : 'bg-[#07120e]/75 text-emerald-50 border-white/15 hover:border-amber-200/50'
          }`}
        >
          {autoSpin ? 'Spinning' : 'Drag 360°'}
        </button>
        <button
          type="button"
          onClick={() => setShowMore((m) => !m)}
          className="h-9 px-3.5 rounded-full text-[11px] bg-[#07120e]/75 text-emerald-50 border border-white/15 hover:border-amber-200/50 backdrop-blur-md"
        >
          More
        </button>
      </div>

      {/* Interactive stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
        style={{ perspective: '1100px' }}
      >
        <div className="relative flex flex-col items-center justify-center">
          <div
            style={{
              transform: `rotateX(${rotX}deg) rotateY(${rotY % 45}deg) scale(${zoom})`,
              filter: `brightness(${0.94 + Math.cos((lightAngle * Math.PI) / 180) * 0.08})`,
            }}
            className="transition-transform duration-75 ease-out"
          >
            <img
              src={imageUrl(currentFile)}
              alt={`${product.name} - ${angles[angleIdx]?.label ?? 'View'}`}
              draggable={false}
              className="max-h-[270px] sm:max-h-[330px] w-auto object-contain drop-shadow-[0_26px_45px_rgba(0,0,0,0.65)]"
            />
          </div>

          {/* Grounded shadow */}
          <div
            aria-hidden="true"
            className="w-44 sm:w-56 h-7 -mt-3 rounded-full bg-black/55 blur-xl transition-transform duration-150"
            style={{
              transform: `translateX(${Math.sin((lightAngle * Math.PI) / 180) * 24}px) scale(${
                1 / Math.max(0.85, zoom * 0.95)
              })`,
            }}
          />
        </div>
      </div>

      {/* Right vertical toolbar */}
      <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setShowControls((c) => !c)}
          title="Lighting & angle presets"
          className="w-9 h-9 rounded-full bg-[#07120e]/80 border border-white/15 text-amber-200 text-xs hover:border-amber-200/60"
        >
          ✦
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Reset view"
          className="w-9 h-9 rounded-full bg-[#07120e]/80 border border-white/15 text-emerald-50 text-xs hover:border-amber-200/60"
        >
          ↺
        </button>
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          title="Auto-rotate"
          className="w-9 h-9 rounded-full bg-[#07120e]/80 border border-white/15 text-emerald-50 text-xs hover:border-amber-200/60"
        >
          ⟳
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className="w-9 h-9 rounded-full bg-[#07120e]/80 border border-white/15 text-emerald-50 text-xs hover:border-amber-200/60"
        >
          {isFullscreen ? '⤓' : '⤢'}
        </button>
      </div>

      {/* Bottom-right zoom controls */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
          aria-label="Zoom in"
          className="w-9 h-9 rounded-full bg-[#07120e]/85 border border-white/15 text-white text-sm hover:border-amber-200/60"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
          aria-label="Zoom out"
          className="w-9 h-9 rounded-full bg-[#07120e]/85 border border-white/15 text-white text-sm hover:border-amber-200/60"
        >
          −
        </button>
      </div>

      {/* Bottom-center angle scrubber */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#07120e]/80 border border-white/10 backdrop-blur-md">
        {angles.map((ang, idx) => (
          <button
            key={`${ang.file}-${idx}`}
            type="button"
            onClick={() => setAngleIdx(idx)}
            className={`px-2.5 py-0.5 rounded-full text-[10px] tracking-wide transition-colors ${
              angleIdx === idx
                ? 'bg-amber-200 text-[#07120e] font-semibold'
                : 'text-emerald-100/65 hover:text-white'
            }`}
          >
            {ang.label}
          </button>
        ))}
      </div>

      {/* Lighting popover */}
      {showControls && (
        <div className="absolute right-16 top-1/2 -translate-y-1/2 z-30 w-52 p-3.5 rounded-xl bg-[#07120e]/95 border border-amber-200/25 backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-amber-200">
            <span>Studio Light</span>
            <span>{lightAngle}°</span>
          </div>
          <input
            type="range"
            min={-90}
            max={90}
            value={lightAngle}
            onChange={(e) => setLightAngle(Number(e.target.value))}
            className="w-full accent-amber-200"
          />
        </div>
      )}

      {/* More drawer */}
      {showMore && (
        <div className="absolute top-16 right-4 z-30 w-60 p-4 rounded-xl bg-[#07120e]/95 border border-amber-200/25 backdrop-blur-md space-y-3 text-xs">
          <div>
            <p className="text-white font-medium">{product.name}</p>
            <p className="text-amber-200 mt-0.5">₹{product.price} · 18K PVD Anti-Tarnish</p>
          </div>
          <div className="flex gap-2">
            {onAddToCart && (
              <button
                type="button"
                onClick={() => {
                  onAddToCart(product);
                  setShowMore(false);
                }}
                className="flex-1 py-1.5 rounded-full border border-amber-200/50 text-amber-200 text-[11px]"
              >
                Add to Bag
              </button>
            )}
            {onBuyNow && (
              <button
                type="button"
                onClick={() => {
                  onBuyNow(product);
                  setShowMore(false);
                }}
                className="flex-1 py-1.5 rounded-full bg-amber-200 text-[#07120e] font-semibold text-[11px]"
              >
                Buy Now
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
