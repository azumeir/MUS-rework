'use client';

import React from 'react';
import { field, LoadError, muted, secondaryButton } from '@/components/ui';
import { useCart } from '@/context/CartContext';
import { MerchProduct } from '@/lib/types';

interface ProductCatalogGridProps {
  products: MerchProduct[];
  search: string;
  selectedCategory: string;
  sortBy: 'name_asc' | 'name_desc' | 'price_asc' | 'price_desc';
  categories: string[];
  onSearchChange: (value: string) => void;
  onSelectCategory: (cat: string) => void;
  onSortChange: (sort: 'name_asc' | 'name_desc' | 'price_asc' | 'price_desc') => void;
  onOpenProduct: (product: MerchProduct) => void;
  onQuickAdd: (product: MerchProduct) => void;
  loading: boolean;
  hasError: boolean;
  onRetry: () => void;
}

export default function ProductCatalogGrid({
  products,
  search,
  selectedCategory,
  sortBy,
  categories,
  onSearchChange,
  onSelectCategory,
  onSortChange,
  onOpenProduct,
  onQuickAdd,
  loading,
  hasError,
  onRetry,
}: ProductCatalogGridProps) {
  const { leftToAdd } = useCart();
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search products"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search products"
          className={`w-full sm:w-auto sm:flex-1 ${field}`}
        />
        <select
          aria-label="Category"
          value={selectedCategory}
          onChange={(e) => onSelectCategory(e.target.value)}
          className={`flex-1 sm:flex-none ${field}`}
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {category === 'All' ? 'All categories' : category}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort products"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as ProductCatalogGridProps['sortBy'])}
          className={`flex-1 sm:flex-none ${field}`}
        >
          <option value="name_asc">Name, A to Z</option>
          <option value="name_desc">Name, Z to A</option>
          <option value="price_asc">Price, low to high</option>
          <option value="price_desc">Price, high to low</option>
        </select>
      </div>

      {hasError ? (
        <LoadError onRetry={onRetry}>The products could not be loaded.</LoadError>
      ) : (
        <p role="status" className={`text-sm ${muted}`}>
          {loading
            ? 'Loading products...'
            : products.length === 0
            ? 'No products match.'
            : `${products.length} ${products.length === 1 ? 'product' : 'products'}`}
        </p>
      )}

      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
        {products.map((product) => (
          <li key={product.id} className="flex flex-col">
            <button type="button" onClick={() => onOpenProduct(product)} className="group text-left cursor-pointer">
              <span className="aspect-square bg-[#e9e9e9] flex items-center justify-center p-5 rounded-md">
                <img
                  loading="lazy"
                  src={product.image_url || '/assets/logo.png'}
                  alt=""
                  onError={(e) => { e.currentTarget.src = '/assets/logo.png'; }}
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <span className="mt-3 block text-base font-semibold break-words group-hover:underline underline-offset-4">
                {product.name}
              </span>
            </button>
            <p className="mt-1 text-base">${Number(product.price).toFixed(2)}</p>
            <div className="mt-3">
              <button
                type="button"
                onClick={() => onQuickAdd(product)}
                disabled={leftToAdd(product) === 0}
                aria-label={product.stock ? `Add ${product.name} to cart` : `${product.name} is sold out`}
                className={secondaryButton}
              >
                {!product.stock ? 'Sold out' : leftToAdd(product) === 0 ? 'All in your cart' : product.sizes && product.sizes.length > 1 ? 'Choose size' : 'Add to cart'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
