# Mettre Scrabble Live en ligne, gratuitement, sans tunnel

**Ce que vous obtenez à la fin :** une adresse fixe du type
`https://scrabble-live-xxxx.onrender.com`, qui ne change jamais. Plus de Termux, plus de
`cloudflared`, plus de QR code mort : le téléphone n'a plus qu'à ouvrir une page dans
Chrome, et les spectateurs scannent toujours le même QR — d'une finale à l'autre.

**Ce qu'il faut :** un compte **GitHub** (gratuit) et un compte **Render** (gratuit,
sans carte bancaire). Comptez **15 minutes**, une seule fois.

**Ce que ça coûte :** 0 €. Render offre 750 heures de service par mois ; un mois complet
en consomme 744. Aucune carte n'est demandée.

---

## Étape 1 — Mettre les fichiers sur GitHub (7 minutes)

1. Allez sur **https://github.com** → **Sign up** si vous n'avez pas de compte.
   Confirmez votre adresse e-mail (obligatoire pour Render).
2. En haut à droite : **+** → **New repository**.
   - *Repository name* : `scrabble-live`
   - Laissez **Public** (ou Private, les deux marchent)
   - Ne cochez **rien** d'autre (pas de README, pas de .gitignore)
   - **Create repository**
3. Sur la page qui s'affiche, cliquez sur le lien
   **« uploading an existing file »** (au milieu de la page).
4. Sur votre ordinateur, **décompressez** le fichier `scrabble-live-render.zip`.
   Ouvrez le dossier obtenu. Sélectionnez **tout son contenu** :
   `server.js`, `package.json`, `render.yaml`, `README.md`, `GUIDE-RENDER.md`, et les
   dossiers `public`, `tools`, `docs`, `data`.
   **Glissez-déposez le tout** dans la zone de GitHub (le navigateur accepte les dossiers).
5. En bas de page : **Commit changes**.

> ⚠️ **Le point qui fait échouer 9 déploiements sur 10 :** `package.json` et `render.yaml`
> doivent être **à la racine** du dépôt, pas dans un sous-dossier. Après le commit, la
> page du dépôt doit afficher directement `server.js`, `package.json`, `public/`…
> Si vous voyez un dossier `scrabble-live/` et rien d'autre, recommencez l'étape 4 en
> sélectionnant le *contenu* du dossier, pas le dossier lui-même.

---

## Étape 2 — Déployer sur Render (5 minutes)

1. Allez sur **https://render.com** → **Get Started** → **GitHub** → autorisez Render
   à voir vos dépôts (vous pouvez limiter à `scrabble-live`).
   *Aucune carte bancaire n'est demandée.*
2. Dans le tableau de bord : **New +** → **Blueprint**.
   Si vous ne voyez pas « Blueprint » : **New +** → **Web Service**, puis choisissez le
   dépôt `scrabble-live` et passez directement au point 4 ci-dessous.
3. Choisissez le dépôt `scrabble-live` → **Connect**.
   Render lit `render.yaml` et propose un service nommé `scrabble-live`, **plan Free**.
4. Il vous demande la valeur de **`EMITTER_TOKEN`** : c'est le **code émetteur**, celui
   que vous taperez sur votre téléphone pour pouvoir publier les coups.
   Choisissez-le simple à taper le jour J, par exemple `finale2026`.
   *Notez-le quelque part : il ne s'affichera plus en clair.*
5. Cliquez sur **Apply** / **Create Web Service** et attendez : le statut passe de
   *Build* à **Live** en une à deux minutes.
6. En haut de la page du service, Render affiche l'adresse :
   `https://scrabble-live-xxxx.onrender.com`
   **C'est votre adresse définitive.** Notez-la.

*Réglages manuels, si vous passez par « Web Service » :* Region **Frankfurt**,
Runtime **Node**, Build Command `npm install --omit=dev`,
Start Command `node server.js`, Instance Type **Free**, Health Check Path `/api/health`.

---

## Étape 3 — Vérifier (2 minutes)

1. Sur un ordinateur, ouvrez `https://votre-adresse.onrender.com/salle` — l'écran de
   salle doit s'afficher, avec le QR code du public.
   *Au tout premier chargement, comptez une minute : Render réveille le service.*
2. Ouvrez `https://votre-adresse.onrender.com/api/health` — vous devez voir
   `{"ok":true,"app":"scrabble-live",...}`.

---

## Étape 4 — Le téléphone émetteur (2 minutes)

1. Dans **Chrome sur votre téléphone**, ouvrez
   `https://votre-adresse.onrender.com/emetteur`.
2. Saisissez le **code émetteur** (`finale2026`) dans le champ prévu.
3. Menu Chrome → **Installer l'application**. Vous avez désormais une icône comme une
   vraie application Android, plein écran.
4. Bouton **⤴ Rejoindre** : le bandeau doit être **🟢 Adresse vérifiée**. Le QR contient
   l'adresse `onrender.com` — définitive.

**Le jour J, il n'y a plus rien à lancer :** vous ouvrez l'application, vous saisissez le
code, vous jouez. L'ordinateur du projecteur ouvre `/salle`, le public scanne.

---

## Les trois choses à savoir (importantes)

1. **Le service s'endort après 15 minutes sans visiteur.** Il se réveille tout seul à la
   visite suivante, en une minute environ. Pour une finale : ouvrez `/salle` sur
   l'ordinateur **au moins deux minutes avant** le début. Ensuite, la page interroge le
   serveur toutes les 4 secondes : le service reste éveillé pendant toute la séance.
2. **La partie en cours n'est pas enregistrée sur un disque permanent.** Si le serveur
   redémarre, l'émetteur renvoie automatiquement l'état complet à la reconnexion, et le
   public retrouve tout. Mais **gardez l'onglet émetteur ouvert** pendant le match :
   c'est lui qui détient la partie.
3. **Mettez à jour l'application** en remplaçant les fichiers sur GitHub
   (*Add file* → *Upload files*) : Render redéploie automatiquement en une minute.
   L'adresse, elle, ne change pas.

---

## Dépannage

| Symptôme | Cause | Solution |
| --- | --- | --- |
| Le déploiement échoue : « package.json not found » | les fichiers sont dans un sous-dossier du dépôt | refaire l'étape 1 en déposant le *contenu* du dossier à la racine |
| La page met une minute à s'ouvrir | service endormi (15 min sans trafic) | normal ; ouvrez `/salle` deux minutes avant la séance |
| « Code requis » sur l'émetteur | il manque le code émetteur | saisir `EMITTER_TOKEN` (visible dans Render → Environment) |
| Erreur 502 après un redéploiement | le service redémarre | attendre une minute et recharger |
| Le QR contient une adresse `10.x` | l'adresse publique n'a pas été reconnue | ouvrir une fois `https://votre-adresse.onrender.com` dans un navigateur, puis recharger l'émetteur |

---

## Et si je préfère garder le téléphone comme serveur ?

C'est possible (`docs/TELEPHONE-SERVEUR.md`) mais cela dépend d'un tunnel, donc de votre
opérateur : adresse qui change à chaque lancement, coupures, erreurs Cloudflare 1033 ou
502, et Termux à surveiller pendant le match. L'hébergement ci-dessus supprime les trois
maillons fragiles d'un coup. Pour une finale, c'est le choix raisonnable.
