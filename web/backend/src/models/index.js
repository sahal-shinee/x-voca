/**
 * ============================================================================
 * Central Database Models & Associations - src/models/index.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mengimpor dan mengonsolidasikan semua model tabel Sequelize.
 * 2. Mendefinisikan relasi antar tabel (Associations):
 *    - User (1) <---> (N) Schedule
 *    - User (1) <---> (N) ContentGuide
 *    - User (1) <---> (N) Todo
 *    - Game (1) <---> (N) Vote
 *    - User (1) <---> (N) CollabRequest (sebagai reviewer)
 * 3. Menyediakan fungsi `syncDatabase()` untuk sinkronisasi skema & patch kolom MySQL.
 * 4. Menyediakan fungsi `testConnection()` untuk uji coba konektivitas database.
 * ============================================================================
 */

const { sequelize } = require('../config/database');
const User = require('./User');
const Schedule = require('./Schedule');
const Game = require('./Game');
const Vote = require('./Vote');
const ContentGuide = require('./ContentGuide');
const Todo = require('./Todo');
const AuditLog = require('./AuditLog');
const CollabRequest = require('./CollabRequest');

// ============================================================
// RELASI ANTAR TABEL (ASSOCIATIONS)
// ============================================================

// 1. Relasi User -> Schedule (Satu admin dapat membuat banyak jadwal live)
User.hasMany(Schedule, {
  foreignKey: 'user_id',
  as: 'schedules'
});
Schedule.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

// 2. Relasi User -> ContentGuide (Satu admin dapat membuat banyak panduan konten)
User.hasMany(ContentGuide, {
  foreignKey: 'user_id',
  as: 'contentGuides'
});
ContentGuide.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

// 3. Relasi User -> Todo (Satu admin memiliki banyak catatan to-do)
User.hasMany(Todo, {
  foreignKey: 'user_id',
  as: 'todos'
});
Todo.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

// 4. Relasi Game -> Vote (Satu game dapat memiliki banyak suara voting penonton)
Game.hasMany(Vote, {
  foreignKey: 'game_id',
  as: 'votes'
});
Vote.belongsTo(Game, {
  foreignKey: 'game_id',
  as: 'game'
});

// 5. Relasi User -> CollabRequest (Satu admin dapat meninjau/me-review banyak request kolaborasi)
User.hasMany(CollabRequest, {
  foreignKey: 'reviewed_by',
  as: 'reviewedCollabs'
});
CollabRequest.belongsTo(User, {
  foreignKey: 'reviewed_by',
  as: 'reviewer'
});

// ============================================================
// SINKRONISASI & TESTING DATABASE
// ============================================================

/**
 * Melakukan sinkronisasi struktur model ke database SQL.
 * Memastikan kolom-kolom teks panjang (MEDIUMTEXT) dan ENUM mendukung data terkini.
 * 
 * @param {Object} options - Opsi sinkronisasi Sequelize (misal: { alter: false })
 */
const syncDatabase = async (options = {}) => {
  try {
    await sequelize.sync(options);
    console.log('✅ Database synchronized successfully.');

    // Patch: Memastikan cover_url pada tabel games bertipe MEDIUMTEXT agar muat Base64
    try {
      await sequelize.query('ALTER TABLE games MODIFY COLUMN cover_url MEDIUMTEXT;');
    } catch (colErr) {
      // Abaikan jika sudah sesuai atau non-fatal
    }

    // Patch: Memastikan kolom status pada collab_requests mendukung ENUM 'scheduled'
    try {
      await sequelize.query("ALTER TABLE collab_requests MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'expired', 'scheduled') DEFAULT 'pending';");
    } catch (colErr) {
      // Abaikan jika sudah sesuai atau non-fatal
    }

    // Patch: Memastikan thumbnail_url pada content_guides bertipe MEDIUMTEXT
    try {
      await sequelize.query('ALTER TABLE content_guides MODIFY COLUMN thumbnail_url MEDIUMTEXT;');
    } catch (colErr) {
      // Abaikan jika sudah sesuai atau non-fatal
    }
  } catch (error) {
    console.error('❌ Database synchronization error:', error.message);
    throw error;
  }
};

/**
 * Menguji koneksi autentikasi ke database
 */
const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');
    return true;
  } catch (error) {
    console.error('❌ Unable to connect to the database:', error.message);
    throw error;
  }
};

module.exports = {
  sequelize,
  User,
  Schedule,
  Game,
  Vote,
  ContentGuide,
  Todo,
  AuditLog,
  CollabRequest,
  syncDatabase,
  testConnection
};
