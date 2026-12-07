import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:google_fonts/google_fonts.dart';
import 'core/theme/app_theme.dart';
import 'data/services/notification_service.dart';
import 'presentation/providers/auth_provider.dart';
import 'presentation/providers/theme_provider.dart';
import 'presentation/screens/login_screen.dart';
import 'presentation/screens/dashboard_screen.dart';
import 'presentation/screens/splash_screen.dart';

/// Titik masuk utama (Entry Point) aplikasi X-VOCA Mobile.
///
/// Menginisialisasi binding Flutter, Firebase Core, layanan notifikasi push (FCM),
/// dan membungkus root widget dengan `ProviderScope` untuk manajemen state Riverpod.
void main() async {
  // Memastikan binding Flutter siap sebelum eksekusi asynchronous
  WidgetsFlutterBinding.ensureInitialized();

  // Inisialisasi Firebase & FCM Service
  try {
    await Firebase.initializeApp();
    await NotificationService.instance.initialize();
  } catch (e) {
    debugPrint("Firebase init: $e");
  }

  // Menjalankan root widget dalam ProviderScope Riverpod
  runApp(
    const ProviderScope(
      child: XVocaApp(),
    ),
  );
}

/// Root Widget aplikasi X-VOCA.
///
/// Mengonfigurasi tema (Light/Dark mode), routing navigasi dasar,
/// dan menampilkan splash screen awal saat aplikasi pertama kali dibuka.
class XVocaApp extends ConsumerWidget {
  const XVocaApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Memantau preferensi tema yang tersimpan (Light/Dark/System)
    final themeMode = ref.watch(themeProvider);

    return MaterialApp(
      title: 'X-VOCA',
      debugShowCheckedModeBanner: false,
      themeMode: themeMode,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      builder: (context, child) {
        return GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTap: () => FocusManager.instance.primaryFocus?.unfocus(),
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: const SplashScreen(),
      routes: {
        '/auth': (context) => const AuthWrapper(),
      },
    );
  }
}

/// Wrapper status autentikasi pengguna.
///
/// Bertindak sebagai router penentu apakah pengguna diarahkan ke:
/// - [_ProtectedStudioGate] jika sudah login dan sesi aktif (menangani App Lock & Dashboard).
/// - [LoginScreen] jika belum login atau sesi telah berakhir/error.
/// - Tampilan loading sementara saat validasi sesi sedang berjalan.
class AuthWrapper extends ConsumerWidget {
  const AuthWrapper({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Memantau state autentikasi dan biometrik
    final authState = ref.watch(authProvider);
    final bioState = ref.watch(biometricProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    if (bioState.isLoading) {
      return Scaffold(
        backgroundColor: isDark ? AppColors.bgBase : AppColors.bgBaseLight,
        body: Center(
          child: CircularProgressIndicator(
            color: isDark ? AppColors.accentCyan : AppColors.accentPurple,
          ),
        ),
      );
    }

    return authState.when(
      // Kondisi data siap: Jika user ada tampilkan Studio Gate (App Lock + Dashboard), jika null tampilkan Login
      data: (user) =>
          user != null ? const _ProtectedStudioGate() : const LoginScreen(),
      // Kondisi loading: Menampilkan indikator loading dengan tema yang sesuai
      loading: () => Scaffold(
        backgroundColor: isDark ? AppColors.bgBase : AppColors.bgBaseLight,
        body: Center(
          child: CircularProgressIndicator(
            color: isDark ? AppColors.accentCyan : AppColors.accentPurple,
          ),
        ),
      ),
      // Kondisi error: Fallback langsung ke halaman Login
      error: (_, __) => const LoginScreen(),
    );
  }
}

/// Gatekeeper untuk Dashboard yang menangani:
/// 1. Biometric App Lock opsional saat membuka aplikasi atau setelah lama di background.
/// 2. Penawaran aktivasi Login Cepat Biometrik satu kali setelah login manual pertama.
class _ProtectedStudioGate extends ConsumerStatefulWidget {
  const _ProtectedStudioGate();

  @override
  ConsumerState<_ProtectedStudioGate> createState() =>
      _ProtectedStudioGateState();
}

class _ProtectedStudioGateState extends ConsumerState<_ProtectedStudioGate>
    with WidgetsBindingObserver {
  bool _hasUnlockedOnce = false;
  bool _isUnlocking = false;
  bool _hasAutoPrompted = false;
  bool _isShowingEnrollmentDialog = false;
  String? _lockError;
  DateTime? _backgroundedAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final bioState = ref.read(biometricProvider);
    if (state == AppLifecycleState.paused) {
      if (!_isUnlocking && bioState.appLockEnabled) {
        _backgroundedAt = DateTime.now();
      }
    } else if (state == AppLifecycleState.resumed) {
      if (bioState.appLockEnabled && !_isUnlocking && _backgroundedAt != null) {
        final elapsed = DateTime.now().difference(_backgroundedAt!);
        if (elapsed >= const Duration(seconds: 30)) {
          _hasAutoPrompted = false;
          _lockError = null;
          ref.read(biometricProvider.notifier).lockAppIfEnabled();
        }
      }
      _backgroundedAt = null;
    }
  }

  Future<void> _triggerUnlock() async {
    if (_isUnlocking || !mounted) return;
    setState(() {
      _isUnlocking = true;
      _lockError = null;
    });

    final result = await ref.read(biometricProvider.notifier).unlockApp();
    if (!mounted) return;

    setState(() {
      _isUnlocking = false;
      if (!result.success && !result.canceled) {
        _lockError = result.errorMessage;
      }
    });
  }

  Future<void> _showEnrollmentOfferDialog(String biometricLabel) async {
    if (_isShowingEnrollmentDialog || !mounted) return;
    _isShowingEnrollmentDialog = true;

    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgSurface = isDark ? AppColors.bgSurface : AppColors.bgSurfaceLight;
    final textPrimary =
        isDark ? AppColors.textPrimary : AppColors.textPrimaryLight;
    final textSecondary =
        isDark ? AppColors.textSecondary : AppColors.textSecondaryLight;
    final textMuted = isDark ? AppColors.textMuted : AppColors.textMutedLight;
    final borderSubtle =
        isDark ? AppColors.borderSubtle : AppColors.borderSubtleLight;

    final shouldEnable = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        backgroundColor: bgSurface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: borderSubtle),
        ),
        title: Row(
          children: [
            Icon(
              biometricLabel == 'Face ID'
                  ? LucideIcons.scan_face
                  : LucideIcons.fingerprint_pattern,
              color: AppColors.primary(isDark),
              size: 22,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Aktifkan $biometricLabel?',
                style: GoogleFonts.spaceGrotesk(
                  color: textPrimary,
                  fontWeight: FontWeight.bold,
                  fontSize: 16,
                ),
              ),
            ),
          ],
        ),
        content: Text(
          'Masuk lebih cepat lain kali tanpa mengetik ulang email dan kata sandi. Fitur ini selalu bisa diatur ulang di menu Pengaturan.',
          style: GoogleFonts.spaceGrotesk(
            color: textSecondary,
            fontSize: 13,
            height: 1.45,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx, false);
            },
            child: Text(
              'Nanti Saja',
              style: GoogleFonts.spaceMono(color: textMuted),
            ),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary(isDark),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
            onPressed: () {
              HapticFeedback.selectionClick();
              Navigator.pop(ctx, true);
            },
            child: Text(
              'Aktifkan',
              style: GoogleFonts.spaceMono(
                color: isDark ? Colors.black : Colors.white,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
        ],
      ),
    );

    if (!mounted) {
      _isShowingEnrollmentDialog = false;
      return;
    }

    if (shouldEnable == true) {
      final result = await ref
          .read(biometricProvider.notifier)
          .confirmEnrollmentFromPrompt();
      if (mounted) {
        if (result.success) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Login cepat $biometricLabel berhasil diaktifkan.'),
              backgroundColor: AppColors.accentCyan,
            ),
          );
        } else {
          await ref.read(biometricProvider.notifier).dismissEnrollmentPrompt();
          if (mounted && !result.canceled && result.errorMessage != null) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(result.errorMessage!),
                backgroundColor: AppColors.accentRed,
              ),
            );
          }
        }
      }
    } else {
      await ref.read(biometricProvider.notifier).dismissEnrollmentPrompt();
    }

    _isShowingEnrollmentDialog = false;
  }

  @override
  Widget build(BuildContext context) {
    final bioState = ref.watch(biometricProvider);

    if (!bioState.isAppLocked) {
      _hasUnlockedOnce = true;
      _hasAutoPrompted = false;
    }

    if (bioState.isAppLocked && !_hasAutoPrompted && !_isUnlocking) {
      _hasAutoPrompted = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _triggerUnlock();
      });
    } else if (!bioState.isAppLocked &&
        bioState.shouldOfferEnrollment &&
        !_isShowingEnrollmentDialog) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _showEnrollmentOfferDialog(bioState.biometricLabel);
      });
    }

    if (bioState.isAppLocked && !_hasUnlockedOnce) {
      return _BiometricLockScreen(
        biometricLabel: bioState.biometricLabel,
        isUnlocking: _isUnlocking,
        errorMessage: _lockError,
        onUnlockPressed: _triggerUnlock,
        onLogoutPressed: () => ref.read(authProvider.notifier).logout(),
      );
    }

    return Stack(
      children: [
        const DashboardScreen(),
        if (bioState.isAppLocked)
          Positioned.fill(
            child: _BiometricLockScreen(
              biometricLabel: bioState.biometricLabel,
              isUnlocking: _isUnlocking,
              errorMessage: _lockError,
              onUnlockPressed: _triggerUnlock,
              onLogoutPressed: () => ref.read(authProvider.notifier).logout(),
            ),
          ),
      ],
    );
  }
}

class _BiometricLockScreen extends StatelessWidget {
  final String biometricLabel;
  final bool isUnlocking;
  final String? errorMessage;
  final VoidCallback onUnlockPressed;
  final VoidCallback onLogoutPressed;

  const _BiometricLockScreen({
    required this.biometricLabel,
    required this.isUnlocking,
    required this.errorMessage,
    required this.onUnlockPressed,
    required this.onLogoutPressed,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgBase = isDark ? AppColors.bgBase : AppColors.bgBaseLight;
    final bgSurface = isDark ? AppColors.bgSurface : AppColors.bgSurfaceLight;
    final textPrimary =
        isDark ? AppColors.textPrimary : AppColors.textPrimaryLight;
    final textSecondary =
        isDark ? AppColors.textSecondary : AppColors.textSecondaryLight;
    final textMuted = isDark ? AppColors.textMuted : AppColors.textMutedLight;
    final borderSubtle =
        isDark ? AppColors.borderSubtle : AppColors.borderSubtleLight;

    return Scaffold(
      backgroundColor: bgBase,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 28),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    color: bgSurface,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: AppColors.primary(isDark).withValues(alpha: 0.45),
                    ),
                  ),
                  child: Icon(
                    biometricLabel == 'Face ID'
                        ? LucideIcons.scan_face
                        : LucideIcons.fingerprint_pattern,
                    size: 52,
                    color: AppColors.primary(isDark),
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  'Studio X-VOCA Terkunci',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.spaceGrotesk(
                    fontSize: 22,
                    fontWeight: FontWeight.bold,
                    color: textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Gunakan $biometricLabel atau kunci layar perangkat untuk melanjutkan.',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.spaceGrotesk(
                    fontSize: 13.5,
                    color: textSecondary,
                    height: 1.45,
                  ),
                ),
                if (errorMessage != null) ...[
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.accentRed.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: AppColors.accentRed.withValues(alpha: 0.4),
                      ),
                    ),
                    child: Text(
                      errorMessage!,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.spaceGrotesk(
                        fontSize: 12,
                        color: AppColors.accentRed,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 28),
                Container(
                  width: double.infinity,
                  height: 50,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: AppColors.gradientCta(isDark),
                    ),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: ElevatedButton.icon(
                    onPressed: isUnlocking ? null : onUnlockPressed,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.transparent,
                      shadowColor: Colors.transparent,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                    icon: isUnlocking
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.black,
                            ),
                          )
                        : const Icon(
                            LucideIcons.lock_open,
                            size: 18,
                            color: Colors.black,
                          ),
                    label: Text(
                      isUnlocking
                          ? 'Memverifikasi...'
                          : 'Buka dengan $biometricLabel',
                      style: GoogleFonts.spaceGrotesk(
                        color: Colors.black,
                        fontWeight: FontWeight.bold,
                        fontSize: 14.5,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                TextButton(
                  onPressed: isUnlocking ? null : onLogoutPressed,
                  style: TextButton.styleFrom(
                    side: BorderSide(color: borderSubtle),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 18,
                      vertical: 10,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: Text(
                    'Keluar & Login Manual',
                    style: GoogleFonts.spaceMono(
                      fontSize: 12,
                      color: textMuted,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
