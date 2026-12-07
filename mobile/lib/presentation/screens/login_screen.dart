import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/theme/app_theme.dart';
import '../../data/services/auth_service.dart';
import '../providers/auth_provider.dart';

/// Halaman Login Creator Portal aplikasi X-VOCA Mobile.
///
/// Fitur utama:
/// - Formulir autentikasi akun (Email & Password) dengan OS Autofill (`AutofillGroup`).
/// - Fitur toggle visibilitas password (eye icon).
/// - Opsi "Pertahankan sesi masuk" untuk token berdurasi panjang (30 hari + auto-refresh).
/// - Autentikasi biometrik (Fingerprint / Face ID) untuk login cepat tanpa ketik ulang.
/// - Penanganan feedback SnackBar saat login berhasil atau gagal.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  bool _obscurePassword = true;
  bool _keepSession = true;
  bool _isLoading = false;
  bool _isBiometricLoading = false;
  bool _userEditedEmail = false;

  @override
  void initState() {
    super.initState();
    _prefillSavedEmail();
  }

  Future<void> _prefillSavedEmail() async {
    final savedEmail = await ref.read(biometricServiceProvider).getSavedEmail();
    if (mounted &&
        savedEmail != null &&
        savedEmail.isNotEmpty &&
        !_userEditedEmail &&
        _emailController.text.isEmpty) {
      _emailController.text = savedEmail;
    }
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  /// Menjalankan validasi form dan memicu proses autentikasi via [authProvider].
  Future<void> _handleLogin() async {
    if (_isLoading || _isBiometricLoading) return;
    if (!_formKey.currentState!.validate()) return;
    FocusManager.instance.primaryFocus?.unfocus();

    setState(() => _isLoading = true);

    try {
      await ref.read(authProvider.notifier).login(
            _emailController.text.trim(),
            _passwordController.text,
            keepSession: _keepSession,
          );
      TextInput.finishAutofillContext(shouldSave: true);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Berhasil masuk. Selamat datang kembali.'),
            backgroundColor: AppColors.accentCyan,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().replaceAll('Exception: ', '')),
            backgroundColor: AppColors.accentRed,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  /// Menjalankan login cepat menggunakan Fingerprint / Face ID.
  Future<void> _handleBiometricLogin() async {
    if (_isLoading || _isBiometricLoading) return;
    FocusManager.instance.primaryFocus?.unfocus();

    final bioState = ref.read(biometricProvider);
    if (!bioState.isDeviceSupported) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Perangkat ini belum mendukung biometrik atau belum mengatur kunci layar.',
          ),
        ),
      );
      return;
    }

    if (!bioState.canUseQuickLogin) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Login sekali terlebih dahulu, lalu aktifkan Login Cepat Biometrik di Pengaturan.',
          ),
        ),
      );
      return;
    }

    setState(() => _isBiometricLoading = true);

    try {
      await ref.read(authProvider.notifier).loginWithBiometrics();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Verifikasi biometrik berhasil. Selamat datang kembali.'),
            backgroundColor: AppColors.accentCyan,
          ),
        );
      }
    } on BiometricAuthAttemptException catch (e) {
      if (mounted && !e.canceled) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.message),
            backgroundColor: AppColors.accentRed,
          ),
        );
      }
    } on InvalidBiometricCredentialsException {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Kata sandi akun telah berubah. Silakan login manual sekali untuk memperbarui data biometrik.',
            ),
            backgroundColor: AppColors.accentRed,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().replaceAll('Exception: ', '')),
            backgroundColor: AppColors.accentRed,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isBiometricLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bioState = ref.watch(biometricProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgBase = isDark ? AppColors.bgBase : AppColors.bgBaseLight;
    final bgSurface = isDark ? AppColors.bgSurface : AppColors.bgSurfaceLight;
    final bgInput = isDark ? AppColors.bgInput : AppColors.bgInputLight;
    final textPrimary =
        isDark ? AppColors.textPrimary : AppColors.textPrimaryLight;
    final textSecondary =
        isDark ? AppColors.textSecondary : AppColors.textSecondaryLight;
    final textMuted = isDark ? AppColors.textMuted : AppColors.textMutedLight;
    final borderSubtle =
        isDark ? AppColors.borderSubtle : AppColors.borderSubtleLight;

    final isBusy = _isLoading || _isBiometricLoading;

    return Scaffold(
      backgroundColor: bgBase,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Header Logo & Brand X-VOCA
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: bgSurface,
                    shape: BoxShape.circle,
                    border: Border.all(color: borderSubtle),
                  ),
                  child: const Icon(
                    LucideIcons.shield_alert,
                    size: 48,
                    color: AppColors.accentCyan,
                  ),
                ),
                const SizedBox(height: 20),

                Text(
                  'X-VOCA',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.spaceGrotesk(
                    fontSize: 32,
                    fontWeight: FontWeight.bold,
                    color: textPrimary,
                    letterSpacing: 2,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'CREATOR ACCESS PORTAL',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.spaceMono(
                    fontSize: 12,
                    color: AppColors.accentPurple,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 1.5,
                  ),
                ),
                const SizedBox(height: 36),

                // Kontainer Kartu Formulir Login
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: bgSurface,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: borderSubtle),
                  ),
                  child: AutofillGroup(
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // Input Field: Email
                          Text(
                            'ALAMAT EMAIL',
                            style: GoogleFonts.spaceMono(
                              fontSize: 11,
                              color: textSecondary,
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _emailController,
                            enabled: !isBusy,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            autofillHints: const [
                              AutofillHints.email,
                              AutofillHints.username,
                            ],
                            onChanged: (_) => _userEditedEmail = true,
                            onTapOutside: (_) =>
                                FocusManager.instance.primaryFocus?.unfocus(),
                            style: GoogleFonts.spaceGrotesk(color: textPrimary),
                            decoration: InputDecoration(
                              hintText: 'nama@email.com',
                              hintStyle:
                                  GoogleFonts.spaceGrotesk(color: textMuted),
                              prefixIcon: Icon(
                                LucideIcons.mail,
                                color: textSecondary,
                                size: 20,
                              ),
                              filled: true,
                              fillColor: bgInput,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: BorderSide(color: borderSubtle),
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: BorderSide(color: borderSubtle),
                              ),
                            ),
                            validator: (val) => val == null || val.isEmpty
                                ? 'Alamat email wajib diisi'
                                : null,
                          ),
                          const SizedBox(height: 18),

                          // Input Field: Password
                          Text(
                            'KATA SANDI',
                            style: GoogleFonts.spaceMono(
                              fontSize: 11,
                              color: textSecondary,
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _passwordController,
                            enabled: !isBusy,
                            obscureText: _obscurePassword,
                            textInputAction: TextInputAction.done,
                            autofillHints: const [AutofillHints.password],
                            onFieldSubmitted: (_) => _handleLogin(),
                            onTapOutside: (_) =>
                                FocusManager.instance.primaryFocus?.unfocus(),
                            style: GoogleFonts.spaceGrotesk(color: textPrimary),
                            decoration: InputDecoration(
                              hintText: '••••••••',
                              hintStyle:
                                  GoogleFonts.spaceGrotesk(color: textMuted),
                              prefixIcon: Icon(
                                LucideIcons.lock,
                                color: textSecondary,
                                size: 20,
                              ),
                              suffixIcon: IconButton(
                                icon: Icon(
                                  _obscurePassword
                                      ? LucideIcons.eye_off
                                      : LucideIcons.eye,
                                  color: textSecondary,
                                  size: 20,
                                ),
                                onPressed: () => setState(
                                  () => _obscurePassword = !_obscurePassword,
                                ),
                              ),
                              filled: true,
                              fillColor: bgInput,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: BorderSide(color: borderSubtle),
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: BorderSide(color: borderSubtle),
                              ),
                            ),
                            validator: (val) => val == null || val.isEmpty
                                ? 'Kata sandi wajib diisi'
                                : null,
                          ),
                          const SizedBox(height: 14),

                          // Checkbox: Keep Session Active + Quick Biometric Icon
                          Row(
                            children: [
                              SizedBox(
                                width: 24,
                                height: 24,
                                child: Checkbox(
                                  value: _keepSession,
                                  activeColor: AppColors.primary(isDark),
                                  checkColor: Colors.black,
                                  onChanged: isBusy
                                      ? null
                                      : (val) => setState(
                                          () => _keepSession = val ?? true,
                                        ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              GestureDetector(
                                onTap: isBusy
                                    ? null
                                    : () => setState(
                                          () => _keepSession = !_keepSession,
                                        ),
                                child: Text(
                                  'Pertahankan sesi masuk',
                                  style: GoogleFonts.spaceGrotesk(
                                    color: textSecondary,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                              const Spacer(),
                              IconButton(
                                tooltip: bioState.canUseQuickLogin
                                    ? 'Masuk dengan ${bioState.biometricLabel}'
                                    : 'Login Biometrik',
                                icon: Icon(
                                  bioState.biometricLabel == 'Face ID'
                                      ? LucideIcons.scan_face
                                      : LucideIcons.fingerprint_pattern,
                                  color: bioState.canUseQuickLogin
                                      ? AppColors.primary(isDark)
                                      : textMuted,
                                ),
                                onPressed: isBusy ? null : _handleBiometricLogin,
                              ),
                            ],
                          ),
                          const SizedBox(height: 20),

                          // Tombol Sign In dengan CTA Gradient
                          Container(
                            width: double.infinity,
                            height: 50,
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                colors: AppColors.gradientCta(isDark),
                              ),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: ElevatedButton(
                              onPressed: isBusy ? null : _handleLogin,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.transparent,
                                shadowColor: Colors.transparent,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              child: _isLoading
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                        color: Colors.black,
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : Text(
                                      'Masuk ke Dashboard →',
                                      style: GoogleFonts.spaceGrotesk(
                                        color: Colors.black,
                                        fontWeight: FontWeight.bold,
                                        fontSize: 16,
                                      ),
                                    ),
                            ),
                          ),

                          // Tombol Login Cepat Biometrik (tampil jelas bila sudah aktif)
                          if (bioState.canUseQuickLogin) ...[
                            const SizedBox(height: 12),
                            SizedBox(
                              width: double.infinity,
                              height: 46,
                              child: OutlinedButton.icon(
                                onPressed:
                                    isBusy ? null : _handleBiometricLogin,
                                style: OutlinedButton.styleFrom(
                                  side: BorderSide(
                                    color: AppColors.primary(isDark)
                                        .withValues(alpha: 0.6),
                                  ),
                                  backgroundColor: AppColors.primary(isDark)
                                      .withValues(alpha: 0.08),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                ),
                                icon: _isBiometricLoading
                                    ? SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: AppColors.primary(isDark),
                                        ),
                                      )
                                    : Icon(
                                        bioState.biometricLabel == 'Face ID'
                                            ? LucideIcons.scan_face
                                            : LucideIcons.fingerprint_pattern,
                                        size: 18,
                                        color: AppColors.primary(isDark),
                                      ),
                                label: Text(
                                  _isBiometricLoading
                                      ? 'Memverifikasi...'
                                      : 'Masuk dengan ${bioState.biometricLabel}',
                                  style: GoogleFonts.spaceGrotesk(
                                    color: textPrimary,
                                    fontWeight: FontWeight.w600,
                                    fontSize: 13.5,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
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
