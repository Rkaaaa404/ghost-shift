/** Invariant violation inside the simulator. Always a bug, never user input. */
export class SimError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SimError';
  }
}
