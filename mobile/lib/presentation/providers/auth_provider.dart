import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../data/models/user_model.dart';
import '../../data/services/api_service.dart';
import '../../data/services/auth_service.dart';
import '../../data/services/biometric_service.dart';
import '../../data/services/notification_service.dart';

/// Exception khusus saat verifikasi biometrik gagal atau dibatalkan oleh pengguna.
class BiometricAuthAttemptException implements Exception {
  final String message;
  final bool canceled;

  const BiometricAuthAttemptException(this.message, {this.canceled = false});

  @override
  String toString() => message;
}

/// Provider instance [FlutterSecureStorage] untuk menyimpan data sensitif secara terenkripsi.
final secureStorageProvider = Provider<FlutterSecureStorage>((ref) {
  return const FlutterSecureStorage();
});

/// Provider instance [Dio] yang telah dikonfigurasi melalui [ApiService].
final dioProvider = Provider<Dio>((ref) {
  final storage = ref.watch(secureStorageProvider);
  return ApiService(Dio(), storage).client;
});

/// Provider instance [AuthService] untuk mengelola API request autentikasi.
final authServiceProvider = Provider<AuthService>((ref) {
  final dio = ref.watch(dioProvider);
  final storage = ref.watch(secureStorageProvider);
  return AuthService(dio, storage);
});

/// Provider instance [BiometricService] untuk autentikasi Fingerprint / Face ID.
final biometricServiceProvider = Provider<BiometricService>((ref) {
  final storage = ref.watch(secureStorageProvider);
  return BiometricService(storage);
});

/// State global konfigurasi dan status kunci biometrik aplikasi.
class BiometricState {
  final bool isLoading;
  final bool isDeviceSupported;
  final bool quickLoginEnabled;
  final bool appLockEnabled;
  final bool hasSavedCredentials;
  final String? savedEmail;
  final String biometricLabel;
  final bool isAppLocked;
  final bool shouldOfferEnrollment;

  const BiometricState({
    this.isLoading = true,
    this.isDeviceSupported = false,
    this.quickLoginEnabled = false,
    this.appLockEnabled = false,
    this.hasSavedCredentials = false,
    this.savedEmail,
    this.biometricLabel = 'Fingerprint / Face ID',
    this.isAppLocked = false,
    this.shouldOfferEnrollment = false,
  });

  bool get canUseQuickLogin =>
      isDeviceSupported && quickLoginEnabled && hasSavedCredentials;

  BiometricState copyWith({
    bool? isLoading,
    bool? isDeviceSupported,
    bool? quickLoginEnabled,
    bool? appLockEnabled,
    bool? hasSavedCredentials,
    String? savedEmail,
    bool clearSavedEmail = false,
    String? biometricLabel,
    bool? isAppLocked,
    bool? shouldOfferEnrollment,
  }) {
    return BiometricState(
      isLoading: isLoading ?? this.isLoading,
      isDeviceSupported: isDeviceSupported ?? this.isDeviceSupported,
      quickLoginEnabled: quickLoginEnabled ?? this.quickLoginEnabled,
      appLockEnabled: appLockEnabled ?? this.appLockEnabled,
      hasSavedCredentials: hasSavedCredentials ?? this.hasSavedCredentials,
      savedEmail: clearSavedEmail ? null : (savedEmail ?? this.savedEmail),
      biometricLabel: biometricLabel ?? this.biometricLabel,
      isAppLocked: isAppLocked ?? this.isAppLocked,
      shouldOfferEnrollment:
          shouldOfferEnrollment ?? this.shouldOfferEnrollment,
    );
  }
}

/// StateNotifier untuk mengelola status biometrik, App Lock, dan kredensial cepat.
class BiometricNotifier extends StateNotifier<BiometricState> {
  final BiometricService _biometricService;
  final AuthService _authService;

  String? _pendingEmail;
  String? _pendingPassword;
  bool _hasCompletedInitialLoad = false;

  BiometricNotifier(this._biometricService, this._authService)
      : super(const BiometricState()) {
    loadSettings();
  }

  Future<void> loadSettings({bool? forceAppLock}) async {
    final supported = await _biometricService.isDeviceSupported();
    final quickEnabled = await _biometricService.isQuickLoginEnabled();
    final appLockEnabled = await _biometricService.isAppLockEnabled();
    final hasCreds = await _biometricService.hasSavedCredentials();
    final savedEmail = await _biometricService.getSavedEmail();
    final label = await _biometricService.getBiometricLabel();

    final shouldLock = forceAppLock ??
        (!_hasCompletedInitialLoad ? (supported && appLockEnabled) : state.isAppLocked);
    _hasCompletedInitialLoad = true;

    state = state.copyWith(
      isLoading: false,
      isDeviceSupported: supported,
      quickLoginEnabled: quickEnabled,
      appLockEnabled: appLockEnabled,
      hasSavedCredentials: hasCreds,
      savedEmail: savedEmail,
      clearSavedEmail: savedEmail == null,
      biometricLabel: label,
      isAppLocked: shouldLock,
    );
  }

  Future<void> onManualLoginSucceeded({
    required String email,
    required String password,
  }) async {
    _hasCompletedInitialLoad = true;
    final supported = await _biometricService.isDeviceSupported();
    final quickEnabled = await _biometricService.isQuickLoginEnabled();
    final promptDismissed =
        await _biometricService.isEnrollmentPromptDismissed();

    if (quickEnabled && supported) {
      // Sinkronkan kredensial tersimpan bila pengguna login manual (misal habis ganti password)
      await _biometricService.saveQuickLoginCredentials(
        email: email,
        password: password,
      );
      _pendingEmail = null;
      _pendingPassword = null;
      state = state.copyWith(
        isDeviceSupported: supported,
        quickLoginEnabled: true,
        hasSavedCredentials: true,
        savedEmail: email.trim(),
        isAppLocked: false,
        shouldOfferEnrollment: false,
      );
      return;
    }

    if (supported && !quickEnabled && !promptDismissed) {
      _pendingEmail = email.trim();
      _pendingPassword = password;
      state = state.copyWith(
        isDeviceSupported: supported,
        isAppLocked: false,
        shouldOfferEnrollment: true,
      );
      return;
    }

    _pendingEmail = null;
    _pendingPassword = null;
    state = state.copyWith(
      isDeviceSupported: supported,
      isAppLocked: false,
      shouldOfferEnrollment: false,
    );
  }

  void onBiometricLoginSucceeded() {
    _hasCompletedInitialLoad = true;
    _pendingEmail = null;
    _pendingPassword = null;
    state = state.copyWith(
      isAppLocked: false,
      shouldOfferEnrollment: false,
    );
  }

  void onLogout() {
    _hasCompletedInitialLoad = true;
    _pendingEmail = null;
    _pendingPassword = null;
    state = state.copyWith(
      isAppLocked: false,
      shouldOfferEnrollment: false,
    );
  }

  Future<BiometricAuthResult> confirmEnrollmentFromPrompt() async {
    final email = _pendingEmail;
    final password = _pendingPassword;
    if (email == null || password == null) {
      state = state.copyWith(shouldOfferEnrollment: false);
      return const BiometricAuthResult(
        success: false,
        errorMessage: 'Data login sementara sudah kedaluwarsa. Aktifkan lewat Pengaturan.',
      );
    }

    final result = await _biometricService.authenticate(
      reason: 'Verifikasi identitas untuk mengaktifkan Login Cepat Biometrik',
    );

    if (result.success) {
      await _biometricService.saveQuickLoginCredentials(
        email: email,
        password: password,
      );
      _pendingEmail = null;
      _pendingPassword = null;
      state = state.copyWith(
        quickLoginEnabled: true,
        hasSavedCredentials: true,
        savedEmail: email,
        shouldOfferEnrollment: false,
      );
    }

    return result;
  }

  Future<void> dismissEnrollmentPrompt() async {
    _pendingEmail = null;
    _pendingPassword = null;
    await _biometricService.markEnrollmentPromptDismissed();
    state = state.copyWith(shouldOfferEnrollment: false);
  }

  Future<BiometricAuthResult> enableQuickLoginFromSettings({
    required String email,
    required String password,
  }) async {
    final supported = await _biometricService.isDeviceSupported();
    if (!supported) {
      return const BiometricAuthResult(
        success: false,
        errorMessage: 'Perangkat ini tidak mendukung biometrik atau belum mengatur kunci layar.',
      );
    }

    // Validasi kata sandi dulu ke backend agar kredensial yang tersimpan pasti benar
    await _authService.verifyCredentialsForBiometric(
      email: email,
      password: password,
    );

    final result = await _biometricService.authenticate(
      reason: 'Verifikasi sidik jari atau Face ID untuk mengaktifkan login cepat',
    );

    if (result.success) {
      await _biometricService.saveQuickLoginCredentials(
        email: email,
        password: password,
      );
      state = state.copyWith(
        isDeviceSupported: true,
        quickLoginEnabled: true,
        hasSavedCredentials: true,
        savedEmail: email.trim(),
      );
    }

    return result;
  }

  Future<void> disableQuickLogin() async {
    await _biometricService.clearQuickLoginCredentials();
    state = state.copyWith(
      quickLoginEnabled: false,
      hasSavedCredentials: false,
      clearSavedEmail: true,
    );
  }

  Future<BiometricAuthResult> toggleAppLock(bool enable) async {
    final supported = await _biometricService.isDeviceSupported();
    if (enable && !supported) {
      return const BiometricAuthResult(
        success: false,
        errorMessage: 'Aktifkan sidik jari, Face ID, atau kunci layar HP terlebih dahulu.',
      );
    }

    final result = await _biometricService.authenticate(
      reason: enable
          ? 'Verifikasi identitas untuk mengaktifkan kunci aplikasi'
          : 'Verifikasi identitas untuk menonaktifkan kunci aplikasi',
    );

    if (result.success) {
      await _biometricService.setAppLockEnabled(enable);
      state = state.copyWith(
        isDeviceSupported: supported,
        appLockEnabled: enable,
        isAppLocked: false,
      );
    }

    return result;
  }

  Future<BiometricAuthResult> unlockApp() async {
    final result = await _biometricService.authenticate(
      reason: 'Verifikasi biometrik untuk membuka Studio X-VOCA',
    );
    if (result.success) {
      state = state.copyWith(isAppLocked: false);
    }
    return result;
  }

  void lockAppIfEnabled() {
    if (state.appLockEnabled && state.isDeviceSupported && !state.isAppLocked) {
      state = state.copyWith(isAppLocked: true);
    }
  }
}

final biometricProvider =
    StateNotifierProvider<BiometricNotifier, BiometricState>((ref) {
  final biometricService = ref.watch(biometricServiceProvider);
  final authService = ref.watch(authServiceProvider);
  return BiometricNotifier(biometricService, authService);
});

/// StateNotifier untuk memanajemen status autentikasi pengguna secara asynchronous (`AsyncValue<UserModel?>`).
///
/// Mengelola siklus:
/// - Pengecekan sesi token saat aplikasi pertama dibuka (`checkAuthStatus`).
/// - Proses login manual (`login`) maupun login biometrik (`loginWithBiometrics`).
/// - Pemutusan sesi dan pembersihan kredensial aktif (`logout`).
/// - Toggle status siaran langsung (`setBroadcasting`).
/// - Pembaruan data profil VTuber (`updateProfile`).
class AuthNotifier extends StateNotifier<AsyncValue<UserModel?>> {
  final AuthService _authService;
  final BiometricService _biometricService;
  final BiometricNotifier _biometricNotifier;

  AuthNotifier(
    this._authService,
    this._biometricService,
    this._biometricNotifier,
  ) : super(const AsyncValue.loading()) {
    checkAuthStatus();
  }

  /// Mengecek apakah terdapat token valid yang tersimpan di perangkat lokal.
  Future<void> checkAuthStatus() async {
    state = const AsyncValue.loading();
    try {
      final user = await _authService
          .getMe(respectKeepSession: true)
          .timeout(
            const Duration(seconds: 15),
            onTimeout: () => _authService.getCachedUserIfActiveSession(),
          );
      if (user != null) {
        // Otomatis berlangganan topik notifikasi khusus streamer jika berhasil login
        unawaited(NotificationService.instance.subscribeCreatorTopics());
      }
      state = AsyncValue.data(user);
    } catch (_) {
      final cachedUser = await _authService.getCachedUserIfActiveSession();
      state = AsyncValue.data(cachedUser);
    }
  }

  /// Menjalankan alur login akun dengan email dan password.
  /// Tidak menimpa state dengan `loading` agar halaman Login tetap terjaga saat terjadi error input.
  Future<void> login(
    String email,
    String password, {
    bool keepSession = true,
  }) async {
    final user = await _authService.login(
      email,
      password,
      keepSession: keepSession,
    );
    await _biometricNotifier.onManualLoginSucceeded(
      email: email,
      password: password,
    );
    unawaited(NotificationService.instance.subscribeCreatorTopics());
    state = AsyncValue.data(user);
  }

  /// Menjalankan login cepat menggunakan verifikasi Fingerprint / Face ID dan kredensial terenkripsi.
  Future<void> loginWithBiometrics() async {
    final creds = await _biometricService.getSavedCredentials();
    if (creds == null) {
      throw const BiometricAuthAttemptException(
        'Login biometrik belum diaktifkan. Login manual sekali atau aktifkan di Pengaturan.',
      );
    }

    final authResult = await _biometricService.authenticate(
      reason: 'Pindai sidik jari atau Face ID untuk masuk ke Studio X-VOCA',
    );

    if (!authResult.success) {
      throw BiometricAuthAttemptException(
        authResult.errorMessage ?? 'Verifikasi biometrik gagal.',
        canceled: authResult.canceled,
      );
    }

    try {
      final user = await _authService.login(
        creds.email,
        creds.password,
        keepSession: true,
      );
      _biometricNotifier.onBiometricLoginSucceeded();
      unawaited(NotificationService.instance.subscribeCreatorTopics());
      state = AsyncValue.data(user);
    } on InvalidBiometricCredentialsException {
      // Kata sandi kemungkinan diubah melalui Web; bersihkan kredensial lama secara aman
      await _biometricNotifier.disableQuickLogin();
      rethrow;
    }
  }

  /// Mengeluarkan sesi login aktif dan mengosongkan state user menjadi `null`.
  Future<void> logout() async {
    unawaited(NotificationService.instance.unsubscribeAllTopics());
    await _authService.logout();
    _biometricNotifier.onLogout();
    state = const AsyncValue.data(null);
  }

  /// Memperbarui status penyiaran live secara instan pada UI.
  void setBroadcasting(bool isBroadcasting) {
    final currentUser = state.value;
    if (currentUser != null) {
      state = AsyncValue.data(
        currentUser.copyWith(isBroadcasting: isBroadcasting),
      );
    }
  }

  /// Memperbarui informasi profil pengguna dan rig VTuber.
  Future<void> updateProfile({
    required String name,
    required String rigName,
    String? rigVersion,
  }) async {
    final updatedUser = await _authService.updateProfile(
      name: name,
      rigName: rigName,
      rigVersion: rigVersion,
    );
    state = AsyncValue.data(updatedUser);
  }
}

/// Provider global status autentikasi yang dipantau oleh `AuthWrapper` dan komponen UI lainnya.
final authProvider =
    StateNotifierProvider<AuthNotifier, AsyncValue<UserModel?>>((ref) {
  final authService = ref.watch(authServiceProvider);
  final biometricService = ref.watch(biometricServiceProvider);
  final biometricNotifier = ref.watch(biometricProvider.notifier);
  return AuthNotifier(authService, biometricService, biometricNotifier);
});
