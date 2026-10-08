import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--accent-red)",
            borderRadius: 2,
            padding: "20px 18px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              color: "var(--accent-red)",
              fontSize: 12,
              fontWeight: 700,
              fontFamily: "var(--mono)",
              marginBottom: 6,
              letterSpacing: "0.06em",
            }}
          >
            [COMPONENT EXCEPTION]
          </div>
          <div
            style={{
              color: "var(--text-muted)",
              fontSize: 10,
              fontFamily: "var(--mono)",
              marginBottom: 14,
            }}
          >
            {this.state.error?.message || "An unexpected error occurred."}
          </div>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              background: "#161b22",
              border: "1px solid var(--border-default)",
              color: "var(--text-primary)",
              borderRadius: 2,
              padding: "4px 14px",
              fontSize: 10,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "var(--mono)",
              letterSpacing: "0.06em",
            }}
          >
            RETRY
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
