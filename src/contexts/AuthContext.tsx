import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  getRedirectResult,
  sendSignInLinkToEmail,
  sendPasswordResetEmail,
  fetchSignInMethodsForEmail,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/integrations/firebase/client';
import { Capacitor } from '@capacitor/core';

export interface AuthUser {
  id: string;
  email?: string | null;
}

export interface AuthSession {
  access_token: string;
}

interface AuthContextType {
  user: AuthUser | null;
  session: AuthSession | null;
  loading: boolean;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUpWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signInWithOtp: (email: string) => Promise<{ error: Error | null }>;
  verifyOtp: (email: string, token: string) => Promise<{ error: Error | null }>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  /** Visible notice from a redirect sign-in return (success or failure). */
  authNotice: { kind: 'error' | 'success'; message: string } | null;
  clearAuthNotice: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);


const WEB_CLIENT_ID =
  '536614179434-rnpenriej85hsq22inquikr3ekgubnh6.apps.googleusercontent.com';

/** Google blocks OAuth inside embedded webviews (error disallowed_useragent). */
export function isInAppWebView(ua = navigator.userAgent): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|Line\/|Twitter|Snapchat|LinkedInApp|; wv\)/i.test(ua);
}

export function isStandalonePwa(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}

function isMobileWeb(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/** Map every Firebase / native-plugin failure to a visible, actionable message. */
export function friendlyGoogleError(error: any): Error {
  const code: string = String(error?.code ?? '');
  const raw: string = String(error?.message ?? error ?? 'Google sign-in failed.');
  const host = window.location.hostname;
  const native = Capacitor.isNativePlatform();
  let message: string;
  switch (code) {
    case 'auth/unauthorized-domain':
      message = `This domain (${host}) is not authorized for Google sign-in. Add it in Firebase Console > Authentication > Settings > Authorized domains, then try again.`;
      break;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/redirect-cancelled-by-user':
      message = 'Google sign-in was cancelled before it finished. Tap Continue with Google and complete the account selection.';
      break;
    case 'auth/popup-blocked':
      message = 'Your browser blocked the Google sign-in popup. Allow popups for this site, or try again — we will switch to a full-page sign-in.';
      break;
    case 'auth/operation-not-allowed':
      message = 'Google sign-in is not enabled for this app. Enable it in Firebase Console > Authentication > Sign-in method > Google.';
      break;
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      message = 'Google sign-in is not supported in this browser view. Open habitency.vercel.app in Chrome and sign in there.';
      break;
    case 'auth/account-exists-with-different-credential':
      message = 'An account already exists with this email using a different sign-in method. Sign in with email/password instead.';
      break;
    case 'auth/user-disabled':
      message = 'This account has been disabled. Contact support if this is a mistake.';
      break;
    case 'auth/too-many-requests':
      message = 'Too many sign-in attempts. Wait a few minutes and try again.';
      break;
    case 'auth/network-request-failed':
      message = 'Network error during Google sign-in. Check your connection and try again.';
      break;
    case 'auth/internal-error':
      message = 'Google sign-in hit an internal error. This often happens in in-app browsers — open habitency.vercel.app in Chrome and try again.';
      break;
    case 'auth/auth-domain-config-required':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      message = 'Google sign-in is misconfigured for this app (Firebase config). Please report this error code.';
      break;
    default:
      // Native Google Sign-In status codes surface inside the message.
      if (/\b10\b|DEVELOPER_ERROR/i.test(raw)) {
        message = 'Google sign-in is misconfigured on Android (developer error 10): the app signing SHA-1 or google-services.json does not match Firebase. See FIX_CHECKLIST.md.';
      } else if (/12501|SIGN_IN_CANCELLED/i.test(raw)) {
        message = 'Google sign-in was cancelled before it finished.';
      } else if (/12500|SIGN_IN_FAILED/i.test(raw)) {
        message = 'Google sign-in failed on Android (12500). Usually the signing SHA-1 is not registered in Firebase or google-services.json is missing. See FIX_CHECKLIST.md.';
      } else if (/\b7\b|NETWORK_ERROR/i.test(raw)) {
        message = 'Network error during Google sign-in. Check your connection and try again.';
      } else if (native) {
        message = `${raw} If this keeps happening on Android, the app signing SHA-1 likely is not registered in Firebase or google-services.json is missing (see FIX_CHECKLIST.md).`;
      } else {
        message = raw;
      }
  }
  return new Error(code ? `${message} (${code})` : message);
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState<{ kind: 'error' | 'success'; message: string } | null>(null);

  const user = useMemo<AuthUser | null>(() => {
    if (!firebaseUser) return null;
    return {
      id: firebaseUser.uid,
      email: firebaseUser.email,
    };
  }, [firebaseUser]);

  // Kept for compatibility with existing code; Firebase access tokens are fetched on-demand.
  const session = null;

  useEffect(() => {
    try {
      const auth = getFirebaseAuth();

      // Handle redirect result from Google Sign-In (Android)
      // Completes a redirect sign-in (PWA/mobile). Failures MUST be visible:
      // previously this only console.error'd, so returning users landed back
      // on the auth page with no explanation — a silent failure.
      getRedirectResult(auth)
        .then((result) => {
          sessionStorage.removeItem('habitency_google_redirect_fallback');
          if (result?.user) {
            setAuthNotice({ kind: 'success', message: 'Signed in with Google.' });
          }
        })
        .catch((error) => {
          console.error('Redirect sign-in error:', error);
          setAuthNotice({ kind: 'error', message: friendlyGoogleError(error).message });
        });

      // Listener for auth state changes
      const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
        setFirebaseUser(nextUser);

        // Sync trial date immediately when user logs in
        if (nextUser) {
          try {
            const { getFirebaseDb } = await import('@/integrations/firebase/client');
            const { doc, getDoc } = await import('firebase/firestore');
            const db = getFirebaseDb();
            const settingsRef = doc(db, 'users', nextUser.uid, 'settings', 'trialStart');
            const snap = await getDoc(settingsRef);

            if (snap.exists()) {
              const cloudTrialStart = snap.data().firstRunAt;
              const localStart = Number(localStorage.getItem('habitex_firstRunAt'));

              if (localStart !== cloudTrialStart) {
                localStorage.setItem('habitex_firstRunAt', String(cloudTrialStart));
                window.dispatchEvent(new Event('entitlement-updated'));
                console.log('🔄 Synced trial date on login:', new Date(cloudTrialStart).toISOString());
              }
            }
          } catch (syncError) {
            console.error('Failed to sync trial date:', syncError);
          }
        }

        setLoading(false);
      });
      return () => unsubscribe();
    } catch {
      // Firebase not configured yet (common on first Vercel deploy before env vars).
      setLoading(false);
      return;
    }
  }, []);

  const signInWithGoogle = async () => {
    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      if (Capacitor.isNativePlatform()) {
        const { GoogleAuth } = await import('@codetrix-studio/capacitor-google-auth');
        // Initialize here too: App.tsx init is async and its failure was
        // silent, so a fast tap (or failed init) made signIn() fail opaquely.
        GoogleAuth.initialize({
          clientId: WEB_CLIENT_ID,
          scopes: ['profile', 'email'],
          grantOfflineAccess: true,
        });
        const googleUser = await GoogleAuth.signIn();
        const idToken = googleUser?.authentication?.idToken;
        if (!idToken) {
          throw new Error(
            'Google sign-in returned no ID token. This usually means the ' +
            'Android app signing SHA-1 is not registered in Firebase, or ' +
            'android/app/google-services.json is missing (see FIX_CHECKLIST.md).'
          );
        }
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      } else if (isInAppWebView()) {
        // Google refuses OAuth in embedded webviews; attempting it fails
        // with a cryptic page. Tell the user exactly what to do instead.
        return {
          error: new Error(
            'Google sign-in does not work inside this in-app browser. ' +
            'Open habitency.vercel.app in Chrome (tap ⋮ > Open in Chrome / ' +
            'browser), then tap Continue with Google there.'
          ),
        };
      } else if (isStandalonePwa() || isMobileWeb()) {
        // Popups are unreliable in installed PWAs and mobile browsers
        // (blocked, or open a separate browser that never returns).
        // Full-page redirect returns to this URL; getRedirectResult()
        // above completes it and now surfaces any error visibly.
        await signInWithRedirect(auth, provider);
      } else {
        try {
          await signInWithPopup(auth, provider);
        } catch (popupError: any) {
          if (
            popupError?.code === 'auth/popup-blocked' ||
            popupError?.code === 'auth/operation-not-supported-in-this-environment' ||
            // Brave/cross-site partitioning: popup completes at Google but
            // the result never relays back -> popup-closed-by-user even
            // though the user did not cancel. Fall back to redirect once.
            popupError?.code === 'auth/popup-closed-by-user' ||
            popupError?.code === 'auth/cancelled-popup-request'
          ) {
            if (sessionStorage.getItem('habitency_google_redirect_fallback')) {
              throw popupError;
            }
            sessionStorage.setItem('habitency_google_redirect_fallback', '1');
            await signInWithRedirect(auth, provider);
          } else {
            throw popupError;
          }
        }
      }
      return { error: null };
    } catch (error: any) {
      console.error('Google Sign-In error:', error);
      return { error: friendlyGoogleError(error) };
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    try {
      const auth = getFirebaseAuth();
      await signInWithEmailAndPassword(auth, email, password);
      return { error: null };
    } catch (error: any) {
      if (Capacitor.isNativePlatform()) {
        alert('Email Sign-In Error: ' + JSON.stringify(error?.message || error));
      }
      return { error: error as Error };
    }
  };

  const signUpWithEmail = async (email: string, password: string) => {
    try {
      const auth = getFirebaseAuth();
      await createUserWithEmailAndPassword(auth, email, password);
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signInWithOtp = async (email: string) => {
    try {
      const auth = getFirebaseAuth();
      // Use a real path (not hash) so Firebase can append its query params.
      // Our /public/auth/index.html redirects it back into HashRouter.
      const url = `${window.location.origin}/auth?mode=emailLink`;

      await sendSignInLinkToEmail(auth, email, {
        url,
        handleCodeInApp: true,
      });
      window.localStorage.setItem('habitex_emailLinkSignInEmail', email);
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const verifyOtp = async (email: string, token: string) => {
    // Firebase email-link sign-in doesn't use an in-app token.
    // Keep method for API compatibility.
    void email;
    void token;
    return { error: null };
  };

  const resetPassword = async (email: string) => {
    try {
      const auth = getFirebaseAuth();
      const url = `${window.location.origin}/auth?mode=reset`;
      await sendPasswordResetEmail(auth, email, { url });
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = async () => {
    const auth = getFirebaseAuth();
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider value={{
      user,
      session,
      loading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signInWithOtp,
      verifyOtp,
      resetPassword,
      signOut,
      authNotice,
      clearAuthNotice: () => setAuthNotice(null),
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
