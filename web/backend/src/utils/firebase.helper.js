/**
 * ============================================================================
 * FILE: web/backend/src/utils/firebase.helper.js
 * ============================================================================
 * FUNGSI UTAMA:
 * Helper terpusat untuk interaksi backend dengan Firebase Admin SDK.
 * Mengatur:
 * 1. Inisialisasi Firebase Admin dengan Service Account Key (JSON atau Base64).
 * 2. Sinkronisasi angka vote real-time ke node `/votes/{gameId}`.
 * 3. Penyiaran status siaran live ke node `/broadcasting` dan `/next_schedule`.
 * 4. Pengiriman push notification ke aplikasi smartphone via Firebase Cloud Messaging (FCM Topic).
 *
 * RELASI ANTAR FILE:
 * - Digunakan oleh `vote.controller.js`, `game.controller.js`, `auth.controller.js`, dan `schedule.controller.js`.
 *
 * POIN PENJELASAN UNTUK GURU / PENGUJI:
 * - "Helper ini menggunakan Firebase Realtime Database sebagai event dispatcher
 *   sehingga pembaruan data sampai ke browser penonton dalam hitungan milidetik."
 * ============================================================================
 */

/**
 * Firebase Helper Functions for X-VOCA
 *
 * Helper functions untuk update Firebase Realtime Database
 * Dipanggil oleh controllers setelah setiap write operation
 *
 * SUPPORTED ENV VARS:
 * - FIREBASE_SERVICE_ACCOUNT: JSON string dari service account (Production/Railway)
 * - FIREBASE_SERVICE_ACCOUNT_PATH: Path ke file service account JSON (Development)
 * - FIREBASE_DATABASE_URL: Firebase Realtime Database URL
 */

const adminModule = require('firebase-admin');
const admin = adminModule.default || adminModule;
const { getDatabase } = require('firebase-admin/database');
const { getMessaging } = require('firebase-admin/messaging');
const path = require('path');
const fs = require('fs');

// Debug Firebase admin module loading
console.log('[Firebase] Module loaded:', !!adminModule);
console.log('[Firebase] Admin module keys:', adminModule ? Object.keys(adminModule).slice(0, 10) : 'none');
console.log('[Firebase] Has apps:', admin?.apps !== undefined);
console.log('[Firebase] Apps type:', typeof admin?.apps);

// Lazy initialization untuk Firebase Admin SDK
let firebaseAdmin = null;
let rtdbApp = null;
let fcmApp = null;
let initializationAttempted = false;

const parseServiceAccount = (envValue) => {
  if (!envValue) return null;
  try {
    if (typeof envValue === 'object') return envValue;
    let clean = String(envValue).trim();

    // Support Base64 encoding (recommended for Vercel to avoid newline issues)
    if (!clean.startsWith('{')) {
      try {
        const decoded = Buffer.from(clean, 'base64').toString('utf8');
        if (decoded.trim().startsWith('{')) {
          clean = decoded.trim();
        }
      } catch (_) {}
    }

    // Try 1: Parse as-is (handles correctly escaped JSON)
    try { return JSON.parse(clean); } catch (_) {}

    // Try 2: Escape literal newlines → handles Vercel storing actual \n characters
    // in env var (common when pasting raw JSON into Vercel UI)
    try { return JSON.parse(clean.replace(/\n/g, '\\n').replace(/\r/g, '')); } catch (_) {}

    // Try 3: Handle double-escaped newlines (\\n → \n then parse)
    try { return JSON.parse(clean.replace(/\\n/g, '\n')); } catch (_) {}

    throw new Error('Semua metode parsing gagal');
  } catch (err) {
    console.error('❌ Firebase: Gagal parse service account:', err.message);
    return null;
  }
};

const getCredentials = () => {
  let primaryKey = null;
  let rtdbKey = null;

  // 1. Production/Railway/Vercel: Membaca teks JSON / Base64 dari environment variable
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    primaryKey = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    primaryKey = primaryKey || parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);
  }

  // Support dedicated RTDB service account (e.g. xvoca-project) if FCM is separate project
  if (process.env.FIREBASE_RTDB_SERVICE_ACCOUNT) {
    rtdbKey = parseServiceAccount(process.env.FIREBASE_RTDB_SERVICE_ACCOUNT);
  }
  if (process.env.FIREBASE_RTDB_SERVICE_ACCOUNT_BASE64) {
    rtdbKey = rtdbKey || parseServiceAccount(process.env.FIREBASE_RTDB_SERVICE_ACCOUNT_BASE64);
  }

  // 2. Baca file lokal (Development)
  const serviceAccountKeyPath = path.resolve(__dirname, '../../serviceAccountKey.json');
  const legacyKeyPath = path.resolve(__dirname, '../../firebase-service-account.json');

  if (!primaryKey && fs.existsSync(serviceAccountKeyPath)) {
    try {
      primaryKey = require(serviceAccountKeyPath);
    } catch (_) {}
  }
  if (!primaryKey && fs.existsSync(legacyKeyPath)) {
    try {
      primaryKey = require(legacyKeyPath);
    } catch (_) {}
  }

  // RTDB key (khusus jika xvoca-project punya database terpisah)
  if (!rtdbKey && fs.existsSync(legacyKeyPath)) {
    try {
      rtdbKey = require(legacyKeyPath);
    } catch (_) {}
  }
  if (!rtdbKey) {
    rtdbKey = primaryKey;
  }

  return { primaryKey, rtdbKey };
};

const getFirebaseAdmin = () => {
  if (firebaseAdmin) return firebaseAdmin;
  if (initializationAttempted) return firebaseAdmin;
  initializationAttempted = true;

  if (!admin) {
    console.error('⚠️ Firebase Admin SDK not available');
    return null;
  }

  try {
    const { primaryKey, rtdbKey } = getCredentials();

    if (!primaryKey?.private_key && !rtdbKey?.private_key) {
      console.warn('⚠️ Firebase: Tidak ada service account credentials.');
      return null;
    }

    const certCredential = (acc) =>
      admin.credential?.cert
        ? admin.credential.cert(acc)
        : (admin.cert ? admin.cert(acc) : adminModule.cert(acc));

    // 1. Inisialisasi default / FCM app
    if (primaryKey?.private_key) {
      const existing = admin.apps?.find((a) => a.name === '[DEFAULT]');
      fcmApp = existing || admin.initializeApp({
        credential: certCredential(primaryKey),
        projectId: primaryKey.project_id || 'x-voca'
      });
      firebaseAdmin = fcmApp;
      console.log(`✅ Firebase FCM initialized for project: ${primaryKey.project_id || 'x-voca'}`);
    }

    // 2. Inisialisasi Realtime Database app
    if (rtdbKey?.private_key) {
      const rtdbUrl =
        process.env.FIREBASE_DATABASE_URL && !process.env.FIREBASE_DATABASE_URL.includes('xvoca-project.firebaseio.com')
          ? process.env.FIREBASE_DATABASE_URL
          : 'https://xvoca-project-default-rtdb.asia-southeast1.firebasedatabase.app';

      const existingRtdb = admin.apps?.find((a) => a.name === 'xvoca-rtdb');
      rtdbApp = existingRtdb || admin.initializeApp({
        credential: certCredential(rtdbKey),
        databaseURL: rtdbUrl
      }, 'xvoca-rtdb');
      console.log(`✅ Firebase RTDB initialized for URL: ${rtdbUrl}`);
    } else {
      rtdbApp = fcmApp;
    }

    return firebaseAdmin;
  } catch (error) {
    console.error('❌ Firebase Admin initialization error:', error.message);
    return null;
  }
};

/**
 * Get Realtime Database instance safely
 */
const getDb = () => {
  getFirebaseAdmin();
  const targetApp = rtdbApp || fcmApp;
  if (!targetApp) return null;
  try {
    return getDatabase(targetApp);
  } catch (err) {
    console.error('❌ Firebase getDb error:', err.message);
    return null;
  }
};

/**
 * Clear next schedule di Firebase
 * @returns {Promise<boolean>} Success status
 */
const clearNextSchedule = async () => {
  const db = getDb();
  if (!db) {
    return false;
  }

  try {
    const ref = db.ref('/schedules/next');
    await ref.remove();
    console.log('✅ Firebase: Cleared /schedules/next');
    return true;
  } catch (error) {
    console.error('❌ Firebase clearNextSchedule error:', error.message);
    return false;
  }
};

/**
 * Update next schedule di Firebase
 * @param {Object} scheduleData Data jadwal stream
 * @returns {Promise<boolean>} Success status
 */
const updateNextSchedule = async (scheduleData) => {
  if (!scheduleData) {
    return await clearNextSchedule();
  }

  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping schedule update');
    return false;
  }

  try {
    const ref = db.ref('/schedules/next');

    await ref.set({
      id: scheduleData.id,
      title: scheduleData.title,
      game: scheduleData.game_category || null,
      datetime: scheduleData.scheduled_at,
      status: scheduleData.status || 'upcoming',
      countdownEnabled: scheduleData.countdown_enabled !== false,
      updatedAt: new Date().toISOString()
    });

    console.log(`✅ Firebase: Updated /schedules/next (ID: ${scheduleData.id})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase updateNextSchedule error:', error.message);
    return false;
  }
};

/**
 * Update vote count untuk game di Firebase
 * @param {number} gameId Game ID
 * @param {number} voteCount Total vote count
 * @param {number} percentage Persentase vote (0-100)
 * @param {number} totalVotes Total semua vote di periode ini
 * @returns {Promise<boolean>} Success status
 */
const updateVoteCount = async (gameId, voteCount, percentage, totalVotes) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping vote update');
    return false;
  }

  try {
    const gameRef = db.ref(`/votes/games/${gameId}`);
    const totalRef = db.ref('/votes/totalVotes');

    await gameRef.set({
      voteCount: voteCount,
      percentage: percentage,
      updatedAt: new Date().toISOString()
    });

    if (totalVotes !== undefined) {
      await totalRef.set(totalVotes);
    }

    console.log(`✅ Firebase: Updated /votes/games/${gameId} (votes: ${voteCount}, %: ${percentage}, total: ${totalVotes})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase updateVoteCount error:', error.message);
    return false;
  }
};

/**
 * Update broadcasting status di Firebase
 * @param {boolean} isReady Apakah sedang broadcasting/live
 * @returns {Promise<boolean>} Success status
 */
const updateBroadcastingStatus = async (isReady) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping broadcasting status update');
    return false;
  }

  try {
    const ref = db.ref('/broadcasting');

    await ref.set({
      isReady: isReady,
      updatedAt: new Date().toISOString()
    });

    console.log(`✅ Firebase: Updated /broadcasting (isReady: ${isReady})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase updateBroadcastingStatus error:', error.message);
    return false;
  }
};

/**
 * Reset seluruh voting period di Firebase
 * @param {string} periodKey Period key baru (format: YYYY-MM)
 * @returns {Promise<boolean>} Success status
 */
const resetVotingPeriod = async (periodKey) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping voting period reset');
    return false;
  }

  try {
    const ref = db.ref('/votes');

    await ref.set({
      period: periodKey,
      games: {},
      totalVotes: 0,
      resetAt: new Date().toISOString()
    });

    console.log(`✅ Firebase: Reset /votes (new period: ${periodKey})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase resetVotingPeriod error:', error.message);
    return false;
  }
};

/**
 * Bulk update semua games vote di Firebase
 * @param {Array} games Array of game objects
 * @param {string} periodKey Period key saat ini
 * @returns {Promise<boolean>} Success status
 */
const updateAllGamesVotes = async (games, periodKey) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping bulk vote update');
    return false;
  }

  try {
    const totalVotes = games.reduce((sum, g) => sum + (g.vote_count || 0), 0);

    const gamesData = {};
    games.forEach((game) => {
      const percentage = totalVotes > 0
        ? Math.round((game.vote_count / totalVotes) * 1000) / 10
        : 0;

      gamesData[game.id] = {
        title: game.title,
        voteCount: game.vote_count,
        percentage: percentage,
        status: game.status
      };
    });

    await db.ref('/votes').set({
      period: periodKey,
      games: gamesData,
      totalVotes: totalVotes,
      updatedAt: new Date().toISOString()
    });

    console.log(`✅ Firebase: Updated all games votes (${games.length} games, ${totalVotes} total votes)`);
    return true;
  } catch (error) {
    console.error('❌ Firebase updateAllGamesVotes error:', error.message);
    return false;
  }
};

/**
 * Broadcast update event for content guides di Firebase
 * Dipanggil saat ada create, update, atau delete konten
 * @returns {Promise<boolean>} Success status
 */
const triggerContentUpdate = async () => {
  const db = getDb();
  if (!db) {
    return false;
  }

  try {
    const timestamp = new Date().toISOString();
    await db.ref('/content_updates').set({
      lastUpdated: timestamp
    });
    console.log(`✅ Firebase: Broadcasted /content_updates (lastUpdated: ${timestamp})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase triggerContentUpdate error:', error.message);
    return false;
  }
};

/**
 * Push real-time notification to Firebase
 * @param {Object} options
 * @param {string} options.userId - Target user ID (default: 'default')
 * @param {string} options.type - Notification type key
 * @param {string} options.title - Notification title
 * @param {string} options.message - Notification message
 * @param {string} options.link - Internal navigation link in admin
 * @returns {Promise<boolean>}
 */
const pushNotification = async ({ userId = 'default', type = 'SYSTEM_UPDATE', title, message, link = null }) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ Firebase not available, skipping pushNotification');
    return false;
  }

  try {
    const notifRef = db.ref(`notifications/${userId}`).push();
    await notifRef.set({
      type,
      title,
      message,
      link,
      read: false,
      createdAt: Date.now()
    });
    console.log(`✅ Firebase: Pushed notification [${type}] to notifications/${userId} (ID: ${notifRef.key})`);
    return true;
  } catch (error) {
    console.error('❌ Firebase pushNotification error:', error.message);
    return false;
  }
};

/**
 * Daftar topik FCM yang valid pada ekosistem X-VOCA.
 */
const VALID_FCM_TOPICS = new Set(['stream_alerts', 'creator_alerts']);

/**
 * Normalisasi nama topik FCM agar selalu valid ('stream_alerts' atau 'creator_alerts').
 */
const normalizeFcmTopic = (topic) => (
  VALID_FCM_TOPICS.has(topic) ? topic : 'stream_alerts'
);

/**
 * Membuat tag deterministik agar browser/OS melakukan deduplikasi untuk event yang sama.
 */
const buildNotificationTag = (topic, data = {}) => {
  if (data.tag) return String(data.tag);
  const entityId = data.gameId || data.collabId || data.scheduleId || data.todoId || '';
  const typePart = String(data.type || topic || 'xvoca_alert').toLowerCase();
  if (entityId) {
    return `xvoca_${typePart}_${entityId}`;
  }
  const minuteBucket = Math.floor(Date.now() / 60000);
  return `xvoca_${typePart}_${minuteBucket}`;
};

/**
 * Menyusun payload pesan FCM seragam untuk pengiriman via token RTDB maupun topik FCM.
 */
const buildFcmMessagePayload = ({ topic, title, body, data = {} }) => {
  const normalizedTopic = normalizeFcmTopic(topic);
  const baseData = Object.fromEntries(
    Object.entries(data || {}).map(([k, v]) => [String(k), String(v ?? '')])
  );
  const eventTag = buildNotificationTag(normalizedTopic, baseData);
  const stringData = {
    ...baseData,
    topic: normalizedTopic,
    tag: eventTag,
  };

  return {
    notification: { title, body },
    data: stringData,
    webpush: {
      headers: { Urgency: 'high' },
      notification: {
        title,
        body,
        icon: '/images/logo_xion.png',
        badge: '/images/logo_xion.png',
        tag: eventTag,
        renotify: false,
      },
      fcmOptions: { link: stringData.url || '/' },
    },
    android: {
      priority: 'high',
      notification: {
        channelId: 'xvoca_high_importance_channel',
        priority: 'max',
        sound: 'default',
        defaultSound: true,
        visibility: 'public',
        tag: eventTag,
      },
    },
  };
};

/**
 * Simpan FCM token ke Firebase RTDB beserta topik langganannya.
 * @param {string} token - FCM registration token
 * @param {string} topic - Topik langganan ('stream_alerts' | 'creator_alerts')
 * @returns {Promise<boolean>}
 */
const saveFcmToken = async (token, topic = 'stream_alerts') => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ RTDB tidak tersedia, token tidak disimpan');
    return false;
  }
  try {
    const normalizedTopic = normalizeFcmTopic(topic);
    // Buat key aman dari 40 karakter pertama base64 token (hindari karakter invalid RTDB)
    const tokenKey = Buffer.from(token).toString('base64').slice(0, 40).replace(/[.#$[\]/]/g, '_');
    await db.ref(`/fcm_tokens/${tokenKey}`).set({
      token,
      topic: normalizedTopic,
      savedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    console.log(`✅ FCM: Token disimpan ke RTDB (/fcm_tokens/${tokenKey}) [topic=${normalizedTopic}]`);
    return true;
  } catch (err) {
    console.error('❌ saveFcmToken error:', err.message);
    return false;
  }
};

/**
 * Kirim push notification hanya ke token di RTDB yang berlangganan topik target.
 * Token lama tanpa properti `topic` dianggap default 'stream_alerts' (viewer).
 * @param {{ title: string, body: string, data?: Record<string, string>, topic?: string }} payload
 * @returns {Promise<boolean>}
 */
const sendToAllTokens = async ({ title, body, data = {}, topic = 'stream_alerts' }) => {
  const db = getDb();
  const app = getFirebaseAdmin();
  if (!db || !app) {
    console.warn('⚠️ Firebase tidak tersedia, skip sendToAllTokens');
    return false;
  }

  try {
    const normalizedTopic = normalizeFcmTopic(topic);
    const snapshot = await db.ref('/fcm_tokens').once('value');
    const tokensObj = snapshot.val();

    if (!tokensObj) {
      console.log('ℹ️ FCM: Tidak ada subscriber tersimpan di RTDB');
      return true;
    }

    // Filter hanya token yang cocok dengan topik target (legacy token tanpa topic => stream_alerts)
    const matchingEntries = Object.entries(tokensObj).filter(([, v]) => {
      if (!v || !v.token) return false;
      const entryTopic = v.topic || 'stream_alerts';
      return entryTopic === normalizedTopic;
    });

    if (matchingEntries.length === 0) {
      console.log(`ℹ️ FCM: Tidak ada token RTDB untuk topik "${normalizedTopic}"`);
      return true;
    }

    console.log(`📤 FCM: Mengirim notifikasi [${normalizedTopic}] ke ${matchingEntries.length} device...`);

    const messaging = typeof app.messaging === 'function' ? app.messaging() : getMessaging(app);
    const basePayload = buildFcmMessagePayload({ topic: normalizedTopic, title, body, data });

    // FCM limit: max 500 token per request → batch jika lebih
    const BATCH_SIZE = 500;
    let totalSuccess = 0;
    let totalFail = 0;
    const invalidKeys = [];

    for (let i = 0; i < matchingEntries.length; i += BATCH_SIZE) {
      const batchEntries = matchingEntries.slice(i, i + BATCH_SIZE);
      const batchTokens = batchEntries.map(([, v]) => v.token);
      const batchKeys = batchEntries.map(([k]) => k);

      const message = {
        tokens: batchTokens,
        ...basePayload,
      };

      const response = await messaging.sendEachForMulticast(message);
      totalSuccess += response.successCount;
      totalFail += response.failureCount;

      // Tandai token expired/tidak valid untuk dibersihkan
      if (response.failureCount > 0) {
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const errCode = resp.error?.code || '';
            console.warn(`⚠️ FCM token gagal [${errCode}]`);
            if ([
              'messaging/registration-token-not-registered',
              'messaging/invalid-registration-token',
            ].includes(errCode)) {
              invalidKeys.push(batchKeys[idx]);
            }
          }
        });
      }
    }

    console.log(`✅ FCM [${normalizedTopic}]: Terkirim ke ${totalSuccess}/${matchingEntries.length} device (gagal: ${totalFail})`);

    // Bersihkan token tidak valid dari RTDB secara async
    if (invalidKeys.length > 0) {
      Promise.all(invalidKeys.map((k) => db.ref(`/fcm_tokens/${k}`).remove())).then(() => {
        console.log(`🧹 FCM: ${invalidKeys.length} token tidak valid dibersihkan`);
      }).catch(() => {});
    }

    return totalSuccess > 0 || matchingEntries.length === 0;
  } catch (err) {
    console.error('❌ sendToAllTokens error:', err.message);
    return false;
  }
};

/**
 * Hapus FCM token dari Firebase RTDB
 * @param {string} token - FCM registration token
 * @returns {Promise<boolean>}
 */
const removeFcmToken = async (token) => {
  const db = getDb();
  if (!db) {
    console.warn('⚠️ RTDB tidak tersedia, skip removeFcmToken');
    return false;
  }
  try {
    const tokenKey = Buffer.from(token).toString('base64').slice(0, 40).replace(/[.#$[\]/]/g, '_');
    await db.ref(`/fcm_tokens/${tokenKey}`).remove();

    // Safeguard: hapus jika ada entri lain dengan token persis sama
    const snapshot = await db.ref('/fcm_tokens').once('value');
    const tokensObj = snapshot.val();
    if (tokensObj) {
      const matchingKeys = Object.entries(tokensObj)
        .filter(([, v]) => v && v.token === token)
        .map(([k]) => k);
      if (matchingKeys.length > 0) {
        await Promise.all(matchingKeys.map((k) => db.ref(`/fcm_tokens/${k}`).remove()));
      }
    }

    console.log(`✅ FCM: Token dihapus dari RTDB (/fcm_tokens/${tokenKey})`);
    return true;
  } catch (err) {
    console.error('❌ removeFcmToken error:', err.message);
    return false;
  }
};

/**
 * Unsubscribe token: hapus dari RTDB + best-effort unsubscribeFromTopic
 * @param {string} token - FCM registration token
 * @param {string} topic - Target topic
 */
const unsubscribeTokenFromTopic = async (token, topic = 'stream_alerts') => {
  const removed = await removeFcmToken(token);

  try {
    const app = getFirebaseAdmin();
    if (app) {
      const messaging = typeof app.messaging === 'function' ? app.messaging() : getMessaging(app);
      await messaging.unsubscribeFromTopic(token, topic);
    }
  } catch (error) {
    // Non-fatal jika tidak punya IAM topic permission
    console.warn(`⚠️ FCM unsubscribeFromTopic warning:`, error.message);
  }

  return { success: true, removed };
};

/**
 * Subscribe token: simpan ke RTDB sesuai topik target ('stream_alerts' | 'creator_alerts').
 * @param {string} token - FCM registration token
 * @param {string} topic - Topik target
 */
const subscribeTokenToTopic = async (token, topic = 'stream_alerts') => {
  const normalizedTopic = normalizeFcmTopic(topic);
  const saved = await saveFcmToken(token, normalizedTopic);
  if (saved) {
    console.log(`✅ FCM: Token berhasil disimpan ke RTDB (topic "${normalizedTopic}" via RTDB storage)`);
    return { success: true, response: { successCount: 1, failureCount: 0, errors: [] } };
  }

  // Fallback: coba topic subscription langsung (jika RTDB tidak tersedia)
  try {
    const app = getFirebaseAdmin();
    if (!app) return { success: false, message: 'Firebase Admin SDK belum dikonfigurasi.' };
    const messaging = typeof app.messaging === 'function' ? app.messaging() : getMessaging(app);
    const response = await messaging.subscribeToTopic(token, normalizedTopic);
    return { success: response.successCount > 0, response };
  } catch (error) {
    console.error(`❌ FCM subscribeTokenToTopic fallback error:`, error.message);
    return { success: false, message: 'Gagal menyimpan token notifikasi.' };
  }
};

/**
 * Kirim push notification hanya ke subscriber topik target (RTDB token terfilter + FCM topic SDK).
 * @param {string} topic - Target topic ('stream_alerts' | 'creator_alerts')
 * @param {{ title: string, body: string, data?: Record<string, string> }} payload
 */
const sendTopicNotification = async (topic, { title, body, data = {} }) => {
  const normalizedTopic = normalizeFcmTopic(topic);
  const basePayload = buildFcmMessagePayload({ topic: normalizedTopic, title, body, data });
  const stringData = basePayload.data;

  // PRIMARY (Web Push / RTDB token): Hanya kirim ke token yang topiknya sesuai
  const sentToTokens = await sendToAllTokens({
    title,
    body,
    data: stringData,
    topic: normalizedTopic,
  });

  // TOPIC BROADCAST (Mobile App Flutter SDK / topic subscribers):
  // Tetap gunakan tag deterministik yang sama agar browser tidak menampilkan duplikat jika terdaftar ganda.
  try {
    const app = getFirebaseAdmin();
    if (app) {
      const messaging = typeof app.messaging === 'function' ? app.messaging() : getMessaging(app);
      await messaging.send({
        topic: normalizedTopic,
        ...basePayload,
      });
      console.log(`✅ FCM: Juga terkirim ke topic "${normalizedTopic}"`);
    }
  } catch (topicErr) {
    // Topic send gagal tidak masalah selama token-based send berhasil
    console.warn(`⚠️ FCM: Topic send gagal (tidak kritis): ${topicErr.message}`);
  }

  // Tulis ke RTDB notification bell (in-app notification) khusus creator/host alerts
  // (Kecualikan alert khusus penonton seperti 'stream_alerts' / 'BROADCASTING_START' agar host tidak menerima notifikasi LIVE miliknya sendiri)
  const isViewerOnlyAlert =
    normalizedTopic === 'stream_alerts' ||
    String(stringData.type || '').toUpperCase() === 'BROADCASTING_START';

  if (!isViewerOnlyAlert) {
    try {
      await pushNotification({
        userId: 'default',
        type: stringData.type || 'SYSTEM_UPDATE',
        title,
        message: body,
        link: stringData.url || null,
      });
    } catch (pushErr) {
      console.warn('RTDB pushNotification warning:', pushErr.message);
    }
  }

  return sentToTokens;
};

/**
 * Get all notifications from Firebase RTDB (with sorting by newest)
 */
const getNotificationsFromDb = async (userId = 'default', limit = 50) => {
  const db = getDb();
  if (!db) return [];
  try {
    const snapshot = await db.ref(`notifications/${userId}`).limitToLast(limit).once('value');
    const val = snapshot.val();
    if (!val) return [];
    return Object.entries(val).map(([id, notif]) => ({
      id,
      ...notif,
      createdAt: notif.createdAt || Date.now()
    })).sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    console.error('getNotificationsFromDb error:', err.message);
    return [];
  }
};

/**
 * Mark a single notification as read
 */
const markNotificationRead = async (notificationId, userId = 'default') => {
  const db = getDb();
  if (!db) return false;
  try {
    await db.ref(`notifications/${userId}/${notificationId}`).update({
      read: true,
      readAt: Date.now()
    });
    return true;
  } catch (err) {
    console.error('markNotificationRead error:', err.message);
    return false;
  }
};

/**
 * Mark all notifications as read
 */
const markAllNotificationsRead = async (userId = 'default') => {
  const db = getDb();
  if (!db) return false;
  try {
    const snapshot = await db.ref(`notifications/${userId}`).once('value');
    const val = snapshot.val();
    if (!val) return true;
    const updates = {};
    Object.keys(val).forEach((k) => {
      updates[`notifications/${userId}/${k}/read`] = true;
      updates[`notifications/${userId}/${k}/readAt`] = Date.now();
    });
    await db.ref().update(updates);
    return true;
  } catch (err) {
    console.error('markAllNotificationsRead error:', err.message);
    return false;
  }
};

/**
 * Delete a single notification
 */
const deleteNotificationById = async (notificationId, userId = 'default') => {
  const db = getDb();
  if (!db) return false;
  try {
    await db.ref(`notifications/${userId}/${notificationId}`).remove();
    return true;
  } catch (err) {
    console.error('deleteNotificationById error:', err.message);
    return false;
  }
};

/**
 * Clear all notifications
 */
const clearAllNotifications = async (userId = 'default') => {
  const db = getDb();
  if (!db) return false;
  try {
    await db.ref(`notifications/${userId}`).remove();
    return true;
  } catch (err) {
    console.error('clearAllNotifications error:', err.message);
    return false;
  }
};

module.exports = {
  updateNextSchedule,
  clearNextSchedule,
  updateVoteCount,
  updateBroadcastingStatus,
  resetVotingPeriod,
  updateAllGamesVotes,
  triggerContentUpdate,
  pushNotification,
  subscribeTokenToTopic,
  unsubscribeTokenFromTopic,
  sendTopicNotification,
  saveFcmToken,
  removeFcmToken,
  sendToAllTokens,
  getNotificationsFromDb,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotificationById,
  clearAllNotifications,
  getFirebaseAdmin,
  getDb
};
