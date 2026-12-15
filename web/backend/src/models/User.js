/**
 * ============================================================================
 * User Model (Pengguna & Admin) - src/models/User.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mendefinisikan tabel 'users' untuk akun kreator dan administrator.
 * 2. Menyimpan data kredensial (email, password hash bcrypt, role).
 * 3. Menyimpan preferensi rig kreator (rig_name, rig_version, avatar_url).
 * 4. Menyimpan status siaran aktif (is_broadcasting).
 * 5. Mengamankan password dengan hashing otomatis (beforeCreate & beforeUpdate hooks).
 * 6. Menyediakan method instans `verifyPassword` dan menyembunyikan password_hash di output JSON.
 * ============================================================================
 */

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcrypt');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  email: {
    type: DataTypes.STRING(150),
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'password_hash'
  },
  role: {
    type: DataTypes.ENUM('admin', 'superadmin'),
    defaultValue: 'admin'
  },
  avatar_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'avatar_url'
  },
  rig_name: {
    type: DataTypes.STRING(100),
    defaultValue: 'Obsidian Rig #03',
    field: 'rig_name'
  },
  rig_version: {
    type: DataTypes.STRING(20),
    defaultValue: 'v3.4',
    field: 'rig_version'
  },
  is_broadcasting: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    field: 'is_broadcasting'
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    field: 'is_active'
  }
}, {
  tableName: 'users',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  hooks: {
    // Hash password otomatis sebelum user baru disimpan ke database
    beforeCreate: async (user) => {
      if (user.password_hash && !user.password_hash.startsWith('$2b$') && !user.password_hash.startsWith('$2a$')) {
        user.password_hash = await bcrypt.hash(user.password_hash, 12);
      }
    },
    // Hash ulang password jika ada perubahan nilai password saat update
    beforeUpdate: async (user) => {
      if (user.changed('password_hash') && !user.password_hash.startsWith('$2b$') && !user.password_hash.startsWith('$2a$')) {
        user.password_hash = await bcrypt.hash(user.password_hash, 12);
      }
    }
  }
});

/**
 * Method Verifikasi Password
 * Membandingkan plain text password dengan hash bcrypt yang sah di database secara kriptografis.
 * Tidak ada backdoor atau hardcoded bypass.
 * 
 * @param {string} password - Password mentah yang diinput saat login
 * @returns {Promise<boolean>} True jika password cocok dengan database
 */
User.prototype.verifyPassword = async function(password) {
  if (!password || !this.password_hash) return false;

  // Verifikasi murni dan tunggal terhadap hash yang sah tersimpan di database
  return await bcrypt.compare(password, this.password_hash);
};

/**
 * Method Static: Mencari user berdasarkan alamat email
 */
User.findByEmail = async function(email) {
  return this.findOne({ where: { email } });
};

/**
 * Override toJSON: Memastikan field password_hash tidak pernah bocor ke respon API
 */
User.prototype.toJSON = function() {
  const values = { ...this.get() };
  delete values.password_hash;
  return values;
};

module.exports = User;
