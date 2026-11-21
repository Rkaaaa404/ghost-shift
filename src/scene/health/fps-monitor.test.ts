import { describe, expect, it } from 'vitest';
import {
  initFps,
  pauseFps,
  stepFps,
  type FpsResult,
  type FpsState,
} from './fps-monitor';

/** Feeds frames at a steady rate from `from` for `ms`; returns the final state and every result. */
function run(
  state: FpsState,
  from: number,
  ms: number,
  fps: number,
): { state: FpsState; results: FpsResult[]; end: number } {
  const step = 1000 / fps;
  const results: FpsResult[] = [];
  let s = state;
  let t = from;
  for (; t <= from + ms; t += step) {
    const r = stepFps(s, t);
    s = r.state;
    results.push(r.result);
  }
  return { state: s, results, end: t };
}

describe('fps monitor', () => {
  it('reports ok at 30 fps', () => {
    const { results } = run(initFps(), 0, 8000, 30);
    expect(results).toContain('ok');
    expect(results).not.toContain('too-slow');
  });

  it('reports too-slow at 20 fps', () => {
    const { results } = run(initFps(), 0, 8000, 20);
    expect(results).toContain('too-slow');
    expect(results).not.toContain('ok');
  });

  it('measures nothing during the first 2000 ms', () => {
    // 5 fps would fail a window, but warm-up frames are ignored.
    const { results } = run(initFps(), 0, 1900, 5);
    expect(results.every((r) => r === 'measuring')).toBe(true);
  });

  it('resets on a gap over 250 ms', () => {
    const a = run(initFps(), 0, 6000, 60);
    expect(a.state.measureStart).not.toBeNull();
    const r = stepFps(a.state, a.end + 300);
    expect(r.result).toBe('measuring');
    expect(r.state.measureStart).toBeNull();
    expect(r.state.frames).toBe(0);
    expect(r.state.warmStart).toBe(a.end + 300);
  });

  it('resets on pause', () => {
    const a = run(initFps(), 0, 6000, 60);
    const p = pauseFps(a.state);
    expect(p.warmStart).toBeNull();
    expect(p.measureStart).toBeNull();
    expect(p.frames).toBe(0);
  });

  it('gives one verdict and stops measuring after ok', () => {
    const a = run(initFps(), 0, 8000, 60);
    expect(a.state.verdict).toBe('ok');
    const after = stepFps(pauseFps(a.state), a.end + 5000);
    expect(after.result).toBe('ok');
    expect(after.state.warmStart).toBeNull();
  });
});
