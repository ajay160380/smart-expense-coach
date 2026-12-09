import React, { useState } from 'react';
import {
  TouchableOpacity,
  Text,
  Modal,
  View,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/config';
import { CURRENT_APP_VERSION } from '../utils/versionCheck';

const SUPPORT_WA_NUMBER = '917905398965';

export default function ReportBugButton({
  screen = 'Auth',
  errorMessage = '',
  contact = '',
  style,
}) {
  const [modalVisible, setModalVisible] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const buildSummaryText = () => {
    const parts = [
      `🐞 *Bug Report (${screen})*`,
      `Platform: ${Platform.OS} v${CURRENT_APP_VERSION}`,
      contact ? `User/Contact: ${contact}` : null,
      errorMessage ? `Error: ${errorMessage}` : null,
      note.trim() ? `Note: ${note.trim()}` : null,
    ].filter(Boolean);
    return parts.join('\n');
  };

  const openWhatsAppFallback = async () => {
    const text = encodeURIComponent(buildSummaryText());
    const url = `https://wa.me/${SUPPORT_WA_NUMBER}?text=${text}`;
    try {
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert('WhatsApp Unavailable', `Please message +${SUPPORT_WA_NUMBER} on WhatsApp.`);
    }
  };

  const handleSend = async () => {
    setSending(true);
    try {
      await api.post(
        '/api/report-auth-bug/',
        {
          screen,
          error_message: errorMessage || 'User reported an issue',
          contact: contact || 'N/A',
          note: note.trim(),
          platform: Platform.OS,
          app_version: CURRENT_APP_VERSION,
        },
        { timeout: 8000 }
      );
      setModalVisible(false);
      setNote('');
      Alert.alert('Report Sent ✅', 'Your issue details have been sent to support on WhatsApp.');
    } catch (err) {
      setModalVisible(false);
      Alert.alert(
        'Open WhatsApp',
        'Direct send failed. Tap Open WhatsApp to send your report directly.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open WhatsApp', onPress: openWhatsAppFallback },
        ]
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => setModalVisible(true)}
        activeOpacity={0.75}
        style={[styles.btn, style]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="bug-outline" size={13} color="#EF4444" />
        <Text style={styles.btnText}>Report Bug</Text>
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <Ionicons name="bug" size={18} color="#EF4444" />
                <Text style={styles.title}>Report {screen} Issue</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {Boolean(errorMessage) && (
              <View style={styles.errorBox}>
                <Text style={styles.errorLabel}>Captured Error:</Text>
                <Text style={styles.errorVal} numberOfLines={3}>
                  {errorMessage}
                </Text>
              </View>
            )}

            <TextInput
              style={styles.input}
              placeholder="Describe the issue you're facing (optional)"
              placeholderTextColor="#94A3B8"
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={300}
            />

            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.waBtn}
                onPress={() => {
                  setModalVisible(false);
                  openWhatsAppFallback();
                }}
              >
                <Ionicons name="logo-whatsapp" size={15} color="#16A34A" />
                <Text style={styles.waBtnText}>WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sendBtn, sending && { opacity: 0.65 }]}
                onPress={handleSend}
                disabled={sending}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.sendBtnText}>Send Report</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.22)',
  },
  btnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#EF4444',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#991B1B',
    marginBottom: 2,
  },
  errorVal: {
    fontSize: 12,
    color: '#DC2626',
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    minHeight: 68,
    textAlignVertical: 'top',
    fontSize: 13,
    color: '#0F172A',
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  waBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
  },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    minWidth: 100,
    alignItems: 'center',
  },
  sendBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
