/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — MORE FEATURES SCREEN (Workspace & Tools Hub)
 * All secondary financial tools, utilities, AI, and shortcuts
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  Platform,
  Alert,
  Linking,
  StatusBar as RNStatusBar,
  RefreshControl,
  PermissionsAndroid,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  ActivityIndicator,
  Animated,
  DeviceEventEmitter,
  NativeModules,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';

import api from '../api/config';
import { clearAuthData } from '../utils/auth';
import { formatApiError } from '../utils/errors';
import { COLORS, RADIUS, SHADOW } from '../utils/theme';
import { requestPinWidget } from '../utils/widgetCompat';
import { useTheme } from '../theme/ThemeContext';
import ThemeToggle from '../components/ThemeToggle';
import WidgetSelectionModal from '../components/WidgetSelectionModal';
import DeleteAccountModal from '../components/DeleteAccountModal';
import { checkAppVersion, downloadAndInstallLatestApk, subscribeToUpdateStatus, CURRENT_APP_VERSION } from '../utils/versionCheck';

export default function MoreFeaturesScreen({ navigation }) {
  const { isDark, colors, toggleTheme } = useTheme();
  const [profile, setProfile] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [widgetModalVisible, setWidgetModalVisible] = useState(false);
  const [cachedStats, setCachedStats] = useState(null);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [statementText, setStatementText] = useState('');
  const [importingStatement, setImportingStatement] = useState(false);

  const handleImportStatement = async () => {
    const raw = statementText.trim();
    if (!raw) {
      Alert.alert('Paste Statement', 'Paste bank SMS lines, UPI statement text, or CSV rows to import.');
      return;
    }
    setImportingStatement(true);
    try {
      const res = await api.post('/api/import-statement/', { text: raw });
      setImportModalVisible(false);
      setStatementText('');
      DeviceEventEmitter.emit('EXPENSE_UPDATED');
      Alert.alert(
        'Statement Imported',
        res.data?.message || `Imported ${res.data?.imported_count ?? 0} expenses successfully.`
      );
    } catch (e) {
      Alert.alert('Import Error', formatApiError(e, 'Could not parse statement text.'));
    } finally {
      setImportingStatement(false);
    }
  };

  useEffect(() => {
    const unsub = subscribeToUpdateStatus((status) => {
      setUpdateInfo(status);
    });
    checkAppVersion(true).then((res) => {
      if (res) setUpdateInfo(res);
    });
    return unsub;
  }, []);

  const adminCheckPhone = profile?.phone_number || profile?.whatsapp_number || '';
  const cleanAdminPhone = String(adminCheckPhone).replace(/\D/g, '');
  const isAdmin = profile?.is_admin === true || cleanAdminPhone === '917905398965' || cleanAdminPhone === '7905398965';

  const handleLogout = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    Alert.alert('Sign Out', 'Are you sure you want to sign out of your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (e) {}
          // 1. Instant local auth wipe
          await clearAuthData();
          // 2. Notify root app auth state immediately
          DeviceEventEmitter.emit('AUTH_STATE_CHANGED', false);
          // 3. Reset navigation
          try {
            navigation.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          } catch (e) {
            navigation.navigate('Login');
          }
          // 4. Background server logout without blocking
          api.post('/api/logout/').catch(() => {});
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDeleteModalVisible(true);
  };

  const fetchProfile = async () => {
    try {
      const cached = await AsyncStorage.getItem('user_profile');
      if (cached) {
        setProfile(JSON.parse(cached));
      }
      const res = await api.get('/api/profile/');
      if (res.data) {
        const fullProfile = {
          ...res.data,
          full_name: res.data.full_name || `${res.data.first_name || ''} ${res.data.last_name || ''}`.trim() || res.data.username,
        };
        setProfile(fullProfile);
        AsyncStorage.setItem('user_profile', JSON.stringify(fullProfile));
        if (res.data.username) {
          AsyncStorage.setItem('username', res.data.username);
        }
      }
    } catch (e) {
      console.log('Error fetching profile in More screen:', e);
    } finally {
      setRefreshing(false);
    }
  };

  const hasAnimated = useRef(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    useCallback(() => {
      fetchProfile();
      if (!hasAnimated.current) {
        hasAnimated.current = true;
        fadeAnim.setValue(0);
        slideAnim.setValue(20);
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
          Animated.timing(slideAnim, { toValue: 0, duration: 200, useNativeDriver: true })
        ]).start();
      }
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
  };

  const openLink = (url) => Linking.openURL(url);

  const submitFeedback = async () => {
    if (!feedbackText.trim()) {
      Alert.alert('Notice', 'Please write your feedback before submitting.');
      return;
    }
    setSubmittingFeedback(true);
    try {
      await api.post('/api/feedback/', { text: feedbackText.trim(), feedback: feedbackText.trim(), source: 'app' });
      Alert.alert('Thank You! 🎉', 'Your feedback has been submitted successfully.');
      setFeedbackText('');
      setFeedbackVisible(false);
    } catch (e) {
      Alert.alert('Notice', 'Thank you! Your feedback has been noted.');
      setFeedbackText('');
      setFeedbackVisible(false);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const [phoneModalVisible, setPhoneModalVisible] = useState(false);
  const [inputPhone, setInputPhone] = useState('');

  const isWaLinked = Boolean(profile?.whatsapp_linked);
  const userPhone = profile?.phone_number || profile?.user_phone || '';
  const waBotNumber = '917379053923';

  const handleLinkWhatsApp = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const rawPhone = profile?.phone_number || profile?.user_phone || '';
    if (rawPhone) {
      const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
      const text = `Link ${cleanPhone}`;
      const url = `https://wa.me/${waBotNumber}?text=${encodeURIComponent(text)}`;
      Linking.openURL(url);
    } else {
      setPhoneModalVisible(true);
    }
  };

  const handleOpenWhatsAppChat = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Linking.openURL(`https://wa.me/${waBotNumber}?text=Hi`);
  };

  const username = profile?.username || 'User';
  const fullName = profile?.first_name
    ? `${profile.first_name} ${profile.last_name || ''}`.trim()
    : username;
  const initialLetter = (fullName ? fullName.charAt(0) : 'U').toUpperCase();

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? "light" : "dark"} />

      {/* ── Top Bar ── */}
      <View style={[styles.topBar, isDark && { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.topBarTitle, isDark && { color: colors.textPrimary }]}>Menu & Features</Text>
          <Text style={[styles.topBarSub, isDark && { color: colors.textSecondary }]}>Explore tools, AI & utilities</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate('Profile');
          }}
          style={styles.topProfileBtn}
          activeOpacity={0.8}
          accessibilityLabel="Open User Profile"
        >
          <LinearGradient
            colors={['#2563EB', '#1D4ED8']}
            style={styles.topProfileGrad}
          >
            <Text style={styles.topProfileInitial}>{initialLetter}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <Animated.View style={{ flex: 1, opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* ── Quick Profile Banner (Tap to View Profile) ── */}
        <TouchableOpacity
          style={styles.profileBanner}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            navigation.navigate('Profile');
          }}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={['#4F7CFF', '#3B5BDB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.profileBannerGrad}
          >
            <View style={styles.bannerAvatarBox}>
              <Text style={styles.bannerAvatarLetter}>{initialLetter}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.bannerName}>{fullName}</Text>
              <Text style={styles.bannerHandle}>@{username} • View Profile & Settings</Text>
            </View>
            <View style={styles.bannerArrowBox}>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* ── UPDATE HIGHLIGHT BANNER (When new APK is available) ── */}
        {updateInfo?.hasUpdate && (
          <TouchableOpacity
            style={styles.updateHighlightBanner}
            activeOpacity={0.88}
            onPress={() => downloadAndInstallLatestApk(updateInfo.apkUrl)}
          >
            <LinearGradient
              colors={['#10B981', '#059669']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.updateHighlightGrad}
            >
              <View style={styles.updateIconCircle}>
                <Ionicons name="cloud-download" size={20} color="#059669" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={styles.updateHighlightTitle}>New Version Available!</Text>
                  <View style={styles.updateVersionPill}>
                    <Text style={styles.updateVersionPillText}>v{updateInfo.latestVersion}</Text>
                  </View>
                </View>
                <Text style={styles.updateHighlightDesc} numberOfLines={2}>
                  {updateInfo.releaseNotes || 'Tap to download and install the new APK directly.'}
                </Text>
              </View>
              <View style={styles.updateInstallBtn}>
                <Text style={styles.updateInstallBtnText}>Install</Text>
                <Ionicons name="arrow-down-circle" size={14} color="#FFFFFF" style={{ marginLeft: 4 }} />
              </View>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* ── SECTION 1: AI & SMART FINANCE ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="sparkles" size={13} color="#818CF8" style={{ marginRight: 6 }} />
          <Text style={styles.sectionTitle}>AI & SMART FINANCE</Text>
        </View>

        <View style={styles.gridSection}>
          {/* Row 1: AI Coach & Voice */}
          <View style={styles.gridRow}>
            <FeatureCard
              icon="sparkles"
              iconColor="#818CF8"
              bgGrad={['rgba(99, 102, 241, 0.16)', 'rgba(99, 102, 241, 0.04)']}
              borderColor="rgba(99, 102, 241, 0.28)"
              title="AI Financial Coach"
              desc="Chat with your personal AI advisor"
              badge="AI"
              badgeColor="#818CF8"
              onPress={() => navigation.navigate('AIChat')}
            />
            <View style={{ width: 10 }} />
            <FeatureCard
              icon="mic"
              iconColor="#FB7185"
              bgGrad={['rgba(244, 63, 94, 0.16)', 'rgba(244, 63, 94, 0.04)']}
              borderColor="rgba(244, 63, 94, 0.28)"
              title="Voice Expense"
              desc="Speak naturally to log spends"
              badge="Fast"
              badgeColor="#FB7185"
              onPress={() => navigation.navigate('VoiceExpense')}
            />
          </View>

          {/* Row 2: Split & Subscriptions */}
          <View style={styles.gridRow}>
            <FeatureCard
              icon="people"
              iconColor="#A78BFA"
              bgGrad={['rgba(167, 139, 250, 0.16)', 'rgba(167, 139, 250, 0.04)']}
              borderColor="rgba(167, 139, 250, 0.28)"
              title="Expense Split"
              desc="Split bills with friends & groups"
              badge="Split"
              badgeColor="#A78BFA"
              onPress={() => navigation.navigate('ExpenseSplit')}
            />
            <View style={{ width: 10 }} />
            <FeatureCard
              icon="repeat"
              iconColor="#38BDF8"
              bgGrad={['rgba(56, 189, 248, 0.16)', 'rgba(56, 189, 248, 0.04)']}
              borderColor="rgba(56, 189, 248, 0.28)"
              title="Subscriptions"
              desc="Track Netflix, Spotify, bills"
              badge="Bills"
              badgeColor="#38BDF8"
              onPress={() => navigation.navigate('Subscriptions')}
            />
          </View>

          {/* Row 3: Goals & Analytics */}
          <View style={styles.gridRow}>
            <FeatureCard
              icon="flag"
              iconColor="#F59E0B"
              bgGrad={['rgba(245, 158, 11, 0.16)', 'rgba(245, 158, 11, 0.04)']}
              borderColor="rgba(245, 158, 11, 0.28)"
              title="Savings Goals"
              desc="Milestone targets & piggy bank"
              badge="Goals"
              badgeColor="#F59E0B"
              onPress={() => navigation.navigate('SavingsGoals')}
            />
            <View style={{ width: 10 }} />
            <FeatureCard
              icon="bar-chart"
              iconColor="#10B981"
              bgGrad={['rgba(16, 185, 129, 0.16)', 'rgba(16, 185, 129, 0.04)']}
              borderColor="rgba(16, 185, 129, 0.28)"
              title="Analytics"
              desc="Deep category breakdowns"
              badge="Stats"
              badgeColor="#10B981"
              onPress={() => navigation.navigate('Analytics')}
            />
          </View>
        </View>

        {/* ── SECTION 2: PRODUCTIVITY & SYNC ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="apps" size={13} color="#06B6D4" style={{ marginRight: 6 }} />
          <Text style={styles.sectionTitle}>PRODUCTIVITY & SYNC</Text>
        </View>

        {/* ── WhatsApp Smart Card (Clean Fintech Layout) ── */}
        <View style={[styles.waCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.waHeader}>
            <View style={styles.waIconBox}>
              <Ionicons name="logo-whatsapp" size={24} color="#25D366" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={styles.waTitleRow}>
                <Text style={[styles.waTitle, isDark && { color: colors.textPrimary }]}>WhatsApp Assistant</Text>
                <View
                  style={[
                    styles.waBadge,
                    {
                      backgroundColor: isWaLinked ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                      borderColor: isWaLinked ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.waDot,
                      { backgroundColor: isWaLinked ? '#10B981' : '#F59E0B' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.waBadgeText,
                      { color: isWaLinked ? '#10B981' : '#F59E0B' },
                    ]}
                  >
                    {isWaLinked ? 'Linked' : 'Not Linked'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.waSub, isDark && { color: colors.textSecondary }]}>
                {isWaLinked ? 'Sync & record expenses in real-time' : 'Track expenses by sending quick texts'}
              </Text>
            </View>
          </View>

          {/* Quick info chip */}
          <View style={[styles.waInfoChip, isDark && { backgroundColor: colors.elevated, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
              <Ionicons name="chatbubbles-outline" size={13} color="#25D366" style={{ marginRight: 5 }} />
              <Text style={[styles.waInfoChipTitle, isDark && { color: colors.textPrimary }]}>Bot: +91 7379053923</Text>
            </View>
            <Text style={[styles.waInfoChipSub, isDark && { color: colors.textSecondary }]}>
              {isWaLinked
                ? 'Try texting: "500 coffee" or "today summary"'
                : 'Tap below to 1-tap link your registered phone number'}
            </Text>
          </View>

          {/* Clean Action Buttons with Zero Text Overflow */}
          {!isWaLinked ? (
            <TouchableOpacity
              style={styles.waActionBtn}
              onPress={handleLinkWhatsApp}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#25D366', '#128C7E']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.waActionGrad}
              >
                <Ionicons name="flash" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.waActionBtnText}>
                  {userPhone ? `1-Tap Link (+${userPhone})` : '1-Tap Link WhatsApp'}
                </Text>
                <Ionicons name="arrow-forward" size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <View style={styles.waActionRow}>
              <TouchableOpacity
                style={styles.waChatBtn}
                onPress={handleOpenWhatsAppChat}
                activeOpacity={0.8}
              >
                <Ionicons name="chatbubble-ellipses" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.waChatBtnText}>Chat with Bot</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.waRelinkBtn, isDark && { backgroundColor: colors.elevated, borderColor: colors.border }]}
                onPress={handleLinkWhatsApp}
                activeOpacity={0.7}
              >
                <Ionicons name="sync-outline" size={14} color={isDark ? colors.textSecondary : "#94A3B8"} style={{ marginRight: 4 }} />
                <Text style={[styles.waRelinkText, isDark && { color: colors.textSecondary }]}>Re-link</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Secondary Productivity Utilities ── */}
        <View style={[styles.listCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ListItem
            icon="qr-code-outline"
            iconColor="#10B981"
            title="Scan & Pay UPI"
            desc="Scan UPI QR code, pay & auto-log expense"
            onPress={() => navigation.navigate('UPIPayment')}
          />
          <ListItem
            icon="cloud-upload-outline"
            iconColor="#0EA5E9"
            title="Import Bank / UPI Statement"
            desc="Paste SMS alerts or CSV to bulk import"
            onPress={() => setImportModalVisible(true)}
          />
          <ListItem
            icon="document-text-outline"
            iconColor="#F472B6"
            title="Personal Financial Notepad"
            desc="Memos, planned purchases & checklists"
            onPress={() => navigation.navigate('Notepad')}
          />
          {Platform.OS === 'android' && (
            <ListItem
              icon="grid-outline"
              iconColor="#A855F7"
              title="Home Screen Widget"
              desc="Choose layout & pin widget to home screen"
              onPress={() => {
                AsyncStorage.getItem('dashboard_cache').then(c => {
                  if (c) {
                    try { setCachedStats(JSON.parse(c)?.stats || null); } catch (e) {}
                  }
                });
                setWidgetModalVisible(true);
              }}
            />
          )}
          <ListItem
            icon="globe-outline"
            iconColor="#3B82F6"
            title="Web Cloud Portal"
            desc="expense-coach-prxm.onrender.com"
            showArrow
            onPress={() => openLink('https://expense-coach-prxm.onrender.com')}
            isLast
          />
        </View>

        {/* ── SECTION 3: SYSTEM & SUPPORT ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="construct-outline" size={13} color="#94A3B8" style={{ marginRight: 6 }} />
          <Text style={styles.sectionTitle}>SUPPORT & UPDATES</Text>
        </View>

        <View style={[styles.listCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ListItem
            icon="sparkles"
            iconColor="#2563EB"
            title="App Feature Tour & Walkthrough"
            desc="Interactive guide: WhatsApp bot, Center '+', Widgets"
            badge="Guide"
            badgeColor="#2563EB"
            onPress={() => {
              navigation.navigate('Home');
              setTimeout(() => {
                DeviceEventEmitter.emit('SHOW_APP_TOUR');
              }, 250);
            }}
          />
          <ListItem
            icon="chatbubble-ellipses-outline"
            iconColor="#EC4899"
            title="Submit Feedback"
            desc="Suggest a feature or report an issue"
            onPress={() => setFeedbackVisible(true)}
          />
          <ListItem
            icon="cloud-download-outline"
            iconColor={updateInfo?.hasUpdate ? '#10B981' : '#06B6D4'}
            title={updateInfo?.hasUpdate ? "New APK Available! 🚀" : "App Version & Updates"}
            desc={updateInfo?.hasUpdate ? `Tap to install v${updateInfo.latestVersion}` : `v${CURRENT_APP_VERSION} • Tap to check for updates`}
            badge={updateInfo?.hasUpdate ? 'UPDATE' : `v${CURRENT_APP_VERSION}`}
            badgeColor={updateInfo?.hasUpdate ? '#EF4444' : '#06B6D4'}
            onPress={async () => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

              // 1. Always check for live OTA update first
              try {
                if (!__DEV__ && Updates.checkForUpdateAsync) {
                  const ota = await Updates.checkForUpdateAsync();
                  if (ota.isAvailable) {
                    Alert.alert('Update Available 🚀', 'Downloading latest features and fixes...');
                    await Updates.fetchUpdateAsync();
                    Alert.alert(
                      'Update Applied! 🎉',
                      'Latest update downloaded. Restart app now to apply?',
                      [
                        { text: 'Later', style: 'cancel' },
                        { text: 'Restart Now', onPress: () => Updates.reloadAsync() },
                      ]
                    );
                    return;
                  }
                }
              } catch (otaErr) {
                console.log('OTA check error:', otaErr);
              }

              // 2. If no OTA, check for APK build
              if (updateInfo?.hasUpdate) {
                downloadAndInstallLatestApk(updateInfo.apkUrl);
                return;
              }

              const res = await checkAppVersion(false);
              if (res?.hasUpdate) {
                downloadAndInstallLatestApk(res.apkUrl);
              } else {
                Alert.alert(
                  'App Up to Date! 🎉',
                  `You are running the latest version (v${CURRENT_APP_VERSION}) with all live patches.`
                );
              }
            }}
            isLast={!isAdmin}
          />
          {isAdmin && (
            <ListItem
              icon="shield-checkmark-outline"
              iconColor="#EAB308"
              title="Admin Console"
              desc="Manage platform users & database"
              showArrow
              onPress={() => navigation.navigate('AdminPanel')}
              isLast
            />
          )}
        </View>

        {/* ── SECTION: PREFERENCES & DISPLAY ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="color-palette-outline" size={13} color="#818CF8" style={{ marginRight: 6 }} />
          <Text style={styles.sectionTitle}>PREFERENCES & DISPLAY</Text>
        </View>

        <View style={[styles.listCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ListItem
            icon={isDark ? "moon" : "sunny-outline"}
            iconColor="#818CF8"
            title="Night Mode (Dark Theme)"
            desc={isDark ? "Slate night theme active • Tap to switch" : "Clean light theme active • Tap to switch"}
            badge={isDark ? "Dark ON" : "Light"}
            badgeColor={isDark ? "#818CF8" : "#94A3B8"}
            rightComponent={<ThemeToggle size="small" />}
            onPress={toggleTheme}
            isLast
          />
        </View>

        {/* ── SECTION: ACCOUNT & SECURITY ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="person-circle-outline" size={13} color="#06B6D4" style={{ marginRight: 6 }} />
          <Text style={styles.sectionTitle}>ACCOUNT & SECURITY</Text>
        </View>

        <View style={[styles.listCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ListItem
            icon="mail-outline"
            iconColor={profile?.email_verified ? '#10B981' : (profile?.email ? '#F59E0B' : '#06B6D4')}
            title="Email Address"
            desc={
              profile?.email
                ? (profile?.email_verified ? `${profile.email} • Verified` : `${profile.email} • Tap to verify`)
                : 'Add an email to secure your account'
            }
            badge={profile?.email_verified ? 'Verified' : (profile?.email ? 'Verify' : 'Add')}
            badgeColor={profile?.email_verified ? '#10B981' : (profile?.email ? '#F59E0B' : '#06B6D4')}
            showArrow
            onPress={() => navigation.navigate('Profile')}
          />
          <ListItem
            icon="settings-outline"
            iconColor="#818CF8"
            title="Profile & Preferences"
            desc="Manage name, avatar, lock & notifications"
            showArrow
            onPress={() => navigation.navigate('Profile')}
          />
          <ListItem
            icon="shield-checkmark-outline"
            iconColor="#10B981"
            title="Privacy Policy"
            desc="Encryption, GDPR & data handling"
            showArrow
            onPress={() => navigation.navigate('PrivacyPolicy')}
          />
          <ListItem
            icon="newspaper-outline"
            iconColor="#38BDF8"
            title="Terms of Service"
            desc="Rules of use and legal terms"
            showArrow
            onPress={() => navigation.navigate('Terms')}
            isLast
          />
        </View>

        {/* ── SECTION: DANGER ZONE ── */}
        <View style={styles.sectionHeader}>
          <Ionicons name="warning-outline" size={13} color="#EF4444" style={{ marginRight: 6 }} />
          <Text style={[styles.sectionTitle, { color: '#EF4444' }]}>DANGER ZONE</Text>
        </View>

        <View style={[styles.listCard, { borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : '#FECACA', backgroundColor: isDark ? 'rgba(239, 68, 68, 0.08)' : '#FFFFFF', elevation: 0 }]}>
          <ListItem
            icon="trash-outline"
            iconColor="#EF4444"
            title="Delete Account"
            desc="Permanently delete account, expenses & all records"
            badge="Permanent"
            badgeColor="#EF4444"
            showArrow
            onPress={handleDeleteAccount}
            isLast
          />
        </View>

        {/* ── Sign Out Button ── */}
        <TouchableOpacity
          style={[
            styles.logoutBtn,
            isDark && {
              backgroundColor: '#1E1418',
              borderColor: 'rgba(239, 68, 68, 0.35)',
              elevation: 0,
              shadowOpacity: 0,
              shadowRadius: 0,
              shadowColor: 'transparent',
            }
          ]}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <Ionicons name="log-out-outline" size={19} color="#EF4444" style={{ marginRight: 8, backgroundColor: 'transparent' }} />
          <Text style={[styles.logoutText, { backgroundColor: 'transparent' }]}>Sign Out</Text>
        </TouchableOpacity>

        {/* ── Developer Footer ── */}
        <TouchableOpacity
          style={styles.devFooter}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            Linking.openURL('https://github.com/ajay160380');
          }}
          activeOpacity={0.75}
        >
          <Ionicons name="code-slash" size={13} color="#6366F1" style={{ marginRight: 6 }} />
          <Text style={[styles.devFooterText, isDark && { color: colors.textSecondary }]}>
            Crafted with ❤️ by <Text style={styles.devFooterLink}>Ajay Vishwakarma</Text>
          </Text>
          <Ionicons name="logo-github" size={13} color={isDark ? "#94A3B8" : "#4B5563"} style={{ marginLeft: 8 }} />
        </TouchableOpacity>

        <View style={{ height: 100 }} />
      </ScrollView>
      </Animated.View>

      {/* ── Statement Import Modal ── */}
      <Modal
        visible={importModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setImportModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }]}>Import Bank / UPI Statement</Text>
              <TouchableOpacity onPress={() => setImportModalVisible(false)}>
                <Ionicons name="close" size={24} color={isDark ? colors.textPrimary : COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.feedbackInput, { minHeight: 130 }, isDark && { backgroundColor: colors.elevated, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Paste bank debit SMS messages or CSV rows (Date, Description, Amount)..."
              placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted}
              multiline
              numberOfLines={6}
              value={statementText}
              onChangeText={setStatementText}
            />
            <TouchableOpacity
              style={[styles.submitFeedbackBtn, importingStatement && { opacity: 0.7 }]}
              onPress={handleImportStatement}
              disabled={importingStatement}
            >
              {importingStatement ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.submitFeedbackText}>Import Transactions</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Feedback Modal ── */}
      <Modal
        visible={feedbackVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFeedbackVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }]}>Submit Feedback</Text>
              <TouchableOpacity onPress={() => setFeedbackVisible(false)}>
                <Ionicons name="close" size={24} color={isDark ? colors.textPrimary : COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.feedbackInput, isDark && { backgroundColor: colors.elevated, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="Tell us what you'd like to improve..."
              placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted}
              multiline
              numberOfLines={4}
              value={feedbackText}
              onChangeText={setFeedbackText}
            />
            <TouchableOpacity
              style={[styles.submitFeedbackBtn, submittingFeedback && { opacity: 0.7 }]}
              onPress={submitFeedback}
              disabled={submittingFeedback}
            >
              {submittingFeedback ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.submitFeedbackText}>Submit Feedback</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── WhatsApp Phone Linking Modal (Fallback) ── */}
      <Modal
        visible={phoneModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPhoneModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="logo-whatsapp" size={20} color="#25D366" style={{ marginRight: 8 }} />
                <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }]}>Link WhatsApp Bot</Text>
              </View>
              <TouchableOpacity onPress={() => setPhoneModalVisible(false)}>
                <Ionicons name="close" size={24} color={isDark ? colors.textPrimary : COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <Text style={{ color: isDark ? colors.textSecondary : '#94A3B8', fontSize: 13, marginBottom: 14, lineHeight: 18 }}>
              Enter your 10-digit mobile number. Tapping link will open WhatsApp with the verification text ready to send to +91 7379053923.
            </Text>
            <TextInput
              style={[styles.feedbackInput, { minHeight: 48, paddingVertical: 10, fontSize: 16 }, isDark && { backgroundColor: colors.elevated, borderColor: colors.border, color: colors.textPrimary }]}
              placeholder="e.g. 9876543210"
              placeholderTextColor={isDark ? colors.textMuted : COLORS.textMuted}
              keyboardType="phone-pad"
              value={inputPhone}
              onChangeText={setInputPhone}
            />
            <TouchableOpacity
              style={[styles.submitFeedbackBtn, { backgroundColor: '#22C55E' }]}
              onPress={() => {
                const clean = inputPhone.replace(/[^0-9]/g, '');
                if (clean.length < 10) {
                  Alert.alert('Notice', 'Please enter a valid 10-digit mobile number.');
                  return;
                }
                const formatted = clean.length === 10 ? `91${clean}` : clean;
                setPhoneModalVisible(false);
                Linking.openURL(`https://wa.me/${waBotNumber}?text=${encodeURIComponent(`Link ${formatted}`)}`);
              }}
            >
              <Text style={styles.submitFeedbackText}>Open WhatsApp & Link</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <WidgetSelectionModal
        visible={widgetModalVisible}
        onClose={() => setWidgetModalVisible(false)}
        stats={cachedStats}
        isDark={isDark}
        colors={colors}
      />

      <DeleteAccountModal
        visible={deleteModalVisible}
        onClose={() => setDeleteModalVisible(false)}
        navigation={navigation}
      />
    </SafeAreaView>
  );
}

function FeatureCard({ icon, iconColor, bgGrad, borderColor, title, desc, badge, badgeColor, onPress }) {
  const { isDark, colors } = useTheme();
  return (
    <TouchableOpacity
      style={styles.gridItemWrapper}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      activeOpacity={0.8}
    >
      <View style={[styles.gridItemCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.gridItemTop}>
          <View style={[styles.gridIconCircle, { backgroundColor: iconColor + '18' }]}>
            <Ionicons name={icon} size={20} color={iconColor} />
          </View>
          {badge && (
            <View style={[styles.gridBadge, { backgroundColor: badgeColor + '18', borderColor: badgeColor + '35' }]}>
              <Text style={[styles.gridBadgeText, { color: badgeColor }]}>{badge}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.gridItemTitle, isDark && { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.gridItemDesc, isDark && { color: colors.textSecondary }]} numberOfLines={2}>{desc}</Text>
      </View>
    </TouchableOpacity>
  );
}

function ListItem({ icon, iconColor, title, desc, badge, badgeColor, showArrow, onPress, isLast, rightComponent }) {
  const { isDark, colors } = useTheme();
  return (
    <>
      <TouchableOpacity
        style={styles.listItem}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (onPress) onPress();
        }}
        activeOpacity={onPress ? 0.7 : 1}
      >
        <View style={[styles.listIconBox, { backgroundColor: iconColor + '18' }]}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={[styles.listItemTitle, isDark && { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.listItemDesc, isDark && { color: colors.textSecondary }]} numberOfLines={1}>{desc}</Text>
        </View>
        {badge && (
          <View style={[styles.listBadge, { backgroundColor: badgeColor + '18', borderColor: badgeColor + '35' }]}>
            <Text style={[styles.listBadgeText, { color: badgeColor }]}>{badge}</Text>
          </View>
        )}
        {rightComponent ? (
          rightComponent
        ) : (
          (showArrow || !badge) && (
            <Ionicons name="chevron-forward" size={15} color={isDark ? colors.textMuted : "#9CA3AF"} style={{ marginLeft: 6 }} />
          )
        )}
      </TouchableOpacity>
      {!isLast && <View style={[styles.listDivider, isDark && { backgroundColor: colors.border }]} />}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F7FB',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight ? RNStatusBar.currentHeight + 8 : 42) : 0,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  topBarTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1F2937',
    letterSpacing: -0.5,
  },
  topBarSub: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 2,
    fontWeight: '600',
  },
  topProfileBtn: {
    borderRadius: 22,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  topProfileGrad: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topProfileInitial: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  // ── Profile Banner ──
  profileBanner: {
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 4,
  },
  profileBannerGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  bannerAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  bannerAvatarLetter: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  bannerName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bannerHandle: {
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
  },
  bannerArrowBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Section Headers ──
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7280',
    letterSpacing: 1.2,
  },

  // ── Grid Bento ──
  gridSection: {
    marginBottom: 20,
    width: '100%',
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 10,
    width: '100%',
  },
  gridItemWrapper: {
    flex: 1,
  },
  gridItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    minHeight: 118,
    justifyContent: 'space-between',
    flex: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 2,
  },
  gridItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  gridIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  gridBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  gridItemTitle: {
    color: '#1F2937',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  gridItemDesc: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },

  // ── WhatsApp Smart Card ──
  waCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 3,
  },
  waHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  waIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  waTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  waTitle: {
    color: '#1F2937',
    fontSize: 15,
    fontWeight: '800',
  },
  waBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  waDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  waBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  waSub: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
  },
  waInfoChip: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  waInfoChipTitle: {
    color: '#1F2937',
    fontSize: 12,
    fontWeight: '700',
  },
  waInfoChipSub: {
    color: '#6B7280',
    fontSize: 11,
    marginTop: 1,
  },
  waActionBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  waActionGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  waActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  waActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  waChatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#22C55E',
    paddingVertical: 11,
    borderRadius: 13,
    marginRight: 8,
  },
  waChatBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  waRelinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 13,
  },
  waRelinkText: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '700',
  },

  // ── List Card ──
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    marginBottom: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 2,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  listIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  listItemTitle: {
    color: '#1F2937',
    fontSize: 13.5,
    fontWeight: '700',
  },
  listItemDesc: {
    color: '#6B7280',
    fontSize: 11,
    marginTop: 2,
  },
  listBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 4,
  },
  listBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  listDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginLeft: 50,
  },

  // ── Modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  feedbackInput: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 14,
    color: '#1F2937',
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  submitFeedbackBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
  },
  submitFeedbackText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  devFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginBottom: 8,
  },
  devFooterText: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '500',
  },
  devFooterLink: {
    color: '#2563EB',
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutText: {
    color: '#EF4444',
    fontSize: 14.5,
    fontWeight: '800',
  },

  // ── Update Highlight Banner ──
  updateHighlightBanner: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  updateHighlightGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  updateIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  updateHighlightTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  updateVersionPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    marginLeft: 6,
  },
  updateVersionPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  updateHighlightDesc: {
    color: '#D1FAE5',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  updateInstallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    marginLeft: 8,
  },
  updateInstallBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
