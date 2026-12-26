import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('LABTRACK ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // leave plain message
      }
      return (
        <div className="min-h-screen bg-[#0A101B] text-[#F4F7FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[#172336] border border-white/[0.08] p-8 text-center">
            <div className="mx-auto mb-4 h-12 w-12 rounded-xl bg-[#EF4444]/15 flex items-center justify-center text-[#EF4444]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold">Application Interrupted</h1>
            <p className="mt-2 text-sm text-[#8B9AAF] break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#19D3C5] px-5 py-2.5 text-sm font-semibold text-[#0A101B] hover:bg-[#54E8F2] transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
