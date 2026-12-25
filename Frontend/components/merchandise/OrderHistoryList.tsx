'use client';

import React from 'react';
import { MerchOrder } from '@/lib/types';
import { formatWhen } from '@/lib/dateUtils';
import { LoadError, muted, secondaryButton, textButton } from '@/components/ui';

const STATUS: Record<string, { label: string; color: string; isClosed?: boolean }> = {
  pending: { label: 'being prepared', color: '' },
  ready_for_pickup: { label: 'ready to collect', color: 'text-emerald-800 dark:text-emerald-300' },
  fulfilled: { label: 'collected', color: '' },
  cancelled: { label: 'cancelled', color: 'text-rose-800 dark:text-rose-300', isClosed: true },
};

interface OrderHistoryListProps {
  orders: MerchOrder[];
  ordersLoading: boolean;
  hasError: boolean;
  onRefresh: () => void;
  onStartShopping: () => void;
}

export default function OrderHistoryList({
  orders,
  ordersLoading,
  hasError,
  onRefresh,
  onStartShopping,
}: OrderHistoryListProps) {
  if (hasError) return <LoadError onRetry={onRefresh}>Your orders could not be loaded.</LoadError>;
  if (ordersLoading && orders.length === 0) return <p className="text-base">Loading your orders...</p>;
  if (orders.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-base">You have not ordered anything yet.</p>
        <button type="button" onClick={onStartShopping} className={secondaryButton}>
          Browse the shop
        </button>
      </div>
    );
  }

  return (
    <div>
      <button type="button" onClick={onRefresh} disabled={ordersLoading} className={textButton}>
        {ordersLoading ? 'Refreshing...' : 'Refresh'}
      </button>
      <ul className="max-w-3xl divide-y divide-neutral-300 dark:divide-neutral-700">
        {orders.map((order) => {
          const status = STATUS[(order.status || '').toLowerCase()] ?? STATUS.pending;
          return (
            <li key={order.id} className="py-6">
              <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
                <h2 className="text-lg font-semibold">
                  Order {order.id}: <span className={status.color}>{status.label}</span>
                </h2>
                <p className="text-lg font-semibold">${Number(order.total).toFixed(2)}</p>
              </div>
              <p className={`text-sm ${muted}`}>
                Ordered {formatWhen(order.created_at)}, {order.is_paid ? 'paid' : status.isClosed ? 'not charged' : 'pay when you collect'}
              </p>
              <p className="mt-2 text-base">
                {order.pickup_ready_at && !status.isClosed
                  ? `Ready since ${formatWhen(order.pickup_ready_at)}. Collect from ${order.pickup_option || 'the pickup desk'}.`
                  : `Collect from ${order.pickup_option || 'the pickup desk'}.`}
              </p>

              <ul className="mt-4 space-y-3">
                {(order.items ?? []).map((item) => (
                  <li key={item.id} className="flex items-center gap-4 text-base">
                    <img
                      src={item.product_image_url || '/assets/logo.png'}
                      alt=""
                      onError={(e) => { e.currentTarget.src = '/assets/logo.png'; }}
                      className="w-14 h-14 p-1 rounded-sm bg-[#e9e9e9] object-contain shrink-0"
                    />
                    <p className="min-w-0 flex-1 break-words">
                      {item.product_name || `Product ${item.product_id}`}
                      <span className={`block text-sm ${muted}`}>
                        {item.selected_size ? `Size ${item.selected_size}, ` : ''}
                        {item.quantity} at ${Number(item.unit_price).toFixed(2)}
                      </span>
                    </p>
                    <p>${(Number(item.quantity) * Number(item.unit_price)).toFixed(2)}</p>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
