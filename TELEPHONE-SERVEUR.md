# Le téléphone héberge l'application — et la met en ligne

Objectif : **le téléphone de l'émetteur fait tout**. Il héberge le serveur, il saisit les
coups, et il publie une adresse `https://` que les spectateurs ouvrent d'où ils veulent.
Aucun ordinateur n'est nécessaire pour héberger.

> **C'est testé et vérifié.** Sur un serveur équivalent (mêmes commandes que ci-dessous) :
> adresse publique obtenue, `/api/health` joignable par Internet, `/spectateur` servi en
> HTTPS, écriture sans code refusée (`401`), adresse retenue automatiquement pour les
> QR codes. Voir le § 7.

---

## 1. Les deux options, ensemble

Il n'y a pas à choisir : le montage « téléphone + tunnel » donne **les deux à la fois**.

```
        TÉLÉPHONE (Termux)                       INTERNET
   ┌───────────────────────────┐          ┌──────────────────────────┐
   │  node server.js  :3000    │◄────────►│  tunnel Cloudflare       │
   │  (l'application)          │  sortant │  https://xxx.trycloudflare│
   └───────────────────────────┘          └────────────┬─────────────┘
        ▲                                               │
        │ Wi-Fi de la salle                             │ depuis n'importe où
   ┌────┴─────────┐                            ┌────────┴─────────┐
   │ projecteur   │  http://192.168.x.x:3000   │ spectateurs       │
   │ (locaux)     │                            │ (à distance)      │
   └──────────────┘                            └───────────────────┘
```

- **en local** (Wi-Fi de la salle) : `http://<ip-du-téléphone>:3000/…` fonctionne toujours,
  même si Internet tombe ;
- **à distance** : `https://<tunnel>/…` fonctionne depuis la 4G, la maison, l'étranger.

Le tunnel est une connexion **sortante** : elle résiste au changement de réseau du
téléphone (Wi-Fi → 4G) et ne demande aucune ouverture de box, aucun port forwarding.

---

## 1 bis. Cas « 4G/5G seulement », sans aucun Wi-Fi

C'est un excellent cas d'usage — le tunnel est justement fait pour ça.

- **Ce qui ne marche pas** en 4G seule : l'adresse locale (`http://10.x…` ou
  `http://192.168…`). Les opérateurs mettent les téléphones derrière un NAT
  (plusieurs abonnés partagent une IP publique) : **aucune** connexion entrante n'est
  possible, et l'adresse locale affichée par le script est à ignorer.
- **Ce qui marche** : l'adresse **publique du tunnel** (`https://…trycloudflare.com`),
  pour le projecteur comme pour le public, où qu'ils soient.
- **Le projecteur** a besoin d'Internet pour ouvrir `…/salle`. Deux choix :
  1. il se connecte au **partage de connexion** du téléphone (le téléphone crée alors un
     petit réseau Wi-Fi privé : l'adresse locale `192.168.43.x` redevient utilisable) ;
  2. il utilise le Wi-Fi de la salle ou sa propre 4G, et ouvre l'adresse publique.
- **Le tunnel résiste aux changements de réseau** : si le téléphone passe de la 4G au
  Wi-Fi (ou l'inverse), l'adresse publique reste la même et les spectateurs ne voient
  rien. C'est un avantage du tunnel sur l'accès direct.
- **Consommation** : l'application est très légère. Un état complet pèse **4 à 12 Ko**
  (mesuré : 3,7 Ko après un coup, 5,4 Ko après dix). Une finale de 60 coups représente
  donc **moins d'1 Mo par spectateur**, soit quelques dizaines de Mo au total pour une
  salle entière. Rien de problématique sur un forfait 4G, même modeste.
- **Le vrai point d'attention n'est pas la data, c'est la batterie** : serveur + tunnel +
  écran allumé pendant 2 h. Gardez le téléphone **branché** (chargeur ou batterie
  externe) et laissez Termux au premier plan.

Résumé : **4,5G + tunnel = aucun problème**, et c'est même le montage le plus robuste
(il ne dépend d'aucun Wi-Fi de salle).

---

## 2. Installer Termux (5 minutes, une seule fois)

1. Installez **F-Droid** (f-droid.org) — la version de Termux du Play Store est obsolète
   et cassée, ne l'utilisez pas.
2. Dans F-Droid : **Termux**, puis **Termux:API** (facultatif mais recommandé).
3. Ouvrez Termux et lancez :

   ```bash
   pkg update && pkg upgrade
   pkg install nodejs-lts cloudflared termux-api unzip openssh curl
   node -v        # v18 ou plus
   termux-setup-storage   # autorise l'accès aux fichiers (pour copier l'appli)
   ```

4. Empêchez Android de mettre Termux en veille :
   - Paramètres → Applications → Termux → **Batterie** → *Sans restriction* ;
   - Paramètres → Applications → Termux → **Autoriser l'activité en arrière-plan** ;
   - (Constructeurs tatillons : Xiaomi → *Autostart* + *Économiseur sans restriction* ;
     Samsung → *Batterie → Non optimisée* ; Huawei → *Lancer des applications en
     arrière-plan*.)

---

## 3. Copier l'application sur le téléphone

1. Copiez `scrabble-live-3.0.6.zip` dans le dossier `Download` du téléphone
   (câble USB, Google Drive, ou l'envoi de votre choix).
2. Dans Termux — **effacez d'abord l'ancien dossier** (voir l'avertissement
   ci-dessous) :

   ```bash
   termux-setup-storage          # une fois, puis « Autoriser »
   cd ~
   rm -rf scrabble-live
   unzip -o ~/storage/downloads/scrabble-live-3.0.6.zip
   cd scrabble-live
   bash tools/demarrer-telephone.sh --version
   ```

   Attendu, exactement :

   ```
   script demarrer-telephone.sh : 3.0.6
   serveur server.js            : 3.0.6
   archive attendue             : scrabble-live-3.0.6.zip
   ```

> **⚠ Piège de l'ancienne archive.** `unzip` sans `-o` demande
> « replace … ? » et, si deux archives cohabitent dans `Download`, on
> décompresse facilement la **vieille** par-dessus la neuve : les fichiers
> anciens écrasent les récents. C'est la cause n° 1 des erreurs bizarres du
> type `/tmp/sl-serveur.log: Permission denied` (l'ancien script écrivait dans
> `/tmp`, qui n'existe pas sur Android). D'où le `rm -rf scrabble-live` :
> on repart toujours d'un dossier propre.

---

## 4. Démarrer en une commande

```bash
bash tools/demarrer-telephone.sh --code finale2026
```

Le script garde le téléphone éveillé, démarre le serveur, ouvre le tunnel, puis affiche :

```
════════════════════════════════════════════════════════════
  ADRESSE PUBLIQUE À DIFFUSER :
    https://globe-shops-geological-let.trycloudflare.com/spectateur
  Émetteur (ce téléphone) :
    https://globe-shops-geological-let.trycloudflare.com/emetteur
  Écran de salle / projecteur :
    https://globe-shops-geological-let.trycloudflare.com/salle
════════════════════════════════════════════════════════════
```

L'adresse est aussi écrite dans un fichier texte, dans le dossier de
l'application : `~/scrabble-live/data/journaux/sl-adresse-publique.txt`
(les journaux `sl-serveur.log` et `sl-tunnel.log` sont à côté). Rien n'est écrit
dans `/tmp`, qui est en lecture seule sur Android.

Options du script :

| Commande | Effet |
| --- | --- |
| `--code finale2026` | protège l'émission par un code (indispensable en public) |
| `--sans-tunnel` | réseau local uniquement (Wi-Fi de la salle, sans Internet) |
| `--port 8080` | autre port |
| `--sh https://mon-adresse.fr` | adresse publique connue d'avance (tunnel nommé, hébergeur) |
| `--tunnel ssh` | tunnel SSH (localhost.run) au lieu de Cloudflare : flux temps réel non retenu |
| `--protocole http2` | force le tunnel Cloudflare en TCP — à essayer sur un réseau mobile qui bloque l'UDP |
| `--version` | affiche le numéro de version du script et du serveur (doit être identique) |
| `--diagnostic` | rapport court et copiable sur l'état du réseau et des tunnels |

`Ctrl+C` arrête proprement le serveur et le tunnel.

**Le script vérifie lui-même l'adresse.** Après l'ouverture du tunnel, il
interroge l'adresse publique depuis Internet et affiche :

- `✓ adresse vérifiée : le monde peut la joindre.` → le QR peut être diffusé ;
- sinon, il réessaie automatiquement en TCP (`--protocol http2`) et, si l'adresse
  reste injoignable, il l'écrit en clair :
  `⚠ CETTE ADRESSE N'A PAS PU ÊTRE VÉRIFIÉE DEPUIS INTERNET.`

Ne diffusez jamais le QR sans avoir vu la coche.

**Surveillance.** Pendant toute la séance, le script veille sur le tunnel : s'il
tombe (Android, coupure de données), il le relance jusqu'à 3 fois, écrit la
nouvelle adresse dans `data/journaux/sl-adresse-publique.txt` et l'affiche. Les
écrans déjà ouverts doivent alors être rechargés avec cette nouvelle adresse.

---

## 4 bis. Le point à connaître sur les tunnels (mesuré)

Tous les tunnels ne laissent pas passer le **flux temps réel** (SSE). Mesures faites
avec l'application :

| Tunnel | Pages, QR, envois des coups | Flux temps réel | Résultat dans la salle |
| --- | --- | --- | --- |
| **cloudflared** (`trycloudflare`) | ✅ | ⛔ retenu (0 octet) | l'application bascule **seule** en rafraîchissement 4 s |
| **localhost.run** (`ssh -R`) | ✅ | ✅ (3,5 Ko reçus en 9 s) | mise à jour instantanée, mais offre gratuite parfois ralentie |

C'est pourquoi, à partir de la version **3.0.5**, l'application contient un **chien de
garde** : si le flux reste muet, elle interroge le serveur toutes les 4 s. Concrètement,
avec un tunnel qui retient le flux, la salle voit les coups avec **4 à 5 secondes de
décalage** au lieu de rien — mesuré : mise à jour en ~5 s. Sur une connexion directe
(Wi-Fi local, réseau qui laisse passer le flux), le décalage reste inférieur à la seconde.

Aucune action de votre part : le basculement est automatique, et l'émetteur affiche un
message d'information la première fois.

### 4 ter. Et si le tunnel ne tient pas du tout (erreur 1033)

Mesuré sur un téléphone en **4.5G** : l'adresse `…trycloudflare.com` s'affiche, mais
Cloudflare répond **erreur 1033** — le tunnel n'est pas raccroché. Deux causes : Android
qui arrête `cloudflared`, ou l'opérateur qui filtre les ports du tunnel (UDP **et**
TCP 7844).

Depuis la **3.0.9**, le script ne se contente plus d'un essai : il essaie **quatre
transports dans l'ordre**, et ne présente une adresse comme bonne qu'après l'avoir
**vérifiée depuis Internet** :

```
• essai 1/4 — Cloudflare en UDP (QUIC) — le plus rapide
    adresse : https://…trycloudflare.com
    ✗ Cloudflare répond mais le tunnel n'est pas raccroché (1033)
• essai 2/4 — Cloudflare en TCP (http2) — passe les réseaux qui bloquent l'UDP
    ✗ …
• essai 3/4 — Cloudflare en TCP + IPv4 forcé
    ✗ …
• essai 4/4 — tunnel SSH (localhost.run) — autre opérateur, autre chemin
    ✓ vérifiée : joignable depuis Internet
```

Le quatrième essai (SSH, sans compte) passe souvent là où Cloudflare est bloqué :
mesuré fonctionnel, y compris pour le flux temps réel. Si les quatre échouent, le
script le dit franchement, laisse l'application utilisable en local, et propose :

```bash
bash tools/demarrer-telephone.sh --diagnostic
```

Ce rapport (versions, accès sortant, lignes `UDP/TCP Connectivity` de cloudflared,
25 dernières lignes du journal, test de la dernière adresse) suffit pour trancher.
**C'est le seul relevé à envoyer au support.**

### Quand la vérification elle-même est aveugle (3.0.11)

Le script vérifie l'adresse **depuis Termux**, avec Node. Il arrive que Node n'arrive à
rien sur un téléphone (résolveur DNS de Termux, HTTPS filtré) alors que **Chrome, lui,
atteint très bien l'adresse**. Pour ne pas condamner une bonne adresse :

- le script teste d'abord **ses propres outils** sur une adresse témoin ;
- si ses outils sont en panne, il ne dit plus « pas d'adresse », mais
  **« ⚠ adresse non vérifiée (vérification impossible depuis Termux) »** et vous donne
  l'adresse à ouvrir dans Chrome ;
- **l'application se vérifie aussi depuis le navigateur** : l'émetteur et l'écran de salle
  sondent l'adresse publique avec le réseau de Chrome. Si elle répond, le bandeau passe
  au vert même quand le serveur, lui, n'a pas pu conclure.

Autrement dit : deux mesures indépendantes, et la plus favorable des deux est retenue —
mais jamais une adresse morte présentée comme bonne.

> **Solution définitive** si votre opérateur bloque les tunnels : hébergez
> l'application chez un hébergeur (Render, Fly.io, VPS) et n'utilisez plus de tunnel du
> tout. L'adresse devient fixe, les spectateurs la gardent d'une finale à l'autre, et le
> téléphone n'a plus qu'à ouvrir `https://…/emetteur` dans Chrome. Marche à suivre
> complète : `docs/DEPLOIEMENT-EN-LIGNE.md`.

## 5. Ce qu'il faut faire sur le téléphone juste après

1. Ouvrez l'adresse **`…/emetteur`** dans Chrome, sur ce même téléphone.
   Comme elle est en `https://`, Chrome propose **Installer l'application** : icône,
   plein écran, écran maintenu allumé. (Sur Android, vous pouvez aussi garder Termux en
   arrière-plan : le serveur continue de tourner.)
2. Saisissez le **code serveur** dans l'onglet Partie (champ « code serveur »).
3. Bouton **⤴ Rejoindre** : le QR contient **l'adresse publique**, et un **bandeau
   d'état** dit s'il est joignable (voir § 5 bis).
4. Sur l'ordinateur du projecteur : ouvrez `…/salle` (l'adresse publique ou l'adresse
   locale, au choix) et mettez en **F11**.

---

## 5 bis. Le QR code : vérifier avant de projeter

Un QR code se dessine toujours parfaitement, même quand l'adresse qu'il contient est
morte. C'est le pire piège d'une finale : trente personnes scannent, personne n'arrive.
Depuis la 3.0.8, l'application **teste elle-même l'adresse** (le serveur s'interroge par
son adresse publique) et affiche un bandeau sous le QR, dans le bouton ⤴ Rejoindre
comme sur l'écran de salle :

| Bandeau | Signification | Que faire |
| --- | --- | --- |
| 🟢 **Adresse vérifiée — joignable depuis Internet** | tout va bien (vérifié par le serveur, ou par le navigateur si le serveur ne peut pas conclure) | projetez |
| 🟠 **Adresse locale seulement** | le QR contient une adresse du type `10.x`, `192.168.x` : seuls les appareils sur le même partage de connexion arriveront à l'ouvrir | relancez avec le tunnel, ou faites scanner le Wi-Fi de la salle |
| 🔴 **Tunnel coupé (1033)** | Cloudflare répond, mais `cloudflared` n'est pas raccroché | `Ctrl+C` puis `bash tools/demarrer-telephone.sh --protocole http2 --code …` |
| 🟠 **Application muette (502)** | le tunnel est bon, mais l'application ne répond pas sur le téléphone | depuis la 3.0.10 le serveur local est redémarré automatiquement ; sinon voir `data/journaux/sl-serveur.log` |
| 🟠 **Adresse publique injoignable pour l'instant** | DNS/réseau instable côté téléphone | réessayez dans une minute, sinon `--tunnel ssh` (§ 4 bis) |

Le bouton **⟳ Vérifier l'adresse** du même panneau relance le test à la demande.

### L'adresse change sans rien redémarrer (3.0.10)

Quand un tunnel est relancé, son adresse change. Jusqu'ici le script arrêtait puis
redémarrait le serveur pour lui donner la nouvelle adresse : sur un téléphone lent, le
port n'était pas encore libéré, le serveur ne repartait pas et Cloudflare affichait
**erreur 502** — un tunnel parfaitement connecté… vers rien du tout.

Désormais le script **écrit l'adresse dans un fichier**
(`data/journaux/sl-adresse-publique.txt`) et le serveur la **relit à chaud**. Conséquences :

- aucun redémarrage, donc **jamais de 502** à ce moment-là, et les spectateurs déjà
  connectés ne sont pas coupés ;
- les QR codes se mettent à jour tout seuls (l'émetteur revérifie toutes les 20 s) ;
- le serveur est **surveillé** : s'il meurt en pleine finale, il est relancé dans les
  10 secondes, **avec la même adresse** — rien à rescanner pour le public.
Contrôle en 10 secondes, sans appareil supplémentaire : ouvrez l'adresse publique
**dans Chrome sur votre propre téléphone** — si elle s'affiche, elle s'affichera partout.

### Si l'application installée s'affiche sans mise en forme

Texte brut en Times sur fond blanc = le service worker n'a pas pu charger le style
(ancienne version, ou tunnel coupé au premier lancement). Corrigé en 3.0.8 : hors ligne,
l'application affiche désormais une page **« Serveur injoignable »** complète, avec un
bouton **Réessayer**, au lieu d'une demi-page.

Pour débloquer une installation déjà abîmée :

1. fermez l'application installée ;
2. ouvrez l'adresse dans **Chrome** (onglet normal), laissez charger, rechargez ;
3. si l'affichage reste brut : appui long sur l'icône → **Désinstaller l'application**,
   puis rouvrez l'adresse dans Chrome et réinstallez.

---

## 6. Limites, franchement

| Point | Réalité | Parade |
| --- | --- | --- |
| Le téléphone doit rester allumé | Android endort les applis | batterie + câble, Termux:API (`termux-wake-lock` fait par le script), réglages du § 2 |
| Adresse du tunnel qui change | `trycloudflare` en génère une nouvelle à chaque lancement | ouvrez le tunnel **une fois**, juste avant la finale, et ne touchez plus ; ou utilisez un tunnel nommé Cloudflare / votre domaine (`--sh https://…`) |
| Internet nécessaire pour le public distant | le tunnel traverse le Wi-Fi ou la 4G | si Internet tombe, le **local continue** : les spectateurs de la salle utilisent l'adresse `192.168…` |
| Le Wi-Fi de la salle change d'IP | sans importance pour le tunnel | l'adresse publique reste identique |
| Charge | quelques dizaines de spectateurs, sans problème (l'appli n'envoie qu'un petit JSON par coup) | au-delà de ~200 connexions simultanées, préférez un hébergement (voir `DEPLOIEMENT-EN-LIGNE.md`) |
| Sécurité | adresse publique = tout le monde peut regarder | `--code` : sans le code, aucune écriture dans la partie (vérifié : `401`) |

**Recommandation :** si un ordinateur est de toute façon présent pour le projecteur,
utilisez-le comme serveur (`DEPLOIEMENT-EN-LIGNE.md`, option tunnel : 2 minutes) — le
téléphone reste alors uniquement l'émetteur, ce qui est plus confortable (batterie,
chaleur, veille). Le téléphone-serveur est la bonne solution quand **vous voulez voyager
léger** : un téléphone, un câble, un projecteur.

---

## 7. Vérifications faites sur ce montage

Sur un serveur identique (mêmes commandes, tunnel Cloudflare réel) :

| Contrôle | Résultat |
| --- | --- |
| Adresse publique obtenue | `https://globe-shops-geological-let.trycloudflare.com` |
| `/api/health` depuis Internet | `200`, `{"ok":true,…}` |
| `/spectateur` en HTTPS | `200`, page complète (36 Ko) |
| Adresse retenue pour les QR | oui (`publicUrl` apprise automatiquement) |
| Écriture **sans** code émetteur | `401` — refusée |
| Arrêt par `Ctrl+C` | serveur et tunnel arrêtés, port libéré |

---

## 8 bis. Démarrer à la main (si un jour le script ne convient pas)

```bash
cd ~/scrabble-live

# terminal 1 — l'application
PORT=3000 EMITTER_TOKEN=finale2026 node server.js

# terminal 2 (bouton « + » de Termux : NEW SESSION)
cloudflared tunnel --url http://127.0.0.1:3000
```

Le terminal 1 affiche les adresses locales, le terminal 2 l'adresse publique. Sur le
téléphone, ouvrez **`http://127.0.0.1:3000/emetteur`** : `127.0.0.1` compte comme une
origine sécurisée, donc Chrome propose l'installation et garde l'écran allumé même sans
HTTPS.

---

## 8. Dépannage

| Symptôme | Cause | Solution |
| --- | --- | --- |
| `node: command not found` | paquets absents | `pkg install nodejs-lts` |
| `cloudflared : command not found` | paquet non installé | `pkg install cloudflared`, sinon binaire arm64 depuis GitHub + `chmod +x` |
| « Le tunnel n'a pas répondu » | Internet indisponible | vérifiez la connexion ; le serveur reste utilisable en local |
| Le serveur s'arrête quand l'écran s'éteint | veille Android | § 2 (batterie sans restriction) + garder Termux ouvert |
| `EADDRINUSE` | un ancien serveur tourne | `pkill -f "node server.js"` puis relancer |
| `/tmp/sl-serveur.log: Permission denied`, ligne 76 du script | vous lancez une **ancienne copie** du script (elle écrivait dans `/tmp`, absent d'Android) : une vieille archive a été décompressée par-dessus la nouvelle | supprimez le dossier et réinstallez (§ 3) : `cd ~ && rm -rf scrabble-live && unzip -o ~/storage/downloads/scrabble-live-3.0.6.zip` ; depuis la 3.0.6 le script détecte seul ce mélange de versions et propose la commande |
| « Mélange de versions : script 3.0.6 / serveur 3.0.5 » | deux archives dans `Download` | même correction que ci-dessus |
| Le script s'arrête aussitôt avec « Archive incomplète » | décompression interrompue (stockage plein, Ctrl+C) | refaire `rm -rf scrabble-live` puis `unzip -o` |
| **Cloudflare « 502 Bad Gateway »** sur l'adresse publique | tunnel connecté, application muette sur le téléphone (serveur arrêté, port pris, redémarrage raté) | 3.0.10 : plus de redémarrage du serveur lors d'un changement d'adresse, et serveur relancé automatiquement s'il meurt. Vérifier `data/journaux/sl-serveur.log` |
| **Cloudflare « Error 1033 »** ou page blanche sur `…trycloudflare.com` depuis un autre appareil | le tunnel n'est pas raccroché à Cloudflare : Android a tué `cloudflared`, ou l'opérateur filtre les ports du tunnel | depuis la 3.0.9 le script essaie 4 transports et vérifie l'adresse (§ 4 ter). Sinon `--diagnostic`, puis hébergement permanent si l'opérateur bloque (voir `DEPLOIEMENT-EN-LIGNE.md`) |
| L'application installée s'affiche en texte brut, sans styles | service worker d'une ancienne version, ou style pas encore en cache (tunnel coupé au premier lancement) | 3.0.8 affiche une page « Serveur injoignable » propre ; sinon désinstallez l'app et réinstallez depuis Chrome (§ 5 bis) |
| Le QR « ne marche pas » | il contient une adresse morte (tunnel coupé) ou une adresse locale | regardez le bandeau sous le QR (§ 5 bis) : il dit exactement lequel des deux cas |
| L'adresse publique change | nouveau tunnel | normal ; relancez avant la finale, ou `--sh https://…` |
| Le QR montre une IP locale | `PUBLIC_URL` absente et personne n'est encore venu par le tunnel | ouvrez une fois l'adresse publique depuis un navigateur, ou lancez avec `--sh https://…` |
