/** Once the scene fails, it stays off until the page reloads (S8, 11.3). */
let sessionDisabled = false;

export function isSessionDisabled(): boolean {
  return sessionDisabled;
}

export function disableForSession(): void {
  sessionDisabled = true;
}
