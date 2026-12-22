import type { ReactNode } from 'react';

import { DarkHeader } from './ui';

/** Dark rounded header with a back button (prototype `.dhd`), for pushed screens. */
export function ScreenHeader({ title, subtitle, right, extra }: { title: string; subtitle?: string; right?: ReactNode; extra?: ReactNode }) {
  return <DarkHeader back title={title} subtitle={subtitle} right={right} extra={extra} />;
}
