import { useContext, useEffect, useRef, useState } from 'react';
import { ShellContext } from '../components/ShellControls';
import type { AlarmLevel } from '../scene-model';
import type { UiState } from '../state/state';
import { initialAlarmLevel, nextAlarmLevel } from './ghost-alarm';

/**
 * The ghost level of the room (night-atmosphere D10, I5). It moves only when
 * `state.current` gets a new `seq`, so the cursor never changes it. It reads
 * no verdict text. On a rise it calls `klaxonAt` once with the new level.
 */
export function useAlarmLevel(state: UiState): AlarmLevel {
  const { klaxonAt } = useContext(ShellContext);
  const current = state.current;
  const [level, setLevel] = useState<AlarmLevel>(() =>
    initialAlarmLevel(state.accusationCount, current?.result.verdict ?? null),
  );
  // The last Current_Result this hook has counted. An old result at mount is already counted.
  const seenSeq = useRef<number | null>(current?.seq ?? null);
  const levelRef = useRef<AlarmLevel>(level);

  useEffect(() => {
    if (current === null || current.seq === seenSeq.current) return;
    seenSeq.current = current.seq;
    const before = levelRef.current;
    const next = nextAlarmLevel(before, current.result.verdict);
    levelRef.current = next;
    setLevel(next);
    if (next > before) klaxonAt?.(next);
  }, [current, klaxonAt]);

  return level;
}
