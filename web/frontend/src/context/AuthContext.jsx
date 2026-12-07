/**
 * ============================================================================
 * FILE: web/frontend/src/context/AuthContext.jsx
 * ============================================================================
 * FUNGSI UTAMA:
 * Pusat manajemen status otentikasi global admin (React Context API).
 * Mengatur:
 * 1. Penyimpanan state `user`, `isAuthenticated`, dan `tokenExpiresAt`.
 * 2. Fungsi `login()`: menyimpan token JWT di `localStorage` ('xvoca_admin_token') dan inisialisasi sesi.
 * 3. Fungsi `logout()`: membersihkan token dari browser dan mengalihkan halaman ke login.
 * 4. Pengecekan otomatis masa berlaku token saat aplikasi dibuka kembali (Auto Session Restore).
 * 5. Auto-logout timer: otomatis mengeluarkan admin jika token kedaluwarsa saat browser tetap terbuka.
 *
 * POIN PENJELASAN UNTUK GURU / PENGUJI:
 * - "Context API digunakan agar status login admin dapat diakses di seluruh komponen
 *   tanpa perlu prop drilling."
 * - "Token JWT di-decode di sisi klien untuk mengetahui waktu kedaluwarsanya secara presisi,
 *   sehingga timer otomatis logout bisa dipasang 1 detik sebelum token hangus."
 * ============================================================================
 */

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authAPI } from '../services/api';
import {
  clearAuthToken,
  decodeTokenPayload,
  getAuthToken,
  isPersistentToken,
  setAuthToken,
  setRememberMePreference,
} from '../utils/authStorage';

// Batas maksimum delay setTimeout di browser (2^31 - 1 ms ≈ 24,8 hari) agar timer tidak overflow ke 1ms
const MAX_TIMEOUT_MS = 2147483000;
// Perpanjang token otomatis di background jika sisa umur token kurang dari 7 hari
const REFRESH_THRESHOLD_SEC = 7 * 24 * 60 * 60;

// Inisialisasi React Context untuk Autentikasi
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // State: data profil pengguna yang sedang login (id, name, email, role, avatar)
  const [user, setUser] = useState(null);
  // State: penanda apakah aplikasi sedang dalam proses verifikasi sesi token di awal buka
  const [loading, setLoading] = useState(true);
  // State: boolean apakah admin terverifikasi sah
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // State: waktu timestamp kedaluwarsa token dalam format Unix Epoch (detik)
  const [tokenExpiresAt, setTokenExpiresAt] = useState(null);
  // Ref: menyimpan referensi ID setTimeout agar timer auto-logout dapat di-reset atau dibersihkan
  const logoutTimerRef = useRef(null);
  const setLogoutTimerRef = useRef(null);

  /**
   * Helper: decodeToken
   * Mendekode payload JWT di sisi klien (Base64 URL Decode) tanpa perlu request ke backend
   */
  const decodeToken = useCallback((token) => decodeTokenPayload(token), []);

  /**
   * Helper: isTokenExpired
   * Memeriksa apakah waktu saat ini sudah melewati waktu kedaluwarsa token
   */
  const isTokenExpired = useCallback((expiresAt) => {
    if (!expiresAt) return true;
    // Mengalikan expiresAt dengan 1000 karena Date.now() dalam milidetik sedangkan JWT exp dalam detik
    return Date.now() >= expiresAt * 1000;
  }, []);

  /**
   * Fungsi: performLogout
   * Eksekusi pembersihan sesi: hapus token dari storage, reset state, dan alihkan URL bila di rute admin
   */
  const performLogout = useCallback(({ redirect = true } = {}) => {
    // 1. Hapus token dari localStorage dan sessionStorage
    clearAuthToken();
    // 2. Kosongkan seluruh state autentikasi React
    setUser(null);
    setIsAuthenticated(false);
    setTokenExpiresAt(null);
    // 3. Matikan timer auto-logout
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }
    // 4. Alihkan halaman ke formulir login admin hanya jika berada di rute admin (bukan /admin/login)
    const currentPath = window.location.pathname;
    if (redirect && currentPath.startsWith('/admin') && currentPath !== '/admin/login') {
      window.location.href = '/admin/login';
    }
  }, []);

  /**
   * Fungsi: setLogoutTimer
   * Menjadwalkan auto-logout otomatis tepat saat token mendekati masa kedaluwarsa
   */
  const setLogoutTimer = useCallback((expiresAt) => {
    // Bersihkan timer lama jika ada agar tidak terjadi penumpukan timeout
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }

    if (!expiresAt) return;

    const now = Date.now();
    const expiryTime = expiresAt * 1000;
    const timeUntilExpiry = expiryTime - now;

    if (timeUntilExpiry <= 0) {
      performLogout();
      return;
    }

    // Jika masa berlaku > 24,8 hari, pecah timer agar tidak overflow 32-bit integer di browser
    if (timeUntilExpiry > MAX_TIMEOUT_MS) {
      logoutTimerRef.current = setTimeout(() => {
        setLogoutTimerRef.current?.(expiresAt);
      }, MAX_TIMEOUT_MS);
      return;
    }

    // Pasang alarm timer logout 1 detik sebelum token benar-benar kedaluwarsa
    const delay = timeUntilExpiry > 1000 ? timeUntilExpiry - 1000 : timeUntilExpiry;
    logoutTimerRef.current = setTimeout(() => {
      console.log('Token expired, logging out otomatis...');
      performLogout();
    }, delay);
  }, [performLogout]);

  useEffect(() => {
    setLogoutTimerRef.current = setLogoutTimer;
  }, [setLogoutTimer]);

  /**
   * Fungsi: validateToken
   * Mengirim request ke backend `GET /api/auth/me` untuk memverifikasi keabsahan token di database
   * serta memperpanjang token otomatis (sliding refresh) bila Remember Me aktif dan sisa waktu < 7 hari.
   */
  const validateToken = useCallback(async (token) => {
    try {
      const response = await authAPI.getMe();
      if (response.data.success) {
        let userData = response.data.data;
        let activeToken = token;
        let decoded = decodeToken(activeToken);

        const secondsRemaining = decoded?.exp
          ? decoded.exp - Math.floor(Date.now() / 1000)
          : 0;
        const shouldRefresh =
          (decoded?.rememberMe || isPersistentToken()) &&
          secondsRemaining > 0 &&
          secondsRemaining < REFRESH_THRESHOLD_SEC;

        if (shouldRefresh) {
          try {
            const refreshResponse = await authAPI.refresh(true);
            if (refreshResponse.data?.success && refreshResponse.data?.data?.token) {
              activeToken = refreshResponse.data.data.token;
              setAuthToken(activeToken, { rememberMe: isPersistentToken() });
              if (refreshResponse.data.data.user) {
                userData = refreshResponse.data.data.user;
              }
              decoded = decodeToken(activeToken);
            }
          } catch (refreshError) {
            console.warn('Silent token refresh skipped:', refreshError?.message || refreshError);
          }
        }

        // Simpan data profil ke state
        setUser(userData);
        setIsAuthenticated(true);

        // Ekstrak waktu kedaluwarsa dan aktifkan timer penjadwalan logout
        if (decoded && decoded.exp) {
          setTokenExpiresAt(decoded.exp);
          setLogoutTimer(decoded.exp);
        }

        return { valid: true, expiredOrDenied: false };
      }
      return { valid: false, expiredOrDenied: true };
    } catch (error) {
      console.error('Token validation failed:', error);
      const status = error?.response?.status;
      if (status === 401 || status === 403) {
        return { valid: false, expiredOrDenied: true };
      }
      return { valid: false, expiredOrDenied: false };
    }
  }, [decodeToken, setLogoutTimer]);

  /**
   * useEffect: Pengecekan sesi otomatis saat aplikasi pertama kali dimuat di peramban
   */
  useEffect(() => {
    const checkAuth = async () => {
      // 1. Ambil token tersimpan dari sessionStorage / localStorage
      const token = getAuthToken();

      // Jika tidak ada token, langsung selesaikan proses loading (status = belum login)
      if (!token) {
        setLoading(false);
        return;
      }

      // 2. Pengecekan cepat di sisi klien (Client-side Check): apakah token sudah kedaluwarsa?
      const decoded = decodeToken(token);
      if (!decoded || !decoded.exp || isTokenExpired(decoded.exp)) {
        console.log('Token kedaluwarsa (terdeteksi di sisi klien), bersihkan sesi...');
        performLogout({ redirect: true });
        setLoading(false);
        return;
      }

      // 3. Validasi token ke server backend (Server-side Check)
      const result = await validateToken(token);

      // Jika token ditolak oleh backend (401/403), logout dan hapus token
      if (!result.valid) {
        if (result.expiredOrDenied) {
          performLogout({ redirect: true });
        } else {
          setUser(null);
          setIsAuthenticated(false);
        }
        setLoading(false);
        return;
      }

      // Selesai memverifikasi sesi aktif
      setLoading(false);
    };

    checkAuth();

    // Cleanup: Bersihkan timer saat komponen di-unmount
    return () => {
      if (logoutTimerRef.current) {
        clearTimeout(logoutTimerRef.current);
      }
    };
  }, [decodeToken, isTokenExpired, performLogout, validateToken]);

  /**
   * Fungsi: login
   * Mengirimkan kredensial email, password, serta opsi rememberMe ke API backend
   */
  const login = useCallback(async (email, password, rememberMe = true) => {
    try {
      // Panggil endpoint backend POST /api/auth/login
      const response = await authAPI.login(email, password, rememberMe);
      if (response.data.success) {
        const { token, user: userData } = response.data.data;

        // Simpan token ke localStorage (jika rememberMe) atau sessionStorage
        setAuthToken(token, { rememberMe });
        setRememberMePreference(rememberMe);

        // Ekstrak masa berlaku token dan aktifkan auto-logout timer
        const decoded = decodeToken(token);
        if (decoded && decoded.exp) {
          setTokenExpiresAt(decoded.exp);
          setLogoutTimer(decoded.exp);
        }

        setUser(userData);
        setIsAuthenticated(true);
        return { success: true, user: userData };
      }
      return { success: false, message: response.data.message };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Login gagal, periksa email dan password.',
      };
    }
  }, [decodeToken, setLogoutTimer]);

  /**
   * Fungsi: logout
   * Shortcut untuk memanggil performLogout
   */
  const logout = useCallback(() => {
    performLogout({ redirect: true });
  }, [performLogout]);

  /**
   * Fungsi: revalidateAuth
   * Digunakan untuk memvalidasi ulang sesi secara manual
   */
  const revalidateAuth = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setIsAuthenticated(false);
      return false;
    }

    const decoded = decodeToken(token);
    if (!decoded || !decoded.exp || isTokenExpired(decoded.exp)) {
      performLogout({ redirect: true });
      return false;
    }

    const result = await validateToken(token);
    if (!result.valid && result.expiredOrDenied) {
      performLogout({ redirect: true });
    }
    return result.valid;
  }, [decodeToken, isTokenExpired, performLogout, validateToken]);

  /**
   * Fungsi: toggleBroadcasting
   * Mengubah status siaran langsung (Live Ready ON / OFF)
   */
  const toggleBroadcasting = useCallback(async (isReady) => {
    try {
      const response = await authAPI.toggleBroadcasting(isReady);
      return response.data.success;
    } catch (error) {
      console.error('Failed to toggle broadcasting:', error);
      return false;
    }
  }, []);

  // Objek value yang diekspos ke seluruh komponen
  const value = {
    user,
    loading,
    isAuthenticated,
    tokenExpiresAt,
    login,
    logout,
    revalidateAuth,
    toggleBroadcasting,
    isTokenExpired,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Custom Hook: useAuth
 * Mempermudah komponen lain mengakses AuthContext tanpa perlu menulis useContext manual
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
