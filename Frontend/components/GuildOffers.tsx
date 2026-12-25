'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { offersApi } from '@/lib/api';
import { GuildOffer } from '@/lib/types';
import { LoadError, secondaryButton } from '@/components/ui';

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Please try again.');

function OfferCode({ offer }: { offer: Extract<GuildOffer, { status: 'active' }> }) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(offer.code, { width: 240, margin: 2 }))
      .then((image) => {
        if (!cancelled) setQr(image);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [offer.code]);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-4">
      {qr && <img src={qr} alt={`Offer code ${offer.code} as a QR code`} className="w-32 h-32 rounded-sm" />}
      <div>
        <p className="text-xl font-bold tabular-nums">{offer.code}</p>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          Show this at the counter before {clock(offer.expiresAt)}.
        </p>
      </div>
    </div>
  );
}

export default function GuildOffers() {
  const [offers, setOffers] = useState<GuildOffer[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadOffers = useCallback(async () => {
    try {
      setOffers(await offersApi.list());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadOffers();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') loadOffers();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, [loadOffers]);

  const run = async (offerId: string, action: () => Promise<unknown>) => {
    setBusyId(offerId);
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(errorText(reason));
    }
    await loadOffers();
    setBusyId(null);
  };

  if (status === 'loading') return <p className="text-base">Loading offers...</p>;
  if (status === 'error') return <LoadError onRetry={loadOffers}>The offers could not be loaded.</LoadError>;

  return (
    <div>
      {error && (
        <p role="alert" className="mb-2 text-base text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-700">
        {offers.map((offer) => (
          <li key={offer.id} className="py-4 first:pt-0 last:pb-0">
            <div className="flex justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold">
                  {offer.name}, {offer.discount.toLowerCase()}
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  {offer.location}. {offer.detail}
                </p>
              </div>
              <div className="shrink-0 text-right">
                {offer.status === 'available' && (
                  <button
                    type="button"
                    disabled={busyId === offer.id}
                    onClick={() => run(offer.id, () => offersApi.claim(offer.id))}
                    aria-label={`Get a code for ${offer.name}`}
                    className={secondaryButton}
                  >
                    {busyId === offer.id ? 'Getting code...' : 'Get code'}
                  </button>
                )}
                {offer.status === 'active' && (
                  <button
                    type="button"
                    disabled={busyId === offer.id}
                    onClick={() => run(offer.id, () => offersApi.cancel(offer.id))}
                    aria-label={`Cancel the code for ${offer.name}`}
                    className={secondaryButton}
                  >
                    Cancel
                  </button>
                )}
                {offer.status === 'used' && (
                  <p className="text-sm font-semibold">
                    Used at {clock(offer.usedAt)}
                    <span className="block font-normal text-neutral-600 dark:text-neutral-300">Available tomorrow</span>
                  </p>
                )}
                {offer.status === 'staff' && <p className="text-sm font-semibold">{offer.usedToday} used today</p>}
              </div>
            </div>
            {offer.status === 'active' && <OfferCode offer={offer} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
