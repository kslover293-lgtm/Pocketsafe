import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    let friendly = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string };
      if (parsed?.error) friendly = parsed.error;
    } catch {
      // plain text error
    }

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f4f6f8] dark:bg-[#0b0e14] text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 break-words">{friendly}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0b5a58] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            Reload Vault
          </button>
        </div>
      </div>
    );
  }
}
