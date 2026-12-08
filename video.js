/* Capsule vidéo d'une méthode (scripts/site_videos.py) : la façade (miniature, bouton,
   durée) est remplacée au clic par le lecteur PeerTube ; aucune connexion à PeerTube
   avant le clic. L'événement Umami « video-play » part du bouton (data-umami-event). */
(function () {
  'use strict';
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button.video-facade');
    if (!b) return;
    var boite = b.parentNode, f = document.createElement('iframe');
    f.src = boite.getAttribute('data-src');
    f.title = 'Vidéo : ' + (boite.getAttribute('data-titre') || 'méthode');
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('loading', 'lazy');
    boite.classList.add('lecture');
    // le bouton reste le temps que l'événement Umami parte (écouteur en phase de capture)
    setTimeout(function () { boite.replaceChildren(f); f.focus(); }, 0);
  });
})();
