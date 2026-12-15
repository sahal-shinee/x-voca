/**
 * ============================================================================
 * Audit Log Routes (Rute Log Aktivitas Sistem) - src/routes/auditLog.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Seluruh rute dilindungi oleh `authMiddleware` (hanya admin login).
 * 2. GET /: Mengambil riwayat catatan aktivitas sistem studio untuk diaudit.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// Seluruh rute audit log wajib memiliki token autentikasi (Protected)
router.use(authMiddleware);

// GET /api/audit-logs - Ambil daftar catatan aktivitas sistem
router.get('/', dashboardController.getAuditLogs);

module.exports = router;
