import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error caught by ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-[100dvh] flex items-center justify-center p-6 text-center"
          style={{ background: 'var(--bg)', color: 'var(--fg)' }}
        >
          <div
            className="max-w-md w-full rounded-xl border p-6 space-y-3"
            style={{ background: 'var(--panel)', borderColor: 'var(--panel-border)' }}
          >
            <h1 className="text-base font-semibold" style={{ color: 'var(--strong)' }}>
              Something went wrong
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--mut)' }}>
              The page ran into an error while syncing data. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-medium rounded-lg"
              style={{ background: 'var(--strong)', color: 'var(--bg)' }}
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
