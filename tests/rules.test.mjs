// Tests unitaires des règles métier (cutoff, dimanche, complet, capacité)
import assert from 'node:assert/strict';
import { serviceStatus, calendarBlock, emptyData, pickupSlots, parisNow, buildOrderLines, planPickup, slotLoad, availableSlots, arrivalTimes, serviceSlots } from '../src/lib/booking.mjs';

// Lundi 21 décembre 2026 — heure de Paris = UTC+1 en hiver
const at = (hhmm, day = '2026-12-21') => new Date(`${day}T${hhmm}:00+01:00`);
const MON = '2026-12-21', TUE = '2026-12-22', SUN = '2026-12-27';
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ✓', name); };

t('heure de Paris', () => assert.deepEqual(parisNow(at('09:59')), { date: MON, minutes: 599 }));
t('midi ouvert à 09h59 le jour même', () => assert.equal(calendarBlock(MON, 'midi', at('09:59')), null));
t('salle : midi bloqué à 10h00 le jour même', () => assert.equal(calendarBlock(MON, 'midi', at('10:00')), 'cutoff_midi'));
t('à emporter : midi ouvert jusqu\'à 10h59, bloqué à 11h00', () => {
  assert.equal(calendarBlock(MON, 'midi', at('10:59'), 'order'), null);
  assert.equal(calendarBlock(MON, 'midi', at('11:00'), 'order'), 'cutoff_midi');
});
t('10h30 : salle midi bloquée, à emporter midi ouvert', () => {
  assert.equal(serviceStatus({ kind: 'resa', date: MON, service: 'midi', now: at('10:30') }).reason, 'cutoff_midi');
  assert.equal(serviceStatus({ kind: 'order', date: MON, service: 'midi', now: at('10:30') }).ok, true);
});
t('17h30 : salle soir bloquée, à emporter soir ouvert', () => {
  assert.equal(serviceStatus({ kind: 'resa', date: MON, service: 'soir', now: at('17:30') }).reason, 'cutoff_soir');
  assert.equal(serviceStatus({ kind: 'order', date: MON, service: 'soir', now: at('17:30') }).ok, true);
});
t('à emporter : soir ouvert à 17h59, bloqué à 18h00', () => {
  assert.equal(calendarBlock(MON, 'soir', at('17:59'), 'order'), null);
  assert.equal(calendarBlock(MON, 'soir', at('18:00'), 'order'), 'cutoff_soir');
});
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
t('à emporter : dimanche et passé bloqués aussi', () => {
  assert.equal(serviceStatus({ kind: 'order', date: SUN, service: 'soir', now: at('08:00') }).reason, 'sunday');
  assert.equal(serviceStatus({ kind: 'order', date: '2026-12-19', service: 'soir', now: at('08:00') }).reason, 'past');
});
t('grosse commande : jamais sur le premier créneau du service', () => {
  const db = emptyData();
  assert.equal(planPickup({ db, date: TUE, service: 'midi', time: '11:30', pizzas: 6 }).reason, 'too_early');
  assert.equal(planPickup({ db, date: TUE, service: 'midi', time: '11:45', pizzas: 6 }).ok, true);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '18:15', pizzas: 6 }).reason, 'too_early');
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '18:30', pizzas: 6 }).ok, true);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '18:15', pizzas: 5 }).ok, true);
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

// ------------------------- Capacité par créneau (à emporter) -------------------------
const book = (db, date, service, time, pizzas, indian = 0) => {
  const plan = planPickup({ db, date, service, time, pizzas, indian });
  assert.equal(plan.ok, true, `réservation ${pizzas}p à ${time} : ${plan.reason}`);
  db.orders.push({ date, service, time, lines: [], slots: plan.slots, status: 'confirmee' });
  return plan;
};
t('créneaux de 15 min', () => {
  assert.equal(serviceSlots('midi').length, 10);
  assert.equal(serviceSlots('soir').length, 14);
});
t('commande standard : 5 pizzas max par créneau', () => {
  const db = emptyData();
  book(db, TUE, 'soir', '19:30', 3);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', pizzas: 2 }).ok, true);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', pizzas: 3 }).reason, 'full');
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:45', pizzas: 3 }).ok, true);
});
t('plats indiens : 6 max par créneau, indépendants des pizzas', () => {
  const db = emptyData();
  book(db, TUE, 'soir', '19:30', 5, 6);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', indian: 1 }).reason, 'full');
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:45', indian: 6 }).ok, true);
});
t('grosse commande 8 pizzas → 2 créneaux consécutifs verrouillés', () => {
  const db = emptyData();
  const plan = book(db, TUE, 'soir', '19:30', 8);
  assert.deepEqual(plan.slots.map((s) => [s.time, s.pizzas]), [['19:15', 5], ['19:30', 3]]);
  for (const t of ['19:15', '19:30']) assert.equal(planPickup({ db, date: TUE, service: 'soir', time: t, pizzas: 1 }).reason, 'full');
  // les plats indiens restent possibles, et les créneaux voisins aussi
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', indian: 2 }).ok, true);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:00', pizzas: 5 }).ok, true);
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:45', pizzas: 5 }).ok, true);
});
t('grosse commande : capacité cumulée nécessaire', () => {
  const db = emptyData();
  book(db, TUE, 'soir', '19:15', 3); // il reste 2 à 19h15
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', pizzas: 8 }).reason, 'full'); // 2 + 5 < 8
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '19:30', pizzas: 7 }).ok, true); // 2 + 5 = 7
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '18:15', pizzas: 6 }).reason, 'too_early');
});
t('créneau bloqué manuellement', () => {
  const db = emptyData();
  db.closures.slots = { [TUE]: { soir: { '20:00': true } } };
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '20:00', pizzas: 1 }).reason, 'blocked');
  assert.equal(planPickup({ db, date: TUE, service: 'soir', time: '20:15', pizzas: 8 }).reason, 'full'); // 20h00 bloqué
  assert.equal(availableSlots({ db, date: TUE, service: 'soir', now: at('08:00') }).find((s) => s.time === '20:00').ok, false);
  assert.equal(slotLoad(db, TUE, 'soir')['20:00'].blocked, true);
});
t('salle : heures d\'arrivée indicatives 11h30–13h30 / 18h30–21h00', () => {
  assert.deepEqual([arrivalTimes('midi')[0], arrivalTimes('midi').at(-1)], ['11:30', '13:30']);
  assert.deepEqual([arrivalTimes('soir')[0], arrivalTimes('soir').at(-1)], ['18:30', '21:00']);
});
console.log(`\n${n} tests OK`);
