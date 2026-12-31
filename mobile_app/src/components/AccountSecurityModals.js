import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/config';
import { formatApiError } from '../utils/errors';
import { clearAuthData } from '../utils/auth';

export function ChangePasswordModal({ visible, onClose, onForgotPassword, isDark, colors }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!oldPassword || !newPassword) {
      Alert.alert('Required', 'Please enter your current and new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/api/auth/change-password/', {
        old_password: oldPassword,
        new_password: newPassword,
      });
      Alert.alert('Updated', res.data?.message || 'Password updated successfully.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose?.();
    } catch (err) {
      Alert.alert('Failed', formatApiError(err, 'Could not change password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
        <View style={[styles.sheet, isDark && { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, isDark && { color: colors.textPrimary }]}>Change Password</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close" activeOpacity={0.75}>
              <Ionicons name="close" size={22} color={isDark ? colors.textSecondary : '#64748B'} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>CURRENT PASSWORD</Text>
          <TextInput
            style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
            secureTextEntry
            value={oldPassword}
            onChangeText={setOldPassword}
            placeholder="Enter current password"
            placeholderTextColor="#94A3B8"
          />
          {onForgotPassword && (
            <TouchableOpacity
              onPress={onForgotPassword}
              style={{ alignSelf: 'flex-end', marginBottom: 4, paddingVertical: 2 }}
              accessibilityRole="button"
              accessibilityLabel="Forgot current password, reset via OTP"
            >
              <Text style={{ color: '#2563EB', fontSize: 12.5, fontWeight: '700' }}>
                Forgot current password? Reset via OTP
              </Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>NEW PASSWORD</Text>
          <TextInput
            style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Min 8 characters"
            placeholderTextColor="#94A3B8"
          />

          <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>CONFIRM NEW PASSWORD</Text>
          <TextInput
            style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter new password"
            placeholderTextColor="#94A3B8"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Update Password</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ChangePhoneModal({ visible, onClose, onUpdated, isDark, colors }) {
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 10) {
      Alert.alert('Invalid Number', 'Enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/api/auth/send-otp/', {
        phone_number: `91${digits}`,
        identifier: `91${digits}`,
        action: 'change_phone',
      });
      setStep(2);
      setCooldown(30);
      Alert.alert('OTP Sent', `Verification code sent to +91 ${digits}`);
    } catch (err) {
      Alert.alert('Failed', formatApiError(err, 'Could not send OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const verifyAndUpdate = async () => {
    if (otp.trim().length !== 6) {
      Alert.alert('Invalid OTP', 'Enter the 6-digit verification code.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    setLoading(true);
    try {
      const res = await api.post('/api/auth/change-phone/', {
        phone_number: `91${digits}`,
        otp: otp.trim(),
      });
      Alert.alert('Phone Updated', res.data?.message || 'Your mobile number has been verified.');
      setStep(1);
      setPhone('');
      setOtp('');
      onUpdated?.(res.data);
      onClose?.();
    } catch (err) {
      Alert.alert('Verification Failed', formatApiError(err, 'Invalid or expired OTP.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
        <View style={[styles.sheet, isDark && { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, isDark && { color: colors.textPrimary }]}>
              {step === 1 ? 'Change Mobile Number' : 'Verify New Number'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close" activeOpacity={0.75}>
              <Ionicons name="close" size={22} color={isDark ? colors.textSecondary : '#64748B'} />
            </TouchableOpacity>
          </View>

          {step === 1 ? (
            <>
              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>10-DIGIT MOBILE NUMBER</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={setPhone}
                placeholder="e.g. 9876543210"
                placeholderTextColor="#94A3B8"
              />
              <TouchableOpacity style={[styles.primaryBtn, loading && { opacity: 0.7 }]} onPress={sendOtp} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Send Verification OTP</Text>}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>6-DIGIT OTP</Text>
              <TextInput
                style={[styles.input, { textAlign: 'center', fontSize: 18, letterSpacing: 6 }, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={setOtp}
                placeholder="••••••"
                placeholderTextColor="#94A3B8"
              />
              <TouchableOpacity style={[styles.primaryBtn, loading && { opacity: 0.7 }]} onPress={verifyAndUpdate} disabled={loading}>
                {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Verify &amp; Save Number</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.linkBtn}
                disabled={loading || cooldown > 0}
                onPress={sendOtp} activeOpacity={0.75}>
                <Text style={[styles.linkText, cooldown > 0 && { color: '#94A3B8' }]}>
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ActiveSessionsModal({ visible, onClose, onLoggedOutAll, isDark, colors }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/auth/sessions/');
      setSessions(res.data?.sessions || []);
    } catch (err) {
      Alert.alert('Error', formatApiError(err, 'Could not load active sessions.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) loadSessions();
  }, [visible]);

  const handleRevoke = async (sessionId) => {
    try {
      await api.post(`/api/auth/sessions/${sessionId}/revoke/`);
      loadSessions();
    } catch (err) {
      Alert.alert('Error', formatApiError(err, 'Could not revoke session.'));
    }
  };

  const handleLogoutAll = () => {
    Alert.alert(
      'Logout from All Devices?',
      'This will sign out every active session including this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout All',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/api/auth/logout-all/');
              await clearAuthData();
              onClose?.();
              onLoggedOutAll?.();
            } catch (err) {
              Alert.alert('Error', formatApiError(err, 'Could not logout all devices.'));
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { maxHeight: '80%' }, isDark && { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, isDark && { color: colors.textPrimary }]}>Active Sessions</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close" activeOpacity={0.75}>
              <Ionicons name="close" size={22} color={isDark ? colors.textSecondary : '#64748B'} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color="#2563EB" style={{ marginVertical: 20 }} />
          ) : (
            <ScrollView style={{ maxHeight: 280 }}>
              {sessions.map((s) => (
                <View key={`${s.type}_${s.id}`} style={[styles.sessionRow, isDark && { borderBottomColor: colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sessionName, isDark && { color: colors.textPrimary }]}>
                      {s.device_name} {s.is_current ? '(This device)' : ''}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: '#64748B' }}>
                      {s.platform} • Last active {String(s.last_used_at || '').slice(0, 10)}
                    </Text>
                  </View>
                  {!s.is_current && (
                    <TouchableOpacity onPress={() => handleRevoke(s.id)} style={styles.revokeBtn} activeOpacity={0.75}>
                      <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>Revoke</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              {sessions.length === 0 && (
                <Text style={{ textAlign: 'center', color: '#64748B', marginVertical: 16 }}>
                  No active sessions found.
                </Text>
              )}
            </ScrollView>
          )}

          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#DC2626', marginTop: 14 }]} onPress={handleLogoutAll}>
            <Text style={styles.primaryText}>Logout from All Devices</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14.5,
    color: '#0F172A',
  },
  primaryBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 16,
    paddingVertical: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  linkBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 8,
  },
  linkText: {
    color: '#2563EB',
    fontSize: 14.5,
    fontWeight: '700',
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sessionName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  revokeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
});
