# Tester « pour de vrai » — procédure détaillée

Ce guide décrit **pas à pas** comment installer, lancer et éprouver l'application avec
un ordinateur, un téléphone émetteur, un vidéoprojecteur et un ou deux téléphones de
public — comme le jour de la finale. Comptez **40 minutes** pour la répétition
complète ; 10 minutes pour un premier essai.

> À lire avant de commencer : deux choses ne fonctionnent pas comme on pourrait le
> croire sur un réseau local en `http://` — l'installation de l'appli et le maintien de
> l'écran allumé. Le **§ 4** explique comment les débloquer. Tout le reste marche
> immédiatement.

---

## 1. Ce qu'il faut réunir

| Élément | Détail | Remarque |
| --- | --- | --- |
| Ordinateur « serveur » | Windows, macOS ou Linux, **Node.js ≥ 18** | il héberge l'application ; il peut aussi afficher l'écran de salle |
| Téléphone émetteur | Android + **Chrome** | c'est le téléphone qui saisit les coups |
| Vidéoprojecteur | HDMI, 1280×720 ou mieux | branché sur l'ordinateur serveur |
| 1 à 2 téléphones de public | n'importe quel navigateur | aucun compte, aucune installation |
| Réseau | **le même Wi-Fi** pour tous | voir le § 3 : le point le plus fragile |

Le projet est **sans aucune dépendance** : pas de `npm install`, pas de base de
données. Deux fichiers de données seulement, créés au premier envoi :
`data/state.json` (partie en cours) et `data/archives.json` (historique).

---

## 2. Mettre l'application sur l'ordinateur et la démarrer

### 2.1 Copier le dossier

Téléchargez `scrabble-live-3.0.1.zip` (fourni à côté de ce guide), puis décompressez-le
où vous voulez — par exemple :

- Windows : `C:\scrabble-live`
- macOS / Linux : `~/scrabble-live`

Vous devez voir `server.js` **à la racine** de ce dossier, à côté de `public/`, `tools/`,
`docs/`.

### 2.2 Vérifier Node.js

```bash
node -v        # doit afficher v18.x, v20.x, v22.x…
```

Si la commande est inconnue : installez Node.js LTS depuis nodejs.org, puis rouvrez le
terminal.

### 2.3 Démarrer le serveur

Placez-vous dans le dossier, puis :

```bash
cd scrabble-live

# macOS / Linux
PORT=3000 node server.js

# Windows PowerShell
$env:PORT=3000; node server.js

# Windows (cmd)
set PORT=3000 && node server.js
```

Sans variable `PORT`, le serveur écoute sur **3000**. Choisissez un port libre
(**3100** dans nos essais, **8080** ou **3000** conviennent aussi).

Le terminal affiche alors :

```
  ♟  SCRABBLE LIVE 3.0.1 — serveur prêt
  Sur cet appareil :
    Spectateurs  http://localhost:3000/spectateur
    Émetteur     http://localhost:3000/emetteur
    Projecteur   http://localhost:3000/salle

  Depuis les téléphones du réseau local (Wi-Fi de la salle) :
    Spectateurs  http://192.168.1.42:3000/spectateur   ← à scanner / partager
    …
```

**Notez cette adresse `192.168.x.x` (ou `10.x`) : c'est celle que tous les appareils
utiliseront.** Laissez ce terminal ouvert : il affiche chaque requête (utile pour voir
si un téléphone arrive bien).

### 2.4 Autoriser Node dans le pare-feu (une seule fois)

- **Windows** : au premier lancement, Windows demande « Autoriser Node.js » → cochez
  **Réseaux privés**. Si la fenêtre n'apparaît plus : Paramètres → Pare-feu et
  protection du réseau → Autoriser une application → Node.js → privé.
- **macOS** : Réglages → Réseau → Pare-feu → Options → autoriser `node`.
- **Linux** : `sudo ufw allow 3000/tcp` si un pare-feu est actif.

Sans cela, l'ordinateur s'affiche mais **aucun téléphone ne pourra se connecter**.

---

## 3. Le réseau : la règle d'or

1. Tous les appareils sur **le même Wi-Fi** (le téléphone émetteur peut passer par le
   partage de connexion du serveur, mais restez simple : un seul Wi-Fi).
2. **Désactivez la 4G/5G des téléphones** pendant l'essai : sinon le navigateur peut
   sortir par le réseau mobile et ne jamais joindre l'ordinateur.
3. Attention aux Wi-Fi qui isolent les clients (« isolation AP », fréquent dans les
   salles de réunion et les hôtels) : les téléphones se voient entre eux interdits. Test
   simple : ouvrez `http://192.168.1.42:3000/spectateur` sur un téléphone. Si la page
   ne s'ouvre pas alors que l'ordinateur affiche la même adresse, changez de réseau (ou
   utilisez le partage de connexion du téléphone émetteur, qui marche toujours).
4. L'adresse IP de l'ordinateur **change** d'un réseau à l'autre : relisez le terminal
   à chaque nouveau démarrage.

---

## 4. Créer l'icône de l'application sur Android (le point délicat)

> **Raccourci :** si l'application est hébergée sur internet (adresse `https://`), tout
> ce paragraphe disparaît — installation et écran maintenu allumé fonctionnent d'emblée.
> Voir [`DEPLOIEMENT-EN-LIGNE.md`](DEPLOIEMENT-EN-LIGNE.md) : 2 minutes avec un tunnel,
> 10 minutes avec un hébergement gratuit permanent. Les spectateurs n'ont alors qu'un
> lien à ouvrir, où qu'ils soient.

L'application est une **PWA**. Chrome n'autorise l'installation **complète** (icône,
plein écran, écran maintenu allumé, cache hors ligne) que sur une origine **sécurisée** :
`https://` ou `localhost`. Or un téléphone accède au serveur par
`http://192.168.1.42:3000`, qui n'est pas sécurisé. Trois solutions, de la plus simple
à la plus « propre » :

### Option A — essai rapide sans rien installer (2 minutes)

Ouvrez simplement `http://192.168.1.42:3000/emetteur` dans Chrome et utilisez l'appli
dans un onglet. **Tout fonctionne** (temps réel, saisie, tirage, scores) sauf :
icône dédiée, plein écran automatique, et maintien de l'écran allumé.

Puis menu ⋮ → **Ajouter à l'écran d'accueil** : vous obtenez quand même une icône qui
ouvre l'appli en un geste (elle s'ouvre alors comme un onglet plein écran).

### Option B — débloquer le mode sécurisé sur le téléphone (recommandé pour la répétition)

Sur le téléphone, ouvrez `chrome://flags/#unsafely-treat-insecure-origin-as-secure`,
collez l'adresse **exacte** du serveur, par exemple

```
http://192.168.1.42:3000
```

passez le réglage sur **Enabled**, puis **Relaunch**. Rouvrez l'appli : Chrome propose
maintenant **Installer l'application** (menu ⋮). L'appli a sa propre icône, s'ouvre en
plein écran sans barre d'adresse, et garde l'écran allumé pendant la saisie.

> À refaire si l'adresse IP de l'ordinateur change.

### Option C — un vrai HTTPS (le plus fidèle, si la salle a Internet)

Un tunnel donne une adresse `https://…` immédiatement installable, sans certificat à
gérer :

```bash
npx cloudflared tunnel --url http://localhost:3000
```

La commande affiche une adresse `https://quelque-chose.trycloudflare.com`. Ouvrez-la sur
le téléphone : installation complète, écran allumé, cache hors ligne. Deux précautions :
cette adresse est **publique** (définissez un code émetteur, § 6), et elle dépend
d'Internet (pas du Wi-Fi local).

---

## 5. Ouvrir les trois écrans

| Écran | Où | Adresse | Rôle |
| --- | --- | --- | --- |
| **Projecteur** | ordinateur serveur, navigateur, **F11** | `http://192.168.1.42:3000/salle` | la salle voit tout en grand |
| **Émetteur** | téléphone Android, Chrome (ou appli installée) | `http://192.168.1.42:3000/emetteur` | saisie des coups |
| **Public** | téléphones des spectateurs | `http://192.168.1.42:3000/spectateur` | suivi individuel |

Sur `/salle`, les raccourcis clavier sont **S** (bascule écran de salle), **F** (plein
écran), **1 / 2 / 3** (onglets).

**Le code QR distribue l'adresse tout seul** : sur l'émetteur, bouton **⤴ Rejoindre**
(en haut) → une feuille affiche un QR et l'adresse. Même si vous avez ouvert l'émetteur
en `localhost`, le QR utilise l'adresse réseau du serveur (nouveauté 3.0.1). Sur
l'écran de salle, le QR en bas à gauche fait la même chose.

---

## 6. Régler la partie

Sur l'émetteur, écran **Partie** :

1. **Nom de la partie** (« Finale du championnat national »).
2. **Noms des joueurs** — position 1 (à gauche sur le projecteur) et position 2.
3. **Qui commence**.
4. **Chronomètre** : 20 min/joueur (ou 15, 25…), avec option « ne pas décompter ».
5. **Code émetteur** (facultatif mais conseillé en salle) : arrêtez le serveur, relancez
   avec un code, par exemple

   ```bash
   PORT=3000 EMITTER_TOKEN=finale2026 node server.js
   ```

   Le champ « code serveur » apparaît alors dans l'onglet Partie : saisissez
   `finale2026`. Les spectateurs n'ont jamais besoin de ce code.

6. Touchez **Démarrer la partie** → vous basculez sur l'onglet **Saisie**.

---

## 7. La répétition : 12 tests à faire dans l'ordre

Pour chaque test : ce qu'on fait / ce qu'on doit voir. Cochez au fur et à mesure.

### Test 1 — Le premier coup (le geste de base)

- Émetteur, onglet **Saisie** : tapez le tirage `TABLESA`, puis le mot `TABLES`,
  position `H8`, sens horizontal → **Envoyer aux spectateurs**.
- ✅ Le projecteur montre le mot au centre, **+18 pts**, le fil reçoit « Coup n°1 »,
  l'horloge d'Alice décompte.
- ✅ Le téléphone du public affiche la même chose **sans rafraîchir** (moins d'une
  seconde).

### Test 2 — Le tirage publié sans le coup (la nouveauté)

- Émetteur : champ tirage = `CRIERES` (7 lettres), **sans** taper de mot.
- Touchez **📣 Publier le tirage (sans le coup)** :
  - de l'onglet **Partie**, c'est le bouton doré sous « Saisir un coup » ;
  - de l'onglet **Saisie**, c'est le bouton doré pleine largeur sous les 7 lettres.
- ✅ Le projecteur affiche « **TIRAGE DÉVOILÉ — À VOUS DE CHERCHER** », les 7 tuiles en
  grand et un chrono qui tourne (« la salle cherche depuis 0:04 »).
- ✅ **La grille et les scores ne bougent pas** : aucun mot n'est dévoilé.
- ✅ Sur l'émetteur, le bouton devient vert **✓ Tirage publié — la salle cherche**.
- Laissez chercher 15 secondes, puis envoyez le coup `CRIER` en `H10`.
- ✅ Le panneau disparaît, le mot apparaît, et le fil indique
  « tirage publié 15 s avant le coup ».

### Test 3 — L'annulation

- Onglet **Suivi** → **↩ Annuler le dernier envoi**.
- ✅ Le mot disparaît, le panneau « à vous de chercher » **revient**, les chronos ne
  sautent pas. Renvoyez le coup pour continuer.

### Test 4 — Le changement de lettres

- Type = **Change**, 2 lettres `AE`, puis envoyer.
- ✅ Le fil affiche « change 2 lettres (AE) », le chevalet du joueur est mis à jour, la
  main passe à l'autre joueur.

### Test 5 — La contestation

- Type = **Contestation**, décision « mot admis / refusé », 1 mot contesté à tort.
- ✅ La sanction (−5) apparaît sur le bon joueur, avec la raison écrite en clair sur le
  projecteur.

### Test 6 — La sanction d'arbitre

- Type = **Sanction**, catalogue (pendule, téléphone, comportement…), quantité 1.
- ✅ Le détail chiffré apparaît dans le fil et le total des sanctions est suivi.

### Test 7 — « Je passe »

- Type = **Je passe** → ✅ le tour change, aucune lettre ne bouge.

### Test 8 — La coupure réseau (le test qui rassure)

- Passez le téléphone émetteur en **mode avion 15 secondes**, envoyez un coup pendant
  ce temps.
- ✅ En haut de l'émetteur : « **Hors ligne · 1 en attente** ».
- ✅ Coupez le mode avion : « En direct » revient et le coup arrive au projecteur en
  ~2–3 secondes, **sans avoir à le ressaisir**.

### Test 9 — Le rechargement du téléphone

- Fermez complètement l'appli (ou F5 sur ordinateur) et rouvrez.
- ✅ La partie est **reprise à l'identique** (scores, chronos, fil), et l'appli arrive
  directement sur l'onglet Saisie.

### Test 10 — Le spectateur en retard

- Ouvrez un nouveau téléphone (ou un onglet privé) sur `/spectateur`.
- ✅ Il voit **immédiatement** la grille complète, les scores et tout le fil — sans rien
  installer.

### Test 11 — Le projecteur

- Réglez le vidéoprojecteur en 1280×720 puis en 1920×1080 (F11).
- ✅ Rien ne défile : grille, scores, chevalets, dernier coup, fil et QR tiennent dans
  l'écran ; la grille est la plus grande possible.
- ✅ Avec un tirage publié (test 2), l'ensemble tient **encore** dans l'écran.

### Test 12 — Les archives et le rejeu

- Onglet **Partie** → **🗂️ Archives des parties**.
- ✅ La partie terminée est listée avec son score ; **▶ Rejouer** rejoue les coups un à
  un (curseur de progression), pratique pour la remise des prix.

---

## 8. Ce qui doit rester vrai à la fin de la répétition

- [ ] Les trois écrans se rafraîchissent en **moins d'une seconde**.
- [ ] Aucun mot n'apparaît **avant** l'envoi du coup (test 2).
- [ ] Les scores du téléphone et du projecteur sont **identiques** (comparez à l'œil).
- [ ] Une coupure réseau ne perd **aucun** coup (test 8).
- [ ] Le téléphone peut être fermé/rouvert sans rien perdre (test 9).
- [ ] Le public peut entrer à tout moment (test 10).

---

## 9. Repartir à zéro avant la vraie finale

1. Arrêtez le serveur (**Ctrl+C** dans le terminal).
2. Supprimez les deux fichiers de données :

   ```bash
   rm -f data/state.json data/archives.json      # Windows : del data\state.json data\archives.json
   ```

3. Redémarrez le serveur.
4. Sur le téléphone : fermez l'appli, puis rouvrez-la (le bandeau « Une nouvelle version
   est prête → Recharger » suffit normalement).
5. Vérifiez que le projecteur affiche l'écran d'attente et que l'émetteur propose
   « Débutez une nouvelle partie ».

---

## 10. Dépannage express

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| Un téléphone n'ouvre pas l'adresse | autre Wi-Fi, 4G active, pare-feu, isolation AP | même Wi-Fi, 4G coupée, autoriser Node, partage de connexion |
| L'ordinateur affiche la page, pas les téléphones | pare-feu Windows/macOS | autoriser Node en réseau privé (§ 2.4) |
| Le QR mène à `localhost` | page ouverte en `localhost` **et** version < 3.0.1 | mise à jour 3.0.1 : le QR prend l'adresse réseau ; sinon ouvrez la page par l'adresse `192.168…` |
| « Installer l'application » absent | origine non sécurisée (http sur IP) | option B (drapeau Chrome) ou C (tunnel HTTPS), § 4 |
| L'écran du téléphone s'éteint pendant la saisie | Wake Lock indisponible hors HTTPS | option B ou C, ou réglez l'écran à 10 min dans Android |
| « Code requis » sur l'émetteur | serveur lancé avec `EMITTER_TOKEN` | saisir le code dans l'onglet Partie, champ « code serveur » |
| Le port est déjà pris (`EADDRINUSE`) | autre processus | `PORT=3100 node server.js`, ou fermez l'ancien terminal |
| Le bandeau « Hors ligne » persiste | serveur arrêté ou Wi-Fi perdu | relancer le serveur ; les envois en attente repartiront seuls |
| Une faute de frappe est passée | — | onglet **Suivi** → **↩ Annuler le dernier envoi**, puis ressaisir |

---

## 11. Le jour J, en une page

1. Ordinateur sur secteur, Wi-Fi de salle testé, **Node lancé** (`node server.js`).
2. Projecteur branché, `/salle`, **F11**.
3. Téléphone émetteur : appli ouverte, batterie + câble, **écran réglé à 10 min**.
4. Vérifier une fois : un coup d'essai sur une partie vide, puis supprimer
   `data/state.json` et recharger.
5. Créer la partie, afficher le **QR** (bouton Rejoindre) sur le projecteur pour que le
   public entre.
6. Pendant la partie : **un coup à la fois**, attendre que la pastille revienne à
   « En direct ». Pour le suspense : **📣 Publier le tirage (sans le coup)** à chaque
   tirage difficile, puis envoyer le coup.
7. Erreur ? **Suivi → Annuler le dernier envoi**. Incident réseau ? Ne touchez à rien :
   la file d'attente repart seule.
