import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, Upload } from 'lucide-react';
import { AppUser, EquipmentRecord, MaintenanceStatus } from '../../types/models';
import {
  deleteEquipmentRecord,
  saveEquipment,
  submitEquipmentRequestOrIssue,
  uploadLabImage,
} from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { addDaysDateKey, EQUIPMENT_CATEGORIES, GENERATED_IMAGES } from '../../utils/helpers';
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
  ResilientImage,
  StatusText,
} from '../../components/ui';

const PRESET_IMAGES = [
  { label: 'Oscilloscope & Multimeter', url: GENERATED_IMAGES.oscilloscope },
  { label: 'Arduino Dev Kit', url: GENERATED_IMAGES.arduino },
  { label: 'Raspberry Pi Node', url: GENERATED_IMAGES.raspberryPi },
  { label: 'IoT Sensor Case', url: GENERATED_IMAGES.sensorKit },
  { label: 'Laptop & Projector', url: GENERATED_IMAGES.projectorLaptop },
];

export default function EquipmentPage({
  actor,
  equipment,
  onReload,
}: {
  actor: AppUser;
  equipment: EquipmentRecord[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const canManage = actor.role === 'admin' || actor.role === 'staff';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentRecord | null>(null);
  const [requestTarget, setRequestTarget] = useState<EquipmentRecord | null>(null);
  const [reqQty, setReqQty] = useState(1);
  const [reqDate, setReqDate] = useState(addDaysDateKey(7));
  const [reqNotes, setReqNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    assetCode: '',
    name: '',
    category: EQUIPMENT_CATEGORIES[0],
    description: '',
    location: 'Rack A · Bay 1',
    imageUrl: GENERATED_IMAGES.arduino,
    totalQty: 10,
    availableQty: 10,
    borrowedQty: 0,
    damagedQty: 0,
    maintenanceStatus: 'operational' as MaintenanceStatus,
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      assetCode: `LAB-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      category: EQUIPMENT_CATEGORIES[0],
      description: '',
      location: 'Rack A · Bay 1',
      imageUrl: GENERATED_IMAGES.arduino,
      totalQty: 10,
      availableQty: 10,
      borrowedQty: 0,
      damagedQty: 0,
      maintenanceStatus: 'operational',
    });
    setFormOpen(true);
  };

  const openEdit = (eq: EquipmentRecord) => {
    setEditing(eq);
    setForm({
      assetCode: eq.assetCode,
      name: eq.name,
      category: eq.category,
      description: eq.description || '',
      location: eq.location || '',
      imageUrl: eq.imageUrl || '',
      totalQty: eq.totalQty,
      availableQty: eq.availableQty,
      borrowedQty: eq.borrowedQty,
      damagedQty: eq.damagedQty,
      maintenanceStatus: eq.maintenanceStatus,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      pushToast('Validation error', 'error', 'Equipment name is required.');
      return;
    }
    setSaving(true);
    try {
      await saveEquipment(form, editing?.id || null, actor);
      pushToast(editing ? 'Equipment updated' : 'Equipment added', 'success', form.name);
      setFormOpen(false);
      await onReload();
    } catch (err) {
      pushToast('Save failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStudentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTarget) return;
    setSaving(true);
    try {
      await submitEquipmentRequestOrIssue({
        equipment: requestTarget,
        studentId: actor.studentRefId || actor.uid,
        studentCode: actor.uid.slice(0, 8).toUpperCase(),
        studentName: actor.displayName,
        department: actor.department || 'General',
        linkedUid: actor.uid,
        quantity: reqQty,
        expectedReturnDate: reqDate,
        notes: reqNotes,
        directIssue: false,
        actor,
      });
      pushToast('Borrow request submitted', 'success', 'Staff will review and issue your gear.');
      setRequestTarget(null);
      setReqNotes('');
      await onReload();
    } catch (err) {
      pushToast('Request failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((e) => {
      if (category !== 'all' && e.category !== category) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.assetCode.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q)
      );
    });
  }, [equipment, search, category]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipment Inventory"
        subtitle={
          canManage
            ? 'Manage hardware assets, quantities, maintenance states, and product imagery.'
            : 'Browse available laboratory equipment and submit a borrowing request.'
        }
        actions={
          canManage ? (
            <button type="button" onClick={openNew} className={btnPrimaryCls}>
              <Plus className="h-4 w-4" />
              <span>Add Equipment</span>
            </button>
          ) : undefined
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search equipment name, asset code, or rack location…"
            className={`${inputCls} pl-10`}
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101827] border border-white/[0.07] overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              category === 'all' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
            }`}
          >
            All
          </button>
          {EQUIPMENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                category === cat ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No equipment matches"
          description={canManage ? 'Add your first lab instrument or adjust category filters.' : 'Try selecting another category.'}
          action={
            canManage ? (
              <button type="button" onClick={openNew} className={btnPrimaryCls}>
                <Plus className="h-4 w-4" />
                <span>Add Equipment</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((eq) => {
            const availPct = eq.totalQty > 0 ? Math.round((eq.availableQty / eq.totalQty) * 100) : 0;
            return (
              <div
                key={eq.id}
                className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#101827] relative">
                  <ResilientImage
                    src={eq.imageUrl}
                    alt={eq.name}
                    className="h-full w-full object-cover"
                    fallbackTitle={eq.name}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#172336] to-transparent" />
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8B9AAF]">
                    <span className="font-mono text-[#54E8F2]">{eq.assetCode}</span>
                    <StatusText status={eq.maintenanceStatus} />
                  </div>
                  <h3 className="mt-2 font-display text-base font-semibold text-[#F4F7FB]">
                    {eq.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#8B9AAF] line-clamp-2 flex-1">
                    {eq.description || `${eq.category} · ${eq.location || 'Main Lab'}`}
                  </p>

                  {/* Availability Meter */}
                  <div className="mt-4 pt-4 border-t border-white/[0.07] space-y-2">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[#8B9AAF]">
                        Available <strong className="text-[#19D3C5]">{eq.availableQty}</strong> / {eq.totalQty}
                      </span>
                      <span className="text-[#8B9AAF]">
                        Out <strong className="text-[#F4F7FB]">{eq.borrowedQty}</strong> · Dmg{' '}
                        <strong className={eq.damagedQty > 0 ? 'text-[#EF4444]' : 'text-[#8B9AAF]'}>
                          {eq.damagedQty}
                        </strong>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#101827] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#19D3C5] transition-all duration-300"
                        style={{ width: `${availPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#8B9AAF] truncate">{eq.location || eq.category}</span>
                    {canManage ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => openEdit(eq)} className={btnGhostCls} title="Edit">
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {actor.role === 'admin' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteEquipmentRecord(eq, actor);
                                pushToast('Equipment deleted', 'success', eq.name);
                                await onReload();
                              } catch (err) {
                                pushToast('Delete blocked', 'error', extractFriendlyError(err));
                              }
                            }}
                            className="rounded-lg p-1.5 text-[#8B9AAF] hover:text-[#EF4444] hover:bg-white/[0.06] cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={eq.availableQty < 1 || eq.maintenanceStatus !== 'operational'}
                        onClick={() => {
                          setRequestTarget(eq);
                          setReqQty(1);
                          setReqDate(addDaysDateKey(7));
                        }}
                        className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}
                      >
                        Request
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Equipment Modal */}
      <Modal
        open={formOpen}
        title={editing ? 'Edit Equipment' : 'Add Equipment'}
        onClose={() => setFormOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Asset Code" required>
              <input
                type="text"
                value={form.assetCode}
                onChange={(e) => setForm({ ...form, assetCode: e.target.value })}
                className={`${inputCls} font-mono`}
                required
              />
            </InputField>
            <InputField label="Category" required>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls}
              >
                {EQUIPMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </InputField>
          </div>
          <InputField label="Equipment Name" required>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls}
              required
            />
          </InputField>
          <InputField label="Description">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
              rows={2}
            />
          </InputField>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <InputField label="Total" required>
              <input
                type="number"
                min={0}
                value={form.totalQty}
                onChange={(e) => setForm({ ...form, totalQty: Number(e.target.value) })}
                className={`${inputCls} font-mono`}
              />
            </InputField>
            <InputField label="Available" required>
              <input
                type="number"
                min={0}
                value={form.availableQty}
                onChange={(e) => setForm({ ...form, availableQty: Number(e.target.value) })}
                className={`${inputCls} font-mono`}
              />
            </InputField>
            <InputField label="Borrowed" required>
              <input
                type="number"
                min={0}
                value={form.borrowedQty}
                onChange={(e) => setForm({ ...form, borrowedQty: Number(e.target.value) })}
                className={`${inputCls} font-mono`}
              />
            </InputField>
            <InputField label="Damaged" required>
              <input
                type="number"
                min={0}
                value={form.damagedQty}
                onChange={(e) => setForm({ ...form, damagedQty: Number(e.target.value) })}
                className={`${inputCls} font-mono`}
              />
            </InputField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Rack / Location">
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Maintenance Status">
              <select
                value={form.maintenanceStatus}
                onChange={(e) => setForm({ ...form, maintenanceStatus: e.target.value as MaintenanceStatus })}
                className={inputCls}
              >
                <option value="operational">Operational</option>
                <option value="maintenance">Maintenance</option>
                <option value="retired">Retired</option>
              </select>
            </InputField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <InputField label="Preset Hardware Image">
              <select
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className={inputCls}
              >
                {PRESET_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>{img.label}</option>
                ))}
              </select>
            </InputField>
            <label className={`${btnSecondaryCls} w-full`}>
              <Upload className="h-4 w-4" />
              <span>{uploading ? 'Uploading…' : 'Upload Custom Photo'}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const url = await uploadLabImage(file, 'equipment', editing?.id || form.assetCode || 'new');
                    setForm((prev) => ({ ...prev, imageUrl: url }));
                    pushToast('Image uploaded', 'success');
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
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Equipment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Request Modal */}
      <Modal
        open={Boolean(requestTarget)}
        title="Request Lab Equipment"
        subtitle={requestTarget ? `${requestTarget.name} (${requestTarget.availableQty} available)` : undefined}
        onClose={() => setRequestTarget(null)}
      >
        {requestTarget && (
          <form onSubmit={handleStudentRequest} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <InputField label="Quantity" required>
                <input
                  type="number"
                  min={1}
                  max={requestTarget.availableQty}
                  value={reqQty}
                  onChange={(e) => setReqQty(Number(e.target.value))}
                  className={`${inputCls} font-mono`}
                />
              </InputField>
              <InputField label="Expected Return Date" required>
                <input
                  type="date"
                  value={reqDate}
                  onChange={(e) => setReqDate(e.target.value)}
                  className={`${inputCls} font-mono`}
                  required
                />
              </InputField>
            </div>
            <InputField label="Lab Course / Purpose">
              <textarea
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                rows={2}
                className={inputCls}
                placeholder="e.g. Microprocessor Lab Project"
              />
            </InputField>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setRequestTarget(null)} className={btnSecondaryCls}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>
                {saving ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
