// Les dessins des jeux : formes, rectangle mesuré, horloge. Tout est en SVG, sans image à charger.
(function (racine) {
  const TRAIT = 'stroke="#1d2b64" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';

  function svg(largeur, hauteur, contenu) {
    const boite = document.createElement('div');
    boite.innerHTML = `<svg class="dessin" viewBox="0 0 ${largeur} ${hauteur}" aria-hidden="true">${contenu}</svg>`;
    return boite.firstChild;
  }

  // Polygone régulier (ou étoile, si on donne un second rayon).
  function points(nombre, rayon, depart = -90, rayon2) {
    const total = rayon2 ? nombre * 2 : nombre;
    return Array.from({ length: total }, (_, i) => {
      const angle = ((depart + (360 / total) * i) * Math.PI) / 180;
      const r = rayon2 && i % 2 ? rayon2 : rayon;
      return `${(50 + r * Math.cos(angle)).toFixed(1)},${(50 + r * Math.sin(angle)).toFixed(1)}`;
    }).join(' ');
  }
  const polygone = (p) => `<polygon points="${p}"/>`;
  const FORMES = {
    rond: '<circle cx="50" cy="50" r="38"/>',
    ovale: '<ellipse cx="50" cy="50" rx="44" ry="26"/>',
    carre: '<rect x="16" y="16" width="68" height="68"/>',
    rectangle: '<rect x="6" y="27" width="88" height="46"/>',
    triangle: polygone('50,12 91,84 9,84'),
    losange: polygone('50,6 80,50 50,94 20,50'),
    etoile: polygone(points(5, 45, -90, 19)),
    coeur: '<path d="M50 88 C8 56 4 34 16 21 C28 9 44 15 50 31 C56 15 72 9 84 21 C96 34 92 56 50 88 Z"/>',
    pentagone: polygone(points(5, 43)),
    hexagone: polygone(points(6, 43, 0)),
    octogone: polygone(points(8, 43, 22.5)),
  };
  const forme = (id, couleur = '#ffffff') => svg(100, 100, `<g fill="${couleur}" ${TRAIT}>${FORMES[id]}</g>`);

  // Rectangle : soit quadrillé (pour compter les carreaux), soit avec la longueur de ses côtés.
  function rectangle(long, large, quadrille) {
    const c = 24, x = 34, y = 34, w = long * c, h = large * c;
    let d = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" ${TRAIT}/>`;
    if (quadrille) {
      for (let i = 1; i < long; i++) d += `<path d="M${x + i * c} ${y}v${h}" stroke="#1d2b64" stroke-width="1.5"/>`;
      for (let i = 1; i < large; i++) d += `<path d="M${x} ${y + i * c}h${w}" stroke="#1d2b64" stroke-width="1.5"/>`;
    } else {
      const texte = (tx, ty, n) => `<text x="${tx}" y="${ty}" text-anchor="middle" font-size="20" font-weight="700" fill="#1d2b64">${n}</text>`;
      d += texte(x + w / 2, y - 10, long) + texte(x + w / 2, y + h + 24, long)
        + texte(x - 16, y + h / 2 + 7, large) + texte(x + w + 16, y + h / 2 + 7, large);
    }
    return svg(w + 2 * x, h + 2 * y, d);
  }

  // « minutes » compte depuis midi : 210 = 3 h 30.
  function horloge(minutes) {
    const place = (angle, r) => {
      const a = ((angle - 90) * Math.PI) / 180;
      return [(100 + r * Math.cos(a)).toFixed(1), (100 + r * Math.sin(a)).toFixed(1)];
    };
    let d = `<circle cx="100" cy="100" r="94" fill="#fff" ${TRAIT}/>`;
    for (let i = 0; i < 60; i++) {
      const [x1, y1] = place(i * 6, 90), [x2, y2] = place(i * 6, i % 5 ? 86 : 81);
      d += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#1d2b64" stroke-width="${i % 5 ? 1 : 3}"/>`;
    }
    for (let i = 1; i <= 12; i++) {
      const [x, y] = place(i * 30, 69);
      d += `<text x="${x}" y="${+y + 6.5}" text-anchor="middle" font-size="19" font-weight="700" fill="#1d2b64">${i}</text>`;
    }
    const [hx, hy] = place(minutes / 2, 34), [mx, my] = place((minutes % 60) * 6, 55);
    d += `<path d="M100 100L${mx} ${my}" stroke="#2f6fe4" stroke-width="5" stroke-linecap="round"/>`
      + `<path d="M100 100L${hx} ${hy}" stroke="#d6336c" stroke-width="9" stroke-linecap="round"/>`
      + '<circle cx="100" cy="100" r="7" fill="#1d2b64"/>';
    return svg(200, 200, d);
  }

  racine.Dessins = { forme, rectangle, horloge };
})(this);
