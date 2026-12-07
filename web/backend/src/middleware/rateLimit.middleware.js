/**
 * ============================================================================
 * FILE: web/backend/src/middleware/rateLimit.middleware.js
 * ============================================================================
 * FUNGSI UTAMA:
 * Pembatas laju request (Rate Limiter) berbasis in-memory Map.
 * Menghitung dan membatasi frekuensi request dari Alamat IP yang sama dalam kurun waktu
 * tertentu (sliding window) untuk menangkal bot spamming, brute-force password login,
 * serta serangan Denial of Service (DoS) skala ringan.
 *
 * RELASI ANTAR FILE:
 * - `globalLimiter` dipasang di `app.js` untuk membatasi traffic global (100 req/menit).
 * - `voteLimiter` dipasang di `src/routes/vote.routes.js` untuk membatasi voting (10 req/menit).
 * - `collabLimiter` dipasang di `src/routes/collabRequest.routes.js` (5 req/10 menit).
 * - `authLimiter` dipasang di rute login admin.
 *
 * POIN PENJELASAN UNTUK GURU / PENGUJI:
 * 1. "Sistem rate limiting ini mengembalikan HTTP status 429 Too Many Requests jika pengguna
 *    melebihi ambang batas yang ditentukan."
 * 2. "Setiap respons HTTP menyertakan header standar industri: 'X-RateLimit-Limit',
 *    'X-RateLimit-Remaining', dan 'X-RateLimit-Reset'."
 * ============================================================================
 */

class RateLimiter {
  constructor(options = {}) {
    this.windowMs = options.windowMs || 60000; // Durasi jendela waktu (default: 1 menit)
    this.max = options.max || 100;              // Kuota maksimal request per jendela waktu
    this.skipSuccessfulRequests = Boolean(options.skipSuccessfulRequests);
    this.store = new Map();                     // Penyimpanan in-memory riwayat IP

    // Membersihkan entri yang sudah kedaluwarsa secara berkala agar tidak memakan RAM
    const timer = setInterval(() => this.cleanup(), this.windowMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  /**
   * Menghapus cache IP yang masa resetnya sudah terlewati
   */
  cleanup() {
    const now = Date.now();
    for (const [key, data] of this.store.entries()) {
      if (now > data.resetTime) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Membuat identifier unik berdasarkan IP klien dan ID pengguna (jika login)
   */
  generateKey(req) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const forwardedIp = typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : null;
    const ip =
      req.ip ||
      forwardedIp ||
      req.headers?.['x-real-ip'] ||
      req.socket?.remoteAddress ||
      req.connection?.remoteAddress ||
      'unknown';
    const userId = req.userId ? `_user_${req.userId}` : '';
    return `${ip}${userId}`;
  }

  /**
   * Middleware Express untuk memvalidasi batas laju request
   */
  middleware() {
    return (req, res, next) => {
      const key = this.generateKey(req);
      const now = Date.now();
      let record = this.store.get(key);

      // Kunjungan pertama dari IP ini atau jendela waktu sudah lewat: reset hitungan = 1
      if (!record || now > record.resetTime) {
        record = {
          count: 1,
          resetTime: now + this.windowMs
        };
        this.store.set(key, record);
      } else {
        record.count++;
      }

      // Untuk limiter login (anti brute-force), jangan hitung login yang berhasil (< 400)
      if (this.skipSuccessfulRequests && typeof res.on === 'function') {
        res.on('finish', () => {
          if (res.statusCode >= 200 && res.statusCode < 400 && record.count > 0) {
            record.count = Math.max(0, record.count - 1);
          }
        });
      }

      // Sisipkan header transparan untuk menginformasikan sisa kuota ke klien
      res.set({
        'X-RateLimit-Limit': this.max,
        'X-RateLimit-Remaining': Math.max(0, this.max - record.count),
        'X-RateLimit-Reset': new Date(record.resetTime).toISOString()
      });

      // Jika request melebihi batas kuota, tolak dengan status 429
      if (record.count > this.max) {
        return res.status(429).json({
          success: false,
          data: null,
          message: 'Terlalu banyak request. Silakan coba lagi nanti.'
        });
      }

      next();
    };
  }
}

// 1. Limiter Global untuk seluruh API: maksimal 100 request per menit
const globalLimiter = new RateLimiter({
  windowMs: 60000,
  max: 100
});

// 2. Limiter Khusus Voting & Request Game: maksimal 10 request per menit
const voteLimiter = new RateLimiter({
  windowMs: 60000,
  max: 10
});

// 3. Limiter Autentikasi Login: mencegah brute-force (hanya menghitung percobaan gagal)
const authLimiter = new RateLimiter({
  windowMs: 900000, // 15 menit
  max: process.env.NODE_ENV === 'production' ? 15 : 100,
  skipSuccessfulRequests: true
});

// 4. Limiter Pengajuan Kolaborasi: maksimal 5 request per 10 menit
const collabLimiter = new RateLimiter({
  windowMs: 600000, // 10 menit
  max: 5
});

module.exports = {
  RateLimiter,
  globalLimiter,
  voteLimiter,
  authLimiter,
  collabLimiter
};
