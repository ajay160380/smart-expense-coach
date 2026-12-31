/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — REGISTER SCREEN (COMPACT, NO SCROLL)
 * Clean single-screen registration with OTP Verification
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
import { sanitizeInput, checkPasswordStrength, saveAuthData } from '../utils/auth';
import { COLORS } from '../utils/theme';
import { validateUsername, validateEmail, validatePhone, validatePassword } from '../utils/validation';
import { formatApiError } from '../utils/errors';
import analytics from '../utils/analytics';

export default function RegisterScreen({ navigation, route }) {
  const initialEmail = route?.params?.email || '';
  const initialUsername = route?.params?.name ? route.params.name.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20) : '';
  const initialPhone = route?.params?.phone || '';

  const [username, setUsername] = useState(initialUsername);
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const [completeProfileVisible, setCompleteProfileVisible] = useState(false);
  const [googleUserData, setGoogleUserData] = useState(null);
  
  useEffect(() => {
    if (route?.params?.email) setEmail(route.params.email);
    if (route?.params?.phone) setPhone(route.params.phone);
    if (route?.params?.name) {
      setUsername(route.params.name.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 20));
    }
  }, [route?.params]);
  
  // OTP States
  const [step, setStep] = useState(1); // 1 = Details, 2 = OTP
  const [otp, setOtp] = useState('');

  const { signInWithGoogle, loading: googleLoading } = useGoogleAuth({
    mode: 'register',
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
      console.warn('Google sign-up error:', err);
    },
  });
  const [loading, setLoading] = useState(false);

  const pwStrength = checkPasswordStrength(password);
  const passwordsMatch = password && confirmPassword && password === confirmPassword;
  const passwordsMismatch = confirmPassword && password !== confirmPassword;

  const handleSendOTP = async () => {
    const userCheck = validateUsername(username);
    if (!userCheck.isValid) { Alert.alert('Invalid Username', userCheck.error); return; }

    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.isValid) { Alert.alert('Invalid Phone', phoneCheck.error); return; }

    if (email.trim()) {
      const emailCheck = validateEmail(email.trim());
      if (!emailCheck.isValid) { Alert.alert('Invalid Email', emailCheck.error); return; }
    }

    const passCheck = validatePassword(password, confirmPassword);
    if (!passCheck.isValid) { Alert.alert('Password Error', passCheck.error); return; }
    if (!consentAccepted) {
      Alert.alert('Consent Required', 'Please accept the Terms of Service and Privacy Policy to create an account.');
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const phoneVal = phoneCheck.value;
      const res = await api.post('/api/auth/send-otp/', {
        identifier: phoneVal,
        phone_number: phoneVal,
        email: cleanEmail,
        action: 'register'
      });
      const destText = cleanEmail ? `WhatsApp (${phoneVal}) & Email (${cleanEmail})` : `WhatsApp (${phoneVal})`;
      Alert.alert('OTP Sent 📬', res.data?.message || `Verification code sent to ${destText}. Please enter the OTP.`);
      analytics.track('otp_sent', { action: 'register' });
      setResendCooldown(30);
      setOtp('');
      setStep(2);
    } catch (error) {
      const errStr = formatApiError(error);
      const isRateLimited = error.response?.status === 429 || errStr.toLowerCase().includes('too many') || errStr.toLowerCase().includes('rate limit');
      if (isRateLimited) {
        Alert.alert(
          'Please Wait',
          'Too many OTP requests. Please wait a minute before trying again.',
          [{ text: 'OK' }]
        );
        return;
      }
      Alert.alert('Error', errStr);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!otp || otp.trim().length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter a valid 6-digit verification code.');
      return;
    }
    
    const userCheck = validateUsername(username);
    const phoneCheck = validatePhone(phone);
    const cleanEmail = email.trim();

    setLoading(true);
    try {
      await api.post('/api/register/', {
        username: userCheck.value,
        phone_number: phoneCheck.value,
        email: cleanEmail,
        password: password,
        otp: otp.trim(),
        consent_accepted: true,
        consent_version: '2026-12',
      });
      analytics.track('otp_verified', { action: 'register' });

      const loginRes = await api.post('/api/login/', {
        username: userCheck.value,
        password: password,
      });

      const { token, user_id } = loginRes.data;
      await saveAuthData(token, user_id, userCheck.value);
      DeviceEventEmitter.emit('AUTH_STATE_CHANGED', true);
      analytics.track('register_success', { user_id, has_email: !!cleanEmail });
      await AsyncStorage.setItem('pending_onboarding_tour', 'true');
      navigation.replace('MainTabs', { isNewUser: true, showTour: true });
    } catch (error) {
      Alert.alert('Registration Failed', formatApiError(error));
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
                onPress={() => {
                  if (step === 2) setStep(1);
                  else navigation.goBack();
                }}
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
              <Text style={styles.title}>Create Account</Text>
              <Text style={styles.subtitle}>Join Expense Tracker — it&apos;s free!</Text>
            </View>

            {/* Form */}
            <View style={styles.formSection}>
              {step === 1 ? (
                <>
                  {/* Google Sign-In at TOP (1-Tap & Instant) */}
                  <GoogleSignInButton
                    onPress={signInWithGoogle}
                    loading={googleLoading}
                    disabled={loading}
                    title="Sign up with Google"
                  />

                  {/* Divider */}
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>OR SIGN UP WITH DETAILS</Text>
                    <View style={styles.dividerLine} />
                  </View>

                  <Text style={styles.label}>USERNAME</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Choose a username"
                    placeholderTextColor="#9CA3AF"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={50}
                  />

                  <Text style={styles.label}>WHATSAPP NUMBER</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter your 10-digit number"
                    placeholderTextColor="#9CA3AF"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    maxLength={15}
                  />

                  <Text style={styles.label}>EMAIL ADDRESS (OPTIONAL)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="you@gmail.com (for verification)"
                    placeholderTextColor="#9CA3AF"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.label}>PASSWORD</Text>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="Min 6 characters"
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

                  {/* Password Strength */}
                  {password.length > 0 && (
                    <View style={styles.strengthRow}>
                      <View style={styles.strengthBg}>
                        <View style={[styles.strengthFill, { width: `${(pwStrength.score / 4) * 100}%`, backgroundColor: pwStrength.color }]} />
                      </View>
                      <Text style={[styles.strengthLabel, { color: pwStrength.color }]}>{pwStrength.label}</Text>
                    </View>
                  )}

                  <Text style={styles.label}>CONFIRM PASSWORD</Text>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="Re-enter password"
                      placeholderTextColor="#9CA3AF"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                    />
                    {confirmPassword.length > 0 && (
                      <View style={styles.matchIcon}>
                        <Ionicons
                          name={passwordsMatch ? 'checkmark-circle' : 'close-circle'}
                          size={20}
                          color={passwordsMatch ? COLORS.green : COLORS.red}
                        />
                      </View>
                    )}
                  </View>
                  {passwordsMismatch && <Text style={styles.mismatchText}>Passwords don't match</Text>}

                  {/* Interactive Consent Checkbox */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setConsentAccepted((prev) => !prev)}
                    style={{ marginTop: 4, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 4 }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: consentAccepted }}
                    accessibilityLabel="Accept Terms and Privacy Policy"
                  >
                    <Ionicons
                      name={consentAccepted ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={consentAccepted ? '#2563EB' : '#9CA3AF'}
                    />
                    <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                      <Text style={{ fontSize: 12, color: '#6B7280' }}>I agree to the </Text>
                      <TouchableOpacity onPress={() => navigation.navigate('Terms')} activeOpacity={0.75}>
                        <Text style={{ fontSize: 12, color: '#FF6B35', fontWeight: '600' }}>Terms</Text>
                      </TouchableOpacity>
                      <Text style={{ fontSize: 12, color: '#6B7280' }}> &amp; </Text>
                      <TouchableOpacity onPress={() => navigation.navigate('PrivacyPolicy')} activeOpacity={0.75}>
                        <Text style={{ fontSize: 12, color: '#FF6B35', fontWeight: '600' }}>Privacy Policy</Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity activeOpacity={0.85} onPress={handleSendOTP} disabled={loading || googleLoading}>
                    <LinearGradient
                      colors={['#2563EB', '#1D4ED8']}
                      style={[styles.button, loading && { opacity: 0.8 }]}
                    >
                      {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.buttonText}>Send OTP</Text>}
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.label}>ENTER 6-DIGIT OTP</Text>
                  <Text style={{fontSize: 14, color: '#6B7280', marginBottom: 10}}>
                    Sent to {phone}
                  </Text>
                  <TextInput
                    style={[styles.input, {fontSize: 28, textAlign: 'center', letterSpacing: 4}]}
                    placeholder="------"
                    placeholderTextColor="#9CA3AF"
                    value={otp}
                    onChangeText={setOtp}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  
                  <TouchableOpacity activeOpacity={0.85} onPress={handleRegister} disabled={loading} style={{marginTop: 10}}>
                    <LinearGradient
                      colors={['#2563EB', '#1D4ED8']}
                      style={[styles.button, loading && { opacity: 0.8 }]}
                    >
                      {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.buttonText}>Verify & Sign Up</Text>}
                    </LinearGradient>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    onPress={handleSendOTP}
                    disabled={loading || resendCooldown > 0}
                    style={{alignItems: 'center', marginTop: 15}}
                  >
                    <Text style={[styles.linkText, resendCooldown > 0 && { color: '#9CA3AF' }]}>
                      {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            {/* Footer */}
            {step === 1 && (
              <View style={styles.footer}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <TouchableOpacity onPress={() => navigation.replace('Login')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Text style={styles.linkText}>Log in</Text>
                </TouchableOpacity>
              </View>
            )}
            <ReportBugButton screen="Register" contact={phone || email || username} style={{ marginTop: 10, marginBottom: 8 }} />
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

  header: { alignItems: 'center', marginBottom: 6, marginTop: -2 },
  logoSmall: { marginBottom: 2 },
  title: { fontSize: 18, fontWeight: '900', color: '#111827', marginBottom: 1, textAlign: 'center' },
  subtitle: { fontSize: 12.5, color: '#6B7280', textAlign: 'center' },

  formSection: { gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: -4 },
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
  matchIcon: { padding: 10 },
  strengthRow: { flexDirection: 'row', alignItems: 'center', marginTop: -4 },
  strengthBg: { flex: 1, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, overflow: 'hidden', marginRight: 10 },
  strengthFill: { height: '100%', borderRadius: 2 },
  strengthLabel: { fontSize: 12, fontWeight: 'bold' },
  mismatchText: { color: COLORS.red, fontSize: 12, marginTop: -4 },
  button: {
    height: 45, borderRadius: 12, justifyContent: 'center', alignItems: 'center',
    marginTop: 2,
    shadowColor: '#2563EB', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 4,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 2,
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

  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 14, paddingBottom: 6 },
  footerText: { color: '#6B7280', fontSize: 14.5 },
  linkText: { color: '#FF6B35', fontSize: 14.5, fontWeight: 'bold' },
});
