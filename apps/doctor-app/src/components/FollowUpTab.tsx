import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import type { RecordSummary, VisitFollowUp } from '@/backend/types';
import { useCachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { isOpen, statusOf } from '@/lib/followUps';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { CheckIns } from './CheckIns';
import { PILL } from './ConsultRow';
import { TabBody } from './TabBody';
import { Button, Card, EmptyState, Notice, Pill, SectionTitle } from './ui';
import { Text } from './ui/Text';

export const followUpKey = (visitId: string) => `p:${visitId}:follow-up`;

/** 4.11 on the patient record: the review of this visit and how the patient is doing at home. */
export function FollowUpTab({ record }: { record: RecordSummary }) {
  const { backend, user } = useSession();
  const load = useCachedLoad<VisitFollowUp>(followUpKey(record.visitId), () => backend.getVisitFollowUp(record.visitId));
  const set = () => router.push({ pathname: '/review/[visitId]', params: { visitId: record.visitId } });
  return (
    <TabBody load={load} label="follow-up">
      {(d) => {
        const f = d.followUp;
        if (!f)
          return (
            <Card style={{ gap: 10 }}>
              <EmptyState icon="cal" title="No review booked" message={d.reviewDate ? `The discharge request asks for a review on ${new Date(`${d.reviewDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.` : 'Book the review, and choose what the patient gets at home.'} />
              <Button label="Set a review" icon="cal" onPress={set} />
            </Card>
          );
        return (
          <>
            {f.flagReason ? <Notice tone="r" title="Needs a look">{f.flagReason}</Notice> : null}
            <Card style={{ gap: 8 }}>
              <SectionTitle inCard right={<Pill tone={PILL[statusOf(f).tone]}>{statusOf(f).label}</Pill>}>
                Review
              </SectionTitle>
              <Text style={s.date}>{when(f.dueDate)}</Text>
              <Text style={s.line}>{`With ${f.doctorName}${f.consentAt && !f.consentWithdrawnAt ? '. The patient gets messages at home.' : '. The patient gets no messages.'}`}</Text>
              {f.doctorId === user?.id ? <Button label="Open the follow-up" onPress={() => router.push({ pathname: '/follow-up/[followUpId]', params: { followUpId: f.id } })} /> : null}
              <Button label={isOpen(f) ? 'Change the review or messages' : 'Book another review'} kind="secondary" onPress={set} />
            </Card>
            <CheckIns checkIns={f.checkIns} templateName={f.templateName} />
          </>
        );
      }}
    </TabBody>
  );
}

const s = StyleSheet.create({
  date: { fontSize: 16, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
