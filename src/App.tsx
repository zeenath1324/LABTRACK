import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TableSkeleton } from './components/ui';
import AppShell from './layouts/AppShell';
import AuthPage from './pages/auth/AuthPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import StudentsPage from './pages/admin/StudentsPage';
import StaffPage from './pages/admin/StaffPage';
import RfidCardsPage from './pages/admin/RfidCardsPage';
import RfidScannerPage from './pages/staff/RfidScannerPage';
import AttendancePage from './pages/staff/AttendancePage';
import EquipmentPage from './pages/shared/EquipmentPage';
import TransactionsPage from './pages/staff/TransactionsPage';
import ReturnsPage from './pages/staff/ReturnsPage';
import ReportsPage from './pages/admin/ReportsPage';
import NotificationsPage from './pages/shared/NotificationsPage';
import SettingsPage from './pages/admin/SettingsPage';
import StudentPortal from './pages/student/StudentPortal';
import {
  ActivityLogRecord,
  AppRoute,
  AppUser,
  AttendanceRecord,
  EquipmentRecord,
  EquipmentTransaction,
  LabSettings,
  NotificationRecord,
  RfidCardRecord,
  StaffRecord,
  StudentRecord,
} from './types/models';
import {
  fetchActivityLogs,
  fetchAttendance,
  fetchEquipment,
  fetchNotifications,
  fetchRfidCards,
  fetchStaff,
  fetchStudents,
  fetchTransactions,
  fetchUsers,
  getLabSettings,
  seedDemoDataset,
} from './services/labService';
import { extractFriendlyError } from './services/firebase';

const DEFAULT_SETTINGS: LabSettings = {
  labName: 'Main Robotics & Electronics Lab',
  attendanceCutoffTime: '09:15',
  defaultBorrowDays: 7,
  maxBorrowQty: 5,
  demoSeeded: false,
};

function LabTrackWorkspace() {
  const { firebaseUser, profile, authReady, logout } = useAuth();
  const { pushToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [cards, setCards] = useState<RfidCardRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [equipment, setEquipment] = useState<EquipmentRecord[]>([]);
  const [transactions, setTransactions] = useState<EquipmentTransaction[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [settings, setSettings] = useState<LabSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    if (!profile) return;
    if (profile.role === 'student' && !['my-portal', 'equipment', 'notifications'].includes(route)) {
      setRoute('my-portal');
    } else if (profile.role === 'staff' && ['staff', 'settings', 'my-portal'].includes(route)) {
      setRoute('dashboard');
    } else if (profile.role === 'admin' && route === 'my-portal') {
      setRoute('dashboard');
    }
  }, [profile, route]);

  const reloadAll = useCallback(async () => {
    if (!profile || !firebaseUser) return;
    setLoadingData(true);
    try {
      if (profile.role === 'student') {
        const [eqData, attData, txData, notifData] = await Promise.all([
          fetchEquipment(),
          fetchAttendance(profile.uid),
          fetchTransactions(profile.uid),
          fetchNotifications(profile),
        ]);
        setEquipment(eqData);
        setAttendance(attData);
        setTransactions(txData);
        setNotifications(notifData);
      } else {
        const tasks = [
          fetchStudents(),
          fetchStaff(),
          fetchRfidCards(),
          fetchAttendance(),
          fetchEquipment(),
          fetchTransactions(),
          fetchNotifications(profile),
          fetchActivityLogs(),
          getLabSettings(),
        ] as const;
        const [
          stuData,
          stfData,
          cardData,
          attData,
          eqData,
          txData,
          notifData,
          logData,
          setData,
        ] = await Promise.all(tasks);
        setStudents(stuData);
        setStaff(stfData);
        setCards(cardData);
        setAttendance(attData);
        setEquipment(eqData);
        setTransactions(txData);
        setNotifications(notifData);
        setActivityLogs(logData);
        setSettings(setData);

        if (profile.role === 'admin') {
          const usrData = await fetchUsers();
          setUsers(usrData);
        }
      }
    } catch (err) {
      pushToast('Data sync issue', 'error', extractFriendlyError(err));
    } finally {
      setLoadingData(false);
    }
  }, [profile, firebaseUser, pushToast]);

  useEffect(() => {
    if (authReady && profile && firebaseUser) {
      void reloadAll();
    }
  }, [authReady, profile?.uid, profile?.role, firebaseUser, reloadAll]);

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedDemoDataset(profile);
      pushToast('Demo dataset loaded', 'success', 'Sample LABTRACK records are now live in Firestore.');
      await reloadAll();
    } catch (err) {
      pushToast('Demo seed failed', 'error', extractFriendlyError(err));
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0A101B] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center justify-center gap-2.5">
            <div className="h-3 w-3 rounded-full bg-[#19D3C5]" />
            <span className="font-display text-xl font-semibold text-[#F4F7FB]">LABTRACK</span>
          </div>
          <TableSkeleton rows={3} />
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <AuthPage />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderContent = () => {
    if (loadingData && equipment.length === 0 && students.length === 0 && attendance.length === 0) {
      return (
        <div className="rounded-xl bg-[#172336] border border-white/[0.07] p-6">
          <TableSkeleton rows={7} />
        </div>
      );
    }

    switch (route) {
      case 'my-portal':
        return (
          <StudentPortal
            user={profile}
            attendance={attendance}
            transactions={transactions}
            onNavigate={setRoute}
          />
        );
      case 'dashboard':
        return (
          <AdminDashboard
            user={profile}
            students={students}
            staff={staff}
            cards={cards}
            attendance={attendance}
            equipment={equipment}
            transactions={transactions}
            activityLogs={activityLogs}
            demoSeeded={settings.demoSeeded}
            onNavigate={setRoute}
            onSeedDemo={handleSeedDemo}
            seeding={seeding}
          />
        );
      case 'students':
        return (
          <StudentsPage
            actor={profile}
            students={students}
            attendance={attendance}
            transactions={transactions}
            onReload={reloadAll}
          />
        );
      case 'staff':
        return (
          <StaffPage actor={profile} staff={staff} users={users} onReload={reloadAll} />
        );
      case 'rfid-cards':
        return (
          <RfidCardsPage
            actor={profile}
            cards={cards}
            students={students}
            staff={staff}
            onReload={reloadAll}
          />
        );
      case 'scanner':
        return (
          <RfidScannerPage
            actor={profile}
            cards={cards}
            cutoffTime={settings.attendanceCutoffTime}
            onReload={reloadAll}
          />
        );
      case 'attendance':
        return (
          <AttendancePage
            actor={profile}
            attendance={attendance}
            students={students}
            staff={staff}
            onReload={reloadAll}
          />
        );
      case 'equipment':
        return <EquipmentPage actor={profile} equipment={equipment} onReload={reloadAll} />;
      case 'transactions':
        return (
          <TransactionsPage
            actor={profile}
            transactions={transactions}
            equipment={equipment}
            students={students}
            cards={cards}
            defaultBorrowDays={settings.defaultBorrowDays}
            onReload={reloadAll}
          />
        );
      case 'returns':
        return (
          <ReturnsPage actor={profile} transactions={transactions} onReload={reloadAll} />
        );
      case 'reports':
        return (
          <ReportsPage
            attendance={attendance}
            equipment={equipment}
            transactions={transactions}
          />
        );
      case 'notifications':
        return <NotificationsPage notifications={notifications} onReload={reloadAll} />;
      case 'settings':
        return (
          <SettingsPage
            actor={profile}
            settings={settings}
            onReload={reloadAll}
            onSeedDemo={handleSeedDemo}
            seeding={seeding}
          />
        );
      default:
        return null;
    }
  };

  return (
    <AppShell
      user={profile}
      route={route}
      unreadCount={unreadCount}
      onNavigate={setRoute}
      onLogout={async () => {
        await logout();
        pushToast('Signed out', 'info');
      }}
    >
      {renderContent()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <LabTrackWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
