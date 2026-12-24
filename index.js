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
// Only display a local Notifee notification for data-only messages (including actionable pushes)
// to avoid duplicate OS notifications.
try {
  messaging().setBackgroundMessageHandler(async (remoteMessage) => {
    if (!remoteMessage.notification && remoteMessage.data) {
      await NotificationService.displayForegroundNotification(remoteMessage);
    }
  });
} catch (err) {
  console.warn('[WorkerPush] Firebase background handler skipped:', err);
}

notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
    await NotificationService.handleInteraction(detail.notification?.data, detail.pressAction?.id);
    if (detail.notification?.id) {
      await notifee.cancelNotification(detail.notification.id);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
