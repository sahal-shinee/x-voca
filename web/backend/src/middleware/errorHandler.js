/**
 * ============================================================================
 * Global Error Handler Middleware - src/middleware/errorHandler.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Menangkap seluruh error runtime di backend agar server tidak crash tiba-tiba.
 * 2. Memetakan berbagai jenis error (Sequelize, JWT, Jaringan) ke status HTTP yang tepat.
 * 3. Menghasilkan format respon JSON yang rapi dan seragam untuk Frontend & Mobile.
 * 4. Menyediakan handler untuk rute 404 (Not Found).
 * 5. Menyediakan wrapper `asyncHandler` untuk penanganan async/await bebas try-catch boilerplate.
 * ============================================================================
 */

/**
 * Middleware Penangkal Error Global (Global Error Handler)
 * Dipasang di baris paling akhir dari pipeline Express di app.js.
 * 
 * @param {Error} err - Objek error yang dilempar
 * @param {Request} req - Objek request Express
 * @param {Response} res - Objek response Express
 * @param {NextFunction} next - Fungsi next Express
 */
const errorHandler = (err, req, res, next) => {
  // Catat detail error ke console terminal untuk keperluan debugging pengembang
  console.error('❌ Error:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method
  });

  // 1. Error Validasi Sequelize ORM (misal: kolom wajib diisi tapi dikosongkan)
  if (err.name === 'SequelizeValidationError') {
    const errors = err.errors.map(e => ({
      field: e.path,
      message: e.message
    }));

    return res.status(400).json({
      success: false,
      data: null,
      message: 'Validasi gagal.',
      errors
    });
  }

  // 2. Error Duplikasi Data / Unique Constraint (misal: email admin sudah dipakai akun lain)
  if (err.name === 'SequelizeUniqueConstraintError') {
    const field = err.errors[0]?.path || 'field';
    return res.status(409).json({
      success: false,
      data: null,
      message: `${field} sudah digunakan.`
    });
  }

  // 3. Error Foreign Key Constraint (misal: memasukkan vote untuk ID game yang tidak ada)
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({
      success: false,
      data: null,
      message: 'Referensi tidak valid. Data terkait tidak ditemukan.'
    });
  }

  // 4. Error Token JWT Rusak / Palsu
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      data: null,
      message: 'Token tidak valid.'
    });
  }

  // 5. Error Token JWT Kadaluwarsa
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      data: null,
      message: 'Token sudah kedaluwarsa.'
    });
  }

  // 6. Error Umum Lainnya (Default fallback: 500 Internal Server Error)
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Terjadi kesalahan internal server.';

  res.status(statusCode).json({
    success: false,
    data: null,
    message
  });
};

/**
 * Handler Khusus Rute Tidak Ditemukan (404 Not Found)
 * Menangkap seluruh request HTTP yang jalurnya tidak terdaftar di routes backend.
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    message: `Route ${req.originalUrl} tidak ditemukan.`
  });
};

/**
 * Helper Async Handler Wrapper
 * Membungkus fungsi asynchronous controller agar jika terjadi error,
 * error tersebut otomatis diteruskan ke `next(err)` tanpa perlu blok try-catch manual.
 * 
 * @param {Function} fn - Fungsi async route handler
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  errorHandler,
  notFoundHandler,
  asyncHandler
};
