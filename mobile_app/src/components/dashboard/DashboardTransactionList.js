import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CAT_COLORS, CAT_ICONS } from '../../utils/theme';
import { EmptyState } from '../SharedComponents';

export const TransactionRow = React.memo(function TransactionRow({
  compact = false,
  exp,
  isDark,
  colors,
  remaining,
  formatDate,
  onPressExpense,
  onDeleteExpense,
}) {
  const catKey = (exp.category || 'other').toLowerCase();
  const catColor = CAT_COLORS[catKey] || '#2563EB';
  const catIcon = CAT_ICONS[catKey] || 'pricetag';

  const handleLongPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Expense Actions',
      `₹${Number(exp.amount).toLocaleString('en-IN')} - ${exp.description || exp.category}`,
      [
        { text: '✏️ Edit', onPress: () => onPressExpense(exp) },
        {
          text: '🗑️ Delete',
          style: 'destructive',
          onPress: () => onDeleteExpense(exp.id),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }, [exp, onPressExpense, onDeleteExpense]);

  const handlePress = useCallback(() => {
    onPressExpense(exp);
  }, [exp, onPressExpense]);

  if (compact) {
    const tint = { food: '#EF7300', transport: '#147FF2', groceries: '#078447', shopping: '#078447' }[catKey] || catColor;
    const icon = { food: 'restaurant-outline', shopping: 'bag-handle-outline', groceries: 'bag-handle-outline',
      transport: /metro|train/i.test(exp.description) ? 'train-outline' : 'car-outline' }[catKey] || catIcon;
    const color = isDark ? colors.textPrimary : '#101412';
    const time = exp.created_at || (/T\d\d:/.test(exp.date) ? exp.date : null);
    const subtitle = [formatDate(exp.date)];
    if (time && !Number.isNaN(Date.parse(time))) {
      subtitle.push(new Date(time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
    }
    if (exp.is_pending_sync) subtitle.push('Pending sync');
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityHint="Tap to edit or hold for more actions"
        onPress={handlePress} onLongPress={handleLongPress} style={styles.previewRow}>
        <View style={[styles.txIconBox, styles.previewIcon, { backgroundColor: tint + '18' }]}>
          <Ionicons name={icon} size={21} color={tint} />
        </View>
        <View style={[styles.previewBody, { borderBottomColor: isDark ? colors.border : '#ECEFEB' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.previewName, { color }]} numberOfLines={1}>{exp.description || exp.category}</Text>
            <Text style={{ fontSize: 13, color: isDark ? colors.textSecondary : '#666966' }}>{subtitle.join(', ')}</Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.previewAmount, { color }]}>
            −₹{Number(exp.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.txCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={handlePress}
      onLongPress={handleLongPress}
      activeOpacity={0.8}
    >
      <View style={[styles.txIconBox, { backgroundColor: `${catColor}18` }]}>
        <Ionicons name={catIcon} size={20} color={catColor} />
      </View>

      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={[styles.txTitleText, isDark && { color: colors.textPrimary }]} numberOfLines={1}>
          {exp.description
            ? exp.description.charAt(0).toUpperCase() + exp.description.slice(1)
            : catKey.charAt(0).toUpperCase() + catKey.slice(1)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
          <Ionicons
            name="pricetag-outline"
            size={10}
            color={isDark ? colors.textSecondary : '#94A3B8'}
            style={{ marginRight: 3 }}
          />
          <Text style={[styles.txSubtagText, isDark && { color: colors.textSecondary }]}>
            {catKey.charAt(0).toUpperCase() + catKey.slice(1)}
          </Text>
          <Text style={[styles.txDotSeparator, isDark && { color: colors.textSecondary }]}>•</Text>
          <Text style={[styles.txSubtagText, isDark && { color: colors.textSecondary }]}>
            {formatDate(exp.date)}
          </Text>
          {Boolean(exp.is_pending_sync) && (
            <View
              style={{
                marginLeft: 6,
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

      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.txAmountNegative}>-₹{Number(exp.amount).toLocaleString('en-IN')}</Text>
        <Text style={[styles.txSubBalance, isDark && { color: colors.textSecondary }]}>
          ₹{remaining.toLocaleString('en-IN')}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const DashboardTransactionList = React.memo(function DashboardTransactionList({
  expenses,
  isDark,
  colors,
  remaining,
  formatDate,
  onPressExpense,
  onDeleteExpense,
  onAddFirstExpense,
}) {
  const data = Array.isArray(expenses) ? expenses.slice(0, 6) : [];

  const renderItem = useCallback(
    ({ item }) => (
      <TransactionRow
        exp={item}
        isDark={isDark}
        colors={colors}
        remaining={remaining}
        formatDate={formatDate}
        onPressExpense={onPressExpense}
        onDeleteExpense={onDeleteExpense}
      />
    ),
    [isDark, colors, remaining, formatDate, onPressExpense, onDeleteExpense]
  );

  const keyExtractor = useCallback((item, idx) => String(item?.id ?? idx), []);

  if (data.length === 0) {
    return (
      <EmptyState
        icon="📝"
        title="No expenses yet"
        message="Start tracking your expenses to see transactions"
        actionText="Add First Expense"
        onAction={onAddFirstExpense}
      />
    );
  }

  return (
    <FlatList
      data={data}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      scrollEnabled={false}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={3}
      removeClippedSubviews
      style={{ marginTop: 8 }}
    />
  );
});

const styles = StyleSheet.create({
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  previewIcon: { width: 42, height: 42, borderRadius: 21 },
  previewBody: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 6, minHeight: 53,
    paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  previewName: { fontSize: 16, fontWeight: '600', letterSpacing: -0.3, marginBottom: 2 },
  previewAmount: { fontSize: 16, fontWeight: '500', letterSpacing: -0.35, maxWidth: '49%' },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  txIconBox: {
    width: 44,
    height: 44,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  txTitleText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  txSubtagText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  txDotSeparator: {
    fontSize: 12,
    color: '#CBD5E1',
    marginHorizontal: 5,
  },
  txAmountNegative: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#EF4444',
  },
  txSubBalance: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
    marginTop: 2,
  },
});

export default DashboardTransactionList;
