/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — LOGIN SCREEN (COMPACT, NO SCROLL)
 * Clean single-screen login with security features
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, KeyboardAvoidingView, ActivityIndicator, Image, StyleSheet, Dimensions, Platform, Alert, Animated, FlatList, Modal, Switch, Pressable, Keyboard, SectionList, DeviceEventEmitter, RefreshControl, Linking, LayoutAnimation, UIManager, StatusBar as RNStatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

import Logo from '../components/Logo';
import GoogleSignInButton from '../components/GoogleSignInButton';
import CompleteProfileModal from '../components/CompleteProfileModal';
import ReportBugButton from '../components/ReportBugButton';
import { useGoogleAuth } from '../utils/googleAuth';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '../api/config';
import {
  saveAuthData, sanitizeInput, checkLoginThrottle, recordLoginAttempt
} from '../utils/auth';
import { COLORS } from '../utils/theme';
import { formatApiError } from '../utils/errors';
import analytics from '../utils/analytics';

export default function LoginScreen({ navigation }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [completeProfileVisible, setCompleteProfileVisible] = useState(false);
  const [googleUserData, setGoogleUserData] = useState(null);

  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'otp'
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const { signInWithGoogle, loading: googleLoading } = useGoogleAuth({
    onSuccess: (data) => {
      if (data?.needs_phone) {
        setGoogleUserData(data);
        setCompleteProfileVisible(true);
      } else {
        DeviceEventEmitter.emit('AUTH_STATE_CHANGED', true);
        navigation.replace('MainTabs');
      }
    },
    onError: (err) => {
      console.warn('Google sign-in error:', err);
    },
  });

  const handleLogin = async () => {
    const cleanUsername = sanitizeInput(username).trim();
    const cleanPassword = password.trim();

    if (!cleanUsername) {
      Alert.alert('Required Field', 'Please enter your username, email, or phone number.');
      return;
    }
    if (!cleanPassword) {
      Alert.alert('Required Field', 'Please enter your password.');
      return;
    }

    // Check client lockout throttle (Item 7 & 8)
    const throttle = await checkLoginThrottle();
    if (!throttle.allowed) {
      Alert.alert(
        'Too Many Attempts',
        `Account login is temporarily locked for security. Please try again in ${throttle.secsLeft || 60} seconds.`
      );
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/api/login/', {
        username: cleanUsername,
        password: cleanPassword,
      });
      const { token, user_id, username: apiUsername } = response.data;
      await recordLoginAttempt(true);
      await saveAuthData(token, user_id, apiUsername || cleanUsername);
      DeviceEventEmitter.emit('AUTH_STATE_CHANGED', true);
      analytics.track('login_success', { user_id });

      const userTourKey = `@has_seen_tour_user_${user_id}`;
      const hasSeen = await AsyncStorage.getItem(userTourKey);
      if (!hasSeen) {
        await AsyncStorage.setItem('pending_onboarding_tour', 'true');
      }
      navigation.replace('MainTabs', { isNewUser: !hasSeen, showTour: !hasSeen });
    } catch (error) {
      await recordLoginAttempt(false);
      analytics.track('login_failed', {
        method: 'password',
        reason: error.response?.data?.code || String(error.response?.status || 'network'),
      });
      console.warn('Login error:', error);
      const isNotFound = error.response?.status === 404 || error.response?.data?.code === 'ACCOUNT_NOT_FOUND';
      if (isNotFound) {
        Alert.alert(
          'Account Not Found',
          error.response?.data?.error || 'No account found with this identifier. Please create an account to get started.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Create Account',
              onPress: () => navigation.navigate('Register', {
                email: cleanUsername.includes('@') ? cleanUsername : '',
                phone: !cleanUsername.includes('@') && cleanUsername.replace('+', '').match(/^\d+$/) ? cleanUsername : '',
              }),
            },
          ]
        );
      } else {
        Alert.alert('Login Failed', formatApiError(error, 'Invalid identifier or password.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendLoginOTP = async () => {
    const cleanUsername = sanitizeInput(username).trim();
    if (!cleanUsername) {
      Alert.alert('Required Field', 'Please enter your username, email, or phone number.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/send-otp/', {
        identifier: cleanUsername,
        action: 'login',
      });
      setOtpSent(true);
      analytics.track('otp_sent', { action: 'login' });
      setOtpStatusMsg(res.data?.message || 'Verification OTP sent. Enter the 6-digit code:');
      setResendTimer(30);
      Alert.alert(
        'OTP Sent 📬',
        res.data?.message || 'Verification OTP sent to your registered WhatsApp & Email. Enter the code to verify & sign in.'
      );
    } catch (error) {
      const errStr = formatApiError(error, 'Could not send verification OTP.');
      const isRateLimited = error.response?.status === 429 || errStr.toLowerCase().includes('too many') || errStr.toLowerCase().includes('rate limit');
      if (isRateLimited) {
        Alert.alert(
          'Please Wait',
          'Too many OTP requests. Please wait a minute before requesting another code.',
          [{ text: 'OK' }]
        );
        return;
      }
      const isNotFound = error.response?.status === 404 || error.response?.data?.code === 'ACCOUNT_NOT_FOUND';
      if (isNotFound) {
        Alert.alert(
          'Account Not Found',
          error.response?.data?.error || 'No account found with this identifier. Please create an account to get started.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Create Account',
              onPress: () => navigation.navigate('Register', {
                email: cleanUsername.includes('@') ? cleanUsername : '',
                phone: !cleanUsername.includes('@') && cleanUsername.replace('+', '').match(/^\d+$/) ? cleanUsername : '',
              }),
            },
          ]
        );
      } else {
        Alert.alert('Error Sending OTP', errStr);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOTP = async () => {
    const cleanUsername = sanitizeInput(username).trim();
    const cleanOtp = otp.trim();

    if (!cleanOtp || cleanOtp.length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/api/auth/login-otp/', {
        identifier: cleanUsername,
        otp: cleanOtp,
      });
      const { token, user_id, username: apiUsername } = response.data;
      await recordLoginAttempt(true);
      await saveAuthData(token, user_id, apiUsername || cleanUsername);
      DeviceEventEmitter.emit('AUTH_STATE_CHANGED', true);
      analytics.track('otp_verified', { action: 'login' });
      analytics.track('login_otp_success', { user_id });

      const userTourKey = `@has_seen_tour_user_${user_id}`;
      const hasSeen = await AsyncStorage.getItem(userTourKey);
      if (!hasSeen) {
        await AsyncStorage.setItem('pending_onboarding_tour', 'true');
      }
      navigation.replace('MainTabs', { isNewUser: !hasSeen, showTour: !hasSeen });
    } catch (error) {
      analytics.track('login_failed', {
        method: 'otp',
        reason: error.response?.data?.code || String(error.response?.status || 'network'),
      });
      console.warn('Login OTP error:', error);
      Alert.alert('Verification Failed', formatApiError(error, 'Invalid or expired OTP code.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            {/* Top Navigation Row */}
            <View style={styles.topNavRow}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => navigation.goBack()}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityLabel="Go back"
              >
                <Ionicons name="chevron-back" size={24} color="#111827" />
              </TouchableOpacity>
            </View>

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.logoSmall}>
                <Logo size={0.34} circle={true} showText={false} />
              </View>
              <Text style={styles.title}>Welcome Back</Text>
              <Text style={styles.subtitle}>Sign in to your account</Text>
            </View>

            {/* Form */}
            <View style={styles.formSection}>
              {/* Login Method Toggle - Sleek & Symmetrical */}
              <View style={styles.methodToggleWrap}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.methodTab, loginMethod === 'password' && styles.methodTabActive]}
                  onPress={() => { setLoginMethod('password'); setOtpSent(false); }}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={15}
                    color={loginMethod === 'password' ? '#7C3AED' : '#6B7280'}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.methodTabText, loginMethod === 'password' && styles.methodTabTextActive]}>
                    Password
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.methodTab, loginMethod === 'otp' && [styles.methodTabActive, styles.methodTabActiveOtp]]}
                  onPress={() => setLoginMethod('otp')}
                >
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={15}
                    color={loginMethod === 'otp' ? '#059669' : '#6B7280'}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.methodTabText, loginMethod === 'otp' && { color: '#059669', fontWeight: '700' }]}>
                    Instant OTP
                  </Text>
                </TouchableOpacity>
              </View>

            {loginMethod === 'otp' ? (
              <>
                <Text style={styles.label}>USERNAME, EMAIL OR PHONE</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. user@gmail.com or 9876543210"
                  placeholderTextColor="#9CA3AF"
                  value={username}
                  onChangeText={(val) => { setUsername(val); if (otpSent) setOtpSent(false); }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                />

                {otpSent ? (
                  <>
                    <View style={styles.otpBanner}>
                      <Ionicons name="checkmark-circle" size={16} color="#10B981" style={{ marginRight: 6 }} />
                      <Text style={styles.otpBannerText}>
                        {otpStatusMsg || 'Verification OTP sent. Enter 6-digit code:'}
                      </Text>
                    </View>

                    <Text style={styles.label}>6-DIGIT VERIFICATION CODE</Text>
                    <TextInput
                      style={[styles.input, { textAlign: 'center', fontSize: 18, letterSpacing: 6, fontWeight: '700' }]}
                      placeholder="••••••"
                      placeholderTextColor="#9CA3AF"
                      value={otp}
                      onChangeText={setOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoFocus
                    />

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <TouchableOpacity
                        onPress={() => setOtpSent(false)}
                        disabled={loading} activeOpacity={0.75}>
                        <Text style={{ color: '#6B7280', fontSize: 14, fontWeight: '600' }}>← Change Input</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handleSendLoginOTP}
                        disabled={loading || resendTimer > 0} activeOpacity={0.75}>
                        <Text style={{ color: resendTimer > 0 ? '#9CA3AF' : '#10B981', fontSize: 14, fontWeight: '700' }}>
                          {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={handleVerifyLoginOTP}
                      disabled={loading || googleLoading}
                    >
                      <LinearGradient
                        colors={['#10B981', '#059669']}
                        style={[styles.button, loading && { opacity: 0.8 }]}
                      >
                        {loading ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name="shield-checkmark" size={18} color="#fff" style={{ marginRight: 8 }} />
                            <Text style={styles.buttonText}>Verify & Sign In</Text>
                          </View>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.otpHelperBox}>
                      <Ionicons name="information-circle-outline" size={16} color="#059669" style={{ marginRight: 6 }} />
                      <Text style={styles.otpHelperText}>
                        We&apos;ll send an OTP to your WhatsApp & Email to verify and log you in simultaneously.
                      </Text>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={handleSendLoginOTP}
                      disabled={loading || googleLoading}
                    >
                      <LinearGradient
                        colors={['#10B981', '#059669']}
                        style={[styles.button, loading && { opacity: 0.8 }]}
                      >
                        {loading ? (
                          <ActivityIndicator color="#fff" size="small" />
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name="send" size={16} color="#fff" style={{ marginRight: 8 }} />
                            <Text style={styles.buttonText}>Send Verification OTP</Text>
                          </View>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </>
                )}
              </>
            ) : (
              <>
                <Text style={styles.label}>USERNAME, EMAIL OR PHONE</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your identifier"
                  placeholderTextColor="#9CA3AF"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Text style={styles.label}>PASSWORD</Text>
                <View style={styles.passwordRow}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="••••••••"
                    placeholderTextColor="#9CA3AF"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn} activeOpacity={0.75}>
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#9CA3AF" />
                  </TouchableOpacity>
                </View>

                <View style={{alignItems: 'flex-end', marginTop: -4, marginBottom: 4}}>
                  <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} activeOpacity={0.75}>
                    <Text style={{color: '#FF6B35', fontSize: 14, fontWeight: '600'}}>Forgot Password?</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleLogin}
                  disabled={loading || googleLoading}
                >
                  <LinearGradient
                    colors={['#7C3AED', '#6D28D9']}
                    style={[styles.button, loading && { opacity: 0.8 }]}
                  >
                    {loading ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={styles.buttonText}>Sign In</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </>
            )}

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign-In */}
            <GoogleSignInButton
              onPress={signInWithGoogle}
              loading={googleLoading}
              disabled={loading}
              title="Continue with Google"
            />
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Don&apos;t have an account? </Text>
            <TouchableOpacity onPress={() => navigation.replace('Register')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.linkText}>Create one</Text>
            </TouchableOpacity>
          </View>
          <ReportBugButton screen="Login" contact={username} style={{ marginTop: 10, marginBottom: 8 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Google Onboarding Profile Completion Modal */}
      <CompleteProfileModal
        visible={completeProfileVisible}
        userData={googleUserData}
        onComplete={() => {
          setCompleteProfileVisible(false);
          DeviceEventEmitter.emit('AUTH_STATE_CHANGED', true);
          navigation.replace('MainTabs');
        }}
        onCancel={() => setCompleteProfileVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ? RNStatusBar.currentHeight + 4 : 24) : 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 0,
    paddingBottom: Platform.OS === 'android' ? 12 : 8,
  },

  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 0,
    minHeight: 34,
  },

  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },

  header: {
    alignItems: 'center',
    marginBottom: 6,
    marginTop: -2,
  },
  logoSmall: {
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#111827',
    marginBottom: 1,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#6B7280',
    textAlign: 'center',
  },

  formSection: { gap: 8 },
  throttleBox: {
    backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: 12, padding: 8,
    borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)',
  },
  throttleText: { color: COLORS.red, fontSize: 12.5, textAlign: 'center' },
  label: { fontSize: 12, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: -6 },
  input: {
    backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16,
    color: '#111827', fontSize: 14.5, borderWidth: 1, borderColor: '#E5E7EB',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  passwordRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFFFF', borderRadius: 12,
    borderWidth: 1, borderColor: '#E5E7EB',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  passwordInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 16, color: '#111827', fontSize: 14.5 },
  eyeBtn: { padding: 10 },
  button: {
    height: 45, borderRadius: 12, justifyContent: 'center', alignItems: 'center',
    marginTop: 2,
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 4,
  },
  buttonText: { color: '#fff', fontSize: 14.5, fontWeight: 'bold' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 1,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    fontWeight: '700',
    color: '#9CA3AF',
    textTransform: 'uppercase',
  },

  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, paddingBottom: 2 },
  footerText: { color: '#6B7280', fontSize: 14.5 },
  linkText: { color: '#FF6B35', fontSize: 14.5, fontWeight: 'bold' },

  methodToggleWrap: {
    flexDirection: 'row',
    backgroundColor: '#EEF2F6',
    borderRadius: 12,
    padding: 3,
    marginBottom: 2,
  },
  methodTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  methodTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  methodTabActiveOtp: {
    shadowColor: '#10B981',
    shadowOpacity: 0.12,
  },
  methodTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  methodTabTextActive: {
    color: '#7C3AED',
    fontWeight: '700',
  },
  secureBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  secureBadgeText: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  otpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  otpBannerText: {
    color: '#065F46',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  otpHelperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  otpHelperText: {
    color: '#065F46',
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
});
