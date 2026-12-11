/**
 * Screen Smoke Test: imports and server-renders every screen in src/screens/
 * to catch missing React hook imports, undefined components, and render crashes.
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert');
const babel = require('@babel/core');

const ROOT = path.resolve(__dirname, '..');
const SCREENS_DIR = path.join(ROOT, 'src', 'screens');

global.__DEV__ = false;

// Compile .js files inside mobile_app/src with babel-preset-expo (skipping node_modules)
require.extensions['.js'] = function compileJs(mod, filename) {
  if (filename.includes('node_modules')) {
    return mod._compile(fs.readFileSync(filename, 'utf8'), filename);
  }
  const src = fs.readFileSync(filename, 'utf8');
  const transformed = babel.transformSync(src, {
    filename,
    presets: [
      [
        require.resolve('babel-preset-expo'),
        { jsxRuntime: 'classic', reanimated: false },
      ],
    ],
    babelrc: false,
    configFile: false,
  });
  return mod._compile(transformed.code, filename);
};

// Asset stubs (.png, .jpg, etc.)
for (const ext of ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.ttf', '.mp3']) {
  require.extensions[ext] = (mod) => {
    mod.exports = 1;
  };
}

const React = require('react');
const ReactDOMServer = require('react-dom/server');

// Generic React component stub
const makeComponent = (name) => {
  const Comp = ({ children }) => React.createElement('div', { 'data-mock': name }, children || null);
  Comp.displayName = name;
  return Comp;
};

const asyncStorageStub = {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
  multiGet: async () => [],
  multiSet: async () => {},
  multiRemove: async () => {},
  clear: async () => {},
  getAllKeys: async () => [],
};

const apiRes = { data: { stats: {}, expenses: [], recent_expenses: [], goals: [], sessions: [], notifications: [], users: [], splits: [], subscriptions: [], notes: [] } };
const axiosStub = {
  create: () => axiosStub,
  get: async () => apiRes,
  post: async () => apiRes,
  put: async () => apiRes,
  patch: async () => apiRes,
  delete: async () => apiRes,
  interceptors: { request: { use: () => {} }, response: { use: () => {} } },
  defaults: { headers: { common: {} } },
};

const animVal = () => ({
  setValue: () => {},
  interpolate: () => 0,
  addListener: () => '1',
  removeListener: () => {},
  removeAllListeners: () => {},
});
const animTiming = () => ({ start: (cb) => cb && cb({ finished: true }), stop: () => {} });

const rnStub = {
  Platform: { OS: 'android', Version: 34, select: (o) => o.android ?? o.default },
  Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => ({ remove: () => {} }) },
  StyleSheet: {
    create: (s) => s,
    flatten: (s) => (Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : s || {}),
    hairlineWidth: 1,
    absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
    absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  },
  View: makeComponent('View'),
  Text: makeComponent('Text'),
  TextInput: makeComponent('TextInput'),
  TouchableOpacity: makeComponent('TouchableOpacity'),
  TouchableHighlight: makeComponent('TouchableHighlight'),
  Pressable: makeComponent('Pressable'),
  ScrollView: makeComponent('ScrollView'),
  SafeAreaView: makeComponent('SafeAreaView'),
  KeyboardAvoidingView: makeComponent('KeyboardAvoidingView'),
  ActivityIndicator: makeComponent('ActivityIndicator'),
  Image: makeComponent('Image'),
  ImageBackground: makeComponent('ImageBackground'),
  Modal: ({ visible, children }) => (visible ? React.createElement('div', null, children) : null),
  Switch: makeComponent('Switch'),
  RefreshControl: makeComponent('RefreshControl'),
  FlatList: ({ data = [], renderItem, ListHeaderComponent, ListFooterComponent, ListEmptyComponent }) =>
    React.createElement(
      'div',
      null,
      ListHeaderComponent ? (typeof ListHeaderComponent === 'function' ? React.createElement(ListHeaderComponent) : ListHeaderComponent) : null,
      data.length > 0 && renderItem ? data.map((item, index) => renderItem({ item, index })) : ListEmptyComponent || null,
      ListFooterComponent ? (typeof ListFooterComponent === 'function' ? React.createElement(ListFooterComponent) : ListFooterComponent) : null
    ),
  SectionList: makeComponent('SectionList'),
  StatusBar: Object.assign(makeComponent('StatusBar'), { setBarStyle: () => {}, currentHeight: 24 }),
  Alert: { alert: () => {} },
  Linking: { openURL: async () => {}, canOpenURL: async () => true, openSettings: async () => {} },
  Keyboard: { dismiss: () => {}, addListener: () => ({ remove: () => {} }) },
  Vibration: { vibrate: () => {} },
  Share: { share: async () => ({}) },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
  DeviceEventEmitter: { emit: () => {}, addListener: () => ({ remove: () => {} }) },
  PermissionsAndroid: { request: async () => 'granted', check: async () => true, PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' }, RESULTS: { GRANTED: 'granted' } },
  NativeModules: {},
  LayoutAnimation: { configureNext: () => {}, Presets: { easeInEaseOut: {} } },
  UIManager: { setLayoutAnimationEnabledExperimental: () => {} },
  Easing: { linear: (x) => x, ease: (x) => x, out: () => (x) => x, inOut: () => (x) => x, cubic: (x) => x },
  Animated: {
    View: makeComponent('AnimatedView'),
    Text: makeComponent('AnimatedText'),
    ScrollView: makeComponent('AnimatedScrollView'),
    Value: function Value() { return animVal(); },
    ValueXY: function ValueXY() { return { x: animVal(), y: animVal(), getLayout: () => ({}) }; },
    timing: animTiming,
    spring: animTiming,
    decay: animTiming,
    parallel: () => animTiming(),
    sequence: () => animTiming(),
    stagger: () => animTiming(),
    loop: () => animTiming(),
    event: () => () => {},
    createAnimatedComponent: (c) => c,
  },
  useColorScheme: () => 'light',
  useWindowDimensions: () => ({ width: 390, height: 844 }),
};

const iconProxy = new Proxy({}, { get: (_, prop) => makeComponent(String(prop)) });

const STUBS = {
  'react-native': rnStub,
  axios: axiosStub,
  '@expo/vector-icons': iconProxy,
  '@react-native-async-storage/async-storage': asyncStorageStub,
  'react-native-safe-area-context': {
    SafeAreaProvider: makeComponent('SafeAreaProvider'),
    SafeAreaView: makeComponent('SafeAreaView'),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  },
  '@react-navigation/native': {
    useFocusEffect: () => {},
    useIsFocused: () => true,
    useNavigation: () => ({ navigate: () => {}, goBack: () => {}, replace: () => {}, setOptions: () => {} }),
    useRoute: () => ({ params: {} }),
    createNavigationContainerRef: () => ({ current: null }),
  },
  'expo-linear-gradient': { LinearGradient: makeComponent('LinearGradient') },
  'expo-status-bar': { StatusBar: makeComponent('StatusBar') },
  'expo-constants': { default: { expoConfig: { version: '1.4.2', android: { versionCode: 12 }, runtimeVersion: '1.3.2' } }, ExecutionEnvironment: { StoreClient: 'storeClient' } },
  'expo-updates': { isEnabled: false, updateId: null, runtimeVersion: '1.3.2', channel: 'production', isEmbeddedLaunch: true, useUpdates: () => ({ isUpdatePending: false }) },
  'expo-secure-store': { getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} },
  'expo-haptics': { impactAsync: async () => {}, notificationAsync: async () => {}, ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' }, NotificationFeedbackType: { Success: 'success' } },
  'expo-file-system': { documentDirectory: '/tmp/', writeAsStringAsync: async () => {}, EncodingType: { Base64: 'base64', UTF8: 'utf8' } },
  'expo-file-system/legacy': { documentDirectory: '/tmp/', writeAsStringAsync: async () => {}, EncodingType: { Base64: 'base64', UTF8: 'utf8' } },
  'expo-sharing': { isAvailableAsync: async () => true, shareAsync: async () => {} },
  'expo-clipboard': { setStringAsync: async () => {} },
  'expo-web-browser': { warmUpAsync: async () => {}, coolDownAsync: async () => {}, maybeCompleteAuthSession: () => {}, dismissAuthSession: () => {}, openBrowserAsync: async () => ({}) },
  'expo-auth-session': { makeRedirectUri: () => 'paisamitra://auth' },
  'expo-auth-session/providers/google': { useAuthRequest: () => [null, null, async () => ({ type: 'cancel' })] },
  'expo-notifications': { setNotificationHandler: () => {}, getPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }), requestPermissionsAsync: async () => ({ status: 'granted' }), scheduleNotificationAsync: async () => {}, cancelAllScheduledNotificationsAsync: async () => {}, AndroidNotificationPriority: { MAX: 'max' } },
  'expo-local-authentication': { hasHardwareAsync: async () => false, isEnrolledAsync: async () => false, authenticateAsync: async () => ({ success: true }) },
  'expo-image-picker': { launchImageLibraryAsync: async () => ({ canceled: true }), launchCameraAsync: async () => ({ canceled: true }), requestCameraPermissionsAsync: async () => ({ status: 'granted' }), MediaTypeOptions: { Images: 'Images' } },
  'expo-audio': { useAudioRecorder: () => ({ prepareToRecordAsync: async () => {}, record: () => {}, stop: async () => {} }), RecordingPresets: { HIGH_QUALITY: {} }, requestRecordingPermissionsAsync: async () => ({ granted: true }), setAudioModeAsync: async () => {} },
  'expo-av': { Audio: { Recording: function () {}, requestPermissionsAsync: async () => ({ granted: true }), setAudioModeAsync: async () => {} } },
  'expo-location': { requestForegroundPermissionsAsync: async () => ({ status: 'granted' }), getCurrentPositionAsync: async () => ({ coords: { latitude: 0, longitude: 0 } }) },
  'expo-sensors': { Accelerometer: { addListener: () => ({ remove: () => {} }), setUpdateInterval: () => {} } },
  'react-native-android-widget': { requestWidgetUpdate: async () => {}, FlexWidget: makeComponent('FlexWidget'), TextWidget: makeComponent('TextWidget') },
  'react-native-reanimated': { default: { View: makeComponent('ReanimatedView') }, useSharedValue: (v) => ({ value: v }), useAnimatedStyle: () => ({}), withTiming: (v) => v, withSpring: (v) => v, withRepeat: (v) => v, Easing: { linear: (x) => x } },
  '@react-native-firebase/app': () => ({}),
  '@react-native-firebase/messaging': () => ({ getToken: async () => null, onMessage: () => () => {}, requestPermission: async () => 1 }),
  'react-native-svg': new Proxy({ __esModule: true, default: makeComponent('Svg') }, { get: (t, p) => (p in t ? t[p] : makeComponent(String(p))) }),
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(STUBS, request)) {
    return STUBS[request];
  }
  if (request.startsWith('react-native/')) {
    return {};
  }
  return origLoad.call(this, request, parent, isMain);
};

const navigation = {
  navigate: () => {},
  replace: () => {},
  goBack: () => {},
  canGoBack: () => true,
  setOptions: () => {},
  addListener: () => () => {},
  dispatch: () => {},
};
const route = { params: {} };

const screenFiles = fs.readdirSync(SCREENS_DIR).filter((f) => f.endsWith('.js')).sort();
assert(screenFiles.length >= 20, `Expected >= 20 screens, found ${screenFiles.length}`);

let passed = 0;
for (const file of screenFiles) {
  const fullPath = path.join(SCREENS_DIR, file);
  const mod = require(fullPath);
  const Screen = mod.default || mod;
  assert.strictEqual(typeof Screen, 'function', `${file} did not export a React component`);
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(Screen, { navigation, route }));
  assert(typeof html === 'string', `${file} failed to render`);
  passed += 1;
  console.log(`✔ ${file}`);
}

console.log(`\nScreen smoke test passed: ${passed}/${screenFiles.length} screens imported & rendered.`);
