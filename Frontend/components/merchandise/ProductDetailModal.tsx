'use client';

import React, { useEffect } from 'react';
import { Minus, Plus, X } from '@/components/icons';
import { useCart } from '@/context/CartContext';
import { MerchProduct } from '@/lib/types';
import { muted, primaryButton } from '@/components/ui';

interface ProductDetailModalProps {
  product: MerchProduct | null;
  selectedSize?: string;
  quantity: number;
  onClose: () => void;
  onSelectSize: (size: string) => void;
  onQuantityChange: (qty: number) => void;
  onAddToCart: () => void;
}

export default function ProductDetailModal({
  product,
  selectedSize,
  quantity,
  onClose,
  onSelectSize,
  onQuantityChange,
  onAddToCart,
}: ProductDetailModalProps) {
  const { leftToAdd } = useCart();
  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const stock = product.stock ?? 0;
  const left = leftToAdd(product);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-title"
      onClick={onClose}
    >
      <div
        className="max-w-3xl w-full my-auto rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden sm:grid sm:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-64 sm:h-auto sm:min-h-96 bg-[#e9e9e9] flex items-center justify-center p-8">
          <img
            src={product.image_url || '/assets/logo.png'}
            alt={product.name}
            onError={(e) => { e.currentTarget.src = '/assets/logo.png'; }}
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id="product-title" className="text-xl font-bold break-words">
              {product.name}
            </h2>
            <button type="button" onClick={onClose} aria-label="Close details" className="p-1 hover:text-[#E12744] cursor-pointer">
              <X size={20} />
            </button>
          </div>
          <p className="text-lg">
            ${Number(product.price).toFixed(2)} <span className={`text-sm ${muted}`}>AUD, including GST</span>
          </p>
          <p className="text-base">{product.description}</p>

          {product.sizes && product.sizes.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-base font-semibold">Size</legend>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={selectedSize === size}
                    onClick={() => onSelectSize(size)}
                    className={`px-3 py-1.5 rounded-md border text-sm font-semibold cursor-pointer ${
                      selectedSize === size
                        ? 'border-[#E12744] bg-[#E12744] text-white'
                        : 'border-neutral-400 dark:border-neutral-500 hover:border-neutral-900 dark:hover:border-white'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <div className="mt-auto pt-2 flex flex-wrap items-center gap-4">
            <div className="flex items-center rounded-md border border-neutral-400 dark:border-neutral-500">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
                className="p-2.5 disabled:opacity-40 cursor-pointer"
              >
                <Minus size={14} />
              </button>
              <span className="w-8 text-center text-base font-semibold">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= left}
                onClick={() => onQuantityChange(Math.min(left, quantity + 1))}
                className="p-2.5 disabled:opacity-40 cursor-pointer"
              >
                <Plus size={14} />
              </button>
            </div>
            <button type="button" onClick={onAddToCart} disabled={quantity > left} className={primaryButton}>
              {stock === 0 ? 'Sold out' : left === 0 ? 'All in your cart' : quantity > left ? `Only ${left} left to add` : `Add to cart, $${(Number(product.price) * quantity).toFixed(2)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
