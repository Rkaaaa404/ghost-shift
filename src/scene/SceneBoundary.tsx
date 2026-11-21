import { Component } from 'react';
import type { ReactNode } from 'react';
import type { FailReason } from './health/fail-reason';

interface SceneBoundaryProps {
  children: ReactNode;
  onFail: (reason: FailReason) => void;
}

/** Catches a render error under the canvas and gives the scene up for the session (11.3). */
export class SceneBoundary extends Component<
  SceneBoundaryProps,
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onFail('render-error');
  }

  override render(): ReactNode {
    return this.state.failed ? <></> : this.props.children;
  }
}
