# Revue du projet et améliorations — version 3

Ce document récapitule ce qui a été examiné, ce qui a été corrigé et ce qui a été
ajouté. Il sert de mémoire entre la version d'origine (un seul fichier `index.html` de
3 400 lignes) et la version actuelle.

---

## 1. Ce que fait le projet (rappel)

Un **émetteur** unique (smartphone Android, parfois un ordinateur) saisit le tirage, le
mot et sa position ; l'application calcule le score (primes, mots croisés, +50), gère
les chevalets, le sac et les chronomètres, puis publie un **instantané complet** que le
serveur relaie à tous les **spectateurs** en temps réel (SSE). Les spectateurs n'ont
aucune logique de jeu : ils affichent et décomptent les chronos localement.

La version 3 conserve ce modèle, qui est le bon : simple, robuste, sans base de données,
et qui permet à un spectateur arrivé en retard de recevoir l'état complet immédiatement.

---

## 2. Ce qui a été corrigé

| Problème constaté | Correction |
| --- | --- |
| Le bouton « publier le tirage » existait mais **ne publiait rien** (`ensureUndoSnapshot is not defined` : fonction jamais définie dans la v3) — aucune lettre n'arrivait aux spectateurs | `sendTirage()` réécrite sur `pushUndoSnapshot()`, données `pendingDraw` sauvegardées/annulées, bouton relié et testé de bout en bout |
| Classe CSS `mode-emitter` écrite avec une faute alors que le HTML pose `mode-emetteur` : la quasi-totalité des règles propres à l'émetteur ne s'appliquait jamais (page d'accueil marketing affichée par-dessus l'application, en-tête flottant au milieu de la page) | 60 sélecteurs corrigés ; l'émetteur s'affiche désormais comme une application |
| Règles de visibilité construites avec `:is(...)` contenant des `#identifiants`, ce qui faisait monter la spécificité au-dessus de tout `!important` ultérieur : impossible de réafficher un élément selon l'onglet | Réécriture en sélecteurs explicites, un par élément |
| Écran de salle : 91 px de débordement vertical permanent (défilement interdit par la mise en page, donc contenu coupé) | Cause trouvée (légende de page restée visible sous le cadre) ; la hauteur de la grille, la colonne de gauche et le bloc QR ont été repositionnés : **0 px de débordement** en 720p, 1080p et 1024×768 |
| Écran de salle : espace mort sous la carte « Dernier coup », commandes flottantes visibles sur le vidéoprojecteur | Carte étendue à la hauteur restante, panneau lisible, commandes masquées en mode salle |
| Téléphone : débordement horizontal de 28 px (en-tête tronqué, bouton plein écran coupé) | Colonne de grille `minmax(0,1fr)`, en-tête compacté, vérifié : aucun élément ne dépasse |
| Onglet « Partie » : sur un écran de téléphone, un pavé d'explication de 20 lignes occupait tout l'écran, la véritable interface étant repoussée hors de vue | Onglet « Partie » reconstruit en **tableau de bord** (score, chronos, pause, noms, trois derniers envois, « Saisir un coup ») |
| Émetteur sur ordinateur : boutons étirés sur toute la largeur, barre d'onglets de 1 440 px, bandeau fantôme en bas | Mise en page de bureau dédiée (colonne centrée, barre d'onglets flottante, formulaire sur deux colonnes) |
| Notification vide laissant une barre sombre en travers de l'écran | `.toast:empty` masqué |

---

## 3. Ce qui a été ajouté

**Application Android installable (PWA)**
- manifeste servi **selon le rôle** (`/emetteur`, `/spectateur`, `/salle`) : nom, icônes,
  raccourcis, ouverture en plein écran (`standalone`) ;
- service worker : l'interface se charge même avec un réseau capricieux (jamais l'API) ;
- bandeaux d'installation et de mise à jour en français, écran maintenu allumé pendant
  la saisie (Wake Lock), mode plein écran, gestion du bouton retour.

**Prise en main**
- trois étapes claires au premier lancement (« Réglez la partie », « À chaque coup »,
  « La salle suit en direct ») ;
- aide express, feuille « Rejoindre » avec **code QR** généré localement (encodeur
  maison vérifié sur 680 cas) ;
- textes longs déplacés vers l'aide : l'écran reste utilisable d'une main.

**Écran de salle / vidéoprojecteur**
- mise en page plein écran sans défilement, grille la plus grande possible
  (614 px en 720p, 922 px en 1080p), scores, chevalets, dernier coup, fil de la partie
  et bloc QR en bas à gauche ;
- variante portrait / petit écran, thème clair disponible (`body.clair`).

**Tirage publié sans le coup (nouveau)**
- l'émetteur peut dévoiler les 7 lettres **avant** le mot : la salle cherche pendant que
  le joueur réfléchit, puis découvre la solution à l'envoi du coup ;
- panneau dédié chez les spectateurs (lettres en grand + chrono « la salle cherche
  depuis… »), rangée dédiée sur l'écran de salle (aucun défilement ajouté, vérifié en
  720p et 1080p), état « ✓ Tirage publié » côté émetteur ;
- le fil conserve la trace : une carte « Tirage à chercher » qui devient « Tirage
  publié », et sur le coup « tirage publié N s avant le coup » ;
- l'état (`pendingDraw`) est sauvegardé avec la partie, traverse le rechargement,
  l'annulation et la reprise depuis le serveur ; **le mot n'est jamais transmis** avec
  le tirage (vérifié par test : grille et scores inchangés après publication).

**L'option « publier le tirage » toujours visible**
- retour d'usage : le bouton existait mais restait invisible, car on arrive sur l'onglet
  **Partie** et il ne vivait que dans l'onglet **Saisie** ;
- deux points d'entrée désormais : raccourci **📣 Publier le tirage (sans le coup)** sous
  « Saisir un coup » (onglet Partie), et le bouton en pleine largeur sous les 7 lettres ;
- l'option est annoncée dans la prise en main (encart « Nouveau ») avant la première
  partie, et l'application s'ouvre directement sur la saisie quand une partie est reprise ;
- service worker 3.0.1 : **css et js en réseau d'abord** — une mise à jour de
  l'interface est visible au premier rechargement (plus d'ancienne version servie par le
  cache, cause classique d'un bouton « disparu »).

**Robustesse réseau**
- file d'attente côté émetteur (reprise automatique, ~3 s au retour du réseau) ;
- sauvegarde locale de la partie (reprise à l'identique après fermeture) et reprise
  depuis le serveur si le téléphone n'a rien ;
- battement d'horloge toutes les 15 s pour recaler les chronos des spectateurs ;
- **code émetteur** optionnel (`EMITTER_TOKEN`) : les écritures sont protégées, les
  spectateurs n'ont jamais besoin du code.

**Tests et documentation**
- `npm test` : 42 vérifications du serveur, sans aucune dépendance ;
- `tools/test-e2e.js` : 47 vérifications dans un vrai navigateur (émetteur → spectateur
  → tirage sans le coup → coupure réseau → projecteur), latence mesurée ~0,7 s ;
- `tools/test-layout.js` : contrôle du rendu projecteur sur trois résolutions ;
- `tools/build-apercu.js` : régénère l'aperçu hors ligne (fichier unique) à partir de
  `public/` — la démo inclut désormais un **tirage publié sans le coup** ;
- `README.md` (installation, rôles, réglages, dépannage) et
  `docs/GUIDE-EXECUTION.md` (déroulé du jour de la finale, check-list à imprimer).

---

## 4. Ce qui a été volontairement laissé tel quel

- **Le calcul du score reste côté émetteur** : c'est la source de vérité unique, cela
  évite toute divergence entre écrans et permet au public de ne pas avoir le code.
- **Les chronomètres restent indicatifs** et décomptent localement : mention explicite
  « le pendule de l'arbitre fait foi » conservée à l'écran.
- **Aucune base de données** : deux fichiers JSON suffisent et rendent la sauvegarde
  triviale (copier le dossier `data/`).
- **Le règlement FISF 2025-2026** (contestations, sanctions, motifs) est inchangé : il a
  été conservé à l'identique, y compris les textes affichés aux spectateurs.

---

## 5. Idées pour la suite (non faites)

- Mode « deux émetteurs » (un par joueur) avec fusion des envois.
- Export PDF de la feuille de match à partir d'une archive.
- Historique de plusieurs parties consultable depuis le serveur (`/archives`).
- Sonnerie discrète côté table quand un chrono atteint zéro.
