/**
 * Экономика. Все цифры из §7 REFERENCES: ночная ставка, бонус за решённый
 * диалог, штраф за жалобу, аренда, курс. Это и есть «путь к свободе».
 */
import { store } from '../engine/state';

export const RATE_PER_HOUR = 230;
export const SHIFT_HOURS = 8;
export const BONUS_RESOLVED = 140;
export const BONUS_THANKS = 400;
export const FINE_COMPLAINT = 850;
export const FINE_ABANDONED = 320;
export const FINE_ESCALATION = 160;
export const RENT = 18000;
export const COURSE_PRICE = 42000;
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
  const kpiBonus = kpi >= 86 ? 3200 : kpi >= 75 ? 1100 : 0;

  const lines = [
    { label: `Ставка ${rate} ₽/ч × ${SHIFT_HOURS} ч`, value: base },
    { label: `Решено диалогов: ${st.resolved} × ${BONUS_RESOLVED} ₽`, value: st.resolved * BONUS_RESOLVED },
    { label: `Благодарности: ${st.thanks} × ${BONUS_THANKS} ₽`, value: st.thanks * BONUS_THANKS },
    { label: `Жалобы: ${st.complaints} × −${FINE_COMPLAINT} ₽`, value: -st.complaints * FINE_COMPLAINT },
    { label: `Ушли без ответа: ${st.abandoned} × −${FINE_ABANDONED} ₽`, value: -st.abandoned * FINE_ABANDONED },
    { label: `Эскалации: ${st.escalated} × −${FINE_ESCALATION} ₽`, value: -st.escalated * FINE_ESCALATION },
    { label: kpi >= 86 ? 'Премия за KPI (план выполнен)' : kpi >= 75 ? 'Частичная премия за KPI' : 'Премия за KPI (план не выполнен)', value: kpiBonus },
  ].filter((l) => l.value !== 0 || l.label.startsWith('Ставка') || l.label.startsWith('Премия'));

  const total = base + bonus - fines + kpiBonus;
  st.earned = base + bonus + kpiBonus;
  st.fined = fines;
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
  if (m >= COURSE_PRICE) return 'Хватает на курс';
  const left = COURSE_PRICE - m;
  const perShift = RATE_PER_HOUR * SHIFT_HOURS + 5 * BONUS_RESOLVED;
  return `До курса ${Math.round(left).toLocaleString('ru-RU')} ₽ — примерно ${Math.ceil(left / perShift)} смен`;
}
