// Étape 29 — Page « Gratuit / Premium / Professionnel ».
//
// Page d'information honnête, adossée au registre js/platform.js :
// - le gratuit est entièrement fonctionnel et listé tel quel (toutes
//   les fonctionnalités existantes, sans exception) ;
// - Premium et Professionnel sont « à venir » : aucun prix inventé,
//   aucun bouton d'achat, aucune promesse de date, aucun verrou sur
//   l'existant — la feuille de route décrit des pistes, pas un produit.
// Aucune donnée ne quitte l'appareil et aucun compte n'est requis.

import { esc, icon } from './ui.js';
import {
  TIERS, TIER_ORDER, featuresForTier, PLATFORM_DISCLAIMER,
} from './platform.js';

function featureList(tierId) {
  const items = featuresForTier(tierId).map((f) => `
    <li style="margin-bottom:.7rem">
      <strong>${esc(f.label)}</strong>
      ${f.status === 'available'
        ? '<span class="badge ok">disponible</span>'
        : '<span class="badge warn">à venir</span>'}
      <div class="muted">${esc(f.description)}</div>
    </li>`).join('');
  return `<ul style="list-style:none;padding:0;margin:0">${items}</ul>`;
}

function tierCard(tierId) {
  const tier = TIERS[tierId];
  const planned = tierId !== 'free';
  return `<section class="card" aria-label="Offre ${esc(tier.label)}">
    <h2>${esc(tier.label)} ${planned
      ? '<span class="badge warn">à venir</span>'
      : '<span class="badge ok">actuel</span>'}</h2>
    <p class="lead">${esc(tier.tagline)}</p>
    <p>${esc(tier.description)}</p>
    ${featureList(tierId)}
    ${planned
      ? '<p class="muted">Pas de prix, pas d’achat, pas de date annoncée : ' +
        'cette piste n’existe pas encore et rien de ce qui est gratuit ' +
        'aujourd’hui ne lui sera réservé.</p>'
      : '<p class="muted">Aucun compte, aucun paiement, aucune limite de ' +
        'durée : les données restent sur cet appareil.</p>'}
  </section>`;
}

export function viewPremium(container, ctx = {}) {
  void ctx;
  container.innerHTML = `
    <section class="card">
      <h1>${icon('info', 26)} Gratuit, Premium, Professionnel</h1>
      <p class="lead">Où en est NOETIQ, et ce qui pourrait venir ensuite —
        en toute transparence.</p>
      <div class="notice" role="note">${esc(PLATFORM_DISCLAIMER)}</div>
      <p>Aujourd’hui, il n’existe qu’une seule offre réelle : le
        <strong>gratuit</strong>, complet. Les colonnes Premium et
        Professionnel ci-dessous décrivent des pistes de développement,
        pas des produits en vente.</p>
    </section>

    <div class="grid grid-3">
      ${TIER_ORDER.map(tierCard).join('')}
    </div>

    <section class="card">
      <h2>Feuille de route (pistes, sans dates)</h2>
      <ol>
        <li><strong>Consolider le gratuit.</strong> Banque d’exercices,
          statistiques d’items, accessibilité et qualité des rapports
          restent la priorité — gratuitement.</li>
        <li><strong>Valider avant de promettre.</strong> Étude pilote
          anonymisée et analyse d’items sur un échantillon plus large,
          avant toute affirmation psychométrique.</li>
        <li><strong>Comptes et synchronisation optionnels.</strong>
          Seulement si le besoin est réel, avec consentement explicite
          et mode sans compte conservé.</li>
        <li><strong>Bibliothèque et nouvelles batteries.</strong>
          Contenus supplémentaires éventuels, sans retirer ceux du
          gratuit.</li>
        <li><strong>Espace professionnel et groupes.</strong> Pour les
          enseignants et praticiens, sous pseudonymes, sans diagnostic
          ni certification.</li>
      </ol>
      <p class="muted">Cet ordre peut changer ; aucune étape ne
        conditionne l’usage actuel de NOETIQ, et aucune fonctionnalité
        existante ne passera derrière un paiement.</p>
    </section>`;
}
