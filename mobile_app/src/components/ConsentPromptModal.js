import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ConsentPromptModal({ visible, onAccept, onViewPrivacy, onViewTerms }) {
  const [saving, setSaving] = useState(false);

  const handleAgree = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onAccept?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="shield-checkmark-outline" size={30} color="#2563EB" />
          </View>
          <Text style={styles.title}>Updated Privacy &amp; Terms</Text>
          <Text style={styles.body}>
            We&apos;ve updated our Privacy Policy and Terms of Service (v2026-12) to document how we protect your financial data, crash diagnostics, and AI receipt parsing.
          </Text>

          <View style={styles.linksRow}>
            <TouchableOpacity onPress={onViewTerms} style={styles.linkBtn} activeOpacity={0.75}>
              <Text style={styles.linkText}>Terms of Service</Text>
            </TouchableOpacity>
            <Text style={styles.dot}>•</Text>
            <TouchableOpacity onPress={onViewPrivacy} style={styles.linkBtn} activeOpacity={0.75}>
              <Text style={styles.linkText}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleAgree}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="I agree and continue" activeOpacity={0.75}>
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.primaryText}>I Agree &amp; Continue</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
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
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  linkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  linkText: {
    color: '#2563EB',
    fontSize: 14,
    fontWeight: '700',
  },
  dot: {
    color: '#94A3B8',
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 16,
    paddingVertical: 13,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});
