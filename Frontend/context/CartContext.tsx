'use client';

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { CartItem, MerchProduct } from '@/lib/types';

interface CartContextType {
  items: CartItem[];
  addItem: (product: MerchProduct, quantity?: number, selectedSize?: string) => void;
  removeItem: (productId: number, selectedSize?: string) => void;
  updateQuantity: (productId: number, quantity: number, selectedSize?: string) => void;
  clearCart: () => void;
  totalCount: number;
  subtotal: number;
  leftToAdd: (product: MerchProduct) => number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, sessionExpired } = useAuth();
  const signedInRef = useRef(false);
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('musCart');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch (e) {
      console.warn('Failed to parse cart storage:', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem('musCart', JSON.stringify(items));
    } catch (e) {
      console.warn('Failed to save cart:', e);
    }
  }, [items, isLoaded]);

  useEffect(() => {
    if (signedInRef.current && !user && !sessionExpired) setItems([]);
    signedInRef.current = Boolean(user);
  }, [user, sessionExpired]);

  const leftToAdd = (product: MerchProduct) =>
    Math.max(0, (product.stock ?? 0) - items.filter((i) => i.product.id === product.id).reduce((sum, i) => sum + i.quantity, 0));

  const addItem = (product: MerchProduct, quantity = 1, selectedSize?: string) => {
    setItems((prev) => {
      const inCart = prev.filter((i) => i.product.id === product.id).reduce((sum, i) => sum + i.quantity, 0);
      const allowed = Math.min(quantity, Math.max(0, (product.stock ?? 0) - inCart));
      if (allowed <= 0) return prev;
      const isSameLine = (i: CartItem) => i.product.id === product.id && i.selectedSize === selectedSize;
      if (prev.some(isSameLine)) {
        return prev.map((i) => (isSameLine(i) ? { product, selectedSize, quantity: i.quantity + allowed } : i));
      }
      return [...prev, { product, quantity: allowed, selectedSize }];
    });
    setIsCartOpen(true);
  };

  const removeItem = (productId: number, selectedSize?: string) => {
    setItems((prev) =>
      prev.filter(
        (i) => !(i.product.id === productId && i.selectedSize === selectedSize)
      )
    );
  };

  const updateQuantity = (productId: number, quantity: number, selectedSize?: string) => {
    if (quantity <= 0) {
      removeItem(productId, selectedSize);
      return;
    }
    setItems((prev) => {
      const inOtherSizes = prev
        .filter((i) => i.product.id === productId && i.selectedSize !== selectedSize)
        .reduce((sum, i) => sum + i.quantity, 0);
      return prev.map((item) =>
        item.product.id === productId && item.selectedSize === selectedSize
          ? { ...item, quantity: Math.max(1, Math.min(quantity, (item.product.stock ?? 0) - inOtherSizes)) }
          : item
      );
    });
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.product.price) || 0) * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        totalCount,
        subtotal,
        leftToAdd,
        isCartOpen,
        setIsCartOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
