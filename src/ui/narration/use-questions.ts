import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import type { Question } from '../../engine';
import type { Witness } from '../../sim';
import { LIVE_TIMEOUT_MS, PROBE_TIMEOUT_MS } from '../constants';
import type { Action } from '../state/actions';
import { effectiveOffline } from '../state/selectors';
import type { QuestionLabel, UiState } from '../state/state';
import { buildNarrateBody, buildNarrateRequest } from './request-body';
import { probeEndpoint, routeQuestion } from './router';

/** What the log shows for a question: an intent button, or the player's own words (kept in memory only, R9). */
export function labelOf(question: Question): QuestionLabel {
  if ('text' in question) return { kind: 'text', text: question.text };
  return question.intent === 'other'
    ? { kind: 'text', text: '' }
    : { kind: 'intent', intent: question.intent };
}

/** Sends a question to a witness (the selected one by default) at the current cursor. */
export type Ask = (question: Question, witness?: Witness) => void;

/**
 * The question flow (design: Witness panel and question flow). `ask` is
 * stable: it reads the latest state from a ref at call time, so components
 * that only hold `ask` do not re-render when the cursor moves.
 */
export function useQuestions(
  state: UiState,
  dispatch: Dispatch<Action>,
  fetchFn: typeof fetch,
): Ask {
  const latest = useRef(state);
  latest.current = state;
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const probed = useRef(false);

  // The endpoint probe runs once per session: at startup when the séance is on,
  // otherwise the first time the player turns offline mode off (U5).
  useEffect(() => {
    if (state.seanceOffline || probed.current) return;
    probed.current = true;
    dispatch({ type: 'probeStarted' });
    void probeEndpoint({
      fetch: fetchRef.current,
      probeTimeoutMs: PROBE_TIMEOUT_MS,
    }).then((available) => dispatch({ type: 'probeFinished', available }));
  }, [state.seanceOffline, dispatch]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  return useCallback<Ask>(
    (question, witness) => {
      const s = latest.current;
      if (s.load.status !== 'ready') return;
      const data = s.load.data;
      const target = witness ?? s.selectedWitness;

      const seq = (seqRef.current += 1);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      dispatch({
        type: 'questionSent',
        seq,
        witness: target,
        cursor: s.cursor,
        question: labelOf(question),
      });

      const body = buildNarrateBody(s, data, question, target);
      const req = buildNarrateRequest(s, data, question, target);
      void routeQuestion(
        { req, body, offline: effectiveOffline(s), signal: controller.signal },
        {
          fetch: fetchRef.current,
          ledger: data.ledger,
          index: data.index,
          cache: data.cache,
          probeTimeoutMs: PROBE_TIMEOUT_MS,
          liveTimeoutMs: LIVE_TIMEOUT_MS,
        },
      ).then((result) =>
        dispatch({
          type: 'narrationReceived',
          seq,
          body: result.body,
          live: result.live,
        }),
      );
    },
    [dispatch],
  );
}
