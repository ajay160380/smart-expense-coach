/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — CONFIRM DELETE ACCOUNT MODAL
 * Prompts user to type "DELETE" to permanently erase their account.
 * Ultra-fast atomic execution (<1s), zero OTP delays, zero waiting.
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '../api/config';
import { clearAuthData, getToken } from '../utils/auth';
import { formatApiError } from '../utils/errors';
import { useTheme } from '../theme/ThemeContext';
import { SHADOW } from '../utils/theme';

export default function DeleteAccountModal({
  visible,
  onClose,
  navigation,
}) {
  const { isDark } = useTheme();
  const [confirmText, setConfirmText] = useState('');
  const [verifyMode, setVerifyMode] = useState('otp'); // 'otp' | 'password'
  const [otpCode, setOtpCode] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const inputRef = useRef(null);

  const isConfirmed =
    confirmText.trim().toUpperCase() === 'DELETE' &&
    (verifyMode === 'otp' ? otpCode.trim().length === 6 : accountPassword.length >= 1);

  useEffect(() => {
    if (visible) {
      setConfirmText('');
      setOtpCode('');
      setAccountPassword('');
      setOtpSent(false);
      setSendingOtp(false);
      setErrorMessage('');
      setLoading(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 150);
    }
  }, [visible]);

  const handleAutofill = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setConfirmText('DELETE');
    if (errorMessage) setErrorMessage('');
  };

  const handleSendDeleteOtp = async () => {
    if (sendingOtp || loading) return;
    setSendingOtp(true);
    setErrorMessage('');
    try {
      const token = await getToken();
      const res = await api.post(
        '/api/auth/send-delete-account-otp/',
        {},
        { headers: token ? { Authorization: `Token ${token}` } : {}, timeout: 15000 }
      );
      setOtpSent(true);
      Alert.alert(
        'OTP Sent',
        res.data?.message || 'A 6-digit verification code was sent to your registered WhatsApp / Email.'
      );
    } catch (err) {
      const msg = formatApiError(err, 'Could not send deletion OTP. You can switch to Password verification.');
      setErrorMessage(msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage('Please type "DELETE" exactly to confirm.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (verifyMode === 'otp' && otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the 6-digit deletion OTP.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (verifyMode === 'password' && !accountPassword) {
      setErrorMessage('Please enter your account password.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    if (loading) return;

    setLoading(true);
    setErrorMessage('');

    try {
      // 1. Get active token BEFORE clearing local auth
      const token = await getToken();

      // 2. Call backend deletion API with verified OTP or Password
      await api.post(
        '/api/auth/delete-account/',
        {
          confirmation: 'DELETE',
          ...(verifyMode === 'otp' ? { otp: otpCode.trim() } : { password: accountPassword }),
        },
        {
          headers: token ? { Authorization: `Token ${token}` } : {},
          timeout: 15000,
        }
      );

      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {}

      // 3. Clear local auth and notify root router
      await clearAuthData();
      try {
        await AsyncStorage.clear();
      } catch (e) {}
      DeviceEventEmitter.emit('AUTH_STATE_CHANGED', false);

      onClose();

      Alert.alert(
        'Account Deleted',
        'Your account and all associated data have been permanently erased from the server.'
      );

      // 4. Safe navigation reset to Login screen
      try {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      } catch (navErr) {
        try {
          navigation.getParent()?.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        } catch (e2) {}
      }
    } catch (err) {
      console.error('Delete account error:', err);
      const errMsg = formatApiError(err, 'Failed to delete account from server. Please try again.');
      setErrorMessage(errMsg);
      Alert.alert('Deletion Error', errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.card, isDark && styles.cardDark]}>
          {/* Header Row with Danger Icon & Close Button */}
          <View style={styles.headerRow}>
            <View style={styles.iconCircle}>
              <Ionicons name="trash" size={24} color="#DC2626" />
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={[styles.closeBtn, isDark && styles.closeBtnDark]}
              disabled={loading}
            >
              <Ionicons name="close" size={20} color={isDark ? '#94A3B8' : '#64748B'} />
            </TouchableOpacity>
          </View>

          {/* Titles */}
          <Text style={[styles.title, isDark && styles.textLight]}>
            Delete Account Forever?
          </Text>
          <Text style={[styles.subtitle, isDark && styles.textMuted]}>
            This action is permanent and cannot be undone. All your expenses, budgets, savings goals, and history will be completely erased.
          </Text>

          {/* Instruction Card */}
          <View style={[styles.instructionBox, isDark && styles.instructionBoxDark]}>
            <View style={styles.instructionHeader}>
              <Ionicons name="alert-circle" size={16} color="#DC2626" style={{ marginRight: 6 }} />
              <Text style={[styles.instructionTitle, isDark && styles.textLight]}>
                CONFIRM DELETION
              </Text>
            </View>
            <Text style={[styles.instructionText, isDark && styles.textMuted]}>
              To confirm, please type <Text style={styles.boldKeyword}>DELETE</Text> in the box below:
            </Text>
            <TouchableOpacity
              style={styles.autofillChip}
              onPress={handleAutofill}
              activeOpacity={0.7}
              disabled={loading}
            >
              <Ionicons name="flash" size={12} color="#DC2626" style={{ marginRight: 4 }} />
              <Text style={styles.autofillChipText}>1-Tap Fill "DELETE"</Text>
            </TouchableOpacity>
          </View>

          {/* Error Banner */}
          {Boolean(errorMessage) && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color="#DC2626" style={{ marginRight: 6 }} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {/* Text Input for "DELETE" */}
          <View style={styles.inputContainer}>
            <TextInput
              ref={inputRef}
              style={[
                styles.textInput,
                isDark && styles.textInputDark,
                isConfirmed && styles.textInputConfirmed,
              ]}
              placeholder="Type DELETE"
              placeholderTextColor={isDark ? '#475569' : '#CBD5E1'}
              autoCapitalize="characters"
              autoCorrect={false}
              value={confirmText}
              onChangeText={(val) => {
                setConfirmText(val);
                if (errorMessage) setErrorMessage('');
              }}
              editable={!loading}
            />
          </View>

          {/* Identity Verification Method (OTP or Password) */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
            <TouchableOpacity
              onPress={() => { setVerifyMode('otp'); setErrorMessage(''); }}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: verifyMode === 'otp' ? 'rgba(220,38,38,0.12)' : (isDark ? '#0F172A' : '#F1F5F9'),
                borderWidth: 1,
                borderColor: verifyMode === 'otp' ? '#DC2626' : 'transparent',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: verifyMode === 'otp' ? '#DC2626' : (isDark ? '#94A3B8' : '#475569') }}>
                Verify via OTP
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setVerifyMode('password'); setErrorMessage(''); }}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: verifyMode === 'password' ? 'rgba(220,38,38,0.12)' : (isDark ? '#0F172A' : '#F1F5F9'),
                borderWidth: 1,
                borderColor: verifyMode === 'password' ? '#DC2626' : 'transparent',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: verifyMode === 'password' ? '#DC2626' : (isDark ? '#94A3B8' : '#475569') }}>
                Verify via Password
              </Text>
            </TouchableOpacity>
          </View>

          {verifyMode === 'otp' ? (
            <View style={{ marginBottom: 12 }}>
              <TouchableOpacity
                onPress={handleSendDeleteOtp}
                disabled={sendingOtp || loading}
                style={{
                  paddingVertical: 9,
                  paddingHorizontal: 12,
                  borderRadius: 10,
                  backgroundColor: isDark ? '#0F172A' : '#FEF2F2',
                  borderWidth: 1,
                  borderColor: 'rgba(220,38,38,0.35)',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#DC2626' }}>
                  {sendingOtp ? 'Sending OTP...' : (otpSent ? 'Resend Deletion OTP' : 'Send 6-Digit Deletion OTP')}
                </Text>
              </TouchableOpacity>
              <TextInput
                style={[styles.textInput, isDark && styles.textInputDark, { marginTop: 0 }]}
                placeholder="Enter 6-digit OTP"
                placeholderTextColor={isDark ? '#475569' : '#CBD5E1'}
                keyboardType="number-pad"
                maxLength={6}
                value={otpCode}
                onChangeText={(val) => {
                  setOtpCode(val.replace(/[^0-9]/g, ''));
                  if (errorMessage) setErrorMessage('');
                }}
                editable={!loading}
              />
            </View>
          ) : (
            <View style={{ marginBottom: 12 }}>
              <TextInput
                style={[styles.textInput, isDark && styles.textInputDark, { marginTop: 0 }]}
                placeholder="Enter your account password"
                placeholderTextColor={isDark ? '#475569' : '#CBD5E1'}
                secureTextEntry
                value={accountPassword}
                onChangeText={(val) => {
                  setAccountPassword(val);
                  if (errorMessage) setErrorMessage('');
                }}
                editable={!loading}
              />
            </View>
          )}

          {/* Delete Danger Button */}
          <TouchableOpacity
            style={[
              styles.deleteButton,
              (!isConfirmed || loading) && styles.disabledButton,
            ]}
            onPress={handleConfirmDelete}
            disabled={!isConfirmed || loading}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={isConfirmed ? ['#DC2626', '#B91C1C'] : ['#F87171', '#EF4444']}
              style={styles.gradientButton}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              {loading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.deleteButtonText}>Deleting Forever...</Text>
                </View>
              ) : (
                <View style={styles.loadingRow}>
                  <Ionicons name="trash-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.deleteButtonText}>
                    {isConfirmed ? 'Permanently Delete My Account' : 'Type DELETE to confirm'}
                  </Text>
                </View>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {/* Cancel Button */}
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={onClose}
            disabled={loading}
            activeOpacity={0.7}
          >
            <Text style={[styles.cancelBtnText, isDark && styles.textMuted]}>
              Cancel, Keep My Account
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.70)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(239, 68, 68, 0.30)',
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnDark: {
    backgroundColor: '#334155',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 19,
    marginBottom: 14,
  },
  textLight: {
    color: '#F8FAFC',
  },
  textMuted: {
    color: '#94A3B8',
  },
  instructionBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  instructionBoxDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.10)',
    borderColor: 'rgba(239, 68, 68, 0.28)',
  },
  instructionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  instructionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.8,
  },
  instructionText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 8,
  },
  boldKeyword: {
    fontWeight: '900',
    color: '#DC2626',
    letterSpacing: 1,
  },
  autofillChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  autofillChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 12,
    color: '#DC2626',
    flex: 1,
    fontWeight: '500',
  },
  inputContainer: {
    marginBottom: 16,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderWidth: 1.5,
    borderRadius: 14,
    height: 54,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 2,
  },
  textInputDark: {
    backgroundColor: '#0F172A',
    borderColor: 'rgba(239, 68, 68, 0.4)',
    color: '#F8FAFC',
  },
  textInputConfirmed: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
    color: '#DC2626',
  },
  deleteButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 10,
    ...SHADOW.medium,
  },
  disabledButton: {
    opacity: 0.5,
  },
  gradientButton: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
});
