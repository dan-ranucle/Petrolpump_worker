/**
 * Persistent Authentication Context
 * Manages active session, worker user object, approval status, and token lifecycle.
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { AppState, Modal, View, Text, StyleSheet } from 'react-native';
import { TokenStorage } from '../services/auth/tokenStorage';
import { AuthService } from '../services/auth/authService';
import { apiClient, setUnauthorizedHandler } from '../services/api/apiClient';
import { NotificationService } from '../services/notifications/notificationService';
import { Button } from '../components/common/Button';
import { Icon } from '../components/common/Icon';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { spacing, borderRadius, shadows } from '../theme/spacing';
import {
  WorkerUser,
  LoginCredentials,
  RegisterPayload,
  UpdateProfilePayload,
  ChangePasswordPayload,
} from '../types/auth';

const getInactiveModalTitle = (message?: string | null): string => {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('suspend')) return 'Account Suspended';
  if (lower.includes('pending')) return 'Account Pending Approval';
  return 'Account Inactive';
};

const getInactiveAccountMessage = (u?: any): string | null => {
  if (!u) return null;
  const rawStatus = String(u?.user?.status || u?.status || '').toUpperCase();
  if (rawStatus) {
    if (rawStatus === 'ACTIVE') return null;
    if (rawStatus === 'SUSPENDED') {
      return 'Your account has been suspended. Please contact the administrator.';
    }
    if (rawStatus === 'PENDING') {
      return 'Your account is pending approval. Please contact the administrator.';
    }
    return 'Your account is inactive. Please contact the administrator.';
  }

  const accountStatus = String(u?.accountStatus || '').toLowerCase();
  if (accountStatus === 'suspended') {
    return 'Your account has been suspended. Please contact the administrator.';
  }
  if (accountStatus === 'inactive' || accountStatus === 'rejected') {
    return 'Your account is inactive. Please contact the administrator.';
  }
  return null;
};

interface AuthContextType {
  user: WorkerUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPendingApproval: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  login: (credentials: LoginCredentials) => Promise<WorkerUser>;
  register: (payload: RegisterPayload) => Promise<WorkerUser>;
  logout: () => Promise<void>;
  forceLogout: (notice?: string) => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<WorkerUser>;
  refreshProfile: () => Promise<WorkerUser | null>;
  changePassword: (payload: ChangePasswordPayload) => Promise<{ message: string }>;
  setUserDirectly: (user: WorkerUser | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<WorkerUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [inactiveModalMessage, setInactiveModalMessage] = useState<string | null>(null);
  const forcedLogoutHandledRef = useRef<boolean>(false);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const forceLogout = useCallback(async (notice?: string): Promise<void> => {
    if (forcedLogoutHandledRef.current) return;
    forcedLogoutHandledRef.current = true;
    const message =
      notice || 'Your account is inactive. Please contact the administrator.';
    await TokenStorage.clearSession();
    // Show popup first; logout (switching to Login screen) happens when user clicks OK
    setInactiveModalMessage(message);
  }, []);

  const handleConfirmInactiveLogout = useCallback(async () => {
    const message =
      inactiveModalMessage ||
      'Your account is inactive. Please contact the administrator.';
    setInactiveModalMessage(null);
    await TokenStorage.clearSession();
    setToken(null);
    setUser(null);
    setAuthNotice(message);
  }, [inactiveModalMessage]);

  // Wire global unauthorized / ACCOUNT_INACTIVE handler from API client
  useEffect(() => {
    setUnauthorizedHandler((message) => {
      void forceLogout(message);
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [forceLogout]);

  // Restore persistent session on app start and verify account is still active
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const savedToken = await TokenStorage.getToken();
        const savedUser = await TokenStorage.getUser();

        if (!savedToken || !savedUser) {
          return;
        }

        const localInactiveMsg = getInactiveAccountMessage(savedUser);
        if (localInactiveMsg) {
          await forceLogout(localInactiveMsg);
          return;
        }

        const res = await apiClient.get<any>(`/profile?t=${Date.now()}`);
        if (res.success && res.data) {
          const raw = res.data;
          const freshUser: WorkerUser = raw.workerProfile
            ? { ...raw, ...raw.workerProfile }
            : raw;
          const serverInactiveMsg = getInactiveAccountMessage(freshUser);
          if (serverInactiveMsg) {
            await forceLogout(serverInactiveMsg);
            return;
          }
          await TokenStorage.setUser(freshUser);
          forcedLogoutHandledRef.current = false;
          setToken(savedToken);
          setUser(freshUser);
          return;
        }

        // If 401 or ACCOUNT_INACTIVE, apiClient already triggered forceLogout
        if (
          res.statusCode === 401 ||
          (res.statusCode === 403 && res.error?.code === 'ACCOUNT_INACTIVE')
        ) {
          return;
        }

        // Keep cached session if server is temporarily unreachable (offline)
        forcedLogoutHandledRef.current = false;
        setToken(savedToken);
        setUser(savedUser);
      } catch (err) {
        console.warn('Failed to restore session:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, [forceLogout]);

  const login = async (credentials: LoginCredentials): Promise<WorkerUser> => {
    setIsLoading(true);
    try {
      const result = await AuthService.login(credentials);
      const activeToken = await TokenStorage.getToken();
      if (!activeToken) {
        throw new Error('Your account is inactive. Please contact the administrator.');
      }
      const inactiveMsg = getInactiveAccountMessage(result.user);
      if (inactiveMsg) {
        await TokenStorage.clearSession();
        throw new Error(inactiveMsg);
      }
      forcedLogoutHandledRef.current = false;
      setAuthNotice(null);
      setToken(result.token);
      setUser(result.user);
      return result.user;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (payload: RegisterPayload): Promise<WorkerUser> => {
    setIsLoading(true);
    try {
      const result = await AuthService.register(payload);
      forcedLogoutHandledRef.current = false;
      setAuthNotice(null);
      setToken(result.token);
      setUser(result.user);
      return result.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    setIsLoading(true);
    try {
      // Unregister FCM token while auth token is still valid, then clear session
      await NotificationService.unregisterDeviceToken();
      await AuthService.logout();
      forcedLogoutHandledRef.current = false;
      setAuthNotice(null);
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (payload: UpdateProfilePayload): Promise<WorkerUser> => {
    const updated = await AuthService.updateProfile(payload);
    setUser(updated);
    return updated;
  };

  const refreshProfile = useCallback(async (): Promise<WorkerUser | null> => {
    try {
      const fresh = await AuthService.getProfile();
      const inactiveMsg = getInactiveAccountMessage(fresh);
      if (inactiveMsg) {
        await forceLogout(inactiveMsg);
        return null;
      }
      setUser(fresh);
      return fresh;
    } catch {
      return user;
    }
  }, [forceLogout, user]);

  // Periodically check active worker status & re-check whenever app returns to foreground
  const isAuthenticated = !!token && !!user;
  useEffect(() => {
    if (!isAuthenticated || inactiveModalMessage) return;

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshProfile();
      }
    });

    const intervalId = setInterval(() => {
      void refreshProfile();
    }, 30000);

    return () => {
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, [isAuthenticated, inactiveModalMessage, refreshProfile]);

  const changePassword = async (payload: ChangePasswordPayload) => {
    return AuthService.changePassword(payload);
  };

  const setUserDirectly = (newUser: WorkerUser | null) => {
    setUser(newUser);
    if (newUser) {
      TokenStorage.setUser(newUser);
    }
  };

  const isPendingApproval = user?.accountStatus === 'pending_approval';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated,
        isPendingApproval,
        authNotice,
        clearAuthNotice,
        login,
        register,
        logout,
        forceLogout,
        updateProfile,
        refreshProfile,
        changePassword,
        setUserDirectly,
      }}
    >
      {children}

      {/* Non-dismissible popup shown before auto-logout when account is inactive/suspended */}
      <Modal
        transparent
        visible={!!inactiveModalMessage}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalIconCircle}>
              <Icon name="alert-circle" size={32} color={colors.danger} />
            </View>
            <Text style={[typography.h3, styles.modalTitle]}>
              {getInactiveModalTitle(inactiveModalMessage)}
            </Text>
            <Text style={[typography.bodyMedium, styles.modalMessage]}>
              {inactiveModalMessage}
            </Text>
            <Button
              title="OK"
              onPress={handleConfirmInactiveLogout}
              variant="danger"
              size="md"
              style={styles.modalButton}
            />
          </View>
        </View>
      </Modal>
    </AuthContext.Provider>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    ...shadows.lg,
  },
  modalIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.dangerLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  modalMessage: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  modalButton: {
    width: '100%',
  },
});

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
