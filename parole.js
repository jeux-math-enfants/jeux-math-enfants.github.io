// Découpe une phrase en petits morceaux enregistrés : « ابدأ من | 7 | ثم أضف | 5 ».
// Le même découpage sert à fabriquer les enregistrements (outils/voix-arabe) et à les jouer.
(function (racine) {
  function decouper(texte) {
    const morceaux = [];
    for (const [m] of texte.matchAll(/\d+:\d+|\d+|[.،؟!:?,]|[^\d.،؟!:?,]+/g)) {
      const dernier = morceaux[morceaux.length - 1];
      if (/^\d+:\d+$/.test(m)) {
        const [h, min] = m.split(':').map(Number);
        morceaux.push({ cle: `h${h}`, pause: 0 });
        if (min) morceaux.push({ cle: `m${min}`, pause: 0 });
      } else if (/^[.،؟!:?,]$/.test(m)) {
        if (dernier) dernier.pause = /[،:,]/.test(m) ? 0.2 : 0.4;
      } else if (m.trim()) morceaux.push({ cle: m.trim().replace(/\s+/g, ' '), pause: 0 });
    }
    return morceaux;
  }
  racine.decouperParole = decouper;
})(this);
