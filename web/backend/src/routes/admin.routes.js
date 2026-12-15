/**
 * ============================================================================
 * Admin Studio Protected Routes - src/routes/admin.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mengelompokkan seluruh endpoint khusus Administrator & Superadmin (/api/admin/*).
 * 2. Seluruh rute dilindungi oleh `authMiddleware` (wajib login & token valid).
 * 3. Seluruh aksi perubahan data dilindungi oleh guard `adminOnly`.
 * 4. Meliputi manajemen jadwal, game, moderasi permohonan collab, konten, reset periode vote,
 *    YouTube info fetcher, audit logs, serta pengaturan profil dan password.
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth.controller');
const scheduleController = require('../controllers/schedule.controller');
const gameController = require('../controllers/game.controller');
const voteController = require('../controllers/vote.controller');
const contentController = require('../controllers/content.controller');
const dashboardController = require('../controllers/dashboard.controller');
const youtubeController = require('../controllers/youtube.controller');
const collabRequestController = require('../controllers/collabRequest.controller');

const { authMiddleware, adminOnly } = require('../middleware/auth.middleware');

// Seluruh rute di bawah ini wajib terotentikasi (JWT)
router.use(authMiddleware);

// ============================================================
// ADMIN ROUTES
// ============================================================

// --- Manajemen Jadwal Siaran (Protected) ---
router.post('/schedules', adminOnly, scheduleController.createSchedule);
router.patch('/schedules/:id', adminOnly, scheduleController.updateSchedule);
router.delete('/schedules/:id', adminOnly, scheduleController.deleteSchedule);
router.post('/schedules/:id/end-stream', adminOnly, scheduleController.endStream);

// --- Manajemen Game & Moderasi (Protected) ---
router.post('/games', adminOnly, gameController.createGame);
router.patch('/games/:id/status', adminOnly, gameController.updateGameStatus);
router.delete('/games/:id', adminOnly, gameController.deleteGame);

// --- Manajemen Voting Komunitas (Protected) ---
router.post('/votes/reset-period', adminOnly, voteController.resetPeriod);

// --- Manajemen Panduan Konten (Protected) ---
router.post('/content', adminOnly, contentController.createContent);
router.patch('/content/:id', adminOnly, contentController.updateContent);
router.delete('/content/:id', adminOnly, contentController.deleteContent);

// --- Moderasi Permohonan Kolaborasi (Protected) ---
router.get('/collab-requests/stats', adminOnly, collabRequestController.getCollabRequestStats);
router.get('/collab-requests', adminOnly, collabRequestController.getCollabRequests);
router.get('/collab-requests/:id', adminOnly, collabRequestController.getCollabRequestById);
router.patch('/collab-requests/:id/review', adminOnly, collabRequestController.reviewCollabRequest);
router.delete('/collab-requests/:id', adminOnly, collabRequestController.deleteCollabRequest);

// --- Integrasi YouTube (Protected) ---
router.post('/youtube/fetch', adminOnly, youtubeController.fetchYouTubeInfo);

// --- Statistik Dashboard & Audit Logs (Protected) ---
router.get('/dashboard/stats', adminOnly, dashboardController.getDashboardStats);
router.get('/audit-logs', adminOnly, dashboardController.getAuditLogs);

// --- Pengaturan Akun & Profil Kreator (Protected) ---
router.patch('/auth/profile', adminOnly, authController.updateProfile);
router.patch('/auth/password', adminOnly, authController.changePassword);
router.patch('/auth/broadcasting', adminOnly, authController.toggleBroadcasting);

module.exports = router;
