import { copy } from '../copy';

export interface GlossaryEntry {
  term: string;
  explanation: string;
}

/** The glossary entries; the text lives in `copy.ts` (19.1). */
export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = copy.glossary.entries;

/** One entry by its term, or undefined when the glossary has none. */
export function glossaryEntry(term: string): GlossaryEntry | undefined {
  return GLOSSARY_ENTRIES.find((e) => e.term === term);
}
