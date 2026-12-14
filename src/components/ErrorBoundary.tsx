import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ZoumForex ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--zf-bg-canvas)] px-6 text-[var(--zf-text-primary)]">
          <div className="max-w-md rounded-xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-6">
            <h1 className="font-display text-xl font-bold text-[var(--zf-accent)]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[var(--zf-text-secondary)]">
              Please refresh the page or check your permissions and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-liquid-gold mt-5 inline-flex min-h-[44px] items-center justify-center px-5 py-2.5 text-sm font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
