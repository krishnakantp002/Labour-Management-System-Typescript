import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearAuthStorage } from '@/lib/storage';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches any render-time exception and shows a readable recovery screen
 * instead of letting React unmount the tree and leave a blank white page.
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Surface the real error in the browser console for debugging.
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetSession = () => {
    clearAuthStorage();
    window.location.assign('/login');
  };

  render() {
    const { error } = this.state;

    if (!error) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            !
          </div>
          <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
          <p className="text-slate-500 text-sm mt-2">
            The page hit an unexpected error. Reloading usually fixes it. If it keeps
            happening, sign in again to reset your session.
          </p>

          <pre className="mt-4 max-h-32 overflow-auto rounded-xl bg-slate-900 text-slate-100 text-left text-xs p-3">
            {error.message}
          </pre>

          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={this.handleResetSession}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Sign out &amp; reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
