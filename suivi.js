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

  // ---------- onglets : Tableau | Audience | Sessions (mesure maison, scripts/api/src/audience.js) ----------
  var vue = (/^#(audience|sessions)$/.exec(location.hash) || [, 'tableau'])[1];
  function onglets() {
    return '<div class="sv-onglets" role="tablist">' + [['tableau', 'Tableau'], ['audience', 'Audience'],
      ['sessions', 'Sessions']].map(function (o) {
      return '<button role="tab" data-vue="' + o[0] + '" aria-selected="' + (vue === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</div><div id="sv-vue"></div>';
  }

  function afficher() {
    app.innerHTML = '<p class="sv-doux">Chiffres du ' + new Date(D.maintenant).toLocaleString('fr-FR') +
      ' · <button class="sv-bouton second" id="sv-maj">Actualiser</button> ' +
      '<button class="sv-bouton second" id="sv-oublier">Oublier la clé</button></p>' + onglets();
    document.getElementById('sv-maj').onclick = function () { charger(false); };
    document.getElementById('sv-oublier').onclick = function () { garderCle(''); cle = ''; demanderCle('Clé oubliée.'); };
    app.querySelectorAll('[data-vue]').forEach(function (b) {
      b.onclick = function () {
        vue = b.dataset.vue;
        history.replaceState(null, '', vue === 'tableau' ? location.pathname : '#' + vue);
        afficher();
      };
    });
    if (vue === 'audience') return vueAudience();
    if (vue === 'sessions') return vueSessions();
    document.getElementById('sv-vue').innerHTML =
      blocSuggestions() + blocChiffres() + blocMercis() + blocExercices() + blocCartes();
    var sel = document.getElementById('sv-niveau');
    if (sel) sel.onchange = function () { niveauChoisi = sel.value; afficher(); };
  }

  // ---------- Audience ----------
  var A = {periode: '7', du: '', au: '', profil: '', donnees: null};
  var PAYS = null;
  try { PAYS = new Intl.DisplayNames(['fr'], {type: 'region'}); } catch (e) {}
  function nomPays(c) { try { return c && c !== '?' && PAYS ? PAYS.of(c) : 'inconnu'; } catch (e) { return c; } }
  function jourISO(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function jourFr(j) { return j ? j.slice(8, 10) + '/' + j.slice(5, 7) : ''; }
  function bornes() {
    var d = new Date(), au = jourISO(d), du;
    if (A.periode === 'perso') return [A.du || au, A.au || au];
    if (A.periode === 'mois') return [au.slice(0, 8) + '01', au];
    if (A.periode === 'mois-1') {
      var p = new Date(d.getFullYear(), d.getMonth() - 1, 1), f = new Date(d.getFullYear(), d.getMonth(), 0);
      return [jourISO(p), jourISO(f)];
    }
    var n = +A.periode || 1;
    du = jourISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n + 1));
    return [du, au];
  }
  function lesJours(du, au) {
    var res = [], d = new Date(du + 'T12:00:00'), f = new Date(au + 'T12:00:00');
    while (d <= f && res.length < 400) { res.push(jourISO(d)); d.setDate(d.getDate() + 1); }
    return res;
  }

  function vueAudience() {
    var zone = document.getElementById('sv-vue');
    var b = bornes();
    zone.innerHTML = '<div class="sv-barre"><label>Période <select id="au-periode">' +
      [['1', 'Aujourd’hui'], ['7', '7 jours'], ['30', '30 jours'], ['mois', 'Ce mois-ci'], ['mois-1', 'Mois dernier'],
       ['90', '90 jours'], ['perso', 'Choisir…']].map(function (o) {
        return '<option value="' + o[0] + '"' + (A.periode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      (A.periode === 'perso' ? '<label>du <input type="date" id="au-du" value="' + b[0] + '"></label>' +
        '<label>au <input type="date" id="au-au" value="' + b[1] + '"></label>' : '') +
      '<label>Profil <select id="au-profil"><option value="">Tous</option><option value="eleve"' +
      (A.profil === 'eleve' ? ' selected' : '') + '>Élèves</option><option value="visiteur"' +
      (A.profil === 'visiteur' ? ' selected' : '') + '>Visiteurs</option></select></label></div>' +
      '<div id="au-res"><p class="sv-doux">Chargement…</p></div>';
    var maj = function () {
      A.periode = document.getElementById('au-periode').value;
      A.profil = document.getElementById('au-profil').value;
      var du = document.getElementById('au-du'), au = document.getElementById('au-au');
      if (du) A.du = du.value;
      if (au) A.au = au.value;
      vueAudience();
    };
    zone.querySelectorAll('select, input').forEach(function (x) { x.onchange = maj; });
    fetch(CFG.api + '?audience=' + encodeURIComponent(cle) + '&du=' + b[0] + '&au=' + b[1] +
          (A.profil ? '&profil=' + A.profil : ''))
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.erreur);
        A.donnees = j;
        document.getElementById('au-res').innerHTML = rendreAudience(j);
      }).catch(function (e) {
        document.getElementById('au-res').innerHTML = '<p>Chiffres indisponibles : ' + esc(e.message) + '</p>';
      });
  }

  function courbe(jours, series) {
    var L = 900, H = 240, g = 46, d = 12, h = 16, bas = 28, max = 1;
    series.forEach(function (s) { jours.forEach(function (j) { max = Math.max(max, s.v(j)); }); });
    var pas = Math.pow(10, Math.floor(Math.log10(max))), m = Math.ceil(max / pas) * pas;
    if (m / pas <= 2) pas /= 2;
    var X = function (i) { return g + (jours.length < 2 ? (L - g - d) / 2 : i * (L - g - d) / (jours.length - 1)); };
    var Y = function (v) { return H - bas - v * (H - bas - h) / m; };
    var svg = '<svg viewBox="0 0 ' + L + ' ' + H + '" class="sv-courbe" role="img" aria-label="Visiteurs et vues par jour">';
    for (var v = 0; v <= m + 1e-9; v += pas) {
      svg += '<line x1="' + g + '" x2="' + (L - d) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="grille"/>' +
        '<text x="' + (g - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + nb(v) + '</text>';
    }
    var tous = Math.max(1, Math.ceil(jours.length / 12));
    jours.forEach(function (j, i) {
      if (i % tous === 0 || i === jours.length - 1)
        svg += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + jourFr(j) + '</text>';
    });
    series.forEach(function (s) {
      var pts = jours.map(function (j, i) { return X(i) + ',' + Y(s.v(j)); }).join(' ');
      svg += '<polyline points="' + pts + '" fill="none" stroke="' + s.c + '" stroke-width="2.2" stroke-linejoin="round"/>';
      jours.forEach(function (j, i) {
        svg += '<circle cx="' + X(i) + '" cy="' + Y(s.v(j)) + '" r="' + (jours.length > 45 ? 1.5 : 3) + '" fill="' + s.c +
          '"><title>' + jourFr(j) + ' : ' + nb(s.v(j)) + ' ' + s.nom + '</title></circle>';
      });
    });
    return svg + '</svg><p class="sv-legende">' + series.map(function (s) {
      return '<span><i style="background:' + s.c + '"></i>' + s.nom + '</span>';
    }).join('') + '</p>';
  }

  function liste(titre, lignes, total, nomLigne, max, ouvert) {
    max = max || 15;
    var t = function (ls) {
      return tableau([{t: titre}, {t: 'Nombre', n: 1}, {t: '%', n: 1}], ls.map(function (l) {
        return [nomLigne ? nomLigne(l[0]) : esc(l[0]), nb(l[1]), total ? Math.round(100 * l[1] / total) + ' %' : ''];
      }));
    };
    return '<div class="sv-liste"><h3>' + titre + '</h3>' + t(lignes.slice(0, max)) +
      (lignes.length > max ? '<details' + (ouvert ? ' open' : '') + '><summary class="sv-doux">' + (lignes.length - max) +
       ' de plus</summary>' + t(lignes.slice(max)) + '</details>' : '') + '</div>';
  }
  function somme(l) { return l.reduce(function (s, x) { return s + x[1]; }, 0); }

  function rendreAudience(j) {
    var jours = lesJours(j.du, j.au), J = j.jours, L = j.listes;
    var tot = {vues: 0, visites: 0, visiteurs: 0};
    jours.forEach(function (d) { for (var k in tot) tot[k] += (J[d] || {})[k] || 0; });
    var envoisJour = (j.envois || {})[j.aujourdhui];
    var html = '<div class="sv-chiffres">' +
      chiffre('Visiteurs', nb(tot.visiteurs), jours.length > 1 ? 'somme des visiteurs uniques de chaque jour' : 'visiteurs uniques') +
      chiffre('Visites', nb(tot.visites), tot.visiteurs ? (tot.visites / tot.visiteurs).toFixed(2).replace('.', ',') +
              ' visite par visiteur et par jour' : '') +
      chiffre('Pages vues', nb(tot.vues), tot.visites ? (tot.vues / tot.visites).toFixed(1).replace('.', ',') + ' pages par visite' : '') +
      chiffre('Événements', nb(somme(L.evenement)), envoisJour ? nb(envoisJour) + ' envois aujourd’hui (plafond 60 000)' : '') +
      '</div>';
    if (jours.length > 1) html += courbe(jours, [
      {nom: 'pages vues', c: 'var(--accent)', v: function (d) { return (J[d] || {}).vues || 0; }},
      {nom: 'visites', c: '#8a6fb5', v: function (d) { return (J[d] || {}).visites || 0; }},
      {nom: 'visiteurs', c: '#2e8b57', v: function (d) { return (J[d] || {}).visiteurs || 0; }}]);
    // événements par nom, puis leurs détails
    var parNom = {};
    L.evenement.forEach(function (l) {
      var i = l[0].indexOf(' · '), nom = i < 0 ? l[0] : l[0].slice(0, i), det = i < 0 ? '' : l[0].slice(i + 3);
      var o = parNom[nom] || (parNom[nom] = {n: 0, d: []});
      o.n += l[1];
      if (det) o.d.push([det, l[1]]);
    });
    var noms = Object.keys(parNom).sort(function (a, b) { return parNom[b].n - parNom[a].n; });
    var totEvt = somme(L.evenement);
    var evts = '<div class="sv-liste sv-large"><h3>Événements</h3>' + (noms.length ? '<table><thead><tr><th>Événement</th>' +
      '<th class="n">Nombre</th><th class="n">%</th></tr></thead><tbody>' + noms.map(function (n) {
        var o = parNom[n];
        return '<tr><td>' + (o.d.length ? '<details><summary>' + esc(n) + '</summary>' +
          tableau([{t: 'Détail'}, {t: 'Nombre', n: 1}], o.d.slice(0, 25).map(function (x) { return [esc(x[0]), nb(x[1])]; })) +
          '</details>' : esc(n)) + '</td><td class="n">' + nb(o.n) + '</td><td class="n">' +
          Math.round(100 * o.n / totEvt) + ' %</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="sv-doux">Aucun événement.</p>') +
      (L.evenement.length >= 400 ? '<p class="sv-doux">Détails limités aux 400 plus fréquents.</p>' : '') + '</div>';
    var ordreFid = ['1re visite', '2e visite', '3e à 5e', '6e à 10e', '11e à 30e', 'plus de 30'];
    var fid = L.fidelite.slice().sort(function (a, b) { return ordreFid.indexOf(a[0]) - ordreFid.indexOf(b[0]); });
    var pages = function (p) { return '<a href="' + esc(p) + '">' + esc(p) + '</a>'; };
    html += '<div class="sv-grille">' +
      liste('Pages', L.page, tot.vues, pages, 20) +
      liste('Canaux', L.canal, tot.visites) + liste('Référents', L.referent, tot.visites) +
      liste('Pays', L.pays, tot.visites, nomPays) + liste('Villes', L.ville, tot.visites) +
      liste('Appareils', L.appareil, tot.visites) +
      liste('Fidélité (n-ième visite de l’appareil)', fid, tot.visites) + evts + '</div>' +
      '<p class="sv-doux">Mesure maison, sans cookie : visites = premières pages d’un onglet ; visiteurs = empreinte ' +
      'du jour (adresse IP et navigateur) : les élèves d’une même salle, mêmes ordinateurs, peuvent ne compter que pour ' +
      'un. Fidélité : nombre de visites gardé par le navigateur (remis à zéro si on efface les données du site).</p>';
    return html;
  }

  // ---------- Sessions ----------
  var SE = {jour: '', etoiles: false, profil: '', canal: '', appareil: '', liste: null, ouverte: ''};
  function heure(t) { return new Date(t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}); }
  function dureeTxt(ms) {
    var m = Math.round(ms / 60000);
    return m < 1 ? '< 1 min' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  }
  function vueSessions() {
    var zone = document.getElementById('sv-vue');
    zone.innerHTML = '<p class="sv-doux">Chargement…</p>';
    var url = CFG.api + '?sessions=' + encodeURIComponent(cle) + (SE.etoiles ? '&etoiles=1' : SE.jour ? '&jour=' + SE.jour : '');
    fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.erreur);
      SE.liste = j;
      rendreSessions();
    }).catch(function (e) { zone.innerHTML = '<p>Sessions indisponibles : ' + esc(e.message) + '</p>'; });
  }
  function rendreSessions() {
    var zone = document.getElementById('sv-vue'), j = SE.liste, ss = j.sessions;
    var valeurs = function (k) {
      var v = [];
      ss.forEach(function (s) { if (s[k] && v.indexOf(s[k]) < 0) v.push(s[k]); });
      return v.sort();
    };
    var choix = function (id, nom, k, val) {
      return '<label>' + nom + ' <select id="' + id + '"><option value="">Tous</option>' + valeurs(k).map(function (v) {
        return '<option' + (v === val ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('') + '</select></label>';
    };
    var jours = j.jours.map(function (x) { return x[0]; });
    var jourVu = SE.etoiles ? '' : (SE.jour || jours[0] || '');
    var html = '<div class="sv-barre"><label>Jour <select id="se-jour">' +
      '<option value="*"' + (SE.etoiles ? ' selected' : '') + '>★ Sessions étoilées</option>' +
      (jours.indexOf(jourVu) < 0 && jourVu ? '<option selected>' + jourVu + '</option>' : '') +
      j.jours.map(function (x) {
        return '<option value="' + x[0] + '"' + (!SE.etoiles && x[0] === jourVu ? ' selected' : '') + '>' +
          new Date(x[0] + 'T12:00:00').toLocaleDateString('fr-FR', {weekday: 'short', day: '2-digit', month: '2-digit'}) +
          ' (' + x[1] + ')</option>';
      }).join('') + '</select></label>' +
      '<label>Profil <select id="se-profil"><option value="">Tous</option><option value="eleve"' +
      (SE.profil === 'eleve' ? ' selected' : '') + '>Élèves</option><option value="visiteur"' +
      (SE.profil === 'visiteur' ? ' selected' : '') + '>Visiteurs</option></select></label>' +
      choix('se-canal', 'Origine', 'canal', SE.canal) + choix('se-appareil', 'Appareil', 'appareil', SE.appareil) + '</div>';
    var vues = ss.filter(function (s) {
      return (!SE.profil || s.profil === SE.profil) && (!SE.canal || s.canal === SE.canal) &&
             (!SE.appareil || s.appareil === SE.appareil);
    });
    if (!vues.length) html += '<p class="sv-doux">Aucune session riche' + (SE.etoiles ? ' étoilée.' : ' ce jour-là.') + '</p>';
    else html += '<table class="sv-sessions"><thead><tr>' + (SE.etoiles ? '<th>Jour</th>' : '') +
      '<th>Heure</th><th class="n">Durée</th><th>Profil</th><th>Lieu</th><th>Appareil</th><th>Origine</th>' +
      '<th class="n">Visite n°</th><th class="n">Pages</th><th class="n">Évén.</th><th>★</th></tr></thead><tbody>' +
      vues.map(function (s) {
        var ouverte = SE.ouverte === s.id;
        return '<tr class="sv-ligne' + (ouverte ? ' ouverte' : '') + '" data-id="' + esc(s.id) + '">' +
          (SE.etoiles ? '<td>' + jourFr(s.jour) + '</td>' : '') + '<td>' + heure(s.debut) + '</td><td class="n">' +
          dureeTxt(s.fin - s.debut) + '</td><td>' + (s.profil === 'eleve' ? 'élève' : 'visiteur') + '</td><td>' +
          esc(nomPays(s.pays)) + (s.ville ? ', ' + esc(s.ville) : '') + '</td><td>' + esc(s.appareil) + '</td><td>' +
          esc(s.referent || s.canal) + '</td><td class="n">' + nb(s.visite) + '</td><td class="n">' + nb(s.pages) +
          '</td><td class="n">' + nb(s.evenements) + '</td><td><button class="sv-etoile" data-etoile="' + esc(s.id) +
          '" aria-pressed="' + !!s.etoile + '" title="Garder cette session (pas d’effacement au bout de ' +
          j.seuils.garde + ' jours)">' + (s.etoile ? '★' : '☆') + '</button></td></tr>' +
          (ouverte ? '<tr class="sv-chrono"><td colspan="' + (SE.etoiles ? 11 : 10) + '" id="se-chrono">Chargement…</td></tr>' : '');
      }).join('') + '</tbody></table>';
    html += '<p class="sv-doux">Sessions de ' + SE.liste.seuils.jour + ' par jour au plus (' + SE.liste.seuils.heure +
      ' par heure), de 5 pages et événements ou 5 minutes au moins ; effacées au bout de ' + SE.liste.seuils.garde +
      ' jours, sauf les étoilées. Visite n° : rang de la visite sur cet appareil (fidélité).</p>';
    zone.innerHTML = html;
    var lire = function () {
      var jv = document.getElementById('se-jour').value;
      var change = (jv === '*') !== SE.etoiles || (jv !== '*' && jv !== jourVu);
      SE.etoiles = jv === '*';
      if (!SE.etoiles) SE.jour = jv;
      SE.profil = document.getElementById('se-profil').value;
      SE.canal = document.getElementById('se-canal').value;
      SE.appareil = document.getElementById('se-appareil').value;
      if (change) { SE.ouverte = ''; vueSessions(); } else rendreSessions();
    };
    zone.querySelectorAll('select').forEach(function (x) { x.onchange = lire; });
    zone.querySelectorAll('tr.sv-ligne').forEach(function (tr) {
      tr.onclick = function (e) {
        if (e.target.closest('.sv-etoile')) return;
        SE.ouverte = SE.ouverte === tr.dataset.id ? '' : tr.dataset.id;
        rendreSessions();
      };
    });
    zone.querySelectorAll('.sv-etoile').forEach(function (b) {
      b.onclick = function () {
        var s = ss.filter(function (x) { return x.id === b.dataset.etoile; })[0], nouv = s.etoile ? 0 : 1;
        fetch(CFG.api, {method: 'POST', body: new URLSearchParams({action: 'etoile', cle: cle, id: s.id, etoile: nouv})})
          .then(function (r) { return r.json(); }).then(function (r) {
            if (r.ok) { s.etoile = nouv; rendreSessions(); }
          });
      };
    });
    if (SE.ouverte && document.getElementById('se-chrono')) chronologie(SE.ouverte);
  }
  function chronologie(id) {
    fetch(CFG.api + '?session=' + encodeURIComponent(cle) + '&id=' + encodeURIComponent(id))
      .then(function (r) { return r.json(); }).then(function (j) {
        var td = document.getElementById('se-chrono');
        if (!td) return;
        if (!j.ok) { td.textContent = j.erreur; return; }
        var s = j.session, pagePrec = '';
        td.innerHTML = tableau([{t: 'Heure'}, {t: 'Page'}, {t: 'Événement'}], s.journal.map(function (e) {
          var h = new Date(s.debut + 1000 * e[0]).toLocaleTimeString('fr-FR');
          if (e.length === 2) { pagePrec = e[1]; return [h, '<a href="' + esc(e[1]) + '">' + esc(e[1]) + '</a>', '']; }
          var d = e[3] || {}, det = Object.keys(d).map(function (k) { return k + ' : ' + d[k]; }).join(' · ');
          return [h, e[1] === pagePrec ? '<span class="sv-doux">〃</span>' : esc(e[1]),
                  '<strong>' + esc(e[2]) + '</strong>' + (det ? ' <span class="sv-doux">' + esc(det) + '</span>' : '')];
        }));
      });
  }

  cle = lireCle();
  if (cle) charger(false); else demanderCle('');
})();
