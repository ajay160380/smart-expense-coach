import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  Platform,
  Alert,
  Linking,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { addExpenseOfflineFirst } from '../utils/offlineSync';
import { sanitizeInput, sanitizeAmount } from '../utils/auth';
import { SHADOW } from '../utils/theme';

const UPI_CATEGORIES = [
  { key: 'shopping', label: 'Shopping', icon: '🛍️' },
  { key: 'food', label: 'Food', icon: '🍜' },
  { key: 'transport', label: 'Travel', icon: '🚗' },
  { key: 'bills', label: 'Bills', icon: '⚡' },
  { key: 'other', label: 'Other', icon: '📦' },
];

export default function UPIPaymentScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedOnce, setScannedOnce] = useState(false);

  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('shopping');
  const [saving, setSaving] = useState(false);

  const parseUpiUri = (rawData) => {
    const str = String(rawData || '').trim();
    if (!str.toLowerCase().startsWith('upi://pay')) return false;
    try {
      const queryPart = str.split('?')[1] || '';
      const params = {};
      queryPart.split('&').forEach((pair) => {
        const [k, v] = pair.split('=');
        if (k) params[decodeURIComponent(k).toLowerCase()] = decodeURIComponent((v || '').replace(/\+/g, ' '));
      });
      if (params.pa) setUpiId(params.pa);
      if (params.pn) setPayeeName(params.pn);
      if (params.am) setAmount(String(parseFloat(params.am) || ''));
      if (params.tn) setNote(params.tn);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } catch (e) {
      return false;
    }
  };

  const handleBarcodeScanned = ({ data }) => {
    if (scannedOnce) return;
    setScannedOnce(true);
    setScannerOpen(false);
    if (!parseUpiUri(data)) {
      Alert.alert('QR Scanned', 'This QR does not look like a UPI payment code. You can still enter details manually.');
    }
  };

  const logUpiExpense = async (parsedAmt) => {
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    const cleanPayee = sanitizeInput(payeeName || upiId || 'UPI Payment');
    const cleanNote = sanitizeInput(note);
    const desc = cleanNote ? `${cleanPayee} - ${cleanNote}` : `UPI: ${cleanPayee}`;
    await addExpenseOfflineFirst({
      amount: parsedAmt,
      category,
      description: desc.slice(0, 120),
      date: today,
    });
  };

  const handlePayAndLog = async (launchUpiApp) => {
    const cleanAmt = parseFloat(sanitizeAmount(amount));
    if (!cleanAmt || cleanAmt <= 0) {
      Alert.alert('Valid Amount Required', 'Please enter the payment amount in ₹.');
      return;
    }
    if (launchUpiApp && !upiId.trim().includes('@')) {
      Alert.alert('Valid UPI ID Required', 'Enter a valid UPI ID (e.g. merchant@okicici) or scan a QR code.');
      return;
    }

    setSaving(true);
    try {
      if (launchUpiApp) {
        const params = [
          `pa=${encodeURIComponent(upiId.trim())}`,
          `pn=${encodeURIComponent(payeeName.trim() || upiId.trim())}`,
          `am=${encodeURIComponent(cleanAmt.toFixed(2))}`,
          `cu=INR`,
        ];
        if (note.trim()) params.push(`tn=${encodeURIComponent(note.trim())}`);
        const upiUrl = `upi://pay?${params.join('&')}`;
        const supported = await Linking.canOpenURL(upiUrl);
        if (!supported) {
          Alert.alert('No UPI App Found', 'Could not open a UPI app on this device. You can still tap "Log Expense Only".');
          setSaving(false);
          return;
        }
        await Linking.openURL(upiUrl);
      }

      await logUpiExpense(cleanAmt);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        launchUpiApp ? 'UPI App Launched & Logged' : 'UPI Expense Logged',
        `₹${cleanAmt.toLocaleString('en-IN')} added to ${category}.`,
        [{ text: 'Done', onPress: () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('DashboardMain')) }]
      );
    } catch (e) {
      Alert.alert('Error', 'Could not complete UPI action. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Camera Permission Required', 'Allow camera access to scan BharatQR / UPI QR codes.');
        return;
      }
    }
    setScannedOnce(false);
    setScannerOpen(true);
  };

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.header, isDark && { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('DashboardMain'))}
          style={[styles.backBtn, isDark && { backgroundColor: colors.surface }]}
        >
          <Ionicons name="chevron-back" size={22} color={isDark ? colors.textPrimary : '#0F172A'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.textPrimary }]}>Scan & Pay UPI</Text>
        <View style={{ width: 38 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {scannerOpen ? (
            <View style={styles.cameraCard}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarcodeScanned}
              />
              <TouchableOpacity style={styles.closeScannerBtn} onPress={() => setScannerOpen(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700', marginLeft: 6 }}>Close Scanner</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity onPress={openScanner} activeOpacity={0.85}>
              <LinearGradient colors={['#10B981', '#059669']} style={styles.scanHeroCard}>
                <View style={styles.scanIconCircle}>
                  <Ionicons name="qr-code-outline" size={30} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <Text style={styles.scanHeroTitle}>Scan Any UPI / GPay / PhonePe QR</Text>
                  <Text style={styles.scanHeroSub}>Auto-fills payee, amount & logs instantly</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          )}

          <View style={[styles.formCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>Payee / Merchant Name</Text>
            <TextInput
              style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
              placeholder="e.g. Zomato, Chai Point"
              placeholderTextColor="#94A3B8"
              value={payeeName}
              onChangeText={setPayeeName}
            />

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>UPI ID (VPA)</Text>
            <TextInput
              style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
              placeholder="merchant@okaxis"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              value={upiId}
              onChangeText={setUpiId}
            />

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>Amount (₹)</Text>
            <TextInput
              style={[styles.input, styles.amountInput, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
              placeholder="0"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {UPI_CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[
                      styles.catChip,
                      isDark && { backgroundColor: colors.elevated, borderColor: colors.border },
                      active && styles.catChipActive,
                    ]}
                  >
                    <Text style={{ marginRight: 5 }}>{c.icon}</Text>
                    <Text style={[styles.catChipText, isDark && { color: colors.textPrimary }, active && { color: '#FFFFFF' }]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, isDark && { color: colors.textSecondary }]}>Note (Optional)</Text>
            <TextInput
              style={[styles.input, isDark && { backgroundColor: colors.elevated, color: colors.textPrimary, borderColor: colors.border }]}
              placeholder="Lunch, groceries, bill..."
              placeholderTextColor="#94A3B8"
              value={note}
              onChangeText={setNote}
            />

            <TouchableOpacity
              onPress={() => handlePayAndLog(true)}
              disabled={saving}
              style={{ marginTop: 6 }}
              activeOpacity={0.85}
            >
              <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.primaryBtn}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="flash" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.primaryBtnText}>Pay with UPI App & Auto-Log</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handlePayAndLog(false)}
              disabled={saving}
              style={[styles.secondaryBtn, isDark && { borderColor: colors.border }]}
            >
              <Text style={[styles.secondaryBtnText, isDark && { color: colors.textPrimary }]}>Log UPI Expense Only</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7FB', paddingTop: Platform.OS === 'android' ? 28 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center', ...SHADOW.sm },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  content: { padding: 16, paddingBottom: 40 },
  scanHeroCard: { flexDirection: 'row', alignItems: 'center', padding: 18, borderRadius: 20, marginBottom: 16, ...SHADOW.md },
  scanIconCircle: { width: 52, height: 52, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  scanHeroTitle: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
  scanHeroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 3 },
  cameraCard: { borderRadius: 20, overflow: 'hidden', height: 280, marginBottom: 16, backgroundColor: '#000' },
  camera: { flex: 1 },
  closeScannerBtn: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(15,23,42,0.85)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  formCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', ...SHADOW.sm },
  label: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14.5, color: '#0F172A', marginBottom: 12 },
  amountInput: { fontSize: 20, fontWeight: '800' },
  catChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0', marginRight: 8 },
  catChipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  catChipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  primaryBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 14, borderRadius: 14 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  secondaryBtn: { marginTop: 10, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  secondaryBtnText: { fontWeight: '700', fontSize: 14, color: '#334155' },
});
