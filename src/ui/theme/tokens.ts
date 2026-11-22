/**
 * The single source of colour for the 2D layer (requirement 17.3). `App`
 * injects these as `--gs-<name>` custom properties on `:root`; `app.css` uses
 * only `var(--gs-*)` for colour.
 */
export const TOKENS = {
  /** Page. */
  bg: '#07090a',
  /** Panels, chart plot area. */
  panel: '#0d1310',
  /** Buttons, table headers, dialog. */
  raised: '#141c17',
  /** Normal-band fill (decorative; the edges carry the meaning). */
  bandFill: '#123020',
  /** Notes. */
  noteBg: '#17140e',
  /** Body text. */
  text: '#b6f2c4',
  /** Secondary text (source line, axis labels). */
  muted: '#86b894',
  /** Warnings, latched tag; CUR line. */
  amber: '#ffbf5e',
  /** Alarm text, contradicted; alarm markers. */
  alarm: '#ff7b72',
  /** Supported. */
  ok: '#8fe3a3',
  /** Focus ring. */
  focus: '#6ad8ff',
  /** Evidence links. */
  link: '#9bd8ff',
  /** Note text. */
  notesInk: '#eadfb4',
  /** Disabled control text. */
  disabled: '#7d9184',
  /** UNSUPPORTED stamp. */
  stamp: '#ff9a8f',
  lineTMP: '#ff8f80',
  lineSPD: '#78d2ff',
  lineVIB: '#d3a6ff',
  /** Band boundary lines. */
  bandEdge: '#5aa673',
  /** Cursor line. */
  cursor: '#f2f7f3',
  /** Out-of-band markers. */
  marker: '#ffffff',
  /** Control and panel borders. */
  border: '#62876d',
  /** Notebook page background (dark paper). */
  paper: '#1b1812',
  /** Page text. */
  paperInk: '#ece3c4',
  /** Secondary page text. */
  paperMuted: '#bfb491',
  /** Printout borders. */
  paperEdge: '#a89a72',
  /** Foreman note background. */
  foremanBg: '#0f1a20',
  /** Foreman note text. */
  foremanInk: '#d8eef7',
  /** Foreman note dashed border and label text. */
  foremanEdge: '#9fc3d1',
  /** Guide highlight frame and tag border. */
  guide: '#ffd86b',
  /** Backdrop floor and letterbox. */
  shedBg: '#15181a',
  /** Backdrop walls (decorative). */
  shedWall: '#202427',
  /** Backdrop machines. */
  shedMachine: '#7f97a6',
  /** Backdrop wall note and clipboard. */
  shedPaper: '#d8cfa4',
  /** Backdrop PLC cabinet. */
  shedPlc: '#a3b8a0',
  /** Backdrop outlines. */
  shedEdge: '#9aa3a8',
} as const;

export type TokenName = keyof typeof TOKENS;

export const TOKEN_NAMES = Object.keys(TOKENS) as TokenName[];

/** The CSS custom property for a token, for example `--gs-bandFill`. */
export function cssVar(name: TokenName): string {
  return `--gs-${name}`;
}

/** A `:root` rule that declares every token as a custom property. */
export function tokensToCss(): string {
  const declarations = TOKEN_NAMES.map(
    (name) => `${cssVar(name)}:${TOKENS[name]}`,
  );
  return `:root{${declarations.join(';')}}`;
}
