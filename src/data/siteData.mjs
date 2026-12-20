// ============================================================================
//  CHEZ ALEX — Données métier centralisées
//  Toutes les informations du restaurant (coordonnées, horaires, carte, prix,
//  règles de réservation / commande, capacités, textes) sont ici.
//  Modifier ce fichier suffit à mettre à jour l'ensemble du site.
// ============================================================================

export const siteUrl = 'https://demo-chez-alex.vercel.app'; // à remplacer par le domaine définitif

// ---------------------------------------------------------------------------
// Identité & coordonnées
// ---------------------------------------------------------------------------
export const restaurant = {
  name: 'CHEZ ALEX',
  subtitle: 'Pizzeria et Spécialité Indienne',
  slogan: 'Saveurs Authentiques, Sourires Garantis',
  description:
    "Pizzeria & restaurant indien Halal à Valserhône (Châtillon-en-Michaille, secteur Bellegarde-sur-Valserine, Ain) : sur place, à emporter, réservation en ligne.",
  phone: '04 58 28 03 05',
  phoneHref: 'tel:+33458280305',
  phoneIntl: '+33458280305',
  address: {
    street: '2 Rue de la Poste',
    locality: 'Châtillon-en-Michaille',
    city: 'Valserhône',
    postalCode: '01200',
    region: 'Ain',
    country: 'FR',
    full: '2 Rue de la Poste, Châtillon-en-Michaille, 01200 Valserhône',
  },
  geo: { lat: 46.1437, lng: 5.7991 },
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=2+Rue+de+la+Poste+Ch%C3%A2tillon-en-Michaille+01200+Valserh%C3%B4ne',
  priceRange: '€€',
  cuisines: ['Pizza', 'Italian', 'Indian'],
};

// ---------------------------------------------------------------------------
// Horaires (0 = dimanche … 6 = samedi)
// ---------------------------------------------------------------------------
export const hours = {
  closedDays: [0], // dimanche fermé
  services: {
    midi: { label: 'Midi', open: '11:00', close: '14:00' },
    soir: { label: 'Soir', open: '18:00', close: '22:00' },
  },
  display: [
    { days: 'Du lundi au samedi', slots: '11h00 – 14h00 et 18h00 – 22h00' },
    { days: 'Dimanche', slots: 'Fermé' },
  ],
  // Pour le JSON-LD
  schemaDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

export const services = [
  { id: 'sur-place', label: 'Sur place', icon: '🍽️' },
  { id: 'emporter', label: 'À emporter', icon: '🥡' },
  { id: 'traiteur', label: 'Traiteur', icon: '🎉' },
  { id: 'parking', label: 'Parking gratuit à proximité', icon: '🅿️' },
  { id: 'pmr', label: 'Accès PMR', icon: '♿' },
  { id: 'cb', label: 'CB acceptée', icon: '💳' },
];

// ---------------------------------------------------------------------------
// Règles de réservation & commande (anti-surbooking / cutoff)
// ---------------------------------------------------------------------------
/** "10:00" → "10h00" */
export const hh = (t) => t.replace(':', 'h');

export const rules = {
  timeZone: 'Europe/Paris',
  // Heure limite pour réserver / commander en ligne pour le service du jour même
  // Heures limites de prise en ligne le jour même, distinctes pour la salle et l'à emporter
  cutoff: {
    resa: { midi: '10:00', soir: '16:00' }, // réservation de table (salle)
    order: { midi: '11:00', soir: '18:00' }, // commande à emporter
  },
  // Nombre de jours ouverts à la réservation dans le calendrier
  bookingWindowDays: 30,
  // Capacité de la salle (couverts par service)
  capacity: { midi: 40, soir: 50 },
  maxCoversOnline: 10, // au-delà : appeler le restaurant

  // --- SALLE : l'heure d'arrivée est indicative, AUCUNE limite par créneau ---
  // Seule limite : la capacité globale du service (capacity ci-dessus).
  arrivalTimes: {
    midi: { start: '11:30', end: '13:30', step: 15 },
    soir: { start: '18:30', end: '21:00', step: 15 },
  },

  // --- À EMPORTER : capacité stricte par créneau de retrait de 15 min ---
  slotDurationMinutes: 15,
  pickup: {
    midi: { start: '11:30', end: '13:45' },
    soir: { start: '18:15', end: '21:30' },
  },
  maxPizzasPerSlot: 5, // four à pizza : 5 pizzas max par quart d'heure
  maxIndianDishesPerSlot: 6, // cuisine indienne : 6 plats max par quart d'heure
  maxOnlinePizzasPerOrder: 10, // au-delà : commande par téléphone
  minPrepMinutes: 20, // délai minimum entre la commande et le retrait (jour même)
  // Statut appliqué automatiquement à toute réservation / commande validée
  defaultStatus: 'confirmee',
};

export const reservationStatuses = [
  { id: 'confirmee', label: 'Confirmée' },
  { id: 'arrivee', label: 'Arrivée' },
  { id: 'annulee', label: 'Annulée' },
];

export const orderStatuses = [
  { id: 'confirmee', label: 'Confirmée' },
  { id: 'preparation', label: 'En préparation' },
  { id: 'prete', label: 'Prête' },
  { id: 'recuperee', label: 'Récupérée' },
];

// ---------------------------------------------------------------------------
// Visuels (libres de droits — Unsplash — à remplacer par les photos du client)
// ---------------------------------------------------------------------------
const u = (id, w = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const images = {
  heroPizza: u('photo-1513104890138-7c749659a591', 1400),
  heroIndian: u('photo-1585937421612-70a008356fbe', 1400),
  pizza: u('photo-1574071318508-1cdbab80d002', 900),
  indian: u('photo-1565557623262-b51c2513a641', 900),
  naan: u('photo-1631452180519-c014fe946bc7', 900),
  oven: u('photo-1604382354936-07c5d9983bd3', 900),
};

// ---------------------------------------------------------------------------
// LA CARTE
// ---------------------------------------------------------------------------
export const pizzaOptions = [
  { id: 'garniture', label: 'Changement de garniture', price: 1 },
  { id: 'oeuf', label: 'Supplément œuf', price: 1 },
];
export const eggSupplement = 1; // € — option proposée à la commande

export const menu = {
  pizzas: {
    id: 'pizzas',
    title: 'Nos Pizzas',
    tagline: 'Pâte maison, cuisson au four — la tradition de la trattoria',
    categories: [
      {
        id: 'tomate',
        title: 'Base Tomate',
        items: [
          { id: 'p-enfant', name: 'Pizza Enfant', price: 7.0, desc: 'Sauce tomate, jambon, fromage' },
          { id: 'p-marguerite', name: 'Marguerite', price: 8.5, desc: 'Sauce tomate, fromage, olives' },
          { id: 'p-napolitaine', name: 'Napolitaine', price: 10.5, desc: 'Sauce tomate, fromage, anchois, olives' },
          { id: 'p-reine', name: 'Reine', price: 11.5, desc: 'Sauce tomate, jambon, champignons, fromage, olives' },
          { id: 'p-chorizo', name: 'Chorizo', price: 12.5, desc: 'Sauce tomate, fromage, chorizo, poivrons, olives' },
          { id: 'p-charolaise', name: 'Charolaise', price: 12.5, desc: 'Sauce tomate, fromage, viande hachée, oignons, persillade, olives' },
          { id: 'p-merguez', name: 'Merguez', price: 12.5, desc: 'Sauce tomate, fromage, merguez, poivrons, olives' },
          { id: 'p-paysanne', name: 'Paysanne', price: 12.5, desc: 'Sauce tomate, fromage, lardons, champignons, oignons, olives' },
          { id: 'p-jambon-cru', name: 'Jambon cru', price: 12.5, desc: 'Sauce tomate, fromage, jambon cru, olives' },
          { id: 'p-vegetarienne', name: 'Végétarienne', price: 12.5, desc: 'Sauce tomate, fromage, champignons, oignons, poivrons, aubergine, courgettes, olives', veg: true },
          { id: 'p-4-fromages', name: '4 Fromages', price: 13.0, desc: 'Sauce tomate, fromage, raclette, chèvre, roquefort, olives', veg: true },
          { id: 'p-calzone', name: 'Calzone', price: 13.0, desc: 'Sauce tomate, fromage, jambon blanc, champignons, œuf' },
          { id: 'p-nicoise', name: 'Niçoise', price: 13.0, desc: 'Sauce tomate, fromage, thon, oignons, olives' },
        ],
      },
      {
        id: 'creme',
        title: 'Base Crème',
        items: [
          { id: 'p-savoyarde', name: 'Savoyarde', price: 13.5, desc: 'Crème fraîche, fromage, lardons, reblochon, oignons, pomme de terre, olives' },
          { id: 'p-saumon', name: 'Pizza au saumon', price: 13.5, desc: 'Crème fraîche, fromage, saumon, oignons, jus de citron, olives' },
          { id: 'p-chevre-miel', name: 'Chèvre miel', price: 13.0, desc: 'Crème fraîche, fromage, chèvre, noix, miel, olives', veg: true },
        ],
      },
      {
        id: 'special',
        title: 'Base Spécial',
        items: [
          { id: 'p-tandoori', name: 'Poulet tandoori', price: 13.0, desc: 'Sauce curry, fromage, poulet tandoori, oignons, poivrons, olives' },
          { id: 'p-crevettes-tikka', name: 'Crevettes tikka', price: 13.5, desc: 'Sauce curry, fromage, crevettes tikka, oignons, olives' },
          { id: 'p-burger', name: 'Pizza Burger', price: 13.5, desc: 'Sauce burger, fromage, viande hachée, oignons, cornichons, cheddar, olives' },
          { id: 'p-kebab', name: 'Pizza Kebab', price: 13.0, desc: 'Sauce blanche, fromage, kebab, oignons, tomate, olives' },
        ],
      },
    ],
  },
  indian: {
    id: 'indian',
    title: 'Nos Plats Indiens',
    tagline: 'Recettes traditionnelles, épices choisies, mijotés avec patience',
    halal: true,
    categories: [
      {
        id: 'plats',
        title: 'Spécialités — Halal',
        items: [
          { id: 'i-butter-chicken', name: 'Butter Chicken Masala', price: 16.0, desc: 'Blanc de poulet, oignons, tomates, ail, gingembre, noix de cajou, épices, crème, beurre', signature: true },
          { id: 'i-poulet-curry', name: 'Poulet au Curry', price: 15.0, desc: 'Blanc de poulet, oignons, tomates, ail, gingembre, épices, crème' },
          { id: 'i-poulet-tandoori', name: 'Poulet Tandoori', price: 15.0, desc: 'Cuisse de poulet rôtie avec des épices tandoori' },
          { id: 'i-agneau-madras', name: 'Agneau Madras', price: 18.0, desc: 'Agneau, oignons, tomates, ail, gingembre, épices, crème de coco' },
          { id: 'i-boeuf-madras', name: 'Bœuf Curry Madras', price: 17.0, desc: 'Bœuf, oignons, tomates, ail, gingembre, épices, crème de coco' },
          { id: 'i-boeuf-kofta', name: 'Bœuf Kofta au Curry', price: 17.0, desc: 'Boulettes de bœuf, épices, tomates, oignons, crème' },
          { id: 'i-crevettes-curry', name: 'Crevettes au Curry', price: 17.0, desc: 'Crevettes, oignons, tomates, ail, gingembre, épices, crème' },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------
export const texts = {
  heroKicker: 'Sur place · À emporter · Spécialités indiennes Halal',
  heroLead:
    "Deux cuisines, une même passion : des pizzas artisanales cuites au four et des currys indiens Halal mijotés comme là-bas. Au cœur de Châtillon-en-Michaille.",
  presentation: {
    title: 'Deux univers, une seule adresse',
    lead: "Au cœur de Châtillon-en-Michaille, à Valserhône (secteur Bellegarde-sur-Valserine), Chez Alex on ne choisit pas : on partage. Une pizza pour l'un, un butter chicken pour l'autre — et des sourires pour tout le monde.",
    pizza: {
      kicker: 'Côté Italie',
      title: 'Pizzeria artisanale',
      text: "Pâte pétrie maison et reposée longuement, sauce tomate généreuse, fromage fondant et garnitures choisies. Des classiques de la trattoria aux créations du chef, comme la pizza poulet tandoori.",
      points: ['Pâte maison', 'Cuisson au four', '20 recettes', 'Dès 7 €'],
    },
    indian: {
      kicker: "Côté Inde",
      title: 'Cuisine indienne traditionnelle',
      text: "Butter chicken, agneau Madras, kofta… Des recettes authentiques aux épices torréfiées, ail et gingembre frais, crème de coco. Toutes nos viandes sont 100 % Halal.",
      points: ['Viandes 100 % Halal', 'Épices authentiques', 'Mijoté maison', 'Dès 15 €'],
    },
  },
  halalBadge: 'Viandes 100 % Halal',
  confirmation: {
    reservation:
      "Votre table est réservée ! Votre réservation est confirmée. L'équipe de Chez Alex vous rappellera uniquement en cas d'imprévu.",
    order:
      "Votre commande est confirmée ! Elle sera prête à l'heure choisie. L'équipe vous rappellera uniquement en cas d'imprévu.",
  },
  blocked: {
    past: 'Cette date est passée.',
    sunday: 'Le restaurant est fermé le dimanche.',
    // Messages de cutoff propres à chaque onglet
    cutoff: {
      resa: {
        midi: `La réservation en ligne pour ce midi est close depuis ${hh(rules.cutoff.resa.midi)}.`,
        soir: `La réservation en ligne pour ce soir est close depuis ${hh(rules.cutoff.resa.soir)}.`,
      },
      order: {
        midi: `La commande à emporter en ligne pour ce midi est close depuis ${hh(rules.cutoff.order.midi)}.`,
        soir: `La commande à emporter en ligne pour ce soir est close depuis ${hh(rules.cutoff.order.soir)}.`,
      },
    },
    full: 'Ce service est complet en ligne.',
    tooManyPizzas: `Au-delà de ${rules.maxOnlinePizzasPerOrder} pizzas, appelez-nous directement : nous organiserons votre commande au mieux avec le four.`,
    noSlot: "Plus aucun créneau de retrait n'est disponible pour cette quantité sur ce service (four et cuisine complets).",
    closed: 'Les commandes en ligne sont fermées pour ce service.',
    capacity: "Il ne reste pas assez de places en ligne pour ce nombre de couverts.",
    callUs: 'Appelez-nous, nous ferons notre possible pour vous trouver une solution :',
  },
};

// ---------------------------------------------------------------------------
// SEO local (titre, h1, zones desservies)
// ---------------------------------------------------------------------------
export const seo = {
  title: 'CHEZ ALEX – Pizzeria & Restaurant Indien à Valserhône (Châtillon-en-Michaille / Bellegarde-sur-Valserine)',
  h1Sub: 'Pizzeria & Restaurant Indien à Valserhône',
  h1Local: 'Châtillon-en-Michaille · Bellegarde-sur-Valserine — sur place & à emporter',
  localLine: 'Châtillon-en-Michaille, Valserhône (secteur Bellegarde-sur-Valserine)',
  infosLead:
    "Au 2 Rue de la Poste à Châtillon-en-Michaille, Valserhône (secteur Bellegarde-sur-Valserine, Ain 01), à deux pas de Lancrans et d'Éloise, sur l'axe Annecy / Genève. Parking gratuit à proximité.",
  footerLocal:
    "Pizzeria et restaurant indien Halal à Châtillon-en-Michaille, Valserhône (01200) — secteur Bellegarde-sur-Valserine, Lancrans, Éloise, Ain (01), entre Annecy et Genève.",
  // Zones desservies (JSON-LD areaServed)
  areaServed: [
    { type: 'City', name: 'Châtillon-en-Michaille' },
    { type: 'City', name: 'Valserhône' },
    { type: 'City', name: 'Bellegarde-sur-Valserine' },
    { type: 'City', name: 'Lancrans' },
    { type: 'City', name: 'Éloise' },
    { type: 'AdministrativeArea', name: 'Ain (01)' },
    { type: 'City', name: 'Annecy' },
    { type: 'City', name: 'Genève' },
  ],
};

// ---------------------------------------------------------------------------
// Questions fréquentes (affichées en bas de page + JSON-LD FAQPage)
// Les réponses reprennent les règles ci-dessus pour rester toujours à jour.
// ---------------------------------------------------------------------------
export const faq = [
  {
    q: 'Les plats indiens chez Chez Alex sont-ils Halal ?',
    a: 'Oui, 100 % des viandes de nos plats indiens sont Halal : Butter Chicken Masala, Poulet au Curry, Poulet Tandoori, Agneau Madras, Bœuf Curry Madras, Bœuf Kofta… Tous sont préparés maison avec des épices authentiques.',
  },
  {
    q: 'Peut-on commander des pizzas ou plats indiens à emporter à Valserhône / Bellegarde-sur-Valserine ?',
    a: `Oui. Commandez en ligne sur ce site (le jour même jusqu'à ${hh(rules.cutoff.order.midi)} pour le midi et ${hh(rules.cutoff.order.soir)} pour le soir, à tout moment pour les jours suivants) et choisissez votre heure de retrait au quart d'heure, ou appelez-nous au ${restaurant.phone}. Le restaurant est à Châtillon-en-Michaille, à quelques minutes du centre de Bellegarde-sur-Valserine.`,
  },
  {
    q: 'Comment réserver une table sur place ?',
    a: `Réservez en ligne sur ce site — le jour même jusqu'à ${hh(rules.cutoff.resa.midi)} pour le midi et ${hh(rules.cutoff.resa.soir)} pour le soir — ou par téléphone au ${restaurant.phone}. La réservation est confirmée immédiatement ; nous vous rappelons seulement en cas d'imprévu.`,
  },
  {
    q: 'Y a-t-il un parking et un accès PMR au restaurant ?',
    a: `Oui : parking gratuit à proximité immédiate du ${restaurant.address.street} à Châtillon-en-Michaille, accès PMR, et paiement par carte bancaire accepté.`,
  },
  {
    q: "Quels sont vos jours et horaires d'ouverture ?",
    a: 'Ouvert du lundi au samedi de 11h00 à 14h00 et de 18h00 à 22h00. Fermé le dimanche.',
  },
];

// ---------------------------------------------------------------------------
// Espace pro (démo)
// ---------------------------------------------------------------------------
export const pro = {
  demoPin: '1234',
  storageKey: 'chezalex-demo-v1',
  sessionKey: 'chezalex-pro-session',
  sessionHours: 12,
};
