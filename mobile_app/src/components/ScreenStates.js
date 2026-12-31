import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

export function ScreenLoadingSkeleton({ rows = 4 }) {
  const { isDark, colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const cardBg = colors.glass || (isDark ? colors.surface : '#FFFFFF');
  const barBg = isDark ? '#273549' : '#E2E8F0';

  return (
    <View style={styles.skeletonWrap} accessibilityLabel="Loading content">
      <Animated.View style={[styles.heroSkeleton, { backgroundColor: cardBg, opacity: pulse }]}>
        <View style={[styles.lineShort, { backgroundColor: barBg }]} />
        <View style={[styles.lineLarge, { backgroundColor: barBg }]} />
      </Animated.View>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View
          key={i}
          style={[styles.rowSkeleton, { backgroundColor: cardBg, opacity: pulse }]}
        >
          <View style={[styles.circle, { backgroundColor: barBg }]} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[styles.lineMedium, { backgroundColor: barBg }]} />
            <View style={[styles.lineShort, { backgroundColor: barBg }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

export function FadeInContent({ children, style }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(6)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, tension: 120, friction: 14, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

export function ScreenErrorState({
  title = 'Could not load data',
  message = 'Please check your internet connection and try again.',
  onRetry,
  retryLabel = 'Retry',
}) {
  const { isDark, colors } = useTheme();

  return (
    <View
      style={[
        styles.errorCard,
        {
          backgroundColor: isDark ? colors.surface : '#FFFFFF',
          borderColor: isDark ? colors.border : '#FEE2E2',
        },
      ]}
      accessibilityRole="alert"
    >
      <View style={styles.errorIconWrap}>
        <Ionicons name="alert-circle-outline" size={28} color="#DC2626" />
      </View>
      <Text style={[styles.errorTitle, { color: isDark ? colors.textPrimary : '#0F172A' }]}>
        {title}
      </Text>
      <Text style={[styles.errorMessage, { color: isDark ? colors.textSecondary : '#64748B' }]}>
        {message}
      </Text>
      {typeof onRetry === 'function' && (
        <TouchableOpacity
          onPress={onRetry}
          style={styles.retryBtn}
          accessibilityRole="button"
          accessibilityLabel={retryLabel} activeOpacity={0.75}>
          <Ionicons name="refresh" size={16} color="#FFFFFF" />
          <Text style={styles.retryBtnText}>{retryLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: {
    padding: 16,
    gap: 12,
  },
  heroSkeleton: {
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  rowSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  circle: {
    width: 42,
    height: 42,
    borderRadius: 16,
  },
  lineLarge: {
    height: 24,
    width: '60%',
    borderRadius: 8,
  },
  lineMedium: {
    height: 14,
    width: '72%',
    borderRadius: 7,
  },
  lineShort: {
    height: 11,
    width: '40%',
    borderRadius: 6,
  },
  errorCard: {
    margin: 16,
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  errorIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 14.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    minHeight: 44,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
