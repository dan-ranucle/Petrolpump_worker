/**
 * Notification Context (Worker App)
 * Integrates FCM device token lifecycle, foreground/background/tap handlers,
 * and /api/v1/worker/notifications/* inbox APIs into the existing Worker architecture.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from './AuthContext';
import { NotificationService, AppNotification } from '../services/notifications/notificationService';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  latestNotification: AppNotification | null;
  refreshNotifications: () => Promise<void>;
  dismissLatestNotification: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { isAuthenticated, isPendingApproval, forceLogout } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [latestNotification, setLatestNotification] = useState<AppNotification | null>(null);
  const hasInitialLoadRef = useRef(false);
  const knownNotificationIdsRef = useRef<Set<string>>(new Set());

  const refreshNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const list = await NotificationService.fetchNotifications();

      if (Platform.OS === 'ios') {
        if (hasInitialLoadRef.current) {
          const newlyArrived = list.filter(
            (n) => !n.read && !knownNotificationIdsRef.current.has(n.id),
          );
          for (const item of newlyArrived.slice(0, 3)) {
            await NotificationService.displayLocalNotification(item).catch(() => {});
          }
        }
        list.forEach((n) => knownNotificationIdsRef.current.add(n.id));
        hasInitialLoadRef.current = true;
      }

      setNotifications(list);
    } catch (err) {
      console.warn('[WorkerNotifications] Failed to fetch inbox:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || isPendingApproval) {
      hasInitialLoadRef.current = false;
      knownNotificationIdsRef.current.clear();
      setNotifications([]);
      setLatestNotification(null);
      return;
    }

    void NotificationService.registerDeviceToken();
    void refreshNotifications();

    const stopListeners = NotificationService.startPushListeners(
      (incoming) => {
        setLatestNotification(incoming);
        void refreshNotifications();
      },
      (msg) => {
        void forceLogout(msg);
      },
    );

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshNotifications();
      }
    });

    const intervalId = setInterval(() => {
      void refreshNotifications();
    }, 15000);

    return () => {
      stopListeners();
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, [isAuthenticated, isPendingApproval, refreshNotifications, forceLogout]);

  const dismissLatestNotification = useCallback(() => {
    setLatestNotification(null);
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const ok = await NotificationService.markAsRead(id);
    if (!ok) {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const ok = await NotificationService.markAllAsRead();
    if (!ok) {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        latestNotification,
        refreshNotifications,
        dismissLatestNotification,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = (): NotificationContextType => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
