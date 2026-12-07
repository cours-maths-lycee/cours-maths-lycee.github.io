var FDM_ELEVE_CONFIG = {"api": "https://fdm-api.faire-des-maths.workers.dev", "bonus": 10};
/* Mode élève du site « Faire des maths » (chargé par toutes les pages, sans defer,
   avant marteau.js).
   publier.py écrit avant ce fichier : var FDM_ELEVE_CONFIG = {api: <serveur
   des compteurs, scripts/api/src/index.js>, bonus: 10} (un bonus tous les
   10 exercices comptés).
   Lien personnel envoyé par l'ENT (scripts/eleves.py) :
     https://faire-des-maths.fr/#eleve=K7F3QXPM&prenom=L%C3%A9a
   QR code d'une classe de « Mes classes » (mes-classes.js) : https://faire-des-maths.fr/#eleve=K7F3QXPM,
   sans prénom : le bandeau demande le prénom, gardé sur l'appareil seulement ; le bonus
   est celui que l'enseignant a réglé pour la classe (réponse de ?eleve=, 0 = sans bonus).
   Le fragment (#…) n'est jamais envoyé au serveur du site ni au compteur de
   visites ; il est gardé dans le navigateur (localStorage), puis retiré de
   l'adresse. Le serveur des compteurs ne connaît que le code, jamais le prénom.
   Bouton de connexion de l'en-tête : menu du compte (élève et enseignant), voir plus bas.
   Mode actif :
   - bandeau « Bonjour Léa », nombre d'exercices comptés, bonus obtenus et prochain
     bonus ;
   - corrigés libres : l'élève les ouvre quand il veut (confiance ; le professeur
     vérifie le cahier) ;
   - bouton marteau (marteau.js) : l'exercice est compté une seule fois ; le
     serveur donne un mot-code, à recopier sur le cahier à côté du numéro de
     l'exercice.
   window.FDM_ELEVE : {prenom, fait(id), mot(id), nombre(), envoyerFait(id),
   envoyerDsBlanc(bilan), envoyerSeance(seance), bonus} (bonus : exercices par bonus, 0 sans bonus ; bilan :
   {page, debut, acquises, travail}, page « Se tester », onglet « DS blancs ») ; l'événement
   « fdm-eleve » (document) signale une mise à jour. */
(function () {
  'use strict';
  var CFG = window.FDM_ELEVE_CONFIG || {};
  var API = CFG.api;
  var AIDE = document.currentScript ? new URL('mode-emploi.html#mode-eleve', document.currentScript.src).href
    : null;
  var CLE = 'fdm-eleve:v1';
  window.FDM_ELEVE = null;

  function lire() { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return null; } }
  function ecrire(o) {
    try { if (o) localStorage.setItem(CLE, JSON.stringify(o)); else localStorage.removeItem(CLE); } catch (e) {}
  }

  // lien personnel : #eleve=CODE&prenom=…
  var frag = location.hash.slice(1);
  if (/(^|&)eleve=/.test(frag)) {
    var q = new URLSearchParams(frag);
    var code = (q.get('eleve') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code) {
      var avant = lire();
      ecrire({code: code, prenom: (q.get('prenom') || '').slice(0, 40),
              faits: avant && avant.code === code ? avant.faits : []});
    }
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- bouton de connexion de l'en-tête (toutes les pages) ----------
  // Connecté : le lien « Connexion » devient un menu (« Léa (élève) », « Enseignant », ou
  // « Connecté » pour les deux sur le même appareil) qui dit en tant que quoi on est connecté,
  // mène au tableau de bord ou à Mes classes, et permet de se déconnecter. Enseignant : espace
  // de « Mes classes » gardé dans ce navigateur (mes-classes.js, fdm-mes-classes:v1), qui
  // appelle window.FDM_COMPTE.maj() quand il change.
  var CLE_PROF = 'fdm-mes-classes:v1';
  function lireProf() { try { var o = JSON.parse(localStorage.getItem(CLE_PROF)); return o && o.ens ? o : null; } catch (e) { return null; } }
  var zones = [];
  function majCompte() {
    var el = lire(), prof = lireProf();
    if (el && !el.code) el = null;
    zones.forEach(function (z) {
      var base = z.lien.href.replace(/connexion\.html$/, '');
      if (!el && !prof) { z.zone.innerHTML = ''; z.zone.appendChild(z.lien); return; }
      var titre = el && prof ? 'Connecté' : el ? (el.prenom ? el.prenom + ' (élève)' : 'Élève connecté') : 'Enseignant';
      var d = document.createElement('details');
      d.className = 'menu-sous menu-compte';
      var h = '<summary class="lien-connexion"></summary><div class="menu-sous-liste">';
      if (el) h += '<p class="menu-compte-qui">Connecté en tant qu’élève' + (el.prenom ? ' : <strong></strong>' : '') + '</p>' +
        '<a href="' + base + 'tableau-de-bord.html">Mon tableau de bord</a>' +
        '<button type="button" data-quitter="eleve">Se déconnecter</button>';
      if (prof) h += '<p class="menu-compte-qui">Connecté en tant qu’enseignant (espace ' + prof.ens + ')</p>' +
        '<a href="' + base + 'mes-classes.html">Mes classes</a>' +
        '<button type="button" data-quitter="prof">Se déconnecter' + (el ? ' (enseignant)' : '') + '</button>';
      if (el && prof) h = h.replace('data-quitter="eleve">Se déconnecter', 'data-quitter="eleve">Se déconnecter (élève)');
      d.innerHTML = h + '</div>';
      d.querySelector('summary').textContent = titre;
      if (el && el.prenom) d.querySelector('strong').textContent = el.prenom;
      d.querySelectorAll('[data-quitter]').forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.quitter === 'eleve') {
            if (!confirm('Se déconnecter sur cet appareil ?\nTes exercices restent comptés. Pour revenir : page ' +
                         'Connexion du site, avec ton QR code ou ton code.')) return;
            if (window.umTrack) window.umTrack('déconnexion élève', {depuis: 'menu'});
            ecrire(null);
          } else {
            var p = lireProf();
            if (!confirm((p && p.modifie ? 'Attention : vos dernières modifications (prénoms, classes) ne sont pas ' +
              'dans votre fichier ; enregistrez-le d’abord, sur la page Mes classes.\n\n' : '') +
              'Les prénoms et votre clé seront effacés de cet ordinateur. Vos classes restent sur le serveur : vous ' +
              'les rouvrirez avec votre QR code, votre fichier, ou votre identifiant et votre secret.\n\nSe déconnecter ?')) return;
            if (window.umTrack) window.umTrack('déconnexion enseignant', {depuis: 'menu'});
            try { localStorage.removeItem(CLE_PROF); } catch (e) {}
          }
          location.reload();
        };
      });
      z.zone.innerHTML = '';
      z.zone.appendChild(d);
    });
  }
  function installerCompte() {
    document.querySelectorAll('a.lien-connexion').forEach(function (a) {
      var zone = document.createElement('span');
      zone.className = 'zone-compte';
      a.replaceWith(zone);
      zones.push({zone: zone, lien: a});
    });
    majCompte();
  }
  window.FDM_COMPTE = {maj: majCompte};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installerCompte);
  else installerCompte();

  var etat = lire();
  if (!API || !etat || !etat.code) return;
  etat.faits = etat.faits || [];
  etat.mots = etat.mots || {};
  delete etat.ouverts;   // anciennes versions : corrigés verrouillés 5 minutes
  delete etat.places;
  // un tous les n exercices : réglage de la classe (Mes classes), sinon celui du site
  function bonus() { return typeof etat.bonus === 'number' ? etat.bonus : (CFG.bonus || 0); }

  function fait(id) { return etat.faits.indexOf(id) >= 0; }
  function signaler() {
    ecrire(etat);
    majCompte();
    majBandeau();
    document.dispatchEvent(new CustomEvent('fdm-eleve'));
  }

  // ---------- serveur ----------
  function poster(params) {
    params.eleve = etat.code;
    return fetch(API, {method: 'POST', body: new URLSearchParams(params)})
      .then(function (r) { return r.json(); });
  }
  function envoyerFait(id) {
    return poster({id: id}).then(function (j) {
      if (j && j.ok) {
        if ((j.compte || j.deja) && !fait(id)) etat.faits.push(id);
        if (j.mot) etat.mots[id] = j.mot;
        if (typeof j.nombre === 'number') etat.nombre = j.nombre;
        signaler();
      } else if (j && j.erreur === 'code inconnu') {
        oublier();
      }
      return j || {ok: false};
    }).catch(function () { return {ok: false, erreur: 'réseau'}; });
  }
  function envoyerDsBlanc(b) {
    return poster({action: 'dsblanc', page: b.page, debut: b.debut, acquises: b.acquises, travail: b.travail})
      .then(function (j) {
        if (j && !j.ok && j.erreur === 'code inconnu') oublier();
        return j || {ok: false};
      }).catch(function () { return {ok: false, erreur: 'réseau'}; });
  }
  // séance de cartes flash (page « Cartes flash », cartes.js) : onglet « Cartes flash »
  function envoyerSeance(b) {
    return poster({action: 'seance', page: b.page, debut: b.debut, questions: b.questions, justes: b.justes,
                   parties: b.parties, chrono: b.chrono})
      .then(function (j) {
        if (j && !j.ok && j.erreur === 'code inconnu') oublier();
        return j || {ok: false};
      }).catch(function () { return {ok: false, erreur: 'réseau'}; });
  }
  function synchroniser() {
    fetch(API + '?eleve=' + encodeURIComponent(etat.code))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j) return;
        if (!j.ok) { if (j.erreur === 'code inconnu') { oublier(); bandeauInconnu(); } return; }
        etat.faits = j.faits || [];
        etat.nombre = etat.faits.length;
        etat.mots = j.mots || {};
        if (typeof j.bonus === 'number') etat.bonus = j.bonus; else delete etat.bonus;
        signaler();
      })
      .catch(function () {});
  }
  function oublier() { ecrire(null); window.FDM_ELEVE = null; majCompte(); }

  window.FDM_ELEVE = {
    prenom: etat.prenom,
    fait: fait,
    mot: function (id) { return etat.mots[id] || ''; },
    nombre: function () { return etat.faits.length; },
    envoyerFait: envoyerFait,
    envoyerDsBlanc: envoyerDsBlanc,
    envoyerSeance: envoyerSeance
  };
  Object.defineProperty(window.FDM_ELEVE, 'bonus', {get: bonus, enumerable: true});

  // ---------- bandeau ----------
  var css = [
    '.eleve-bandeau{display:flex;flex-wrap:wrap;gap:.3rem 1rem;align-items:center;justify-content:space-between;',
    ' padding:.5rem max(16px,calc((100vw - 900px)/2));background:var(--accent-fond);color:var(--texte);',
    ' border-bottom:1px solid var(--trait);font:.95rem/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '.eleve-bandeau strong{color:var(--accent)}',
    '.eleve-bandeau a{color:var(--accent);white-space:nowrap}',
    '.eleve-prenom input{font:inherit;padding:.15rem .4rem;border:1px solid var(--trait);border-radius:5px;',
    ' background:transparent;color:var(--texte);width:10rem}',
    '.eleve-prenom span{color:var(--doux);font-size:.85rem}',
    '.eleve-bandeau button{font:inherit;font-size:.85rem;cursor:pointer;border:1px solid var(--trait);',
    ' border-radius:5px;background:transparent;color:var(--doux);padding:.15rem .6rem}',
    '.marteau-message{margin:.2rem 0 .4rem;color:var(--doux);',
    ' font:.9rem/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'
  ].join('\n');
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var bandeau;
  function placerBandeau() {
    if (bandeau) return bandeau;
    bandeau = document.createElement('div');
    bandeau.className = 'eleve-bandeau';
    var entete = document.querySelector('header.bandeau');
    if (entete) entete.after(bandeau); else document.body.prepend(bandeau);
    return bandeau;
  }
  function nb(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  // un bonus tous les BONUS exercices : bonus obtenus, puis exercices avant le prochain
  function texteBonus(n) {
    var B = bonus();
    if (!B) return '';
    var k = Math.floor(n / B);
    return ' — ' + (k ? k + ' bonus obtenu' + (k > 1 ? 's' : '') + ', encore '
      : 'encore ') + nb(B - n % B, 'exercice') + ' pour le prochain bonus';
  }
  // QR code d'une classe : pas de prénom dans le lien, l'élève le donne une fois
  function demanderPrenom(b) {
    if (b.querySelector('.eleve-prenom')) return;   // déjà affiché : ne pas effacer la saisie
    b.innerHTML = '<form class="eleve-prenom"><label>Bienvenue ! Ton prénom : <input type="text" maxlength="40" ' +
      'autocomplete="given-name" required></label> <button type="submit">Valider</button> ' +
      '<span>Il reste sur cet appareil : il n’est envoyé à personne.</span></form>';
    var f = b.querySelector('form');
    f.onsubmit = function (e) {
      e.preventDefault();
      var p = f.querySelector('input').value.replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!p) return;
      etat.prenom = p;
      window.FDM_ELEVE.prenom = p;
      signaler();
    };
  }
  function majBandeau() {
    var b = placerBandeau(), n = etat.faits.length, suite = texteBonus(n);
    if (!etat.prenom) return demanderPrenom(b);
    b.innerHTML = '<span>Bonjour <strong></strong> ! <span class="eleve-nombre"></span>' +
      (AIDE ? ' <a href="' + AIDE + '">Comment ça marche ?</a>' : '') + '</span>' +
      '<button type="button">Se déconnecter</button>';
    b.querySelector('strong').textContent = etat.prenom || '';
    b.querySelector('.eleve-nombre').textContent = (n ? nb(n, 'exercice') + ' compté' + (n > 1 ? 's' : '')
      : 'Aucun exercice compté pour l’instant') + suite + '.';
    b.querySelector('button').onclick = function () {
      if (confirm('Se déconnecter sur cet appareil ?\nTes exercices restent comptés. Pour revenir : page ' +
                  'Connexion du site, avec ton QR code ou ton code.')) {
        if (window.umTrack) window.umTrack('déconnexion élève', {depuis: 'bandeau'});
        oublier();
        location.reload();
      }
    };
  }
  function bandeauInconnu() {
    placerBandeau().textContent = 'Ton code n’est plus reconnu (effacé ou mal recopié) : reconnecte-toi ' +
      'sur la page Connexion, ou demande un nouveau QR code à ton professeur.';
  }

  function demarrer() {
    majBandeau();
    synchroniser();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
