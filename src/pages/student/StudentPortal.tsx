import React, { useMemo } from 'react';
import { Package } from 'lucide-react';
import { AppRoute, AppUser, AttendanceRecord, EquipmentTransaction } from '../../types/models';
import { formatDateShort, isOverdue } from '../../utils/helpers';
import { btnPrimaryCls, EmptyState, KpiMetric, PageHeader, StatusText } from '../../components/ui';

export default function StudentPortal({
  user,
  attendance,
  transactions,
  onNavigate,
}: {
  user: AppUser;
  attendance: AttendanceRecord[];
  transactions: EquipmentTransaction[];
  onNavigate: (r: AppRoute) => void;
}) {
  const stats = useMemo(() => {
    const totalDays = attendance.length;
    const attended = attendance.filter((a) => a.status !== 'absent').length;
    const percentage = totalDays > 0 ? Math.round((attended / totalDays) * 100) : 0;
    const borrowed = transactions.filter((t) =>
      ['issued', 'partial_return', 'overdue'].includes(t.status)
    ).length;
    const overdue = transactions.filter(
      (t) => t.status === 'overdue' || isOverdue(t.expectedReturnDate, t.status)
    ).length;
    return { totalDays, attended, percentage, borrowed, overdue };
  }, [attendance, transactions]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user.displayName}`}
        subtitle={`Student Portal · ${user.email} · ${user.department || 'General Department'}`}
        actions={
          <button type="button" onClick={() => onNavigate('equipment')} className={btnPrimaryCls}>
            <Package className="h-4 w-4" />
            <span>Request Equipment</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric
          label="Attendance Rate"
          value={`${stats.percentage}%`}
          meta={`${stats.attended} of ${stats.totalDays} logged days`}
          accent="teal"
        />
        <KpiMetric
          label="Active Borrowed Items"
          value={stats.borrowed}
          meta="Currently checked out"
        />
        <KpiMetric
          label="Overdue Equipment"
          value={stats.overdue}
          meta={stats.overdue > 0 ? 'Return immediately' : 'Clear standing'}
          accent={stats.overdue > 0 ? 'red' : 'green'}
        />
        <KpiMetric
          label="Total Transactions"
          value={transactions.length}
          meta="Requests & history"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB]">My Borrowed Equipment</h2>
          </div>
          {transactions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No equipment transactions yet"
                description="Browse the lab inventory to submit a borrowing request for approval."
                action={
                  <button type="button" onClick={() => onNavigate('equipment')} className={btnPrimaryCls}>
                    Browse Catalog
                  </button>
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {transactions.map((tx) => (
                <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F4F7FB] truncate">{tx.equipmentName}</p>
                    <p className="text-xs text-[#8B9AAF] tabular-nums">
                      {tx.txCode} · Qty {tx.quantity} · Due {formatDateShort(tx.expectedReturnDate)}
                    </p>
                  </div>
                  <StatusText status={isOverdue(tx.expectedReturnDate, tx.status) ? 'overdue' : tx.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB]">My Attendance History</h2>
          </div>
          {attendance.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No attendance logs linked yet"
                description="Ask lab staff to link your Firebase account UID to your student profile and RFID card."
              />
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {attendance.map((rec) => (
                <div key={rec.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#F4F7FB] tabular-nums">
                      {formatDateShort(rec.dateKey)}
                    </p>
                    <p className="text-xs text-[#8B9AAF] tabular-nums">
                      In: {rec.checkInTime || '—'} · Out: {rec.checkOutTime || '—'}
                    </p>
                  </div>
                  <StatusText status={rec.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
