import { afterEach } from "vitest";

// Yield one macrotask after each test so synchronous CPU-heavy property tests
// never starve Node's libuv IPC poll phase for Vitest birpc onTaskUpdate acks.
afterEach(async () => {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
});
