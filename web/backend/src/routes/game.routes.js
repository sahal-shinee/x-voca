/**
 * ============================================================================
 * Game Routes (Rute Katalog & Usulan Game) - src/routes/game.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. GET /: Mengambil katalog seluruh game beserta jumlah vote aktif (Publik).
 * 2. GET /:id: Mengambil detail data satu game (Publik).
 * 3. POST /: Menambahkan usulan game baru (Protected Admin).
 * 4. PATCH /:id/status: Memoderasi status game: requested -> accepted -> playing -> done (Protected Admin).
 * 5. DELETE /:id: Menghapus game dari katalog (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const gameController = require('../controllers/game.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET /api/games - Daftar semua game (Publik)
router.get('/', gameController.getGames);

// GET /api/games/:id - Detail game tertentu (Publik)
router.get('/:id', gameController.getGameById);

// POST /api/games - Tambah usulan game (Protected)
router.post('/', authMiddleware, gameController.createGame);

// PATCH /api/games/:id/status - Moderasi status game (Protected)
router.patch('/:id/status', authMiddleware, gameController.updateGameStatus);

// DELETE /api/games/:id - Hapus game (Protected)
router.delete('/:id', authMiddleware, gameController.deleteGame);

module.exports = router;
