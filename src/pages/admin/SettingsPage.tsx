import React, { useEffect, useState } from 'react';
import { Database, Save } from 'lucide-react';
import { AppUser, LabSettings } from '../../types/models';
import { saveLabSettings } from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { useToast } from '../../context/ToastContext';
import { btnPrimaryCls, btnSecondaryCls, inputCls, InputField, PageHeader } from '../../components/ui';

export default function SettingsPage({
  actor,
  settings,
  onReload,
  onSeedDemo,
  seeding,
}: {
  actor: AppUser;
  settings: LabSettings;
  onReload: () => Promise<void>;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
}) {
  const { pushToast } = useToast();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveLabSettings(form, actor);
      pushToast('Settings saved', 'success', 'Global laboratory rules updated.');
      await onReload();
    } catch (err) {
      pushToast('Save failed', 'error', extractFriendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="System Settings"
        subtitle="Configure attendance late-arrival cutoffs, default borrowing windows, and demo dataset controls."
      />

      <form onSubmit={handleSave} className="rounded-xl bg-[#172336] border border-white/[0.07] p-6 space-y-5">
        <InputField label="Laboratory Facility Name" required>
          <input
            type="text"
            value={form.labName}
            onChange={(e) => setForm({ ...form, labName: e.target.value })}
            className={inputCls}
            required
          />
        </InputField>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <InputField label="Late Arrival Cutoff (HH:MM)" required>
            <input
              type="time"
              value={form.attendanceCutoffTime}
              onChange={(e) => setForm({ ...form, attendanceCutoffTime: e.target.value })}
              className={`${inputCls} font-mono`}
              required
            />
          </InputField>
          <InputField label="Default Borrow Days" required>
            <input
              type="number"
              min={1}
              max={90}
              value={form.defaultBorrowDays}
              onChange={(e) => setForm({ ...form, defaultBorrowDays: Number(e.target.value) })}
              className={`${inputCls} font-mono`}
            />
          </InputField>
          <InputField label="Max Qty per Request" required>
            <input
              type="number"
              min={1}
              max={50}
              value={form.maxBorrowQty}
              onChange={(e) => setForm({ ...form, maxBorrowQty: Number(e.target.value) })}
              className={`${inputCls} font-mono`}
            />
          </InputField>
        </div>

        <div className="flex justify-end pt-2 border-t border-white/[0.07]">
          <button type="submit" disabled={saving} className={btnPrimaryCls}>
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving…' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#F4F7FB]">Demo Dataset</h2>
          <p className="mt-1 text-xs text-[#8B9AAF]">
            {settings.demoSeeded
              ? 'Explicitly labeled demo records have been loaded once into Firestore.'
              : 'Load 5 students, 2 staff, 6 RFID badges (including blocked/inactive tests), 5 equipment items, attendance logs, and transactions.'}
          </p>
        </div>
        <button
          type="button"
          disabled={settings.demoSeeded || seeding}
          onClick={onSeedDemo}
          className={btnSecondaryCls}
        >
          <Database className="h-4 w-4 text-[#19D3C5]" />
          <span>{settings.demoSeeded ? 'Already Loaded' : seeding ? 'Loading…' : 'Load Demo Data'}</span>
        </button>
      </div>
    </div>
  );
}
