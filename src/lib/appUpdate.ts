import { Capacitor } from '@capacitor/core';
import { UpdateInstaller } from '@/plugins/updateInstaller';

/**
 * Android self-update check.
 *
 * The Capacitor app bundles the web build into the APK, so Vercel deploys
 * never reach installed apps by themselves. On launch (native only) we ask
 * the live site for /app-update.json; if it advertises a higher versionCode
 * than this build, offer to download + install the new APK via the native
 * UpdateInstaller plugin.
 *
 * Release checklist (keep all three in sync):
 *   1. android/app/build.gradle  -> versionCode / versionName
 *   2. CURRENT_VERSION_CODE below -> same versionCode
 *   3. public/app-update.json     -> same versionCode/versionName + apkUrl,
 *      and replace public/habitency.apk with the newly built APK.
 */
export const CURRENT_VERSION_CODE = 5;
export const CURRENT_VERSION_NAME = '3.0.0';

const UPDATE_MANIFEST_URL = 'https://habitency.vercel.app/app-update.json';

interface AppUpdateManifest {
  versionCode?: number;
  versionName?: string;
  apkUrl?: string;
  notes?: string;
}

export async function checkForAndroidUpdate(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const res = await fetch(`${UPDATE_MANIFEST_URL}?ts=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return;
    // Guard against SPA-fallback HTML being served for a missing manifest.
    if (!(res.headers.get('content-type') || '').includes('json')) return;
    const manifest = (await res.json()) as AppUpdateManifest;
    const latest = Number(manifest.versionCode);
    if (!Number.isFinite(latest) || latest <= CURRENT_VERSION_CODE) return;
    if (!manifest.apkUrl) return;

    const label = manifest.versionName ? `v${manifest.versionName}` : `build ${latest}`;
    const accepted = window.confirm(
      `A new version of Habitency (${label}) is available. Download and install it now?`
    );
    if (!accepted) return;
    await UpdateInstaller.downloadAndInstall({ url: manifest.apkUrl });
  } catch (error) {
    // Never block app startup on the update check.
    console.warn('Android update check failed:', error);
  }
}
