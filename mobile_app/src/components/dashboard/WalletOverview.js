import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { TransactionRow } from './DashboardTransactionList';

const money = (value, decimals = 0) => Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: decimals, maximumFractionDigits: 2,
});

function RoundButton({ label, icon, onPress, color, background, children }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      activeOpacity={0.75} style={[styles.circle, { backgroundColor: background }]}>
      {children || <Ionicons name={icon} size={23} color={color} />}
    </TouchableOpacity>
  );
}

export default function WalletOverview({
  stats, comparison, profile, name, colors, isDark, topInset, bottomInset,
  onBudget, onAction, onProfile, onNotifications, onHistory, onEdit, onDelete, formatDate,
}) {
  const { width, height } = useWindowDimensions();
  const contentHeight = height - Math.max(bottomInset, 16) - 66;
  const available = contentHeight - topInset;
  const compact = available < 670 || width < 355;
  const spacious = available >= 735;
  const ink = isDark ? '#EFFDF5' : '#072E1B';
  const accent = isDark ? '#85EDC5' : '#007B50';
  const glass = isDark ? '#ffffff19' : '#ffffff99';
  const mint = isDark ? '#163E32' : '#E2FCEF';
  const text = isDark ? colors.textPrimary : '#101412';
  const [whole, fraction] = stats?.remaining == null ? [] : money(stats.remaining, 2).split('.');
  const percent = Math.round(Number(stats?.budget_percent) || 0);
  const change = comparison?.has_prev_data ? comparison.total_change_pct : null;
  const avatar = profile?.profile_picture_b64 || profile?.profile_picture;
  const recent = stats?.recent_expenses?.slice(0, 3) || [];
  const artWidth = Math.min(width * 0.73, Math.max(195, (available - (compact ? 535 : 570)) * 2.2), 355);
  const action = (key, label, icon, flex) => (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={() => onAction(key)}
      activeOpacity={0.75} style={[styles.action, { backgroundColor: mint }, flex ? { flex } : { width: 46 }]}>
      <Ionicons name={icon} color={ink} size={22}
        style={key === 'add' ? { transform: [{ rotate: '45deg' }] } : undefined} />
      {flex ? <Text maxFontSizeMultiplier={1.3} adjustsFontSizeToFit numberOfLines={1}
        style={[styles.actionText, { color: ink, fontSize: compact ? 14 : 16 }]}>{label}</Text> : null}
    </TouchableOpacity>
  );

  return (
    <View style={{ minHeight: Math.min(contentHeight, 900) }}>
      <LinearGradient colors={isDark ? ['#112E2A', '#17473C', '#106351'] : ['#D6F8EB', '#E9FDF5', '#C2F0DC']}
        style={[styles.hero, { paddingTop: topInset + (compact ? 6 : 10) }]}>
        <View style={styles.top}>
          <RoundButton label="Profile" onPress={onProfile} background={glass}>
            {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} /> :
              <Text style={[styles.initial, { color: ink }]}>{(name || 'U').charAt(0).toUpperCase()}</Text>}
          </RoundButton>
          <View style={{ flex: 1 }} />
          <RoundButton label="Edit monthly budget" icon="wallet-outline" onPress={onBudget} background={glass} color={ink} />
          <RoundButton label="Notifications" icon="notifications-outline" onPress={onNotifications} background={glass} color={ink} />
        </View>
        <Text style={[styles.label, { color: ink, marginTop: compact ? 6 : 12 }]}>Available balance</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}
          style={[styles.amount, { color: ink, fontSize: Math.min(width * 0.145, compact ? 47 : 60) }]}>
          {whole == null ? '—' : whole.startsWith('-') ? '−₹' + whole.slice(1) : '₹' + whole}
          {fraction != null && <Text style={{ color: accent }}>.{fraction}</Text>}
        </Text>
        <TouchableOpacity onPress={onBudget} accessibilityRole="button" activeOpacity={0.75}
          style={[styles.trend, { backgroundColor: isDark ? glass : '#FFFFFFCC' }]}>
          {change != null && <Ionicons name="arrow-up-outline" size={16} color={ink}
            style={{ transform: [{ rotate: change < 0 ? '135deg' : change > 0 ? '45deg' : '90deg' }] }} />}
          <Text style={[styles.trendText, { color: ink }]}>
            {change != null ? Math.abs(change) + '% this month' :
              stats?.month || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </Text>
        </TouchableOpacity>
        <Image source={require('../../../assets/dashboard-wallet.png')} accessible={false}
          resizeMode="contain" style={{ width: artWidth, height: artWidth / 2.2, marginTop: 5 }} />
        <View style={styles.backCard} />
        <TouchableOpacity onPress={onBudget} accessibilityRole="button" accessibilityHint="Edit monthly budget"
          activeOpacity={0.9} style={styles.card}>
          <LinearGradient colors={['#35975A', '#126A46', '#075338']} start={{ x: 0, y: 0 }} end={{ x: 0.45, y: 1 }}
            style={[styles.budget, { paddingVertical: compact ? 9 : 11 }]}>
            <View style={styles.between}>
              <Text style={styles.budgetTitle}>Monthly budget</Text>
              <Text style={styles.budgetTitle} numberOfLines={1} adjustsFontSizeToFit>
                {stats?.budget == null ? '—' : '₹' + money(stats.budget)}
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: Math.max(0, Math.min(percent, 100)) + '%' }]} />
            </View>
            <View style={styles.between}>
              <Text style={styles.caption}>{stats?.total_spent == null ? '—' : '₹' + money(stats.total_spent, 2) + ' spent'}</Text>
              <Text style={styles.caption}>{stats?.budget_percent == null ? '—' : percent + '%'}</Text>
            </View>
          </LinearGradient>
        </TouchableOpacity>
      </LinearGradient>

      <View style={[styles.content, { paddingTop: spacious ? 16 : 12 }]}>
        <View style={styles.actions}>
          {action('add', 'Add expense', 'arrow-up-outline', 1.12)}
          {action('voice', 'Voice expense', 'mic-outline', 0)}
          {action('split', 'Split bill', 'people-outline', 1)}
        </View>
        <View style={[styles.between, { marginTop: spacious ? 15 : 8, minHeight: 34 }]}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.heading, { color: text }]}>Recent transactions</Text>
          <TouchableOpacity onPress={onHistory} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: isDark ? accent : '#075C33', fontSize: 15 }}>View all</Text>
          </TouchableOpacity>
        </View>
        {recent.map((exp, index) => (
          <TransactionRow key={exp.id ?? index} compact exp={exp} isDark={isDark} colors={colors}
            formatDate={formatDate} onPressExpense={onEdit} onDeleteExpense={onDelete} />
        ))}
        {!recent.length && <Text style={[styles.empty, { color: text }]}>
          {stats ? 'No expenses yet' : 'Loading transactions…'}
        </Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingHorizontal: 16, borderBottomLeftRadius: 46, borderBottomRightRadius: 46, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  initial: { fontSize: 19, fontWeight: '700' },
  label: { fontSize: 18, letterSpacing: -0.5, fontWeight: '500' },
  amount: { fontWeight: '700', letterSpacing: -2.6, marginVertical: 2, maxWidth: '100%', includeFontPadding: false },
  trend: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 24, borderWidth: 1, borderColor: '#ffffffaf' },
  trendText: { fontSize: 13, fontWeight: '500' },
  backCard: { width: '92%', height: 36, marginBottom: -24, backgroundColor: '#419C5FAC', borderRadius: 19 },
  card: { width: '100%', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  budget: { paddingHorizontal: 20, borderRadius: 21, borderWidth: 1, borderColor: '#ffffff42' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  budgetTitle: { color: 'white', fontSize: 16, fontWeight: '600', flexShrink: 1 },
  track: { height: 9, borderRadius: 8, backgroundColor: '#ffffff57', marginTop: 9, marginBottom: 5 },
  fill: { height: '100%', backgroundColor: '#8CFFCD', borderRadius: 8 },
  caption: { fontSize: 13.5, fontWeight: '500', color: 'white', flexShrink: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 9 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 46,
    paddingHorizontal: 5, borderRadius: 32 },
  actionText: { flexShrink: 1, fontWeight: '600', letterSpacing: -0.4 },
  heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.8, flexShrink: 1 },
  empty: { fontSize: 15, textAlign: 'center', paddingVertical: 26 },
});
