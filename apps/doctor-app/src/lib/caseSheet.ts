import type { CaseSheet, CaseSheetColumn, CaseSheetInput, NoteTemplate, TemplateSection } from '@/backend/types';

const COLUMNS: CaseSheetColumn[] = ['presentingComplaints', 'historyOfPresentIllness', 'pastHistory', 'examinationFindings', 'diagnosis', 'treatmentPlan'];
const isColumn = (key: string): key is CaseSheetColumn => (COLUMNS as string[]).includes(key);

const NAMES: Record<CaseSheetColumn, string> = {
  presentingComplaints: 'Presenting complaints',
  historyOfPresentIllness: 'History of present illness',
  pastHistory: 'Past, family and personal history',
  examinationFindings: 'Examination',
  diagnosis: 'Diagnosis',
  treatmentPlan: 'Plan',
};

/** The text of one section, whichever place it is kept in. */
export function sectionText(sheet: CaseSheet | null | undefined, key: string): string {
  if (!sheet) return '';
  return (isColumn(key) ? sheet[key] : sheet.extra?.[key]) ?? '';
}

/** The hospital's sections in its order, then any section that has text but is not in the format, so nothing written is hidden. */
export function sheetSections(template: NoteTemplate | null | undefined, ...sheets: (CaseSheet | null | undefined)[]): TemplateSection[] {
  const listed = template?.sections ?? COLUMNS.map((key) => ({ key, label: NAMES[key] }));
  const known = new Set(listed.map((s) => s.key));
  const extraKeys = new Set(sheets.flatMap((s) => Object.keys(s?.extra ?? {})));
  const others = [...COLUMNS, ...extraKeys].filter((k) => !known.has(k) && sheets.some((s) => sectionText(s, k).trim()));
  return [...listed, ...others.map((key) => ({ key, label: isColumn(key) ? NAMES[key] : key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()) }))];
}

/** Only the sections that were changed, so a colleague's edits to the others are kept. */
export function sheetInput(before: Record<string, string>, after: Record<string, string>): CaseSheetInput {
  const out: CaseSheetInput = {};
  const extra: Record<string, string> = {};
  for (const [key, text] of Object.entries(after)) {
    if (text.trim() === (before[key] ?? '').trim()) continue;
    if (isColumn(key)) out[key] = text.trim();
    else extra[key] = text.trim();
  }
  return Object.keys(extra).length ? { ...out, extra } : out;
}
