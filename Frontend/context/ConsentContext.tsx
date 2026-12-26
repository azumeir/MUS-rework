'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { ConsentPreferences } from '@/lib/types';
import { consentApi } from '@/lib/api';

interface ConsentContextType {
  consent: ConsentPreferences | null;
  isBannerVisible: boolean;
  acceptAll: () => Promise<void>;
  savePreferences: (prefs: ConsentPreferences) => Promise<void>;
  showPreferencesModal: boolean;
  setShowPreferencesModal: (show: boolean) => void;
  openPreferences: () => void;
}

const defaultPreferences: ConsentPreferences = {
  essential: true,
  analytics: true,
  email: true,
  payment: true,
  ai: true,
};

const ConsentContext = createContext<ConsentContextType | undefined>(undefined);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<ConsentPreferences | null>(null);
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // 1. Instant optimistic rehydration from local cache
    let hasLocalRecord = false;
    try {
      const stored = localStorage.getItem('userConsent');
      if (stored) {
        const parsed = JSON.parse(stored);
        setConsent(parsed);
        setIsBannerVisible(false);
        hasLocalRecord = true;
      }
    } catch {
      // ignore JSON parse errors
    }

    // 2. Query server/database to sync cross-browser or authenticated consent
    consentApi
      .get()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.preferences) {
          setConsent(res.preferences);
          try {
            localStorage.setItem('userConsent', JSON.stringify(res.preferences));
          } catch {
            // ignore localStorage quota errors
          }
          setIsBannerVisible(false);
        } else if (!hasLocalRecord) {
          setIsBannerVisible(true);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        // If neither local cache nor server has consent preferences, reveal banner
        if (!hasLocalRecord) {
          setIsBannerVisible(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const openPreferences = useCallback(() => {
    setShowPreferencesModal(true);
  }, []);

  const acceptAll = async () => {
    try {
      localStorage.setItem('userConsent', JSON.stringify(defaultPreferences));
    } catch {}
    setConsent(defaultPreferences);
    setIsBannerVisible(false);
    setShowPreferencesModal(false);

    try {
      await consentApi.save(defaultPreferences);
    } catch (error) {
      console.warn('Could not persist consent to server:', error);
    }
  };

  const savePreferences = async (prefs: ConsentPreferences) => {
    const finalPrefs: ConsentPreferences = { ...prefs, essential: true };
    try {
      localStorage.setItem('userConsent', JSON.stringify(finalPrefs));
    } catch {}
    setConsent(finalPrefs);
    setIsBannerVisible(false);
    setShowPreferencesModal(false);

    try {
      await consentApi.save(finalPrefs);
    } catch (error) {
      console.warn('Could not persist consent to server:', error);
    }
  };

  return (
    <ConsentContext.Provider
      value={{
        consent,
        isBannerVisible,
        acceptAll,
        savePreferences,
        showPreferencesModal,
        setShowPreferencesModal,
        openPreferences,
      }}
    >
      {children}
    </ConsentContext.Provider>
  );
}

export function useConsent() {
  const context = useContext(ConsentContext);
  if (!context) {
    throw new Error('useConsent must be used within a ConsentProvider');
  }
  return context;
}
