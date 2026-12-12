/* Mesure d'audience du site « Faire des maths » (Umami Cloud, sans cookies) : chargé
   par toutes les pages, en defer, juste avant umami.js (site_commun.SCRIPT_COMPTEUR).
   En parallèle depuis décembre 2026 : mesure maison sur le serveur du site (attribut
   data-api ; compteurs du jour et échantillon de sessions riches, voir plus bas et
   scripts/api/src/audience.js). « ouverture corrigé » et « pdf » ne vont plus qu'à elle.
   Rien de personnel n'est envoyé : ni code ni prénom du mode élève, ni texte libre
   (question à l'IA, suggestion, recherche dans l'index) ; seulement des pages, des
   numéros d'exercice ou de méthode et des identifiants d'exercice (% exo: …).

   Profil des visites (étiquette « tag » d'Umami, filtre du tableau de bord) :
   « élève » quand le mode élève est actif sur l'appareil (lien personnel de l'ENT),
   « visiteur » sinon (élèves sans lien personnel compris).
   Visites du professeur : ouvrir une fois https://faire-des-maths.fr/#sans-mesure sur
   chacun de ses appareils (et navigateurs) ; #avec-mesure rétablit la mesure.

   Événements (nom : données)
   - pdf, tex : fichier (lien ouvert depuis le site) ; word, libreoffice : fichier (.docx,
     .odt de « Pour les enseignants », scripts/tex2office.py) ; anki : fichier (paquet de cartes
     flash téléchargé, .apkg ou .txt : page du chapitre, du niveau, des cartes)
   - ouverture AVJ, ouverture corrigé, ouverture fiche, ouverture réponses,
     ouverture IA : page, ancre (methode-N, exercice-N), exo (identifiant), methode
     (identifiant stable « % methode: », dans une méthode du cours : classement des
     méthodes tous chapitres confondus)
   - ouverture vidéo : page, ancre (methode-N), methode (capsule dépliée par le bouton
     « Vidéo » du bandeau, envoyé par video.js)
   - exercice fait : page, ancre, exo (bouton marteau)
   - question IA : ia, page, ancre, exo, methode ; sur « Se tester » : exercice (n° du DS blanc)
   - DS blanc commencé : page ; bilan Se tester : page, questions (réussies/total),
     acquises, travail (méthodes à retravailler) ; retravailler : page, methode, lien
     (envoyés par se-tester.js)
   - série commencée : page, questions, chrono, parties ; série finie : page, score,
     questions, chrono, parties, temps (fini, écoulé) ; cartes revues : page, cartes ;
     retravailler : page, lien (envoyés par cartes.js, page « Cartes flash ») ;
     série en classe ouverte, série en classe terminée : page, questions (cartes-flash.js)
   - diaporama : page, progression (25, 50, 75, 100 %)
   - merci : page ; suggestion envoyée : niveau (envoyé par suggestions.js)
   - mode présentateur : page, type (cours, exercices), largeur, corrige ;
     fin présentateur : page, minutes, corrections, outils (envoyés par presentateur.js)
   - index : volet (méthodes, thématique), entree
   - connexion élève : moyen (caméra, photo, code tapé, code créé), resultat (ok, code
     inconnu, code mal formé, QR code enseignant, QR code étranger…) ; caméra refusée ;
     code élève créé : resultat ; déconnexion élève : depuis (connexion, bandeau, menu) ;
     déconnexion enseignant : depuis (menu du compte, eleve.js)
     (connexion.js, eleve.js)
   - tableau de bord : etat (non connecté, élève suivi, élève libre), chapitres,
     retravailler (nombre de méthodes), exercices (tranche : 0, 1-9, 10-29, 30-99, 100+) ;
     tableau de bord lien : lien (méthode, chapitre, DS blanc, cartes flash), bloc ;
     code élève supprimé (élève libre) : resultat (tableau-de-bord.js)
   - Mes classes (mes-classes.js) : espace enseignant créé : resultat ; espace enseignant
     ouvert : moyen (QR code, fichier, identifiant, navigateur), resultat, classes ; classe
     créée : resultat, eleves, liste (oui, non), bonus ; élèves ajoutés : resultat, eleves ;
     bonus réglé : bonus ; étiquettes imprimées : eleves ; fichier enseignant enregistré ;
     liste des élèves exportée ; bilan de classe exporté : periode (toute, réglée)
   Jamais d'identifiant d'enseignant, de code d'élève, de nom ni de prénom. */
(function () {
  'use strict';
  try {
    if (location.hash === '#sans-mesure') localStorage.setItem('umami.disabled', '1');
    if (location.hash === '#avec-mesure') localStorage.removeItem('umami.disabled');
  } catch (e) {}

  function estEleve() {
    if (/(^|[#&])eleve=/.test(location.hash)) return true;
    try { var o = JSON.parse(localStorage.getItem('fdm-eleve:v1')); return !!(o && o.code); }
    catch (e) { return false; }
  }
  var u = document.querySelector('script[data-website-id]');
  if (u) u.setAttribute('data-tag', estEleve() ? 'élève' : 'visiteur');

  function page() { return location.pathname.replace(/index\.html$/, ''); }

  // ---------- mesure maison (Worker fdm-api, scripts/api/src/audience.js) ----------
  // Compteurs du jour : une page vue, un événement = un envoi (sendBeacon), sans
  // identifiant. Première page d'un onglet = nouvelle visite : provenance (domaine
  // seulement), n-ième visite de l'appareil (simple nombre gardé dans localStorage,
  // fdm-visites:v1). Journal de la session (sessionStorage, effacé à la fermeture de
  // l'onglet) : envoyé seulement si la session devient riche (SEUIL_ACTIONS pages et
  // événements, ou SEUIL_DUREE), puis complété au fil de la visite.
  var SEUIL_ACTIONS = 5, SEUIL_DUREE = 300000, ENTREES_MAX = 200;
  // événements les plus nombreux, comptés seulement ici (limite mensuelle d'Umami)
  var HORS_UMAMI = {'ouverture corrigé': 1, 'pdf': 1};
  var M = (function () {
    var s = document.currentScript, api = s && s.getAttribute('data-api');
    var essai = false;
    try { essai = localStorage.getItem('fdm-mesure-essai') === '1'; } catch (e) {}
    if (!api || !(essai || /^(www\.)?faire-des-maths\.fr$|^faire-des-maths\.forge\.apps\.education\.fr$/
        .test(location.hostname))) return null;
    try { if (localStorage.getItem('umami.disabled')) return null; } catch (e) { return null; }
    return {api: api, prof: estEleve() ? 'e' : 'v'};
  })();
  var S = null, minuterie = 0;

  function envoyerBeacon(params) {
    var corps = new URLSearchParams(params);
    try { if (navigator.sendBeacon && navigator.sendBeacon(M.api, corps)) return; } catch (e) {}
    try { fetch(M.api, {method: 'POST', body: corps, keepalive: true}).catch(function () {}); } catch (e) {}
  }
  function garderS() { try { sessionStorage.setItem('fdm-session:v1', JSON.stringify(S)); } catch (e) {} }
  function duree() { return Date.now() - S.debut; }
  function riche() {
    return S.j.length >= SEUIL_ACTIONS || (duree() >= SEUIL_DUREE && document.visibilityState === 'visible');
  }
  function paramsSession(entrees) {
    return {action: 'session', id: S.id, prof: M.prof, debut: S.debut, vis: S.vis, tact: S.tact,
            ref: S.ref, utm: S.utm, entrees: JSON.stringify(entrees)};
  }
  // envoie les entrées pas encore envoyées ; beacon : la page se ferme ou passe à l'arrière-plan
  function envoyerSession(beacon) {
    clearTimeout(minuterie);
    if (!S || S.etat === 'refusee' || S.etat === 'pleine' || S.attente) return;
    if (!S.riche && !(S.riche = riche())) { garderS(); return; }
    var n = S.j.length, entrees = S.j.slice(S.envoye);
    if (!entrees.length && S.etat) return;
    if (beacon) { envoyerBeacon(paramsSession(entrees)); S.envoye = n; garderS(); return; }
    S.attente = true;
    fetch(M.api, {method: 'POST', body: new URLSearchParams(paramsSession(entrees)), keepalive: true})
      .then(function (r) { return r.json(); }).then(function (r) {
        S.attente = false;
        if (r.ok && r.garde === false) S.etat = 'refusee';
        else if (r.ok) { S.envoye = n; S.etat = r.plein ? 'pleine' : 'gardee'; }
        garderS();
      }).catch(function () { S.attente = false; });
  }
  function noter(entree) {
    if (!M || !S || S.j.length >= ENTREES_MAX) return;
    entree.unshift(Math.round(duree() / 1000));
    S.j.push(entree);
    garderS();
    if (S.etat !== 'refusee') { clearTimeout(minuterie); minuterie = setTimeout(envoyerSession, 8000); }
  }
  // clé du compteur d'un événement : fichier, ou page#ancre, et le détail utile
  function detailEvt(nom, d) {
    if (!d) return '';
    if (d.fichier) return d.fichier;
    var x = (d.page || '') + (d.ancre ? '#' + d.ancre : '');
    var plus = nom === 'diaporama' ? d.progression + ' %' : nom === 'index' ? d.entree :
               nom === 'question IA' ? d.ia : /^connexion|^code élève|^déconnexion/.test(nom) ?
               [d.moyen, d.resultat, d.depuis].filter(Boolean).join(' / ') : '';
    return (x + (plus ? ' ' + plus : '')).trim();
  }
  function maison(nom, donnees) {
    if (!M) return;
    envoyerBeacon({action: 'mesure', k: 'evt', page: page(), nom: nom, d: detailEvt(nom, donnees), prof: M.prof});
    var d = {};
    for (var c in (donnees || {})) if (!(c === 'page' && donnees[c] === page())) d[c] = donnees[c];
    noter([page(), nom, d]);
  }
  if (M) {
    try { S = JSON.parse(sessionStorage.getItem('fdm-session:v1')); } catch (e) { S = null; }
    var nouvelle = !(S && S.id && S.j);
    if (nouvelle) {
      var vis = 1, ref = '', q = new URLSearchParams(location.search);
      try {
        var V = JSON.parse(localStorage.getItem('fdm-visites:v1')) || {};
        vis = (V.n || 0) + 1;
        localStorage.setItem('fdm-visites:v1', JSON.stringify({n: vis}));
      } catch (e) {}
      try {
        var h = new URL(document.referrer).hostname;
        if (h && h !== location.hostname) ref = h;
      } catch (e) {}
      var a = new Uint32Array(3);
      crypto.getRandomValues(a);
      S = {id: Array.prototype.map.call(a, function (x) { return x.toString(36); }).join('').slice(0, 20),
           debut: Date.now(), vis: vis, ref: ref, tact: navigator.maxTouchPoints > 1 ? 1 : 0,
           utm: [q.get('utm_medium'), q.get('utm_source')].filter(Boolean).join(' ').slice(0, 60),
           j: [], envoye: 0, etat: '', riche: false};
      while (S.id.length < 12) S.id += '0';
    }
    S.attente = false;
    var vue = {action: 'mesure', k: 'vue', page: page(), prof: M.prof};
    if (nouvelle) { vue.nv = 1; vue.ref = S.ref; vue.utm = S.utm; vue.vis = S.vis; vue.tact = S.tact; }
    envoyerBeacon(vue);
    noter([page()]);
    if (!S.riche) setTimeout(function () { envoyerSession(false); }, Math.max(0, SEUIL_DUREE - duree()) + 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') envoyerSession(true);
    });
    window.addEventListener('pagehide', function () { envoyerSession(true); });
  }

  // Umami ; un événement envoyé avant le chargement d'umami.js (tableau de bord, Mes
  // classes, dès la réponse du serveur) est réessayé pendant 10 secondes
  function umami(nom, donnees, essai) {
    if (window.umami && window.umami.track) window.umami.track(nom, donnees);
    else if ((essai || 0) < 20) setTimeout(function () { umami(nom, donnees, (essai || 0) + 1); }, 500);
  }
  function track(nom, donnees) {
    try { maison(nom, donnees); } catch (e) {}
    if (!HORS_UMAMI[nom]) umami(nom, donnees, 0);
  }
  window.umTrack = track;
  function texte(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; }

  // exercice (section.exo et son identifiant) ou méthode qui contient ou précède el
  function lieu(el) {
    var d = {page: page()}, exo = el.closest('section.exo');
    if (exo) {
      d.ancre = exo.id;
      var m = exo.querySelector('[data-exo]');
      if (m) d.exo = m.dataset.exo;
      return d;
    }
    var ancre = '';
    document.querySelectorAll('[id^="methode-"], [id^="exercice-"]').forEach(function (e) {
      if (/^(methode|exercice)-\d+$/.test(e.id) &&
          (el.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING)) ancre = e.id;
    });
    if (ancre) d.ancre = ancre;
    var meth = el.closest('[data-methode]');
    if (meth) d.methode = meth.getAttribute('data-methode');
    return d;
  }

  // clics : PDF, .tex, .docx et .odt, marteau, IA, cœur, index
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var a = t.closest('a[href]');
    if (a && /\.(pdf|tex|docx|odt)(#|$)/i.test(a.getAttribute('href'))) {
      var nom = a.getAttribute('href').split('#')[0];
      var ext = nom.split('.').pop().toLowerCase();
      track({tex: 'tex', docx: 'word', odt: 'libreoffice'}[ext] || 'pdf', {fichier: nom.split('/').pop()});
      return;
    }
    if (a && /-anki\.(apkg|txt)(#|$)/i.test(a.getAttribute('href'))) {
      track('anki', {fichier: a.getAttribute('href').split('#')[0].split('/').pop()});
      return;
    }
    var b = t.closest('button.marteau[data-exo]');
    if (b) {
      var E = window.FDM_ELEVE;   // mode élève : un exercice déjà compté ne compte plus
      if (!b.mtEnCours && !(E && E.fait(b.dataset.exo))) track('exercice fait', lieu(b));
      return;
    }
    b = t.closest('details.ia button[data-ia]');
    if (b) {
      var d = lieu(b), z = b.closest('details.ia'), n = /^Exercice (\d+)/.exec(z.dataset.titre || '');
      d.ia = b.dataset.ia;
      if (document.getElementById('st-donnees') && n) d.exercice = n[1];
      track('question IA', d);
      return;
    }
    b = t.closest('button.coeur[data-page]');
    if (b) {
      var deja = false;
      try { deja = !!localStorage.getItem('fdm-merci:' + b.dataset.page); } catch (x) {}
      if (!deja) track('merci', {page: b.dataset.page});
      return;
    }
    if (a && /\/index\/(index\.html)?$/.test(location.pathname)) {
      var li = a.closest('li');
      if (!li) return;
      var terme = li.querySelector(':scope > .terme');
      if (terme) {
        var parent = li.parentElement.closest('li'), pt = parent && parent.querySelector(':scope > .terme');
        track('index', {volet: 'thématique', entree: (pt ? texte(pt) + ' / ' : '') + texte(terme)});
      } else track('index', {volet: 'méthodes', entree: texte(li.querySelector('a'))});
    }
  }, true);   // capture : avant les boutons, qui changent leur état au clic

  // volets ouverts
  var TYPES = {'avj': 'ouverture AVJ', 'corrige': 'ouverture corrigé', 'exercices': 'ouverture fiche',
               'reponses': 'ouverture réponses', 'ia': 'ouverture IA'};
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d.open || !d.classList) return;
    if (document.documentElement.classList.contains('presentateur')) return;   // au tableau : fin présentateur
    for (var c in TYPES) if (d.classList.contains(c)) { track(TYPES[c], lieu(d)); return; }
  }, true);

  // diaporamas reveal.js (Mieux apprendre) : jusqu'où va-t-on ?
  function suivreDiaporama() {
    var R = window.Reveal;
    if (!R || !R.on || !R.getProgress) return;
    var atteint = 0;
    function voir() {
      var p = R.isLastSlide && R.isLastSlide() ? 100 : Math.floor(R.getProgress() * 4) * 25;
      while (atteint < p) { atteint += 25; track('diaporama', {page: page(), progression: atteint}); }
    }
    R.on('slidechanged', voir);
  }
  if (document.readyState === 'complete') suivreDiaporama();
  else window.addEventListener('load', suivreDiaporama);
})();
