import { useCallback, useEffect, useState } from 'react';
import { Shield, ShieldCheck } from 'lucide-react';
import { ApiError, apiRequest } from '../../core/api/client';
import { useAuthStore } from '../../core/store/useAuthStore';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';

interface AbuseReportRow {
  id: string;
  targetType: 'USER' | 'ROOM' | 'CHAT_MESSAGE' | 'PLAYLIST';
  targetId: string;
  reason: string;
  details?: string | null;
  status: string;
  createdAt: string;
  reporter?: { username: string };
}

interface AuditEntry {
  id: string;
  actionType: string;
  targetType: string;
  targetId?: string | null;
  createdAt: string;
}

export function ModerationPage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);
  const [reports, setReports] = useState<AbuseReportRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [reasonNote, setReasonNote] = useState('Reviewed by safety staff');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const role = user?.globalRole;

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ reports: AbuseReportRow[] }>('/moderation/reports');
      setReports(res.reports);
      if (role === 'PLATFORM_ADMIN') {
        try {
          const logRes = await apiRequest<{ logs: AuditEntry[] }>('/admin/audit-logs');
          setAuditLogs(logRes.logs ?? []);
        } catch {
          // Optional admin view
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const applyAction = async (
    report: AbuseReportRow,
    actionType: 'WARN' | 'MUTE' | 'FORCE_CLOSE_ROOM' | 'SUSPEND' | 'BAN' | 'DISMISS',
  ) => {
    try {
      await apiRequest('/moderation/actions', {
        method: 'POST',
        body: JSON.stringify({
          reportId: report.id,
          targetUserId: report.targetType === 'USER' ? report.targetId : undefined,
          targetRoomId: report.targetType === 'ROOM' ? report.targetId : undefined,
          actionType,
          reason: reasonNote.trim() || 'Safety policy enforcement',
          durationHours: actionType === 'SUSPEND' ? 24 : undefined,
        }),
      });
      pushToast('success', `Applied ${actionType}`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Moderation action failed.');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Shield className="h-6 w-6 text-[var(--color-warning)]" /> Safety &amp; Moderation Dashboard
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Review abuse reports and apply auditable safety actions ({user?.globalRole}).
        </p>
      </div>

      <div className="ss-surface p-4 sm:p-5">
        <label htmlFor="mod-reason" className="block text-xs font-medium text-[var(--color-muted)]">
          Default Audit Action Rationale
        </label>
        <input
          id="mod-reason"
          type="text"
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
          className="ss-input mt-1.5"
        />
      </div>

      {reports.length === 0 ? (
        <EmptyState title="Moderation queue is clear" description="Submitted user, room, chat, and playlist reports appear here." />
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="ss-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="ss-badge ss-badge-warning">{r.targetType}</span>
                    <span className="ss-badge">{r.status}</span>
                    <span className="text-[var(--color-muted)]">by @{r.reporter?.username ?? 'user'}</span>
                  </div>
                  <p className="mt-2 font-semibold">{r.reason}</p>
                  {r.details && <p className="mt-1 text-xs text-[var(--color-muted)]">{r.details}</p>}
                  <p className="mt-1 font-mono text-[11px] text-[var(--color-muted)]">Target ID: {r.targetId}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => applyAction(r, 'DISMISS')}
                    className="ss-btn ss-btn-secondary min-h-8 px-3 py-1.5 text-xs"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => applyAction(r, 'WARN')}
                    className="ss-btn ss-badge-warning min-h-8 px-3 py-1.5 text-xs font-semibold"
                  >
                    Warn
                  </button>
                  {r.targetType === 'USER' && (
                    <>
                      <button
                        type="button"
                        onClick={() => applyAction(r, 'SUSPEND')}
                        className="ss-btn ss-badge-warning min-h-8 px-3 py-1.5 text-xs font-semibold"
                      >
                        Suspend 24h
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAction(r, 'BAN')}
                        className="ss-btn ss-btn-danger min-h-8 px-3 py-1.5 text-xs"
                      >
                        Ban
                      </button>
                    </>
                  )}
                  {r.targetType === 'ROOM' && (
                    <button
                      type="button"
                      onClick={() => applyAction(r, 'FORCE_CLOSE_ROOM')}
                      className="ss-btn ss-btn-danger min-h-8 px-3 py-1.5 text-xs"
                    >
                      Close Room
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {auditLogs.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <ShieldCheck className="h-5 w-5 text-[var(--color-success)]" /> Admin Audit Log
          </h2>
          <div className="space-y-1.5">
            {auditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="ss-subcard flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <span>
                  <strong className="text-[var(--color-secondary)]">{log.actionType}</strong> • {log.targetType} ({log.targetId ?? 'n/a'})
                </span>
                <span className="text-[var(--color-muted)]">{new Date(log.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
