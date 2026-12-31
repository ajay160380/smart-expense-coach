import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';

/**
 * Subtle non-interactive ambient light glow layer behind app screens
 * for layered depth in both light and dark modes.
 */
export default function AmbientBackground() {
  const { isDark, colors } = useTheme();
  const topGlow = colors?.ambientTop || (isDark ? 'rgba(59, 130, 246, 0.22)' : 'rgba(37, 99, 235, 0.14)');
  const bottomGlow = colors?.ambientBottom || (isDark ? 'rgba(139, 92, 246, 0.16)' : 'rgba(56, 189, 248, 0.12)');

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[topGlow, 'transparent']}
        start={{ x: 0.85, y: 0 }}
        end={{ x: 0.2, y: 0.7 }}
        style={styles.topOrb}
      />
      <LinearGradient
        colors={['transparent', bottomGlow]}
        start={{ x: 0.8, y: 0.2 }}
        end={{ x: 0.1, y: 1 }}
        style={styles.bottomOrb}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topOrb: {
    position: 'absolute',
    top: -80,
    right: -64,
    width: 320,
    height: 320,
    borderRadius: 160,
  },
  bottomOrb: {
    position: 'absolute',
    bottom: -96,
    left: -80,
    width: 344,
    height: 344,
    borderRadius: 172,
  },
});
