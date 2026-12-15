/**
 * ============================================================================
 * Game Model (Data Game & Usulan Voting) - src/models/Game.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'games' untuk daftar game yang siap divote atau dimainkan.
 * 2. Menyimpan metadata game: judul, genre, publisher, cover_url (gambar cover).
 * 3. Menyimpan jumlah suara (vote_count) dan periode bulan voting (period_key).
 * 4. Menyimpan status siklus hidup game:
 *    - 'requested': Usulan baru dari penonton, menunggu moderasi admin.
 *    - 'accepted': Disetujui admin dan terbuka untuk divote penonton.
 *    - 'playing': Sedang dimainkan saat siaran langsung (live stream).
 *    - 'done': Sudah selesai ditamatkan / dimainkan.
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Game = sequelize.define('Game', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  genre: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  publisher: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  cover_url: {
    type: DataTypes.TEXT('medium'),
    allowNull: true,
    field: 'cover_url'
  },
  vote_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    field: 'vote_count'
  },
  status: {
    type: DataTypes.ENUM('requested', 'accepted', 'playing', 'done'),
    defaultValue: 'requested'
  },
  added_by: {
    type: DataTypes.ENUM('viewer', 'creator'),
    defaultValue: 'viewer',
    field: 'added_by'
  },
  requester_info: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'requester_info'
  },
  period_key: {
    type: DataTypes.STRING(7), // Format 'YYYY-MM', misal: '2026-11'
    allowNull: false,
    field: 'period_key'
  }
}, {
  tableName: 'games',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['status'] },
    { fields: ['period_key'] },
    { fields: ['vote_count'] }
  ]
});

module.exports = Game;
