import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Register PWA service worker on the web only.
// In Capacitor (Android), service worker caching can serve stale bundles.
import { registerSW } from 'virtual:pwa-register';

// Apply theme ASAP: default to system unless user explicitly chose light/dark.
try {
  const saved = localStorage.getItem('theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = saved === 'dark' ? true : saved === 'light' ? false : !!prefersDark;
  document.documentElement.classList.toggle('dark', shouldBeDark);
} catch {
  // ignore
}

try {
  const isCapacitorNative = typeof window !== 'undefined' &&
    (window as any).Capacitor?.isNativePlatform?.() === true;
  if (!isCapacitorNative) {
    // registerType is "autoUpdate"; still wire onNeedRefresh explicitly so a
    // newly deployed build reloads open tabs/PWA instead of serving the
    // stale precache until every tab is closed. Also poll hourly.
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        setInterval(() => void registration.update(), 60 * 60 * 1000);
      },
    });
  }
} catch {
  // If SW registration fails, the app should still load.
}

// Global errors: console + small dismissible toast (textContent only,
// never innerHTML with error data, never a full-screen overlay).
function showErrorToast(text: string) {
  try {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;max-width:480px;margin:0 auto;background:#7f1d1d;color:#fff;padding:12px 16px;border-radius:12px;z-index:9999;font-size:14px;cursor:pointer;';
    el.textContent = text;
    el.onclick = () => el.remove();
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 8000);
  } catch { /* ignore */ }
}
window.onerror = function (message, source, lineno, colno, error) {
  console.error('Global error:', message, source, lineno, colno, error);
  showErrorToast('Something went wrong. Tap to dismiss, or reload the page.');
  return false;
};
window.onunhandledrejection = function (event) {
  console.error('Unhandled promise rejection:', event.reason);
};

try {
  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error("Root element not found");
  }
  
  const root = createRoot(rootElement);
  root.render(<App />);
  
} catch (error) {
  console.error("Failed to render app:", error);
  const el = document.createElement('div');
  el.style.cssText = 'color:red;padding:20px;';
  el.textContent = 'Habitency failed to load. Please reload the page.';
  document.body.appendChild(el);
}
