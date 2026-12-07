/* Page « Mes classes » du site « Faire des maths » (mes-classes.html, site_classes.py).
   Plan : Suivi/plan_mes_classes.md ; serveur : scripts/api/src/classes.js.

   L'enseignant crée un espace (identifiant + secret, rendus une seule fois), puis ses
   classes : le serveur tire un code par élève et ne connaît que ces codes. Prénoms et noms
   restent dans ce navigateur (localStorage) et dans le fichier que l'enseignant
   enregistre ; une liste Pronote (« Export CSV » ou colonne copiée) est lue ici, sans
   rien envoyer. Feuille imprimée : étiquettes à QR code (lien personnel
   https://faire-des-maths.fr/#eleve=CODE&prenom=Léa ; sans prénom saisi, eleve.js le demande à l'élève),
   un exemplaire à découper, un exemplaire pour l'enseignant avec son QR code, qui
   rouvre l'espace sur n'importe quel ordinateur (mes-classes.html#ens=…&secret=…).
   Le fichier enregistré sert aussi à la page Cartes flash (eleves : code, prenom,
   initiale, classe, comme tableau-de-bord.json).

   La page écrit avant ce fichier : var FDM_CLASSES = {api, site, turnstile}. */
(function () {
  'use strict';
  var CFG = window.FDM_CLASSES || {};
  var API = CFG.api, SITE = CFG.site || 'https://faire-des-maths.fr/', CLE_TS = CFG.turnstile;
  var CLE = 'fdm-mes-classes:v1';
  var BONUS = [0, 5, 10, 15, 20];
  var $ = function (id) { return document.getElementById(id); };
  function mesurer(nom, d) { if (window.umTrack) window.umTrack(nom, d || {}); }   // mesure.js : jamais d'identifiant, de code ni de nom
  var MOYEN = null;          // ouverture de l'espace (mesure) : QR code, fichier, identifiant, navigateur

  // ---------- état local ----------
  // {ens, secret, eleves: {code: {prenom, nom}}, imprimes: {code: 1}, modifie, enregistre}
  function lire() { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return null; } }
  var E = lire();
  var CLASSES = [];          // réponse de mesclasses
  var BILANS = {};           // classe -> réponse de bilanclasse
  function ecrire() {
    try { if (E) localStorage.setItem(CLE, JSON.stringify(E)); else localStorage.removeItem(CLE); } catch (e) {}
    if (window.FDM_COMPTE) window.FDM_COMPTE.maj();   // bouton de connexion de l'en-tête (eleve.js)
  }
  function modifier() { E.modifie = true; ecrire(); majAlerte(); }

  // QR code enseignant : #ens=…&secret=… (fragment jamais envoyé au serveur du site)
  (function () {
    var q = new URLSearchParams(location.hash.slice(1));
    var ens = (q.get('ens') || '').toUpperCase(), secret = (q.get('secret') || '').toUpperCase();
    if (/^[A-Z0-9]{8}$/.test(ens) && /^[A-Z0-9]{20}$/.test(secret)) {
      if (!E || E.ens !== ens) E = {ens: ens, secret: secret, eleves: {}, imprimes: {}, modifie: false};
      MOYEN = 'QR code';
      E.secret = secret;
      ecrire();
    }
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  })();

  // ---------- outils ----------
  function echap(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'texte') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n[k] = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (enfants || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function bouton(texte, action, classe) {
    return el('button', {type: 'button', 'class': 'mc-bouton ' + (classe || ''), texte: texte, onclick: action});
  }
  function date(ms) { return ms ? new Date(ms).toLocaleDateString('fr-FR') : ''; }
  // jour local AAAA-MM-JJ (champs de date) <-> millisecondes
  function jourISO(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function debutJour(iso) { var t = iso.split('-'); return new Date(+t[0], t[1] - 1, +t[2]).getTime(); }
  // période du bilan d'une classe : réglée sur cet ordinateur (E.periodes), sinon de la
  // création de la classe à aujourd'hui ; au = '' : jusqu'à aujourd'hui
  function periode(c) {
    var r = (E.periodes || {})[c.id] || {};
    var du = r.du || jourISO(c.cree), au = r.au || jourISO(Date.now());
    return {du: du, au: au, debut: debutJour(du), fin: debutJour(au) + 864e5 - 1, reglee: !!(r.du || r.au)};
  }
  // travail d'un élève sur la période (réponse de bilanclasse)
  function surPeriode(v, per, bonus) {
    var dans = function (t) { return t >= per.debut && t <= per.fin; };
    v = v || {faits: [], dsblancs: [], cartes: []};
    var n = (v.faits || []).filter(function (f) { return dans(f[1]); }).length;
    return {exercices: n, bonus: bonus ? Math.floor(n / bonus) : '',
            dsblancs: v.dsblancs.filter(function (d) { return dans(d[1]); }).length,
            cartes: v.cartes.filter(function (d) { return dans(d[1]); }).length, dernier: v.dernier || 0};
  }
  function nb(n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); }
  function message(id, texte, erreur) {
    var m = $(id);
    if (!m) return;
    m.textContent = texte || '';
    m.classList.toggle('mc-erreur', !!erreur);
  }

  function api(action, params) {
    var corps = new URLSearchParams(params || {});
    corps.set('action', action);
    if (E && action !== 'compte') { corps.set('ens', E.ens); corps.set('secret', E.secret); }
    return fetch(API, {method: 'POST', body: corps})
      .then(function (r) { return r.json(); })
      .catch(function () { return {ok: false, erreur: 'pas de connexion au serveur, réessayer'}; });
  }

  // ---------- Turnstile (anti-robots de Cloudflare, sans cookie) ----------
  var tsPret = null;
  function chargerTurnstile() {
    if (!tsPret) tsPret = new Promise(function (ok) {
      window.fdmTurnstile = function () { ok(window.turnstile); };
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=fdmTurnstile';
      s.async = true;
      document.head.appendChild(s);
    });
    return tsPret;
  }
  // widget dans conteneur ; jeton() : promesse du jeton (à usage unique), puis reset()
  function verificateur(conteneur) {
    var jeton = '', id = null, attente = null;
    chargerTurnstile().then(function (ts) {
      id = ts.render(conteneur, {sitekey: CLE_TS, language: 'fr',
        callback: function (t) { jeton = t; if (attente) { attente(t); attente = null; } },
        'expired-callback': function () { jeton = ''; },
        'error-callback': function () { jeton = ''; }});
    });
    return {
      jeton: function () { return jeton ? Promise.resolve(jeton) : new Promise(function (ok) { attente = ok; }); },
      reset: function () { jeton = ''; if (id !== null && window.turnstile) window.turnstile.reset(id); }
    };
  }

  // ---------- listes d'élèves (Pronote) ----------
  // ligne CSV au séparateur ; (guillemets doublés gérés)
  function cellules(ligne, sep) {
    var res = [], cur = '', guil = false;
    for (var i = 0; i < ligne.length; i++) {
      var c = ligne[i];
      if (guil) {
        if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') guil = false; else cur += c;
      } else if (c === '"') guil = true;
      else if (c === sep) { res.push(cur); cur = ''; } else cur += c;
    }
    res.push(cur);
    return res;
  }
  function sansAccent(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  // « NOM Prénom » (Pronote) : mots en capitales du début = nom, le reste = prénom
  function couper(texte) {
    var mots = texte.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!mots.length) return null;
    var capitale = function (m) { return /\p{L}/u.test(m) && m === m.toUpperCase(); };
    var k = 0;
    while (k < mots.length && capitale(mots[k])) k++;
    if (k === mots.length && k > 1) k--;   // tout en capitales : le dernier mot est le prénom
    if (k === mots.length) return {nom: '', prenom: mots.join(' ')};
    return {nom: mots.slice(0, k).join(' '), prenom: mots.slice(k).join(' ')};
  }
  function lireNoms(texte) {
    var lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (!lignes.length) return [];
    var sep = lignes[0].indexOf(';') >= 0 ? ';' : (lignes[0].indexOf('\t') >= 0 ? '\t' : null);
    var col = 0;
    if (sep) {
      var tete = cellules(lignes[0], sep).map(sansAccent);
      var i = tete.findIndex(function (h) { return h.trim() === 'eleves' || h.trim() === 'eleve' || h.trim() === 'nom'; });
      if (i >= 0) { col = i; lignes = lignes.slice(1); }
    }
    return lignes.map(function (l) {
      var c = sep ? cellules(l, sep)[col] || '' : l;
      return couper(c.replace(/^"|"$/g, ''));
    }).filter(Boolean).sort(function (a, b) {
      return (a.nom + ' ' + a.prenom).localeCompare(b.nom + ' ' + b.prenom, 'fr', {sensitivity: 'base'});
    });
  }
  // zone de liste (fichier Pronote ou collage) : renvoie {noms()}
  function zoneListe(prefixe) {
    var zone = el('textarea', {id: prefixe + '-liste', rows: '5', placeholder: 'DUPONT Léa\nMARTIN Hugo\n…',
                               'aria-label': 'Liste des élèves, un par ligne'});
    var fichier = el('input', {type: 'file', accept: '.csv,.txt,text/csv,text/plain', 'aria-label': 'Fichier de Pronote'});
    var etat = el('span', {'class': 'mc-doux'});
    function compter() { var n = lireNoms(zone.value).length; etat.textContent = n ? nb(n, 'élève') + ' dans la liste' : ''; }
    zone.oninput = compter;
    fichier.onchange = function () {
      var f = this.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { zone.value = lireNoms(String(r.result)).map(function (x) { return (x.nom + ' ' + x.prenom).trim(); }).join('\n'); compter(); };
      r.readAsText(f, 'utf-8');
      this.value = '';
    };
    var bloc = el('div', {'class': 'mc-liste'}, [
      el('p', {'class': 'mc-doux', texte: 'Facultatif. Depuis Pronote : liste des élèves de la classe, « Export CSV », ' +
        'puis choisir le fichier ; ou coller la colonne des noms (une ligne par élève). Seuls le nom et le prénom ' +
        'sont lus, et ils restent sur cet ordinateur : le serveur ne reçoit que le nombre d’élèves.'}),
      el('div', {'class': 'mc-ligne'}, [fichier, etat]), zone]);
    return {bloc: bloc, noms: function () { return lireNoms(zone.value); }, vider: function () { zone.value = ''; compter(); }};
  }

  // ---------- fichier de l'enseignant ----------
  function nomClasse(id) { var c = CLASSES.find(function (x) { return x.id === id; }); return c ? c.nom : ''; }
  function enregistrerFichier() {
    var eleves = [];
    CLASSES.filter(function (c) { return !c.supprime_le; }).forEach(function (c) {
      c.eleves.filter(function (e) { return !e.supprime_le; }).forEach(function (e) {
        var p = E.eleves[e.code] || {};
        eleves.push({code: e.code, prenom: p.prenom || '', nom: p.nom || '', initiale: (p.nom || '').slice(0, 1).toUpperCase(),
                     classe: c.nom});
      });
    });
    var d = {format: 'fdm-mes-classes', version: 1, enregistre: new Date().toISOString(), serveur: API, ens: E.ens,
             secret: E.secret,
             avertissement: 'Ce fichier ouvre vos classes : gardez-le pour vous.', eleves: eleves,
             noms: E.eleves, periodes: E.periodes || {}};
    telecharger('mes-classes-faire-des-maths.json', JSON.stringify(d, null, 1), 'application/json');
    mesurer('fichier enseignant enregistré');
    E.modifie = false;
    E.enregistre = Date.now();
    ecrire();
    majAlerte();
  }
  function telecharger(nom, texte, type) {
    var a = el('a', {download: nom, href: URL.createObjectURL(new Blob([texte], {type: type}))});
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function ouvrirFichier(f, msg) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(String(r.result));
        if (!d || d.format !== 'fdm-mes-classes' || !d.ens || !d.secret) throw new Error();
        // fichier d'un autre serveur (maquette locale, essai) : l'espace n'existe pas ici
        if (d.serveur && d.serveur !== API)
          return message(msg, 'Ce fichier vient d’un autre serveur (' + d.serveur + ') : votre espace n’existe pas sur ' +
            'celui de cette page.', true);
        E = {ens: d.ens, secret: d.secret, eleves: d.noms || {}, imprimes: (E && E.ens === d.ens && E.imprimes) || {},
             periodes: d.periodes || {}, modifie: false, enregistre: Date.parse(d.enregistre) || 0};
        if (!d.noms && Array.isArray(d.eleves))
          d.eleves.forEach(function (e) { E.eleves[e.code] = {prenom: e.prenom || '', nom: e.nom || ''}; });
        Object.keys(E.eleves).forEach(function (c) { E.imprimes[c] = 1; });
        ecrire();
        MOYEN = 'fichier';
        connecter(msg);
      } catch (e) { message(msg, 'Ce fichier n’est pas un fichier « Mes classes ».', true); }
    };
    r.readAsText(f, 'utf-8');
  }

  // ---------- QR codes et impression ----------
  function qr(texte, titre) {
    var q = window.qrcode(0, 'M');
    q.addData(texte);
    q.make();
    return q.createSvgTag({cellSize: 2, margin: 0, scalable: true, alt: titre || ''});
  }
  // prénom saisi par l'enseignant : dans le lien (après #, jamais envoyé au serveur) ;
  // sinon eleve.js le demande à l'élève à la première ouverture. Jamais le nom.
  function lienEleve(code) {
    var p = (E.eleves[code] || {}).prenom;
    return SITE + '#eleve=' + code + (p ? '&prenom=' + encodeURIComponent(p) : '');
  }
  function lienEnseignant() { return SITE + 'mes-classes.html#ens=' + E.ens + '&secret=' + E.secret; }
  function bandeauEnseignant() {
    return '<div class="mc-cle"><div class="mc-cle-qr">' + qr(lienEnseignant(), 'QR code de votre espace') + '</div><div>' +
      '<p class="mc-cle-titre">À garder : c’est la clé de vos classes</p>' +
      '<p>Scanné, ce QR code ouvre vos classes sur n’importe quel ordinateur ou téléphone, sans mot de passe. ' +
      'Ne le montrez pas aux élèves.</p>' +
      '<p>Ou, sur la page Mes classes de ' + echap(SITE.replace(/^https?:\/\//, '').replace(/\/$/, '')) +
      ' : identifiant <strong>' + E.ens + '</strong>, secret <strong>' + E.secret.replace(/(.{5})/g, '$1 ').trim() +
      '</strong>.</p></div></div>';
  }
  function etiquettes(classe, codes) {
    return '<div class="mc-etiquettes">' + codes.map(function (code) {
      var p = E.eleves[code] || {};
      var qui = p.prenom ? '<strong>' + echap(p.prenom) + (p.nom ? ' ' + echap(p.nom.slice(0, 1)) + '.' : '') + '</strong>'
        : '<span class="mc-blanc">Prénom : ……………………</span>';
      return '<div class="mc-etiquette"><div class="mc-etiquette-qr">' + qr(lienEleve(code), 'QR code de ' + (p.prenom || code)) +
        '</div><div><p>' + qui + '</p><p class="mc-petit">' + echap(classe.nom) + '</p>' +
        '<p class="mc-petit">Dans ton navigateur, va sur <strong>' + echap(SITE.replace(/^https?:\/\//, '')
          .replace(/\/$/, '')) + '/connexion</strong>, puis scanne ce QR code ou tape ton code :</p>' +
        '<p class="mc-code">' + code.slice(0, 4) + ' ' + code.slice(4) + '</p></div></div>';
    }).join('') + '</div>';
  }
  // feuille dans un nouvel onglet : le fermer ne ferme pas l'espace de travail
  function imprimer(html, titre) {
    var w = window.open('', '_blank');
    if (!w) { alert('Le navigateur a bloqué le nouvel onglet : autorisez les fenêtres pour ce site, puis recommencez.'); return false; }
    var styles = Array.prototype.map.call(document.querySelectorAll('style'), function (s) { return s.outerHTML; }).join('');
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="color-scheme" content="light">' +
      '<title>' + echap(titre) + '</title>' + styles + '</head><body class="mc-feuille">' +
      '<p class="mc-outils"><button type="button" class="mc-bouton principal" onclick="print()">Imprimer</button> ' +
      'Feuille ouverte dans un nouvel onglet : fermez-le après l’impression, votre page Mes classes reste ouverte.</p>' +
      html + '</body></html>');
    w.document.close();
    w.focus();
    setTimeout(function () { w.print(); }, 400);
    return true;
  }
  // deux exemplaires : à découper pour les élèves, puis celui de l'enseignant (avec sa clé)
  function imprimerClasse(classe, codes) {
    var titre = '<h2 class="mc-titre-feuille">' + echap(classe.nom) + ' — ';
    var ok = imprimer(titre + 'exemplaire à découper pour les élèves</h2>' + etiquettes(classe, codes) +
      '<div class="mc-saut"></div>' + titre + 'exemplaire de l’enseignant</h2>' + bandeauEnseignant() + etiquettes(classe, codes),
      'QR codes — ' + classe.nom);
    if (!ok) return;
    mesurer('étiquettes imprimées', {eleves: codes.length});
    codes.forEach(function (c) { E.imprimes[c] = 1; });
    ecrire();
    afficher();
    var b = document.querySelector('[data-classe="' + classe.id + '"]');
    if (b) b.open = true;
  }
  function imprimerCle() {
    imprimer('<h2 class="mc-titre-feuille">Mes classes — faire-des-maths.fr</h2>' + bandeauEnseignant(), 'Ma clé — Mes classes');
  }

  // ---------- vue sans espace ----------
  function vueAccueil() {
    var racine = $('mc-app');
    racine.innerHTML = '';
    var ts = el('div', {'class': 'mc-ts'});
    var verif = null;
    var creer = el('section', {'class': 'mc-bloc'}, [
      el('h2', {texte: 'Créer mon espace'}),
      el('p', {texte: 'Aucune adresse électronique n’est demandée. Vous recevez un identifiant et un secret : notez-les, ' +
        'imprimez votre QR code ou enregistrez votre fichier, car eux seuls permettent de retrouver vos classes.'}),
      ts,
      el('div', {'class': 'mc-ligne'}, [bouton('Créer mon espace', function () {
        message('mc-creer-msg', 'Vérification anti-robot…');
        verif.jeton().then(function (t) { return api('compte', {turnstile: t}); }).then(function (j) {
          verif.reset();
          mesurer('espace enseignant créé', {resultat: j.ok ? 'ok' : j.erreur});
          if (!j.ok) return message('mc-creer-msg', j.erreur, true);
          E = {ens: j.ens, secret: j.secret, eleves: {}, imprimes: {}, modifie: true};
          ecrire();
          connecter(null, true);
        });
      }, 'principal'), el('span', {id: 'mc-creer-msg', 'class': 'mc-doux', 'aria-live': 'polite'})])]);
    var fichier = el('input', {type: 'file', accept: '.json,application/json', 'aria-label': 'Mon fichier Mes classes',
      onchange: function () { if (this.files[0]) ouvrirFichier(this.files[0], 'mc-retour-msg'); this.value = ''; }});
    var ens = el('input', {type: 'text', maxlength: '8', autocomplete: 'off', 'aria-label': 'Identifiant', placeholder: 'Identifiant'});
    var secret = el('input', {type: 'text', maxlength: '30', autocomplete: 'off', 'aria-label': 'Secret', placeholder: 'Secret'});
    var retour = el('section', {'class': 'mc-bloc'}, [
      el('h2', {texte: 'J’ai déjà un espace'}),
      el('p', {texte: '3 possibilités pour l’ouvrir :'}),
      el('ol', {'class': 'mc-acces'}, [
        el('li', {}, [el('strong', {texte: 'Le QR code de votre clé'}),
          ' (feuille imprimée) : scannez-le avec votre téléphone, ou avec l’appareil photo de l’ordinateur.']),
        el('li', {}, [el('strong', {texte: 'Votre fichier'}), ' (mes-classes-faire-des-maths.json) : il rend aussi les prénoms.',
          el('div', {'class': 'mc-ligne'}, [fichier])]),
        el('li', {}, [el('strong', {texte: 'Votre identifiant et votre secret'}), ' (écrits sur votre clé) :'])]),
      el('form', {'class': 'mc-ligne', onsubmit: function (e) {
        e.preventDefault();
        var i = ens.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), s = secret.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (i.length !== 8 || s.length !== 20) return message('mc-retour-msg', 'Identifiant : 8 caractères ; secret : 20.', true);
        E = {ens: i, secret: s, eleves: {}, imprimes: {}, modifie: false};
        MOYEN = 'identifiant';
        connecter('mc-retour-msg');
      }}, [ens, secret, el('button', {type: 'submit', 'class': 'mc-bouton', texte: 'Ouvrir'})]),
      el('p', {id: 'mc-retour-msg', 'class': 'mc-doux', 'aria-live': 'polite'})]);
    racine.appendChild(el('div', {'class': 'mc-deux'}, [creer, retour]));
    verif = verificateur(ts);
  }

  // ---------- connexion ----------
  // msg : zone de message du formulaire d'ouverture (sinon : page de l'espace)
  function connecter(msg, nouveau) {
    if (msg) message(msg, 'Ouverture…');
    return api('mesclasses').then(function (j) {
      if (!j.ok) {
        var refus = j.erreur === 'identifiant ou secret incorrect';
        var texte = refus ? 'Identifiant ou secret incorrect (ou espace effacé après 30 jours sans classe).' : j.erreur;
        if (refus) { E = null; ecrire(); }
        if (MOYEN) mesurer('espace enseignant ouvert', {moyen: MOYEN, resultat: refus ? 'refusé' : j.erreur});
        MOYEN = null;
        if (!msg && refus) { vueAccueil(); msg = 'mc-retour-msg'; }
        if (msg) message(msg, texte, true);
        else $('mc-app').replaceChildren(el('p', {'class': 'mc-alerte', texte: texte + ' (recharger la page)'}));
        return;
      }
      E.eleves = E.eleves || {};
      E.imprimes = E.imprimes || {};
      ecrire();
      CLASSES = j.classes;
      PURGE = j.purge;
      if (MOYEN) mesurer('espace enseignant ouvert', {moyen: MOYEN, resultat: 'ok',
        classes: j.classes.filter(function (c) { return !c.supprime_le; }).length});
      MOYEN = null;
      afficher(nouveau);
    });
  }
  var PURGE = 0;

  // ---------- vue de l'espace ----------
  function majAlerte() {
    var a = $('mc-alerte');
    if (a) a.hidden = !E || !E.modifie;
  }

  function afficher(nouveau) {
    var racine = $('mc-app');
    racine.innerHTML = '';
    var tete = el('section', {'class': 'mc-bloc mc-espace'}, [
      el('p', {}, ['Votre espace : identifiant ', el('strong', {texte: E.ens}),
        E.enregistre ? el('span', {'class': 'mc-doux', texte: ' — fichier enregistré le ' + date(E.enregistre)}) : null]),
      el('div', {'class': 'mc-ligne'}, [
        bouton('Enregistrer mon fichier', enregistrerFichier, 'principal'),
        bouton('Imprimer ma clé (QR code)', imprimerCle),
        bouton('Se déconnecter et effacer les données sur cet ordinateur', function () {
          if (!confirm((E.modifie ? 'Attention : vos dernières modifications (prénoms, classes) ne sont pas dans votre ' +
            'fichier ; enregistrez-le d’abord.\n\n' : '') + 'Les prénoms et votre clé seront effacés de cet ordinateur. ' +
            'Vos classes restent sur le serveur : vous les rouvrirez avec votre QR code, votre fichier, ou votre ' +
            'identifiant et votre secret.\n\nSe déconnecter ?')) return;
          E = null; ecrire(); CLASSES = []; vueAccueil();
        })])]);
    racine.appendChild(tete);
    if (nouveau) racine.appendChild(el('div', {'class': 'mc-bloc mc-important'}, [
      el('p', {}, [el('strong', {texte: 'Espace créé. '}), 'Identifiant ', el('strong', {texte: E.ens}), ', secret ',
        el('strong', {texte: E.secret.replace(/(.{5})/g, '$1 ').trim()}), '.']),
      el('p', {texte: 'Imprimez votre clé ou enregistrez votre fichier maintenant : sans l’un ou l’autre, vos classes ' +
        'seront perdues si ce navigateur est effacé. Le secret ne sera plus affiché à l’écran : il figure sur ' +
        'votre clé imprimée et dans votre fichier.'})]));
    // autre ordinateur (QR code de l'enseignant) : les prénoms sont dans le fichier
    var sansPrenom = CLASSES.some(function (c) {
      return !c.supprime_le && c.eleves.some(function (e) { return !e.supprime_le && !E.eleves[e.code]; });
    });
    if (sansPrenom && !nouveau) racine.appendChild(el('p', {'class': 'mc-alerte'}, [
      'Des prénoms manquent sur cet ordinateur : ils sont dans votre fichier. ',
      el('input', {type: 'file', accept: '.json,application/json', 'aria-label': 'Mon fichier Mes classes',
        onchange: function () { if (this.files[0]) ouvrirFichier(this.files[0], 'mc-prenoms-msg'); this.value = ''; }}),
      el('span', {id: 'mc-prenoms-msg', 'class': 'mc-doux'})]));
    racine.appendChild(el('p', {id: 'mc-alerte', 'class': 'mc-alerte', hidden: ''}, [
      'Modifications non enregistrées dans votre fichier (prénoms, nouvelles classes). ',
      bouton('Enregistrer mon fichier', enregistrerFichier)]));
    majAlerte();
    var mois = new Date().getMonth();
    if (PURGE && mois >= 5 && mois <= 7) racine.appendChild(el('p', {'class': 'mc-alerte', texte:
      'Le ' + date(PURGE) + ', toutes les classes, les codes des élèves et leur travail seront effacés du serveur. ' +
      'Exportez vos bilans avant cette date.'}));

    var actives = CLASSES.filter(function (c) { return !c.supprime_le; });
    racine.appendChild(formulaireClasse(actives.length));
    actives.forEach(function (c) { racine.appendChild(blocClasse(c, actives)); });
    var corbeille = corbeilleBloc();
    if (corbeille) racine.appendChild(corbeille);
  }

  function choixBonus(valeur) {
    var s = el('select', {'aria-label': 'Bonus'});
    BONUS.forEach(function (b) {
      var o = el('option', {value: String(b), texte: b ? 'un bonus tous les ' + b + ' exercices' : 'sans bonus'});
      if (b === valeur) o.selected = true;
      s.appendChild(o);
    });
    return s;
  }

  function formulaireClasse(nActives) {
    var nom = el('input', {type: 'text', maxlength: '30', required: '', placeholder: 'ex. 2nde 3', 'aria-label': 'Nom de la classe'});
    var n = el('input', {type: 'number', min: '1', max: '40', value: '30', 'aria-label': 'Nombre d’élèves', 'class': 'mc-nombre'});
    var bonus = choixBonus(0);
    var liste = zoneListe('mc-nouvelle');
    var ts = el('div', {'class': 'mc-ts'});
    var verif = null;
    var details = el('details', {'class': 'mc-bloc'}, [
      el('summary', {texte: nActives ? 'Créer une classe' : 'Créer ma première classe'}),
      el('form', {'class': 'mc-form', onsubmit: function (e) {
        e.preventDefault();
        var noms = liste.noms(), total = noms.length || +n.value;
        if (!(total >= 1 && total <= 40)) return message('mc-classe-msg', 'De 1 à 40 élèves.', true);
        message('mc-classe-msg', 'Vérification anti-robot…');
        verif.jeton().then(function (t) {
          message('mc-classe-msg', 'Création…');
          return api('creerclasse', {nom: nom.value, n: total, bonus: bonus.value, turnstile: t});
        }).then(function (j) {
          verif.reset();
          mesurer('classe créée', {resultat: j.ok ? 'ok' : j.erreur, eleves: total,
                                   liste: noms.length ? 'oui' : 'non', bonus: bonus.value || '0'});
          if (!j.ok) return message('mc-classe-msg', j.erreur, true);
          j.classe.eleves.forEach(function (code, i) { if (noms[i]) E.eleves[code] = noms[i]; });
          modifier();
          connecter().then(function () {
            var b = document.querySelector('[data-classe="' + j.classe.id + '"]');
            if (b) { b.open = true; b.scrollIntoView({behavior: 'smooth'}); }
          });
        });
      }}, [
        el('div', {'class': 'mc-ligne'}, [el('label', {}, ['Nom ', nom]),
          el('label', {}, ['Élèves ', n]), el('label', {}, ['Bonus ', bonus])]),
        el('p', {'class': 'mc-doux', texte: 'Le bonus s’affiche aux élèves dans leur bandeau ; « sans bonus » : ' +
          'ils voient seulement leurs exercices comptés.'}),
        liste.bloc, ts,
        el('div', {'class': 'mc-ligne'}, [el('button', {type: 'submit', 'class': 'mc-bouton principal', texte: 'Créer la classe'}),
          el('span', {id: 'mc-classe-msg', 'class': 'mc-doux', 'aria-live': 'polite'})])])]);
    if (!nActives) details.open = true;
    details.addEventListener('toggle', function () { if (details.open && !verif) verif = verificateur(ts); });
    if (details.open) verif = verificateur(ts);
    return details;
  }

  function blocClasse(c, actives) {
    var vivants = c.eleves.filter(function (e) { return !e.supprime_le; });
    var nouveaux = vivants.filter(function (e) { return !E.imprimes[e.code]; }).map(function (e) { return e.code; });
    var msg = 'mc-msg-' + c.id;
    var details = el('details', {'class': 'mc-bloc mc-classe', 'data-classe': String(c.id)});
    details.appendChild(el('summary', {}, [el('strong', {texte: c.nom}), ' — ' + nb(vivants.length, 'élève') +
      (c.bonus ? ', un bonus tous les ' + c.bonus + ' exercices' : ', sans bonus')]));
    var corps = el('div');
    details.appendChild(corps);
    details.addEventListener('toggle', function () { if (details.open) remplir(); });

    function remplir() {
      corps.innerHTML = '';
      var bonus = choixBonus(c.bonus);
      bonus.onchange = function () {
        api('bonus', {classe: c.id, bonus: bonus.value}).then(function (j) {
          mesurer('bonus réglé', {bonus: bonus.value || '0'});
          if (!j.ok) return message(msg, j.erreur, true);
          c.bonus = j.bonus;
          details.querySelector('summary').lastChild.textContent = ' — ' + nb(vivants.length, 'élève') +
            (c.bonus ? ', un bonus tous les ' + c.bonus + ' exercices' : ', sans bonus');
          message(msg, 'Bonus enregistré.');
        });
      };
      corps.appendChild(el('div', {'class': 'mc-ligne'}, [
        bouton('Imprimer la feuille de la classe', function () { imprimerClasse(c, vivants.map(function (e) { return e.code; })); }, 'principal'),
        nouveaux.length && nouveaux.length < vivants.length
          ? bouton('Imprimer les nouvelles étiquettes (' + nouveaux.length + ')', function () { imprimerClasse(c, nouveaux); }) : null,
        bouton('Bilan (CSV)', function () { exporterBilan(c); }),
        bouton('Liste des élèves (CSV)', function () { exporterListe(c); }),
        el('label', {}, ['Bonus ', bonus])]));
      corps.appendChild(el('p', {id: msg, 'class': 'mc-doux', 'aria-live': 'polite'}));
      var per = periode(c);
      var du = el('input', {type: 'date', value: per.du, 'aria-label': 'Début de la période'});
      var au = el('input', {type: 'date', value: per.au, 'aria-label': 'Fin de la période'});
      var regler = function (r) {
        E.periodes = E.periodes || {};
        if (r) E.periodes[c.id] = r; else delete E.periodes[c.id];
        ecrire();
        var q = periode(c);
        du.value = q.du;
        au.value = q.au;
        tout.hidden = !q.reglee;
        afficherBilan();
      };
      du.onchange = au.onchange = function () {
        if (!du.value || !au.value) return;
        if (du.value > au.value) return message(msg, 'La date de début est après la date de fin.', true);
        message(msg, '');
        regler({du: du.value, au: au.value === jourISO(Date.now()) ? '' : au.value});
      };
      var tout = bouton('Toute la période', function () { regler(null); }, 'petit');
      tout.hidden = !per.reglee;
      corps.appendChild(el('div', {'class': 'mc-ligne mc-periode'}, [el('span', {texte: 'Bilan du'}), du,
        el('span', {texte: 'au'}), au, tout]));
      corps.appendChild(el('p', {'class': 'mc-doux', texte: 'Pour caler les bonus sur un trimestre ou un semestre : ' +
        'exercices, bonus, DS blancs et cartes sont comptés sur cette période, ici et dans le bilan CSV. ' +
        'Le bandeau des élèves, lui, compte leurs bonus sur toute l’année.'}));
      corps.appendChild(el('div', {'class': 'mc-graphe'}));
      corps.appendChild(tableau());
      var ajout = el('input', {type: 'number', min: '1', max: '40', value: '1', 'class': 'mc-nombre', 'aria-label': 'Nombre d’élèves à ajouter'});
      var liste = zoneListe('mc-ajout-' + c.id);
      corps.appendChild(el('details', {'class': 'mc-sous'}, [el('summary', {texte: 'Ajouter des élèves'}),
        el('div', {'class': 'mc-ligne'}, [el('label', {}, ['Nombre ', ajout]), bouton('Ajouter', function () {
          var noms = liste.noms(), k = noms.length || +ajout.value;
          api('ajouter', {classe: c.id, n: k}).then(function (j) {
            mesurer('élèves ajoutés', {resultat: j.ok ? 'ok' : j.erreur, eleves: k});
            if (!j.ok) return message(msg, j.erreur, true);
            j.eleves.forEach(function (code, i) { if (noms[i]) E.eleves[code] = noms[i]; });
            modifier();
            connecter().then(function () { var b = document.querySelector('[data-classe="' + c.id + '"]'); if (b) b.open = true; });
          });
        })]), liste.bloc]));
      corps.appendChild(el('details', {'class': 'mc-sous'}, [el('summary', {texte: 'Renommer ou supprimer la classe'}),
        el('div', {'class': 'mc-ligne'}, [bouton('Renommer', function () {
          var n = prompt('Nouveau nom de la classe (30 caractères au plus) :', c.nom);
          if (!n) return;
          api('renommer', {classe: c.id, nom: n}).then(function (j) {
            if (!j.ok) return message(msg, j.erreur, true);
            modifier();
            connecter();
          });
        }), bouton('Supprimer la classe', function () {
          var n = prompt('La classe va dans la corbeille pour 30 jours (codes des élèves désactivés), puis elle est ' +
            'effacée avec le travail des élèves. Pensez à exporter le bilan avant.\n\nPour confirmer, retapez le nom de la classe :');
          if (n === null) return;
          if (n.trim() !== c.nom) return message(msg, 'Nom différent : classe gardée.', true);
          api('supprimerclasse', {classe: c.id}).then(function (j) { if (!j.ok) return message(msg, j.erreur, true); connecter(); });
        }, 'danger')])]));
      chargerBilan();
    }

    function tableau() {
      var t = el('table', {'class': 'mc-table'});
      t.appendChild(el('thead', {}, [el('tr', {}, ['Prénom', 'Nom', 'Code', 'Exercices', 'Bonus', 'DS blancs', 'Cartes', 'Dernière activité', '']
        .map(function (h) { return el('th', {texte: h}); }))]));
      var tb = el('tbody');
      vivants.slice().sort(function (a, b) {
        var x = E.eleves[a.code] || {}, y = E.eleves[b.code] || {};
        return ((x.nom || '~') + ' ' + (x.prenom || '')).localeCompare((y.nom || '~') + ' ' + (y.prenom || ''), 'fr');
      }).forEach(function (e) {
        var p = E.eleves[e.code] || {};
        var champ = function (cle, libelle) {
          return el('input', {type: 'text', value: p[cle] || '', maxlength: '40', 'aria-label': libelle + ' (' + e.code + ')',
            onchange: function () {
              E.eleves[e.code] = E.eleves[e.code] || {};
              E.eleves[e.code][cle] = this.value.replace(/\s+/g, ' ').trim();
              modifier();
            }});
        };
        var deplacer = el('select', {'aria-label': 'Changer de classe'}, [el('option', {value: '', texte: 'Changer de classe…'})]
          .concat(actives.filter(function (x) { return x.id !== c.id; }).map(function (x) { return el('option', {value: String(x.id), texte: x.nom}); })));
        deplacer.onchange = function () {
          if (!this.value) return;
          api('deplacer', {code: e.code, classe: this.value}).then(function (j) {
            if (!j.ok) return message(msg, j.erreur, true);
            connecter().then(function () { var b = document.querySelector('[data-classe="' + c.id + '"]'); if (b) b.open = true; });
          });
        };
        tb.appendChild(el('tr', {'data-code': e.code}, [
          el('td', {}, [champ('prenom', 'Prénom')]), el('td', {}, [champ('nom', 'Nom')]),
          el('td', {'class': 'mc-code', texte: e.code}), el('td', {'class': 'mc-n'}), el('td', {'class': 'mc-n'}),
          el('td', {'class': 'mc-n'}), el('td', {'class': 'mc-n'}), el('td', {'class': 'mc-n'}),
          el('td', {}, [actives.length > 1 ? deplacer : null, bouton('Supprimer', function () {
            if (!confirm('Supprimer ' + ((p.prenom || '') + ' ' + (p.nom || '')).trim() + ' (' + e.code + ') ? Son code est ' +
              'désactivé ; vous pouvez le restaurer pendant 30 jours depuis la corbeille.')) return;
            api('supprimereleve', {code: e.code}).then(function (j) {
              if (!j.ok) return message(msg, j.erreur, true);
              connecter().then(function () { var b = document.querySelector('[data-classe="' + c.id + '"]'); if (b) b.open = true; });
            });
          }, 'petit')])]));
      });
      t.appendChild(tb);
      return el('div', {'class': 'mc-defile'}, [t]);
    }

    function chargerBilan() {
      api('bilanclasse', {classe: c.id}).then(function (j) {
        if (!j.ok) return message(msg, j.erreur, true);
        BILANS[c.id] = j;
        afficherBilan();
      });
    }
    function afficherBilan() {
      var j = BILANS[c.id], per = periode(c);
      if (!j) return;
      Object.keys(j.eleves).forEach(function (code) {
        var tr = corps.querySelector('tr[data-code="' + code + '"]');
        if (!tr) return;
        var v = surPeriode(j.eleves[code], per, c.bonus), td = tr.querySelectorAll('.mc-n');
        td[0].textContent = v.exercices;
        td[1].textContent = c.bonus ? v.bonus : '—';
        td[2].textContent = v.dsblancs;
        td[3].textContent = v.cartes;
        td[4].textContent = date(v.dernier);
      });
      var g = corps.querySelector('.mc-graphe');
      if (g) grapheSemaines(g, j.eleves, vivants.map(function (e) { return e.code; }), per);
    }
    return details;
  }

  // ---------- travail de la classe semaine par semaine (période du bilan, 40 semaines au plus) ----------
  // barres : exercices comptés par la classe ; au survol et dans le tableau : élèves actifs,
  // séries de cartes flash, DS blancs
  function lundi(t) {
    var d = new Date(t);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getTime();
  }
  function grapheSemaines(zone, eleves, codes, per) {
    var fin = lundi(Math.min(per.fin, Date.now())), debut = Math.max(lundi(per.debut), fin - 39 * 7 * 864e5), S = [];
    for (var t = debut; t <= fin + 864e5; t = lundi(t + 8 * 864e5)) S.push({t: t, exos: 0, actifs: {}, series: 0, ds: 0});
    function semaine(x) {
      if (x < per.debut || x > per.fin) return null;
      for (var k = S.length - 1; k >= 0; k--) if (x >= S[k].t) return S[k];
      return null;
    }
    codes.forEach(function (code) {
      var v = eleves[code];
      if (!v) return;
      (v.faits || []).forEach(function (f) { var s = semaine(f[1]); if (s) { s.exos++; s.actifs[code] = 1; } });
      v.cartes.forEach(function (d) { var s = semaine(d[1]); if (s) { s.series++; s.actifs[code] = 1; } });
      v.dsblancs.forEach(function (d) { var s = semaine(d[1]); if (s) { s.ds++; s.actifs[code] = 1; } });
    });
    var n = S.length, W = 640, H = 180, g = 30, dr = 6, hT = 18, b = 24, lp = W - g - dr, hp = H - hT - b;
    var max = Math.max.apply(null, S.map(function (s) { return s.exos; }));
    var pas = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].filter(function (p) { return max / p <= 5; })[0] || 1000;
    var haut = Math.max(pas, Math.ceil(max / pas) * pas), col = lp / n, lb = Math.min(28, col * 0.62);
    var y = function (v) { return hT + hp - hp * v / haut; }, imax = -1;
    S.forEach(function (s, k) { if (max && s.exos === max) imax = k; });
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Exercices comptés par la classe, par semaine">';
    for (var v = 0; v <= haut; v += pas) {
      svg += '<line class="' + (v ? 'grille' : 'axe') + '" x1="' + g + '" x2="' + (W - dr) + '" y1="' + y(v) + '" y2="' + y(v) +
        '"/><text x="' + (g - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    var tous = Math.ceil(n / 8);
    S.forEach(function (s, k) {
      var cx = g + col * (k + 0.5), x0 = cx - lb / 2, h = hp * s.exos / haut, r = Math.min(4, h, lb / 2);
      svg += '<rect class="cible" data-k="' + k + '" tabindex="0" x="' + (g + col * k) + '" y="' + hT + '" width="' + col +
        '" height="' + hp + '" fill="transparent"/>';
      svg += s.exos ? '<path class="barre" d="M' + x0 + ',' + y(0) + 'V' + (y(0) - h + r) + 'Q' + x0 + ',' + (y(0) - h) + ' ' +
        (x0 + r) + ',' + (y(0) - h) + 'H' + (x0 + lb - r) + 'Q' + (x0 + lb) + ',' + (y(0) - h) + ' ' + (x0 + lb) + ',' +
        (y(0) - h + r) + 'V' + y(0) + 'Z"/>' : '<rect class="barre vide" x="' + x0 + '" y="' + (y(0) - 2) + '" width="' + lb +
        '" height="2"/>';
      if (k === imax || (k === n - 1 && s.exos))
        svg += '<text class="val" x="' + cx + '" y="' + (y(s.exos) - 5) + '" text-anchor="middle">' + s.exos + '</text>';
      if ((n - 1 - k) % tous === 0) {
        var dd = new Date(s.t);
        svg += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + dd.getDate() + '/' + (dd.getMonth() + 1) + '</text>';
      }
    });
    svg += '</svg>';
    var effectif = codes.length;
    function detail(s) {
      var a = Object.keys(s.actifs).length;
      return [nb(s.exos, 'exercice'), a + ' élève' + (a > 1 ? 's' : '') + ' actif' + (a > 1 ? 's' : '') + ' sur ' + effectif,
              nb(s.series, 'série') + ' de cartes', s.ds + ' DS blanc' + (s.ds > 1 ? 's' : '')];
    }
    var lignes = S.slice().reverse().filter(function (s) { return s.exos || s.series || s.ds; }).map(function (s) {
      var a = Object.keys(s.actifs).length;
      return '<tr><td>Semaine du ' + date(s.t) + '</td><td class="mc-n">' + s.exos + '</td><td class="mc-n">' + a + ' / ' +
        effectif + '</td><td class="mc-n">' + s.series + '</td><td class="mc-n">' + s.ds + '</td></tr>';
    }).join('');
    zone.innerHTML = '<h3 class="mc-graphe-titre">Travail de la classe, semaine par semaine</h3>' +
      '<div class="mc-graphe-zone">' + svg + '<div class="mc-bulle" hidden></div></div>' +
      '<p class="mc-doux">Exercices comptés par toute la classe chaque semaine (du lundi au dimanche), sur la période du ' +
      'bilan' + (S.length === 40 ? ' (les 40 dernières semaines)' : '') + '.</p>' +
      (lignes ? '<details class="mc-sous"><summary>Voir en tableau</summary><div class="mc-defile"><table class="mc-table">' +
        '<thead><tr><th>Semaine</th><th>Exercices</th><th>Élèves actifs</th><th>Séries de cartes</th><th>DS blancs</th></tr>' +
        '</thead><tbody>' + lignes + '</tbody></table></div></details>' : '');
    var z = zone.querySelector('.mc-graphe-zone'), bulle = zone.querySelector('.mc-bulle');
    function montrer(e) {
      var c = e.target.closest('.cible');
      if (!c) return;
      var s = S[+c.dataset.k], r = c.getBoundingClientRect(), zr = z.getBoundingClientRect();
      bulle.innerHTML = '<strong>Semaine du ' + date(s.t) + '</strong><br>' + detail(s).join('<br>');
      bulle.hidden = false;
      bulle.style.left = Math.max(90, Math.min(zr.width - 90, r.left - zr.left + r.width / 2)) + 'px';
      bulle.style.top = (r.top - zr.top + 14) + 'px';
    }
    z.addEventListener('mouseover', montrer);
    z.addEventListener('focusin', montrer);
    z.addEventListener('mouseleave', function () { bulle.hidden = true; });
    z.addEventListener('focusout', function () { bulle.hidden = true; });
  }

  // CSV (Excel, Pronote) : UTF-8 avec BOM, séparateur ;
  function cel(x) { x = String(x == null ? '' : x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }
  function csv(nom, lignes) {
    telecharger(nom, '\ufeff' + lignes.map(function (l) { return l.map(cel).join(';'); }).join('\r\n') + '\r\n', 'text/csv');
  }
  function nomFichier(c) { return c.nom.replace(/[^\p{L}\p{N}]+/gu, '-'); }
  // liste des élèves : retrouver le code de chacun (étiquette perdue, envoi par l'ENT)
  function exporterListe(c) {
    // noms et liens personnels ensemble : le lien ouvre le travail de l'élève
    if (!confirm('Cette liste réunit les noms des élèves et leurs liens personnels : chaque lien ouvre le travail ' +
                 'de l’élève. Gardez-la pour vous (pas de partage, pas de dossier commun), et supprimez-la quand elle ' +
                 'ne sert plus.\n\nTélécharger la liste ?')) return;
    mesurer('liste des élèves exportée');
    var lignes = c.eleves.filter(function (e) { return !e.supprime_le; }).map(function (e) {
      var p = E.eleves[e.code] || {};
      return [p.nom || '', p.prenom || '', e.code.slice(0, 4) + ' ' + e.code.slice(4), lienEleve(e.code)];
    }).sort(function (a, b) { return (a[0] + ' ' + a[1]).localeCompare(b[0] + ' ' + b[1], 'fr'); });
    csv('eleves-' + nomFichier(c) + '.csv', [['Nom', 'Prénom', 'Code', 'Lien personnel']].concat(lignes));
  }
  // bilan
  function exporterBilan(c) {
    mesurer('bilan de classe exporté', {periode: periode(c).reglee ? 'réglée' : 'toute'});
    api('bilanclasse', {classe: c.id}).then(function (j) {
      if (!j.ok) return alert(j.erreur);
      var per = periode(c), quand = ' (du ' + date(per.debut) + ' au ' + date(per.fin) + ')';
      var lignes = [['Nom', 'Prénom', 'Code', 'Exercices comptés' + quand, 'Bonus obtenus' + quand, 'DS blancs' + quand,
                     'Séances de cartes flash' + quand, 'Dernière activité']];
      c.eleves.filter(function (e) { return !e.supprime_le; }).map(function (e) {
        var p = E.eleves[e.code] || {}, v = surPeriode(j.eleves[e.code], per, c.bonus);
        return [p.nom || '', p.prenom || '', e.code, v.exercices, v.bonus, v.dsblancs, v.cartes, date(v.dernier)];
      }).sort(function (a, b) { return (a[0] + ' ' + a[1]).localeCompare(b[0] + ' ' + b[1], 'fr'); })
        .forEach(function (l) { lignes.push(l); });
      csv('bilan-' + nomFichier(c) + '-du-' + per.du + '-au-' + per.au + '.csv', lignes);
    });
  }

  function corbeilleBloc() {
    var restants = function (ms) { return Math.max(0, Math.ceil((ms + 30 * 864e5 - Date.now()) / 864e5)); };
    var lignes = [];
    CLASSES.forEach(function (c) {
      if (c.supprime_le) lignes.push(el('li', {}, ['Classe ', el('strong', {texte: c.nom}),
        ' (' + nb(c.eleves.length, 'élève') + ') — effacée dans ' + nb(restants(c.supprime_le), 'jour') + ' ',
        bouton('Restaurer', function () { api('restaurerclasse', {classe: c.id}).then(function (j) { if (!j.ok) return alert(j.erreur); connecter(); }); }, 'petit')]));
      else c.eleves.forEach(function (e) {
        if (!e.supprime_le) return;
        var p = E.eleves[e.code] || {};
        lignes.push(el('li', {}, [((p.prenom || '') + ' ' + (p.nom || '')).trim() || e.code, ' (' + c.nom + ', ' + e.code +
          ') — effacé dans ' + nb(restants(e.supprime_le), 'jour') + ' ',
          bouton('Restaurer', function () { api('restaurereleve', {code: e.code}).then(function (j) { if (!j.ok) return alert(j.erreur); connecter(); }); }, 'petit')]));
      });
    });
    if (!lignes.length) return null;
    return el('details', {'class': 'mc-bloc'}, [el('summary', {texte: 'Corbeille (' + lignes.length + ')'}),
      el('p', {'class': 'mc-doux', texte: 'Ce qui est supprimé reste ici 30 jours, puis est effacé du serveur avec le travail des élèves.'}),
      el('ul', {}, lignes)]);
  }

  // ---------- démarrage ----------
  function demarrer() {
    if (!API || !CLE_TS) { $('mc-app').textContent = 'Mes classes n’est pas disponible sur cette version du site.'; return; }
    if (E && E.ens) { MOYEN = MOYEN || 'navigateur'; connecter(); } else vueAccueil();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
