/**
 * Экономика. Все цифры из §7 REFERENCES: ночная ставка, бонус за решённый
 * диалог, штраф за жалобу, аренда. Цель — не вещь, а время: три месяца
 * без работы, чтобы доделать игру к приёму заявок на фестиваль 1 марта.
 */
import { store } from '../engine/state';
import { habits } from './habits';
import { nightEvents } from './events';

export const RATE_PER_HOUR = 230;
export const SHIFT_HOURS = 8;
export const BONUS_RESOLVED = 110;
export const BONUS_THANKS = 400;
export const FINE_COMPLAINT = 850;
export const FINE_ABANDONED = 320;
export const FINE_ESCALATION = 160;
export const RENT = 18000;
/** Три месяца жизни без смен: аренда + еда по минимуму. Столько стоит доделать игру. */
export const FREEDOM_PRICE = 42000;
export const COURSE_PRICE = FREEDOM_PRICE;
export const SUPERVISOR_RATE = 310;

export interface ShiftPay {
  base: number;
  bonus: number;
  fines: number;
  kpiBonus: number;
  total: number;
  lines: { label: string; value: number }[];
}

export function computeShiftPay(): ShiftPay {
  const st = store.curStat();
  const rate = store.has('major.took_promotion') ? SUPERVISOR_RATE : RATE_PER_HOUR;
  const base = rate * SHIFT_HOURS;
  const bonus = st.resolved * BONUS_RESOLVED + st.thanks * BONUS_THANKS;
  const fines =
    st.complaints * FINE_COMPLAINT + st.abandoned * FINE_ABANDONED + st.escalated * FINE_ESCALATION;

  // премия за KPI: платят только выше плана 86 — как и обещали
  const kpi = store.get('kpi');
  const kpiBonus = kpi >= 86 ? 2400 : kpi >= 75 ? 800 : 0;

  const lines = [
    { label: `Ставка ${rate} ₽/ч × ${SHIFT_HOURS} ч`, value: base },
    { label: `Решено диалогов: ${st.resolved} × ${BONUS_RESOLVED} ₽`, value: st.resolved * BONUS_RESOLVED },
    { label: `Благодарности: ${st.thanks} × ${BONUS_THANKS} ₽`, value: st.thanks * BONUS_THANKS },
    { label: `Жалобы: ${st.complaints} × −${FINE_COMPLAINT} ₽`, value: -st.complaints * FINE_COMPLAINT },
    { label: `Ушли без ответа: ${st.abandoned} × −${FINE_ABANDONED} ₽`, value: -st.abandoned * FINE_ABANDONED },
    { label: `Эскалации: ${st.escalated} × −${FINE_ESCALATION} ₽`, value: -st.escalated * FINE_ESCALATION },
    { label: kpi >= 86 ? 'Премия за KPI (план выполнен)' : kpi >= 75 ? 'Частичная премия за KPI' : 'Премия за KPI (план не выполнен)', value: kpiBonus },
  ].filter((l) => l.value !== 0 || l.label.startsWith('Ставка') || l.label.startsWith('Премия'));

  const total = Math.round((base + bonus + kpiBonus) * habits.payMul() * nightEvents.pay() - fines * nightEvents.fines());
  st.earned = Math.round((base + bonus + kpiBonus) * habits.payMul() * nightEvents.pay());
  st.fined = Math.round(fines * nightEvents.fines());
  return { base, bonus, fines, kpiBonus, total, lines };
}

export function applyShiftPay(): ShiftPay {
  const p = computeShiftPay();
  store.add('money', p.total);
  return p;
}

/** Аренда списывается после смены 3 — «30-е число» внутри истории. */
export function maybeChargeRent(): number {
  if (store.s.shift !== 3 || store.has('econ.rent_paid')) return 0;
  store.flag('econ.rent_paid');
  store.add('money', -RENT);
  return RENT;
}

export function freedomProgress(): number {
  return Math.max(0, Math.min(1, store.get('money') / COURSE_PRICE));
}

export function moneyVerdict(): string {
  const m = store.get('money');
  if (m < 0) return `Долг ${Math.abs(Math.round(m)).toLocaleString('ru-RU')} ₽`;
  if (m >= COURSE_PRICE) return 'Хватает. Можно писать заявление';
  const left = COURSE_PRICE - m;
  const perShift = RATE_PER_HOUR * SHIFT_HOURS + 5 * BONUS_RESOLVED;
  return `До трёх месяцев ${Math.round(left).toLocaleString('ru-RU')} ₽ — примерно ${Math.ceil(left / perShift)} смен`;
}
