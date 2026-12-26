import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { AttendanceRecord, EquipmentRecord, EquipmentTransaction } from '../../types/models';
import { DEPARTMENTS, exportToCsv, formatDateShort, isOverdue } from '../../utils/helpers';
import { btnSecondaryCls, EmptyState, KpiMetric, PageHeader, StatusText } from '../../components/ui';

type ReportTab = 'attendance' | 'inventory' | 'transactions' | 'overdue';

export default function ReportsPage({
  attendance,
  equipment,
  transactions,
}: {
  attendance: AttendanceRecord[];
  equipment: EquipmentRecord[];
  transactions: EquipmentTransaction[];
}) {
  const [tab, setTab] = useState<ReportTab>('attendance');
  const [deptFilter, setDeptFilter] = useState('all');

  const filteredAtt = useMemo(
    () => attendance.filter((a) => deptFilter === 'all' || a.department === deptFilter),
    [attendance, deptFilter]
  );

  const filteredTx = useMemo(
    () => transactions.filter((t) => deptFilter === 'all' || t.department === deptFilter),
    [transactions, deptFilter]
  );

  const overdueTx = useMemo(
    () => filteredTx.filter((t) => t.status === 'overdue' || isOverdue(t.expectedReturnDate, t.status)),
    [filteredTx]
  );

  const deptAttendanceChart = useMemo(() => {
    const map = new Map<string, { dept: string; present: number; late: number; absent: number }>();
    for (const a of filteredAtt) {
      const cur = map.get(a.department) || { dept: a.department.split(' ')[0], present: 0, late: 0, absent: 0 };
      if (a.status === 'present' || a.status === 'checked_out') cur.present += 1;
      else if (a.status === 'late') cur.late += 1;
      else if (a.status === 'absent') cur.absent += 1;
      map.set(a.department, cur);
    }
    return Array.from(map.values());
  }, [filteredAtt]);

  const utilizationRate = useMemo(() => {
    const total = equipment.reduce((s, e) => s + e.totalQty, 0);
    const borrowed = equipment.reduce((s, e) => s + e.borrowedQty, 0);
    return total > 0 ? Math.round((borrowed / total) * 100) : 0;
  }, [equipment]);

  const handleExport = () => {
    if (tab === 'attendance') {
      exportToCsv(
        'labtrack-attendance-report',
        filteredAtt.map((a) => ({
          Date: a.dateKey,
          Name: a.personName,
          Role: a.personType,
          Department: a.department,
          CheckIn: a.checkInTime || '',
          CheckOut: a.checkOutTime || '',
          Status: a.status,
        }))
      );
    } else if (tab === 'inventory') {
      exportToCsv(
        'labtrack-inventory-report',
        equipment.map((e) => ({
          AssetCode: e.assetCode,
          Name: e.name,
          Category: e.category,
          Total: e.totalQty,
          Available: e.availableQty,
          Borrowed: e.borrowedQty,
          Damaged: e.damagedQty,
          Status: e.maintenanceStatus,
        }))
      );
    } else {
      const rows = tab === 'overdue' ? overdueTx : filteredTx;
      exportToCsv(
        `labtrack-${tab}-report`,
        rows.map((t) => ({
          TxCode: t.txCode,
          Equipment: t.equipmentName,
          Student: t.studentName,
          Department: t.department || '',
          Quantity: t.quantity,
          Returned: t.returnedQty,
          DueDate: t.expectedReturnDate,
          Status: t.status,
        }))
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Department-filtered attendance summaries, equipment utilization metrics, overdue audits, and CSV/print exports."
        actions={
          <>
            <button type="button" onClick={handleExport} className={btnSecondaryCls}>
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
            <button type="button" onClick={() => window.print()} className={`${btnSecondaryCls} no-print`}>
              <Printer className="h-4 w-4" />
              <span>Print Report</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Attendance Logs" value={filteredAtt.length} />
        <KpiMetric label="Inventory Utilization" value={`${utilizationRate}%`} accent="teal" />
        <KpiMetric label="Total Transactions" value={filteredTx.length} />
        <KpiMetric label="Overdue Loans" value={overdueTx.length} accent={overdueTx.length > 0 ? 'red' : 'green'} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#101827] border border-white/[0.07] overflow-x-auto">
          {(['attendance', 'inventory', 'transactions', 'overdue'] as ReportTab[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap cursor-pointer ${
                tab === id ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
              }`}
            >
              {id}
            </button>
          ))}
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg bg-[#101827] border border-white/[0.1] px-3.5 py-2 text-xs text-[#F4F7FB]"
        >
          <option value="all">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      {deptAttendanceChart.length > 0 && tab === 'attendance' && (
        <div className="rounded-xl bg-[#172336] border border-white/[0.07] p-6 print-surface">
          <h2 className="font-display text-base font-semibold text-[#F4F7FB] mb-4">
            Attendance Breakdown by Department
          </h2>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptAttendanceChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="dept" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101827',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="present" name="Present / Out" fill="#19D3C5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="late" name="Late" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="absent" name="Absent" fill="#EF4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden print-surface">
        {tab === 'attendance' && (
          filteredAtt.length === 0 ? (
            <div className="p-6"><EmptyState title="No attendance data" description="Adjust filters or record attendance." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">In / Out</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filteredAtt.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums">{formatDateShort(a.dateKey)}</td>
                      <td className="py-3 px-4 font-medium">{a.personName}</td>
                      <td className="py-3 px-4 capitalize text-[#8B9AAF]">{a.personType}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{a.department}</td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#8B9AAF]">
                        {a.checkInTime || '—'} / {a.checkOutTime || '—'}
                      </td>
                      <td className="py-3 px-4"><StatusText status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'inventory' && (
          equipment.length === 0 ? (
            <div className="p-6"><EmptyState title="No inventory items" description="Add equipment to generate inventory reports." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                    <th className="py-3 px-4">Asset</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Available</th>
                    <th className="py-3 px-4 text-right">Borrowed</th>
                    <th className="py-3 px-4 text-right">Damaged</th>
                    <th className="py-3 px-4">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {equipment.map((e) => (
                    <tr key={e.id}>
                      <td className="py-3 px-4">
                        <p className="font-medium">{e.name}</p>
                        <p className="text-xs font-mono text-[#54E8F2]">{e.assetCode}</p>
                      </td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{e.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{e.totalQty}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#19D3C5]">{e.availableQty}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{e.borrowedQty}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#EF4444]">{e.damagedQty}</td>
                      <td className="py-3 px-4"><StatusText status={e.maintenanceStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {(tab === 'transactions' || tab === 'overdue') && (
          (tab === 'overdue' ? overdueTx : filteredTx).length === 0 ? (
            <div className="p-6"><EmptyState title="No matching transactions" description="All records are clean." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                    <th className="py-3 px-4">TX Code</th>
                    <th className="py-3 px-4">Equipment</th>
                    <th className="py-3 px-4">Borrower</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4">Due</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {(tab === 'overdue' ? overdueTx : filteredTx).map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 px-4 font-mono text-xs text-[#54E8F2]">{t.txCode}</td>
                      <td className="py-3 px-4 font-medium">{t.equipmentName}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{t.studentName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{t.quantity}</td>
                      <td className="py-3 px-4 text-xs tabular-nums">{formatDateShort(t.expectedReturnDate)}</td>
                      <td className="py-3 px-4">
                        <StatusText status={isOverdue(t.expectedReturnDate, t.status) ? 'overdue' : t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}
