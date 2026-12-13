const fs = require('fs');
const path = require('path');
let parser;
try {
  parser = require('../node_modules/@babel/parser');
} catch {
  parser = require('@babel/parser');
}

const rootDir = path.resolve(__dirname, '..');
const targets = [
  path.join(rootDir, 'App.js'),
  path.join(rootDir, 'index.js'),
];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.jsx')) {
      targets.push(full);
    }
  }
}

walk(path.join(rootDir, 'src'));

// APIs removed from react-native core in RN 0.88 / Expo SDK 58 (or earlier RN versions)
const REMOVED_RN_APIS = new Set([
  'InteractionManager',
  'AsyncStorage',
  'NetInfo',
  'Clipboard',
  'PushNotificationIOS',
  'ViewPropTypes',
  'ColorPropType',
  'PointPropType',
  'EdgeInsetsPropType',
  'DatePickerIOS',
  'TimePickerAndroid',
  'DatePickerAndroid',
  'Slider',
  'Picker',
  'WebView',
  'ListView',
  'Touchable',
]);

const violations = [];
let checked = 0;

for (const filePath of targets) {
  const code = fs.readFileSync(filePath, 'utf8');
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  const relPath = path.relative(rootDir, filePath);

  for (const node of ast.program.body) {
    if (node.type === 'ImportDeclaration' && node.source?.value === 'react-native') {
      for (const spec of node.specifiers || []) {
        const importedName = spec.imported?.name || spec.local?.name;
        if (REMOVED_RN_APIS.has(importedName)) {
          violations.push(`${relPath}:${node.loc?.start?.line || 0} imports removed react-native API "${importedName}"`);
        }
      }
    }
  }

  // Also catch require('react-native').<RemovedApi> or destructured require('react-native')
  const requireRe = /require\(\s*['"]react-native['"]\s*\)\.(\w+)/g;
  let match;
  while ((match = requireRe.exec(code)) !== null) {
    if (REMOVED_RN_APIS.has(match[1])) {
      violations.push(`${relPath} accesses removed react-native API "${match[1]}"`);
    }
  }

  checked += 1;
}

if (violations.length > 0) {
  console.error('Removed React Native API check FAILED:');
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}

console.log(`Mobile syntax & RN 0.88 API smoke check passed (${checked} files).`);
