# Mettre l'application en ligne (adresse publique)

> **Version la plus simple, recommandée pour une finale :** le dossier
> `scrabble-live-render.zip` et son guide **`GUIDE-RENDER.md`** — hébergement gratuit sur
> Render, sans carte bancaire, **sans tunnel du tout**, adresse fixe
> `https://…onrender.com`. Les tunnels décrits ci-dessous restent utiles pour un essai
> rapide, mais ils dépendent de l'opérateur mobile et changent d'adresse à chaque
> lancement.

Objectif : que **les spectateurs n'aient rien à installer ni à configurer**. Ils ouvrent
un lien (ou scannent un QR) et suivent la finale en direct — depuis la salle, la maison,
un autre pays.

## 1. Ce qu'il faut comprendre d'abord

Le public n'a **jamais** eu besoin de technique : ouvrir une page suffit. Toute la
« difficulté » décrite dans le guide de test concerne **une seule personne** (l'émetteur)
et **un seul ordinateur** (celui qui héberge).

Mettre l'application en ligne déplace simplement cette difficulté : au lieu d'un serveur
improvisé dans la salle (IP locale, pare-feu, même Wi-Fi), on obtient une **adresse
internet fixe** que tout le monde peut ouvrir, y compris à distance.

Trois bénéfices concrets :

- les spectateurs n'ont plus à être sur le Wi-Fi de la salle ;
- l'adresse est en **`https://`** : l'installation « comme une vraie appli » et l'écran
  maintenu allumé fonctionnent enfin sur Android (plus besoin des astuces du guide) ;
- le QR affiché par l'émetteur et par l'écran de salle pointe automatiquement vers cette
  adresse publique.

Trois précautions :

- **mettez un code émetteur** (`EMITTER_TOKEN`) : sur internet, n'importe qui peut
  *regarder* (c'est voulu), mais personne ne doit pouvoir *écrire* dans la partie ;
- l'hébergeur doit accepter un **serveur Node qui garde la connexion ouverte** (SSE) :
  c'est le cas de Render, Fly.io, Railway, Scalingo, d'un VPS… mais **pas** des
  plateformes 100 % « serverless » (Vercel, Netlify Functions) ;
- les offres gratuites **s'endorment** quand personne ne regarde. L'application sait
  désormais se rétablir seule (voir § 5).

---

## 2. Option A — Le tunnel : 2 minutes, aucun compte (le plus simple)

Vous apportez déjà un ordinateur pour le projecteur : il fait aussi serveur public.

```bash
# 1. dans le dossier de l'application
PORT=3000 EMITTER_TOKEN=finale2026 node server.js

# 2. dans un second terminal
npx cloudflared tunnel --url http://localhost:3000
```

La commande affiche une adresse du type :

```
https://petit-nuage-bleu.trycloudflare.com
```

- Montrez-la (ou son QR) : **les spectateurs ouvrent ce lien et c'est tout**.
- L'adresse change à chaque redémarrage du tunnel : à faire une fois, juste avant la
  finale, et à ne plus toucher.
- L'ordinateur doit rester allumé et connecté pendant toute la partie ; si le Wi-Fi
  tombe, le public perd le direct (l'émetteur, lui, garde tout et republie au retour).
- Aucune inscription, aucun certificat à gérer, HTTPS fourni.

**C'est la solution recommandée pour une finale ponctuelle.**

---

## 3. Option B — Render : une adresse fixe, gratuite (recommandé pour durer)

Render héberge le serveur Node et fournit une adresse `https://…onrender.com`
permanente. Le fichier `render.yaml` du projet décrit tout : c'est un « blueprint ».

1. Créez un compte gratuit sur [render.com](https://render.com) et poussez le dossier
   `scrabble-live` sur un dépôt **GitHub** (public ou privé).
2. Dans Render : **New → Blueprint**, choisissez le dépôt, validez.
3. Render lit `render.yaml`, lance `node server.js`, vérifie `/api/health` et vous donne
   l'adresse `https://scrabble-live-xxxx.onrender.com`.
4. Récupérez le **code émetteur** généré automatiquement : Render → votre service →
   *Environment* → `EMITTER_TOKEN` (cliquez sur l'œil pour l'afficher).
5. Sur le téléphone émetteur, ouvrez `https://…onrender.com/emetteur`, saisissez ce code
   dans le champ **code serveur** (onglet Partie), puis **Installer l'application** :
   icône, plein écran, écran allumé.

Réglages utiles :

- **Nom de domaine** : Render → *Settings → Custom Domain* (`finale.mon-club.fr`) si vous
  en possédez un.
- **Offre gratuite** : l'instance s'endort après ~15 min sans visiteur ; le premier
  visiteur attend 30–50 s. Pour une finale, passez en *Starter* le temps de la journée
  (aucune mise en veille). L'application se rétablit seule au réveil (§ 5).
- **Données** : sur l'offre gratuite, le disque est éphémère — la partie en cours et les
  archives peuvent disparaître à un redémarrage. Pour les conserver durablement, ajoutez
  un **disque** (*Settings → Disks*, 1 Go suffit, monté sur `/opt/render/project/src/data`,
  déjà configuré dans `render.yaml`).

---

## 4. Option C — Fly.io ou un VPS : contrôle total

`fly.toml` et le `Dockerfile` sont prêts. Fly.io propose une adresse HTTPS et un
**volume** de 1 Go pour les données.

```bash
fly launch --no-deploy      # accepte le fly.toml fourni
fly volumes create scrabble_data --size 1
fly secrets set EMITTER_TOKEN=finale2026
fly deploy
```

Avec un VPS classique (Scaleway, OVH, Hetzner…), l'image Docker suffit :

```bash
docker build -t scrabble-live .
docker run -d --restart unless-stopped -p 80:8080 \
  -e EMITTER_TOKEN=finale2026 -v /srv/scrabble-data:/data scrabble-live
```

Ajoutez ensuite Caddy ou nginx pour le certificat HTTPS automatique.

> L'image est minuscule (Node alpine, **zéro dépendance npm**) et expose un
> `HEALTHCHECK` sur `/api/health`.

---

## 5. Ce que l'application fait toute seule (nouveauté 3.0.2)

Sur une adresse publique, l'hébergeur peut redémarrer ou se mettre en veille. C'est
géré :

- **L'émetteur détient la vérité.** S'il constate que le serveur reparti est vide alors
  qu'il tient une partie, il **republie automatiquement** son état : la salle retrouve la
  grille, les scores et le fil en quelques secondes, sans que vous touchiez à rien.
  (Vérifié par test : serveur tué brutalement, données effacées, page spectateur
  ouverte ensuite → partie complète rétablie.)
- **Le téléphone émetteur garde tout** (sauvegarde locale) et remet en file les envois
  si le réseau tombe.
- Les spectateurs qui se connectent en retard reçoivent l'état complet immédiatement.

---

## 6. Comparatif rapide

| | Option A — tunnel | Option B — Render | Option C — Fly/VPS |
| --- | --- | --- | --- |
| Temps de mise en place | 2 min | 10 min (+ compte GitHub) | 30 min |
| Adresse stable | non (change à chaque lancement) | oui | oui |
| HTTPS (installation Android, écran allumé) | oui | oui | oui |
| Spectateurs à distance | oui | oui | oui |
| Données conservées | pendant la session | avec un disque | oui |
| Coût | gratuit | gratuit (ou ~7 $/mois sans veille) | gratuit à ~5 $/mois |
| Compétence requise | copier deux commandes | compte + dépôt GitHub | terminal + Docker |

**Pour une finale unique** : option A. **Pour un club qui diffuse plusieurs fois par an** :
option B. **Pour un championnat avec archives durables** : option C.

---

## 7. Après la mise en ligne — check-list

- [ ] `https://…/api/health` répond `{"ok":true,…}`.
- [ ] `https://…/spectateur` s'ouvre sur un téléphone **en 4G** (hors Wi-Fi de la salle).
- [ ] `https://…/emetteur` demande le **code serveur** ; le code saisi, la pastille passe
      à « En direct ».
- [ ] Le bouton **⤴ Rejoindre** affiche un QR qui contient bien l'adresse publique.
- [ ] L'onglet Chrome propose **Installer l'application**.
- [ ] Une partie d'essai d'un coup : le projecteur et deux téléphones se mettent à jour
      en moins d'une seconde.
- [ ] Avant la vraie finale : *Nouvelle partie*, ou supprimez la partie d'essai depuis
      l'onglet Partie.
