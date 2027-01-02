/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — APP.JS (COMPLETE NAVIGATION)
 * Bottom Tab + Stack navigation with auth flow
 * ═══════════════════════════════════════════════════════════════
 */

import 'react-native-gesture-handler';
if (__DEV__) {
  try {
    require('./src/reticle-dev');
  } catch (e) {}
} else {
  // Production: silence debug/info logs to avoid performance overhead and leaking sensitive info
  console.log = () => {};
  console.debug = () => {};
  console.info = () => {};
}
import React, { useEffect, useState } from 'react';
import { NavigationContainer, createNavigationContainerRef, getFocusedRouteNameFromRoute, getStateFromPath as defaultGetStateFromPath, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createStackNavigator, TransitionPresets } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Platform, Alert, PermissionsAndroid, DeviceEventEmitter, Vibration, AppState, Modal, NativeModules } from 'react-native';

// InteractionManager was removed from react-native core in 0.88+; defer via rAF + macrotask.
const runAfterFrame = (fn) => {
  let cancelled = false;
  let timerId = null;
  const rafId = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(() => {
        if (!cancelled) timerId = setTimeout(fn, 0);
      })
    : ((timerId = setTimeout(fn, 0)), null);
  return {
    cancel: () => {
      cancelled = true;
      if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      if (timerId != null) clearTimeout(timerId);
    },
  };
};
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Logo from './src/components/Logo';
import MoneySplashScreen from './src/components/MoneySplashScreen';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import CustomAlertModal, { installGlobalAlert, showCustomAlert } from './src/components/CustomAlertModal';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { checkAppVersion, subscribeToUpdateStatus } from './src/utils/versionCheck';
import { applyOtaUpdateSafely, useOtaUpdateReady } from './src/utils/updates';
import { initErrorTracking, markBootHealthy } from './src/utils/errorTracking';
import OfflineBanner from './src/components/OfflineBanner';
import AmbientBackground from './src/components/AmbientBackground';
import RemoteGateModal from './src/components/RemoteGateModal';
import NotificationPermissionModal from './src/components/NotificationPermissionModal';
import ConsentPromptModal from './src/components/ConsentPromptModal';
import { getInitialShare, subscribeToShareIntents, processSharedPayment } from './src/utils/shareIntent';
import api from './src/api/config';

let SplashScreen = null;
try {
  SplashScreen = require('expo-splash-screen');
  SplashScreen.preventAutoHideAsync?.().catch(() => {});
} catch (e) {}

installGlobalAlert();
import { Accelerometer } from 'expo-sensors';
import { setUnauthorizedHandler, BASE_URL } from './src/api/config';
import { getToken } from './src/utils/auth';
import messaging from './src/utils/messaging';
import { saveNotification, shouldPresentNotification } from './src/utils/notifications';
import { scheduleRandomNotifications } from './src/utils/localNotifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as LocalAuthentication from 'expo-local-authentication';
import { processMutationQueue } from './src/utils/offlineSync';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});
// ── Auth Screens (Lightweight, needed on logged-out launch) ──
import WelcomeScreen from './src/screens/WelcomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import PrivacyPolicyScreen from './src/screens/PrivacyPolicyScreen';
import TermsScreen from './src/screens/TermsScreen';
import NotFoundScreen from './src/screens/NotFoundScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import analytics from './src/utils/analytics';

// Lazy screen getters (deferred until navigation visits them)
const getDashboardScreen = () => require('./src/screens/DashboardScreen').default;
const getAnalyticsScreen = () => require('./src/screens/AnalyticsScreen').default;
const getMoneyBreakdownScreen = () => require('./src/screens/MoneyBreakdownScreen').default;
const getAddExpenseScreen = () => require('./src/screens/AddExpenseScreen').default;
const getSavingsGoalsScreen = () => require('./src/screens/SavingsGoalsScreen').default;
const getProfileScreen = () => require('./src/screens/ProfileScreen').default;
const getMoreFeaturesScreen = () => require('./src/screens/MoreFeaturesScreen').default;
const getAdminPanelScreen = () => require('./src/screens/AdminPanelScreen').default;
const getAIChatScreen = () => require('./src/screens/AIChatScreen').default;
const getExpenseSplitScreen = () => require('./src/screens/ExpenseSplitScreen').default;
const getSubscriptionsScreen = () => require('./src/screens/SubscriptionsScreen').default;
const getVoiceExpenseScreen = () => require('./src/screens/VoiceExpenseScreen').default;
const getNotepadScreen = () => require('./src/screens/NotepadScreen').default;
const getNotificationsScreen = () => require('./src/screens/NotificationsScreen').default;
const getHistoryScreen = () => require('./src/screens/HistoryScreen').default;


const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();
const HomeStack = createStackNavigator();
const GoalsStack = createStackNavigator();
const MoreStack = createStackNavigator();

export const navigationRef = createNavigationContainerRef();

// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// HOME STACK — Dashboard + sub-screens
// ═══════════════════════════════════════════════
function HomeStackScreen() {
  const { colors } = useTheme();
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: colors.bg } }}>
      <HomeStack.Screen name="DashboardMain" getComponent={getDashboardScreen} />
      <HomeStack.Screen name="Profile" getComponent={getProfileScreen} />
      <HomeStack.Screen name="AIChat" getComponent={getAIChatScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <HomeStack.Screen name="VoiceExpense" getComponent={getVoiceExpenseScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <HomeStack.Screen name="AddExpense" getComponent={getAddExpenseScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <HomeStack.Screen name="ExpenseSplit" getComponent={getExpenseSplitScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <HomeStack.Screen name="Subscriptions" getComponent={getSubscriptionsScreen} />
      <HomeStack.Screen name="Notifications" getComponent={getNotificationsScreen} />
      <HomeStack.Screen name="Notepad" getComponent={getNotepadScreen} />
      <HomeStack.Screen name="History" getComponent={getHistoryScreen} />
      <HomeStack.Screen name="Analytics" getComponent={getAnalyticsScreen} />
      <HomeStack.Screen name="MoneyBreakdown" getComponent={getMoneyBreakdownScreen} />
      <HomeStack.Screen name="SavingsGoals" getComponent={getSavingsGoalsScreen} />
      <HomeStack.Screen name="AdminPanel" getComponent={getAdminPanelScreen} />
      <HomeStack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} />
      <HomeStack.Screen name="Terms" component={TermsScreen} />
      <HomeStack.Screen name="Welcome" component={WelcomeScreen} />
      <HomeStack.Screen name="NotFound" component={NotFoundScreen} />
    </HomeStack.Navigator>
  );
}

// ═══════════════════════════════════════════════
// GOALS STACK
// ═══════════════════════════════════════════════
function GoalsStackScreen() {
  const { colors } = useTheme();
  return (
    <GoalsStack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: colors.bg } }}>
      <GoalsStack.Screen name="GoalsMain" getComponent={getSavingsGoalsScreen} />
    </GoalsStack.Navigator>
  );
}

// ═══════════════════════════════════════════════
// MORE FEATURES STACK (Workspace & Tools)
// ═══════════════════════════════════════════════
function MoreStackScreen() {
  const { colors } = useTheme();
  return (
    <MoreStack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: colors.bg } }}>
      <MoreStack.Screen name="MoreMain" getComponent={getMoreFeaturesScreen} />
      <MoreStack.Screen name="Profile" getComponent={getProfileScreen} />
      <MoreStack.Screen name="AIChat" getComponent={getAIChatScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <MoreStack.Screen name="Analytics" getComponent={getAnalyticsScreen} />
      <MoreStack.Screen name="MoneyBreakdown" getComponent={getMoneyBreakdownScreen} />
      <MoreStack.Screen name="SavingsGoals" getComponent={getSavingsGoalsScreen} />
      <MoreStack.Screen name="ExpenseSplit" getComponent={getExpenseSplitScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <MoreStack.Screen name="Subscriptions" getComponent={getSubscriptionsScreen} />
      <MoreStack.Screen name="VoiceExpense" getComponent={getVoiceExpenseScreen} options={{ ...TransitionPresets.ModalPresentationIOS, gestureEnabled: true }} />
      <MoreStack.Screen name="AdminPanel" getComponent={getAdminPanelScreen} />
      <MoreStack.Screen name="Notepad" getComponent={getNotepadScreen} />
      <MoreStack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} />
      <MoreStack.Screen name="Terms" component={TermsScreen} />
      <MoreStack.Screen name="Welcome" component={WelcomeScreen} />
      <MoreStack.Screen name="NotFound" component={NotFoundScreen} />
    </MoreStack.Navigator>
  );
}

// ═══════════════════════════════════════════════
// CUSTOM ADD BUTTON (Center FAB with White Ring)
// ═══════════════════════════════════════════════
function AddButton({ onPress }) {
  return (
    <View style={styles.addBtnContainer}>
      <View style={styles.addBtnWhiteRing}>
        <LinearGradient
          colors={['#188968', '#06473A']}
          style={styles.addBtnGradient}
        >
          <Ionicons name="add" size={30} color="#FFFFFF" />
        </LinearGradient>
      </View>
    </View>
  );
}

const HIDE_TAB_BAR_SCREENS = [
  'Profile',
  'AIChat',
  'VoiceExpense',
  'AddExpense',
  'ExpenseSplit',
  'Subscriptions',
  'Notifications',
  'Notepad',
  'History',
  'MoneyBreakdown',
  'PrivacyPolicy',
  'Terms',
  'NotFound',
  'AdminPanel',
  'SavingsGoals',
  'Welcome',
];

// ═══════════════════════════════════════════════
// MAIN TAB NAVIGATOR (Luxury Light Floating Bar)
// ═══════════════════════════════════════════════
function MainTabNavigator() {
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [hasUpdate, setHasUpdate] = useState(false);

  useEffect(() => {
    const unsub = subscribeToUpdateStatus((st) => {
      setHasUpdate(Boolean(st?.hasUpdate));
    });
    return unsub;
  }, []);

  const bottomInset = insets?.bottom || 0;
  const isAndroid = Platform.OS === 'android';
  const bottomPadding = Platform.OS === 'ios'
    ? (bottomInset > 0 ? bottomInset : 24)
    : Math.max(bottomInset, 14);
  const tabHeight = (isAndroid ? 58 : 54) + bottomPadding;

  return (
    <Tab.Navigator
      backBehavior="history"
      tabBar={() => null}
      screenOptions={({ route }) => {
        const routeName = getFocusedRouteNameFromRoute(route);
        // The dashboard renders its own floating dock. All other routes keep their tab bar.
        const onDashboard = route.name === 'Home' && (!routeName || routeName === 'DashboardMain');
        const shouldHideTab = onDashboard || route.name === 'Add' || route.name === 'Analytics' || Boolean(routeName && HIDE_TAB_BAR_SCREENS.includes(routeName));

        return {
          headerShown: false,
          lazy: true,
          tabBarStyle: shouldHideTab
            ? { display: 'none' }
            : {
                backgroundColor: isDark ? colors.surface : '#FFFFFF',
                borderTopWidth: 1,
                borderTopColor: isDark ? colors.border : '#F1F5F9',
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                height: tabHeight,
                paddingBottom: bottomPadding,
                paddingTop: 8,
                elevation: 16,
                shadowColor: '#0F172A',
                shadowOffset: { width: 0, height: -4 },
                shadowOpacity: isDark ? 0.35 : 0.08,
                shadowRadius: 14,
              },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: isDark ? colors.textSecondary : '#647579',
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '700',
            letterSpacing: 0.3,
          },
          tabBarIcon: ({ focused, color, size }) => {
            let iconName;
            if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
            else if (route.name === 'Analytics') iconName = focused ? 'analytics' : 'analytics-outline';
            else if (route.name === 'Add') iconName = 'add';
            else if (route.name === 'Goals') iconName = focused ? 'flag' : 'flag-outline';
            else if (route.name === 'More') iconName = focused ? 'grid' : 'grid-outline';
            return <Ionicons name={iconName} size={route.name === 'Add' ? 28 : 22} color={color} />;
          },
        };
      }}
    >
      <Tab.Screen 
        name="Home" 
        component={HomeStackScreen} 
        listeners={({ navigation }) => ({
          tabPress: () => {
            navigation.navigate('Home', { screen: 'DashboardMain' });
          },
        })}
      />
      <Tab.Screen name="Analytics" getComponent={getAnalyticsScreen} />
      <Tab.Screen
        name="Add"
        getComponent={getAddExpenseScreen}
        options={{
          tabBarLabel: '',
          tabBarIcon: () => <AddButton />,
        }}
      />
      <Tab.Screen name="Goals" component={GoalsStackScreen} />
      <Tab.Screen 
        name="More" 
        component={MoreStackScreen} 
        options={{ 
          tabBarLabel: 'Menu',
          tabBarBadge: hasUpdate ? 'NEW' : undefined,
          tabBarBadgeStyle: {
            backgroundColor: '#EF4444',
            color: '#FFFFFF',
            fontSize: 12,
            fontWeight: '900',
            lineHeight: 12,
            minWidth: 16,
            height: 16,
          },
        }} 
      />
    </Tab.Navigator>
  );
}

const linking = {
  prefixes: [
    'expensetracker://',
    'paisamitra://',
    'com.ajay160380.paisamitra://',
    'com.googleusercontent.apps.600331588079-97q2pl2l6impkean30df3qig5t6rl7et://',
  ],
  getStateFromPath(path, options) {
    if (!path || /oauth|auth|redirect/i.test(path)) {
      return undefined;
    }
    return defaultGetStateFromPath(path, options);
  },
  config: {
    screens: {
      MainTabs: {
        screens: {
          Home: {
            initialRouteName: 'DashboardMain',
            screens: {
              DashboardMain: 'home',
              AddExpense: 'add',
              VoiceExpense: 'voice',
              History: 'history',
            },
          },
          Analytics: 'analytics',
        },
      },
      NotFound: '*',
    },
  },
};

const ALLOWED_NOTIFICATION_SCREENS = new Set([
  'Dashboard',
  'DashboardMain',
  'AddExpense',
  'VoiceExpense',
  'History',
  'Analytics',
  'SavingsGoals',
  'Subscriptions',
  'ExpenseSplit',
  'MoneyBreakdown',
  'AIChat',
  'Notifications',
  'Profile',
  'MoreFeatures',
  'AdminPanel',
]);

function navigateToNotificationScreen(screen) {
  if (!navigationRef.isReady() || !screen || typeof screen !== 'string') return;
  try {
    if (screen === 'Dashboard' || screen === 'DashboardMain') {
      navigationRef.navigate('MainTabs', { screen: 'Home', params: { screen: 'DashboardMain' } });
    } else if (screen === 'Profile') {
      navigationRef.navigate('MainTabs', { screen: 'More', params: { screen: 'Profile' } });
    } else if (ALLOWED_NOTIFICATION_SCREENS.has(screen)) {
      navigationRef.navigate(screen);
    } else {
      navigationRef.navigate('NotFound');
    }
  } catch (e) {
    try {
      navigationRef.navigate('NotFound');
    } catch {}
  }
}

function AppNavigatorContent({ isAuthenticated }) {
  const { isDark, colors } = useTheme();

  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    dark: isDark,
    colors: {
      ...baseTheme.colors,
      primary: colors.primary,
      background: 'transparent',
      card: colors.surface,
      text: colors.textPrimary,
      border: colors.border,
      notification: colors.accent,
    },
  };

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <NavigationContainer
        ref={navigationRef}
        linking={linking}
        theme={navTheme}
        onStateChange={() => {
          const currentRouteName = navigationRef.getCurrentRoute()?.name;
          if (currentRouteName) {
            analytics.trackScreen(currentRouteName);
          }
        }}
      >
        <StatusBar style={isDark ? "light" : "dark"} />
        <Stack.Navigator
          initialRouteName={isAuthenticated ? 'MainTabs' : 'Welcome'}
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: 'transparent' },
            cardStyle: { backgroundColor: colors.bg },
            animationEnabled: false,
          }}
        >
          {isAuthenticated ? (
            // ── Logged in: Directly to Dashboard ──
            <>
              <Stack.Screen name="MainTabs" component={MainTabNavigator} />
              <Stack.Screen name="Dashboard" getComponent={getDashboardScreen} />
              <Stack.Screen name="Welcome" component={WelcomeScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            </>
          ) : (
            // ── Logged out: Auth onboarding (Welcome with 3D slides & Next buttons) ──
            <>
              <Stack.Screen name="Welcome" component={WelcomeScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
              <Stack.Screen name="MainTabs" component={MainTabNavigator} />
            </>
          )}

          {/* Legal & System Screens */}
          <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} />
          <Stack.Screen name="Terms" component={TermsScreen} />
          <Stack.Screen name="NotFound" component={NotFoundScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <CustomAlertModal />
    </View>
  );
}

// ═══════════════════════════════════════════════
// ROOT APP
// ═══════════════════════════════════════════════
export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [shakeSensitivity, setShakeSensitivity] = useState(0);
  const [isBiometricUnlocked, setIsBiometricUnlocked] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [remoteConfig, setRemoteConfig] = useState(null);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [notifPermanentlyDenied, setNotifPermanentlyDenied] = useState(false);
  const [pendingNotifToken, setPendingNotifToken] = useState(null);
  const [consentModalVisible, setConsentModalVisible] = useState(false);
  const setupFcmRef = React.useRef(null);

  const parseShakeThreshold = (val) => {
    if (!val || val === 'disabled' || val === 'off' || val === '0') return 0;
    if (val === '1.2' || val === '2.0') return 0.65;
    if (val === '1.8' || val === '3.5') return 0.95;
    if (val === '2.6' || val === '5.0') return 1.40;
    const num = parseFloat(val);
    if (num > 0) return Math.min(Math.max(num * 0.55, 0.5), 1.6);
    return 0;
  };

  const [pendingShare, setPendingShare] = useState(null);
  const [shareProcessing, setShareProcessing] = useState(false);

  const triggerBiometricUnlock = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) {
        setIsBiometricUnlocked(true);
        setAppLocked(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Expense Tracker',
        fallbackLabel: 'Use Device PIN / Password',
        disableDeviceFallback: false,
        cancelLabel: 'Cancel',
      });
      if (result.success) {
        setIsBiometricUnlocked(true);
        setAppLocked(false);
      }
    } catch (err) {
      console.log('Biometric error:', err);
      // Auto-unlock on hardware/calibration error so user is never stuck
      setIsBiometricUnlocked(true);
      setAppLocked(false);
    }
  };

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const val = await AsyncStorage.getItem('shake_sensitivity');
        setShakeSensitivity(parseShakeThreshold(val));
        
        const bioEnabled = await AsyncStorage.getItem('biometric_enabled');
        if (bioEnabled === 'true') {
          setAppLocked(true);
          setIsBiometricUnlocked(false);
          triggerBiometricUnlock();
        } else {
          setIsBiometricUnlocked(true);
          setAppLocked(false);
        }
      } catch (e) {
        console.log(e);
        setIsBiometricUnlocked(true);
      }
    };
    loadSettings();

    const listener = DeviceEventEmitter.addListener('shake_sensitivity_changed', (val) => {
      setShakeSensitivity(parseShakeThreshold(val));
    });

    return () => {
      listener.remove();
    };
  }, []);

  // ── Re-lock App when returning from background (debounced 2.5s after launch/reload) ──
  useEffect(() => {
    let lastAppState = AppState.currentState;
    let lastTransitionTs = Date.now();
    const appStateSub = AppState.addEventListener('change', async (nextState) => {
      const now = Date.now();
      if (
        lastAppState.match(/inactive|background/) &&
        nextState === 'active' &&
        now - lastTransitionTs > 2500
      ) {
        lastTransitionTs = now;
        try {
          const bioEnabled = await AsyncStorage.getItem('biometric_enabled');
          const tok = await getToken();
          if (bioEnabled === 'true' && tok) {
            setAppLocked(true);
            setIsBiometricUnlocked(false);
            triggerBiometricUnlock();
          }
        } catch (e) {}
      }
      lastAppState = nextState;
    });

    const bioListener = DeviceEventEmitter.addListener('biometric_setting_changed', (enabled) => {
      setAppLocked(false);
      setIsBiometricUnlocked(true);
    });

    return () => {
      appStateSub.remove();
      bioListener.remove();
    };
  }, []);

  // Shake Gesture Listener (Delta-based jerk detection)
  useEffect(() => {
    let subscription = null;
    let lastUpdate = 0;
    let lastX = null;
    let lastY = null;
    let lastZ = null;

    if (isAuthenticated && shakeSensitivity > 0) {
      Accelerometer.setUpdateInterval(150); // Sample every 150ms
      subscription = Accelerometer.addListener((data) => {
        const { x, y, z } = data;
        
        if (lastX === null) {
          lastX = x;
          lastY = y;
          lastZ = z;
          return;
        }

        const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
        lastX = x;
        lastY = y;
        lastZ = z;

        if (delta > shakeSensitivity) {
          const now = Date.now();
          if (now - lastUpdate > 1800) { // Throttle to 1 shake per 1.8 seconds
            lastUpdate = now;
            
            // Haptic vibration feedback
            Vibration.vibrate(60);
            
            if (navigationRef.isReady()) {
              console.log('Shake detected! Navigating to AddExpense');
              try {
                navigationRef.navigate('MainTabs', { screen: 'Add' });
              } catch (navErr) {
                try {
                  navigationRef.navigate('Home', { screen: 'AddExpense' });
                } catch (e) {
                  navigationRef.navigate('AddExpense');
                }
              }
            }
          }
        }
      });
    }

    return () => {
      if (subscription) {
        subscription.remove();
      }
    };
  }, [isAuthenticated, shakeSensitivity]);

  // Background queue sync & APK version check deferred until after first interactive frame
  useEffect(() => {
    const unsubVersion = subscribeToUpdateStatus((status) => {
      setRemoteConfig(status);
    });
    const task = runAfterFrame(() => {
      initErrorTracking().catch(() => {});
      analytics.track('app_open');
      processMutationQueue().catch(() => {});
      checkAppVersion(true).catch(() => {});
    });
    return () => {
      unsubVersion?.();
      task?.cancel?.();
    };
  }, []);

  useEffect(() => {
    const setupFCM = async (authToken) => {
      try {
        let granted = true;
        if (Platform.OS === 'android') {
          if (Platform.Version >= 33) {
            const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
            granted = res === PermissionsAndroid.RESULTS.GRANTED;
            if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
              setNotifPermanentlyDenied(true);
              setNotifModalVisible(true);
              return false;
            }
          }
          await Notifications.setNotificationChannelAsync('expense_tracker_alerts_v3', {
            name: 'Expense Alerts & Reminders',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            sound: 'default',
            enableVibrate: true,
            enableLights: true,
            showBadge: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
            bypassDnd: true,
            audioAttributes: {
              usage: Notifications.AndroidAudioUsage.NOTIFICATION,
              contentType: Notifications.AndroidAudioContentType.SONIFICATION,
              flags: { enforceAudibility: true },
            },
          });
          await Notifications.setNotificationChannelAsync('expense_tracker_alerts_v2', {
            name: 'Expense Alerts & Reminders',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            sound: 'default',
            enableVibrate: true,
            showBadge: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
            bypassDnd: true,
          });
          await Notifications.setNotificationChannelAsync('expense_tracker_alerts', {
            name: 'Expense Tracker Alerts',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            sound: 'default',
            enableVibrate: true,
            showBadge: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
          await Notifications.setNotificationChannelAsync('default', {
            name: 'General Notifications',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            sound: 'default',
            enableVibrate: true,
            showBadge: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        }

        const authStatus = await messaging().requestPermission();
        const enabled =
          granted &&
          (authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
            authStatus === messaging.AuthorizationStatus.PROVISIONAL);

        if (enabled) {
          await messaging().subscribeToTopic('all_users');
          console.log('Subscribed to all_users topic!');
          
          if (authToken) {
            const fcmToken = await messaging().getToken();
            
            // Send token to backend
            try {
              await fetch(`${BASE_URL}/api/update-fcm-token/`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Token ${authToken}`,
                },
                body: JSON.stringify({ fcm_token: fcmToken })
              });
              console.log('FCM token sent to backend successfully');
            } catch (apiError) {
              console.log('Error sending FCM token to backend:', apiError);
            }
          }
        }
        return enabled;
      } catch (error) {
        console.error("FCM Setup Error:", error);
        return false;
      }
    };
    setupFcmRef.current = setupFCM;

    let unsubscribe = () => {};
    let notifResponseSub = null;
    let notifReceivedSub = null;

    try {
      unsubscribe = messaging().onMessage(async remoteMessage => {
        const shouldShow = await shouldPresentNotification(remoteMessage);
        if (!shouldShow) return;
        await saveNotification(remoteMessage);
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: remoteMessage.notification?.title || 'Expense Tracker 💡',
              body: remoteMessage.notification?.body || '',
              data: { ...(remoteMessage.data || {}), _localHeadsUp: true },
              sound: true,
              vibrate: [0, 250, 250, 250],
              channelId: 'expense_tracker_alerts_v3',
              priority: Notifications.AndroidNotificationPriority.MAX,
            },
            trigger: null,
          });
        } catch (notifErr) {
          console.log('Error showing heads-up notification in foreground:', notifErr);
          Alert.alert(
            remoteMessage.notification?.title || 'New Notification', 
            remoteMessage.notification?.body || JSON.stringify(remoteMessage)
          );
        }
      });

      messaging().onNotificationOpenedApp(remoteMessage => {
        if (remoteMessage.data?.screen) {
          setTimeout(() => navigateToNotificationScreen(remoteMessage.data.screen), 500);
        }
      });

      messaging().getInitialNotification().then(remoteMessage => {
        if (remoteMessage?.data?.screen) {
          setTimeout(() => navigateToNotificationScreen(remoteMessage.data.screen), 1000);
        }
      }).catch(err => console.log('getInitialNotification error:', err));

      notifResponseSub = Notifications.addNotificationResponseReceivedListener(response => {
        const data = response.notification.request.content.data;
        if (data?.screen) {
          navigateToNotificationScreen(data.screen);
        }
      });

      notifReceivedSub = Notifications.addNotificationReceivedListener(async notification => {
        try {
          const content = notification?.request?.content;
          if (content?.data?._localHeadsUp) return;
          if (content?.title) {
            await saveNotification({
              messageId: notification?.request?.identifier || String(Date.now()),
              notification: {
                title: content.title,
                body: content.body,
              },
              data: content.data,
            });
          }
        } catch (e) {}
      });
    } catch (msgErr) {
      console.log('FCM messaging listener error:', msgErr);
    }

    const checkAuth = async () => {
      try {
        const token = await getToken();
        if (token) {
          setIsAuthenticated(true);
          runAfterFrame(async () => {
            try {
              const hasNativePerm =
                Platform.OS === 'android' && Platform.Version >= 33
                  ? await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
                  : true;
              const msgStatus = await messaging().hasPermission();
              const alreadyGranted =
                hasNativePerm &&
                (msgStatus === messaging.AuthorizationStatus.AUTHORIZED ||
                  msgStatus === messaging.AuthorizationStatus.PROVISIONAL);
              const rationaleShown = await AsyncStorage.getItem('notif_rationale_shown');

              if (alreadyGranted) {
                await setupFCM(token);
                scheduleRandomNotifications();
              } else if (rationaleShown !== 'true') {
                setPendingNotifToken(token);
                setNotifPermanentlyDenied(false);
                setNotifModalVisible(true);
              }
            } catch {}
            try {
              const consentDone = await AsyncStorage.getItem('consent_prompt_v2026_12_done');
              if (consentDone !== 'true') {
                const profRes = await api.get('/api/profile/');
                if (profRes?.data && !profRes.data.consent_at) {
                  setConsentModalVisible(true);
                } else if (profRes?.data?.consent_at) {
                  await AsyncStorage.setItem('consent_prompt_v2026_12_done', 'true');
                }
              }
            } catch {}
          });
        } else {
          setIsAuthenticated(false);
        }
      } catch (e) {
        console.error(e);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
        markBootHealthy();
        SplashScreen?.hideAsync?.().catch(() => {});
      }
    };
    checkAuth();

    setUnauthorizedHandler(() => {
      setIsAuthenticated(false);
      try {
        navigationRef.current?.reset({
          index: 0,
          routes: [{ name: 'Welcome' }],
        });
      } catch (e) {}
    });

    const authListener = DeviceEventEmitter.addListener('AUTH_STATE_CHANGED', (isAuth) => {
      setIsAuthenticated(!!isAuth);
      if (!isAuth) {
        try {
          navigationRef.current?.reset({
            index: 0,
            routes: [{ name: 'Welcome' }],
          });
        } catch (e) {}
      }
    });

    return () => {
      if (authListener && authListener.remove) authListener.remove();
      if (typeof unsubscribe === 'function') unsubscribe();
      if (notifResponseSub && notifResponseSub.remove) notifResponseSub.remove();
      if (notifReceivedSub && notifReceivedSub.remove) notifReceivedSub.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    getInitialShare().then((payload) => {
      if (active && payload) setPendingShare(payload);
    });
    const unsubShare = subscribeToShareIntents((payload) => {
      if (active && payload) setPendingShare(payload);
    });
    return () => {
      active = false;
      unsubShare?.();
    };
  }, []);

  useEffect(() => {
    if (!pendingShare || isLoading || shareProcessing) return;
    if (!isAuthenticated) {
      if (!pendingShare._promptedAuth) {
        setPendingShare((prev) => (prev ? { ...prev, _promptedAuth: true } : null));
        showCustomAlert('Login Required', 'Please log in first — your shared payment will be auto-added right after login.');
      }
      return;
    }

    let cancelled = false;
    setShareProcessing(true);
    processSharedPayment(pendingShare)
      .then((res) => {
        if (cancelled) return;
        setPendingShare(null);
        showCustomAlert(
          res.ok ? '✅ Payment Auto-Added!' : 'Could Not Read Payment',
          res.message || (res.ok ? 'Expense saved successfully.' : 'Please try again or add manually.')
        );
      })
      .finally(() => {
        if (!cancelled) setShareProcessing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingShare, isLoading, isAuthenticated]);

  if (!isLoading && appLocked && !isBiometricUnlocked) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: '#0B0E14' }]}>
        <StatusBar style="light" />
        <View style={styles.loadingContent}>
          <Logo size={0.7} circle={true} showText={false} />
          <Text style={{ color: '#fff', fontSize: 18, marginTop: 28, fontWeight: '700' }}>
            Expense Tracker is Locked
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, marginTop: 6, textAlign: 'center', paddingHorizontal: 30 }}>
            Authenticate with Fingerprint, Face or Screen Lock
          </Text>
          <TouchableOpacity 
            style={{
              marginTop: 32,
              backgroundColor: '#09664F',
              paddingHorizontal: 28,
              paddingVertical: 14,
              borderRadius: 24,
              flexDirection: 'row',
              alignItems: 'center',
              shadowColor: '#09664F',
              shadowOpacity: 0.4,
              shadowRadius: 10,
              elevation: 6
            }}
            onPress={triggerBiometricUnlock}
          >
            <Ionicons name="finger-print" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Unlock App</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={{ marginTop: 18, padding: 8 }}
            onPress={async () => {
              const { clearAuthData } = require('./src/utils/auth');
              await clearAuthData();
              setAppLocked(false);
              setIsBiometricUnlocked(true);
              DeviceEventEmitter.emit('AUTH_STATE_CHANGED', false);
            }}
          >
            <Text style={{ color: '#93C5FD', fontSize: 14, fontWeight: '600' }}>
              Log Out &amp; Reset App Lock
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const otaUpdateReady = useOtaUpdateReady();

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <ThemeProvider>
          <RootThemedShell
            isLoading={isLoading}
            isAuthenticated={isAuthenticated}
            showSplash={showSplash}
            otaUpdateReady={otaUpdateReady}
            remoteConfig={remoteConfig}
            onRetryRemoteConfig={() => checkAppVersion(true)}
            notifModalVisible={notifModalVisible}
            notifPermanentlyDenied={notifPermanentlyDenied}
            onAllowNotifications={async () => {
              await AsyncStorage.setItem('notif_rationale_shown', 'true').catch(() => {});
              setNotifModalVisible(false);
              const ok = await setupFcmRef.current?.(pendingNotifToken);
              if (ok) {
                scheduleRandomNotifications();
              }
            }}
            onDismissNotifications={async () => {
              await AsyncStorage.setItem('notif_rationale_shown', 'true').catch(() => {});
              setNotifModalVisible(false);
            }}
            consentModalVisible={consentModalVisible}
            onAcceptConsent={async () => {
              try {
                await api.post('/api/profile/', { consent_accepted: true, consent_version: '2026-12' });
              } catch {}
              await AsyncStorage.setItem('consent_prompt_v2026_12_done', 'true').catch(() => {});
              setConsentModalVisible(false);
            }}
            onRetryAuth={() => {
              setIsLoading(true);
              getToken()
                .then((t) => setIsAuthenticated(Boolean(t)))
                .catch(() => setIsAuthenticated(false))
                .finally(() => setIsLoading(false));
            }}
            onSplashFinish={() => setShowSplash(false)}
            shareProcessing={shareProcessing}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

function RootThemedShell({
  isLoading,
  isAuthenticated,
  showSplash,
  otaUpdateReady,
  remoteConfig,
  onRetryRemoteConfig,
  notifModalVisible,
  notifPermanentlyDenied,
  onAllowNotifications,
  onDismissNotifications,
  consentModalVisible,
  onAcceptConsent,
  onRetryAuth,
  onSplashFinish,
  shareProcessing,
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors?.bg || '#F7F7FB' }}>
      <AmbientBackground />
      {!isLoading && <OfflineBanner />}
      {!isLoading && <AppNavigatorContent isAuthenticated={isAuthenticated} />}
      {Boolean(shareProcessing) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 48,
            alignSelf: 'center',
            backgroundColor: '#0F172A',
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 999,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            elevation: 8,
          }}
        >
          <ActivityIndicator size="small" color="#79DAB8" />
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
            Reading payment & auto-saving...
          </Text>
        </View>
      )}
      {!isLoading && otaUpdateReady && (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => applyOtaUpdateSafely()}
          style={{
            position: 'absolute',
            top: 46,
            alignSelf: 'center',
            backgroundColor: '#09664F',
            paddingHorizontal: 14,
            paddingVertical: 7,
            borderRadius: 999,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            elevation: 6,
          }}
        >
          <Ionicons name="cloud-download" size={14} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
            Update ready — Restart
          </Text>
        </TouchableOpacity>
      )}
      <NotificationPermissionModal
        visible={notifModalVisible}
        permanentlyDenied={notifPermanentlyDenied}
        onAllow={onAllowNotifications}
        onDismiss={onDismissNotifications}
      />
      <ConsentPromptModal
        visible={consentModalVisible}
        onAccept={onAcceptConsent}
        onViewTerms={() => {
          try { navigationRef.current?.navigate('Terms'); } catch {}
        }}
        onViewPrivacy={() => {
          try { navigationRef.current?.navigate('PrivacyPolicy'); } catch {}
        }}
      />
      <RemoteGateModal remoteConfig={remoteConfig} onRetry={onRetryRemoteConfig} />
      {showSplash && (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
          <MoneySplashScreen
            ready={!isLoading}
            onRetry={onRetryAuth}
            onFinish={onSplashFinish}
          />
        </View>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════
const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F7F7FB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContent: {
    alignItems: 'center',
  },
  loadingLogo: {
    marginBottom: 16,
  },
  loadingLogoBg: {
    width: 72,
    height: 72,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingSparkle: {
    marginRight: 6,
  },
  loadingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingBrandBg: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  loadingBrandGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },

  // ── Add Button (Center FAB with White Ring) ──
  addBtnContainer: {
    position: 'relative',
    top: Platform.OS === 'ios' ? -18 : -20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnWhiteRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#09664F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  addBtnGradient: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
