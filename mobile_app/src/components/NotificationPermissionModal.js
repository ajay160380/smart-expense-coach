import React from 'react';
import { Modal, View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function NotificationPermissionModal({
  visible,
  permanentlyDenied,
  onAllow,
  onDismiss,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="notifications-outline" size={30} color="#2563EB" />
          </View>

          <Text style={styles.title}>
            {permanentlyDenied ? 'Notifications Disabled' : 'Stay on Top of Your Spending'}
          </Text>

          <Text style={styles.body}>
            {permanentlyDenied
              ? 'Notification permission was denied. You can enable it anytime in your device settings to receive budget alerts and bill reminders.'
              : 'Enable notifications for instant budget alerts, upcoming bill reminders, and daily expense summaries. You can turn this off anytime.'}
          </Text>

          {permanentlyDenied ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                Linking.openSettings().catch(() => {});
                onDismiss?.();
              }}
              accessibilityRole="button"
              accessibilityLabel="Open device settings"
            >
              <Text style={styles.primaryText}>Open Settings</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={onAllow}
              accessibilityRole="button"
              accessibilityLabel="Allow notifications" activeOpacity={0.75}>
              <Text style={styles.primaryText}>Enable Notifications</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Not now" activeOpacity={0.75}>
            <Text style={styles.secondaryText}>Not Now</Text>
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
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  body: {
    fontSize: 14.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 16,
    paddingVertical: 13,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 11,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
});
