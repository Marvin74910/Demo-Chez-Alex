// Tests unitaires des règles métier (cutoff, dimanche, complet, capacité)
import assert from 'node:assert/strict';
import { serviceStatus, calendarBlock, emptyData, pickupSlots, parisNow, buildOrderLines } from '../src/lib/booking.mjs';

// Lundi 21 décembre 2026 — heure de Paris = UTC+1 en hiver
const at = (hhmm, day = '2026-12-21') => new Date(`${day}T${hhmm}:00+01:00`);
const MON = '2026-12-21', TUE = '2026-12-22', SUN = '2026-12-27';
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ✓', name); };

t('heure de Paris', () => assert.deepEqual(parisNow(at('09:59')), { date: MON, minutes: 599 }));
t('midi ouvert à 09h59 le jour même', () => assert.equal(calendarBlock(MON, 'midi', at('09:59')), null));
t('midi bloqué à 10h00 le jour même', () => assert.equal(calendarBlock(MON, 'midi', at('10:00')), 'cutoff_midi'));
t('soir ouvert à 15h59 le jour même', () => assert.equal(calendarBlock(MON, 'soir', at('15:59')), null));
t('soir bloqué à 16h00 le jour même', () => assert.equal(calendarBlock(MON, 'soir', at('16:00')), 'cutoff_soir'));
t('soir encore ouvert à 11h (midi clos)', () => assert.equal(calendarBlock(MON, 'soir', at('11:00')), null));
t('dates futures ouvertes 24h/24 (23h59)', () => {
  assert.equal(calendarBlock(TUE, 'midi', at('23:59')), null);
  assert.equal(calendarBlock(TUE, 'soir', at('23:59')), null);
});
t('dimanche bloqué', () => {
  assert.equal(calendarBlock(SUN, 'midi', at('08:00')), 'sunday');
  assert.equal(calendarBlock(SUN, 'soir', at('08:00')), 'sunday');
});
t('date passée bloquée', () => assert.equal(calendarBlock('2026-12-19', 'soir', at('08:00')), 'past'));
t('commandes : mêmes cutoffs', () => {
  assert.equal(serviceStatus({ kind: 'order', date: MON, service: 'midi', now: at('10:00') }).reason, 'cutoff_midi');
  assert.equal(serviceStatus({ kind: 'order', date: MON, service: 'soir', now: at('16:01') }).reason, 'cutoff_soir');
  assert.equal(serviceStatus({ kind: 'order', date: MON, service: 'soir', now: at('15:00') }).ok, true);
});
t('service marqué complet (espace pro)', () => {
  const db = emptyData();
  db.closures.resa[TUE] = { soir: true };
  assert.equal(serviceStatus({ kind: 'resa', date: TUE, service: 'soir', now: at('08:00'), data: db }).reason, 'full');
  assert.equal(serviceStatus({ kind: 'resa', date: TUE, service: 'midi', now: at('08:00'), data: db }).ok, true);
  assert.equal(serviceStatus({ kind: 'order', date: TUE, service: 'soir', now: at('08:00'), data: db }).ok, true);
});
t('commandes fermées (espace pro)', () => {
  const db = emptyData();
  db.closures.orders[TUE] = { midi: true };
  assert.equal(serviceStatus({ kind: 'order', date: TUE, service: 'midi', now: at('08:00'), data: db }).reason, 'closed');
});
t('anti-surbooking : capacité', () => {
  const db = emptyData();
  db.reservations.push({ date: TUE, service: 'midi', covers: 36, status: 'confirmee' });
  db.reservations.push({ date: TUE, service: 'midi', covers: 10, status: 'annulee' });
  const s = serviceStatus({ kind: 'resa', date: TUE, service: 'midi', now: at('08:00'), data: db, covers: 5 });
  assert.equal(s.reason, 'capacity');
  assert.equal(s.remaining, 4);
  assert.equal(serviceStatus({ kind: 'resa', date: TUE, service: 'midi', now: at('08:00'), data: db, covers: 4 }).ok, true);
  db.reservations.push({ date: TUE, service: 'midi', covers: 4, status: 'confirmee' });
  assert.equal(serviceStatus({ kind: 'resa', date: TUE, service: 'midi', now: at('08:00'), data: db }).reason, 'full');
});
t('créneaux de retrait', () => {
  const m = pickupSlots('midi', TUE, at('08:00'));
  const s = pickupSlots('soir', TUE, at('08:00'));
  assert.equal(m[0], '11:30'); assert.equal(m.at(-1), '13:45');
  assert.equal(s[0], '18:15'); assert.equal(s.at(-1), '21:30');
});
t('total commande + supplément œuf', () => {
  const { total, lines } = buildOrderLines({ 'p-reine': { qty: 2, egg: true }, 'i-butter-chicken': { qty: 1, egg: true } });
  assert.equal(total, 2 * 12.5 + 16);
  assert.equal(lines.find((l) => l.id === 'i-butter-chicken').egg, false);
});
console.log(`\n${n} tests OK`);
