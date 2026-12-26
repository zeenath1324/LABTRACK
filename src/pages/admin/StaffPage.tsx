import React, { useState } from 'react';
import { CreditCard, Edit3, Plus, Shield, Upload, UserCheck, UserX } from 'lucide-react';
import { AppUser, StaffRecord, UserRole } from '../../types/models';
import {
  assignRfidCard,
  saveStaff,
  toggleStaffStatus,
  updateUserRoleAndStatus,
  uploadLabImage,
} from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { DEPARTMENTS, STAFF_PERMISSIONS, validateEmail } from '../../utils/helpers';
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

export default function StaffPage({
  actor,
  staff,
  users,
  onReload,
}: {
  actor: AppUser;
  staff: StaffRecord[];
  users: AppUser[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'directory' | 'accounts'>('directory');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [rfidTarget, setRfidTarget] = useState<StaffRecord | null>(null);
  const [rfidInput, setRfidInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    staffCode: '',
    name: '',
    email: '',
    phone: '',
    department: DEPARTMENTS[0],
    designation: 'Lab Instructor',
    photoUrl: '',
    rfidCardId: '',
    permissions: ['rfid_scan', 'attendance_manage', 'equipment_issue', 'equipment_return'],
    status: 'active' as 'active' | 'inactive',
    linkedUid: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      staffCode: `FAC-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      email: '',
      phone: '',
      department: DEPARTMENTS[0],
      designation: 'Lab Instructor',
      photoUrl: '',
      rfidCardId: '',
      permissions: ['rfid_scan', 'attendance_manage', 'equipment_issue', 'equipment_return'],
      status: 'active',
      linkedUid: '',
    });
    setFormOpen(true);
  };

  const openEdit = (s: StaffRecord) => {
    setEditing(s);
    setForm({
      staffCode: s.staffCode,
      name: s.name,
      email: s.email,
      phone: s.phone || '',
      department: s.department,
      designation: s.designation,
      photoUrl: s.photoUrl || '',
      rfidCardId: s.rfidCardId || '',
      permissions: s.permissions || [],
      status: s.status,
      linkedUid: s.linkedUid || '',
    });
    setFormOpen(true);
  };

  const togglePerm = (perm: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEmail(form.email)) {
      pushToast('Validation error', 'error', 'Enter a valid email address.');
      return;
    }
    setSaving(true);
    try {
      await saveStaff(form, editing?.id || null, actor);
      pushToast(editing ? 'Staff updated' : 'Staff member added', 'success', form.name);
      setFormOpen(false);
      await onReload();
    } catch (err) {
      pushToast('Save failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (u: AppUser, nextRole: UserRole) => {
    if (u.uid === actor.uid && nextRole !== 'admin') {
      pushToast('Action blocked', 'warning', 'You cannot remove your own admin role.');
      return;
    }
    try {
      await updateUserRoleAndStatus(u.uid, nextRole, u.status, actor);
      pushToast('Role updated', 'success', `${u.displayName} is now ${nextRole}`);
      await onReload();
    } catch (err) {
      pushToast('Role update failed', 'error', extractFriendlyError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Role Management"
        subtitle="Control laboratory instructors, operational permissions, RFID cards, and Firebase account roles."
        actions={
          <button type="button" onClick={openNew} className={btnPrimaryCls}>
            <Plus className="h-4 w-4" />
            <span>Add Staff</span>
          </button>
        }
      />

      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#101827] border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'directory' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF] hover:text-[#F4F7FB]'
          }`}
        >
          Staff Directory ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('accounts')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'accounts' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF] hover:text-[#F4F7FB]'
          }`}
        >
          Auth Roles ({users.length})
        </button>
      </div>

      {tab === 'directory' ? (
        <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          {staff.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No staff records yet"
                description="Add faculty or lab technicians to assign badges and operational permissions."
                action={
                  <button type="button" onClick={openNew} className={btnPrimaryCls}>
                    <Plus className="h-4 w-4" />
                    <span>Add Staff</span>
                  </button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Permissions</th>
                    <th className="py-3 px-4">RFID Tag</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {staff.map((s) => (
                    <tr key={s.id} className="hover:bg-white/[0.025]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#F4F7FB]">{s.name}</p>
                        <p className="text-xs text-[#8B9AAF] font-mono">
                          {s.staffCode} · {s.designation}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{s.department}</td>
                      <td className="py-3 px-4 text-xs text-[#8B9AAF]">
                        {s.permissions.length} authorized module(s)
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#54E8F2]">
                        {s.rfidCardId || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4"><StatusText status={s.status} /></td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => { setRfidTarget(s); setRfidInput(s.rfidCardId || ''); }}
                            className={btnGhostCls}
                            title="Assign RFID"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => openEdit(s)} className={btnGhostCls} title="Edit">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await toggleStaffStatus(s, actor);
                                pushToast('Status updated', 'info', s.name);
                                await onReload();
                              } catch (err) {
                                pushToast('Update failed', 'error', extractFriendlyError(err));
                              }
                            }}
                            className={btnGhostCls}
                            title="Toggle status"
                          >
                            {s.status === 'active' ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center gap-2 text-xs text-[#8B9AAF]">
            <Shield className="h-4 w-4 text-[#19D3C5]" />
            <span>Only administrators can elevate Firebase Auth accounts to staff or admin roles.</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">Account</th>
                  <th className="py-3 px-4">UID</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Assigned Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#F4F7FB]">{u.displayName}</p>
                      <p className="text-xs text-[#8B9AAF]">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{u.uid.slice(0, 14)}…</td>
                    <td className="py-3 px-4"><StatusText status={u.status} /></td>
                    <td className="py-3 px-4 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        className="rounded-lg bg-[#101827] border border-white/[0.1] px-3 py-1.5 text-xs text-[#F4F7FB]"
                      >
                        <option value="student">Student</option>
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Staff Modal */}
      <Modal
        open={formOpen}
        title={editing ? 'Edit Staff Member' : 'Add Staff Member'}
        onClose={() => setFormOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Staff Code" required>
              <input
                type="text"
                value={form.staffCode}
                onChange={(e) => setForm({ ...form, staffCode: e.target.value })}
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
            <InputField label="Designation" required>
              <input
                type="text"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className={inputCls}
                required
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
            <InputField label="Linked Auth UID (optional)">
              <input
                type="text"
                value={form.linkedUid}
                onChange={(e) => setForm({ ...form, linkedUid: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </InputField>
          </div>

          <div>
            <p className="text-xs font-medium text-[#CBD5E1] mb-2">Authorized Permissions</p>
            <div className="grid grid-cols-2 gap-2">
              {STAFF_PERMISSIONS.map((perm) => (
                <label
                  key={perm}
                  className="flex items-center gap-2 rounded-lg bg-[#101827] border border-white/[0.07] px-3 py-2 text-xs text-[#CBD5E1] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(perm)}
                    onChange={() => togglePerm(perm)}
                    className="accent-[#19D3C5]"
                  />
                  <span>{perm.replace(/_/g, ' ')}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#101827] border border-white/[0.07] p-3">
            <span className="text-xs text-[#8B9AAF]">{form.photoUrl ? 'Photo uploaded' : 'Optional photo'}</span>
            <label className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading…' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const url = await uploadLabImage(file, 'profiles/staff', editing?.id || form.staffCode || 'new');
                    setForm((prev) => ({ ...prev, photoUrl: url }));
                  } catch (err) {
                    pushToast('Upload unavailable', 'warning', extractFriendlyError(err));
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className={btnPrimaryCls}>
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Staff'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rfidTarget)}
        title="Assign Staff RFID Badge"
        subtitle={rfidTarget ? `Assign to ${rfidTarget.name}` : undefined}
        onClose={() => setRfidTarget(null)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rfidTarget) return;
            setSaving(true);
            try {
              await assignRfidCard({
                rawTag: rfidInput,
                ownerType: 'staff',
                ownerId: rfidTarget.id,
                ownerCode: rfidTarget.staffCode,
                ownerName: rfidTarget.name,
                department: rfidTarget.department,
                linkedUid: rfidTarget.linkedUid,
                actor,
              });
              pushToast('Badge assigned', 'success', rfidInput.toUpperCase());
              setRfidTarget(null);
              await onReload();
            } catch (err) {
              pushToast('Assignment failed', 'error', extractFriendlyError(err));
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <InputField label="RFID Card UID" required>
            <input
              type="text"
              value={rfidInput}
              onChange={(e) => setRfidInput(e.target.value.toUpperCase())}
              className={`${inputCls} font-mono`}
              placeholder="e.g. RF-900201"
              required
            />
          </InputField>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRfidTarget(null)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              Assign Badge
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
