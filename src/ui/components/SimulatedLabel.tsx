import { copy } from '../copy';

/** The "Simulated incident" label: visible text, part of the accessible text (1.2). */
export function SimulatedLabel(): React.JSX.Element {
  return <span className="gs-simulated">{copy.simulated}</span>;
}
