import { Timestamp } from 'firebase/firestore';

export const DEPARTMENTS = [
  'Computer Science',
  'Electronics & Comm',
  'Robotics & AI',
  'Electrical Eng',
  'Mechanical Eng',
  'Physics Lab',
  'Biomedical Eng',
];

export const EQUIPMENT_CATEGORIES = [
  'Computing',
  'Microcontrollers',
  'Measurement',
  'Sensors & IoT',
  'Optics & AV',
  'Components',
];

export const STAFF_PERMISSIONS = [
  'rfid_scan',
  'attendance_manage',
  'equipment_issue',
  'equipment_return',
  'student_manage',
  'reports_view',
];

export const GENERATED_IMAGES = {
  loginHero: '/src/assets/images/labtrack_login_hero_1798284686306.jpg',
  oscilloscope: '/src/assets/images/eq_oscilloscope_kit_1798284685188.jpg',
  arduino: '/src/assets/images/eq_arduino_kit_1798284686675.jpg',
  raspberryPi: '/src/assets/images/eq_raspberry_pi_1798284686764.jpg',
  sensorKit: '/src/assets/images/eq_sensor_kit_1798284688059.jpg',
  projectorLaptop: '/src/assets/images/eq_projector_laptop_1798284689561.jpg',
};

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function addDaysDateKey(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatDateShort(dateKey?: string): string {
  if (!dateKey) return '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function exportToCsv(filename: string, rows: Record<string, string | number | boolean | undefined>[]): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function isOverdue(expectedReturnDate: string, status: string): boolean {
  if (['returned', 'rejected'].includes(status)) return false;
  return expectedReturnDate < getTodayDateKey();
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}
