import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { AuthUser } from '@/contexts/AuthContext';
import { getFirebaseDb, isFirebaseConfigured } from '@/integrations/firebase/client';

const FIRST_RUN_KEY = 'habitex_firstRunAt';
const PAID_KEY = 'habitex_isPaid';
const PAID_AT_KEY = 'habitex_paidAt';

const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 7;

export type EntitlementState = {
  firstRunAt: number;
  isPaid: boolean;
  isInTrial: boolean;
  isLocked: boolean;
  trialDaysLeft: number;
};

function getOrInitFirstRunAt(): number {
  const existing = Number(localStorage.getItem(FIRST_RUN_KEY) ?? '0');
  if (Number.isFinite(existing) && existing > 0) {
    return existing;
  }

  // Don't initialize immediately - wait for Firebase sync first
  // This prevents creating a new trial date when logging in on a new device
  // The sync logic in Index.tsx will set this from Firebase if it exists
  const now = Date.now();

  // Only set if we're truly a new user (no user logged in yet)
  // Otherwise, wait for sync to complete
  const hasAttemptedSync = sessionStorage.getItem('sync_attempted');
  if (!hasAttemptedSync) {
    // First load - don't initialize yet, return current time for calculation
    // but don't save it
    console.log('⏳ Waiting for Firebase sync before initializing trial date');
    return now;
  }

  // Sync has been attempted, safe to initialize
  localStorage.setItem(FIRST_RUN_KEY, String(now));
  console.log('✅ Initialized new trial date:', new Date(now).toISOString());
  return now;
}

// Premium is granted ONLY by the server-written Firestore doc
// users/{uid}/settings/entitlement (client read-only in firestore.rules).
// The legacy localStorage flag is a display cache and grants nothing.
export function markAsPaid(): void {
  localStorage.setItem(PAID_KEY, '1');
  localStorage.setItem(PAID_AT_KEY, String(Date.now()));
  window.dispatchEvent(new Event('entitlement-updated'));
}

export function resetEntitlement(): void {
  localStorage.removeItem(PAID_KEY);
  localStorage.removeItem(PAID_AT_KEY);
  localStorage.removeItem(FIRST_RUN_KEY);
}

export function useEntitlement(user: AuthUser | null = null): EntitlementState {
  const [tick, setTick] = useState(0);
  const [serverPaid, setServerPaid] = useState(false);

  // Subscribe to the server-granted entitlement doc for the signed-in user.
  useEffect(() => {
    setServerPaid(false);
    if (!user?.id || !isFirebaseConfigured()) return;
    try {
      const ref = doc(getFirebaseDb(), 'users', user.id, 'settings', 'entitlement');
      return onSnapshot(
        ref,
        (snap) => setServerPaid(snap.exists() && snap.data()?.paid === true),
        () => setServerPaid(false)
      );
    } catch {
      return undefined;
    }
  }, [user?.id]);

  useEffect(() => {
    // Keep trial countdown reasonably fresh (once per minute).
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);

    // Listen for sync updates
    const handleUpdate = () => setTick((t) => t + 1);
    window.addEventListener('entitlement-updated', handleUpdate);

    return () => {
      window.clearInterval(id);
      window.removeEventListener('entitlement-updated', handleUpdate);
    };
  }, []);

  return useMemo(() => {
    void tick;
    const firstRunAt = getOrInitFirstRunAt();

    // Check if user is whitelisted (rajdeepkumar200@gmail.com gets free premium access)
    const isWhitelisted = user?.email === 'rajdeepkumar200@gmail.com';

    // User is considered paid if they have paid OR are whitelisted
    // Owner whitelist kept client-side so RAJDEEP is never locked out of his
    // own app; it grants only his own account. Everyone else: server doc.
    const isPaid = serverPaid || isWhitelisted;

    // 🔧 DEV ONLY: Force trial to end for testing (only works in development mode)
    const devForceTrialEnd = import.meta.env.DEV &&
      import.meta.env.VITE_DEV_FORCE_TRIAL_END === 'true';

    // Debug logging in dev mode
    if (import.meta.env.DEV) {
      console.log('🔧 Trial Debug:', {
        forceEnd: devForceTrialEnd,
        env: import.meta.env.VITE_DEV_FORCE_TRIAL_END,
        isPaid,
        whitelisted: isWhitelisted,
        email: user?.email,
      });
    }

    const trialEndsAt = devForceTrialEnd
      ? firstRunAt // If dev flag is set, trial ended immediately
      : firstRunAt + TRIAL_DAYS * DAY_MS; // Normal 7-day trial


    const now = Date.now();

    const isInTrial = now < trialEndsAt;
    const isLocked = !isPaid && !isInTrial;

    const msLeft = Math.max(0, trialEndsAt - now);
    const trialDaysLeft = isPaid ? 0 : Math.max(0, Math.ceil(msLeft / DAY_MS));

    return {
      firstRunAt,
      isPaid,
      isInTrial,
      isLocked,
      trialDaysLeft,
    };
  }, [tick, user, serverPaid]);
}
