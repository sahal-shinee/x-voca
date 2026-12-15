/**
 * ============================================================================
 * X-VOCA Backend Server - Titik Masuk Utama (Main Server Entry Point)
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Memuat konfigurasi environment variables (.env).
 * 2. Memeriksa koneksi database MySQL/PostgreSQL sebelum server dijalankan.
 * 3. Melakukan sinkronisasi skema tabel database (Sequelize ORM).
 * 4. Menginisialisasi Firebase Admin SDK untuk Push Notification (FCM).
 * 5. Menjalankan Cron Job otomatis (cek status live stream & reminder deadline).
 * 6. Membuka port listener HTTP untuk menerima request dari Web & Mobile.
 * ============================================================================
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = require('./app');
const { testConnection, syncDatabase } = require('./src/models');

// Inisialisasi konfigurasi Firebase & RTDB saat aplikasi pertama kali boot
const firebaseDb = require('./src/config/firebase');

// Inisialisasi robot Cron Job otomatis untuk update status jadwal & todo
const { startScheduleCron } = require('./src/utils/scheduleCron');

// Port HTTP yang digunakan server (default: 3001 atau dari ENV)
const PORT = process.env.PORT || 3001;

/**
 * Fungsi async untuk menginisialisasi seluruh layanan sebelum server dibuka.
 * Memastikan koneksi database sukses sebelum membuka port agar tidak crash di tengah jalan.
 */
const startServer = async () => {
  try {
    // 1. Verifikasi koneksi ke database SQL
    await testConnection();

    // 2. Sinkronisasi model database (membuat tabel jika belum ada)
    // Catatan: alter diset false agar tidak mengubah struktur tabel production secara sepihak
    const syncOptions = { alter: false };
    await syncDatabase(syncOptions);

    // 3. Menjalankan robot Cron otomatis (tiap 1 menit)
    // Berfungsi mendeteksi jadwal yang waktunya 'live' dan pengingat deadline todo
    if (process.env.NODE_ENV !== 'test') {
      startScheduleCron({ intervalMinutes: 1 });
    }

    // 4. Membuka port listener server Express (host '0.0.0.0' kompatibel untuk cloud Railway/Docker)
    app.listen(PORT, '0.0.0.0', () => {
      console.log('');
      console.log('╔═══════════════════════════════════════════════════════════╗');
      console.log('║           X-VOCA Backend Server                           ║');
      console.log('╠═══════════════════════════════════════════════════════════╣');
      console.log(`║  🚀 Server running on port ${PORT}                            ║`);
      console.log(`║  🌐 Environment: ${(process.env.NODE_ENV || 'development').padEnd(32)}║`);
      console.log(`║  📊 Database: ${(process.env.DB_NAME || 'xvoca_db').padEnd(37)}║`);
      console.log('╠═══════════════════════════════════════════════════════════╣');
      console.log('║  Endpoints:                                               ║');
      console.log('║  POST /api/auth/login                                     ║');
      console.log('║  GET  /api/schedules                                      ║');
      console.log('║  GET  /api/games                                          ║');
      console.log('║  POST /api/votes/:gameId                                  ║');
      console.log('║  GET  /api/content                                        ║');
      console.log('║  POST /api/collab-requests                                ║');
      console.log('║  GET  /api/dashboard/stats                                ║');
      console.log('╚═══════════════════════════════════════════════════════════╝');
      console.log('');
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
};

// Penanganan error runtime yang tidak tertangkap (Uncaught Exception)
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Penanganan Promise async yang gagal tanpa blok .catch (Unhandled Rejection)
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Penanganan graceful shutdown saat server menerima sinyal terminasi dari hosting (SIGTERM/SIGINT)
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down gracefully...');
  process.exit(0);
});

// Jalankan server
startServer();
