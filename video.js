/* Capsule vidéo d'une méthode (scripts/site_videos.py) : le bouton « ▶ Vidéo » du bandeau
   de la méthode déplie le panneau, en tête de l'encadré, et y charge le lecteur PeerTube ;
   aucune connexion à PeerTube avant. Un second clic replie le panneau et retire le lecteur
   (la vidéo s'arrête). Chaque ouverture envoie l'événement Umami « ouverture vidéo » (page,
   ancre, méthode), par window.umTrack de mesure.js. */
(function () {
  'use strict';
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button.video-bouton');
    if (!b) return;
    var boite = document.getElementById(b.getAttribute('aria-controls'));
    if (!boite) return;
    var ouvrir = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', ouvrir ? 'true' : 'false');
    if (!ouvrir) {
      boite.hidden = true;
      boite.replaceChildren();
      return;
    }
    var section = b.closest('section[id]');
    if (window.umTrack) {
      var d = {page: location.pathname.replace(/index\.html$/, '')};
      if (section) d.ancre = section.id;
      if (section && section.dataset.methode) d.methode = section.dataset.methode;
      window.umTrack('ouverture vidéo', d);
    }
    var f = document.createElement('iframe');
    f.src = boite.getAttribute('data-src');
    f.title = 'Vidéo : ' + (boite.getAttribute('data-titre') || 'méthode');
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    boite.replaceChildren(f);
    boite.hidden = false;
    boite.scrollIntoView({block: 'nearest', behavior: 'smooth'});
  });
})();
