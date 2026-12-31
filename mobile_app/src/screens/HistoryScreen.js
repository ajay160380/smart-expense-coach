/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — HISTORY SCREEN (EXPENSES LIST)
 * Target Design (Image 2 Screen 2): Clean Light Theme,
 * Grouped by "Today", "Yesterday" with pure white cards,
 * Colored rounded-square icons, orange active pill chips.
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  Alert,
  RefreshControl,
  DeviceEventEmitter,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/config';
import { getToken } from '../utils/auth';
import { deleteExpenseOfflineFirst } from '../utils/offlineSync';
import { COLORS, CAT_COLORS, CAT_ICONS, RADIUS, SHADOW } from '../utils/theme';
import { EmptyState } from '../components/SharedComponents';
import UndoToast from '../components/UndoToast';
import { formatApiError } from '../utils/errors';
import { useTheme } from '../theme/ThemeContext';
import { useFocusEffect } from '@react-navigation/native';

export default function HistoryScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);
  const [undoExpenseId, setUndoExpenseId] = useState(null);
  const undoTimerRef = useRef(null);

  const categories = [
    { key: 'all', label: 'All' },
    { key: 'food', label: 'Food' },
    { key: 'transport', label: 'Transport' },
    { key: 'shopping', label: 'Shopping' },
    { key: 'health', label: 'Health' },
    { key: 'entertainment', label: 'Fun' },
    { key: 'education', label: 'Education' },
    { key: 'utilities', label: 'Utilities' },
    { key: 'other', label: 'Other' },
  ];

  const isFetchingHistoryRef = useRef(false);

  const fetchHistory = useCallback(async () => {
    if (isFetchingHistoryRef.current) return;
    isFetchingHistoryRef.current = true;
    const month = currentDate.getMonth() + 1;
    const year = currentDate.getFullYear();
    const cacheKey = `history_cache_${year}_${month}`;

    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        setData(JSON.parse(cached));
        setLoading(false);
      } else {
        setLoading(true);
      }

      const res = await api.get(`/transactions-history/?month=${month}&year=${year}`);
      setData(res.data);
      await AsyncStorage.setItem(cacheKey, JSON.stringify(res.data));
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to fetch transaction history');
    } finally {
      isFetchingHistoryRef.current = false;
      setLoading(false);
    }
  }, [currentDate]);

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, [fetchHistory])
  );

  useEffect(() => {
    fetchHistory();
    const sub = DeviceEventEmitter.addListener('EXPENSE_UPDATED', () => {
      fetchHistory();
    });
    return () => sub.remove();
  }, [fetchHistory]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchHistory();
    setRefreshing(false);
  };

  const changeMonth = (offset) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setMonth(newDate.getMonth() + offset);
      return newDate;
    });
  };

  const formatItemTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return timeStr;
  };

  const handleExportPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Export Monthly Statement',
      `Choose statement format for ${data?.month || 'this month'}:`,
      [
        {
          text: '📄 Download PDF Statement',
          onPress: () => exportData('pdf'),
        },
        {
          text: '📊 Export CSV Spreadsheet',
          onPress: () => exportData('csv'),
        },
        {
          text: '📦 Export JSON Data',
          onPress: () => exportData('json'),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const exportData = async (format) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const month = currentDate.getMonth() + 1;
      const year = currentDate.getFullYear();
      const url = `${api.defaults.baseURL}/api/export/${format}/?month=${month}&year=${year}`;
      const tokenStr = await getToken();
      const token = tokenStr ? `Token ${tokenStr}` : '';

      const fileUri = FileSystem.cacheDirectory + `ExpenseTracker_${data?.month?.replace(/\s+/g, '_') || 'History'}.${format}`;

      const downloadRes = await FileSystem.downloadAsync(url, fileUri, {
        headers: { Authorization: token },
      });

      if (downloadRes.status === 200) {
        const mimeType =
          format === 'pdf'
            ? 'application/pdf'
            : format === 'json'
            ? 'application/json'
            : 'text/csv';
        const uti =
          format === 'pdf'
            ? 'com.adobe.pdf'
            : format === 'json'
            ? 'public.json'
            : 'public.comma-separated-values-text';
        await Sharing.shareAsync(downloadRes.uri, {
          mimeType: mimeType,
          dialogTitle: `Expense Tracker ${format.toUpperCase()} Statement`,
          UTI: uti,
        });
      } else {
        Alert.alert('Error', 'Failed to generate export file. Please try again.');
      }
    } catch (e) {
      console.log('Export Error', e);
      Alert.alert('Export Failed', e.message || 'Something went wrong while exporting.');
    }
  };

  const filteredTransactions = useMemo(() => {
    if (!data?.transactions) return [];
    return data.transactions.filter((exp) => {
      const matchesCategory =
        selectedCategory === 'all' || (exp.category || '').toLowerCase() === selectedCategory.toLowerCase();
      const query = debouncedQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        (exp.description && exp.description.toLowerCase().includes(query)) ||
        (exp.category && exp.category.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [data?.transactions, selectedCategory, debouncedQuery]);

  const filteredTotal = useMemo(() => {
    return filteredTransactions.reduce((acc, exp) => acc + (Number(exp.amount) || 0), 0);
  }, [filteredTransactions]);

  // ── Group by "Today", "Yesterday", and Dates (Matching Image 2 Screen 2) ──
  const groupedTransactions = useMemo(() => {
    const groups = {};
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    filteredTransactions.forEach((exp) => {
      const expDate = exp.date ? new Date(exp.date).toDateString() : '';
      let groupKey = 'Earlier';
      if (expDate === today) groupKey = 'Today';
      else if (expDate === yesterday) groupKey = 'Yesterday';
      else if (exp.date) {
        groupKey = new Date(exp.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }

      if (!groups[groupKey]) groups[groupKey] = [];
      groups[groupKey].push(exp);
    });

    return Object.entries(groups).map(([title, items]) => ({ title, items }));
  }, [filteredTransactions]);

  const isFiltering = selectedCategory !== 'all' || searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: 'transparent' }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <StatusBar style={isDark ? "light" : "dark"} />

      {/* ── Top Header ── */}
      <View style={[styles.header, isDark && { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={22} color={isDark ? colors.textPrimary : "#1F2937"} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.textPrimary }]}>Expenses List</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[styles.headerActionBtn, isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border }]}
            onPress={handleExportPress}
            activeOpacity={0.7}
          >
            <Ionicons name="download-outline" size={20} color={isDark ? colors.textPrimary : "#1F2937"} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={isDark ? colors.primary : COLORS.primary}
          />
        }
      >
        {/* ── Month Selector Card ── */}
        <View style={[styles.monthSelectorCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity onPress={() => changeMonth(-1)} style={[styles.monthNavBtn, isDark && { backgroundColor: colors.bgElevated }]}>
            <Ionicons name="chevron-back" size={18} color={isDark ? colors.primary : "#FF6B35"} />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.monthText, isDark && { color: colors.textPrimary }]}>
              {data?.month || currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </Text>
            {data && (
              <Text style={[styles.monthTotalSub, isDark && { color: colors.textSecondary }]}>
                Total: ₹{Math.round(data.total_spent || 0).toLocaleString('en-IN')}
              </Text>
            )}
          </View>
          <TouchableOpacity onPress={() => changeMonth(1)} style={[styles.monthNavBtn, isDark && { backgroundColor: colors.bgElevated }]}>
            <Ionicons name="chevron-forward" size={18} color={isDark ? colors.primary : "#FF6B35"} />
          </TouchableOpacity>
        </View>

        {/* ── Search Bar ── */}
        <View style={styles.searchWrapper}>
          <View style={[styles.searchBox, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={isDark ? colors.textMuted : "#9CA3AF"} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, isDark && { color: colors.textPrimary }]}
              placeholder="Search expenses, notes, categories..."
              placeholderTextColor={isDark ? colors.textMuted : "#9CA3AF"}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={18} color={isDark ? colors.textMuted : "#9CA3AF"} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ── Category Filter Chips (Active Orange #FF6B35, Inactive White) ── */}
        <View style={styles.filterRowWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            {categories.map((c) => {
              const isSelected = selectedCategory === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedCategory(c.key);
                  }}
                  style={[
                    styles.filterChip, 
                    isDark && { backgroundColor: colors.surface, borderColor: colors.border },
                    isSelected && (isDark ? { backgroundColor: colors.primary, borderColor: colors.primary } : styles.filterChipActive)
                  ]}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.filterChipText, 
                    isDark && { color: colors.textSecondary },
                    isSelected && (isDark ? { color: '#FFFFFF', fontWeight: '800' } : styles.filterChipTextActive)
                  ]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* ── Filter Stats Info ── */}
        {isFiltering && (
          <View style={[styles.filterStatsBar, isDark && { backgroundColor: 'rgba(129, 140, 248, 0.15)', borderColor: 'rgba(129, 140, 248, 0.3)' }]}>
            <Text style={[styles.filterStatsText, isDark && { color: colors.textSecondary }]}>
              Showing {filteredTransactions.length} transaction{filteredTransactions.length === 1 ? '' : 's'}
            </Text>
            <Text style={[styles.filterStatsTotal, isDark && { color: colors.primary }]}>
              Total: ₹{Math.round(filteredTotal).toLocaleString('en-IN')}
            </Text>
          </View>
        )}

        {/* ── Grouped Expenses by "Today", "Yesterday" ── */}
        {loading ? (
          <ActivityIndicator color={isDark ? colors.primary : COLORS.primary} size="large" style={{ marginTop: 40 }} />
        ) : groupedTransactions.length > 0 ? (
          groupedTransactions.map((group, gIdx) => (
            <View key={gIdx} style={styles.groupSection}>
              {/* Group Section Header */}
              <View style={styles.groupHeaderRow}>
                <Text style={[styles.groupTitle, isDark && { color: colors.textPrimary }]}>{group.title}</Text>
                <Text style={[styles.viewAllOrange, isDark && { color: colors.primary }]}>View All &gt;</Text>
              </View>

              {/* White Card Container */}
              <View style={[styles.whiteListCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {group.items.map((exp, idx) => {
                  const catKey = (exp.category || 'other').toLowerCase();
                  const catColor = CAT_COLORS[catKey] || '#7C3AED';
                  const catIcon = CAT_ICONS[catKey] || 'pricetag';

                  return (
                    <TouchableOpacity
                      key={exp.id || idx}
                      style={[
                        styles.expenseItem,
                        idx < group.items.length - 1 && [styles.expenseBorder, isDark && { borderBottomColor: colors.border }],
                      ]}
                      onPress={() => navigation.navigate('AddExpense', { expense: exp })}
                      onLongPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        Alert.alert(
                          'Expense Actions',
                          `₹${Number(exp.amount).toLocaleString('en-IN')} - ${exp.description || exp.category}`,
                          [
                            { text: '✏️ Edit', onPress: () => navigation.navigate('AddExpense', { expense: exp }) },
                            {
                              text: '🗑️ Delete',
                              style: 'destructive',
                              onPress: () => {
                                Alert.alert(
                                  'Confirm Delete',
                                  `Delete ₹${Number(exp.amount).toLocaleString('en-IN')} expense?`,
                                  [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                      text: 'Delete',
                                      style: 'destructive',
                                      onPress: async () => {
                                        try {
                                          await deleteExpenseOfflineFirst(exp.id);
                                          setUndoExpenseId(exp.id);
                                          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                                          undoTimerRef.current = setTimeout(() => setUndoExpenseId(null), 5500);
                                          fetchHistory();
                                          try {
                                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                                          } catch (e) {}
                                        } catch (e) {
                                          console.error(e);
                                          Alert.alert('Error', formatApiError(e, 'Could not delete expense'));
                                        }
                                      }
                                    }
                                  ]
                                );
                              }
                            },
                            { text: 'Cancel', style: 'cancel' }
                          ]
                        );
                      }}
                      activeOpacity={0.75}
                    >
                      {/* Colored Rounded-Square Icon */}
                      <View style={[styles.catSquareIcon, { backgroundColor: catColor }]}>
                        <Ionicons name={catIcon} size={18} color="#FFFFFF" />
                      </View>

                      {/* Title + Time Below */}
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={[styles.expTitle, isDark && { color: colors.textPrimary }]} numberOfLines={1}>
                          {exp.description
                            ? exp.description.charAt(0).toUpperCase() + exp.description.slice(1)
                            : catKey.charAt(0).toUpperCase() + catKey.slice(1)}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.expTime, isDark && { color: colors.textMuted }]}>
                            {group.title === 'Today' || group.title === 'Yesterday'
                              ? `${group.title}, ${formatItemTime(exp.date)}`
                              : `${group.title}`}
                          </Text>
                          {Boolean(exp.is_pending_sync) && (
                            <View
                              style={{
                                backgroundColor: '#FEF3C7',
                                paddingHorizontal: 8,
                                paddingVertical: 1,
                                borderRadius: 6,
                              }}
                              accessibilityLabel="Pending sync"
                            >
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#B45309' }}>
                                Pending sync
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>

                      {/* Amount Bold on Right */}
                      <Text style={[styles.expAmountBold, isDark && { color: colors.textPrimary }]}>
                        ₹{Number(exp.amount).toLocaleString('en-IN')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        ) : isFiltering ? (
          <EmptyState
            icon="🔍"
            title="No matching transactions"
            message="Try adjusting your search query or selecting a different category filter."
          />
        ) : (
          <EmptyState
            icon="📅"
            title="No transactions"
            message={`You didn't record any expenses in ${data?.month || 'this month'}.`}
            actionText="Add Expense"
            onAction={() => navigation.navigate('AddExpense')}
          />
        )}

        <View style={{ height: 60 }} />
      </ScrollView>

      <UndoToast
        visible={Boolean(undoExpenseId)}
        message="Expense moved to trash"
        onDismiss={() => setUndoExpenseId(null)}
        onUndo={async () => {
          const targetId = undoExpenseId;
          setUndoExpenseId(null);
          if (!targetId) return;
          try {
            await api.post(`/api/expenses/${targetId}/restore/`);
            fetchHistory();
          } catch (e) {
            Alert.alert('Undo Failed', 'Could not restore expense.');
          }
        }}
      />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: Platform.OS === 'android' ? 30 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#F7F7FB',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOW.sm,
  },
  headerTitle: {
    color: '#1F2937',
    fontSize: 18,
    fontWeight: '800',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOW.sm,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },

  // ── Month Selector Card ──
  monthSelectorCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    ...SHADOW.sm,
  },
  monthNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFF7ED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthText: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '800',
  },
  monthTotalSub: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },

  // ── Search ──
  searchWrapper: {
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 48,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...SHADOW.sm,
  },
  searchInput: {
    flex: 1,
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '500',
  },

  // ── Category Filters ──
  filterRowWrapper: {
    marginBottom: 14,
  },
  filterScroll: {
    paddingVertical: 2,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...SHADOW.sm,
  },
  filterChipActive: {
    backgroundColor: '#FF6B35',
    borderColor: '#FF6B35',
  },
  filterChipText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // ── Filter Stats Bar ──
  filterStatsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1F3F9',
  },
  filterStatsText: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '600',
  },
  filterStatsTotal: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '800',
  },

  // ── Grouped Sections ──
  groupSection: {
    marginBottom: 16,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  groupTitle: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '800',
  },
  viewAllOrange: {
    color: '#FF6B35',
    fontSize: 14,
    fontWeight: '700',
  },

  // ── White Card Container ──
  whiteListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    ...SHADOW.card,
  },
  expenseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  expenseBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  catSquareIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  expTitle: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '700',
  },
  expTime: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  expAmountBold: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '800',
  },
});
