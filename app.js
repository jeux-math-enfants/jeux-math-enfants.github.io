(function () {
  const QUESTIONS_PAR_PARTIE = 8;
  const JEUX = [
    { id: 'calcul', theme: 'nombres', apercu: '7 + 5' },
    { id: 'suite', theme: 'logique', apercu: '2 4 6 ?' },
    { id: 'comparer', theme: 'nombres', apercu: '8 > 3' },
    { id: 'pyramide', theme: 'logique', apercu: '▲' },
    { id: 'cible', theme: 'nombres', apercu: '= 10' },
    { id: 'paires', theme: 'logique', apercu: '? ?' },
    { id: 'formes', theme: 'mesures', apercu: () => ['triangle', 'rond', 'carre'].map((f) => Dessins.forme(f)) },
    { id: 'heure', theme: 'mesures', apercu: () => [Dessins.horloge(180)] },
    { id: 'monnaie', theme: 'mesures', apercu: () => [5, 2, 1].map(argent) },
  ];

  const THEMES = ['tous', 'nombres', 'logique', 'mesures'];
  const IMAGES = ['🦊', '🐼', '🦁', '🐸', '🐰', '🦉', '🐢', '🐱'];

  const ecran = document.getElementById('ecran');
  const boutonRetour = document.getElementById('retour');
  const boutonSon = document.getElementById('son');
  const boutonVoix = document.getElementById('voix');

  // --- Sauvegarde (sur cet appareil uniquement) ---
  const CLE = 'jeux-math';
  let donnees = { langue: 'fr', son: true, voix: true, profils: [], actif: null };
  try { donnees = { ...donnees, ...JSON.parse(localStorage.getItem(CLE)) }; } catch { /* première visite */ }
  let theme = 'tous'; // thème choisi dans le menu
  let joueur = null; // le profil de l'enfant qui joue
  let T = Textes[donnees.langue] || Textes.fr;
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch { /* stockage bloqué */ } };
  const meilleur = (jeu) => joueur.etoiles[`${jeu}-${joueur.niveau}`] || 0;

  const compter = (profil) => Object.values(profil.etoiles).reduce((s, n) => s + n, 0);

  // --- Son ---
  let audio;
  function jouerSon(notes) {
    if (!donnees.son) return;
    try {
      audio = audio || new AudioContext();
      notes.forEach((frequence, i) => {
        const debut = audio.currentTime + i * 0.11;
        const osc = audio.createOscillator(), volume = audio.createGain();
        osc.type = 'triangle';
        osc.frequency.value = frequence;
        volume.gain.setValueAtTime(0.15, debut);
        volume.gain.exponentialRampToValueAtTime(0.001, debut + 0.25);
        osc.connect(volume).connect(audio.destination);
        osc.start(debut);
        osc.stop(debut + 0.25);
      });
    } catch { /* pas de son disponible */ }
  }
  const sonJuste = () => jouerSon([523, 659, 784]);
  const sonFaux = () => jouerSon([260, 220]);
  const sonFin = () => jouerSon([523, 659, 784, 1047]);

  // --- Lecture à voix haute (voix du navigateur) ---
  const synthese = window.speechSynthesis;
  let attente;
  function voixLangue() {
    const [prefere, langue] = T.voix;
    const code = (v) => v.lang.replace('_', '-'); // Android écrit « fr_FR » au lieu de « fr-FR »
    const voix = synthese.getVoices().filter((v) => code(v).toLowerCase().startsWith(langue));
    // Une voix installée sur l'appareil marche aussi hors ligne.
    const locales = voix.filter((v) => v.localService);
    const liste = locales.length ? locales : voix;
    return liste.find((v) => code(v) === prefere) || liste[0];
  }
  // Certains téléphones renvoient une liste vide alors que la voix marche :
  // on ne renonce que si des voix existent et qu'aucune ne parle la langue choisie.
  const voixPossible = () => !!T.enregistrements
    || (!!synthese && (synthese.getVoices().length === 0 || !!voixLangue()));
  // En arabe, on joue les phrases enregistrées. La voix de l'appareil ne sert que si elles ne se chargent pas.
  let voixIntrouvable = false;
  const enregistree = () => !!T.enregistrements && !(voixIntrouvable && synthese && voixLangue());

  let chargement = null, sources = [], lecture = 0;
  const decodes = new Map();
  function chargerVoix() {
    if (!chargement) {
      chargement = new Promise((ok, echec) => {
        const script = document.createElement('script');
        script.src = T.enregistrements;
        script.onload = () => {
          const { index, son } = window.VoixEnregistree;
          ok({ index, octets: Uint8Array.from(atob(son), (c) => c.charCodeAt(0)) });
        };
        script.onerror = () => {
          script.remove();
          chargement = null;
          voixIntrouvable = true;
          echec(new Error('voix non chargée'));
        };
        document.head.append(script);
      });
    }
    return chargement;
  }
  async function extrait(cle, { index, octets }) {
    // Un morceau inconnu (un prénom, par exemple) est raccourci jusqu'à trouver un enregistrement.
    let connue = cle;
    while (connue && !index[connue]) connue = connue.split(' ').slice(0, -1).join(' ');
    if (!connue) { console.warn('Pas enregistré :', cle); return null; }
    if (!decodes.has(connue)) {
      const [debut, taille] = index[connue];
      decodes.set(connue, await audio.decodeAudioData(octets.slice(debut, debut + taille).buffer));
    }
    return decodes.get(connue);
  }
  // phrases : [{ texte, debut, fin }], jouées l'une après l'autre.
  async function jouerPhrases(phrases) {
    const moi = ++lecture;
    try {
      audio = audio || new AudioContext();
      if (audio.state === 'suspended') await audio.resume();
      const voix = await chargerVoix();
      for (const phrase of phrases) {
        const morceaux = decouperParole(enMots(phrase.texte));
        const sons = await Promise.all(morceaux.map((m) => extrait(m.cle, voix)));
        if (moi !== lecture) return;
        phrase.debut?.();
        let quand = audio.currentTime + 0.03;
        sons.forEach((son, i) => {
          if (!son) return;
          const source = audio.createBufferSource();
          source.buffer = son;
          source.connect(audio.destination);
          source.start(quand);
          sources.push(source);
          quand += son.duration + 0.04 + morceaux[i].pause;
        });
        await new Promise((suite) => setTimeout(suite, (quand - audio.currentTime) * 1000));
        phrase.fin?.();
        if (moi !== lecture) return;
      }
    } catch { /* pas de son disponible : le jeu continue */ }
  }
  function enMots(texte) {
    return T.enMots.reduce((t, [signe, mot]) => t.replace(signe, mot), texte).replace(/\s+/g, ' ').trim();
  }
  function taire() {
    clearTimeout(attente);
    if (synthese) synthese.cancel();
    lecture++;
    sources.forEach((s) => { try { s.stop(); } catch { /* déjà fini */ } });
    sources = [];
  }
  function lire(texte, delai = 80) {
    taire();
    if (!voixPossible() || !texte) return;
    attente = setTimeout(() => {
      if (enregistree()) jouerPhrases([{ texte }]);
      else synthese.speak(creerPhrase(texte));
    }, delai);
  }
  function creerPhrase(texte) {
    const phrase = new SpeechSynthesisUtterance(enMots(texte));
    const voix = voixLangue();
    if (voix) phrase.voice = voix;
    phrase.lang = voix ? voix.lang.replace('_', '-') : T.voix[0];
    phrase.rate = 0.9;
    return phrase;
  }
  // Présente les jeux un par un, en montrant la carte dont on parle.
  function presenterJeux(jeux, cartes) {
    taire();
    if (!voixPossible()) return;
    attente = setTimeout(() => {
      const phrases = [{ texte: T.accueil }, ...jeux.map((jeu, i) => ({
        texte: `${T.jeux[jeu.id].nom}. ${T.jeux[jeu.id].but}.`,
        debut: () => {
          cartes[i].classList.add('parle');
          cartes[i].scrollIntoView({ block: 'nearest' });
        },
        fin: () => cartes[i].classList.remove('parle'),
      }))];
      if (enregistree()) { jouerPhrases(phrases); return; }
      for (const { texte, debut, fin } of phrases) {
        const phrase = creerPhrase(texte);
        if (debut) phrase.onstart = debut;
        if (fin) phrase.onend = phrase.onerror = fin;
        synthese.speak(phrase);
      }
    }, 80);
  }
  // Lecture automatique : seulement si la voix est activée. Le délai laisse finir le petit son.
  const dire = (texte, delai) => { if (donnees.voix) lire(texte, delai); };
  function enonceParle(q) {
    if (q.type === 'calcul') return q.texte;
    if (q.type === 'comparer') return T.direComparer(q.gauche, q.droite);
    if (q.type === 'suite') return q.termes.map((n, i) => (i === q.trou ? T.direTrou : n)).join(', ');
    if (q.type === 'cible') return T.direCible(q.but);
    if (q.prix) return T.direPrix(q.prix, q.argent[0]);
    return '';
  }
  function boutonEcouter(action) {
    const b = bouton('ecouter', T.ecouter, action);
    b.hidden = !voixPossible();
    return b;
  }

  // --- Outils d'affichage ---
  function el(balise, classe, contenu, ...enfants) {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (contenu != null) e.textContent = contenu;
    e.append(...enfants);
    return e;
  }
  // Les calculs se lisent de gauche à droite, même en arabe.
  function gaucheADroite(e) { e.dir = 'ltr'; return e; }
  function bouton(classe, texte, action) {
    const b = el('button', classe, texte);
    b.addEventListener('click', action);
    return b;
  }
  function etoiles(n) {
    const e = el('span', 'etoiles');
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', T.etoiles(n));
    for (let i = 0; i < 3; i++) e.append(el('span', i < n ? 'pleine' : 'vide', '★'));
    return e;
  }
  function majBarre(enJeu) {
    document.documentElement.lang = donnees.langue;
    document.documentElement.dir = T.sens;
    document.title = T.marque;
    document.getElementById('marque').textContent = T.marque;
    boutonRetour.textContent = T.retour;
    boutonRetour.hidden = !enJeu;
    document.getElementById('marque').hidden = enJeu;
    const total = document.getElementById('total');
    total.hidden = !joueur;
    if (joueur) {
      total.textContent = `★ ${compter(joueur)}`;
      total.setAttribute('aria-label', T.total(compter(joueur)));
    }
    majReglages();
  }
  function majReglages() {
    boutonSon.textContent = donnees.son ? T.sonOui : T.sonNon;
    boutonSon.setAttribute('aria-pressed', donnees.son);
    boutonVoix.textContent = donnees.voix ? T.voixOui : T.voixNon;
    boutonVoix.setAttribute('aria-pressed', donnees.voix);
    boutonVoix.hidden = !voixPossible();
    const ecouter = ecran.querySelector('.ecouter');
    if (ecouter) ecouter.hidden = !voixPossible();
    const aide = ecran.querySelector('.aide-voix');
    if (aide) aide.hidden = voixPossible();
  }

  function choixAge(niveau, choisir) {
    const ages = el('div', 'ages');
    ages.setAttribute('role', 'group');
    ages.setAttribute('aria-label', T.choisirAge);
    T.ages.forEach((nom, i) => {
      const b = bouton('age', nom, () => choisir(i + 1));
      b.type = 'button';
      b.setAttribute('aria-pressed', niveau === i + 1);
      ages.append(b);
    });
    return ages;
  }
  function boutonLangue(rafraichir) {
    const autre = donnees.langue === 'fr' ? 'ar' : 'fr';
    const b = bouton('langue', autre === 'ar' ? 'العربية' : 'Français', () => {
      donnees.langue = autre;
      T = Textes[autre];
      sauver();
      rafraichir();
      ecran.querySelector('.langue').focus();
    });
    b.type = 'button';
    b.lang = autre;
    return b;
  }

  // --- Profils : un par enfant, avec son âge et ses étoiles ---
  function portrait(profil) {
    const p = el('span', 'portrait', IMAGES[profil.image]);
    p.setAttribute('aria-hidden', 'true');
    return p;
  }
  function choisirJoueur(profil) {
    joueur = profil;
    donnees.actif = profil.id;
    sauver();
    accueil();
    dire(T.bonjour(profil.nom));
  }
  function quiJoue() {
    taire();
    joueur = null;
    if (!donnees.profils.length) return formulaire();
    majBarre(false);
    ecran.className = 'profils';
    const liste = el('div', 'liste-profils');
    for (const profil of donnees.profils) {
      const carte = bouton('profil', null, () => choisirJoueur(profil));
      carte.append(portrait(profil), el('span', 'nom', profil.nom), el('span', 'but', `★ ${compter(profil)}`));
      const modifier = bouton('modifier', T.modifier, () => formulaire(profil));
      modifier.setAttribute('aria-label', T.modifierNom(profil.nom));
      liste.append(el('div', null, null, carte, modifier));
    }
    ecran.replaceChildren(
      el('div', 'titre', null, el('h1', null, T.quiJoue), boutonLangue(quiJoue)),
      liste, bouton('secondaire', T.ajouterEnfant, () => formulaire()));
    window.scrollTo(0, 0);
  }
  // Sans « profil », on en crée un nouveau. « saisie » garde ce qui est déjà rempli si on change de langue.
  function formulaire(profil, saisie) {
    taire();
    majBarre(false);
    ecran.className = 'profils';
    const libre = IMAGES.findIndex((_, i) => !donnees.profils.some((p) => p.image === i));
    saisie = saisie || (profil ? { nom: profil.nom, image: profil.image, niveau: profil.niveau }
      : { nom: '', image: Math.max(libre, 0), niveau: donnees.niveau || 1 });

    const champ = el('input', 'prenom');
    champ.type = 'text';
    champ.maxLength = 14;
    champ.autocomplete = 'off';
    champ.value = saisie.nom;
    champ.setAttribute('aria-label', T.prenom);
    const valider = el('button', 'principal', profil ? T.enregistrer : T.commencer);
    const majNom = () => { saisie.nom = champ.value; valider.disabled = !champ.value.trim(); };
    champ.addEventListener('input', majNom);
    majNom();

    const images = el('div', 'images');
    images.setAttribute('role', 'group');
    images.setAttribute('aria-label', T.quelleImage);
    const presser = (groupe, choisi) =>
      [...groupe.children].forEach((b, i) => b.setAttribute('aria-pressed', i === choisi));
    IMAGES.forEach((image, i) => {
      const b = bouton('image', image, () => { saisie.image = i; presser(images, i); });
      b.type = 'button';
      b.setAttribute('aria-label', T.images[i]);
      images.append(b);
    });
    presser(images, saisie.image);
    const ages = choixAge(saisie.niveau, (niveau) => { saisie.niveau = niveau; presser(ages, niveau - 1); });

    const actions = el('div', 'actions', null, valider);
    if (donnees.profils.length) {
      const annuler = bouton('secondaire', T.annuler, quiJoue);
      annuler.type = 'button';
      actions.append(annuler);
    }
    const form = el('form', 'formulaire', null,
      el('h2', null, T.quelleImage), images, el('h2', null, T.quelAge), ages, actions);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const nom = champ.value.trim();
      if (!nom) return;
      if (profil) {
        Object.assign(profil, saisie, { nom });
        sauver();
        return quiJoue();
      }
      // Les étoiles gagnées avant l'arrivée des profils reviennent au premier enfant créé.
      const nouveau = { id: `${Date.now()}`, ...saisie, nom, etoiles: donnees.etoiles || {} };
      delete donnees.etoiles;
      delete donnees.niveau;
      donnees.profils.push(nouveau);
      choisirJoueur(nouveau);
    });
    form.prepend(champ);

    if (profil) {
      const zone = el('div', 'suppression');
      const demander = bouton('modifier', T.supprimer, () => {
        const oui = bouton('secondaire danger', T.ouiSupprimer, () => {
          donnees.profils = donnees.profils.filter((p) => p !== profil);
          if (donnees.actif === profil.id) donnees.actif = null;
          sauver();
          quiJoue();
        });
        const non = bouton('secondaire', T.annuler, () => zone.replaceChildren(demander));
        zone.replaceChildren(el('p', 'detail', T.confirmer(profil.nom)), el('div', 'actions', null, oui, non));
        non.focus();
      });
      zone.append(demander);
      ecran.replaceChildren(zone);
    } else ecran.replaceChildren();
    ecran.prepend(el('div', 'titre', null, el('h1', null, profil ? T.modifierNom(profil.nom) : T.quelPrenom),
      boutonLangue(() => formulaire(profil, saisie))), form);
    window.scrollTo(0, 0);
  }

  // --- Installation : le navigateur nous prévient quand l'application peut être installée ---
  let invitation = null;
  function boutonInstaller() {
    const b = bouton('langue installer', T.installer, async () => {
      const demande = invitation;
      majInstallation(null);
      if (demande) await demande.prompt();
    });
    b.hidden = !invitation;
    return b;
  }
  // Quand l'appareil n'a pas de voix dans la langue choisie, on explique comment l'ajouter.
  function aideVoix() {
    const aide = el('details', 'aide-voix', null, el('summary', null, T.voixAbsente),
      el('ul', null, null, ...T.aideVoix.map((etape) => el('li', null, etape))));
    aide.hidden = voixPossible();
    return aide;
  }
  function majInstallation(demande) {
    invitation = demande;
    const b = ecran.querySelector('.installer');
    if (b) b.hidden = !demande;
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); majInstallation(e); });
  window.addEventListener('appinstalled', () => majInstallation(null));
  // Le mode hors ligne n'existe que sur un site (pas quand on ouvre le fichier directement).
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* le jeu marche quand même en ligne */ });
  }

  // --- Accueil ---
  function accueil() {
    taire();
    majBarre(false);
    ecran.className = 'accueil';
    const ages = choixAge(joueur.niveau, (niveau) => {
      joueur.niveau = niveau;
      sauver();
      accueil();
      ecran.querySelectorAll('.age')[niveau - 1].focus();
    });
    const grille = el('div', 'grille');
    const jeux = JEUX.filter((jeu) => theme === 'tous' || jeu.theme === theme);
    for (const jeu of jeux) {
      const carte = bouton(`carte ${jeu.id}`, null, () => lancer(jeu));
      const apercu = gaucheADroite(typeof jeu.apercu === 'string'
        ? el('span', 'apercu', jeu.apercu) : el('span', 'apercu', null, ...jeu.apercu()));
      apercu.setAttribute('aria-hidden', 'true');
      carte.append(apercu, el('span', 'nom', T.jeux[jeu.id].nom), el('span', 'but', T.jeux[jeu.id].but), etoiles(meilleur(jeu.id)));
      grille.append(carte);
    }
    const changer = bouton('joueur', null, quiJoue);
    changer.append(portrait(joueur), el('span', null, joueur.nom));
    changer.setAttribute('aria-label', T.changerJoueur(joueur.nom));
    const themes = el('div', 'themes');
    THEMES.forEach((id, i) => {
      const b = bouton(`theme ${id}`, T.themes[id], () => {
        theme = id;
        accueil();
        ecran.querySelectorAll('.theme')[i].focus();
      });
      b.setAttribute('aria-pressed', theme === id);
      themes.append(b);
    });
    const menu = el('nav', 'menu', null, changer,
      el('h2', null, T.titreThemes), themes, el('h2', null, T.titreAge), ages, boutonLangue(accueil), boutonInstaller(), aideVoix());
    if (T.creditVoix) menu.append(el('p', 'credit', T.creditVoix));
    const confidentialite = el('a', 'credit lien-confidentialite', T.confidentialite);
    confidentialite.href = `confidentialite.html${T.sens === 'rtl' ? '#ar' : ''}`;
    menu.append(el('p', 'credit', null, confidentialite));
    if (enregistree()) chargerVoix().catch(() => { /* on réessaiera à la première lecture */ });
    menu.setAttribute('aria-label', T.menu);
    const titre = el('div', 'titre', null, el('h1', null, T.accueil),
      boutonEcouter(() => presenterJeux(jeux, [...grille.children])));
    ecran.replaceChildren(menu, el('div', 'contenu', null, titre, grille));
    window.scrollTo(0, 0);
  }

  // --- Partie ---
  function lancer(jeu) {
    majBarre(true);
    ecran.className = `partie ${jeu.id}`;
    if (jeu.id === 'paires') return partiePaires(jeu);
    const partie = { jeu, numero: 0, resultats: [], vues: new Set() };
    questionSuivante(partie);
  }

  function nouvelleQuestion(partie) {
    let q, cle, essais = 0;
    do {
      q = Questions[partie.jeu.id](joueur.niveau);
      cle = JSON.stringify([q.texte, q.termes, q.gauche, q.droite, q.visible, q.but, q.cle]);
    } while (partie.vues.has(cle) && ++essais < 30);
    partie.vues.add(cle);
    return q;
  }

  function progression(partie) {
    const p = el('div', 'progression');
    p.setAttribute('role', 'img');
    p.setAttribute('aria-label', T.question(partie.numero + 1, QUESTIONS_PAR_PARTIE));
    for (let i = 0; i < QUESTIONS_PAR_PARTIE; i++) {
      const r = partie.resultats[i];
      p.append(el('span', r === true ? 'reussi' : r === false ? 'aide' : i === partie.numero ? 'ici' : ''));
    }
    return p;
  }

  function questionSuivante(partie) {
    if (partie.numero >= QUESTIONS_PAR_PARTIE) {
      const justes = partie.resultats.filter(Boolean).length;
      const n = justes >= 7 ? 3 : justes >= 4 ? 2 : 1;
      return fin(partie.jeu, n, T.score(justes, QUESTIONS_PAR_PARTIE));
    }
    const q = nouvelleQuestion(partie);
    const { nom } = T.jeux[partie.jeu.id];
    const consigne = q.consigne ? q.consigne(T) : T.jeux[partie.jeu.id].consigne;
    const message = el('p', 'message');
    message.setAttribute('aria-live', 'polite');
    const suite = el('div', 'suite-zone');
    let erreurs = 0;

    const terminer = (texte, juste) => {
      message.textContent = texte;
      dire(texte, 450);
      message.className = `message ${juste ? 'juste' : 'solution'}`;
      partie.resultats.push(juste && erreurs === 0);
      ecran.querySelector('.progression').replaceWith(progression(partie));
      partie.numero++;
      const b = bouton('principal', partie.numero === QUESTIONS_PAR_PARTIE ? T.voirEtoiles : T.continuer,
        () => questionSuivante(partie));
      suite.append(b);
      b.focus();
    };
    // Renvoie vrai quand l'enfant a épuisé ses essais : on montre alors la solution.
    const erreur = (indice, essaisMax) => {
      erreurs++;
      sonFaux();
      message.textContent = indice;
      dire(indice, 450);
      message.className = 'message indice';
      return erreurs >= essaisMax;
    };

    const zone = q.type === 'cible' ? zoneCible(q, erreur, terminer) : zoneChoix(q, erreur, terminer);
    ecran.replaceChildren(progression(partie), el('h1', 'consigne', consigne),
      boutonEcouter(() => lire(`${consigne} ${enonceParle(q)}`)), ...zone, message, suite);
    // La consigne complète une fois, puis seulement l'énoncé (sauf si la consigne change à chaque question).
    const parole = `${consigne} ${enonceParle(q)}`;
    dire(partie.numero === 0 ? `${nom}. ${parole}` : q.consigne ? parole : enonceParle(q));
    window.scrollTo(0, 0);
  }

  // Une pièce ou un billet en dirhams.
  function argent(valeur) {
    return el('span', `${valeur < 20 ? 'piece' : 'billet'} v${valeur}`, null,
      el('b', null, valeur), el('small', null, T.dh(valeur)));
  }
  function dessin(q) {
    if (q.type === 'heure') return el('div', 'enonce cadran', null, Dessins.horloge(q.minutes));
    if (q.type === 'formes') {
      if (q.genre === 'trouver') return el('div', 'enonce nom-forme', T.formes[q.forme]);
      return el('div', 'enonce figure', null,
        q.forme ? Dessins.forme(q.forme) : Dessins.rectangle(q.long, q.large, q.genre === 'aire'));
    }
    if (q.type === 'monnaie') {
      const d = el('div', 'enonce argent', null);
      if (q.prix) {
        const prix = el('span', 'etiquette', null, el('small', null, T.prix), el('b', null, T.argent(q.prix)));
        prix.dir = T.sens;
        d.append(prix);
      }
      d.append(...q.argent.map(argent));
      return d;
    }
    if (q.type === 'calcul') return el('div', 'enonce', q.texte);
    if (q.type === 'comparer') {
      return el('div', 'enonce comparaison', null,
        el('span', 'cote', q.gauche), el('span', 'trou', '?'), el('span', 'cote', q.droite));
    }
    if (q.type === 'suite') {
      const d = el('div', 'enonce termes');
      q.termes.forEach((n, i) => d.append(el('span', i === q.trou ? 'trou' : 'terme', i === q.trou ? '?' : n)));
      return d;
    }
    const d = el('div', 'enonce briques');
    for (const rang of q.visible) {
      d.append(el('div', 'rang', null, ...rang.map((n) => el('span', n === '?' ? 'brique trou' : 'brique', n))));
    }
    return d;
  }

  function zoneChoix(q, erreur, terminer) {
    const enonce = gaucheADroite(dessin(q));
    const choix = gaucheADroite(el('div', 'choix'));
    const solution = q.solution(T);
    const finir = (texte, juste) => {
      for (const b of choix.children) {
        b.disabled = true;
        if (b.valeur === q.reponse) b.classList.add('bon');
      }
      const trou = enonce.querySelector('.trou');
      if (trou) { trou.textContent = q.reponse; trou.classList.add('rempli'); }
      else if (q.type === 'calcul') enonce.textContent = solution;
      if (q.type === 'pyramide') {
        enonce.querySelectorAll('.brique').forEach((b, i) => { b.textContent = q.rangs.flat()[i]; });
      }
      terminer(texte, juste);
    };
    for (const valeur of q.choix) {
      const b = bouton('reponse', q.type === 'heure' ? T.heure(valeur) : q.type === 'monnaie' ? T.argent(valeur) : valeur, () => {
        if (valeur === q.reponse) {
          sonJuste();
          finir(q.type === 'calcul' ? T.bravo : `${T.bravo} ${solution}`, true);
        } else {
          b.disabled = true;
          b.classList.add('rate');
          if (erreur(`${T.rate} ${q.indice(T)}`, 2)) finir(`${T.reponse} ${solution}`, false);
        }
      });
      b.valeur = valeur;
      if (q.type === 'monnaie') b.dir = T.sens;
      if (q.genre === 'trouver') {
        b.replaceChildren(Dessins.forme(valeur, '#7fe0d4'));
        b.setAttribute('aria-label', T.formes[valeur]);
        b.classList.add('avec-forme');
      }
      choix.append(b);
    }
    return [enonce, choix];
  }

  function zoneCible(q, erreur, terminer) {
    const choisis = new Set();
    const but = el('div', 'enonce but-cible', q.but);
    const calcul = el('p', 'calcul-cible');
    const tuiles = gaucheADroite(el('div', 'choix tuiles'));
    const maj = () => {
      const liste = [...choisis];
      calcul.textContent = liste.length ? T.egalite(liste.join(' + '), '…') : T.toucher;
      [...tuiles.children].forEach((b, i) => b.setAttribute('aria-pressed', choisis.has(q.nombres[i])));
      verifier.disabled = liste.length < 2;
    };
    const bloquer = () => {
      for (const b of tuiles.children) b.disabled = true;
      verifier.hidden = true;
    };
    const verifier = bouton('principal', T.verifier, () => {
      const somme = [...choisis].reduce((s, n) => s + n, 0);
      const egalite = T.egalite([...choisis].join(' + '), somme);
      if (somme === q.but) {
        sonJuste();
        calcul.textContent = egalite;
        bloquer();
        return terminer(T.cibleOk, true);
      }
      const sens = somme > q.but ? T.cibleGrand : T.ciblePetit;
      if (erreur(`${egalite}. ${sens} ${T.cibleAide(q.solution[0])}`, 3)) {
        choisis.clear();
        q.solution.forEach((n) => choisis.add(n));
        maj();
        bloquer();
        calcul.textContent = T.egalite(q.solution.join(' + '), q.but);
        terminer(T.cibleSolution, false);
      }
    });
    for (const n of q.nombres) {
      tuiles.append(bouton('reponse', n, () => {
        if (!choisis.delete(n)) choisis.add(n);
        maj();
      }));
    }
    maj();
    return [but, calcul, tuiles, verifier];
  }

  function partiePaires(jeu) {
    const cartes = Questions.paires(joueur.niveau);
    const nombre = cartes.length / 2;
    let ouvertes = [], trouvees = 0, essais = 0, occupe = false;
    const message = el('p', 'message', T.retourner);
    message.setAttribute('aria-live', 'polite');
    const tapis = gaucheADroite(el('div', 'tapis'));
    const { nom, consigne } = T.jeux.paires;

    cartes.forEach((carte, i) => {
      const b = bouton('memo', '?', () => {
        if (occupe || ouvertes.some((o) => o.b === b) || b.classList.contains('trouvee')) return;
        b.textContent = carte.texte;
        b.classList.add('ouverte');
        b.setAttribute('aria-label', carte.texte);
        ouvertes.push({ b, carte });
        if (ouvertes.length < 2) return;
        essais++;
        const [x, y] = ouvertes;
        if (x.carte.paire === y.carte.paire) {
          sonJuste();
          [x, y].forEach((o) => o.b.classList.add('trouvee'));
          const op = x.carte.texte === `${x.carte.paire}` ? y : x;
          message.textContent = `${T.bienVu} ${T.egalite(op.carte.texte, op.carte.paire)}`;
          dire(message.textContent, 450);
          ouvertes = [];
          if (++trouvees === nombre) {
            occupe = true;
            const n = essais <= nombre * 2 ? 3 : essais <= nombre * 3 ? 2 : 1;
            setTimeout(() => tapis.isConnected && fin(jeu, n, T.scorePaires(nombre, essais)), donnees.voix ? 2800 : 1100);
          }
        } else {
          occupe = true;
          message.textContent = T.pasPaire;
          setTimeout(() => {
            for (const o of [x, y]) {
              o.b.textContent = '?';
              o.b.classList.remove('ouverte');
              cacher(o.b);
            }
            ouvertes = [];
            occupe = false;
          }, 1500);
        }
      });
      const cacher = (c) => c.setAttribute('aria-label', T.carteCachee([...tapis.children].indexOf(c) + 1));
      tapis.append(b);
      b.setAttribute('aria-label', T.carteCachee(i + 1));
    });
    ecran.replaceChildren(el('h1', 'consigne', consigne), boutonEcouter(() => lire(consigne)), tapis, message);
    dire(`${nom}. ${consigne}`);
    window.scrollTo(0, 0);
  }

  // --- Fin de partie ---
  function fin(jeu, n, detail) {
    const avant = meilleur(jeu.id);
    if (n > avant) {
      joueur.etoiles[`${jeu.id}-${joueur.niveau}`] = n;
      sauver();
    }
    sonFin();
    majBarre(true);
    const titre = T.fins[n - 1];
    const rejouer = bouton('principal', T.rejouer, () => lancer(jeu));
    ecran.className = `partie fin ${jeu.id}`;
    ecran.replaceChildren(el('h1', null, titre), etoiles(n), el('p', 'detail', detail));
    if (n > avant && avant > 0) ecran.append(el('p', 'detail', T.record));
    ecran.append(el('div', 'actions', null, rejouer, bouton('secondaire', T.autreJeu, accueil)));
    rejouer.focus();
    dire(`${titre} ${detail}.`, 600);
  }

  boutonRetour.addEventListener('click', accueil);
  boutonSon.addEventListener('click', () => {
    donnees.son = !donnees.son;
    sauver();
    majReglages();
  });
  boutonVoix.addEventListener('click', () => {
    donnees.voix = !donnees.voix;
    sauver();
    majReglages();
    if (donnees.voix) lire(T.essaiVoix);
    else taire();
  });
  // Les voix arrivent parfois après le chargement de la page.
  if (synthese) synthese.addEventListener?.('voiceschanged', majReglages);
  window.addEventListener('pagehide', taire);
  // Un seul enfant : on va droit aux jeux. Plusieurs : on demande qui joue.
  if (donnees.profils.length === 1) joueur = donnees.profils[0];
  if (joueur) accueil();
  else quiJoue();
})();
