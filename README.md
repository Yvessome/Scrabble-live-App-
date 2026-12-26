# Scrabble Live — retransmission d'une finale de Scrabble classique

Une seule personne, un smartphone Android (ou un ordinateur), et toute la salle
suit la partie **en direct, sans jamais rafraîchir** : grille, scores, chevalets,
chronomètres, contestations, sanctions et commentaires.

Trois écrans, une même partie :

| Écran | Adresse | Pour qui |
| --- | --- | --- |
| **Émetteur** | `/emetteur` | l'arbitre/annotateur, au bord de la table — pensé d'abord pour un téléphone Android |
| **Spectateur** | `/spectateur` | téléphones du public, ordinateurs — mise en page mobile et bureau |
| **Salle / projecteur** | `/salle` | le vidéoprojecteur : tout tient dans l'écran, sans défilement, avec le code QR pour rejoindre |
| Démonstration | `/demo` | prise en main : partie d'exemple pré-remplie |

La racine `/` redirige vers `/spectateur`.

---

## 1. Démarrage en 30 secondes

```bash
cd scrabble-live
node server.js            # Node.js 18 ou plus, AUCUNE dépendance à installer
```

Le serveur affiche les adresses utiles, par exemple :

```
➜  Émetteur (téléphone) : http://192.168.1.24:3000/emetteur
➜  Spectateurs          : http://192.168.1.24:3000/spectateur
➜  Écran de salle       : http://192.168.1.24:3000/salle
```

Les trois appareils (téléphone émetteur, projecteur, téléphones du public) doivent
être sur le **même réseau** que l'ordinateur qui lance le serveur.

### Réglages (variables d'environnement)

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `3000` | port d'écoute |
| `HOST` | `0.0.0.0` | interface d'écoute (toutes par défaut) |
| `EMITTER_TOKEN` | *(vide)* | **code émetteur** : protège l'envoi des coups. Vide = serveur ouvert (réseau local de confiance) |
| `DATA_DIR` | `./data` | dossier de sauvegarde (`state.json`, `archives.json`) |
| `QUIET` | *(vide)* | `QUIET=1` n'affiche que l'essentiel dans la console |

Exemple pour une finale publique, avec code :

```bash
EMITTER_TOKEN=finale2026 PORT=8080 node server.js
```

Le téléphone émetteur affiche alors « Code requis » et propose un champ
« Code émetteur » (onglet **Partie**, sous le bouton Démarrer). Les spectateurs,
eux, n'ont jamais besoin du code.

---

## 2. Mettre l'application en ligne (adresse publique)

Pour que **les spectateurs n'aient qu'un lien à ouvrir** — sans être sur le Wi-Fi de la
salle, sans rien installer — hébergez l'application une fois sur internet :

| Solution | Pour qui | Temps |
| --- | --- | --- |
| **Tunnel** `npx cloudflared tunnel --url http://localhost:3000` | une finale ponctuelle (l'ordinateur du projecteur sert de serveur) | 2 min |
| **Render** (fichier `render.yaml` fourni) | un club qui diffuse plusieurs fois par an, adresse fixe gratuite | 10 min |
| **Fly.io / Docker** (`Dockerfile` fourni) | archives durables, contrôle total | 30 min |
| **Téléphone** (Termux + tunnel, `tools/demarrer-telephone.sh`) | voyager léger : le téléphone héberge **et** publie | 15 min une fois |

Sur une adresse `https://`, l'installation Android et le maintien de l'écran allumé
fonctionnent sans réglage particulier. Pensez à définir un **code émetteur**
(`EMITTER_TOKEN`) : sur internet, tout le monde peut regarder, mais seul le porteur du
code peut écrire dans la partie.

Guides détaillés : [`docs/DEPLOIEMENT-EN-LIGNE.md`](docs/DEPLOIEMENT-EN-LIGNE.md)
(hébergement) et [`docs/TELEPHONE-SERVEUR.md`](docs/TELEPHONE-SERVEUR.md) (le téléphone
comme serveur, avec les limites et les réglages Android).

---

## 3. Installer sur Android comme une vraie application

> **Vous voulez d'abord tout essayer de bout en bout ?** Le guide pas à pas
> [`docs/GUIDE-TEST-REEL.md`](docs/GUIDE-TEST-REEL.md) décrit la répétition complète
> (ordinateur + téléphone + projecteur + public), les 12 tests à passer, les pièges du
> réseau local et le déblocage de l'installation Android.

L'interface est une **PWA installable** : une fois installée, elle s'ouvre en plein
écran, avec sa propre icône, sans barre d'adresse.

1. Ouvrir `http://<adresse-du-serveur>:3000/emetteur` dans **Chrome**.
2. Menu ⋮ → **Ajouter à l'écran d'accueil** (ou **Installer l'application**).
3. Lancer depuis l'icône : l'appli s'ouvre en plein écran, écran maintenu allumé
   pendant la saisie (Wake Lock), bouton retour géré (ferme les panneaux avant de
   quitter).

Le manifeste est servi selon le rôle : `/emetteur` s'installe comme *Scrabble Live —
émetteur*, `/salle` comme *écran de salle*, `/spectateur` comme *spectateur*.
Pour le projecteur, ouvrir `/salle` puis **F11** (plein écran du navigateur).

---

## 4. Utiliser l'émetteur (3 onglets)

- **Partie** — la carte de la partie en cours (score, chronos, pause), les noms des
  joueurs, les archives, et le raccourci « Saisir un coup ». Avant la première
  partie, ce même écran affiche la configuration et les trois étapes de prise en main.
- **Saisie** — le geste de chaque coup :
  1. le **tirage** (7 lettres, `*` pour un joker) ;
  2. **que s'est-il passé ?** (coup joué, contestation, sanction, change, « je passe »,
     commentaire seul) ;
  3. le **mot** et sa **position** (ex. `H8`), le sens (horizontal/vertical) — le score
     est calculé automatiquement (primes de lettres et de mots, mots croisés,
     bonification +50) ;
  4. **Envoyer aux spectateurs**.

### Publier le tirage seul (le mot reste secret)

Le bouton **📣 Publier le tirage (sans le coup)** est accessible de deux endroits :
l'onglet **Partie** (sous « Saisir un coup ») et l'onglet **Saisie** (sous le champ des
7 lettres, en pleine largeur). Il n'apparaît qu'une fois la partie démarrée — avant,
l'écran de prise en main le présente dans ses trois étapes.

Entre 1 et 4, un bouton **📣 Publier le tirage (sans le coup)** dévoile les 7 lettres
aux spectateurs **sans dévoiler le mot** : la salle peut chercher pendant que le joueur
réfléchit, exactement comme autour d'une table.

- Les lettres s'affichent en grand chez les spectateurs et sur le projecteur, avec un
  chrono « la salle cherche depuis … » ; la grille et les scores ne bougent pas.
- Le panneau se referme **au moment où vous envoyez le coup** (ou un change / « je
  passe ») : le fil indique alors « tirage publié N s avant le coup ».
- Le bouton passe au vert **✓ Tirage publié — la salle cherche** pour éviter les
  doubles publications ; **Annuler le dernier envoi** rouvre le tirage si besoin.
- Si vous changez de lettres dans le champ, le bouton redevient « Publier le tirage » :
  vous pouvez rectifier un tirage mal saisi en le republiant.
- **Suivi** — l'historique complet, **Annuler le dernier envoi**, l'état de la diffusion.

Le bouton **Rejoindre** (en haut) affiche un code QR à montrer à la salle ; le
bouton **?** ouvre l'aide express. La pastille d'état indique en permanence :
« En direct », « Envoi… », « Hors ligne · n en attente », « Code requis ».

### Robustesse

- **Hors ligne** : les envois sont mis en file et repartent automatiquement au retour
  du réseau (testé : reprise en ~3 s).
- **Fermeture/rechargement** : la partie est sauvegardée sur le téléphone et reprise
  à l'identique (scores, chronos, fil).
- **Changement d'appareil** : si le téléphone local n'a rien, l'émetteur reprend la
  partie publiée par le serveur.

---

## 5. Spectateurs et projecteur

- `/spectateur` : sur téléphone, trois onglets (Grille / Fil / Sac) avec barre
  d'onglets en bas ; sur ordinateur, tout est visible d'un coup (grille + chevalets +
  fil + sac). Un bandeau indique « Mis à jour à … ».
- `/salle` : écran de projection en lecture seule — scores, chevalets, dernier coup,
  grille la plus grande possible, fil de la partie, **code QR** pour que le public
  rejoigne depuis son téléphone. Aucun défilement : la mise en page s'adapte à la
  hauteur de l'écran (testée en 1280×720, 1920×1080 et 1024×768).
- Les chronomètres décomptent localement chez chaque spectateur : l'affichage reste
  fluide même si le réseau hoquette. Ils sont **indicatifs** — le pendule de l'arbitre
  fait foi (mention affichée).

---

## 6. Sauvegardes et archives

- `data/state.json` : dernière partie publiée (survit à un redémarrage du serveur).
- `data/archives.json` : archives des parties terminées (archivage automatique en fin
  de partie + archives locales du téléphone, consultables via **Archives**).
- Supprimer ces fichiers remet le serveur à zéro ; sauvegarder le dossier `data/`
  suffit à conserver tout l'historique de la finale.

---

## 7. Tests

```bash
npm test          # = node tools/test-smoke.js
```

Test de fumée **sans dépendance** : démarre un serveur jetable (port libre, dossier
temporaire) et vérifie 57 points — pages, manifestes PWA, fichiers statiques, cache
ETag, refus des remontées de dossier, validation de l'API d'état, diffusion SSE,
archives, et protection par code émetteur (refus sans code / avec mauvais code,
acceptation par en-tête `X-Emitter-Token` ou dans le corps).

Deux tests **de navigateur** sont fournis en plus (facultatifs : ils demandent
`puppeteer-core`, jamais installé par le serveur) :

```bash
npm i -D puppeteer-core
export CHROME_PATH=/chemin/vers/chrome       # Chrome ou Chromium
BASE=http://127.0.0.1:3000 npm run test:e2e      # 47 vérifications : émetteur → spectateur → tirage → projecteur
BASE=http://127.0.0.1:3000 npm run test:layout   # 3 résolutions de projecteur, captures dans captures/
CHROME_PATH=/chemin/vers/chrome npm run test:reprise   # 5 vérifications : l'hébergeur redémarre, la salle retrouve tout
CHROME_PATH=/chemin/vers/chrome npm run test:pwa       # 11 vérifications : style préchargé, page de secours hors ligne, bandeau d'adresse
```

L'aperçu **hors ligne** (une seule page, aucune installation) se régénère avec :

```bash
node tools/build-apercu.js        # réinjecte public/css + public/js dans ../apercu/
```

`test:e2e` déroule une partie réelle dans un navigateur : saisie du tirage et du mot,
publication d'un tirage sans le coup (avec vérification qu'aucun mot ne fuit),
score calculé, arrivée chez le spectateur sans rafraîchir, coupure réseau puis reprise,
rechargement de l'émetteur, écran de salle.

`test:pwa` vérifie les deux pièges de l'application installée : que le style est bien
préchargé par le service worker, que le serveur coupé donne une page de secours
« Serveur injoignable » (et jamais une page brute sans CSS), et que le bandeau d'état de
l'adresse s'affiche sur l'écran de salle comme dans la feuille « Rejoindre ».

```bash
node tools/gen-icons.js   # régénère les icônes (nécessite `sharp` en dépendance de dev)
```

---

## 8. Structure du projet

```
scrabble-live/
├── server.js              serveur Node.js (statique + API + SSE + PWA)
├── package.json           scripts : start, test, test:e2e, test:layout, test:pwa, icons
├── public/
│   ├── index.html         page unique (les 3 rôles)
│   ├── css/app.css        feuille de style complète (téléphone, bureau, salle)
│   ├── js/
│   │   ├── app.js         moteur : plateau, calcul des scores, chronos, fil
│   │   ├── net.js         réseau : file d'attente émetteur, SSE spectateur
│   │   ├── ui-emetteur.js onglets et gestes du téléphone émetteur
│   │   ├── ui-spectateur.js onglets spectateur, écran de salle, bloc « Rejoindre »
│   │   ├── qr.js          encodeur de code QR (maison, vérifié)
│   │   └── pwa.js         installation, bandeaux de mise à jour, veille, plein écran
│   ├── sw.js              service worker (hors-ligne de l'interface)
│   ├── icons/             icônes PWA + favicon
│   └── manifest.webmanifest (généré par le serveur selon le rôle)
├── tools/
│   ├── gen-icons.js       génération des icônes
│   ├── test-smoke.js      test de fumée du serveur (sans dépendance)
│   ├── test-e2e.js        parcours complet dans un vrai navigateur
│   └── test-layout.js     contrôle du rendu projecteur (3 résolutions)
├── docs/
│   ├── GUIDE-EXECUTION.md  guide du jour de la finale
│   └── AMELIORATIONS-v3.md ce qui a été revu et amélioré dans la version 3
└── data/                  sauvegardes (state.json, archives.json)
```

---

## 9. Comment ça marche (pour les curieux)

L'émetteur est **la référence** : c'est lui qui calcule le score, les chevalets, le
chronomètre et le sac, puis publie un instantané complet (`POST /api/state`) à chaque
envoi. Le serveur le conserve, le diffuse à tous les spectateurs connectés
(`GET /api/stream`, SSE) et l'écrit sur disque. Les spectateurs n'exécutent aucune
logique de jeu : ils affichent et décomptent localement les chronos entre deux
messages. Conséquences : le public n'a pas besoin du code émetteur, un spectateur qui
arrive en cours de partie reçoit immédiatement l'état complet, et un redémarrage du
serveur ne perd pas la partie.

Les raisons d'envoi (`start`, `reset`, `event`, `undo`) sont conservées dans un
historique borné (500 arrêts) qui alimente le rejeu coup par coup.

---

## 10. Dépannage

| Symptôme | À vérifier |
| --- | --- |
| Le téléphone n'ouvre pas l'adresse | même Wi-Fi que l'ordinateur ; pare-feu de l'ordinateur (autoriser Node.js) ; adresse IP affichée par le serveur |
| « Hors ligne · 1 en attente » | serveur arrêté ou réseau coupé — les envois repartiront seuls |
| « Code requis » | saisir le code `EMITTER_TOKEN` (onglet Partie) |
| Le projecteur affiche une barre de défilement | utiliser `/salle` (et non `/spectateur`), en plein écran F11 |
| Chronos décalés | ce sont des temps indicatifs transmis par l'émetteur ; le pendule officiel fait foi |
| Après mise à jour du code | fermer l'appli et la relancer (le service worker met le cache à jour) |
| L'appli installée s'affiche en texte brut | service worker d'une ancienne version ou style non préchargé : désinstaller l'app, rouvrir l'adresse dans Chrome, réinstaller (voir `docs/TELEPHONE-SERVEUR.md` § 5 bis) |
| Cloudflare « 502 Bad Gateway » | tunnel connecté mais application muette sur le téléphone : depuis la 3.0.12 le serveur local est relancé automatiquement (voir `docs/TELEPHONE-SERVEUR.md` § 5 bis) |
| Le QR ne mène à rien | le bandeau sous le QR dit pourquoi : 🟢 vérifiée, 🟠 adresse locale, 🔴 tunnel coupé (1033) |

---

Version 3.0.12 — Node.js ≥ 18, zéro dépendance.
