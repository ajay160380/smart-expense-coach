/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — DASHBOARD SCREEN (COMPLETE REBUILD)
 * Full feature parity with website dashboard
 * ═══════════════════════════════════════════════════════════════
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView, KeyboardAvoidingView, ActivityIndicator, Image, StyleSheet, Dimensions, Platform, Alert, Animated, Easing, FlatList, Modal, Switch, Pressable, Keyboard, SectionList, DeviceEventEmitter, RefreshControl, Linking, AppState } from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Logo from '../components/Logo';
import { GlassCard, AnimatedNumber, EmptyState, StatCard, SectionHeader } from '../components/SharedComponents';
import DonutChart from '../components/DonutChart';
import { useTheme } from '../theme/ThemeContext';

import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { requestWidgetUpdate } from '../utils/widgetCompat';
import { AddExpenseWidget } from '../widgets/AddExpenseWidget';
import { WideExpenseWidget } from '../widgets/WideExpenseWidget';
import WidgetSelectionModal from '../components/WidgetSelectionModal';
import FeatureTourModal, { TOUR_STORAGE_KEY, getTourKeyForUser } from '../components/FeatureTourModal';
import WhatsAppLinkModal from '../components/WhatsAppLinkModal';
import AffordabilitySimulatorModal from '../components/AffordabilitySimulatorModal';
import AnimatedBotAvatar from '../components/AnimatedBotAvatar';
import { useFocusEffect } from '@react-navigation/native';
import api, { BASE_URL } from '../api/config';
import { getUsername, clearAuthData, getToken } from '../utils/auth';
import { COLORS, CAT_COLORS, CAT_ICONS, RADIUS, SHADOW, getFallbackIcon } from '../utils/theme';
import { formatApiError } from '../utils/errors';
import { useAutoCapture } from '../utils/useAutoCapture';
import { scheduleRandomNotifications } from '../utils/localNotifications';
import { deleteExpenseOfflineFirst, processMutationQueue, mergePendingMutationsIntoStats } from '../utils/offlineSync';

const { width } = Dimensions.get('window');

const DEFAULT_QUICK_SHORTCUTS = [
  { id: '1', label: 'Chai / Coffee', amount: '20', category: 'food', icon: '☕', color: '#F59E0B' },
  { id: '2', label: 'Snacks / Food', amount: '100', category: 'food', icon: '🍔', color: '#EC4899' },
  { id: '3', label: 'Petrol / Fuel', amount: '200', category: 'transport', icon: '⛽', color: '#06B6D4' },
  { id: '4', label: 'Auto / Cab', amount: '80', category: 'transport', icon: '🚕', color: '#EAB308' },
  { id: '5', label: 'Groceries', amount: '300', category: 'shopping', icon: '🛒', color: '#10B981' },
  { id: '6', label: 'Fun / Movie', amount: '250', category: 'entertainment', icon: '🍿', color: '#8B5CF6' },
];

const AVAILABLE_SHORTCUT_ICONS = [
  '☕', '🍔', '⛽', '🚕', '🛒', '🍿', '🥛', '🍕', '🏋️', '💊', '🎬', '👕', '💡', '📱', '🚬', '🍜', '🍩', '🍺', '🚗', '📚'
];

const AVAILABLE_SHORTCUT_CATEGORIES = [
  { id: 'food', label: 'Food', color: '#EC4899', icon: '🍜' },
  { id: 'transport', label: 'Transport', color: '#06B6D4', icon: '🚗' },
  { id: 'shopping', label: 'Shopping', color: '#10B981', icon: '🛍️' },
  { id: 'entertainment', label: 'Fun', color: '#8B5CF6', icon: '🎬' },
  { id: 'bills', label: 'Bills', color: '#EAB308', icon: '⚡' },
  { id: 'health', label: 'Health', color: '#EF4444', icon: '💊' },
  { id: 'other', label: 'Other', color: '#64748B', icon: '📦' },
];

const DEFAULT_ACTION_DOCK_KEYS = ['add', 'voice', 'split', 'history'];

const ALL_ACTION_SHORTCUTS = [
  { id: 'add', label: 'Add', icon: 'add', colors: ['#2563EB', '#1D4ED8'], screen: 'AddExpense', iconSize: 24, desc: 'Quickly log new expense' },
  { id: 'voice', label: 'Voice', icon: 'mic', colors: ['#4F46E5', '#3730A3'], screen: 'VoiceExpense', iconSize: 20, desc: 'Speak to record spend' },
  { id: 'afford', label: 'Can I Buy?', icon: 'help-circle', colors: ['#8B5CF6', '#6D28D9'], isAffordModal: true, iconSize: 20, desc: 'AI impulse purchase simulator' },
  { id: 'split', label: 'Split', icon: 'people', colors: ['#059669', '#047857'], screen: 'ExpenseSplit', iconSize: 20, desc: 'Split bills with friends' },
  { id: 'history', label: 'History', icon: 'receipt', colors: ['#0284C7', '#0369A1'], screen: 'History', iconSize: 19, desc: 'All transactions log' },
  { id: 'ai', label: 'AI Coach', icon: 'sparkles', colors: ['#2563EB', '#0284C7'], screen: 'AIChat', iconSize: 20, desc: 'Financial intelligence AI' },
  { id: 'goals', label: 'Goals', icon: 'flag', colors: ['#D97706', '#B45309'], screen: 'SavingsGoals', iconSize: 20, desc: 'Savings & milestone targets' },
  { id: 'subs', label: 'Subs', icon: 'repeat', colors: ['#7C3AED', '#6D28D9'], screen: 'Subscriptions', iconSize: 20, desc: 'Monthly subscriptions' },
  { id: 'notes', label: 'Notepad', icon: 'document-text', colors: ['#6366F1', '#4F46E5'], screen: 'Notepad', iconSize: 20, desc: 'Personal finance notes' },
  { id: 'analytics', label: 'Analytics', icon: 'bar-chart', colors: ['#0EA5E9', '#0284C7'], screen: 'Analytics', iconSize: 20, desc: 'Spending trend charts' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'logo-whatsapp', colors: ['#25D366', '#128C7E'], isWhatsApp: true, iconSize: 20, desc: 'Track via WhatsApp bot' },
  { id: 'budget', label: 'Budget', icon: 'wallet', colors: ['#2563EB', '#1E40AF'], isBudget: true, iconSize: 20, desc: 'Update monthly limit' },
];


export default function DashboardScreen({ navigation, route }) {
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [isScrolled, setIsScrolled] = useState(false);
  const [stats, setStats] = useState(null);
  const [dailyTip, setDailyTip] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [dismissedAnomalies, setDismissedAnomalies] = useState({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [username, setUsername] = useState('User');
  const [fullName, setFullName] = useState('');
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [newBudget, setNewBudget] = useState('');
  const [newMonthlyIncome, setNewMonthlyIncome] = useState('');
  const [dailyBudgetBasis, setDailyBudgetBasis] = useState('budget');
  const [dailyBudgetRollover, setDailyBudgetRollover] = useState(false);
  const [newBudgetCycleDay, setNewBudgetCycleDay] = useState('1');
  const [budgetSubmitting, setBudgetSubmitting] = useState(false);
  const [shakeBannerVisible, setShakeBannerVisible] = useState(true);
  const [dismissWhatsAppBanner, setDismissWhatsAppBanner] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [goals, setGoals] = useState([]);
  const [subsData, setSubsData] = useState(null);
  const [quickSavingGoalId, setQuickSavingGoalId] = useState(null);
  const [hideMicroSavingsWidget, setHideMicroSavingsWidget] = useState(false);
  const [hideRecurringRadarWidget, setHideRecurringRadarWidget] = useState(false);
  const [widgetModalVisible, setWidgetModalVisible] = useState(false);
  const [tourModalVisible, setTourModalVisible] = useState(false);
  const [waLinkModalVisible, setWaLinkModalVisible] = useState(false);
  const [affordModalVisible, setAffordModalVisible] = useState(false);

  // ── AUTO-POPUP FOR UNLINKED WHATSAPP BOT USERS ──
  useEffect(() => {
    if (!tourModalVisible && stats) {
      const isLinked = Boolean(stats?.whatsapp_linked || userProfile?.whatsapp_linked);
      if (!isLinked) {
        const timer = setTimeout(() => {
          setWaLinkModalVisible(true);
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [tourModalVisible, stats?.whatsapp_linked, userProfile?.whatsapp_linked]);

  // ── ONBOARDING TOUR AUTOMATIC LAUNCH FOR NEW USERS ──
  useEffect(() => {
    const checkAndShowTour = async () => {
      try {
        const userId = await AsyncStorage.getItem('userId');
        const userTourKey = getTourKeyForUser(userId);
        const pendingTour = await AsyncStorage.getItem('pending_onboarding_tour');
        const hasSeenTour = await AsyncStorage.getItem(userTourKey);

        if (pendingTour === 'true' || !hasSeenTour || route?.params?.showTour || route?.params?.isNewUser) {
          await AsyncStorage.removeItem('pending_onboarding_tour');
          setTimeout(() => {
            setTourModalVisible(true);
          }, 800);
        }
      } catch (e) { }
    };
    checkAndShowTour();

    const tourSub = DeviceEventEmitter.addListener('SHOW_APP_TOUR', () => {
      setTourModalVisible(true);
    });

    return () => {
      tourSub.remove();
    };
  }, [route?.params]);

  // ── LUXURY ULTRA-CLEAN ENTRANCE ANIMATIONS (ALWAYS FULL OPACITY, ZERO BLANK SCREEN) ──
  const animGreetingX = useRef(new Animated.Value(0)).current;
  const animGreetingOpacity = useRef(new Animated.Value(1)).current;

  const animCardScale = useRef(new Animated.Value(1)).current;
  const animCardY = useRef(new Animated.Value(0)).current;
  const animCardOpacity = useRef(new Animated.Value(1)).current;

  const animDockX = useRef(new Animated.Value(0)).current;
  const animDockOpacity = useRef(new Animated.Value(1)).current;

  const animListsY = useRef(new Animated.Value(0)).current;
  const animListsOpacity = useRef(new Animated.Value(1)).current;

  const hasRevealedRef = useRef(true);

  // ── CINEMATIC "DEEM TO DHEERE DHEERE LIGHT UP" TRANSITION ──
  const lightUpProgress = useRef(new Animated.Value(0)).current;
  const hasLightedUpRef = useRef(false);

  const triggerLightUpAnimation = useCallback(() => {
    lightUpProgress.setValue(0);
    Animated.timing(lightUpProgress, {
      toValue: 1,
      duration: 750,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      hasLightedUpRef.current = true;
    });
  }, [lightUpProgress]);

  const runEntranceAnimation = useCallback(() => {
    // Keep opacities at 100% so nothing ever flashes blank or stays hidden!
    animGreetingOpacity.setValue(1);
    animCardOpacity.setValue(1);
    animDockOpacity.setValue(1);
    animListsOpacity.setValue(1);
    animCardScale.setValue(1);
    animCardY.setValue(0);
    animGreetingX.setValue(0);
    animDockX.setValue(0);
    animListsY.setValue(0);
  }, []);

  // Immediate synchronous-like cache load on cold start mount
  useEffect(() => {
    AsyncStorage.getItem('dashboard_cache').then(cachedDashboard => {
      if (cachedDashboard) {
        try {
          const parsed = JSON.parse(cachedDashboard);
          if (parsed.stats) setStats(parsed.stats);
          if (parsed.tip) setDailyTip(parsed.tip);
          if (parsed.comp) setComparison(parsed.comp);
          if (parsed.anom) setAnomalies(parsed.anom);
          if (parsed.goals) setGoals(parsed.goals);
          if (parsed.subs) setSubsData(parsed.subs);
        } catch (e) { }
      }
    }).catch(() => { });
  }, []);

  useEffect(() => {
    // Listen for splash reveal event from MoneySplashScreen
    const sub = DeviceEventEmitter.addListener('splash_reveal', () => {
      hasRevealedRef.current = true;
      runEntranceAnimation();
      triggerLightUpAnimation();
    });

    // Fallback: If splash didn't run or completed early, light up gracefully
    const fallbackTimer = setTimeout(() => {
      if (!hasLightedUpRef.current) {
        triggerLightUpAnimation();
      }
    }, 1100);

    // Listen for expense created / edited / deleted to refresh in 0ms from optimistic cache
    const expSub = DeviceEventEmitter.addListener('EXPENSE_UPDATED', () => {
      hydrateFromCache();
    });

    const syncSub = DeviceEventEmitter.addListener('OFFLINE_SYNC_COMPLETED', () => {
      fetchDashboardData(false, true);
    });

    const userSub = DeviceEventEmitter.addListener('USERNAME_CHANGED', (newName) => {
      if (newName) setUsername(newName);
      fetchDashboardData(false, true);
    });

    // Instantly sync when user switches back from WhatsApp or another app
    let lastAppState = AppState.currentState;
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (lastAppState.match(/inactive|background/) && nextState === 'active') {
        api.get('/api/summary-stats/').then(async (res) => {
          if (res.data && typeof res.data.total_spent !== 'undefined') {
            setStats(await mergePendingMutationsIntoStats(res.data));
          }
        }).catch(() => {});
        fetchDashboardData(false, true);
      }
      lastAppState = nextState;
    });

    return () => {
      sub.remove();
      expSub.remove();
      syncSub.remove();
      userSub.remove();
      appStateSub.remove();
      clearTimeout(fallbackTimer);
    };
  }, [runEntranceAnimation, triggerLightUpAnimation]);

  useFocusEffect(
    useCallback(() => {
      runEntranceAnimation();
      if (!hasLightedUpRef.current) {
        triggerLightUpAnimation();
      }
    }, [runEntranceAnimation, triggerLightUpAnimation])
  );

  // ── Quick Action Dock Customizable State (1-8 items) ──
  const [actionDockKeys, setActionDockKeys] = useState(DEFAULT_ACTION_DOCK_KEYS);
  const [actionDockModalVisible, setActionDockModalVisible] = useState(false);
  const [tempActionDockKeys, setTempActionDockKeys] = useState(DEFAULT_ACTION_DOCK_KEYS);

  const loadCustomActionDock = async () => {
    try {
      const stored = await AsyncStorage.getItem('custom_action_dock');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setActionDockKeys(parsed);
          setTempActionDockKeys(parsed);
        }
      }
    } catch (e) { }
  };

  const saveActionDock = async (newKeys) => {
    setActionDockKeys(newKeys);
    setTempActionDockKeys(newKeys);
    try {
      await AsyncStorage.setItem('custom_action_dock', JSON.stringify(newKeys));
    } catch (e) { }
  };

  const toggleActionKey = (id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (tempActionDockKeys.includes(id)) {
      if (tempActionDockKeys.length <= 1) {
        Alert.alert('Notice', 'Please keep at least 1 shortcut in the dock.');
        return;
      }
      setTempActionDockKeys(prev => prev.filter(k => k !== id));
    } else {
      if (tempActionDockKeys.length >= 8) {
        Alert.alert('Limit Reached', 'You can select up to 8 shortcuts maximum.');
        return;
      }
      setTempActionDockKeys(prev => [...prev, id]);
    }
  };

  const handleActionPress = (action) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (action.isAffordModal) {
      setAffordModalVisible(true);
    } else if (action.isWhatsApp) {
      openWhatsApp();
    } else if (action.isBudget) {
      openBudgetModal();
    } else if (action.screen) {
      navigation.navigate(action.screen);
    }
  };

  // ── 1-Tap Log Customizable State ──
  const [quickShortcuts, setQuickShortcuts] = useState(DEFAULT_QUICK_SHORTCUTS);
  const [shortcutsModalVisible, setShortcutsModalVisible] = useState(false);
  const [shortcutFormVisible, setShortcutFormVisible] = useState(false);
  const [editShortcutItem, setEditShortcutItem] = useState(null);
  const [shortcutLabel, setShortcutLabel] = useState('');
  const [shortcutAmount, setShortcutAmount] = useState('');
  const [shortcutCategory, setShortcutCategory] = useState('food');
  const [shortcutIcon, setShortcutIcon] = useState('☕');

  const loadCustomShortcuts = async () => {
    try {
      const stored = await AsyncStorage.getItem('custom_quick_shortcuts');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuickShortcuts(parsed);
        }
      }
    } catch (e) { }
  };

  const saveQuickShortcuts = async (newList) => {
    setQuickShortcuts(newList);
    try {
      await AsyncStorage.setItem('custom_quick_shortcuts', JSON.stringify(newList));
    } catch (e) { }
  };

  const handleDeleteShortcut = (id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const updated = quickShortcuts.filter(s => (s.id || s.label) !== id);
    saveQuickShortcuts(updated);
  };

  const handleQuickDeposit = async (goalId, amount) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setQuickSavingGoalId(goalId);

      // Optimistic state update
      setGoals(prev => prev.map(g => {
        if (g.id === goalId) {
          const newSaved = Math.min((g.saved_amount || 0) + amount, g.target_amount || 1);
          const newPct = Math.min(100, Math.round((newSaved / (g.target_amount || 1)) * 100));
          return { ...g, saved_amount: newSaved, progress_percent: newPct };
        }
        return g;
      }));

      const res = await api.post(`/savings-goals/${goalId}/update/`, { add_amount: amount });
      if (res.data?.status === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Deposit Saved! 🎯', res.data.message || `₹${amount} added successfully!`);
        setGoals(prev => prev.map(g => {
          if (g.id === goalId) {
            return {
              ...g,
              saved_amount: res.data.saved_amount,
              progress_percent: res.data.progress_percent,
              is_completed: res.data.is_completed,
            };
          }
          return g;
        }));
      }
    } catch (err) {
      console.error('Quick deposit error:', err);
      Alert.alert('Deposit Failed', 'Could not record quick savings. Please try again.');
      api.get('/api/savings-goals/').then(r => {
        if (r.data?.goals) setGoals(r.data.goals);
      }).catch(() => { });
    } finally {
      setQuickSavingGoalId(null);
    }
  };

  const handleDismissMicroSavings = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHideMicroSavingsWidget(true);
    await AsyncStorage.setItem('hide_micro_savings_widget', 'true');
  };

  const handleDismissRecurringRadar = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHideRecurringRadarWidget(true);
    await AsyncStorage.setItem('hide_recurring_radar_widget', 'true');
  };

  const navigateToGoals = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      navigation.navigate('Goals');
    } catch (e) {
      navigation.navigate('SavingsGoals');
    }
  };

  const handleOpenAddShortcut = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditShortcutItem(null);
    setShortcutLabel('');
    setShortcutAmount('');
    setShortcutCategory('food');
    setShortcutIcon('☕');
    setShortcutFormVisible(true);
  };

  const handleOpenEditShortcut = (item) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditShortcutItem(item);
    setShortcutLabel(item.label || '');
    setShortcutAmount(item.amount ? item.amount.toString() : '');
    setShortcutCategory(item.category || 'food');
    setShortcutIcon(item.icon || '☕');
    setShortcutFormVisible(true);
  };

  const handleSaveShortcut = () => {
    if (!shortcutLabel.trim()) {
      Alert.alert('Notice', 'Please enter a name for this shortcut.');
      return;
    }
    const parsedAmt = parseFloat(shortcutAmount);
    if (isNaN(parsedAmt) || parsedAmt <= 0) {
      Alert.alert('Notice', 'Please enter a valid amount.');
      return;
    }

    const catObj = AVAILABLE_SHORTCUT_CATEGORIES.find(c => c.id === shortcutCategory);
    const color = catObj ? catObj.color : '#06B6D4';

    let updated;
    if (editShortcutItem) {
      updated = quickShortcuts.map(s => {
        if ((s.id && s.id === editShortcutItem.id) || s.label === editShortcutItem.label) {
          return {
            ...s,
            label: shortcutLabel.trim(),
            amount: Math.round(parsedAmt).toString(),
            category: shortcutCategory,
            icon: shortcutIcon,
            color,
          };
        }
        return s;
      });
    } else {
      const newItem = {
        id: Date.now().toString(),
        label: shortcutLabel.trim(),
        amount: Math.round(parsedAmt).toString(),
        category: shortcutCategory,
        icon: shortcutIcon,
        color,
      };
      updated = [...quickShortcuts, newItem];
    }

    saveQuickShortcuts(updated);
    setShortcutFormVisible(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleResetShortcuts = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert('Reset Shortcuts', 'Restore original default 1-Tap Log shortcuts?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () => {
          saveQuickShortcuts(DEFAULT_QUICK_SHORTCUTS);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    ]);
  };
  const handleSaveBudget = async () => {
    const parsedBudget = parseFloat(newBudget);
    if (isNaN(parsedBudget) || parsedBudget <= 0) {
      Alert.alert('Invalid Budget', 'Please enter a valid positive number for the budget.');
      return;
    }

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) { }

    // 1-Tap Instant UI Close & Optimistic Update
    setBudgetModalVisible(false);
    setStats(prev => prev ? ({ ...prev, monthly_budget: parsedBudget }) : prev);

    const parsedCycleDay = parseInt(newBudgetCycleDay, 10);
    const payload = {
      budget: parsedBudget,
      daily_budget_basis: dailyBudgetBasis,
      daily_budget_rollover: dailyBudgetRollover,
    };
    if (newMonthlyIncome && newMonthlyIncome.trim()) {
      const parsedIncome = parseFloat(newMonthlyIncome);
      if (!isNaN(parsedIncome) && parsedIncome >= 0) {
        payload.monthly_income = parsedIncome;
      }
    } else {
      payload.monthly_income = null;
    }
    if (!isNaN(parsedCycleDay) && parsedCycleDay >= 1 && parsedCycleDay <= 28) {
      payload.budget_cycle_start_day = parsedCycleDay;
    }

    // Sync with backend asynchronously
    try {
      await api.post('/api/profile/', payload);
      fetchDashboardData(false, true);
    } catch (error) {
      console.error('Budget save error:', error);
      fetchDashboardData(false, true);
    }
  };

  const handleDeleteExpense = (expenseId) => {
    Alert.alert(
      "Delete Expense",
      "Are you sure you want to delete this expense?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch (e) { }
            // Instant 0ms deletion from local state and cache, background sync with server
            setStats(prev => {
              if (!prev) return prev;
              const target = (prev.recent_expenses || []).find(e => e.id === expenseId);
              const amt = parseFloat(target?.amount || 0);
              const newSpent = Math.max(0, (parseFloat(prev.total_spent) || 0) - amt);
              const limit = parseFloat(prev.budget) || 0;
              return {
                ...prev,
                total_spent: newSpent,
                remaining: Math.max(0, limit - newSpent),
                budget_percent: limit > 0 ? Math.min(100, Math.round((newSpent / limit) * 100)) : 0,
                transaction_count: Math.max(0, (prev.transaction_count || 1) - 1),
                recent_expenses: (prev.recent_expenses || []).filter(e => e.id !== expenseId),
              };
            });
            await deleteExpenseOfflineFirst(expenseId);
            fetchDashboardData(false, true);
          }
        }
      ]
    );
  };

  const isFetchingDashboardRef = useRef(false);
  const lastFetchDashboardTimeRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  const hydrateFromCache = async () => {
    try {
      const cachedDashboard = await AsyncStorage.getItem('dashboard_cache');
      if (cachedDashboard) {
        const parsed = JSON.parse(cachedDashboard);
        if (parsed.stats) setStats(parsed.stats);
        if (parsed.tip) setDailyTip(parsed.tip);
        if (parsed.comp) setComparison(parsed.comp);
        if (parsed.anom) setAnomalies(parsed.anom);
        if (parsed.goals) setGoals(parsed.goals);
        if (parsed.subs) setSubsData(parsed.subs);
        setLoading(false);
        return true;
      }
    } catch (e) {}
    return false;
  };

  const fetchDashboardData = async (isInitialOrForce = false, bypassThrottle = false) => {
    const now = Date.now();
    if (isFetchingDashboardRef.current) return;
    if (!isInitialOrForce && !bypassThrottle && now - lastFetchDashboardTimeRef.current < 15000) return;
    isFetchingDashboardRef.current = true;
    lastFetchDashboardTimeRef.current = now;
    try {
      // ── 1. LOAD CACHED DATA IMMEDIATELY (Only on cold start initial render) ──
      if (isInitialOrForce) {
        const hasCache = await hydrateFromCache();
        if (!hasCache) setLoading(true);
      }

      // ── 2. QUICK USER & PREFERENCES SYNC (Parallel) ──
      getUsername().then(name => { if (name) setUsername(name); }).catch(() => { });
      AsyncStorage.getItem('user_profile').then(cachedProfile => {
        if (cachedProfile) {
          const parsed = JSON.parse(cachedProfile);
          if (parsed.username) setUsername(parsed.username);
          if (parsed.full_name) setFullName(parsed.full_name);
          setUserProfile(parsed);
        }
      }).catch(() => { });

      api.get('/api/profile/').then(res => {
        if (res.data) {
          const uName = res.data.username;
          const fName = res.data.full_name || `${res.data.first_name || ''} ${res.data.last_name || ''}`.trim() || uName;
          if (uName) {
            setUsername(uName);
            AsyncStorage.setItem('username', uName);
          }
          if (fName) {
            setFullName(fName);
            AsyncStorage.setItem('full_name', fName);
          }
          const fullData = { ...res.data, full_name: fName };
          setUserProfile(fullData);
          AsyncStorage.setItem('user_profile', JSON.stringify(fullData));
        }
      }).catch(() => { });

      loadCustomShortcuts();
      loadCustomActionDock();

      AsyncStorage.getItem('dismiss_wa_banner').then(val => {
        if (val === 'true') setDismissWhatsAppBanner(true);
      }).catch(() => { });

      AsyncStorage.getItem('shake_banner_dismissed').then(val => {
        if (val === 'true') setShakeBannerVisible(false);
      }).catch(() => { });

      AsyncStorage.getItem('hide_micro_savings_widget').then(val => {
        if (val === 'true') setHideMicroSavingsWidget(true);
      }).catch(() => { });

      AsyncStorage.getItem('hide_recurring_radar_widget').then(val => {
        if (val === 'true') setHideRecurringRadarWidget(true);
      }).catch(() => { });

      const localHour = new Date().getHours();
      const localType = (localHour >= 18 || localHour < 5) ? 'night' : 'morning';

      // ── 3. ASYNC BACKGROUND AI TIP (Non-blocking, never stalls dashboard!) ──
      api.get(`/api/daily-tip/?type=${localType}&hour=${localHour}`).then(tipRes => {
        if (tipRes.data?.tip) {
          setDailyTip(tipRes.data.tip);
        }
      }).catch(() => { });

      // ── 4. FETCH ALL DASHBOARD STATS IN SINGLE ATOMIC REQUEST (10x FASTER) ──
      let newStats = null, newComp = null, newAnom = [];
      let newGoals = [];
      let newSubs = null;

      try {
        const allRes = await api.get('/api/dashboard-all/');
        const data = allRes.data;
        if (data.status === 'success') {
          if (data.stats) {
            newStats = await mergePendingMutationsIntoStats(data.stats);
            setStats(newStats);
            setLoading(false);
          }
          if (data.comparison) {
            newComp = data.comparison;
            setComparison(newComp);
          }
          if (data.anomalies) {
            newAnom = data.anomalies;
            setAnomalies(newAnom);
          }
          if (data.goals) {
            newGoals = data.goals;
            setGoals(newGoals);
          }
          if (data.subscriptions) {
            newSubs = data.subscriptions;
            setSubsData(newSubs);
          }
        }
      } catch (err) {
        // Fallback to concurrent individual requests if needed
        const [statsRes, compRes, anomRes, goalsRes, subsRes] = await Promise.allSettled([
          api.get('/api/summary-stats/'),
          api.get('/api/monthly-comparison/'),
          api.get('/api/anomalies/'),
          api.get('/api/savings-goals/'),
          api.get('/api/subscriptions/'),
        ]);

        if (statsRes.status === 'fulfilled') {
          newStats = await mergePendingMutationsIntoStats(statsRes.value.data);
          setStats(newStats);
          setLoading(false);
        }
        if (compRes.status === 'fulfilled') {
          newComp = compRes.value.data;
          setComparison(newComp);
        }
        if (anomRes.status === 'fulfilled') {
          newAnom = anomRes.value.data?.alerts || [];
          setAnomalies(newAnom);
        }
        if (goalsRes.status === 'fulfilled') {
          newGoals = goalsRes.value.data?.goals || [];
          setGoals(newGoals);
        }
        if (subsRes.status === 'fulfilled') {
          newSubs = subsRes.value.data;
          setSubsData(newSubs);
        }
      }

      // ── 5. SAVE FRESH DATA TO CACHE ──
      await AsyncStorage.setItem('dashboard_cache', JSON.stringify({
        stats: newStats || stats,
        tip: dailyTip,
        comp: newComp || comparison,
        anom: newAnom || anomalies,
        goals: newGoals.length > 0 ? newGoals : goals,
        subs: newSubs || subsData,
      }));

      // ── 6. UPDATE ANDROID HOME SCREEN WIDGETS ──
      try {
        const liveStats = newStats || stats;
        if (liveStats) {
          requestWidgetUpdate({
            widgetName: 'AddExpenseWidget',
            renderWidget: () => <AddExpenseWidget stats={liveStats} />,
            widgetNotFound: () => { },
          });
          requestWidgetUpdate({
            widgetName: 'WideExpenseWidget',
            renderWidget: () => <WideExpenseWidget stats={liveStats} />,
            widgetNotFound: () => { },
          });
        }
      } catch (e) { }

      // ── 7. SCHEDULE AUTO SMART NOTIFICATIONS (1-2 PER DAY: MORNING & NIGHT) ──
      try {
        const liveStats = newStats || stats;
        const safeLimit = liveStats?.safe_to_spend?.safe_limit_today;
        scheduleRandomNotifications({
          safeDailySpend: safeLimit ? Math.round(Number(safeLimit)) : null,
          name: userProfile?.name || userProfile?.username,
        });
      } catch (e) { }

    } catch (error) {
      console.error('Dashboard fetch error:', error);
      if (error.response?.status === 401) {
        navigation.replace('Login');
      }
    } finally {
      isFetchingDashboardRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const isInitial = !hasLoadedOnceRef.current;
      hasLoadedOnceRef.current = true;
      fetchDashboardData(isInitial);
    }, [])
  );

  // ── PHASE 9 AUTO-CAPTURE REALTIME SYNC ──
  useAutoCapture(() => {
    fetchDashboardData(false, true);
  });

  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboardData(false, true);
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await clearAuthData();
            DeviceEventEmitter.emit('AUTH_STATE_CHANGED', false);
            navigation.replace('Login');
          },
        },
      ]
    );
  };

  const openBudgetModal = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNewBudget(budget.toString());
    setNewMonthlyIncome(stats?.monthly_income ? String(stats.monthly_income) : '');
    setNewBudgetCycleDay(budgetCycleDay.toString());
    setDailyBudgetBasis(stats?.daily_budget?.basis || 'budget');
    setDailyBudgetRollover(Boolean(stats?.daily_budget?.rollover));
    setBudgetModalVisible(true);
  };

  const openWhatsApp = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const isLinked = stats?.whatsapp_linked || userProfile?.whatsapp_linked;
    if (isLinked) {
      Linking.openURL('https://wa.me/917379053923?text=Hi');
    } else {
      const rawPhone = userProfile?.phone_number || stats?.user_phone || '';
      const cleanDigits = rawPhone.replace(/[^0-9]/g, '');
      if (!cleanDigits) {
        try {
          const res = await api.post('/api/whatsapp/link-code/');
          if (res.data?.code) {
            Linking.openURL(`https://wa.me/917379053923?text=${encodeURIComponent('Link ' + res.data.code)}`);
            return;
          }
        } catch (e) { }
        setWaLinkModalVisible(true);
        return;
      }
      const phoneParam = cleanDigits.length === 10 ? `Link 91${cleanDigits}` : `Link ${cleanDigits}`;
      Linking.openURL(`https://wa.me/917379053923?text=${encodeURIComponent(phoneParam)}`);
    }
  };

  const exportData = async (format) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Alert.alert('Exporting', `Preparing your ${format.toUpperCase()} export...`);
      const token = await getToken();
      const authHeader = token ? `Token ${token}` : '';
      const url = `${BASE_URL}/api/export/${format}/`;
      const fileUri = `${FileSystem.cacheDirectory}ExpenseTracker_Report_${Date.now()}.${format}`;

      const downloadRes = await FileSystem.downloadAsync(url, fileUri, {
        headers: authHeader ? { Authorization: authHeader } : {}
      });

      if (downloadRes.status === 200) {
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          const mimeType = format === 'pdf' ? 'application/pdf' : 'text/csv';
          const uti = format === 'pdf' ? 'com.adobe.pdf' : 'public.comma-separated-values-text';
          await Sharing.shareAsync(downloadRes.uri, {
            mimeType: mimeType,
            dialogTitle: `Download Expense ${format.toUpperCase()}`,
            UTI: uti
          });
        } else {
          Alert.alert('Export Complete', `Saved to ${downloadRes.uri}`);
        }
      } else {
        Alert.alert('Export Error', `Export failed with status ${downloadRes.status}. Please check your connection.`);
      }
    } catch (e) {
      console.error('Export error:', e);
      Alert.alert('Export Error', 'An error occurred during export.');
    }
  };

  const spent = stats?.total_spent || 0;
  const budget = stats?.budget || 20000;
  const budgetCycleDay = stats?.budget_cycle_start_day || 1;
  const usedPercent = stats?.budget_percent || 0;
  const remaining = stats?.remaining || budget;
  const txCount = stats?.transaction_count || 0;
  const avgDay = stats?.avg_per_day || 0;
  const savingsRate = stats?.savings_rate || 100;
  const daysLeft = stats?.days_left || 0;
  const overspent = stats?.overspent || false;
  const recentExpenses = stats?.recent_expenses || [];
  const monthEndForecast = stats?.month_end_forecast || null;

  const activeActions = actionDockKeys
    .map(key => ALL_ACTION_SHORTCUTS.find(a => a.id === key))
    .filter(Boolean);

  const row1 = activeActions.slice(0, 4);
  const row2 = activeActions.length > 4 ? activeActions.slice(4) : [];

  const compDiff = comparison?.diff_percent || 0;
  const compMore = comparison?.is_more || false;

  // ── Calculated Real-Time Smart Metrics ──
  const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
  const todayExpenses = recentExpenses.filter(e => e.date && e.date.startsWith(todayStr));
  const spentToday = todayExpenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
  const safeDailySpend = daysLeft > 0 ? Math.max(0, Math.round(remaining / daysLeft)) : 0;

  let healthScore = 94;
  let healthLabel = 'Saver Pro';
  let healthColor = '#10B981';
  if (overspent || usedPercent > 100) {
    healthScore = 35;
    healthLabel = 'Overspent';
    healthColor = '#EF4444';
  } else if (usedPercent > 85) {
    healthScore = 55;
    healthLabel = 'Caution';
    healthColor = '#F59E0B';
  } else if (usedPercent > 65) {
    healthScore = 75;
    healthLabel = 'Balanced';
    healthColor = '#3B82F6';
  } else {
    healthScore = 94;
    healthLabel = 'Saver Pro';
    healthColor = '#10B981';
  }



  const parseTipContent = (text) => {
    const userFirstName = fullName?.split(' ')[0] || (username !== 'User' ? username : 'Ajay');
    const hour = new Date().getHours();
    const isNight = hour >= 21 || hour < 5;
    const isEvening = hour >= 17 && hour < 21;
    const isAfternoon = hour >= 12 && hour < 17;
    const isMorning = hour >= 5 && hour < 12;

    const currentGreeting = isMorning ? 'Good Morning' : isAfternoon ? 'Good Afternoon' : isEvening ? 'Good Evening' : 'Good Night';
    const greetingEmoji = isNight ? '🌙' : isEvening ? '🌆' : isAfternoon ? '☀️' : '🌅';
    const defaultGreeting = `${currentGreeting}${userFirstName ? `, ${userFirstName}` : ''}! ${greetingEmoji}`;

    if (!text) {
      return {
        greeting: defaultGreeting,
        body: isNight ? "Take a quiet moment to log today's expenses before you sleep." : "Stay mindful of your daily spending goals.",
      };
    }

    let cleaned = text.replace(/\*([^*]+)\*/g, '$1').replace(/\*/g, '').trim();
    const greetingRegex = /^(?:[🌅☀️🌆🌙✨🌌☕]*\s*)?(Good\s+(?:Morning|Afternoon|Evening|Night)(?:[,\s]+[^!.]+)?!?(?:\s*[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{FE0F}]+)?)(.*)$/iu;
    const match = cleaned.match(greetingRegex);

    if (match) {
      let matchedGreeting = match[1].trim();
      matchedGreeting = matchedGreeting.replace(
        /Good\s+(Morning|Afternoon|Evening|Night)(?:[,\s]+([^!.]+))?!?/iu,
        (m, p1, p2) => {
          const name = p2 ? `, ${p2.trim()}` : (userFirstName ? `, ${userFirstName}` : '');
          return `${currentGreeting}${name}!`;
        }
      );
      if (!matchedGreeting.includes(greetingEmoji)) {
        matchedGreeting = `${matchedGreeting} ${greetingEmoji}`.trim();
      }
      let body = (match[2] || '').trim().replace(/^[!.\-–—\s]+/, '').trim();
      if (!body) {
        body = isNight ? "Take a moment to log your expenses before you sleep." : "Stay mindful of your daily spending goals.";
      }
      return { greeting: matchedGreeting, body };
    }

    return { greeting: defaultGreeting, body: cleaned };
  };

  const cleanTipText = (text) => {
    return parseTipContent(text).body;
  };

  // ── Smart Financial Widgets Calculations ──
  const now = new Date();
  const currentDay = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, daysInMonth - currentDay);
  const monthElapsedPct = Math.min(100, Math.round((currentDay / daysInMonth) * 100));

  const totalSpentVal = Math.round(Number(stats?.total_spent) || 0);
  const budgetVal = Math.round(Number(stats?.budget) || 20000);
  const budgetUsedPct = Math.min(100, Math.round((totalSpentVal / budgetVal) * 100));
  const avgPerDayVal = Math.round(Number(stats?.avg_per_day) || (currentDay > 0 ? (totalSpentVal / currentDay) : 0));

  const safeData = stats?.safe_to_spend;
  const safeDailyVal = Math.round(Number(safeData?.safe_limit_today ?? Math.max(0, budgetVal - totalSpentVal) / daysLeftInMonth));
  const remainingTodayVal = Math.round(Number(safeData?.remaining_today ?? Math.max(0, safeDailyVal - (safeData?.today_spent || 0))));

  const rawWaPhone = (userProfile?.phone_number || stats?.user_phone || '').replace(/[^0-9]/g, '');
  const waFormattedPhone = rawWaPhone.length >= 10
    ? `+91 ${rawWaPhone.slice(-10, -5)} ${rawWaPhone.slice(-5)}`
    : (rawWaPhone ? `+${rawWaPhone}` : '');

  let velocityBadge = { label: 'Safe Pace 🔥', color: '#10B981', bg: 'rgba(16, 185, 129, 0.12)' };
  if (totalSpentVal >= budgetVal) {
    velocityBadge = { label: 'Exceeded 🚨', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' };
  } else if (avgPerDayVal > safeDailyVal * 1.25) {
    velocityBadge = { label: 'High Burn ⚡', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)' };
  } else if (avgPerDayVal > safeDailyVal) {
    velocityBadge = { label: 'Moderate ⚠️', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)' };
  }

  const activeGoal = (!goals || goals.length === 0)
    ? null
    : (goals.find(g => !g.is_completed) || goals[0]);

  const upcomingSubscriptions = (!subsData?.subscriptions || subsData.subscriptions.length === 0)
    ? []
    : [...subsData.subscriptions]
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 3);

  return (
    <View style={styles.container}>
      <StatusBar style={isScrolled ? (isDark ? 'light' : 'dark') : 'light'} />

      {/* Sticky status bar backdrop to prevent content bleed under clock & battery */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: insets.top || (Platform.OS === 'android' ? 36 : 44),
          backgroundColor: isScrolled ? (isDark ? colors.bg : '#F8FAFC') : 'transparent',
          borderBottomWidth: isScrolled ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
          zIndex: 9999,
        }}
      />

      {/* ── CINEMATIC ILLUMINATION CONTAINER (DHEERE DHEERE LIGHT UP) ── */}
      <Animated.View
        style={{
          flex: 1,
          opacity: lightUpProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0.25, 1],
          }),
          transform: [
            {
              scale: lightUpProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.95, 1],
              }),
            },
          ],
        }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          onScroll={(e) => {
            const offsetY = e.nativeEvent.contentOffset.y;
            if (offsetY > 40 && !isScrolled) setIsScrolled(true);
            else if (offsetY <= 40 && isScrolled) setIsScrolled(false);
          }}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" />}
          showsVerticalScrollIndicator={false}
        >
          {/* ── SLEEK OCEAN BLUE LOGO HEADER ── */}
          <LinearGradient
            colors={['#2563EB', '#1D4ED8', '#1E40AF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.heroHeaderContainer,
              { paddingTop: (insets.top > 0 ? insets.top : (Platform.OS === 'ios' ? 44 : 36)) + 12 }
            ]}
          >
            {/* Subtle Ambient Radial Glows */}
            <View style={styles.heroGlowCircle} />

            {/* Top Bar: Avatar with Thumbs-up | Month Pill | Notification Bell */}
            <Animated.View style={[styles.topHeaderRow, { opacity: animGreetingOpacity }]}>
              {/* Left: Avatar with Badge */}
              <TouchableOpacity
                onPress={() => navigation.navigate('Profile')}
                style={styles.heroAvatarBtn}
                activeOpacity={0.85}
              >
                <View style={styles.heroAvatarCircle}>
                  <Text style={styles.heroAvatarText}>
                    {(fullName || username || 'A').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.heroAvatarThumbBadge}>
                  <Text style={{ fontSize: 9 }}>👍</Text>
                </View>
              </TouchableOpacity>

              {/* Center: Month Dropdown Pill (e.g. "November 2026 ⌵") */}
              <TouchableOpacity
                onPress={openBudgetModal}
                style={styles.heroMonthPill}
                activeOpacity={0.8}
              >
                <Text style={styles.heroMonthPillText}>
                  {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </Text>
                <Ionicons name="chevron-down" size={12} color="#FFFFFF" style={{ marginLeft: 4 }} />
              </TouchableOpacity>

              {/* Right: Expense List / History Button */}
              <TouchableOpacity
                onPress={() => navigation.navigate('History')}
                style={styles.heroNotificationBtn}
                activeOpacity={0.8}
                accessibilityLabel="Transaction History"
              >
                <Ionicons name="receipt-outline" size={19} color="#FFFFFF" />
              </TouchableOpacity>
            </Animated.View>

            {/* Centered Balance Block (Direct Match to User Screenshot) */}
            <Animated.View style={[styles.heroBalanceBlock, { opacity: animCardOpacity, transform: [{ translateY: animCardY }, { scale: animCardScale }] }]}>
              <Text style={styles.heroBalanceLabel}>Total Spent</Text>
              <View style={styles.heroBalanceRow}>
                <Text style={styles.heroCurrencySymbol}>₹</Text>
                <AnimatedNumber
                  value={spent}
                  style={styles.heroBalanceAmount}
                />
                <Text style={styles.heroBalanceCents}>.00</Text>
              </View>

              {/* Remaining Balance & Budget Overview Badge (1-Tap Tap to Set Limit) */}
              <View style={styles.heroSpentBadgeRow}>
                <TouchableOpacity
                  style={styles.heroSpentBadge}
                  activeOpacity={0.78}
                  onPress={openBudgetModal}
                >
                  <Ionicons name="wallet-outline" size={13} color="#86EFAC" style={{ marginRight: 5 }} />
                  <Text style={styles.heroSpentBadgeText}>
                    Remaining: <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>₹{remaining.toLocaleString('en-IN')}</Text>
                  </Text>
                  <Text style={styles.heroSpentBudgetDivider}>•</Text>
                  <Text style={styles.heroSpentBudgetText}>
                    Limit: ₹{budget.toLocaleString('en-IN')}
                  </Text>
                  <View style={{ marginLeft: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1 }}>
                    <Text style={{ fontSize: 9.5, color: '#FFFFFF', fontWeight: '800' }}>EDIT</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Sub-Pill below balance (Translucent Frosted Pill) */}
              <TouchableOpacity
                style={styles.heroSubPill}
                onPress={openBudgetModal}
                activeOpacity={0.8}
              >
                <Text style={styles.heroSubPillText}>
                  {safeDailySpend > 0
                    ? `+₹${safeDailySpend.toLocaleString('en-IN')} safe per day  •  ${daysLeft}d left`
                    : `Budget Warning  •  ${daysLeft}d left`}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </LinearGradient>

          {/* ── CURVED WHITE SHEET CONTAINER ── */}
          <View style={[styles.sheetContainer, isDark && { backgroundColor: colors.bg }]}>

            {/* ── WHATSAPP BOT PROMO / LINK BANNER (FOR NEW / UNLINKED USERS) ── */}
            {(!stats?.whatsapp_linked && !userProfile?.whatsapp_linked && !dismissWhatsAppBanner) && (
              <Animated.View style={[
                styles.waModernCard,
                isDark ? styles.waModernCardDark : styles.waModernCardLight,
                { opacity: animGreetingOpacity }
              ]}>
                {/* Header row: Icon, Title, Badge & Dismiss Button */}
                <View style={styles.waModernHeader}>
                  <View style={[styles.waModernIconCircle, isDark && { backgroundColor: 'rgba(37, 211, 102, 0.12)', borderColor: 'rgba(37, 211, 102, 0.3)' }]}>
                    <Ionicons name="logo-whatsapp" size={24} color="#10B981" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={[styles.waModernTitle, isDark && { color: '#F8FAFC' }]}>
                        WhatsApp Smart Logger
                      </Text>
                      <View style={[styles.waModernSpeedBadge, isDark && { backgroundColor: 'rgba(37, 211, 102, 0.15)', borderColor: 'rgba(37, 211, 102, 0.3)' }]}>
                        <Ionicons name="flash" size={10} color="#059669" />
                        <Text style={[styles.waModernSpeedText, isDark && { color: '#34D399' }]}>10X FASTER</Text>
                      </View>
                    </View>
                    <Text style={[styles.waModernSubtitle, isDark && { color: '#94A3B8' }]}>
                      Send &quot;₹150 Chai&quot; or voice notes on WhatsApp to log expenses automatically!
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setDismissWhatsAppBanner(true);
                      AsyncStorage.setItem('dismiss_wa_banner', 'true');
                    }}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    style={[styles.waModernCloseBtn, isDark && { backgroundColor: 'rgba(255,255,255,0.08)' }]}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="close" size={16} color={isDark ? '#94A3B8' : '#64748B'} />
                  </TouchableOpacity>
                </View>

                {/* Action Button */}
                <TouchableOpacity
                  onPress={openWhatsApp}
                  activeOpacity={0.88}
                  style={styles.waModernActionTouch}
                >
                  <LinearGradient
                    colors={['#10B981', '#059669']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.waModernActionGradient}
                  >
                    <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.waModernActionText} numberOfLines={1} ellipsizeMode="tail">
                      {waFormattedPhone ? `Link WhatsApp (${waFormattedPhone})` : 'Connect WhatsApp Bot'}
                    </Text>
                    <Ionicons name="arrow-forward" size={15} color="#FFFFFF" style={{ marginLeft: 6 }} />
                  </LinearGradient>
                </TouchableOpacity>
              </Animated.View>
            )}

            {/* ── ANOMALY SPENDING INSIGHT (AI COACH) ── */}
            {anomalies.filter((_, i) => !dismissedAnomalies[i]).length > 0 && (
              <Animated.View style={[styles.aiInsightCard, isDark && styles.aiInsightCardDark, { opacity: animGreetingOpacity }]}>
                {/* Header */}
                <View style={styles.aiInsightHeader}>
                  <View style={styles.aiInsightTitleGroup}>
                    <LinearGradient
                      colors={['#F59E0B', '#EF4444']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.aiInsightIconGlow}
                    >
                      <Ionicons name="sparkles" size={13} color="#FFFFFF" />
                    </LinearGradient>
                    <Text style={[styles.aiInsightTitleText, isDark && { color: colors.textPrimary }]}>
                      AI Spending Insights
                    </Text>
                    <View style={[styles.aiAlertCountBadge, isDark && { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                      <Text style={styles.aiAlertCountText}>
                        {anomalies.filter((_, i) => !dismissedAnomalies[i]).length}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      const allDismissed = {};
                      anomalies.forEach((_, i) => { allDismissed[i] = true; });
                      setDismissedAnomalies(allDismissed);
                    }}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.aiDismissAllBtn}
                  >
                    <Text style={[styles.aiDismissAllText, isDark && { color: colors.textSecondary }]}>Dismiss</Text>
                  </TouchableOpacity>
                </View>

                {/* Alert items */}
                <View style={styles.aiInsightList}>
                  {anomalies.map((alert, idx) => {
                    if (dismissedAnomalies[idx]) return null;

                    const isCritical = alert.severity === 'critical' || alert.type === 'budget_exceeded';
                    const isSpike = alert.type === 'spending_spike';
                    const badgeLabel = isCritical ? 'BUDGET EXCEEDED' : isSpike ? 'SPENDING SPIKE' : 'INSIGHT';
                    const badgeBg = isCritical ? 'rgba(239, 68, 68, 0.14)' : isSpike ? 'rgba(245, 158, 11, 0.14)' : 'rgba(129, 140, 248, 0.14)';
                    const badgeColor = isCritical ? '#EF4444' : isSpike ? '#F59E0B' : '#818CF8';
                    const badgeIcon = isCritical ? 'alert-circle' : isSpike ? 'trending-up' : 'bulb';

                    return (
                      <View
                        key={idx}
                        style={[
                          styles.aiAlertItem,
                          isDark && styles.aiAlertItemDark,
                          idx > 0 && { marginTop: 8 }
                        ]}
                      >
                        <View style={[styles.aiAlertIconBox, { backgroundColor: badgeBg }]}>
                          <Ionicons name={badgeIcon} size={15} color={badgeColor} />
                        </View>

                        <View style={{ flex: 1, paddingHorizontal: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                            <View style={[styles.aiAlertPill, { backgroundColor: badgeBg }]}>
                              <Text style={[styles.aiAlertPillText, { color: badgeColor }]}>{badgeLabel}</Text>
                            </View>
                          </View>
                          <Text style={[styles.aiAlertMessageText, isDark && { color: colors.textPrimary }]}>
                            {alert.message}
                          </Text>
                        </View>

                        <TouchableOpacity
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            setDismissedAnomalies(prev => ({ ...prev, [idx]: true }));
                          }}
                          style={[styles.aiAlertCloseBtn, isDark && { backgroundColor: 'rgba(255,255,255,0.08)' }]}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="close" size={13} color={isDark ? colors.textSecondary : '#94A3B8'} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              </Animated.View>
            )}

            {/* ── SECTION 1: YOUR MONEY (Header + 4 Bento Cards + Budget Health) ── */}
            <View style={styles.yourMoneyHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.yourMoneyTitle, isDark && { color: colors.textPrimary }]}>Your Money</Text>
                <Ionicons name="information-circle-outline" size={15} color={isDark ? colors.textSecondary : '#94A3B8'} style={{ marginLeft: 5 }} />
              </View>
              <TouchableOpacity
                onPress={() => navigation.navigate('Analytics')}
                style={styles.detailsBtn}
                activeOpacity={0.7}
              >
                <Text style={[styles.detailsBtnText, isDark && { color: colors.textSecondary }]}>Details</Text>
                <Ionicons name="chevron-forward" size={13} color={isDark ? colors.textSecondary : '#64748B'} />
              </TouchableOpacity>
            </View>

            {/* Row 1: Safe Daily & Total Spent */}
            <View style={styles.twoBentoRow}>
              {/* Card 1: Safe Daily Limit */}
              <View style={[styles.bentoMiniCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.bentoCardTopRow}>
                  <View style={[styles.bentoIconCircle, { backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#E0F2FE' }]}>
                    <Ionicons name="wallet-outline" size={19} color={isDark ? '#38BDF8' : '#0284C7'} />
                  </View>
                  <View style={[styles.bentoBadge, { backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#E0F2FE' }]}>
                    <Text style={[styles.bentoBadgeText, { color: isDark ? '#38BDF8' : '#0284C7' }]}>{daysLeft}d left</Text>
                  </View>
                </View>
                <Text style={[styles.bentoCardLabel, isDark && { color: colors.textSecondary }]}>Safe Daily</Text>
                <Text style={[styles.bentoCardAmount, isDark && { color: colors.textPrimary }]}>₹{safeDailySpend.toLocaleString('en-IN')}</Text>
                <Text style={[styles.bentoCardSub, isDark && { color: colors.textSecondary }]}>Target per day</Text>
              </View>

              {/* Card 2: Total Spent */}
              <View style={[styles.bentoMiniCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.bentoCardTopRow}>
                  <View style={[styles.bentoIconCircle, { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2' }]}>
                    <Ionicons name="receipt-outline" size={19} color={isDark ? '#F87171' : '#EF4444'} />
                  </View>
                  <View style={[styles.bentoBadge, { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2' }]}>
                    <Text style={[styles.bentoBadgeText, { color: isDark ? '#F87171' : '#EF4444' }]}>{usedPercent.toFixed(0)}% used</Text>
                  </View>
                </View>
                <Text style={[styles.bentoCardLabel, isDark && { color: colors.textSecondary }]}>Total Spent</Text>
                <Text style={[styles.bentoCardAmount, isDark && { color: colors.textPrimary }]}>₹{spent.toLocaleString('en-IN')}</Text>
                <Text style={[styles.bentoCardSub, isDark && { color: colors.textSecondary }]}>This month</Text>
              </View>
            </View>

            {/* Row 2: Remaining Balance & Monthly Budget */}
            <View style={styles.twoBentoRow}>
              {/* Card 3: Remaining Balance */}
              <View style={[styles.bentoMiniCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.bentoCardTopRow}>
                  <View style={[styles.bentoIconCircle, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#DCFCE7' }]}>
                    <Ionicons name="shield-checkmark-outline" size={19} color={isDark ? '#34D399' : '#10B981'} />
                  </View>
                  <View style={[styles.bentoBadge, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#DCFCE7' }]}>
                    <Text style={[styles.bentoBadgeText, { color: isDark ? '#34D399' : '#10B981' }]}>{(100 - usedPercent).toFixed(0)}% left</Text>
                  </View>
                </View>
                <Text style={[styles.bentoCardLabel, isDark && { color: colors.textSecondary }]}>Remaining</Text>
                <Text style={[styles.bentoCardAmount, isDark && { color: colors.textPrimary }]}>₹{remaining.toLocaleString('en-IN')}</Text>
                <Text style={[styles.bentoCardSub, isDark && { color: colors.textSecondary }]}>Available to spend</Text>
              </View>

              {/* Card 4: Monthly Budget */}
              <TouchableOpacity
                style={[styles.bentoMiniCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={openBudgetModal}
                activeOpacity={0.75}
              >
                <View style={styles.bentoCardTopRow}>
                  <View style={[styles.bentoIconCircle, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#EFF6FF' }]}>
                    <Ionicons name="pie-chart-outline" size={19} color={isDark ? '#3B82F6' : '#2563EB'} />
                  </View>
                  <View style={[styles.bentoBadge, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#EFF6FF' }]}>
                    <Text style={[styles.bentoBadgeText, { color: isDark ? '#3B82F6' : '#2563EB' }]}>Edit Plan</Text>
                  </View>
                </View>
                <Text style={[styles.bentoCardLabel, isDark && { color: colors.textSecondary }]}>Budget Limit</Text>
                <Text style={[styles.bentoCardAmount, isDark && { color: colors.textPrimary }]}>₹{budget.toLocaleString('en-IN')}</Text>
                <Text style={[styles.bentoCardSub, isDark && { color: colors.textSecondary }]}>Tap to update</Text>
              </TouchableOpacity>
            </View>

            {/* Budget Health & Utilization Card */}
            <View style={[styles.budgetHealthCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.budgetHealthHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="speedometer-outline" size={15} color={isDark ? colors.textSecondary : '#475569'} style={{ marginRight: 6 }} />
                  <Text style={[styles.budgetHealthTitle, isDark && { color: colors.textPrimary }]}>Monthly Pace & Health</Text>
                </View>
                <View style={[styles.budgetHealthPill, { backgroundColor: `${healthColor}15`, borderColor: `${healthColor}40` }]}>
                  <View style={[styles.budgetHealthDot, { backgroundColor: healthColor }]} />
                  <Text style={[styles.budgetHealthScoreText, { color: healthColor }]}>{healthLabel} • {healthScore}/100</Text>
                </View>
              </View>

              <View style={[styles.budgetHealthTrack, isDark && { backgroundColor: '#334155' }]}>
                <View
                  style={[
                    styles.budgetHealthFill,
                    {
                      width: `${Math.min(100, Math.max(4, usedPercent))}%`,
                      backgroundColor: overspent ? '#EF4444' : usedPercent > 80 ? '#F59E0B' : '#2563EB'
                    }
                  ]}
                />
              </View>

              <View style={styles.budgetHealthStatsRow}>
                <View style={styles.budgetHealthStat}>
                  <Text style={[styles.budgetHealthStatLabel, isDark && { color: colors.textSecondary }]}>Spent Today</Text>
                  <Text style={[styles.budgetHealthStatVal, isDark && { color: colors.textPrimary }]}>₹{spentToday.toLocaleString('en-IN')}</Text>
                </View>
                <View style={[styles.budgetHealthDivider, isDark && { backgroundColor: colors.border }]} />
                <View style={styles.budgetHealthStat}>
                  <Text style={[styles.budgetHealthStatLabel, isDark && { color: colors.textSecondary }]}>Used</Text>
                  <Text style={[styles.budgetHealthStatVal, isDark && { color: colors.textPrimary }]}>{usedPercent.toFixed(1)}%</Text>
                </View>
                <View style={[styles.budgetHealthDivider, isDark && { backgroundColor: colors.border }]} />
                <View style={styles.budgetHealthStat}>
                  <Text style={[styles.budgetHealthStatLabel, isDark && { color: colors.textSecondary }]}>Days Left</Text>
                  <Text style={[styles.budgetHealthStatVal, isDark && { color: colors.textPrimary }]}>{daysLeft} days</Text>
                </View>
              </View>
            </View>



            {/* ── SECTION 2: INSIGHT PILL ("Good Night, Ajay! 🌙" + Full tip + "Ask AI") ── */}
            {(() => {
              const parsedTip = parseTipContent(dailyTip);
              return (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    navigation.navigate('AIChat');
                  }}
                  activeOpacity={0.88}
                  style={[
                    styles.darkInsightPill,
                    !isDark && styles.lightInsightPill,
                  ]}
                >
                  {/* Header Row: Greeting on Left, Animated Bot + Ask AI on Right */}
                  <View style={styles.insightHeaderRow}>
                    <View style={styles.insightGreetingLeft}>
                      <Ionicons name="sparkles" size={14} color={isDark ? "#A78BFA" : "#6366F1"} style={{ marginRight: 6 }} />
                      <Text style={[styles.darkInsightGreetingText, !isDark && styles.lightInsightGreetingText]} numberOfLines={1}>
                        {parsedTip.greeting}
                      </Text>
                    </View>
                    <View style={[styles.darkInsightBadge, !isDark && styles.lightInsightBadge]}>
                      <AnimatedBotAvatar size={20} isDark={isDark} />
                      <Text style={[styles.darkInsightActionText, !isDark && styles.lightInsightActionText]}>
                        Ask AI
                      </Text>
                      <Ionicons name="chevron-forward" size={11} color={isDark ? "#C084FC" : "#FFFFFF"} style={{ marginLeft: 1 }} />
                    </View>
                  </View>

                  {/* Body Row: Full Message — cleanly legible, NEVER cut off! */}
                  {parsedTip.body ? (
                    <Text style={[styles.darkInsightBodyText, !isDark && styles.lightInsightBodyText]} numberOfLines={2}>
                      {parsedTip.body}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })()}

            {/* ── SECTION 3: QUICK ACTION DOCK (Add, Voice, Split, History, More) ── */}
            <Animated.View style={[styles.actionDockSection, { opacity: animDockOpacity, transform: [{ translateX: animDockX }] }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actionDockScroll}>
                {activeActions.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.actionDockItem}
                    onPress={() => handleActionPress(item)}
                    activeOpacity={0.8}
                  >
                    <LinearGradient
                      colors={item.colors ? item.colors : ['#0F172A', '#1E293B']}
                      style={styles.actionDockIconBox}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name={item.icon} size={22} color="#FFFFFF" />
                    </LinearGradient>
                    <Text style={[styles.actionDockLabel, { color: isDark ? '#E2E8F0' : '#0F172A' }]} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.actionDockItem}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTempActionDockKeys([...actionDockKeys]);
                    setActionDockModalVisible(true);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.actionDockCustomizeBox, isDark ? { backgroundColor: colors.bgElevated, borderColor: colors.border } : { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
                    <Ionicons name="options-outline" size={20} color={isDark ? colors.textPrimary : '#334155'} />
                  </View>
                  <Text style={[styles.actionDockCustomizeLabel, { color: isDark ? '#E2E8F0' : '#0F172A' }]}>More</Text>
                </TouchableOpacity>
              </ScrollView>
            </Animated.View>

            {/* ── SECTION 4: 1-TAP QUICK LOG ── */}
            <Animated.View style={[styles.quickSection, { opacity: animListsOpacity, transform: [{ translateY: animListsY }] }]}>
              <View style={styles.quickHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.flashIconBox, isDark && { backgroundColor: 'rgba(245, 158, 11, 0.2)' }]}>
                    <Ionicons name="flash" size={12} color="#F59E0B" />
                  </View>
                  <Text style={[styles.quickSectionTitle, isDark && { color: colors.textSecondary }]}>1-TAP QUICK LOG</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShortcutsModalVisible(true);
                  }}
                  style={[styles.quickCustomizeBtn, isDark && { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}
                  activeOpacity={0.7}
                >
                  <Ionicons name="create-outline" size={12} color={isDark ? '#3B82F6' : '#2563EB'} style={{ marginRight: 4 }} />
                  <Text style={[styles.quickCustomizeText, isDark && { color: '#3B82F6' }]}>Edit & Add</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickLogScroll}>
                {quickShortcuts.map((item, i) => (
                  <TouchableOpacity
                    key={item.id || i}
                    style={[styles.quickLogCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      navigation.navigate('AddExpense', {
                        prefillAmount: item.amount,
                        prefillCategory: item.category,
                        prefillDescription: item.label,
                      });
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.quickEmojiBubble, { backgroundColor: (item.color || '#2563EB') + '15' }]}>
                      <Text style={{ fontSize: 16 }}>{item.icon}</Text>
                    </View>
                    <View style={{ marginLeft: 8 }}>
                      <Text style={[styles.quickCardAmount, isDark && { color: colors.textPrimary }]}>₹{item.amount}</Text>
                      <Text style={[styles.quickCardLabel, isDark && { color: colors.textSecondary }]} numberOfLines={1}>{item.label.split('/')[0].trim()}</Text>
                    </View>
                  </TouchableOpacity>
                ))}

                {/* Quick Add Card */}
                <TouchableOpacity
                  style={[styles.quickAddCard, isDark && { backgroundColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.3)' }]}
                  onPress={handleOpenAddShortcut}
                  activeOpacity={0.75}
                >
                  <Ionicons name="add" size={18} color={isDark ? '#3B82F6' : '#2563EB'} />
                  <Text style={[styles.quickAddCardText, isDark && { color: '#3B82F6' }]}>Add New</Text>
                </TouchableOpacity>
              </ScrollView>
            </Animated.View>

            {/* ── SECTION 5: SPENDING BREAKDOWN ── */}
            {recentExpenses.length > 0 && (
              <View style={{ marginTop: 18 }}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionTitle, isDark && { color: colors.textPrimary }]}>Spending Breakdown</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('Analytics')} activeOpacity={0.7}>
                    <Text style={[styles.viewAllLink, isDark && { color: colors.primary }]}>View All &gt;</Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.whiteCardBox, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.breakdownRow}>
                    {/* Left Legend */}
                    <View style={styles.breakdownLegend}>
                      <View style={[styles.legendHeaderRow, isDark && { borderBottomColor: colors.border }]}>
                        <Text style={[styles.legendColTitle, isDark && { color: colors.textSecondary }]}>Label</Text>
                        <Text style={[styles.legendColTitle, isDark && { color: colors.textSecondary }]}>Amount</Text>
                      </View>
                      {getCategoryBreakdown(recentExpenses).slice(0, 5).map((cat, idx) => (
                        <View key={idx} style={styles.legendItem}>
                          <View style={[styles.legendDot, { backgroundColor: cat.color || '#2563EB' }]} />
                          <Text style={[styles.legendName, isDark && { color: colors.textPrimary }]} numberOfLines={1}>{cat.name}</Text>
                          <Text style={[styles.legendAmount, isDark && { color: colors.textPrimary }]}>₹{cat.total.toLocaleString('en-IN')}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Right Donut Chart */}
                    <View style={styles.donutWrapper}>
                      <DonutChart data={getCategoryBreakdown(recentExpenses)} size={118} />
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* ── SECTION 5.5: SMART FINANCIAL WIDGETS ── */}
            <Animated.View style={{ opacity: animListsOpacity, transform: [{ translateY: animListsY }], marginTop: 18 }}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, marginRight: 8 }}>
                  <View style={[styles.widgetBadgeIconBox, isDark && { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                    <Ionicons name="sparkles" size={13} color={isDark ? '#3B82F6' : '#2563EB'} />
                  </View>
                  <Text style={[styles.sectionTitle, isDark && { color: colors.textPrimary }]} numberOfLines={1}>Financial Widgets</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {Platform.OS === 'android' && (
                    <TouchableOpacity
                      style={[styles.pinHomePill, isDark && { backgroundColor: 'rgba(37, 99, 235, 0.18)', borderColor: '#3B82F6' }]}
                      onPress={() => setWidgetModalVisible(true)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="add" size={12} color={isDark ? '#60A5FA' : '#2563EB'} />
                      <Text style={[styles.pinHomeText, isDark && { color: '#60A5FA' }]}>Pin</Text>
                    </TouchableOpacity>
                  )}
                  <View style={[styles.widgetLivePill, isDark && { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                    <View style={styles.widgetLiveDot} />
                    <Text style={[styles.widgetLiveText, isDark && { color: '#34D399' }]}>LIVE</Text>
                  </View>
                </View>
              </View>

              {/* ── PHASE 9: AAJ KA BUDGET CARD ── */}
              {stats?.daily_budget?.has_budget_set ? (
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    navigation.navigate('MoneyBreakdown');
                  }}
                  style={[styles.widgetCardModern, isDark && styles.widgetCardModernDark, { marginBottom: 12 }]}
                >
                  {/* Header */}
                  <View style={styles.widgetHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={[styles.modernWidgetIcon, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#EFF6FF' }]}>
                        <Ionicons name="calendar-outline" size={18} color="#2563EB" />
                      </View>
                      <View>
                        <Text style={[styles.widgetCardTitle, isDark && { color: colors.textPrimary }]}>Daily Budget</Text>
                        <Text style={[styles.widgetCardSubtitle, isDark && { color: colors.textSecondary }]}>
                          Day {stats.daily_budget.day_of_cycle} of {stats.daily_budget.total_days_in_cycle} • {stats.daily_budget.days_left}d left
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.widgetStatusBadge, {
                      backgroundColor: stats.daily_budget.status === 'ok' ? 'rgba(16, 185, 129, 0.12)' : (stats.daily_budget.status === 'warning' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(239, 68, 68, 0.12)')
                    }]}>
                      <Text style={[styles.widgetStatusText, {
                        color: stats.daily_budget.status === 'ok' ? '#10B981' : (stats.daily_budget.status === 'warning' ? '#F59E0B' : '#EF4444')
                      }]}>
                        ● {stats.daily_budget.status === 'ok' ? 'On Track' : (stats.daily_budget.status === 'warning' ? 'Near Limit' : 'Over Limit')}
                      </Text>
                    </View>
                  </View>

                  {/* Big Remaining Amount */}
                  <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <View>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? colors.textSecondary : '#94A3B8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        Remaining Today
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 2 }}>
                        <Text style={{ fontSize: 30, fontWeight: '900', color: stats.daily_budget.today_remaining >= 0 ? '#10B981' : '#EF4444', letterSpacing: -0.5 }}>
                          ₹{Math.abs(Math.round(stats.daily_budget.today_remaining)).toLocaleString('en-IN')}
                        </Text>
                        {stats.daily_budget.today_remaining < 0 && (
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#EF4444', marginLeft: 4 }}>over</Text>
                        )}
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 12, color: isDark ? colors.textSecondary : '#64748B' }}>
                        Target: <Text style={{ fontWeight: '700', color: isDark ? colors.textPrimary : '#0F172A' }}>₹{Math.round(stats.daily_budget.daily_budget).toLocaleString('en-IN')}</Text>
                      </Text>
                      <Text style={{ fontSize: 12, color: isDark ? colors.textSecondary : '#64748B', marginTop: 2 }}>
                        Spent: <Text style={{ fontWeight: '700', color: isDark ? colors.textPrimary : '#0F172A' }}>₹{Math.round(stats.daily_budget.spent_today).toLocaleString('en-IN')}</Text> ({Math.round(stats.daily_budget.percent_used)}%)
                      </Text>
                    </View>
                  </View>

                  {/* Sleek Progress Bar */}
                  <View style={{ height: 6, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9', borderRadius: 3, overflow: 'hidden', marginTop: 10 }}>
                    <View style={{
                      height: '100%',
                      width: `${Math.min(100, Math.max(3, Math.round(stats.daily_budget.percent_used)))}%`,
                      backgroundColor: stats.daily_budget.status === 'ok' ? '#10B981' : (stats.daily_budget.status === 'warning' ? '#F59E0B' : '#EF4444'),
                      borderRadius: 3
                    }} />
                  </View>

                  {/* Today's Transactions Mini List */}
                  {stats.daily_budget.today_transactions && stats.daily_budget.today_transactions.length > 0 && (
                    <View style={{ marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: isDark ? colors.textSecondary : '#94A3B8', textTransform: 'uppercase' }}>
                          Today's Spends ({stats.daily_budget.today_transactions.length})
                        </Text>
                        <Ionicons name="chevron-forward" size={13} color={isDark ? colors.textSecondary : '#94A3B8'} />
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {stats.daily_budget.today_transactions.slice(0, 3).map((tx, idx) => (
                          <View
                            key={tx.id || idx}
                            style={[
                              styles.todaySpendPill,
                              isDark && { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.08)' }
                            ]}
                          >
                            <Text style={{ fontSize: 12 }}>{tx.icon || '💸'}</Text>
                            <Text style={[styles.todaySpendPillText, isDark && { color: colors.textPrimary }]} numberOfLines={1}>
                              {tx.description || tx.category}
                            </Text>
                            <Text style={styles.todaySpendPillAmount}>
                              -₹{Math.round(tx.amount).toLocaleString('en-IN')}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={openBudgetModal}
                  style={[styles.widgetCardModern, isDark && styles.widgetCardModernDark, { marginBottom: 12, alignItems: 'center', paddingVertical: 16 }]}
                >
                  <Text style={{ fontSize: 22, marginBottom: 4 }}>📅</Text>
                  <Text style={[styles.widgetCardTitle, isDark && { color: colors.textPrimary }]}>Set Your Daily Budget</Text>
                  <Text style={[styles.widgetCardSubtitle, isDark && { color: colors.textSecondary }, { textAlign: 'center', marginTop: 3, marginBottom: 10 }]}>
                    Set your monthly budget or income to unlock daily spending limits.
                  </Text>
                  <View style={{ backgroundColor: '#2563EB', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 }}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Set Budget Now ⚡</Text>
                  </View>
                </TouchableOpacity>
              )}

              {/* WIDGET 1: SPENDING VELOCITY & RUNWAY FORECASTER */}
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate('Analytics');
                }}
                style={[styles.widgetCardModern, isDark && styles.widgetCardModernDark]}
              >
                {/* Header */}
                <View style={styles.widgetHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[styles.modernWidgetIcon, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7' }]}>
                      <Ionicons name="speedometer-outline" size={18} color="#F59E0B" />
                    </View>
                    <View>
                      <Text style={[styles.widgetCardTitle, isDark && { color: colors.textPrimary }]}>Burn Rate & Runway</Text>
                      <Text style={[styles.widgetCardSubtitle, isDark && { color: colors.textSecondary }]}>Daily velocity vs safe limit</Text>
                    </View>
                  </View>
                  <View style={[styles.widgetStatusBadge, { backgroundColor: velocityBadge.bg }]}>
                    <Text style={[styles.widgetStatusText, { color: velocityBadge.color }]}>{velocityBadge.label}</Text>
                  </View>
                </View>

                {/* Metric Comparison Numbers */}
                <View style={[styles.modernMetricsRow, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.04)', borderColor: 'rgba(255, 255, 255, 0.08)' }]}>
                  <View style={styles.modernMetricCol}>
                    <Text style={[styles.modernMetricCaption, isDark && { color: colors.textSecondary }]}>ACTUAL BURN</Text>
                    <Text style={[styles.modernMetricValue, isDark && { color: colors.textPrimary }]}>
                      ₹{avgPerDayVal.toLocaleString('en-IN')}<Text style={styles.modernMetricUnit}>/d</Text>
                    </Text>
                  </View>
                  <View style={[styles.modernMetricDivider, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.08)' }]} />
                  <View style={styles.modernMetricCol}>
                    <Text style={[styles.modernMetricCaption, isDark && { color: colors.textSecondary }]}>SAFE CEILING</Text>
                    <Text style={[styles.modernMetricValue, { color: '#10B981' }]}>
                      ₹{Math.max(0, safeDailyVal).toLocaleString('en-IN')}<Text style={styles.modernMetricUnit}>/d</Text>
                    </Text>
                  </View>
                  <View style={[styles.modernMetricDivider, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.08)' }]} />
                  <View style={styles.modernMetricCol}>
                    <Text style={[styles.modernMetricCaption, isDark && { color: colors.textSecondary }]}>LEFT TODAY</Text>
                    <Text style={[styles.modernMetricValue, { color: remainingTodayVal > 0 ? (isDark ? '#60A5FA' : '#2563EB') : '#EF4444' }]}>
                      ₹{Math.max(0, remainingTodayVal).toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>

                {/* Clean Single Runway Gauge */}
                <View style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={{ fontSize: 11.5, color: isDark ? colors.textSecondary : '#64748B' }}>
                      Month: <Text style={{ fontWeight: '700', color: isDark ? colors.textPrimary : '#0F172A' }}>{currentDay}/{daysInMonth}d ({monthElapsedPct}%)</Text>
                    </Text>
                    <Text style={{ fontSize: 11.5, color: isDark ? colors.textSecondary : '#64748B' }}>
                      Budget Used: <Text style={{ fontWeight: '700', color: budgetUsedPct > monthElapsedPct ? '#EF4444' : '#10B981' }}>{budgetUsedPct}%</Text>
                    </Text>
                  </View>
                  {/* Single Sleek Progress Track */}
                  <View style={{ height: 6, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9', borderRadius: 3, overflow: 'hidden' }}>
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.min(100, Math.max(3, budgetUsedPct))}%`,
                        backgroundColor: budgetUsedPct > monthElapsedPct ? '#EF4444' : '#10B981',
                        borderRadius: 3
                      }}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '600', color: budgetUsedPct > monthElapsedPct ? '#EF4444' : '#10B981' }}>
                      {budgetUsedPct > monthElapsedPct ? '⚠️ Pacing higher than monthly timeline' : '✅ Pacing safely within budget'}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={isDark ? colors.textSecondary : '#94A3B8'} />
                  </View>
                </View>
              </TouchableOpacity>

              {/* WIDGET 2: MICRO-SAVINGS PIGGY BANK (WITH 1-TAP QUICK DEPOSIT) */}
              {!hideMicroSavingsWidget && (
                <View style={[styles.widgetCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }, { marginTop: 12, position: 'relative' }]}>
                  {/* Dismiss Cross (✕) Button */}
                  <TouchableOpacity
                    onPress={handleDismissMicroSavings}
                    style={[styles.widgetDismissBtn, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.1)' }]}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="close" size={15} color={isDark ? colors.textMuted : '#64748B'} />
                  </TouchableOpacity>

                  {activeGoal ? (
                    <>
                      {/* Header */}
                      <View style={styles.widgetHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, paddingRight: 32 }}>
                          <View style={[styles.widgetIconSquare, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5' }]}>
                            <Text style={{ fontSize: 18 }}>{activeGoal.icon || '🎯'}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.widgetCardTitle, isDark && { color: colors.textPrimary }]} numberOfLines={1}>{activeGoal.name}</Text>
                            <Text style={[styles.widgetCardSubtitle, isDark && { color: colors.textSecondary }]}>Active Savings Milestone</Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          onPress={navigateToGoals}
                          activeOpacity={0.7}
                          style={[styles.widgetStatusBadge, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5', marginRight: 24 }]}
                        >
                          <Text style={[styles.widgetStatusText, { color: '#10B981', fontWeight: '800' }]}>
                            {activeGoal.progress_percent}%
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Progress & Numbers */}
                      <View style={{ marginTop: 12 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                          <Text style={[styles.savingsAmountCurrent, isDark && { color: colors.textPrimary }]}>
                            ₹{(activeGoal.saved_amount || 0).toLocaleString('en-IN')}
                            <Text style={[styles.savingsAmountTarget, isDark && { color: colors.textSecondary }]}>
                              {' '}of ₹{(activeGoal.target_amount || 0).toLocaleString('en-IN')}
                            </Text>
                          </Text>
                          <Text style={[styles.savingsRemainingText, isDark && { color: colors.textSecondary }]}>
                            ₹{Math.max(0, (activeGoal.target_amount || 0) - (activeGoal.saved_amount || 0)).toLocaleString('en-IN')} to go
                          </Text>
                        </View>

                        {/* Goal Progress Bar */}
                        <View style={[styles.goalProgressBarBg, isDark && { backgroundColor: colors.border }]}>
                          <LinearGradient
                            colors={['#10B981', '#34D399']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={[styles.goalProgressBarFill, { width: `${Math.min(100, activeGoal.progress_percent || 0)}%` }]}
                          />
                        </View>
                      </View>

                      {/* 1-Tap Quick Deposit Bar */}
                      <View style={[styles.microSaveRow, isDark && { borderTopColor: colors.border }]}>
                        <Text style={[styles.microSaveLabel, isDark && { color: colors.textSecondary }]}>1-Tap Quick Save:</Text>
                        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                          {[50, 100, 500].map(amt => (
                            <TouchableOpacity
                              key={amt}
                              disabled={quickSavingGoalId === activeGoal.id}
                              onPress={() => handleQuickDeposit(activeGoal.id, amt)}
                              style={[
                                styles.microSavePill,
                                isDark && { backgroundColor: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(52, 211, 153, 0.3)' }
                              ]}
                              activeOpacity={0.7}
                            >
                              {quickSavingGoalId === activeGoal.id ? (
                                <ActivityIndicator size="small" color="#10B981" />
                              ) : (
                                <Text style={[styles.microSavePillText, isDark && { color: '#34D399' }]}>+₹{amt}</Text>
                              )}
                            </TouchableOpacity>
                          ))}
                          <TouchableOpacity
                            onPress={navigateToGoals}
                            style={[styles.microSaveMoreBtn, isDark && { backgroundColor: colors.bgElevated }]}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="ellipsis-horizontal" size={14} color={isDark ? colors.textSecondary : '#64748B'} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </>
                  ) : (
                    /* Empty State if no savings goal exists yet */
                    <View style={styles.widgetEmptyContainer}>
                      <View style={[styles.widgetIconSquare, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5', marginBottom: 8 }]}>
                        <Ionicons name="trophy-outline" size={20} color="#10B981" />
                      </View>
                      <Text style={[styles.widgetEmptyTitle, isDark && { color: colors.textPrimary }]}>Start Your Micro-Savings Habit</Text>
                      <Text style={[styles.widgetEmptyDesc, isDark && { color: colors.textSecondary }]}>
                        Lock small wins daily (+₹50, +₹100) toward your emergency fund or dream purchase.
                      </Text>
                      <TouchableOpacity
                        onPress={navigateToGoals}
                        style={styles.widgetEmptyActionBtn}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="add" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                        <Text style={styles.widgetEmptyActionText}>Create 1st Goal</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* WIDGET 3: UPCOMING BILLS & SUBSCRIPTIONS RADAR */}
              {!hideRecurringRadarWidget && (
                <View style={[styles.widgetCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }, { marginTop: 12, position: 'relative' }]}>
                  {/* Dismiss Cross (✕) Button */}
                  <TouchableOpacity
                    onPress={handleDismissRecurringRadar}
                    style={[styles.widgetDismissBtn, isDark && { backgroundColor: 'rgba(255, 255, 255, 0.1)' }]}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="close" size={15} color={isDark ? colors.textMuted : '#64748B'} />
                  </TouchableOpacity>

                  {/* Header */}
                  <View style={styles.widgetHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, paddingRight: 32 }}>
                      <View style={[styles.widgetIconSquare, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.18)' : '#EFF6FF' }]}>
                        <Ionicons name="repeat-outline" size={18} color={isDark ? '#3B82F6' : '#2563EB'} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.widgetCardTitle, isDark && { color: colors.textPrimary }]} numberOfLines={1}>Recurring Radar</Text>
                        <Text style={[styles.widgetCardSubtitle, isDark && { color: colors.textSecondary }]} numberOfLines={1}>
                          {upcomingSubscriptions.length > 0
                            ? `₹${(subsData?.total_monthly || 0).toLocaleString('en-IN')}/mo committed`
                            : 'Subscriptions & recurring bills'}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        navigation.navigate('Subscriptions');
                      }}
                      activeOpacity={0.7}
                      style={{ marginRight: 28 }}
                    >
                      <Text style={[styles.widgetHeaderLink, isDark && { color: colors.primary }]}>Manage &gt;</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Subscriptions Content */}
                  {upcomingSubscriptions.length > 0 ? (
                    <View style={{ marginTop: 12, gap: 8 }}>
                      {upcomingSubscriptions.map((sub, idx) => {
                        const isUrgent = sub.days_until <= 3;
                        const dueBadgeText = sub.days_until <= 0
                          ? 'Due Today 🚨'
                          : sub.days_until === 1
                            ? 'Due Tomorrow ⚠️'
                            : `Due in ${sub.days_until}d`;

                        return (
                          <View
                            key={sub.id || idx}
                            style={[
                              styles.subRadarRow,
                              isDark && { backgroundColor: colors.bgElevated, borderColor: colors.border },
                              isUrgent && { borderColor: 'rgba(239, 68, 68, 0.35)' }
                            ]}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                              <View style={[styles.subRadarIconBox, { backgroundColor: (sub.color || '#818CF8') + '22' }]}>
                                <Text style={{ fontSize: 16 }}>{sub.icon || '📦'}</Text>
                              </View>
                              <View>
                                <Text style={[styles.subRadarName, isDark && { color: colors.textPrimary }]} numberOfLines={1}>
                                  {sub.category || 'Subscription'}
                                </Text>
                                <View style={[
                                  styles.subRadarDueBadge,
                                  { backgroundColor: isUrgent ? (isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2') : (isDark ? 'rgba(100, 116, 139, 0.2)' : '#F1F5F9') }
                                ]}>
                                  <Text style={[
                                    styles.subRadarDueText,
                                    { color: isUrgent ? '#EF4444' : (isDark ? colors.textSecondary : '#64748B') }
                                  ]}>
                                    {dueBadgeText}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            <Text style={[styles.subRadarAmount, isDark && { color: colors.textPrimary }]}>
                              ₹{Number(sub.amount).toLocaleString('en-IN')}
                              <Text style={[styles.subRadarAmountCycle, isDark && { color: colors.textSecondary }]}>/mo</Text>
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.widgetEmptyContainer}>
                      <Text style={[styles.widgetEmptyDesc, isDark && { color: colors.textSecondary }, { marginBottom: 10 }]}>
                        No subscriptions tracked yet. Add your Netflix, WiFi, Rent, or SIP renewals to stay ahead.
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          navigation.navigate('Subscriptions');
                        }}
                        style={[styles.widgetEmptyActionBtn, { backgroundColor: isDark ? colors.primary : '#2563EB' }]}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="add" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                        <Text style={styles.widgetEmptyActionText}>Add Subscription</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </Animated.View>

            {/* ── AI IMPULSE BUY SIMULATOR BANNER ── */}
            <TouchableOpacity
              style={[styles.impulseBanner, isDark && styles.impulseBannerDark]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setAffordModalVisible(true);
              }}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={isDark ? ['#1E1B4B', '#0F172A'] : ['#F5F3FF', '#EDE9FE']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.impulseGradient}
              >
                <View style={styles.impulseIconBox}>
                  <Ionicons name="sparkles" size={20} color="#8B5CF6" />
                </View>
                <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.impulseTitle, isDark && { color: '#F8FAFC' }]}>
                      Can I Afford This?
                    </Text>
                    <View style={styles.impulsePill}>
                      <Text style={styles.impulsePillText}>AI SIMULATOR</Text>
                    </View>
                  </View>
                  <Text style={[styles.impulseSubtitle, isDark && { color: '#94A3B8' }]}>
                    Test impulse buys before spending. Live daily allowance & budget impact.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={isDark ? '#818CF8' : '#6D28D9'} />
              </LinearGradient>
            </TouchableOpacity>

            {/* ── SECTION 6: BENTO QUICK TOOLS ── */}
            <View style={styles.toolsBentoRow}>
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate('Notepad');
                }}
                activeOpacity={0.8}
                style={styles.toolBentoCard}
              >
                <View style={[styles.toolBentoInner, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={[styles.toolBentoIconBox, { backgroundColor: isDark ? 'rgba(236, 72, 153, 0.2)' : '#FDF2F8' }]}>
                    <MaterialCommunityIcons name="notebook-outline" size={18} color="#EC4899" />
                  </View>
                  <Text style={[styles.toolBentoTitle, isDark && { color: colors.textPrimary }]}>Notepad</Text>
                  <Text style={[styles.toolBentoSub, isDark && { color: colors.textSecondary }]}>Memos & lists</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  navigation.navigate('Analytics');
                }}
                activeOpacity={0.8}
                style={styles.toolBentoCard}
              >
                <View style={[styles.toolBentoInner, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={[styles.toolBentoIconBox, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#EFF6FF' }]}>
                    <Ionicons name="pie-chart-outline" size={18} color={isDark ? '#3B82F6' : '#2563EB'} />
                  </View>
                  <Text style={[styles.toolBentoTitle, isDark && { color: colors.textPrimary }]}>Analytics</Text>
                  <Text style={[styles.toolBentoSub, isDark && { color: colors.textSecondary }]}>Trends & charts</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* ── SECTION 7: TRANSACTIONS SECTION (At Bottom, with Download PDF / CSV) ── */}
            <Animated.View style={{ opacity: animListsOpacity, transform: [{ translateY: animListsY }], marginTop: 18 }}>
              {/* Header: Transactions | PDF ↓ | CSV ↓ | All > */}
              <View style={styles.txHeaderRow}>
                <Text style={[styles.txHeaderTitle, isDark && { color: colors.textPrimary }]}>Transactions</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity
                    onPress={() => exportData('pdf')}
                    style={[styles.txExportBtn, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="document-text-outline" size={12} color={isDark ? colors.primary : '#2563EB'} style={{ marginRight: 3 }} />
                    <Text style={[styles.txExportBtnText, isDark && { color: colors.primary }]}>PDF</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => exportData('csv')}
                    style={[styles.txExportBtn, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="download-outline" size={12} color={isDark ? colors.primary : '#2563EB'} style={{ marginRight: 3 }} />
                    <Text style={[styles.txExportBtnText, isDark && { color: colors.primary }]}>CSV</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('History')}
                    style={[styles.forThePeriodPill, isDark && { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.forThePeriodText, isDark && { color: colors.primary }]}>All &gt;</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Date line: "Monday, 22 October, 2026" • Total ₹900 */}
              <View style={styles.txDateSubRow}>
                <Text style={[styles.txDateText, isDark && { color: colors.textSecondary }]}>
                  {new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </Text>
                <Text style={[styles.txTotalSpentText, isDark && { color: colors.textSecondary }]}>
                  Total <Text style={{ fontWeight: '800', color: isDark ? colors.textPrimary : '#0F172A' }}>₹{spentToday.toLocaleString('en-IN')}</Text>
                </Text>
              </View>

              {/* Transaction Cards */}
              {recentExpenses.length > 0 ? (
                <View style={{ marginTop: 8 }}>
                  {recentExpenses.slice(0, 6).map((exp, idx) => {
                    const catKey = (exp.category || 'other').toLowerCase();
                    const catColor = CAT_COLORS[catKey] || '#2563EB';
                    const catIcon = CAT_ICONS[catKey] || 'pricetag';

                    return (
                      <TouchableOpacity
                        key={exp.id || idx}
                        style={[styles.txCard, isDark && { backgroundColor: colors.surface, borderColor: colors.border }]}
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
                                  handleDeleteExpense(exp.id);
                                }
                              },
                              { text: 'Cancel', style: 'cancel' }
                            ]
                          );
                        }}
                        activeOpacity={0.8}
                      >
                        {/* Left: Soft colored rounded-square icon box */}
                        <View style={[styles.txIconBox, { backgroundColor: catColor + '18' }]}>
                          <Ionicons name={catIcon} size={20} color={catColor} />
                        </View>

                        {/* Middle: Title & Tag pill subtext */}
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={[styles.txTitleText, isDark && { color: colors.textPrimary }]} numberOfLines={1}>
                            {exp.description
                              ? exp.description.charAt(0).toUpperCase() + exp.description.slice(1)
                              : catKey.charAt(0).toUpperCase() + catKey.slice(1)}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                            <Ionicons name="pricetag-outline" size={10} color={isDark ? colors.textSecondary : '#94A3B8'} style={{ marginRight: 3 }} />
                            <Text style={[styles.txSubtagText, isDark && { color: colors.textSecondary }]}>{catKey.charAt(0).toUpperCase() + catKey.slice(1)}</Text>
                            <Text style={[styles.txDotSeparator, isDark && { color: colors.textSecondary }]}>•</Text>
                            <Text style={[styles.txSubtagText, isDark && { color: colors.textSecondary }]}>{formatDate(exp.date)}</Text>
                          </View>
                        </View>

                        {/* Right: Red Bold Amount & Safe Balance */}
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.txAmountNegative}>-₹{Number(exp.amount).toLocaleString('en-IN')}</Text>
                          <Text style={[styles.txSubBalance, isDark && { color: colors.textSecondary }]}>₹{remaining.toLocaleString('en-IN')}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <EmptyState
                  icon="📝"
                  title="No expenses yet"
                  message="Start tracking your expenses to see transactions"
                  actionText="Add First Expense"
                  onAction={() => navigation.navigate('AddExpense')}
                />
              )}
            </Animated.View>

            <View style={{ height: 110 }} />
          </View>
        </ScrollView>
      </Animated.View>

      {/* ── CINEMATIC AMBIENT DEEM TO LIGHT-UP VEIL ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: '#030712',
            opacity: lightUpProgress.interpolate({
              inputRange: [0, 1],
              outputRange: [0.85, 0],
            }),
            zIndex: 9998,
          },
        ]}
      />



      {/* Update Budget Modal */}
      <Modal
        visible={budgetModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setBudgetModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalContent, isDark && { backgroundColor: colors.surface, borderColor: colors.border }, { maxWidth: 360, padding: 22, borderRadius: 28 }]}>
            {/* Elegant Header Icon */}
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: isDark ? 'rgba(37, 99, 235, 0.2)' : 'rgba(37, 99, 235, 0.12)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Ionicons name="wallet-outline" size={26} color="#2563EB" />
            </View>

            <Text style={[styles.modalTitle, isDark && { color: colors.textPrimary }, { fontSize: 20, fontWeight: '800', marginBottom: 4 }]}>Set Monthly Budget</Text>
            <Text style={[styles.modalSubtitle, isDark && { color: colors.textSecondary }, { fontSize: 13, marginBottom: 18, paddingHorizontal: 8 }]}>Define your monthly spending limit to stay on track</Text>

            {/* Primary Budget Card */}
            <View style={{
              width: '100%',
              backgroundColor: isDark ? colors.bgElevated : '#F8FAFC',
              borderRadius: 18,
              padding: 16,
              borderWidth: 1.5,
              borderColor: isDark ? 'rgba(37, 99, 235, 0.4)' : 'rgba(37, 99, 235, 0.25)',
              marginBottom: 12,
            }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563EB', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
                Monthly Spending Limit
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontSize: 26, fontWeight: '800', color: '#2563EB', marginRight: 8 }}>₹</Text>
                <TextInput
                  style={{ flex: 1, fontSize: 26, fontWeight: '800', color: isDark ? colors.textPrimary : '#0F172A', padding: 0 }}
                  keyboardType="numeric"
                  value={newBudget}
                  onChangeText={setNewBudget}
                  placeholder="20,000"
                  placeholderTextColor={isDark ? colors.textSecondary : '#94A3B8'}
                  autoFocus={true}
                  maxLength={10}
                />
              </View>
            </View>

            {/* Optional Income & Reset Day Row */}
            <View style={{ width: '100%', flexDirection: 'row', gap: 10, marginBottom: 20 }}>
              <View style={{
                flex: 1,
                backgroundColor: isDark ? colors.bgElevated : '#F8FAFC',
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: isDark ? colors.border : '#E2E8F0',
              }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: isDark ? colors.textSecondary : '#64748B', marginBottom: 4 }} numberOfLines={1}>
                  💼 Monthly Income
                </Text>
                <TextInput
                  style={{ fontSize: 14, fontWeight: '700', color: isDark ? colors.textPrimary : '#0F172A', padding: 0 }}
                  keyboardType="numeric"
                  value={newMonthlyIncome}
                  onChangeText={setNewMonthlyIncome}
                  placeholder="Optional"
                  placeholderTextColor={isDark ? colors.textSecondary : '#94A3B8'}
                  maxLength={10}
                />
              </View>
              <View style={{
                flex: 1,
                backgroundColor: isDark ? colors.bgElevated : '#F8FAFC',
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: isDark ? colors.border : '#E2E8F0',
              }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: isDark ? colors.textSecondary : '#64748B', marginBottom: 4 }} numberOfLines={1}>
                  📅 Reset Day
                </Text>
                <TextInput
                  style={{ fontSize: 14, fontWeight: '700', color: isDark ? colors.textPrimary : '#0F172A', padding: 0 }}
                  keyboardType="numeric"
                  value={newBudgetCycleDay}
                  onChangeText={setNewBudgetCycleDay}
                  placeholder="Day 1"
                  placeholderTextColor={isDark ? colors.textSecondary : '#94A3B8'}
                  maxLength={2}
                />
              </View>
            </View>

            {/* 1-Tap Action Buttons */}
            <View style={[styles.modalButtons, { marginTop: 0 }]}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel, isDark && { backgroundColor: colors.bgElevated }]}
                onPress={() => setBudgetModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalBtnCancelText, isDark && { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave, { backgroundColor: '#2563EB' }]}
                onPress={handleSaveBudget}
                activeOpacity={0.85}
              >
                <Text style={styles.modalBtnSaveText}>Save Budget</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── CUSTOMIZE SHORTCUTS MODAL ── */}
      <Modal
        visible={shortcutsModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShortcutsModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetOverlay}
        >
          <View style={styles.sheetContent}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="flash" size={18} color="#F59E0B" style={{ marginRight: 6 }} />
                  <Text style={styles.sheetTitle}>Customize 1-Tap Log</Text>
                </View>
                <Text style={styles.sheetSubtitle}>
                  Add, edit, or remove your daily fast expense buttons
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShortcutsModalVisible(false)}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ maxHeight: 380, marginVertical: 8 }}
              showsVerticalScrollIndicator={false}
            >
              {quickShortcuts.map((item, idx) => {
                const catObj = AVAILABLE_SHORTCUT_CATEGORIES.find(c => c.id === item.category);
                const catColor = catObj ? catObj.color : '#06B6D4';
                return (
                  <View key={item.id || idx} style={styles.shortcutRow}>
                    <View style={[styles.shortcutRowIcon, { borderColor: catColor + '50' }]}>
                      <Text style={{ fontSize: 20 }}>{item.icon || '💸'}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.shortcutRowTitle}>{item.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                        <Text style={[styles.shortcutRowCat, { color: catColor }]}>
                          {(item.category || 'other').toUpperCase()}
                        </Text>
                        <Text style={styles.shortcutRowDot}>•</Text>
                        <Text style={styles.shortcutRowAmt}>₹{item.amount}</Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <TouchableOpacity
                        onPress={() => handleOpenEditShortcut(item)}
                        style={[styles.shortcutActionBtn, { backgroundColor: 'rgba(6, 182, 212, 0.12)' }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="pencil" size={15} color="#06B6D4" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteShortcut(item.id || item.label)}
                        style={[styles.shortcutActionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.12)', marginLeft: 8 }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={15} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
              {quickShortcuts.length === 0 && (
                <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                  <Text style={{ color: '#64748B', fontSize: 13 }}>No shortcuts configured yet.</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.sheetBottomBar}>
              <TouchableOpacity
                style={styles.addNewShortcutBtn}
                onPress={handleOpenAddShortcut}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#6366F1', '#4F46E5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.addNewShortcutGrad}
                >
                  <Ionicons name="add-circle" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.addNewShortcutText}>Add New Shortcut</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleResetShortcuts}
                style={styles.resetShortcutsBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.resetShortcutsText}>Restore Defaults</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── ADD / EDIT SHORTCUT MODAL ── */}
      <Modal
        visible={shortcutFormVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShortcutFormVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetOverlay}
        >
          <View style={styles.sheetContent}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {editShortcutItem ? 'Edit 1-Tap Shortcut' : 'Create 1-Tap Shortcut'}
              </Text>
              <TouchableOpacity
                onPress={() => setShortcutFormVisible(false)}
                style={styles.sheetCloseBtn}
              >
                <Ionicons name="close" size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
              {/* Select Icon */}
              <Text style={styles.formInputLabel}>CHOOSE ICON</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: 4, gap: 8 }}
              >
                {AVAILABLE_SHORTCUT_ICONS.map((ic) => {
                  const isSelected = shortcutIcon === ic;
                  return (
                    <TouchableOpacity
                      key={ic}
                      style={[styles.iconChoice, isSelected && styles.iconChoiceSelected]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setShortcutIcon(ic);
                      }}
                    >
                      <Text style={{ fontSize: 22 }}>{ic}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Shortcut Label */}
              <Text style={[styles.formInputLabel, { marginTop: 14 }]}>SHORTCUT NAME</Text>
              <TextInput
                style={styles.shortcutTextInput}
                value={shortcutLabel}
                onChangeText={setShortcutLabel}
                placeholder="e.g. Chai, Auto, Coffee, Cigarette"
                placeholderTextColor="#64748B"
                maxLength={24}
              />

              {/* Amount */}
              <Text style={[styles.formInputLabel, { marginTop: 14 }]}>DEFAULT AMOUNT (₹)</Text>
              <View style={styles.shortcutAmtInputWrap}>
                <Text style={styles.shortcutAmtPrefix}>₹</Text>
                <TextInput
                  style={styles.shortcutAmtTextInput}
                  value={shortcutAmount}
                  onChangeText={setShortcutAmount}
                  placeholder="0"
                  placeholderTextColor="#64748B"
                  keyboardType="numeric"
                  maxLength={7}
                />
              </View>

              {/* Category */}
              <Text style={[styles.formInputLabel, { marginTop: 14 }]}>CATEGORY</Text>
              <View style={styles.catChipsRow}>
                {AVAILABLE_SHORTCUT_CATEGORIES.map((cat) => {
                  const isSelected = shortcutCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.catChoiceChip,
                        isSelected && { borderColor: cat.color, backgroundColor: cat.color + '22' }
                      ]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setShortcutCategory(cat.id);
                      }}
                    >
                      <Text style={{ fontSize: 13, marginRight: 4 }}>{cat.icon}</Text>
                      <Text
                        style={[
                          styles.catChoiceChipText,
                          isSelected && { color: cat.color, fontWeight: '700' }
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Action Buttons */}
              <TouchableOpacity
                style={styles.saveShortcutActionBtn}
                onPress={handleSaveShortcut}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#06B6D4', '#0891B2']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.saveShortcutActionGrad}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.saveShortcutActionText}>
                    {editShortcutItem ? 'Update Shortcut' : 'Add to Dashboard'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── CUSTOMIZE QUICK ACTIONS MODAL ── */}
      <Modal
        visible={actionDockModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setActionDockModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetOverlay}
        >
          <View style={styles.sheetContent}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="apps" size={18} color="#818CF8" style={{ marginRight: 6 }} />
                  <Text style={styles.sheetTitle}>Customize Quick Actions</Text>
                </View>
                <Text style={styles.sheetSubtitle}>
                  Pick up to 8 shortcuts for your home dock
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setActionDockModalVisible(false)}
                style={styles.sheetCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* Selection counter badge */}
            <View style={styles.actionModalCountRow}>
              <Text style={styles.actionModalCountLabel}>SELECTED SHORTCUTS</Text>
              <View style={[
                styles.actionModalCountPill,
                tempActionDockKeys.length === 8 && { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)' }
              ]}>
                <Text style={[
                  styles.actionModalCountPillText,
                  tempActionDockKeys.length === 8 && { color: '#EF4444' }
                ]}>
                  {tempActionDockKeys.length} / 8 MAX
                </Text>
              </View>
            </View>

            <ScrollView
              style={{ maxHeight: 380, marginVertical: 6 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.actionModalGrid}>
                {ALL_ACTION_SHORTCUTS.map((item) => {
                  const isSelected = tempActionDockKeys.includes(item.id);
                  const selectedIndex = tempActionDockKeys.indexOf(item.id);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.actionModalItemCard,
                        isSelected && styles.actionModalItemCardSelected
                      ]}
                      onPress={() => toggleActionKey(item.id)}
                      activeOpacity={0.75}
                    >
                      <LinearGradient
                        colors={item.colors}
                        style={styles.actionModalIconGrad}
                      >
                        <Ionicons name={item.icon} size={18} color="#fff" />
                      </LinearGradient>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.actionModalItemTitle}>{item.label}</Text>
                        <Text style={styles.actionModalItemDesc} numberOfLines={1}>{item.desc}</Text>
                      </View>
                      <View style={[
                        styles.actionModalCheckbox,
                        isSelected && styles.actionModalCheckboxActive
                      ]}>
                        {isSelected ? (
                          <Text style={styles.actionModalCheckIndex}>{selectedIndex + 1}</Text>
                        ) : (
                          <Ionicons name="add" size={14} color="#64748B" />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.sheetBottomBar}>
              <TouchableOpacity
                style={styles.addNewShortcutBtn}
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  saveActionDock(tempActionDockKeys);
                  setActionDockModalVisible(false);
                }}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#6366F1', '#4F46E5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.addNewShortcutGrad}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.addNewShortcutText}>Save Actions ({tempActionDockKeys.length})</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  setTempActionDockKeys(DEFAULT_ACTION_DOCK_KEYS);
                }}
                style={styles.resetShortcutsBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.resetShortcutsText}>Restore Default 4 Actions</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <WidgetSelectionModal
        visible={widgetModalVisible}
        onClose={() => setWidgetModalVisible(false)}
        stats={stats}
        isDark={isDark}
        colors={colors}
      />

      {/* 🚀 Interactive New User Feature Tour & Walkthrough */}
      <FeatureTourModal
        visible={tourModalVisible}
        onClose={() => {
          setTourModalVisible(false);
          const isLinked = Boolean(stats?.whatsapp_linked || userProfile?.whatsapp_linked);
          if (!isLinked) {
            setTimeout(() => setWaLinkModalVisible(true), 600);
          }
        }}
        userName={fullName || username}
      />

      {/* 🤖 WhatsApp Bot Linking Modal (Auto pops up until linked) */}
      <WhatsAppLinkModal
        visible={waLinkModalVisible}
        onClose={() => setWaLinkModalVisible(false)}
        userPhone={userProfile?.phone_number || stats?.user_phone}
        onLinkedSuccess={() => {
          if (stats) setStats({ ...stats, whatsapp_linked: true });
          if (userProfile) setUserProfile({ ...userProfile, whatsapp_linked: true });
        }}
      />

      {/* 🤔 Can I Afford This? (AI Impulse Buy Simulator) */}
      <AffordabilitySimulatorModal
        visible={affordModalVisible}
        onClose={() => setAffordModalVisible(false)}
        navigation={navigation}
      />
    </View>
  );
}

// ── Helper Functions ──

function getGreeting() {
  const h = new Date().getHours(); // Uses device's local time automatically
  if (h >= 5 && h < 12) return '🌅 Good Morning';
  if (h >= 12 && h < 17) return '☀️ Good Afternoon';
  if (h >= 17 && h < 21) return '🌆 Good Evening';
  return '🌙 Good Night';
}

function formatShortMonth(monthStr) {
  if (!monthStr) return 'This Month';
  const parts = monthStr.trim().split(/\s+/);
  if (parts.length >= 2) {
    const shortMonth = parts[0].slice(0, 3);
    const shortYear = parts[1].slice(-2);
    return `${shortMonth} '${shortYear}`;
  }
  return monthStr.slice(0, 8);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getCategoryBreakdown(expenses) {
  const catMap = {};
  let total = 0;
  expenses.forEach((exp) => {
    const cat = (exp.category || 'other').toLowerCase();
    catMap[cat] = (catMap[cat] || 0) + Number(exp.amount);
    total += Number(exp.amount);
  });

  return Object.entries(catMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, catTotal]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      total: Math.round(catTotal),
      percent: total > 0 ? Math.round((catTotal / total) * 100) : 0,
      color: CAT_COLORS[name] || '#888',
      icon: CAT_ICONS[name] || getFallbackIcon(name),
    }));
}

// ═══════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2563EB',
  },
  scrollContent: {
    paddingBottom: 24,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Lilac Purple Radiant Header (Screenshot Style) ──
  heroHeaderContainer: {
    paddingTop: Platform.OS === 'ios' ? 54 : 44,
    paddingBottom: 36,
    paddingHorizontal: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  heroGlowCircle: {
    position: 'absolute',
    top: -50,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  heroAvatarBtn: {
    position: 'relative',
  },
  heroAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  heroAvatarText: {
    color: '#2563EB',
    fontSize: 18,
    fontWeight: '800',
  },
  heroAvatarThumbBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroMonthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  heroMonthPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  heroNotificationBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    position: 'relative',
  },
  heroNotificationDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#2563EB',
  },

  // ── Hero Centered Balance Block ──
  heroBalanceBlock: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  heroBalanceLabel: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  heroBalanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  heroCurrencySymbol: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
    marginRight: 4,
  },
  heroBalanceAmount: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1,
  },
  heroBalanceCents: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 26,
    fontWeight: '700',
  },
  heroSpentBadgeRow: {
    marginTop: 8,
    marginBottom: 2,
    alignItems: 'center',
  },
  heroSpentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  heroSpentBadgeText: {
    color: '#FEE2E2',
    fontSize: 12,
    fontWeight: '600',
  },
  heroSpentBudgetDivider: {
    color: 'rgba(255, 255, 255, 0.5)',
    marginHorizontal: 7,
    fontSize: 10,
  },
  heroSpentBudgetText: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 12,
    fontWeight: '600',
  },
  heroSubPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  heroSubPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  // ── Curved White Sheet Container (Screenshot Style) ──
  sheetContainer: {
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    backgroundColor: '#FFFFFF',
    marginTop: -20,
    paddingTop: 24,
    paddingHorizontal: 18,
    minHeight: 600,
  },

  // ── Your Money Section ──
  yourMoneyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  yourMoneyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  detailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailsBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
    marginRight: 2,
  },

  // ── Bento Metric Cards (Your Money Section) ──
  twoBentoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  bentoMiniCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  bentoCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  bentoIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bentoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  bentoBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  bentoCardLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  bentoCardAmount: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
    letterSpacing: -0.3,
  },
  bentoCardSub: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94A3B8',
    marginTop: 2,
  },

  // ── Budget Health & Utilization Card ──
  budgetHealthCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  budgetHealthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  budgetHealthTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  budgetHealthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
  },
  budgetHealthDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  budgetHealthScoreText: {
    fontSize: 11,
    fontWeight: '700',
  },
  budgetHealthTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  budgetHealthFill: {
    height: '100%',
    borderRadius: 4,
  },
  budgetHealthStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetHealthStat: {
    flex: 1,
    alignItems: 'center',
  },
  budgetHealthStatLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
  },
  budgetHealthStatVal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  budgetHealthDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#E2E8F0',
  },

  // ── Insight Card ──
  darkInsightPill: {
    backgroundColor: '#0F172A',
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 15,
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.2)',
  },
  lightInsightPill: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 15,
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  insightHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  insightGreetingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  darkInsightGreetingText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  lightInsightGreetingText: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  darkInsightBodyText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 6,
    lineHeight: 17,
  },
  lightInsightBodyText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 6,
    lineHeight: 17,
  },
  darkInsightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.4)',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 14,
    gap: 4,
  },
  lightInsightBadge: {
    backgroundColor: '#4F46E5',
    borderColor: '#4338CA',
    borderWidth: 1,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  darkInsightActionText: {
    color: '#E0E7FF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  lightInsightActionText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },

  // ── Transactions Section (Screenshot Style) ──
  txHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  txHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  forThePeriodPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  forThePeriodText: {
    color: '#2563EB',
    fontSize: 11.5,
    fontWeight: '700',
  },
  txExportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  txExportBtnText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
  },
  txDateSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  txDateText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  txTotalSpentText: {
    fontSize: 12,
    color: '#64748B',
  },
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
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  txDotSeparator: {
    fontSize: 11,
    color: '#CBD5E1',
    marginHorizontal: 5,
  },
  txAmountNegative: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#EF4444',
  },
  txSubBalance: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
    marginTop: 2,
  },

  // ── Quick Action Dock (Sleek Black Aesthetic) ──
  actionDockSection: {
    marginVertical: 12,
  },
  actionDockScroll: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  actionDockItem: {
    alignItems: 'center',
    marginRight: 16,
    width: 62,
  },
  actionDockIconBox: {
    width: 54,
    height: 54,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  actionDockLabel: {
    marginTop: 7,
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
  },
  actionDockCustomizeBox: {
    width: 54,
    height: 54,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  actionDockCustomizeLabel: {
    marginTop: 7,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },

  // ── Section Header Row ──
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    color: '#1F2937',
    fontSize: 16,
    fontWeight: '700',
  },
  viewAllLink: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '700',
  },

  // ── White Card Box (0 8px 24px Shadow) ──
  whiteCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    ...SHADOW.card,
  },

  // ── Spending Breakdown ──
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  breakdownLegend: {
    flex: 1,
    marginRight: 12,
  },
  legendHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  legendColTitle: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '600',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendName: {
    flex: 1,
    color: '#1F2937',
    fontSize: 12.5,
    fontWeight: '600',
  },
  legendAmount: {
    color: '#1F2937',
    fontSize: 12.5,
    fontWeight: '700',
  },
  donutWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── AI Coach Light Card ──
  aiLightCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EDE9FE',
    ...SHADOW.card,
  },
  aiUnifiedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  aiUnifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  aiUnifiedBadgeText: {
    color: '#2563EB',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  aiUnifiedChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  aiUnifiedChatText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
    marginRight: 3,
  },
  aiUnifiedBody: {
    color: '#1E293B',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },

  // ── Bento Tools ──
  toolsBentoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  toolBentoCard: {
    flex: 1,
    marginHorizontal: 3,
  },
  toolBentoInner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    ...SHADOW.card,
  },
  toolBentoIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  toolBentoTitle: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '700',
  },
  toolBentoSub: {
    color: '#6B7280',
    fontSize: 11,
    marginTop: 1,
  },

  // ── Month-End Runway Forecast Card ──
  forecastCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...SHADOW.card,
  },
  forecastCardDark: {
    backgroundColor: '#161F30',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  forecastHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  forecastIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  forecastTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  forecastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  forecastDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  forecastPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  forecastHeadline: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 8,
    lineHeight: 18,
    fontWeight: '500',
  },
  forecastMetricsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 12,
  },
  forecastMetricsGridDark: {
    backgroundColor: '#0F172A',
  },
  forecastMetricCol: {
    flex: 1,
    alignItems: 'center',
  },
  forecastMetricLabel: {
    fontSize: 9.5,
    color: '#64748B',
    marginBottom: 2,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  forecastMetricVal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  forecastDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },

  // ── AI Impulse Buy Simulator Banner ──
  impulseBanner: {
    borderRadius: 20,
    marginTop: 14,
    marginBottom: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  impulseBannerDark: {
    borderColor: 'rgba(139, 92, 246, 0.25)',
  },
  impulseGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  impulseIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  impulseTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  impulsePill: {
    backgroundColor: '#8B5CF6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  impulsePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  impulseSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 15,
  },

  // ── Expense Rows in Recent Expenses ──
  expenseItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  expenseItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  catSquareIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  expTitle: {
    color: '#1F2937',
    fontSize: 14.5,
    fontWeight: '700',
  },
  expSubTime: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
  },
  expAmountBold: {
    color: '#1F2937',
    fontSize: 15.5,
    fontWeight: '800',
  },
  exportPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...SHADOW.sm,
  },
  exportPillText: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '600',
  },

  // ── Modals ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    borderColor: '#F1F3F9',
    alignItems: 'center',
    ...SHADOW.card,
  },
  modalTitle: {
    color: '#1F2937',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
  },
  modalSubtitle: {
    color: '#6B7280',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    width: '100%',
    height: 52,
    marginBottom: 16,
  },
  inputPrefix: {
    color: '#2563EB',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 8,
  },
  budgetInput: {
    flex: 1,
    color: '#1F2937',
    fontSize: 17,
    fontWeight: '700',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 8,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 6,
  },
  modalBtnCancel: {
    backgroundColor: '#F3F4F6',
  },
  modalBtnCancelText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '700',
  },
  modalBtnSave: {
    backgroundColor: '#2563EB',
  },
  modalBtnSaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  // ── Progress Bar ──
  progressBarBg: {
    height: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 4,
    marginBottom: 16,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },

  // ── Connected 3-Metric Strip ──
  metricsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  metricColumn: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  metricLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  metricVal: {
    color: '#F1F5F9',
    fontSize: 16,
    fontWeight: '800',
  },

  // ── Financial Pulse Card (Clean Light Executive Card) ──
  pulseLightCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginVertical: 10,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  pulseLightTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pulseLightHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  pulseLightStatusText: {
    fontSize: 12.5,
    color: '#334155',
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 18,
  },
  pulsePaceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginLeft: 10,
  },
  pulsePaceBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  pulseLightMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  pulseLightMetricCol: {
    flex: 1,
    alignItems: 'center',
  },
  pulseLightDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  pulseLightMetricLabel: {
    color: '#94A3B8',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  pulseLightMetricVal: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },

  // ── Category Breakdown ──
  catRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, paddingHorizontal: 16,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderLight,
  },
  catIcon: {
    width: 40, height: 40, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  catName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '600', marginBottom: 4 },
  catBarBg: {
    height: 4, backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 2, overflow: 'hidden', width: '100%',
  },
  catBarFill: { height: '100%', borderRadius: 2 },
  catAmount: { color: COLORS.textPrimary, fontSize: 14, fontWeight: 'bold' },


  // ── Expense Item ──
  expenseItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16,
  },
  expenseBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
  expIcon: {
    width: 40, height: 40, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  expCategory: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '600' },
  expDate: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  expAmount: { color: COLORS.red, fontSize: 15, fontWeight: 'bold' },

  // ── Quick Log Shortcuts ──
  quickSection: {
    marginTop: 14,
    marginBottom: 6,
  },
  quickHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  flashIconBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  quickSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  quickCustomizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  quickCustomizeText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
  },
  quickLogScroll: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  quickLogCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 9,
    paddingHorizontal: 13,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  quickEmojiBubble: {
    width: 32,
    height: 32,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickCardAmount: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  quickCardLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  quickAddCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderStyle: 'dashed',
    marginRight: 10,
  },
  quickAddCardText: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },

  // ── Magic Shake Card ──
  shakeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: RADIUS.lg,
    marginTop: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.35)',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
  },
  shakeIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(37, 99, 235, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 8,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
    marginRight: 4,
  },

  // ── Action Dock Section & Header ──
  actionDockSection: {
    marginVertical: 10,
  },
  actionDockHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  actionDockHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#CBD5E1',
    letterSpacing: 0.8,
  },
  actionDockCountBadge: {
    backgroundColor: 'rgba(129, 140, 248, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
    marginLeft: 6,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.3)',
  },
  actionDockCountText: {
    color: '#818CF8',
    fontSize: 10,
    fontWeight: '800',
  },
  actionDockEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 182, 212, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(6, 182, 212, 0.25)',
  },
  actionDockEditText: {
    color: '#06B6D4',
    fontSize: 11,
    fontWeight: '700',
  },
  actionDock: {
    backgroundColor: '#121827',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 8,
    ...SHADOW.md,
  },
  actionDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  actionDockBtn: {
    alignItems: 'center',
    flex: 1,
  },
  actionDockIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  actionDockLabel: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  // ── Action Modal Styles ──
  actionModalCountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  actionModalCountLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
  },
  actionModalCountPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  actionModalCountPillText: {
    color: '#10B981',
    fontSize: 10.5,
    fontWeight: '800',
  },
  actionModalGrid: {
    gap: 8,
  },
  actionModalItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  actionModalItemCardSelected: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  actionModalIconGrad: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionModalItemTitle: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '700',
  },
  actionModalItemDesc: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  actionModalCheckbox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  actionModalCheckboxActive: {
    backgroundColor: '#6366F1',
    borderColor: '#818CF8',
  },
  actionModalCheckIndex: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },

  // ── Export Pills ──
  exportPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(6, 182, 212, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(6, 182, 212, 0.3)',
  },
  exportPillText: {
    color: COLORS.cyan,
    fontSize: 12,
    fontWeight: 'bold',
  },

  // ── Quick Log Customization Styles ──
  quickCustomizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 182, 212, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(6, 182, 212, 0.3)',
  },
  quickCustomizeText: {
    color: '#06B6D4',
    fontSize: 11,
    fontWeight: '700',
  },
  quickAddChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 182, 212, 0.08)',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(6, 182, 212, 0.35)',
    borderStyle: 'dashed',
  },
  quickAddChipText: {
    color: '#06B6D4',
    fontSize: 12,
    fontWeight: '700',
  },

  // ── Bottom Sheet Modals ──
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheetContent: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...SHADOW.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#F8FAFC',
    letterSpacing: -0.3,
  },
  sheetSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Shortcut List Rows ──
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  shortcutRowIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  shortcutRowTitle: {
    color: '#F1F5F9',
    fontSize: 14.5,
    fontWeight: '700',
  },
  shortcutRowCat: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  shortcutRowDot: {
    color: '#475569',
    marginHorizontal: 5,
    fontSize: 10,
  },
  shortcutRowAmt: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  shortcutActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Sheet Bottom Bar ──
  sheetBottomBar: {
    marginTop: 10,
    gap: 8,
  },
  addNewShortcutBtn: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  addNewShortcutGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  addNewShortcutText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  resetShortcutsBtn: {
    alignItems: 'center',
    paddingVertical: 9,
  },
  resetShortcutsText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },

  // ── Form Inputs ──
  formInputLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  iconChoice: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  iconChoiceSelected: {
    borderColor: '#06B6D4',
    backgroundColor: 'rgba(6, 182, 212, 0.15)',
  },
  shortcutTextInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  shortcutAmtInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  shortcutAmtPrefix: {
    color: '#06B6D4',
    fontSize: 18,
    fontWeight: '800',
    marginRight: 6,
  },
  shortcutAmtTextInput: {
    flex: 1,
    paddingVertical: 11,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  catChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 16,
  },
  catChoiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  catChoiceChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  saveShortcutActionBtn: {
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 10,
  },
  saveShortcutActionGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  saveShortcutActionText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  // ── Smart Financial Widgets Styles ──
  widgetBadgeIconBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(124, 58, 237, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreWidgetsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 3,
  },
  restoreWidgetsText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  pinHomePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 3,
  },
  pinHomeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  widgetLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
  },
  widgetLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 4,
  },
  widgetLiveText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#10B981',
    letterSpacing: 0.5,
  },
  widgetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  widgetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  widgetIconSquare: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  widgetCardSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  widgetStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  widgetStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  velocityMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  velocityMetricCol: {
    flex: 1,
    alignItems: 'center',
  },
  velocityMetricCaption: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  velocityMetricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  velocityMetricUnit: {
    fontSize: 10,
    fontWeight: '500',
    color: '#94A3B8',
  },
  velocityMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  cleanRunwayWrapper: {
    marginTop: 12,
  },
  cleanRunwayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cleanRunwaySubtitle: {
    fontSize: 11.5,
    color: '#64748B',
  },
  cleanRunwayTrack: {
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  cleanRunwayFill: {
    height: '100%',
    borderRadius: 4,
  },
  cleanRunwayFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  cleanRunwayPaceText: {
    fontSize: 11,
    fontWeight: '700',
  },
  savingsAmountCurrent: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  savingsAmountTarget: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  savingsRemainingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
  },
  goalProgressBarBg: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  goalProgressBarFill: {
    height: 8,
    borderRadius: 4,
  },
  microSaveRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  microSaveLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  microSavePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  microSavePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#10B981',
  },
  microSaveMoreBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetEmptyContainer: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  widgetEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  widgetEmptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 10,
  },
  widgetEmptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  widgetEmptyActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  widgetHeaderLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  subRadarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  subRadarIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subRadarName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  subRadarDueBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  subRadarDueText: {
    fontSize: 9,
    fontWeight: '700',
  },
  subRadarAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  subRadarAmountCycle: {
    fontSize: 10,
    fontWeight: '500',
    color: '#64748B',
  },
  widgetDismissBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
  },

  // ── AI Spending Insights / Anomaly Card ──
  aiInsightCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
    marginBottom: 16,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  aiInsightCardDark: {
    backgroundColor: '#1E2235',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
  },
  aiInsightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(245, 158, 11, 0.15)',
  },
  aiInsightTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiInsightIconGlow: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiInsightTitleText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400E',
  },
  aiAlertCountBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  aiAlertCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D97706',
  },
  aiDismissAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  aiDismissAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  aiInsightList: {
    gap: 8,
  },
  aiAlertItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  aiAlertItemDark: {
    backgroundColor: '#161926',
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  aiAlertIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  aiAlertPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  aiAlertPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  aiAlertMessageText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#1F2937',
  },
  aiAlertCloseBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  // ── Modern WhatsApp Card ──
  waModernCard: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'stretch',
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 3,
    overflow: 'hidden',
  },
  waModernCardLight: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#D1FAE5',
  },
  waModernCardDark: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  waModernHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  waModernIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  waModernTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  waModernSpeedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
    borderWidth: 0.5,
    borderColor: '#A7F3D0',
  },
  waModernSpeedText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
  },
  waModernSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
    marginTop: 4,
    fontWeight: '500',
  },
  waModernCloseBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waModernActionTouch: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'stretch',
    borderRadius: 14,
    overflow: 'hidden',
  },
  waModernActionGradient: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  waModernActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.1,
    flexShrink: 1,
    textAlign: 'center',
  },

  // ── Modern Widget Cards ──
  widgetCardModern: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  widgetCardModernDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modernWidgetIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modernMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  modernMetricCol: {
    flex: 1,
    alignItems: 'center',
  },
  modernMetricCaption: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  modernMetricValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  modernMetricUnit: {
    fontSize: 10,
    fontWeight: '500',
    color: '#94A3B8',
  },
  modernMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  todaySpendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 4,
  },
  todaySpendPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    maxWidth: 90,
  },
  todaySpendPillAmount: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#EF4444',
  },
});
