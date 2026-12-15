/**
 * ============================================================================
 * Schedule Controller (Manajemen Jadwal Live Stream) - src/controllers/schedule.controller.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Mengambil daftar jadwal live streaming dengan filter status & paginasi (`getSchedules`).
 * 2. Mengambil jadwal terdekat berikutnya untuk countdown banner (`getNextSchedule`).
 * 3. Mengambil detail satu jadwal berdasarkan ID (`getScheduleById`).
 * 4. Membuat jadwal siaran baru dan push notifikasi ke penonton (`createSchedule`).
 * 5. Mengedit data jadwal yang sudah ada (`updateSchedule`).
 * 6. Menghapus jadwal dan membersihkan cache Firebase (`deleteSchedule`).
 * 7. Mengakhiri sesi live stream secara manual (`endStream`).
 * ============================================================================
 */

const { Schedule, User, Game, AuditLog, CollabRequest } = require('../models');
const { updateNextSchedule, clearNextSchedule, updateBroadcastingStatus, sendTopicNotification } = require('../utils/firebase.helper');
const { updateScheduleStatuses } = require('../utils/scheduleCron');
const { Op } = require('sequelize');

/**
 * Helper: Sinkronisasi otomatis status CollabRequest menjadi 'scheduled'
 * ketika kreator membuat/memperbarui jadwal siaran yang mencantumkan tamu kolaborasi.
 */
const syncCollabRequestToScheduled = async ({ collabRequestId, collabGuest, reviewerId }) => {
  try {
    const normalizeName = (val) =>
      String(val || '')
        .trim()
        .replace(/^@+/, '')
        .toLowerCase();

    const updatePayload = {
      status: 'scheduled',
      reviewed_by: reviewerId || null,
      reviewed_at: new Date()
    };

    // 1. Jika collab_request_id dikirim eksplisit, langsung tandai sebagai 'scheduled'
    if (collabRequestId) {
      const target = await CollabRequest.findByPk(collabRequestId);
      if (target && ['pending', 'approved'].includes(target.status)) {
        await target.update(updatePayload);
        return;
      }
    }

    // 2. Jika tidak ada ID, cocokkan berdasarkan nama tamu kolaborasi (abaikan '@' dan huruf besar/kecil)
    const cleanGuest = normalizeName(collabGuest);
    if (!cleanGuest) return;

    const candidates = await CollabRequest.findAll({
      where: {
        status: { [Op.in]: ['pending', 'approved'] }
      }
    });

    const matched = candidates.filter(
      (reqItem) => normalizeName(reqItem.requested_streamer_name) === cleanGuest
    );

    for (const item of matched) {
      await item.update(updatePayload);
    }
  } catch (syncErr) {
    console.warn('[Schedule->CollabSync] Failed to auto-mark collab request as scheduled:', syncErr.message);
  }
};

// Lazy Cron Throttle (runs at most once every 30 seconds on serverless requests)
let lastLazyCronRun = 0;
const runLazyCronCheck = async () => {
  const now = Date.now();
  if (now - lastLazyCronRun > 30000) {
    lastLazyCronRun = now;
    try {
      await updateScheduleStatuses();
    } catch (err) {
      console.error('[LazyCron] Auto-sync error:', err.message);
    }
  }
};

/**
 * Convert UTC date to WIB (UTC+7)
 */
const toWIB = (date) => {
  if (!date) return null;
  return new Date(date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
};

/**
 * Add scheduled_at_wib to schedule object
 */
const addWIBField = (schedule) => {
  if (!schedule) return null;
  const data = schedule.toJSON ? schedule.toJSON() : { ...schedule };
  data.scheduled_at_wib = toWIB(data.scheduled_at);
  return data;
};

/**
 * Add scheduled_at_wib to array of schedules
 */
const addWIBFieldToArray = (schedules) => {
  return schedules.map(addWIBField);
};

/**
 * Get all schedules
 * GET /api/schedules
 * Query params: status, limit, page
 */
const getSchedules = async (req, res) => {
  try {
    // Lazy sync schedule statuses in serverless environment
    await runLazyCronCheck();

    const { status, limit = 10, page = 1 } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;

    const where = {};
    if (status) {
      if (status === 'archived' || status === 'done') {
        where.status = { [Op.in]: ['done', 'archived'] };
      } else {
        where.status = status;
      }
    }

    const { count, rows: schedules } = await Schedule.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [['scheduled_at', 'ASC']],
      limit: limitNum,
      offset: offset
    });

    return res.status(200).json({
      success: true,
      data: {
        schedules: addWIBFieldToArray(schedules),
        pagination: {
          total: count,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(count / limitNum)
        }
      },
      message: 'Daftar jadwal berhasil diambil.'
    });
  } catch (error) {
    console.error('Get schedules error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat mengambil jadwal.'
    });
  }
};

/**
 * Get next schedule - prioritizes LIVE streams over upcoming
 * GET /api/schedules/next
 * Returns live stream if exists, otherwise upcoming schedule
 */
const getNextSchedule = async (req, res) => {
  try {
    // Lazy sync schedule statuses before querying next schedule
    await runLazyCronCheck();

    const now = new Date();
    console.log('[getNextSchedule] Request received at:', now.toISOString());

    // Priority 1: Check for LIVE streams first
    let schedule = await Schedule.findOne({
      where: {
        status: 'live'
      },
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [['scheduled_at', 'DESC']] // Most recent live stream first
    });

    // Priority 2: If no live, get next upcoming schedule
    if (!schedule) {
      schedule = await Schedule.findOne({
        where: {
          status: 'upcoming',
          scheduled_at: {
            [Op.gt]: now
          }
        },
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'avatar_url']
        }],
        order: [['scheduled_at', 'ASC']]
      });
    }

    console.log('[getNextSchedule] Query result:', schedule ? {
      id: schedule.id,
      title: schedule.title,
      scheduled_at: schedule.scheduled_at,
      status: schedule.status,
      countdown_enabled: schedule.countdown_enabled
    } : 'No schedule found');

    const responseData = schedule ? addWIBField(schedule) : null;
    console.log('[getNextSchedule] Response data:', responseData ? {
      id: responseData.id,
      title: responseData.title,
      scheduled_at: responseData.scheduled_at,
      scheduled_at_wib: responseData.scheduled_at_wib,
      status: responseData.status
    } : null);

    return res.status(200).json({
      success: true,
      data: responseData,
      message: schedule ? 'Jadwal ditemukan.' : 'Tidak ada jadwal upcoming.'
    });
  } catch (error) {
    console.error('Get next schedule error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat mengambil jadwal.'
    });
  }
};

/**
 * Get schedule by ID
 * GET /api/schedules/:id
 */
const getScheduleById = async (req, res) => {
  try {
    const { id } = req.params;

    const schedule = await Schedule.findByPk(id, {
      include: [{
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'avatar_url']
      }]
    });

    if (!schedule) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Jadwal tidak ditemukan.'
      });
    }

    return res.status(200).json({
      success: true,
      data: addWIBField(schedule),
      message: 'Jadwal berhasil diambil.'
    });
  } catch (error) {
    console.error('Get schedule by ID error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat mengambil jadwal.'
    });
  }
};

/**
 * Create new schedule
 * POST /api/schedules
 */
const createSchedule = async (req, res) => {
  try {
    const {
      title,
      game_category,
      scheduled_at,
      description,
      youtube_url,
      thumbnail_url,
      stream_platform,
      countdown_enabled,
      status,
      collab_guest,
      collab_social,
      collab_request_id
    } = req.body;

    // Validate required fields
    if (!title || !scheduled_at) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Judul dan waktu jadwal wajib diisi.'
      });
    }

    const schedule = await Schedule.create({
      user_id: req.userId,
      title,
      game_category,
      scheduled_at: new Date(scheduled_at),
      description,
      youtube_url,
      thumbnail_url,
      stream_platform,
      countdown_enabled,
      status,
      collab_guest: collab_guest || null,
      collab_social: collab_social || null
    });

    // Sinkronkan status usulan kolaborasi menjadi 'scheduled' jika ada bintang tamu kolaborasi
    if (collab_request_id || (collab_guest && collab_guest.trim())) {
      await syncCollabRequestToScheduled({
        collabRequestId: collab_request_id,
        collabGuest: collab_guest,
        reviewerId: req.userId
      });
    }

    // Create audit log
    await AuditLog.create({
      action_type: 'schedule_updated',
      detail: 'Jadwal baru ditambahkan',
      sub_detail: title
    });

    // Update Firebase if this is the next upcoming schedule
    const nextScheduleData = await getNextScheduleData();
    if (nextScheduleData && nextScheduleData.id === schedule.id) {
      await updateNextSchedule(schedule);
    }

    // Send FCM notification to stream_alerts for newly created schedule
    try {
      const wibTime = toWIB(schedule.scheduled_at);
      await sendTopicNotification('stream_alerts', {
        title: '📅 Jadwal Stream Baru!',
        body: `${schedule.title}${wibTime ? ` • ${wibTime} WIB` : ''}`,
        data: {
          type: 'SCHEDULE_CREATED',
          scheduleId: String(schedule.id),
          url: '/#schedule'
        }
      });
    } catch (fcmErr) {
      console.warn('FCM new schedule notification skipped:', fcmErr.message);
    }

    return res.status(201).json({
      success: true,
      data: addWIBField(schedule),
      message: 'Jadwal berhasil dibuat.'
    });
  } catch (error) {
    console.error('Create schedule error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat membuat jadwal.'
    });
  }
};

/**
 * Update schedule
 * PATCH /api/schedules/:id
 */
const updateSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const schedule = await Schedule.findByPk(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Jadwal tidak ditemukan.'
      });
    }

    const previousStatus = schedule.status;

    // Update fields
    const allowedFields = [
      'title', 'game_category', 'scheduled_at', 'description',
      'youtube_url', 'thumbnail_url', 'stream_platform',
      'countdown_enabled', 'status',
      'collab_guest', 'collab_social'
    ];

    allowedFields.forEach(field => {
      if (updates[field] !== undefined) {
        if (field === 'scheduled_at') {
          schedule[field] = new Date(updates[field]);
        } else {
          schedule[field] = updates[field];
        }
      }
    });

    await schedule.save();

    // Sinkronkan status usulan kolaborasi menjadi 'scheduled' jika bintang tamu kolaborasi diisi/diperbarui
    if (updates.collab_request_id || (schedule.collab_guest && schedule.collab_guest.trim())) {
      await syncCollabRequestToScheduled({
        collabRequestId: updates.collab_request_id,
        collabGuest: schedule.collab_guest,
        reviewerId: req.userId
      });
    }

    // Send FCM notification if status transitioned to 'live'
    if (previousStatus !== 'live' && schedule.status === 'live') {
      try {
        await sendTopicNotification('stream_alerts', {
          title: '🔴 Xion Regalia Sedang LIVE!',
          body: schedule.title || 'Yuk gabung dan nonton siaran langsung sekarang!',
          data: {
            type: 'BROADCASTING_START',
            scheduleId: String(schedule.id),
            url: '/#schedule'
          }
        });
      } catch (fcmErr) {
        console.warn('FCM live schedule notification skipped:', fcmErr.message);
      }
    }

    // Create audit log
    await AuditLog.create({
      action_type: 'schedule_updated',
      detail: 'Jadwal diperbarui',
      sub_detail: schedule.title
    });

    // Update Firebase if this schedule is the next one
    const nextScheduleData = await getNextScheduleData();
    if (nextScheduleData && nextScheduleData.id === schedule.id) {
      await updateNextSchedule(schedule);
    }

    return res.status(200).json({
      success: true,
      data: addWIBField(schedule),
      message: 'Jadwal berhasil diperbarui.'
    });
  } catch (error) {
    console.error('Update schedule error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat memperbarui jadwal.'
    });
  }
};

/**
 * Delete schedule
 * DELETE /api/schedules/:id
 */
const deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    const schedule = await Schedule.findByPk(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Jadwal tidak ditemukan.'
      });
    }

    const scheduleTitle = schedule.title;
    await schedule.destroy();

    // Create audit log
    await AuditLog.create({
      action_type: 'schedule_updated',
      detail: 'Jadwal dihapus',
      sub_detail: scheduleTitle
    });

    // Update Firebase with next schedule
    const nextScheduleData = await getNextScheduleData();
    if (nextScheduleData) {
      await updateNextSchedule(nextScheduleData);
    } else {
      await clearNextSchedule();
    }

    return res.status(200).json({
      success: true,
      data: null,
      message: 'Jadwal berhasil dihapus.'
    });
  } catch (error) {
    console.error('Delete schedule error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat menghapus jadwal.'
    });
  }
};

/**
 * End stream manually (admin action)
 * POST /api/admin/schedules/:id/end-stream
 */
const endStream = async (req, res) => {
  try {
    const { id } = req.params;

    const schedule = await Schedule.findByPk(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Jadwal tidak ditemukan.'
      });
    }

    if (schedule.status === 'done' || schedule.status === 'archived') {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Jadwal sudah selesai.'
      });
    }

    if (schedule.status === 'upcoming') {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Jadwal belum dimulai.'
      });
    }

    // Set manually_ended flag
    schedule.manually_ended = true;
    schedule.status = 'done';
    await schedule.save();

    // Also update game status to 'done'
    const game = await Game.findOne({
      where: {
        title: schedule.game_category,
        status: 'playing'
      }
    });

    if (game) {
      game.status = 'done';
      await game.save();
      console.log(`✅ Game "${game.title}" manually ended to DONE`);
    }

    // Create audit log
    await AuditLog.create({
      action_type: 'schedule_updated',
      detail: 'Siaran diakhiri manual',
      sub_detail: schedule.title
    });

    // Update Firebase with the next active/upcoming schedule (or clear if none)
    const nextScheduleData = await getNextScheduleData();
    if (nextScheduleData) {
      await updateNextSchedule(nextScheduleData);
    } else {
      await clearNextSchedule();
    }

    // Update Firebase broadcasting status to false
    await updateBroadcastingStatus(false);

    return res.status(200).json({
      success: true,
      data: addWIBField(schedule),
      message: 'Siaran berhasil diakhiri.'
    });
  } catch (error) {
    console.error('End stream error:', error);
    return res.status(500).json({
      success: false,
      data: null,
      message: 'Terjadi kesalahan saat mengakhiri siaran.'
    });
  }
};

// Helper function to get next schedule data (for Firebase)
// Prioritizes LIVE streams, then upcoming
const getNextScheduleData = async () => {
  // Priority 1: Check for LIVE streams first
  let schedule = await Schedule.findOne({
    where: {
      status: 'live'
    },
    order: [['scheduled_at', 'DESC']]
  });

  // Priority 2: If no live, get next upcoming
  if (!schedule) {
    schedule = await Schedule.findOne({
      where: {
        status: 'upcoming',
        scheduled_at: {
          [Op.gt]: new Date()
        }
      },
      order: [['scheduled_at', 'ASC']]
    });
  }

  return schedule;
};

module.exports = {
  getSchedules,
  getNextSchedule,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  endStream
};
