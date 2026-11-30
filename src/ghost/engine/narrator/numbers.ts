import type { EvidenceEntry, SignalCode } from '../../sim';
import { DISPLAY_PRECISION, wallClock } from '../format';

const ONES: Readonly<Record<string, number>> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS: Readonly<Record<string, number>> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const UNIT_TIME: ReadonlySet<string> = new Set([
  'second',
  'seconds',
  'sec',
  'secs',
  'minute',
  'minutes',
  'min',
  'mins',
  'hour',
  'hours',
  'day',
  'days',
  "o'clock",
  'am',
  'pm',
  'rpm',
  'revolution',
  'revolutions',
  'amp',
  'amps',
  'ampere',
  'amperes',
  'degree',
  'degrees',
  'celsius',
  'millimetre',
  'millimetres',
  'millimeter',
  'millimeters',
  'mm',
  'percent',
]);

const ID_TOKEN = /\bEV-[A-Z]+(?:-[A-Z0-9]+)+\b/g;

function stripLeadingZeros(digits: string): string {
  const s = digits.replace(/^0+(?=\d)/, '');
  return s === '' ? '0' : s;
}

/** Replaces every match with a space, returning the remaining text and the matches. */
function take(
  text: string,
  re: RegExp,
  canon: (m: RegExpExecArray) => string,
  out: string[],
): string {
  return text.replace(re, (...args) => {
    const m = args.slice(0, -2) as unknown as RegExpExecArray;
    out.push(canon(m));
    return ' ';
  });
}

/** Steps 1-5: evidence IDs removed, then times, hex, thousands and decimals. Returns the leftover text too. */
function extractDigits(text: string): { tokens: string[]; rest: string } {
  const tokens: string[] = [];
  let rest = text.normalize('NFKC').replace(ID_TOKEN, ' ');
  rest = take(
    rest,
    /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g,
    (m) =>
      `${(m[1] as string).padStart(2, '0')}:${m[2] as string}` +
      (m[3] === undefined ? '' : `:${m[3]}`),
    tokens,
  );
  rest = take(
    rest,
    /\b0x[0-9a-f]+\b/gi,
    (m) =>
      `0x${(m[0] as string)
        .slice(2)
        .toLowerCase()
        .replace(/^0+(?=[0-9a-f])/, '')}`,
    tokens,
  );
  rest = take(
    rest,
    /\b\d{1,3}(?:,\d{3})+\b/g,
    (m) => stripLeadingZeros((m[0] as string).replace(/,/g, '')),
    tokens,
  );
  rest = take(
    rest,
    /(?<![\d.])\d+(?:\.\d+)?/g,
    (m) => {
      const [whole, frac] = (m[0] as string).split('.') as [string, string?];
      return frac === undefined
        ? stripLeadingZeros(whole)
        : `${stripLeadingZeros(whole)}.${frac}`;
    },
    tokens,
  );
  return { tokens, rest };
}

/** Values of the spelled-out numbers in one run of number words. */
function runValues(words: readonly string[]): number[] {
  const values: number[] = [];
  let total = 0;
  let current = 0;
  let open = false;
  let last: 'ones' | 'tens' | 'hundred' | 'thousand' | null = null;
  const flush = (): void => {
    if (open) values.push(total + current);
    total = 0;
    current = 0;
    open = false;
    last = null;
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i] as string;
    if (w === 'and') {
      const next = words[i + 1];
      if (
        last === 'hundred' &&
        next !== undefined &&
        (next in ONES || next in TENS)
      ) {
        continue;
      }
      flush();
      continue;
    }
    if (w in ONES) {
      const v = ONES[w] as number;
      if (last === 'ones' || (last === 'tens' && (v >= 10 || v === 0))) {
        flush();
      }
      current += v;
      open = true;
      last = 'ones';
    } else if (w in TENS) {
      if (last === 'ones' || last === 'tens') flush();
      current += TENS[w] as number;
      open = true;
      last = 'tens';
    } else if (w === 'hundred') {
      current = (current === 0 && !open ? 1 : current) * 100;
      open = true;
      last = 'hundred';
    } else if (w === 'thousand') {
      total += (current === 0 && !open ? 1 : current) * 1000;
      current = 0;
      open = true;
      last = 'thousand';
    }
  }
  flush();
  return values;
}

/** Step 6: spelled-out cardinals directly followed by a unit or time word. */
function extractSpelled(rest: string): string[] {
  const lowered = rest
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/(?<=[a-z])-(?=[a-z])/g, ' ');
  const parts = lowered.match(/[a-z']+|[^a-z'\s]+/g) ?? [];
  const isNumberWord = (w: string): boolean =>
    w in ONES || w in TENS || w === 'hundred' || w === 'thousand';
  const out: string[] = [];
  let i = 0;
  while (i < parts.length) {
    const w = parts[i] as string;
    if (!isNumberWord(w)) {
      i++;
      continue;
    }
    const run: string[] = [];
    let j = i;
    while (j < parts.length) {
      const p = parts[j] as string;
      if (isNumberWord(p) || (p === 'and' && run.length > 0)) {
        run.push(p);
        j++;
      } else break;
    }
    while (run.length > 0 && run[run.length - 1] === 'and') {
      run.pop();
      j--;
    }
    const next = parts[j];
    if (next !== undefined && UNIT_TIME.has(next)) {
      for (const v of runValues(run)) out.push(String(v));
    }
    i = Math.max(j, i + 1);
  }
  return out;
}

/** Canonical number tokens in text, in the design's order (IDs removed first). */
export function extractNumberTokens(text: string): string[] {
  const { tokens, rest } = extractDigits(text);
  return [...tokens, ...extractSpelled(rest)];
}

/** `roundHalfUp(raw, m)` with integer arithmetic only: raw / 10^m rounded half up. */
function roundHalfUp(raw: number, m: number): number {
  if (m === 0) return raw;
  const unit = 10 ** m;
  return Math.floor((raw + unit / 2) / unit);
}

function withDecimals(value: number, decimals: number): string {
  if (decimals === 0) return String(value);
  const scale = 10 ** decimals;
  const whole = Math.floor(value / scale);
  return `${whole}.${String(value - whole * scale).padStart(decimals, '0')}`;
}

/** Display forms of a raw value: the full precision, then each coarser rounding. */
export function valueForms(code: SignalCode, raw: number): string[] {
  const p = DISPLAY_PRECISION[code];
  const forms: string[] = [];
  for (let k = p; k >= 0; k--) {
    forms.push(withDecimals(roundHalfUp(raw, p - k), k));
  }
  return forms;
}

function hexForm(n: number): string {
  return `0x${n.toString(16)}`;
}

function pairDifferences(entries: readonly EvidenceEntry[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      out.push(
        String(
          Math.abs(
            (entries[i] as EvidenceEntry).t - (entries[j] as EvidenceEntry).t,
          ),
        ),
      );
    }
  }
  return out;
}

/** Every canonical number string a claim may use when it cites exactly these entries. */
export function allowedNumbers(
  entries: readonly EvidenceEntry[],
): ReadonlySet<string> {
  const allowed = new Set<string>();
  const add = (values: readonly string[]): void => {
    for (const v of values) allowed.add(v);
  };
  for (const e of entries) {
    const clock = wallClock(e.t);
    add([clock, clock.slice(0, 5)]);
    if (e.kind === 'sample' || e.kind === 'trend') {
      add(valueForms(e.code, e.raw));
      add([String(e.register)]);
      if (e.code === 'STS') add([hexForm(e.raw)]);
    } else if (e.kind === 'status-change') {
      add([String(e.raw), hexForm(e.raw), String(e.register), String(e.bit)]);
    } else {
      add([String(e.n)]);
      add(extractDigits(e.text).tokens);
    }
  }
  add(pairDifferences(entries));
  return allowed;
}
