import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../models/user_model.dart';

/// Exception khusus saat login biometrik gagal karena kata sandi akun berubah/tidak valid (401).
class InvalidBiometricCredentialsException implements Exception {
  final String message;
  const InvalidBiometricCredentialsException(this.message);

  @override
  String toString() => message;
}

/// Service untuk mengelola autentikasi pengguna dan profil akun.
///
/// Bertanggung jawab atas:
/// - Login akun dan penyimpanan token/sesi pengguna ke local secure storage.
/// - Pembaruan token sesi diam-diam (`/auth/refresh`) dan cache profil lokal.
/// - Logout dan pembersihan data sesi aktif (tanpa menghapus pengaturan biometrik perangkat).
/// - Pengecekan sesi aktif (`/auth/me`) dengan ketahanan terhadap cold-start/offline.
/// - Pembaruan profil vtuber (nama, rig model, versi rig).
class AuthService {
  static const String _tokenKey = 'xvoca_token';
  static const String _userIdKey = 'xvoca_user_id';
  static const String _keepSessionKey = 'keep_session';
  static const String _userCacheKey = 'xvoca_user_cache';
  static const int _refreshThresholdSec = 7 * 24 * 60 * 60;

  final Dio _dio;
  final FlutterSecureStorage _storage;

  AuthService(this._dio, this._storage);

  /// Melakukan login ke server dengan email dan password.
  ///
  /// - Jika [keepSession] bernilai true, server menerbitkan token berdurasi panjang (30 hari)
  ///   dan sesi login akan dipertahankan di perangkat.
  /// - Menyimpan `xvoca_token`, `xvoca_user_id`, dan cache profil ke FlutterSecureStorage.
  Future<UserModel> login(
    String email,
    String password, {
    bool keepSession = true,
  }) async {
    try {
      // Kirim kredensial login ke endpoint /auth/login
      final response = await _dio.post(
        '/auth/login',
        data: {
          'email': email,
          'password': password,
          'keep_session': keepSession,
          'remember_me': keepSession,
        },
      );

      if (response.data['success'] == true) {
        final token = response.data['data']['token'] as String;
        final userData = Map<String, dynamic>.from(
          response.data['data']['user'] as Map,
        );
        final userId = userData['id']?.toString() ?? '1';

        // Simpan token otentikasi, ID pengguna, preferensi sesi, dan cache user secara aman
        await _storage.write(key: _tokenKey, value: token);
        await _storage.write(key: _userIdKey, value: userId);
        await _storage.write(
          key: _keepSessionKey,
          value: keepSession ? 'true' : 'false',
        );
        await _saveCachedUser(userData);

        return UserModel.fromJson(userData);
      } else {
        throw Exception(response.data['message'] ?? 'Login gagal');
      }
    } on DioException catch (e) {
      // Penanganan khusus jika koneksi ke backend terputus atau timeout
      if (e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.response == null) {
        throw Exception(
          'Gagal terhubung ke server backend X-VOCA. Periksa jaringan Anda.',
        );
      }

      // Ambil pesan error dari response backend jika ada
      final msg = e.response?.data?['message'] ??
          'Login gagal. Periksa kembali email dan password Anda.';
      if (e.response?.statusCode == 401) {
        throw InvalidBiometricCredentialsException(msg.toString());
      }
      throw Exception(msg);
    }
  }

  /// Memverifikasi kata sandi saat mengaktifkan Login Cepat Biometrik dari Settings.
  Future<void> verifyCredentialsForBiometric({
    required String email,
    required String password,
  }) async {
    await login(email, password, keepSession: true);
  }

  /// Menghapus kredensial sesi aktif dari local storage untuk proses logout.
  /// Preferensi dan kredensial biometrik (`bio_*`) tetap dipertahankan kecuali dinonaktifkan user.
  Future<void> logout() async {
    await _storage.delete(key: _tokenKey);
    await _storage.delete(key: _userIdKey);
    await _storage.delete(key: _keepSessionKey);
    await _storage.delete(key: _userCacheKey);
  }

  /// Memvalidasi sesi yang sedang aktif dan mengambil data profil pengguna (`/auth/me`).
  ///
  /// - Menghormati pilihan `keep_session == false` saat aplikasi dibuka ulang (cold start).
  /// - Melakukan sliding refresh otomatis jika sisa umur token < 7 hari.
  /// - Jika terjadi timeout/offline (bukan 401/403), menggunakan cache lokal agar user
  ///   tidak tertendang keluar hanya karena cold start server atau sinyal lemah.
  Future<UserModel?> getMe({bool respectKeepSession = true}) async {
    final token = await _storage.read(key: _tokenKey);
    if (token == null || token.isEmpty) return null;

    final keepSession = await _storage.read(key: _keepSessionKey);
    if (respectKeepSession && keepSession == 'false') {
      await logout();
      return null;
    }

    // Cek masa berlaku JWT secara lokal terlebih dahulu
    final exp = _extractJwtExp(token);
    final nowSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;
    if (exp != null && nowSec >= exp) {
      await logout();
      return null;
    }

    try {
      final response = await _dio.get('/auth/me');
      if (response.data['success'] == true && response.data['data'] != null) {
        final userData = Map<String, dynamic>.from(response.data['data'] as Map);
        await _saveCachedUser(userData);

        // Perpanjang token otomatis bila kurang dari 7 hari menuju expired
        if (exp != null &&
            (exp - nowSec) < _refreshThresholdSec &&
            keepSession != 'false') {
          await _tryRefreshSession();
        }

        return UserModel.fromJson(userData);
      }
      return null;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 401 || status == 403) {
        await logout();
        return null;
      }

      // Fallback ke cache lokal bila backend timeout / jaringan tidak stabil
      debugPrint('[AUTH] /auth/me network issue ($status), falling back to cache');
      return _readCachedUser();
    } catch (e) {
      debugPrint('[AUTH] getMe unexpected error: $e');
      return _readCachedUser();
    }
  }

  Future<void> _tryRefreshSession() async {
    try {
      final response = await _dio.post(
        '/auth/refresh',
        data: {'remember_me': true},
      );
      if (response.data['success'] == true && response.data['data']?['token'] != null) {
        final newToken = response.data['data']['token'] as String;
        await _storage.write(key: _tokenKey, value: newToken);
        if (response.data['data']['user'] != null) {
          final userData = Map<String, dynamic>.from(
            response.data['data']['user'] as Map,
          );
          await _saveCachedUser(userData);
        }
      }
    } catch (e) {
      debugPrint('[AUTH] Silent refresh skipped: $e');
    }
  }

  /// Memperbarui informasi profil pengguna seperti nama dan informasi rig VTuber.
  Future<UserModel> updateProfile({
    required String name,
    required String rigName,
    String? rigVersion,
  }) async {
    try {
      final response = await _dio.patch(
        '/auth/profile',
        data: {
          'name': name,
          'rig_name': rigName,
          if (rigVersion != null && rigVersion.isNotEmpty) 'rig_version': rigVersion,
        },
      );

      if (response.data['success'] == true && response.data['data'] != null) {
        final userData = Map<String, dynamic>.from(response.data['data'] as Map);
        await _saveCachedUser(userData);
        return UserModel.fromJson(userData);
      }
      throw Exception(
        response.data['message'] ?? 'Gagal memperbarui profil.',
      );
    } on DioException catch (e) {
      if (e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.response == null) {
        throw Exception(
          'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
        );
      }
      final msg =
          e.response?.data?['message'] ?? 'Gagal memperbarui profil ke server.';
      throw Exception(msg);
    }
  }

  /// Mengembalikan profil tersimpan jika token lokal masih ada & belum kedaluwarsa.
  Future<UserModel?> getCachedUserIfActiveSession() async {
    final token = await _storage.read(key: _tokenKey);
    if (token == null || token.isEmpty) return null;
    final keepSession = await _storage.read(key: _keepSessionKey);
    if (keepSession == 'false') return null;

    final exp = _extractJwtExp(token);
    final nowSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;
    if (exp != null && nowSec >= exp) return null;

    return _readCachedUser();
  }

  Future<void> _saveCachedUser(Map<String, dynamic> userData) async {
    try {
      await _storage.write(key: _userCacheKey, value: jsonEncode(userData));
    } catch (e) {
      debugPrint('[AUTH] Failed to save user cache: $e');
    }
  }

  Future<UserModel?> _readCachedUser() async {
    try {
      final raw = await _storage.read(key: _userCacheKey);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return UserModel.fromJson(decoded);
      }
      return null;
    } catch (e) {
      debugPrint('[AUTH] Failed to read user cache: $e');
      return null;
    }
  }

  int? _extractJwtExp(String token) {
    try {
      final parts = token.split('.');
      if (parts.length < 2) return null;
      final normalized = base64Url.normalize(parts[1]);
      final payloadJson = utf8.decode(base64Url.decode(normalized));
      final payload = jsonDecode(payloadJson);
      if (payload is Map<String, dynamic> && payload['exp'] is num) {
        return (payload['exp'] as num).toInt();
      }
      return null;
    } catch (_) {
      return null;
    }
  }
}
