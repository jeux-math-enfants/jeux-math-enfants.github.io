// Fabrique les questions de chaque jeu. Aucun affichage ici : voir app.js.
// « indice » et « solution » reçoivent les textes de la langue choisie (textes.js).
// Le niveau vaut 1 (5-6 ans), 2 (7-8 ans) ou 3 (9-11 ans).
(function (racine) {
  const hasard = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const piocher = (liste) => liste[hasard(0, liste.length - 1)];

  function melanger(liste) {
    const copie = [...liste];
    for (let i = copie.length - 1; i > 0; i--) {
      const j = hasard(0, i);
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  }

  // Quatre réponses différentes, proches de la bonne, jamais négatives.
  function proposer(reponse) {
    const choix = new Set([reponse]);
    const ecarts = melanger(reponse >= 20 ? [-10, -2, -1, 1, 2, 10] : [-3, -2, -1, 1, 2, 3]);
    for (const ecart of ecarts) {
      if (choix.size < 4 && reponse + ecart >= 0) choix.add(reponse + ecart);
    }
    return melanger([...choix]);
  }

  function operation(niveau) {
    const signe = piocher([['+', '−'], ['+', '−', '×'], ['+', '−', '×', '÷']][niveau - 1]);
    const max = [10, 50, 200][niveau - 1];
    let a, b, reponse, indice;
    if (signe === '+') {
      reponse = hasard(niveau === 1 ? 2 : 11, max);
      a = hasard(1, reponse - 1);
      b = reponse - a;
      indice = (T) => T.indicePlus(Math.max(a, b), Math.min(a, b));
    } else if (signe === '−') {
      a = hasard(niveau === 1 ? 2 : 11, max);
      b = hasard(1, a - 1);
      reponse = a - b;
      indice = (T) => T.indiceMoins(a, b);
    } else if (signe === '×') {
      a = hasard(2, niveau === 2 ? 5 : 10);
      b = hasard(2, 10);
      reponse = a * b;
      indice = (T) => T.indiceFois(a, b);
    } else {
      b = hasard(2, 10);
      reponse = hasard(2, 10);
      a = b * reponse;
      indice = (T) => T.indiceDivise(a, b);
    }
    return { texte: `${a} ${signe} ${b}`, reponse, indice };
  }

  function calcul(niveau) {
    const op = operation(niveau);
    return {
      type: 'calcul', texte: `${op.texte} = ?`, choix: proposer(op.reponse),
      reponse: op.reponse, indice: op.indice, solution: (T) => T.egalite(op.texte, op.reponse),
    };
  }

  function suite(niveau) {
    const longueur = 6;
    const genre = piocher([
      ['plus'],
      ['plus', 'moins', 'double'],
      ['plus', 'moins', 'fois', 'alterne', 'croissant', 'somme'],
    ][niveau - 1]);
    const pas = niveau === 1 ? piocher([1, 2, 5, 10]) : hasard(2, niveau === 2 ? 10 : 15);
    let termes = [], params = [pas];
    const construire = (debut, suivant) => {
      termes = [debut];
      while (termes.length < longueur) termes.push(suivant(termes[termes.length - 1], termes.length));
    };
    if (genre === 'plus') {
      construire(hasard(0, 10), (n) => n + pas);
    } else if (genre === 'moins') {
      construire(pas * longueur + hasard(0, 10), (n) => n - pas);
    } else if (genre === 'double') {
      construire(hasard(1, 3), (n) => n * 2);
    } else if (genre === 'fois') {
      const f = hasard(2, 3);
      construire(hasard(1, 4), (n) => n * f);
      params = [f];
    } else if (genre === 'alterne') {
      const plus = hasard(5, 10), moins = hasard(1, 4);
      construire(hasard(1, 10), (n, i) => (i % 2 ? n + plus : n - moins));
      params = [plus, moins];
    } else if (genre === 'croissant') {
      construire(hasard(1, 10), (n, i) => n + i);
    } else {
      termes = [hasard(1, 3), hasard(2, 5)];
      while (termes.length < longueur) termes.push(termes[termes.length - 1] + termes[termes.length - 2]);
    }
    const trou = niveau === 1 ? longueur - 1 : hasard(3, longueur - 1);
    return {
      type: 'suite', termes, trou, choix: proposer(termes[trou]), reponse: termes[trou],
      indice: (T) => T.indiceSuite,
      solution: (T) => T.solutionSuite(T.regles[genre](...params), termes[trou]),
    };
  }

  function comparer(niveau) {
    const signe = piocher(['<', '=', '>']);
    const cote = () => {
      if (niveau === 1) { const n = hasard(1, 20); return { texte: `${n}`, reponse: n }; }
      return operation(niveau);
    };
    let g, d, trouve;
    do {
      g = cote();
      d = cote();
      trouve = g.reponse < d.reponse ? '<' : g.reponse > d.reponse ? '>' : '=';
    } while (trouve !== signe || (niveau > 1 && g.texte === d.texte));
    return {
      type: 'comparer', gauche: g.texte, droite: d.texte, valeurs: [g.reponse, d.reponse],
      choix: ['<', '=', '>'], reponse: signe,
      indice: (T) => (niveau === 1 ? T.indicePointe : T.indiceCotes),
      solution: (T) => T.solutionComparer(g.reponse, signe, d.reponse),
    };
  }

  // Chaque brique vaut la somme des deux briques sur lesquelles elle repose.
  function pyramide(niveau) {
    const base = Array.from({ length: niveau === 3 ? 4 : 3 }, () => hasard(1, [3, 10, 12][niveau - 1]));
    const rangs = [base];
    while (rangs[0].length > 1) {
      const dessous = rangs[0];
      rangs.unshift(dessous.slice(1).map((n, i) => n + dessous[i]));
    }
    const hauteur = rangs.length;
    let r, c;
    if (niveau === 3) { r = 0; c = 0; }
    else { r = hasard(0, niveau === 1 ? hauteur - 2 : hauteur - 1); c = hasard(0, rangs[r].length - 1); }
    // Au niveau 3, on ne montre que la base : il faut retrouver les étages.
    const visible = rangs.map((rang, i) => rang.map((n, j) =>
      i === r && j === c ? '?' : niveau === 3 && i < hauteur - 1 ? '' : n));
    return {
      type: 'pyramide', rangs, visible, choix: proposer(rangs[r][c]), reponse: rangs[r][c],
      indice: (T) => (niveau === 3 ? T.indiceEtages : T.indiceBrique),
      solution: (T) => T.solutionPyramide(rangs[r][c]),
    };
  }

  function cible(niveau) {
    const combien = niveau === 1 ? 2 : niveau === 2 ? hasard(2, 3) : hasard(3, 4);
    const max = [6, 15, 30][niveau - 1];
    const tous = melanger(Array.from({ length: max }, (_, i) => i + 1)).slice(0, 6);
    const solution = tous.slice(0, combien);
    return { type: 'cible', nombres: melanger(tous), solution, but: solution.reduce((s, n) => s + n, 0) };
  }

  const COTES = { triangle: 3, carre: 4, rectangle: 4, losange: 4, pentagone: 5, hexagone: 6, octogone: 8 };
  // Formes trop proches pour être proposées ensemble (un carré est aussi un rectangle).
  const AMBIGU = { rectangle: 'carre', losange: 'carre', ovale: 'rond' };
  function formes(niveau) {
    const genre = piocher([['trouver'], ['trouver', 'cotes', 'coins'], ['perimetre', 'aire']][niveau - 1]);
    if (genre === 'trouver') {
      const toutes = niveau === 1
        ? ['rond', 'carre', 'triangle', 'rectangle', 'etoile', 'ovale', 'coeur', 'losange']
        : ['triangle', 'rectangle', 'losange', 'pentagone', 'hexagone', 'octogone'];
      const forme = piocher(toutes);
      const autres = melanger(toutes.filter((f) => f !== forme && f !== AMBIGU[forme])).slice(0, 3);
      return {
        type: 'formes', genre, forme, cle: genre + forme, choix: melanger([forme, ...autres]), reponse: forme,
        consigne: (T) => T.ouEst(T.formes[forme]), indice: (T) => T.indiceForme[forme],
        solution: (T) => T.solutionForme(T.formes[forme]),
      };
    }
    if (genre === 'cotes' || genre === 'coins') {
      const forme = piocher(Object.keys(COTES));
      return {
        type: 'formes', genre, forme, cle: genre + forme, choix: proposer(COTES[forme]), reponse: COTES[forme],
        consigne: (T) => T.combien[genre], indice: (T) => T.indiceCompter,
        solution: (T) => T.solutionCompter[genre](COTES[forme]),
      };
    }
    const large = hasard(2, 5), long = hasard(large + 1, 9);
    const aire = genre === 'aire';
    const reponse = aire ? long * large : 2 * (long + large);
    const calcul = aire ? `${large} × ${long}` : `${long} + ${large} + ${long} + ${large}`;
    return {
      type: 'formes', genre, long, large, cle: `${genre}${long}x${large}`, choix: proposer(reponse), reponse,
      consigne: (T) => T.combien[genre],
      indice: (T) => (aire ? T.indiceAire(large, long) : T.indicePerimetre),
      solution: (T) => T.egalite(calcul, reponse),
    };
  }

  // Les heures sont des minutes depuis midi, de 0 à 719 : 210 = 3 h 30.
  function heure(niveau) {
    const minutes = hasard(0, 11) * 60 + [hasard(0, 1) * 30, hasard(0, 3) * 15, hasard(0, 11) * 5][niveau - 1];
    const plus = niveau === 3 && hasard(0, 1) ? hasard(2, 9) * 5 : 0;
    const tour = (n) => (n + 720) % 720;
    const reponse = tour(minutes + plus);
    const ecarts = [[-60, 60, -30, 30], [-60, 60, -15, 15, 30], [-60, 60, -5, 5, 10, -10]][niveau - 1];
    return {
      type: 'heure', minutes, cle: `${minutes}+${plus}`, reponse,
      choix: melanger([reponse, ...melanger(ecarts).slice(0, 3).map((e) => tour(reponse + e))]),
      consigne: (T) => (plus ? T.heureDans(plus) : T.jeux.heure.consigne),
      indice: (T) => (plus ? T.indiceAvancer(plus) : T.indiceAiguilles),
      solution: (T) => (plus ? T.solutionDans(T.heure(minutes), plus, T.heure(reponse)) : T.solutionHeure(T.heure(reponse))),
    };
  }

  // Pièces de 1, 2, 5 et 10 dirhams ; billets de 20, 50, 100 et 200.
  function monnaie(niveau) {
    if (niveau === 3 || (niveau === 2 && hasard(0, 2) === 0)) {
      const paye = niveau === 2 ? 20 : piocher([20, 50, 100, 200]);
      const prix = hasard(niveau === 2 ? 5 : 3, paye - 1);
      return {
        type: 'monnaie', argent: [paye], prix, cle: `${prix}/${paye}`, choix: proposer(paye - prix), reponse: paye - prix,
        consigne: (T) => T.rendre, indice: (T) => T.indiceRendre(prix, paye),
        solution: (T) => T.egalite(`${paye} − ${prix}`, paye - prix),
      };
    }
    const valeurs = niveau === 1 ? [1, 2, 5] : [1, 2, 5, 10, 20, 50];
    let argent, total;
    do {
      argent = Array.from({ length: hasard(2, niveau === 1 ? 4 : 5) }, () => piocher(valeurs)).sort((a, b) => b - a);
      total = argent.reduce((s, n) => s + n, 0);
    } while (total > (niveau === 1 ? 12 : 100));
    return {
      type: 'monnaie', argent, cle: argent.join(), choix: proposer(total), reponse: total,
      consigne: (T) => T.jeux.monnaie.consigne, indice: (T) => T.indiceArgent,
      solution: (T) => T.egalite(argent.join(' + '), total),
    };
  }

  // Paires calcul / résultat, avec des résultats tous différents.
  function paires(niveau) {
    const nombre = [4, 6, 8][niveau - 1];
    const vues = new Map();
    while (vues.size < nombre) {
      const op = operation(niveau);
      if (!vues.has(op.reponse)) vues.set(op.reponse, op.texte);
    }
    return melanger([...vues].flatMap(([r, texte]) => [
      { paire: r, texte }, { paire: r, texte: `${r}` },
    ]));
  }

  const api = { calcul, suite, comparer, pyramide, cible, formes, heure, monnaie, paires };
  if (typeof module !== 'undefined') module.exports = api;
  else racine.Questions = api;
})(this);
