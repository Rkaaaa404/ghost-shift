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
  noscript: 'Ghost Shift needs JavaScript to run this simulated investigation.',
  panelError:
    'This panel fainted. The other panels still work. Carry on without it.',

  /** Used only by the ColdOpen screen. */
  coldOpen: {
    alarm: 'ALARM',
    stopped: 'Line 3 stopped 02:00:05',
    title: 'The 2:00 AM Line Stop',
    hook: 'The night shift says the motor cooked itself. The machines stayed up all night and saw everything. One of them is lying.',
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
    board: 'Pinned clues',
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
      pin: 'Pin',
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
    drive: 'Motor current sensor',
    stator: 'Winding temperature sensor',
    belt: 'Belt speed sensor',
    logbook: 'PLC status and alarms',
    bearing: 'Vibration sensor',
    'day-shift': 'Shift note',
    'night-watch': 'Shift notes',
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
  noAnswer: 'The witness stays silent. Try a different question.',

  pin: 'Pin',
  unpin: 'Unpin',
  board: {
    full: 'Board full (64)',
  },
  /** The Proof_Board (gameplay-clarity 7.1 to 7.6). Slot labels and prompts are in slot order. */
  proof: {
    slot: [
      'Normal before',
      'First change',
      'Resulting strain',
    ] as readonly string[],
    empty: [
      'Empty. Nobody has seen the line healthy yet. Pin a normal reading.',
      'Empty. Something moved first. Pin the earliest reading outside normal.',
      'Empty. Something groaned after. Pin the reading or status change that followed.',
    ] as readonly string[],
    strainTip:
      'That alarm only shouts. Pin the reading or status change behind it to fill slot 3.',
    supporting: 'Supporting notes and alarms',
    supportingEmpty: 'Nothing extra pinned.',
    /** The accessible name of an Unpin button on a slot entry. */
    unpinName: (id: string): string => `Unpin ${id}`,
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
    legend: 'What stopped Line 3?',
    button: 'Accuse',
    expectLabel: 'What you would expect to see',
    /** Act headings (gameplay-clarity 7.2). */
    act1: 'Act 1: Pick a suspect',
    act2: 'Act 2: Show your proof',
    /** The Cover_Story_Tag on the motor-heat cause (gameplay-clarity 7.3). */
    coverStory: "Night shift's claim",
    disproved: '✕ Disproved',
  },
  /** One Cause_Line per hypothesis (13.7 to 13.11), worded from the checker rules. */
  causeLine: {
    'H1-motor-thermal':
      'The winding heats up first. Current, speed and alarms change only after the heat.',
    'H2-bearing':
      'Vibration creeps up over the hours before. Friction then slows the line gradually, not all at once.',
    'H3-jam':
      'The belt slows first. The motor then strains and draws more current to push it.',
  } as Readonly<Record<HypothesisId, string>>,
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
    download: 'Download report (.md)',
    print: 'Print',
  },

  /** Should (requirements 23 to 27). */
  replayColdOpen: 'Replay cold open',
  reduceEffects: 'Reduce effects',
  reduceEffectsDescription: 'No animation or flicker',
  view3d: '3D view',
  view3dDescription: 'Off shows the flat drawing',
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

  // investigation-room (Spec 5). Every string of room/, notebook/ and onboarding/ lives here (19.1).
  room: {
    title: 'Line 3',
    witnessGroup: 'Line 3 witnesses',
    notebook: 'Notebook',
    menu: 'Menu',
    /** The accessible name of a Backdrop Hotspot: witness name, then part word. */
    hotspotName: (name: string, part: string): string => `${name}, ${part}`,
  },
  /** Witness_Marker descriptions: read by assistive technology, shown as the glyph shape. */
  marker: {
    asked: 'Asked',
    notAsked: 'Not asked yet',
  },
  menu: {
    replayGuide: 'Replay the guide',
    keys: 'Keys',
    close: 'Close menu',
    help: 'Help',
    settings: 'Settings',
    hint: 'Hint',
    glossary: 'Glossary',
    stopAtAlarms: 'Stop at alarms',
    stopAtAlarmsDescription: 'Pause at each alarm',
  },
  deck: {
    heading: 'Replay deck',
    play: 'Play',
    pause: 'Pause',
    endOfTape: 'End of tape',
    speeds: ['1x', '4x', '16x'] as readonly string[],
    /** Compact secondary buttons: Rewind to Cursor 0, and one second back or forward (5.1 to 5.4). */
    rewind: '⏮',
    rewindName: 'Rewind to the start of the tape',
    back: '−1 s',
    backName: 'Back one second',
    forward: '+1 s',
    forwardName: 'Forward one second',
    atStart: ', at the start',
    atEnd: ', at the end',
    stopAtAlarmsFlag: 'Stops at alarms',
    stopAtAlarmsAnnounce: (on: boolean): string =>
      on ? 'Stop at alarms on' : 'Stop at alarms off',
    speedName: (current: string, next: string): string =>
      `Playback speed ${current}. Press to change to ${next}`,
    window: '01:50:00–02:05:00',
    ticks: 'Alarms so far',
    tickName: (time: string, summaries: string): string =>
      `${time}: ${summaries}`,
    pausedAt: (time: string): string => `Paused at ${time}`,
    keys: 'Space or K: play/pause · ←/→: 1 s · Shift+←/→: 10 s · Page Up/Down: 1 min · Home/End: start/end · [: previous event · J: jump to furthest · A: stop at alarms',
    keysFull: [
      'Left and Right arrows: 1 second',
      'Shift with the arrows: 10 seconds',
      'Page Up and Page Down: 60 seconds',
      'Home and End: start and end of the tape',
      '[ : previous event',
      'J: jump to the furthest time you reached',
      'A: stop at alarms on or off',
      'Space or K: play or pause',
      'Escape: close the open window',
    ] as readonly string[],
  },
  witness: {
    region: (name: string): string => `Witness: ${name}`,
    close: 'Close panel',
    conversation: 'Conversation',
    noNote: 'No note from this witness yet.',
    quick: 'Quick questions',
  },
  notebook: {
    cluesTab: (n: number): string => `Clues (${n})`,
    accuse: 'Accuse',
    close: 'Close notebook',
    pageHeadings: {
      clues: 'Clues',
      accuse: 'Incident report',
    },
  },
  machines: {
    name: {
      CUR: 'Motor current',
      TMP: 'Winding temperature',
      SPD: 'Belt speed',
      VIB: 'Vibration',
    } as Readonly<Record<Exclude<SignalCode, 'STS'>, string>>,
    short: {
      CUR: 'Current',
      TMP: 'Winding',
      SPD: 'Belt',
      VIB: 'Vibration',
    } as Readonly<Record<Exclude<SignalCode, 'STS'>, string>>,
    reading: (
      short: string,
      value: string,
      unit: string,
      band: string,
    ): string => `${short}: ${value} ${unit}, ${band}`,
    range: (lo: string, hi: string, unit: string): string =>
      `Normal: ${lo}–${hi} ${unit}`,

    last8h: 'Last 8 hours',
    /** Title of the Logbook card (the plain description of The Logbook). */
    logbook: 'PLC status and alarms',
    bits: [
      'Running',
      'Torque warning',
      'Thermal trip',
      'E-stop',
    ] as readonly string[],
    bitState: (name: string, on: boolean): string =>
      `${name}: ${on ? 'on' : 'off'}`,
    nobodyAck: 'Nobody acknowledged this warning.',
    underTheHood: 'Under the hood',
    underTheHoodLine:
      'These are the raw bytes the historian read from the PLC at this second.',
  },
  conversation: {
    askedAt: (time: string): string => `asked at ${time}`,
    hidden: 'Later conversation is hidden.',
    empty: 'Pick a machine and ask it something.',
    chip: (name: string, time: string): string => `${name}, ${time}`,
    shownAgain: (name: string): string =>
      `${name} already answered at this time. Its answer is shown.`,
    shownAgainTag: 'Shown again',
  },
  verdictPlain: {
    supported: 'Your clues back this cause.',
    contradicted: 'The evidence is not buying that story.',
    insufficient: 'Your file is too thin to rule on.',
  } as Readonly<Record<Verdict, string>>,
  /** The Next_Line under a verdict word (gameplay-clarity 7.9, 7.10). No supported entry. */
  verdictNext: {
    contradicted:
      'Read what contradicts you. Pin it, then file again or pick another cause.',
    insufficient: 'Add the clue the verdict asks for, then file again.',
  } as Readonly<Partial<Record<Verdict, string>>>,
  hintsUsed: (tiers: readonly number[]): string =>
    tiers.length === 0 ? 'Hints used: none' : `Hints used: ${tiers.join(', ')}`,
  objective: {
    lead: (n: number, title: string): string => `Lead ${n}/4: ${title}`,
    filed: 'Report filed. Read the verdict, then try again.',
    solved: 'Case solved',
  },
  /** The same words as the scene's `WITNESS_PARTS` labels (src/scene/witness-parts.ts). `src/ui` may not import `src/scene`, so they are repeated here. */
  backdrop: {
    drive: 'drive cabinet',
    stator: 'motor housing',
    belt: 'conveyor belt',
    logbook: 'PLC cabinet',
    bearing: 'bearing housing',
    'day-shift': 'wall note',
    'night-watch': 'clipboard',
  } as Readonly<Record<Witness, string>>,

  foreman: {
    /** The accessible name of the note's landmark. */
    region: 'Night foreman',
    label: 'Night foreman · guide, not evidence',
    counter: (n: number): string => `Lead ${n} of 4`,
    skip: 'Skip guide',
    close: 'Close guide',
    tag: (target: string): string => `Next: ${target}`,
    tags: [
      'Rewind',
      'the track',
      'a machine',
      'a Pin button',
      'Notebook',
      'Accuse',
    ] as readonly string[],
    announce: (n: number, title: string, text: string): string =>
      `Night foreman, lead ${n} of 4: ${title}. ${text}`,
    /** Leads 1 to 4 in order: the title and the text of each Lead's note. */
    leads: [
      {
        title: 'Check the cover story',
        text: "The night shift blames the motor. Test their story first. Open Accuse, pick the one tagged Night shift's claim, and file it.",
      },
      {
        title: 'Rewind before the warning',
        text: 'Alarms shout late. Rewind to before the first alarm and find the reading that left normal first.',
      },
      {
        title: 'Fill the three proof slots',
        text: 'Click a machine, read it, and pin what matters. The notebook sorts pins into three slots: normal, first change, strain.',
      },
      {
        title: 'File the report',
        text: 'Slots full? Open Accuse, name the cause your pins support, and file the report. Wrong is allowed.',
      },
    ] as readonly { title: string; text: string }[],
    /** Lead 2 while no alarm is visible at the cursor. */
    lead2NoAlarm:
      'Trouble whispers before it shouts. Rewind and find the reading that left normal first.',
    closing: {
      supported: {
        title: 'Case closed',
        text: 'Case closed. You followed the quiet signal, and the loud alarm got nothing.',
      },
      contradicted: {
        title: 'Wrong, and survivable',
        text: 'Read what contradicts you, pin what it points at, then file again.',
      },
      insufficient: {
        title: 'Close, but thin',
        text: 'The file needs more clues. The verdict says what kind.',
      },
    } as Readonly<Record<Verdict, { title: string; text: string }>>,
  },

  glossary: {
    heading: 'Glossary',
    close: 'Close glossary',
    termButton: (term: string): string => `What is ${term}?`,
    termMark: '?',
    entries: [
      {
        term: 'rpm',
        explanation:
          'Revolutions per minute. How many full turns a shaft makes in one minute.',
      },
      {
        term: 'motor current',
        explanation:
          'The electric current the motor draws, in amperes (A). A motor that works harder draws more current.',
      },
      {
        term: 'torque warning',
        explanation:
          'A PLC alarm that the motor is pulling unusually hard. Torque is the turning force on a shaft.',
      },
      {
        term: 'winding temperature',
        explanation:
          'The temperature of the copper coils inside a motor. The coils warm up when they carry more current.',
      },
      {
        term: 'vibration',
        explanation:
          'How much a machine shakes, given as a speed in millimetres per second (mm/s RMS).',
      },
      {
        term: 'PLC',
        explanation:
          'Programmable logic controller. A small industrial computer that runs the line and raises alarms.',
      },
      {
        term: 'status bits',
        explanation:
          'On or off flags that the PLC sets, such as Running or E-stop. Several flags share one number.',
      },
      {
        term: 'Modbus register',
        explanation:
          'A numbered 16-bit slot in the PLC’s memory. Other systems read machine values from these slots.',
      },
      {
        term: 'historian',
        explanation:
          'A recorder that reads the PLC once a second and keeps every reading with its time.',
      },
      {
        term: 'e-stop',
        explanation:
          'Emergency stop. A stop state of the line that stays on until it is reset.',
      },
      {
        term: 'thermal trip',
        explanation:
          'A stop the PLC makes when its motor model says the motor ran too hot for too long.',
      },
      {
        term: 'normal band',
        explanation:
          'The range a reading stays in while everything runs as usual. Outside it, something has changed.',
      },
      {
        term: 'latched and not acknowledged',
        explanation:
          'Latched means an alarm stays on after its cause passes. Not acknowledged means nobody confirmed seeing it.',
      },
      {
        term: 'wire tap',
        explanation:
          'A copy of the raw bytes passed between the historian and the PLC, shown in hexadecimal.',
      },
      {
        term: 'evidence ID',
        explanation:
          'A label for one recorded fact, such as one reading at one second. Pins and answers use these labels.',
      },
    ] as readonly { term: string; explanation: string }[],
  },

  hints: {
    heading: 'Hints',
    another: 'Another hint',
    showAnswer: 'Show the answer',
    cancel: 'Cancel',
    close: 'Close hints',
    confirm: 'This tells you the answer.',
    alreadyPinned: 'Already pinned.',
    /** `{known}` is replaced by the Known_End label (a Player_Time). */
    knownPlaceholder: '{known}',
    withKnown: (text: string, known: string): string =>
      text.replace('{known}', known),
    /** Tier 1 and 2 per situation; tier 3 is `answer` below. */
    tiers: {
      solved: {
        1: 'Case solved. You can still explore the night.',
      },
      'not-visible': {
        1: 'Look for the reading that left normal first, not the loudest alarm.',
        2: 'Not visible at this time. Return to {known} and ask again.',
        3: 'Not visible at this time. Return to {known} and ask again.',
      },
      'find-change': {
        1: 'Look for the reading that left normal first, not the loudest alarm.',
        2: 'Click The Belt in the shed. Step back through the night and watch its reading.',
      },
      'find-normal': {
        1: 'Look for the reading that left normal first, not the loudest alarm.',
        2: 'You found the change. Now pin The Belt’s last normal reading from just before it.',
      },
      'find-strain': {
        1: 'Look for the reading that left normal first, not the loudest alarm.',
        2: 'After The Belt changed, click The Drive and The Logbook. Pin what strained.',
      },
      ready: {
        1: 'Your clues may be enough. Open Accuse and file your report.',
        2: 'Open the notebook, then Accuse. Choose a cause and attach your clues.',
      },
    } as Readonly<
      Record<
        | 'solved'
        | 'not-visible'
        | 'find-change'
        | 'find-normal'
        | 'find-strain'
        | 'ready',
        Readonly<Partial<Record<1 | 2 | 3, string>>>
      >
    >,
    /** Tier 3 text; `cause` is the Conveyor jammed label. */
    answerFind: (cause: string): string =>
      `The cause is ${cause}. Pin these, then accuse:`,
    answerReady: (cause: string): string =>
      `The cause is ${cause}. Your clues already back it. File the report.`,
    chipRows: {
      a: 'Belt speed below normal:',
      b: 'Drive current above normal, or the torque warning:',
      c: 'Last normal belt speed:',
    },
  },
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
  /** The Markdown export and print view of the report (coroner-export). Plain sentences, no ids or times. */
  coronerExport: {
    caseTitle: 'The 2:00 AM Line Stop',
    titleSuffix: "coroner's report",
    simulated: 'This is simulated training data, not a real incident.',
    caseLine: (caseId: string, seed: number): string =>
      `Case: ${caseId} · Seed: ${seed}`,
    digestLine: (digest: string): string => `Ledger digest: ${digest}`,
    pathLine: (word: string): string => `Path: ${word}`,
    path: {
      supported: 'supported',
      reveal: 'revealed',
    } as Readonly<Record<'supported' | 'reveal', string>>,
    revealed:
      'Revealed: this is the full causal chain, not a record of your pins.',
    pins: 'Your pins',
    register: 'register',
    scan: 'scan',
  },
  walk: {
    toggle: 'Walk',
    hint: 'Walk with W A S D or the arrow keys, question with E, and press Escape to leave.',
  },
  vhs: {
    rec: 'REC',
  },
};
