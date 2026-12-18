/**
 * Navigation Parameter Lists
 */
import { NavigatorScreenParams } from '@react-navigation/native';
import { CustomerProfile } from './customer';
import { Transaction, FuelType, PaymentMode } from './transaction';

export type AuthStackParamList = {
  Splash: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: { prefillIdentifier?: string } | undefined;
  ResetPassword: { identifier: string };
  PendingApproval: { workerName?: string; workerId?: string };
};

export type MainTabParamList = {
  HomeTab: undefined;
  ScannerTab: undefined;
  HistoryTab: undefined;
};

export type RootStackParamList = {
  // Auth
  Auth: undefined;
  PendingApproval: { workerName?: string; workerId?: string };
  
  // Main
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  
  // Scanner & Redemption Flow
  QRScanner: undefined;
  CustomerDetails: {
    customer: CustomerProfile;
    qrSessionId: string;
    discountPercentage: number;
  };
  FuelAmount: {
    customer: CustomerProfile;
    qrSessionId: string;
    discountPercentage: number;
  };
  TransactionConfirmation: {
    customer: CustomerProfile;
    qrSessionId: string;
    discountPercentage: number;
    fuelAmount: number;
    discountAmount: number;
    finalAmount: number;
    fuelType?: FuelType;
    paymentMode?: PaymentMode;
  };
  TransactionSuccess: {
    transaction: Transaction;
  };
  RedemptionConfirmation: {
    customer: CustomerProfile;
    qrSessionId: string;
    discountPercentage: number;
    fuelAmount: number;
    discountAmount: number;
    finalAmount: number;
    fuelType?: FuelType;
    paymentMode?: PaymentMode;
  };
  RedemptionSuccess: {
    transaction: Transaction;
  };

  // Transaction History Flow
  TransactionDetails: {
    transaction: Transaction;
  };

  // Profile Flow
  Profile: undefined;
  EditProfile: undefined;
  ChangePassword: undefined;

  // Notifications
  Notifications: { selectedNotificationId?: string } | undefined;
};
