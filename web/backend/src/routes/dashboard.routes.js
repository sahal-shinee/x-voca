/**
 * ============================================================================
 * Dashboard Routes (Rute Statistik Beranda Admin) - src/routes/dashboard.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Seluruh rute dashboard dilindungi oleh `authMiddleware` (hanya admin login).
 * 2. GET /stats: Mengambil seluruh rangkuman angka metrik untuk Admin Studio & Mobile Dashboard.
 * 3. PATCH /live-status: Mengubah status siaran langsung VTuber secara cepat (kompatibel Mobile & Web).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const authController = require('../controllers/auth.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// Seluruh rute dashboard wajib terotentikasi (Protected)
router.use(authMiddleware);

// GET /api/dashboard/stats - Data statistik metrik ringkasan
router.get('/stats', dashboardController.getDashboardStats);

// PATCH /api/dashboard/live-status - Toggle status siaran langsung (kompatibel dengan parameter mobile)
router.patch('/live-status', (req, res, next) => {
  if (req.body.is_live !== undefined && req.body.is_broadcasting === undefined) {
    req.body.is_broadcasting = req.body.is_live;
  }
  return authController.toggleBroadcasting(req, res, next);
});

module.exports = router;
