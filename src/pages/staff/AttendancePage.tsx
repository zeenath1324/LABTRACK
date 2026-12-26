import React, { useMemo, useState } from 'react';
import { CalendarCheck, CheckSquare, Download, Plus, Printer, Search } from 'lucide-react';
import { AppUser, AttendanceRecord, AttendanceStatus, StaffRecord, StudentRecord } from '../../types/models';
import { finalizeDailyAbsences, recordManualAttendance } from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { DEPARTMENTS, exportToCsv, formatDateShort, getCurrentTimeHHMM, getTodayDateKey } from '../../utils/helpers';
import { useToast } from '../../context/ToastContext';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  inputCls,
  InputField,
  KpiMetric,
  Modal,
  PageHeader,
  StatusText,
} from '../../components/ui';

export default function AttendancePage({
  actor,
  attendance,
  students,
  staff,
  onReload,
}: {
  actor: AppUser;
  attendance: AttendanceRecord[];
  students: StudentRecord[];
  staff: StaffRecord[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [dateFilter, setDateFilter] = useState(getTodayDateKey());
  const [viewScope, setViewScope] = useState<'daily' | 'all'>('daily');
  const [personFilter, setPersonFilter] = useState<'all' | 'student' | 'staff'>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [manualOpen, setManualOpen] = useState(false);
  const [personType, setPersonType] = useState<'student' | 'staff'>('student');
  const [personId, setPersonId] = useState('');
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [checkInTime, setCheckInTime] = useState(getCurrentTimeHHMM());
  const [checkOutTime, setCheckOutTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendance.filter((r) => {
      if (viewScope === 'daily' && dateFilter && r.dateKey !== dateFilter) return false;
      if (personFilter !== 'all' && r.personType !== personFilter) return false;
      if (deptFilter !== 'all' && r.department !== deptFilter) return false;
      if (!q) return true;
      return (
        r.personName.toLowerCase().includes(q) ||
        (r.personCode || '').toLowerCase().includes(q) ||
        (r.rfidCardId || '').toLowerCase().includes(q)
      );
    });
  }, [attendance, viewScope, dateFilter, personFilter, deptFilter, search]);

  const metrics = useMemo(() => {
    const total = filtered.length;
    const present = filtered.filter((r) => r.status === 'present' || r.status === 'checked_out').length;
    const late = filtered.filter((r) => r.status === 'late').length;
    const absent = filtered.filter((r) => r.status === 'absent').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, absent, rate };
  }, [filtered]);

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pool = personType === 'student' ? students : staff;
    const person = pool.find((p) => p.id === personId);
    if (!person) {
      pushToast('Select a person', 'error');
      return;
    }
    setSaving(true);
    try {
      await recordManualAttendance({
        personType,
        person,
        dateKey: dateFilter || getTodayDateKey(),
        status,
        checkInTime,
        checkOutTime,
        notes,
        actor,
      });
      pushToast('Attendance saved', 'success', `${person.name} (${status})`);
      setManualOpen(false);
      await onReload();
    } catch (err) {
      pushToast('Save failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizeAbsences = async () => {
    setSaving(true);
    try {
      const targetDate = dateFilter || getTodayDateKey();
      const count = await finalizeDailyAbsences(targetDate, students, attendance, actor);
      pushToast(
        count > 0 ? 'Absences finalized' : 'All students accounted for',
        count > 0 ? 'warning' : 'success',
        count > 0 ? `Marked ${count} missing active student(s) absent for ${targetDate}.` : undefined
      );
      await onReload();
    } catch (err) {
      pushToast('Finalize failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCsv = () => {
    exportToCsv(
      `labtrack-attendance-${viewScope === 'daily' ? dateFilter : 'all'}`,
      filtered.map((r) => ({
        Date: r.dateKey,
        Name: r.personName,
        Code: r.personCode || '',
        Type: r.personType,
        Department: r.department,
        RFID: r.rfidCardId || '',
        CheckIn: r.checkInTime || '',
        CheckOut: r.checkOutTime || '',
        Status: r.status,
        Source: r.source,
      }))
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        subtitle="Track student and staff check-in/out logs, finalize daily absences after sessions close, and export CSV reports."
        actions={
          <>
            <button type="button" onClick={handleCsv} disabled={!filtered.length} className={btnSecondaryCls}>
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
            <button type="button" onClick={() => window.print()} className={`${btnSecondaryCls} no-print`}>
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPersonId(students[0]?.id || '');
                setPersonType('student');
                setCheckInTime(getCurrentTimeHHMM());
                setManualOpen(true);
              }}
              className={btnPrimaryCls}
            >
              <Plus className="h-4 w-4" />
              <span>Manual Entry</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Attendance Rate" value={`${metrics.rate}%`} meta={`${metrics.total} logged record(s)`} accent="teal" />
        <KpiMetric label="Present / Out" value={metrics.present} accent="green" />
        <KpiMetric label="Late Arrivals" value={metrics.late} accent="amber" />
        <KpiMetric label="Finalized Absent" value={metrics.absent} accent={metrics.absent > 0 ? 'red' : 'default'} />
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#101827] border border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={() => setViewScope('daily')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewScope === 'daily' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
            }`}
          >
            Daily View
          </button>
          <button
            type="button"
            onClick={() => setViewScope('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewScope === 'all' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
            }`}
          >
            All Dates
          </button>
        </div>
        {viewScope === 'daily' && (
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className={`${inputCls} lg:w-44 font-mono`}
          />
        )}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, or RFID tag…"
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={personFilter}
          onChange={(e) => setPersonFilter(e.target.value as 'all' | 'student' | 'staff')}
          className={`${inputCls} lg:w-36`}
        >
          <option value="all">All Roles</option>
          <option value="student">Students</option>
          <option value="staff">Staff</option>
        </select>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className={`${inputCls} lg:w-44`}
        >
          <option value="all">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        {viewScope === 'daily' && (
          <button
            type="button"
            onClick={handleFinalizeAbsences}
            disabled={saving || students.length === 0}
            className={btnSecondaryCls}
          >
            <CheckSquare className="h-4 w-4 text-[#F59E0B]" />
            <span>Finalize Absences</span>
          </button>
        )}
      </div>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden print-surface">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<CalendarCheck className="h-5 w-5" />}
              title="No attendance records match"
              description="Scan an RFID badge or create a manual attendance record for this date."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Person</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">RFID</th>
                  <th className="py-3 px-4">Check In</th>
                  <th className="py-3 px-4">Check Out</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.025]">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#CBD5E1] whitespace-nowrap">
                      {formatDateShort(r.dateKey)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#F4F7FB]">{r.personName}</p>
                      <p className="text-xs text-[#8B9AAF] capitalize">
                        {r.personType} · {r.personCode || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{r.department}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#54E8F2]">{r.rfidCardId || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#F4F7FB]">
                      {r.checkInTime || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#CBD5E1]">
                      {r.checkOutTime || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#8B9AAF]">{r.source.replace('_', ' ')}</td>
                    <td className="py-3 px-4"><StatusText status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={manualOpen}
        title="Record Manual Attendance"
        subtitle={`Recording for ${dateFilter || getTodayDateKey()}`}
        onClose={() => setManualOpen(false)}
      >
        <form onSubmit={handleManualSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Role" required>
              <select
                value={personType}
                onChange={(e) => {
                  const next = e.target.value as 'student' | 'staff';
                  setPersonType(next);
                  setPersonId((next === 'student' ? students : staff)[0]?.id || '');
                }}
                className={inputCls}
              >
                <option value="student">Student</option>
                <option value="staff">Staff</option>
              </select>
            </InputField>
            <InputField label="Person" required>
              <select
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                className={inputCls}
                required
              >
                <option value="">Select…</option>
                {(personType === 'student' ? students : staff).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </InputField>
            <InputField label="Status" required>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
                className={inputCls}
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="checked_out">Checked Out</option>
                <option value="absent">Absent</option>
              </select>
            </InputField>
            <InputField label="Check-In Time">
              <input
                type="time"
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </InputField>
            <InputField label="Check-Out Time">
              <input
                type="time"
                value={checkOutTime}
                onChange={(e) => setCheckOutTime(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </InputField>
          </div>
          <InputField label="Notes (optional)">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
              placeholder="Optional remark"
            />
          </InputField>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setManualOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Saving…' : 'Save Attendance'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
