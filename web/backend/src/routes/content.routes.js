/**
 * ============================================================================
 * Content Routes (Rute Panduan Konten & Lore) - src/routes/content.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. GET /stats: Mengambil statistik jumlah konten & kategori (Publik).
 * 2. GET /categories: Mengambil daftar kategori konten terkelompok (Publik).
 * 3. GET /: Mengambil seluruh panduan video & playlist publik (Publik).
 * 4. GET /:id: Mengambil detail panduan konten tertentu (Publik).
 * 5. POST /: Menambahkan panduan video/playlist baru (Protected Admin).
 * 6. PATCH /:id: Memperbarui data panduan konten (Protected Admin).
 * 7. DELETE /:id: Menghapus panduan konten (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const contentController = require('../controllers/content.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET /api/content/stats - Statistik agregat konten (Publik)
router.get('/stats', contentController.getContentStats);

// GET /api/content/categories - Daftar kategori konten (Publik)
router.get('/categories', contentController.getContentCategories);

// GET /api/content - Daftar semua panduan konten (Publik)
router.get('/', contentController.getContents);

// GET /api/content/:id - Detail konten tertentu (Publik)
router.get('/:id', contentController.getContentById);

// POST /api/content - Tambah panduan konten baru (Protected)
router.post('/', authMiddleware, contentController.createContent);

// PATCH /api/content/:id - Edit panduan konten (Protected)
router.patch('/:id', authMiddleware, contentController.updateContent);

// DELETE /api/content/:id - Hapus panduan konten (Protected)
router.delete('/:id', authMiddleware, contentController.deleteContent);

module.exports = router;
