import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("UI ERROR CAUGHT:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div style={{
          height: '100vh', width: '100vw', background: 'var(--bg-darker)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-primary)', textAlign: 'center', padding: 20
        }}>
          <div style={{
            fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 700,
            letterSpacing: '0.12em', color: 'var(--accent-red)',
            background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.25)',
            padding: '4px 10px', borderRadius: 2, marginBottom: 16
          }}>
            [CRITICAL INTERFACE EXCEPTION]
          </div>
          <h2 style={{ fontFamily: 'var(--mono)', fontSize: 16, letterSpacing: '0.04em', marginBottom: 10 }}>SYSTEM ERROR DETECTED</h2>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-muted)', maxWidth: 500, lineHeight: 1.5 }}>
            {this.state.error?.message || "Critical interface failure occurred."}
          </p>
          <button 
            onClick={() => window.location.reload()}
            style={{
              marginTop: 24, padding: '8px 20px', background: '#161b22',
              border: '1px solid var(--border-default)', color: 'var(--text-primary)', borderRadius: 2, cursor: 'pointer',
              fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '0.06em'
            }}
          >
            REBOOT SYSTEM
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
