import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  AppUser,
  AttendanceRecord,
  EquipmentTransaction,
  StudentRecord,
} from '../../types/models';
import {
  assignRfidCard,
  deleteStudentRecord,
  saveStudent,
  toggleStudentStatus,
  uploadLabImage,
} from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { DEPARTMENTS, formatDateShort, validateEmail } from '../../utils/helpers';
import { useToast } from '../../context/ToastContext';
import {
  btnGhostCls,
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  inputCls,
  InputField,
  Modal,
  PageHeader,
  StatusText,
} from '../../components/ui';

export default function StudentsPage({
  actor,
  students,
  attendance,
  transactions,
  onReload,
}: {
  actor: AppUser;
  students: StudentRecord[];
  attendance: AttendanceRecord[];
  transactions: EquipmentTransaction[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'department'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [viewing, setViewing] = useState<StudentRecord | null>(null);
  const [rfidTarget, setRfidTarget] = useState<StudentRecord | null>(null);
  const [rfidInput, setRfidInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    studentCode: '',
    name: '',
    email: '',
    phone: '',
    department: DEPARTMENTS[0],
    year: '1st Year',
    section: 'A',
    photoUrl: '',
    rfidCardId: '',
    status: 'active' as 'active' | 'inactive',
    linkedUid: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      studentCode: `CS26-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      email: '',
      phone: '',
      department: DEPARTMENTS[0],
      year: '1st Year',
      section: 'A',
      photoUrl: '',
      rfidCardId: '',
      status: 'active',
      linkedUid: '',
    });
    setFormOpen(true);
  };

  const openEdit = (s: StudentRecord) => {
    setEditing(s);
    setForm({
      studentCode: s.studentCode,
      name: s.name,
      email: s.email,
      phone: s.phone || '',
      department: s.department,
      year: s.year,
      section: s.section,
      photoUrl: s.photoUrl || '',
      rfidCardId: s.rfidCardId || '',
      status: s.status,
      linkedUid: s.linkedUid || '',
    });
    setFormOpen(true);
  };

  const handlePhotoUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadLabImage(file, 'profiles/students', editing?.id || form.studentCode || 'new');
      setForm((prev) => ({ ...prev, photoUrl: url }));
      pushToast('Image uploaded', 'success');
    } catch (err) {
      pushToast('Upload unavailable', 'warning', extractFriendlyError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      pushToast('Validation error', 'error', 'Student name must be at least 2 characters.');
      return;
    }
    if (!validateEmail(form.email)) {
      pushToast('Validation error', 'error', 'Provide a valid email address.');
      return;
    }
    setSaving(true);
    try {
      await saveStudent(form, editing?.id || null, actor);
      pushToast(editing ? 'Student updated' : 'Student added', 'success', form.name);
      setFormOpen(false);
      await onReload();
    } catch (err) {
      pushToast('Failed to save student', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignRfid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfidTarget) return;
    setSaving(true);
    try {
      await assignRfidCard({
        rawTag: rfidInput,
        ownerType: 'student',
        ownerId: rfidTarget.id,
        ownerCode: rfidTarget.studentCode,
        ownerName: rfidTarget.name,
        department: rfidTarget.department,
        linkedUid: rfidTarget.linkedUid,
        actor,
      });
      pushToast('RFID card assigned', 'success', `${rfidInput.toUpperCase()} linked to ${rfidTarget.name}`);
      setRfidTarget(null);
      setRfidInput('');
      await onReload();
    } catch (err) {
      pushToast('RFID assignment failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (deptFilter !== 'all' && s.department !== deptFilter) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          (s.rfidCardId || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'code') return a.studentCode.localeCompare(b.studentCode);
        if (sortBy === 'department') return a.department.localeCompare(b.department);
        return a.name.localeCompare(b.name);
      });
  }, [students, search, deptFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const studentAttHistory = viewing ? attendance.filter((a) => a.personId === viewing.id) : [];
  const studentTxHistory = viewing ? transactions.filter((t) => t.studentId === viewing.id) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Directory"
        subtitle="Manage student accounts, RFID badge links, attendance history, and borrowing records."
        actions={
          <button type="button" onClick={openNew} className={btnPrimaryCls}>
            <Plus className="h-4 w-4" />
            <span>Add Student</span>
          </button>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by name, student ID, email, or RFID tag…"
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
          className={`${inputCls} md:w-48`}
        >
          <option value="all">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className={`${inputCls} md:w-36`}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'code' | 'department')}
          className={`${inputCls} md:w-40`}
        >
          <option value="name">Sort: Name</option>
          <option value="code">Sort: ID Code</option>
          <option value="department">Sort: Dept</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching students"
              description="Add a new student or broaden your search and department filters."
              action={
                <button type="button" onClick={openNew} className={btnPrimaryCls}>
                  <Plus className="h-4 w-4" />
                  <span>Add Student</span>
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Year / Section</th>
                  <th className="py-3 px-4">RFID Tag</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {paged.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.name}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-lg bg-[#101827] text-[#19D3C5] flex items-center justify-center text-xs font-semibold shrink-0">
                            {s.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-[#F4F7FB] truncate">{s.name}</p>
                          <p className="text-xs text-[#8B9AAF] font-mono tabular-nums truncate">
                            {s.studentCode} · {s.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{s.department}</td>
                    <td className="py-3 px-4 text-[#8B9AAF] whitespace-nowrap">
                      {s.year} · Sec {s.section}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                      {s.rfidCardId ? (
                        <span className="text-[#54E8F2]">{s.rfidCardId}</span>
                      ) : (
                        <span className="text-[#64748B]">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText status={s.status} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(s)}
                          title="View profile"
                          className={btnGhostCls}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setRfidTarget(s); setRfidInput(s.rfidCardId || ''); }}
                          title="Assign RFID"
                          className={btnGhostCls}
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          title="Edit student"
                          className={btnGhostCls}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await toggleStudentStatus(s, actor);
                              pushToast('Status updated', 'info', `${s.name} is now ${s.status === 'active' ? 'inactive' : 'active'}`);
                              await onReload();
                            } catch (err) {
                              pushToast('Update failed', 'error', extractFriendlyError(err));
                            }
                          }}
                          title={s.status === 'active' ? 'Deactivate' : 'Activate'}
                          className={btnGhostCls}
                        >
                          {s.status === 'active' ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        </button>
                        {actor.role === 'admin' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteStudentRecord(s, actor);
                                pushToast('Student removed', 'success', s.name);
                                await onReload();
                              } catch (err) {
                                pushToast('Delete failed', 'error', extractFriendlyError(err));
                              }
                            }}
                            title="Delete student"
                            className="inline-flex items-center justify-center rounded-lg px-2 py-1.5 text-[#8B9AAF] hover:text-[#EF4444] hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > pageSize && (
          <div className="px-4 py-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-[#8B9AAF]">
            <span className="tabular-nums">
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className={btnSecondaryCls}
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className={btnSecondaryCls}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        title={editing ? 'Edit Student' : 'Add New Student'}
        subtitle="Changes persist directly to Firestore."
        onClose={() => setFormOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Student ID" required>
              <input
                type="text"
                value={form.studentCode}
                onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
                className={`${inputCls} font-mono`}
                required
              />
            </InputField>
            <InputField label="Full Name" required>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
                required
              />
            </InputField>
            <InputField label="Email" required>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
                required
              />
            </InputField>
            <InputField label="Phone">
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
                placeholder="+1 555-0100"
              />
            </InputField>
            <InputField label="Department" required>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className={inputCls}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </InputField>
            <div className="grid grid-cols-2 gap-3">
              <InputField label="Year" required>
                <select
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                  className={inputCls}
                >
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>4th Year</option>
                  <option>Postgrad</option>
                </select>
              </InputField>
              <InputField label="Section" required>
                <input
                  type="text"
                  value={form.section}
                  onChange={(e) => setForm({ ...form, section: e.target.value })}
                  className={inputCls}
                  maxLength={10}
                />
              </InputField>
            </div>
            <InputField label="Status">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
                className={inputCls}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </InputField>
            <InputField label="Linked Auth UID (optional)">
              <input
                type="text"
                value={form.linkedUid}
                onChange={(e) => setForm({ ...form, linkedUid: e.target.value })}
                className={`${inputCls} font-mono`}
                placeholder="Firebase Auth UID"
              />
            </InputField>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#101827] border border-white/[0.07] p-3">
            <span className="text-xs text-[#8B9AAF] truncate">
              {form.photoUrl ? 'Profile image attached' : 'Optional profile photo (max 5 MB)'}
            </span>
            <label className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading…' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className={btnPrimaryCls}>
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign RFID Modal */}
      <Modal
        open={Boolean(rfidTarget)}
        title="Assign RFID Card"
        subtitle={rfidTarget ? `Link a unique simulated RFID badge to ${rfidTarget.name}` : undefined}
        onClose={() => setRfidTarget(null)}
      >
        <form onSubmit={handleAssignRfid} className="space-y-4">
          <InputField label="RFID Card UID" required>
            <input
              type="text"
              value={rfidInput}
              onChange={(e) => setRfidInput(e.target.value.toUpperCase())}
              placeholder="e.g. RF-104299"
              className={`${inputCls} font-mono`}
              required
            />
          </InputField>
          <p className="text-xs text-[#8B9AAF]">
            Duplicate active assignments across different users are automatically prevented by a Firestore transaction.
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRfidTarget(null)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Assigning…' : 'Assign Card'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Profile Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        title={viewing?.name || 'Student Profile'}
        subtitle={viewing ? `${viewing.studentCode} · ${viewing.department} · ${viewing.year} Sec ${viewing.section}` : undefined}
        onClose={() => setViewing(null)}
        maxWidth="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pb-4 border-b border-white/[0.07]">
              <div>
                <p className="text-[#8B9AAF]">Email</p>
                <p className="mt-1 text-[#F4F7FB] truncate">{viewing.email}</p>
              </div>
              <div>
                <p className="text-[#8B9AAF]">Phone</p>
                <p className="mt-1 text-[#F4F7FB]">{viewing.phone || '—'}</p>
              </div>
              <div>
                <p className="text-[#8B9AAF]">RFID Tag</p>
                <p className="mt-1 font-mono text-[#54E8F2]">{viewing.rfidCardId || 'Unassigned'}</p>
              </div>
              <div>
                <p className="text-[#8B9AAF]">Status</p>
                <div className="mt-1"><StatusText status={viewing.status} /></div>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-[#F4F7FB] mb-2">
                Attendance History ({studentAttHistory.length})
              </h3>
              <div className="rounded-lg bg-[#101827] border border-white/[0.06] divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                {studentAttHistory.map((a) => (
                  <div key={a.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="tabular-nums text-[#CBD5E1]">
                      {formatDateShort(a.dateKey)} · In {a.checkInTime || '—'} / Out {a.checkOutTime || '—'}
                    </span>
                    <StatusText status={a.status} />
                  </div>
                ))}
                {studentAttHistory.length === 0 && (
                  <p className="px-4 py-5 text-xs text-[#64748B] text-center">No attendance records yet.</p>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-[#F4F7FB] mb-2">
                Equipment Borrowing History ({studentTxHistory.length})
              </h3>
              <div className="rounded-lg bg-[#101827] border border-white/[0.06] divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                {studentTxHistory.map((t) => (
                  <div key={t.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#CBD5E1]">
                      {t.equipmentName} · Qty {t.quantity} · Due {t.expectedReturnDate}
                    </span>
                    <StatusText status={t.status} />
                  </div>
                ))}
                {studentTxHistory.length === 0 && (
                  <p className="px-4 py-5 text-xs text-[#64748B] text-center">No borrowing history yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
