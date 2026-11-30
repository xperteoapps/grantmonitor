import type { Database } from '@/lib/db/types';

export type DocRole = Database['public']['Enums']['doc_role'];

// Rola dokumentu z nazwy/tytułu + początku treści (docs/03 §4). Kolejność reguł = priorytet.
const RULES: Array<[DocRole, RegExp]> = [
  ['application_template', /wz[oó]r\w* (wniosku|umowy)|formularz wniosku|instrukcj\w* wype[lł]niania/i],
  ['criteria', /kryteri\w* (wyboru|oceny)|kryteria/i],
  ['schedule', /harmonogram/i],
  ['results', /list\w* (projekt[oó]w|ocenionych|rankingow)|wyniki (naboru|oceny|konkursu)|wybran\w* do dofinansowania|informacj\w* o wyniku/i],
  ['rules', /regulamin/i],
  ['faq', /\bfaq\b|pytania i odpowiedzi|najcz[eę]stsze pytania/i],
  ['announcement', /og[lł]oszeni\w* (o )?nab|og[lł]oszenie/i],
];

export function guessDocRole(name: string, firstText = ''): DocRole {
  for (const [role, re] of RULES) if (re.test(name)) return role;
  const head = firstText.slice(0, 1500);
  for (const [role, re] of RULES) if (re.test(head)) return role;
  return 'attachment';
}
