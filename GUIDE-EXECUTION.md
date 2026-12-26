# Guide d'exécution — jour de la finale

Ce document est le **déroulé pratique** : matériel, réseau, mise en place, pilotage du
coup, gestion des incidents. Pour la description des écrans, voir le `README.md`.

---

## 1. Matériel à prévoir

| Élément | Recommandation |
| --- | --- |
| Ordinateur « serveur » | n'importe quel portable, Node.js ≥ 18 installé ; c'est lui qui héberge l'application |
| Téléphone émetteur | Android + Chrome (installation PWA), batterie chargée, **câble ou batterie externe** |
| Vidéoprojecteur | résolution 1280×720 ou 1920×1080 ; arrivée HDMI testée à l'avance |
| Téléphones du public | aucun besoin d'installation : le code QR suffit |
| Réseau | un Wi-Fi de salle **ou** un partage de connexion depuis le téléphone émetteur |

**Règle d'or :** le téléphone émetteur, le projecteur et le public doivent être sur le
**même réseau** que l'ordinateur serveur — *sauf* si l'application est publiée sur
internet (`docs/DEPLOIEMENT-EN-LIGNE.md`) : les spectateurs n'ont alors besoin que de
leur propre connexion, et l'adresse `https://` rend l'installation Android immédiate.

---

## 2. La veille (J-1)

1. Installer Node.js sur l'ordinateur serveur, copier le dossier `scrabble-live`.
2. Lancer une **répétition complète** : une fausse partie de 3 coups, affichée sur le
   projecteur et sur deux téléphones.
3. Vérifier l'installation de l'appli sur le téléphone émetteur (Chrome → ⋮ →
   *Installer l'application*), puis la lancer depuis l'icône.
4. Vérifier la résolution du projecteur et le **plein écran F11**.
5. Vider les essais : arrêter le serveur, supprimer `data/state.json` et
   `data/archives.json` (garder une copie si une partie de démonstration doit rester).

---

## 3. Trente minutes avant

1. Démarrer le serveur sur l'ordinateur :

   ```bash
   cd scrabble-live
   EMITTER_TOKEN=<code du jour> PORT=3000 node server.js
   ```

   Noter l'adresse IP affichée (ex. `192.168.1.24`).

2. Ouvrir sur le projecteur : `http://192.168.1.24:3000/salle`, puis **F11**.
   L'écran de veille et la mise en veille automatique de l'ordinateur doivent être
   désactivés.
3. Sur le téléphone émetteur : ouvrir `http://192.168.1.24:3000/emetteur`, saisir le
   **code émetteur** (onglet Partie) — la pastille doit passer à « En direct ».
4. Régler la partie : nom de la partie, noms des deux joueurs, qui commence, temps par
   joueur (10 à 30 min, ou valeur libre). Puis **Démarrer la partie**.
5. Vérifier sur le projecteur que l'écran passe bien en « DIRECT » et que le code QR
   s'affiche. Faire scanner le QR par un téléphone témoin.

---

## 4. Pendant la partie — le geste de chaque coup

Onglet **Saisie** :

1. **Tirage** : les 7 lettres du joueur (`*` pour un joker).
2. **Que s'est-il passé ?** : *Coup joué* (cas normal), *Contestation*, *Sanction
   arbitrale*, *Change*, *Je passe*, *Commentaire seul*.
3. **Le mot** : mot + position (`H8`) + sens. Le score s'affiche immédiatement, avec le
   détail du calcul (primes, mots croisés, +50).
4. **Envoyer aux spectateurs** — la pastille revient à « En direct » et le fil
   s'actualise chez tout le monde en moins d'une seconde.

### Option : publier le tirage avant le coup

Quand le joueur prend son temps, **📣 Publier le tirage (sans le coup)** (sous le champ
des 7 lettres) dévoile les lettres à la salle *sans* le mot. Le projecteur affiche les
lettres en grand et « la salle cherche depuis 0:12 » ; chacun peut chercher avant la
révélation, comme à la table. Le panneau se referme tout seul à l'envoi du coup, et le
fil indique alors « tirage publié N s avant le coup ».

À utiliser quand cela sert le suspense (finale, public nombreux). Ce n'est jamais
obligatoire : sans clic, la salle découvre les lettres et le mot en même temps.

Bonnes pratiques :

- Envoyer **un coup à la fois**, et attendre la fin de l'envoi (pastille) avant le
  suivant.
- Après une contestation ou une sanction, choisir la décision du règlement et **écrire
  la raison** : c'est le texte que lira la salle.
- Le chronomètre se suspend avec ⏸ (bouton de l'onglet Partie ou de la Saisie).
- En cas d'erreur : onglet **Suivi** → **Annuler le dernier envoi**, puis ressaisir.

---

## 5. Incidents et parades

| Incident | Parade |
| --- | --- |
| Coup de fil / écran verrouillé | rouvrir l'appli : la partie est restaurée à l'identique |
| Wi-Fi qui décroche | continuer à saisir : « Hors ligne · n en attente » ; tout repart au retour du réseau |
| Serveur qui redémarre | relancer `node server.js` : la dernière partie repart de `data/state.json` |
| Téléphone émetteur en panne | ouvrir `/emetteur` sur un autre appareil : il reprend la partie publiée par le serveur |
| Projecteur figé | F5 sur la page `/salle` : l'état complet est rechargé instantanément |
| Coup envoyé deux fois | onglet Suivi → **Annuler le dernier envoi** |
| Panne totale d'Internet | le Wi-Fi local suffit : seuls les spectateurs distants sont perdus |

**À savoir :** l'émetteur est la référence. Si un téléphone de spectateur affiche un
retard, il se recale au message suivant ; rien à faire côté salle.

---

## 6. Fin de partie

1. Saisir le dernier coup puis clôturer la partie (bouton de fin, ou depuis
   l'onglet Partie → *Nouvelle partie / reconfigurer* pour enchaîner).
2. L'archive est créée automatiquement : elle reste consultable dans **Archives**
   (téléphone) et dans `data/archives.json` (serveur).
3. Faire une **copie du dossier `data/`** sur une clé USB : c'est la mémoire de la
   finale.
4. Sur le projecteur, laisser l'écran de salle affiché sur le récapitulatif pendant les
   remerciements, puis éteindre le serveur (Ctrl+C).

---

## 7. Check-list express (à imprimer)

- [ ] Serveur lancé, adresse IP notée
- [ ] `/salle` en plein écran sur le projecteur, veille désactivée
- [ ] Appli émetteur installée, code saisi, pastille « En direct »
- [ ] Nom de partie, joueurs, qui commence, temps par joueur réglés
- [ ] Partie démarrée, QR scanné par un téléphone témoin
- [ ] Un coup d'essai envoyé puis annulé (onglet Suivi)
- [ ] Batterie/câble du téléphone émetteur en place
- [ ] Dossier `data/` vidé de la répétition
