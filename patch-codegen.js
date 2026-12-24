const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else if (file.endsWith('.ts') || file.endsWith('.d.ts')) {
      results.push(file);
    }
  });
  return results;
}

const dir = path.join(__dirname, 'node_modules', 'react-native-screens', 'src');
const libDir = path.join(__dirname, 'node_modules', 'react-native-screens', 'lib');

const files = [...walk(dir), ...walk(libDir)];

files.forEach((file) => {
  let content = fs.readFileSync(file, 'utf8');
  let changed = false;

  if (content.includes('CT.')) {
    content = content.replace(/CT\.([A-Za-z0-9_]+)/g, '$1');
    changed = true;
  }

  if (content.includes('React.ComponentRef')) {
    content = content.replace(/React\.ComponentRef/g, 'React.ElementRef');
    changed = true;
  }

  if (changed && content.includes('CodegenTypes as CT')) {
    const additionalImports = [
      'WithDefault',
      'Int32',
      'Double',
      'Float',
      'DirectEventHandler',
      'BubblingEventHandler',
    ];

    const regex = /import\s+type\s*\{\s*CodegenTypes\s+as\s+CT(.*?)\}\s+from\s+['"]react-native['"];/;
    const match = content.match(regex);
    if (match) {
      const existing = match[1];
      const needed = additionalImports.filter((type) => {
        return (
          content.match(new RegExp(`\\b${type}\\b`)) &&
          !existing.includes(type) &&
          !content.includes(`import type { ${type}`) &&
          !content.includes(`import { ${type}`)
        );
      });

      if (needed.length > 0) {
        const replacement = `import type { CodegenTypes as CT${existing}, ${needed.join(', ')} } from 'react-native';`;
        content = content.replace(regex, replacement);
      }
    }
  }

  if (changed) {
    fs.writeFileSync(file, content);
  }
});

console.log('Patched react-native-screens successfully!');

// Guard @react-native-firebase/messaging iOS native hooks so they don't crash
// on launch when GoogleService-Info.plist is not bundled ([FIRApp defaultApp] == nil).
const rnfbMessagingDir = path.join(
  __dirname,
  'node_modules',
  '@react-native-firebase',
  'messaging',
  'ios',
  'RNFBMessaging',
);

const rnfbNotifCenterPath = path.join(rnfbMessagingDir, 'RNFBMessaging+NSNotificationCenter.m');
if (fs.existsSync(rnfbNotifCenterPath)) {
  let content = fs.readFileSync(rnfbNotifCenterPath, 'utf8');
  const guard = '  if ([FIRApp defaultApp] == nil) { return; }';
  const target =
    '- (void)application_onDidFinishLaunchingNotification:(nonnull NSNotification *)notification {';
  if (content.includes(target) && !content.includes(guard)) {
    content = content.replace(target, `${target}\n${guard}`);
    fs.writeFileSync(rnfbNotifCenterPath, content);
    console.log('Patched RNFBMessaging+NSNotificationCenter.m for missing GoogleService-Info.plist!');
  }
}

const rnfbModulePath = path.join(rnfbMessagingDir, 'RNFBMessagingModule.m');
if (fs.existsSync(rnfbModulePath)) {
  let content = fs.readFileSync(rnfbModulePath, 'utf8');
  const target =
    '  constants[@"isAutoInitEnabled"] =\n      @([RCTConvert BOOL:@([FIRMessaging messaging].autoInitEnabled)]);';
  const replacement =
    '  BOOL autoInitEnabled = [FIRApp defaultApp] != nil ? [FIRMessaging messaging].autoInitEnabled : NO;\n  constants[@"isAutoInitEnabled"] =\n      @([RCTConvert BOOL:@(autoInitEnabled)]);';
  if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync(rnfbModulePath, content);
    console.log('Patched RNFBMessagingModule.m constantsToExport for missing GoogleService-Info.plist!');
  }
}

const rnfbDelegatePath = path.join(rnfbMessagingDir, 'RNFBMessaging+FIRMessagingDelegate.m');
if (fs.existsSync(rnfbDelegatePath)) {
  let content = fs.readFileSync(rnfbDelegatePath, 'utf8');
  const target = '    [FIRMessaging messaging].delegate = strongSelf;';
  const replacement =
    '    if ([FIRApp defaultApp] != nil) {\n      [FIRMessaging messaging].delegate = strongSelf;\n    }';
  if (content.includes(target) && !content.includes('if ([FIRApp defaultApp] != nil)')) {
    content = content.replace(target, replacement);
    fs.writeFileSync(rnfbDelegatePath, content);
    console.log('Patched RNFBMessaging+FIRMessagingDelegate.m for missing GoogleService-Info.plist!');
  }
}

const rnfbAppDelegatePath = path.join(rnfbMessagingDir, 'RNFBMessaging+AppDelegate.m');
if (fs.existsSync(rnfbAppDelegatePath)) {
  let content = fs.readFileSync(rnfbAppDelegatePath, 'utf8');
  const target =
    '#ifdef DEBUG\n  [[FIRMessaging messaging] setAPNSToken:deviceToken type:FIRMessagingAPNSTokenTypeSandbox];\n#else\n  [[FIRMessaging messaging] setAPNSToken:deviceToken type:FIRMessagingAPNSTokenTypeProd];\n#endif';
  const replacement =
    '  if ([FIRApp defaultApp] != nil) {\n#ifdef DEBUG\n    [[FIRMessaging messaging] setAPNSToken:deviceToken type:FIRMessagingAPNSTokenTypeSandbox];\n#else\n    [[FIRMessaging messaging] setAPNSToken:deviceToken type:FIRMessagingAPNSTokenTypeProd];\n#endif\n  }';
  if (content.includes(target) && !content.includes('if ([FIRApp defaultApp] != nil)')) {
    content = content.replace(target, replacement);
    fs.writeFileSync(rnfbAppDelegatePath, content);
    console.log('Patched RNFBMessaging+AppDelegate.m for missing GoogleService-Info.plist!');
  }
}
