/**
 * ============================================================================
 * Vote Routes (Rute Suara Voting Komunitas) - src/routes/vote.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. GET /stats: Mengambil statistik voting game aktif (Publik).
 * 2. POST /request: Penonton mengajukan usulan game baru + 1 suara vote awal (Publik + Rate Limit).
 * 3. POST /:gameId: Mengirimkan 1 suara vote untuk game tertentu (Publik + Rate Limit).
 * 4. POST /reset-period: Mereset periode voting bulanan (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const voteController = require('../controllers/vote.controller');
const { voteLimiter } = require('../middleware/rateLimit.middleware');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET /api/votes/stats - Statistik voting game (Publik)
router.get('/stats', voteController.getVotingStats);

// POST /api/votes/request - Usul game baru oleh penonton (Publik + Rate Limit)
router.post('/request', voteLimiter.middleware(), voteController.submitGameRequest);

// POST /api/votes/reset-period - Reset periode voting bulanan (Protected)
router.post('/reset-period', authMiddleware, voteController.resetPeriod);

// POST /api/votes/:gameId - Kirim suara voting penonton (Publik + Rate Limit)
router.post('/:gameId', voteLimiter.middleware(), voteController.submitVote);

module.exports = router;
