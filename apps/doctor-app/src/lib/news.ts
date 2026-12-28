import type { NewsFields, NewsSummary } from '@/backend/types';
import type { Sev } from '@/theme';

import { when } from './clinical';

/** The score from which a doctor is alerted, and from which it is urgent (NEWS2). */
export const NEWS_ALERT = 5;
export const NEWS_URGENT = 7;

export const newsTone = (score: number | null | undefined): Sev => (score == null ? 'n' : score >= NEWS_URGENT ? 'r' : score >= NEWS_ALERT ? 'a' : 'g');

/** "7", or "7+" when a sign was not recorded: the patient scores at least that much. */
export const scoreText = (score: number, complete?: boolean): string => `${score}${complete === false ? '+' : ''}`;

/** "2 → 5", or the score alone when there is nothing to compare with or it did not change. */
export const trendText = (score: number, previous: number | null | undefined, complete?: boolean): string => `${previous != null && previous !== score ? `${previous} → ` : ''}${scoreText(score, complete)}`;

export const NOT_USED = { CHILD: 'NEWS2 is not used under 16 years.', PREGNANCY: 'NEWS2 is not used in pregnancy.' } as const;

/** The badge on lists and headers (DA-EWS-01), with the words a screen reader says. */
export function newsBadge(n: NewsFields): { text: string; tone: Sev; say: string } {
  if (n.news2ExcludedReason) return { text: 'NEWS2 not used', tone: 'n', say: NOT_USED[n.news2ExcludedReason] ?? 'NEWS2 is not used for this patient.' };
  if (n.newsScore == null) return { text: 'NEWS —', tone: 'n', say: 'No early-warning score' };
  const was = n.newsPreviousScore != null && n.newsPreviousScore !== n.newsScore ? `, was ${n.newsPreviousScore}` : '';
  return { text: `NEWS ${trendText(n.newsScore, n.newsPreviousScore, n.newsComplete)}`, tone: newsTone(n.newsScore), say: `Early-warning score ${n.newsComplete === false ? 'at least ' : ''}${n.newsScore}${was}` };
}

/** "Vitals overdue · last 08:10" (DA-EWS-03), or null when they are not. */
export function overdueText(n: { vitalsOverdue?: boolean; vitalsRecordedAt?: string | null }): string | null {
  if (!n.vitalsOverdue) return null;
  return n.vitalsRecordedAt ? `Vitals overdue · last ${when(n.vitalsRecordedAt)}` : 'Vitals overdue · none yet';
}

export const fieldsOf = (n: NewsSummary): NewsFields => ({ newsScore: n.score, newsComplete: n.complete, newsPreviousScore: n.previousScore, newsScale2: n.scale2, news2ExcludedReason: n.excluded, vitalsRecordedAt: n.vitalsRecordedAt, vitalsOverdue: n.vitalsOverdue });
