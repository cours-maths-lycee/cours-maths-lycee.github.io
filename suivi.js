/* Suivi du site (suivi.html, page du professeur ; scripts/site_suivi.py).
   publier.py écrit avant ce fichier : var FDM_SUIVI = {api, traiter}.
   Clé du professeur : la même que sur traiter-suggestions.html, gardée dans ce navigateur
   sous le même nom (localStorage fdm-traiter:cle) : saisie une fois pour les deux pages.
   Données : ?suivi=CLE (scripts/api/src/suivi.js) et donnees-tableau.json (titres des
   chapitres, exercices dans l'ordre de la fiche). */
(function () {
  'use strict';
  var CFG = window.FDM_SUIVI || {};
  var CLE_STOCK = 'fdm-traiter:cle';
  var app = document.getElementById('sv-app');
  var cle = '', D = null, CH = [], niveauChoisi = '';
  var JOUR = 86400000;
  var ETATS = [['nouvelle', 'nouvelles'], ['retenue', 'retenues'], ['envoyee', 'envoyées à l’IA'],
               ['traitee', 'traitées'], ['ecartee', 'écartées']];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function nb(n) { return (n || 0).toLocaleString('fr-FR'); }
  function date(t) {
    return t ? new Date(t).toLocaleDateString('fr-FR', {day: '2-digit', month: '2-digit', year: '2-digit'}) : '—';
  }
  function lireCle() { try { return localStorage.getItem(CLE_STOCK) || ''; } catch (e) { return ''; } }
  function garderCle(k) { try { if (k) localStorage.setItem(CLE_STOCK, k); else localStorage.removeItem(CLE_STOCK); } catch (e) {} }

  function demanderCle(message) {
    app.innerHTML = '<form class="sv-cle"><p>Page réservée au professeur. Clé du professeur ' +
      '(fichier <code>cle.txt</code> du dossier des élèves) :</p><p><input type="password" autocomplete="off" ' +
      'size="30" required> <button class="sv-bouton" type="submit">Ouvrir</button></p>' +
      (message ? '<p class="sv-doux">' + esc(message) + '</p>' : '') +
      '<p class="sv-doux">La clé reste dans ce navigateur. Sur un ordinateur partagé, cliquez sur « Oublier la clé » ' +
      'en partant.</p></form>';
    var f = app.querySelector('form');
    f.onsubmit = function (e) {
      e.preventDefault();
      cle = f.querySelector('input').value.trim();
      charger(true);
    };
  }

  function charger(nouvelleCle) {
    app.innerHTML = '<p class="sv-doux">Chargement…</p>';
    Promise.all([
      fetch(CFG.api + '?suivi=' + encodeURIComponent(cle)).then(function (r) { return r.json(); }),
      fetch('donnees-tableau.json').then(function (r) { return r.json(); }).catch(function () { return {chapitres: []}; }),
    ]).then(function (res) {
      var j = res[0];
      if (!j.ok) { garderCle(''); return demanderCle(j.erreur === 'clé refusée' ? 'Clé refusée.' : 'Erreur : ' + j.erreur); }
      if (nouvelleCle) garderCle(cle);
      D = j;
      CH = res[1].chapitres || [];
      afficher();
    }).catch(function () { app.innerHTML = '<p>Pas de connexion au serveur : réessayez dans un instant.</p>'; });
  }

  // ---------- regroupements ----------
  function chapitreDe() {             // identifiant d'exercice -> chapitre
    var m = {};
    CH.forEach(function (c) { (c.exos || []).forEach(function (id, i) { if (id) m[id] = {c: c, rang: i + 1}; }); });
    return m;
  }
  function parPage() {
    var m = {};
    CH.forEach(function (c) { m[c.page] = c; });
    return m;
  }
  function niveaux() {
    var vus = [];
    CH.forEach(function (c) { if (vus.indexOf(c.niveau) < 0) vus.push(c.niveau); });
    return vus;
  }
  function nomChapitre(c, page) { return c ? esc(c.niveau) + ' — ' + esc(c.titre) : '<code>' + esc(page) + '</code>'; }

  function chiffre(titre, valeur, detail, alerte) {
    return '<div class="sv-chiffre' + (alerte ? ' alerte' : '') + '"><span class="sv-doux">' + titre + '</span><strong>' +
      valeur + '</strong>' + (detail ? '<span class="sv-doux">' + detail + '</span>' : '') + '</div>';
  }
  function tableau(entetes, lignes, vide) {
    if (!lignes.length) return '<p class="sv-doux">' + (vide || 'Rien pour le moment.') + '</p>';
    return '<table><thead><tr>' + entetes.map(function (e) {
      return '<th' + (e.n ? ' class="n"' : '') + '>' + e.t + '</th>';
    }).join('') + '</tr></thead><tbody>' + lignes.map(function (l) {
      return '<tr>' + l.map(function (x, i) { return '<td' + (entetes[i].n ? ' class="n"' : '') + '>' + x + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
  }

  // ---------- blocs ----------
  function blocSuggestions() {
    var s = D.suggestions || {}, attente = (s.nouvelle || 0) + (s.retenue || 0);
    var detail = ETATS.filter(function (e) { return s[e[0]]; }).map(function (e) { return nb(s[e[0]]) + ' ' + e[1]; });
    return '<section class="sv-bloc"><h2>Contributions (mode « Contribuer »)</h2><div class="sv-chiffres">' +
      chiffre('À traiter', nb(attente), (s.nouvelle ? nb(s.nouvelle) + ' nouvelle(s)' : 'aucune nouvelle'), attente > 0) +
      chiffre('Dernière reçue', date(D.derniere_suggestion), detail.join(' · ') || 'aucune suggestion') +
      '</div><p><a class="sv-bouton" href="' + esc(CFG.traiter) + '">Traiter les suggestions</a></p></section>';
  }

  function blocChiffres() {
    var e = D.eleves || {}, c = D.cartes || {}, ens = D.enseignants && D.enseignants.effectifs || {};
    var total = 0, semaine = 0, mercis = 0;
    (D.exercices || []).forEach(function (x) { total += x.fait; if (x.dernier >= D.maintenant - 7 * JOUR) semaine++; });
    (D.mercis || []).forEach(function (m) { mercis += m.n; });
    return '<section class="sv-bloc"><h2>En un coup d’œil</h2><div class="sv-chiffres">' +
      chiffre('Exercices faits', nb(total), nb(semaine) + ' exercices différents cochés en 7 jours') +
      chiffre('Mercis', nb(mercis), nb((D.mercis || []).length) + ' chapitres remerciés') +
      chiffre('Mode élève', nb(e.codes) + ' codes', nb(e.exercices) + ' exercices comptés, ' + nb(e.exercices_7j) + ' en 7 jours') +
      chiffre('DS blancs', nb(e.ds_blancs), nb(e.ds_blancs_30j) + ' en 30 jours') +
      chiffre('Cartes flash', nb(c.reponses) + ' réponses', nb(c.reponses_7j) + ' en 7 jours, ' + nb(c.reponses_30j) + ' en 30 jours') +
      chiffre('Mes classes', nb(ens.enseignants) + ' enseignants', nb(ens.classes) + ' classes, ' +
              nb((ens.eleves_classes || 0)) + ' élèves' + (D.enseignants ? ' · créations ' + esc(D.enseignants.creations) : '')) +
      '</div></section>';
  }

  function blocMercis() {
    var pages = parPage();
    var lignes = (D.mercis || []).map(function (m) {
      var c = pages[m.page];
      var nom = c ? '<a href="' + esc(m.page) + '/">' + nomChapitre(c) + '</a>' : nomChapitre(null, m.page);
      return [nom, nb(m.n), date(m.dernier)];
    });
    return '<section class="sv-bloc"><h2>Mercis par chapitre</h2>' +
      tableau([{t: 'Chapitre'}, {t: 'Mercis', n: 1}, {t: 'Dernier', n: 1}], lignes, 'Aucun merci pour le moment.') +
      '</section>';
  }

  function blocExercices() {
    var m = chapitreDe(), parCh = {}, horsSite = 0;
    (D.exercices || []).forEach(function (x) {
      var o = m[x.id];
      if (!o) { horsSite += x.fait; return; }
      var k = o.c.page, r = parCh[k] || (parCh[k] = {c: o.c, total: 0, exos: 0, dernier: 0});
      r.total += x.fait; r.exos++; r.dernier = Math.max(r.dernier, x.dernier || 0);
    });
    var choix = '<label>Niveau <select id="sv-niveau"><option value="">Tous</option>' + niveaux().map(function (n) {
      return '<option' + (n === niveauChoisi ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('') + '</select></label>';
    var lignes = CH.filter(function (c) { return parCh[c.page] && (!niveauChoisi || c.niveau === niveauChoisi); })
      .map(function (c) {
        var r = parCh[c.page];
        return [nomChapitre(c), nb(r.total), nb(r.exos) + ' / ' + nb(c.exos.filter(Boolean).length), date(r.dernier)];
      });
    var tops = (D.exercices || []).filter(function (x) {
      var o = m[x.id]; return o && (!niveauChoisi || o.c.niveau === niveauChoisi);
    }).slice(0, 20).map(function (x) {
      var o = m[x.id];
      return ['<a href="' + esc(o.c.page) + '/exercices.html#exercice-' + o.rang + '">Exercice ' + o.rang + '</a> — ' +
              nomChapitre(o.c), nb(x.fait), date(x.dernier)];
    });
    return '<section class="sv-bloc"><h2>Exercices faits (boutons « exercice fait »)</h2><div class="sv-barre">' + choix +
      '</div>' + tableau([{t: 'Chapitre'}, {t: 'Fois', n: 1}, {t: 'Exercices cochés', n: 1}, {t: 'Dernier', n: 1}], lignes) +
      (horsSite ? '<p class="sv-doux">' + nb(horsSite) + ' clics sur des exercices qui ne sont plus sur le site.</p>' : '') +
      '<details class="sv-bloc"><summary>Les 20 exercices les plus faits</summary>' +
      tableau([{t: 'Exercice'}, {t: 'Fois', n: 1}, {t: 'Dernier', n: 1}], tops) + '</details></section>';
  }

  function blocCartes() {
    var pages = parPage();
    var lignes = ((D.cartes || {}).pages || []).map(function (p) {
      var c = pages[p.page];
      return [nomChapitre(c, p.page), nb(p.n), p.n ? Math.round(100 * (p.justes || 0) / p.n) + ' %' : '—', nb(p.n_30j)];
    });
    return '<section class="sv-bloc"><h2>Cartes flash par chapitre</h2>' +
      tableau([{t: 'Chapitre'}, {t: 'Réponses', n: 1}, {t: 'Justes', n: 1}, {t: '30 jours', n: 1}], lignes,
              'Aucune réponse pour le moment.') +
      '<p class="sv-doux">Détail carte par carte : <code>py scripts/stats_cartes.py</code> ; travail des élèves : ' +
      '<code>py scripts/eleves.py bilan</code>.</p></section>';
  }

  function afficher() {
    app.innerHTML = '<p class="sv-doux">Chiffres du ' + new Date(D.maintenant).toLocaleString('fr-FR') +
      ' · <button class="sv-bouton second" id="sv-maj">Actualiser</button> ' +
      '<button class="sv-bouton second" id="sv-oublier">Oublier la clé</button></p>' +
      blocSuggestions() + blocChiffres() + blocMercis() + blocExercices() + blocCartes();
    document.getElementById('sv-maj').onclick = function () { charger(false); };
    document.getElementById('sv-oublier').onclick = function () { garderCle(''); cle = ''; demanderCle('Clé oubliée.'); };
    var sel = document.getElementById('sv-niveau');
    if (sel) sel.onchange = function () { niveauChoisi = sel.value; afficher(); };
  }

  cle = lireCle();
  if (cle) charger(false); else demanderCle('');
})();
