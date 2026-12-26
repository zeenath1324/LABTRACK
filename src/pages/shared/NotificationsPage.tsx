import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { NotificationRecord } from '../../types/models';
import { markAllNotificationsRead, markNotificationRead } from '../../services/labService';
import { formatTimestamp } from '../../utils/helpers';
import { useToast } from '../../context/ToastContext';
import { btnGhostCls, btnSecondaryCls, EmptyState, PageHeader } from '../../components/ui';

export default function NotificationsPage({
  notifications,
  onReload,
}: {
  notifications: NotificationRecord[];
  onReload: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);

  const visible = notifications.filter((n) => filter === 'all' || !n.read);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle={`${unreadCount} unread alert(s) covering RFID scans, attendance, borrowing requests, returns, and overdue reminders.`}
        actions={
          <button
            type="button"
            disabled={!unreadCount || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await markAllNotificationsRead(notifications);
                pushToast('All caught up', 'success', 'Marked notifications as read.');
                await onReload();
              } finally {
                setBusy(false);
              }
            }}
            className={btnSecondaryCls}
          >
            <CheckCheck className="h-4 w-4" />
            <span>Mark All Read</span>
          </button>
        }
      />

      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#101827] border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            filter === 'all' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
          }`}
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            filter === 'unread' ? 'bg-[#1C2B40] text-[#F4F7FB]' : 'text-[#8B9AAF]'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <div className="rounded-xl bg-[#172336] border border-white/[0.07] overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Bell className="h-5 w-5" />}
              title="No notifications to show"
              description="System alerts, RFID warnings, and equipment approvals will appear here."
            />
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {visible.map((n) => (
              <div
                key={n.id}
                className={`px-5 py-4 flex items-start justify-between gap-4 ${
                  !n.read ? 'bg-[#19D3C5]/[0.04]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-medium ${!n.read ? 'text-[#F4F7FB]' : 'text-[#CBD5E1]'}`}>
                      {n.title}
                    </p>
                    {!n.read && (
                      <span className="text-[11px] font-medium text-[#54E8F2]">Unread</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[#8B9AAF]">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-[#64748B] tabular-nums">
                    {n.type.replace('_', ' ')} · {formatTimestamp(n.createdAt)}
                  </p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markNotificationRead(n.id);
                      await onReload();
                    }}
                    className={btnGhostCls}
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
