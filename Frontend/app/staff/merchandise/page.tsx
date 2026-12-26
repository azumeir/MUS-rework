'use client';

import React, { useState, useEffect, useCallback } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { useFormSubmit } from '@/hooks/useFormSubmit';
import { useAuth } from '@/context/AuthContext';
import { merchApi } from '@/lib/api';
import { MerchProduct, MerchOrder } from '@/lib/types';
import Dialog from '@/components/Dialog';
import {
  divided,
  field,
  FormField,
  muted,
  Notice,
  NoticeMessage,
  page,
  PageHeader,
  primaryButton,
  secondaryButton,
  SelectField,
  tableHead,
  Tabs,
  TextAreaField,
  textButton,
} from '@/components/ui';

const STATUS_LABELS: Record<string, string> = {
  pending: 'Being prepared',
  ready_for_pickup: 'Ready to collect',
  fulfilled: 'Collected and paid',
  cancelled: 'Cancelled',
};

const EMPTY_PRODUCT = {
  name: '',
  category: 'Apparel',
  price: '',
  stock: '',
  sizes: 'S, M, L, XL',
  imageUrl: '',
  description: '',
};

const TABS = [
  { id: 'inventory', label: 'Stock' },
  { id: 'orders', label: 'Orders' },
] as const;

const LOW_STOCK = 20;
const STOCK_STEPS = [-5, -1, 1, 5];
const cell = 'py-3 pr-6 align-top';

type OrderAction = 'ready_for_pickup' | 'fulfilled' | 'cancelled';

export default function StaffMerchandisePage() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<'inventory' | 'orders'>('inventory');
  const [products, setProducts] = useState<MerchProduct[]>([]);
  const [orders, setOrders] = useState<MerchOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [notification, setNotification] = useState<NoticeMessage | null>(null);
  const [productsStatus, setProductsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [ordersError, setOrdersError] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const form = useFormSubmit();
  const [newProduct, setNewProduct] = useState(EMPTY_PRODUCT);

  const loadProducts = useCallback(async () => {
    try {
      setProducts(await merchApi.getProducts());
      setProductsStatus('ready');
    } catch {
      setProductsStatus('error');
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(false);
    try {
      setOrders(await merchApi.getOrders());
    } catch {
      setOrdersError(true);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadProducts();
    loadOrders();
  }, [isAuthenticated, loadProducts, loadOrders]);

  const reportError = (prefix: string, error: unknown) =>
    setNotification({ type: 'error', text: `${prefix} ${error instanceof Error ? error.message : 'Please try again.'}` });

  const handleCreateProduct = (e: React.FormEvent) => form.submit(e, async () => {
    const cleanName = newProduct.name.trim();
    const cleanSku = 'MU-' + cleanName.replace(/[^A-Za-z0-9]/g, '-').toUpperCase().slice(0, 10) + '-' + Math.floor(100 + Math.random() * 900);
    const priceNum = Number(newProduct.price) || 0;
    const stockNum = Number(newProduct.stock) || 0;

    const payload = {
      name: cleanName,
      sku: cleanSku,
      category: newProduct.category,
      price: priceNum,
      stockQty: stockNum,
      sizes: newProduct.sizes.split(',').map((s) => s.trim()).filter(Boolean),
      image_url: newProduct.imageUrl.trim() || undefined,
      description: newProduct.description,
    };

    await merchApi.addProduct(payload);
    setNotification({ type: 'success', text: `"${cleanName}" is now in the shop.` });
    setShowAddModal(false);
    setNewProduct(EMPTY_PRODUCT);
    await loadProducts();
  });

  const handleQuickStockUpdate = async (product: MerchProduct, delta: number) => {
    setBusyId(product.id);
    try {
      await merchApi.updateStock(product.id, { delta });
      await loadProducts();
      setNotification({ type: 'success', text: `Stock updated for ${product.name}.` });
    } catch (error) {
      reportError(`Stock was not changed for ${product.name}.`, error);
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatusUpdate = async (orderId: number, status: OrderAction) => {
    setBusyId(orderId);
    try {
      const updated = await merchApi.updateOrderStatus(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      setNotification({ type: 'success', text: `Order ${orderId}: ${STATUS_LABELS[status].toLowerCase()}.` });
      if (status === 'cancelled') await loadProducts();
    } catch (error) {
      reportError(`Order ${orderId} was not changed.`, error);
    } finally {
      setBusyId(null);
    }
  };

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <RoleGuard allowedRoles={['Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Stock and orders">
          <button type="button" onClick={() => { form.clearError(); setShowAddModal(true); }} className={primaryButton}>
            Add a product
          </button>
        </PageHeader>

        <div className="mt-6 empty:hidden">
          <Notice notice={notification} onDismiss={() => setNotification(null)} />
        </div>

        <div className="mt-6">
          <Tabs
            tabs={TABS}
            active={activeTab}
            onChange={(tab) => {
              setActiveTab(tab);
              if (tab === 'orders') loadOrders();
            }}
          />
        </div>

        {activeTab === 'inventory' && (
          <section aria-label="Stock" className="mt-6">
            <input
              type="search"
              aria-label="Search products"
              placeholder="Search products"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`w-full max-w-md ${field}`}
            />
            {filtered.length === 0 ? (
              <p className="py-6 text-base">
                {productsStatus === 'loading'
                  ? 'Loading products...'
                  : productsStatus === 'error'
                  ? 'Products could not be loaded. Refresh the page to try again.'
                  : 'No products match.'}
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-base">
                  <thead className={tableHead}>
                    <tr>
                      <th className="py-3 pr-6">Product</th>
                      <th className="py-3 pr-6">Category</th>
                      <th className="py-3 pr-6 text-right">Price</th>
                      <th className="py-3 pr-6 text-right">In stock</th>
                      <th className="py-3">Change stock</th>
                    </tr>
                  </thead>
                  <tbody className={divided}>
                    {filtered.map((item) => {
                      const stock = item.stock || 0;
                      return (
                        <tr key={item.id}>
                          <td className={cell}>
                            <div className="flex items-start gap-3">
                              <img
                                src={item.image_url || '/assets/logo.png'}
                                alt=""
                                loading="lazy"
                                className="w-12 h-12 p-1 rounded-sm bg-[#e9e9e9] object-contain shrink-0"
                                onError={(e) => { e.currentTarget.src = '/assets/logo.png'; }}
                              />
                              <div>
                                <p className="font-semibold">{item.name}</p>
                                <p className={`text-sm ${muted}`}>{item.sku}</p>
                              </div>
                            </div>
                          </td>
                          <td className={cell}>{item.category}</td>
                          <td className={`${cell} text-right`}>${Number(item.price).toFixed(2)}</td>
                          <td className={`${cell} text-right`}>
                            {stock}
                            {stock <= LOW_STOCK && (
                              <span className="block text-sm font-semibold text-rose-700 dark:text-rose-300">
                                {stock === 0 ? 'Sold out' : 'Low'}
                              </span>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="flex gap-1">
                              {STOCK_STEPS.map((step) => (
                                <button
                                  key={step}
                                  type="button"
                                  aria-label={`${step > 0 ? 'Add' : 'Remove'} ${Math.abs(step)} ${item.name}`}
                                  onClick={() => handleQuickStockUpdate(item, step)}
                                  disabled={busyId === item.id || stock + step < 0}
                                  className="w-10 py-1 rounded-md border border-neutral-400 dark:border-neutral-500 text-sm font-semibold hover:border-neutral-900 dark:hover:border-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  {step > 0 ? `+${step}` : step}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'orders' && (
          <section aria-label="Orders">
            {orders.length === 0 ? (
              <p className="py-6 text-base">
                {ordersLoading ? 'Loading orders...' : ordersError ? 'Orders could not be loaded. Choose Orders again to retry.' : 'No orders yet.'}
              </p>
            ) : (
              <ul className={divided}>
                {orders.map((order) => (
                  <li key={order.id} className="py-5 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-x-8 gap-y-3 text-base">
                    <div>
                      <h2 className="font-semibold">
                        Order {order.id}, {order.purchaser_name || 'name not given'}
                      </h2>
                      <p className={`text-sm break-words ${muted}`}>{order.purchaser_email || 'No email'}</p>
                      <p className="mt-1">
                        {STATUS_LABELS[order.status] || order.status}. Collect from {order.pickup_option || 'a place not given'}.
                      </p>
                      {order.notes && <p className="mt-1 break-words">Note: {order.notes}</p>}
                    </div>
                    <div>
                      {order.items?.map((item) => (
                        <p key={item.id}>
                          {item.quantity} x {item.product_name}
                          {item.selected_size ? `, size ${item.selected_size}` : ''}
                        </p>
                      ))}
                      <p className="font-semibold">${Number(order.total).toFixed(2)}</p>
                    </div>
                    <div className="flex flex-wrap items-start gap-3 md:justify-end">
                      {order.status === 'pending' && (
                        <button type="button" onClick={() => handleOrderStatusUpdate(order.id, 'ready_for_pickup')} disabled={busyId === order.id} className={secondaryButton}>
                          Ready to collect
                        </button>
                      )}
                      {(order.status === 'pending' || order.status === 'ready_for_pickup') && (
                        <>
                          <button type="button" onClick={() => handleOrderStatusUpdate(order.id, 'fulfilled')} disabled={busyId === order.id} className={secondaryButton}>
                            Collected and paid
                          </button>
                          <button type="button" onClick={() => handleOrderStatusUpdate(order.id, 'cancelled')} disabled={busyId === order.id} className={`py-2 ${textButton}`}>
                            Cancel order
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {showAddModal && (
          <Dialog title="Add a product" onClose={() => setShowAddModal(false)}>
            <form onSubmit={handleCreateProduct} className="space-y-5">
              <Notice notice={form.error ? { type: 'error', text: form.error } : null} />
              <FormField id="product-name" label="Name" required maxLength={160} value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-4">
                <SelectField id="product-category" label="Category" value={newProduct.category} onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}>
                  {['Apparel', 'Accessories', 'Stationery', 'MU League', 'Uniforms & Lab'].map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </SelectField>
                <FormField id="product-price" label="Price, $" type="number" step="0.01" min="0" required value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })} />
                <FormField id="product-stock" label="In stock" type="number" step="1" min="0" required value={newProduct.stock} onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })} />
              </div>
              <FormField id="product-sizes" label="Sizes" value={newProduct.sizes} onChange={(e) => setNewProduct({ ...newProduct, sizes: e.target.value })} hint="Separate with commas. Leave blank for one size." />
              <FormField id="product-image" label="Picture link, optional" type="url" value={newProduct.imageUrl} onChange={(e) => setNewProduct({ ...newProduct, imageUrl: e.target.value })} />
              <TextAreaField id="product-details" label="Details" value={newProduct.description} onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })} />
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowAddModal(false)} className={secondaryButton}>
                  Cancel
                </button>
                <button type="submit" disabled={form.saving} className={primaryButton}>
                  {form.saving ? 'Adding...' : 'Add product'}
                </button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    </RoleGuard>
  );
}
