import { createNavigationContainerRef } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

let pendingNav: { data?: Record<string, any> | null; actionId?: string } | null = null;

export const navigateFromNotification = (
  data?: Record<string, any> | null,
  actionId?: string,
) => {
  if (!navigationRef.isReady()) {
    pendingNav = { data: data ?? {}, actionId };
    return;
  }

  pendingNav = null;
  const resolvedAction = (actionId && actionId !== 'default' ? actionId : data?.actionType || '')
    .toString()
    .toUpperCase();
  const notificationId = typeof data?.notificationId === 'string' ? data.notificationId : undefined;
  const type = data?.type;

  if (resolvedAction !== 'VIEW_DETAILS' && (type === 'ACCOUNT_APPROVED' || type === 'PROFILE_UPDATED')) {
    navigationRef.navigate('Profile');
    return;
  }

  navigationRef.navigate(
    'Notifications',
    notificationId ? { selectedNotificationId: notificationId } : undefined,
  );
};

export const flushPendingNotificationNavigation = () => {
  if (pendingNav && navigationRef.isReady()) {
    const { data, actionId } = pendingNav;
    pendingNav = null;
    navigateFromNotification(data, actionId);
  }
};
