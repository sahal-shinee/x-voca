/**
 * ============================================================================
 * X-VOCA Backend - Konfigurasi Utama Express App (app.js)
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Menginisialisasi framework Express.js.
 * 2. Mengatur HTTP Security Headers (Anti-XSS, Anti-Clickjacking, Sniffing).
 * 3. Mengatur Cross-Origin Resource Sharing (CORS) agar aman diakses Web & Mobile.
 * 4. Mengatur Body Parser (JSON dan URL-Encoded).
 * 5. Mendaftarkan Rate Limiter global untuk pencegahan serangan brute-force / DDoS.
 * 6. Memetakan seluruh rute API publik dan privat (Admin).
 * 7. Menyediakan endpoint Health Check dan Cron Webhook.
 * 8. Menangani error secara global (404 Not Found & Global Error Handler).
 * ============================================================================
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');

// Import rute-rute endpoint
const authRoutes = require('./src/routes/auth.routes');
const adminRoutes = require('./src/routes/admin.routes');
const scheduleRoutes = require('./src/routes/schedule.routes');
const gameRoutes = require('./src/routes/game.routes');
const voteRoutes = require('./src/routes/vote.routes');
const contentRoutes = require('./src/routes/content.routes');
const dashboardRoutes = require('./src/routes/dashboard.routes');
const auditLogRoutes = require('./src/routes/auditLog.routes');
const collabRequestRoutes = require('./src/routes/collabRequest.routes');
const todoRoutes = require('./src/routes/todo.routes');
const youtubeRoutes = require('./src/routes/youtube.routes');
const notificationRoutes = require('./src/routes/notification.routes');

// Import middleware keamanan & error handling
const { globalLimiter } = require('./src/middleware/rateLimit.middleware');
const { errorHandler, notFoundHandler } = require('./src/middleware/errorHandler');

// Inisialisasi Firebase Realtime Database & FCM
const firebaseDb = require('./src/config/firebase');

const app = express();

// ============================================================
// 1. SECURITY HEADERS (Perlindungan Header HTTP)
// ============================================================
app.use((req, res, next) => {
  // Mencegah serangan Cross-Site Scripting (XSS)
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // Mencegah browser menebak MIME-type di luar yang dideklarasikan
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Mencegah website di-embed di dalam iframe (Anti-Clickjacking)
  res.setHeader('X-Frame-Options', 'DENY');
  // Mengontrol informasi referrer yang dikirim saat navigasi keluar
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Content Security Policy dasar
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  next();
});

// ============================================================
// 2. CORS (Cross-Origin Resource Sharing)
// ============================================================
// Daftar domain yang diizinkan memanggil backend API
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  process.env.CORS_ORIGIN
].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Izinkan request tanpa origin (seperti aplikasi Mobile Android, curl, Postman)
    if (!origin) return callback(null, true);
    // Di mode development, izinkan semua origin lokal
    if (process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }
    // Periksa apakah origin terdaftar di whitelist
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    // Izinkan deployment domain Vercel dan preview URLs
    if (/^https:\/\/([a-zA-Z0-9_-]+\.)*vercel\.app$/.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'x-user-id'],
  credentials: true
};
app.use(cors(corsOptions));

// ============================================================
// 3. BODY PARSER & PROXY SETTINGS
// ============================================================
// Mendukung payload JSON hingga ukuran 10MB (misal untuk gambar base64 atau data panjang)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Percayai proxy pertama (diperlukan untuk rate limiter saat di balik Nginx/Vercel/Railway)
app.set('trust proxy', 1);

// Menerapkan pembatas request global (Global Rate Limiter)
app.use(globalLimiter.middleware());

// Pencatatan request (hanya aktif saat mode development)
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
}

// ============================================================
// 4. HEALTH CHECK & CRON WEBHOOK
// ============================================================

const { updateScheduleStatuses } = require('./src/utils/scheduleCron');

/**
 * Health Check Endpoint
 * Digunakan oleh uptime monitor (misal: UptimeRobot, Vercel health) untuk memastikan server menyala
 */
app.get(['/', '/health', '/api/health'], (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      service: 'X-VOCA Backend API'
    },
    message: 'Server is running smoothly.'
  });
});

/**
 * Cron Webhook Endpoint
 * Dipanggil secara periodik oleh layanan cron eksternal (Vercel Cron / cron-job.org)
 * untuk memperbarui status jadwal live stream & game secara otomatis
 */
app.get(['/cron/schedules', '/api/cron/schedules'], async (req, res) => {
  try {
    const result = await updateScheduleStatuses();
    res.json({
      success: true,
      message: 'Schedule cron executed successfully',
      data: result,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// 5. REGISTRASI RUTE API (ROUTING)
// ============================================================

// Rute Autentikasi (Login publik, refresh token, profil)
app.use('/auth', authRoutes);
app.use('/api/auth', authRoutes);

// Rute Admin Studio (Wajib memiliki token JWT dengan role Admin)
app.use('/api/admin', adminRoutes);

// Rute Publik (Bisa diakses penonton web tanpa login)
app.use('/api/schedules', scheduleRoutes);          // Jadwal live streaming
app.use('/api/games', gameRoutes);                  // Daftar game & usulan penonton
app.use('/api/votes', voteRoutes);                  // Voting game bulanan
app.use('/api/content', contentRoutes);              // Panduan konten & lore VTuber
app.use('/api/collab-requests', collabRequestRoutes); // Formulir permohonan kolaborasi
app.use('/api/notifications', notificationRoutes);    // Notifikasi sistem & FCM token
app.use('/api/todos', todoRoutes);                  // To-do list kreator & deadline

// Rute Kompatibilitas Legacy (Untuk mendukung client lama jika ada)
app.use('/dashboard', dashboardRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/api/dashboard', dashboardRoutes);
app.use('/audit-logs', auditLogRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/api/audit-logs', auditLogRoutes);
app.use('/youtube', youtubeRoutes);
app.use('/api/youtube', youtubeRoutes);
app.use('/api/api/youtube', youtubeRoutes);

// ============================================================
// 6. ERROR HANDLING (Penanganan Kesalahan)
// ============================================================

// Menangkap URL yang tidak terdaftar (404 Not Found)
app.use(notFoundHandler);

// Menangkap seluruh error server yang tidak tertangani (500 Internal Server Error)
app.use(errorHandler);

module.exports = app;
