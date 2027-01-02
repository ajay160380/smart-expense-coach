import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

export default function DashboardDock({ activeTab = 'Home', bottomInset, isDark, colors, onHome, onHistory, onInsights, onProfile, onAdd }) {
  const { width } = useWindowDimensions();
  const small = width < 360;
  const items = [
    ['Home', 'home', onHome],
    ['Activity', 'receipt-outline', onHistory],
    ['Insights', 'pie-chart-outline', onInsights],
    ['Profile', 'person-outline', onProfile],
  ];
  return (
    <View style={[styles.wrapper, { paddingBottom: Math.max(bottomInset, 16) }]}>
      <View style={[styles.bar, styles.shadow, { backgroundColor: isDark ? colors.surface : '#FFFFFF' }]}>
        {items.map(([label, icon, action]) => {
          const active = label === activeTab;
          const color = active ? (isDark ? '#94FBD1' : '#00572D') : (isDark ? colors.textPrimary : '#151716');
          return (
            <TouchableOpacity key={label} onPress={action} accessibilityRole="tab"
              accessibilityState={{ selected: active }} accessibilityLabel={label}
              activeOpacity={0.75}
              style={[styles.tab, active && { backgroundColor: isDark ? '#17563D' : '#DCFCED' }]}>
              <Ionicons name={icon} color={color} size={small ? 20 : 22} />
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}
                style={{ color, fontWeight: active ? '700' : '500', fontSize: small ? 10.5 : 12 }}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add a new expense" onPress={onAdd} activeOpacity={0.85} style={styles.shadow}>
        <LinearGradient colors={['#078449', '#004927']} style={styles.add}>
          <Ionicons name="add" size={33} color="#FFFFFF" />
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingTop: 6, paddingHorizontal: 15, flexDirection: 'row', gap: 11, alignItems: 'center' },
  bar: { flex: 1, flexDirection: 'row', borderRadius: 32, padding: 4, borderWidth: 1, borderColor: '#72827A21' },
  shadow: { borderRadius: 32, shadowColor: '#082B1A', shadowOpacity: 0.17, shadowRadius: 15,
    shadowOffset: { width: 0, height: 5 }, elevation: 8, backgroundColor: '#075D37' },
  tab: { flex: 1, height: 50, gap: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 30 },
  add: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
