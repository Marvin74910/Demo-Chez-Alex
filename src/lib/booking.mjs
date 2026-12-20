// ============================================================================
//  Règles métier (cutoff, dimanche, complet, capacité) + stockage démo
//  (localStorage). Module partagé entre le site public et /espace-pro/.
//  Les fonctions de règles sont pures (testables sous Node).
// ============================================================================
import { rules, hours, menu, eggSupplement, pro } from '../data/siteData.mjs';

// ---------------------------------------------------------------------------
// Dates & heure de Paris
// ---------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const fromMinutes = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Heure courante dans le fuseau du restaurant. */
export function parisNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: rules.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const isClosedDay = (dateStr) => hours.closedDays.includes(weekdayOf(dateStr));

const DAY_FMT = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const DAY_SHORT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });
const MONTH_SHORT = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const asUTC = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const formatDayLong = (dateStr) => DAY_FMT.format(asUTC(dateStr));
export const formatDayParts = (dateStr) => ({
  weekday: DAY_SHORT.format(asUTC(dateStr)).replace('.', ''),
  day: Number(dateStr.slice(8, 10)),
  month: MONTH_SHORT.format(asUTC(dateStr)).replace('.', ''),
});

export const formatPrice = (n) =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

// ---------------------------------------------------------------------------
// Règles de disponibilité
// ---------------------------------------------------------------------------
/** Raison de blocage indépendante des données (passé, dimanche, cutoff). */
export function calendarBlock(date, service, now = new Date()) {
  const p = parisNow(now);
  if (date < p.date) return 'past';
  if (isClosedDay(date)) return 'sunday';
  if (date === p.date && p.minutes >= toMinutes(rules.cutoff[service])) return `cutoff_${service}`;
  return null;
}

/**
 * Statut d'un service pour une réservation ("resa") ou une commande ("order").
 * Retourne { ok: boolean, reason: string|null, remaining?: number }
 */
export function serviceStatus({ kind, date, service, now = new Date(), data, covers = 0 }) {
  const block = calendarBlock(date, service, now);
  if (block) return { ok: false, reason: block };
  const db = data || emptyData();
  const closures = kind === 'order' ? db.closures.orders : db.closures.resa;
  if (closures?.[date]?.[service]) return { ok: false, reason: kind === 'order' ? 'closed' : 'full' };
  if (kind === 'resa') {
    const used = coversFor(db, date, service);
    const remaining = rules.capacity[service] - used;
    if (remaining <= 0) return { ok: false, reason: 'full', remaining: 0 };
    if (covers > remaining) return { ok: false, reason: 'capacity', remaining };
    return { ok: true, reason: null, remaining };
  }
  const count = ordersFor(db, date, service).filter((o) => o.status !== 'annulee').length;
  if (count >= rules.ordersCapacity[service]) return { ok: false, reason: 'full', remaining: 0 };
  return { ok: true, reason: null, remaining: rules.ordersCapacity[service] - count };
}

export function bookableDates(now = new Date(), days = rules.bookingWindowDays) {
  const start = parisNow(now).date;
  return Array.from({ length: days }, (_, i) => addDays(start, i));
}

export function pickupSlots(service, date, now = new Date()) {
  const { start, end, step } = rules.pickup[service];
  const p = parisNow(now);
  const slots = [];
  for (let m = toMinutes(start); m <= toMinutes(end); m += step) {
    if (date === p.date && m <= p.minutes + 20) continue; // délai de préparation minimum
    slots.push(fromMinutes(m));
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Données (réservations, commandes, fermetures)
// ---------------------------------------------------------------------------
export const emptyData = () => ({ version: 1, reservations: [], orders: [], closures: { resa: {}, orders: {} } });

export const coversFor = (db, date, service) =>
  db.reservations
    .filter((r) => r.date === date && r.service === service && r.status !== 'annulee')
    .reduce((s, r) => s + Number(r.covers || 0), 0);

export const ordersFor = (db, date, service) =>
  db.orders.filter((o) => o.date === date && o.service === service);

const allItems = Object.values(menu).flatMap((sec) =>
  sec.categories.flatMap((c) => c.items.map((it) => ({ ...it, section: sec.id }))),
);
export const findItem = (id) => allItems.find((it) => it.id === id);

/** Construit les lignes d'une commande depuis { [itemId]: { qty, egg } } et calcule le total. */
export function buildOrderLines(cart) {
  const lines = [];
  for (const [id, { qty, egg }] of Object.entries(cart)) {
    const item = findItem(id);
    if (!item || !qty) continue;
    const unit = item.price + (egg && item.section === 'pizzas' ? eggSupplement : 0);
    lines.push({ id, name: item.name, section: item.section, qty, egg: !!(egg && item.section === 'pizzas'), unit, total: unit * qty });
  }
  return { lines, total: lines.reduce((s, l) => s + l.total, 0) };
}

export const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// ---------------------------------------------------------------------------
// Jeu de données de démonstration (dates relatives à aujourd'hui)
// ---------------------------------------------------------------------------
export function demoData(now = new Date()) {
  const today = parisNow(now).date;
  const db = emptyData();
  // Prochains jours ouverts, en incluant aujourd'hui s'il est ouvert
  const openDays = [];
  for (let i = 0; openDays.length < 4 && i < 10; i++) {
    const d = addDays(today, i);
    if (!isClosedDay(d)) openDays.push(d);
  }
  const R = (date, service, name, phone, covers, note, status = 'confirmee', source = 'web', time) => ({
    id: uid('r'), date, service, name, phone, covers, note, status, source, time, createdAt: new Date(now).toISOString(),
  });
  const [d0, d1, d2, d3] = openDays;
  db.reservations.push(
    R(d0, 'midi', 'Sophie Martin', '06 12 34 56 78', 4, 'Allergie aux fruits à coque (noix de cajou !)', 'confirmee', 'web', '12:15'),
    R(d0, 'midi', 'Karim Benali', '06 98 76 54 32', 2, '', 'arrivee', 'telephone', '12:00'),
    R(d0, 'midi', 'Entreprise Valmont', '04 50 11 22 33', 8, 'Repas d\'équipe — addition unique', 'confirmee', 'telephone', '12:30'),
    R(d0, 'soir', 'Julie & Thomas', '07 61 22 33 44', 2, 'Anniversaire — table calme si possible', 'confirmee', 'web', '20:00'),
    R(d0, 'soir', 'Famille Dupont', '06 45 67 89 01', 5, 'Chaise bébé x1', 'confirmee', 'web', '19:15'),
    R(d0, 'soir', 'M. Rossi', '06 22 44 66 88', 3, '', 'annulee', 'web', '19:45'),
    R(d1, 'midi', 'Nadia Haddad', '06 33 55 77 99', 3, 'Sans gluten pour 1 personne', 'confirmee', 'web', '12:30'),
    R(d1, 'soir', 'Lucas Fournier', '06 11 00 22 33', 6, 'Halal — butter chicken x2 à prévoir', 'confirmee', 'telephone', '19:30'),
    R(d1, 'soir', 'Emma Petit', '07 88 99 11 22', 2, '', 'confirmee', 'web', '20:30'),
    R(d2, 'soir', 'Association Les Randonneurs', '04 50 98 76 54', 12, 'Groupe — menu à définir, allergie lactose (1 pers.)', 'confirmee', 'telephone', '19:00'),
    R(d3, 'midi', 'Pierre Lambert', '06 70 80 90 10', 2, '', 'confirmee', 'web', '12:00'),
  );
  const O = (date, service, name, phone, time, cart, status = 'confirmee', note = '') => {
    const { lines, total } = buildOrderLines(cart);
    return { id: uid('c'), date, service, name, phone, time, lines, total, status, note, createdAt: new Date(now).toISOString() };
  };
  db.orders.push(
    O(d0, 'midi', 'Antoine G.', '06 14 25 36 47', '12:00', { 'p-reine': { qty: 2 }, 'p-4-fromages': { qty: 1, egg: true } }, 'prete'),
    O(d0, 'midi', 'Leïla M.', '07 52 63 74 85', '12:30', { 'i-butter-chicken': { qty: 2 }, 'i-agneau-madras': { qty: 1 } }, 'preparation', 'Épicé moyen svp'),
    O(d0, 'soir', 'Hugo R.', '06 96 85 74 63', '19:00', { 'p-savoyarde': { qty: 1 }, 'p-calzone': { qty: 1 }, 'p-enfant': { qty: 2 } }),
    O(d0, 'soir', 'Fatima B.', '06 41 52 63 74', '20:15', { 'i-poulet-curry': { qty: 2 }, 'p-tandoori': { qty: 1, egg: true } }, 'confirmee', 'Sans oignons sur la pizza'),
    O(d1, 'midi', 'Marc D.', '06 30 20 10 00', '12:15', { 'p-marguerite': { qty: 3 } }),
    O(d1, 'soir', 'Chloé V.', '07 77 66 55 44', '19:45', { 'i-crevettes-curry': { qty: 1 }, 'p-chevre-miel': { qty: 1 } }),
    O(d2, 'soir', 'Yanis T.', '06 59 48 37 26', '20:00', { 'p-kebab': { qty: 2 }, 'p-burger': { qty: 2 }, 'i-boeuf-kofta': { qty: 1 } }),
  );
  return db;
}

// ---------------------------------------------------------------------------
// Stockage localStorage (navigateur uniquement)
// ---------------------------------------------------------------------------
export const store = {
  load() {
    try {
      const raw = localStorage.getItem(pro.storageKey);
      if (raw) {
        const db = JSON.parse(raw);
        if (db && Array.isArray(db.reservations) && Array.isArray(db.orders)) {
          db.closures ||= { resa: {}, orders: {} };
          db.closures.resa ||= {};
          db.closures.orders ||= {};
          return db;
        }
      }
    } catch (e) {
      /* données corrompues : on repart de la démo */
    }
    const db = demoData();
    this.save(db);
    return db;
  },
  save(db) {
    localStorage.setItem(pro.storageKey, JSON.stringify(db));
  },
  reset() {
    const db = demoData();
    this.save(db);
    return db;
  },
  update(fn) {
    const db = this.load();
    fn(db);
    this.save(db);
    return db;
  },
};
