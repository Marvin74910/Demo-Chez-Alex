# CHEZ ALEX — Pizzeria et Spécialité Indienne (site de démonstration)

Site vitrine Astro (statique, responsive) pour CHEZ ALEX, 2 Rue de la Poste, Châtillon-en-Michaille, 01200 Valserhône.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # génère dist/
npm run test:rules # tests unitaires des règles (cutoff, dimanche, complet, capacité)
npm run test:e2e   # tests Playwright mobile + desktop (après npm run build)
```

## Organisation

| Fichier | Rôle |
|---|---|
| `src/data/siteData.mjs` | **Toutes les données métier** : coordonnées, horaires, jours fermés, carte et prix, cutoffs, capacités, créneaux, textes, PIN démo |
| `src/lib/booking.mjs` | Règles de disponibilité (fonctions pures) + stockage `localStorage` + jeu de démo |
| `src/pages/index.astro` | Accueil + JSON-LD `Restaurant` |
| `src/pages/espace-pro/` | Espace pro (noindex, hors sitemap, PIN `1234`) |
| `tests/` | Tests unitaires et end-to-end |

## Règles métier

- Le jour même, la réservation et la commande en ligne sont closes à **10h00** pour le midi et à **16h00** pour le soir (heure de Paris).
- Les dates futures sont ouvertes 24h/24. Le **dimanche** est bloqué automatiquement.
- Un service marqué « Complet » (réservations) ou « Commandes fermées » depuis l'espace pro est bloqué en ligne. Le client voit alors un message et un bouton d'appel vers le 04 58 28 03 05.
- **Salle (sur place)** : l'heure d'arrivée (11h30–13h30 le midi, 18h30–21h00 le soir) est seulement indicative, sans aucune limite par créneau. La seule limite est la capacité globale du service (40 couverts le midi, 50 le soir), à laquelle s'ajoutent le bouton « Marquer complet » et les cutoffs.
- **À emporter** : la capacité est contrôlée strictement par créneau de retrait de 15 min, avec au plus `maxPizzasPerSlot` (5) pizzas et `maxIndianDishesPerSlot` (6) plats indiens par créneau.
  - Le sélecteur d'heure se recalcule en direct selon le panier. Un créneau qui n'a plus la place est grisé avec la mention « Complet ».
  - Une grosse commande (plus de 5 pizzas) est répartie sur `ceil(n/5)` créneaux consécutifs qui se terminent à l'heure de retrait. Ces créneaux sont verrouillés pour les pizzas : aucune autre commande de pizzas ne peut s'y glisser.
  - Au-delà de `maxOnlinePizzasPerOrder` (10) pizzas, la commande en ligne est impossible : un message invite à appeler.
  - Depuis l'espace pro, on peut bloquer ou rouvrir un créneau précis. Les commandes prises par téléphone décomptent aussi la jauge du site.
- Toute réservation ou commande est enregistrée avec le statut **Confirmée**.

## Mode démo

Les données sont stockées dans le `localStorage` du navigateur. Le site public et l'espace pro partagent ces données : une réservation faite sur le site apparaît donc aussitôt dans l'espace pro. Le bouton « Réinitialiser la démo » recharge le jeu de données de démonstration.

Les photos viennent d'Unsplash et sont provisoires : leurs URL sont regroupées dans `images` de `siteData.mjs`.
