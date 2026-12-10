/* Pages « Cartes flash » du site (scripts/site_cartes.py) : cartes-flash.html pour l'élève (menu
   Cartes flash), cartes-flash-enseignants.html pour l'enseignant (menu Enseignants) ; une seule
   des deux parties ci-dessous est dans la page (#cf-eleve ou #cf-prof).
   Élève : chapitres qui ont des cartes (liens vers leur page cartes.html) ; code d'une série
   en classe, projeté au tableau et tapé à la main (?serie=CODE au serveur : réglages, puis
   cartes.html#serie=…). Pas de QR code de série : il ouvrait un nouvel onglet où l'élève
   n'était plus reconnu (lien personnel ouvert dans un autre onglet, essai en classe).
   Enseignant (tableau de bord à projeter) : le professeur choisit chapitre, parties, nombre
   de questions et temps ; le tableau de bord tire la série (cartes lues dans la page
   cartes.html du chapitre), la même pour toute la classe : genres par tiers, niveaux
   progressifs selon la difficulté choisie, relative aux parties cochées (niveau visé par cinquième
   de la série, plafonné au plus haut niveau de ces parties, places difficiles tirées d'abord ;
   série rangée par niveau croissant : classique 1 1 2 3 4, plus facile 1 1 2 2 3, plus difficile 1 2 3 3 4, ou personnalisée ; choix gardé
   dans ce navigateur), parties mélangées, une part de hasard ; aperçu des questions replié,
   « Remplacer » sur chaque question (une autre carte, de préférence même genre et niveau visé ;
   l'écartée ne revient pas avant un nouveau tirage), « Autre tirage ». Le serveur (scripts/api/src/index.js, action=ouvrir) rend
   un code public et un secret, gardé dans ce navigateur, qui seul permet de lire les
   résultats (?serie=CODE&secret=…, toutes les 4 secondes). Affichage, pensé pour
   tenir sur l'écran projeté : à gauche le code, élèves qui ont commencé, qui ont terminé
   (étiquettes compactes) et moyenne de la classe (pas de score individuel à l'écran) ; à
   droite les questions de la série, sans les réponses, pour un élève sans téléphone
   (« Masquer les questions », choix gardé dans ce navigateur).
   « Terminer la série » (un clic, bouton principal, en vue aussi en plein écran ; action=fermer : plus de nouvel élève, les résultats
   en cours arrivent encore) : débriefing à projeter, chaque question avec son pourcentage
   de réussite, dans l'ordre de la série ou les moins réussies d'abord, réponse repliée
   (« Voir la réponse ») ; « Actualiser » pour les derniers résultats. Prénoms : ceux de « Mes classes » quand l'espace de l'enseignant est ouvert
   dans ce navigateur ; en complément, un fichier (fichier de Mes classes, ou tableau-de-bord.json
   de python scripts/eleves.py tableau) chargé depuis l'ordinateur et gardé dans ce navigateur ;
   jamais envoyés ; élèves sans lien personnel : « Élève 1 », « Élève 2 »… dans l'ordre d'arrivée.
   Lien du mode présentateur d'une partie du cours : cartes-flash-enseignants.html#chapitre=…&parties=…
   (fin du fichier) ; un ancien lien cartes-flash.html#prof… y renvoie. */
(function () {
  'use strict';
  var R = document.getElementById('cf');
  if (!R) return;
  function $(id) { return document.getElementById('cf-' + id); }
  var API = (window.FDM_ELEVE_CONFIG || {}).api || '';
  var DONNEES = JSON.parse($('donnees').textContent);
  var ROMAINS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII',
                 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  function lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } }
  function ecrire(cle, v) {
    try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, JSON.stringify(v)); } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; });
  }
  function mesurer(nom, d) { if (window.umTrack) window.umTrack(nom, d || {}); }

  // ancien lien du volet Enseignant (menu, mode présentateur) : page des enseignants
  if ($('eleve') && /^#prof/.test(location.hash)) {
    location.replace('cartes-flash-enseignants.html#' + location.hash.slice(1).replace(/^prof&?/, ''));
    return;
  }


  // ---------- choix du niveau, puis du chapitre (élève et enseignant) ----------
  var NIVEAUX = [];
  DONNEES.chapitres.forEach(function (c) { if (NIVEAUX.indexOf(c.niveau) < 0) NIVEAUX.push(c.niveau); });
  function radios(zone, nom, items, coche, rappel) {   // items : [[valeur, libellé]]
    zone.innerHTML = items.map(function (it) {
      return '<label><input type="radio" name="' + nom + '" value="' + esc(it[0]) + '"' +
        (String(it[0]) === String(coche) ? ' checked' : '') + '><span>' + esc(it[1]) + '</span></label>';
    }).join('');
    zone.onchange = function (e) { rappel(e.target.value); };
  }
  function indices(niveau) {
    var l = [];
    DONNEES.chapitres.forEach(function (c, k) { if (c.niveau === niveau) l.push(k); });
    return l;
  }
  var NIV = lire('fdm-cartes-flash:niveau');
  if (NIVEAUX.indexOf(NIV) < 0) NIV = NIVEAUX[0];
  function cases(zone, c, prefixe) {
    zone.innerHTML = '';
    if (!c) return;
    c.parties.forEach(function (p) {
      var li = document.createElement('li');
      li.innerHTML = '<input type="checkbox" id="' + prefixe + p[0] + '" value="' + p[0] + '" checked>' +
        '<label for="' + prefixe + p[0] + '">' + ROMAINS[p[0]] + ' — ' + esc(p[1]) + '</label>';
      zone.appendChild(li);
    });
  }

  // élève : niveau, chapitre, parties, puis la page cartes.html du chapitre (#parties=…)
  var eChap = null;
  function eLien() {
    var c = DONNEES.chapitres[eChap], l = $('e-lancer');
    if (!c) { l.removeAttribute('href'); return; }
    var p = Array.prototype.map.call($('e-parties').querySelectorAll('input:checked'), function (x) { return x.value; });
    if (!p.length) { l.removeAttribute('href'); l.setAttribute('aria-disabled', 'true'); return; }
    l.removeAttribute('aria-disabled');
    l.href = c.page + '/cartes.html' + (p.length < c.parties.length ? '#parties=' + p.join(',') : '');
  }
  function eChapitre(k) {
    eChap = +k;
    ecrire('fdm-cartes-flash:chapitre', DONNEES.chapitres[eChap].page);
    cases($('e-parties'), DONNEES.chapitres[eChap], 'cf-ep');
    eLien();
  }
  function eNiveau(n) {
    NIV = n;
    ecrire('fdm-cartes-flash:niveau', n);
    var l = indices(n), garde = lire('fdm-cartes-flash:chapitre'), k = l[l.length - 1];
    l.forEach(function (i) { if (DONNEES.chapitres[i].page === garde) k = i; });
    var s = $('e-chapitres');   // menu déroulant des chapitres du niveau
    s.innerHTML = l.map(function (i) {
      return '<option value="' + i + '">' + esc(DONNEES.chapitres[i].titre) + '</option>';
    }).join('');
    if (k !== undefined) s.value = String(k);
    s.onchange = function () { eChapitre(s.value); };
    if (k !== undefined) eChapitre(k);
  }
  if ($('e-niveaux')) {
    radios($('e-niveaux'), 'cf-e-niv', NIVEAUX.map(function (n) { return [n, n]; }), NIV, function (n) {
      eNiveau(n);
    });
    eNiveau(NIV);
    $('e-parties').onchange = eLien;
    $('e-tout').onclick = function () { $('e-parties').querySelectorAll('input').forEach(function (x) { x.checked = true; }); eLien(); };
    $('e-rien').onclick = function () { $('e-parties').querySelectorAll('input').forEach(function (x) { x.checked = false; }); eLien(); };
    $('e-lancer').onclick = function (e) { if (!this.getAttribute('href')) e.preventDefault(); };
  }

  // ---------- élève : code d'une série en classe ----------
  function rejoindre(e) {
    e.preventDefault();
    var code = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    var msg = $('code-msg');
    if (code.length !== 4) { msg.textContent = 'Le code a 4 caractères.'; return; }
    if (!API) { msg.textContent = 'Les séries en classe ne sont pas disponibles sur cette version du site.'; return; }
    msg.textContent = 'Recherche de la série…';
    fetch(API + '?serie=' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) {
        msg.textContent = j.erreur === 'série terminée' ? 'Cette série est terminée.'
          : 'Série introuvable : vérifie le code (une série dure 6 heures).';
        return;
      }
      location.href = j.page + '/cartes.html#serie=' + code + '&parties=' + j.parties + '&n=' + j.n + '&t=' + j.t +
        (j.cartes ? '&cartes=' + j.cartes : '');
    }).catch(function () { msg.textContent = 'Pas de connexion au serveur.'; });
  }
  if ($('rejoindre')) $('rejoindre').onsubmit = rejoindre;

  if ($('prof')) (function () {   // page des enseignants seulement
  // ---------- enseignant : préparation ----------
  var choixChap = $('chapitre');
  function chapitre() { return DONNEES.chapitres[+choixChap.value] || null; }
  function majParties() { cases($('parties'), chapitre(), 'cf-p'); }
  // niveau : ne garde dans la liste que ses chapitres (le dernier par défaut)
  function pNiveau(n) {
    var l = indices(n);
    choixChap.innerHTML = l.map(function (i) {
      return '<option value="' + i + '">' + esc(DONNEES.chapitres[i].titre) + '</option>';
    }).join('');
    if (l.length) choixChap.value = String(l[l.length - 1]);
    majParties();
  }
  radios($('p-niveaux'), 'cf-p-niv', NIVEAUX.map(function (n) { return [n, n]; }), NIV, function (n) {
    ecrire('fdm-cartes-flash:niveau', n);
    pNiveau(n);
    majApercu();
  });
  pNiveau(NIV);
  choixChap.onchange = function () { majParties(); majApercu(); };
  $('tout').onclick = function () { $('parties').querySelectorAll('input').forEach(function (x) { x.checked = true; }); majApercu(); };
  $('rien').onclick = function () { $('parties').querySelectorAll('input').forEach(function (x) { x.checked = false; }); majApercu(); };
  $('parties').onchange = majApercu;
  R.querySelectorAll('input[name="cf-n"]').forEach(function (x) { x.onchange = majApercu; });
  function choix(nom) { var x = R.querySelector('input[name="cf-' + nom + '"]:checked'); return x ? x.value : ''; }
  function partiesCochees() {
    return Array.prototype.map.call($('parties').querySelectorAll('input:checked'), function (x) { return +x.value; });
  }

  // ---------- cartes d'un chapitre (lues dans sa page cartes.html) ----------
  var GENRES = {cours: 'Cours', methode: 'Méthode', exo: 'Exercice'};
  var CARTES_PAGE = {};   // page -> promesse de [{id, suf, p, g, n, q, r}]
  function suffixe(id) { return id.slice(id.lastIndexOf('-') + 1); }
  function chargerCartes(page) {
    if (CARTES_PAGE[page]) return CARTES_PAGE[page];
    var adresse = new URL(page + '/cartes.html', location.href);
    CARTES_PAGE[page] = fetch(adresse.href).then(function (r) {
      if (!r.ok) throw new Error('page des cartes introuvable');
      return r.text();
    }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html');
      doc.querySelectorAll('#fc-cartes img[src]').forEach(function (im) {   // figures : fig/… à côté de la page
        im.setAttribute('src', new URL(im.getAttribute('src'), adresse).href);
      });
      return Array.prototype.map.call(doc.querySelectorAll('#fc-cartes article'), function (a) {
        return {id: a.dataset.id, suf: suffixe(a.dataset.id), p: +a.dataset.p, g: a.dataset.g, n: +a.dataset.n,
                q: a.querySelector('.q').innerHTML, r: a.querySelector('.r').innerHTML};
      });
    });
    CARTES_PAGE[page].catch(function () { delete CARTES_PAGE[page]; });
    return CARTES_PAGE[page];
  }

  // ---------- difficulté : niveau visé (1 à 4) pour chaque cinquième de la série ----------
  // (5 questions : un niveau par question ; 10 : chaque niveau deux fois) ; choix gardé dans ce navigateur
  var PROFILS = {classique: [1, 1, 2, 3, 4], facile: [1, 1, 2, 2, 3], difficile: [1, 2, 3, 3, 4]};
  var DIFF = lire('fdm-cartes-flash:difficulte') || {};
  if (!PROFILS[DIFF.mode] && DIFF.mode !== 'perso') DIFF.mode = 'classique';
  function persoValide(l) {
    return Array.isArray(l) && l.length === 5 && l.every(function (x) { return x >= 1 && x <= 4 && x === Math.round(x); });
  }
  if (!persoValide(DIFF.perso)) DIFF.perso = [1, 1, 2, 3, 4];
  function profilChoisi() { return DIFF.mode === 'perso' ? DIFF.perso : PROFILS[DIFF.mode]; }
  function vise(i, n) { return profilChoisi()[Math.min(4, Math.floor(i * 5 / n))]; }
  function majDifficulte() {
    R.querySelectorAll('input[name="cf-d"]').forEach(function (x) { x.checked = x.value === DIFF.mode; });
    $('perso').hidden = DIFF.mode !== 'perso';
    $('perso').querySelectorAll('input').forEach(function (x, k) { x.value = DIFF.perso[k]; });
    $('profil').textContent = 'Niveaux visés, de la première à la dernière question : ' + profilChoisi().join(' ') +
      ' (1 : le plus simple, 4 : le plus difficile ; pour 10 questions, chaque niveau compte deux fois).';
  }
  R.querySelectorAll('input[name="cf-d"]').forEach(function (x) {
    x.onchange = function () {
      DIFF.mode = x.value; ecrire('fdm-cartes-flash:difficulte', DIFF); majDifficulte(); majApercu();
    };
  });
  $('perso').oninput = function () {
    var l = Array.prototype.map.call($('perso').querySelectorAll('input'), function (x) { return +x.value; });
    if (!persoValide(l)) { $('profil').textContent = 'Chaque niveau est un nombre entier de 1 à 4.'; return; }
    DIFF.perso = l; ecrire('fdm-cartes-flash:difficulte', DIFF);
    $('profil').textContent = 'Niveaux visés, de la première à la dernière question : ' + l.join(' ') + '.';
    majApercu();
  };
  majDifficulte();

  // ---------- tirage de la série commune (même esprit que cartes.js, sans historique) ----------
  // Niveau relatif aux parties cochées : le niveau visé est plafonné au plus haut niveau de ces
  // parties (premières parties d'un chapitre : peu ou pas de niveau 4). Les places les plus
  // difficiles sont tirées d'abord, quand tous les genres sont encore libres : elles prennent les
  // cartes les plus difficiles, quel que soit leur genre. Série rangée ensuite par niveau croissant.
  function plafond(pool) {
    return pool.reduce(function (m, c) { return Math.max(m, c.n); }, 1);
  }
  function ecart(c, v, max) { return Math.abs(c.n - Math.min(v, max)); }
  function tirage(cartes, parties, n) {
    var pool = cartes.filter(function (c) { return parties.indexOf(c.p) >= 0; }), max = plafond(pool);
    n = Math.min(n, pool.length);
    var o = ['cours', 'methode', 'exo'], q = {}, rang = Math.floor(Math.random() * 3);
    o.forEach(function (g) { q[g] = Math.floor(n / 3); });
    for (var k = 0; k < n - 3 * Math.floor(n / 3); k++) q[o[(rang + k) % 3]]++;
    var prises = {}, parPartie = {}, serie = [], places = [];
    for (var j = 0; j < n; j++) places.push(j);
    places.sort(function (a, b) { return vise(b, n) - vise(a, n) || b - a; });   // la plus difficile d'abord
    for (var t = 0; t < n; t++) {
      var v = vise(places[t], n), meilleure = null, mn = -1e9;
      pool.forEach(function (c) {
        if (prises[c.id]) return;
        var x = -3 * ecart(c, v, max) + (q[c.g] > 0 ? 3 : -3) - 1.2 * (parPartie[c.p] || 0) + Math.random() * 1.2;
        if (x > mn) { mn = x; meilleure = c; }
      });
      prises[meilleure.id] = 1; q[meilleure.g]--; parPartie[meilleure.p] = (parPartie[meilleure.p] || 0) + 1;
      serie.push(meilleure);
    }
    serie.sort(function (a, b) { return a.n - b.n; });   // tri stable : ordre du tirage à niveau égal
    return {serie: serie, pool: pool};
  }
  var TIRAGE = null;   // {cle, cartes: [...], pool, ecartees: {id: 1}}
  function ligneApercu(x, k) {
    return '<li><span class="cf-etiquette">' + (GENRES[x.g] || '') + ' · partie ' + ROMAINS[x.p] + ' · niveau ' + x.n +
      '</span> <button type="button" class="cf-mini" data-k="' + k + '">Remplacer</button>' +
      '<div class="cf-q-texte">' + x.q + '</div></li>';
  }
  function afficherApercu() {
    $('apercu').innerHTML = TIRAGE.cartes.map(ligneApercu).join('');
  }
  // « Remplacer » : une autre carte des mêmes parties, de préférence du même genre et du niveau visé à
  // cette place ; la carte écartée ne revient pas avant un nouveau tirage
  function remplacer(k) {
    var T = TIRAGE, ancienne = T.cartes[k], v = vise(k, T.cartes.length), max = plafond(T.pool), dans = {}, parPartie = {};
    T.ecartees[ancienne.id] = 1;
    T.cartes.forEach(function (c) { dans[c.id] = 1; parPartie[c.p] = (parPartie[c.p] || 0) + 1; });
    var meilleure = null, mn = -1e9;
    T.pool.forEach(function (c) {
      if (dans[c.id] || T.ecartees[c.id]) return;
      var x = -3 * ecart(c, v, max) + (c.g === ancienne.g ? 3 : 0) - 1.2 * (parPartie[c.p] || 0) + Math.random() * 1.2;
      if (x > mn) { mn = x; meilleure = c; }
    });
    if (!meilleure) { $('apercu-msg').textContent = 'Plus d’autre carte dans ces parties : faire un autre tirage.'; return; }
    T.cartes[k] = meilleure;
    $('apercu-msg').textContent = '';
    afficherApercu();
    var b = $('apercu').querySelector('button[data-k="' + k + '"]');
    if (b) b.focus();
  }
  $('apercu').onclick = function (e) {
    var b = e.target.closest('button[data-k]');
    if (b && TIRAGE) remplacer(+b.dataset.k);
  };
  function majApercu() {
    var c = chapitre(), parties = partiesCochees(), n = +(choix('n') || 5), z = $('apercu');
    TIRAGE = null;
    if (!c || !parties.length) { z.innerHTML = ''; $('apercu-msg').textContent = ''; return; }
    var cle = c.page + '|' + parties.join(',') + '|' + n;
    $('apercu-msg').textContent = 'Tirage de la série…';
    chargerCartes(c.page).then(function (cartes) {
      if (cle !== chapitre().page + '|' + partiesCochees().join(',') + '|' + (+(choix('n') || 5))) return;   // réglages changés entre-temps
      var t = tirage(cartes, parties, n);
      TIRAGE = {cle: cle, cartes: t.serie, pool: t.pool, ecartees: {}};
      afficherApercu();
      $('apercu-msg').textContent = t.serie.length < n ? 'Seulement ' + t.serie.length + ' cartes dans ces parties.' : '';
    }).catch(function () { $('apercu-msg').textContent = 'Impossible de lire les cartes du chapitre.'; });
  }
  $('retirer').onclick = majApercu;

  // ---------- prénoms des élèves : Mes classes (espace ouvert dans ce navigateur), sinon fichier ----------
  // Mes classes (mes-classes.js, fdm-mes-classes:v1) : {ens, eleves: {code: {prenom, nom}}} ; fichier chargé
  // (fichier de Mes classes ou tableau-de-bord.json de eleves.py), gardé dans ce navigateur : il complète.
  // Rien n'est envoyé : le serveur ne renvoie que des codes.
  var FICHIER = lire('fdm-cartes-flash:eleves') || null, ELEVES = null, NB_MES_CLASSES = 0;
  function mesClasses() {
    var o = lire('fdm-mes-classes:v1'), l = [];
    if (o && o.eleves) Object.keys(o.eleves).forEach(function (code) {
      var e = o.eleves[code] || {};
      if (e.prenom) l.push({code: code, prenom: String(e.prenom), initiale: String(e.nom || '').slice(0, 1).toUpperCase(), classe: ''});
    });
    return l;
  }
  function majFichier() {
    var l = mesClasses(), vus = {};
    NB_MES_CLASSES = l.length;
    l.forEach(function (e) { vus[e.code] = 1; });
    var plus = FICHIER ? FICHIER.eleves.filter(function (e) { return !vus[e.code]; }) : [];
    l = l.concat(plus);
    ELEVES = l.length ? {eleves: l} : null;
    var t = [];
    if (NB_MES_CLASSES) t.push('Prénoms de Mes classes : ' + NB_MES_CLASSES + ' élève' + (NB_MES_CLASSES > 1 ? 's' : '') + '.');
    if (FICHIER) t.push('Fichier chargé : ' + FICHIER.eleves.length + ' élève' + (FICHIER.eleves.length > 1 ? 's' : '') +
      (FICHIER.classes && FICHIER.classes.length ? ' (' + FICHIER.classes.join(', ') + ')' : '') +
      (plus.length < FICHIER.eleves.length ? ', dont ' + plus.length + ' en plus de Mes classes' : '') + '.');
    $('fichier-etat').textContent = t.length ? t.join(' ') + ' Sur cet ordinateur seulement.'
      : 'Pas de prénoms : les élèves apparaîtront comme « Élève 1 », « Élève 2 »…';
    $('oublier').hidden = !FICHIER;
  }
  $('fichier').onchange = function () {
    var f = this.files[0];
    if (!f) return;
    var lecteur = new FileReader();
    lecteur.onload = function () {
      try {
        var d = JSON.parse(lecteur.result);
        if (!d || !Array.isArray(d.eleves)) throw new Error();
        FICHIER = {eleves: d.eleves.filter(function (e) { return e && e.code && e.prenom; }).map(function (e) {
          return {code: String(e.code), prenom: String(e.prenom), initiale: String(e.initiale || ''), classe: String(e.classe || '')};
        })};
        FICHIER.classes = FICHIER.eleves.map(function (e) { return e.classe; })
          .filter(function (c, i, a) { return c && a.indexOf(c) === i; }).sort();
        ecrire('fdm-cartes-flash:eleves', FICHIER);
      } catch (e) { $('fichier-etat').textContent = 'Fichier illisible : prendre le fichier de Mes classes ou tableau-de-bord.json.'; return; }
      majFichier();
    };
    lecteur.readAsText(f);
    this.value = '';
  };
  $('oublier').onclick = function () { FICHIER = null; ecrire('fdm-cartes-flash:eleves', null); majFichier(); };
  majFichier();
  window.addEventListener('storage', function (e) { if (e.key === 'fdm-mes-classes:v1') majFichier(); });

  // ---------- enseignant : série en cours ----------
  var SERIE = lire('fdm-cartes-flash:serie'), tic = null;
  $('lancer').onclick = function () {
    var c = chapitre(), msg = $('lancer-msg');
    var parties = partiesCochees();
    if (!c) return;
    if (!parties.length) { msg.textContent = 'Choisir au moins une partie.'; return; }
    if (!API) { msg.textContent = 'Les séries en classe ne sont pas disponibles sur cette version du site.'; return; }
    var reglages = {page: c.page, parties: parties.join(','), n: choix('n') || '5', t: choix('t') || '1'};
    if (!TIRAGE || TIRAGE.cle !== c.page + '|' + reglages.parties + '|' + reglages.n) {
      msg.textContent = 'Tirage de la série en cours, réessayer dans un instant.';
      return;
    }
    var cartes = TIRAGE.cartes.map(function (x) { return x.suf; });
    if (!cartes.length) { msg.textContent = 'Aucune carte dans ces parties.'; return; }
    msg.textContent = 'Ouverture de la série…';
    fetch(API, {method: 'POST', body: new URLSearchParams({action: 'ouvrir', page: reglages.page,
                                                          parties: reglages.parties, n: reglages.n, t: reglages.t,
                                                          cartes: cartes.join(',')})})
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) { msg.textContent = 'Impossible d’ouvrir la série : ' + j.erreur + '.'; return; }
        msg.textContent = '';
        SERIE = {code: j.code, secret: j.secret, page: reglages.page, parties: reglages.parties,
                 n: cartes.length, t: +reglages.t, titre: c.titre, niveau: c.niveau, debut: Date.now(),
                 toutes: parties.length === c.parties.length, cartes: cartes, ferme: false};
        ecrire('fdm-cartes-flash:serie', SERIE);
        mesurer('série en classe ouverte', {page: SERIE.page, questions: SERIE.n});
        afficherSerie();
      }).catch(function () { msg.textContent = 'Pas de connexion au serveur.'; });
  };

  function afficherSerie() {
    var actif = !!SERIE && Date.now() - SERIE.debut < 6 * 3600e3;
    if (!actif) { SERIE = null; ecrire('fdm-cartes-flash:serie', null); }
    $('preparer').hidden = actif;
    $('tableau').hidden = !actif;
    arreter();
    if (!actif) { majApercu(); return; }
    var parties = SERIE.parties.split(',').map(function (p) { return ROMAINS[+p]; }).join(', ');
    $('titre').textContent = SERIE.niveau + ' — ' + SERIE.titre;
    $('reglages').textContent = (SERIE.toutes ? 'Toutes les parties' : 'Parties ' + parties) + ' ; ' + SERIE.n + ' questions ; ' +
      (SERIE.t ? 'temps limité (' + SERIE.n + ' min)' : 'sans limite de temps') + '.';
    $('code-grand').textContent = SERIE.code;
    $('adresse').textContent = location.host + location.pathname.replace(/[^/]*$/, '') + 'cartes-flash.html';
    $('suivi').hidden = !!SERIE.ferme; $('debrief').hidden = !SERIE.ferme;
    $('terminer').hidden = !!SERIE.ferme;
    $('enonces-cacher').hidden = !!SERIE.ferme;
    if (SERIE.ferme) { debriefer(); return; }
    enonces();
    $('vue').innerHTML = '<p class="cf-attente">En attente des élèves…</p>';
    relever();
    tic = setInterval(function () { if (!document.hidden) relever(); }, 4000);
  }
  function arreter() { if (tic) { clearInterval(tic); tic = null; } }
  $('nouvelle').onclick = function () { SERIE = null; ecrire('fdm-cartes-flash:serie', null); afficherSerie(); };

  // ---------- terminer la série (un clic, sans confirmation) ----------
  $('terminer').onclick = function () {
    if (!SERIE) return;
    $('etat').textContent = 'Fermeture de la série…';
    fetch(API, {method: 'POST', body: new URLSearchParams({action: 'fermer', serie: SERIE.code, secret: SERIE.secret})})
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok && j.erreur !== 'série inconnue ou terminée') {
          $('etat').textContent = 'Impossible de terminer la série : ' + j.erreur + '.';
          return;
        }
        SERIE.ferme = true; ecrire('fdm-cartes-flash:serie', SERIE);
        mesurer('série en classe terminée', {page: SERIE.page, questions: SERIE.n});
        $('etat').textContent = '';
        afficherSerie();
      }).catch(function () { $('etat').textContent = 'Pas de connexion au serveur.'; });
  };

  // ---------- débriefing : chaque question, son pourcentage de réussite, réponse repliée ----------
  var ouvertes = {};
  function debriefer() {
    var z = $('questions');
    if (!SERIE.cartes) {
      $('debrief-resume').innerHTML = '';
      z.innerHTML = '<p class="cf-attente">Série lancée avant la série commune : pas de débriefing question par question.</p>';
      return;
    }
    $('debrief-msg').textContent = 'Chargement des résultats…';
    Promise.all([chargerCartes(SERIE.page),
                 fetch(API + '?serie=' + encodeURIComponent(SERIE.code) + '&secret=' + encodeURIComponent(SERIE.secret))
                   .then(function (r) { return r.json(); })])
      .then(function (t) { montrerDebrief(t[0], t[1]); })
      .catch(function () { $('debrief-msg').textContent = 'Pas de connexion au serveur ou cartes introuvables.'; });
  }
  function montrerDebrief(cartes, j) {
    if (!j.ok) {
      $('debrief-msg').textContent = j.erreur === 'série inconnue ou terminée'
        ? 'Les résultats de cette série ne sont plus sur le serveur (une série dure 6 heures).' : 'Erreur : ' + j.erreur;
      return;
    }
    $('debrief-msg').textContent = '';
    var parSuf = {};
    cartes.forEach(function (c) { parSuf[c.suf] = c; });
    var finis = (j.eleves || []).filter(function (e) { return e.etat === 'finie'; });
    var lignes = SERIE.cartes.map(function (suf, k) {
      var justes = 0, faux = 0, vides = 0;
      finis.forEach(function (e) {
        var x = (e.reponses || '').charAt(k);
        if (x === '1') justes++; else if (x === '0') faux++; else if (e.reponses) vides++;
      });
      return {k: k, c: parSuf[suf], justes: justes, faux: faux, vides: vides,
              taux: justes + faux ? justes / (justes + faux) : -1};
    });
    var q = 0, ok = 0;
    finis.forEach(function (e) { q += e.questions; ok += e.justes; });
    $('debrief-resume').innerHTML = '<div><strong>' + finis.length + '</strong> ' +
      (finis.length > 1 ? 'élèves ont terminé' : 'élève a terminé') + '</div>' +
      (q ? '<div><strong>' + Math.round(100 * ok / q) + '&nbsp;%</strong> de réussite de la classe</div>' : '');
    if (choix('ordre') === 'taux') lignes.sort(function (a, b) { return (a.taux < 0 ? 2 : a.taux) - (b.taux < 0 ? 2 : b.taux) || a.k - b.k; });
    $('questions').innerHTML = lignes.map(function (l) {
      var pc = l.taux < 0 ? null : Math.round(100 * l.taux);
      var classe = pc === null ? '' : pc < 50 ? ' bas' : pc < 75 ? ' moyen' : ' haut';
      var detail = l.justes + l.faux ? l.justes + ' sur ' + (l.justes + l.faux) : 'aucune réponse';
      if (l.vides) detail += ' ; ' + l.vides + ' sans réponse (temps écoulé)';
      return '<li class="cf-q' + classe + '" data-k="' + l.k + '"><div class="cf-q-tete"><span class="cf-q-num">Question ' + (l.k + 1) +
        '</span>' + (l.c ? '<span class="cf-etiquette">' + (GENRES[l.c.g] || '') + '</span>' : '') +
        '<span class="cf-q-taux">' + (pc === null ? '—' : pc + '&nbsp;%') + '</span><span class="cf-doux">' + detail + '</span></div>' +
        '<div class="cf-barre"><span style="width:' + (pc || 0) + '%"></span></div>' +
        (l.c ? '<div class="cf-q-texte">' + l.c.q + '</div><button type="button" class="cf-bouton second cf-voir">' +
               (ouvertes[l.k] ? 'Cacher la réponse' : 'Voir la réponse') + '</button>' +
               '<div class="cf-q-rep"' + (ouvertes[l.k] ? '' : ' hidden') + '>' + l.c.r + '</div>'
             : '<p class="cf-doux">Carte retirée du site depuis le lancement de la série.</p>') + '</li>';
    }).join('');
  }
  $('questions').onclick = function (e) {
    var b = e.target.closest('.cf-voir');
    if (!b) return;
    var li = b.closest('.cf-q'), rep = li.querySelector('.cf-q-rep'), k = +li.dataset.k;
    rep.hidden = !rep.hidden; ouvertes[k] = !rep.hidden;
    b.textContent = rep.hidden ? 'Voir la réponse' : 'Cacher la réponse';
  };
  R.querySelectorAll('input[name="cf-ordre"]').forEach(function (x) { x.onchange = function () { if (SERIE) debriefer(); }; });
  $('actualiser').onclick = function () { if (SERIE) debriefer(); };
  // questions de la série à côté du code, sans les réponses : pour un élève sans téléphone
  function enonces() {
    var z = $('enonces-liste');
    $('enonces').hidden = !SERIE.cartes || !!lire('fdm-cartes-flash:sans-enonces');
    $('suivi').classList.toggle('seul', $('enonces').hidden);
    $('enonces-cacher').hidden = !SERIE.cartes;
    $('enonces-cacher').textContent = $('enonces').hidden ? 'Montrer les questions' : 'Masquer les questions';
    z.innerHTML = '';
    if (!SERIE.cartes) return;
    var code = SERIE.code;
    chargerCartes(SERIE.page).then(function (cartes) {
      if (!SERIE || SERIE.code !== code) return;
      var parSuf = {};
      cartes.forEach(function (c) { parSuf[c.suf] = c; });
      z.innerHTML = SERIE.cartes.map(function (suf) {
        return '<li><div class="cf-q-texte">' + (parSuf[suf] ? parSuf[suf].q : '(carte retirée du site)') + '</div></li>';
      }).join('');
    }).catch(function () { z.innerHTML = '<li>Impossible de lire les cartes du chapitre.</li>'; });
  }
  $('enonces-cacher').onclick = function () {
    var cache = !$('enonces').hidden;
    $('enonces').hidden = cache;
    $('suivi').classList.toggle('seul', cache);
    ecrire('fdm-cartes-flash:sans-enonces', cache ? 1 : null);
    this.textContent = cache ? 'Montrer les questions' : 'Masquer les questions';
  };
  $('plein').onclick = function () {
    var z = $('tableau');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (z.requestFullscreen) z.requestFullscreen();
  };
  document.addEventListener('fullscreenchange', function () {
    $('plein').textContent = document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran';
  });

  // noms : prénom (avec l'initiale du nom si deux prénoms identiques dans le fichier)
  function nomEleve(code) {
    if (!ELEVES) return null;
    var e = ELEVES.eleves.filter(function (x) { return x.code === code; })[0];
    if (!e) return null;
    var memes = ELEVES.eleves.filter(function (x) { return x.prenom === e.prenom; }).length;
    return e.prenom + (memes > 1 && e.initiale ? ' ' + e.initiale + '.' : '');
  }
  function relever() {
    if (!SERIE) return;
    fetch(API + '?serie=' + encodeURIComponent(SERIE.code) + '&secret=' + encodeURIComponent(SERIE.secret))
      .then(function (r) { return r.json(); }).then(function (j) {
        if (j.ok && j.ferme && !SERIE.ferme) {   // terminée depuis un autre onglet
          SERIE.ferme = true; ecrire('fdm-cartes-flash:serie', SERIE); afficherSerie(); return;
        }
        if (!j.ok) {
          $('vue').innerHTML = '<p class="cf-attente">' + (j.erreur === 'série inconnue ou terminée'
            ? 'Série terminée (une série dure 6 heures).' : 'Erreur : ' + esc(j.erreur)) + '</p>';
          arreter();
          return;
        }
        montrer(j.eleves || []);
      }).catch(function () { $('etat').textContent = 'Connexion perdue, nouvel essai dans quelques secondes…'; });
  }
  function montrer(eleves) {
    $('etat').textContent = '';
    eleves.sort(function (a, b) { return a.debut - b.debut; });
    var anonymes = {}, n = 0;
    eleves.forEach(function (e) {
      e.nom = e.eleve ? nomEleve(e.eleve) : null;
      if (!e.nom) {
        var cle = e.eleve || e.anonyme;
        if (!anonymes[cle]) anonymes[cle] = ++n;
        e.nom = 'Élève ' + anonymes[cle];
      }
    });
    var finis = eleves.filter(function (e) { return e.etat === 'finie'; })
      .sort(function (a, b) { return a.fin - b.fin; });
    var enCours = eleves.filter(function (e) { return e.etat !== 'finie'; });
    var q = 0, ok = 0;
    finis.forEach(function (e) { q += e.questions; ok += e.justes; });
    var h = '<div class="cf-compteurs"><div><strong>' + finis.length + '</strong> ' +
      (finis.length > 1 ? 'ont terminé' : 'a terminé') + '</div><div><strong>' + enCours.length + '</strong> en cours</div>' +
      (q ? '<div><strong>' + Math.round(100 * ok / q) + '&nbsp;%</strong> de réussite de la classe</div>' : '') + '</div>';
    if (finis.length) h += '<h3>Ont terminé</h3><ul class="cf-noms">' + finis.map(function (e) {
      return '<li class="fini">' + esc(e.nom) + '</li>'; }).join('') + '</ul>';
    if (enCours.length) h += '<h3>En cours</h3><ul class="cf-noms">' + enCours.map(function (e) {
      return '<li>' + esc(e.nom) + '</li>'; }).join('') + '</ul>';
    if (!eleves.length) h = '<p class="cf-attente">En attente des élèves…</p>';
    $('vue').innerHTML = h;
  }

  // ---------- lien du mode présentateur (presentateur.js) ----------
  // cartes-flash-enseignants.html#chapitre=<adresse du chapitre>&parties=1,2,3 : chapitre choisi, ces parties cochées ; une série terminée laisse place à la préparation
  // (une série encore ouverte reste affichée : « Nouvelle série » pour la quitter).
  (function preselection() {
    var h = location.hash.slice(1);
    if (!/(^|&)chapitre=/.test(h)) return;
    var q = new URLSearchParams(h), k = -1;
    history.replaceState(null, '', location.pathname + location.search);
    DONNEES.chapitres.forEach(function (c, i) { if (c.page === q.get('chapitre')) k = i; });
    if (k < 0) return;
    var n = DONNEES.chapitres[k].niveau, r = R.querySelector('input[name="cf-p-niv"][value="' + n + '"]');
    if (r) r.checked = true;
    pNiveau(n);
    choixChap.value = k;
    majParties();
    var l = (q.get('parties') || '').split(',').map(Number), cases = $('parties').querySelectorAll('input');
    if ([].some.call(cases, function (x) { return l.indexOf(+x.value) >= 0; })) {
      cases.forEach(function (x) { x.checked = l.indexOf(+x.value) >= 0; });
    }
    if (SERIE && SERIE.ferme) { SERIE = null; ecrire('fdm-cartes-flash:serie', null); }
    mesurer('cartes flash depuis le cours', {page: q.get('chapitre'), parties: l.join(',')});
  })();
  afficherSerie();
  })();
})();
