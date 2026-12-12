import React from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, Music2, X } from 'lucide-react';
import { useAuthStore } from '../../core/store/useAuthStore';

export function InlineProgress({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="ss-inline-loader" role="status" aria-live="polite">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-secondary)]" />
      <span>{label}</span>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3, label }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3 py-1" aria-busy="true" aria-label={label ?? 'Loading content'}>
      {label && <InlineProgress label={label} />}
      {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
        <div key={i} className="ss-skeleton-line h-12 w-full opacity-75" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="ss-empty-state">
      <div className="mb-3 rounded-full border border-[var(--color-border-strong)] bg-[rgba(139,92,246,0.14)] p-3 text-[var(--color-primary)] shadow-[var(--shadow-glow)]">
        <Music2 className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--color-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--color-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="ss-error-banner">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-[var(--color-danger)]" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="ss-btn ss-btn-danger py-1 px-3 text-xs">
          Retry
        </button>
      )}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useAuthStore();
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-3 top-3 z-50 flex w-[calc(100vw-1.5rem)] max-w-sm flex-col gap-2 sm:right-4 sm:top-4"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="ss-toast pointer-events-auto flex items-start justify-between gap-2 px-4 py-3 text-sm">
          <div className="flex items-center gap-2">
            {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success)]" />}
            {toast.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-[var(--color-danger)]" />}
            {toast.type === 'info' && <Info className="h-4 w-4 shrink-0 text-[var(--color-secondary)]" />}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
            className="text-[var(--color-muted)] hover:text-[var(--color-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

interface BoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  public state: BoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error.message };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="ss-app-bg flex min-h-screen flex-col items-center justify-center p-6 text-center">
          <div className="ss-surface max-w-md p-8">
            <AlertCircle className="mx-auto mb-3 h-10 w-10 text-[var(--color-danger)]" />
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              {this.state.message || 'An unexpected error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="ss-btn ss-btn-primary mt-6"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
