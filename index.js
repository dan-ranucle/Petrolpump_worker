/**
 * @format
 */

globalThis.RNFB_SILENCE_MODULAR_DEPRECATION_WARNINGS = true;

import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import notifee, { EventType } from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';
import { NotificationService, isForceLogoutPush } from './src/services/notifications/notificationService';
import { TokenStorage } from './src/services/auth/tokenStorage';

// Background & terminated FCM handler (must be registered outside React lifecycle).
// Display Notifee notification for data-only pushes AND replace any plain OS FCM banner
// when the payload includes action buttons so actions appear even when app is closed.
messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  if (!remoteMessage.data) return;
  if (isForceLogoutPush(remoteMessage.data)) {
    await TokenStorage.clearSession();
    return;
  }
  const shouldReplaceSystemBanner =
    Boolean(remoteMessage.notification) &&
    NotificationService.hasActionButtons(remoteMessage.data);
  if (!remoteMessage.notification || shouldReplaceSystemBanner) {
    await NotificationService.displayForegroundNotification(remoteMessage, {
      replaceSystemBanner: shouldReplaceSystemBanner,
    });
  }
});

notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
    await NotificationService.handleInteraction(detail.notification?.data, detail.pressAction?.id);
    if (detail.notification?.id) {
      await notifee.cancelNotification(detail.notification.id);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
