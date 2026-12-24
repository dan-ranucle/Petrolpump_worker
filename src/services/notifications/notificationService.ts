/**
 * Push Notification Service (Worker App)
 * Integrates Firebase Cloud Messaging (FCM), Notifee foreground display,
 * device token lifecycle, and /api/v1/worker/notifications/* backend APIs.
 */
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging, { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';
import { apiClient } from '../api/apiClient';
import { navigateFromNotification } from '../../navigation/navigationRef';

const STORED_FCM_TOKEN_KEY = '@worker_fcm_token';
const ANDROID_CHANNEL_ID = 'fuelpoint_worker_default';
const ANDROID_NOTIFICATION_ICON = 'ic_notification';

export type NotificationType =
  | 'ACCOUNT_APPROVED'
  | 'TRANSACTION_COMPLETED'
  | 'PROFILE_UPDATED'
  | 'ADMIN_BROADCAST'
  | 'SHIFT_REMINDER'
  | string;

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  message?: string;
  data?: Record<string, any> | null;
  actionType?: string | null;
  actionStatus?: string | null;
  actions?: Array<{ id?: string; label?: string; actionType?: string }> | null;
  receivedAt: string;
  read: boolean;
}

export interface WorkerRegisteredDevice {
  id: string;
  platform: 'ANDROID' | 'IOS' | 'WEB';
  appType: 'CUSTOMER' | 'WORKER' | 'ADMIN';
  deviceInfo?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

type NotificationListener = (notification: AppNotification) => void;

const WORKER_SUPPORTED_ACTIONS = new Set(['VIEW_DETAILS', 'OPEN_LINK', 'ACKNOWLEDGE']);

const parseWorkerAndroidActions = (data?: Record<string, any>) => {
  if (!data?.actions) return undefined;
  let parsed: any = data.actions;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(parsed)) return undefined;

  const actions = parsed
    .filter((item) => item && WORKER_SUPPORTED_ACTIONS.has(String(item.actionType || item.id).toUpperCase()))
    .slice(0, 3)
    .map((item) => {
      const id = String(item.actionType || item.id).toUpperCase();
      return {
        title: String(item.label || 'View Details'),
        pressAction: { id, launchActivity: 'default' },
      };
    });

  return actions.length > 0 ? actions : undefined;
};

const getPlatform = (): 'ANDROID' | 'IOS' => (Platform.OS === 'ios' ? 'IOS' : 'ANDROID');
const getDeviceInfo = (): string => `${Platform.OS} ${Platform.Version}`;

const mapBackendNotification = (raw: any): AppNotification => ({
  id: String(raw.id),
  type: raw.type || 'announcement',
  title: raw.title || 'Notification',
  body: raw.message || raw.body || '',
  message: raw.message || raw.body || '',
  data: raw.data ?? null,
  actionType: raw.actionType ?? null,
  actionStatus: raw.actionStatus ?? null,
  actions: Array.isArray(raw.actions) ? raw.actions : null,
  receivedAt: raw.createdAt || raw.receivedAt || new Date().toISOString(),
  read: Boolean(raw.read),
});

export class NotificationService {
  private static listeners: Set<NotificationListener> = new Set();

  static async ensureChannel(): Promise<string> {
    return notifee.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'FuelPoint Worker Alerts',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });
  }

  /**
   * Requests Android 13+ POST_NOTIFICATIONS runtime permission and FCM authorization.
   * Handles denied permissions gracefully without throwing.
   */
  static async requestPermission(): Promise<boolean> {
    try {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          return false;
        }
      }

      if (Platform.OS === 'ios') {
        await notifee.requestPermission().catch(() => {});
      }

      const authStatus = await messaging().requestPermission();
      return (
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL
      );
    } catch (err) {
      console.warn('[WorkerPush] Permission request failed:', err);
      return false;
    }
  }

  /**
   * Generates FCM token and registers it via POST /api/v1/worker/notifications/tokens.
   */
  static async registerDeviceToken(explicitToken?: string): Promise<string | null> {
    try {
      await this.ensureChannel();
      await this.requestPermission();

      if (Platform.OS === 'ios' && !messaging().isDeviceRegisteredForRemoteMessages) {
        await messaging().registerDeviceForRemoteMessages();
      }

      const token = explicitToken || (await messaging().getToken());
      if (!token) return null;

      const res = await apiClient.post('/notifications/tokens', {
        token,
        platform: getPlatform(),
        deviceInfo: getDeviceInfo(),
      });

      if (res.success) {
        await AsyncStorage.setItem(STORED_FCM_TOKEN_KEY, token);
      }
      return token;
    } catch (err) {
      console.warn('[WorkerPush] Token registration failed:', err);
      return null;
    }
  }

  /**
   * Updates refreshed FCM token via PUT /api/v1/worker/notifications/tokens.
   */
  static async refreshDeviceToken(newToken: string): Promise<void> {
    try {
      const oldToken = (await AsyncStorage.getItem(STORED_FCM_TOKEN_KEY)) || undefined;
      const res = await apiClient.put('/notifications/tokens', {
        oldToken,
        newToken,
        platform: getPlatform(),
        deviceInfo: getDeviceInfo(),
      });
      if (res.success) {
        await AsyncStorage.setItem(STORED_FCM_TOKEN_KEY, newToken);
      }
    } catch (err) {
      console.warn('[WorkerPush] Token refresh sync failed:', err);
    }
  }

  /**
   * Unregisters FCM token via DELETE /api/v1/worker/notifications/tokens before logout.
   */
  static async unregisterDeviceToken(): Promise<void> {
    try {
      let token = await AsyncStorage.getItem(STORED_FCM_TOKEN_KEY);
      if (!token) {
        token = await messaging().getToken().catch(() => null);
      }

      if (token) {
        await apiClient
          .request('/notifications/tokens', {
            method: 'DELETE',
            body: { token },
          })
          .catch((err) => console.warn('[WorkerPush] Backend token unregister failed:', err));
      }

      await AsyncStorage.removeItem(STORED_FCM_TOKEN_KEY);
    } catch (err) {
      console.warn('[WorkerPush] Token unregister error:', err);
    }
  }

  static async getRegisteredDevices(): Promise<WorkerRegisteredDevice[]> {
    const res = await apiClient.get<WorkerRegisteredDevice[]>('/notifications/devices');
    return res.success && Array.isArray(res.data) ? res.data : [];
  }

  /**
   * Displays a local notification in the foreground using Notifee.
   */
  static async displayForegroundNotification(
    remoteMessage: FirebaseMessagingTypes.RemoteMessage,
  ): Promise<void> {
    const title =
      remoteMessage.notification?.title ||
      (typeof remoteMessage.data?.title === 'string' ? remoteMessage.data.title : 'FuelPoint Worker');
    const body =
      remoteMessage.notification?.body ||
      (typeof remoteMessage.data?.message === 'string' ? remoteMessage.data.message : '');

    if (!title && !body) return;

    const channelId = await this.ensureChannel();
    const androidActions = parseWorkerAndroidActions(remoteMessage.data as Record<string, any> | undefined);

    if (Platform.OS === 'ios') {
      await notifee.requestPermission().catch(() => {});
    }

    await notifee.displayNotification({
      id: remoteMessage.messageId || undefined,
      title,
      body,
      data: remoteMessage.data as Record<string, string> | undefined,
      android: {
        channelId,
        smallIcon: ANDROID_NOTIFICATION_ICON,
        color: '#0B96CD',
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        ...(androidActions ? { actions: androidActions } : {}),
      },
      ios: {
        sound: 'default',
        foregroundPresentationOptions: {
          alert: true,
          banner: true,
          list: true,
          sound: true,
          badge: true,
        },
      },
    });
  }

  /**
   * Displays a local iOS notification banner for newly fetched inbox items
   * (enables foreground notifications on iOS even when APNs/FCM is unavailable).
   */
  static async displayLocalNotification(notification: AppNotification): Promise<void> {
    const title = notification.title || 'Vardan FuelOps';
    const body = notification.message || notification.body || '';
    if (!title && !body) return;

    const extraData =
      notification.data && typeof notification.data === 'object' ? notification.data : {};
    const mergedData: Record<string, any> = {
      ...extraData,
      notificationId: notification.id,
      type: notification.type || '',
      ...(notification.actionType ? { actionType: notification.actionType } : {}),
    };

    const stringData: Record<string, string> = {};
    for (const [k, v] of Object.entries(mergedData)) {
      if (v !== undefined && v !== null) {
        stringData[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }

    if (Platform.OS === 'ios') {
      await notifee.requestPermission().catch(() => {});
    }

    await notifee.displayNotification({
      id: notification.id,
      title,
      body,
      data: stringData,
      ios: {
        sound: 'default',
        foregroundPresentationOptions: {
          alert: true,
          banner: true,
          list: true,
          sound: true,
          badge: true,
        },
      },
    });
  }

  static async executeAction(notificationId: string, actionId: string): Promise<void> {
    try {
      await apiClient.post(`/notifications/${notificationId}/action`, { actionId });
    } catch (err) {
      console.warn('[WorkerPush] Action report skipped:', err);
    }
  }

  static handleInteraction(data?: Record<string, any> | null, actionId?: string): void {
    const notificationId = typeof data?.notificationId === 'string' ? data.notificationId : undefined;
    const resolvedAction =
      actionId && actionId !== 'default'
        ? actionId.toUpperCase()
        : typeof data?.actionType === 'string' && data.actionType
          ? data.actionType.toUpperCase()
          : undefined;

    if (notificationId && resolvedAction && WORKER_SUPPORTED_ACTIONS.has(resolvedAction)) {
      void this.executeAction(notificationId, resolvedAction);
    }
    if (resolvedAction === 'ACKNOWLEDGE') {
      return;
    }
    if (resolvedAction === 'OPEN_LINK' && typeof data?.linkUrl === 'string' && data.linkUrl.trim()) {
      const raw = data.linkUrl.trim();
      const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      Linking.openURL(url).catch(() => {});
      return;
    }
    navigateFromNotification(data, resolvedAction);
  }

  /**
   * Subscribes to foreground messages, token refreshes, background-opened taps,
   * and terminated-state initial notification. Returns cleanup function.
   */
  static startPushListeners(onIncoming?: (notif: AppNotification) => void): () => void {
    let unsubMessage = () => {};
    let unsubTokenRefresh = () => {};
    let unsubOpenedApp = () => {};

    try {
      unsubMessage = messaging().onMessage(async (remoteMessage) => {
        try {
          await this.displayForegroundNotification(remoteMessage);
          const mapped: AppNotification = {
            id: remoteMessage.messageId || `fcm-${Date.now()}`,
            type: (remoteMessage.data?.type as string) || 'announcement',
            title:
              remoteMessage.notification?.title ||
              (typeof remoteMessage.data?.title === 'string' ? remoteMessage.data.title : 'Notification'),
            body:
              remoteMessage.notification?.body ||
              (typeof remoteMessage.data?.message === 'string' ? remoteMessage.data.message : ''),
            data: (remoteMessage.data as Record<string, any>) ?? null,
            receivedAt: new Date().toISOString(),
            read: false,
          };
          this.listeners.forEach((l) => l(mapped));
          onIncoming?.(mapped);
        } catch (err) {
          console.warn('[WorkerPush] Foreground display error:', err);
        }
      });

      unsubTokenRefresh = messaging().onTokenRefresh((newToken) => {
        void this.refreshDeviceToken(newToken);
      });

      unsubOpenedApp = messaging().onNotificationOpenedApp((remoteMessage) => {
        this.handleInteraction(remoteMessage.data);
      });

      messaging()
        .getInitialNotification()
        .then((initialMessage) => {
          if (initialMessage) {
            this.handleInteraction(initialMessage.data);
          }
        })
        .catch((err) => console.warn('[WorkerPush] getInitialNotification failed:', err));
    } catch (err) {
      console.warn('[WorkerPush] Firebase listeners skipped:', err);
    }

    const unsubNotifeeForeground = notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
        this.handleInteraction(
          detail.notification?.data as Record<string, any> | undefined,
          detail.pressAction?.id,
        );
        if (detail.notification?.id) {
          void notifee.cancelNotification(detail.notification.id);
        }
      }
    });

    notifee
      .getInitialNotification()
      .then((initial) => {
        if (initial?.notification) {
          this.handleInteraction(
            initial.notification.data as Record<string, any> | undefined,
            initial.pressAction?.id,
          );
        }
      })
      .catch((err) => console.warn('[WorkerPush] notifee.getInitialNotification failed:', err));

    return () => {
      unsubMessage();
      unsubTokenRefresh();
      unsubOpenedApp();
      unsubNotifeeForeground();
    };
  }

  static subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ---------------------------------------------------------------------------
  // Notification Inbox APIs (/api/v1/worker/notifications/*)
  // ---------------------------------------------------------------------------

  static async fetchNotifications(): Promise<AppNotification[]> {
    const res = await apiClient.get<any[]>('/notifications');
    if (res.success && Array.isArray(res.data)) {
      return res.data.map(mapBackendNotification);
    }
    return [];
  }

  static async markAsRead(id: string): Promise<boolean> {
    const res = await apiClient.request(`/notifications/${id}/read`, { method: 'PATCH' });
    return res.success;
  }

  static async markAllAsRead(): Promise<boolean> {
    const res = await apiClient.post('/notifications/mark-all-read', {});
    return res.success;
  }
}
