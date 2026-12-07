/**
 * ============================================================================
 * FILE: web/frontend/src/utils/authStorage.js
 * ============================================================================
 * FUNGSI UTAMA:
 * Helper terpusat untuk menyimpan, membaca, membersihkan, dan mendekode token JWT admin
 * serta preferensi "Tetap masuk" (Remember Me) di browser.
 * Mendukung penyimpanan persisten (`localStorage`) dan sesi sementara (`sessionStorage`).
 * ============================================================================
 */

import { STORAGE_KEYS } from './constants';

const TOKEN_KEY = STORAGE_KEYS.ADMIN_TOKEN;
const REMEMBER_PREF_KEY = 'xvoca_remember_me';

/**
 * Mengambil token JWT aktif dari sessionStorage atau localStorage.
 */
export function getAuthToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

/**
 * Menyimpan token JWT ke storage sesuai mode Remember Me.
 * Selalu membersihkan storage lawannya agar tidak ada token ganda yang kedaluwarsa.
 */
export function setAuthToken(token, { rememberMe = true } = {}) {
  if (!token) return;
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (rememberMe) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
    }
  } catch (err) {
    console.warn('Failed to persist auth token:', err);
  }
}

/**
 * Menghapus token JWT dari seluruh storage browser.
 */
export function clearAuthToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Abaikan jika browser memblokir akses storage
  }
}

/**
 * Mengecek apakah token saat ini tersimpan secara persisten di localStorage.
 */
export function isPersistentToken() {
  try {
    return Boolean(localStorage.getItem(TOKEN_KEY));
  } catch {
    return false;
  }
}

/**
 * Membaca preferensi terakhir checkbox "Ingat saya" (default: true).
 */
export function getRememberMePreference() {
  try {
    const saved = localStorage.getItem(REMEMBER_PREF_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

/**
 * Menyimpan preferensi checkbox "Ingat saya".
 */
export function setRememberMePreference(rememberMe) {
  try {
    localStorage.setItem(REMEMBER_PREF_KEY, String(Boolean(rememberMe)));
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

/**
 * Mendekode payload JWT di sisi klien tanpa request jaringan.
 */
export function decodeTokenPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    return {
      exp: payload.exp,
      iat: payload.iat,
      id: payload.id,
      email: payload.email,
      role: payload.role,
      rememberMe: Boolean(payload.rememberMe),
    };
  } catch (error) {
    console.error('Failed to decode token:', error);
    return null;
  }
}

/**
 * Memeriksa apakah token JWT sudah melewati waktu kedaluwarsa.
 */
export function isJwtExpired(token) {
  const decoded = decodeTokenPayload(token);
  if (!decoded || !decoded.exp) return true;
  return Date.now() >= decoded.exp * 1000;
}
