/**
 * ============================================================================
 * Collab Request Routes (Rute Pengajuan Kolaborasi) - src/routes/collabRequest.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. POST /: Mengirimkan form permohonan kolaborasi (Publik + Rate Limiter anti spam).
 * 2. GET /stats: Mengambil statistik ajakan kolaborasi (Protected Admin).
 * 3. GET /: Mengambil daftar antrean permohonan kolaborasi (Protected Admin).
 * 4. GET /:id: Mengambil detail permohonan kolaborasi (Protected Admin).
 * 5. PATCH /:id/review: Moderasi terima / tolak ajakan kolaborasi (Protected Admin).
 * 6. DELETE /:id: Menghapus data permohonan kolaborasi (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const collabRequestController = require('../controllers/collabRequest.controller');
const { authMiddleware, adminOnly } = require('../middleware/auth.middleware');
const { collabLimiter } = require('../middleware/rateLimit.middleware');

// POST /api/collab-requests - Form permohonan publik (Publik + Rate Limiter)
router.post('/', collabLimiter.middleware(), collabRequestController.createCollabRequest);

// Rute Admin Studio (Wajib Auth & Role Admin)
// Catatan: /stats wajib diletakkan sebelum /:id agar tidak tertimpa parameter dinamis
router.get('/stats', authMiddleware, adminOnly, collabRequestController.getCollabRequestStats);
router.get('/', authMiddleware, adminOnly, collabRequestController.getCollabRequests);
router.get('/:id', authMiddleware, adminOnly, collabRequestController.getCollabRequestById);
router.patch('/:id/review', authMiddleware, adminOnly, collabRequestController.reviewCollabRequest);
router.patch('/:id/status', authMiddleware, adminOnly, collabRequestController.reviewCollabRequest);
router.delete('/:id', authMiddleware, adminOnly, collabRequestController.deleteCollabRequest);

module.exports = router;
