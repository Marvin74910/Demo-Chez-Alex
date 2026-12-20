// Tests end-to-end Playwright (mobile + desktop)
// Usage : npm run build && npm run test:e2e   (lance `astro preview` automatiquement)
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 4329;
const BASE = `http://localhost:${PORT}`;
const SHOTS = path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

// Lundi 21/12/2026 (heure de Paris, UTC+1)
const at = (hhmm, day = '2026-12-21') => new Date(`${day}T${hhmm}:00+01:00`);
const MON = '2026-12-21';
const TUE = '2026-12-22';
const SUN = '2026-12-27';

const PROFILES = [
  { name: 'desktop', options: { viewport: { width: 1366, height: 900 } } },
  { name: 'mobile', options: { ...devices['iPhone 13'] } },
];

let passed = 0;
const failures = [];
async function step(label, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${label}`);
  } catch (e) {
    failures.push(`${label}: ${e.message.split('\n')[0]}`);
    console.log(`  ✗ ${label}\n    ${e.message.split('\n').slice(0, 3).join('\n    ')}`);
  }
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

async function newPage(browser, profile, time) {
  const ctx = await browser.newContext({ ...profile.options, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  // Pas d'accès réseau externe dans l'environnement de test : on coupe les images/cartes distantes
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text()) && errors.push(m.text()));
  if (time) await page.clock.setFixedTime(time);
  page.on('dialog', (d) => d.accept());
  return { ctx, page, errors };
}

async function proLogin(page) {
  await page.goto(`${BASE}/espace-pro/`);
  await page.waitForSelector('[data-app]:not([hidden]), [data-login]:not([hidden])');
  if (await page.isVisible('[data-login]')) {
    await page.fill('#pin', '1234');
    await page.click('[data-login-form] button[type=submit]');
  }
  await page.waitForSelector('[data-app]:not([hidden])');
}

async function run(browser, profile) {
  console.log(`\n=== ${profile.name.toUpperCase()} ===`);
  const P = profile.name;

  // ---------------------------------------------------------------- Accueil
  await step(`[${P}] accueil : contenu, JSON-LD, pas d'erreur, pas de débordement`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    expect((await page.textContent('h1')).includes('CHEZ ALEX'), 'h1 manquant');
    expect(await page.isVisible('text=Saveurs Authentiques, Sourires Garantis'), 'slogan absent');
    expect(await page.locator('a[href="tel:+33458280305"]').count() >= 3, 'liens tel manquants');
    const ld = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
    expect(ld['@type'] === 'Restaurant', 'JSON-LD type');
    expect(['Pizza', 'Italian', 'Indian'].every((c) => ld.servesCuisine.includes(c)), 'servesCuisine');
    expect(ld.address.postalCode === '01200' && /Valserhône/.test(ld.address.addressLocality), 'adresse JSON-LD');
    expect(ld.openingHoursSpecification.length === 2, 'horaires JSON-LD');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `débordement horizontal ${overflow}px`);
    expect((await page.evaluate(() => window.scrollY)) === 0, 'la page ne doit pas défiler au chargement');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/${P}-hero.png` });
    // Toutes les sections visibles en pleine page
    await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-visible')));
    await page.screenshot({ path: `${SHOTS}/${P}-home-full.png`, fullPage: true });
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  await step(`[${P}] carte : switch Italien / Indien + badge Halal + options`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/#carte');
    expect(await page.isVisible('#panel-pizzas'), 'panneau pizzas visible');
    expect(await page.isVisible('#panel-pizzas >> text=Changement de garniture'), 'options pizzas');
    expect((await page.locator('#panel-pizzas .item').count()) === 20, '20 pizzas');
    await page.click('#tab-indian');
    expect(await page.isHidden('#panel-pizzas'), 'pizzas masquées');
    expect(await page.isVisible('#panel-indian >> text=Viandes 100 % Halal'), 'badge Halal');
    expect((await page.locator('#panel-indian .item').count()) === 7, '7 plats indiens');
    await page.locator('#carte').screenshot({ path: `${SHOTS}/${P}-carte-indien.png` });
    await page.click('#tab-pizzas');
    await page.locator('#carte').screenshot({ path: `${SHOTS}/${P}-carte-pizzas.png` });
    await ctx.close();
  });

  // ---------------------------------------------------------------- Cutoffs
  const svc = (page, form, s) => page.locator(`[data-form="${form}"] .svc[data-service="${s}"]`);
  for (const form of ['resa', 'order']) {
    const label = form === 'resa' ? 'réservation' : 'commande';
    await step(`[${P}] ${label} : 09h59 → midi & soir ouverts le jour même`, async () => {
      const { ctx, page } = await newPage(browser, profile, at('09:59'));
      await page.goto(BASE + '/');
      if (form === 'order') await page.click('[data-book-tab="order"]');
      await page.click(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'true', 'midi doit être ouvert');
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'true', 'soir doit être ouvert');
      await ctx.close();
    });
    await step(`[${P}] ${label} : 10h00 → midi bloqué (message + appel), soir ouvert`, async () => {
      const { ctx, page } = await newPage(browser, profile, at('10:00'));
      await page.goto(BASE + '/');
      if (form === 'order') await page.click('[data-book-tab="order"]');
      await page.click(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'false', 'midi doit être bloqué');
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'true', 'soir doit être ouvert');
      await svc(page, form, 'midi').click();
      const alert = page.locator(`[data-form="${form}"] [data-blocked-msg]`);
      expect(await alert.isVisible(), 'message de blocage');
      expect((await alert.textContent()).includes('10h00'), 'mention 10h00');
      expect((await alert.locator('a[href="tel:+33458280305"]').count()) === 1, "bouton d'appel");
      expect(await page.locator(`[data-form="${form}"] [data-submit]`).isDisabled(), 'bouton de validation désactivé');
      if (form === 'resa') await page.locator('#reserver').screenshot({ path: `${SHOTS}/${P}-cutoff-midi.png` });
      await ctx.close();
    });
    await step(`[${P}] ${label} : 16h00 → soir bloqué aussi, lendemain ouvert`, async () => {
      const { ctx, page } = await newPage(browser, profile, at('16:00'));
      await page.goto(BASE + '/');
      if (form === 'order') await page.click('[data-book-tab="order"]');
      const chip = page.locator(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await chip.getAttribute('data-state')) === 'blocked', 'jour même bloqué');
      await chip.click();
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'false', 'soir bloqué');
      await svc(page, form, 'soir').click();
      expect((await page.locator(`[data-form="${form}"] [data-blocked-msg]`).textContent()).includes('16h00'), 'mention 16h00');
      await page.click(`[data-form="${form}"] .date[data-date="${TUE}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'true', 'lendemain midi ouvert');
      await ctx.close();
    });
  }
  await step(`[${P}] dimanche bloqué dans le calendrier + dates futures ouvertes à 23h`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('23:30'));
    await page.goto(BASE + '/');
    for (const form of ['resa', 'order']) {
      const sun = page.locator(`[data-form="${form}"] .date[data-date="${SUN}"]`);
      expect(await sun.isDisabled(), `dimanche désactivé (${form})`);
      expect((await sun.textContent()).includes('Fermé'), 'libellé Fermé');
      expect((await page.locator(`[data-form="${form}"] .date[data-date="${TUE}"]`).getAttribute('data-state')) === 'open', 'mardi ouvert à 23h30');
    }
    await ctx.close();
  });

  // ---------------------------------------------------------------- Réservation
  await step(`[${P}] réservation complète → Confirmée, visible dans l'espace pro`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('11:00'));
    await page.goto(BASE + '/');
    const f = page.locator('[data-form="resa"]');
    await f.locator(`.date[data-date="${TUE}"]`).click();
    await f.locator('.svc[data-service="soir"]').click();
    await f.locator('#resa-covers').selectOption('4');
    await f.locator('#resa-time').selectOption('19:30');
    await f.locator('#resa-name').fill('Test Playwright');
    await f.locator('#resa-phone').fill('06 01 02 03 04');
    await f.locator('#resa-note').fill('Allergie arachides, chaise bébé');
    await f.locator('[data-submit]').click();
    const ok = page.locator('[data-confirmation="resa"]');
    await ok.waitFor();
    expect((await ok.textContent()).includes('Confirmée'), 'statut Confirmée');
    expect((await ok.textContent()).includes("uniquement en cas d'imprévu"), 'message rassurant');
    await page.locator('#reserver').screenshot({ path: `${SHOTS}/${P}-resa-ok.png` });
    await proLogin(page);
    const card = page.locator('[data-card="resa"]', { hasText: 'Test Playwright' });
    expect((await card.count()) === 1, 'réservation visible côté pro');
    expect((await card.locator('[aria-pressed="true"]').textContent()) === 'Confirmée', 'statut Confirmée côté pro');
    expect(await card.locator('.note.allergy').isVisible(), 'allergie mise en évidence');
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  await step(`[${P}] validation : nom / téléphone obligatoires`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    const f = page.locator('[data-form="resa"]');
    await f.locator('[data-submit]').click();
    expect(await f.locator('[data-error]').isVisible(), 'erreur affichée');
    await f.locator('#resa-name').fill('Jean');
    await f.locator('#resa-phone').fill('123');
    await f.locator('[data-submit]').click();
    expect((await f.locator('[data-error]').textContent()).includes('téléphone'), 'erreur téléphone');
    await ctx.close();
  });

  // ---------------------------------------------------------------- Commande
  await step(`[${P}] commande à emporter : quantités, œuf, total, créneau → Confirmée`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    await page.click('[data-book-tab="order"]');
    const f = page.locator('[data-form="order"]');
    const reine = f.locator('[data-item="p-reine"]');
    await reine.locator('[data-inc]').click();
    await reine.locator('[data-inc]').click();
    await reine.locator('[data-egg]').check();
    await f.locator('[data-item="p-marguerite"] [data-inc]').click();
    await f.locator('[data-item="p-marguerite"] [data-inc]').click();
    await f.locator('[data-item="p-marguerite"] [data-dec]').click();
    if (P === 'mobile') {
      expect(await page.isVisible('[data-cartbar]'), 'barre panier mobile');
      await page.screenshot({ path: `${SHOTS}/${P}-order-cartbar.png` });
    }
    await f.locator('[data-pick-tab="indian"]').click();
    await f.locator('[data-item="i-butter-chicken"] [data-inc]').click();
    // 2 × (11,50 + 1) + 8,50 + 16 = 49,50
    expect((await f.locator('[data-total]').textContent()).replace(/\s/g, ' ') === '49,50 €', 'total = 49,50 € : ' + (await f.locator('[data-total]').textContent()));
    await f.locator(`.date[data-date="${MON}"]`).click();
    await f.locator('.svc[data-service="midi"]').click();
    const slots = await f.locator('[data-slots] option').allTextContents();
    expect(slots[0] === '11h30' && slots.at(-1) === '13h45', 'créneaux midi 11h30–13h45 : ' + slots.join(','));
    await f.locator('.svc[data-service="soir"]').click();
    const slotsSoir = await f.locator('[data-slots] option').allTextContents();
    expect(slotsSoir[0] === '18h15' && slotsSoir.at(-1) === '21h30', 'créneaux soir 18h15–21h30');
    await f.locator('[data-slots]').selectOption('19:00');
    await f.locator('#order-name').fill('Client Emporter');
    await f.locator('#order-phone').fill('+33 6 11 22 33 44');
    await page.locator('#bpanel-order').screenshot({ path: `${SHOTS}/${P}-order-form.png` });
    await f.locator('[data-submit]').click();
    const ok = page.locator('[data-confirmation="order"]');
    await ok.waitFor();
    expect((await ok.textContent()).includes('49,50'), 'total dans la confirmation');
    await proLogin(page);
    await page.click('[data-ptab="orders"]');
    const card = page.locator('[data-card="order"]', { hasText: 'Client Emporter' });
    expect((await card.count()) === 1, 'commande visible côté pro');
    expect((await card.textContent()).includes('49,50'), 'montant côté pro');
    expect((await card.textContent()).includes('+ œuf'), 'supplément œuf côté pro');
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- Espace pro
  await step(`[${P}] espace pro : mauvais PIN refusé`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await page.goto(`${BASE}/espace-pro/`);
    expect((await page.getAttribute('meta[name="robots"]', 'content')) === 'noindex, nofollow', 'noindex');
    await page.fill('#pin', '0000');
    await page.click('[data-login-form] button[type=submit]');
    expect(await page.isVisible('[data-login-error]'), 'erreur PIN');
    expect(await page.isHidden('[data-app]'), 'app masquée');
    await page.screenshot({ path: `${SHOTS}/${P}-pro-login.png` });
    await ctx.close();
  });

  await step(`[${P}] CRITIQUE : login PIN 1234 puis page.reload() → cartes toujours affichées`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('11:00'));
    await proLogin(page);
    const resaBefore = await page.locator('[data-card="resa"]').count();
    const orderBefore = await page.locator('[data-card="order"]').count();
    expect(resaBefore > 0, 'cartes réservations avant reload');
    expect(orderBefore > 0, 'cartes commandes avant reload');
    await page.reload();
    await page.waitForLoadState('load');
    expect(await page.isVisible('[data-app]'), 'app visible après reload');
    expect(await page.isHidden('[data-login]'), 'pas de retour à la connexion');
    await page.locator('[data-card="resa"]').first().waitFor({ state: 'visible', timeout: 5000 });
    const resaAfter = await page.locator('[data-card="resa"]').count();
    expect(resaAfter === resaBefore, `réservations après reload ${resaAfter}/${resaBefore}`);
    await page.screenshot({ path: `${SHOTS}/${P}-pro-resa-after-reload.png`, fullPage: P === 'desktop' });
    await page.click('[data-ptab="orders"]');
    await page.locator('[data-card="order"]').first().waitFor({ state: 'visible', timeout: 5000 });
    const orderAfter = await page.locator('[data-card="order"]').count();
    expect(orderAfter === orderBefore, `commandes après reload ${orderAfter}/${orderBefore}`);
    await page.screenshot({ path: `${SHOTS}/${P}-pro-orders-after-reload.png`, fullPage: P === 'desktop' });
    // Second reload, onglet commandes
    await page.reload();
    await page.locator('[data-card="resa"]').first().waitFor({ state: 'visible', timeout: 5000 });
    expect((await page.locator('[data-card="order"]').count()) === orderBefore, 'commandes après 2e reload');
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  await step(`[${P}] espace pro : groupes, filtres, statuts, complet → bloque le site public`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await proLogin(page);
    for (const g of ['today', 'tomorrow', 'future']) expect(await page.locator(`[data-pview="resa"] [data-group="${g}"]`).isVisible(), `groupe ${g}`);
    // Filtre Soir
    await page.click('[data-filter="soir"]');
    expect((await page.locator('[data-pview="resa"] .svc-block.midi').count()) === 0, 'filtre soir');
    await page.click('[data-filter="all"]');
    // Statut Arrivée
    const card = page.locator('[data-card="resa"]', { hasText: 'Karim Benali' });
    await card.locator('[data-set-status="annulee"]').click();
    expect((await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).getAttribute('data-status')) === 'annulee', 'statut annulée');
    await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).locator('[data-set-status="arrivee"]').click();
    expect((await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).getAttribute('data-status')) === 'arrivee', 'statut arrivée');
    // Ajout manuel
    await page.click('[data-add-resa-toggle]');
    await page.fill('[data-add-form] [name=date]', TUE);
    await page.selectOption('[data-add-form] [name=service]', 'midi');
    await page.fill('[data-add-form] [name=covers]', '3');
    await page.fill('[data-add-form] [name=name]', 'Appel Téléphone');
    await page.fill('[data-add-form] [name=phone]', '0612121212');
    await page.fill('[data-add-form] [name=note]', 'Sans gluten');
    await page.click('[data-add-form] button[type=submit]');
    const tel = page.locator('[data-card="resa"]', { hasText: 'Appel Téléphone' });
    expect((await tel.count()) === 1, 'réservation téléphonique ajoutée');
    expect((await tel.textContent()).includes('Tél.'), 'source téléphone');
    expect((await tel.locator('a.call').getAttribute('href')) === 'tel:+33612121212', "lien d'appel");
    // Marquer complet demain soir
    await page.click(`[data-toggle-full="${TUE}|soir"]`);
    expect((await page.textContent(`[data-toggle-full="${TUE}|soir"]`)).includes('Rouvrir'), 'bouton Rouvrir');
    // Commandes : statut + fermeture
    await page.click('[data-ptab="orders"]');
    const oc = page.locator('[data-card="order"]').first();
    const oid = await oc.getAttribute('data-id');
    for (const s of ['preparation', 'prete', 'recuperee']) {
      await page.locator(`[data-card="order"][data-id="${oid}"] [data-set-status="${s}"]`).click();
      expect((await page.locator(`[data-card="order"][data-id="${oid}"]`).getAttribute('data-status')) === s, `statut ${s}`);
    }
    await page.click(`[data-toggle-orders="${MON}|soir"]`);
    expect((await page.textContent(`[data-toggle-orders="${MON}|soir"]`)).includes('Rouvrir'), 'commandes fermées');
    await page.screenshot({ path: `${SHOTS}/${P}-pro-orders.png` });
    // Effet côté public
    await page.goto(BASE + '/');
    await page.click(`[data-form="resa"] .date[data-date="${TUE}"]`);
    expect((await page.getAttribute('[data-form="resa"] .svc[data-service="soir"]', 'data-ok')) === 'false', 'soir complet côté public');
    await page.click('[data-form="resa"] .svc[data-service="soir"]');
    expect((await page.textContent('[data-form="resa"] [data-blocked-msg]')).includes('complet'), 'message complet');
    await page.click('[data-book-tab="order"]');
    await page.click(`[data-form="order"] .date[data-date="${MON}"]`);
    expect((await page.getAttribute('[data-form="order"] .svc[data-service="soir"]', 'data-ok')) === 'false', 'commandes soir fermées côté public');
    // Rouvrir
    await proLogin(page);
    await page.click(`[data-toggle-full="${TUE}|soir"]`);
    await page.goto(BASE + '/');
    await page.click(`[data-form="resa"] .date[data-date="${TUE}"]`);
    expect((await page.getAttribute('[data-form="resa"] .svc[data-service="soir"]', 'data-ok')) === 'true', 'soir rouvert');
    // Réinitialiser la démo
    await proLogin(page);
    await page.click('[data-reset]');
    expect((await page.locator('[data-card="resa"]', { hasText: 'Appel Téléphone' }).count()) === 0, 'démo réinitialisée');
    expect((await page.locator('[data-card="resa"]').count()) > 0, 'données de démo rechargées');
    await ctx.close();
  });

  await step(`[${P}] espace pro un dimanche : aujourd'hui fermé, cartes de demain visibles`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('12:00', '2026-12-20'));
    await proLogin(page);
    expect((await page.locator('[data-pview="resa"] [data-group="today"] .closed-day').count()) === 1, 'dimanche fermé');
    expect((await page.locator('[data-pview="resa"] [data-group="tomorrow"] [data-card="resa"]').count()) > 0, 'cartes demain');
    await page.reload();
    expect((await page.locator('[data-pview="resa"] [data-group="tomorrow"] [data-card="resa"]').count()) > 0, 'cartes demain après reload');
    await ctx.close();
  });
}

(async () => {
  const server = spawn('npx', ['astro', 'preview', '--port', String(PORT)], { stdio: 'ignore', detached: true });
  const cleanup = () => {
    try {
      process.kill(-server.pid);
    } catch {}
  };
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(BASE + '/')).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    const browser = await chromium.launch();
    for (const profile of PROFILES) await run(browser, profile);
    await browser.close();
  } finally {
    cleanup();
  }
  console.log(`\n${passed} étapes réussies, ${failures.length} échec(s)`);
  if (failures.length) {
    failures.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
})();
