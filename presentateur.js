/* Mode présentateur des pages de partie d'un cours et des pages d'exercices :
   projeter en classe. Plein écran, sans menu ni navigation, tout replié comme le
   document élève ; un clic sur « Correction » ou « Corrigé » la déplie au tableau.
   Deux largeurs : pleine, ou
   demi (texte à gauche, zone blanche à droite pour écrire sur le tableau blanc
   où l'on projette), avec un trait à déplacer à la souris entre les deux. La zone
   blanche peut porter un quadrillage ou un repère. A− et A+ ajustent la taille du
   texte à la salle, séparément pour chaque largeur ; le navigateur retient ces
   réglages, la dernière largeur, la place du trait (remis au milieu quand on
   change de largeur) et la taille des carreaux.
   Les boutons sont dans un menu en bas à droite (le haut de l'image est souvent
   coupé par le vidéoprojecteur), ouvert au survol de l'icône ou par un clic.
   Page d'exercices : un champ du menu mène à l'exercice n.
   Page de partie d'un cours : « Partie précédente » et « Partie suivante » (séances de
   2 h) remplacent le contenu sur place, sans quitter le plein écran (un changement de
   page le quitterait) ; en quittant le mode, la nouvelle page est rechargée, avec ses
   boutons (IA, suggestions…).
   Corrigé succinct (corrigés de fiche, exemples corrigés, À vous de jouer) : tiré du
   corrigé détaillé, rien n'est écrit à part. Pour chaque question (\cas), les lignes
   qui portent un résultat (\res), sans les explications en gris, sauf celles qui
   portent elles-mêmes un \res (conclusion écrite seulement en gris) ; sans \res, la
   dernière ligne de la question ; les figures et les tableaux restent, en entier
   (pas de \res dans les cases d'un tableau : % lint-ok). \res du cours : classe resc,
   sans couleur. À vous de jouer sans \res : les réponses courtes du \reponse
   (div.succinct-avj, tex2html.py).
   Repère : de −5 à 5 sur chaque axe par défaut, pas de 1 ; bornes réglables dans le menu
   (x de … à …, y de … à …, chaque intervalle contient 0 pour que les axes se voient),
   retenues par le navigateur ; ↺ revient à −5 ; 5.
   Cartes flash (chapitre qui a des cartes) : en tête de partie, un lien vers une série en
   classe sur les parties précédentes (réactiver) ; en fin de partie, jusqu'à celle-ci. Liens
   discrets, en petit à droite, affichés seulement dans ce mode ; ils ouvrent le tableau de bord
   de cartes-flash-enseignants.html (chapitre et parties cochés) dans un nouvel onglet.
   Titre vidéo (capsules des méthodes, filmées au téléphone devant le tableau, sans montage) :
   seulement pour l'auteur du site, reconnu à son espace « Mes classes » (fonction auteur). Le bouton
   du menu (ou T) met la méthode lue en haut de l'écran (la première dont le titre est visible,
   sinon celle qui occupe le haut), puis la couvre d'un carton plein écran, noir sur blanc :
   niveau, chapitre, partie, titre de la méthode, adresse du site. Il reste la durée réglée
   (15 s par défaut, retenue), le temps de lancer l'enregistrement et de se placer, puis
   s'efface en fondu ; un clic sur le carton l'efface tout de suite. Pendant et après, le menu
   et le pointeur sont invisibles, jusqu'au premier mouvement de la souris.
   Carton de fin (barre d'espace ou bouton « Fin ») : « C'est à toi de jouer ! », la correction sur le site,
   la devise ; apparaît en fondu et reste jusqu'à un clic ou un nouvel appui sur Espace.
   Raccourcis clavier (hors champ de saisie) : P entre dans le mode ou le quitte, M affiche ou
   masque le menu, ← et → changent de partie (cours), T lance le titre vidéo ; la liste : bouton ⌨.
   Styles : tex2html.css (html.presentateur). Les boutons ne sont créés qu'ici :
   sans script, rien ne change. */
(function () {
  'use strict';
  // largeurs de page de référence : le contenu s'agrandit pour remplir sa place
  var LARGEUR = 1100;
  var LARGEUR_DEMI = 800;   // plus étroite : le texte reste lisible du fond de la classe
  // réglage de A− et A+, par rapport à la taille automatique
  var PAS = 0.1, ZOOM_MIN = 0.7, ZOOM_MAX = 2;
  // part de la largeur laissée au cours par le trait
  var PARTAGE_MIN = 0.25, PARTAGE_MAX = 0.85;
  // côté des carreaux du quadrillage, en pixels
  var CARREAU = 40, CARREAU_PAS = 4, CARREAU_MIN = 16, CARREAU_MAX = 48;
  var CLE = 'presentateur';
  // bornes du repère : par défaut, et extrêmes permis (au-delà, les nombres ne se lisent plus)
  var REPERE = {xmin: -5, xmax: 5, ymin: -5, ymax: 5}, REPERE_MAX = 20;
  // titre vidéo : durée à l'écran (secondes), puis fondu (millisecondes, comme dans tex2html.css)
  var TITRE = 15, TITRE_MIN = 3, TITRE_MAX = 60, FONDU = 1500;
  var ROMAINS =['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
  // racine du site, lue dans l'adresse de ce script (cartes-flash.html y est)
  var racineSite = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
  var racine = document.documentElement;
  var page = document.querySelector('main.lecture');
  var surTitre = document.querySelector('h1.titre-partie .sur-titre');
  if (!page || !surTitre) return;
  var pageExercices = surTitre.textContent === 'Exercices';   // lu avant d'y ajouter le bouton d'entrée
  var avant = null;   // état à retrouver en quittant
  var change = false; // partie changée sur place (Partie précédente / suivante)
  var fond = null;    // zone blanche : null, 'quadrillage' ou 'repere' (vide à chaque entrée)

  /* Mesure d'audience (mesure.js, Umami) : adoption du mode par les enseignants.
     « mode présentateur » à l'entrée : page, type (cours, exercices), largeur, corrige ;
     « fin présentateur » en quittant (ou en fermant la page) : page d'entrée, minutes,
     corrections (volets dépliés), outils servis (A±, largeur, succinct, quadrillage,
     repère, parties voisines, aller à l'exercice). Les volets dépliés pendant le mode ne
     sont pas comptés en « ouverture corrigé » (mesure.js), qui mesure le travail des élèves. */
  var seance = null;
  function mesurer(nom, donnees) { if (window.umTrack) window.umTrack(nom, donnees); }
  function noter(outil) { if (seance) seance.outils[outil] = true; }
  function finSeance() {
    if (!seance) return;
    mesurer('fin présentateur', {
      page: seance.page,
      minutes: Math.round((Date.now() - seance.debut) / 60000),
      corrections: seance.corrections,
      outils: Object.keys(seance.outils).sort().join(', ') || 'aucun'
    });
    seance = null;
  }
  window.addEventListener('pagehide', finSeance);
  document.addEventListener('toggle', function (e) {
    if (seance && e.target.open && e.target.tagName === 'DETAILS') {
      seance.corrections++;
    }
  }, true);

  function borne(z) {
    return typeof z === 'number' && isFinite(z) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) : 1;
  }

  function bornePartage(p) {
    return typeof p === 'number' && isFinite(p) ? Math.min(PARTAGE_MAX, Math.max(PARTAGE_MIN, p)) : 0.5;
  }

  // ramène aussi sur un cran une taille retenue par le navigateur avec une ancienne échelle
  function borneCarreau(c) {
    if (typeof c !== 'number' || !isFinite(c)) return CARREAU;
    return Math.min(CARREAU_MAX, Math.max(CARREAU_MIN, Math.round(c / CARREAU_PAS) * CARREAU_PAS));
  }

  // bornes entières, 0 compris (axes visibles), au moins une unité sur chaque axe ;
  // une valeur refusée garde celle de ref (bornes en cours, ou par défaut)
  function borneRepere(r, ref) {
    function b(v, defaut, min, max) {
      v = Math.round(+v);
      return isFinite(v) && v >= min && v <= max ? v : defaut;
    }
    r = r || {};
    ref = ref || REPERE;
    var n = {xmin: b(r.xmin, ref.xmin, -REPERE_MAX, 0), xmax: b(r.xmax, ref.xmax, 0, REPERE_MAX),
             ymin: b(r.ymin, ref.ymin, -REPERE_MAX, 0), ymax: b(r.ymax, ref.ymax, 0, REPERE_MAX)};
    if (n.xmin === n.xmax) n.xmax = 1;
    if (n.ymin === n.ymax) n.ymax = 1;
    return n;
  }

  // réglages retenus par le navigateur (facultatifs : stockage parfois bloqué)
  function borneTitre(t) {
    t = Math.round(+t);
    return isFinite(t) ? Math.min(TITRE_MAX, Math.max(TITRE_MIN, t)) : TITRE;
  }

  var reglage = {demi: false, succinct: false, zoom: {plein: 1, demi: 1}, partage: 0.5, carreau: CARREAU,
                 repere: borneRepere(REPERE), titre: TITRE};
  try {
    var lu = JSON.parse(window.localStorage.getItem(CLE));
    if (lu) {
      reglage.demi = lu.demi === true;
      reglage.succinct = lu.succinct === true;
      if (lu.zoom) reglage.zoom = {plein: borne(lu.zoom.plein), demi: borne(lu.zoom.demi)};
      reglage.partage = bornePartage(lu.partage);
      reglage.carreau = borneCarreau(lu.carreau);
      reglage.repere = borneRepere(lu.repere);
      if (lu.titre !== undefined) reglage.titre = borneTitre(lu.titre);
    }
  } catch (e) {}

  function retenir() {
    try { window.localStorage.setItem(CLE, JSON.stringify(reglage)); } catch (e) {}
  }

  function mode() { return reglage.demi ? 'demi' : 'plein'; }

  function agrandir() {
    // calculé à l'entrée, aux boutons et au passage en plein écran seulement : Ctrl + et Ctrl - restent actifs.
    // En demi-largeur, la taille ne suit pas le trait : le déplacer recompose le texte sans le rapetisser.
    if (!racine.classList.contains('presentateur')) { page.style.zoom = ''; return; }
    var base = reglage.demi ? window.innerWidth / 2 / LARGEUR_DEMI : window.innerWidth / LARGEUR;
    page.style.zoom = Math.max(1, base) * reglage.zoom[mode()];
  }

  function libeller() {
    largeur.textContent = reglage.demi ? 'Pleine largeur' : 'Demi-largeur';
    largeur.title = reglage.demi ? 'Le texte sur toute la largeur de l’écran'
      : 'Le texte à gauche, une zone blanche à droite pour écrire au tableau';
    moins.disabled = reglage.zoom[mode()] <= ZOOM_MIN;
    plus.disabled = reglage.zoom[mode()] >= ZOOM_MAX;
    quadrillage.hidden = repere.hidden = !reglage.demi;
    quadrillage.setAttribute('aria-pressed', fond === 'quadrillage');
    repere.setAttribute('aria-pressed', fond === 'repere');
    ligneCarreaux.hidden = !reglage.demi || fond !== 'quadrillage';
    ligneRepere.hidden = !reglage.demi || fond !== 'repere';
    ['xmin', 'xmax', 'ymin', 'ymax'].forEach(function (c) {
      if (document.activeElement !== champsRepere[c]) champsRepere[c].value = reglage.repere[c];
    });
    carreauMoins.disabled = reglage.carreau <= CARREAU_MIN;
    carreauPlus.disabled = reglage.carreau >= CARREAU_MAX;
    succinct.textContent = reglage.succinct ? 'Corrigé détaillé' : 'Corrigé succinct';
    succinct.title = reglage.succinct ? 'Les corrections en entier, avec les explications'
      : 'Les corrections réduites aux résultats';
    succinct.hidden = !page.querySelector(ZONES + ', .succinct-avj');
  }

  /* Corrigé succinct : marque, une fois par correction, ce qui reste affiché
     (.succ-garde) et ce qui disparaît (.succ-cache, sous html.presentateur-succinct). */
  var ZONES = 'details.corrige > .corps-corrige, details.correction > div';
  var RES = '.res, .resc';
  var LIGNE = '.calculs > div, .explique > div, p, li, table, .formule, .centre, h3, h4';
  var LAISSER = 'p.cas, details.ia, button';   // ni gardés ni cachés : leur règle à eux

  function garderLigne(garde, el) {
    // explication en gris qui porte le résultat (conclusion écrite seulement là) :
    // affichée, avec la ligne de calcul ou le texte qu'elle explique
    if (el.classList.contains('x') && el.previousElementSibling) {
      garde.push(el);
      el = el.previousElementSibling;
    }
    garde.push(el);
    // ligne de calcul : le membre de gauche avec le membre de droite
    if (el.classList.contains('d') && el.previousElementSibling) garde.push(el.previousElementSibling);
  }

  function derniereLigne(garde, segment) {
    for (var k = segment.length - 1; k >= 0; k--) {
      var el = segment[k];
      if (el.matches(LAISSER) || el.matches('p.note')) continue;
      if (el.classList.contains('calculs')) {
        var fin = el.querySelector(':scope > div:last-child');
        while (fin && fin.classList.contains('x')) fin = fin.previousElementSibling;
        if (fin) { garderLigne(garde, fin); return; }
      }
      garde.push(el);
      return;
    }
  }

  function cacherReste(el, garde) {
    [].forEach.call(el.children, function (c) {
      if (c.matches(LAISSER) || garde.indexOf(c) >= 0) return;
      if (garde.some(function (g) { return c.contains(g); })) cacherReste(c, garde);
      else c.classList.add('succ-cache');
    });
  }

  function preparerSuccinct() {
    page.querySelectorAll(ZONES).forEach(function (zone) {
      if (zone.classList.contains('succ-zone')) return;
      // À vous de jouer sans résultat marqué : les réponses courtes (div.succinct-avj, CSS)
      if (zone.parentNode.classList.contains('avj') && !zone.querySelector(RES)) return;
      zone.classList.add('succ-zone');
      var garde = [], segments = [[]];
      [].forEach.call(zone.children, function (c) {
        if (c.matches('p.cas') && segments[segments.length - 1].length) segments.push([]);
        segments[segments.length - 1].push(c);
      });
      segments.forEach(function (segment) {
        var avant = garde.length;
        segment.forEach(function (el) {
          var res = [].slice.call(el.querySelectorAll(RES));
          if (el.matches(RES)) res.push(el);
          res.forEach(function (r) {
            var l = r.closest(LIGNE);
            garderLigne(garde, l && zone.contains(l) && l !== zone ? l : r);
            // gris qui porte un \res (\rem, \justif) : reste affiché (tex2html.css)
            var gris = r.closest('.x, p.note');
            if (gris && zone.contains(gris)) gris.classList.add('succ-garde');
          });
        });
        // sans \res : la dernière ligne, sauf pour le chapeau qui précède les questions
        var chapeau = segments.length > 1 && !segment[0].matches('p.cas');
        if (garde.length === avant && !chapeau) derniereLigne(garde, segment);
        // figures et tableaux (de valeurs, de termes) restent, en entier
        segment.forEach(function (el) {
          [].forEach.call(el.querySelectorAll('img.fig, table'), function (f) { garde.push(f); });
          if (el.matches('img.fig, table')) garde.push(el);
        });
      });
      cacherReste(zone, garde);
    });
  }

  function basculerSuccinct() {
    noter('succinct');
    garderPassage(function () {
      reglage.succinct = !reglage.succinct;
      racine.classList.toggle('presentateur-succinct', reglage.succinct);
      libeller();
    });
    retenir();
  }

  // garde à l'écran le passage en cours de lecture : le texte se recompose à la nouvelle taille
  function garderPassage(changer) {
    var haut = 40;
    var point = document.elementFromPoint(window.innerWidth / 5, haut) || page;
    var r = point.getBoundingClientRect();
    var part = (haut - r.top) / (r.height || 1);
    changer();
    r = point.getBoundingClientRect();
    window.scrollBy(0, r.top + part * r.height - haut);
  }

  function basculer() {
    noter('largeur');
    garderPassage(function () {
      reglage.demi = !reglage.demi;
      reglage.partage = 0.5;   // changer de largeur remet le trait au milieu
      placerTrait();
      racine.classList.toggle('presentateur-demi', reglage.demi);
      agrandir();
      libeller();
    });
    dessiner();   // la zone blanche suit le trait
    retenir();
  }

  function zoomer(sens) {
    noter('taille');
    garderPassage(function () {
      reglage.zoom[mode()] = borne(Math.round((reglage.zoom[mode()] + sens * PAS) * 10) / 10);
      agrandir();
      libeller();
    });
    retenir();
  }

  /* Zone blanche : quadrillage ou repère, redessinés à chaque changement de taille.
     Traits fins noirs, pour le contraste sur le tableau. Positions et épaisseurs sont calées
     sur les pixels de l'écran : sinon, avec une mise à l'échelle ou un zoom du navigateur
     (125 %, 90 %…), l'arrondi épaissit certains traits à intervalles réguliers. */
  var ppx = 1;   // pixels de l'écran par pixel CSS, relu à chaque dessin

  function cale(v) { return Math.round(v * ppx) / ppx; }

  // arrondi vers le bas à mi-chemin (écran à 150 %) : un trait fin reste fin, et égal dans les deux sens
  function epaisseur(v) { return Math.max(1, Math.ceil(v * ppx - 0.5)) / ppx; }

  // chaque trait est un rectangle plein, aux bords exacts
  function verticale(x, y1, y2, e) { return 'M' + x + ' ' + y1 + 'H' + (x + e) + 'V' + y2 + 'H' + x + 'z'; }

  // (tracés dans le même sens que verticale : en sens opposés, les croisements resteraient blancs)
  function horizontale(y, x1, x2, e) { return 'M' + x1 + ' ' + y + 'H' + x2 + 'V' + (y + e) + 'H' + x1 + 'z'; }

  function dessinTraits(chemin) {
    return '<path d="' + chemin + '" fill="#000" shape-rendering="crispEdges"/>';
  }

  function dessinQuadrillage(l, h) {
    var c = Math.max(1, cale(reglage.carreau)), e = epaisseur(1), chemin = '', k;
    for (k = 1; k * c < l; k++) chemin += verticale(k * c, 0, h, e);
    for (k = 1; k * c < h; k++) chemin += horizontale(k * c, 0, l, e);
    return dessinTraits(chemin);
  }

  // repère orthonormé (bornes du menu, −5 à 5 par défaut), le plus grand possible et centré ;
  // marge plus large en haut : la flèche et le « y » échappent à l'image coupée ; à gauche et
  // en bas, de la place pour les nombres quand l'axe est au bord (bornes 0)
  function dessinRepere(l, h) {
    var r = reglage.repere;
    var MARGE = 14, MARGE_HAUT = 48;
    var gauche = r.xmin === 0 ? 60 : MARGE, bas = r.ymin === 0 ? 46 : MARGE;
    // étendue en unités : la grille, la flèche (une demi-unité au-delà du maximum), l'axe
    // prolongé d'une demi-unité côté négatif, un peu d'air
    var ex = r.xmax - r.xmin + 0.5 + (r.xmin < 0 ? 0.5 : 0) + 0.2;
    var ey = r.ymax - r.ymin + 0.5 + (r.ymin < 0 ? 0.5 : 0) + 0.2;
    var u = Math.max(10, cale(Math.floor(Math.min((l - gauche - MARGE) / ex, (h - MARGE_HAUT - bas) / ey))));
    var ox = cale(gauche + (l - gauche - MARGE - ex * u) / 2 + (0.1 + (r.xmin < 0 ? 0.5 : 0) - r.xmin) * u);
    var oy = cale(MARGE_HAUT + (h - MARGE_HAUT - bas - ey * u) / 2 + (0.1 + 0.5 + r.ymax) * u);
    var e = epaisseur(1), axe = epaisseur(2);
    // taille des nombres, lisibles du fond de la classe au vidéoprojecteur ; plafond : le plus
    // long des nombres de l'axe des abscisses (« −15 » : 3 signes) tient dans un carreau
    var signes = Math.max(String(r.xmin).length, String(r.xmax).length);
    var f = Math.round(Math.min(30, Math.max(14, u * 0.36), u / (0.6 * signes)));
    var fleche = Math.max(6, Math.round(u * 0.14));
    var droite = (r.xmax + 0.5) * u, haut = (r.ymax + 0.5) * u;   // bouts des axes, depuis l'origine
    var gaucheAxe = (r.xmin < 0 ? r.xmin - 0.5 : 0) * u, basAxe = (r.ymin < 0 ? r.ymin - 0.5 : 0) * u;
    var chemin = '', textes = '', i;

    function texte(x, y, ancre, contenu, classe) {
      // fond blanc : un trait qui toucherait le nombre se lirait comme un signe moins
      var large = contenu.length * f * 0.6, marge = f * 0.25;
      var gauche = ancre === 'middle' ? x - large / 2 : ancre === 'end' ? x - large : x;
      textes += '<rect x="' + (gauche - marge) + '" y="' + (y - f * 0.85) + '" width="' + (large + 2 * marge)
        + '" height="' + f + '" fill="#fff"/>';
      textes += '<text x="' + x + '" y="' + y + '" text-anchor="' + ancre + '" font-size="' + f + '"'
        + (classe ? ' class="' + classe + '"' : '') + '>' + contenu + '</text>';
    }
    function nombre(i) { return (i < 0 ? '−' : '') + Math.abs(i); }

    for (i = r.xmin; i <= r.xmax; i++) {
      chemin += verticale(ox + i * u, oy - r.ymax * u, oy - r.ymin * u + e, e);
      if (i !== 0) texte(ox + i * u, oy + Math.round(f * 1.15), 'middle', nombre(i));
    }
    for (i = r.ymin; i <= r.ymax; i++) {
      chemin += horizontale(oy - i * u, ox + r.xmin * u, ox + r.xmax * u + e, e);
      if (i !== 0) texte(ox - Math.round(f * 0.45), oy - i * u + Math.round(f * 0.35), 'end', nombre(i));
    }
    texte(ox - Math.round(f * 0.45), oy + Math.round(f * 1.15), 'end', 'O');
    texte(ox + droite, oy - Math.round(f * 0.5), 'end', 'x', 'nom-axe');
    texte(ox + Math.round(f * 0.6), oy - haut + Math.round(f * 0.7), 'start', 'y', 'nom-axe');
    var pointes = 'M' + (ox + droite + fleche) + ' ' + oy + 'l' + (-2 * fleche) + ' ' + (-fleche) + 'v' + (2 * fleche) + 'z'
      + 'M' + ox + ' ' + (oy - haut - fleche) + 'l' + (-fleche) + ' ' + (2 * fleche) + 'h' + (2 * fleche) + 'z';
    chemin += horizontale(oy, ox + gaucheAxe, ox + droite, axe) + verticale(ox, oy - haut, oy - basAxe, axe);
    return dessinTraits(chemin) + '<path d="' + pointes + '" fill="#000"/>' + textes;
  }

  function changerRepere(nouveau) {
    noter('bornes du repère');
    reglage.repere = borneRepere(nouveau, reglage.repere);
    dessiner();
    libeller();
    retenir();
  }

  function dessiner() {
    if (!fond) { tableau.innerHTML = ''; return; }
    ppx = window.devicePixelRatio || 1;
    var gauche = cale(window.innerWidth * reglage.partage);   // la zone elle-même démarre sur un pixel de l'écran
    var l = window.innerWidth - gauche, h = window.innerHeight;
    tableau.style.left = gauche + 'px';
    tableau.innerHTML = '<svg width="' + l + '" height="' + h + '" aria-hidden="true">'
      + (fond === 'repere' ? dessinRepere(l, h) : dessinQuadrillage(l, h)) + '</svg>';
  }

  function changerFond(nouveau) {
    noter(nouveau === 'repere' ? 'repère' : nouveau);
    fond = fond === nouveau ? null : nouveau;
    dessiner();
    libeller();
  }

  function changerCarreau(sens) {
    noter('carreaux');
    reglage.carreau = borneCarreau(reglage.carreau + sens * CARREAU_PAS);
    dessiner();
    libeller();
    retenir();
  }

  /* Titre vidéo : réservé à l'auteur du site, reconnu à l'espace « Mes classes » ouvert dans ce
     navigateur. Seule l'empreinte SHA-256 de son identifiant est ici (pas l'identifiant) ; le
     calcul (crypto.subtle) demande https ou localhost. Rappel : contrôle d'affichage, pas une
     protection (le carton ne montre que ce que la page montre déjà). */
  var AUTEUR = '1604c014257466381b5608528b83ce4b86c5c32d7178f7d91423248b9066b7fe';
  function auteur(rappel) {
    var ens = null;
    try { ens = (JSON.parse(window.localStorage.getItem('fdm-mes-classes:v1')) || {}).ens; } catch (x) {}
    if (!ens || !window.crypto || !crypto.subtle || !window.TextEncoder) return;
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(ens)).then(function (h) {
      var hex = [].map.call(new Uint8Array(h), function (o) { return ('0' + o.toString(16)).slice(-2); }).join('');
      if (hex === AUTEUR) rappel();
    }).catch(function () {});
  }

  // méthode (ou exercice) lue : la première dont le titre est visible, sinon celle qui occupe le haut
  function blocLu() {
    var blocs = page.querySelectorAll('section.boite.meth, section.exo'), haut = null;
    for (var i = 0; i < blocs.length; i++) {
      var h = blocs[i].querySelector('h3');
      var r = (h || blocs[i]).getBoundingClientRect(), b = blocs[i].getBoundingClientRect();
      if (r.top >= 0 && r.top < window.innerHeight) return blocs[i];
      if (!haut && b.top < 0 && b.bottom > 0) haut = blocs[i];
    }
    return haut;
  }

  // contenu d'un titre de la page, sans ses boutons ni ses marques (le rendu des formules est gardé)
  function copieTitre(el, enlever) {
    var c = el.cloneNode(true);
    c.querySelectorAll('button, .marteau-etat, ' + (enlever || 'x-rien')).forEach(function (x) { x.remove(); });
    var s = document.createElement('span');
    while (c.firstChild) s.appendChild(c.firstChild);
    return s;
  }

  /* Logo du site (logo.svg, recopié ici pour l'animer) : cycle de 6,8 s, comme les étincelles, la
     lueur et le reflet du titre (tex2html.css) : pause, le marteau se lève (0,4 à 1,4 s), attend,
     frappe l'enclume (1,95 s), puis reste au repos pendant l'aller-retour du reflet. Couleurs claires
     seulement : le carton est sur fond blanc. */
  var LOGO_ANIME = '<svg class="carton-logo" viewBox="4 2 104 102" aria-hidden="true">'
    + '<defs><linearGradient id="carton-chaud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23f"/>'
    + '<stop offset=".55" stop-color="#f28c28"/><stop offset="1" stop-color="#c8401e"/></linearGradient>'
    + '<radialGradient id="carton-lueur"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/>'
    + '<stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>'
    + '<ellipse class="lueur" cx="54" cy="52" rx="32" ry="17" fill="url(#carton-lueur)"/>'
    + '<path fill="#1f4e79" d="M8 62 H102 V72 H30 Q16 70 8 62 Z"/>'
    + '<path d="M38 79 Q46 75 52 82 L64 94 Q70 101 78 97 M78 79 Q70 75 64 82 L52 94 Q46 101 38 97" fill="none" '
    + 'stroke="#1f4e79" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M24 50 L31 46 L39 59 L50 36 H72" fill="none" stroke="url(#carton-chaud)" stroke-width="6.5" '
    + 'stroke-linecap="round" stroke-linejoin="round"/>'
    + '<g transform="translate(66 20) rotate(-19)"><g>'
    + '<animateTransform attributeName="transform" type="rotate" dur="6.8s" repeatCount="indefinite" '
    + 'values="0 43 0;0 43 0;24 43 0;24 43 0;-2 43 0;0 43 0;0 43 0" keyTimes="0;.0588;.2059;.25;.2868;.3162;1" '
    + 'calcMode="spline" keySplines=".4 0 .6 1;.3 0 .4 1;0 0 1 1;.7 0 1 1;.2 0 .4 1;0 0 1 1"/>'
    + '<rect fill="#8a5a2b" x="5" y="-3" width="38" height="6" rx="2"/>'
    + '<rect fill="#1f4e79" x="-7.5" y="-14" width="15" height="28" rx="2.5"/></g></g>'
    + '<g class="etincelles" fill="none" stroke="#f28c28" stroke-width="3.2" stroke-linecap="round">'
    + '<path d="M50 15 V25 M45 20 H55"/><path d="M30 14 H39"/><path d="M83 24 l7 7 M90 24 l-7 7"/>'
    + '<g><path d="M84 45 H94"/><circle fill="#f28c28" stroke="none" cx="89" cy="40.5" r="1.9"/>'
    + '<circle fill="#f28c28" stroke="none" cx="89" cy="49.5" r="1.9"/></g></g></svg>';

  // « Méthode 3 — Développer et réduire » : numéro (« Méthode 3 ») et titre (formules gardées) ;
  // sans tiret dans le texte qui précède la première formule, le titre entier
  function scinder(span) {
    var copie = span.cloneNode(true), numero = '';
    while (copie.firstChild) {
      var n = copie.firstChild;
      if (n.nodeType === 1 && n.querySelector('.katex')) break;
      var t = n.textContent, i = t.indexOf('—');
      if (i >= 0) {
        var reste = document.createTextNode(t.slice(i + 1).replace(/^\s+/, ''));
        copie.replaceChild(reste, n);
        return {numero: (numero + t.slice(0, i)).trim(), titre: copie};
      }
      numero += t;
      copie.removeChild(n);
    }
    return {numero: '', titre: span};
  }

  var carton = null, minuterie = null;

  function effacerTitre(vite) {
    if (!carton) return;
    clearTimeout(minuterie);
    var c = carton;
    carton = null;
    if (vite) { c.remove(); return; }
    c.classList.add('fondu');
    setTimeout(function () { c.remove(); }, FONDU);
  }

  // menu et pointeur invisibles pendant l'enregistrement ; le premier mouvement de souris les rend
  function discret(oui) {
    racine.classList.toggle('presentateur-video', oui);
    if (oui) boutons.classList.remove('ouvert');
  }
  var xSouris = null, ySouris = null;
  document.addEventListener('mousemove', function (e) {
    if (!racine.classList.contains('presentateur-video')) return;
    // un bouton qui disparaît sous le pointeur produit un mousemove sans déplacement : ignoré
    if (xSouris !== null && Math.abs(e.clientX - xSouris) + Math.abs(e.clientY - ySouris) > 3) discret(false);
    xSouris = e.clientX;
    ySouris = e.clientY;
  });

  function lancerTitre() {
    if (!avant || !boutonTitre) return;
    noter('titre vidéo');
    effacerTitre(true);
    var bloc = blocLu();
    if (bloc) {
      bloc.scrollIntoView({block: 'start', behavior: 'instant'});
      window.scrollBy({top: -30, behavior: 'instant'});
    }
    carton = document.createElement('div');
    carton.className = 'presentateur-carton';
    var cadre = document.createElement('div');
    cadre.className = 'carton-cadre';
    function el(balise, classe, contenu) {
      var e = document.createElement(balise);
      e.className = classe;
      if (typeof contenu === 'string') e.textContent = contenu;
      else if (contenu) e.appendChild(contenu);
      cadre.appendChild(e);
      return e;
    }
    var fil = page.querySelectorAll('p.fil a');
    var h1 = page.querySelector('h1.titre-partie');
    var chapitre = h1 && h1.querySelector('.sur-titre a');
    var niveau = fil.length > 2 ? fil[2].textContent.trim() : '';
    // marque : logo et nom du site
    var marque = el('div', 'carton-marque');
    marque.innerHTML = LOGO_ANIME;
    marque.appendChild(document.createTextNode('Faire des maths'));
    // repères : niveau et chapitre, en pastilles ; partie en dessous
    var reperes = el('p', 'carton-reperes');
    function pastille(t, classe) {
      if (!t) return;
      var s = document.createElement('span');
      s.className = 'pastille' + (classe ? ' ' + classe : '');
      s.textContent = t;
      reperes.appendChild(s);
    }
    pastille(niveau, 'niveau');
    if (chapitre) pastille(chapitre.textContent.trim());
    else if (h1) pastille(copieTitre(h1, '.sur-titre').textContent.trim());   // page d'exercices
    if (h1 && chapitre) {
      var num = h1.querySelector('.num');
      var partie = copieTitre(h1, '.sur-titre, .num');
      if (num) partie.insertBefore(document.createTextNode('Partie ' + num.textContent.trim() + ' · '), partie.firstChild);
      el('p', 'carton-partie', partie);
    }
    // méthode : numéro en petit (« Méthode 3 »), titre en grand, filet aux couleurs du logo
    var h3 = bloc && bloc.querySelector('h3');
    if (h3) {
      var parts = scinder(copieTitre(h3));
      if (parts.numero) el('p', 'carton-numero', parts.numero);
      el('p', 'carton-titre', parts.titre);
      el('div', 'carton-filet');
    }
    el('p', 'carton-adresse', 'faire-des-maths.fr');
    carton.appendChild(cadre);
    carton.onclick = function () { effacerTitre(false); };
    document.body.appendChild(carton);
    // titre long (jusqu'à 85 signes en terminale) : réduit jusqu'à ce que tout le carton tienne à l'écran
    var titre = cadre.querySelector('.carton-titre');
    if (titre) {
      var taille = parseFloat(getComputedStyle(titre).fontSize), place = window.innerHeight * 0.94;
      while (cadre.offsetHeight > place && taille > 20) {
        taille *= 0.92;
        titre.style.fontSize = taille + 'px';
      }
    }
    xSouris = ySouris = null;
    discret(true);
    dernierBloc = bloc;
    minuterie = setTimeout(function () { effacerTitre(false); }, reglage.titre * 1000);
  }

  /* Carton de fin (barre d'espace ou bouton « Fin ») : apparaît en fondu et reste jusqu'à un clic,
     ou un nouvel appui sur Espace. Reprend la méthode du titre vidéo (sinon celle lue à l'écran),
     et le texte que dit l'auteur en fin de capsule. Même animation que le titre. */
  var dernierBloc = null;
  function lancerFin() {
    if (!avant || !boutonTitre) return;
    if (carton && carton.classList.contains('fin')) { effacerTitre(false); return; }
    noter('carton de fin');
    effacerTitre(true);
    carton = document.createElement('div');
    carton.className = 'presentateur-carton fin';
    var cadre = document.createElement('div');
    cadre.className = 'carton-cadre';
    function el(balise, classe, contenu) {
      var e = document.createElement(balise);
      e.className = classe;
      if (typeof contenu === 'string') e.textContent = contenu;
      else if (contenu) e.appendChild(contenu);
      cadre.appendChild(e);
      return e;
    }
    var marque = el('div', 'carton-marque');
    marque.innerHTML = LOGO_ANIME;
    marque.appendChild(document.createTextNode('Faire des maths'));
    var bloc = dernierBloc && page.contains(dernierBloc) ? dernierBloc : blocLu();
    var h3 = bloc && bloc.querySelector('h3');
    if (h3) {
      var reperes = el('p', 'carton-reperes');
      var s = document.createElement('span');
      s.className = 'pastille';
      var parts = scinder(copieTitre(h3));
      if (parts.numero) s.appendChild(document.createTextNode(parts.numero + ' · '));
      s.appendChild(parts.titre);
      reperes.appendChild(s);
    }
    el('p', 'carton-titre', 'C\'est à toi de jouer !');
    el('p', 'carton-consigne', 'Fais les exercices de la méthode, puis vérifie la correction sur');
    el('p', 'carton-site', 'faire-des-maths.fr');
    el('div', 'carton-filet');
    el('p', 'carton-devise', 'Bonne journée !');
    carton.appendChild(cadre);
    carton.onclick = function () { effacerTitre(false); };
    document.body.appendChild(carton);
    var pastilleMethode = cadre.querySelector('.carton-reperes');
    if (pastilleMethode) {   // titre de méthode long : réduit pour que le carton tienne
      var taille = parseFloat(getComputedStyle(pastilleMethode.firstChild).fontSize);
      while (cadre.offsetHeight > window.innerHeight * 0.94 && taille > 14) {
        taille *= 0.92;
        pastilleMethode.firstChild.style.fontSize = taille + 'px';
      }
    }
    xSouris = ySouris = null;
    discret(true);
  }

  function placerTrait() {
    racine.style.setProperty('--partage', reglage.partage);
  }

  function entrer() {
    var details = page.querySelectorAll('details');
    avant = {
      ouverts: [].filter.call(details, function (d) { return d.open; }),
      y: window.scrollY,
      theme: racine.getAttribute('data-theme')
    };
    details.forEach(function (d) { d.open = false; });
    racine.classList.add('presentateur');
    racine.classList.toggle('presentateur-demi', reglage.demi);
    preparerSuccinct();
    racine.classList.toggle('presentateur-succinct', reglage.succinct);
    racine.setAttribute('data-theme', 'light');   // noir sur blanc, comme la feuille
    seance = {page: location.pathname.replace(/index\.html$/, ''), debut: Date.now(), corrections: 0, outils: {}};
    mesurer('mode présentateur', {page: seance.page, type: pageExercices ? 'exercices' : 'cours',
      largeur: reglage.demi ? 'demi' : 'pleine', corrige: reglage.succinct ? 'succinct' : 'détaillé'});
    agrandir();
    window.scrollTo(0, 0);
    if (racine.requestFullscreen) {
      racine.requestFullscreen().catch(function () {});   // refusé : le mode reste utilisable
    }
  }

  function quitter() {
    if (!avant) return;
    finSeance();
    effacerTitre(true);
    discret(false);
    if (change) { location.reload(); return; }   // partie changée sur place : la page entière, avec ses scripts
    racine.classList.remove('presentateur', 'presentateur-demi', 'presentateur-succinct');
    if (avant.theme === null) racine.removeAttribute('data-theme');
    else racine.setAttribute('data-theme', avant.theme);
    agrandir();
    page.querySelectorAll('details').forEach(function (d) {
      d.open = avant.ouverts.indexOf(d) >= 0;
    });
    if (document.fullscreenElement) document.exitFullscreen();
    window.scrollTo(0, avant.y);
    avant = null;
    fond = null;
    if (champExo) { champExo.value = ''; champExo.classList.remove('erreur'); }
    dessiner();
    libeller();
    boutons.classList.remove('ouvert');
    aide.hidden = true;
  }

  var ouvrir = document.createElement('button');
  ouvrir.type = 'button';
  ouvrir.className = 'presentateur-entrer';
  ouvrir.textContent = 'Mode présentateur';
  ouvrir.title = 'Projeter cette page en classe : plein écran, corrections repliées';
  ouvrir.onclick = entrer;
  surTitre.appendChild(ouvrir);

  var tableau = document.createElement('div');
  tableau.className = 'presentateur-tableau';

  var trait = document.createElement('div');
  trait.className = 'presentateur-trait';
  trait.title = 'Déplacer pour agrandir ou réduire la zone blanche';

  var boutons = document.createElement('div');
  boutons.className = 'presentateur-boutons';
  var menu = document.createElement('div');
  menu.className = 'presentateur-menu';

  function ligne() {
    var d = document.createElement('div');
    menu.appendChild(d);
    return d;
  }

  function bouton(parent, texte, titre, action) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = texte;
    b.title = titre;
    b.onclick = action;
    parent.appendChild(b);
    return b;
  }

  // page d'exercices : aller à l'exercice n, avec une marge au-dessus (haut de l'image souvent coupé)
  var champExo = null;
  var exos = page.querySelectorAll('section.exo[id^="exercice-"]');
  if (pageExercices && exos.length) {
    var allerExo = document.createElement('form');
    var titreExo = document.createElement('label');
    titreExo.textContent = 'Exercice';
    champExo = document.createElement('input');
    champExo.type = 'number';
    champExo.min = 1;
    champExo.title = 'Numéro de l’exercice à afficher';
    titreExo.appendChild(champExo);
    allerExo.appendChild(titreExo);
    bouton(allerExo, 'Aller', 'Afficher cet exercice en haut de l’écran', function () {});
    allerExo.lastChild.type = 'submit';
    allerExo.onsubmit = function (e) {
      e.preventDefault();
      var cible = champExo.value && document.getElementById('exercice-' + champExo.value);
      champExo.classList.toggle('erreur', !cible);
      if (!cible) return;
      noter('aller à l’exercice');
      cible.scrollIntoView({block: 'start', behavior: 'instant'});
      window.scrollBy({top: -30, behavior: 'instant'});
      champExo.blur();
      boutons.classList.remove('ouvert');
    };
    champExo.oninput = function () { champExo.classList.remove('erreur'); };
    ligne().appendChild(allerExo);
  }

  // page de partie d'un cours : parties voisines, lues dans la navigation de la page
  function voisine(classe, mot) {
    var a = page.querySelector('nav.parties a.' + classe);
    return a && a.querySelector('span') && a.querySelector('span').textContent.indexOf(mot) >= 0 ? a.href : null;
  }
  var enChargement = false;
  function changerPartie(adresse) {
    if (!adresse || enChargement) return;
    enChargement = true;
    noter('parties voisines');
    boutons.classList.remove('ouvert');
    fetch(adresse).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (texte) {
      var doc = new DOMParser().parseFromString(texte, 'text/html');
      var neuf = doc.querySelector('main.lecture');
      if (!neuf) throw new Error('page sans contenu');
      page.innerHTML = neuf.innerHTML;
      page.querySelectorAll('details').forEach(function (d) { d.open = false; });
      document.title = doc.title;
      history.pushState(null, '', adresse);
      change = true;
      window.scrollTo(0, 0);
      majParties();
      poserCartes();
      preparerSuccinct();
      libeller();
    }).catch(function () {
      location.href = adresse;   // hors ligne ou page locale : changement de page ordinaire
    }).then(function () { enChargement = false; });
  }
  /* Cartes flash en classe : liens vers le tableau de bord (cartes-flash-enseignants.html),
     chapitre et parties cochés. En tête : les parties précédentes (aucun lien à la partie I) ;
     en fin : jusqu'à celle-ci. Chapitre sans cartes (pas de bloc « Cartes flash » en bas de
     la partie, d'où l'adresse est tirée) : aucun lien. */
  function poserCartes() {
    var a = page.querySelector('.telecharger.cartes a[href]');
    var titre = page.querySelector('h1.titre-partie[id^="partie-"]');
    if (!a || !titre || !racineSite || pageExercices) return;
    var k = +titre.id.slice('partie-'.length);
    var chemin = decodeURIComponent(new URL(a.href).pathname);
    var base = decodeURIComponent(new URL(racineSite, location.href).pathname);
    if (!k || chemin.indexOf(base) !== 0) return;
    var chapitre = chemin.slice(base.length).replace(/\/cartes\.html$/, '');
    function lien(jusqua, avant, repere) {
      var parties = [];
      for (var i = 1; i <= jusqua; i++) parties.push(i);
      var p = document.createElement('p');
      p.className = 'presentateur-cartes';
      var l = document.createElement('a');
      l.href = racineSite + 'cartes-flash-enseignants.html#chapitre=' + encodeURIComponent(chapitre) + '&parties=' + parties.join(',');
      l.target = '_blank';
      l.rel = 'noopener';
      l.textContent = 'Cartes flash : ' + (jusqua === 1 ? 'partie I' : jusqua === 2 ? 'parties I et II'
        : 'parties I à ' + (ROMAINS[jusqua] || jusqua));
      l.title = 'Préparer une série en classe sur ' + (jusqua === 1 ? 'cette partie' : 'ces parties')
        + ' (nouvel onglet)';
      l.onclick = function () { noter('cartes flash'); };
      p.appendChild(l);
      repere.parentNode.insertBefore(p, avant ? repere : repere.nextSibling);
    }
    if (k > 1) lien(k - 1, false, page.querySelector('nav.parties:not(.bas)') || titre);
    var fin = page.querySelector('nav.parties.bas');
    if (fin) lien(k, true, fin);
  }

  var ligneParties = null, precedente = null, suivante = null;
  if (!pageExercices && page.querySelector('nav.parties')) {
    ligneParties = ligne();
    precedente = bouton(ligneParties, '← Partie précédente', 'Afficher la partie précédente du cours',
      function () { changerPartie(voisine('prec', 'précédente')); });
    suivante = bouton(ligneParties, 'Partie suivante →', 'Afficher la partie suivante du cours',
      function () { changerPartie(voisine('suiv', 'suivante')); });
  }
  function majParties() {
    if (!ligneParties) return;
    precedente.hidden = !voisine('prec', 'précédente');
    suivante.hidden = !voisine('suiv', 'suivante');
    ligneParties.hidden = precedente.hidden && suivante.hidden;
  }
  majParties();
  // retour arrière du navigateur après un changement sur place : la page de l'adresse affichée
  window.addEventListener('popstate', function () { if (change) location.reload(); });

  var ligneTaille = ligne();
  var moins = bouton(ligneTaille, 'A−', 'Réduire la taille du texte', function () { zoomer(-1); });
  var plus = bouton(ligneTaille, 'A+', 'Agrandir la taille du texte', function () { zoomer(1); });
  var succinct = bouton(menu, '', '', basculerSuccinct);
  var largeur = bouton(menu, '', '', basculer);
  var quadrillage = bouton(menu, 'Quadrillage', 'Afficher ou retirer le quadrillage de la zone blanche',
    function () { changerFond('quadrillage'); });
  var ligneCarreaux = ligne();
  var carreauMoins = bouton(ligneCarreaux, 'Carreaux −', 'Réduire les carreaux', function () { changerCarreau(-1); });
  var carreauPlus = bouton(ligneCarreaux, 'Carreaux +', 'Agrandir les carreaux', function () { changerCarreau(1); });
  var repere = bouton(menu, 'Repère', 'Afficher ou retirer le repère de la zone blanche',
    function () { changerFond('repere'); });
  // bornes du repère : x de … à …, y de … à … ; redessiné à chaque chiffre tapé ou flèche du champ
  var ligneRepere = ligne(), champsRepere = {};
  [['x', 'xmin', 'xmax'], ['y', 'ymin', 'ymax']].forEach(function (axe) {
    var etiquette = document.createElement('label');
    etiquette.appendChild(document.createTextNode(axe[0]));
    [axe[1], axe[2]].forEach(function (c, j) {
      var champ = document.createElement('input');
      champ.type = 'number';
      champ.className = 'borne';
      champ.step = 1;
      champ.min = j ? 0 : -REPERE_MAX;
      champ.max = j ? REPERE_MAX : 0;
      champ.title = (j ? 'Plus grande ' : 'Plus petite ') + (axe[0] === 'x' ? 'abscisse' : 'ordonnée') + ' du repère';
      champ.oninput = function () {
        if (champ.value === '' || champ.value === '-') return;   // en cours de frappe
        var n = {};
        for (var k in reglage.repere) n[k] = reglage.repere[k];
        n[c] = champ.value;
        changerRepere(n);
      };
      champ.onchange = function () { champ.value = reglage.repere[c]; };   // valeur refusée : celle retenue
      if (j) etiquette.appendChild(document.createTextNode('à'));
      etiquette.appendChild(champ);
      champsRepere[c] = champ;
    });
    ligneRepere.appendChild(etiquette);
  });
  bouton(ligneRepere, '↺', 'Revenir au repère de −5 à 5 sur chaque axe', function () { changerRepere(REPERE); });

  // titre vidéo (auteur du site) : bouton et durée, en secondes ; ligne cachée tant que l'empreinte
  // n'est pas vérifiée (boutonTitre reste null pour tout autre navigateur : ni bouton ni touche T)
  var boutonTitre = null, boutonTitreCree, touchesTitre = [];
  var ligneTitre = ligne();
  ligneTitre.hidden = true;
  (function () {
    boutonTitreCree = bouton(ligneTitre, 'Titre vidéo', 'Afficher le titre de la méthode en plein écran, '
      + 'le temps de lancer l’enregistrement, puis l’effacer en fondu (T)', lancerTitre);
    var etiquetteTitre = document.createElement('label');
    var champTitre = document.createElement('input');
    champTitre.type = 'number';
    champTitre.className = 'borne';
    champTitre.min = TITRE_MIN;
    champTitre.max = TITRE_MAX;
    champTitre.value = reglage.titre;
    champTitre.title = 'Durée du titre à l’écran, en secondes';
    champTitre.onchange = function () {
      reglage.titre = borneTitre(champTitre.value);
      champTitre.value = reglage.titre;
      retenir();
    };
    etiquetteTitre.appendChild(champTitre);
    etiquetteTitre.appendChild(document.createTextNode('s'));
    ligneTitre.appendChild(etiquetteTitre);
    bouton(ligneTitre, 'Fin', 'Carton de fin : à toi de jouer, la correction sur le site (Espace)', lancerFin);
  })();

  // raccourcis clavier : liste repliée, ouverte par ⌨
  var aide = document.createElement('ul');
  aide.className = 'presentateur-aide';
  aide.hidden = true;
  [['P', 'entrer dans le mode présentateur ou le quitter'], ['M', 'afficher ou masquer ce menu']]
    .concat(pageExercices ? [] : [['← →', 'partie précédente, partie suivante']])
    .concat([['T', 'titre vidéo, puis fondu'], ['Espace', 'carton de fin (encore : l’effacer)']])
    .concat([['Échap', 'sortir du plein écran, puis du mode']])
    .forEach(function (r) {
      var li = document.createElement('li'), k = document.createElement('kbd');
      k.textContent = r[0];
      li.appendChild(k);
      li.appendChild(document.createTextNode(' ' + r[1]));
      aide.appendChild(li);
      if (r[0] === 'T' || r[0] === 'Espace') { touchesTitre.push(li); li.hidden = true; }
    });
  menu.appendChild(aide);
  auteur(function () {
    ligneTitre.hidden = false;
    touchesTitre.forEach(function (li) { li.hidden = false; });
    boutonTitre = boutonTitreCree;
  });
  var ligneFin = ligne();
  var clavier = bouton(ligneFin, '⌨', 'Raccourcis clavier', function () {
    aide.hidden = !aide.hidden;
    clavier.setAttribute('aria-pressed', !aide.hidden);
  });
  clavier.setAttribute('aria-pressed', 'false');
  bouton(ligneFin, 'Quitter', 'Quitter le mode présentateur (P)', quitter);
  boutons.appendChild(menu);

  var icone = bouton(boutons, '☰', 'Menu du mode présentateur', function () {
    boutons.classList.toggle('ouvert');   // clic ou doigt, sans survol possible
  });
  icone.className = 'presentateur-icone';
  icone.title = 'Menu du mode présentateur (M)';
  libeller();
  placerTrait();
  poserCartes();

  document.body.appendChild(tableau);
  document.body.appendChild(trait);
  document.body.appendChild(boutons);

  trait.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    trait.setPointerCapture(e.pointerId);
  });
  trait.addEventListener('pointermove', function (e) {
    if (!trait.hasPointerCapture(e.pointerId)) return;
    garderPassage(function () {
      reglage.partage = bornePartage(e.clientX / window.innerWidth);
      placerTrait();
    });
    dessiner();
  });
  trait.addEventListener('lostpointercapture', retenir);

  document.addEventListener('click', function (e) {
    if (!boutons.contains(e.target)) boutons.classList.remove('ouvert');
  });
  document.addEventListener('fullscreenchange', agrandir);
  window.addEventListener('resize', dessiner);
  // Échap sort d'abord du plein écran (navigateur) ; une seconde fois, du mode présentateur.
  // P, M, ← et → : ni dans un champ de saisie, ni avec Ctrl, Alt ou Cmd (raccourcis du navigateur)
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && avant && !document.fullscreenElement) { quitter(); return; }
    var t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat
        || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
    var touche = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (touche === 'p') {
      if (avant) quitter();
      else { entrer(); noter('clavier'); }
    } else if (!avant) {
      return;
    } else if (touche === ' ' && boutonTitre) {
      lancerFin();
      noter('clavier');
    } else if (touche === 't' && boutonTitre) {
      lancerTitre();
      noter('clavier');
    } else if (touche === 'm') {
      discret(false);
      boutons.classList.toggle('ouvert');
      noter('clavier');
    } else if ((touche === 'ArrowLeft' || touche === 'ArrowRight') && ligneParties) {
      noter('clavier');
      changerPartie(touche === 'ArrowLeft' ? voisine('prec', 'précédente') : voisine('suiv', 'suivante'));
    } else {
      return;
    }
    e.preventDefault();
  });
})();
