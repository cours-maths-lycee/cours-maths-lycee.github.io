/* Traitement des suggestions (traiter-suggestions.html, page du professeur ; scripts/site_suggestions.py).
   publier.py écrit avant ce fichier : var FDM_TRAITER = {api, auteur, journaux: {<libellé du niveau>: <journal>}}.
   La clé du professeur (secret CLE_PROF du Worker) est demandée une fois et gardée dans ce
   navigateur (localStorage fdm-traiter:cle) ; sans elle, le serveur ne renvoie rien.
   Serveur (scripts/api/src/suggestions.js) : ?suggestions=CLE, action=suggavis, action=suggeffacer.
   Le prompt reprend les suggestions cochées, un bloc par niveau au format du journal Prompts/,
   sans le nom ni l'adresse de la personne. */
(function () {
  'use strict';
  var CFG = window.FDM_TRAITER || {};
  var CLE_STOCK = 'fdm-traiter:cle';
  var app = document.getElementById('ts-app');
  var cle = '', liste = [], coches = {}, filtre = {etat: 'atraiter', niveau: ''};
  var NOMS = {nouvelle: 'nouvelle', retenue: 'retenue', ecartee: 'écartée', envoyee: 'envoyée à l’IA',
              traitee: 'traitée'};
  var FILTRES = [['atraiter', 'À traiter (nouvelles et retenues)'], ['nouvelle', 'Nouvelles'], ['retenue', 'Retenues'],
                 ['envoyee', 'Envoyées à l’IA'], ['finies', 'Traitées ou écartées'], ['toutes', 'Toutes']];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function date(t) {
    return new Date(t).toLocaleString('fr-FR', {day: '2-digit', month: '2-digit', year: '2-digit',
                                                 hour: '2-digit', minute: '2-digit'});
  }
  function lireCle() { try { return localStorage.getItem(CLE_STOCK) || ''; } catch (e) { return ''; } }
  function garderCle(k) { try { if (k) localStorage.setItem(CLE_STOCK, k); else localStorage.removeItem(CLE_STOCK); } catch (e) {} }

  function poster(params) {
    params.cle = cle;
    return fetch(CFG.api, {method: 'POST', body: new URLSearchParams(params)}).then(function (r) { return r.json(); });
  }

  // ---------- clé ----------
  function demanderCle(message) {
    app.innerHTML = '<form class="ts-bloc ts-cle"><p>Page réservée au professeur. Clé du professeur ' +
      '(fichier <code>cle.txt</code> du dossier des élèves) :</p><p><input type="password" autocomplete="off" ' +
      'size="30" required> <button class="ts-bouton" type="submit">Ouvrir</button></p>' +
      (message ? '<p class="ts-doux">' + esc(message) + '</p>' : '') +
      '<p class="ts-doux">La clé reste dans ce navigateur. Sur un ordinateur partagé, cliquez sur « Oublier la clé » ' +
      'en partant.</p></form>';
    var f = app.querySelector('form');
    f.onsubmit = function (e) {
      e.preventDefault();
      cle = f.querySelector('input').value.trim();
      charger(true);
    };
  }

  function charger(nouvelleCle) {
    fetch(CFG.api + '?suggestions=' + encodeURIComponent(cle)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { garderCle(''); return demanderCle(j.erreur === 'clé refusée' ? 'Clé refusée.' : 'Erreur : ' + j.erreur); }
      if (nouvelleCle) garderCle(cle);
      liste = j.suggestions || [];
      liste.forEach(function (s) { if (!(s.id in coches)) coches[s.id] = s.etat === 'retenue'; });
      afficher();
    }).catch(function () { app.innerHTML = '<p>Pas de connexion au serveur : réessayez dans un instant.</p>'; });
  }

  // ---------- liste ----------
  function visible(s) {
    var e = filtre.etat;
    if (filtre.niveau && s.niveau !== filtre.niveau) return false;
    if (e === 'toutes') return true;
    if (e === 'atraiter') return s.etat === 'nouvelle' || s.etat === 'retenue';
    if (e === 'finies') return s.etat === 'traitee' || s.etat === 'ecartee';
    return s.etat === e;
  }
  function compte(etat) { return liste.filter(function (s) { return s.etat === etat; }).length; }

  function carte(s) {
    var sujet = encodeURIComponent('Votre suggestion sur Faire des maths');
    var corps = encodeURIComponent('Bonjour,\n\nMerci pour votre suggestion sur « ' + (s.passage || '') + ' » (' +
      (s.lien || '') + ').\n\n\n\n' + (CFG.auteur || '') + '\nfaire-des-maths.fr');
    var boutons = '';
    if (s.etat !== 'retenue') boutons += '<button class="ts-bouton second" data-etat="retenue">Retenir</button>';
    if (s.etat !== 'ecartee') boutons += '<button class="ts-bouton second" data-etat="ecartee">Écarter</button>';
    if (s.etat !== 'traitee') boutons += '<button class="ts-bouton second" data-etat="traitee">Traitée</button>';
    if (s.etat !== 'nouvelle') boutons += '<button class="ts-bouton second" data-etat="nouvelle">Remettre à traiter</button>';
    return '<article class="ts-sugg ' + s.etat + '" data-id="' + s.id + '">' +
      '<div class="ts-tete"><label><input type="checkbox" class="ts-coche"' + (coches[s.id] ? ' checked' : '') +
      '> ' + esc(s.niveau || 'Hors chapitre') + (s.chapitre ? ' · ' + esc(s.chapitre) : '') + '</label>' +
      '<span class="ts-etat">' + esc(NOMS[s.etat] || s.etat) + '</span></div>' +
      '<p><a href="' + esc(s.lien) + '" target="_blank" rel="noopener">' + esc(s.passage || s.lien) + '</a></p>' +
      '<p class="ts-doux">' + date(s.recu) + ' — ' + esc(s.nom) + ' · <a href="mailto:' + esc(s.email) + '?subject=' +
      sujet + '&body=' + corps + '">Répondre</a></p>' +
      '<h3>Problème repéré</h3><p>' + esc(s.probleme) + '</p>' +
      '<h3>Amélioration proposée</h3><p>' + esc(s.amelioration) + '</p>' +
      '<h3>Mon avis <span class="ts-doux ts-enreg"></span></h3><textarea rows="2" class="ts-avis" placeholder="' +
      'Ce que l’IA doit faire : d’accord, pas d’accord, à nuancer…">' + esc(s.avis) + '</textarea>' +
      '<div class="ts-actions">' + boutons +
      '<button class="ts-bouton danger" data-supprimer="1">Supprimer</button></div></article>';
  }

  function afficher() {
    var niveaux = [];
    liste.forEach(function (s) { if (s.niveau && niveaux.indexOf(s.niveau) < 0) niveaux.push(s.niveau); });
    var vus = liste.filter(visible), n = liste.filter(function (s) { return coches[s.id]; }).length;
    var h = '<p class="ts-doux">' + liste.length + ' suggestion' + (liste.length > 1 ? 's' : '') + ' : ' +
      compte('nouvelle') + ' nouvelle(s), ' + compte('retenue') + ' retenue(s), ' + compte('envoyee') +
      ' envoyée(s) à l’IA. Une suggestion traitée ou écartée est effacée 30 jours après ; toutes, un an après ' +
      'leur envoi.</p>' +
      '<div class="ts-barre"><select id="ts-f-etat">' + FILTRES.map(function (f) {
        return '<option value="' + f[0] + '"' + (filtre.etat === f[0] ? ' selected' : '') + '>' + f[1] + '</option>';
      }).join('') + '</select><select id="ts-f-niveau"><option value="">Tous les niveaux</option>' +
      niveaux.map(function (v) {
        return '<option' + (filtre.niveau === v ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('') + '</select><button class="ts-bouton second" id="ts-oublier">Oublier la clé</button></div>';
    h += vus.length ? vus.map(carte).join('') : '<p class="ts-doux">Aucune suggestion ici.</p>';
    h += '<div class="ts-bloc"><h2>Prompt pour l’IA</h2><p class="ts-doux">Les suggestions cochées (' + n +
      '), un bloc par niveau, sans nom ni adresse. Les retenues sont cochées d’office.</p>' +
      '<p><button class="ts-bouton" id="ts-faire"' + (n ? '' : ' disabled') + '>Faire le prompt</button></p>' +
      '<div id="ts-sortie"></div></div>';
    app.innerHTML = h;
    brancher();
  }

  function trouver(id) { return liste.filter(function (s) { return s.id === id; })[0]; }

  function brancher() {
    document.getElementById('ts-f-etat').onchange = function () { filtre.etat = this.value; afficher(); };
    document.getElementById('ts-f-niveau').onchange = function () { filtre.niveau = this.value; afficher(); };
    document.getElementById('ts-oublier').onclick = function () { garderCle(''); cle = ''; liste = []; demanderCle(); };
    document.getElementById('ts-faire').onclick = faireLePrompt;
    app.querySelectorAll('.ts-sugg').forEach(function (el) {
      var id = +el.dataset.id, s = trouver(id);
      el.querySelector('.ts-coche').onchange = function () { coches[id] = this.checked; majBoutonPrompt(); };
      var zone = el.querySelector('.ts-avis'), marque = el.querySelector('.ts-enreg');
      zone.onchange = function () {
        var v = zone.value.trim();
        marque.textContent = 'enregistrement…';
        poster({action: 'suggavis', id: id, avis: v}).then(function (j) {
          if (j.ok) s.avis = v;
          marque.textContent = j.ok ? 'enregistré' : 'erreur : ' + j.erreur;
        }).catch(function () { marque.textContent = 'pas de connexion : avis non enregistré'; });
      };
      el.querySelectorAll('[data-etat]').forEach(function (b) {
        b.onclick = function () {
          var etat = b.dataset.etat;
          poster({action: 'suggavis', id: id, etat: etat, avis: zone.value.trim()}).then(function (j) {
            if (!j.ok) return alert('Erreur : ' + j.erreur);
            s.etat = etat; s.avis = zone.value.trim();
            if (etat === 'retenue') coches[id] = true;
            if (etat === 'ecartee' || etat === 'traitee') coches[id] = false;
            afficher();
          });
        };
      });
      el.querySelector('[data-supprimer]').onclick = function () {
        if (!confirm('Supprimer définitivement cette suggestion (avec le nom et l’adresse de la personne) ?')) return;
        poster({action: 'suggeffacer', ids: String(id)}).then(function (j) {
          if (!j.ok) return alert('Erreur : ' + j.erreur);
          liste = liste.filter(function (x) { return x.id !== id; });
          delete coches[id];
          afficher();
        });
      };
    });
  }
  function majBoutonPrompt() {
    var n = liste.filter(function (s) { return coches[s.id]; }).length, b = document.getElementById('ts-faire');
    b.disabled = !n;
    b.closest('.ts-bloc').querySelector('.ts-doux').textContent = 'Les suggestions cochées (' + n +
      '), un bloc par niveau, sans nom ni adresse. Les retenues sont cochées d’office.';
  }

  // ---------- prompt ----------
  function retrait(texte) { return String(texte || '').trim().replace(/\s*\n\s*/g, '\n   '); }
  function faireLePrompt() {
    var choisies = liste.filter(function (s) { return coches[s.id]; }).sort(function (a, b) {
      return (a.niveau || '').localeCompare(b.niveau || '') || (a.chapitre || '').localeCompare(b.chapitre || '', 'fr',
        {numeric: true}) || a.recu - b.recu;
    });
    var parNiveau = {}, ordre = [];
    choisies.forEach(function (s) {
      var n = s.niveau || 'Hors chapitre';
      if (!parNiveau[n]) { parNiveau[n] = []; ordre.push(n); }
      parNiveau[n].push(s);
    });
    var blocs = ordre.map(function (niv) {
      var t = '--------------------------------------------------------------\n' + niv + '\n' +
        'suggestions de lecteurs du site (mode Contribuer)\n' +
        'Pour chacune : suivre mon avis quand il y en a un ; sans avis, juger toi-même si la suggestion améliore ' +
        'le document (charte de CLAUDE.md), et dire ton choix. Répercuter sur les documents liés.\n';
      var chap = null, k = 0;
      parNiveau[niv].forEach(function (s) {
        if (s.chapitre !== chap) { chap = s.chapitre; t += '\n' + (chap || 'Pages générales du site') + '\n'; }
        k++;
        t += k + ') ' + (s.passage || '') + '\n   lien : ' + s.lien + '\n   problème signalé : ' + retrait(s.probleme) +
          '\n   amélioration proposée : ' + retrait(s.amelioration) +
          (s.avis ? '\n   mon avis : ' + retrait(s.avis) : '') + '\n';
      });
      return t;
    });
    var ou = ordre.map(function (n) { return (CFG.journaux || {})[n] ? n + ' : ' + CFG.journaux[n] : ''; })
      .filter(Boolean).join(' ; ');
    var sortie = document.getElementById('ts-sortie');
    sortie.innerHTML = '<p class="ts-doux">À coller à la fin du journal du niveau' + (ou ? ' (' + esc(ou) + ')' : '') +
      ', puis demander « relecture » à Claude.</p><textarea id="ts-prompt" readonly></textarea>' +
      '<div class="ts-actions"><button class="ts-bouton" id="ts-copier">Copier</button>' +
      '<button class="ts-bouton second" id="ts-envoyees">Marquer comme envoyées à l’IA</button>' +
      '<span class="ts-doux" id="ts-msg"></span></div>';
    var zone = document.getElementById('ts-prompt'), msg = document.getElementById('ts-msg');
    zone.value = blocs.join('\n');
    document.getElementById('ts-copier').onclick = function () {
      zone.select();
      (navigator.clipboard ? navigator.clipboard.writeText(zone.value) : Promise.reject())
        .then(function () { msg.textContent = 'Copié.'; })
        .catch(function () { document.execCommand('copy'); msg.textContent = 'Copié.'; });
    };
    document.getElementById('ts-envoyees').onclick = function () {
      Promise.all(choisies.map(function (s) { return poster({action: 'suggavis', id: s.id, etat: 'envoyee'}); }))
        .then(function () {
          choisies.forEach(function (s) { s.etat = 'envoyee'; coches[s.id] = false; });
          afficher();
          var p = document.createElement('p');
          p.className = 'ts-doux';
          p.textContent = choisies.length + ' suggestion(s) marquée(s) « envoyée à l’IA ». Une fois le travail ' +
            'relu : filtre « Envoyées à l’IA », puis « Traitée ».';
          document.getElementById('ts-sortie').appendChild(p);
        });
    };
  }

  cle = lireCle();
  if (cle) charger(false); else demanderCle();
})();
