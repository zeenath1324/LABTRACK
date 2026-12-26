import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  ActivityLogRecord,
  AppUser,
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  EquipmentRecord,
  EquipmentTransaction,
  LabSettings,
  MaintenanceStatus,
  NotificationRecord,
  NotificationType,
  ReturnCondition,
  RfidCardRecord,
  RfidStatus,
  SeverityLevel,
  StaffRecord,
  StudentRecord,
  UserRole,
} from '../types/models';
import {
  addDaysDateKey,
  clampStr,
  GENERATED_IMAGES,
  generateDocId,
  getCurrentTimeHHMM,
  getTodayDateKey,
  sanitizeId,
} from '../utils/helpers';
import { db, handleFirestoreError, OperationType, storage } from './firebase';

// ==========================================
// Helpers: Activity Logs & Notifications
// ==========================================
export async function writeActivityLog(params: {
  action: string;
  actor: AppUser;
  entityType: string;
  entityId?: string;
  summary: string;
  severity?: SeverityLevel;
}): Promise<void> {
  if (params.actor.role === 'student') return;
  const id = generateDocId('log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      action: clampStr(params.action, 80),
      actorUid: params.actor.uid,
      actorName: clampStr(params.actor.displayName || params.actor.email, 120),
      actorRole: params.actor.role,
      entityType: clampStr(params.entityType, 60),
      entityId: clampStr(params.entityId || '', 128),
      summary: clampStr(params.summary, 300),
      severity: params.severity || 'info',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

export async function createNotification(params: {
  type: NotificationType;
  title: string;
  message: string;
  targetRole: 'admin' | 'staff' | 'student' | 'all';
  targetUid?: string;
}): Promise<void> {
  const id = generateDocId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      type: params.type,
      title: clampStr(params.title, 120),
      message: clampStr(params.message, 400),
      targetRole: params.targetRole,
      targetUid: clampStr(params.targetUid || '', 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification write skipped:', err);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(items: NotificationRecord[]): Promise<void> {
  const unread = items.filter((n) => !n.read).slice(0, 50);
  if (!unread.length) return;
  const batch = writeBatch(db);
  for (const n of unread) {
    batch.update(doc(db, 'notifications', n.id), { read: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// ==========================================
// Storage Upload Helper
// ==========================================
export async function uploadLabImage(
  file: File,
  folder: 'profiles/students' | 'profiles/staff' | 'equipment',
  entityId: string
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only JPEG, PNG, WebP, or GIF images are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be under 5 MB.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `${folder}/${sanitizeId(entityId)}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

// ==========================================
// Settings
// ==========================================
export async function getLabSettings(): Promise<LabSettings> {
  const refDoc = doc(db, 'settings', 'global');
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) return snap.data() as LabSettings;
    return {
      labName: 'Main Robotics & Electronics Lab',
      attendanceCutoffTime: '09:15',
      defaultBorrowDays: 7,
      maxBorrowQty: 5,
      demoSeeded: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/global');
  }
}

export async function saveLabSettings(
  data: Omit<LabSettings, 'updatedAt' | 'updatedBy'>,
  actor: AppUser
): Promise<void> {
  const refDoc = doc(db, 'settings', 'global');
  try {
    await setDoc(refDoc, {
      labName: clampStr(data.labName, 120),
      attendanceCutoffTime: clampStr(data.attendanceCutoffTime, 16),
      defaultBorrowDays: Math.min(90, Math.max(1, Math.round(data.defaultBorrowDays))),
      maxBorrowQty: Math.min(50, Math.max(1, Math.round(data.maxBorrowQty))),
      demoSeeded: Boolean(data.demoSeeded),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      action: 'SETTINGS_UPDATED',
      actor,
      entityType: 'settings',
      entityId: 'global',
      summary: `Updated lab configuration (${data.labName})`,
      severity: 'info',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/global');
  }
}

// ==========================================
// Users (Role Management)
// ==========================================
export async function fetchUsers(): Promise<AppUser[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppUser);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleAndStatus(
  targetUid: string,
  role: UserRole,
  status: 'active' | 'inactive',
  actor: AppUser
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      status,
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      action: 'USER_ROLE_UPDATED',
      actor,
      entityType: 'user',
      entityId: targetUid,
      summary: `Set user role to ${role} (${status})`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// ==========================================
// Students CRUD
// ==========================================
export async function fetchStudents(): Promise<StudentRecord[]> {
  try {
    const q = query(collection(db, 'students'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StudentRecord)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students');
  }
}

export async function saveStudent(
  payload: Omit<StudentRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId: string | null,
  actor: AppUser
): Promise<string> {
  const id = existingId || generateDocId('stu');
  const studentCode = sanitizeId(payload.studentCode);
  const path = `students/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'students', id), {
        studentCode,
        name: clampStr(payload.name, 120),
        email: clampStr(payload.email.toLowerCase(), 160),
        phone: clampStr(payload.phone || '', 40),
        department: clampStr(payload.department, 100),
        year: clampStr(payload.year, 20),
        section: clampStr(payload.section, 20),
        photoUrl: clampStr(payload.photoUrl || '', 500),
        rfidCardId: payload.rfidCardId ? sanitizeId(payload.rfidCardId) : '',
        status: payload.status,
        linkedUid: clampStr(payload.linkedUid || '', 128),
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'STUDENT_UPDATED',
        actor,
        entityType: 'student',
        entityId: id,
        summary: `Updated student profile for ${payload.name} (${studentCode})`,
      });
    } else {
      await setDoc(doc(db, 'students', id), {
        id,
        studentCode,
        name: clampStr(payload.name, 120),
        email: clampStr(payload.email.toLowerCase(), 160),
        phone: clampStr(payload.phone || '', 40),
        department: clampStr(payload.department, 100),
        year: clampStr(payload.year, 20),
        section: clampStr(payload.section, 20),
        photoUrl: clampStr(payload.photoUrl || '', 500),
        rfidCardId: payload.rfidCardId ? sanitizeId(payload.rfidCardId) : '',
        status: payload.status,
        linkedUid: clampStr(payload.linkedUid || '', 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'STUDENT_CREATED',
        actor,
        entityType: 'student',
        entityId: id,
        summary: `Added student ${payload.name} (${studentCode})`,
        severity: 'success',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleStudentStatus(
  student: StudentRecord,
  actor: AppUser
): Promise<void> {
  const nextStatus = student.status === 'active' ? 'inactive' : 'active';
  try {
    await updateDoc(doc(db, 'students', student.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      action: 'STUDENT_STATUS',
      actor,
      entityType: 'student',
      entityId: student.id,
      summary: `Set ${student.name} to ${nextStatus}`,
      severity: nextStatus === 'inactive' ? 'warning' : 'success',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${student.id}`);
  }
}

export async function deleteStudentRecord(student: StudentRecord, actor: AppUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'students', student.id));
    await writeActivityLog({
      action: 'STUDENT_DELETED',
      actor,
      entityType: 'student',
      entityId: student.id,
      summary: `Removed student ${student.name} (${student.studentCode})`,
      severity: 'error',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${student.id}`);
  }
}

// ==========================================
// Staff CRUD
// ==========================================
export async function fetchStaff(): Promise<StaffRecord[]> {
  try {
    const q = query(collection(db, 'staff'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StaffRecord)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
  }
}

export async function saveStaff(
  payload: Omit<StaffRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId: string | null,
  actor: AppUser
): Promise<string> {
  const id = existingId || generateDocId('stf');
  const staffCode = sanitizeId(payload.staffCode);
  const path = `staff/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'staff', id), {
        staffCode,
        name: clampStr(payload.name, 120),
        email: clampStr(payload.email.toLowerCase(), 160),
        phone: clampStr(payload.phone || '', 40),
        department: clampStr(payload.department, 100),
        designation: clampStr(payload.designation, 80),
        photoUrl: clampStr(payload.photoUrl || '', 500),
        rfidCardId: payload.rfidCardId ? sanitizeId(payload.rfidCardId) : '',
        permissions: payload.permissions.slice(0, 12),
        status: payload.status,
        linkedUid: clampStr(payload.linkedUid || '', 128),
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'STAFF_UPDATED',
        actor,
        entityType: 'staff',
        entityId: id,
        summary: `Updated staff profile for ${payload.name} (${staffCode})`,
      });
    } else {
      await setDoc(doc(db, 'staff', id), {
        id,
        staffCode,
        name: clampStr(payload.name, 120),
        email: clampStr(payload.email.toLowerCase(), 160),
        phone: clampStr(payload.phone || '', 40),
        department: clampStr(payload.department, 100),
        designation: clampStr(payload.designation, 80),
        photoUrl: clampStr(payload.photoUrl || '', 500),
        rfidCardId: payload.rfidCardId ? sanitizeId(payload.rfidCardId) : '',
        permissions: payload.permissions.slice(0, 12),
        status: payload.status,
        linkedUid: clampStr(payload.linkedUid || '', 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'STAFF_CREATED',
        actor,
        entityType: 'staff',
        entityId: id,
        summary: `Added staff member ${payload.name} (${staffCode})`,
        severity: 'success',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleStaffStatus(staff: StaffRecord, actor: AppUser): Promise<void> {
  const nextStatus = staff.status === 'active' ? 'inactive' : 'active';
  try {
    await updateDoc(doc(db, 'staff', staff.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await writeActivityLog({
      action: 'STAFF_STATUS',
      actor,
      entityType: 'staff',
      entityId: staff.id,
      summary: `Set staff ${staff.name} to ${nextStatus}`,
      severity: nextStatus === 'inactive' ? 'warning' : 'success',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff/${staff.id}`);
  }
}

// ==========================================
// RFID Card Management
// ==========================================
export async function fetchRfidCards(): Promise<RfidCardRecord[]> {
  try {
    const q = query(collection(db, 'rfidCards'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RfidCardRecord)
      .sort((a, b) => a.uidTag.localeCompare(b.uidTag));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rfidCards');
  }
}

export async function assignRfidCard(params: {
  rawTag: string;
  ownerType: 'student' | 'staff';
  ownerId: string;
  ownerCode: string;
  ownerName: string;
  department: string;
  linkedUid?: string;
  notes?: string;
  actor: AppUser;
}): Promise<void> {
  const tag = sanitizeId(params.rawTag);
  if (tag.length < 3) {
    throw new Error('RFID Card ID must be at least 3 valid characters (A-Z, 0-9, -, _).');
  }

  try {
    await runTransaction(db, async (tx) => {
      const cardRef = doc(db, 'rfidCards', tag);
      const cardSnap = await tx.get(cardRef);

      if (cardSnap.exists()) {
        const existing = cardSnap.data() as RfidCardRecord;
        if (
          existing.status === 'active' &&
          existing.ownerId &&
          existing.ownerId !== params.ownerId
        ) {
          throw new Error(
            `Card ${tag} is already actively assigned to ${existing.ownerName || existing.ownerId}. Unassign it first.`
          );
        }
      }

      const ownerCollection = params.ownerType === 'student' ? 'students' : 'staff';
      const ownerRef = doc(db, ownerCollection, params.ownerId);
      const ownerSnap = await tx.get(ownerRef);
      if (!ownerSnap.exists()) {
        throw new Error('Selected person record no longer exists.');
      }

      const ownerData = ownerSnap.data() as StudentRecord | StaffRecord;
      const previousTag = ownerData.rfidCardId;

      if (previousTag && previousTag !== tag) {
        const prevCardRef = doc(db, 'rfidCards', previousTag);
        const prevSnap = await tx.get(prevCardRef);
        if (prevSnap.exists()) {
          tx.update(prevCardRef, {
            ownerType: 'unassigned',
            ownerId: '',
            ownerCode: '',
            ownerName: '',
            department: '',
            linkedUid: '',
            status: 'unassigned',
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (cardSnap.exists()) {
        tx.update(cardRef, {
          ownerType: params.ownerType,
          ownerId: params.ownerId,
          ownerCode: clampStr(params.ownerCode, 40),
          ownerName: clampStr(params.ownerName, 120),
          department: clampStr(params.department, 100),
          linkedUid: clampStr(params.linkedUid || '', 128),
          status: 'active',
          notes: clampStr(params.notes || '', 300),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(cardRef, {
          cardId: tag,
          uidTag: tag,
          ownerType: params.ownerType,
          ownerId: params.ownerId,
          ownerCode: clampStr(params.ownerCode, 40),
          ownerName: clampStr(params.ownerName, 120),
          department: clampStr(params.department, 100),
          linkedUid: clampStr(params.linkedUid || '', 128),
          status: 'active',
          scanCount: 0,
          notes: clampStr(params.notes || '', 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(ownerRef, {
        rfidCardId: tag,
        updatedAt: serverTimestamp(),
      });
    });

    await writeActivityLog({
      action: 'RFID_ASSIGNED',
      actor: params.actor,
      entityType: 'rfidCard',
      entityId: tag,
      summary: `Assigned RFID ${tag} to ${params.ownerName} (${params.ownerType})`,
      severity: 'success',
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already actively assigned') || err.message.includes('longer exists'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `rfidCards/${tag}`);
  }
}

export async function updateRfidStatus(
  card: RfidCardRecord,
  status: RfidStatus,
  actor: AppUser
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rfidCards', card.cardId), {
      status,
      ...(status === 'unassigned'
        ? { ownerType: 'unassigned', ownerId: '', ownerCode: '', ownerName: '', department: '', linkedUid: '' }
        : {}),
      updatedAt: serverTimestamp(),
    });

    if (status === 'unassigned' && card.ownerId && card.ownerType !== 'unassigned') {
      const colName = card.ownerType === 'student' ? 'students' : 'staff';
      await updateDoc(doc(db, colName, card.ownerId), {
        rfidCardId: '',
        updatedAt: serverTimestamp(),
      });
    }

    await writeActivityLog({
      action: `RFID_${status.toUpperCase()}`,
      actor,
      entityType: 'rfidCard',
      entityId: card.cardId,
      summary: `Changed RFID card ${card.uidTag} status to ${status}`,
      severity: status === 'blocked' ? 'warning' : 'info',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rfidCards/${card.cardId}`);
  }
}

// ==========================================
// Simulated RFID Scanner & Attendance
// ==========================================
export interface RfidScanResult {
  ok: boolean;
  code: 'CHECK_IN' | 'CHECK_OUT' | 'INVALID' | 'BLOCKED' | 'INACTIVE' | 'UNASSIGNED' | 'DUPLICATE';
  title: string;
  message: string;
  card?: RfidCardRecord;
  person?: StudentRecord | StaffRecord;
  attendanceStatus?: AttendanceStatus;
  timestamp: string;
}

export async function processSimulatedRfidScan(
  rawTag: string,
  actor: AppUser,
  cutoffTime = '09:15'
): Promise<RfidScanResult> {
  const tag = sanitizeId(rawTag);
  const dateKey = getTodayDateKey();
  const timeStr = getCurrentTimeHHMM();

  if (tag.length < 3) {
    return {
      ok: false,
      code: 'INVALID',
      title: 'Invalid Card Format',
      message: 'Please enter a valid RFID card ID (at least 3 alphanumeric characters).',
      timestamp: timeStr,
    };
  }

  try {
    const cardSnap = await getDoc(doc(db, 'rfidCards', tag));
    if (!cardSnap.exists()) {
      await writeActivityLog({
        action: 'RFID_SCAN_REJECTED',
        actor,
        entityType: 'rfidCard',
        entityId: tag,
        summary: `Rejected unregistered RFID tag ${tag}`,
        severity: 'error',
      });
      return {
        ok: false,
        code: 'INVALID',
        title: 'Card Not Registered',
        message: `No active or stored record found for RFID tag ${tag}.`,
        timestamp: timeStr,
      };
    }

    const card = cardSnap.data() as RfidCardRecord;
    if (card.status === 'blocked') {
      await createNotification({
        type: 'rfid_scan',
        title: 'Blocked Card Scan Attempt',
        message: `Blocked card ${tag} (${card.ownerName || 'Unassigned'}) was scanned.`,
        targetRole: 'staff',
      });
      return {
        ok: false,
        code: 'BLOCKED',
        title: 'Card Blocked',
        message: `RFID badge ${tag} is currently blocked by administration.`,
        card,
        timestamp: timeStr,
      };
    }

    if (card.ownerType === 'unassigned' || !card.ownerId) {
      return {
        ok: false,
        code: 'UNASSIGNED',
        title: 'Card Unassigned',
        message: `RFID badge ${tag} is registered but not linked to a student or staff member.`,
        card,
        timestamp: timeStr,
      };
    }

    const ownerCol = card.ownerType === 'student' ? 'students' : 'staff';
    const ownerSnap = await getDoc(doc(db, ownerCol, card.ownerId));
    if (!ownerSnap.exists()) {
      return {
        ok: false,
        code: 'INVALID',
        title: 'Owner Record Missing',
        message: `Card ${tag} references a missing ${card.ownerType} profile.`,
        card,
        timestamp: timeStr,
      };
    }

    const person = ownerSnap.data() as StudentRecord | StaffRecord;
    if (person.status !== 'active') {
      return {
        ok: false,
        code: 'INACTIVE',
        title: 'Account Inactive',
        message: `${person.name}'s account is deactivated and cannot log attendance.`,
        card,
        person,
        timestamp: timeStr,
      };
    }

    const attId = `${card.ownerType}_${card.ownerId}_${dateKey}`;
    const attRef = doc(db, 'attendance', attId);
    const cardRef = doc(db, 'rfidCards', tag);

    const txResult = await runTransaction(db, async (tx) => {
      const attSnap = await tx.get(attRef);
      if (!attSnap.exists()) {
        const status: AttendanceStatus = timeStr > cutoffTime ? 'late' : 'present';
        tx.set(attRef, {
          id: attId,
          dateKey,
          personType: card.ownerType,
          personId: card.ownerId!,
          personCode: card.ownerCode || '',
          personName: person.name,
          department: person.department,
          rfidCardId: tag,
          linkedUid: person.linkedUid || '',
          checkInTime: timeStr,
          checkOutTime: '',
          status,
          source: 'rfid_sim',
          notes: '',
          recordedBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(cardRef, {
          scanCount: increment(1),
          lastScanAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { kind: 'CHECK_IN' as const, status };
      }

      const existing = attSnap.data() as AttendanceRecord;
      if (existing.checkOutTime || existing.status === 'checked_out') {
        return { kind: 'DUPLICATE' as const, status: existing.status };
      }

      tx.update(attRef, {
        checkOutTime: timeStr,
        status: 'checked_out',
        recordedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
      tx.update(cardRef, {
        scanCount: increment(1),
        lastScanAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { kind: 'CHECK_OUT' as const, status: 'checked_out' as AttendanceStatus };
    });

    if (txResult.kind === 'DUPLICATE') {
      return {
        ok: false,
        code: 'DUPLICATE',
        title: 'Duplicate Scan Blocked',
        message: `${person.name} has already checked in and checked out today (${dateKey}).`,
        card,
        person,
        attendanceStatus: txResult.status,
        timestamp: timeStr,
      };
    }

    const isCheckIn = txResult.kind === 'CHECK_IN';
    await writeActivityLog({
      action: isCheckIn ? 'RFID_CHECK_IN' : 'RFID_CHECK_OUT',
      actor,
      entityType: 'attendance',
      entityId: attId,
      summary: `${person.name} (${card.uidTag}) ${isCheckIn ? `checked in (${txResult.status})` : 'checked out'} at ${timeStr}`,
      severity: txResult.status === 'late' ? 'warning' : 'success',
    });

    await createNotification({
      type: 'attendance',
      title: isCheckIn ? 'Check-In Recorded' : 'Check-Out Recorded',
      message: `${person.name} scanned ${tag} at ${timeStr} (${txResult.status.replace('_', ' ')}).`,
      targetRole: 'staff',
      targetUid: person.linkedUid || '',
    });

    return {
      ok: true,
      code: txResult.kind,
      title: isCheckIn
        ? txResult.status === 'late'
          ? 'Checked In (Late Arrival)'
          : 'Check-In Confirmed'
        : 'Check-Out Confirmed',
      message: isCheckIn
        ? `${person.name} logged into ${person.department} at ${timeStr}.`
        : `${person.name} completed lab session at ${timeStr}.`,
      card: { ...card, scanCount: (card.scanCount || 0) + 1 },
      person,
      attendanceStatus: txResult.status,
      timestamp: timeStr,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rfidCards/${tag}`);
  }
}

// ==========================================
// Attendance Management
// ==========================================
export async function fetchAttendance(scopedUid?: string): Promise<AttendanceRecord[]> {
  try {
    const col = collection(db, 'attendance');
    const q = scopedUid
      ? query(col, where('linkedUid', '==', scopedUid), limit(150))
      : query(col, limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || (b.checkInTime || '').localeCompare(a.checkInTime || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'attendance');
  }
}

export async function recordManualAttendance(params: {
  personType: 'student' | 'staff';
  person: StudentRecord | StaffRecord;
  dateKey: string;
  status: AttendanceStatus;
  checkInTime: string;
  checkOutTime?: string;
  source?: AttendanceSource;
  notes?: string;
  actor: AppUser;
}): Promise<void> {
  const id = `${params.personType}_${params.person.id}_${params.dateKey}`;
  const path = `attendance/${id}`;
  const code =
    'studentCode' in params.person ? params.person.studentCode : params.person.staffCode;
  try {
    const existingSnap = await getDoc(doc(db, 'attendance', id));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'attendance', id), {
        checkOutTime: clampStr(params.checkOutTime || '', 32),
        status: params.status,
        source: params.source || 'manual',
        notes: clampStr(params.notes || '', 300),
        recordedBy: params.actor.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'attendance', id), {
        id,
        dateKey: params.dateKey,
        personType: params.personType,
        personId: params.person.id,
        personCode: code,
        personName: params.person.name,
        department: params.person.department,
        rfidCardId: params.person.rfidCardId || '',
        linkedUid: params.person.linkedUid || '',
        checkInTime: clampStr(params.checkInTime, 32),
        checkOutTime: clampStr(params.checkOutTime || '', 32),
        status: params.status,
        source: params.source || 'manual',
        notes: clampStr(params.notes || '', 300),
        recordedBy: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeActivityLog({
      action: 'ATTENDANCE_RECORDED',
      actor: params.actor,
      entityType: 'attendance',
      entityId: id,
      summary: `Marked ${params.person.name} as ${params.status} for ${params.dateKey}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function finalizeDailyAbsences(
  dateKey: string,
  students: StudentRecord[],
  existingRecords: AttendanceRecord[],
  actor: AppUser
): Promise<number> {
  const presentSet = new Set(
    existingRecords.filter((r) => r.dateKey === dateKey && r.personType === 'student').map((r) => r.personId)
  );
  const missing = students.filter((s) => s.status === 'active' && !presentSet.has(s.id));
  if (!missing.length) return 0;

  const batch = writeBatch(db);
  for (const stu of missing.slice(0, 100)) {
    const id = `student_${stu.id}_${dateKey}`;
    batch.set(doc(db, 'attendance', id), {
      id,
      dateKey,
      personType: 'student',
      personId: stu.id,
      personCode: stu.studentCode,
      personName: stu.name,
      department: stu.department,
      rfidCardId: stu.rfidCardId || '',
      linkedUid: stu.linkedUid || '',
      checkInTime: '',
      checkOutTime: '',
      status: 'absent',
      source: 'finalized',
      notes: 'Finalized after attendance window',
      recordedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    await writeActivityLog({
      action: 'ATTENDANCE_FINALIZED',
      actor,
      entityType: 'attendance',
      entityId: dateKey,
      summary: `Finalized ${missing.length} absent student record(s) for ${dateKey}`,
      severity: 'warning',
    });
    return missing.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'attendance');
  }
}

// ==========================================
// Equipment Inventory
// ==========================================
export async function fetchEquipment(): Promise<EquipmentRecord[]> {
  try {
    const q = query(
      collection(db, 'equipment'),
      where('maintenanceStatus', 'in', ['operational', 'maintenance', 'retired']),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as EquipmentRecord)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'equipment');
  }
}

export async function saveEquipment(
  payload: {
    assetCode: string;
    name: string;
    category: string;
    description: string;
    location: string;
    imageUrl: string;
    totalQty: number;
    availableQty: number;
    borrowedQty: number;
    damagedQty: number;
    maintenanceStatus: MaintenanceStatus;
  },
  existingId: string | null,
  actor: AppUser
): Promise<string> {
  const id = existingId || generateDocId('eq');
  const assetCode = sanitizeId(payload.assetCode);
  const totalQty = Math.max(0, Math.round(payload.totalQty));
  const borrowedQty = Math.max(0, Math.round(payload.borrowedQty));
  const damagedQty = Math.max(0, Math.round(payload.damagedQty));
  const availableQty = Math.max(0, Math.min(totalQty - borrowedQty - damagedQty, Math.round(payload.availableQty)));

  if (availableQty + borrowedQty + damagedQty > totalQty) {
    throw new Error('Sum of available, borrowed, and damaged quantities cannot exceed total quantity.');
  }

  try {
    if (existingId) {
      await updateDoc(doc(db, 'equipment', id), {
        assetCode,
        name: clampStr(payload.name, 120),
        category: clampStr(payload.category, 60),
        description: clampStr(payload.description, 500),
        location: clampStr(payload.location, 100),
        imageUrl: clampStr(payload.imageUrl, 500),
        totalQty,
        availableQty,
        borrowedQty,
        damagedQty,
        maintenanceStatus: payload.maintenanceStatus,
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'EQUIPMENT_UPDATED',
        actor,
        entityType: 'equipment',
        entityId: id,
        summary: `Updated inventory item ${payload.name} (${totalQty} total)`,
      });
    } else {
      await setDoc(doc(db, 'equipment', id), {
        id,
        assetCode,
        name: clampStr(payload.name, 120),
        category: clampStr(payload.category, 60),
        description: clampStr(payload.description, 500),
        location: clampStr(payload.location, 100),
        imageUrl: clampStr(payload.imageUrl, 500),
        totalQty,
        availableQty,
        borrowedQty,
        damagedQty,
        maintenanceStatus: payload.maintenanceStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeActivityLog({
        action: 'EQUIPMENT_CREATED',
        actor,
        entityType: 'equipment',
        entityId: id,
        summary: `Added ${payload.name} (${totalQty} units) to inventory`,
        severity: 'success',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `equipment/${id}`);
  }
}

export async function deleteEquipmentRecord(eq: EquipmentRecord, actor: AppUser): Promise<void> {
  if (eq.borrowedQty > 0) {
    throw new Error('Cannot delete equipment with active borrowed units.');
  }
  try {
    await deleteDoc(doc(db, 'equipment', eq.id));
    await writeActivityLog({
      action: 'EQUIPMENT_DELETED',
      actor,
      entityType: 'equipment',
      entityId: eq.id,
      summary: `Deleted equipment ${eq.name} (${eq.assetCode})`,
      severity: 'error',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `equipment/${eq.id}`);
  }
}

// ==========================================
// Equipment Transactions (Issue / Approve / Return)
// ==========================================
export async function fetchTransactions(scopedUid?: string): Promise<EquipmentTransaction[]> {
  try {
    const col = collection(db, 'transactions');
    const q = scopedUid
      ? query(col, where('linkedUid', '==', scopedUid), limit(150))
      : query(col, orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as EquipmentTransaction);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'transactions');
  }
}

export async function submitEquipmentRequestOrIssue(params: {
  equipment: EquipmentRecord;
  studentId: string;
  studentCode: string;
  studentName: string;
  department: string;
  rfidCardId?: string;
  linkedUid?: string;
  quantity: number;
  expectedReturnDate: string;
  notes?: string;
  directIssue: boolean;
  actor: AppUser;
}): Promise<string> {
  const qty = Math.max(1, Math.round(params.quantity));
  const id = generateDocId('tx');
  const txCode = `TX-${Date.now().toString().slice(-6)}`;

  try {
    if (params.directIssue) {
      await runTransaction(db, async (tx) => {
        const eqRef = doc(db, 'equipment', params.equipment.id);
        const eqSnap = await tx.get(eqRef);
        if (!eqSnap.exists()) throw new Error('Equipment record not found.');
        const eq = eqSnap.data() as EquipmentRecord;
        if (eq.maintenanceStatus !== 'operational') {
          throw new Error(`${eq.name} is currently ${eq.maintenanceStatus} and cannot be issued.`);
        }
        if (eq.availableQty < qty) {
          throw new Error(`Only ${eq.availableQty} unit(s) of ${eq.name} available.`);
        }
        tx.update(eqRef, {
          availableQty: eq.availableQty - qty,
          borrowedQty: eq.borrowedQty + qty,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'transactions', id), {
          id,
          txCode,
          equipmentId: eq.id,
          equipmentName: eq.name,
          equipmentCategory: eq.category,
          studentId: params.studentId,
          studentCode: clampStr(params.studentCode, 40),
          studentName: clampStr(params.studentName, 120),
          department: clampStr(params.department, 100),
          rfidCardId: clampStr(params.rfidCardId || '', 64),
          linkedUid: clampStr(params.linkedUid || '', 128),
          quantity: qty,
          returnedQty: 0,
          damagedOnReturnQty: 0,
          expectedReturnDate: params.expectedReturnDate,
          returnCondition: 'none',
          status: 'issued',
          notes: clampStr(params.notes || '', 400),
          approvedBy: params.actor.uid,
          createdBy: params.actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await writeActivityLog({
        action: 'EQUIPMENT_ISSUED',
        actor: params.actor,
        entityType: 'transaction',
        entityId: id,
        summary: `Issued ${qty}x ${params.equipment.name} to ${params.studentName}`,
        severity: 'success',
      });
      await createNotification({
        type: 'approval',
        title: 'Equipment Issued',
        message: `${qty}x ${params.equipment.name} issued to ${params.studentName}, due ${params.expectedReturnDate}.`,
        targetRole: 'student',
        targetUid: params.linkedUid || '',
      });
    } else {
      await setDoc(doc(db, 'transactions', id), {
        id,
        txCode,
        equipmentId: params.equipment.id,
        equipmentName: params.equipment.name,
        equipmentCategory: params.equipment.category,
        studentId: params.studentId,
        studentCode: clampStr(params.studentCode, 40),
        studentName: clampStr(params.studentName, 120),
        department: clampStr(params.department, 100),
        rfidCardId: clampStr(params.rfidCardId || '', 64),
        linkedUid: clampStr(params.linkedUid || params.actor.uid, 128),
        quantity: qty,
        returnedQty: 0,
        damagedOnReturnQty: 0,
        expectedReturnDate: params.expectedReturnDate,
        returnCondition: 'none',
        status: 'pending',
        notes: clampStr(params.notes || '', 400),
        approvedBy: '',
        createdBy: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await createNotification({
        type: 'equipment_request',
        title: 'New Borrow Request',
        message: `${params.studentName} requested ${qty}x ${params.equipment.name}.`,
        targetRole: 'staff',
      });
    }
    return id;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('available') || err.message.includes('operational') || err.message.includes('not found'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `transactions/${id}`);
  }
}

export async function approveOrRejectTransaction(
  txRecord: EquipmentTransaction,
  decision: 'approve_and_issue' | 'reject',
  actor: AppUser
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'transactions', txRecord.id);
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) throw new Error('Transaction not found.');
      const current = txSnap.data() as EquipmentTransaction;
      if (current.status !== 'pending' && current.status !== 'approved') {
        throw new Error(`Cannot ${decision === 'reject' ? 'reject' : 'issue'} a transaction in status "${current.status}".`);
      }

      if (decision === 'reject') {
        tx.update(txRef, {
          status: 'rejected',
          approvedBy: actor.uid,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const eqRef = doc(db, 'equipment', current.equipmentId);
      const eqSnap = await tx.get(eqRef);
      if (!eqSnap.exists()) throw new Error('Referenced equipment not found.');
      const eq = eqSnap.data() as EquipmentRecord;
      if (eq.availableQty < current.quantity) {
        throw new Error(`Insufficient stock: only ${eq.availableQty} available.`);
      }

      tx.update(eqRef, {
        availableQty: eq.availableQty - current.quantity,
        borrowedQty: eq.borrowedQty + current.quantity,
        updatedAt: serverTimestamp(),
      });
      tx.update(txRef, {
        status: 'issued',
        approvedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    });

    await writeActivityLog({
      action: decision === 'reject' ? 'REQUEST_REJECTED' : 'REQUEST_ISSUED',
      actor,
      entityType: 'transaction',
      entityId: txRecord.id,
      summary: `${decision === 'reject' ? 'Rejected' : 'Approved & issued'} ${txRecord.quantity}x ${txRecord.equipmentName} for ${txRecord.studentName}`,
      severity: decision === 'reject' ? 'warning' : 'success',
    });

    await createNotification({
      type: 'approval',
      title: decision === 'reject' ? 'Request Rejected' : 'Request Approved & Issued',
      message: `Your request for ${txRecord.quantity}x ${txRecord.equipmentName} was ${decision === 'reject' ? 'rejected' : 'approved and issued'}.`,
      targetRole: 'student',
      targetUid: txRecord.linkedUid || '',
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Insufficient stock') || err.message.includes('Cannot'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${txRecord.id}`);
  }
}

export async function processEquipmentReturn(params: {
  txRecord: EquipmentTransaction;
  returnQty: number;
  damagedQty: number;
  condition: ReturnCondition;
  notes?: string;
  actor: AppUser;
}): Promise<void> {
  const retQty = Math.max(1, Math.round(params.returnQty));
  const dmgQty = Math.max(0, Math.min(retQty, Math.round(params.damagedQty)));

  try {
    await runTransaction(db, async (tx) => {
      const txRef = doc(db, 'transactions', params.txRecord.id);
      const eqRef = doc(db, 'equipment', params.txRecord.equipmentId);
      const [txSnap, eqSnap] = await Promise.all([tx.get(txRef), tx.get(eqRef)]);
      if (!txSnap.exists() || !eqSnap.exists()) throw new Error('Transaction or equipment record missing.');

      const current = txSnap.data() as EquipmentTransaction;
      const eq = eqSnap.data() as EquipmentRecord;
      const remaining = current.quantity - current.returnedQty;

      if (remaining <= 0) {
        throw new Error('This transaction is already fully returned.');
      }
      if (retQty > remaining) {
        throw new Error(`Cannot return ${retQty} units; only ${remaining} unit(s) remain borrowed.`);
      }

      const goodQty = retQty - dmgQty;
      const newReturnedTotal = current.returnedQty + retQty;
      const newStatus = newReturnedTotal >= current.quantity ? 'returned' : 'partial_return';

      tx.update(eqRef, {
        borrowedQty: Math.max(0, eq.borrowedQty - retQty),
        availableQty: eq.availableQty + goodQty,
        damagedQty: eq.damagedQty + dmgQty,
        updatedAt: serverTimestamp(),
      });

      tx.update(txRef, {
        returnedQty: newReturnedTotal,
        damagedOnReturnQty: current.damagedOnReturnQty + dmgQty,
        returnCondition: params.condition,
        status: newStatus,
        notes: clampStr(params.notes || current.notes || '', 400),
        updatedAt: serverTimestamp(),
      });
    });

    await writeActivityLog({
      action: 'EQUIPMENT_RETURNED',
      actor: params.actor,
      entityType: 'transaction',
      entityId: params.txRecord.id,
      summary: `Returned ${retQty}x ${params.txRecord.equipmentName} (${dmgQty} damaged) from ${params.txRecord.studentName}`,
      severity: dmgQty > 0 ? 'warning' : 'success',
    });

    await createNotification({
      type: 'return',
      title: 'Equipment Return Recorded',
      message: `${retQty}x ${params.txRecord.equipmentName} returned by ${params.txRecord.studentName}${dmgQty ? ` (${dmgQty} flagged damaged)` : ''}.`,
      targetRole: 'staff',
      targetUid: params.txRecord.linkedUid || '',
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Cannot return') || err.message.includes('already fully returned'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${params.txRecord.id}`);
  }
}

// ==========================================
// Notifications & Activity Logs
// ==========================================
export async function fetchNotifications(user: AppUser): Promise<NotificationRecord[]> {
  try {
    const col = collection(db, 'notifications');
    let snap;
    if (user.role === 'admin') {
      snap = await getDocs(query(col, orderBy('createdAt', 'desc'), limit(80)));
    } else if (user.role === 'staff') {
      snap = await getDocs(
        query(col, where('targetRole', 'in', ['staff', 'all']), orderBy('createdAt', 'desc'), limit(80))
      );
    } else {
      const [mine, all] = await Promise.all([
        getDocs(query(col, where('targetUid', '==', user.uid), limit(40))),
        getDocs(query(col, where('targetRole', '==', 'all'), limit(40))),
      ]);
      const merged = new Map<string, NotificationRecord>();
      for (const d of [...mine.docs, ...all.docs]) {
        merged.set(d.id, d.data() as NotificationRecord);
      }
      return Array.from(merged.values()).sort(
        (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
      );
    }
    return snap.docs.map((d) => d.data() as NotificationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function fetchActivityLogs(): Promise<ActivityLogRecord[]> {
  try {
    const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ActivityLogRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activityLogs');
  }
}

// ==========================================
// One-Time Guarded Demo Data Seed (Admin Action Only)
// ==========================================
export async function seedDemoDataset(actor: AppUser): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Only administrators can load the demo dataset.');
  }
  const settingsRef = doc(db, 'settings', 'global');
  const settingsSnap = await getDoc(settingsRef);
  if (settingsSnap.exists() && settingsSnap.data().demoSeeded === true) {
    throw new Error('Demo dataset has already been loaded.');
  }

  const today = getTodayDateKey();
  const yesterday = addDaysDateKey(-1);
  const dueSoon = addDaysDateKey(4);
  const overdueDate = addDaysDateKey(-2);
  const batch = writeBatch(db);

  const demoStudents: Omit<StudentRecord, 'createdAt' | 'updatedAt'>[] = [
    { id: 'stu_demo_01', studentCode: 'CS26-101', name: 'Aarav Menon', email: 'aarav.menon@university.edu', phone: '+1 555-0101', department: 'Computer Science', year: '3rd Year', section: 'A', photoUrl: '', rfidCardId: 'RF-104201', status: 'active', linkedUid: '', isDemo: true },
    { id: 'stu_demo_02', studentCode: 'EC26-204', name: 'Maya Patel', email: 'maya.patel@university.edu', phone: '+1 555-0102', department: 'Electronics & Comm', year: '2nd Year', section: 'B', photoUrl: '', rfidCardId: 'RF-104202', status: 'active', linkedUid: '', isDemo: true },
    { id: 'stu_demo_03', studentCode: 'RB26-309', name: 'Liam OConnor', email: 'liam.oconnor@university.edu', phone: '+1 555-0103', department: 'Robotics & AI', year: '4th Year', section: 'A', photoUrl: '', rfidCardId: 'RF-104203', status: 'active', linkedUid: '', isDemo: true },
    { id: 'stu_demo_04', studentCode: 'EE26-118', name: 'Sofia Alvarez', email: 'sofia.alvarez@university.edu', phone: '+1 555-0104', department: 'Electrical Eng', year: '3rd Year', section: 'C', photoUrl: '', rfidCardId: 'RF-104204', status: 'active', linkedUid: '', isDemo: true },
    { id: 'stu_demo_05', studentCode: 'CS26-155', name: 'Noah Kim', email: 'noah.kim@university.edu', phone: '+1 555-0105', department: 'Computer Science', year: '1st Year', section: 'A', photoUrl: '', rfidCardId: 'RF-104205', status: 'inactive', linkedUid: '', isDemo: true },
  ];

  const demoStaff: Omit<StaffRecord, 'createdAt' | 'updatedAt'>[] = [
    { id: 'stf_demo_01', staffCode: 'FAC-011', name: 'Dr. Elena Brooks', email: 'elena.brooks@university.edu', phone: '+1 555-0201', department: 'Robotics & AI', designation: 'Lab Director', photoUrl: '', rfidCardId: 'RF-900101', permissions: ['rfid_scan', 'attendance_manage', 'equipment_issue', 'equipment_return', 'reports_view'], status: 'active', linkedUid: '', isDemo: true },
    { id: 'stf_demo_02', staffCode: 'FAC-018', name: 'Marcus Chen', email: 'marcus.chen@university.edu', phone: '+1 555-0202', department: 'Electronics & Comm', designation: 'Technical Instructor', photoUrl: '', rfidCardId: 'RF-900102', permissions: ['rfid_scan', 'attendance_manage', 'equipment_issue', 'equipment_return'], status: 'active', linkedUid: '', isDemo: true },
  ];

  const demoCards: Omit<RfidCardRecord, 'createdAt' | 'updatedAt'>[] = [
    { cardId: 'RF-104201', uidTag: 'RF-104201', ownerType: 'student', ownerId: 'stu_demo_01', ownerCode: 'CS26-101', ownerName: 'Aarav Menon', department: 'Computer Science', linkedUid: '', status: 'active', scanCount: 14, notes: 'Demo active student badge', isDemo: true },
    { cardId: 'RF-104202', uidTag: 'RF-104202', ownerType: 'student', ownerId: 'stu_demo_02', ownerCode: 'EC26-204', ownerName: 'Maya Patel', department: 'Electronics & Comm', linkedUid: '', status: 'active', scanCount: 9, notes: 'Demo active student badge', isDemo: true },
    { cardId: 'RF-104203', uidTag: 'RF-104203', ownerType: 'student', ownerId: 'stu_demo_03', ownerCode: 'RB26-309', ownerName: 'Liam OConnor', department: 'Robotics & AI', linkedUid: '', status: 'active', scanCount: 22, notes: 'Demo active student badge', isDemo: true },
    { cardId: 'RF-104204', uidTag: 'RF-104204', ownerType: 'student', ownerId: 'stu_demo_04', ownerCode: 'EE26-118', ownerName: 'Sofia Alvarez', department: 'Electrical Eng', linkedUid: '', status: 'blocked', scanCount: 6, notes: 'Demo blocked badge (reported lost)', isDemo: true },
    { cardId: 'RF-104205', uidTag: 'RF-104205', ownerType: 'student', ownerId: 'stu_demo_05', ownerCode: 'CS26-155', ownerName: 'Noah Kim', department: 'Computer Science', linkedUid: '', status: 'active', scanCount: 2, notes: 'Demo inactive student account', isDemo: true },
    { cardId: 'RF-900101', uidTag: 'RF-900101', ownerType: 'staff', ownerId: 'stf_demo_01', ownerCode: 'FAC-011', ownerName: 'Dr. Elena Brooks', department: 'Robotics & AI', linkedUid: '', status: 'active', scanCount: 41, notes: 'Demo faculty badge', isDemo: true },
  ];

  const demoEquipment: Omit<EquipmentRecord, 'createdAt' | 'updatedAt'>[] = [
    { id: 'eq_demo_01', assetCode: 'LAB-OSC-01', name: 'Digital Oscilloscope & Multimeter Kit', category: 'Measurement', description: '4-channel bench oscilloscope paired with auto-ranging true RMS multimeter.', location: 'Rack A · Bay 2', imageUrl: GENERATED_IMAGES.oscilloscope, totalQty: 12, availableQty: 9, borrowedQty: 2, damagedQty: 1, maintenanceStatus: 'operational', isDemo: true },
    { id: 'eq_demo_02', assetCode: 'LAB-ARD-02', name: 'Arduino Microcontroller Dev Kit', category: 'Microcontrollers', description: 'Matte PCB controller kit with breadboard, jumper harness, and discrete components.', location: 'Rack B · Bay 1', imageUrl: GENERATED_IMAGES.arduino, totalQty: 24, availableQty: 18, borrowedQty: 6, damagedQty: 0, maintenanceStatus: 'operational', isDemo: true },
    { id: 'eq_demo_03', assetCode: 'LAB-RPI-03', name: 'Raspberry Pi Aluminum Node', category: 'Computing', description: 'Fanless CNC-machined anodized compute node for edge robotics labs.', location: 'Rack B · Bay 4', imageUrl: GENERATED_IMAGES.raspberryPi, totalQty: 16, availableQty: 12, borrowedQty: 3, damagedQty: 1, maintenanceStatus: 'operational', isDemo: true },
    { id: 'eq_demo_04', assetCode: 'LAB-SNS-04', name: 'Modular IoT Sensor Array Case', category: 'Sensors & IoT', description: 'Ultrasonic, optical, air quality, and environmental transducer kit.', location: 'Cabinet C · Shelf 3', imageUrl: GENERATED_IMAGES.sensorKit, totalQty: 10, availableQty: 8, borrowedQty: 2, damagedQty: 0, maintenanceStatus: 'operational', isDemo: true },
    { id: 'eq_demo_05', assetCode: 'LAB-AV-05', name: 'Workstation Laptop & Optical Projector', category: 'Optics & AV', description: 'Portable lab presentation bundle for CAD reviews and thesis demos.', location: 'Control Desk · Vault 1', imageUrl: GENERATED_IMAGES.projectorLaptop, totalQty: 6, availableQty: 4, borrowedQty: 2, damagedQty: 0, maintenanceStatus: 'operational', isDemo: true },
  ];

  const demoAttendance: Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>[] = [
    { id: `student_stu_demo_01_${today}`, dateKey: today, personType: 'student', personId: 'stu_demo_01', personCode: 'CS26-101', personName: 'Aarav Menon', department: 'Computer Science', rfidCardId: 'RF-104201', linkedUid: '', checkInTime: '08:54', checkOutTime: '', status: 'present', source: 'rfid_sim', notes: '', recordedBy: actor.uid, isDemo: true },
    { id: `student_stu_demo_02_${today}`, dateKey: today, personType: 'student', personId: 'stu_demo_02', personCode: 'EC26-204', personName: 'Maya Patel', department: 'Electronics & Comm', rfidCardId: 'RF-104202', linkedUid: '', checkInTime: '09:28', checkOutTime: '', status: 'late', source: 'rfid_sim', notes: 'Lab transit delay', recordedBy: actor.uid, isDemo: true },
    { id: `staff_stf_demo_01_${today}`, dateKey: today, personType: 'staff', personId: 'stf_demo_01', personCode: 'FAC-011', personName: 'Dr. Elena Brooks', department: 'Robotics & AI', rfidCardId: 'RF-900101', linkedUid: '', checkInTime: '08:30', checkOutTime: '', status: 'present', source: 'rfid_sim', notes: '', recordedBy: actor.uid, isDemo: true },
    { id: `student_stu_demo_03_${yesterday}`, dateKey: yesterday, personType: 'student', personId: 'stu_demo_03', personCode: 'RB26-309', personName: 'Liam OConnor', department: 'Robotics & AI', rfidCardId: 'RF-104203', linkedUid: '', checkInTime: '09:02', checkOutTime: '16:40', status: 'checked_out', source: 'rfid_sim', notes: '', recordedBy: actor.uid, isDemo: true },
    { id: `student_stu_demo_01_${yesterday}`, dateKey: yesterday, personType: 'student', personId: 'stu_demo_01', personCode: 'CS26-101', personName: 'Aarav Menon', department: 'Computer Science', rfidCardId: 'RF-104201', linkedUid: '', checkInTime: '08:58', checkOutTime: '17:05', status: 'checked_out', source: 'rfid_sim', notes: '', recordedBy: actor.uid, isDemo: true },
  ];

  const demoTx: Omit<EquipmentTransaction, 'createdAt' | 'updatedAt'>[] = [
    { id: 'tx_demo_01', txCode: 'TX-410201', equipmentId: 'eq_demo_01', equipmentName: 'Digital Oscilloscope & Multimeter Kit', equipmentCategory: 'Measurement', studentId: 'stu_demo_01', studentCode: 'CS26-101', studentName: 'Aarav Menon', department: 'Computer Science', rfidCardId: 'RF-104201', linkedUid: '', quantity: 1, returnedQty: 0, damagedOnReturnQty: 0, expectedReturnDate: dueSoon, returnCondition: 'none', status: 'issued', notes: 'Embedded signal lab', approvedBy: actor.uid, createdBy: actor.uid, isDemo: true },
    { id: 'tx_demo_02', txCode: 'TX-410202', equipmentId: 'eq_demo_02', equipmentName: 'Arduino Microcontroller Dev Kit', equipmentCategory: 'Microcontrollers', studentId: 'stu_demo_02', studentCode: 'EC26-204', studentName: 'Maya Patel', department: 'Electronics & Comm', rfidCardId: 'RF-104202', linkedUid: '', quantity: 2, returnedQty: 0, damagedOnReturnQty: 0, expectedReturnDate: overdueDate, returnCondition: 'none', status: 'overdue', notes: 'Overdue prototype kit', approvedBy: actor.uid, createdBy: actor.uid, isDemo: true },
    { id: 'tx_demo_03', txCode: 'TX-410203', equipmentId: 'eq_demo_03', equipmentName: 'Raspberry Pi Aluminum Node', equipmentCategory: 'Computing', studentId: 'stu_demo_03', studentCode: 'RB26-309', studentName: 'Liam OConnor', department: 'Robotics & AI', rfidCardId: 'RF-104203', linkedUid: '', quantity: 1, returnedQty: 0, damagedOnReturnQty: 0, expectedReturnDate: dueSoon, returnCondition: 'none', status: 'pending', notes: 'Vision inference benchmark', approvedBy: '', createdBy: actor.uid, isDemo: true },
    { id: 'tx_demo_04', txCode: 'TX-410204', equipmentId: 'eq_demo_04', equipmentName: 'Modular IoT Sensor Array Case', equipmentCategory: 'Sensors & IoT', studentId: 'stu_demo_01', studentCode: 'CS26-101', studentName: 'Aarav Menon', department: 'Computer Science', rfidCardId: 'RF-104201', linkedUid: '', quantity: 1, returnedQty: 1, damagedOnReturnQty: 0, expectedReturnDate: yesterday, returnCondition: 'good', status: 'returned', notes: 'All probes verified', approvedBy: actor.uid, createdBy: actor.uid, isDemo: true },
  ];

  for (const s of demoStudents) {
    batch.set(doc(db, 'students', s.id), { ...s, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const st of demoStaff) {
    batch.set(doc(db, 'staff', st.id), { ...st, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const c of demoCards) {
    batch.set(doc(db, 'rfidCards', c.cardId), { ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const eq of demoEquipment) {
    batch.set(doc(db, 'equipment', eq.id), { ...eq, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const a of demoAttendance) {
    batch.set(doc(db, 'attendance', a.id), { ...a, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const t of demoTx) {
    batch.set(doc(db, 'transactions', t.id), { ...t, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }

  batch.set(doc(db, 'notifications', 'ntf_demo_01'), {
    id: 'ntf_demo_01',
    type: 'overdue',
    title: 'Overdue Equipment Return',
    message: 'Maya Patel has 2x Arduino Microcontroller Dev Kit overdue.',
    targetRole: 'staff',
    targetUid: '',
    read: false,
    isDemo: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'notifications', 'ntf_demo_02'), {
    id: 'ntf_demo_02',
    type: 'equipment_request',
    title: 'Pending Borrow Request',
    message: 'Liam OConnor requested 1x Raspberry Pi Aluminum Node.',
    targetRole: 'staff',
    targetUid: '',
    read: false,
    isDemo: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'activityLogs', 'log_demo_01'), {
    id: 'log_demo_01',
    action: 'DEMO_DATASET_SEEDED',
    actorUid: actor.uid,
    actorName: actor.displayName || actor.email,
    actorRole: actor.role,
    entityType: 'system',
    entityId: 'demo',
    summary: 'Loaded explicitly labeled LABTRACK demo records across students, staff, RFID badges, inventory, and attendance.',
    severity: 'info',
    isDemo: true,
    createdAt: serverTimestamp(),
  });

  batch.set(settingsRef, {
    labName: 'Main Robotics & Electronics Lab',
    attendanceCutoffTime: '09:15',
    defaultBorrowDays: 7,
    maxBorrowQty: 5,
    demoSeeded: true,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'demoSeed');
  }
}
