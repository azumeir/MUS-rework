'use client';

import React, { useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { homePathFor } from '@/lib/roles';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles?: string[];
  requireAuth?: boolean;
}

export default function RoleGuard({
  children,
  allowedRoles,
  requireAuth = true,
}: RoleGuardProps) {
  const { isAuthenticated, role, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // If specific roles are required, authentication is strictly required
  const effectiveRequireAuth = requireAuth || Boolean(allowedRoles && allowedRoles.length > 0);

  const normalizedCurrentRole = (role || '').toLowerCase();

  const hasPermission = useMemo(() => {
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }
    if (!role) {
      return false;
    }
    return allowedRoles.some((r) =>
      normalizedCurrentRole.includes(r.toLowerCase())
    );
  }, [allowedRoles, role, normalizedCurrentRole]);

  useEffect(() => {
    if (loading) return;

    // 1. Unauthenticated users cannot access protected routes
    if (effectiveRequireAuth && !isAuthenticated) {
      if (pathname !== '/') {
        router.replace('/');
      }
      return;
    }

    // 2. Role permission check for authenticated users
    if (allowedRoles && allowedRoles.length > 0 && !hasPermission) {
      const fallback = isAuthenticated ? homePathFor(role) : '/';

      if (pathname !== fallback) {
        router.replace(fallback);
      }
    }
  }, [
    loading,
    effectiveRequireAuth,
    isAuthenticated,
    allowedRoles,
    hasPermission,
    role,
    pathname,
    router,
  ]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center text-neutral-600 dark:text-neutral-300">
        <p>Loading...</p>
      </div>
    );
  }

  if (effectiveRequireAuth && !isAuthenticated) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center text-neutral-600 dark:text-neutral-300">
        <p>Taking you to sign in...</p>
      </div>
    );
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasPermission) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center text-neutral-600 dark:text-neutral-300">
        <p>Your account cannot open this page. Taking you to your home page...</p>
      </div>
    );
  }

  return <>{children}</>;
}

