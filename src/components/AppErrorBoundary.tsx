import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState { error: Error | null }

/** Last-resort UI recovery. Scientific calculations remain outside this boundary. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error('An unexpected interface error occurred.') };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Local diagnostics only; no error content or user data is sent to a remote service.
    console.error('Lumen interface error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <main className="fatal-error" role="alert">
      <section className="fatal-error-card">
        <ShieldAlert size={34} />
        <span className="eyebrow">INTERFACE RECOVERY</span>
        <h1>Lumen could not display this view.</h1>
        <p>Your saved experiments have not been deleted. Reload the application to rebuild the interface. If the problem continues, export or back up important local data before clearing site storage.</p>
        <button className="button button-primary" onClick={() => window.location.reload()}><RotateCcw size={16} />Reload application</button>
        <details><summary>Local diagnostic</summary><code>{this.state.error.message}</code></details>
      </section>
    </main>;
  }
}
