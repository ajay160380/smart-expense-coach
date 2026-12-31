/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — SAVINGS GOALS SCREEN (ULTRA PREMIUM)
 * Circular progress, glowing header, premium goal cards
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, KeyboardAvoidingView, ActivityIndicator, StyleSheet, Platform, Alert, Animated, Modal, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { GradientButton, EmptyState } from '../components/SharedComponents';
import { ScreenLoadingSkeleton, ScreenErrorState } from '../components/ScreenStates';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import api from '../api/config';
import { sanitizeInput, sanitizeAmount } from '../utils/auth';
import { COLORS, RADIUS } from '../utils/theme';
import { useTheme } from '../theme/ThemeContext';

const GOAL_ICONS = ['🎯', '📱', '🏖️', '🚗', '🏠', '💻', '👗', '✈️', '🎓', '💰', '🎮', '💍'];

// ── Design System: Soft Light Theme + Blue Hero Header ──
const THEME = {
  bg: '#F7F7FB',
  sheetBg: '#F7F7FB',
  cardBg: '#FFFFFF',
  cardBorder: '#F1F3F9',
  primary: '#2563EB',
  accentNeon: '#FF6B35',
  textPrimary: '#1F2937',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  green: '#22C55E',
  gradPurple: ['#3B82F6', '#2563EB'],
  gradNeon: ['#FF6B35', '#FF8C42'],
  gradGreen: ['#22C55E', '#16A34A'],
  gradBlue: ['#4F7CFF', '#3B5BDB'],
};

export default function SavingsGoalsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddMoney, setShowAddMoney] = useState(null);
  const [addMoneyAmount, setAddMoneyAmount] = useState('');

  // Add goal form
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalIcon, setGoalIcon] = useState('🎯');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchGoals = async () => {
    setLoadError(false);
    try {
      const res = await api.get('/api/savings-goals/');
      setGoals(res.data?.goals || []);
    } catch (error) {
      console.error('Goals fetch error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  useFocusEffect(
    useCallback(() => {
      fetchGoals();
      fadeAnim.setValue(0);
      slideAnim.setValue(100);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, friction: 6, tension: 50, useNativeDriver: true })
      ]).start();
    }, [])
  );

  const onRefresh = () => { setRefreshing(true); fetchGoals(); };

  const handleAddGoal = async () => {
    const name = sanitizeInput(goalName).trim();
    const target = parseFloat(goalTarget);

    if (!name) { Alert.alert('Error', 'Goal name is required'); return; }
    if (!target || target <= 0) { Alert.alert('Error', 'Enter a valid target amount'); return; }

    setSubmitting(true);
    try {
      await api.post('/api/savings-goals/add/', {
        name,
        target_amount: target,
        icon: goalIcon,
        deadline: goalDeadline || undefined,
      });
      setShowAddModal(false);
      resetForm();
      fetchGoals();
      Alert.alert('🎯 Goal Created!', `Target: ₹${target.toLocaleString('en-IN')}`);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to create goal');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMoney = async (goalId) => {
    const amount = parseFloat(addMoneyAmount);
    if (!amount || amount <= 0) { Alert.alert('Error', 'Enter a valid amount'); return; }

    try {
      const res = await api.post(`/api/savings-goals/${goalId}/update/`, { add_amount: amount });
      setShowAddMoney(null);
      setAddMoneyAmount('');
      fetchGoals();

      if (res.data?.is_completed) {
        Alert.alert('🎉 Congratulations!', `Goal completed! ${res.data.message}`);
      } else {
        Alert.alert('💰 Saved!', res.data?.message || `₹${amount} added!`);
      }
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'Failed to add money');
    }
  };

  const handleDeleteGoal = (goalId, goalName) => {
    Alert.alert(
      'Delete Goal',
      `Are you sure you want to delete "${goalName}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post(`/api/savings-goals/${goalId}/delete/`);
              fetchGoals();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete goal');
            }
          },
        },
      ]
    );
  };

  const resetForm = () => {
    setGoalName('');
    setGoalTarget('');
    setGoalIcon('🎯');
    setGoalDeadline('');
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenLoadingSkeleton rows={4} />
      </SafeAreaView>
    );
  }

  if (loadError && goals.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ScreenErrorState
            title="Could not load savings goals"
            onRetry={() => {
              setLoading(true);
              fetchGoals();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const activeGoals = goals.filter((g) => !g.is_completed);
  const completedGoals = goals.filter((g) => g.is_completed);
  const totalSaved = goals.reduce((sum, g) => sum + (g.saved_amount || 0), 0);
  const totalTarget = goals.reduce((sum, g) => sum + (g.target_amount || 0), 0);
  const overallPercent = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* ── TOP: HERO BLUE GRADIENT SUMMARY HEADER ── */}
      <LinearGradient colors={THEME.gradBlue} style={styles.topSection}>
        {/* Subtle decorative circles (Image 2 style) */}
        <View style={{
          position: 'absolute',
          top: -50,
          right: -50,
          width: 200,
          height: 200,
          borderRadius: 100,
          backgroundColor: 'rgba(255, 255, 255, 0.12)',
        }} />
        <View style={{
          position: 'absolute',
          bottom: -40,
          left: -40,
          width: 150,
          height: 150,
          borderRadius: 75,
          backgroundColor: 'rgba(255, 255, 255, 0.08)',
        }} />

        <SafeAreaView>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Savings Goals</Text>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setShowAddModal(true); }}
            >
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
            <View style={styles.summaryRow}>
              {/* Big Amount */}
              <View style={styles.summaryLeft}>
                <Text style={styles.summaryLabel}>TOTAL SAVED</Text>
                <Text style={styles.summaryAmount}>₹{Math.round(totalSaved).toLocaleString('en-IN')}</Text>
                <Text style={styles.summarySubtext}>of ₹{Math.round(totalTarget).toLocaleString('en-IN')} target</Text>
              </View>

              {/* Circular Progress Ring */}
              <View style={styles.ringContainer}>
                <View style={styles.ringOuter}>
                  <LinearGradient
                    colors={THEME.gradNeon}
                    style={[styles.ringFill, { transform: [{ rotate: `${(overallPercent / 100) * 360}deg` }] }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  />
                  <View style={styles.ringInner}>
                    <Text style={styles.ringPercent}>{overallPercent}%</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Stats pills */}
            <View style={styles.statsRow}>
              <View style={styles.statPill}>
                <Text style={styles.statNumber}>{activeGoals.length}</Text>
                <Text style={styles.statLabel}>Active</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={[styles.statNumber, { color: THEME.green }]}>{completedGoals.length}</Text>
                <Text style={styles.statLabel}>Done</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={[styles.statNumber, { color: THEME.accentNeon }]}>{goals.length}</Text>
                <Text style={styles.statLabel}>Total</Text>
              </View>
            </View>
          </Animated.View>
        </SafeAreaView>
      </LinearGradient>

      {/* ── BOTTOM: OVERLAPPING SHEET WITH GOAL CARDS ── */}
      <Animated.View style={[styles.bottomSheet, isDark && { backgroundColor: colors.bg }, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={THEME.accentNeon} />}
          showsVerticalScrollIndicator={false}
        >
          {/* ── Active Goals ── */}
          {activeGoals.length > 0 ? (
            <>
              <Text style={[styles.sectionTitle, isDark && { color: colors.textPrimary }]}>🔥 Active Goals</Text>
              {activeGoals.map((goal) => {
                const pct = Math.min(Math.round(goal.progress_percent || 0), 100);
                const remaining = Math.max(0, Math.round(goal.target_amount - goal.saved_amount));
                return (
                  <View key={goal.id} style={[styles.goalCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={styles.goalHeader}>
                      <View style={[styles.goalIconWrap, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]}>
                        <Text style={styles.goalIconLarge}>{goal.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.goalName, isDark && { color: colors.textPrimary }]}>{goal.name}</Text>
                        <Text style={[styles.goalRemaining, isDark && { color: colors.textSecondary }]}>₹{remaining.toLocaleString('en-IN')} remaining</Text>
                      </View>
                      <View style={styles.goalPercentBadge}>
                        <Text style={styles.goalPercentText}>{pct}%</Text>
                      </View>
                    </View>

                    {/* Progress Bar */}
                    <View style={[styles.progressBarBg, isDark && { backgroundColor: '#334155' }]}>
                      <LinearGradient
                        colors={pct >= 100 ? THEME.gradGreen : THEME.gradNeon}
                        style={[styles.progressBarFill, { width: `${pct}%` }]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                      />
                    </View>

                    <View style={styles.goalFooter}>
                      <Text style={[styles.savedText, isDark && { color: colors.green }]}>₹{Math.round(goal.saved_amount).toLocaleString('en-IN')}</Text>
                      <Text style={[styles.targetText, isDark && { color: colors.textPrimary }]}>₹{Math.round(goal.target_amount).toLocaleString('en-IN')}</Text>
                    </View>

                    {goal.deadline && (
                      <View style={[styles.deadlinePill, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]}>
                        <Ionicons name="time-outline" size={12} color={isDark ? colors.textSecondary : THEME.textMuted} />
                        <Text style={[styles.deadlineText, isDark && { color: colors.textSecondary }]}>
                          {new Date(goal.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </Text>
                      </View>
                    )}

                    {goal.months_needed && (
                      <Text style={[styles.etaText, isDark && { color: colors.textSecondary }]}>~{goal.months_needed} months to go</Text>
                    )}

                    {/* Action Buttons */}
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.addMoneyBtn}
                        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowAddMoney(goal.id); setAddMoneyAmount(''); }}
                      >
                        <LinearGradient colors={THEME.gradPurple} style={styles.addMoneyGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                          <Ionicons name="wallet-outline" size={16} color="#fff" />
                          <Text style={styles.addMoneyText}>Add Money</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.deleteBtn, isDark && { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.3)' }]}
                        onPress={() => handleDeleteGoal(goal.id, goal.name)}
                      >
                        <Ionicons name="trash-outline" size={16} color="#ff6b6b" />
                      </TouchableOpacity>
                    </View>

                    {/* Inline Add Money Input */}
                    {showAddMoney === goal.id && (
                      <View style={styles.addMoneyInput}>
                        <TextInput
                          style={[styles.moneyInput, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border, color: colors.textPrimary }]}
                          placeholder="₹ Enter amount"
                          placeholderTextColor={isDark ? colors.textSecondary : THEME.textMuted}
                          keyboardType="numeric"
                          value={addMoneyAmount}
                          onChangeText={(v) => setAddMoneyAmount(sanitizeAmount(v))}
                          autoFocus
                        />
                        <TouchableOpacity style={styles.moneyConfirm} onPress={() => handleAddMoney(goal.id)}>
                          <Ionicons name="checkmark" size={20} color="#fff" />
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.moneyCancel, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]} onPress={() => setShowAddMoney(null)}>
                          <Ionicons name="close" size={20} color={isDark ? colors.textSecondary : THEME.textMuted} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </>
          ) : (
            <EmptyState
              icon="🎯"
              title="No savings goals yet"
              message="Set a goal for something you want — iPhone, Goa trip, or emergency fund!"
              actionText="Create First Goal"
              onAction={() => setShowAddModal(true)}
            />
          )}

          {/* ── Completed Goals ── */}
          {completedGoals.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { marginTop: 24 }, isDark && { color: colors.textPrimary }]}>✅ Completed</Text>
              {completedGoals.map((goal) => (
                <View key={goal.id} style={[styles.goalCard, styles.completedCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.goalHeader}>
                    <View style={[styles.goalIconWrap, { backgroundColor: 'rgba(52, 211, 153, 0.16)', borderColor: 'rgba(52, 211, 153, 0.35)' }]}>
                      <Text style={styles.goalIconLarge}>{goal.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.goalName, isDark && { color: colors.textPrimary }]}>{goal.name}</Text>
                      <Text style={[styles.goalRemaining, { color: THEME.green }]}>🎉 Goal reached!</Text>
                    </View>
                    <Text style={styles.completedAmount}>₹{Math.round(goal.target_amount).toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={[styles.progressBarBg, isDark && { backgroundColor: '#334155' }]}>
                    <LinearGradient
                      colors={THEME.gradGreen}
                      style={[styles.progressBarFill, { width: '100%' }]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                    />
                  </View>
                </View>
              ))}
            </>
          )}

          <View style={{ height: 120 }} />
        </ScrollView>
      </Animated.View>

      {/* ── Add Goal Modal ── */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <KeyboardAvoidingView 
          style={styles.modalOverlay} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {/* Modal handle */}
            <View style={[styles.modalHandle, isDark && { backgroundColor: colors.border }]} />

            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }]}>New Savings Goal</Text>
              <TouchableOpacity
                style={[styles.modalCloseBtn, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]}
                onPress={() => { setShowAddModal(false); resetForm(); }}
              >
                <Ionicons name="close" size={20} color={isDark ? colors.textSecondary : THEME.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 30 }}
            >
              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>GOAL NAME</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border, color: colors.textPrimary }]}
                placeholder="e.g., iPhone 16 Pro"
                placeholderTextColor={isDark ? colors.textSecondary : THEME.textMuted}
                value={goalName}
                onChangeText={setGoalName}
                maxLength={100}
              />

              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>TARGET AMOUNT (₹)</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border, color: colors.textPrimary }]}
                placeholder="e.g., 50000"
                placeholderTextColor={isDark ? colors.textSecondary : THEME.textMuted}
                keyboardType="numeric"
                value={goalTarget}
                onChangeText={(v) => setGoalTarget(sanitizeAmount(v))}
              />

              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>ICON</Text>
              <View style={styles.iconGrid}>
                {GOAL_ICONS.map((icon) => (
                  <TouchableOpacity
                    key={icon}
                    style={[
                      styles.iconOption, 
                      isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border },
                      goalIcon === icon && styles.iconOptionSelected
                    ]}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setGoalIcon(icon); }}
                  >
                    <Text style={{ fontSize: 28 }}>{icon}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>DEADLINE (OPTIONAL)</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border, color: colors.textPrimary }]}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={isDark ? colors.textSecondary : THEME.textMuted}
                value={goalDeadline}
                onChangeText={setGoalDeadline}
              />

              <GradientButton
                title="Create Goal"
                onPress={handleAddGoal}
                loading={submitting}
                colors={THEME.gradNeon}
                icon="🎯"
                style={{ marginTop: 24 }}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: THEME.bg,
  },

  // ── Top Section (Blue Gradient Hero) ──
  topSection: {
    paddingTop: Platform.OS === 'android' ? 30 : 0,
    paddingBottom: 48,
    position: 'relative',
    overflow: 'hidden',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },

  // ── Summary ──
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    marginBottom: 20,
  },
  summaryLeft: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.8)',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  summarySubtext: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
    fontWeight: '500',
  },

  // ── Ring ──
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  ringOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  ringFill: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 38,
    opacity: 0.4,
  },
  ringInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#3B5BDB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringPercent: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // ── Stats Row ──
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    gap: 6,
  },
  statNumber: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  statLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
  },

  // ── Bottom Sheet ──
  bottomSheet: {
    flex: 1,
    backgroundColor: THEME.sheetBg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 10,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 26,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginBottom: 16,
    letterSpacing: 0.3,
  },

  // ── Goal Card ──
  goalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 3,
  },
  completedCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  goalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  goalIconLarge: { fontSize: 28 },
  goalName: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  goalRemaining: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  goalPercentBadge: {
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.25)',
  },
  goalPercentText: {
    color: '#FF6B35',
    fontSize: 14,
    fontWeight: '800',
  },

  // ── Progress ──
  progressBarBg: {
    height: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  goalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  savedText: {
    color: '#22C55E',
    fontSize: 14,
    fontWeight: '700',
  },
  targetText: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '600',
  },
  deadlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F9FAFB',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  deadlineText: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '600',
  },
  etaText: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 10,
  },

  // ── Actions ──
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  addMoneyBtn: {
    flex: 1,
  },
  addMoneyGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 18,
    gap: 6,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  addMoneyText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  deleteBtn: {
    width: 42,
    height: 42,
    borderRadius: 18,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  addMoneyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  moneyInput: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 13,
    color: '#1F2937',
    fontSize: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  moneyConfirm: {
    backgroundColor: '#2563EB',
    width: 42,
    height: 42,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  moneyCancel: {
    width: 42,
    height: 42,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  completedAmount: {
    color: '#22C55E',
    fontSize: 14,
    fontWeight: '800',
  },

  // ── Modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 12,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 25,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    color: '#1F2937',
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderRadius: 18,
    padding: 15,
    color: '#1F2937',
    fontSize: 14,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    fontWeight: '500',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  iconOption: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  iconOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EDE9FE',
    shadowColor: '#2563EB',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
});
