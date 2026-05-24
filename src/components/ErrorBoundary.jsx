import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="cw-page lg-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="cw-card" style={{ maxWidth: 420, textAlign: 'center', padding: '48px 40px' }}>
          <div style={{ fontSize: 48, lineHeight: 1, marginBottom: 16, opacity: 0.5 }}>⚠</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: 'var(--fg-2)', marginBottom: 32 }}>
            An unexpected error occurred. Reload the page or go back to start over.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              className="cw-btn cw-btn--ghost"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
            <button
              className="cw-btn cw-btn--primary"
              onClick={() => { window.location.href = '/login'; }}
            >
              Back to login
            </button>
          </div>
        </div>
      </div>
    );
  }
}
