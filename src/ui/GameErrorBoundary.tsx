import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Top-level error boundary so unexpected WebGL/Three.js or state faults render a
 * recoverable VHS fallback instead of crashing to a blank screen.
 */
export class GameErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Unexpected runtime fault",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[DeadHour] UI/Scene fault caught:", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "#050608",
          color: "#f4f4f5",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          textAlign: "center",
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        <div style={{ color: "#ef4444", fontSize: 12, letterSpacing: 3, marginBottom: 8 }}>
          CAMCORDER RECOVERY • SIGNAL INTERRUPTED
        </div>
        <h2 style={{ fontSize: 24, marginBottom: 10 }}>MILE 47 SESSION RECOVERABLE FAULT</h2>
        <p style={{ maxWidth: 480, fontSize: 12, color: "#a1a1aa", marginBottom: 20 }}>
          {this.state.message}
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{
            background: "#dc2626",
            color: "#ffffff",
            border: "none",
            padding: "10px 20px",
            borderRadius: 6,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          REBOOT SHIFT
        </button>
      </div>
    );
  }
}
