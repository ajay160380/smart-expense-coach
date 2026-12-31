import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  downloadAndInstallLatestApk,
  CURRENT_APP_VERSION,
} from '../utils/versionCheck';
import {
  checkForUpdatesUnified,
  fetchPendingOtaUpdate,
  applyOtaUpdateSafely,
} from '../utils/updates';

export default function UpdateCheckModal({ visible, onClose, initialApkInfo = null }) {
  const [phase, setPhase] = useState('checking'); // checking | ota_available | downloading | apk_available | up_to_date | error
  const [apkInfo, setApkInfo] = useState(initialApkInfo);
  const [statusNote, setStatusNote] = useState('Checking for latest updates...');

  const runCheck = async () => {
    setPhase('checking');
    setStatusNote('Checking for latest updates...');
    try {
      const { otaAvailable, apkInfo: nextApk, error } = await checkForUpdatesUnified();
      if (error) {
        setPhase('error');
        setStatusNote('Could not reach update server. Please try again.');
        return;
      }

      if (otaAvailable) {
        setPhase('ota_available');
        setStatusNote('A live update is ready to download and apply.');
        return;
      }

      if (nextApk?.hasUpdate) {
        setApkInfo(nextApk);
        setPhase('apk_available');
        setStatusNote(`New version v${nextApk.latestVersion} is ready to install.`);
        return;
      }

      setPhase('up_to_date');
      setStatusNote(`You are on the latest version (v${CURRENT_APP_VERSION}).`);
    } catch (e) {
      setPhase('error');
      setStatusNote('Could not reach update server. Please try again.');
    }
  };

  useEffect(() => {
    if (visible) {
      if (initialApkInfo?.hasUpdate) {
        setApkInfo(initialApkInfo);
        setPhase('apk_available');
        setStatusNote(`New version v${initialApkInfo.latestVersion} is ready to install.`);
      } else {
        runCheck();
      }
    }
  }, [visible]);

  const handleInstallOta = async () => {
    setPhase('downloading');
    setStatusNote('Downloading update...');
    const downloaded = await fetchPendingOtaUpdate();
    if (!downloaded) {
      setPhase('error');
      setStatusNote('Download failed. Please check your internet and retry.');
      return;
    }
    setStatusNote('Applying update & restarting...');
    setTimeout(async () => {
      const reloaded = await applyOtaUpdateSafely();
      if (!reloaded) {
        setPhase('error');
        setStatusNote('Downloaded! Please close and reopen the app to apply.');
      }
    }, 200);
  };

  if (!visible) return null;

  const isBusy = phase === 'checking' || phase === 'downloading';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isBusy && onClose) onClose();
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            {isBusy ? (
              <ActivityIndicator size="large" color="#2563EB" />
            ) : phase === 'up_to_date' ? (
              <Ionicons name="checkmark-circle" size={44} color="#10B981" />
            ) : phase === 'error' ? (
              <Ionicons name="cloud-offline" size={44} color="#EF4444" />
            ) : (
              <Ionicons name="rocket" size={42} color="#2563EB" />
            )}
          </View>

          <Text style={styles.title}>
            {phase === 'checking' && 'Checking for Updates'}
            {phase === 'downloading' && 'Updating App...'}
            {phase === 'ota_available' && 'Update Available! 🚀'}
            {phase === 'apk_available' && `New APK v${apkInfo?.latestVersion || ''}`}
            {phase === 'up_to_date' && 'App Up to Date! 🎉'}
            {phase === 'error' && 'Update Check Failed'}
          </Text>

          <Text style={styles.subtitle}>{statusNote}</Text>

          {!isBusy && (
            <View style={styles.actions}>
              {phase === 'ota_available' && (
                <>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} activeOpacity={0.75}>
                    <Text style={styles.secondaryText}>Later</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleInstallOta} activeOpacity={0.75}>
                    <Text style={styles.primaryText}>Update &amp; Restart</Text>
                  </TouchableOpacity>
                </>
              )}

              {phase === 'apk_available' && (
                <>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} activeOpacity={0.75}>
                    <Text style={styles.secondaryText}>Later</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => {
                      onClose?.();
                      downloadAndInstallLatestApk(apkInfo?.apkUrl);
                    }}
                  >
                    <Text style={styles.primaryText}>Download APK</Text>
                  </TouchableOpacity>
                </>
              )}

              {phase === 'up_to_date' && (
                <TouchableOpacity style={styles.primaryBtn} onPress={onClose} activeOpacity={0.75}>
                  <Text style={styles.primaryText}>OK</Text>
                </TouchableOpacity>
              )}

              {phase === 'error' && (
                <>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} activeOpacity={0.75}>
                    <Text style={styles.secondaryText}>Close</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.primaryBtn} onPress={runCheck} activeOpacity={0.75}>
                    <Text style={styles.primaryText}>Retry</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    width: '100%',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    alignItems: 'center',
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
