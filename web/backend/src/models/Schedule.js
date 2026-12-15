/**
 * ============================================================================
 * Schedule Model (Jadwal Siaran Langsung) - src/models/Schedule.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'schedules' untuk agenda live stream kreator.
 * 2. Menyimpan waktu siaran (scheduled_at), judul, kategori game, dan platform.
 * 3. Menyimpan link YouTube dan link gambar thumbnail/banner.
 * 4. Menyimpan informasi tamu kolaborasi (collab_guest & collab_social).
 * 5. Mengelola status siaran: 'upcoming', 'live', 'done', 'archived'.
 * 6. Menyimpan waktu mulai aktual (live_started_at) dan waktu selesai otomatis (auto_done_at).
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Schedule = sequelize.define('Schedule', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'user_id',
    references: {
      model: 'users',
      key: 'id'
    }
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  game_category: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'game_category'
  },
  scheduled_at: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'scheduled_at'
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  collab_guest: {
    type: DataTypes.STRING(200),
    allowNull: true,
    field: 'collab_guest'
  },
  collab_social: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'collab_social'
  },
  youtube_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'youtube_url'
  },
  thumbnail_url: {
    type: DataTypes.TEXT('medium'),
    allowNull: true,
    field: 'thumbnail_url'
  },
  stream_platform: {
    type: DataTypes.STRING(50),
    defaultValue: 'YouTube',
    field: 'stream_platform'
  },
  countdown_enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    field: 'countdown_enabled'
  },
  status: {
    type: DataTypes.ENUM('upcoming', 'live', 'done', 'archived'),
    defaultValue: 'upcoming'
  },
  live_started_at: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'live_started_at',
    comment: 'Waktu ketika siaran benar-benar dimulai (menjadi live)'
  },
  auto_done_at: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'auto_done_at',
    comment: 'Waktu otomatis selesai yang dijadwalkan (live_started_at + 5 jam)'
  },
  manually_ended: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    field: 'manually_ended',
    comment: 'Bernilai true jika admin sengaja mengakhiri siaran sebelum batas auto_done'
  }
}, {
  tableName: 'schedules',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['status'] },
    { fields: ['scheduled_at'] }
  ]
});

module.exports = Schedule;
