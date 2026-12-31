import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

export default function UndoToast({ visible, message = 'Expense deleted', onUndo, onDismiss }) {
  if (!visible) return null;

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.toast} accessibilityRole="alert">
        <Text style={styles.text} numberOfLines={1}>{message}</Text>
        <TouchableOpacity
          onPress={onUndo}
          style={styles.undoBtn}
          accessibilityRole="button"
          accessibilityLabel="Undo delete" activeOpacity={0.75}>
          <Text style={styles.undoText}>UNDO</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onDismiss} style={styles.closeBtn} accessibilityLabel="Dismiss" activeOpacity={0.75}>
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 92,
    zIndex: 9995,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 6,
    gap: 10,
  },
  text: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  undoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#2563EB',
  },
  undoText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '700',
  },
});
