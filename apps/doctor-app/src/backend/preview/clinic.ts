/** DEVELOPMENT ONLY: a made-up OPD queue and consulting hours (see adapter.ts). */
import type { Availability, Backend, DayView, DoctorHour, OpdPatient, OpdToday, TimeOff } from '../types';

const now = () => new Date().toISOString();
const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(v), 120));
const local = (key: string, time: string) => new Date(`${key}T${time === '24:00' ? '23:59' : time}:00`).toISOString();
const nextDay = (key: string) => new Date(Date.parse(`${key}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

let hours: DoctorHour[] = [1, 2, 3, 4, 5, 6].flatMap((weekday): DoctorHour[] => [
  { kind: 'ROUND', weekday, from: '08:00', to: '09:30', slotMinutes: 30 },
  { kind: 'OPD', weekday, from: '10:00', to: '13:00', slotMinutes: 15 },
]);
let timeOff: TimeOff[] = [];
let delay: OpdToday['delay'] = null;
const availability = (): Availability => ({ hours, timeOff });

export const clinicDay = (date: string): Pick<DayView, 'hours' | 'timeOff' | 'duty'> => ({
  hours: hours.filter((h) => h.weekday === new Date(`${date}T00:00:00Z`).getUTCDay()).map((h) => ({ kind: h.kind, startAt: local(date, h.from), endAt: local(date, h.to) })),
  timeOff: timeOff.filter((t) => t.from <= date && t.to >= date),
  duty: [],
});

type ClinicCalls = 'getOpdToday' | 'callNextOpd' | 'opdAction' | 'sendRunningLate' | 'clearRunningLate' | 'getAvailability' | 'setAvailabilityHours' | 'addTimeOff' | 'cancelTimeOff' | 'getLeaveDays';
export function clinic(opd: OpdPatient[], today: () => string): Pick<Backend, ClinicCalls> {
  const change = (p: OpdPatient, status: OpdPatient['status'], queue: Partial<NonNullable<OpdPatient['queue']>>) => Object.assign(p, { status, queue: { ...p.queue!, ...queue } });
  const count = (s: OpdPatient['status']) => opd.filter((p) => p.status === s).length;
  return {
    getOpdToday: async () => wait({ asOf: now(), businessDate: today(), delay, counts: { waiting: count('waiting'), withDoctor: count('with_doctor'), booked: count('booked'), seen: count('seen'), noShow: count('no_show') }, patients: opd.map((p) => ({ ...p })) }),
    callNextOpd: async () => {
      if (opd.some((p) => p.status === 'waiting' && p.queue?.state === 'called')) throw new Error('A patient was called and has not come in yet.');
      for (const p of opd) if (p.status === 'with_doctor') change(p, 'seen', { state: 'done', doneAt: now() });
      const next = opd.filter((p) => p.status === 'waiting').sort((a, b) => Number(a.queue!.noAnswer) - Number(b.queue!.noAnswer) || a.queue!.token - b.queue!.token)[0];
      if (!next) return wait({ called: null });
      change(next, 'waiting', { state: 'called', calledAt: now(), noAnswer: false });
      return wait({ called: { visitId: next.visitId!, token: next.queue!.token } });
    },
    opdAction: async (visitId, action) => {
      const p = opd.find((x) => x.visitId === visitId);
      if (!p) throw new Error('Not found.');
      if (action === 'IN') change(p, 'with_doctor', { state: 'with_doctor', startedAt: now() });
      if (action === 'NOT_HERE') change(p, 'waiting', { state: 'waiting', noAnswer: true });
      if (action === 'FINISH') change(p, 'seen', { state: 'done', doneAt: now() });
    },
    sendRunningLate: async ({ minutes }) => {
      const told = count('waiting') + count('booked');
      delay = { minutes, at: now(), told, note: null };
      return wait({ minutes, told, noPhone: [], notSent: null });
    },
    clearRunningLate: async () => { delay = null; },
    getAvailability: async () => wait(availability()),
    setAvailabilityHours: async (next) => { hours = next; return wait({ ...availability(), affected: [] }); },
    addTimeOff: async (t) => {
      const to = t.kind === 'LEAVE' ? t.to : t.from;
      timeOff = [...timeOff, { id: `t${timeOff.length + 1}${t.from}`, kind: t.kind, from: t.from, to, startAt: local(t.from, t.kind === 'BLOCK' ? t.fromTime : '00:00'), endAt: t.kind === 'BLOCK' ? local(t.from, t.toTime) : local(nextDay(to), '00:00'), reason: t.reason ?? null }];
      return wait({ ...availability(), affected: [] });
    },
    cancelTimeOff: async (id) => { timeOff = timeOff.filter((t) => t.id !== id); return wait(availability()); },
    getLeaveDays: async (from, to) => {
      const days: string[] = [];
      for (let d = from; d <= to; d = nextDay(d)) if (timeOff.some((t) => t.kind === 'LEAVE' && t.from <= d && t.to >= d)) days.push(d);
      return wait(days);
    },
  };
}
