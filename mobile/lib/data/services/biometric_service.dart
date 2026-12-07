import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

/// Hasil proses autentikasi biometrik lokal (Fingerprint / Face ID / Kunci Perangkat).
class BiometricAuthResult {
  final bool success;
  final bool canceled;
  final String? errorMessage;

  const BiometricAuthResult({
    required this.success,
    this.canceled = false,
    this.errorMessage,
  });
}

/// Kredensial terenkripsi yang disimpan untuk fitur Login Cepat Biometrik.
class SavedBiometricCredentials {
  final String email;
  final String password;

  const SavedBiometricCredentials({
    required this.email,
    required this.password,
  });
}

/// Service terpusat untuk mengelola autentikasi biometrik (`local_auth`)
/// serta penyimpanan preferensi & kredensial terenkripsi (`FlutterSecureStorage`).
class BiometricService {
  static const String _keyQuickLoginEnabled = 'bio_quick_login_enabled';
  static const String _keyAppLockEnabled = 'bio_app_lock_enabled';
  static const String _keySavedEmail = 'bio_saved_email';
  static const String _keySavedPassword = 'bio_saved_password';
  static const String _keyPromptDismissed = 'bio_prompt_dismissed';

  final FlutterSecureStorage _storage;
  final LocalAuthentication _localAuth;

  BiometricService(this._storage, {LocalAuthentication? localAuth})
      : _localAuth = localAuth ?? LocalAuthentication();

  /// Mengecek apakah perangkat mendukung biometrik atau kredensial keamanan OS.
  Future<bool> isDeviceSupported() async {
    try {
      final canCheck = await _localAuth.canCheckBiometrics;
      final supported = await _localAuth.isDeviceSupported();
      return canCheck || supported;
    } catch (e) {
      debugPrint('[BIOMETRIC] isDeviceSupported error: $e');
      return false;
    }
  }

  /// Mengecek apakah perangkat memiliki biometrik yang sudah terdaftar (enrolled).
  Future<List<BiometricType>> getAvailableBiometrics() async {
    try {
      return await _localAuth.getAvailableBiometrics();
    } catch (e) {
      debugPrint('[BIOMETRIC] getAvailableBiometrics error: $e');
      return const <BiometricType>[];
    }
  }

  /// Mengembalikan label ramah pengguna berdasarkan jenis biometrik yang tersedia.
  Future<String> getBiometricLabel() async {
    final types = await getAvailableBiometrics();
    final hasFace = types.contains(BiometricType.face);
    final hasFingerprint = types.contains(BiometricType.fingerprint);

    if (hasFace && !hasFingerprint) return 'Face ID';
    if (hasFingerprint && !hasFace) return 'Fingerprint';
    return 'Fingerprint / Face ID';
  }

  /// Menjalankan dialog autentikasi biometrik bawaan OS.
  /// Secara default `biometricOnly: false` agar mendukung fallback PIN/Pola perangkat.
  Future<BiometricAuthResult> authenticate({
    required String reason,
    bool biometricOnly = false,
  }) async {
    try {
      final supported = await isDeviceSupported();
      if (!supported) {
        return const BiometricAuthResult(
          success: false,
          errorMessage: 'Perangkat ini tidak mendukung biometrik atau belum mengatur kunci layar.',
        );
      }

      final authenticated = await _localAuth.authenticate(
        localizedReason: reason,
        biometricOnly: biometricOnly,
        persistAcrossBackgrounding: true,
      );

      if (authenticated) {
        return const BiometricAuthResult(success: true);
      }

      return const BiometricAuthResult(
        success: false,
        errorMessage: 'Verifikasi biometrik gagal. Silakan coba lagi.',
      );
    } on LocalAuthException catch (e) {
      final isCanceled = e.code == LocalAuthExceptionCode.userCanceled ||
          e.code == LocalAuthExceptionCode.systemCanceled;
      return BiometricAuthResult(
        success: false,
        canceled: isCanceled,
        errorMessage: _mapExceptionMessage(e),
      );
    } catch (e) {
      debugPrint('[BIOMETRIC] authenticate error: $e');
      return const BiometricAuthResult(
        success: false,
        errorMessage: 'Autentikasi biometrik tidak tersedia pada perangkat ini.',
      );
    }
  }

  String _mapExceptionMessage(LocalAuthException e) {
    switch (e.code) {
      case LocalAuthExceptionCode.userCanceled:
      case LocalAuthExceptionCode.systemCanceled:
        return 'Verifikasi biometrik dibatalkan.';
      case LocalAuthExceptionCode.noBiometricsEnrolled:
        return 'Belum ada sidik jari atau Face ID yang terdaftar di pengaturan HP.';
      case LocalAuthExceptionCode.noCredentialsSet:
        return 'Kunci layar HP (PIN/Pola/Biometrik) belum diaktifkan.';
      case LocalAuthExceptionCode.noBiometricHardware:
      case LocalAuthExceptionCode.biometricHardwareTemporarilyUnavailable:
        return 'Sensor biometrik tidak tersedia saat ini.';
      case LocalAuthExceptionCode.temporaryLockout:
        return 'Terlalu banyak percobaan gagal. Coba lagi beberapa saat.';
      case LocalAuthExceptionCode.biometricLockout:
        return 'Sensor biometrik terkunci sementara. Gunakan PIN/Pola perangkat atau login manual.';
      case LocalAuthExceptionCode.authInProgress:
        return 'Proses verifikasi biometrik sedang berlangsung.';
      default:
        return e.description ?? 'Gagal memverifikasi identitas biometrik.';
    }
  }

  Future<bool> isQuickLoginEnabled() async {
    final val = await _storage.read(key: _keyQuickLoginEnabled);
    return val == 'true';
  }

  Future<bool> isAppLockEnabled() async {
    final val = await _storage.read(key: _keyAppLockEnabled);
    return val == 'true';
  }

  Future<bool> isEnrollmentPromptDismissed() async {
    final val = await _storage.read(key: _keyPromptDismissed);
    return val == 'true';
  }

  Future<void> markEnrollmentPromptDismissed() async {
    await _storage.write(key: _keyPromptDismissed, value: 'true');
  }

  Future<void> setAppLockEnabled(bool enabled) async {
    await _storage.write(key: _keyAppLockEnabled, value: enabled ? 'true' : 'false');
  }

  Future<void> saveQuickLoginCredentials({
    required String email,
    required String password,
  }) async {
    await _storage.write(key: _keySavedEmail, value: email.trim());
    await _storage.write(key: _keySavedPassword, value: password);
    await _storage.write(key: _keyQuickLoginEnabled, value: 'true');
    await _storage.write(key: _keyPromptDismissed, value: 'true');
  }

  Future<SavedBiometricCredentials?> getSavedCredentials() async {
    final enabled = await isQuickLoginEnabled();
    if (!enabled) return null;

    final email = await _storage.read(key: _keySavedEmail);
    final password = await _storage.read(key: _keySavedPassword);

    if (email == null || email.isEmpty || password == null || password.isEmpty) {
      return null;
    }

    return SavedBiometricCredentials(email: email, password: password);
  }

  Future<String?> getSavedEmail() async {
    return _storage.read(key: _keySavedEmail);
  }

  Future<bool> hasSavedCredentials() async {
    final email = await _storage.read(key: _keySavedEmail);
    final password = await _storage.read(key: _keySavedPassword);
    return email != null && email.isNotEmpty && password != null && password.isNotEmpty;
  }

  /// Menonaktifkan Login Cepat Biometrik dan menghapus kredensial tersimpan.
  Future<void> clearQuickLoginCredentials() async {
    await _storage.write(key: _keyQuickLoginEnabled, value: 'false');
    await _storage.delete(key: _keySavedEmail);
    await _storage.delete(key: _keySavedPassword);
  }
}
