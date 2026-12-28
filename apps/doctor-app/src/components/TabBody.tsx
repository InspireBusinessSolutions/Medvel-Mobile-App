import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import type { CachedLoad } from '@/data/useCachedLoad';
import { useSession } from '@/session/SessionProvider';
import { colors } from '@/theme';

import { LoadError, Updated, page } from './ui';
import { Skeleton } from './ui/Skeleton';

/** Scroll area for one tab: skeleton first, saved copy offline, pull to reload. */
export function TabBody<T>({ load, label, children }: { load: CachedLoad<T>; label: string; children: (data: T) => ReactNode }) {
  const { status } = useSession();
  return (
    <ScrollView contentContainerStyle={page.content} refreshControl={<RefreshControl refreshing={load.pulling} onRefresh={() => load.reload(true)} tintColor={colors.brand} />}>
      {load.loading && load.data == null ? (
        <Skeleton variant="details" label={`Loading ${label}`} />
      ) : load.data != null ? (
        <>
          {load.error ? <LoadError error={load.error} onRetry={() => void load.reload()} hasData /> : null}
          {children(load.data)}
          <View style={{ alignItems: 'center' }}>
            <Updated at={load.updatedAt} offline={load.fromCache && status === 'offline'} />
          </View>
        </>
      ) : load.error ? (
        <LoadError error={load.error} onRetry={() => void load.reload()} hasData={false} />
      ) : null}
    </ScrollView>
  );
}
