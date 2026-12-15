/**
 * ============================================================================
 * Todo Model (Daftar Tugas & Deadline Kreator) - src/models/Todo.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'todos' untuk to-do list internal VTuber / Kreator.
 * 2. Menyimpan judul tugas, deskripsi, tingkat prioritas, status pengerjaan, dan batas waktu (deadline).
 * 3. Mendukung tag label berbentuk array JSON (misal: ['Asset', 'Streaming', 'Collab']).
 * 4. Menyimpan tautan sumber daya referensi (resource_info).
 * 5. Merekam waktu penyelesaian (completed_at) saat status diubah menjadi 'completed'.
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Todo = sequelize.define('Todo', {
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
    type: DataTypes.STRING(300),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  priority: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
    defaultValue: 'medium'
  },
  status: {
    type: DataTypes.ENUM('pending', 'in_progress', 'completed'),
    defaultValue: 'pending'
  },
  deadline: {
    type: DataTypes.DATE,
    allowNull: true
  },
  tags: {
    type: DataTypes.JSON, // Disimpan sebagai array string format JSON
    allowNull: true,
    defaultValue: []
  },
  resource_info: {
    type: DataTypes.STRING(200),
    allowNull: true,
    field: 'resource_info'
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'completed_at'
  }
}, {
  tableName: 'todos',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['status'] },
    { fields: ['priority'] },
    { fields: ['deadline'] }
  ]
});

module.exports = Todo;
