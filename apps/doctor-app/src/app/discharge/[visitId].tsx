import { router, useLocalSearchParams } from 'expo-router';

import type { DischargePlan } from '@/backend/types';
import { Button, Hint, Notice } from '@/components/ui';
import { useAction } from '@/components/useAction';
import { CardSec, CheckRow, PCard, WorkScreen } from '@/components/work';
import { invalidate, useCachedLoad } from '@/data/useCachedLoad';
import { STEP, stepText } from '@/lib/discharge';
import { useSession } from '@/session/SessionProvider';

/** DA-DIS-01: "Plan discharge today" and its checklist. */
export default function DischargeScreen() {
  const { visitId } = useLocalSearchParams<{ visitId: string }>();
  const { backend } = useSession();
  const load = useCachedLoad<{ plan: DischargePlan | null }>(`p:${visitId}:discharge-plan`, async () => ({ plan: await backend.getDischargePlan(visitId) }), { everyMs: 60_000 });
  const act = useAction();
  const run = (key: string, fn: () => Promise<unknown>) => void act.run(key, fn).then((ok) => { if (ok) { invalidate('discharge-plans'); void load.reload(); } });
  const summary = () => router.push({ pathname: '/discharge-summary/[visitId]', params: { visitId } });
  return (
    <WorkScreen title="Discharge" subtitle={load.data?.plan ? [load.data.plan.name, load.data.plan.payer].join(' · ') : null} load={load} label="the discharge plan">
      {({ plan }) => plan ? (
        <>
          {act.error ? <Notice tone="r">{act.error}</Notice> : null}
          {plan.flags.length ? <Notice tone="a" icon="warn" title="Check before the patient leaves">{`${plan.flags.join('. ')}.`}</Notice> : null}
          <PCard>
            <CardSec right={plan.left ? 'Finished' : `${plan.steps.filter((x) => x.state === 'done').length} of ${plan.steps.length} done`}>STEPS</CardSec>
            {plan.steps.map((x, i) => <CheckRow key={x.key} state={x.state === 'done' ? 'ok' : x.state === 'blocked' ? 'blk' : x.minutes == null ? 'na' : 'wait'} title={x.state === 'done' ? STEP[x.key].done : STEP[x.key].todo} sub={stepText(x)} last={i === plan.steps.length - 1} />)}
          </PCard>
          <Button label={plan.current === 'DRAFT' ? 'Write the summary' : plan.current === 'SIGN' ? 'Read and sign the summary' : 'Open the summary'} onPress={summary} />
          {plan.flags.includes('No review date') ? <Button kind="secondary" label="Set a review date" onPress={() => router.push({ pathname: '/review/[visitId]', params: { visitId } })} /> : null}
          {!plan.left ? <Button kind="secondary" label="Not going today: cancel the plan" busy={act.busy === 'cancel'} disabled={!!act.busy} onPress={() => run('cancel', () => backend.cancelDischargePlan(visitId))} /> : null}
          <Hint>The bill, the pharmacy and “patient left” are read from the hospital’s records. The TPA desk marks the insurance steps.</Hint>
        </>
      ) : (
        <>
          {act.error ? <Notice tone="r">{act.error}</Notice> : null}
          <PCard>
            <CardSec>PLAN DISCHARGE TODAY</CardSec>
            <Hint>The ward, the TPA desk and billing see the plan at once. You see what each step waits for, and get a reminder when the summary waits for you.</Hint>
          </PCard>
          <Button label="Plan discharge today" busy={act.busy === 'plan'} disabled={!!act.busy} onPress={() => run('plan', () => backend.planDischarge(visitId))} />
          <Button kind="secondary" label="Open the discharge summary" onPress={summary} />
        </>
      )}
    </WorkScreen>
  );
}
