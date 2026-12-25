'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import { useAuth } from '@/context/AuthContext';
import { eventsApi, offersApi, passApi, qrLogsApi, rewardsApi, timetableApi } from '@/lib/api';
import { parseClassQr } from '@/lib/classSessions';
import { formatWhen } from '@/lib/dateUtils';
import RoleGuard from '@/components/RoleGuard';
import GuildOffers from '@/components/GuildOffers';
import { field, muted, Notice, NoticeMessage, page, PageHeader, primaryButton, secondaryButton, Tabs } from '@/components/ui';

interface ActivityRecord {
  id: number;
  eventTitle: string;
  timestamp: string;
  status: string;
}

type Tab = 'pass' | 'scanner' | 'offers';

const TABS: { id: Tab; label: string }[] = [
  { id: 'pass', label: 'My pass' },
  { id: 'scanner', label: 'Scan a code' },
  { id: 'offers', label: 'Guild offers' },
];
const SCANNER_ID = 'qr-camera-stream';
const REPEAT_SCAN_MS = 4000;

const redeemCode = async (code: string, isStaff: boolean): Promise<string> => {
  if (code.startsWith('MUSPASS.')) {
    if (!isStaff) throw new Error('This is a campus pass. Only staff can check passes.');
    const holder = await passApi.verify(code);
    return `Valid pass: ${holder.name}, ${holder.role}${holder.studentId ? `, ID ${holder.studentId}` : ''}.`;
  }
  if (/^PERK-/i.test(code)) {
    if (!isStaff) throw new Error('This is a Guild offer code. Show it at the counter for staff to scan.');
    const { offer, student } = await offersApi.redeem(code);
    return `${offer.name}, ${offer.discount.toLowerCase()}: give this to ${student.name}${student.studentId ? `, ID ${student.studentId}` : ''}. The code is now used.`;
  }
  const classQr = parseClassQr(code);
  if (classQr) {
    const result = await timetableApi.checkIn(classQr);
    return result.message;
  }
  if (code.startsWith('REWD-')) {
    const result = await rewardsApi.claim(code);
    return result.message;
  }
  if (code.startsWith('COMP-')) {
    const result = await eventsApi.registerCompetition({ token: code });
    return result.message;
  }
  throw new Error('This code is not recognised. Scan a class, competition or reward code from MUSEngage.');
};

export default function QrPassPage() {
  const { user, isAuthenticated, role } = useAuth();
  const isStaff = /staff|admin/i.test(role || '');

  const [chosenTab, setActiveTab] = useState<Tab | null>(null);
  const activeTab = chosenTab ?? (isStaff ? 'scanner' : 'pass');
  const [passQr, setPassQr] = useState('');
  const [passStatus, setPassStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [points, setPoints] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityRecord[]>([]);
  const [activityStatus, setActivityStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const [cameraActive, setCameraActive] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [scanResult, setScanResult] = useState<NoticeMessage | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const isProcessingRef = useRef(false);
  const lastScanRef = useRef({ code: '', at: 0 });

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || user?.email || '';

  const loadPass = useCallback(async () => {
    try {
      const [pass, { default: QRCode }] = await Promise.all([passApi.get(), import('qrcode')]);
      setPassQr(await QRCode.toDataURL(pass.token, { width: 320, margin: 2, errorCorrectionLevel: 'M' }));
      setPassStatus('ready');
      return new Date(pass.expiresAt).getTime() - Date.now();
    } catch {
      setPassQr('');
      setPassStatus('error');
      return null;
    }
  }, []);

  const loadActivity = useCallback(async () => {
    const [pointsResult, logsResult] = await Promise.allSettled([
      rewardsApi.getPoints(user?.id ?? 0),
      qrLogsApi.getLogs(),
    ]);
    if (pointsResult.status === 'fulfilled') setPoints(pointsResult.value);
    if (logsResult.status === 'fulfilled') {
      setActivity(logsResult.value);
      setActivityStatus('ready');
    } else {
      setActivityStatus('error');
    }
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const refresh = async () => {
      const remaining = await loadPass();
      if (!cancelled && remaining !== null) timer = setTimeout(refresh, Math.max(30_000, remaining - 30_000));
    };
    refresh();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAuthenticated, loadPass]);

  useEffect(() => {
    if (isAuthenticated) loadActivity();
  }, [isAuthenticated, loadActivity]);

  const handleCode = useCallback(
    async (rawValue: string) => {
      const code = rawValue.trim();
      if (!code || isProcessingRef.current) return;

      isProcessingRef.current = true;
      setIsProcessing(true);
      try {
        const message = await redeemCode(code, isStaff);
        setScanResult({ type: 'success', text: message });
        setCodeInput('');
        await loadActivity();
      } catch (error) {
        setScanResult({
          type: 'error',
          text: error instanceof Error ? error.message : 'This code could not be checked. Please try again.',
        });
      } finally {
        lastScanRef.current = { code, at: Date.now() };
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [isStaff, loadActivity]
  );

  useEffect(() => {
    if (activeTab !== 'scanner' || !cameraActive) return;
    let scanner: Html5Qrcode | null = null;
    let started: Promise<unknown> = Promise.resolve();
    let cancelled = false;

    import('html5-qrcode').then(({ Html5Qrcode: Scanner }) => {
      if (cancelled) return;
      scanner = new Scanner(SCANNER_ID);
      started = scanner
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
          (text) => {
            const last = lastScanRef.current;
            const isSameScan = last.code === text.trim() && Date.now() - last.at < REPEAT_SCAN_MS;
            if (!isSameScan) handleCode(text);
          },
          () => {}
        )
        .catch(() => {
          setScanResult({
            type: 'error',
            text: 'The camera could not start. Allow camera access, or type the code below.',
          });
          setCameraActive(false);
        });
    });

    return () => {
      cancelled = true;
      started
        .then(() => (scanner?.isScanning ? scanner.stop() : undefined))
        .then(() => scanner?.clear())
        .catch(() => {});
    };
  }, [activeTab, cameraActive, handleCode]);

  return (
    <RoleGuard allowedRoles={['Student', 'Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title={isStaff ? 'Codes and passes' : 'Campus pass'} />

        <div className="mt-5">
          <Tabs tabs={TABS} active={activeTab} onChange={setActiveTab} />
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-x-16 gap-y-12">
          <div className="min-w-0">
            {activeTab === 'pass' && (
              <section aria-label="My pass" className="max-w-md">
                <div className="overflow-hidden rounded-md border border-neutral-300 dark:border-neutral-700 bg-white text-neutral-900">
                  <div className="flex items-center gap-3 px-5 py-4 bg-[#8B2140] text-white">
                    <img src="/assets/crest.png" alt="" className="h-9 w-auto brightness-0 invert" />
                    <p className="text-base font-semibold">Murdoch University</p>
                    <p className="ml-auto text-base">{role}</p>
                  </div>
                  <div className="p-5 flex flex-wrap items-center gap-5">
                    <div className="w-44 h-44 flex items-center justify-center text-center">
                      {passStatus === 'ready' ? (
                        <img src={passQr} alt={`Campus pass QR code for ${displayName}`} className="w-full h-auto" />
                      ) : passStatus === 'loading' ? (
                        <span className="text-sm">Loading your pass...</span>
                      ) : (
                        <span role="alert" className="text-sm text-rose-700">Your pass could not be loaded.</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xl font-bold break-words">{displayName}</h2>
                      {user?.studentId && <p className="mt-1 text-base">ID {user.studentId}</p>}
                      <p className="mt-1 text-base">
                        {points === null ? 'Points unavailable' : `${points.toLocaleString()} reward points`}
                      </p>
                    </div>
                  </div>
                </div>
                <p className={`mt-4 text-base ${muted}`}>
                  Show this to staff. The code changes every 5 minutes, so a screenshot stops working.
                </p>
                <button
                  type="button"
                  onClick={loadPass}
                  className={`mt-3 ${secondaryButton}`}
                >
                  Get a new code
                </button>
              </section>
            )}

            {activeTab === 'offers' && (
              <section aria-labelledby="offers-heading" className="max-w-2xl">
                <h2 id="offers-heading" className="sr-only">
                  Guild offers
                </h2>
                <p className={`mb-6 text-base ${muted}`}>
                  {isStaff
                    ? 'Students show you a code that starts with PERK-. Check it under Scan a code, then give the discount.'
                    : 'Get a code when you are at the counter. It lasts 15 minutes, and each offer can be used once a day.'}
                </p>
                <GuildOffers />
              </section>
            )}

            {activeTab === 'scanner' && (
              <section aria-label="Scan a code" className="max-w-md space-y-5">
                <p className={`text-base ${muted}`}>
                  {isStaff
                    ? 'Check a campus pass or a Guild offer, or scan a class, competition or reward code.'
                    : 'Scan the code shown in class, at a competition or on a reward.'}
                </p>

                <button
                  type="button"
                  onClick={() => setCameraActive((prev) => !prev)}
                  className={secondaryButton}
                >
                  {cameraActive ? 'Turn camera off' : 'Use camera'}
                </button>

                {cameraActive && <div id={SCANNER_ID} className="w-full overflow-hidden rounded-md min-h-[250px] bg-black" />}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCode(codeInput);
                  }}
                >
                  <label htmlFor="scan-code" className="block text-base font-semibold mb-2">
                    Or type the code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="scan-code"
                      type="text"
                      required
                      autoComplete="off"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      className={`min-w-0 flex-1 ${field}`}
                    />
                    <button
                      type="submit"
                      disabled={isProcessing || !codeInput.trim()}
                      className={primaryButton}
                    >
                      {isProcessing ? 'Checking...' : 'Check code'}
                    </button>
                  </div>
                </form>

                <Notice notice={scanResult} />
              </section>
            )}
          </div>

          <section aria-labelledby="activity-heading" className="min-w-0">
            <h2 id="activity-heading" className="text-xl font-bold mb-2">
              Recent activity
            </h2>
            {activityStatus !== 'ready' || activity.length === 0 ? (
              <p className={`text-base ${muted}`}>
                {activityStatus === 'loading'
                  ? 'Loading your activity...'
                  : activityStatus === 'error'
                  ? 'Your activity could not be loaded. Refresh the page to try again.'
                  : 'Nothing yet. Check-ins, point claims and used offers appear here.'}
              </p>
            ) : (
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {activity.map((item) => (
                  <li key={item.id} className="py-3">
                    <p className="text-base font-semibold break-words">{item.eventTitle}</p>
                    <p className="text-sm">{item.status}</p>
                    <p className={`text-sm ${muted}`}>{formatWhen(item.timestamp)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </RoleGuard>
  );
}
