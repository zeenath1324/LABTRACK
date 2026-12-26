import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'staff' | 'student';
export type AccountStatus = 'active' | 'inactive';
export type RfidStatus = 'active' | 'blocked' | 'unassigned';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'checked_out';
export type AttendanceSource = 'rfid_sim' | 'manual' | 'finalized';
export type MaintenanceStatus = 'operational' | 'maintenance' | 'retired';
export type TransactionStatus =
  | 'pending'
  | 'approved'
  | 'issued'
  | 'partial_return'
  | 'returned'
  | 'rejected'
  | 'overdue';
export type ReturnCondition = 'none' | 'good' | 'minor_wear' | 'damaged';
export type NotificationType =
  | 'rfid_scan'
  | 'attendance'
  | 'equipment_request'
  | 'approval'
  | 'return'
  | 'overdue'
  | 'system';
export type SeverityLevel = 'info' | 'success' | 'warning' | 'error';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  department?: string;
  photoUrl?: string;
  studentRefId?: string;
  staffRefId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentRecord {
  id: string;
  studentCode: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  year: string;
  section: string;
  photoUrl?: string;
  rfidCardId?: string;
  status: AccountStatus;
  linkedUid?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StaffRecord {
  id: string;
  staffCode: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
  photoUrl?: string;
  rfidCardId?: string;
  permissions: string[];
  status: AccountStatus;
  linkedUid?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RfidCardRecord {
  cardId: string;
  uidTag: string;
  ownerType: 'student' | 'staff' | 'unassigned';
  ownerId?: string;
  ownerCode?: string;
  ownerName?: string;
  department?: string;
  linkedUid?: string;
  status: RfidStatus;
  scanCount: number;
  lastScanAt?: Timestamp;
  notes?: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  dateKey: string;
  personType: 'student' | 'staff';
  personId: string;
  personCode?: string;
  personName: string;
  department: string;
  rfidCardId?: string;
  linkedUid?: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: AttendanceStatus;
  source: AttendanceSource;
  notes?: string;
  recordedBy: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EquipmentRecord {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  description?: string;
  location?: string;
  imageUrl?: string;
  totalQty: number;
  availableQty: number;
  borrowedQty: number;
  damagedQty: number;
  maintenanceStatus: MaintenanceStatus;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EquipmentTransaction {
  id: string;
  txCode: string;
  equipmentId: string;
  equipmentName: string;
  equipmentCategory?: string;
  studentId: string;
  studentCode?: string;
  studentName: string;
  department?: string;
  rfidCardId?: string;
  linkedUid?: string;
  quantity: number;
  returnedQty: number;
  damagedOnReturnQty: number;
  expectedReturnDate: string;
  returnCondition?: ReturnCondition;
  status: TransactionStatus;
  notes?: string;
  approvedBy?: string;
  createdBy: string;
  isDemo?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  targetRole: 'admin' | 'staff' | 'student' | 'all';
  targetUid?: string;
  read: boolean;
  isDemo?: boolean;
  createdAt?: Timestamp;
}

export interface ActivityLogRecord {
  id: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  entityType: string;
  entityId?: string;
  summary: string;
  severity: SeverityLevel;
  isDemo?: boolean;
  createdAt?: Timestamp;
}

export interface LabSettings {
  labName: string;
  attendanceCutoffTime: string;
  defaultBorrowDays: number;
  maxBorrowQty: number;
  demoSeeded: boolean;
  updatedBy?: string;
  updatedAt?: Timestamp;
}

export type AppRoute =
  | 'dashboard'
  | 'students'
  | 'staff'
  | 'rfid-cards'
  | 'scanner'
  | 'attendance'
  | 'equipment'
  | 'transactions'
  | 'returns'
  | 'reports'
  | 'notifications'
  | 'settings'
  | 'my-portal';
