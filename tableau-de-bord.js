/* Tableau de bord de l'élève (tableau-de-bord.html, scripts/site_tableau.py : règles des
   états des méthodes). Sources : donnees-tableau.json (chapitres, exercices, méthodes,
   cartes) et le serveur, ?tableau=CODE (travail daté) ; détail du dernier DS blanc d'un
   chapitre gardé sur l'appareil par se-tester.js (fdm-se-tester:v1:<chapitre>).
   La page écrit avant ce fichier : var FDM_TABLEAU = {api, donnees}. */
(function () {
  'use strict';
  var CFG = window.FDM_TABLEAU || {};
  var $ = function (id) { return document.getElementById(id); };
  var app = $('tb-app');
  var JOUR = 864e5;

  function echap(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function nb(n, mot, pl) { return n + ' ' + (n > 1 ? (pl || mot + 's') : mot); }
  function date(t) { return new Date(t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'}); }
  function mesurer(nom, d) { if (window.umTrack) window.umTrack(nom, d || {}); }   // mesure.js : jamais de code
  function lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } }

  var eleve = lire('fdm-eleve:v1');
  if (!eleve || !eleve.code) {
    app.innerHTML = '<div class="tb-bloc"><p>Tu n’es pas connecté sur cet appareil.</p>' +
      '<p><a class="bouton" href="connexion.html">Me connecter</a></p>' +
      '<p class="tb-doux">Avec le QR code ou le code donné par ton professeur, ou en créant ton propre code ' +
      'sur la page Connexion.</p></div>';
    mesurer('tableau de bord', {etat: 'non connecté'});
    return;
  }

  Promise.all([
    fetch(CFG.donnees).then(function (r) { return r.json(); }),
    fetch(CFG.api + '?tableau=' + encodeURIComponent(eleve.code)).then(function (r) { return r.json(); })
  ]).then(function (r) {
    if (!r[1].ok) {
      app.innerHTML = '<p class="tb-doux">' + (r[1].erreur === 'code inconnu'
        ? 'Ton code n’est plus reconnu (effacé par ton professeur, ou en fin d’année). <a href="connexion.html">' +
          'Te reconnecter</a>.' : 'Erreur : ' + echap(r[1].erreur)) + '</p>';
      return;
    }
    afficher(r[0], r[1]);
  }).catch(function () {
    app.innerHTML = '<p class="tb-doux">Pas de connexion au site : réessaie dans un instant.</p>';
  });

  // ---------- regroupement par chapitre ----------
  function preparer(D, T) {
    var parPage = {}, parExo = {};
    D.chapitres.forEach(function (c) {
      parPage[c.page] = {c: c, faits: {}, dsblancs: [], seances: [], reponses: [], dernier: 0};
      c.exos.forEach(function (id, k) { if (id) parExo[id] = [c.page, k + 1]; });
    });
    function ch(page, t) {
      var x = parPage[page];
      if (x && t > x.dernier) x.dernier = t;
      return x;
    }
    T.faits.forEach(function (f) { var o = parExo[f[0]], x = o && ch(o[0], f[1]); if (x) x.faits[o[1]] = f[1]; });
    T.dsblancs.forEach(function (d) { var x = ch(d[0], d[1]); if (x) x.dsblancs.push(d); });
    T.seances.forEach(function (s) { var x = ch(s[0], s[1]); if (x) x.seances.push(s); });
    T.reponses.forEach(function (r) { var x = ch(r[0], r[3]); if (x) x.reponses.push(r); });
    return parPage;
  }

  // état d'une méthode : cartes (au moins 2 réponses, sur les 3 dernières) et dernier DS blanc
  function etatMethode(x, m) {
    var c = x.c, rep = x.reponses.filter(function (r) {
      var k = c.cartes[r[1].slice(r[1].lastIndexOf('-') + 1)];
      return k && k[1] === m;
    });
    var res = {justes: 0, n: rep.length, etat: 'nv', quand: 0};
    rep.forEach(function (r) { res.justes += r[2]; });
    if (rep.length >= 2) {
      var der = rep.slice(-3), ok = 0;
      der.forEach(function (r) { ok += r[2]; });
      res.quand = rep[rep.length - 1][3];
      res.etat = ok * 3 >= der.length * 2 ? 'ok' : ok * 2 < der.length ? 'ko' : 'encours';
    }
    var b = (lire('fdm-se-tester:v1:' + c.page) || {}).bilan;
    if (b && b.methodes.indexOf(m) >= 0 && b.fin > res.quand) {
      res.etat = b.travail.indexOf(m) >= 0 ? 'ko' : 'ok';
      res.ds = true;
    }
    return res;
  }
  var ETATS = {ok: ['ok', 'Acquise'], ko: ['ko', 'À retravailler'], encours: ['nv', 'En cours'],
               nv: ['nv', 'Pas encore testée']};

  // ---------- affichage ----------
  function afficher(D, T) {
    var X = preparer(D, T), actifs = Object.keys(X).map(function (p) { return X[p]; })
      .filter(function (x) { return x.dernier; }).sort(function (a, b) { return b.dernier - a.dernier; });
    var nbFaits = T.faits.length;
    var h = '<div class="tb-chiffres">' +
      chiffre(nbFaits, nbFaits > 1 ? 'exercices comptés' : 'exercice compté') +
      chiffre(T.seances.length, T.seances.length > 1 ? 'séries de cartes flash' : 'série de cartes flash') +
      chiffre(T.dsblancs.length, T.dsblancs.length > 1 ? 'DS blancs' : 'DS blanc') + '</div>';
    if (T.libre) h += '<p class="tb-doux">Tu n’es rattaché à aucun professeur : ce tableau de bord est pour toi seul.</p>';

    // méthodes à retravailler, tous chapitres
    var ko = [];
    actifs.forEach(function (x) {
      x.c.methodes.forEach(function (m) { if (etatMethode(x, m[0]).etat === 'ko') ko.push([x, m]); });
    });
    if (ko.length) {
      h += '<div class="tb-bloc"><h2>Méthodes à retravailler</h2><ul>' + ko.map(function (k) {
        return '<li>' + lienMethode(k[0].c, k[1]) + ' <span class="tb-doux">— ' + echap(k[0].c.titre) + '</span></li>';
      }).join('') + '</ul><p class="tb-doux">Relis l’exemple corrigé de la méthode, refais son « À vous de jouer », ' +
        'puis un exercice de sa partie ; une série de cartes flash dira ensuite si c’est acquis.</p></div>';
    }

    h += '<div class="tb-bloc"><h2>Mon travail semaine par semaine</h2>' + graphique(T) + '</div>';

    h += '<h2>Mes chapitres</h2>';
    if (!actifs.length) h += '<p class="tb-doux">Rien pour l’instant : fais un exercice, une série de cartes flash ou ' +
      'un DS blanc, et ton travail apparaîtra ici.</p>';
    actifs.forEach(function (x, k) { h += chapitre(x, k === 0); });
    // mes données : qui les voit, combien de temps ; l'élève libre peut tout effacer lui-même
    h += '<div class="tb-bloc"><h2>Mes données</h2><p class="tb-doux">Le site ne connaît que ton code, jamais ton nom. ' +
      'Ton code ouvre ce tableau de bord : ne le montre pas. ' + (T.libre
        ? 'Tout est effacé après 30 jours sans activité, et chaque année le 31 août.</p>' +
          '<p><button type="button" class="tb-effacer" id="tb-effacer">Supprimer mon code et tout mon travail</button></p>'
        : 'Ton professeur voit ton travail ; tout est effacé à la fin de l’année scolaire. Pour faire effacer tes données ' +
          'plus tôt, demande-le à ton professeur.</p>') +
      '<p class="tb-doux"><a href="confidentialite.html#eleves">Ce que le site enregistre</a></p></div>';
    app.innerHTML = h;
    survol();
    if ($('tb-effacer')) $('tb-effacer').onclick = function () {
      if (!confirm('Supprimer ton code et tout ton travail enregistré (exercices, DS blancs, cartes flash) ?\n' +
                   'C’est définitif : ton code ne marchera plus.')) return;
      var corps = new URLSearchParams({action: 'effacerlibre', code: eleve.code});
      fetch(CFG.api, {method: 'POST', body: corps}).then(function (r) { return r.json(); }).then(function (j) {
        mesurer('code élève supprimé', {resultat: j.ok ? 'ok' : j.erreur});
        if (!j.ok) return alert('Erreur : ' + j.erreur);
        try { localStorage.removeItem('fdm-eleve:v1'); } catch (e) {}
        app.innerHTML = '<div class="tb-bloc"><p>Ton code et ton travail sont supprimés.</p>' +
          '<p><a href="connexion.html">Créer un nouveau code</a> si tu le souhaites.</p></div>';
      }).catch(function () { alert('Pas de connexion au site : réessaie dans un instant.'); });
    };
    mesurer('tableau de bord', {etat: T.libre ? 'élève libre' : 'élève suivi', chapitres: actifs.length,
                                retravailler: ko.length, exercices: tranche(nbFaits)});
    // liens suivis depuis le tableau de bord : méthode, chapitre, DS blanc, cartes flash
    app.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a) return;
      var h = a.getAttribute('href');
      mesurer('tableau de bord lien', {lien: /#methode-/.test(h) ? 'méthode' : /se-tester/.test(h) ? 'DS blanc'
        : /cartes\.html/.test(h) ? 'cartes flash' : /index\.html$/.test(h) ? 'chapitre' : 'autre',
        bloc: a.closest('.tb-chap') ? 'chapitre' : 'à retravailler'});
    });
  }

  // nombre d'exercices en tranche (mesure d'audience : pas de profil trop précis)
  function tranche(n) { return n === 0 ? '0' : n < 10 ? '1-9' : n < 30 ? '10-29' : n < 100 ? '30-99' : '100+'; }
  function chiffre(n, texte) { return '<div class="tb-chiffre"><strong>' + n + '</strong><span>' + texte + '</span></div>'; }

  function lienPartie(c, n) {
    var p = c.parties.filter(function (q) { return q[0] === n; })[0];
    return p ? c.page + '/' + p[2] : c.page + '/index.html';
  }
  function lienMethode(c, m) {
    return '<a href="' + lienPartie(c, m[2]) + '#methode-' + m[0] + '">Méthode ' + m[0] + ' : ' + echap(m[1]) + '</a>';
  }

  function chapitre(x, ouvert) {
    var c = x.c, faits = Object.keys(x.faits).length, total = c.exos.filter(Boolean).length;
    var justes = 0, questions = 0;
    x.seances.forEach(function (s) { questions += s[2]; justes += s[3]; });
    var ds = x.dsblancs[x.dsblancs.length - 1];
    var resume = [nb(faits, 'exercice') + (total ? ' sur ' + total : ''),
      ds ? 'DS blanc le ' + date(ds[1]) : (c.tester ? 'DS blanc pas encore fait' : ''),
      x.seances.length ? nb(x.seances.length, 'série') + ' de cartes (' + Math.round(100 * justes / questions) + ' % justes)'
        : (c.flash ? 'aucune série de cartes' : '')].filter(Boolean).join(' · ');
    var h = '<details class="tb-bloc tb-chap"' + (ouvert ? ' open' : '') + '><summary><span class="titre">' + echap(c.titre) +
      '</span><span class="resume">' + echap(c.niveau) + ' — ' + resume + '</span></summary>';
    if (total) h += '<p><span class="tb-jauge" title="' + faits + ' sur ' + total + '"><span style="width:' +
      Math.round(100 * faits / total) + '%"></span></span> ' + nb(faits, 'exercice fait', 'exercices faits') +
      ' sur ' + total + '</p>';
    if (ds) h += '<p>Dernier DS blanc, le ' + date(ds[1]) + ' : ' + nb(ds[2], 'méthode acquise', 'méthodes acquises') + ', ' +
      nb(ds[3], 'à retravailler', 'à retravailler') + '.</p>';
    // méthodes
    if (c.methodes.length) {
      h += '<table class="tb-table"><thead><tr><th>Méthode</th><th class="n">Exercices</th><th class="n">Cartes justes</th>' +
        '<th>État</th></tr></thead><tbody>';
      c.methodes.forEach(function (m) {
        var e = etatMethode(x, m[0]), f = 0;
        m[3].forEach(function (n) { if (x.faits[n]) f++; });
        var et = ETATS[e.etat];
        h += '<tr><td>' + lienMethode(c, m) + '</td><td class="n">' + (m[3].length ? f + '/' + m[3].length : '—') +
          '</td><td class="n">' + (e.n ? e.justes + '/' + e.n : '—') + '</td><td><span class="tb-etat ' + et[0] + '">' + et[1] +
          (e.ds ? ' (DS blanc)' : '') + '</span></td></tr>';
      });
      h += '</tbody></table>';
    }
    h += '<p class="tb-liens"><a href="' + c.page + '/index.html">Le chapitre</a>' +
      (c.tester ? '<a href="' + c.page + '/' + 'se-tester.html">Faire le DS blanc</a>' : '') +
      (c.flash ? '<a href="' + c.page + '/cartes.html">Cartes flash</a>' : '') + '</p></details>';
    return h;
  }

  // ---------- graphique : exercices comptés par semaine (lundi), au plus 26 semaines ----------
  function lundi(t) {
    var d = new Date(t);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getTime();
  }
  var SEMAINES = [];
  function graphique(T) {
    var dates = [].concat(T.faits.map(function (f) { return f[1]; }), T.seances.map(function (s) { return s[1]; }),
      T.dsblancs.map(function (d) { return d[1]; })).filter(Boolean);
    var fin = lundi(Date.now()), debut = lundi(Math.min.apply(null, dates.concat([fin - 7 * 7 * JOUR])));
    debut = Math.max(debut, fin - 25 * 7 * JOUR);
    SEMAINES = [];
    for (var t = debut; t <= fin + JOUR; t = lundi(t + 8 * JOUR)) SEMAINES.push({t: t, exos: 0, series: 0, ds: 0});
    function semaine(t) {
      for (var k = SEMAINES.length - 1; k >= 0; k--) if (t >= SEMAINES[k].t) return SEMAINES[k];
      return null;
    }
    T.faits.forEach(function (f) { var s = semaine(f[1]); if (s) s.exos++; });
    T.seances.forEach(function (x) { var s = semaine(x[1]); if (s) s.series++; });
    T.dsblancs.forEach(function (x) { var s = semaine(x[1]); if (s) s.ds++; });

    var n = SEMAINES.length, W = 640, H = 190, g = 30, d = 6, hT = 18, b = 24, lp = W - g - d, hp = H - hT - b;
    var max = Math.max.apply(null, SEMAINES.map(function (s) { return s.exos; }));
    var pas = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : 20, haut = Math.max(pas, Math.ceil(max / pas) * pas);
    var y = function (v) { return hT + hp - hp * v / haut; }, col = lp / n, lb = Math.min(28, col * 0.62);
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Exercices comptés par semaine">';
    for (var v = 0; v <= haut; v += pas) {
      s += '<line class="' + (v ? 'grille' : 'axe') + '" x1="' + g + '" x2="' + (W - d) + '" y1="' + y(v) + '" y2="' + y(v) + '"/>' +
        '<text x="' + (g - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    var tous = Math.ceil(n / 8), imax = -1;
    SEMAINES.forEach(function (w, k) { if (w.exos === max && max) imax = k; });
    SEMAINES.forEach(function (w, k) {
      var cx = g + col * (k + 0.5), x0 = cx - lb / 2, h = hp * w.exos / haut, r = Math.min(4, h, lb / 2);
      s += '<rect class="cible" data-k="' + k + '" tabindex="0" x="' + (g + col * k) + '" y="' + hT + '" width="' + col +
        '" height="' + hp + '" fill="transparent"/>';
      s += w.exos ? '<path class="barre" d="M' + x0 + ',' + y(0) + 'V' + (y(0) - h + r) + 'Q' + x0 + ',' + (y(0) - h) + ' ' + (x0 + r) +
        ',' + (y(0) - h) + 'H' + (x0 + lb - r) + 'Q' + (x0 + lb) + ',' + (y(0) - h) + ' ' + (x0 + lb) + ',' + (y(0) - h + r) +
        'V' + y(0) + 'Z"/>' : '<rect class="barre vide" x="' + x0 + '" y="' + (y(0) - 2) + '" width="' + lb + '" height="2"/>';
      if (k === imax || (k === n - 1 && w.exos))
        s += '<text class="val" x="' + cx + '" y="' + (y(w.exos) - 5) + '" text-anchor="middle">' + w.exos + '</text>';
      if ((n - 1 - k) % tous === 0) {
        var dd = new Date(w.t);
        s += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + dd.getDate() + '/' + (dd.getMonth() + 1) + '</text>';
      }
    });
    s += '</svg>';
    var lignes = SEMAINES.slice().reverse().filter(function (w) { return w.exos || w.series || w.ds; }).map(function (w) {
      return '<tr><td>Semaine du ' + date(w.t) + '</td><td class="n">' + w.exos + '</td><td class="n">' + w.series +
        '</td><td class="n">' + w.ds + '</td></tr>';
    }).join('');
    return '<div class="tb-graphe" id="tb-graphe">' + s + '<div class="tb-bulle" id="tb-bulle" hidden></div></div>' +
      '<p class="tb-doux">Exercices comptés chaque semaine (semaines commençant le lundi).</p>' +
      (lignes ? '<details><summary>Voir en tableau</summary><table class="tb-table"><thead><tr><th>Semaine</th>' +
        '<th class="n">Exercices</th><th class="n">Séries de cartes</th><th class="n">DS blancs</th></tr></thead><tbody>' +
        lignes + '</tbody></table></details>' : '');
  }
  function survol() {
    var z = $('tb-graphe'), bulle = $('tb-bulle');
    if (!z) return;
    function montrer(e) {
      var c = e.target.closest('.cible');
      if (!c) return;
      var w = SEMAINES[+c.dataset.k], r = c.getBoundingClientRect(), zr = z.getBoundingClientRect();
      bulle.innerHTML = '<strong>Semaine du ' + date(w.t) + '</strong><br>' + nb(w.exos, 'exercice') +
        (w.series ? ' · ' + nb(w.series, 'série') + ' de cartes' : '') + (w.ds ? ' · ' + nb(w.ds, 'DS blanc', 'DS blancs') : '');
      bulle.hidden = false;
      var x = r.left - zr.left + r.width / 2;
      bulle.style.left = Math.max(80, Math.min(zr.width - 80, x)) + 'px';
      bulle.style.top = (r.top - zr.top + 14) + 'px';
    }
    z.addEventListener('mouseover', montrer);
    z.addEventListener('focusin', montrer);
    z.addEventListener('mouseleave', function () { bulle.hidden = true; });
    z.addEventListener('focusout', function () { bulle.hidden = true; });
  }
})();
