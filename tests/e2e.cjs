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
    expect((await page.evaluate(() => window.scrollY)) === 0, 'la page ne doit pas défiler au chargement');
    expect((await page.textContent('h1')).includes('CHEZ ALEX'), 'h1 manquant');
    expect(await page.isVisible('text=Saveurs Authentiques, Sourires Garantis'), 'slogan absent');
    expect(await page.locator('a[href="tel:+33458280305"]').count() >= 3, 'liens tel manquants');
    const graph = JSON.parse(await page.textContent('script[type="application/ld+json"]'))['@graph'];
    const ld = graph.find((x) => x['@type'] === 'Restaurant');
    expect(!!ld, 'JSON-LD Restaurant');
    expect(['Pizza', 'Italian', 'Indian'].every((c) => ld.servesCuisine.includes(c)), 'servesCuisine');
    expect(ld.address.postalCode === '01200' && /Valserhône/.test(ld.address.addressLocality), 'adresse JSON-LD');
    expect(ld.openingHoursSpecification.length === 2, 'horaires JSON-LD');
    const areas = ld.areaServed.map((a) => a.name);
    for (const a of ['Châtillon-en-Michaille', 'Valserhône', 'Bellegarde-sur-Valserine', 'Lancrans', 'Éloise', 'Ain (01)'])
      expect(areas.includes(a), 'areaServed ' + a);
    expect(!areas.includes('Annecy') && !areas.includes('Genève'), 'Annecy / Genève absents de areaServed');
    // SEO local : title, description, h1
    const title = await page.title();
    expect(/Pizzeria & Restaurant Indien à Valserhône/.test(title) && /Châtillon-en-Michaille/.test(title) && /Bellegarde-sur-Valserine/.test(title), 'title : ' + title);
    const desc = await page.getAttribute('meta[name="description"]', 'content');
    expect(/Halal/.test(desc) && /Valserhône/.test(desc) && /emporter/.test(desc) && desc.length <= 170, 'description : ' + desc);
    const h1 = await page.textContent('h1');
    expect(/Pizzeria & Restaurant Indien à Valserhône/.test(h1) && /Bellegarde-sur-Valserine/.test(h1), 'h1 : ' + h1);
    expect((await page.locator('h1').count()) === 1, 'un seul h1');
    const body = await page.textContent('body');
    for (const w of ['Lancrans', 'Éloise', 'Ain (01)', 'Annecy', 'secteur Bellegarde-sur-Valserine']) expect(body.includes(w), 'mention locale ' + w);
    // FAQ : accordéon + JSON-LD FAQPage valide et identique au texte visible
    const faqLd = graph.find((x) => x['@type'] === 'FAQPage');
    expect(faqLd && faqLd.mainEntity.length === 5, 'FAQPage : 5 questions');
    for (const q of faqLd.mainEntity) {
      expect(q['@type'] === 'Question' && q.name && q.acceptedAnswer?.['@type'] === 'Answer' && q.acceptedAnswer.text, 'Question valide');
    }
    const visibleQ = await page.locator('[data-faq] summary').allTextContents();
    expect(JSON.stringify(visibleQ.map((x) => x.trim())) === JSON.stringify(faqLd.mainEntity.map((q) => q.name)), 'questions visibles = JSON-LD');
    expect(/11h00.*18h00/.test(faqLd.mainEntity[1].acceptedAnswer.text), 'FAQ à emporter 11h/18h');
    expect(/10h00.*16h00/.test(faqLd.mainEntity[2].acceptedAnswer.text), 'FAQ réservation 10h/16h');
    const first = page.locator('[data-faq]').first();
    expect(!(await first.locator('p').isVisible()), 'réponse repliée');
    await first.locator('summary').click();
    expect(await first.locator('p').isVisible(), 'réponse dépliée');
    expect((await first.locator('p').textContent()).includes('Halal'), 'réponse Halal');
    expect(await page.evaluate(() => document.querySelector('#faq').nextElementSibling === null && document.querySelector('#faq').parentElement.nextElementSibling.tagName === 'FOOTER'), 'FAQ juste avant le pied de page');
    await page.locator('#faq').screenshot({ path: `${SHOTS}/${P}-faq.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `débordement horizontal ${overflow}px`);
    await page.evaluate(() => window.scrollTo(0, 0));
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
  // Heures limites distinctes : salle 10h00 / 16h00, à emporter 11h00 / 18h00
  const CUT = { resa: { midi: '10:00', soir: '16:00' }, order: { midi: '11:00', soir: '18:00' } };
  const minus1 = (t) => {
    const [h, m] = t.split(':').map(Number);
    const x = h * 60 + m - 1;
    return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  };
  const openForm = async (page, form) => {
    await page.goto(BASE + '/');
    if (form === 'order') await page.click('[data-book-tab="order"]');
  };
  for (const form of ['resa', 'order']) {
    const label = form === 'resa' ? 'réservation salle' : 'à emporter';
    const c = CUT[form];
    await step(`[${P}] ${label} : ${minus1(c.midi)} → midi & soir ouverts le jour même`, async () => {
      const { ctx, page } = await newPage(browser, profile, at(minus1(c.midi)));
      await openForm(page, form);
      await page.click(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'true', 'midi doit être ouvert');
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'true', 'soir doit être ouvert');
      expect((await page.textContent(`[data-cutoff-info="${form}"]`)).includes(c.midi.replace(':', 'h')), 'heure limite affichée dans l\'onglet');
      await ctx.close();
    });
    await step(`[${P}] ${label} : ${c.midi} → midi bloqué (message + appel), soir ouvert`, async () => {
      const { ctx, page } = await newPage(browser, profile, at(c.midi));
      await openForm(page, form);
      await page.click(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'false', 'midi doit être bloqué');
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'true', 'soir doit être ouvert');
      await svc(page, form, 'midi').click();
      const alert = page.locator(`[data-form="${form}"] [data-blocked-msg]`);
      expect(await alert.isVisible(), 'message de blocage');
      expect((await alert.textContent()).includes(c.midi.replace(':', 'h')), `mention ${c.midi}`);
      expect((await alert.locator('a[href="tel:+33458280305"]').count()) === 1, "bouton d'appel");
      expect(await page.locator(`[data-form="${form}"] [data-submit]`).isDisabled(), 'bouton de validation désactivé');
      if (form === 'resa') await page.locator('#reserver').screenshot({ path: `${SHOTS}/${P}-cutoff-midi.png` });
      await ctx.close();
    });
    await step(`[${P}] ${label} : ${minus1(c.soir)} soir ouvert, ${c.soir} soir bloqué, lendemain ouvert`, async () => {
      let { ctx, page } = await newPage(browser, profile, at(minus1(c.soir)));
      await openForm(page, form);
      await page.click(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'true', 'soir ouvert juste avant');
      await ctx.close();
      ({ ctx, page } = await newPage(browser, profile, at(c.soir)));
      await openForm(page, form);
      const chip = page.locator(`[data-form="${form}"] .date[data-date="${MON}"]`);
      expect((await chip.getAttribute('data-state')) === 'blocked', 'jour même bloqué');
      await chip.click();
      expect((await svc(page, form, 'soir').getAttribute('data-ok')) === 'false', 'soir bloqué');
      await svc(page, form, 'soir').click();
      expect((await page.locator(`[data-form="${form}"] [data-blocked-msg]`).textContent()).includes(c.soir.replace(':', 'h')), `mention ${c.soir}`);
      await page.click(`[data-form="${form}"] .date[data-date="${TUE}"]`);
      expect((await svc(page, form, 'midi').getAttribute('data-ok')) === 'true', 'lendemain midi ouvert');
      await ctx.close();
    });
  }
  for (const [time, service, cutResa, cutOrder] of [['10:30', 'midi', '10h00', '11h00'], ['17:30', 'soir', '16h00', '18h00']]) {
    await step(`[${P}] ${time} : salle ${service} bloquée (${cutResa}) mais à emporter ${service} ouvert (jusqu'à ${cutOrder})`, async () => {
      const { ctx, page } = await newPage(browser, profile, at(time));
      await page.goto(BASE + '/');
      await page.click(`[data-form="resa"] .date[data-date="${MON}"]`);
      expect((await svc(page, 'resa', service).getAttribute('data-ok')) === 'false', 'salle bloquée');
      expect((await svc(page, 'resa', service).textContent()).includes(cutResa), 'libellé ' + cutResa);
      await page.click('[data-book-tab="order"]');
      await page.click(`[data-form="order"] .date[data-date="${MON}"]`);
      expect((await svc(page, 'order', service).getAttribute('data-ok')) === 'true', 'à emporter ouvert');
      await svc(page, 'order', service).click();
      await page.locator(`[data-form="order"] [data-item="p-marguerite"] [data-inc]`).click();
      expect((await page.locator('[data-form="order"] [data-slots] option:not([disabled])').count()) > 0, 'créneaux de retrait proposés');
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
    expect((await f.locator('[data-error]').textContent()).includes('heure'), 'heure d\'arrivée obligatoire');
    await f.locator('#resa-time').selectOption('12:00');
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
    // 19h00 contient déjà 4 pizzas (démo) : 4 + 3 > 5 → grisé « Complet »
    expect((await f.locator('[data-slots] option[value="19:00"]').isDisabled()), '19h00 complet pour 3 pizzas');
    expect((await f.locator('[data-slots] option[value="19:00"]').textContent()).includes('Complet'), 'mention Complet');
    await f.locator('[data-slots]').selectOption('19:15');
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
    await page.click('[data-mode="resa"] [data-filter-svc="soir"]');
    expect((await page.locator('[data-pview="resa"] .svc-block.midi').count()) === 0, 'filtre soir');
    expect((await page.locator('[data-pview="orders"] .svc-block.midi').count()) > 0, 'filtre Salle sans effet sur À emporter');
    await page.click('[data-mode="resa"] [data-filter-svc="all"]');
    await page.click('[data-mode="resa"] [data-filter-day="tomorrow"]');
    expect((await page.locator('[data-pview="resa"] [data-group]').count()) === 1, 'filtre Demain');
    await page.click('[data-mode="resa"] [data-filter-day="all"]');
    // Statut Arrivée
    const card = page.locator('[data-card="resa"]', { hasText: 'Karim Benali' });
    await card.locator('[data-set-status="annulee"]').click();
    expect((await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).getAttribute('data-status')) === 'annulee', 'statut annulée');
    await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).locator('[data-set-status="arrivee"]').click();
    expect((await page.locator('[data-card="resa"]', { hasText: 'Karim Benali' }).getAttribute('data-status')) === 'arrivee', 'statut arrivée');
    // Ajout manuel
    await page.click('[data-mode="resa"] [data-add-toggle]');
    const af = '[data-add-form="resa"]';
    await page.fill(`${af} [name=date]`, TUE);
    await page.selectOption(`${af} [name=service]`, 'midi');
    await page.fill(`${af} [name=covers]`, '3');
    await page.selectOption(`${af} [name=time]`, '11:30');
    await page.fill(`${af} [name=name]`, 'Appel Téléphone');
    await page.fill(`${af} [name=phone]`, '0612121212');
    await page.fill(`${af} [name=note]`, 'Sans gluten');
    await page.click(`${af} button[type=submit]`);
    const tel = page.locator('[data-card="resa"]', { hasText: 'Appel Téléphone' });
    expect((await tel.count()) === 1, 'réservation téléphonique ajoutée');
    expect((await tel.textContent()).includes('Tél.'), 'source téléphone');
    expect((await tel.locator('a.call').getAttribute('href')) === 'tel:+33612121212', "lien d'appel");
    // Tri chronologique par heure d'arrivée : 11h30 passe avant 12h30
    const times = await page.locator(`[data-block="resa-${TUE}-midi"] [data-card="resa"]`).evaluateAll((els) => els.map((e) => e.dataset.time));
    expect(JSON.stringify(times) === JSON.stringify([...times].sort()), 'tri par heure : ' + times.join(','));
    expect(times[0] === '11:30', 'heure d\'arrivée affichée en premier');
    expect((await tel.locator('.arrival').textContent()) === '11h30', 'heure d\'arrivée sur la carte');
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


  // ------------------------------------------------ Séparation Salle / À emporter
  await step(`[${P}] espace pro : Salle et À emporter totalement séparés`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await proLogin(page);
    const salle = page.locator('[data-ptab="resa"]');
    const emp = page.locator('[data-ptab="orders"]');
    expect(/\d+ tables? · \d+ couverts?/.test(await salle.textContent()), 'badge Salle : ' + (await salle.textContent()));
    expect(/\d+ commandes? · \d+ portions?/.test(await emp.textContent()), 'badge À emporter : ' + (await emp.textContent()));
    expect((await salle.textContent()).includes('5 tables · 21 couverts'), 'compteur du jour Salle : ' + (await salle.textContent()));
    expect((await emp.textContent()).includes('4 commandes'), 'compteur du jour À emporter');
    // Onglet Salle : uniquement des réservations, bouton réservation
    expect(await page.isVisible('[data-mode="resa"]') && (await page.isHidden('[data-mode="orders"]')), 'Salle seule visible');
    expect((await page.locator('[data-mode="resa"] [data-card="order"]').count()) === 0, 'aucune commande côté Salle');
    expect((await page.locator('[data-mode="resa"] .slots').count()) === 0, 'pas de jauge créneaux côté Salle');
    expect(await page.isVisible('text=+ Ajouter une réservation téléphonique'), 'bouton réservation visible');
    expect(await page.isHidden('text=+ Ajouter une commande téléphonique'), 'bouton commande masqué');
    await page.screenshot({ path: `${SHOTS}/${P}-pro-salle.png` });
    // Onglet À emporter
    await emp.click();
    expect(await page.isHidden('[data-mode="resa"]'), 'Salle masquée');
    expect((await page.locator('[data-mode="orders"] [data-card="resa"]').count()) === 0, 'aucune réservation côté À emporter');
    expect((await page.locator('[data-mode="orders"] .gauge').count()) === 0, 'pas de jauge couverts côté À emporter');
    expect((await page.locator('[data-mode="orders"] .slots').count()) > 0, 'jauge par créneau');
    expect(await page.isVisible('text=+ Ajouter une commande téléphonique'), 'bouton commande visible');
    expect(await page.isHidden('text=+ Ajouter une réservation téléphonique'), 'bouton réservation masqué');
    await page.screenshot({ path: `${SHOTS}/${P}-pro-emporter.png` });
    await ctx.close();
  });

  // ------------------------------------------------ Capacité par créneau (à emporter)
  const THU = '2026-12-24';
  const orderTab = async (page) => {
    await page.click('[data-book-tab="order"]');
    return page.locator('[data-form="order"]');
  };
  const addQty = async (f, id, n) => {
    for (let i = 0; i < n; i++) await f.locator(`[data-item="${id}"] [data-inc]`).click();
  };
  const pickService = async (f, date, service) => {
    await f.locator(`.date[data-date="${date}"]`).click();
    await f.locator(`.svc[data-service="${service}"]`).click();
  };

  await step(`[${P}] 8 pizzas → 2 créneaux consécutifs bloqués, plus aucune pizza possible dessus`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    let f = await orderTab(page);
    await addQty(f, 'p-reine', 8);
    await pickService(f, THU, 'soir');
    expect((await f.locator('[data-slot-hint]').textContent()).includes('2 créneaux'), 'mention 2 créneaux');
    expect(await f.locator('[data-slots] option[value="18:15"]').isDisabled(), '18h15 impossible (pas de créneau avant)');
    expect(!(await f.locator('[data-slots] option[value="18:30"]').isDisabled()), '18h30 = premier retrait possible');
    await pickService(f, THU, 'midi');
    expect(await f.locator('[data-slots] option[value="11:30"]').isDisabled(), '11h30 impossible pour > 5 pizzas');
    expect(!(await f.locator('[data-slots] option[value="11:45"]').isDisabled()), '11h45 = premier retrait possible');
    await pickService(f, THU, 'soir');
    await f.locator('[data-slots]').selectOption('19:30');
    await f.locator('#order-name').fill('Grosse Commande');
    await f.locator('#order-phone').fill('0611111111');
    await f.locator('[data-submit]').click();
    await page.locator('[data-confirmation="order"]').waitFor();
    expect((await page.textContent('[data-confirmation="order"] [data-ready]')) === 'Vos 8 pizzas seront prêtes ensemble à 19h30.', 'message prêtes ensemble');
    // Nouvelle commande d'une seule pizza
    await page.click('[data-confirmation="order"] [data-again]');
    await addQty(f, 'p-marguerite', 1);
    await pickService(f, THU, 'soir');
    for (const t of ['19:15', '19:30']) {
      const opt = f.locator(`[data-slots] option[value="${t}"]`);
      expect(await opt.isDisabled(), `${t} doit être bloqué`);
      expect((await opt.textContent()).includes('Complet'), `${t} affiché Complet`);
    }
    for (const t of ['19:00', '19:45']) expect(!(await f.locator(`[data-slots] option[value="${t}"]`).isDisabled()), `${t} reste libre`);
    // Un plat indien seul reste possible à 19h30 (cuisine indépendante du four)
    await f.locator('[data-item="p-marguerite"] [data-dec]').click();
    await f.locator('[data-pick-tab="indian"]').click();
    await addQty(f, 'i-poulet-curry', 1);
    expect(!(await f.locator('[data-slots] option[value="19:30"]').isDisabled()), 'plat indien possible à 19h30');
    await page.locator('#bpanel-order').screenshot({ path: `${SHOTS}/${P}-slots-full.png` });
    // Côté pro : 2 créneaux pleins + répartition visible
    await proLogin(page);
    await page.click('[data-ptab="orders"]');
    const block = page.locator(`[data-block="orders-${THU}-soir"]`);
    expect((await block.locator('[data-slot="19:15"]').getAttribute('data-full-p')) === 'true', '19h15 plein côté pro');
    expect((await block.locator('[data-slot="19:30"]').getAttribute('data-full-p')) === 'true', '19h30 plein côté pro');
    expect((await block.locator('[data-slot="19:15"]').getAttribute('data-p')) === '5', '19h15 : 5/5');
    expect((await block.locator('[data-slot="19:30"]').getAttribute('data-p')) === '3', '19h30 : 3/5 (verrouillé)');
    expect((await block.locator('[data-slot="19:45"]').getAttribute('data-full-p')) === 'false', '19h45 libre');
    const gc = block.locator('[data-card="order"]', { hasText: 'Grosse Commande' });
    expect((await gc.locator('[data-pickup]').textContent()).replace(/\s+/g, ' ').trim() === 'Retrait : 19h30', 'Retrait : 19h30');
    expect((await gc.locator('[data-prep]').textContent()).includes('Préparation sur 19h15 + 19h30'), 'Préparation sur 19h15 + 19h30');
    await block.screenshot({ path: `${SHOTS}/${P}-pro-slots.png` });
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  await step(`[${P}] plus de 10 pizzas → message + appel, validation impossible`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    const f = await orderTab(page);
    await addQty(f, 'p-reine', 11);
    await pickService(f, THU, 'soir');
    const msg = f.locator('[data-slot-msg] [data-blocked-msg]');
    expect(await msg.isVisible(), 'message grosse commande');
    expect((await msg.textContent()).includes('10 pizzas'), 'mention 10 pizzas');
    expect((await msg.locator('a[href="tel:+33458280305"]').count()) === 1, "bouton d'appel");
    expect(await f.locator('[data-submit]').isDisabled(), 'validation désactivée');
    await f.locator('[data-item="p-reine"] [data-dec]').click();
    expect(await f.locator('[data-slot-msg] [data-blocked-msg]').count() === 0, '10 pizzas acceptées');
    expect(!(await f.locator('[data-submit]').isDisabled()), 'validation réactivée');
    await ctx.close();
  });

  await step(`[${P}] espace pro : blocage d'un créneau + commande téléphonique, conservés après reload`, async () => {
    const { ctx, page, errors } = await newPage(browser, profile, at('09:00'));
    await proLogin(page);
    await page.click('[data-ptab="orders"]');
    // Commande téléphonique de 8 pizzas jeudi soir pour 20h30
    await page.click('[data-mode="orders"] [data-add-toggle]');
    const af = '[data-add-form="orders"]';
    await page.fill(`${af} [name=date]`, THU);
    await page.selectOption(`${af} [name=service]`, 'soir');
    await page.fill(`${af} [data-phone-item="p-calzone"] [data-phone-qty]`, '8');
    await page.selectOption(`${af} [name=slot]`, '20:30');
    await page.fill(`${af} [name=name]`, 'Mairie (tél.)');
    await page.fill(`${af} [name=phone]`, '04 50 00 00 00');
    expect((await page.textContent(`${af} [data-phone-sum]`)).includes('2 créneaux'), 'répartition annoncée');
    await page.click(`${af} button[type=submit]`);
    const block = () => page.locator(`[data-block="orders-${THU}-soir"]`);
    expect((await block().locator('[data-card="order"]', { hasText: 'Mairie' }).count()) === 1, 'commande téléphonique ajoutée');
    expect((await block().locator('[data-slot="20:15"]').getAttribute('data-full-p')) === 'true', '20h15 décompté');
    expect((await block().locator('[data-slot="20:15"]').getAttribute('data-p')) === '5', '20h15 : 5/5');
    expect((await block().locator('[data-slot="20:30"]').getAttribute('data-p')) === '3', '20h30 : 3/5');
    // Blocage manuel du créneau de 21h00
    await block().locator('[data-toggle-slot$="|21:00"]').click();
    expect((await block().locator('[data-slot="21:00"]').getAttribute('data-blocked')) === 'true', '21h00 bloqué');
    await page.reload();
    await page.waitForSelector('[data-app]:not([hidden])');
    await page.click('[data-ptab="orders"]');
    expect((await block().locator('[data-slot="21:00"]').getAttribute('data-blocked')) === 'true', '21h00 toujours bloqué après reload');
    expect((await block().locator('[data-slot="20:30"]').getAttribute('data-p')) === '3', 'charge 20h30 conservée après reload');
    expect((await block().locator('[data-slot="20:15"]').getAttribute('data-full-p')) === 'true', '20h15 conservé après reload');
    expect((await block().locator('[data-card="order"]', { hasText: 'Mairie' }).count()) === 1, 'commande conservée après reload');
    // Effet immédiat sur le site public
    await page.goto(BASE + '/');
    const f = await orderTab(page);
    await addQty(f, 'p-marguerite', 1);
    await pickService(f, THU, 'soir');
    for (const t of ['20:15', '20:30']) expect(await f.locator(`[data-slots] option[value="${t}"]`).isDisabled(), `${t} complet côté site`);
    const o21 = f.locator('[data-slots] option[value="21:00"]');
    expect(await o21.isDisabled(), '21h00 bloqué côté site');
    expect((await o21.textContent()).includes('Indisponible'), 'mention Indisponible');
    // Rouvrir
    await proLogin(page);
    await page.click('[data-ptab="orders"]');
    await block().locator('[data-toggle-slot$="|21:00"]').click();
    await page.reload();
    await page.click('[data-ptab="orders"]');
    expect((await block().locator('[data-slot="21:00"]').getAttribute('data-blocked')) === 'false', '21h00 rouvert');
    expect(errors.length === 0, 'erreurs JS : ' + errors.join(' | '));
    await ctx.close();
  });

  await step(`[${P}] salle : heure d'arrivée indicative, aucune limite par créneau`, async () => {
    const { ctx, page } = await newPage(browser, profile, at('09:00'));
    await page.goto(BASE + '/');
    const f = page.locator('[data-form="resa"]');
    await f.locator(`.date[data-date="${THU}"]`).click();
    await f.locator('.svc[data-service="soir"]').click();
    const opts = await f.locator('#resa-time option').evaluateAll((els) => els.map((e) => e.value).filter(Boolean));
    expect(opts[0] === '18:30' && opts.at(-1) === '21:00', 'heures soir 18h30–21h00 : ' + opts.join(','));
    // 4 réservations de 10 couverts à la même heure : seule la capacité globale (50) compte
    for (let i = 0; i < 4; i++) {
      await f.locator('#resa-covers').selectOption('10');
      await f.locator('#resa-time').selectOption('20:00');
      await f.locator('#resa-name').fill(`Groupe ${i + 1}`);
      await f.locator('#resa-phone').fill('0622222222');
      await f.locator('[data-submit]').click();
      await page.locator('[data-confirmation="resa"]').waitFor();
      await page.click('[data-confirmation="resa"] [data-again]');
      await f.locator(`.date[data-date="${THU}"]`).click();
      await f.locator('.svc[data-service="soir"]').click();
    }
    // 40/50 : 10 de plus encore possibles, puis le service est complet (capacité globale)
    await f.locator('#resa-covers').selectOption('10');
    expect(!(await f.locator('[data-submit]').isDisabled()), '10 couverts encore possibles');
    await f.locator('#resa-time').selectOption('20:00');
    await f.locator('#resa-name').fill('Groupe 5');
    await f.locator('#resa-phone').fill('0622222222');
    await f.locator('[data-submit]').click();
    await page.locator('[data-confirmation="resa"]').waitFor();
    await page.click('[data-confirmation="resa"] [data-again]');
    await f.locator(`.date[data-date="${THU}"]`).click();
    expect((await f.locator('.svc[data-service="soir"]').getAttribute('data-ok')) === 'false', 'soir complet à 50/50');
    expect((await f.locator('.svc[data-service="midi"]').getAttribute('data-ok')) === 'true', 'midi indépendant');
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
