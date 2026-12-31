import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { downloadAndInstallLatestApk } from '../utils/versionCheck';

export default function RemoteGateModal({ remoteConfig, onRetry }) {
  if (!remoteConfig) return null;

  const { maintenanceMode, maintenanceMessage, forceUpdate, latestVersion, apkUrl } = remoteConfig;
  if (!maintenanceMode && !forceUpdate) return null;

  const isMaintenance = Boolean(maintenanceMode);

  return (
    <View style={styles.overlay} accessibilityRole="alert">
      <View style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: isMaintenance ? '#FEF3C7' : '#DBEAFE' }]}>
          <Ionicons
            name={isMaintenance ? 'construct-outline' : 'cloud-download-outline'}
            size={34}
            color={isMaintenance ? '#D97706' : '#2563EB'}
          />
        </View>

        <Text style={styles.title}>
          {isMaintenance ? 'Scheduled Maintenance' : 'Update Required'}
        </Text>

        <Text style={styles.message}>
          {isMaintenance
            ? maintenanceMessage || 'We are upgrading our servers. Please try again shortly.'
            : `Please update to v${latestVersion || 'latest'} to continue using Expense Tracker safely.`}
        </Text>

        {!isMaintenance && (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => downloadAndInstallLatestApk(apkUrl)}
            accessibilityRole="button"
            accessibilityLabel="Update App Now" activeOpacity={0.75}>
            <Ionicons name="download-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Update Now</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Check again" activeOpacity={0.75}>
          <Text style={styles.secondaryBtnText}>Check Again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 9999,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 21,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    borderRadius: 16,
    paddingVertical: 13,
    minHeight: 46,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 12,
    minHeight: 44,
    backgroundColor: '#F1F5F9',
  },
  secondaryBtnText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
  },
});
