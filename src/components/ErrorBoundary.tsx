import { Component, type ReactNode } from 'react';

/** Shows a message instead of a blank page if a screen crashes while rendering. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-mist px-5">
        <div className="card max-w-md text-center" role="alert">
          <h1 className="text-xl">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted">Please refresh the page. If it keeps happening, contact JCI Davao.</p>
          <p className="mt-3 break-words font-mono text-xs text-muted">{this.state.error.message}</p>
          <button className="btn btn-primary mt-4" onClick={() => window.location.reload()}>Refresh</button>
        </div>
      </div>
    );
  }
}
