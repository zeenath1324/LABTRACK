import React, { useState } from 'react';
import { CheckCircle2, Radio, ShieldAlert, UserCheck, XCircle } from 'lucide-react';
import { AppUser, RfidCardRecord } from '../../types/models';
import { processSimulatedRfidScan, RfidScanResult } from '../../services/labService';
import { extractFriendlyError } from '../../services/firebase';
import { useToast } from '../../context/ToastContext';
import { btnPrimaryCls, inputCls, PageHeader, StatusText } from '../../components/ui';

export default function RfidScannerPage({
  actor,
  cards,
  cutoffTime,
  onReload,
}: {
  actor: AppUser;
  cards: RfidCardRecord[];
  cutoffTime: string;
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [tagInput, setTagInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<RfidScanResult | null>(null);
  const [history, setHistory] = useState<RfidScanResult[]>([]);

  const runScan = async (overrideTag?: string) => {
    const raw = (overrideTag ?? tagInput).trim().toUpperCase();
    if (!raw) {
      pushToast('Enter a card ID', 'warning', 'Type an RFID UID or select a registered badge below.');
      return;
    }
    setTagInput(raw);
    setScanning(true);
    setResult(null);

    await new Promise((res) => window.setTimeout(res, 900));

    try {
      const scanRes = await processSimulatedRfidScan(raw, actor, cutoffTime);
      setResult(scanRes);
      setHistory((prev) => [scanRes, ...prev.slice(0, 9)]);
      pushToast(
        scanRes.title,
        scanRes.ok ? 'success' : scanRes.code === 'DUPLICATE' ? 'warning' : 'error',
        scanRes.message
      );
      if (scanRes.ok) {
        await onReload();
      }
    } catch (err) {
      pushToast('Scanner error', 'error', extractFriendlyError(err));
    } finally {
      setScanning(false);
    }
  };

  const ringColor = scanning
    ? 'border-[#54E8F2]/60'
    : result
    ? result.ok
      ? 'border-[#22C55E]/70'
      : 'border-[#EF4444]/70'
    : 'border-[#19D3C5]/35';

  return (
    <div className="space-y-6">
      <PageHeader
        title="RFID Scanner Simulation"
        subtitle={`Software-only badge reader enforcing check-in/check-out rules, cutoff at ${cutoffTime}, and duplicate/blocked card protection.`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Futuristic Circular Radar Scanner */}
        <div className="lg:col-span-7 rounded-xl bg-[#101827] border border-white/[0.08] p-6 sm:p-10 flex flex-col items-center">
          <div className="relative h-64 w-64 sm:h-72 sm:w-72 flex items-center justify-center overflow-hidden rounded-full">
            {/* Concentric signal waves */}
            <div
              className={`absolute inset-6 rounded-full border border-[#19D3C5]/25 ${
                scanning ? 'animate-signal-wave' : ''
              }`}
            />
            <div
              className={`absolute inset-6 rounded-full border border-[#54E8F2]/25 ${
                scanning ? 'animate-signal-wave-delayed' : ''
              }`}
            />

            {/* Outer static rings */}
            <div className={`absolute inset-2 rounded-full border transition-colors duration-300 ${ringColor}`} />
            <div className="absolute inset-9 rounded-full border border-white/[0.07]" />
            <div className="absolute inset-16 rounded-full border border-white/[0.06] border-dashed" />

            {/* Rotating radar sweep */}
            <div
              className={`absolute inset-2 rounded-full ${scanning ? 'animate-radar-sweep' : ''}`}
              style={{
                background: scanning
                  ? 'conic-gradient(from 0deg, rgba(25,211,197,0.34) 0deg, rgba(84,232,242,0.06) 55deg, transparent 100deg)'
                  : 'conic-gradient(from 0deg, rgba(25,211,197,0.12) 0deg, transparent 70deg)',
              }}
            />

            {/* Horizontal scan beam */}
            {scanning && (
              <div className="absolute inset-x-10 h-0.5 bg-gradient-to-r from-transparent via-[#54E8F2] to-transparent animate-scan-line" />
            )}

            {/* Center Core */}
            <div
              className={`relative z-10 h-28 w-28 rounded-full bg-[#172336] border flex flex-col items-center justify-center transition-colors duration-300 ${ringColor}`}
            >
              {scanning ? (
                <>
                  <Radio className="h-8 w-8 text-[#54E8F2] mb-1" />
                  <span className="font-mono text-[11px] text-[#54E8F2]">Scanning…</span>
                </>
              ) : result?.ok ? (
                <>
                  <CheckCircle2 className="h-8 w-8 text-[#22C55E] mb-1" />
                  <span className="font-mono text-[11px] text-[#22C55E]">Verified</span>
                </>
              ) : result ? (
                <>
                  <XCircle className="h-8 w-8 text-[#EF4444] mb-1" />
                  <span className="font-mono text-[11px] text-[#EF4444]">Rejected</span>
                </>
              ) : (
                <>
                  <Radio className="h-8 w-8 text-[#19D3C5] mb-1" />
                  <span className="font-mono text-[11px] text-[#8B9AAF]">Ready</span>
                </>
              )}
            </div>
          </div>

          {/* Scan Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runScan();
            }}
            className="mt-8 w-full max-w-md flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value.toUpperCase())}
              placeholder="Enter RFID Card ID (e.g. RF-104201)"
              className={`${inputCls} font-mono tracking-wide`}
              aria-label="RFID Card ID"
            />
            <button type="submit" disabled={scanning} className={btnPrimaryCls}>
              <Radio className="h-4 w-4" />
              <span>{scanning ? 'Scanning…' : 'Scan Card'}</span>
            </button>
          </form>

          {/* Quick Badge Simulation Selector */}
          {cards.length > 0 && (
            <div className="mt-6 w-full pt-5 border-t border-white/[0.06]">
              <p className="text-xs text-[#8B9AAF] mb-3 text-center">
                Quick-simulate registered badges
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {cards.slice(0, 6).map((c) => (
                  <button
                    key={c.cardId}
                    type="button"
                    disabled={scanning}
                    onClick={() => void runScan(c.uidTag)}
                    className="rounded-lg bg-[#172336] border border-white/[0.08] px-3 py-1.5 text-xs hover:border-[#19D3C5]/50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span className="font-mono text-[#54E8F2]">{c.uidTag}</span>
                    <span className="ml-2 text-[#8B9AAF]">
                      {c.ownerName ? c.ownerName.split(' ')[0] : 'Unassigned'}
                      {c.status === 'blocked' ? ' (Blocked)' : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Identification Panel & Session History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl bg-[#172336] border border-white/[0.07] p-6">
            <h2 className="font-display text-base font-semibold text-[#F4F7FB] mb-4">
              Identification Panel
            </h2>
            {!result ? (
              <div className="py-10 text-center text-xs text-[#8B9AAF]">
                Scan an RFID badge to inspect identity, account status, and attendance validation result.
              </div>
            ) : (
              <div className="space-y-4 animate-fade-in-up">
                <div className="flex items-start gap-3">
                  {result.ok ? (
                    <UserCheck className="h-5 w-5 text-[#22C55E] shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-display text-base font-semibold text-[#F4F7FB]">{result.title}</p>
                    <p className="text-xs text-[#CBD5E1] mt-0.5">{result.message}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/[0.07] text-xs">
                  <div>
                    <p className="text-[#8B9AAF]">Person</p>
                    <p className="mt-1 font-medium text-[#F4F7FB]">
                      {result.person?.name || result.card?.ownerName || 'Unregistered'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#8B9AAF]">Department</p>
                    <p className="mt-1 text-[#CBD5E1]">
                      {result.person?.department || result.card?.department || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#8B9AAF]">Card UID</p>
                    <p className="mt-1 font-mono text-[#54E8F2]">
                      {result.card?.uidTag || tagInput || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#8B9AAF]">Recorded Time</p>
                    <p className="mt-1 font-mono text-[#F4F7FB] tabular-nums">{result.timestamp}</p>
                  </div>
                  {result.attendanceStatus && (
                    <div>
                      <p className="text-[#8B9AAF]">Attendance Status</p>
                      <div className="mt-1">
                        <StatusText status={result.attendanceStatus} />
                      </div>
                    </div>
                  )}
                  {result.card && (
                    <div>
                      <p className="text-[#8B9AAF]">Badge Status</p>
                      <div className="mt-1">
                        <StatusText status={result.card.status} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.07]">
              <h2 className="font-display text-sm font-semibold text-[#F4F7FB]">Session Scan Log</h2>
            </div>
            <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
              {history.map((h, i) => (
                <div key={`${h.timestamp}_${i}`} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#F4F7FB] truncate">
                      {h.person?.name || h.card?.uidTag || 'Unknown'} · {h.title}
                    </p>
                    <p className="text-[#8B9AAF] font-mono tabular-nums">{h.timestamp}</p>
                  </div>
                  <StatusText status={h.ok ? h.attendanceStatus || 'present' : 'rejected'} />
                </div>
              ))}
              {history.length === 0 && (
                <p className="px-5 py-8 text-xs text-[#64748B] text-center">
                  Scans performed during this session appear here.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
