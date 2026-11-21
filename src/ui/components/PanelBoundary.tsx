import { Component } from 'react';
import type { ReactNode } from 'react';
import { copy } from '../copy';
import { Panel } from './Panel';

interface Props {
  /** Heading kept in the fallback, so the region stays named. */
  heading: string;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Error boundary for one panel (1.5). A class component, because React error
 * boundaries require one. A throwing child shows a plain message in place of
 * the panel; the other panels keep working.
 */
export class PanelBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return (
        <Panel heading={this.props.heading}>
          <p className="gs-panel-error">{copy.panelError}</p>
        </Panel>
      );
    }
    return this.props.children;
  }
}
