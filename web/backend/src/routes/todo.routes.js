/**
 * ============================================================================
 * Todo Routes (Rute Catatan Tugas & Deadline) - src/routes/todo.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Seluruh rute to-do list dilindungi oleh `authMiddleware` (hanya admin login).
 * 2. GET /: Mengambil daftar to-do list admin aktif.
 * 3. GET /:id: Mengambil detail satu todo berdasarkan ID.
 * 4. POST /: Membuat catatan to-do baru (memicu Push Notification jika urgent).
 * 5. PATCH /:id: Mengubah status to-do (selesai/belum) atau mengubah deadline.
 * 6. DELETE /:id: Menghapus catatan to-do.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const todoController = require('../controllers/todo.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// Seluruh rute to-do wajib memiliki token autentikasi (Protected)
router.use(authMiddleware);

// GET /api/todos - Ambil semua catatan to-do admin
router.get('/', todoController.getTodos);

// GET /api/todos/:id - Ambil detail satu to-do
router.get('/:id', todoController.getTodoById);

// POST /api/todos - Tambah catatan to-do baru
router.post('/', todoController.createTodo);

// PATCH /api/todos/:id - Perbarui status atau rincian to-do
router.patch('/:id', todoController.updateTodo);

// DELETE /api/todos/:id - Hapus catatan to-do
router.delete('/:id', todoController.deleteTodo);

module.exports = router;
