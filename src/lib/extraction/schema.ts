import { z } from 'zod';

// Jedno źródło kontraktu ekstrakcji (CLAUDE.md §3.10). prompts/extraction.schema.json musi być z nim zgodny
// (test tests/unit/extraction-schema.test.ts). Wynik Claude → ExtractionSchema.safeParse → dopiero zapis.

export const PROMPT_VERSION = 'extraction.v1';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data YYYY-MM-DD').refine((s) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; }, 'nieistniejąca data');
const nDate = isoDate.nullable().optional().transform((v) => v ?? null);
const nNum = (min = 0, max?: number) => {
  let s = z.number().min(min);
  if (max !== undefined) s = s.max(max);
  return s.nullable().optional().transform((v) => v ?? null);
};
const nStr = (max: number) => z.string().max(max).nullable().optional().transform((v) => (v && v.trim() ? v.trim() : null));

export const PAGE_TYPES = ['specific_call', 'call_list', 'schedule', 'general_info', 'irrelevant'] as const;
export const STATUS_HINTS = ['planned', 'announced', 'open', 'suspended', 'closed', 'results', 'cancelled'] as const;
export const SELECTION_MODES = ['competitive', 'non_competitive', 'continuous', 'unknown'] as const;
export const DATE_PRECISIONS = ['exact', 'month', 'quarter', 'half_year', 'estimated', 'continuous', 'unknown'] as const;
export const STATE_AID = ['de_minimis', 'gber', 'none', 'mixed', 'unknown'] as const;
export const BENEFICIARY_CODES = ['mikro', 'male', 'srednie', 'duze', 'startup', 'rolnik', 'jst', 'ngo', 'uczelnia', 'ibo', 'osoba_fizyczna', 'inne'] as const;
export const COMPANY_SIZES = ['micro', 'small', 'medium', 'large'] as const;
export const GOAL_CODES = ['maszyny', 'budynki', 'br', 'oze', 'efektywnosc', 'cyfryzacja', 'eksport', 'szkolenia', 'gospodarka_obiegu', 'start', 'turystyka', 'rolnictwo', 'zdrowie', 'dostepnosc', 'transport'] as const;
export const VOIVODESHIPS = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '24', '26', '28', '30', '32'] as const;
export const REQUIREMENT_KINDS = ['eligibility', 'eligible_cost', 'ineligible_cost', 'priority', 'required_attachment', 'other'] as const;
export const CRITERION_KINDS = ['formal', 'access', 'merit', 'bonus', 'ranking'] as const;
export const KEY_FIELDS = ['call_number', 'opens_at', 'closes_at', 'budget_amount', 'funding_rate_min', 'funding_rate_max', 'max_support_amount', 'beneficiary_codes', 'company_sizes'] as const;

const uniq = <T extends string>(vals: readonly [T, ...T[]]) => z.array(z.enum(vals)).optional().transform((v) => [...new Set(v ?? [])]);

export const EvidenceSchema = z.object({
  field: z.string().min(1).max(60),
  quote: z.string().min(1).max(300),
  source_ref: z.string().min(1).max(200),
});

export const CallSchema = z
  .object({
    title: z.string().min(5).max(500),
    call_number: nStr(80),
    program_code: nStr(20),
    measure_code: nStr(40),
    status_hint: z.enum(STATUS_HINTS),
    selection_mode: z.enum(SELECTION_MODES).optional().default('unknown'),
    announced_at: nDate,
    opens_at: nDate,
    closes_at: nDate,
    date_precision: z.enum(DATE_PRECISIONS),
    budget_amount: nNum(),
    currency: z.enum(['PLN', 'EUR']).optional().default('PLN'),
    funding_rate_min: nNum(0, 100),
    funding_rate_max: nNum(0, 100),
    min_project_value: nNum(),
    max_project_value: nNum(),
    min_support_amount: nNum(),
    max_support_amount: nNum(),
    own_contribution_min_pct: nNum(0, 100),
    state_aid: z.enum(STATE_AID).optional().default('unknown'),
    beneficiary_codes: uniq(BENEFICIARY_CODES),
    company_sizes: uniq(COMPANY_SIZES),
    goal_codes: uniq(GOAL_CODES),
    voivodeships: uniq(VOIVODESHIPS),
    summary: nStr(1200),
    official_url: nStr(2000),
    application_url: nStr(2000),
    requirements: z
      .array(z.object({ kind: z.enum(REQUIREMENT_KINDS), text: z.string().min(1).max(600), evidence_quote: nStr(300) }))
      .max(40)
      .optional()
      .default([]),
    evaluation_criteria: z
      .array(
        z.object({
          code: nStr(40),
          name: z.string().min(1).max(400),
          kind: z.enum(CRITERION_KINDS),
          max_points: z.number().nullable().optional().transform((v) => v ?? null),
          min_points_required: z.number().nullable().optional().transform((v) => v ?? null),
        }),
      )
      .max(60)
      .optional()
      .default([]),
    evidence: z.array(EvidenceSchema).min(1),
    confidence: z.number().min(0).max(1).optional().default(0.5),
  });

export const ScheduleEntrySchema = z.object({
  title: z.string().min(1).max(500),
  program_code: nStr(20),
  measure_code: nStr(40),
  beneficiary_text: nStr(600),
  planned_opens_at: nDate,
  planned_closes_at: nDate,
  date_precision: z.enum(DATE_PRECISIONS),
  budget_amount: nNum(),
  schedule_version_date: nDate,
});

export const ExtractionSchema = z.object({
  page_type: z.enum(PAGE_TYPES),
  calls: z.array(CallSchema).max(30),
  schedule_entries: z.array(ScheduleEntrySchema).max(200),
});

export type Extraction = z.output<typeof ExtractionSchema>;
export type ExtractedCall = z.output<typeof CallSchema>;
export type ScheduleEntry = z.output<typeof ScheduleEntrySchema>;

/** Schemat wejścia narzędzia record_extraction dla Claude — z pliku kontraktu (zgodność pilnuje test). */
export { default as EXTRACTION_TOOL_SCHEMA } from '../../../prompts/extraction.schema.json';
