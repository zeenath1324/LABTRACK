import React, { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Plus, Search, Unlink } from 'lucide-react';
import { AppUser, RfidCardRecord, StaffRecord, StudentRecord } from '../../types/models';
import { assignRfidCard, updateRfidStatus } from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { formatTimestamp } from '../../utils/helpers';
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

export default function RfidCardsPage({
  actor,
  cards,
  students,
  staff,
  onReload,
}: {
  actor: AppUser;
  cards: RfidCardRecord[];
  students: StudentRecord[];
  staff: StaffRecord[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignOpen, setAssignOpen] = useState(false);
  const [ownerType, setOwnerType] = useState<'student' | 'staff'>('student');
  const [ownerId, setOwnerId] = useState('');
  const [uidTag, setUidTag] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.uidTag.toLowerCase().includes(q) ||
        (c.ownerName || '').toLowerCase().includes(q) ||
        (c.department || '').toLowerCase().includes(q)
      );
    });
  }, [cards, search, statusFilter]);

  const peopleList = ownerType === 'student' ? students : staff;

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const person = peopleList.find((p) => p.id === ownerId);
    if (!person) {
      pushToast('Select a person', 'error', 'Choose a registered student or staff member.');
      return;
    }
    setSaving(true);
    try {
      await assignRfidCard({
        rawTag: uidTag,
        ownerType,
        ownerId: person.id,
        ownerCode: 'studentCode' in person ? person.studentCode : person.staffCode,
        ownerName: person.name,
        department: person.department,
        linkedUid: person.linkedUid,
        notes,
        actor,
      });
      pushToast('Card assigned', 'success', `${uidTag.toUpperCase()} linked to ${person.name}`);
      setAssignOpen(false);
      setUidTag('');
      setNotes('');
      await onReload();
    } catch (err) {
      pushToast('Assignment blocked', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="RFID Card Registry"
        subtitle="Assign, block, activate, and audit simulated RFID badges. Duplicate active IDs are rejected atomically."
        actions={
          <button
            type="button"
            onClick={() => {
              setOwnerId(students[0]?.id || '');
              setOwnerType('student');
              setUidTag(`RF-${Math.floor(100000 + Math.random() * 899999)}`);
              setAssignOpen(true);
            }}
            className={btnPrimaryCls}
          >
            <Plus className="h-4 w-4" />
            <span>Assign RFID Card</span>
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search card UID, owner, or department…"
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${inputCls} sm:w-44`}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
          <option value="unassigned">Unassigned</option>
        </select>
      </div>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No RFID cards found"
              description="Assign a simulated RFID card ID to any registered student or staff member."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">Card UID</th>
                  <th className="py-3 px-4">Assigned Owner</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Scans</th>
                  <th className="py-3 px-4">Last Scan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((c) => (
                  <tr key={c.cardId} className="hover:bg-white/[0.025]">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#54E8F2]">
                      {c.uidTag}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#F4F7FB]">{c.ownerName || 'Unassigned'}</p>
                      <p className="text-xs text-[#8B9AAF] capitalize">
                        {c.ownerType} {c.ownerCode ? `· ${c.ownerCode}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1]">{c.department || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#CBD5E1]">{c.scanCount}</td>
                    <td className="py-3 px-4 text-xs text-[#8B9AAF] tabular-nums">
                      {c.lastScanAt ? formatTimestamp(c.lastScanAt) : 'Never'}
                    </td>
                    <td className="py-3 px-4"><StatusText status={c.status} /></td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {c.status !== 'active' && c.ownerId && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateRfidStatus(c, 'active', actor);
                                pushToast('Card activated', 'success', c.uidTag);
                                await onReload();
                              } catch (err) {
                                pushToast('Update failed', 'error', extractFriendlyError(err));
                              }
                            }}
                            className={btnGhostCls}
                            title="Activate card"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" />
                            <span>Activate</span>
                          </button>
                        )}
                        {c.status === 'active' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateRfidStatus(c, 'blocked', actor);
                                pushToast('Card blocked', 'warning', c.uidTag);
                                await onReload();
                              } catch (err) {
                                pushToast('Update failed', 'error', extractFriendlyError(err));
                              }
                            }}
                            className={btnGhostCls}
                            title="Block card"
                          >
                            <Ban className="h-3.5 w-3.5 text-[#EF4444]" />
                            <span>Block</span>
                          </button>
                        )}
                        {c.ownerId && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await updateRfidStatus(c, 'unassigned', actor);
                                pushToast('Card unassigned', 'info', c.uidTag);
                                await onReload();
                              } catch (err) {
                                pushToast('Update failed', 'error', extractFriendlyError(err));
                              }
                            }}
                            className={btnGhostCls}
                            title="Unassign card"
                          >
                            <Unlink className="h-3.5 w-3.5" />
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
      </div>

      <Modal
        open={assignOpen}
        title="Assign RFID Card"
        subtitle="Unique UID enforced at the Firestore document key level."
        onClose={() => setAssignOpen(false)}
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <InputField label="RFID Card UID" required>
            <input
              type="text"
              value={uidTag}
              onChange={(e) => setUidTag(e.target.value.toUpperCase())}
              className={`${inputCls} font-mono`}
              placeholder="RF-104299"
              required
            />
          </InputField>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Owner Type" required>
              <select
                value={ownerType}
                onChange={(e) => {
                  const next = e.target.value as 'student' | 'staff';
                  setOwnerType(next);
                  setOwnerId((next === 'student' ? students : staff)[0]?.id || '');
                }}
                className={inputCls}
              >
                <option value="student">Student</option>
                <option value="staff">Staff</option>
              </select>
            </InputField>
            <InputField label="Registered Person" required>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className={inputCls}
                required
              >
                <option value="">Select person…</option>
                {peopleList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({'studentCode' in p ? p.studentCode : p.staffCode})
                  </option>
                ))}
              </select>
            </InputField>
          </div>
          <InputField label="Notes (optional)">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
              placeholder="Issued batch or remarks"
            />
          </InputField>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setAssignOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Assigning…' : 'Assign Card'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
