import React, { useMemo, useState } from 'react';
import { Check, Plus, Radio, Search, X } from 'lucide-react';
import {
  AppUser,
  EquipmentRecord,
  EquipmentTransaction,
  RfidCardRecord,
  StudentRecord,
} from '../../types/models';
import {
  approveOrRejectTransaction,
  submitEquipmentRequestOrIssue,
} from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { addDaysDateKey, formatDateShort, isOverdue } from '../../utils/helpers';
import { useToast } from '../../context/ToastContext';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  EmptyState,
  inputCls,
  InputField,
  Modal,
  PageHeader,
  StatusText,
} from '../../components/ui';

export default function TransactionsPage({
  actor,
  transactions,
  equipment,
  students,
  cards,
  defaultBorrowDays,
  onReload,
}: {
  actor: AppUser;
  transactions: EquipmentTransaction[];
  equipment: EquipmentRecord[];
  students: StudentRecord[];
  cards: RfidCardRecord[];
  defaultBorrowDays: number;
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [issueOpen, setIssueOpen] = useState(false);

  const [rfidLookup, setRfidLookup] = useState('');
  const [studentId, setStudentId] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [returnDate, setReturnDate] = useState(addDaysDateKey(defaultBorrowDays));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const lookupByRfid = () => {
    const tag = rfidLookup.trim().toUpperCase();
    const card = cards.find((c) => c.uidTag === tag && c.ownerType === 'student');
    if (!card || !card.ownerId) {
      pushToast('RFID lookup failed', 'warning', `No active student badge matched ${tag}`);
      return;
    }
    if (card.status === 'blocked') {
      pushToast('Badge blocked', 'error', 'Cannot issue equipment to a blocked RFID badge.');
      return;
    }
    setStudentId(card.ownerId);
    pushToast('Student identified', 'success', card.ownerName || tag);
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === studentId);
    const eq = equipment.find((x) => x.id === equipmentId);
    if (!stu || !eq) {
      pushToast('Select student and equipment', 'error');
      return;
    }
    setSaving(true);
    try {
      await submitEquipmentRequestOrIssue({
        equipment: eq,
        studentId: stu.id,
        studentCode: stu.studentCode,
        studentName: stu.name,
        department: stu.department,
        rfidCardId: stu.rfidCardId,
        linkedUid: stu.linkedUid,
        quantity,
        expectedReturnDate: returnDate,
        notes,
        directIssue: true,
        actor,
      });
      pushToast('Equipment issued', 'success', `${quantity}x ${eq.name} issued to ${stu.name}`);
      setIssueOpen(false);
      setNotes('');
      setRfidLookup('');
      await onReload();
    } catch (err) {
      pushToast('Issue failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (tx: EquipmentTransaction, decision: 'approve_and_issue' | 'reject') => {
    setSaving(true);
    try {
      await approveOrRejectTransaction(tx, decision, actor);
      pushToast(
        decision === 'reject' ? 'Request rejected' : 'Approved & issued',
        decision === 'reject' ? 'info' : 'success',
        `${tx.equipmentName} · ${tx.studentName}`
      );
      await onReload();
    } catch (err) {
      pushToast('Action failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      const effectiveStatus = isOverdue(t.expectedReturnDate, t.status) ? 'overdue' : t.status;
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.txCode.toLowerCase().includes(q) ||
        t.equipmentName.toLowerCase().includes(q) ||
        t.studentName.toLowerCase().includes(q) ||
        (t.rfidCardId || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipment Issue & Requests"
        subtitle="Approve pending student requests or issue lab assets directly using RFID lookup with atomic inventory updates."
        actions={
          <button
            type="button"
            onClick={() => {
              setStudentId(students.find((s) => s.status === 'active')?.id || '');
              setEquipmentId(equipment.find((e) => e.availableQty > 0)?.id || '');
              setReturnDate(addDaysDateKey(defaultBorrowDays));
              setQuantity(1);
              setIssueOpen(true);
            }}
            className={btnPrimaryCls}
          >
            <Plus className="h-4 w-4" />
            <span>Issue Equipment</span>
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
            placeholder="Search TX code, student, equipment, or RFID…"
            className={`${inputCls} pl-10`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${inputCls} sm:w-44`}
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="issued">Issued</option>
          <option value="partial_return">Partial Return</option>
          <option value="overdue">Overdue</option>
          <option value="returned">Returned</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No transactions found"
              description="Issue equipment directly or wait for student borrowing requests to appear."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">TX Code</th>
                  <th className="py-3 px-4">Equipment</th>
                  <th className="py-3 px-4">Borrower</th>
                  <th className="py-3 px-4">Qty (Ret.)</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((tx) => {
                  const overdue = isOverdue(tx.expectedReturnDate, tx.status);
                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.025]">
                      <td className="py-3 px-4 font-mono text-xs text-[#54E8F2]">{tx.txCode}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#F4F7FB]">{tx.equipmentName}</p>
                        <p className="text-xs text-[#8B9AAF]">{tx.equipmentCategory || 'Hardware'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#F4F7FB]">{tx.studentName}</p>
                        <p className="text-xs text-[#8B9AAF] font-mono">
                          {tx.rfidCardId || tx.studentCode || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#CBD5E1]">
                        {tx.quantity} ({tx.returnedQty})
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums text-[#CBD5E1] whitespace-nowrap">
                        {formatDateShort(tx.expectedReturnDate)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={overdue ? 'overdue' : tx.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {tx.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDecision(tx, 'approve_and_issue')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#22C55E]/15 text-[#22C55E] px-2.5 py-1.5 text-xs font-medium hover:bg-[#22C55E]/25 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDecision(tx, 'reject')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#EF4444]/15 text-[#EF4444] px-2.5 py-1.5 text-xs font-medium hover:bg-[#EF4444]/25 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#64748B]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={issueOpen}
        title="Issue Lab Equipment"
        subtitle="Atomically reserves stock from Firestore inventory."
        onClose={() => setIssueOpen(false)}
      >
        <form onSubmit={handleIssue} className="space-y-4">
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <InputField label="Quick RFID Student Lookup">
                <input
                  type="text"
                  value={rfidLookup}
                  onChange={(e) => setRfidLookup(e.target.value.toUpperCase())}
                  placeholder="RF-104201"
                  className={`${inputCls} font-mono`}
                />
              </InputField>
            </div>
            <button type="button" onClick={lookupByRfid} className={btnSecondaryCls}>
              <Radio className="h-4 w-4 text-[#19D3C5]" />
              <span>Lookup</span>
            </button>
          </div>

          <InputField label="Student" required>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={inputCls}
              required
            >
              <option value="">Select active student…</option>
              {students
                .filter((s) => s.status === 'active')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.studentCode}) {s.rfidCardId ? `· ${s.rfidCardId}` : ''}
                  </option>
                ))}
            </select>
          </InputField>

          <InputField label="Equipment" required>
            <select
              value={equipmentId}
              onChange={(e) => setEquipmentId(e.target.value)}
              className={inputCls}
              required
            >
              <option value="">Select equipment…</option>
              {equipment
                .filter((e) => e.maintenanceStatus === 'operational' && e.availableQty > 0)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.availableQty} available)
                  </option>
                ))}
            </select>
          </InputField>

          <div className="grid grid-cols-2 gap-3">
            <InputField label="Quantity" required>
              <input
                type="number"
                min={1}
                max={equipment.find((e) => e.id === equipmentId)?.availableQty || 1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className={`${inputCls} font-mono`}
              />
            </InputField>
            <InputField label="Expected Return Date" required>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className={`${inputCls} font-mono`}
                required
              />
            </InputField>
          </div>

          <InputField label="Notes (optional)">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
              placeholder="Project or lab bench assignment"
            />
          </InputField>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIssueOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Issuing…' : 'Issue Now'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
