import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SCENE_DIR = join(process.cwd(), 'src', 'scene');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function rel(file: string): string {
  return relative(SCENE_DIR, file).replaceAll('\\', '/');
}

function isTestCode(file: string): boolean {
  const r = rel(file);
  return /\.test\.tsx?$/.test(r) || r.startsWith('test-support/');
}

/** Source text without comments, so a comment cannot trip or hide a rule. */
function stripComments(file: string, text: string): string {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, kind);
  return ts.createPrinter({ removeComments: true }).printFile(sf);
}

interface Rule {
  label: string;
  pattern: RegExp;
}

const GLOBAL_RULES: Rule[] = [
  { label: 'fetch', pattern: /\bfetch\b/ },
  { label: 'XMLHttpRequest', pattern: /\bXMLHttpRequest\b/ },
  { label: 'WebSocket', pattern: /\bWebSocket\b/ },
  { label: 'EventSource', pattern: /\bEventSource\b/ },
  { label: 'localStorage', pattern: /\blocalStorage\b/ },
  { label: 'sessionStorage', pattern: /\bsessionStorage\b/ },
  { label: 'indexedDB', pattern: /\bindexedDB\b/ },
  { label: 'location', pattern: /\blocation\b/ },
  { label: 'document.cookie', pattern: /\bdocument\s*\.\s*cookie\b/ },
  { label: 'dangerouslySetInnerHTML', pattern: /dangerouslySetInnerHTML/ },
  { label: 'innerHTML', pattern: /\binnerHTML\b/ },
  { label: 'http(s) URL', pattern: /https?:\/\// },
];

const CONSOLE_RULE: Rule = { label: 'console', pattern: /\bconsole\s*\./ };
const CONSOLE_ALLOWED = new Set(['health/dev-log.ts']);

/** Modules that must stay pure: no clocks, randomness, DOM, React, r3f or renderer. */
const PURE_MODULES = [
  'constants.ts',
  'look.ts',
  'mapping.ts',
  'animation.ts',
  'transitions.ts',
  'animator.ts',
  'witness-parts.ts',
  'picking.ts',
  'pipeline/internal-size.ts',
  'health/frameloop.ts',
  'health/fps-monitor.ts',
  'health/session.ts',
  'assets/groups.ts',
  'assets/line3.ts',
  'materials/psx-material.ts',
  'materials/upscale.ts',
  'resources.ts',
  'walk/walk-constants.ts',
  'walk/player-motion.ts',
  'walk/collision.ts',
  'walk/proximity.ts',
  'walk/keys.ts',
  'walk/walk-copy.ts',
];

/** Listed modules that later tasks create (groups 7 and 8); until then they are pending, not skipped. */
const PENDING_UNTIL_CREATED = new Set([
  'health/fps-monitor.ts',
  'health/session.ts',
]);

const PURE_RULES: Rule[] = [
  { label: 'performance', pattern: /\bperformance\b/ },
  { label: 'Date', pattern: /\bDate\b/ },
  { label: 'Math.random', pattern: /\bMath\s*\.\s*random\b/ },
  { label: 'window', pattern: /\bwindow\b/ },
  { label: 'document', pattern: /\bdocument\b/ },
  { label: 'requestAnimationFrame', pattern: /\brequestAnimationFrame\b/ },
  { label: 'WebGLRenderer', pattern: /\bWebGLRenderer\b/ },
  { label: 'react import', pattern: /from\s+['"]react(\/[^'"]*)?['"]/ },
  { label: 'r3f import', pattern: /from\s+['"]@react-three\/fiber['"]/ },
];

function source(file: string): string {
  return stripComments(file, readFileSync(file, 'utf8'));
}

function violations(text: string, rules: Rule[]): string[] {
  return rules.filter((r) => r.pattern.test(text)).map((r) => r.label);
}

const shipped = walk(SCENE_DIR).filter(
  (f) => /\.tsx?$/.test(f) && !isTestCode(f),
);

describe('source rules (2.2, 2.3, 11.7, 13.1)', () => {
  it('finds the shipped scene files', () => {
    expect(shipped.length).toBeGreaterThan(10);
  });

  it('no shipped file touches the network, storage, location or raw HTML', () => {
    for (const file of shipped) {
      expect(violations(source(file), GLOBAL_RULES), rel(file)).toEqual([]);
    }
  });

  it('console is used only in health/dev-log.ts', () => {
    for (const file of shipped) {
      if (CONSOLE_ALLOWED.has(rel(file))) continue;
      expect(violations(source(file), [CONSOLE_RULE]), rel(file)).toEqual([]);
    }
  });

  it('pure modules use no clock, randomness, DOM, React, r3f or renderer', () => {
    const pending: string[] = [];
    for (const name of PURE_MODULES) {
      const file = join(SCENE_DIR, name);
      if (!existsSync(file)) {
        pending.push(name);
        continue;
      }
      expect(violations(source(file), PURE_RULES), name).toEqual([]);
    }
    for (const name of pending) {
      expect(PENDING_UNTIL_CREATED.has(name), `${name} is missing`).toBe(true);
    }
  });

  it('every self-check rule fires on a banned snippet', () => {
    const banned: [string, string][] = [
      ['fetch', 'fetch("/x")'],
      ['localStorage', 'localStorage.getItem("a")'],
      ['location', 'window.location.href'],
      ['document.cookie', 'document.cookie = "a"'],
      ['innerHTML', 'el.innerHTML = "<b/>"'],
      ['http(s) URL', 'const u = "https://example.com"'],
      ['console', 'console.log(1)'],
    ];
    for (const [label, code] of banned) {
      const hit = violations(code, [...GLOBAL_RULES, CONSOLE_RULE]);
      expect(hit, label).toContain(label);
    }
    const pure: [string, string][] = [
      ['performance', 'performance.now()'],
      ['Date', 'Date.now()'],
      ['Math.random', 'Math.random()'],
      ['window', 'window.innerWidth'],
      ['document', 'document.body'],
      ['requestAnimationFrame', 'requestAnimationFrame(f)'],
      ['WebGLRenderer', 'new WebGLRenderer()'],
      ['react import', "import { useRef } from 'react'"],
      ['r3f import', "import { useFrame } from '@react-three/fiber'"],
    ];
    for (const [label, code] of pure) {
      expect(violations(code, PURE_RULES), label).toContain(label);
    }
  });

  it('comments do not trip or hide a rule', () => {
    const text = '// fetch https://x\nconst a = 1; /* localStorage */';
    expect(violations(stripComments('x.ts', text), GLOBAL_RULES)).toEqual([]);
  });
});
