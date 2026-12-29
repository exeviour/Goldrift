import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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
    let friendly = 'Something unexpected happened. Please reload to continue.';
    try {
      const parsed = JSON.parse(error.message) as { operationType?: string; error?: string };
      if (parsed?.operationType && parsed?.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'Your session could not access cloud game data. Please sign out and sign back in with Google.';
        } else {
          friendly = 'Cloud sync ran into a temporary issue. Please reload the page.';
        }
      }
    } catch {
      if (error.message && error.message.length < 140) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App error boundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B111A] px-5 py-10 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#15202E] p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-xl font-extrabold text-white">
              Goldrift hit a snag
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B731] px-5 text-sm font-extrabold text-[#0B111A] transition hover:bg-amber-300"
            >
              <RefreshCw className="h-4 w-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
