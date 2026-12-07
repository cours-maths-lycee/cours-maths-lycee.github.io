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
  var etat = lire();
  if (!API || !etat || !etat.code) return;
  // élève connecté : le lien « Connexion » du menu laisse la place à « Mon tableau de bord »
  document.querySelectorAll('.lien-connexion').forEach(function (a) {
    a.textContent = 'Mon tableau de bord';
    a.href = a.href.replace(/connexion\.html$/, 'tableau-de-bord.html');
  });
  etat.faits = etat.faits || [];
  etat.mots = etat.mots || {};
  delete etat.ouverts;   // anciennes versions : corrigés verrouillés 5 minutes
  delete etat.places;
  // un tous les n exercices : réglage de la classe (Mes classes), sinon celui du site
  function bonus() { return typeof etat.bonus === 'number' ? etat.bonus : (CFG.bonus || 0); }

  function fait(id) { return etat.faits.indexOf(id) >= 0; }
  function signaler() {
    ecrire(etat);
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
  function oublier() { ecrire(null); window.FDM_ELEVE = null; }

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
    placerBandeau().textContent = 'Ce lien personnel n’est pas reconnu : vérifie ton lien ou ton QR code, ' +
      'ou demandes-en un nouveau à ton professeur.';
  }

  function demarrer() {
    majBandeau();
    synchroniser();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
