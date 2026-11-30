import type { NarratorInput } from '../types';
import { NARRATOR_V1 } from './narrator-v1';

export interface RenderedPrompt {
  system: string;
  user: string;
}

export interface PromptFile {
  readonly id: string;
  readonly system: string;
  readonly userTemplate: string;
}

export const CURRENT_PROMPT_VERSION = 'narrator-v1';

export const PROMPTS: Readonly<Record<string, PromptFile>> = {
  'narrator-v1': NARRATOR_V1,
};

/**
 * SHA-256 hex of `id + "\n" + system + "\n" + userTemplate` (UTF-8) per
 * version. `prompts.test.ts` recomputes it, so editing a prompt without a new
 * version fails the test.
 */
export const PROMPT_SHA256: Readonly<Record<string, string>> = {
  'narrator-v1':
    '14d27e4cd1c76b3ad76852d4d09ece76fcc622329f8e1c0f0c075bcba85729da',
};

/** Keeps player text from closing a tag: `<`, `>` and `&` become JSON escapes. */
function escapeJson(json: string): string {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

/** Pure and deterministic. The question text appears only in the `<question>` block. */
export function renderPrompt(
  input: NarratorInput,
  version: string = CURRENT_PROMPT_VERSION,
): RenderedPrompt {
  const prompt = PROMPTS[version];
  if (prompt === undefined)
    throw new Error(`Unknown prompt version ${version}`);
  const { questionText, ...caseData } = input;
  const caseJson = escapeJson(JSON.stringify(caseData));
  const questionJson = escapeJson(
    JSON.stringify(questionText ?? `(intent: ${input.intent})`),
  );
  const user = prompt.userTemplate
    .split('{{CASE_DATA_JSON}}')
    .join(caseJson)
    .split('{{QUESTION_JSON}}')
    .join(questionJson);
  return { system: prompt.system, user };
}
