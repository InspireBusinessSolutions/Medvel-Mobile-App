import { useState } from 'react';
import { View } from 'react-native';

import type { Inbox, InboxItem, NoticeCategory } from '@/backend/types';
import { useAction } from '@/components/useAction';
import { invalidate, type CachedLoad } from '@/data/useCachedLoad';
import { when } from '@/lib/clinical';
import { NOTICE_KIND, openNotice } from '@/lib/notices';
import { useSession } from '@/session/SessionProvider';

import { Button, Chip, ChipRow, EmptyState, Group, Hint, ListRow, Notice, Pill } from './ui';

const PUSH_NOTE = { SENT: null, FAILED: 'Did not reach your phone', HELD: 'Held in quiet hours', MUTED: 'Did not ring: switched off' } as const;

/** DA-NOT-01: the filters on the dark header. */
export function InboxFilters({ unread, value, onChange }: { unread: Inbox['unread']; value: NoticeCategory | null; onChange: (c: NoticeCategory | null) => void }) {
  return (
    <ChipRow>
      <Chip label="All" on={!value} onPress={() => onChange(null)} />
      {(Object.keys(NOTICE_KIND) as NoticeCategory[]).filter((c) => c !== 'other' || unread.other).map((c) => (
        <Chip key={c} label={NOTICE_KIND[c].label} count={unread[c]} on={value === c} onPress={() => onChange(value === c ? null : c)} />
      ))}
    </ChipRow>
  );
}

/** Every alert sent to me, whether or not a phone got it. Mount with a key per filter. */
export function InboxTab({ load, category }: { load: CachedLoad<Inbox>; category: NoticeCategory | null }) {
  const { backend } = useSession();
  const act = useAction();
  const [older, setOlder] = useState<{ items: InboxItem[]; nextBefore: string | null } | null>(null);
  const [read, setRead] = useState<string[]>([]);
  const first = load.data;
  if (!first) return null;
  const items = [...first.items, ...(older?.items ?? []).filter((o) => !first.items.some((i) => i.id === o.id))];
  const next = older ? older.nextBefore : first.nextBefore;
  const unread = category ? (first.unread[category] ?? 0) : Object.values(first.unread).reduce((a, b) => a + b, 0);
  const open = (it: InboxItem) => {
    if (!it.readAt) {
      setRead((r) => [...r, it.id]);
      void backend.readInbox({ ids: [it.id] }).then(() => invalidate('inbox')).catch(() => undefined);
    }
    openNotice(it);
  };
  return (
    <View style={{ gap: 10 }}>
      {act.error ? <Notice tone="r">{act.error}</Notice> : null}
      {unread ? <Button size="small" kind="secondary" label={`Mark ${unread === 1 ? 'it' : `all ${unread}`} as read`} busy={act.busy === 'read'} onPress={() => void act.run('read', async () => { await backend.readInbox(category ? { category } : { all: true }); setRead(items.map((i) => i.id)); await load.reload(); })} /> : null}
      <Group>
        {items.length ? items.map((it, i) => (
          <ListRow
            key={it.id}
            first={i === 0}
            icon={NOTICE_KIND[it.category].icon}
            tone={it.urgent ? 'r' : 'n'}
            title={it.body}
            time={when(it.at)}
            body={[it.patient, PUSH_NOTE[it.push]].filter(Boolean).join(' · ') || null}
            tags={it.urgent ? <Pill tone="critical">Urgent</Pill> : undefined}
            unread={!it.readAt && !read.includes(it.id)}
            onPress={() => open(it)}
          />
        )) : <EmptyState title="No alerts" message="Every alert sent to you is kept here, also when your phone was off." />}
      </Group>
      {next ? <Button size="small" kind="secondary" label="Show older" busy={act.busy === 'older'} onPress={() => void act.run('older', async () => { const p = await backend.getInbox({ category: category ?? undefined, before: next }); setOlder({ items: [...(older?.items ?? []), ...p.items], nextBefore: p.nextBefore }); })} /> : null}
      <Hint>Marking an alert as read does not answer it. What still needs you is under Needs you.</Hint>
    </View>
  );
}
