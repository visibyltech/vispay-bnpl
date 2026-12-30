import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
      message: error.message || 'An unexpected error occurred in VisPay.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('VisPay UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this view.';
      if (this.state.message.includes('permission') || this.state.message.includes('PERMISSION_DENIED')) {
        friendly = 'Your account does not have permission to view this resource. Please sign in with an authorized account.';
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-semibold text-slate-900 mb-2">Unable to display this screen</h1>
            <p className="text-sm text-slate-600 mb-3">{friendly}</p><details className="mb-6 rounded-lg bg-slate-50 p-3 text-left"><summary className="cursor-pointer text-xs font-semibold text-slate-500">Technical error details</summary><pre className="mt-2 whitespace-pre-wrap break-words text-xs text-red-700">{this.state.message}</pre></details>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload VisPay
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
