import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Database, PackagePlus, Radio, RotateCcw, Users } from 'lucide-react';
import {
  ActivityLogRecord,
  AppRoute,
  AppUser,
  AttendanceRecord,
  EquipmentRecord,
  EquipmentTransaction,
  RfidCardRecord,
  StaffRecord,
  StudentRecord,
} from '../../types/models';
import { formatDateShort, formatTimestamp, getTodayDateKey, isOverdue } from '../../utils/helpers';
import { btnPrimaryCls, btnSecondaryCls, EmptyState, KpiMetric, PageHeader, StatusText } from '../../components/ui';

export default function AdminDashboard({
  user,
  students,
  staff,
  cards,
  attendance,
  equipment,
  transactions,
  activityLogs,
  demoSeeded,
  onNavigate,
  onSeedDemo,
  seeding,
}: {
  user: AppUser;
  students: StudentRecord[];
  staff: StaffRecord[];
  cards: RfidCardRecord[];
  attendance: AttendanceRecord[];
  equipment: EquipmentRecord[];
  transactions: EquipmentTransaction[];
  activityLogs: ActivityLogRecord[];
  demoSeeded: boolean;
  onNavigate: (route: AppRoute) => void;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
}) {
  const today = getTodayDateKey();

  const stats = useMemo(() => {
    const totalEquip = equipment.reduce((sum, e) => sum + e.totalQty, 0);
    const availableEquip = equipment.reduce((sum, e) => sum + e.availableQty, 0);
    const borrowedEquip = equipment.reduce((sum, e) => sum + e.borrowedQty, 0);
    const damagedEquip = equipment.reduce((sum, e) => sum + e.damagedQty, 0);
    const todayAtt = attendance.filter((a) => a.dateKey === today && a.status !== 'absent').length;
    const overdueCount = transactions.filter(
      (t) => t.status === 'overdue' || isOverdue(t.expectedReturnDate, t.status)
    ).length;
    const pendingCount = transactions.filter((t) => t.status === 'pending').length;

    return {
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.status === 'active').length,
      totalStaff: staff.length,
      totalEquip,
      availableEquip,
      borrowedEquip,
      damagedEquip,
      todayAtt,
      overdueCount,
      pendingCount,
    };
  }, [students, staff, attendance, equipment, transactions, today]);

  const attendanceTrend = useMemo(() => {
    const map = new Map<string, { date: string; present: number; late: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      map.set(key, { date: key.slice(5), present: 0, late: 0 });
    }
    for (const a of attendance) {
      const bucket = map.get(a.dateKey);
      if (bucket) {
        if (a.status === 'present' || a.status === 'checked_out') bucket.present += 1;
        if (a.status === 'late') bucket.late += 1;
      }
    }
    return Array.from(map.values());
  }, [attendance]);

  const categoryUtilization = useMemo(() => {
    const map = new Map<string, { category: string; available: number; borrowed: number }>();
    for (const e of equipment) {
      const cur = map.get(e.category) || { category: e.category, available: 0, borrowed: 0 };
      cur.available += e.availableQty;
      cur.borrowed += e.borrowedQty;
      map.set(e.category, cur);
    }
    return Array.from(map.values());
  }, [equipment]);

  const stockSplit = useMemo(
    () =>
      [
        { name: 'Available', value: stats.availableEquip, color: '#19D3C5' },
        { name: 'Borrowed', value: stats.borrowedEquip, color: '#54E8F2' },
        { name: 'Damaged', value: stats.damagedEquip, color: '#EF4444' },
      ].filter((x) => x.value > 0),
    [stats]
  );

  const recentScans = useMemo(
    () =>
      [...cards]
        .filter((c) => c.scanCount > 0)
        .sort((a, b) => (b.lastScanAt?.toMillis?.() || 0) - (a.lastScanAt?.toMillis?.() || 0))
        .slice(0, 5),
    [cards]
  );

  const isEmpty =
    students.length === 0 && staff.length === 0 && equipment.length === 0 && attendance.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={user.role === 'admin' ? 'Command Center' : 'Staff Operations'}
        subtitle={`Live laboratory telemetry for ${formatDateShort(today)}. ${
          stats.pendingCount > 0 ? `${stats.pendingCount} pending request(s) awaiting review.` : 'All requests are current.'
        }`}
        actions={
          <>
            {user.role === 'admin' && !demoSeeded && (
              <button
                type="button"
                onClick={onSeedDemo}
                disabled={seeding}
                className={btnSecondaryCls}
              >
                <Database className="h-4 w-4 text-[#19D3C5]" />
                <span>{seeding ? 'Loading Sample Data…' : 'Load Demo Dataset'}</span>
              </button>
            )}
            <button type="button" onClick={() => onNavigate('scanner')} className={btnPrimaryCls}>
              <Radio className="h-4 w-4" />
              <span>Start RFID Scan</span>
            </button>
          </>
        }
      />

      {isEmpty && (
        <EmptyState
          title="Your Firestore workspace is ready"
          description={
            user.role === 'admin'
              ? 'Add students, staff, and equipment manually—or load the clearly labeled LABTRACK demo dataset to explore live RFID scanning, attendance, and transactions.'
              : 'No laboratory records have been added yet. Contact an administrator to populate initial records.'
          }
          action={
            user.role === 'admin' ? (
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" onClick={onSeedDemo} disabled={seeding} className={btnPrimaryCls}>
                  <Database className="h-4 w-4" />
                  <span>{seeding ? 'Loading…' : 'Load Demo Dataset'}</span>
                </button>
                <button type="button" onClick={() => onNavigate('equipment')} className={btnSecondaryCls}>
                  <PackagePlus className="h-4 w-4" />
                  <span>Add First Equipment</span>
                </button>
              </div>
            ) : undefined
          }
        />
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiMetric
          label="Total Students"
          value={stats.totalStudents}
          meta={`${stats.activeStudents} active profiles`}
        />
        <KpiMetric
          label="Staff Members"
          value={stats.totalStaff}
          meta={`${cards.length} registered badges`}
        />
        <KpiMetric
          label="Available Gear"
          value={stats.availableEquip}
          meta={`of ${stats.totalEquip} total units`}
          accent="teal"
        />
        <KpiMetric
          label="Today's Attendance"
          value={stats.todayAtt}
          meta={stats.pendingCount > 0 ? `${stats.pendingCount} requests pending` : 'Live check-ins'}
          accent="green"
        />
        <KpiMetric
          label="Borrowed / Overdue"
          value={`${stats.borrowedEquip} / ${stats.overdueCount}`}
          meta={stats.overdueCount > 0 ? 'Requires follow-up' : 'Zero overdue items'}
          accent={stats.overdueCount > 0 ? 'red' : 'default'}
        />
      </div>

      {/* Bento Row: Attendance Trends + Stock Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-xl bg-[#172336] border border-white/[0.07] p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F7FB]">
                7-Day Attendance Trend
              </h2>
              <p className="text-xs text-[#8B9AAF]">Present and late arrivals recorded in Firestore</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-[#54E8F2] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View log <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attendanceTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#19D3C5" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#19D3C5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="date" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101827',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    color: '#F4F7FB',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="present"
                  name="On Time / Out"
                  stroke="#19D3C5"
                  strokeWidth={2}
                  fill="url(#attFill)"
                />
                <Area
                  type="monotone"
                  dataKey="late"
                  name="Late Arrival"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-[#172336] border border-white/[0.07] p-6 flex flex-col">
          <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Inventory Allocation</h2>
          <p className="text-xs text-[#8B9AAF]">Unit status across all lab assets</p>
          <div className="flex-1 min-h-[200px] mt-2">
            {stockSplit.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={stockSplit}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {stockSplit.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101827',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                      color: '#F4F7FB',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-xs text-[#64748B]">
                Add equipment to inspect allocation
              </div>
            )}
          </div>
          <div className="mt-2 pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
            <span className="text-[#8B9AAF]">
              Available <strong className="text-[#19D3C5] tabular-nums">{stats.availableEquip}</strong>
            </span>
            <span className="text-[#8B9AAF]">
              Borrowed <strong className="text-[#54E8F2] tabular-nums">{stats.borrowedEquip}</strong>
            </span>
            <span className="text-[#8B9AAF]">
              Damaged <strong className="text-[#EF4444] tabular-nums">{stats.damagedEquip}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Category Utilization & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl bg-[#172336] border border-white/[0.07] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F7FB]">
                Equipment Utilization by Category
              </h2>
              <p className="text-xs text-[#8B9AAF]">Available vs. currently issued stock</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('equipment')}
              className="text-xs font-medium text-[#54E8F2] hover:underline cursor-pointer"
            >
              Manage stock
            </button>
          </div>
          <div className="h-[230px] w-full">
            {categoryUtilization.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryUtilization} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="category" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101827',
                      borderColor: 'rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                      color: '#F4F7FB',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="available" name="Available" fill="#19D3C5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="borrowed" name="Borrowed" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No inventory categories recorded yet
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#172336] border border-white/[0.07] p-6">
          <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Quick Actions</h2>
          <p className="text-xs text-[#8B9AAF] mb-4">Jump directly into frequent lab workflows</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="flex flex-col items-start gap-2 rounded-lg bg-[#101827] border border-white/[0.07] p-4 hover:border-[#19D3C5]/40 transition-colors text-left cursor-pointer"
            >
              <Radio className="h-4 w-4 text-[#19D3C5]" />
              <span className="text-sm font-medium text-[#F4F7FB]">RFID Scanner</span>
              <span className="text-xs text-[#8B9AAF]">Simulate check-in/out</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="flex flex-col items-start gap-2 rounded-lg bg-[#101827] border border-white/[0.07] p-4 hover:border-[#19D3C5]/40 transition-colors text-left cursor-pointer"
            >
              <Users className="h-4 w-4 text-[#54E8F2]" />
              <span className="text-sm font-medium text-[#F4F7FB]">Students</span>
              <span className="text-xs text-[#8B9AAF]">Add or assign badge</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="flex flex-col items-start gap-2 rounded-lg bg-[#101827] border border-white/[0.07] p-4 hover:border-[#19D3C5]/40 transition-colors text-left cursor-pointer"
            >
              <PackagePlus className="h-4 w-4 text-[#22C55E]" />
              <span className="text-sm font-medium text-[#F4F7FB]">Issue Gear</span>
              <span className="text-xs text-[#8B9AAF]">Approve requests</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('returns')}
              className="flex flex-col items-start gap-2 rounded-lg bg-[#101827] border border-white/[0.07] p-4 hover:border-[#19D3C5]/40 transition-colors text-left cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-[#F59E0B]" />
              <span className="text-sm font-medium text-[#F4F7FB]">Return Desk</span>
              <span className="text-xs text-[#8B9AAF]">Verify & restock</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Transactions, Recent Scans, Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs text-[#54E8F2] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {transactions.slice(0, 5).map((tx) => (
              <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F4F7FB] truncate">{tx.equipmentName}</p>
                  <p className="text-xs text-[#8B9AAF] truncate tabular-nums">
                    {tx.studentName} · {tx.quantity} unit(s) · Due {tx.expectedReturnDate}
                  </p>
                </div>
                <StatusText status={isOverdue(tx.expectedReturnDate, tx.status) ? 'overdue' : tx.status} />
              </div>
            ))}
            {transactions.length === 0 && (
              <p className="px-5 py-8 text-xs text-[#64748B] text-center">No transactions recorded yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Recent RFID Scans</h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {recentScans.map((c) => (
              <div key={c.cardId} className="px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium text-[#54E8F2]">{c.uidTag}</p>
                  <p className="text-xs text-[#8B9AAF] truncate">{c.ownerName || 'Unassigned'}</p>
                </div>
                <span className="text-xs text-[#8B9AAF] tabular-nums shrink-0">{c.scanCount} scans</span>
              </div>
            ))}
            {recentScans.length === 0 && (
              <p className="px-5 py-8 text-xs text-[#64748B] text-center">No RFID scans yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Activity Timeline</h2>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {activityLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="px-5 py-3.5">
                <p className="text-xs text-[#F4F7FB] leading-snug">{log.summary}</p>
                <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                  {log.actorName} · {formatTimestamp(log.createdAt)}
                </p>
              </div>
            ))}
            {activityLogs.length === 0 && (
              <p className="px-5 py-8 text-xs text-[#64748B] text-center">Audit events will appear here.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
