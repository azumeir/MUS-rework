'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { merchApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { MerchProduct, MerchOrder } from '@/lib/types';
import {
  ProductCatalogGrid,
  ProductDetailModal,
  OrderHistoryList,
} from '@/components/merchandise';
import { page, PageHeader, Tabs } from '@/components/ui';

const CATEGORIES = ['All', 'Apparel', 'Accessories', 'Stationery', 'MU League', 'Uniforms & Lab'];

export default function MerchandisePage() {
  const { addItem, isCartOpen } = useCart();
  const { isAuthenticated } = useAuth();

  const [activeTab, setActiveTab] = useState<'catalog' | 'orders'>('catalog');
  const [products, setProducts] = useState<MerchProduct[]>([]);
  const [orders, setOrders] = useState<MerchOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'price_asc' | 'price_desc'>('name_asc');

  const [activeModalProduct, setActiveModalProduct] = useState<MerchProduct | null>(null);
  const [modalSize, setModalSize] = useState<string | undefined>();
  const [modalQty, setModalQty] = useState(1);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setCatalogError(false);
    try {
      setProducts(await merchApi.getProducts());
    } catch {
      setCatalogError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(false);
    try {
      setOrders(await merchApi.getMyOrders());
    } catch {
      setOrdersError(true);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isCartOpen) loadProducts();
  }, [isCartOpen, loadProducts]);

  useEffect(() => {
    if (isAuthenticated && !isCartOpen) loadOrders();
  }, [isAuthenticated, isCartOpen, loadOrders]);

  const filteredProducts = products
    .filter((p) => {
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(search.toLowerCase()));
      return matchCat && matchSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      return a.name.localeCompare(b.name);
    });

  const handleOpenProduct = (product: MerchProduct) => {
    setActiveModalProduct(product);
    setModalSize(product.sizes?.[0]);
    setModalQty(1);
  };

  const handleAddToCartFromModal = () => {
    if (!activeModalProduct) return;
    addItem(activeModalProduct, modalQty, modalSize);
    setActiveModalProduct(null);
  };

  return (
    <div className={`${page} space-y-6`}>
      <PageHeader title="Merchandise" intro="Order online, then pay when you collect." />

      {isAuthenticated && (
        <Tabs
          tabs={[
            { id: 'catalog', label: 'Shop' },
            { id: 'orders', label: orders.length > 0 ? `My orders (${orders.length})` : 'My orders' },
          ]}
          active={activeTab}
          onChange={(tab) => {
            setActiveTab(tab);
            if (tab === 'orders') loadOrders();
          }}
        />
      )}

      {activeTab === 'catalog' && (
        <ProductCatalogGrid
          products={filteredProducts}
          search={search}
          selectedCategory={selectedCategory}
          sortBy={sortBy}
          categories={CATEGORIES}
          onSearchChange={setSearch}
          onSelectCategory={setSelectedCategory}
          onSortChange={setSortBy}
          onOpenProduct={handleOpenProduct}
          onQuickAdd={(p) => (p.sizes && p.sizes.length > 1 ? handleOpenProduct(p) : addItem(p, 1, p.sizes?.[0]))}
          loading={loading}
          hasError={catalogError}
          onRetry={loadProducts}
        />
      )}

      {activeTab === 'orders' && (
        <OrderHistoryList
          orders={orders}
          ordersLoading={ordersLoading}
          hasError={ordersError}
          onRefresh={loadOrders}
          onStartShopping={() => setActiveTab('catalog')}
        />
      )}

      <ProductDetailModal
        product={activeModalProduct}
        selectedSize={modalSize}
        quantity={modalQty}
        onClose={() => setActiveModalProduct(null)}
        onSelectSize={setModalSize}
        onQuantityChange={setModalQty}
        onAddToCart={handleAddToCartFromModal}
      />
    </div>
  );
}
