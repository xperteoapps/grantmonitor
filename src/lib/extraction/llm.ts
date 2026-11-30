import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { callClaude, type AiDeps } from '@/lib/ai/client';
import { EXTRACTION_TOOL_SCHEMA, ExtractionSchema, PAGE_TYPES, PROMPT_VERSION, type Extraction } from '@/lib/extraction/schema';
import { EXTRACTION_SYSTEM_V1, TRIAGE_SYSTEM_V1 } from '@/lib/extraction/prompts';

// Wywołania Claude dla triage (Haiku) i ekstrakcji (Sonnet) — zawsze tool use z wymuszonym narzędziem,
// wynik walidowany Zod (CLAUDE.md §3.10). Logowanie, retry, budżet i alerty — w callClaude.

export const TRIAGE_VERSION = 'triage.v1';

const TriageSchema = z.object({
  page_type: z.enum(PAGE_TYPES),
  needs_extraction: z.boolean(),
  reason: z.string().max(400).optional().default(''),
});
export type Triage = z.output<typeof TriageSchema>;

const TRIAGE_TOOL: Anthropic.Tool = {
  name: 'classify_page',
  description: 'Klasyfikacja strony pod kątem naborów wniosków.',
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['page_type', 'needs_extraction', 'reason'],
    properties: {
      page_type: { type: 'string', enum: [...PAGE_TYPES] },
      needs_extraction: { type: 'boolean' },
      reason: { type: 'string', maxLength: 200 },
    },
  },
};

const EXTRACTION_TOOL: Anthropic.Tool = {
  name: 'record_extraction',
  description: 'Zapis naborów i pozycji harmonogramu wyodrębnionych z tekstu.',
  input_schema: EXTRACTION_TOOL_SCHEMA as unknown as Anthropic.Tool.InputSchema,
};

export class InvalidModelOutputError extends Error {
  constructor(
    message: string,
    readonly kind: 'invalid_json' | 'validation_failed',
    readonly raw: unknown,
    readonly aiCallId: string | null,
  ) {
    super(message);
    this.name = 'InvalidModelOutputError';
  }
}

function toolInput(message: Anthropic.Message, name: string): unknown {
  const block = message.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === name);
  return block?.input;
}

export async function triagePage(
  deps: AiDeps,
  model: string,
  input: { sourceLabel: string; text: string; refId: string },
): Promise<{ triage: Triage; aiCallId: string | null }> {
  const { message, aiCallId } = await callClaude(deps, {
    purpose: 'triage',
    model,
    promptVersion: TRIAGE_VERSION,
    refTable: 'source_snapshots',
    refId: input.refId,
    params: {
      max_tokens: 300,
      system: [{ type: 'text', text: TRIAGE_SYSTEM_V1, cache_control: { type: 'ephemeral' } }],
      tools: [TRIAGE_TOOL],
      tool_choice: { type: 'tool', name: 'classify_page' },
      messages: [{ role: 'user', content: `Źródło: ${input.sourceLabel}\n\n${input.text.slice(0, 12_000)}` }],
    },
  });
  const raw = toolInput(message, 'classify_page');
  const parsed = TriageSchema.safeParse(raw);
  // triage nie blokuje: niepoprawny wynik = przepuść do ekstrakcji (wątpliwość → dalej)
  if (!parsed.success) return { triage: { page_type: 'general_info', needs_extraction: true, reason: 'triage: niepoprawny wynik' }, aiCallId };
  return { triage: parsed.data, aiCallId };
}

export async function extractCalls(
  deps: AiDeps,
  model: string,
  input: { userPrompt: string; refId: string },
): Promise<{ extraction: Extraction; raw: unknown; aiCallId: string | null }> {
  const { message, aiCallId } = await callClaude(deps, {
    purpose: 'extract_call',
    model,
    promptVersion: PROMPT_VERSION,
    refTable: 'source_snapshots',
    refId: input.refId,
    params: {
      max_tokens: 16_000,
      system: [{ type: 'text', text: EXTRACTION_SYSTEM_V1, cache_control: { type: 'ephemeral' } }],
      tools: [EXTRACTION_TOOL],
      tool_choice: { type: 'tool', name: 'record_extraction' },
      messages: [{ role: 'user', content: input.userPrompt }],
    },
  });
  const raw = toolInput(message, 'record_extraction');
  if (raw === undefined || message.stop_reason === 'max_tokens') {
    throw new InvalidModelOutputError(`brak kompletnego wywołania narzędzia (stop_reason=${message.stop_reason})`, 'invalid_json', raw ?? null, aiCallId);
  }
  const parsed = ExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 20).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new InvalidModelOutputError(issues.join('; '), 'validation_failed', raw, aiCallId);
  }
  return { extraction: parsed.data, raw, aiCallId };
}
