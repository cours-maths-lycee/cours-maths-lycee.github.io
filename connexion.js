/* Page « Connexion » (connexion.html, site_classes.page_connexion) : l'élève se connecte
   au mode élève (eleve.js) en scannant son QR code DANS la page, ou en tapant son code.
   Pourquoi scanner dans la page : sur iPhone, le lecteur de QR codes (appareil photo, centre
   de contrôle) ouvre souvent le lien dans une fenêtre à part, dont la mémoire est effacée à
   la fermeture ; la connexion n'était alors pas gardée. Ici, tout se passe dans le
   navigateur de l'élève (Safari, Chrome), qui garde la connexion.
   Lecture des QR codes : jsqr.js (chargé au premier clic). Code vérifié par ?eleve= avant
   d'ouvrir le mode élève ; prénom du QR code gardé (jamais envoyé au serveur).
   Élève sans professeur (si la page Mes classes est en ligne) : « Créer mon code » (action=libre,
   classes.js), code à recopier dans le cahier.
   La page écrit avant ce fichier : var FDM_CONNEXION = {api, turnstile}. */
(function () {
  'use strict';
  var API = (window.FDM_CONNEXION || {}).api;
  var $ = function (id) { return document.getElementById(id); };
  var msg = $('cx-msg'), champ = $('cx-code');
  function dire(t, erreur) { msg.textContent = t || ''; msg.classList.toggle('cx-erreur', !!erreur); }
  function mesurer(nom, d) { if (window.umTrack) window.umTrack(nom, d || {}); }   // mesure.js : jamais de code

  // ---------- déjà connecté ----------
  var etat = null;
  try { etat = JSON.parse(localStorage.getItem('fdm-eleve:v1')); } catch (e) {}
  if (etat && etat.code) {
    $('cx-connecte').hidden = false;
    $('cx-prenom').textContent = etat.prenom || 'élève ' + etat.code.slice(0, 4);
    $('cx-quitter').onclick = function () {
      if (!confirm('Se déconnecter sur cet appareil ?\nTes exercices restent comptés : tu te reconnecteras ' +
                   'avec ton QR code ou ton code.')) return;
      try { localStorage.removeItem('fdm-eleve:v1'); } catch (e) {}
      mesurer('déconnexion élève', {depuis: 'connexion'});
      location.reload();
    };
  }


  // ---------- élève sans professeur : créer son code (Turnstile, anti-robots sans cookie) ----------
  var libre = $('cx-libre');
  if (libre) {
    if (etat && etat.code) libre.hidden = true;
    var lmsg = $('cx-libre-msg'), jeton = '', attente = null, widget = null;
    var direL = function (t, e) { lmsg.textContent = t || ''; lmsg.classList.toggle('cx-erreur', !!e); };
    var charger = function () {
      if (widget !== null) return;
      widget = 0;
      window.fdmTurnstile = function () {
        widget = window.turnstile.render($('cx-ts'), {sitekey: (window.FDM_CONNEXION || {}).turnstile, language: 'fr',
          callback: function (t) { jeton = t; if (attente) { attente(t); attente = null; } },
          'expired-callback': function () { jeton = ''; }, 'error-callback': function () { jeton = ''; }});
      };
      var sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=fdmTurnstile';
      sc.async = true;
      document.head.appendChild(sc);
    };
    $('cx-creer').onclick = function () {
      var b = this;
      charger();
      b.disabled = true;
      direL('Vérification que tu n’es pas un robot…');
      (jeton ? Promise.resolve(jeton) : new Promise(function (ok) { attente = ok; })).then(function (t) {
        direL('Création du code…');
        return fetch(API, {method: 'POST', body: new URLSearchParams({action: 'libre', turnstile: t})});
      }).then(function (r) { return r.json(); }).then(function (j) {
        jeton = '';
        if (window.turnstile && widget) window.turnstile.reset(widget);
        b.disabled = false;
        mesurer('code élève créé', {resultat: j.ok ? 'ok' : j.erreur});
        if (!j.ok) return direL('Erreur : ' + j.erreur, true);
        var code = j.code.slice(0, 4) + ' ' + j.code.slice(4);
        libre.innerHTML = '<h2>Ton code</h2><p class="cx-code">' + code + '</p>' +
          '<p><strong>Écris-le dans ton cahier maintenant.</strong> Il te reconnecte sur un autre appareil ' +
          '(page Connexion) ; sans lui, ton travail ne peut pas être retrouvé.</p>' +
          '<p><button type="button" class="cx-bouton" id="cx-continuer">C’est noté, continuer</button></p>';
        $('cx-continuer').onclick = function () { ouvrir(j.code, '', 'code créé'); };
      }).catch(function () { b.disabled = false; direL('Pas de connexion au site : réessaie dans un instant.', true); });
    };
  }

  // ---------- vérification du code, puis ouverture du mode élève ----------
  // moyen : caméra, photo, code tapé, code créé (mesure d'audience, sans le code)
  function ouvrir(code, prenom, moyen) {
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) {
      mesurer('connexion élève', {moyen: moyen, resultat: 'code mal formé'});
      return dire('Le code a 8 caractères (lettres et chiffres).', true);
    }
    dire('Vérification…');
    fetch(API + '?eleve=' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (j) {
      mesurer('connexion élève', {moyen: moyen, resultat: j.ok ? 'ok' : j.erreur});
      if (!j.ok) return dire(j.erreur === 'code inconnu' ? 'Ce code n’est pas reconnu : vérifie-le sur ton étiquette ' +
        '(il n’y a ni O, ni I, ni L, ni 0, ni 1).' : 'Erreur : ' + j.erreur, true);
      dire('C’est bon !');
      location.href = 'tableau-de-bord.html#eleve=' + code + (prenom ? '&prenom=' + encodeURIComponent(prenom) : '');
    }).catch(function () { dire('Pas de connexion au site : réessaie dans un instant.', true); });
  }
  $('cx-form').onsubmit = function (e) { e.preventDefault(); arreter(); ouvrir(champ.value, '', 'code tapé'); };

  // contenu d'un QR code : lien élève (#eleve=…&prenom=…), lien de l'enseignant, ou code seul
  function lu(texte, moyen) {
    var frag = texte.indexOf('#') >= 0 ? texte.slice(texte.indexOf('#') + 1) : '';
    var q = new URLSearchParams(frag);
    if (q.get('eleve')) return ouvrir(q.get('eleve'), q.get('prenom'), moyen);
    if (q.get('ens')) { mesurer('connexion élève', {moyen: moyen, resultat: 'QR code enseignant'});
      location.href = 'mes-classes.html#' + frag; return; }
    if (/^[A-Za-z0-9 ]{8,10}$/.test(texte.trim())) return ouvrir(texte, '', moyen);
    mesurer('connexion élève', {moyen: moyen, resultat: 'QR code étranger'});
    dire('Ce QR code n’est pas un QR code du site. Tape plutôt ton code.', true);
  }

  // ---------- lecture du QR code par la caméra ----------
  var flux = null, boucle = 0;
  var video = $('cx-video'), zone = $('cx-camera');
  function chargerJsqr() {
    return window.jsQR ? Promise.resolve() : new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = 'jsqr.js';
      s.onload = ok;
      s.onerror = ko;
      document.head.appendChild(s);
    });
  }
  function arreter() {
    cancelAnimationFrame(boucle);
    if (flux) flux.getTracks().forEach(function (t) { t.stop(); });
    flux = null;
    zone.hidden = true;
    $('cx-scanner').hidden = false;
  }
  function analyser(source, l, h) {
    var c = analyser.c || (analyser.c = document.createElement('canvas'));
    var k = Math.min(1, 800 / Math.max(l, h));   // image réduite : plus rapide
    c.width = Math.round(l * k);
    c.height = Math.round(h * k);
    var ctx = c.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(source, 0, 0, c.width, c.height);
    var r = window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height,
                        {inversionAttempts: 'dontInvert'});
    return r && r.data;
  }
  function image() {
    if (!flux) return;
    if (video.readyState >= 2) {
      var t = analyser(video, video.videoWidth, video.videoHeight);
      if (t) { arreter(); return lu(t, 'caméra'); }
    }
    boucle = requestAnimationFrame(image);
  }
  $('cx-scanner').onclick = function () {
    dire('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return $('cx-photo').click();
    Promise.all([chargerJsqr(), navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false})])
      .then(function (r) {
        flux = r[1];
        video.srcObject = flux;
        zone.hidden = false;
        $('cx-scanner').hidden = true;
        return video.play();
      })
      .then(function () { boucle = requestAnimationFrame(image); })
      .catch(function () {
        arreter();
        mesurer('caméra refusée');
        dire('La caméra n’est pas accessible (autorisation refusée ?). Prends ton QR code en photo avec le ' +
             'bouton ci-dessous, ou tape ton code.', true);
        $('cx-photo-bloc').hidden = false;
      });
  };
  $('cx-arreter').onclick = arreter;
  // sans caméra en direct : une photo du QR code
  $('cx-photo').onchange = function () {
    var f = this.files[0];
    this.value = '';
    if (!f) return;
    dire('Lecture de la photo…');
    chargerJsqr().then(function () {
      var img = new Image();
      img.onload = function () {
        var t = analyser(img, img.naturalWidth, img.naturalHeight);
        URL.revokeObjectURL(img.src);
        if (t) lu(t, 'photo'); else dire('Le QR code n’a pas été lu : reprends la photo de plus près, ou tape ton code.', true);
      };
      img.src = URL.createObjectURL(f);
    }).catch(function () { dire('Pas de connexion au site : réessaie dans un instant.', true); });
  };
})();
