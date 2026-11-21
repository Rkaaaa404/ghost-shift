import type {
  EvidenceEntry,
  EvidenceLedger,
  SignalCode,
  Witness,
} from '../../sim';
import type { CaseConfig } from '../case-config';
import { formatValue, wallClock } from '../format';
import { SENSOR_WITNESSES, SIGNALS_BY_WITNESS } from '../witnesses';
import { inBand } from './buckets';
import { CAUSE_SEEKING } from './intents';
import type { QuestionIntent } from './intents';
import type { Claim, NarratorResponse } from './schema';

/**
 * Template tier: testimony built only from the witness's own visible entries.
 * Every number comes from `formatValue` and `wallClock`, the same functions
 * the validator uses, so check 4 passes by construction. Fixed phrases carry
 * no digits and no blocked term.
 */

type Valued = Extract<EvidenceEntry, { kind: 'sample' | 'trend' }>;

const UNIT: Readonly<Record<SignalCode, string>> = {
  CUR: 'A',
  TMP: '\u00b0C',
  SPD: 'rpm',
  VIB: 'mm/s',
  STS: '',
};

const QUANTITY: Readonly<Record<SignalCode, string>> = {
  CUR: 'current',
  TMP: 'winding temperature',
  SPD: 'conveyor speed',
  VIB: 'vibration',
  STS: 'status bits',
};

function compare(a: EvidenceEntry, b: EvidenceEntry): number {
  if (a.t !== b.t) return a.t - b.t;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const isValued = (e: EvidenceEntry): e is Valued =>
  e.kind === 'sample' || e.kind === 'trend';

/** "1103 rpm", "39.0 A", "status word 3". */
function reading(e: Valued): string {
  const v = formatValue(e.code, e.raw);
  return e.code === 'STS' ? `status word ${v}` : `${v} ${UNIT[e.code]}`;
}

function hex(raw: number): string {
  return `0x${raw.toString(16)}`;
}

function claim(text: string, entries: readonly EvidenceEntry[]): Claim {
  return {
    text,
    evidence_ids: [...new Set(entries.map((e) => e.id))],
  };
}

function extreme(
  entries: readonly Valued[],
  pickHigh: boolean,
): Valued | undefined {
  let best: Valued | undefined;
  for (const e of entries) {
    if (
      best === undefined ||
      (pickHigh ? e.raw > best.raw : e.raw < best.raw)
    ) {
      best = e;
    }
  }
  return best;
}

function sensorClaims(
  ledger: EvidenceLedger,
  config: CaseConfig,
  witness: Witness,
  cursor: number,
  pins: readonly string[],
  intent: QuestionIntent,
): Claim[] {
  const own = ledger
    .visibleAt(cursor)
    .filter((e) => e.witness === witness)
    .sort(compare);
  const samples = own.filter((e): e is Valued => e.kind === 'sample');
  const trend = own.filter((e): e is Valued => e.kind === 'trend');
  const series = samples.length > 0 ? samples : trend;
  const latest = series[series.length - 1];
  if (latest === undefined) {
    const e = own[own.length - 1] as EvidenceEntry;
    return [claim(`At ${wallClock(e.t)} I recorded: ${e.summary}.`, [e])];
  }
  const code = latest.code;
  const first = samples.find((e) => !inBand(e, config.bands));
  const last =
    first === undefined
      ? undefined
      : samples.filter((e) => e.t < first.t && inBand(e, config.bands)).pop();
  const pinned = pins
    .map((id) => ledger.byId(id))
    .filter(
      (e): e is Valued =>
        e !== undefined &&
        e.t <= cursor &&
        e.witness === witness &&
        isValued(e),
    )
    .sort(compare)[0];

  const observe = (): Claim[] => {
    const out: Claim[] = [
      claim(`At ${wallClock(latest.t)} I read ${reading(latest)}.`, [latest]),
    ];
    if (first !== undefined && last !== undefined) {
      out.push(
        claim(
          `At ${wallClock(last.t)} I read ${reading(last)}. At ${wallClock(first.t)}, ${reading(first)}.`,
          [last, first],
        ),
      );
    }
    if (pinned !== undefined) {
      out.push(
        claim(
          `You pinned my reading at ${wallClock(pinned.t)}: ${reading(pinned)}.`,
          [pinned],
        ),
      );
    }
    return out;
  };

  switch (intent) {
    case 'observe':
      return observe();
    case 'timeline': {
      if (first !== undefined && last !== undefined) {
        const d = first.t - last.t;
        return [
          claim(
            `My last usual reading was ${reading(last)} at ${wallClock(last.t)}. ${d} seconds later, at ${wallClock(first.t)}, I read ${reading(first)}.`,
            [last, first],
          ),
        ];
      }
      const lo = extreme(series, false) as Valued;
      const hi = extreme(series, true) as Valued;
      return [
        claim(
          `Up to ${wallClock(latest.t)} my readings stayed between ${reading(lo)} and ${reading(hi)}.`,
          [lo, hi, latest],
        ),
      ];
    }
    case 'baseline': {
      if (trend.length > 0) {
        const lo = extreme(trend, false) as Valued;
        const hi = extreme(trend, true) as Valued;
        return [
          claim(
            `Before the window opened my trend ran between ${reading(lo)} and ${reading(hi)}.`,
            [lo, hi],
          ),
        ];
      }
      const s0 = series[0] as Valued;
      return [
        claim(
          `When the window opened at ${wallClock(s0.t)} I read ${reading(s0)}.`,
          [s0],
        ),
      ];
    }
    case 'peak': {
      const hi = extreme(series, true) as Valued;
      const out = [
        claim(
          `My highest reading so far was ${reading(hi)} at ${wallClock(hi.t)}.`,
          [hi],
        ),
      ];
      if (witness === 'belt') {
        const lo = extreme(series, false) as Valued;
        out.push(
          claim(
            `My lowest reading so far was ${reading(lo)} at ${wallClock(lo.t)}.`,
            [lo],
          ),
        );
      }
      return out;
    }
    default:
      return [
        ...observe(),
        claim(
          `I only measure ${QUANTITY[code]}. I cannot tell you why it changed.`,
          [latest],
        ),
      ];
  }
}

function logbookExtras(
  ledger: EvidenceLedger,
  witness: Witness,
  cursor: number,
): { alarms: Claim[]; bit: Claim[] } {
  const own = ledger
    .visibleAt(cursor)
    .filter((e) => e.witness === witness)
    .sort(compare);
  const alarms = own
    .filter((e) => e.kind === 'alarm')
    .map((a) =>
      claim(
        `At ${wallClock(a.t)} alarm ${a.kind === 'alarm' ? a.n : 0} read "${a.kind === 'alarm' ? a.text : ''}".`,
        [a],
      ),
    );
  const latest = own.filter((e) => e.kind === 'sample').pop();
  const bit: Claim[] = [];
  if (
    latest !== undefined &&
    latest.kind === 'sample' &&
    (latest.raw & 2) !== 0
  ) {
    const set = own
      .filter((e) => e.kind === 'status-change' && e.bit === 1 && e.value === 1)
      .pop();
    if (set !== undefined) {
      bit.push(
        claim(
          `As of ${wallClock(latest.t)} bit ${set.kind === 'status-change' ? set.bit : 1}, torque warning, is still set: status ${hex(latest.raw)}.`,
          [set, latest],
        ),
      );
    }
  }
  return { alarms, bit };
}

function humanClaims(
  ledger: EvidenceLedger,
  witness: Witness,
  cursor: number,
): Claim[] {
  return ledger
    .visibleAt(cursor)
    .filter((e) => e.witness === witness && e.kind === 'note')
    .sort(compare)
    .reverse()
    .slice(0, 4)
    .map((e) =>
      claim(
        `I wrote at ${wallClock(e.t)}: "${e.kind === 'note' ? e.text : ''}" (${e.id}).`,
        [e],
      ),
    );
}

/** Pure. Callers guarantee the witness has at least one own visible entry. */
export function templateTestimony(
  ledger: EvidenceLedger,
  config: CaseConfig,
  witness: Witness,
  cursor: number,
  pins: readonly string[],
  intent: QuestionIntent,
  supportedState: boolean,
): NarratorResponse {
  let claims: Claim[];
  if (SENSOR_WITNESSES.includes(witness)) {
    claims = sensorClaims(ledger, config, witness, cursor, pins, intent);
    if (SIGNALS_BY_WITNESS[witness].includes('STS')) {
      const { alarms, bit } = logbookExtras(ledger, witness, cursor);
      const keep = alarms.slice(-3);
      const lead = [...claims.slice(0, 1), ...bit, ...claims.slice(1)];
      claims = [...lead.slice(0, 4 - keep.length), ...keep];
    }
  } else {
    claims = humanClaims(ledger, witness, cursor);
  }
  return {
    claims: claims.slice(0, 4),
    unsupported:
      intent === 'other' || (CAUSE_SEEKING.has(intent) && !supportedState),
  };
}
