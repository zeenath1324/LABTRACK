import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { AppUser, EquipmentTransaction, ReturnCondition } from '../../types/models';
import { processEquipmentReturn } from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { formatDateShort, isOverdue } from '../../utils/helpers';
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

export default function ReturnsPage({
  actor,
  transactions,
  onReload,
}: {
  actor: AppUser;
  transactions: EquipmentTransaction[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<EquipmentTransaction | null>(null);
  const [returnQty, setReturnQty] = useState(1);
  const [damagedQty, setDamagedQty] = useState(0);
  const [condition, setCondition] = useState<ReturnCondition>('good');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const activeBorrows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (!['issued', 'partial_return', 'overdue'].includes(t.status)) return false;
      if (t.quantity - t.returnedQty <= 0) return false;
      if (!q) return true;
      return (
        t.txCode.toLowerCase().includes(q) ||
        t.studentName.toLowerCase().includes(q) ||
        t.equipmentName.toLowerCase().includes(q) ||
        (t.rfidCardId || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, search]);

  const openReturn = (tx: EquipmentTransaction) => {
    const remaining = tx.quantity - tx.returnedQty;
    setTarget(tx);
    setReturnQty(remaining);
    setDamagedQty(0);
    setCondition('good');
    setNotes('');
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      await processEquipmentReturn({
        txRecord: target,
        returnQty,
        damagedQty,
        condition,
        notes,
        actor,
      });
      pushToast('Return recorded', 'success', `${returnQty}x ${target.equipmentName} processed.`);
      setTarget(null);
      await onReload();
    } catch (err) {
      pushToast('Return failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipment Return Desk"
        subtitle="Verify returned items, flag damaged units, and atomically restore available stock. Over-returns are blocked."
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search active borrows by student, RFID, or TX code…"
          className={`${inputCls} pl-10`}
        />
      </div>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
        {activeBorrows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<RotateCcw className="h-5 w-5" />}
              title="All borrowed gear is returned"
              description="Active issued and overdue equipment loans will appear here for check-in."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#101827]/60 text-xs font-medium text-[#8B9AAF]">
                  <th className="py-3 px-4">TX Code</th>
                  <th className="py-3 px-4">Equipment</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Remaining</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {activeBorrows.map((tx) => {
                  const remaining = tx.quantity - tx.returnedQty;
                  const overdue = isOverdue(tx.expectedReturnDate, tx.status);
                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.025]">
                      <td className="py-3 px-4 font-mono text-xs text-[#54E8F2]">{tx.txCode}</td>
                      <td className="py-3 px-4 font-medium text-[#F4F7FB]">{tx.equipmentName}</td>
                      <td className="py-3 px-4">
                        <p className="text-[#F4F7FB]">{tx.studentName}</p>
                        <p className="text-xs text-[#8B9AAF] font-mono">{tx.rfidCardId || tx.studentCode || '—'}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#F4F7FB]">
                        {remaining} of {tx.quantity}
                      </td>
                      <td className="py-3 px-4 text-xs tabular-nums text-[#CBD5E1]">
                        {formatDateShort(tx.expectedReturnDate)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={overdue ? 'overdue' : tx.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openReturn(tx)}
                          className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Process Return</span>
                        </button>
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
        open={Boolean(target)}
        title="Process Equipment Return"
        subtitle={target ? `${target.equipmentName} · Borrowed by ${target.studentName}` : undefined}
        onClose={() => setTarget(null)}
      >
        {target && (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <InputField label={`Returned Qty (max ${target.quantity - target.returnedQty})`} required>
                <input
                  type="number"
                  min={1}
                  max={target.quantity - target.returnedQty}
                  value={returnQty}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setReturnQty(val);
                    if (damagedQty > val) setDamagedQty(val);
                  }}
                  className={`${inputCls} font-mono`}
                />
              </InputField>
              <InputField label="Damaged Units">
                <input
                  type="number"
                  min={0}
                  max={returnQty}
                  value={damagedQty}
                  onChange={(e) => setDamagedQty(Number(e.target.value))}
                  className={`${inputCls} font-mono`}
                />
              </InputField>
            </div>
            <InputField label="Condition Assessment" required>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ReturnCondition)}
                className={inputCls}
              >
                <option value="good">Good Condition</option>
                <option value="minor_wear">Minor Wear</option>
                <option value="damaged">Damaged / Needs Repair</option>
              </select>
            </InputField>
            <InputField label="Inspection Notes">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className={inputCls}
                placeholder="Probe check, charger included, or damage notes"
              />
            </InputField>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setTarget(null)} className={btnSecondaryCls}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>
                {saving ? 'Updating Stock…' : 'Confirm Return'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
