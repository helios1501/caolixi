/**
 * Stable, non-identifying device fingerprint used to enforce "one envelope
 * per device per room". It is built from coarse, non-personal signals only:
 * screen size, timezone, language, platform and hardware concurrency.
 *
 * It is NOT a security boundary - a determined user can still spoof or clear
 * it. It only stops accidental double-claims from the same browser/device.
 */

const STORAGE_KEY = 'tet.deviceId';

interface FingerprintParts {
  screen: string;
  tz: string;
  lang: string;
  platform: string;
  cores: number;
  touch: boolean;
}

function collectParts(): FingerprintParts {
  const screen = `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'unknown';
  const lang = navigator.language ?? 'unknown';
  const platform = navigator.platform ?? navigator.userAgent ?? 'unknown';
  const cores = navigator.hardwareConcurrency ?? 0;
  const touch = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
  return { screen, tz, lang, platform, cores, touch };
}

/** Deterministic 32-bit hash (FNV-1a) of the fingerprint parts. */
function hashParts(parts: FingerprintParts): string {
  const input = [
    parts.screen,
    parts.tz,
    parts.lang,
    parts.platform,
    parts.cores,
    parts.touch ? 'touch' : 'no-touch',
  ].join('|');

  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Random suffix so two devices with identical coarse traits still differ. */
function randomSuffix(): string {
  const bytes = new Uint8Array(8);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Returns a stable device id for this browser, or null when storage is
 * unavailable (private mode / blocked cookies).
 */
export function getDeviceId(): string | null {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;

    const id = `dev-${hashParts(collectParts())}-${randomSuffix()}`;
    window.localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    return null;
  }
}

/** Short, human readable device label for the host dashboard. */
export function getDeviceLabel(): string {
  const parts = collectParts();
  const ua = navigator.userAgent;

  let browser = 'Trình duyệt';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\//.test(ua)) browser = 'Opera';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  const platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Android/i.test(navigator.platform)
        ? 'Android'
        : /Mac/i.test(navigator.platform)
          ? 'macOS'
          : /Win/i.test(navigator.platform)
            ? 'Windows'
            : /Linux/i.test(navigator.platform)
              ? 'Linux'
              : 'Máy khác';

  const mobile = parts.touch ? ' · mobile' : '';
  return `${platform} · ${browser}${mobile}`;
}
