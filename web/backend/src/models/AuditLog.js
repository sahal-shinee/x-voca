/**
 * ============================================================================
 * AuditLog Model (Buku Catatan Aktivitas Sistem) - src/models/AuditLog.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'audit_logs' untuk merekam seluruh jejak aktivitas penting.
 * 2. Mencatat tipe aksi:
 *    - 'vote_in': Suara masuk dari penonton
 *    - 'schedule_updated': Jadwal live dibuat, diubah, atau diakhiri
 *    - 'game_requested': Ada usulan game baru dari penonton
 *    - 'period_reset': Reset periode voting bulanan
 *    - 'content_added': Panduan konten baru ditambahkan
 *    - 'status_changed': Perubahan status game/jadwal/todo
 *    - 'asset_archived': Pengarsipan data
 * 3. Menyimpan pesan rincian (detail) dan informasi tambahan (sub_detail).
 * 4. Berguna untuk audit keamanan, pemantauan admin studio, dan notifikasi aktivitas terbaru.
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AuditLog = sequelize.define('AuditLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  action_type: {
    type: DataTypes.ENUM(
      'vote_in',
      'schedule_updated',
      'game_requested',
      'asset_archived',
      'period_reset',
      'content_added',
      'status_changed'
    ),
    allowNull: false,
    field: 'action_type'
  },
  detail: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  sub_detail: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'sub_detail'
  }
}, {
  tableName: 'audit_logs',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false, // Hanya mencatat waktu kejadian dibuat, tidak ada update
  indexes: [
    { fields: ['action_type'] },
    { fields: ['created_at'] }
  ]
});

module.exports = AuditLog;
