/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — SUBSCRIPTIONS SCREEN
 * List, add, delete subscriptions with due-soon badges
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, KeyboardAvoidingView, ActivityIndicator, Image, StyleSheet, Dimensions, Platform, Alert, Animated, FlatList, Modal, Switch, Pressable, Keyboard, SectionList, DeviceEventEmitter, RefreshControl, Linking } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { GlassCard, GradientButton, EmptyState } from '../components/SharedComponents';
import { ScreenLoadingSkeleton, ScreenErrorState } from '../components/ScreenStates';





import { useFocusEffect } from '@react-navigation/native';
import api from '../api/config';
import { sanitizeInput, sanitizeAmount } from '../utils/auth';
import { COLORS, CAT_ICONS, RADIUS, getFallbackIcon, CAT_COLORS } from '../utils/theme';
import { useTheme } from '../theme/ThemeContext';

const SUB_CATEGORIES = ['entertainment', 'utilities', 'health', 'education', 'food', 'shopping', 'other'];

export default function SubscriptionsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // Form
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCategory, setSubCategory] = useState('entertainment');
  const [subDate, setSubDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const fetchSubs = async () => {
    setLoadError(false);
    try {
      const res = await api.get('/api/subscriptions/');
      setData(res.data);
    } catch (error) {
      console.error('Subscriptions fetch error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchSubs(); }, []));
  const onRefresh = () => { setRefreshing(true); fetchSubs(); };

  const handleAddSub = async () => {
    const name = sanitizeInput(subName).trim();
    const amount = parseFloat(subAmount);

    if (!name) { Alert.alert('Error', 'Subscription name required'); return; }
    if (!amount || amount <= 0) { Alert.alert('Error', 'Valid amount required'); return; }
    if (!subDate) { Alert.alert('Error', 'Next billing date required (YYYY-MM-DD)'); return; }

    setSubmitting(true);
    try {
      // Using form-data POST to add_subscription (Django form view)
      const formData = new FormData();
      formData.append('name', name);
      formData.append('amount', amount.toString());
      formData.append('category', subCategory);
      formData.append('next_billing_date', subDate);

      await api.post('/api/subscriptions/', {
        name,
        amount,
        category: subCategory,
        next_billing_date: subDate,
      });
      setShowAddModal(false);
      resetForm();
      fetchSubs();
      Alert.alert('📅 Subscription Added!', `${name} - ₹${amount}/month`);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to add subscription');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSub = (sub) => {
    const label = sub.name || (sub.category.charAt(0).toUpperCase() + sub.category.slice(1));
    Alert.alert(
      'Delete Subscription',
      `Remove "${label}" (₹${Math.round(sub.amount)}/month)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post(`/api/subscriptions/${sub.id}/delete/`);
              fetchSubs();
            } catch (error) {
              Alert.alert('Error', error.response?.data?.error || 'Could not delete subscription');
            }
          },
        },
      ]
    );
  };

  const resetForm = () => {
    setSubName('');
    setSubAmount('');
    setSubCategory('entertainment');
    setSubDate('');
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenLoadingSkeleton rows={4} />
      </SafeAreaView>
    );
  }

  if (loadError && !data) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ScreenErrorState
            title="Could not load subscriptions"
            onRetry={() => {
              setLoading(true);
              fetchSubs();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const subs = data?.subscriptions || [];
  const totalMonthly = data?.total_monthly || 0;
  const totalYearly = data?.total_yearly || 0;

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: 'transparent' }]}>
      <StatusBar style={isDark ? "light" : "dark"} />

      <View style={[styles.header, isDark && { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <Ionicons name="chevron-back" size={24} color={isDark ? colors.textPrimary : COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.textPrimary }]}>📅 Subscriptions</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddModal(true)}>
          <Ionicons name="add" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={isDark ? colors.primary : COLORS.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Totals Card ── */}
        {subs.length > 0 && (
          <LinearGradient colors={isDark ? ['#1E293B', '#0F172A'] : COLORS.heroGradient} style={styles.totalsCard}>
            <View style={styles.totalsRow}>
              <View style={styles.totalItem}>
                <Text style={styles.totalLabel}>MONTHLY</Text>
                <Text style={styles.totalValue}>₹{Math.round(totalMonthly).toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.totalDivider, isDark && { backgroundColor: 'rgba(255,255,255,0.1)' }]} />
              <View style={styles.totalItem}>
                <Text style={styles.totalLabel}>YEARLY</Text>
                <Text style={[styles.totalValue, { color: isDark ? colors.primary : '#FFE0B2' }]}>₹{Math.round(totalYearly).toLocaleString('en-IN')}</Text>
              </View>
            </View>
            <Text style={styles.totalCount}>{subs.length} active subscription{subs.length !== 1 ? 's' : ''}</Text>
          </LinearGradient>
        )}

        {/* ── Subscription List ── */}
        {subs.length > 0 ? (
          <GlassCard style={{ padding: 0, overflow: 'hidden' }}>
            {subs.map((sub, idx) => (
              <View key={sub.id} style={[styles.subRow, idx < subs.length - 1 && [styles.subBorder, isDark && { borderBottomColor: colors.border }]]}>
                <View style={[styles.subIcon, { backgroundColor: (CAT_COLORS[sub.category] || COLORS.cyan) + '22' }]}>
                  <Text style={{ fontSize: 18 }}>{sub.icon || getFallbackIcon(sub.category)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.subNameRow}>
                    <Text style={[styles.subName, isDark && { color: colors.textPrimary }]}>
                      {sub.name || (sub.category.charAt(0).toUpperCase() + sub.category.slice(1))}
                    </Text>
                    {sub.is_overdue || sub.days_until < 0 ? (
                      <View style={[styles.dueBadge, { backgroundColor: 'rgba(239, 68, 68, 0.16)' }]}>
                        <Text style={[styles.dueBadgeText, { color: '#EF4444' }]}>Overdue</Text>
                      </View>
                    ) : sub.due_soon ? (
                      <View style={styles.dueBadge}>
                        <Text style={styles.dueBadgeText}>
                          {sub.days_until === 0 ? 'Due Today' : `Due in ${sub.days_until}d`}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.subNext, isDark && { color: colors.textSecondary }]}>
                    Next: {new Date(sub.next_billing).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    {sub.days_until > 0 ? ` (${sub.days_until} days)` : sub.days_until === 0 ? ' (Today!)' : ` (${Math.abs(sub.days_until)}d overdue)`}
                  </Text>
                </View>
                <View style={[styles.subAmountCol, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.subAmount, isDark && { color: colors.textPrimary }]}>₹{Math.round(sub.amount).toLocaleString('en-IN')}</Text>
                    <Text style={[styles.subFreq, isDark && { color: colors.textMuted }]}>/month</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleDeleteSub(sub)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel="Delete Subscription"
                  >
                    <Ionicons name="trash-outline" size={18} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </GlassCard>
        ) : (
          <EmptyState
            icon="📅"
            title="No subscriptions"
            message="Add your Netflix, Spotify, gym memberships to track recurring costs"
            actionText="Add Subscription"
            onAction={() => setShowAddModal(true)}
          />
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ── Add Modal ── */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <KeyboardAvoidingView 
          style={styles.modalOverlay} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }]}>📅 New Subscription</Text>
              <TouchableOpacity onPress={() => { setShowAddModal(false); resetForm(); }}>
                <Ionicons name="close" size={24} color={isDark ? colors.textMuted : COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>NAME</Text>
            <TextInput style={[styles.input, isDark && { backgroundColor: colors.bgInput, color: colors.textPrimary, borderColor: colors.border }]} placeholder="e.g., Netflix" placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted} value={subName} onChangeText={setSubName} />

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>AMOUNT (₹/MONTH)</Text>
            <TextInput style={[styles.input, isDark && { backgroundColor: colors.bgInput, color: colors.textPrimary, borderColor: colors.border }]} placeholder="e.g., 649" placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted} keyboardType="numeric" value={subAmount} onChangeText={(v) => setSubAmount(sanitizeAmount(v))} />

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
              {SUB_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, isDark && { backgroundColor: colors.bgElevated }, subCategory === cat && styles.catChipActive]}
                  onPress={() => setSubCategory(cat)}
                >
                  <Text style={{ marginRight: 4 }}>{CAT_ICONS[cat] || getFallbackIcon(cat)}</Text>
                  <Text style={[styles.catChipText, isDark && { color: colors.textPrimary }, subCategory === cat && { color: '#fff' }]}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>NEXT BILLING DATE</Text>
            <TextInput style={[styles.input, isDark && { backgroundColor: colors.bgInput, color: colors.textPrimary, borderColor: colors.border }]} placeholder="YYYY-MM-DD" placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted} value={subDate} onChangeText={setSubDate} />

            <GradientButton title="Add Subscription" onPress={handleAddSub} loading={submitting} colors={COLORS.gradPurple} icon="📅" style={{ marginTop: 20 }} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent', paddingTop: Platform.OS === 'android' ? 30 : 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderLight,
  },
  headerTitle: { flex: 1, color: COLORS.textPrimary, fontSize: 18, fontWeight: 'bold', marginLeft: 4 },
  addBtn: { backgroundColor: COLORS.primary, width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16, flexGrow: 1 },

  // ── Totals ──
  totalsCard: {
    borderRadius: 22,
    padding: 22,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 4,
  },
  totalsRow: { flexDirection: 'row', alignItems: 'center' },
  totalItem: { flex: 1, alignItems: 'center' },
  totalDivider: { width: 1, height: 40, backgroundColor: 'rgba(255,255,255,0.2)' },
  totalLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: 'bold', letterSpacing: 0.5 },
  totalValue: { color: '#fff', fontSize: 28, fontWeight: 'bold', marginTop: 4 },
  totalCount: { color: 'rgba(255,255,255,0.8)', fontSize: 12, textAlign: 'center', marginTop: 12 },

  // ── Sub Row ──
  subRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  subBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
  subIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  subNameRow: { flexDirection: 'row', alignItems: 'center' },
  subName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '600' },
  dueBadge: { backgroundColor: 'rgba(239,68,68,0.15)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  dueBadgeText: { color: COLORS.red, fontSize: 12, fontWeight: 'bold' },
  subNext: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  subAmountCol: { alignItems: 'flex-end' },
  subAmount: { color: COLORS.textPrimary, fontSize: 14, fontWeight: 'bold' },
  subFreq: { color: COLORS.textMuted, fontSize: 12 },

  // ── Modal ──
  modalOverlay: { flex: 1, backgroundColor: 'rgba(17, 24, 39, 0.45)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: 'bold' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, marginTop: 14 },
  input: { backgroundColor: '#F9FAFB', borderRadius: 14, padding: 14, color: COLORS.textPrimary, fontSize: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  catChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#F3F4F6', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8,
    marginRight: 8, borderWidth: 1, borderColor: '#E5E7EB',
  },
  catChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  catChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
});
