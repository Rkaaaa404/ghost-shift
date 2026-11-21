import { SimulatedLabel } from '../components/SimulatedLabel';
import { copy } from '../copy';

interface LoadingScreenProps {
  status: 'loading' | 'error';
  onRetry: () => void;
}

/** Shown while the case builds, or when it could not be built (requirement 2). No panels. */
export function LoadingScreen({
  status,
  onRetry,
}: LoadingScreenProps): React.JSX.Element {
  return (
    <main className="gs-screen gs-loading">
      <h1>{copy.appTitle}</h1>
      <SimulatedLabel />
      {status === 'loading' ? (
        <p role="status">{copy.loading}</p>
      ) : (
        <>
          <p role="alert">{copy.loadError}</p>
          <button type="button" onClick={onRetry}>
            {copy.retry}
          </button>
        </>
      )}
    </main>
  );
}
