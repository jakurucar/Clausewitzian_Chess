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
      <div
        className="cw-page lg-page"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <div
          className="cw-card"
          style={{ maxWidth: 420, textAlign: 'center', padding: '48px 40px' }}
        >
          <div style={{ fontSize: 48, lineHeight: 1, marginBottom: 20 }}>♜</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            Friction blocked this move
          </h1>
          <p style={{ fontSize: 14, color: 'var(--fg-2)', marginBottom: 4 }}>
            An unexpected error brought the game to a halt.
          </p>
          <p style={{ fontSize: 12, color: 'var(--fg-3)', fontStyle: 'italic', marginBottom: 32 }}>
            "Everything is very simple in war, but the simplest thing is difficult."
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button className="cw-btn cw-btn--ghost" onClick={() => window.location.reload()}>
              Reload
            </button>
            <button
              className="cw-btn cw-btn--primary"
              onClick={() => {
                window.location.href = '/login';
              }}
            >
              Back to login
            </button>
          </div>
        </div>
      </div>
    );
  }
}
