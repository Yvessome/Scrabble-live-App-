#!/data/data/com.termux/files/usr/bin/bash
# ============================================================
#  démarrer-telephone.sh — le téléphone héberge ET publie l'application
#
#  À lancer dans Termux, sur le téléphone :
#      bash tools/demarrer-telephone.sh
#
#  Ce script :
#    1. garde le téléphone éveillé (termux-wake-lock) ;
#    2. démarre le serveur Scrabble Live sur le port 3000 ;
#    3. ouvre un tunnel Cloudflare et affiche une adresse https:// publique
#       que les spectateurs peuvent ouvrir de n'importe où (QR dans l'appli) ;
#    4. arrête proprement les deux au Ctrl+C.
#
#  Options :
#      --sans-tunnel        seulement le réseau local (Wi-Fi de la salle)
#      --port N             autre port (défaut 3000)
#      --code MONCODE       protège l'émission (code émetteur)
#      --tunnel ssh         tunnel SSH (localhost.run) : flux temps réel non retenu
#      --sh https://…       adresse publique fixe (hébergeur, tunnel nommé)
#      --protocole http2    force le tunnel Cloudflare en TCP (réseaux mobiles)
#      --diagnostic         rapport de diagnostic (à copier au support)
#      --version            affiche la version du script et des fichiers
#
#  Exemple :  bash tools/demarrer-telephone.sh --code finale2026
# ============================================================
set -u

SCRIPT_VERSION="3.0.12"

PORT=3000
TOKEN="${EMITTER_TOKEN:-}"
PUBLIC_URL="${PUBLIC_URL:-}"
MODE="tunnel"
PROTO=""
SHOW_VERSION=0
DIAGNOSTIC=0
TUNNEL_KIND="${TUNNEL:-cloudflared}"
CLOUDFLARED="${CLOUDFLARED:-cloudflared}"

while [ $# -gt 0 ]; do
  case "$1" in
    --sans-tunnel) MODE="local" ;;
    --port) PORT="$2"; shift ;;
    --protocole) PROTO="$2"; shift ;;
    --code) TOKEN="$2"; shift ;;
    --sh|--public-url) PUBLIC_URL="$2"; MODE="public"; shift ;;
    --tunnel) TUNNEL_KIND="$2"; shift ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    --version) SHOW_VERSION=1 ;;
    --diagnostic|--diag) DIAGNOSTIC=1 ;;
    *) echo "Option inconnue : $1"; exit 1 ;;
  esac
  shift
done

DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR" || { echo "Dossier de l'application introuvable."; exit 1; }

# ------------------------------------------------------------
#  Contrôle de l'archive. Un fichier manquant, ou deux numéros de
#  version différents, veut presque toujours dire qu'une ANCIENNE
#  archive a été décompressée par-dessus la nouvelle (les fichiers
#  anciens écrasent les récents) : c'est la cause de l'erreur
#  « /tmp/sl-serveur.log: Permission denied » (Android n'a pas /tmp).
# ------------------------------------------------------------
SERVER_VERSION="$(grep -m1 -oE 'APP_VERSION *= *"[0-9]+\.[0-9]+\.[0-9]+"' server.js 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' || true)"

if [ "${SHOW_VERSION:-0}" = "1" ]; then
  echo "script demarrer-telephone.sh : $SCRIPT_VERSION"
  echo "serveur server.js            : ${SERVER_VERSION:-inconnu}"
  echo "archive attendue             : scrabble-live-$SCRIPT_VERSION.zip"
  exit 0
fi

MANQUANTS=""
for f in server.js public/index.html public/js/net.js public/js/ui-emetteur.js public/js/ui-spectateur.js public/sw.js; do
  [ -f "$f" ] || MANQUANTS="$MANQUANTS $f"
done
if [ -n "$MANQUANTS" ]; then
  echo "Archive incomplète — fichiers manquants :$MANQUANTS"
  echo "Réinstallez l'archive complète, puis relancez :"
  echo "  cd ~ && rm -rf scrabble-live && unzip -o ~/storage/downloads/scrabble-live-$SCRIPT_VERSION.zip"
  exit 1
fi

if [ -n "$SERVER_VERSION" ] && [ "$SERVER_VERSION" != "$SCRIPT_VERSION" ]; then
  echo "⚠  Mélange de versions : script $SCRIPT_VERSION / serveur $SERVER_VERSION"
  echo "   Une ancienne archive a été décompressée par-dessus la nouvelle."
  echo "   Correction :  cd ~ && rm -rf scrabble-live \\"
  echo "                 unzip -o ~/storage/downloads/scrabble-live-$SCRIPT_VERSION.zip"
  echo "   (on continue quand même : Ctrl+C pour arrêter)"
  echo
fi

# ------------------------------------------------------------
#  Journaux et fichier d'adresse : dans data/journaux/, à côté de
#  l'application. Surtout PAS dans /tmp, qui est en lecture seule sur
#  Android (d'où « Permission denied »).
# ------------------------------------------------------------
LOGD="$DIR/data/journaux"
mkdir -p "$LOGD" 2>/dev/null || true
if [ ! -w "$LOGD" ]; then
  LOGD="${TMPDIR:-${PREFIX:-}/tmp}"
  mkdir -p "$LOGD" 2>/dev/null || true
fi
LOG_SRV="$LOGD/sl-serveur.log"
LOG_CF="$LOGD/sl-tunnel.log"
URL_FILE="$LOGD/sl-adresse-publique.txt"
if [ ! -w "$LOGD" ]; then
  LOG_SRV="/dev/null"; LOG_CF="/dev/null"; URL_FILE="$DIR/sl-adresse-publique.txt"
fi
echo "• journaux : $LOG_SRV"

# Le dossier de données doit être inscriptible (partage de stockage, etc.)
mkdir -p "$DIR/data" 2>/dev/null
if [ ! -w "$DIR/data" ]; then
  echo "Le dossier $DIR/data n'est pas inscriptible."
  echo "Déplacez l'application dans le dossier personnel de Termux (cd ~) puis relancez."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js est absent. Dans Termux :  pkg install nodejs-lts"
  exit 1
fi

# ------------------------------------------------------------
#  --diagnostic : rapport court et copiable, pour comprendre
#  pourquoi un tunnel ne tient pas sur un réseau donné.
# ------------------------------------------------------------
if [ "${DIAGNOSTIC:-0}" = "1" ]; then
  echo "═══ DIAGNOSTIC SCRABBLE LIVE ═══"
  echo "date           : $(date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null)"
  echo "appareil       : $(uname -m 2>/dev/null) $(getprop ro.product.model 2>/dev/null)"
  echo "android        : $(getprop ro.build.version.release 2>/dev/null)"
  echo "script         : $SCRIPT_VERSION"
  echo "serveur        : ${SERVER_VERSION:-inconnu}"
  echo "node           : $(node -v 2>/dev/null)"
  echo "cloudflared    : $("$CLOUDFLARED" --version 2>/dev/null | head -1 || echo absent)"
  echo "ssh            : $(command -v ssh 2>/dev/null || echo absent)"
  echo "PREFIX/TMPDIR  : ${PREFIX:-vide} / ${TMPDIR:-vide}"
  echo
  echo "--- accès sortant ---"
  node -e '
    const net = require("net");
    const tcp = (host, port) => new Promise(res => {
      const t = Date.now();
      const s = net.connect({ host, port });
      const fini = ok => { s.destroy(); res({ ok, ms: Date.now() - t }); };
      s.setTimeout(7000, () => fini(false));
      s.on("connect", () => fini(true));
      s.on("error", () => fini(false));
    });
    const web = async (url) => {
      const t = Date.now();
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
        return { ok: r.status < 500, ms: Date.now() - t, code: r.status };
      } catch (e) { return { ok: false, ms: Date.now() - t, code: "injoignable" }; }
    };
    (async () => {
      const a = await web("https://api.trycloudflare.com");
      console.log("  " + (a.ok ? "OK  " : "KO  ") + "création du tunnel (api.trycloudflare.com)  " + a.code + "  " + a.ms + " ms");
      for (const h of ["region1.v2.argotunnel.com", "region2.v2.argotunnel.com"]) {
        const r = await tcp(h, 7844);
        console.log("  " + (r.ok ? "OK  " : "KO  ") + "TCP 7844 vers " + h + "  " + r.ms + " ms");
      }
      const l = await web("https://localhost.run");
      console.log("  " + (l.ok ? "OK  " : "KO  ") + "tunnel SSH de secours (localhost.run)  " + l.code + "  " + l.ms + " ms");
      console.log("  (l UDP 7844 n est pas testable simplement : ce sont les lignes");
      console.log("   « UDP Connectivity » ci-dessous, écrites par cloudflared, qui font foi.)");
    })();'
  echo
  echo "--- dernier tunnel (contrôles de connectivité de cloudflared) ---"
  grep -iE "precheck|UDP Connectivity|TCP Connectivity|Registered tunnel|failed to connect|ERR" "$LOG_CF" 2>/dev/null | tail -8 | sed 's/^/  /' || echo "  (aucun journal)"
  echo
  echo "--- journal du tunnel (25 dernières lignes) ---"
  tail -25 "$LOG_CF" 2>/dev/null | sed 's/^/  /' || echo "  (aucun journal : $LOG_CF)"
  echo
  echo "--- adresse publique mémorisée ---"
  if [ -f "$URL_FILE" ]; then
    ADR="$(cat "$URL_FILE" 2>/dev/null)"
    echo "  $ADR"
    echo "  test depuis ce téléphone : $(etat_publique "$ADR" 2>/dev/null || echo inconnu)"
  else
    echo "  (aucune : le script n'a encore jamais obtenu d'adresse)"
  fi
  echo
  echo "⚠ Rappel : pour un spectateur, seul un accès par https://…trycloudflare.com ou"
  echo "  https://…app.lhr.life fonctionne en 4G/5G (l'adresse 10.x/192.168.x est locale)."
  exit 0
fi

# Garder le téléphone éveillé (Termux:API). Sans effet ailleurs.
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock && echo "• téléphone maintenu éveillé (termux-wake-lock)"
else
  echo "• astuce : installez Termux:API puis « pkg install termux-api » pour éviter la mise en veille"
fi

cleanup() {
  echo
  echo "Arrêt…"
  [ -n "${CF_PID:-}" ] && kill "$CF_PID" 2>/dev/null
  [ -n "${SRV_PID:-}" ] && kill "$SRV_PID" 2>/dev/null
  command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock
  exit 0
}
trap cleanup INT TERM

# ------------------------------------------------------------
#  Tunnel : démarrage, puis vérification honnête « le monde
#  peut-il vraiment joindre cette adresse ? ». Sur un réseau
#  mobile, cloudflared en UDP (QUIC) échoue souvent : Cloudflare
#  répond alors 1033/530. On bascule alors en TCP (http2).
# ------------------------------------------------------------
etat_publique() {   # affiche : ok | tunnel (Cloudflare 1033/530) | reseau
  res="$(etat_publique_node "$1")"
  if [ -z "$res" ] || [ "$res" = "echec" ]; then
    res=""
  fi
  if [ -z "$res" ] && command -v curl >/dev/null 2>&1; then
    code="$(curl -s -o /dev/null -m 8 -w '%{http_code}' "$1/api/health" 2>/dev/null)"
    case "$code" in
      000|"") res="reseau" ;;
      502|504) res="origine" ;;
      2*)     res="ok" ;;
      5*)     res="tunnel" ;;
      *)      res="reseau" ;;
    esac
  fi
  [ -z "$res" ] && res="reseau"
  printf '%s' "$res"
}

etat_publique_node() {
  U_CHECK="$1" node -e '
    const u = String(process.env.U_CHECK || "").replace(/\/+$/, "") + "/api/health";
    (async () => {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
        const t = await r.text();
        if (r.ok && t.indexOf("\"ok\":true") >= 0) return console.log("ok");
        if (r.status === 502 || r.status === 504) return console.log("origine");
        if (r.status >= 500 || /Cloudflare Tunnel error|\b1033\b/.test(t)) return console.log("tunnel");
        return console.log("reseau");
      } catch (e) {
        return console.log("echec");
      }
    })();' 2>/dev/null
}

# Notre propre vérification peut être en panne (DNS Termux, HTTPS bloqué) alors
# que le navigateur du téléphone, lui, atteint très bien l'adresse. On mesure donc
# d'abord NOS outils sur une adresse témoin, avant de conclure quoi que ce soit.
CONTROLE_URL="${CONTROLE_URL:-https://api.trycloudflare.com}"
outils_ok() {
  U_CHECK="$CONTROLE_URL" node -e '
    (async () => {
      try {
        const r = await fetch(process.env.U_CHECK, { signal: AbortSignal.timeout(8000) });
        await r.text();
        process.exit(r.status < 500 ? 0 : 1);
      } catch (e) { process.exit(1); }
    })();' 2>/dev/null && return 0
  # second essai avec curl, s'il est installé (autre pile réseau, autre résolveur)
  if command -v curl >/dev/null 2>&1; then
    code="$(curl -s -o /dev/null -m 8 -w '%{http_code}' "$CONTROLE_URL" 2>/dev/null)"
    [ -n "$code" ] && [ "$code" != "000" ] && return 0
  fi
  return 1
}

locale_ok() {   # le serveur répond-il en local sur ce téléphone ?
  PORT="$PORT" node -e '
    (async () => {
      try {
        const r = await fetch("http://127.0.0.1:" + process.env.PORT + "/api/health",
                              { signal: AbortSignal.timeout(4000) });
        const t = await r.text();
        process.exit(r.ok && t.indexOf("\"ok\":true") >= 0 ? 0 : 1);
      } catch (e) { process.exit(1); }
    })();' 2>/dev/null
}

attendre_local() {   # jusqu'à 12 s
  n=0
  while [ "$n" -lt 12 ]; do
    locale_ok && return 0
    n=$((n+1)); sleep 1
  done
  return 1
}

# Publier l'adresse SANS redémarrer le serveur : le serveur relit ce fichier
# à chaud (/api/config, /api/etat-adresse). Évite les erreurs 502 du tunnel
# et ne coupe pas les spectateurs déjà connectés.
publier_adresse() {
  mkdir -p "$DIR/data/journaux" 2>/dev/null
  printf '%s\n' "$1" > "$DIR/data/journaux/sl-adresse-publique.txt" 2>/dev/null
  printf '%s\n' "$1" > "$DIR/data/sl-adresse-publique.txt" 2>/dev/null
}

demarrer_serveur() {   # (re)démarre le serveur local, en attendant que le port se libère
  # tuer proprement, puis attendre la libération du port (sinon EADDRINUSE
  # silencieux : le tunnel est bon, mais l'origine est morte → erreur 502)
  [ -n "${SRV_PID:-}" ] && kill "$SRV_PID" 2>/dev/null
  n=0
  while [ "$n" -lt 10 ]; do
    locale_ok || break
    n=$((n+1)); sleep 0.5
  done
  [ -n "${SRV_PID:-}" ] && kill -9 "$SRV_PID" 2>/dev/null
  sleep 0.3
  env $ENV_ARGS node server.js >> "$LOG_SRV" 2>&1 &
  SRV_PID=$!
  attendre_local
}

attendre_publique() {  # patience utile : le résultat reste dans $ETAT
  # « tunnel » (Cloudflare 1033/530) est une réponse franche : inutile
  # d'attendre 35 s. « reseau » peut être un DNS lent : on patiente.
  ETAT=""
  n=0; tunnel_vu=0
  while [ "$n" -lt 8 ]; do
    ETAT="$(etat_publique "$1")"
    [ "$ETAT" = "ok" ] && return 0
    if [ "$ETAT" = "tunnel" ]; then
      tunnel_vu=$((tunnel_vu+1))
      [ "$tunnel_vu" -ge 2 ] && return 1
    fi
    n=$((n+1)); [ "$n" -lt 8 ] && sleep 4
  done
  return 1
}

cf_stop() {
  [ -n "${CF_PID:-}" ] && kill "$CF_PID" 2>/dev/null
  CF_PID=""
  sleep 1
}

cf_start() {   # $1 = protocole (quic | http2)  $2 = IP d'accès au réseau (auto | 4 | 6)
  CF_PROTO="$1"
  CF_IPVER="${2:-auto}"
  OPT_IP=""
  [ "$CF_IPVER" != "auto" ] && OPT_IP="--edge-ip-version $CF_IPVER"
  : > "$LOG_CF"
  # shellcheck disable=SC2086
  "$CLOUDFLARED" tunnel --url "http://127.0.0.1:$PORT" --no-autoupdate \
      --protocol "$CF_PROTO" $OPT_IP >> "$LOG_CF" 2>&1 &
  CF_PID=$!
  URL=""; i=0
  while [ "$i" -lt 45 ]; do
    URL="$(grep -oE 'https://[a-z0-9][a-z0-9-]*\.trycloudflare\.com' "$LOG_CF" | head -1)"
    [ -n "$URL" ] && return 0
    kill -0 "$CF_PID" 2>/dev/null || return 1
    sleep 1; i=$((i+1))
  done
  return 1
}

ssh_start() {   # tunnel SSH localhost.run (aucun compte)
  : > "$LOG_CF"
  ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ServerAliveInterval=20 \
      -o ExitOnForwardFailure=yes \
      -R 80:localhost:"$PORT" nokey@localhost.run >> "$LOG_CF" 2>&1 &
  CF_PID=$!
  CF_PROTO="ssh"
  URL=""; i=0
  while [ "$i" -lt 45 ]; do
    URL="$(grep -oE 'https://[a-z0-9]+\.app\.lhr\.life' "$LOG_CF" | head -1)"
    [ -n "$URL" ] && return 0
    kill -0 "$CF_PID" 2>/dev/null || return 1
    sleep 1; i=$((i+1))
  done
  return 1
}

# Un essai = ouvrir un transport, attendre l'adresse, la vérifier depuis Internet.
# $1 = libellé, $2 = type (cloudflared|ssh), $3 = protocole, $4 = version IP
tenter_transport() {
  libelle="$1"; type="$2"; proto="$3"; ipver="$4"
  echo "• essai $N_ESSAI/$N_ESSAIS — $libelle"
  cf_stop
  if [ "$type" = "ssh" ]; then
    ssh_start
  else
    cf_start "$proto" "$ipver"
  fi
  if [ -z "${URL:-}" ]; then
    echo "    ✗ pas d'adresse obtenue"
    grep -iE "err|fail|denied|refused" "$LOG_CF" 2>/dev/null | tail -2 | sed 's/^/      /'
    return 1
  fi
  echo "    adresse : $URL"
  if attendre_publique "$URL"; then
    echo "    ✓ vérifiée : joignable depuis Internet"
    return 0
  fi
  case "$ETAT" in
    tunnel) echo "    ✗ Cloudflare répond mais le tunnel n'est pas raccroché (1033)" ;;
    origine)
      echo "    ✗ tunnel bon, mais l'application ne répond pas sur le téléphone (502)"
      echo "      → redémarrage propre du serveur local, puis nouvel essai…"
      demarrer_serveur
      if attendre_publique "$URL"; then
        echo "    ✓ vérifiée après redémarrage du serveur"
        return 0
      fi ;;
    *)      echo "    ✗ adresse injoignable (DNS ou réseau)" ;;
  esac
  return 1
}

basculer_tunnel() {   # trouve UN transport réellement joignable, dans l'ordre
  VERIFIE=0

  # Peut-on seulement vérifier quelque chose depuis ce téléphone ?
  if outils_ok; then
    OUTILS_OK=1
  else
    OUTILS_OK=0
    echo "• ⚠ ce téléphone n'arrive pas à faire de requête HTTPS depuis Termux"
    echo "  (DNS ou réseau). La vérification sera donc indicative."
    command -v curl >/dev/null 2>&1 || echo "  → pkg install curl   (permet une seconde tentative de vérification)"
  fi
  command -v ssh >/dev/null 2>&1 || echo "• astuce : pkg install openssh  → débloque un 4e transport (tunnel SSH)"

  # Ordre des tentatives : on garde le plus rapide d'abord, sauf demande explicite.
  if [ "${TUNNEL_SSH_DEMANDE:-0}" = "1" ]; then
    ORDRE="ssh quic http2 http2v4"          # --tunnel ssh : SSH d'abord
  elif [ -n "$PROTO" ]; then
    ORDRE="proto ssh"                        # --protocole http2 : ce protocole d'abord
  else
    ORDRE="quic http2 http2v4 ssh"
  fi

  N_ESSAIS=0
  for t in $ORDRE; do
    case "$t" in
      ssh) command -v ssh >/dev/null 2>&1 || continue ;;
    esac
    N_ESSAIS=$((N_ESSAIS+1))
  done
  N_ESSAI=0

  for t in $ORDRE; do
    case "$t" in
      ssh) command -v ssh >/dev/null 2>&1 || continue ;;
    esac
    N_ESSAI=$((N_ESSAI+1))
    case "$t" in
      quic)
        tenter_transport "Cloudflare en UDP (QUIC) — le plus rapide" cloudflared quic auto ;;
      http2)
        tenter_transport "Cloudflare en TCP (http2) — passe les réseaux qui bloquent l'UDP" cloudflared http2 auto ;;
      http2v4)
        tenter_transport "Cloudflare en TCP + IPv4 forcé" cloudflared http2 4 ;;
      ssh)
        tenter_transport "tunnel SSH (localhost.run) — autre opérateur, autre chemin" ssh "" "" ;;
      proto)
        tenter_transport "Cloudflare ($PROTO, demandé)" cloudflared "$PROTO" auto ;;
    esac
    if [ $? -eq 0 ]; then VERIFIE=1; break; fi
  done

  if [ "$VERIFIE" = "1" ]; then
    return 0
  fi
  echo
  echo "  ⚠ AUCUN TRANSPORT N'A PU ÊTRE VÉRIFIÉ DEPUIS INTERNET."
  echo "    L'application reste parfaitement utilisable en local sur ce téléphone"
  echo "    (adresse http://localhost:$PORT/emetteur), et sur le Wi-Fi de la salle."
  echo "    Pour un diagnostic en une commande :"
  echo "      bash tools/demarrer-telephone.sh --diagnostic"
  return 2
}

echo
echo "♟  SCRABBLE LIVE — serveur sur le téléphone"
echo "─────────────────────────────────────────────"
ENV_ARGS="PORT=$PORT DATA_DIR=$DIR/data"
[ -n "$TOKEN" ] && ENV_ARGS="$ENV_ARGS EMITTER_TOKEN=$TOKEN"
[ -n "$PUBLIC_URL" ] && ENV_ARGS="$ENV_ARGS PUBLIC_URL=$PUBLIC_URL"

env $ENV_ARGS node server.js > "$LOG_SRV" 2>&1 &
SRV_PID=$!
ok=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  if PORT="$PORT" node -e 'fetch("http://127.0.0.1:"+process.env.PORT+"/api/health").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))' 2>/dev/null; then ok=1; break; fi
  kill -0 "$SRV_PID" 2>/dev/null || break
done
if [ "$ok" != "1" ]; then
  echo "Le serveur n'a pas répondu sur le port $PORT."
  [ -f "$LOG_SRV" ] && tail -20 "$LOG_SRV"
  echo "  (essayez un autre port :  bash tools/demarrer-telephone.sh --port 8080)"
  kill "$SRV_PID" 2>/dev/null
  exit 1
fi

IP="$(node -e 'const os=require("os");const n=os.networkInterfaces();const out=[];for(const k of Object.keys(n))for(const i of n[k])if(i.family==="IPv4"&&!i.internal)out.push(i.address);console.log(out.sort((a,b)=>(/^169\\.254\\./.test(a)?1:0)-(/^169\\.254\\./.test(b)?1:0))[0]||"")' 2>/dev/null)"
[ -n "$IP" ] && echo "• réseau local :  http://$IP:$PORT/emetteur"

if [ "$MODE" = "local" ]; then
  echo "• mode local seulement (pas d'adresse publique)."
  echo "  Spectateurs : http://$IP:$PORT/spectateur"
  echo
  wait "$SRV_PID"
  exit 0
fi

if [ "$MODE" = "tunnel" ] && ! command -v "$CLOUDFLARED" >/dev/null 2>&1; then
  echo "• cloudflared absent — installation conseillée :"
  echo "    pkg install cloudflared"
  echo "  (ou téléchargez le binaire arm64 depuis GitHub, puis chmod +x)"
  echo "  En attendant, le serveur tourne en local : http://$IP:$PORT/emetteur"
  wait "$SRV_PID"
  exit 0
fi

if [ "$MODE" = "tunnel" ]; then
  CF_LOG="$LOG_CF"
  if [ "$TUNNEL_KIND" = "ssh" ]; then
    PROTO=""; TUNNEL_SSH_DEMANDE=1
  fi
  basculer_tunnel
  cas=$?
  echo
  if [ "$cas" = "0" ]; then
    TUNNEL_DOUTEUX=0
  else
    TUNNEL_DOUTEUX=1
  fi
  if [ -n "${URL:-}" ]; then
    PUBLIC_URL="$URL"
    publier_adresse "$URL"
    echo "  Adresse annoncée : $URL"
    echo "  (conservée dans $URL_FILE — le serveur la lit à chaud, aucun redémarrage)"
    attendre_local || echo "  ⚠ le serveur local ne répond pas : voir $LOG_SRV"
  else
    echo "  Le serveur continue, accessible uniquement sur ce téléphone et le réseau local."
  fi
fi

echo
if [ "${MODE}" = "tunnel" ] && [ "${TUNNEL_DOUTEUX:-0}" = "1" ] && [ "${OUTILS_OK:-0}" = "0" ] && [ -n "${PUBLIC_URL:-}" ]; then
  # On n'a pas pu vérifier, mais nos propres outils étaient en panne : l'adresse
  # n'est peut-être pas fautive. On la donne à tester, sans la cautionner.
  echo "════════════════════════════════════════════════════════════"
  echo "  ⚠  ADRESSE NON VÉRIFIÉE (vérification impossible depuis Termux)"
  echo "════════════════════════════════════════════════════════════"
  echo "  Il faut la tester à la main, dans Chrome sur ce téléphone :"
  echo "    ${PUBLIC_URL}/spectateur"
  echo "  • si la page s'affiche → elle est bonne, diffusez le QR de l'émetteur ;"
  echo "  • si Cloudflare renvoie une erreur → ne diffusez pas, voir ci-dessous."
  echo "  Adresse locale (toujours valable) : http://localhost:$PORT/emetteur"
  echo
  echo "  Diagnostic en une commande :  bash tools/demarrer-telephone.sh --diagnostic"
elif [ "${MODE}" = "tunnel" ] && [ "${TUNNEL_DOUTEUX:-0}" = "1" ]; then
  echo "════════════════════════════════════════════════════════════"
  echo "  ⛔  PAS D'ADRESSE PUBLIQUE VALIDÉE — NE DIFFUSEZ PAS DE QR."
  echo "════════════════════════════════════════════════════════════"
  echo "  Les spectateurs ne pourraient pas rejoindre la partie."
  echo "  L'application fonctionne sur ce téléphone :"
  echo "    http://localhost:$PORT/emetteur"
  [ -n "$IP" ] && echo "  et sur le réseau local :  http://$IP:$PORT/spectateur"
  echo
  echo "  Pour comprendre en une commande :"
  echo "    bash tools/demarrer-telephone.sh --diagnostic"
else
  echo "════════════════════════════════════════════════════════════"
  echo "  ADRESSE PUBLIQUE À DIFFUSER :"
  echo "    ${PUBLIC_URL:-?}/spectateur"
  echo
  echo "  Émetteur (ce téléphone) :"
  echo "    ${PUBLIC_URL:-?}/emetteur"
  echo "  Écran de salle / projecteur :"
  echo "    ${PUBLIC_URL:-?}/salle"
  echo "════════════════════════════════════════════════════════════"
fi
echo "  Adresse conservée dans : $URL_FILE"
echo "  Laissez Termux ouvert. Ctrl+C pour tout arrêter."
echo "  (si la salle semble 4 à 5 s en retard, c'est un tunnel qui retient le flux :"
echo "   l'application se rafraîchit alors toutes les 4 s)"
echo

# ------------------------------------------------------------
#  Surveillance : si le tunnel meurt (Android, coupure réseau),
#  on le relance jusqu'à 3 fois et on crie la nouvelle adresse.
# ------------------------------------------------------------
RELANCES=0
while :; do
  sleep 10

  # 1) Le serveur local répond-il encore ? (une appli morte = erreur 502 chez
  #    les spectateurs, alors que le tunnel, lui, reste connecté.)
  if ! kill -0 "$SRV_PID" 2>/dev/null || ! locale_ok; then
    echo
    echo "⚠  LE SERVEUR LOCAL NE RÉPOND PLUS ($(date +%H:%M)) — redémarrage…"
    if demarrer_serveur; then
      echo "  ✓ serveur relancé — même adresse, les spectateurs n'ont rien à faire."
    else
      echo "  ✗ échec du redémarrage — journal : $LOG_SRV"
      tail -8 "$LOG_SRV" 2>/dev/null | sed 's/^/    /'
    fi
  fi

  [ "$MODE" = "tunnel" ] || continue
  [ -n "${CF_PID:-}" ] || continue
  kill -0 "$CF_PID" 2>/dev/null && continue

  # 2) Le tunnel est-il tombé ?
  if [ "$RELANCES" -ge 3 ]; then
    echo "⚠  Le tunnel est tombé définitivement. Relancez le script (Ctrl+C)."
    CF_PID=""
    continue
  fi
  RELANCES=$((RELANCES+1))
  echo
  echo "⚠  TUNNEL TOMBÉ ($(date +%H:%M)) — relance automatique $RELANCES/3…"
  if { [ "${CF_PROTO:-}" = "ssh" ] && ssh_start || cf_start "${CF_PROTO:-http2}" "${CF_IPVER:-auto}"; } && attendre_publique "$URL"; then
    publier_adresse "$URL"
    echo "  ✓ nouvelle adresse : $URL"
    echo "    ⚠ les écrans déjà ouverts doivent recharger avec cette adresse."
  else
    echo "  ✗ échec de relance — journal : $LOG_CF"
  fi
done
