/**
 * Worker Authentication and Profile Types
 */

export type AccountStatus = 'active' | 'pending_approval' | 'suspended' | 'rejected' | 'inactive';

export interface WorkerUser {
  id: string;
  workerId: string; // Employee ID e.g. "Nayra001"
  customId?: string;
  displayId?: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  petrolPumpId: string;
  petrolPumpName: string;
  branchName: string;
  role: 'Worker' | 'Senior Attendant' | 'Shift Lead';
  profilePhotoUrl?: string;
  joiningDate: string;
  shift?:
    | string
    | {
        id?: string;
        name?: string;
        shiftName?: string;
        type?: string;
        title?: string;
        time?: string;
        timing?: string;
        shiftTime?: string;
        shiftTiming?: string;
        hours?: string;
        startTime?: string;
        endTime?: string;
        start_time?: string;
        end_time?: string;
        start?: string;
        end?: string;
      }
    | null;
  shiftName?: string | null;
  shiftType?: string | null;
  shiftTime?: string | null;
  shiftTiming?: string | null;
  shiftHours?: string | null;
  shiftStartTime?: string | null;
  shiftEndTime?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  accountStatus: AccountStatus;
  status?: string;
  user?: { status?: string };
  createdAt: string;
  updatedAt: string;
}

export interface LoginCredentials {
  identifier: string; // Email or mobile
  password: string;
  otp?: string;
}

export interface RegisterPayload {
  fullName: string;
  mobileNumber: string;
  email: string;
  password: string;
  confirmPassword?: string;
  workerId: string; // Employee ID
  petrolPumpId: string;
  petrolPumpName: string;
  branchName: string;
}

export interface ForgotPasswordPayload {
  identifier: string; // Email or mobile
}

export interface ResetPasswordPayload {
  identifier: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  mobileNumber?: string;
  email?: string;
  profilePhotoUrl?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  user: WorkerUser;
  expiresIn?: number;
}
