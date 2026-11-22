import { check, wallClock } from '../../engine';
import type { CheckerResult, H3Condition } from '../../engine';
import type { EvidenceId, EvidenceLedger } from '../../sim';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { LedgerIndex } from '../data/ledger-index';
import { effectiveResult, knownEnd, visiblePins } from '../state/selectors';
import type { HintSituation, HintTier, UiState } from '../state/state';
import {
  CASE_1_ANSWER,
  SITUATION_FOR_CONDITION,
  SITUATION_TIERS,
  STORY_ORDER,
  chipRowLabel,
  staticTierText,
} from './hint-table';

export interface HintInput {
  ledger: EvidenceLedger;
  index: LedgerIndex;
  cursor: number;
  visiblePins: readonly EvidenceId[];
  effective: CheckerResult | null;
  knownEnd: number;
}

export interface HintChip {
  label: string;
  ids: readonly EvidenceId[];
}

export interface HintTierView {
  tier: HintTier;
  text: string;
  chips: readonly HintChip[];
  /** Set when the text holds a Player_Time (the not-visible text). */
  playerTime?: string;
}

export interface HintView {
  situation: HintSituation;
  /** Tier 1..max for this situation. */
  tiers: readonly HintTierView[];
}

/** The input for the state, with the same data access as the rest of the layer. */
export function hintInputFor(state: UiState, data: CaseData): HintInput {
  return {
    ledger: data.ledger,
    index: data.index,
    cursor: state.cursor,
    visiblePins: visiblePins(state, data.index),
    effective: effectiveResult(state)?.result ?? null,
    knownEnd: knownEnd(state),
  };
}

function tierViews(
  situation: HintSituation,
  input: HintInput,
  tier3: { text: string; chips: readonly HintChip[]; playerTime?: string },
  tiers: readonly HintTier[] = SITUATION_TIERS[situation],
): readonly HintTierView[] {
  const known = wallClock(input.knownEnd);
  const out: HintTierView[] = [];
  for (const tier of tiers) {
    if (tier === 3) {
      out.push({ tier, ...tier3 });
      continue;
    }
    const raw = staticTierText(situation, tier) ?? '';
    const hasKnown = raw.includes(copy.hints.knownPlaceholder);
    out.push({
      tier,
      text: hasKnown ? copy.hints.withKnown(raw, known) : raw,
      chips: [],
      ...(hasKnown ? { playerTime: known } : {}),
    });
  }
  return out;
}

/**
 * Chooses the hint situation and its tiers (design, Hints). Everything comes
 * from the cursor-bounded `check()` result for the case's answer, the
 * Visible_Pins and Static_Text, so the Ledger and `truncated(c)` give the same
 * view (P6, R14). No network and no narrator.
 */
export function chooseHint(input: HintInput): HintView {
  if (input.effective?.verdict === 'supported') {
    return {
      situation: 'solved',
      tiers: tierViews('solved', input, { text: '', chips: [] }),
    };
  }
  const result = check(input.ledger, {
    hypothesis: CASE_1_ANSWER,
    pins: input.visiblePins,
    cursor: input.cursor,
  });
  if (!result.ok) {
    // Only the nudge, which names nothing (Error handling).
    return {
      situation: 'not-visible',
      tiers: tierViews('not-visible', input, { text: '', chips: [] }, [1]),
    };
  }
  const r = result.value;
  if (r.verdict === 'supported') {
    return {
      situation: 'ready',
      tiers: tierViews('ready', input, {
        text: copy.hints.answerReady(copy.hyp[CASE_1_ANSWER]),
        chips: [],
      }),
    };
  }
  const missing = new Map<H3Condition, readonly EvidenceId[]>(
    r.missingEvidence.map((m) => [m.condition, m.candidateIds]),
  );
  const missingInOrder = STORY_ORDER.filter((c) => missing.has(c));
  const first = missingInOrder[0];
  const anyHidden = missingInOrder.some(
    (c) => (missing.get(c) ?? []).length === 0,
  );
  const situation: HintSituation =
    first === undefined || (missing.get(first) ?? []).length === 0
      ? 'not-visible'
      : SITUATION_FOR_CONDITION[first];
  const known = wallClock(input.knownEnd);
  const notVisible = copy.hints.withKnown(
    copy.hints.tiers['not-visible'][3] ?? '',
    known,
  );
  const tier3 = anyHidden
    ? { text: notVisible, chips: [] as readonly HintChip[], playerTime: known }
    : {
        text: copy.hints.answerFind(copy.hyp[CASE_1_ANSWER]),
        chips: STORY_ORDER.map((c): HintChip =>
          missing.has(c)
            ? { label: chipRowLabel(c), ids: missing.get(c) ?? [] }
            : {
                label: `${chipRowLabel(c)} ${copy.hints.alreadyPinned}`,
                ids: [],
              },
        ),
      };
  return { situation, tiers: tierViews(situation, input, tier3) };
}

/** The tiers the player has opened for a view: tier 1 up to the highest opened (18.1). */
export function openedTiers(
  view: HintView,
  opened: UiState['hints']['opened'],
): readonly HintTierView[] {
  const highest = opened[view.situation] ?? 0;
  return view.tiers.filter((t) => t.tier <= highest);
}

/** The next tier the popover offers ("Another hint"), or null when all are open. */
export function nextTier(
  view: HintView,
  opened: UiState['hints']['opened'],
): HintTier | null {
  const next = ((opened[view.situation] ?? 0) + 1) as HintTier;
  return view.tiers.some((t) => t.tier === next) ? next : null;
}
