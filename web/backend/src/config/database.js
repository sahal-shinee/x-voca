/**
 * ============================================================================
 * Database Configuration (Sequelize ORM) - src/config/database.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Menginisialisasi koneksi Sequelize ORM ke database SQL (MySQL/PostgreSQL).
 * 2. Mengatur konfigurasi SSL untuk koneksi cloud database (Railway, Aiven, dll).
 * 3. Mengatur Connection Pooling (max, min, idle timeout) agar efisien memori.
 * 4. Menyediakan fungsi `testConnection()` untuk menguji kelayakan database saat boot.
 * ============================================================================
 */

const { Sequelize } = require('sequelize');
const mysql2 = require('mysql2');

// Mendeteksi apakah database berada di cloud jarak jauh (remote) yang membutuhkan enkripsi SSL
const isRemoteDb =
  process.env.DB_SSL === 'true' ||
  (process.env.DB_HOST &&
    !process.env.DB_HOST.includes('localhost') &&
    !process.env.DB_HOST.includes('127.0.0.1'));

/**
 * Instance utama Sequelize untuk koneksi database.
 * Konfigurasi fleksibel: membaca dari format DB_* atau variabel bawaan MYSQL* dari platform hosting.
 */
const sequelize = new Sequelize(
  process.env.DB_NAME || process.env.MYSQLDATABASE || 'railway',
  process.env.DB_USER || process.env.MYSQLUSER || 'root',
  process.env.DB_PASS || process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
  {
    host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    port: process.env.DB_PORT || process.env.MYSQLPORT || 3306,
    dialect: 'mysql',
    dialectModule: mysql2, // Driver mysql2 untuk performa tinggi & kompatibilitas serverless
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    
    // Opsi SSL untuk mengamankan transfer data ke cloud database
    dialectOptions: isRemoteDb
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: true
          }
        }
      : {},
      
    // Konfigurasi Connection Pool untuk mencegah bottleneck saat banyak request bersamaan
    pool: {
      max: 5,               // Maksimal 5 koneksi simultan
      min: 0,               // Minimal 0 koneksi saat idle
      acquire: 60000,       // Waktu tunggu maksimal mendapatkan koneksi (60 detik)
      idle: 10000,          // Waktu koneksi dibiarkan nganggur sebelum ditutup (10 detik)
      connectTimeout: 60000 // Batas waktu koneksi awal
    },
    
    // Standarisasi konvensi penamaan tabel & kolom
    define: {
      timestamps: true,     // Otomatis membuat kolom created_at dan updated_at
      underscored: true,    // Mengubah format camelCase menjadi snake_case di database
      createdAt: 'created_at',
      updatedAt: 'updated_at'
    }
  }
);

/**
 * Menguji koneksi ke database.
 * Jika koneksi gagal, sistem akan mencetak error dan menghentikan proses server (exit 1).
 */
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');
  } catch (error) {
    console.error('❌ Unable to connect to the database:', error.message);
    process.exit(1);
  }
};

module.exports = { sequelize, testConnection };
