import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'Something went wrong while communicating with Firebase. Please refresh and try again.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
          friendlyMessage =
            'Permission denied by Firestore security rules. Please make sure you are signed in with an authorized admin Google account.';
        } else if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
          friendlyMessage =
            'Firestore daily free-tier quota was exceeded. Quota resets daily at midnight Pacific.';
        }
      } catch {
        // Non-JSON runtime error
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FB] dark:bg-[#090C11] p-6 text-slate-950 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#121823] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h1 className="font-display text-xl font-bold tracking-tight">
              Unable to complete request
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0066CC] hover:bg-[#0055B3] text-white text-xs font-semibold transition-colors"
            >
              Reload Portfolio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
