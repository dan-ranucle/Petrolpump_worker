/**
 * Push Notification Service (Worker App)
 * Integrates Firebase Cloud Messaging (FCM), Notifee foreground display,
 * device token lifecycle, and /api/v1/worker/notifications/* backend APIs.
 */
import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging, { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import notifee, {
  AndroidAction,
  AndroidImportance,
  AndroidStyle,
  EventType,
  IOSNotificationCategoryAction,
} from '@notifee/react-native';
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

export const isForceLogoutPush = (data?: Record<string, any> | null): boolean =>
  data?.type === 'ACCOUNT_INACTIVE' || data?.actionType === 'FORCE_LOGOUT';

const WORKER_SUPPORTED_ACTIONS = new Set(['VIEW_DETAILS', 'OPEN_LINK', 'ACKNOWLEDGE']);

interface ParsedAction {
  id: 'VIEW_DETAILS' | 'OPEN_LINK' | 'ACKNOWLEDGE';
  title: string;
}

const DEFAULT_ACTION_LABELS: Record<ParsedAction['id'], string> = {
  VIEW_DETAILS: 'View Details',
  ACKNOWLEDGE: 'Got It',
  OPEN_LINK: 'Open Link',
};

const normalizeActionId = (rawValue: unknown): ParsedAction['id'] | null => {
  if (rawValue === null || rawValue === undefined) return null;
  const val = String(rawValue).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (val === 'VIEW_DETAILS' || val === 'VIEW' || val === 'DETAILS') return 'VIEW_DETAILS';
  if (val === 'ACKNOWLEDGE' || val === 'GOT_IT' || val === 'ACK') return 'ACKNOWLEDGE';
  if (val === 'OPEN_LINK' || val === 'LINK' || val === 'OPEN_URL' || val === 'OPEN_OFFER') {
    return 'OPEN_LINK';
  }
  return null;
};

const extractLinkUrl = (data?: Record<string, any> | null): string => {
  if (!data) return '';
  const candidate = data.linkUrl || data.url || data.offerUrl || data.redirectUrl || '';
  return typeof candidate === 'string' ? candidate.trim() : '';
};

const parseWorkerActions = (data?: Record<string, any>): ParsedAction[] => {
  if (!data) return [];

  const collected: ParsedAction[] = [];
  const seen = new Set<ParsedAction['id']>();
  const addAction = (id: ParsedAction['id'] | null, customLabel?: unknown) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const labelStr = typeof customLabel === 'string' ? customLabel.trim() : '';
    collected.push({
      id,
      title: labelStr || DEFAULT_ACTION_LABELS[id],
    });
  };

  let rawActions: any = data.actions ?? data.buttons;
  if (typeof rawActions === 'string') {
    const trimmed = rawActions.trim();
    if (trimmed.startsWith('[')) {
      try {
        rawActions = JSON.parse(trimmed);
      } catch {
        rawActions = trimmed.split(',').map((s) => s.trim());
      }
    } else if (trimmed.length > 0) {
      rawActions = trimmed.split(',').map((s) => s.trim());
    }
  }

  if (Array.isArray(rawActions)) {
    for (const item of rawActions) {
      if (typeof item === 'string') {
        addAction(normalizeActionId(item));
      } else if (item && typeof item === 'object') {
        const id = normalizeActionId(item.actionType ?? item.id ?? item.type ?? item.action ?? item.key);
        addAction(id, item.label ?? item.title ?? item.text);
      }
    }
  }

  if (data.actionType) {
    addAction(normalizeActionId(data.actionType), data.actionLabel);
  }

  if (extractLinkUrl(data)) {
    addAction('OPEN_LINK', data.linkLabel);
  }

  return collected.slice(0, 3);
};

const buildAndroidActions = (parsed: ParsedAction[]): AndroidAction[] | undefined => {
  if (parsed.length === 0) return undefined;
  return parsed.map((action) => ({
    title: action.title,
    pressAction:
      action.id === 'ACKNOWLEDGE'
        ? { id: action.id }
        : { id: action.id, launchActivity: 'default' },
  }));
};

const ensureIOSCategory = async (parsed: ParsedAction[]): Promise<string | undefined> => {
  if (Platform.OS !== 'ios' || parsed.length === 0) return undefined;
  const categoryId = `worker_${parsed.map((a) => a.id.toLowerCase()).join('_')}`;
  const iosActions: IOSNotificationCategoryAction[] = parsed.map((action) => ({
    id: action.id,
    title: action.title,
    foreground: action.id !== 'ACKNOWLEDGE',
  }));
  try {
    await notifee.setNotificationCategories([{ id: categoryId, actions: iosActions }]);
    return categoryId;
  } catch (err) {
    console.warn('[WorkerPush] Failed to register iOS notification categories:', err);
    return undefined;
  }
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
      name: 'Vardan FuelOps Alerts',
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

  static hasActionButtons(data?: Record<string, any> | null): boolean {
    return parseWorkerActions(data ?? undefined).length > 0;
  }

  private static async clearSystemFcmNotifications(): Promise<void> {
    if (Platform.OS !== 'android') return;
    try {
      await NativeModules.FcmNotificationHelper?.clearSystemFcmNotifications?.();
    } catch {
      // Ignore if native module is unavailable
    }
  }

  /**
   * Displays a local notification using Notifee (foreground & background/killed).
   */
  static async displayForegroundNotification(
    remoteMessage: FirebaseMessagingTypes.RemoteMessage,
    options?: { replaceSystemBanner?: boolean },
  ): Promise<void> {
    const title =
      remoteMessage.notification?.title ||
      (typeof remoteMessage.data?.title === 'string' ? remoteMessage.data.title : 'Vardan FuelOps');
    const body =
      remoteMessage.notification?.body ||
      (typeof remoteMessage.data?.message === 'string'
        ? remoteMessage.data.message
        : typeof remoteMessage.data?.body === 'string'
          ? remoteMessage.data.body
          : '');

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
        largeIcon: 'ic_launcher_round',
        circularLargeIcon: true,
        color: '#F5821F',
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        ...(body ? { style: { type: AndroidStyle.BIGTEXT, text: body } } : {}),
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

    if (options?.replaceSystemBanner && Platform.OS === 'android') {
      await new Promise<void>((resolve) => setTimeout(resolve, 350));
      await this.clearSystemFcmNotifications();
    }
  }

  static async executeAction(notificationId: string, actionId: string): Promise<void> {
    try {
      await apiClient.post(`/notifications/${notificationId}/action`, { actionId });
    } catch (err) {
      console.warn('[WorkerPush] Action report skipped:', err);
    }
  }

  static async handleInteraction(data?: Record<string, any> | null, actionId?: string): Promise<void> {
    const notificationId =
      typeof data?.notificationId === 'string'
        ? data.notificationId
        : typeof data?.id === 'string'
          ? data.id
          : undefined;
    const resolvedAction =
      actionId && actionId !== 'default'
        ? normalizeActionId(actionId) ?? actionId.toUpperCase()
        : normalizeActionId(data?.actionType);

    if (notificationId && resolvedAction && WORKER_SUPPORTED_ACTIONS.has(resolvedAction)) {
      await Promise.allSettled([
        this.executeAction(notificationId, resolvedAction),
        this.markAsRead(notificationId),
      ]);
    }
    if (resolvedAction === 'ACKNOWLEDGE') {
      return;
    }
    const rawLink = extractLinkUrl(data);
    if (resolvedAction === 'OPEN_LINK' && rawLink) {
      const url = /^https?:\/\//i.test(rawLink) ? rawLink : `https://${rawLink}`;
      await Linking.openURL(url).catch((err) => {
        console.warn('[WorkerPush] Failed to open link:', err);
      });
      return;
    }
    navigateFromNotification(data, resolvedAction ?? undefined);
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
        void this.handleInteraction(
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
          void this.handleInteraction(
            initial.notification.data as Record<string, any> | undefined,
            initial.pressAction?.id,
          );
          if (initial.notification.id) {
            void notifee.cancelNotification(initial.notification.id);
          }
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
