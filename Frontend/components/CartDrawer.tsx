'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { merchApi } from '@/lib/api';
import { MerchOrder } from '@/lib/types';
import { useModalDialog } from '@/lib/useModalDialog';
import { Minus, Plus, X } from '@/components/icons';
import { FormField, muted, Notice, primaryButton, secondaryButton, SelectField, textButton } from '@/components/ui';

const PICKUP_PLACES = ['Boola Katitjin, Level 1 desk', 'Library front desk', 'Guild office'];

export default function CartDrawer() {
  const { isCartOpen } = useCart();
  return isCartOpen ? <OpenCart /> : null;
}

function OpenCart() {
  const ref = useModalDialog();
  const {
    items,
    removeItem,
    updateQuantity,
    clearCart,
    subtotal,
    totalCount,
    setIsCartOpen,
    leftToAdd,
  } = useCart();
  const { user, isAuthenticated } = useAuth();

  const [step, setStep] = useState<'cart' | 'pickup' | 'success'>('cart');
  const [pickupLocation, setPickupLocation] = useState(PICKUP_PLACES[0]);
  const [pickupNote, setPickupNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<MerchOrder | null>(null);

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || user?.email || '';

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSubmitting) return;
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const order = await merchApi.createOrder({
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          selectedSize: i.selectedSize,
        })),
        deliveryDetails: {
          fullName,
          email: user.email,
          phone: user.phone || '',
          address1: pickupLocation,
          address2: pickupNote.trim(),
        },
      });
      setConfirmedOrder(order);
      setStep('success');
      clearCart();
    } catch (error) {
      setErrorMessage(`Your order was not placed. ${error instanceof Error ? error.message : 'Please try again.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => setIsCartOpen(false);

  return (
    <dialog
      ref={ref}
      aria-labelledby="cart-title"
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-md border-l border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-inherit shadow-xl backdrop:bg-black/60"
    >
      <div className="h-full flex flex-col">
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <h2 id="cart-title" className="text-xl font-bold">
            {step === 'cart' ? 'Your cart' : step === 'pickup' ? 'Where will you collect it?' : 'Order placed'}
          </h2>
          <button type="button" onClick={handleClose} aria-label="Close cart" className="p-1 hover:text-[#E12744] cursor-pointer">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />

          {step === 'cart' &&
            (items.length === 0 ? (
              <p className="text-base">Your cart is empty.</p>
            ) : (
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {items.map((item) => (
                  <li key={`${item.product.id}-${item.selectedSize}`} className="py-4 first:pt-0 flex gap-4">
                    <img
                      src={item.product.image_url || '/assets/logo.png'}
                      alt=""
                      className="w-20 h-20 p-2 rounded-sm bg-[#e9e9e9] object-contain shrink-0"
                      onError={(e) => { e.currentTarget.src = '/assets/logo.png'; }}
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-semibold break-words">{item.product.name}</h3>
                      <p className={`text-sm ${muted}`}>
                        ${Number(item.product.price).toFixed(2)}
                        {item.selectedSize && `, size ${item.selectedSize}`}
                      </p>
                      <div className="mt-2 flex items-center gap-4">
                        <div className="flex items-center rounded-md border border-neutral-400 dark:border-neutral-500">
                          <button
                            type="button"
                            aria-label={`Remove one ${item.product.name}`}
                            onClick={() => updateQuantity(item.product.id, item.quantity - 1, item.selectedSize)}
                            className="p-2 cursor-pointer"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Add one ${item.product.name}`}
                            disabled={leftToAdd(item.product) === 0}
                            title={leftToAdd(item.product) === 0 ? 'No more in stock' : undefined}
                            onClick={() => updateQuantity(item.product.id, item.quantity + 1, item.selectedSize)}
                            className="p-2 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${item.product.name} from cart`}
                          onClick={() => removeItem(item.product.id, item.selectedSize)}
                          className={textButton}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ))}

          {step === 'pickup' && (
            <form id="pickup-form" onSubmit={handlePlaceOrder} className="space-y-5">
              <SelectField
                id="pickup-location"
                label="Pickup place"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
              >
                {PICKUP_PLACES.map((place) => (
                  <option key={place}>{place}</option>
                ))}
              </SelectField>
              <FormField
                id="pickup-note"
                label="Note for staff, optional"
                maxLength={200}
                value={pickupNote}
                onChange={(e) => setPickupNote(e.target.value)}
              />
              <p className="text-base">
                The order will be under {fullName}, {user?.email}. You pay when you collect it.
              </p>
            </form>
          )}

          {step === 'success' && confirmedOrder && (
            <div className="space-y-4 text-base">
              <p>
                Order {confirmedOrder.id} is being prepared. Collect it from {confirmedOrder.pickup_option} and pay $
                {Number(confirmedOrder.total).toFixed(2)} then.
              </p>
              <p>Merchandise, My orders shows when it is ready.</p>
              <button type="button" onClick={handleClose} className={primaryButton}>
                Done
              </button>
            </div>
          )}
        </div>

        {step !== 'success' && items.length > 0 && (
          <div className="p-5 border-t border-neutral-200 dark:border-neutral-800">
            <p className="mb-4 flex justify-between text-lg font-semibold">
              <span>
                Total for {totalCount} {totalCount === 1 ? 'item' : 'items'}
              </span>
              <span>${subtotal.toFixed(2)}</span>
            </p>
            {step === 'pickup' ? (
              <div className="flex gap-3">
                <button type="button" onClick={() => setStep('cart')} className={secondaryButton}>
                  Back
                </button>
                <button type="submit" form="pickup-form" disabled={isSubmitting} className={`flex-1 ${primaryButton}`}>
                  {isSubmitting ? 'Placing order...' : 'Place order'}
                </button>
              </div>
            ) : isAuthenticated ? (
              <button type="button" onClick={() => setStep('pickup')} className={`w-full ${primaryButton}`}>
                Choose pickup
              </button>
            ) : (
              <Link href="/" onClick={handleClose} className={`block text-center ${primaryButton}`}>
                Sign in to order
              </Link>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
