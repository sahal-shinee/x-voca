/**
 * ============================================================================
 * Vote Model (Catatan Suara Voting Penonton) - src/models/Vote.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'votes' untuk mencatat setiap suara yang masuk dari penonton.
 * 2. Merekam alamat IP (ip_address) dan sidik jari browser (fingerprint) penonton.
 * 3. Mencegah kecurangan/spam vote melalui Unique Compound Indexes:
 *    - `idx_unique_vote`: Kombinasi (game_id + ip_address + period_key) harus unik.
 *    - `idx_unique_fingerprint`: Kombinasi (game_id + fingerprint + period_key) harus unik.
 * 4. Memastikan 1 penonton hanya bisa memilih 1 game yang sama sebanyak 1 kali per bulan.
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Vote = sequelize.define('Vote', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  game_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'game_id',
    references: {
      model: 'games',
      key: 'id'
    }
  },
  ip_address: {
    type: DataTypes.STRING(45), // Mendukung format IPv4 dan IPv6
    allowNull: false,
    field: 'ip_address'
  },
  fingerprint: {
    type: DataTypes.STRING(255), // Sidik jari browser berbasis hardware/canvas
    allowNull: false
  },
  period_key: {
    type: DataTypes.STRING(7), // Periode voting bulan aktif, misal '2026-11'
    allowNull: false,
    field: 'period_key'
  },
  voted_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'voted_at'
  }
}, {
  tableName: 'votes',
  timestamps: false, // Menggunakan kolom voted_at
  createdAt: false,
  updatedAt: false,
  indexes: [
    // Indeks unik anti-spam berdasarkan IP Address per game per bulan
    {
      unique: true,
      fields: ['game_id', 'ip_address', 'period_key'],
      name: 'idx_unique_vote'
    },
    // Indeks unik anti-spam berdasarkan Browser Fingerprint per game per bulan
    {
      unique: true,
      fields: ['game_id', 'fingerprint', 'period_key'],
      name: 'idx_unique_fingerprint'
    },
    { fields: ['period_key'] }
  ]
});

module.exports = Vote;
