import type { HypothesisId, QuestionIntent, Verdict } from '../engine';
import type { SignalCode, Witness } from '../sim';

/**
 * Every player-facing string of the investigation layer (design: Copy table).
 * No string gives safety advice or maintenance instructions (A8).
 * `{time}` is a `wallClock` label and `{name}` a `WITNESS_NAMES` value.
 */

const MODBUS_EXCEPTIONS: Readonly<Record<number, string>> = {
  1: 'Illegal Function',
  2: 'Illegal Data Address',
  3: 'Illegal Data Value',
  4: 'Server Device Failure',
};

export const copy = {
  appTitle: 'Ghost Shift',
  simulated: 'Simulated incident',
  noscript: 'Ghost Shift needs JavaScript to run this simulated investigation.',
  panelError: 'This panel failed to load. The other panels still work.',

  /** Used only by the ColdOpen screen. */
  coldOpen: {
    alarm: 'ALARM',
    stopped: 'Line 3 stopped 02:00:05',
    title: 'The 2:00 AM Line Stop',
    open: 'Open the case file',
  },

  loading: 'Loading the case file…',
  loadError: 'The case file could not be loaded.',
  retry: 'Retry',

  h: {
    timeline: 'Timeline',
    events: 'Events so far',
    signals: 'Signals',
    trend: 'Context trend: 8 hours before 01:50:00',
    wireTap: 'Modbus wire tap',
    alarmLog: 'Alarm log',
    status: 'Logbook status',
    notes: 'Shift notes',
    witnesses: 'Witnesses',
    testimony: 'Testimony',
    board: 'Evidence board',
    accuse: 'Accusation',
    verdict: 'Verdict',
    coroner: "Coroner's report",
  },

  seance: {
    label: 'Séance offline',
    description: 'Use offline testimony only',
    unreachable: 'Séance unreachable: offline testimony',
  },

  scrub: {
    label: 'Scrub time',
    start: '01:50:00',
    end: '02:05:00',
    back: '−1 s',
    forward: '+1 s',
    backName: 'Back one second',
    forwardName: 'Forward one second',
    previousEvent: 'Previous event',
    help: 'Arrows: 1 s · Shift+arrows: 10 s · Page Up/Down: 60 s · Home/End: start/end · [ : previous event',
  },
  events: {
    empty: 'No events yet.',
  },

  chart: {
    CUR: 'Motor current (The Drive)',
    TMP: 'Winding temperature (The Stator)',
    SPD: 'Belt speed (The Belt)',
    VIB: 'Vibration (The Bearing)',
  } as Readonly<Record<Exclude<SignalCode, 'STS'>, string>>,
  unit: {
    CUR: 'A',
    TMP: '°C',
    SPD: 'rpm',
    VIB: 'mm/s RMS',
  } as Readonly<Record<Exclude<SignalCode, 'STS'>, string>>,
  band: {
    label: 'normal',
    normal: 'normal',
    above: 'above normal',
    below: 'below normal',
  },
  trend: {
    VIB: 'Vibration trend',
    TMP: 'Winding temperature trend',
  } as Readonly<Record<'VIB' | 'TMP', string>>,

  tap: {
    request: 'Request',
    response: 'Response',
    fields:
      'Transaction ID · Protocol ID · Length · Unit ID · Function code · Starting address · Quantity · Byte count · Register values',
    columns: 'Address · Signal · Raw · Value',
    malformed: 'Malformed frame',
    stsNone: 'none',
    none: 'No poll yet.',
    label: {
      transactionId: 'Transaction ID',
      protocolId: 'Protocol ID',
      length: 'Length',
      unitId: 'Unit ID',
      functionCode: 'Function code',
      startAddress: 'Starting address',
      quantity: 'Quantity',
      byteCount: 'Byte count',
      exceptionCode: 'Exception code',
      values: 'Register values',
    },
    head: {
      address: 'Address',
      signal: 'Signal',
      raw: 'Raw',
      value: 'Value',
    },
  },

  log: {
    columns: 'Time · ID · Entry',
    empty: 'No alarms or status changes yet.',
    head: { time: 'Time', id: 'ID', entry: 'Entry', pin: 'Pin' },
  },
  /** Shape glyphs: alarm states are never colour alone. */
  glyph: {
    alarm: '▲',
    status: '◆',
    on: '■',
    off: '□',
    cross: '✕',
    check: '✓',
    question: '?',
  },
  latched: 'LATCHED · NOT ACKNOWLEDGED',
  bit: ['Run', 'Torque warning', 'Thermal trip', 'E-stop'] as readonly string[],
  on: 'ON',
  off: 'OFF',

  notes: {
    beforeShift: 'before this shift',
    empty: 'No notes yet.',
  },

  source: {
    drive: 'Motor current · 40001',
    stator: 'Winding temperature · 40002',
    belt: 'Belt speed · 40003',
    logbook: 'Status bits · 40004',
    bearing: 'Vibration · 40005',
    'day-shift': 'shift note',
    'night-watch': 'shift note',
  } as Readonly<Record<Witness, string>>,
  intent: {
    observe: 'What do you see now?',
    timeline: 'When did things change?',
    baseline: 'What is normal for you?',
    peak: 'What was your highest or lowest reading?',
    cause: 'Why did this happen?',
    accuse: 'Who is to blame?',
  } as Readonly<Record<Exclude<QuestionIntent, 'other'>, string>>,
  ask: {
    label: 'Ask your own question',
    button: 'Ask',
  },
  testimony: {
    empty: 'Choose a witness and ask a question.',
    hidden: 'Testimony from a later time is hidden.',
  },
  unsupported: {
    stamp: 'UNSUPPORTED',
    text: 'This witness cannot back that up.',
  },
  sourceLine: {
    prefix: 'Source: ',
    live: 'séance',
    cache: 'casebook',
    template: 'template',
    liveLong: 'live model',
    cacheLong: 'cached testimony',
    templateLong: 'built-in text',
  },
  noAnswer: 'The witness does not answer.',

  pin: 'Pin',
  unpin: 'Unpin',
  board: {
    empty: 'No pins yet. Pin evidence from the charts, logs and notes.',
    full: 'Board full (64)',
  },

  detail: {
    fields: 'Time · Witness · Register · Raw value · Summary',
    label: {
      id: 'ID',
      time: 'Time',
      witness: 'Witness',
      register: 'Register',
      raw: 'Raw value',
      summary: 'Summary',
    },
  },
  close: 'Close',

  accuse: {
    legend: 'Choose a root cause',
    button: 'Accuse',
  },
  hyp: {
    'H1-motor-thermal': 'Motor overheated',
    'H2-bearing': 'Bearing seized',
    'H3-jam': 'Conveyor jammed',
  } as Readonly<Record<HypothesisId, string>>,
  verdict: {
    none: 'No accusation yet.',
    word: {
      supported: 'SUPPORTED',
      contradicted: 'CONTRADICTED',
      insufficient: 'INSUFFICIENT',
    } as Readonly<Record<Verdict, string>>,
    contradicting: 'Contradicting evidence',
    pinned: 'pinned',
    notPinned: 'not pinned',
  },
  hint: {
    heading: 'Missing evidence',
    showMe: 'Show me',
    none: 'None visible yet',
  },
  reveal: 'Reveal',

  coroner: {
    reference: 'For reference',
    yourPin: 'your pin',
  },

  /** Should (requirements 23 to 27). */
  replayColdOpen: 'Replay cold open',
  reduceEffects: 'Reduce effects',
  reduceEffectsDescription: 'Turn off animation and flicker',
  mute: 'Mute sound',
  unmute: 'Unmute sound',
  revealConfirm: 'This shows the full causal chain.',
  revealConfirmButton: 'Show it',
  cancel: 'Cancel',
  clearPins: 'Clear all pins',
  clearPinsConfirm: 'Remove every pin, including hidden ones?',
  clearPinsConfirmButton: 'Clear',
  probe: {
    heading: 'Send your own FC03 request',
    offset: 'Starting offset (0–65535)',
    quantity: 'Quantity (1–125)',
    send: 'Send to PLC',
    invalid:
      'Enter a starting offset from 0 to 65535 and a quantity from 1 to 125, with the range ending at 65535 or lower.',
    noReply: 'The PLC did not reply.',
    failed: 'The probe failed. The other panels still work.',
  },
  about: 'About',
  aboutText:
    'Ghost Shift is a training and incident-review game. Every value in it is simulated. It is not industrial control, safety, or diagnostic software.',

  // Template strings.
  eventItem: (time: string, summary: string): string => `${time} · ${summary}`,
  readout: (
    value: string,
    unit: string,
    bandStatus: string,
    id: string,
  ): string => `${value} ${unit} · ${bandStatus} · ${id}`,
  trendSummary: (s: {
    lowest: { value: string; id: string };
    highest: { value: string; id: string };
    unit: string;
    lo: string;
    hi: string;
  }): string =>
    `Lowest ${s.lowest.value} ${s.unit} (${s.lowest.id}), highest ${s.highest.value} ${s.unit} (${s.highest.id}). Normal band ${s.lo}–${s.hi} ${s.unit}.`,
  tapPoll: (time: string): string => `Poll at ${time}`,
  hoverReadout: (
    time: string,
    value: string,
    unit: string,
    id: string,
  ): string => `${time} · ${value} ${unit} · ${id}`,
  trendPoint: (name: string): string => `${name}: points`,
  trendPointHelp:
    'Arrows: 1 point · Shift+arrows: 10 · Page Up/Down: 60 · Home/End',
  modbusException: (code: number): string =>
    `Exception ${String(code).padStart(2, '0')}: ${MODBUS_EXCEPTIONS[code] ?? 'Unknown exception'}`,
  statusSample: (id: string): string => `Status word ${id}`,
  pending: (name: string): string => `Waiting for ${name}…`,
  testimonyLabel: (name: string, time: string): string => `${name} at ${time}`,
  silent: (name: string, time: string): string =>
    `${name} has nothing to say at ${time}.`,
  askCount: (n: number): string => `${n}/200`,
  testimonyAnnouncement: (a: {
    name: string;
    time: string;
    claims: readonly string[];
    unsupported: boolean;
  }): string =>
    `${a.name} at ${a.time}: ${a.claims.join(' ')}${a.unsupported ? ' Unsupported.' : ''}`,
  hiddenPins: (n: number, time: string): string =>
    `${n} pin(s) hidden: later than ${time}`,
  detailTitle: (id: string): string => `Evidence ${id}`,
  attached: (n: number): string => `Evidence attached: ${n} pin(s)`,
  verdictAccused: (label: string, time: string): string =>
    `Accused: ${label} at ${time}`,
  verdictHidden: (time: string): string =>
    `Verdict recorded at ${time}. Return to that time or later to view it.`,
  verdictAnnouncement: (word: string, label: string): string =>
    `Verdict: ${word}. ${label}.`,
  coronerStep: (n: number): string => `Step ${n}`,
  reportHidden: (time: string): string =>
    `Report recorded at ${time}. Return to that time or later to view it.`,
  returnTo: (time: string): string => `Return to ${time}`,
  alarmCrossed: (summary: string): string => summary,
};
