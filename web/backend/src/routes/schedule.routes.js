/**
 * ============================================================================
 * Schedule Routes (Rute Jadwal Siaran Langsung) - src/routes/schedule.routes.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. GET /: Mengambil seluruh jadwal siaran live (Publik).
 * 2. GET /next: Mengambil satu jadwal terdekat untuk banner countdown (Publik).
 * 3. GET /:id: Mengambil rincian jadwal tertentu (Publik).
 * 4. POST /: Membuat jadwal siaran baru (Protected Admin).
 * 5. PATCH & PUT /:id: Memperbarui jadwal siaran (Protected Admin).
 * 6. DELETE /:id: Menghapus jadwal siaran (Protected Admin).
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/schedule.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET /api/schedules - Daftar semua jadwal (Publik)
router.get('/', scheduleController.getSchedules);

// GET /api/schedules/next - Jadwal terdekat berikutnya untuk countdown (Publik)
router.get('/next', scheduleController.getNextSchedule);

// GET /api/schedules/:id - Detail jadwal spesifik (Publik)
router.get('/:id', scheduleController.getScheduleById);

// POST /api/schedules - Buat jadwal baru (Protected)
router.post('/', authMiddleware, scheduleController.createSchedule);

// PATCH & PUT /api/schedules/:id - Edit jadwal (Protected)
router.patch('/:id', authMiddleware, scheduleController.updateSchedule);
router.put('/:id', authMiddleware, scheduleController.updateSchedule);

// DELETE /api/schedules/:id - Hapus jadwal (Protected)
router.delete('/:id', authMiddleware, scheduleController.deleteSchedule);

module.exports = router;
