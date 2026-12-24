/**
 * Worker Login Screen
 * Supports Email or Mobile identifier, password visibility toggle, validation & error handling.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
  StatusBar,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { AuthService } from '../../services/auth/authService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { isValidIdentifier, isValidPassword } from '../../utils/validation';
import { AuthStackParamList } from '../../types/navigation';

export const LoginScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [receivedOtp, setReceivedOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [mobileError, setMobileError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (authNotice) {
      setErrorMessage(authNotice);
      setOtpSent(false);
      setOtp('');
      setReceivedOtp('');
      setResendCooldown(0);
      clearAuthNotice();
    }
  }, [authNotice, clearAuthNotice]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleSendOtp = async () => {
    setErrorMessage('');
    setMobileError('');
    if (!mobileNumber.trim() || mobileNumber.trim().length !== 10) {
      setMobileError('Please enter a valid 10-digit mobile number');
      return;
    }
    setLoading(true);
    try {
      const res = await AuthService.requestOtp(mobileNumber.trim());
      const otpCode = res.otp || res.mockOtpForTesting || '';
      setReceivedOtp(otpCode);
      setOtpSent(true);
      setResendCooldown(30);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndLogin = async () => {
    if (!otp || otp.length < 4) {
      Alert.alert('Invalid Input', 'Please enter a valid OTP.');
      return;
    }

    setLoading(true);
    try {
      const user = await login({
        identifier: mobileNumber.trim(),
        password: '',
        otp: otp.trim()
      });

      if (user.accountStatus === 'pending_approval') {
        navigation.replace('PendingApproval', {
          workerName: user.fullName,
          workerId: user.workerId,
        });
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Login failed. Please try again.');
      Alert.alert('Login Failed', err.message);
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    try {
      setLoading(true);
      const res = await AuthService.requestOtp(mobileNumber.trim());
      const otpCode = res.otp || res.mockOtpForTesting || '';
      setReceivedOtp(otpCode);
      setResendCooldown(30);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0A344D" />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + spacing.lg, spacing.xl),
            paddingBottom: Math.max(insets.bottom + spacing.lg, spacing.xl),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Section */}
        <View style={styles.header}>
          <View style={styles.logoBadge}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logoImage}
              resizeMode="cover"
            />
          </View>
          <Text style={[typography.h1, styles.title]}>Vardan FuelOps</Text>
          <Text style={[typography.bodyMedium, styles.subtitle]}>
            Worker Terminal · Sign in to scan customer QR codes & process fuel discounts
          </Text>
        </View>

        {/* Login Card */}
        <View style={styles.formCard}>
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Icon name="alert-circle" size={18} color={colors.dangerDark} />
              <Text style={[typography.bodySmall, styles.errorBannerText]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {!otpSent ? (
            <>
              <Input
                label="Mobile Number"
                placeholder="e.g. 9876543210"
                value={mobileNumber}
                onChangeText={t => {
                  const digitsOnly = t.replace(/[^0-9]/g, '').slice(0, 10);
                  setMobileNumber(digitsOnly);
                  if (mobileError) setMobileError('');
                }}
                error={mobileError}
                leftIcon="phone"
                keyboardType="phone-pad"
                maxLength={10}
                required
              />
              <Button
                title="SEND OTP"
                onPress={handleSendOtp}
                variant="accent"
                size="lg"
                loading={loading}
                style={styles.loginBtn}
              />
            </>
          ) : (
            <>
              {receivedOtp ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    setOtp(receivedOtp);
                    if (otpError) setOtpError('');
                  }}
                  style={styles.otpBanner}
                >
                  <View style={styles.otpBannerIcon}>
                    <Icon name="smartphone" size={18} color="#C25E00" />
                  </View>
                  <View style={styles.otpBannerTexts}>
                    <Text style={[typography.caption, styles.otpBannerLabel]}>
                      OTP SENT TO {mobileNumber}
                    </Text>
                    <Text style={[typography.h3, styles.otpBannerCode]}>
                      {receivedOtp}
                    </Text>
                  </View>
                  <View style={styles.otpTapPill}>
                    <Text style={styles.otpTapPillText}>Tap to Fill</Text>
                  </View>
                </TouchableOpacity>
              ) : null}

              <Input
                label="Enter OTP"
                placeholder="Enter OTP"
                value={otp}
                onChangeText={t => {
                  setOtp(t.replace(/[^0-9]/g, ''));
                  if (otpError) setOtpError('');
                }}
                error={otpError}
                leftIcon="lock"
                keyboardType="numeric"
                maxLength={6}
                required
                autoFocus
              />
              <TouchableOpacity
                onPress={() => {
                  setOtpSent(false);
                  setOtp('');
                  setReceivedOtp('');
                  setResendCooldown(0);
                }}
                style={styles.forgotPassBtn}
              >
                <Text style={[typography.bodySmall, styles.forgotPassText]}>Change Mobile Number ({mobileNumber})</Text>
              </TouchableOpacity>
              <Button
                title="VERIFY & LOGIN"
                onPress={handleVerifyOtpAndLogin}
                variant="accent"
                size="lg"
                loading={loading}
                style={styles.loginBtn}
              />
              <TouchableOpacity
                onPress={handleResendOtp}
                disabled={resendCooldown > 0 || loading}
                style={styles.resendBtn}
              >
                <Text
                  style={[
                    styles.resendText,
                    resendCooldown > 0 && styles.resendTextDisabled,
                  ]}
                >
                  {resendCooldown > 0
                    ? `Didn't receive the code? Resend OTP in ${resendCooldown}s`
                    : "Didn't receive the code? Resend OTP"}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Quick Demo Credentials */}
          
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A344D',
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
    marginTop: spacing.lg,
  },
  logoBadge: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#09172A',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 20,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    color: '#FFFFFF',
    opacity: 0.8,
    textAlign: 'center',
    maxWidth: 290,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: spacing.xl,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorBannerText: {
    color: colors.dangerDark,
    marginLeft: spacing.sm,
    flex: 1,
    fontWeight: '500',
  },
  otpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: '#F5841F',
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  otpBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  otpBannerTexts: {
    flex: 1,
  },
  otpBannerLabel: {
    color: '#C25E00',
    fontWeight: '700',
    fontSize: 11,
  },
  otpBannerCode: {
    color: '#09172A',
    fontWeight: '800',
    letterSpacing: 3,
    marginTop: 1,
  },
  otpTapPill: {
    backgroundColor: '#F5841F',
    paddingVertical: 5,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.round,
  },
  otpTapPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  forgotPassBtn: {
    alignSelf: 'flex-end',
    marginBottom: spacing.lg,
    paddingVertical: 4,
  },
  forgotPassText: {
    color: '#18A0E4',
    fontWeight: '700',
  },
  loginBtn: {
    marginBottom: spacing.lg,
    backgroundColor: '#18A0E4',
    shadowOpacity: 0,
    elevation: 0,
  },
  resendBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
  },
  resendText: {
    color: '#18A0E4',
    textAlign: 'center',
    fontWeight: '700',
  },
  resendTextDisabled: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  demoSection: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.md,
    alignItems: 'center',
  },
  demoTitle: {
    color: colors.textMuted,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  demoBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  demoChip: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.round,
  },
  demoChipText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
    gap: spacing.xs,
  },
  footerText: {
    color: colors.textInverseSecondary,
  },
  registerLink: {
    color: colors.accent,
    fontWeight: '700',
  },
});

export default LoginScreen;
