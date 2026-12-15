/**
 * ============================================================================
 * Central Router Hub - src/routes/index.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mengumpulkan seluruh sub-rute API ke dalam satu Express Router.
 * 2. Memetakan path prefix untuk masing-masing modul:
 *    - /auth              -> auth.routes
 *    - /admin             -> admin.routes
 *    - /schedules         -> schedule.routes
 *    - /games             -> game.routes
 *    - /votes             -> vote.routes
 *    - /content           -> content.routes
 *    - /dashboard         -> dashboard.routes
 *    - /audit-logs        -> auditLog.routes
 *    - /collab-requests   -> collabRequest.routes
 *    - /todos             -> todo.routes
 *    - /youtube           -> youtube.routes
 *    - /notifications     -> notification.routes
 * ============================================================================
 */

const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const adminRoutes = require('./admin.routes');
const scheduleRoutes = require('./schedule.routes');
const gameRoutes = require('./game.routes');
const voteRoutes = require('./vote.routes');
const contentRoutes = require('./content.routes');
const dashboardRoutes = require('./dashboard.routes');
const auditLogRoutes = require('./auditLog.routes');
const collabRequestRoutes = require('./collabRequest.routes');
const todoRoutes = require('./todo.routes');
const youtubeRoutes = require('./youtube.routes');
const notificationRoutes = require('./notification.routes');

// Pasang rute-rute utama ke prefix masing-masing
router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/schedules', scheduleRoutes);
router.use('/games', gameRoutes);
router.use('/votes', voteRoutes);
router.use('/content', contentRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/collab-requests', collabRequestRoutes);
router.use('/todos', todoRoutes);
router.use('/youtube', youtubeRoutes);
router.use('/notifications', notificationRoutes);

module.exports = {
  router,
  authRoutes,
  adminRoutes,
  scheduleRoutes,
  gameRoutes,
  voteRoutes,
  contentRoutes,
  dashboardRoutes,
  auditLogRoutes,
  collabRequestRoutes,
  todoRoutes,
  youtubeRoutes,
  notificationRoutes
};
