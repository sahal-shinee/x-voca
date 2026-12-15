/**
 * ============================================================================
 * YouTube Routes (Rute Integrasi YouTube API) - src/routes/youtube.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. GET /stats: Mengambil statistik live channel YouTube resmi (Subscriber, Views, Videos) (Publik).
 * 2. POST /fetch: Mengambil otomatis metadata video/playlist YouTube (Judul & Thumbnail) (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const youtubeController = require('../controllers/youtube.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET /api/youtube/stats - Ambil statistik channel YouTube (Publik, Cache 15 menit)
router.get('/stats', youtubeController.getChannelStats);

// POST /api/youtube/fetch - Fetch info thumbnail & title video/playlist (Protected)
router.post('/fetch', authMiddleware, youtubeController.fetchYouTubeInfo);

module.exports = router;
