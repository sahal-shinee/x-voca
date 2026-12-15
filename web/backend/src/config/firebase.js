/**
 * ============================================================================
 * Firebase Configuration Bridge - src/config/firebase.js
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Menjembatani (re-export) seluruh fungsi Firebase dari `src/utils/firebase.helper.js`.
 * 2. Menjaga backward compatibility untuk controller atau modul yang mengimpor dari folder config.
 * 3. Menyediakan antarmuka untuk Realtime Database (RTDB) dan Push Notification (FCM).
 * ============================================================================
 */

const firebaseHelper = require('../utils/firebase.helper');

module.exports = {
  // Instance Firebase Admin SDK
  getAdmin: firebaseHelper.getFirebaseAdmin,

  // Operasi Jadwal Stream (Sync ke Firebase RTDB)
  updateNextSchedule: firebaseHelper.updateNextSchedule,

  // Operasi Voting Game (Sync suara & periode ke Firebase RTDB)
  updateVoteCount: firebaseHelper.updateVoteCount,
  updateVotingPeriod: firebaseHelper.updateVotingPeriod,
  resetVotingPeriod: firebaseHelper.resetVotingPeriod,
  updateAllGamesVotes: firebaseHelper.updateAllGamesVotes,

  // Operasi Status Siaran Langsung (Broadcasting status)
  updateBroadcasting: firebaseHelper.updateBroadcastingStatus,

  // Operasi Push Notification Firebase Cloud Messaging (FCM)
  subscribeTokenToTopic: firebaseHelper.subscribeTokenToTopic,
  sendTopicNotification: firebaseHelper.sendTopicNotification
};
