/* ================= Constantes du plateau ================= */
const COLS = "ABCDEFGHIJKLMNO".split("");
const TW = new Set(["1,1","1,8","1,15","8,1","8,15","15,1","15,8","15,15"]);
const DW = new Set(["2,2","3,3","4,4","5,5","11,11","12,12","13,13","14,14","2,14","3,13","4,12","5,11","11,5","12,4","13,3","14,2"]);
const DL = new Set(["1,4","1,12","3,7","3,9","4,1","4,8","4,15","7,3","7,7","7,9","7,13","8,4","8,12","9,3","9,7","9,9","9,13","12,1","12,8","12,15","13,7","13,9","15,4","15,12"]);
const TL = new Set(["2,6","2,10","6,2","6,6","6,10","6,14","10,2","10,6","10,10","10,14","14,6","14,10"]);
/* Valeurs officielles des lettres francophones (102 jetons) */
const LETTER_VALUES = {A:1,E:1,I:1,L:1,N:1,O:1,R:1,S:1,T:1,U:1, D:2,G:2,M:2, B:3,C:3,P:3, F:4,H:4,V:4, J:8,Q:8, K:10,W:10,X:10,Y:10,Z:10, "*":0};
function letterVal(ch){ return LETTER_VALUES[ch||""] || 0; }
/* Distribution officielle francophone : 102 tuiles (100 lettres + 2 jokers), 197 points au total */
const DISTRIBUTION = {A:9,B:2,C:2,D:3,E:15,F:2,G:2,H:2,I:8,J:1,K:1,L:5,M:3,N:6,O:6,P:2,Q:1,R:6,S:6,T:6,U:6,V:2,W:1,X:1,Y:1,Z:1,"*":2};
function isDL(r,c){ return DL.has(r+","+c); }
function isTL(r,c){ return TL.has(r+","+c); }
function wordMultCell(r,c){
  const k = r+","+c;
  if(TW.has(k)) return 3;
  if(DW.has(k) || (r===8 && c===8)) return 2;
  return 1;
}

/* ================= Catalogue des sanctions (nouveau règlement) =================
   Règlement international du Scrabble classique francophone, version applicable
   au 1er septembre 2026 (FFSc/FISF) et nouvelles dispositions FISF 2025-2026. */
const SANCTIONS = [
  {group:"Barème disciplinaire — arbitre / directeur de tournoi (§6.4)"},
  {id:"rappel", label:"Rappel du règlement (avertissement)", ref:"§6.4 — Barème de sanctions", points:0, effect:"info",
   reason:"Rappel du règlement adressé au joueur par l'arbitre (barème §6.4)."},
  {id:"bareme5", label:"−5 pts — 1ʳᵉ récidive", ref:"§6.4 — Barème de sanctions", points:-5, effect:"points",
   reason:"Pénalité de 5 points appliquée par l'arbitre pour une première récidive (barème §6.4)."},
  {id:"bareme50", label:"−50 pts — 2ᵉ récidive", ref:"§6.4 — Barème de sanctions", points:-50, effect:"points",
   reason:"Pénalité de 50 points appliquée par l'arbitre pour une deuxième récidive (barème §6.4)."},
  {id:"matchperdu", label:"Match perdu — 3ᵉ récidive", ref:"§6.4 — Barème de sanctions", points:0, effect:"matchLost",
   reason:"Match perdu sur décision arbitrale pour une troisième récidive (barème §6.4)."},
  {id:"exclusion", label:"Exclusion du tournoi (directeur de tournoi)", ref:"§6.3 et §6.4", points:0, effect:"exclusion",
   reason:"Exclusion du tournoi prononcée par le directeur de tournoi (barème §6.4)."},
  {group:"Contestation, joker et validation du coup"},
  {id:"contesteTort", label:"−5 pts par mot contesté à tort", ref:"§3.5.3 — Sanctions de la contestation", points:-5, perUnit:true, unit:"mot contesté à tort", effect:"points",
   reason:"Mot(s) contesté(s) admis après vérification dans l'ODS : pénalité de 5 points par mot contesté à tort (§3.5.3)."},
  {id:"jokerDesigne", label:"−5 pts — joker désigné à tort (fausse lettre)", ref:"§3.1.4 et §4.3 — Utilisation erronée d'un joker", points:-5, effect:"points",
   reason:"Désignation erronée d'un joker : une vraie lettre a été présentée comme un joker — pénalité de 5 points, le mot formé peut être contesté (§4.3)."},
  {id:"jokerNonRenseigne10", label:"−10 pts — joker non renseigné sur la feuille de match", ref:"§3.1.4 — Joker non renseigné (temps > 60 s, rectification ou découverte en fin de partie)", points:-10, effect:"points",
   reason:"Joker non renseigné sur la feuille de match dans le temps imparti : pénalité de 10 points (§3.1.4)."},
  {id:"jokerCoupInvalide", label:"Coup non valide — joker non renseigné (temps ≤ 60 s)", ref:"§3.1.4 — Joker non renseigné (60 secondes ou moins chez l'un des joueurs)", points:0, effect:"annul",
   reason:"Joker non renseigné alors qu'il reste 60 secondes ou moins à l'un des joueurs : le coup n'est pas valide, le joueur reprend ses lettres et passe son tour sans pénalité (§3.1.4)."},
  {group:"Pendant le jeu — procédure, feuille de marque, tirage, chevalet"},
  {id:"pendule", label:"−5 pts — pendule actionnée sans tourner le plateau", ref:"§3.1.4 — Annonce de la solution jouée", points:-5, effect:"points",
   reason:"Pendule actionnée sans que le plateau soit intégralement tourné vers l'adversaire (§3.1.4)."},
  {id:"feuilleMarque", label:"−5 pts par information manquante — feuille de marque", ref:"§3.1.6 — Tenue de la feuille de marque", points:-5, perUnit:true, unit:"information manquante", effect:"points",
   reason:"Feuille de marque incomplète : lettres tirées retournées avant l'inscription du mot, du score annoncé ou du cumul — pénalité de 5 points par information manquante (§3.1.6)."},
  {id:"lettreTrop", label:"−5 pts par lettre tirée en trop (retournée)", ref:"§4.1 — Lettre(s) tirée(s) en trop", points:-5, perUnit:true, unit:"lettre tirée en trop", effect:"points",
   reason:"Lettre(s) tirée(s) en trop et retournée(s) : pénalité de 5 points par lettre tirée en trop (§4.1)."},
  {id:"tirageAvant", label:"−5 pts par lettre retournée — tirage avant l'adversaire", ref:"§4.2 — Tirage des lettres avant que son adversaire n'ait tiré les siennes", points:-5, perUnit:true, unit:"lettre retournée", effect:"points",
   reason:"Lettres tirées avant que l'adversaire n'ait tiré les siennes et retournées : pénalité de 5 points par lettre retournée (§4.2)."},
  {id:"retourChevalet", label:"−5 pts par lettre — lettres non posées faces cachées / non retournées", ref:"§2.5 — Début effectif de la partie", points:-5, perUnit:true, unit:"lettre en infraction", effect:"points",
   reason:"Lettres retournées directement sur le chevalet sans avoir été posées faces cachées, ou refus de les retourner (première infraction) : pénalité de 5 points par lettre (§2.5)."},
  {id:"protocoleTirage", label:"−5 pts par lettre tirée — manquement au protocole de tirage (1ʳᵉ récidive)", ref:"§2.3 — Tirage des lettres", points:-5, perUnit:true, unit:"lettre tirée", effect:"points",
   reason:"Manquement au protocole de tirage des lettres (sac à hauteur des yeux, lettres déposées faces cachées, paumes présentées) : pénalité de 5 points par lettre tirée à la première récidive (§2.3)."},
  {id:"chevaletMasque0", label:"Avertissement verbal — chevalet masqué (1ʳᵉ infraction)", ref:"§2.5 — Chevalet visible de dos", points:0, effect:"info",
   reason:"Chevalet masqué, non utilisé ou non rendu visible de dos à l'adversaire : avertissement verbal de l'arbitre (première infraction, §2.5)."},
  {id:"chevaletMasque50", label:"−50 pts — chevalet masqué (2ᵉ infraction)", ref:"§2.5 — Chevalet visible de dos", points:-50, effect:"points",
   reason:"Chevalet masqué ou non visible de dos pour l'adversaire, deuxième infraction : pénalité de 50 points (§2.5)."},
  {id:"logicielAutreMot", label:"Logiciel de vérification utilisé pour un autre mot — renvoi au barème §6.4", ref:"§3.5.2 — Procédure de contestation", points:0, effect:"info",
   reason:"Utilisation du logiciel de vérification des mots pour contrôler un autre mot que celui contesté : l'arbitre renvoie au barème de sanctions §6.4 (§3.5.2)."},
  {group:"Incidents graves, abandon et absence"},
  {id:"huitLettres", label:"Perdant par 100 points d'écart — plus de 7 lettres", ref:"§4.1 — Lettre(s) tirée(s) en trop", points:0, effect:"matchLost", gap100:true,
   reason:"Joueur ayant placé un mot ou effectué un rejet avec plus de 7 lettres, ou constaté avec 8 lettres ou plus : déclaré perdant par 100 points d'écart (§4.1)."},
  {id:"grilleRenversee", label:"Match perdu — grille renversée non remissible", ref:"§4.4 — Grille bouleversée ou renversée", points:0, effect:"matchLost",
   reason:"Grille bouleversée ou renversée ne pouvant pas être remise en place : le joueur qui a renversé le jeu est déclaré perdant (§4.4)."},
  {id:"jeuIncomplet", label:"Perte de la partie — lettres sciemment éliminées du jeu", ref:"§4.7 — Jeu incomplet", points:0, effect:"matchLost",
   reason:"Lettre(s) sciemment éliminée(s) du jeu (jeu de 102 lettres non respecté) : le fautif est sanctionné par la perte de la partie (§4.7)."},
  {id:"lettreSac", label:"Défaite sur tapis vert — lettre remise soi-même dans le sac", ref:"§4.1 — Interdiction de remettre une lettre dans le sac", points:0, effect:"matchLost",
   reason:"Le joueur a remis lui-même une lettre dans le sac, ce qui est interdit dans tous les cas : défaite sur tapis vert (§4.1)."},
  {id:"styloLitige", label:"Perdant sur tapis vert — refus de poser le stylo (litige joker)", ref:"§3.1.4 — Litige sur un joker non renseigné", points:0, effect:"matchLost",
   reason:"Litige relatif à un joker non renseigné lors d'un coup ultérieur : refus de poser son stylo pendant l'intervention de l'arbitre — le joueur est déclaré perdant (§3.1.4)."},
  {id:"abandonAccepte", label:"Abandon accepté par l'adversaire (tableau §4.11)", ref:"§4.11 — Abandon en cours de partie", points:0, effect:"abandon",
   reason:"Abandon annoncé (« J'abandonne ») et accepté par l'adversaire : le score final est établi selon le tableau du §4.11 et le joueur perdant marque 1 point au classement."},
  {id:"abandonSansAccord", label:"Abandon sans accord / départ de table (0 pt au classement)", ref:"§4.11 — Abandon en cours de partie", points:0, effect:"abandonZero",
   reason:"Le joueur quitte la partie sans l'accord de son adversaire : l'arbitre renseigne le score selon le tableau du §4.11 et le joueur marque 0 point au classement (§4.11)."},
  {id:"forfaitAbsence", label:"Forfait absence — score retenu 100-0", ref:"§4.9 — Absence d’un joueur", points:0, effect:"forfait",
   reason:"Joueur absent en début de partie, déclaré forfait lorsque la moitié de son crédit-temps est écoulée : score retenu 100-0 (§4.9)."}
];
function sanctionById(id){ return SANCTIONS.find(s=>s.id===id) || null; }

/* ================= État ================= */
function freshState(){
  return {
    board: Array.from({length:15},()=>Array(15).fill(null)),
    scores:{A:0,B:0}, racks:{A:"",B:""}, names:{A:"Joueur A",B:"Joueur B"},
    sanctionTotals:{A:0,B:0}, matchEnded:null,
    /* Barre de démarrage + chronomètre dégressif (temps indicatif côté spectateurs) */
    matchName:"Finale du championnat national", started:false, startFirst:"A",
    clockPresetMin:20, clockTotalSec:1200, clock:{A:1200,B:1200},
    clockPaused:true, clockLastTick:null, clockExpired:null,
    showClocks:true, clockAutoRun:true,
    turn:"A", formPlayer:"A", formType:"coup", dir:"H",
    contestOutcome:"all_admis", contestWrong:1,
    sanctionId:"pendule", sanctionQty:1, changedCount:1,
    events:[], seq:0, lastCells:[], lastMove:null, demoRunning:false, demoId:0, archivedId:null, summaryOpen:false,
    /* Tirage publié seul : { player, rack, at } tant que le coup n'est pas envoyé */
    pendingDraw:null
  };
}
let state = freshState();

const $ = id => document.getElementById(id);
const esc = s => String(s??"").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function nowTime(){ return new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",second:"2-digit"}); }

/* ================= Adresse « rejoindre » pour les téléphones ================= */
/* Si l'émetteur ou l'écran de salle est ouvert en localhost sur l'ordinateur,
   un code QR bâti sur location.origin serait inutilisable par les téléphones :
   on demande alors au serveur ses adresses réseau et on prend la première. */
let netInfo = null, netInfoAsked = false;
setTimeout(function(){ if(typeof loadNetInfo === "function") loadNetInfo(); }, 0);
function loadNetInfo(){
  if(netInfoAsked) return;
  netInfoAsked = true;
  fetch("/api/config").then(r => r.ok ? r.json() : null).then(j => {
    if(j){ netInfo = j; try { document.dispatchEvent(new Event("sl-net")); } catch(e){} }
  }).catch(() => {});
}
function isLocalHost(h){
  return !h || h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]" || h === "0.0.0.0";
}
window.SLJoinUrl = function(path){
  const p = path || "/spectateur";
  /* 1. Adresse publique connue du serveur (tunnel, hébergeur) : la meilleure,
        elle marche depuis n'importe où — y compris depuis la salle. */
  if(netInfo && netInfo.publicUrl) return netInfo.publicUrl + p;
  const local = isLocalHost(location.hostname);
  if(local){
    loadNetInfo();
    if(netInfo && netInfo.lan && netInfo.lan.length){
      const port = netInfo.port || location.port || "3000";
      return location.protocol + "//" + netInfo.lan[0] + ":" + port + p;
    }
  }
  return location.origin + p;
};
window.SLJoinUrlIsFallback = function(){ return isLocalHost(location.hostname) && !(netInfo && netInfo.lan && netInfo.lan.length); };

/* ================= L'adresse est-elle réellement joignable ? =================
   Le serveur s'interroge lui-même par son adresse publique (/api/etat-adresse).
   Sans cette mesure, on affiche un QR code parfaitement dessiné… mais mort
   quand le tunnel est tombé, ce qui est le pire scénario en pleine finale. */
let etatAdresse = null, etatAdresseEnCours = false;

/* Le serveur se vérifie lui-même, mais il peut être aveugle (DNS de Termux,
   HTTPS bloqué depuis Node) alors que le navigateur, lui, atteint l'adresse.
   On sonde donc aussi depuis la page : requête « no-cors » — elle aboutit si et
   seulement si l'adresse répond, sans avoir besoin d'en lire le contenu. */
function sonderAdresseDepuisNavigateur(url){
  const t = (typeof AbortSignal !== "undefined" && AbortSignal.timeout)
    ? AbortSignal.timeout(9000) : undefined;
  return fetch(url.replace(/\/+$/, "") + "/api/health", { mode: "no-cors", cache: "no-store", signal: t })
    .then(() => "ok")
    .catch(() => "ko");
}

function SLAdresseEtat(rafraichir){
  if(etatAdresseEnCours) return etatAdresse;
  if(rafraichir || !etatAdresse){
    etatAdresseEnCours = true;
    fetch("/api/etat-adresse").then(r => r.ok ? r.json() : null).then(j => {
      etatAdresseEnCours = false;
      if(j){
        etatAdresse = j;
        /* L'adresse peut changer (tunnel relancé) sans rechargement de page :
           on met à jour l'adresse « rejoindre » et on redessine les QR. */
        if(j.publicUrl && (!netInfo || netInfo.publicUrl !== j.publicUrl)){
          netInfo = Object.assign({}, netInfo || {}, { publicUrl: j.publicUrl });
          try { document.dispatchEvent(new Event("sl-net")); } catch(e){}
        }
        try { document.dispatchEvent(new Event("sl-adresse")); } catch(e){}
        /* Si le serveur n'a pas pu conclure, le navigateur tranche. */
        if(j.publicUrl && j.kind !== "ok" && j.kind !== "locale"){
          sonderAdresseDepuisNavigateur(j.publicUrl).then(vue => {
            if(vue !== "ok") return;
            if(etatAdresse && etatAdresse.kind === "ok") return;
            etatAdresse = Object.assign({}, j, {
              kind: "ok",
              verifieDepuis: "navigateur",
              message: "Adresse vérifiée depuis ce navigateur."
            });
            try { document.dispatchEvent(new Event("sl-adresse")); } catch(e){}
          });
        }
      }
    }).catch(() => { etatAdresseEnCours = false; });
  }
  return etatAdresse;
}
window.SLAdresseEtat = SLAdresseEtat;
window.SLAdresseBadge = function(){
  const e = etatAdresse;
  if(!e) return { cls:"attente", txt:"Vérification de l'adresse…", ok:true };
  if(e.kind === "ok")     return { cls:"ok",   txt:"Adresse vérifiée — joignable depuis Internet", ok:true };
  if(e.kind === "origine") return { cls:"err", txt:"Tunnel bon, mais l'application ne répond pas (502)", ok:false };
  if(e.kind === "tunnel") return { cls:"err",  txt:"Tunnel coupé (1033) : ce QR ne mènera nulle part", ok:false };
  if(e.kind === "locale")  return { cls:"warn", txt:"Adresse locale seulement — valable sur le Wi-Fi de la salle", ok:false };
  return { cls:"warn", txt:"Adresse publique injoignable pour l'instant", ok:false };
};
setTimeout(function(){ SLAdresseEtat(); }, 400);
setInterval(function(){ SLAdresseEtat(true); }, 20000);

/* ================= Toast ================= */
let toastTimer;
function toast(msg, kind=""){
  const t = $("toast"); t.textContent = msg; t.className = "toast show " + kind;
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>{ t.className = "toast"; }, 3600);
}

/* ================= Barre de démarrage + chronomètre dégressif =================
   Le temps affiché aux spectateurs est retransmis depuis le smartphone de
   l'émetteur : il est donc indicatif et approximatif (le pendule de l'arbitre
   fait foi en cas d'écart). Le décompte ne court que pour le joueur à jouer ;
   il se met en pause à la demande de l'émetteur et s'arrête en fin de partie. */
function fmtClock(sec){
  const s = Math.max(0, Math.ceil(sec||0));
  const m = Math.floor(s/60), r = s%60;
  return String(m).padStart(2,"0") + ":" + String(r).padStart(2,"0");
}
function otherPlayer(p){ return p==="A" ? "B" : "A"; }
function renderMatchTitle(){
  const mins = Math.round(state.clockTotalSec/60);
  $("specMatchTitle").textContent = state.matchName || "Scrabble classique — en direct";
  $("specMatchComp").textContent = `Championnat national · Finale · ${mins} min par joueur`;
  $("summaryMatchName").textContent = state.matchName || "Scrabble classique — en direct";
  $("summaryPositions").textContent = `Position 1 : ${state.names.A} (gauche) · Position 2 : ${state.names.B} (droite)`;
  $("summaryFirst").textContent = state.matchEnded ? "Partie terminée"
    : `Commence : ${state.names[state.startFirst]}${state.started ? ` · à ${state.names[state.turn]} de jouer` : ""}`;
  $("startFirstNameA").textContent = state.names.A;
  $("startFirstNameB").textContent = state.names.B;
  $("phoneMatchSub").textContent = state.started
    ? (state.matchEnded ? `${state.matchName} · partie terminée` : `${state.matchName} · ${mins} min/joueur · à ${state.names[state.turn]} de jouer`)
    : `${state.matchName} · ${mins} min/joueur · en attente du coup d'envoi`;
}
function renderClocks(){
  const ended = !!state.matchEnded;
  ["A","B"].forEach(p=>{
    const sec = (state.clock && typeof state.clock[p]==="number") ? state.clock[p] : state.clockTotalSec;
    const isTurn = state.started && !ended && state.turn===p;
    const spec = $("specClock"+p);
    if(spec){
      spec.className = "sb-clock" + (isTurn?" playing":"") + (state.clockPaused&&isTurn?" paused":"")
        + (sec<60&&sec>0?" low":"") + (sec<=0&&state.started?" expired":"")
        + (!state.showClocks?" hidden-clock":"");
      spec.textContent = `⏱ ${fmtClock(sec)}${!state.started?" · en attente":(isTurn&&state.clockPaused?" · pause":"")}${sec<=0&&state.started?" · écoulé":""}`;
    }
    const box = $("emitClock"+p), tEl = $("emitClockTime"+p), nEl = $("emitClockName"+p);
    if(box) box.className = "emit-clock" + (isTurn?" active":"")
      + (sec<60&&sec>0?" low":"") + (sec<=0&&state.started?" expired":"");
    if(tEl) tEl.textContent = fmtClock(sec) + (isTurn&&state.clockPaused ? " ⏸" : "");
    if(nEl) nEl.textContent = state.names[p];
  });
  const sc = $("summaryClock");
  if(sc) sc.textContent = `⏱ ${state.names.A} ${fmtClock(state.clock.A)} · ${state.names.B} ${fmtClock(state.clock.B)}`;
  const ss = $("summaryScore");
  if(ss) ss.textContent = `🏅 ${state.names.A} ${state.scores.A} · ${state.names.B} ${state.scores.B}`;
  const note = $("clockNote");
  if(note){
    note.style.display = state.showClocks ? "" : "none";
    if(state.clockExpired) note.textContent = `⏱ Temps écoulé pour ${state.names[state.clockExpired]} (indicatif) — à l'émetteur et à l'arbitre de décider la suite ; le pendule officiel fait foi.`;
    else if(!state.started) note.textContent = "⏱ Chronomètre en attente du coup d'envoi — temps indicatifs retransmis par l'émetteur, le pendule de l'arbitre fait foi en cas d'écart.";
    else if(ended) note.textContent = "⏱ Chronomètres arrêtés en fin de partie (temps indicatifs transmis par l'émetteur).";
    else note.textContent = "⏱ Compte à rebours du joueur à jouer — temps indicatifs retransmis par l'émetteur ; le pendule de l'arbitre fait foi en cas d'écart.";
  }
  const canPause = state.started && !ended && !state.demoRunning;
  const tb = $("clockToggleBtn");
  if(tb){ tb.disabled = !canPause; tb.textContent = state.clockPaused ? "▶ Reprendre le chronomètre" : "⏸ Mettre en pause"; }
  const pb = $("emitClockPauseBtn");
  if(pb){ pb.disabled = !canPause; pb.textContent = state.clockPaused ? "▶" : "⏸"; }
}
function setSetupOpen(open){
  $("startPanel").style.display = open ? "" : "none";
  $("startSummary").style.display = open ? "none" : "";
  $("setupToggleBtn").style.display = open ? "none" : "";
  /* Permet à la feuille de style de compacter l'onglet « Partie » du téléphone */
  document.body.dataset.setup = open ? "open" : "closed";
  const t = $("setupTitle");
  if(t) t.textContent = open ? "🏁 Nouvelle partie" : "🏁 Partie en cours";
}
function renderSetupUI(){
  $("matchNameInput").value = state.matchName;
  $("startNameAInput").value = state.names.A;
  $("startNameBInput").value = state.names.B;
  $("nameAInput").value = state.names.A;
  $("nameBInput").value = state.names.B;
  $("clockCustomInput").value = state.clockPresetMin;
  document.querySelectorAll("#clockPills .clock-pill").forEach(b=>b.classList.toggle("active", +b.dataset.min===state.clockPresetMin));
  document.querySelectorAll(".first-btn").forEach(b=>b.classList.toggle("active", b.dataset.first===state.startFirst));
  $("showClocksCheckbox").checked = state.showClocks;
  $("autoClockCheckbox").checked = state.clockAutoRun;
  renderMatchTitle();
  renderClocks();
  /* Écran de toute première prise en main (aucune partie lancée, aucun envoi) */
  document.body.dataset.firstrun = (!state.started && !(state.events || []).length) ? "yes" : "no";
}
function setClockPreset(min){
  let m = Math.round(min);
  if(!isFinite(m)) m = 20;
  m = Math.max(1, Math.min(180, m));
  state.clockPresetMin = m;
  if(!state.started){
    state.clockTotalSec = m*60;
    state.clock = {A:m*60, B:m*60};
    state.clockExpired = null;
  }
  renderSetupUI();
}
function setStartFirst(p){
  state.startFirst = p;
  if(!state.started && state.events.length===0) state.turn = p;
  renderSetupUI();
  renderPlayers();
}
function readSetupConfig(){
  const nameA = ($("startNameAInput").value||"").trim() || ($("nameAInput").value||"").trim() || "Joueur A";
  const nameB = ($("startNameBInput").value||"").trim() || ($("nameBInput").value||"").trim() || "Joueur B";
  if(nameA.toLowerCase()===nameB.toLowerCase()){
    invalidate($("startNameBInput"));
    toast("Les deux joueurs doivent porter des noms différents (positions 1 et 2).", "err");
    return null;
  }
  let minutes = parseInt($("clockCustomInput").value, 10);
  if(!isFinite(minutes)) minutes = 20;
  minutes = Math.max(1, Math.min(180, minutes));
  return {
    nameA, nameB, minutes,
    matchName: ($("matchNameInput").value||"").trim() || "Scrabble classique — en direct",
    first: state.startFirst,
    showClocks: $("showClocksCheckbox").checked,
    autoRun: $("autoClockCheckbox").checked
  };
}
function applyConfigToState(cfg, resetGame=true){
  state.names = {A:cfg.nameA, B:cfg.nameB};
  state.matchName = cfg.matchName;
  state.startFirst = cfg.first;
  state.clockPresetMin = cfg.minutes;
  state.clockTotalSec = cfg.minutes*60;
  state.showClocks = cfg.showClocks;
  state.clockAutoRun = cfg.autoRun;
  if(resetGame){
    state.board = Array.from({length:15},()=>Array(15).fill(null));
    state.scores = {A:0,B:0}; state.racks = {A:"",B:""};
    state.sanctionTotals = {A:0,B:0}; state.matchEnded = null;
    state.events = []; state.seq = 0; state.lastCells = []; state.lastMove = null;
    state.pendingDraw = null;
    undoStack = []; hideCorrectionBanner(); updateUndoButton();
  }
  state.turn = (resetGame || state.seq===0) ? cfg.first : state.turn;
  state.clock = {A:state.clockTotalSec, B:state.clockTotalSec};
  state.clockPaused = !cfg.autoRun;
  state.clockExpired = null;
  state.clockLastTick = Date.now();
  state.started = true;
  if(resetGame){
    $("wordInput").value = ""; $("posInput").value = "";
    $("commentInput").value = ""; $("rackInput").value = "";
    $("changedLettersInput").value = ""; state.changedCount = 1;
    setFormPlayer(cfg.first); setType("coup"); setDir("H");
  } else if(state.seq===0){
    setFormPlayer(state.turn);
  }
  setSetupOpen(false);
  renderSetupUI();
  renderAll();
  ensureClockTimer();
}
function startMatchFromSetup(){
  if(state.demoRunning){ toast("La partie d'exemple est en cours : attendez sa fin (ou arrêtez-la) avant de démarrer.", "err"); return false; }
  const cfg = readSetupConfig();
  if(!cfg) return false;
  applyConfigToState(cfg, true);
  $("lastUpdate").innerHTML = `Partie commencée à <b>${nowTime()}</b> · ${esc(cfg.matchName)}`;
  toast(`Partie démarrée : ${cfg.matchName} — ${cfg.nameA} (position 1) contre ${cfg.nameB} (position 2), ${cfg.minutes} min par joueur. ${cfg.first==="A"?cfg.nameA:cfg.nameB} commence.${cfg.autoRun?" Le chronomètre décompte déjà.":" Chronomètre en pause au départ."}`, "ok");
  if(window.__pushState) window.__pushState("start");
  return true;
}
function ensureStartedForSend(){
  if(state.started) return true;
  const cfg = readSetupConfig();
  if(!cfg) return false;
  applyConfigToState(cfg, false);
  return true;
}
function setClockPaused(paused, announce=true){
  if(!state.started || state.matchEnded){ renderClocks(); return; }
  state.clockPaused = paused;
  state.clockLastTick = Date.now();
  renderClocks();
  if(announce) toast(paused ? "Chronomètre en pause — les spectateurs voient les temps se figer."
                            : "Chronomètre repris — compte à rebours du joueur à jouer.", "ok");
  if(window.__pushState) window.__pushState("clock");
}
function toggleClockPause(){
  if(state.demoRunning) return;
  if(!state.started){ toast("Démarrez d'abord la partie (barre de démarrage) avant de piloter le chronomètre.", "err"); return; }
  setClockPaused(!state.clockPaused);
}
function tickClock(){
  const now = Date.now();
  if(!state.clockLastTick){ state.clockLastTick = now; return; }
  const elapsed = (now - state.clockLastTick)/1000;
  state.clockLastTick = now;
  if(!state.started || state.clockPaused || state.matchEnded) return;
  const p = state.turn;
  if(!(state.clock[p] > 0)) return;
  state.clock[p] = Math.max(0, state.clock[p] - elapsed);
  if(state.clock[p] <= 0 && !state.clockExpired){
    state.clockExpired = p;
    state.clockPaused = true;
    renderClocks();
    toast(`Temps écoulé (indicatif) pour ${state.names[p]} : à l'émetteur et à l'arbitre de décider la suite — le pendule officiel fait foi.`, "err");
    return;
  }
  renderClocks();
}
let clockInterval = null;
function ensureClockTimer(){
  if(clockInterval) return;
  clockInterval = setInterval(tickClock, 250);
}

/* ================= Grille principale (spectateur) ================= */
function cellClass(r,c){
  const k = r+","+c;
  if(r===8 && c===8) return "dw";
  if(TW.has(k)) return "tw"; if(DW.has(k)) return "dw";
  if(TL.has(k)) return "tl"; if(DL.has(k)) return "dl";
  return "";
}
function premLabel(r,c){
  const k=r+","+c;
  if(r===8&&c===8) return '<span class="prem-label">✶</span>';
  if(TW.has(k)) return '<span class="prem-label">MOT×3</span>';
  if(DW.has(k)) return '<span class="prem-label">MOT×2</span>';
  if(TL.has(k)) return '<span class="prem-label">LTR×3</span>';
  if(DL.has(k)) return '<span class="prem-label">LTR×2</span>';
  return "";
}
function tileInner(letter){
  if(!letter || letter==="*") return "";
  const v = letterVal(letter);
  return `<span class="tile-letter${/[a-z]/.test(letter)?" jk":""}">${esc(letter)}</span>${v?`<span class="tile-val">${v}</span>`:""}`;
}
function boardHTML(boardArr, lastCellsArr=[], animateKeys=[]){
  let html = '<div class="axis"></div>' + COLS.map(l=>`<div class="axis">${l}</div>`).join("");
  for(let r=1;r<=15;r++){
    html += `<div class="axis">${r}</div>`;
    for(let c=1;c<=15;c++){
      const letter = boardArr[r-1][c-1];
      const key = r+","+c;
      const isLast = (lastCellsArr||[]).includes(key);
      const cls = cellClass(r,c) + (isLast?" last":"");
      const inner = letter
        ? `<span class="tile${animateKeys.includes(key)?" spawn":""}">${tileInner(letter)}</span>`
        : premLabel(r,c);
      html += `<div class="cell ${cls}">${inner}</div>`;
    }
  }
  return html;
}
function renderBoard(animateKeys=[]){
  $("board").innerHTML = boardHTML(state.board, state.lastCells, animateKeys);
}

/* ================= Scoreboard horizontal (spectateur) ================= */
function rackHTML(rack){
  if(!rack) return '<span class="mini-empty"></span>'.repeat(7);
  return rack.split("").map(ch=>`<span class="mini-tile">${tileInner(ch)}</span>`).join("");
}
function renderPlayers(){
  $("specNameA").textContent = state.names.A;
  $("specNameB").textContent = state.names.B;
  $("specScoreA").textContent = state.scores.A;
  $("specScoreB").textContent = state.scores.B;
  document.querySelectorAll("#playerBtnA .pb-name").forEach(el=>el.textContent = state.names.A);
  document.querySelectorAll("#playerBtnB .pb-name").forEach(el=>el.textContent = state.names.B);
  $("specRackA").innerHTML = rackHTML(state.racks.A);
  $("specRackB").innerHTML = rackHTML(state.racks.B);
  $("rackOwnerA").textContent = "Chevalet — " + state.names.A;
  $("rackOwnerB").textContent = "Chevalet — " + state.names.B;
  $("rackStatusA").textContent = state.racks.A ? `Reliquat · ${state.racks.A.length} lettre(s)` : "Aucune lettre transmise";
  $("rackStatusB").textContent = state.racks.B ? `Reliquat · ${state.racks.B.length} lettre(s)` : "Aucune lettre transmise";
  const playing = state.matchEnded ? null : state.turn;
  $("sbSideA").classList.toggle("playing", playing==="A");
  $("sbSideB").classList.toggle("playing", playing==="B");
  const diff = Math.abs(state.scores.A - state.scores.B);
  if(diff===0) $("gapText").textContent = "Égalité parfaite";
  else {
    const leader = state.scores.A > state.scores.B ? state.names.A : state.names.B;
    $("gapText").textContent = `Écart : ${diff} pts · ${leader} mène`;
  }
  const pen = $("sanctionTotalsEl");
  const parts = [];
  if(state.sanctionTotals.A) parts.push(`${state.names.A} : ${state.sanctionTotals.A} pts`);
  if(state.sanctionTotals.B) parts.push(`${state.names.B} : ${state.sanctionTotals.B} pts`);
  if(parts.length){ pen.textContent = "Sanctions : " + parts.join(" · "); pen.classList.add("show"); }
  else { pen.textContent = ""; pen.classList.remove("show"); }
  renderMatchBanner();
  renderMatchTitle();
  renderClocks();
}
function renderMatchBanner(){
  const b = $("matchBanner");
  if(!state.matchEnded){ b.style.display = "none"; b.innerHTML = ""; return; }
  const m = state.matchEnded, loser = state.names[m.loser], winner = state.names[m.winner];
  const motif = `<br><span style="font-weight:600">Motif annoncé aux spectateurs : « ${esc(m.reason)} »</span>`;
  let txt = "";
  if(m.kind==="matchLost") txt = `<b>Décision arbitrale — match perdu.</b> ${esc(loser)} perd le match${m.gap100 ? " par 100 points d'écart" : " sur décision de l'arbitre"}. Victoire : ${esc(winner)}.${motif}`;
  else if(m.kind==="exclusion") txt = `<b>Exclusion du tournoi.</b> ${esc(loser)} est exclu par le directeur de tournoi. Victoire : ${esc(winner)}.${motif}`;
  else if(m.kind==="abandon") txt = `<b>Abandon accepté.</b> ${esc(loser)} s'incline : le score officiel est établi selon le tableau du §4.11. Victoire : ${esc(winner)}.${motif}`;
  else if(m.kind==="abandonZero") txt = `<b>Abandon sans accord.</b> ${esc(loser)} quitte la partie sans l'accord de ${esc(winner)} : 0 point au classement pour le joueur ayant abandonné.${motif}`;
  else if(m.kind==="forfait") txt = `<b>Forfait.</b> Score retenu 100-0 en faveur de ${esc(winner)} (§4.9).${motif}`;
  b.innerHTML = txt; b.style.display = "";
}

/* ================= Dernier coup (spectateur) ================= */
function contestText(code){
  if(code==="admis") return "Contestée — tous les mots admis";
  if(code==="non admis") return "Contestée — mots non admis, coup annulé";
  if(code==="mixte") return "Contestée — décision mixte, coup annulé";
  return "Contestée";
}
function renderLastMove(){
  const el = $("lastMoveCard");
  const m = state.lastMove;
  if(!m){
    el.innerHTML = '<div class="lm-label">Dernier coup</div><div class="lm-meta" style="margin-top:6px;">Aucun coup joué pour le moment. Le premier mot de la finale apparaîtra ici dès son envoi.</div>';
    return;
  }
  const sens = m.dir==="H" ? "horizontal" : "vertical";
  const contest = m.contested ? `<div><span class="contest-badge">${esc(contestText(m.contested))}</span></div>` : "";
  if(m.annulled){
    el.innerHTML = `
      <div class="lm-label">Dernier coup · ${esc(state.names[m.player])} · ${esc(m.pos)} ${sens}</div>
      <div class="lm-word"><span style="text-decoration:line-through;color:#93a9bd">${esc(m.word)}</span> <span style="color:#ff8f88">0 pt</span></div>
      <div class="lm-meta"><b>Coup annulé</b> après décision d'arbitrage : l'auteur a repris ses lettres, le mot a été retiré de la grille et ses ${m.score} pts ont été retirés de son cumul.</div>
      ${contest}`;
    return;
  }
  el.innerHTML = `
    <div class="lm-label">Dernier coup · ${esc(state.names[m.player])}</div>
    <div class="lm-word">${esc(m.word)} <span>+${m.score}</span></div>
    <div class="lm-meta">Position <b>${esc(m.pos)} ${sens}</b> · Cumul du joueur : <b>${state.scores[m.player]} pts</b>${m.bingo ? ' · <b>Scrabble (+50, calculé automatiquement)</b>' : ""}${state.started ? ` · Temps restant de l'auteur (indicatif) : <b>${fmtClock(state.clock[m.player])}</b>` : ""}</div>
    ${contest}`;
}

/* ================= Fil de la partie (spectateur) ================= */
function eventTitle(e){
  switch(e.type){
    case "coup": return e.annulled ? `<span class="annulled-txt">${esc(e.word||"")}</span>` : esc(e.word||"");
    case "contestation": return "Contestation";
    case "tirage": return "Tirage à chercher";
    case "sanction": return "Sanction arbitrale";
    case "change": return "Change";
    case "passe": return "Je passe";
    case "commentaire": return "Commentaire";
    default: return "";
  }
}
function contestOutcomeDetail(e){
  const contestant = state.names[e.player], author = state.names[e.author] || "L'auteur du coup";
  if(e.outcome==="all_admis") return `Tous les mots contestés sont <b>admis</b> après vérification dans l'ODS en vigueur. ${esc(contestant)} (contestataire) est pénalisé de <b>${e.wrongCount||1} × 5 pts</b>. C'est à ${esc(contestant)} de jouer.`;
  if(e.outcome==="all_refuses") return `Tous les mots contestés sont <b>non admis</b>. ${esc(author)} reprend ses lettres et passe son tour : coup annulé (0 pt), retiré de la grille. C'est à ${esc(contestant)} de jouer.`;
  return `Certains mots sont admis, d'autres non. ${esc(author)} reprend ses lettres et passe son tour (coup annulé) ; ${esc(contestant)} est pénalisé de <b>${e.wrongCount||1} × 5 pts</b> pour le(s) mot(s) admis contesté(s) à tort. C'est à ${esc(contestant)} de jouer.`;
}
function eventDetail(e){
  if(e.type==="coup") return `en <b>${esc(e.pos)}</b> (${e.dir==="H"?"horizontal":"vertical"}) — score calculé automatiquement selon la position${typeof e.drawWaitSec==="number" ? ` · tirage publié <b>${e.drawWaitSec} s</b> avant le coup` : ""}${e.clockAfter ? ` · horloge de l'auteur après le coup (indicatif) : <b>${fmtClock(e.clockAfter[e.player])}</b>` : ""}`;
  if(e.type==="contestation") return contestOutcomeDetail(e);
  if(e.type==="sanction") return `contre <b>${esc(state.names[e.player])}</b> · ${esc(e.sanctionRef||"")}${e.perUnit ? ` · quantité : ${e.qty}` : ""}`;
  if(e.type==="change") return `change <b>${esc(e.changedLetters||"")}</b> (${e.changedCount||0} lettre(s)) : lettres remises au sac, nouvelles lettres piochées, la main passe à l'adversaire`;
  if(e.type==="passe") return "aucun mot retenu, tour passé";
  if(e.type==="tirage") return `les lettres de ${esc(state.names[e.player])} sont dévoilées <b>avant</b> son mot : la salle peut chercher pendant que le joueur réfléchit`;
  return "fait de jeu signalé par l'émetteur";
}
function sanctionBadgeText(e){
  if(e.effect==="matchLost") return "Match perdu";
  if(e.effect==="exclusion") return "Exclusion";
  if(e.effect==="annul") return "Coup annulé";
  if(e.effect==="abandon" || e.effect==="abandonZero" || e.effect==="forfait") return "Fin de partie";
  return e.sanctionPoints ? `${e.sanctionPoints} pts` : "0 pt";
}
function renderFeed(){
  const feed = $("feed");
  if(state.events.length===0){
    feed.innerHTML = '<div class="feed-empty">La partie va commencer…<br>Dès que l\'émetteur enverra le premier tirage et le premier coup, <b>la grille et le fil se mettront à jour automatiquement</b> sur cette page, sans aucun rafraîchissement.</div>';
    return;
  }
  feed.innerHTML = state.events.map((e,i)=>{
    let scoreBadge = "";
    if(e.type==="coup") scoreBadge = e.annulled
      ? `<span class="score-badge annulled">0 pt · coup annulé</span>`
      : `<span class="score-badge">+${e.score} pts</span>`;
    const bingoBadge = (e.type==="coup" && e.bingo && !e.annulled) ? '<span class="bingo-badge">SCRABBLE +50 AUTO</span>' : "";
    const tirage = e.rack ? `<div><span class="tirage-chip">TIRAGE · ${esc(e.rack)}</span></div>` : "";
    const contest = (e.type==="coup" && e.contested) ? `<div><span class="contest-inline">${esc(contestText(e.contested))}</span></div>` : "";
    const sanBadge = e.type==="sanction"
      ? `<span class="sanction-badge${e.sanctionPoints===0?" neutral":""}">${esc(sanctionBadgeText(e))}</span>` : "";
    const contestSanBadge = (e.type==="contestation" && e.sanctionPoints)
      ? `<span class="sanction-badge">${e.sanctionPoints} pts</span>` : "";
    const auto = e.autoComment ? `<div class="auto-comment"><span class="ac-label">Commentaire automatique</span>« ${esc(e.autoComment)} »</div>` : "";
    const isDecision = e.type==="contestation" || e.type==="sanction";
    const comment = e.comment
      ? (isDecision
          ? `<div class="motif-box"><b>Motif annoncé aux spectateurs :</b> « ${esc(e.comment)} »</div>`
          : `<div class="event-comment">« ${esc(e.comment)} »</div>`)
      : "";
    const labelNo = e.type==="coup" ? `Coup n°${e.coupNo}`
      : e.type==="sanction" ? "Arbitrage"
      : e.type==="contestation" ? "Contestation"
      : e.type==="tirage" ? "Tirage" : "Événement";
    const cls = `event p${e.player.toLowerCase()}${e.type==="sanction"?" sanction":e.type==="contestation"?" contest":e.type==="tirage"?" tirage":""}`;
    const drawResolved = e.type==="tirage" && state.events.slice(0,i).some(x=>["coup","change","passe"].includes(x.type));
    const evTitle = e.type==="tirage" ? (drawResolved ? "Tirage publié" : "Tirage à chercher") : eventTitle(e);
    return `<article class="${cls}">
      <div class="event-top"><span class="event-no">${labelNo}</span><span class="event-player">${esc(state.names[e.player])}</span><span class="event-time">${esc(e.time)}</span></div>
      <div class="event-title">${evTitle}${scoreBadge}${bingoBadge}${sanBadge}${contestSanBadge}</div>
      <div class="event-detail">${eventDetail(e)}</div>
      ${tirage}${e.type==="tirage" ? (drawResolved
          ? '<div><span class="draw-state resolved">Solution dévoilée</span></div>'
          : '<div><span class="draw-state searching">La salle cherche…</span></div>') : ""}${contest}${auto}${comment}
    </article>`;
  }).join("");
  feed.scrollTop = 0;
}
function renderPhoneHistory(){
  const el = $("phoneHistory");
  if(state.events.length===0){ el.innerHTML = '<span class="ph-empty">Aucun envoi pour le moment.</span>'; return; }
  el.innerHTML = state.events.slice(0,5).map(e=>{
    let pts = "";
    if(e.type==="coup") pts = e.annulled ? `<span class="pts" style="color:#b03a3a">annulé</span>` : `<span class="pts">+${e.score}</span>`;
    else if(e.type==="sanction" && e.sanctionPoints) pts = `<span class="pts" style="color:#b03a3a">${e.sanctionPoints} pts</span>`;
    else if(e.type==="contestation" && e.sanctionPoints) pts = `<span class="pts" style="color:#b03a3a">${e.sanctionPoints} pts</span>`;
    const mid = e.type==="coup" ? ` ${esc(e.word)} ${esc(e.pos)}`
      : e.type==="change" ? ` Change ${esc(e.changedLetters||"")}`
      : e.type==="sanction" ? ` Sanction` : e.type==="contestation" ? ` Contestation` : "";
    return `<div class="ph-item"><span>n°${e.seq} · ${esc(state.names[e.player])}${mid}</span>${pts}</div>`;
  }).join("");
}
function removeLetters(held, letters){
  const pool = Array.from(held || "");
  Array.from(letters || []).forEach(ch=>{
    const i = pool.indexOf(/[a-z]/.test(ch)?"*":ch);
    if(i>=0) pool.splice(i,1);
  });
  return pool.join("");
}
function bagRemainderFrom(src){
  const source = src || state;
  const rem = {...DISTRIBUTION};
  const dec = ch=>{ if(/[a-z]/.test(ch||"")) ch="*"; if(ch && rem[ch]!==undefined) rem[ch]--; };
  (source.board||[]).forEach(row=>row.forEach(dec));
  ((source.racks&&source.racks.A)||"").split("").forEach(dec);
  ((source.racks&&source.racks.B)||"").split("").forEach(dec);
  return rem;
}
function bagRemainder(){ return bagRemainderFrom(state); }
function renderBag(){
  const grid = $("bagGrid");
  if(!grid) return;
  const rem = bagRemainder();
  const clamp0 = n=>Math.max(0,n);
  let total = 0;
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ","*"];
  grid.innerHTML = letters.map(ch=>{
    const n = clamp0(rem[ch]||0);
    total += n;
    const label = ch==="*" ? "JOKER" : ch;
    const title = (ch==="*"?"Joker":ch) + " — " + letterVal(ch) + " pt(s)" + (n===0 ? " : plus aucun exemplaire au sac" : " : " + n + " exemplaire(s) restant(s) au sac");
    return `<div class="bag-cell${ch==="*"?" joker-cell":""}${n===0?" empty":""}${n>0&&letterVal(ch)>=8?" high":""}" title="${title}"><span class="bag-val">${letterVal(ch)}</span><span class="bag-letter">${label}</span><span class="bag-count">×${n}</span></div>`;
  }).join("");
  let boardCount = 0;
  state.board.forEach(row=>row.forEach(ch=>{ if(ch) boardCount++; }));
  const rackA = (state.racks.A||"").length, rackB = (state.racks.B||"").length;
  const vowels = ["A","E","I","O","U","Y"].reduce((sum,ch)=>sum+clamp0(rem[ch]||0),0);
  const high = letters.filter(ch=>letterVal(ch)>=8 && clamp0(rem[ch]||0)>0)
                      .map(ch=>ch==="*"?"Joker":ch+" ×"+clamp0(rem[ch]||0));
  $("bagTotal").textContent = total;
  $("bagSub").innerHTML = `Distribution officielle (102 tuiles) − plateau (<b>${boardCount}</b>) − chevalets transmis (<b>${rackA+rackB}</b> : ${esc(state.names.A)} ${rackA} · ${esc(state.names.B)} ${rackB}).`;
  $("bagNotes").innerHTML =
    `<span class="bag-note">Voyelles (+Y) au sac : ${vowels}</span>`
    + `<span class="bag-note${high.length?" warn":""}">Grosses lettres (8–10 pts) encore au sac : ${high.length?esc(high.join(" · ")):"aucune"}</span>`
    + `<span class="bag-note">Jokers au sac : ×${clamp0(rem["*"]||0)}</span>`;
}
function summaryTurns(p,src){
  return ((src||state).events||[]).filter(e=>e.player===p && (e.type==="coup"||e.type==="change"||e.type==="passe")).slice().reverse();
}
function summaryAdjustment(p,src){
  return ((src||state).events||[]).filter(e=>e.player===p && (e.type==="sanction"||e.type==="contestation"))
                     .reduce((sum,e)=>sum+(e.sanctionPoints||0),0);
}
function summaryEntryHTML(e){
  if(e.type==="coup"){
    const words=[e.word||""].concat(Array.isArray(e.crossWords)?e.crossWords:[]).filter(Boolean);
    const label=words.join(", ")||"Coup";
    if(e.annulled) return `<div class="summary-entry annulled" title="Coup annulé après contestation — 0 pt"><span class="w">${esc(label)}</span><span class="s">0</span></div>`;
    return `<div class="summary-entry"><span class="w">${esc(label)}</span><span class="s">${e.score||0}</span></div>`;
  }
  if(e.type==="change") return `<div class="summary-entry zero"><span class="w">Change ${esc(e.changedLetters||"")}</span><span class="s">0</span></div>`;
  return `<div class="summary-entry zero"><span class="w">Passe</span><span class="s">0</span></div>`;
}
let summaryMode={type:"live"};
function openSummary(src){
  const ov=$("summaryOverlay"); if(!ov) return;
  const source=src||state;
  const isArchive=!!src;
  summaryMode = isArchive ? {type:"archive", id:source.id||null} : {type:"live"};
  $("summaryBoard").innerHTML = isArchive ? boardHTML(source.board||[], source.lastCells||[]) : $("board").innerHTML;
  const coups=(source.events||[]).filter(e=>e.type==="coup").length;
  $("summaryKicker").textContent=source.matchName||"Scrabble classique — en direct";
  $("summarySub").textContent = isArchive
    ? `Partie archivée le ${fmtArchiveDate(source.savedAt)} · ${coups} coup(s) joué(s) · relecture d'archive`
    : (!source.started&&coups===0
      ? "La partie n'a pas encore commencé : les coups s'inscriront ici au fur et à mesure de l'envoi."
      : (source.matchEnded ? `Partie terminée · ${coups} coup(s) joué(s)` : `Résumé à mi-partie · ${coups} coup(s) joué(s) jusqu'ici`));
  ["A","B"].forEach(p=>{
    $("summaryName"+p).textContent=source.names[p];
    $("summaryScore"+p).textContent=source.scores[p];
    const turns=summaryTurns(p,source);
    $("summaryList"+p).innerHTML = turns.length ? turns.map(summaryEntryHTML).join("") : '<div class="summary-empty">Aucun coup pour le moment.</div>';
    const adj=summaryAdjustment(p,source);
    $("summaryAdjust"+p).textContent = adj ? `Sanctions / contestations : ${adj} pts` : "";
  });
  const rem=bagRemainderFrom(source);
  const bagTotal=Object.values(rem).reduce((sum,n)=>sum+Math.max(0,n),0);
  let foot=`<span class="summary-chip">🛍️ Au sac : <b>${bagTotal} tuile(s)</b></span>`
    + `<span class="summary-chip">Chevalet ${esc(source.names.A)} : <b>${esc((source.racks&&source.racks.A)||"—")}</b></span>`
    + `<span class="summary-chip">Chevalet ${esc(source.names.B)} : <b>${esc((source.racks&&source.racks.B)||"—")}</b></span>`;
  if(source.matchEnded && source.matchEnded.winner) foot += `<span class="summary-chip">🏆 Victoire : <b>${esc(source.names[source.matchEnded.winner])}</b></span>`;
  $("summaryFoot").innerHTML=foot;
  const decisions=(source.events||[]).filter(e=>e.type==="sanction"||e.type==="contestation").slice().reverse();
  $("summaryDecisions").innerHTML = decisions.length
    ? "<b>Décisions arbitrales :</b> " + decisions.map(e=>{
        if(e.type==="contestation"){
          const code = e.contestOutcome==="all_admis" ? "admis" : e.contestOutcome==="all_refuses" ? "non admis" : "mixte";
          return `${esc(source.names[e.player])} conteste « ${esc(e.contestedWord||"—")} » (${esc(contestText(code))})${e.sanctionPoints?` : ${e.sanctionPoints} pts`:""}`;
        }
        return `${esc(source.names[e.player])} — ${esc(e.sanctionLabel||"sanction")}${e.sanctionPoints?` : ${e.sanctionPoints} pts`:""}`;
      }).join(" · ")
    : "";
  const archRow=$("archiveCurrentRow");
  if(archRow) archRow.style.display = isArchive ? "none" : "";
  if(!isArchive){
    const prev = state.archivedId ? loadArchives().find(a=>a.id===state.archivedId) : null;
    $("archiveCurrentHint").textContent = prev
      ? `Déjà archivée le ${fmtArchiveDate(prev.savedAt)} — un nouvel archivage enregistre une nouvelle version.`
      : "L'archive conserve plateau, coups, scores, chevalets et temps : relecture possible à tout moment, même après réinitialisation.";
  }
  ov.style.display="flex";
  state.summaryOpen=true;
  document.body.style.overflow="hidden";
  if(window.SLUILayer) window.SLUILayer.opened("summary", closeSummary);
  $("summaryCloseBtn").focus();
}
function closeSummary(){
  if(window.SLUILayer) window.SLUILayer.closed("summary");
  state.summaryOpen=false;
  summaryMode={type:"live"};
  const ov=$("summaryOverlay"); if(ov) ov.style.display="none";
  if($("archivesOverlay").style.display!=="flex") document.body.style.overflow="";
}
const jokers=new Set();
function jokerWord(){ return [...$("wordInput").value.toUpperCase().replace(/[^A-Z]/g,"")].map((c,i)=>jokers.has(i)?c.toLowerCase():c).join(""); }
let drawSeq=null, drawAt=0;
function renderDraw(){
  let el=$("slDraw");
  if(!el){ el=document.createElement("div"); el.id="slDraw"; document.querySelector(".scoreboard").after(el); }
  const e=state.events.find(x=>x.type!=="commentaire");
  if(!e || e.type!=="tirage"){ el.innerHTML=""; drawSeq=null; return; }
  if(drawSeq!==e.seq){ drawSeq=e.seq; drawAt = e.at || Date.now(); }
  const letters = [...e.rack].map(c=>`<span class="sl-t">${c==="*"?"?":esc(c)}</span>`).join("");
  el.innerHTML =
    '<div class="sl-draw" role="status" aria-live="polite">' +
      '<div class="sl-draw-head">' +
        '<span class="sl-draw-kicker">Tirage dévoilé — à vous de chercher</span>' +
        '<span class="sl-draw-clock" id="slTime"></span>' +
      '</div>' +
      '<div class="sl-draw-tiles">' + letters + '</div>' +
      '<div class="sl-draw-foot">Tirage de <b>' + esc(state.names[e.player]) + '</b> · mot tenu secret jusqu\'au coup</div>' +
    '</div>';
  tickDraw();
}
function tickDraw(){
  const t=$("slTime");
  if(t){ const n=Math.floor((Date.now()-drawAt)/1000); t.textContent=Math.floor(n/60)+":"+String(n%60).padStart(2,"0"); }
  if(window.__renderTirageStatus) window.__renderTirageStatus();   // compteur côté émetteur
}
setInterval(tickDraw,1000);
/* ================= Tirage publié sans le coup =================
   L'émetteur peut dévoiler les lettres d'un joueur AVANT son mot :
   la salle cherche, le mot reste secret jusqu'à l'envoi du coup. */
function sendTirage(){
  const player = state.formPlayer;
  const rack = $("rackInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  if(!rack){ invalidate($("rackInput")); toast("Saisissez d'abord le tirage : les lettres tirées par le joueur.","err"); return false; }
  if(!ensureStartedForSend()) return false;
  const pending = activePendingDraw();
  if(pending && pending.player===player && pending.rack===rack){
    toast(`Ce tirage déjà publié est encore en jeu : la salle cherche depuis ${fmtWait(pending.at)}.`,"ok");
    return false;
  }
  pushUndoSnapshot();
  const now = Date.now();
  state.racks[player] = rack;
  state.turn = player;
  state.seq++;
  state.pendingDraw = { player, rack, at: now };
  state.events.unshift({
    seq: state.seq, type:"tirage", player, rack, word:"", pos:"", dir: state.dir,
    score:0, bingo:false, comment:"", time: nowTime(), at: now,
    coupNo: state.events.filter(x=>x.type==="coup").length+1, contested:null, autoComment:"",
    clockAfter:{...state.clock},
    snapAfter: JSON.parse(JSON.stringify({board:state.board,scores:state.scores,racks:state.racks,
      sanctionTotals:state.sanctionTotals,matchEnded:state.matchEnded,lastCells:state.lastCells,lastMove:state.lastMove}))
  });
  renderAll();
  if(window.__pushState) window.__pushState("event");
  toast(`Tirage de ${state.names[player]} publié sans la solution : la salle peut chercher.`,"ok");
  return true;
}
/* Durée écoulée depuis un horodatage, en « 1:23 » */
function fmtWait(at){
  const n = Math.max(0, Math.floor((Date.now() - (at || Date.now()))/1000));
  return Math.floor(n/60) + ":" + String(n%60).padStart(2,"0");
}
/* Tirage déjà publié et pas encore résolu (ou null) */
function activePendingDraw(){
  const pd = state.pendingDraw;
  if(!pd) return null;
  const last = state.events.find(x=>x.type!=="commentaire");
  if(!last || last.type!=="tirage") return null;   // un envoi a suivi : la recherche est terminée
  return pd;
}
window.sendTirage = sendTirage;
function renderAll(animate=[]){
  renderBoard(animate); renderDraw(); renderPlayers(); renderBag(); renderLastMove(); renderFeed(); renderPhoneHistory(); updatePlacementUI();
  if(window.__renderTirageStatus) window.__renderTirageStatus();
  if(state.summaryOpen && summaryMode.type==="live") openSummary();
}

/* ================= Position et calcul automatique du score ================= */
function getPos(){
  const raw = $("posInput").value.replace(/\s+/g,"").toUpperCase();
  let m = raw.match(/^([A-O])(\d{1,2})$/);
  if(m) return {col: COLS.indexOf(m[1])+1, row: parseInt(m[2],10), label: m[1]+m[2]};
  m = raw.match(/^(\d{1,2})([A-O])$/);
  if(m) return {col: COLS.indexOf(m[2])+1, row: parseInt(m[1],10), label: m[2]+m[1]};
  return null;
}
function letterMultAt(r,c){ return isDL(r,c) ? 2 : isTL(r,c) ? 3 : 1; }

function computeMove(word, col, row, dir){
  const key = (rr,cc)=>rr+","+cc;
  const cells = []; let c = col, r = row;
  for(const ch of word){
    if(r<1 || r>15 || c<1 || c>15) return {valid:false, error:"Le mot dépasse les limites du plateau."};
    cells.push({r,c,ch});
    if(dir==="H") c++; else r++;
  }
  const placement = new Map(cells.map(x=>[key(x.r,x.c), x.ch]));
  for(const cell of cells){
    const ex = state.board[cell.r-1][cell.c-1];
    if(ex && ex!=="*" && cell.ch!=="*" && ex.toUpperCase()!==cell.ch.toUpperCase()){
      return {valid:false, error:`À ${COLS[cell.c-1]}${cell.r}, le plateau contient déjà « ${ex} » : votre mot propose « ${cell.ch} ». Vérifiez la position ou le mot avant l'envoi.`};
    }
  }
  const newCells = cells.filter(x=>!state.board[x.r-1][x.c-1]);
  if(newCells.length===0) return {valid:false, error:"Ce placement ne pose aucune nouvelle lettre."};

  /* segment réel du mot formé (prolongements éventuels sur le plateau) */
  const stepR = dir==="V" ? 1 : 0, stepC = dir==="H" ? 1 : 0;
  const segment = [...cells];
  let br = cells[0].r - stepR, bc = cells[0].c - stepC;
  while(br>=1 && br<=15 && bc>=1 && bc<=15 && state.board[br-1][bc-1]){
    segment.unshift({r:br, c:bc, ch:state.board[br-1][bc-1]}); br-=stepR; bc-=stepC;
  }
  const last = cells[cells.length-1];
  let fr = last.r + stepR, fc = last.c + stepC;
  while(fr>=1 && fr<=15 && fc>=1 && fc<=15 && state.board[fr-1][fc-1]){
    segment.push({r:fr, c:fc, ch:state.board[fr-1][fc-1]}); fr+=stepR; fc+=stepC;
  }
  if(segment.length<2) return {valid:false, error:"Un mot formé compte au moins deux lettres."};

  const boardEmpty = state.board.every(rowArr=>rowArr.every(v=>!v));
  if(boardEmpty && !segment.some(x=>x.r===8 && x.c===8)){
    return {valid:false, error:"Le premier mot doit recouvrir l'étoile centrale (case H8)."};
  }
  const perpR = dir==="H" ? 1 : 0, perpC = dir==="H" ? 0 : 1;
  const includesExisting = segment.some(x=>!!state.board[x.r-1][x.c-1]);
  const touchesExisting = newCells.some(x=>{
    const r1 = x.r-perpR, c1 = x.c-perpC, r2 = x.r+perpR, c2 = x.c+perpC;
    return !!((r1>=1&&r1<=15&&c1>=1&&c1<=15&&state.board[r1-1][c1-1]) || (r2>=1&&r2<=15&&c2>=1&&c2<=15&&state.board[r2-1][c2-1]));
  });
  if(!boardEmpty && !includesExisting && !touchesExisting){
    return {valid:false, error:"Ce mot n'est raccordé à aucun mot déjà placé. Choisissez une position qui croise ou prolonge le plateau."};
  }

  /* mot principal : primes de lettre puis de mot, uniquement pour les lettres nouvellement posées */
  let mainSum = 0, wordMult = 1;
  segment.forEach(x=>{
    const ex = state.board[x.r-1][x.c-1];
    if(ex){ mainSum += letterVal(ex); }
    else {
      mainSum += letterVal(x.ch) * letterMultAt(x.r,x.c);
      wordMult *= wordMultCell(x.r,x.c);
    }
  });
  const mainScore = mainSum * wordMult;

  /* mots croisés formés par les nouvelles lettres */
  const crosses = [];
  newCells.forEach(x=>{
    const run = [];
    let rr = x.r - perpR, cc = x.c - perpC; const back = [];
    while(rr>=1 && rr<=15 && cc>=1 && cc<=15 && (state.board[rr-1][cc-1] || placement.has(key(rr,cc)))){
      back.push({r:rr,c:cc}); rr-=perpR; cc-=perpC;
    }
    back.reverse(); run.push(...back);
    run.push({r:x.r, c:x.c});
    rr = x.r + perpR; cc = x.c + perpC;
    while(rr>=1 && rr<=15 && cc>=1 && cc<=15 && (state.board[rr-1][cc-1] || placement.has(key(rr,cc)))){
      run.push({r:rr,c:cc}); rr+=perpR; cc+=perpC;
    }
    if(run.length>=2){
      let sum = 0, mult = 1, letters = "";
      run.forEach(pos=>{
        if(pos.r===x.r && pos.c===x.c){
          sum += letterVal(x.ch) * letterMultAt(pos.r,pos.c);
          mult *= wordMultCell(pos.r,pos.c);
          letters += x.ch;
        } else {
          const ex = state.board[pos.r-1][pos.c-1] || placement.get(key(pos.r,pos.c)) || "*";
          sum += letterVal(ex); letters += ex;
        }
      });
      crosses.push({letters, score:sum*mult, label:COLS[x.c-1]+x.r});
    }
  });

  const crossTotal = crosses.reduce((s,x)=>s+x.score,0);
  const bingo = newCells.length===7;
  const total = mainScore + crossTotal + (bingo ? 50 : 0);
  const segLetters = segment.map(x=>{ const ex = state.board[x.r-1][x.c-1]; return ex || x.ch; }).join("");
  const s0 = segment[0], s1 = segment[segment.length-1];
  return {
    valid:true, total, mainScore, mainSum, wordMult, crosses, crossTotal, bingo,
    newCells, segmentCells:segment, segmentLetters:segLetters,
    startLabel:COLS[s0.c-1]+s0.r, endLabel:COLS[s1.c-1]+s1.r,
    needed:newCells.map(x=>x.ch)
  };
}
function rackMismatch(comp, rack){
  if(!rack) return false;
  const counts = {};
  rack.split("").forEach(ch=>counts[ch]=(counts[ch]||0)+1);
  for(const ch of comp.needed.map(c=>/[a-z]/.test(c)?"*":c)){
    if(counts[ch]>0) counts[ch]--; else return true;
  }
  return false;
}

/* Plateau miniature fidèle de l'émetteur */
function renderMiniBoard(){
  const p = getPos();
  const word = $("wordInput").value.trim().toUpperCase().replace(/[^A-Z*]/g,"");
  let comp = null;
  if(p && word){ const cc = computeMove(word, p.col, p.row, state.dir); if(cc.valid) comp = cc; }
  const ghost = new Map();
  if(comp) comp.newCells.forEach(x=>ghost.set(x.r+","+x.c, x.ch));

  let html = '<div class="axis"></div>' + COLS.map(l=>`<div class="axis">${l}</div>`).join("");
  for(let r=1;r<=15;r++){
    html += `<div class="axis">${r}</div>`;
    for(let c=1;c<=15;c++){
      const ex = state.board[r-1][c-1];
      const g = ghost.get(r+","+c);
      const sel = p && p.row===r && p.col===c;
      const cls = "mg-cell " + cellClass(r,c) + (sel?" sel":"") + (g!==undefined?" ghostcell":"");
      let inner = "";
      if(ex) inner = `<span class="mg-tile">${tileInner(ex)}</span>`;
      else if(g!==undefined) inner = `<span class="mg-ghost">${tileInner(g)}</span>`;
      html += `<button type="button" class="${cls}" data-r="${r}" data-c="${c}" aria-label="${COLS[c-1]}${r}">${inner}</button>`;
    }
  }
  $("miniBoard").innerHTML = html;
  $("posEcho").textContent = p ? p.label : "—";
  const hint = $("posHint");
  if(comp){
    hint.innerHTML = `<b>${esc(comp.segmentLetters)}</b> de <b>${comp.startLabel}</b> à <b>${comp.endLabel}</b> (${state.dir==="H"?"horizontal":"vertical"}) · ${comp.newCells.length} nouvelle(s) lettre(s)${comp.bingo?' · <b>Scrabble : +50 automatiques</b>':''}`;
  } else if(p && word){
    hint.textContent = "Placement impossible : corrigez la position ou le mot (détail dans le calcul ci-dessous).";
  } else if(p){
    hint.innerHTML = `Départ en <b>${p.label}</b>. Saisissez maintenant le mot joué.`;
  } else {
    hint.textContent = "Touchez la 1ère case du mot sur le plateau, ou tapez la position (ex : H8).";
  }
}

/* Panneau de calcul automatique */
function renderScorePanel(){
  const panel = $("scorePanel");
  const word = $("wordInput").value.trim().toUpperCase().replace(/[^A-Z*]/g,"");
  const p = getPos();
  if(!word || !p){
    panel.className = "auto-score";
    panel.innerHTML = `<div class="as-title">Score calculé automatiquement</div>
      <div class="as-line">Dès que le mot et sa 1<sup>ère</sup> case sont indiqués sur le plateau, l'application calcule le coup <b>selon sa position réelle</b> : valeurs des lettres, primes lettre ×2/×3 et mot ×2/×3 des cases nouvellement couvertes, mots croisés formés, et bonification <b>Scrabble +50</b> si les 7 lettres du chevalet sont posées en un coup. Aucun score à taper.</div>`;
    return;
  }
  const comp = computeMove(word, p.col, p.row, state.dir);
  if(!comp.valid){
    panel.className = "auto-score error";
    panel.innerHTML = `<div class="as-title">Placement impossible</div><div class="as-line">${esc(comp.error)}</div>`;
    return;
  }
  panel.className = "auto-score";
  const rack = $("rackInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  const mismatch = rackMismatch(comp, rack);
  let lines = `<div class="as-title">Score calculé automatiquement selon la position</div>`;
  lines += `<div class="as-line">Mot principal <b>${esc(comp.segmentLetters)}</b> (${comp.startLabel} → ${comp.endLabel}) : ${comp.mainSum} pts${comp.wordMult>1 ? ` × ${comp.wordMult} (prime${comp.wordMult===2?" de mot double":"s de mots"})` : ""} = <b>${comp.mainScore} pts</b></div>`;
  comp.crosses.forEach(x=>{
    lines += `<div class="as-line">Mot croisé <b>${esc(x.letters)}</b> en ${x.label} : <b>${x.score} pts</b></div>`;
  });
  if(comp.crosses.length===0) lines += `<div class="as-line">Aucun mot croisé formé.</div>`;
  if(comp.bingo) lines += `<div class="as-line"><span class="plus">Scrabble : les 7 lettres du chevalet sont posées en un coup → +50 pts automatiques.</span></div>`;
  if(mismatch) lines += `<div class="as-warn">Attention : une lettre du mot n'est pas dans le tirage saisi ci-dessus. Vérifiez le tirage ou le mot avant l'envoi (l'envoi reste possible).</div>`;
  lines += `<div class="as-total"><span class="lbl">Total du coup (auto)</span><span class="val">${comp.total}<small> pts</small></span></div>`;
  panel.innerHTML = lines;
}
function updatePlacementUI(){ renderMiniBoard(); renderScorePanel(); updateAutoCommentPreview(); }

/* ================= Change : lettres changées + nombre ================= */
function getChangedLetters(){ return $("changedLettersInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7); }
function renderChangedPreview(){
  const v = getChangedLetters(); const el = $("changedPreview");
  if(!v){ el.innerHTML = '<span class="rack-empty"></span>'.repeat(7); return; }
  el.innerHTML = v.split("").map(ch=>`<span class="rack-tile">${tileInner(ch)}</span>`).join("")
    + '<span class="rack-empty"></span>'.repeat(7 - v.length);
}
function updateChangedUI(){
  const letters = getChangedLetters();
  $("changedCountVal").textContent = state.changedCount===1 ? "1 lettre" : `${state.changedCount} lettres`;
  renderChangedPreview();
  const hint = $("changeHint");
  const rack = $("rackInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  let mismatchLetters = false;
  if(rack && letters){
    const counts = {};
    rack.split("").forEach(ch=>counts[ch]=(counts[ch]||0)+1);
    mismatchLetters = letters.split("").some(ch=>{ if(counts[ch]>0){ counts[ch]--; return false; } return true; });
  }
  if(letters && letters.length!==state.changedCount){
    hint.className = "pos-hint warn";
    hint.textContent = `Attention : ${letters.length} lettre(s) saisie(s) pour ${state.changedCount} lettre(s) annoncée(s). Alignez le nombre ou les lettres avant l'envoi.`;
  } else if(mismatchLetters){
    hint.className = "pos-hint warn";
    hint.textContent = "Attention : une des lettres changées n'est pas dans le tirage saisi ci-dessus. Vérifiez (l'envoi reste possible).";
  } else {
    hint.className = "pos-hint";
    hint.innerHTML = "Tapez les lettres changées : le nombre se règle automatiquement. Vous pouvez aussi ajuster le nombre avec + / − et préciser les lettres correspondantes.";
  }
  updateAutoCommentPreview();
}
function setChangedCount(n){
  state.changedCount = Math.max(1, Math.min(7, n));
  updateChangedUI();
}

/* ================= Commentaires automatiques prédéfinis (par action) ================= */
function buildAutoComment(type, player, extra){
  extra = extra || {};
  const name = state.names[player] || player, other = state.names[player==="A"?"B":"A"] || "l'adversaire";
  if(type==="coup"){
    const c = extra.comp;
    if(c) return `${name} joue ${c.segmentLetters} en ${c.startLabel} (+${c.total} pts)${c.bingo?" — Scrabble (+50) !":""}.`;
    if(extra.word) return `${name} joue ${extra.word}.`;
    return `${name} joue un mot.`;
  }
  if(type==="passe") return `${name} passe son tour sans jouer.`;
  if(type==="change"){
    const letters = extra.changedLetters || "";
    const n = extra.changedCount || letters.length || 1;
    return letters
      ? `${name} change ${n} lettre${n>1?"s":""} (${letters}) et rend la main à ${other}.`
      : `${name} effectue un change de ${n} lettre${n>1?"s":""}.`;
  }
  if(type==="contestation"){
    const author = state.names[extra.author] || other;
    const word = extra.contestedWord || "le mot contesté";
    if(extra.outcome==="all_refuses") return `Contestation par ${name} du mot ${word} de ${author} : mot non admis, ${author} reprend ses lettres et le coup est annulé.`;
    if(extra.outcome==="mixte") return `Contestation par ${name} du mot ${word} de ${author} : décision mixte, coup annulé et ${name} perd ${(extra.wrongCount||1)*5} pts.`;
    return `Contestation par ${name} du mot ${word} de ${author} : mot admis, ${name} perd ${(extra.wrongCount||1)*5} pts.`;
  }
  if(type==="sanction"){
    if(extra.effect==="matchLost") return `${name} perd le match sur décision arbitrale.`;
    if(extra.effect==="exclusion") return `${name} est exclu du tournoi par le directeur de tournoi.`;
    if(extra.effect==="annul") return `${name} voit son dernier coup annulé par l'arbitre.`;
    if(extra.sanctionPoints) return `${name} écope de ${extra.sanctionPoints} pts (${extra.sanctionLabel||"sanction"}).`;
    return `${name} : ${extra.sanctionLabel||"décision de l'arbitre"}.`;
  }
  return "";
}
function previewExtra(){
  const p = state.formPlayer, other = p==="A" ? "B" : "A";
  if(state.formType==="coup"){
    const word = $("wordInput").value.trim().toUpperCase().replace(/[^A-Z*]/g,"");
    const pos = getPos();
    let comp = null;
    if(word && pos){ const cc = computeMove(word, pos.col, pos.row, state.dir); if(cc.valid) comp = cc; }
    return {comp, word};
  }
  if(state.formType==="change") return {changedLetters:getChangedLetters(), changedCount:state.changedCount};
  if(state.formType==="contestation") return {author: state.lastMove ? state.lastMove.player : other, outcome:state.contestOutcome, wrongCount:state.contestWrong, contestedWord: state.lastMove ? state.lastMove.word : "le mot contesté"};
  if(state.formType==="sanction"){
    const e = sanctionById(state.sanctionId);
    return e ? {sanctionLabel:e.label, sanctionPoints: e.effect==="points" ? e.points*(e.perUnit?state.sanctionQty:1) : 0, effect:e.effect} : {};
  }
  return {};
}
function updateAutoCommentPreview(){
  const el = $("autoCommentText");
  if(!el) return;
  if(state.formType==="commentaire"){ el.textContent = "Aucun commentaire automatique : votre remarque libre ci-dessous sera envoyée telle quelle."; return; }
  el.textContent = "« " + buildAutoComment(state.formType, state.formPlayer, previewExtra()) + " »";
}

/* ================= Aperçu du tirage (émetteur) ================= */
function renderRackPreview(){
  const v = $("rackInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  const el = $("rackPreview");
  if(!v){ el.innerHTML = '<span class="rack-empty"></span>'.repeat(7); return; }
  el.innerHTML = v.split("").map(ch=>`<span class="rack-tile">${tileInner(ch)}</span>`).join("")
    + '<span class="rack-empty"></span>'.repeat(7 - v.length);
}

/* ================= Contrôles du formulaire ================= */
const PLAYER_LABELS = {coup:"Qui joue ?", contestation:"Qui conteste ?", sanction:"Joueur sanctionné", change:"Qui change ?", passe:"Qui passe ?", commentaire:"Qui est concerné ?"};
const SEND_LABELS = {coup:"Envoyer le coup aux spectateurs", contestation:"Envoyer la décision aux spectateurs", sanction:"Envoyer la sanction aux spectateurs", change:"Envoyer le « JE CHANGE » aux spectateurs", passe:"Envoyer le « JE PASSE »", commentaire:"Envoyer le commentaire aux spectateurs"};
function setFormPlayer(p){
  state.formPlayer = p;
  $("playerBtnA").className = "player-btn" + (p==="A" ? " active-a" : "");
  $("playerBtnB").className = "player-btn" + (p==="B" ? " active-b" : "");
  if(state.formType==="sanction") updateSanctionUI(false);
  updateAutoCommentPreview();
}
function setType(t){
  state.formType = t;
  document.querySelectorAll("#typePills .type-pill").forEach(b=>b.classList.toggle("active", b.dataset.type===t));
  $("coupFields").style.display = t==="coup" ? "" : "none";
  $("contestFields").style.display = t==="contestation" ? "" : "none";
  $("sanctionFields").style.display = t==="sanction" ? "" : "none";
  $("changeFields").style.display = t==="change" ? "" : "none";
  $("playerToggleLabel").textContent = PLAYER_LABELS[t] || "Qui est concerné ?";
  $("sendText").textContent = SEND_LABELS[t] || "Envoyer aux spectateurs";
  const isDecision = (t==="contestation" || t==="sanction");
  $("commentLabel").textContent = isDecision ? "Raison de la décision — affichée aux spectateurs *" : "Commentaire (optionnel)";
  $("commentInput").placeholder = t==="sanction"
    ? "Raison précise affichée aux spectateurs : ex. « Pendule actionnée alors que le plateau n'était pas intégralement tourné vers l'adversaire (§3.1.4) »…"
    : t==="contestation"
    ? "Raison précise affichée aux spectateurs : ex. « Après vérification dans l'ODS en vigueur, le mot est admis : contestation à tort (§3.5.3) »…"
    : "Ex : « L'arbitre confirme le mot après vérification dans l'ODS… »";
  if(t==="sanction" && !$("commentInput").value.trim()) updateSanctionUI(true);
  updateAutoCommentPreview();
}
function setDir(d){
  state.dir = d;
  $("dirH").classList.toggle("active", d==="H");
  $("dirV").classList.toggle("active", d==="V");
  updatePlacementUI();
}
function updateContestUI(){
  document.querySelectorAll("#outcomeList .outcome-btn").forEach(b=>b.classList.toggle("active", b.dataset.outcome===state.contestOutcome));
  $("contestWrongRow").style.display = state.contestOutcome==="all_refuses" ? "none" : "";
  $("contestWrongVal").textContent = `${state.contestWrong} mot(s) × −5 pts`;
  updateAutoCommentPreview();
}
function setContestOutcome(o){ state.contestOutcome = o; updateContestUI(); }
function setContestWrong(n){
  state.contestWrong = Math.max(1, Math.min(5, n));
  updateContestUI();
}
function buildSanctionSelect(){
  const sel = $("sanctionSelect");
  let html = "", inGroup = false;
  SANCTIONS.forEach(e=>{
    if(e.group){
      if(inGroup) html += "</optgroup>";
      html += `<optgroup label="${esc(e.group)}">`; inGroup = true;
    } else {
      html += `<option value="${e.id}">${esc(e.label)}</option>`;
    }
  });
  if(inGroup) html += "</optgroup>";
  sel.innerHTML = html;
  sel.value = state.sanctionId;
}
function setSanctionQty(n){
  state.sanctionQty = Math.max(1, Math.min(7, n));
  updateSanctionUI(false);
}
function updateSanctionUI(fillReason){
  const entry = sanctionById(state.sanctionId);
  if(!entry) return;
  $("sanctionSelect").value = entry.id;
  $("sanctionRef").textContent = "Référence : " + entry.ref + ".";
  const qtyRow = $("sanctionQtyRow");
  if(entry.perUnit){
    qtyRow.style.display = "";
    $("sanctionQtyLabel").textContent = "Nombre de " + (entry.unit || "éléments");
    $("sanctionQtyVal").textContent = `${state.sanctionQty} × ${entry.points} pts`;
  } else qtyRow.style.display = "none";
  const prev = $("sanctionPointsPreview");
  const who = state.names[state.formPlayer];
  if(entry.effect==="points"){
    const total = entry.points * (entry.perUnit ? state.sanctionQty : 1);
    prev.className = "sanction-effect";
    prev.textContent = `À envoyer : ${total} pts pour ${who}${entry.perUnit ? ` (${state.sanctionQty} × ${entry.points} pts)` : ""}. La pénalité sera déduite de son cumul, devant les spectateurs.`;
  } else if(entry.effect==="annul"){
    prev.className = "sanction-effect";
    prev.textContent = `À envoyer : le dernier coup de ${who} sera annulé (lettres retirées de la grille des spectateurs, score du coup retiré du cumul), sans pénalité de points supplémentaire.`;
  } else if(entry.effect==="matchLost"){
    prev.className = "sanction-effect";
    prev.textContent = entry.gap100
      ? `À envoyer : ${who} est déclaré perdant par 100 points d'écart. La fin de partie sera affichée aux spectateurs.`
      : `À envoyer : ${who} perd le match sur décision arbitrale. La fin de partie sera affichée aux spectateurs.`;
  } else if(entry.effect==="exclusion"){
    prev.className = "sanction-effect";
    prev.textContent = `À envoyer : ${who} est exclu du tournoi par le directeur de tournoi. La fin de partie sera affichée aux spectateurs.`;
  } else if(entry.effect==="abandon" || entry.effect==="abandonZero" || entry.effect==="forfait"){
    prev.className = "sanction-effect";
    prev.textContent = `À envoyer : fin de partie — ${who} s'incline (${entry.label}).`;
  } else {
    prev.className = "sanction-effect info";
    prev.textContent = `À envoyer : décision enregistrée et affichée aux spectateurs, sans déduction de points (joueur concerné : ${who}).`;
  }
  if(fillReason) $("commentInput").value = entry.reason;
  updateAutoCommentPreview();
}
function fillForm(step){
  setFormPlayer(step.player); setType(step.type);
  if(step.dir) setDir(step.dir);
  if(step.outcome) setContestOutcome(step.outcome);
  if(step.wrongCount) setContestWrong(step.wrongCount);
  if(step.sanctionId){
    state.sanctionId = step.sanctionId;
    state.sanctionQty = step.sanctionQty || 1;
    updateSanctionUI(false);
  }
  if(step.changedLetters!==undefined || step.changedCount!==undefined){
    $("changedLettersInput").value = step.changedLetters || "";
    state.changedCount = Math.max(1, Math.min(7, step.changedCount || (step.changedLetters ? step.changedLetters.length : 1)));
    updateChangedUI();
  } else {
    $("changedLettersInput").value = ""; state.changedCount = 1; updateChangedUI();
  }
  $("rackInput").value = step.rack || "";
  $("wordInput").value = step.word || "";
  $("posInput").value = step.pos || "";
  $("commentInput").value = step.comment || "";
  document.querySelectorAll(".big-input,.comment-box").forEach(i=>i.classList.remove("invalid"));
  renderRackPreview(); updatePlacementUI();
}

/* ================= Retour en arrière (annulations successives) =================
   Avant chaque envoi réussi, on conserve un instantané complet de la partie.
   « Annuler » restaure l'instantané précédent : grille, scores, chevalets,
   pénalités, fin de partie, tour et fil reviennent exactement en arrière.
   Pile illimitée : on peut revenir autant de fois qu'on le souhaite. */
let undoStack = [];
function snapshotGameState(){
  return JSON.stringify({
    board:state.board, scores:state.scores, racks:state.racks,
    sanctionTotals:state.sanctionTotals, matchEnded:state.matchEnded,
    turn:state.turn, events:state.events, seq:state.seq,
    lastCells:state.lastCells, lastMove:state.lastMove,
    started:state.started, matchName:state.matchName, startFirst:state.startFirst,
    clockPresetMin:state.clockPresetMin, clockTotalSec:state.clockTotalSec,
    clock:state.clock, clockPaused:state.clockPaused, clockExpired:state.clockExpired,
    showClocks:state.showClocks, clockAutoRun:state.clockAutoRun, archivedId:state.archivedId,
    pendingDraw:state.pendingDraw || null
  });
}
function pushUndoSnapshot(){
  undoStack.push(snapshotGameState());
  updateUndoButton();
}
function updateUndoButton(){
  const b = $("undoBtn");
  if(!b) return;
  const n = undoStack.length;
  b.disabled = (n===0 || state.demoRunning);
  $("undoBtnText").textContent = n===0
    ? "Annuler le dernier envoi (aucun pour le moment)"
    : (n===1 ? "Annuler le dernier envoi — 1 retour possible" : `Annuler le dernier envoi — ${n} retours possibles`);
}
function describeRemovedEvent(e){
  if(!e) return "le dernier envoi";
  const who = state.names[e.player] || e.player;
  switch(e.type){
    case "coup": return `le coup « ${e.word} » (+${e.score} pts) de ${who}`;
    case "change": return `le change ${e.changedLetters||""} de ${who}`;
    case "passe": return `le « JE PASSE » de ${who}`;
    case "contestation": return `la contestation de ${who}`;
    case "sanction": return `la sanction contre ${who}${e.sanctionPoints ? ` (${e.sanctionPoints} pts)` : ""}`;
    case "commentaire": return `le commentaire de ${who}`;
    default: return `l'envoi de ${who}`;
  }
}
function showCorrectionBanner(removed){
  const b = $("correctionBanner");
  if(!b) return;
  b.innerHTML = `<b>Correction de l'émetteur :</b> retour à l'état avant ${esc(describeRemovedEvent(removed))}. La grille, les chevalets, les scores et les temps du chronomètre ont été recalculés — l'envoi annulé ne figure plus dans le fil.`;
  b.style.display = "";
}
function hideCorrectionBanner(){
  const b = $("correctionBanner");
  if(b){ b.style.display = "none"; b.innerHTML = ""; }
}
function undoLast(){
  if(state.demoRunning) return;
  if(!undoStack.length){
    toast("Aucun envoi à annuler pour le moment.", "err");
    return;
  }
  const removed = state.events[0] || null;
  const snap = JSON.parse(undoStack.pop());
  state.board = snap.board; state.scores = snap.scores; state.racks = snap.racks;
  state.sanctionTotals = snap.sanctionTotals; state.matchEnded = snap.matchEnded;
  state.turn = snap.turn; state.events = snap.events; state.seq = snap.seq;
  state.lastCells = snap.lastCells; state.lastMove = snap.lastMove;
  state.started = snap.started; state.matchName = snap.matchName; state.startFirst = snap.startFirst;
  state.clockPresetMin = snap.clockPresetMin; state.clockTotalSec = snap.clockTotalSec;
  state.clock = snap.clock; state.clockPaused = snap.clockPaused; state.clockExpired = snap.clockExpired;
  state.showClocks = snap.showClocks; state.clockAutoRun = snap.clockAutoRun; state.archivedId = snap.archivedId;
  state.pendingDraw = snap.pendingDraw || null;
  state.clockLastTick = Date.now();
  renderSetupUI(); setSetupOpen(!state.started);
  /* Le formulaire repart vide, sur le joueur concerné par l'envoi annulé (pour le corriger) */
  $("wordInput").value = ""; $("posInput").value = "";
  $("commentInput").value = ""; $("rackInput").value = "";
  $("changedLettersInput").value = ""; state.changedCount = 1;
  if(removed && removed.player) setFormPlayer(removed.player);
  renderRackPreview(); updateChangedUI();
  renderAll();
  updateUndoButton();
  $("lastUpdate").innerHTML = `Correction à <b>${nowTime()}</b> · retour avant l'envoi annulé`;
  showCorrectionBanner(removed);
  toast(`Envoi annulé : ${describeRemovedEvent(removed)} retiré — les spectateurs voient la correction.`, "ok");
  if(window.__pushState) window.__pushState("undo");
}

/* ================= Annulation d'un coup (contestation) ================= */
function annulLastMove(){
  const m = state.lastMove;
  if(!m || m.annulled) return null;
  state.scores[m.player] -= m.score;
  const played = [];
  (m.newCells || []).forEach(k=>{
    const [r,c] = k.split(",").map(Number);
    const ch = state.board[r-1][c-1];
    if(ch) played.push(ch);
    state.board[r-1][c-1] = null;
  });
  /* L'auteur reprend ses lettres : elles reviennent sur son chevalet (reliquat), pas dans le sac */
  if(played.length) state.racks[m.player] = (state.racks[m.player]||"") + played.join("");
  m.annulled = true;
  state.lastCells = [];
  return m;
}

/* ================= Envoi d'un événement ================= */
function invalidate(el){ el.classList.add("invalid"); setTimeout(()=>el.classList.remove("invalid"), 1800); if(el.focus) el.focus(); }

function sendCurrent(){
  const type = state.formType, player = state.formPlayer;
  const rack = $("rackInput").value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  const comment = $("commentInput").value.trim();
  const word = jokerWord();
  const animateKeys = [];
  let evExtra = {};
  let autoExtra = {};
  let undoPushed = false;
  const ensureUndoSnapshot = ()=>{ if(!undoPushed){ pushUndoSnapshot(); undoPushed = true; } };
  let successMsg = "Envoyé — les spectateurs le voient à l'instant.";

  if((type==="contestation" || type==="sanction") && comment.length<5){
    invalidate($("commentInput"));
    toast("Précisez la raison exacte : la sanction et son motif seront affichés aux spectateurs.", "err");
    return false;
  }

  /* Premier envoi sans passage par « Démarrer la partie » : on démarre avec la configuration de la barre de démarrage */
  if(!ensureStartedForSend()) return false;

  if(type==="coup"){
    if(word.length<2){ invalidate($("wordInput")); toast("Indiquez le mot joué avant d'envoyer.", "err"); return false; }
    const p = getPos();
    if(!p){ invalidate($("posInput")); toast("Touchez la première case du mot sur le plateau miniature.", "err"); return false; }
    const comp = computeMove(word, p.col, p.row, state.dir);
    if(!comp.valid){ invalidate($("posInput")); toast(comp.error, "err"); return false; }
    autoExtra.comp = comp;
    ensureUndoSnapshot();
    comp.newCells.forEach(x=>{ state.board[x.r-1][x.c-1] = x.ch; animateKeys.push(x.r+","+x.c); });
    state.scores[player] += comp.total;
    state.lastCells = comp.segmentCells.map(x=>x.r+","+x.c);
    state.lastMove = {
      player, word:comp.segmentLetters, pos:comp.startLabel, dir:state.dir,
      score:comp.total, bingo:comp.bingo, contested:null, contestOutcome:null, annulled:false,
      newCells:comp.newCells.map(x=>x.r+","+x.c)
    };
    state.turn = player==="A" ? "B" : "A";
    evExtra = {word:comp.segmentLetters, pos:comp.startLabel, score:comp.total, bingo:comp.bingo, crossWords:(comp.crosses||[]).map(x=>x.letters)};
    successMsg = `« ${comp.segmentLetters} » (+${comp.total} pts, calculés automatiquement selon la position) envoyé aux spectateurs.`;
  }

  if(type==="contestation"){
    const lastCoup = [...state.events].reverse().find(e=>e.type==="coup");
    if(!state.lastMove || state.lastMove.annulled || !lastCoup){
      toast("Aucun coup à contester pour le moment.", "err"); return false;
    }
    const author = state.lastMove.player;
    if(author===player){
      toast("Le contestataire doit être l'adversaire de l'auteur du coup : changez le joueur choisi ci-dessus.", "err"); return false;
    }
    ensureUndoSnapshot();
    const outcome = state.contestOutcome, wrong = state.contestWrong;
    let pts = 0;
    if(outcome==="all_admis"){
      pts = -5 * wrong;
      state.scores[player] += pts; state.sanctionTotals[player] += pts;
      state.lastMove.contested = "admis"; state.lastMove.contestOutcome = outcome;
      lastCoup.contested = "admis"; lastCoup.contestOutcome = outcome;
      successMsg = `Contestation tranchée : mots admis — ${state.names[player]} ${pts} pts (mot(s) contesté(s) à tort). Motif affiché aux spectateurs.`;
    } else {
      annulLastMove();
      lastCoup.annulled = true;
      const code = outcome==="all_refuses" ? "non admis" : "mixte";
      state.lastMove.contested = code; state.lastMove.contestOutcome = outcome;
      lastCoup.contested = code; lastCoup.contestOutcome = outcome;
      if(outcome==="mixte"){
        pts = -5 * wrong;
        state.scores[player] += pts; state.sanctionTotals[player] += pts;
      }
      successMsg = outcome==="all_refuses"
        ? `Contestation tranchée : mots non admis — coup annulé, retiré de la grille des spectateurs. Motif affiché.`
        : `Décision mixte : coup annulé, et ${state.names[player]} ${pts} pts pour le(s) mot(s) admis contesté(s) à tort. Motif affiché.`;
    }
    state.turn = player;
    evExtra = {author, outcome, wrongCount:wrong, sanctionPoints:pts, contestedWord: state.lastMove ? state.lastMove.word : ""};
    autoExtra = {author, outcome, wrongCount:wrong, contestedWord: evExtra.contestedWord};
  }

  if(type==="sanction"){
    const entry = sanctionById(state.sanctionId);
    if(!entry){ toast("Choisissez le motif réglementaire de la sanction dans la liste.", "err"); return false; }
    let pts = 0;
    if(entry.effect==="points"){
      ensureUndoSnapshot();
      pts = entry.points * (entry.perUnit ? state.sanctionQty : 1);
      state.scores[player] += pts; state.sanctionTotals[player] += pts;
    }
    if(entry.effect==="annul"){
      if(!state.lastMove || state.lastMove.annulled || state.lastMove.player!==player){
        toast("Ce motif annule le coup du joueur sanctionné : il doit être l'auteur du dernier coup joué.", "err"); return false;
      }
      ensureUndoSnapshot();
      const lc = [...state.events].reverse().find(e=>e.type==="coup");
      annulLastMove(); if(lc) lc.annulled = true;
    }
    if(["matchLost","exclusion","abandon","abandonZero","forfait"].includes(entry.effect)){
      ensureUndoSnapshot();
      state.matchEnded = {kind:entry.effect, loser:player, winner:player==="A"?"B":"A", label:entry.label, reason:comment, gap100:!!entry.gap100};
    }
    evExtra = {sanctionId:entry.id, sanctionLabel:entry.label, sanctionRef:entry.ref, sanctionPoints:pts,
               qty:entry.perUnit ? state.sanctionQty : 1, perUnit:!!entry.perUnit, effect:entry.effect};
    autoExtra = {sanctionLabel:entry.label, sanctionPoints:pts, effect:entry.effect};
    successMsg = pts
      ? `Sanction envoyée : ${pts} pts pour ${state.names[player]} — motif affiché aux spectateurs.`
      : `Sanction envoyée (${entry.label}) — motif affiché aux spectateurs.`;
  }

  if(type==="change"){
    const changedLetters = getChangedLetters();
    const changedCount = state.changedCount;
    if(!changedLetters){
      invalidate($("changedLettersInput"));
      toast("Précisez les lettres changées (étape 3) avant d'envoyer le change.", "err"); return false;
    }
    if(changedLetters.length!==changedCount){
      toast(`Nombre incohérent : ${changedCount} lettre(s) annoncée(s) mais ${changedLetters.length} lettre(s) saisie(s). Alignez le nombre et les lettres.`, "err"); return false;
    }
    ensureUndoSnapshot();
    evExtra = {changedLetters, changedCount};
    autoExtra = {changedLetters, changedCount};
    successMsg = `Change envoyé : ${state.names[player]} change ${changedCount} lettre(s) (${changedLetters}) — les spectateurs voient le nombre et les lettres.`;
  }

  ensureUndoSnapshot();

  /* Le tirage publié avant le coup : on mesure combien de temps la salle a cherché,
     puis la recherche est close (coup, change ou passe). */
  const waiting = state.pendingDraw;
  if(waiting && waiting.player===player && (type==="coup" || type==="change" || type==="passe")){
    evExtra.drawWaitSec = Math.max(0, Math.round((Date.now() - waiting.at)/1000));
    evExtra.drawRack = waiting.rack;
    state.pendingDraw = null;
  }

  if(type==="change" || type==="passe"){ state.turn = player==="A" ? "B" : "A"; }
  /* Si le temps (indicatif) du joueur qui vient de jouer était écoulé, le chrono repart pour le nouveau joueur à jouer */
  if(state.clockExpired && state.turn!==state.clockExpired && !state.matchEnded){
    state.clockPaused = false; state.clockLastTick = Date.now();
  }
  /* Chevalet spectateur : seul le reliquat tenu après l'action reste affiché
     (lettres jouées retirées du tirage ; lettres changées rendues au sac, donc retirées du chevalet).
     Le tirage complet reste visible dans le fil de l'événement. */
  if(type==="coup"){
    const needed = autoExtra.comp ? autoExtra.comp.needed : [];
    state.racks[player] = removeLetters(rack || state.racks[player] || "", needed);
  } else if(type==="change"){
    state.racks[player] = removeLetters(rack || state.racks[player] || "", evExtra.changedLetters || getChangedLetters());
  } else if(rack){
    state.racks[player] = rack;
  }

  const coupNo = state.events.filter(e=>e.type==="coup").length + (type==="coup" ? 1 : 0);
  state.seq++;
  state.events.unshift(Object.assign({
    seq:state.seq, type, player, rack: type==="commentaire" ? "" : rack,
    word:"", pos:"", dir:state.dir, score:0, bingo:false,
    comment, time:nowTime(), coupNo, contested:null,
    autoComment: type==="commentaire" ? "" : buildAutoComment(type, player, autoExtra),
    clockAfter:{...state.clock},
    snapAfter: JSON.parse(JSON.stringify({board:state.board, scores:state.scores, racks:state.racks, sanctionTotals:state.sanctionTotals, matchEnded:state.matchEnded, lastCells:state.lastCells, names:state.names, matchName:state.matchName}))
  }, evExtra));

  renderAll(animateKeys);
  if(type==="sanction" && state.matchEnded && !state.archivedId){
    archiveCurrentMatch(true);
    successMsg += " Résumé de la partie archivé automatiquement (voir 🗂️ Archives).";
  }
  $("lastUpdate").innerHTML = `Mis à jour à <b>${nowTime()}</b> · ${state.events.length} événement(s)`;
  hideCorrectionBanner();
  if(window.__pushState) window.__pushState("event");
  toast(successMsg, "ok");

  $("wordInput").value = ""; $("posInput").value = "";
  $("commentInput").value = ""; $("rackInput").value = "";
  $("changedLettersInput").value = ""; state.changedCount = 1;
  renderRackPreview(); updateChangedUI(); updatePlacementUI();
  if(type==="coup" || type==="change" || type==="passe") setFormPlayer(state.turn);
  $("phoneBody").scrollTop = 0;
  return true;
}

/* ================= Partie d'exemple ================= */
const DEMO_STEPS = [
  {player:"A", type:"coup", rack:"TABLESA", word:"TABLES", pos:"H8", dir:"H",
   comment:"Ouverture de la finale : TABLES recouvre l'étoile centrale. Le score est calculé automatiquement selon la position."},
  {player:"B", type:"coup", rack:"ABRIEON", word:"ABRI", pos:"J7", dir:"V",
   comment:"ABRI s'appuie sur le B de TABLES et le I tombe sur une case lettre triple."},
  {player:"B", type:"sanction", sanctionId:"pendule", sanctionQty:1,
   comment:"Pendule actionnée alors que le plateau n'était pas intégralement tourné vers l'adversaire : pénalité de 5 points (§3.1.4)."},
  {player:"A", type:"coup", rack:"CRIERES", word:"CRIER", pos:"H10", dir:"H",
   comment:"CRIER croise ABRI au niveau du I."},
  {player:"B", type:"coup", rack:"ERREDUL", word:"ERRER", pos:"L8", dir:"V",
   comment:"B joue ERRER dans la colonne L, en s'appuyant sur le E de TABLES et le R de CRIER."},
  {player:"A", type:"contestation", outcome:"all_admis", wrongCount:1,
   comment:"A conteste ERRER (« JE CONTESTE »). Après vérification dans l'ODS en vigueur, le mot est admis : A, contestataire à tort, est pénalisé de 5 points (§3.5.3)."},
  {player:"A", type:"tirage", rack:"MURMUES",
   comment:"Le tirage de A est publié seul : la salle peut chercher avant de connaître le mot."},
  {player:"A", type:"coup", rack:"MURMUES", word:"MURMURE", pos:"G12", dir:"H",
   comment:"MURMURE croise le R final d'ERRER en L12 ; le U en H12 bénéficie d'une case lettre double."},
  {player:"B", type:"coup", rack:"PEEASTN", word:"EPEE", pos:"M12", dir:"V",
   comment:"EPEE descend dans la colonne M à partir du E final de MURMURE."},
  {player:"A", type:"commentaire",
   comment:"Fin de la séquence d'exemple. Pendant une vraie finale, l'émetteur continuerait ainsi, coup après coup — avec, si besoin, la sanction exacte et son motif affichés aux spectateurs."}
];
function setDemoLock(locked){
  document.querySelectorAll(".player-btn,.type-pill,.sens-btn,.demo-lock,.clock-pill,.first-btn").forEach(b=>b.disabled = locked);
  $("sendBtn").disabled = locked;
  $("startMatchBtn").disabled = locked;
  $("swapPositionsBtn").disabled = locked;
  updateUndoButton();
  renderClocks();
}
async function runDemo(){
  const myId = ++state.demoId;
  /* La partie d'exemple repart d'une grille vierge, avec la configuration de la barre de démarrage */
  if(state.events.length){
    const cfg = readSetupConfig();
    if(cfg) applyConfigToState(cfg, true);
  } else {
    ensureStartedForSend();
  }
  state.demoRunning = true;
  renderClocks();
  const btn = $("demoBtn");
  btn.textContent = "■ Arrêter la démo"; btn.classList.add("running");
  setDemoLock(true);
  for(const step of DEMO_STEPS){
    if(state.demoId !== myId) break;
    fillForm(step);
    $("phoneBody").scrollTop = 0;
    await sleep(1350);
    if(state.demoId !== myId) break;
    if(step.type==="tirage"){
      sendTirage();
      await sleep(3600);          // on laisse le temps de voir les lettres arriver
      continue;
    }
    sendCurrent();
    await sleep(2100);
  }
  if(state.demoId === myId){
    state.demoRunning = false;
    btn.textContent = "▶ Lancer une partie d'exemple (finale fictive)";
    btn.classList.remove("running");
    setDemoLock(false);
    toast("Partie d'exemple terminée — à vous de jouer dans le téléphone !", "ok");
  }
}
function stopDemoUI(){
  state.demoRunning = false;
  const btn = $("demoBtn");
  btn.textContent = "▶ Lancer une partie d'exemple (finale fictive)";
  btn.classList.remove("running");
  setDemoLock(false);
}

/* ================= Réinitialisation ================= */
function resetAll(){
  state.demoId++;
  const keep = {names:{...state.names}, matchName:state.matchName, clockPresetMin:state.clockPresetMin,
                showClocks:state.showClocks, clockAutoRun:state.clockAutoRun};
  state = freshState();
  state.names = keep.names; state.matchName = keep.matchName; state.clockPresetMin = keep.clockPresetMin;
  state.clockTotalSec = keep.clockPresetMin*60;
  state.clock = {A:state.clockTotalSec, B:state.clockTotalSec};
  state.showClocks = keep.showClocks; state.clockAutoRun = keep.clockAutoRun;
  undoStack = [];
  hideCorrectionBanner();
  stopDemoUI();
  updateUndoButton();
  renderSetupUI(); setSetupOpen(true);
  $("lastUpdate").textContent = "En attente du coup d'envoi — réglez la partie dans la barre de démarrage, puis « Démarrer la partie ».";
  ensureClockTimer();
  buildSanctionSelect();
  setContestOutcome("all_admis");
  setFormPlayer("A"); setType("coup"); setDir("H");
  fillForm(DEMO_STEPS[0]);
  setFormPlayer("A"); setType("coup");
  renderAll();
  toast("Partie réinitialisée (noms, nom de partie et durée du chronomètre conservés). Le premier coup d'exemple est pré-rempli : « Démarrer la partie » puis envoyez, ou lancez la partie d'exemple.");
  if(window.__pushState) window.__pushState("reset");
}

/* ================= Archives des parties =================
   Format d'archive complet et autonome (plateau, coups avec mots croisés,
   scores, chevalets, temps) : il peut être relu à tout moment et exporté en
   JSON. Dans la version connectée, le même contenu sera conservé côté
   serveur avec un lien pérenne par partie. Ici (maquette sans serveur), les
   archives vivent dans le navigateur (localStorage), avec repli en mémoire
   et export/import de fichiers pour ne rien perdre. */
const ARCHIVE_KEY = "scrabbleLiveArchives.v1";
let memoryArchives = null;
let serverArchivesCache = null;
let archivesStorageCache = null;
function archivesStorageOK(){
  if(archivesStorageCache!==null) return archivesStorageCache;
  try{ localStorage.setItem("__scrabbleLiveTest","1"); localStorage.removeItem("__scrabbleLiveTest"); archivesStorageCache=true; }
  catch(e){ archivesStorageCache=false; }
  return archivesStorageCache;
}
function loadArchives(){
  if(window.__connectedMode) return serverArchivesCache || [];
  if(!archivesStorageOK()){ if(!memoryArchives) memoryArchives=[]; return memoryArchives; }
  try{
    const arr = JSON.parse(localStorage.getItem(ARCHIVE_KEY)||"[]");
    return Array.isArray(arr) ? arr : [];
  }catch(e){ if(!memoryArchives) memoryArchives=[]; return memoryArchives; }
}
function persistArchives(arr){
  if(window.__connectedMode){
    serverArchivesCache = arr;
    fetch('/api/archives',{method:'PUT',headers:emitterAuthHeaders({'Content-Type':'application/json'}),body:JSON.stringify({archives:arr})}).catch(()=>{});
    return true;
  }
  if(archivesStorageOK()){
    try{ localStorage.setItem(ARCHIVE_KEY, JSON.stringify(arr)); return true; }catch(e){}
  }
  memoryArchives = arr;
  return false;
}
function refreshServerArchives(){
  if(!window.__connectedMode) return Promise.resolve();
  return fetch('/api/archives').then(r=>r.json()).then(d=>{ serverArchivesCache = Array.isArray(d.archives) ? d.archives : []; }).catch(()=>{ if(!serverArchivesCache) serverArchivesCache=[]; });
}
function fmtArchiveDate(iso){
  if(!iso) return "date inconnue";
  const d = new Date(iso);
  if(isNaN(d)) return "date inconnue";
  return d.toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
}
function archiveCurrentMatch(auto){
  if(!state.events || !state.events.length){
    if(!auto) toast("Aucun coup à archiver pour le moment : transmettez d'abord quelques événements.", "err");
    return null;
  }
  const entry = {
    id:"match-"+Date.now()+"-"+Math.random().toString(36).slice(2,8),
    savedAt:new Date().toISOString(), auto:!!auto,
    matchName:state.matchName||"Scrabble classique — en direct",
    started:!!state.started, startFirst:state.startFirst,
    clockPresetMin:state.clockPresetMin, clockTotalSec:state.clockTotalSec,
    names:{...state.names}, scores:{...state.scores}, sanctionTotals:{...state.sanctionTotals},
    matchEnded:state.matchEnded?{...state.matchEnded}:null,
    board:JSON.parse(JSON.stringify(state.board)), racks:{...state.racks}, clock:{...state.clock},
    lastCells:[...(state.lastCells||[])], events:JSON.parse(JSON.stringify(state.events))
  };
  if(window.__connectedMode){
    if(!serverArchivesCache) serverArchivesCache=[];
    if(!serverArchivesCache.some(a=>a.id===entry.id)) serverArchivesCache.unshift(entry);
    fetch('/api/archives/append',{method:'POST',headers:emitterAuthHeaders({'Content-Type':'application/json'}),body:JSON.stringify({archive:entry})}).catch(()=>{});
  } else {
    const arr = loadArchives();
    arr.unshift(entry);
    persistArchives(arr);
  }
  state.archivedId = entry.id;
  if(!auto) toast(`Partie archivée : « ${entry.matchName} » (${entry.names.A} ${entry.scores.A} — ${entry.scores.B} ${entry.names.B}), consultable à tout moment dans 🗂️ Archives.`, "ok");
  return entry;
}
function downloadJSONFile(obj, filename){
  const blob = new Blob([JSON.stringify(obj,null,2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 600);
}
function archiveSlug(text){
  return (text||"partie").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40) || "partie";
}
function exportArchiveById(id){
  const a = loadArchives().find(x=>x.id===id);
  if(!a) return;
  downloadJSONFile({app:"Scrabble Live — archive de partie", version:1, exportedAt:new Date().toISOString(), archive:a},
    `scrabble-${archiveSlug(a.matchName)}-${(a.savedAt||"").slice(0,10)}.json`);
}
function exportAllArchives(){
  const arr = loadArchives();
  if(!arr.length){ toast("Aucune archive à exporter pour le moment.", "err"); return; }
  downloadJSONFile({app:"Scrabble Live — archives", version:1, exportedAt:new Date().toISOString(), archives:arr}, "scrabble-live-archives.json");
  toast(`${arr.length} partie(s) exportée(s) dans le fichier JSON.`, "ok");
}
function importArchivesFromFile(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    try{
      const data = JSON.parse(String(reader.result||""));
      let incoming = [];
      if(Array.isArray(data)) incoming = data;
      else if(Array.isArray(data.archives)) incoming = data.archives;
      else if(data && data.archive && data.archive.events) incoming = [data.archive];
      else if(data && data.events) incoming = [data];
      const valid = incoming.filter(x=>x && Array.isArray(x.events) && x.names && x.scores && x.board);
      if(!valid.length) throw new Error("format");
      const arr = loadArchives();
      let added = 0, skipped = 0;
      valid.forEach(x=>{
        if(x.id && arr.some(a=>a.id===x.id)){ skipped++; return; }
        if(!x.id) x.id = "match-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
        arr.unshift(x); added++;
      });
      persistArchives(arr);
      renderArchives();
      toast(added ? `${added} partie(s) importée(s) dans les archives.` : "Aucune nouvelle partie : ce fichier est déjà dans les archives.", added ? "ok" : "err");
    }catch(e){
      toast("Fichier illisible : importez un JSON exporté depuis les archives Scrabble Live.", "err");
    }
  };
  reader.readAsText(file);
}
function archiveCardHTML(a){
  const coups = (a.events||[]).filter(e=>e.type==="coup").length;
  const leader = a.scores.A===a.scores.B ? null : (a.scores.A>a.scores.B ? "A" : "B");
  const winP = (a.matchEnded && a.matchEnded.winner) ? a.matchEnded.winner : leader;
  const badge = a.matchEnded ? "Partie terminée" : (leader ? `En tête : ${a.names[leader]}` : "À mi-partie · égalité");
  return `<article class="archive-card">
    <h4>${esc(a.matchName||"Partie sans nom")}</h4>
    <div class="archive-meta">Archivée le ${fmtArchiveDate(a.savedAt)} · ${coups} coup(s) · ${esc(badge)}</div>
    <div class="archive-score"><span class="${winP==="A"?"win":""}">${esc(a.names.A)} ${a.scores.A}</span> — <span class="${winP==="B"?"win":""}">${a.scores.B} ${esc(a.names.B)}</span></div>
    <div class="archive-actions">
      <button class="mini-action-btn" type="button" data-action="view" data-id="${a.id}">👁 Voir le résumé</button>
      <button class="mini-action-btn" type="button" data-action="replay" data-id="${a.id}">▶ Rejouer</button>
      <button class="mini-action-btn" type="button" data-action="export" data-id="${a.id}">⬇ Exporter</button>
      <button class="mini-action-btn danger" type="button" data-action="delete" data-id="${a.id}">🗑 Supprimer</button>
    </div></article>`;
}
function renderArchives(){
  const arr = loadArchives();
  const rawQ = ($("archiveSearchInput").value||"").trim();
  const q = rawQ.toLowerCase();
  const filtered = q ? arr.filter(a=>((a.matchName||"")+" "+(a.names.A||"")+" "+(a.names.B||"")).toLowerCase().includes(q)) : arr;
  $("archivesSub").textContent = q
    ? `${filtered.length} partie(s) trouvée(s) pour « ${rawQ} » sur ${arr.length} en archive`
    : `${arr.length} partie(s) en archive — touchez un joueur ci-dessous pour retrouver toutes ses parties diffusées.`;
  $("archiveClearSearchBtn").style.display = q ? "" : "none";
  const counts = {};
  arr.forEach(a=>{ [a.names.A,a.names.B].forEach(n=>{ if(n) counts[n]=(counts[n]||0)+1; }); });
  const top = Object.entries(counts).sort((x,y)=>y[1]-x[1]).slice(0,8);
  $("archiveStats").innerHTML = top.length ? top.map(([n,c])=>`<button type="button" class="player-chip" data-player="${esc(n)}">👤 ${esc(n)} · ${c} partie(s)</button>`).join("") : "";
  const list = $("archivesList");
  if(!arr.length) list.innerHTML = '<div class="archives-empty">Aucune partie archivée pour le moment.<br>Jouez une partie, ouvrez le <b>résumé</b>, puis « 💾 Archiver cette partie » — ou terminez la partie par une sanction de fin : l’archivage sera alors automatique.</div>';
  else if(!filtered.length) list.innerHTML = `<div class="archives-empty">Aucune archive ne correspond à « ${esc(rawQ)} ».<br>Essayez le nom d’un joueur (position 1 ou 2) ou un mot du nom de la partie.</div>`;
  else list.innerHTML = filtered.map(archiveCardHTML).join("");
  $("archivesStorageNote").innerHTML = window.__connectedMode
    ? "Archives conservées <b>sur le serveur</b> de retransmission (data/archives.json) : elles sont visibles par tous les spectateurs connectés et survivent aux changements d'appareil. Exportez le fichier JSON pour en garder une copie."
    : archivesStorageOK()
    ? "Archives conservées <b>dans ce navigateur</b> (localStorage) : elles restent visibles à tout moment sur cet appareil. Exportez le fichier JSON pour les garder ailleurs, les partager ou les transférer sur un autre appareil."
    : "⚠️ <b>Stockage local indisponible</b> (aperçu protégé) : ces archives ne dureront que le temps de la session ouverte. Pensez à les <b>exporter en JSON</b> pour les conserver.";
}
function openArchives(){
  const show=()=>{
    renderArchives();
    $("archivesOverlay").style.display="flex";
    document.body.style.overflow="hidden";
    if(window.SLUILayer) window.SLUILayer.opened("archives", closeArchives);
    $("archiveSearchInput").focus();
  };
  if(window.__connectedMode){ refreshServerArchives().finally(show); } else show();
}
function closeArchives(){
  if(window.SLUILayer) window.SLUILayer.closed("archives");
  const ov=$("archivesOverlay"); if(ov) ov.style.display="none";
  if($("summaryOverlay").style.display!=="flex") document.body.style.overflow="";
}
function viewArchiveById(id){
  const a = loadArchives().find(x=>x.id===id);
  if(!a){ toast("Archive introuvable.", "err"); return; }
  openSummary(a);
}

/* ================= Code émetteur (étape 2.1) ================= */
function emitterTokenValue(){
  try{
    const el = $("emitterTokenInput");
    const v = el ? (el.value||"").trim() : "";
    if(v) return v;
    return (localStorage.getItem("scrabbleLiveEmitterToken")||"").trim();
  }catch(e){
    const el = $("emitterTokenInput");
    return el ? (el.value||"").trim() : "";
  }
}
function emitterAuthHeaders(extra){
  const h = extra || {};
  const t = emitterTokenValue();
  if(t) h["X-Emitter-Token"] = t;
  return h;
}

/* ================= Replay coup par coup (étape 2.1) ================= */
function parseReplayPos(pos){
  const m = String(pos||"").replace(/\s+/g,"").toUpperCase().match(/^([A-O])(\d{1,2})$/);
  if(!m) return null;
  return {col: COLS.indexOf(m[1])+1, row: parseInt(m[2],10)};
}
function describeReplayEvent(e, sn){
  if(!e) return "Coup d'envoi — plateau vide";
  const names = (sn && sn.names) || state.names || {};
  const nm = p=>names[p]||p;
  if(e.type==="coup") return `Coup n°${e.coupNo||"?"} — ${nm(e.player)} joue ${e.word||""} (+${e.score||0} pts)${e.bingo?" · Scrabble +50":""}${e.annulled?" · annulé ensuite":""}`;
  if(e.type==="change") return `${nm(e.player)} change ${e.changedLetters||""} (${e.changedCount||0} lettre(s))`;
  if(e.type==="passe") return `${nm(e.player)} passe son tour sans jouer`;
  if(e.type==="contestation") return `Contestation par ${nm(e.player)} du coup de ${nm(e.author)} (${e.outcome||""})${e.sanctionPoints?` : ${e.sanctionPoints} pts`:""}`;
  if(e.type==="sanction") return `Sanction contre ${nm(e.player)} — ${e.sanctionLabel||"décision arbitrale"}${e.sanctionPoints?` (${e.sanctionPoints} pts)`:""}`;
  if(e.type==="commentaire") return `Commentaire de ${nm(e.player)}`;
  return "Événement de partie";
}
function removeReplaySegment(snap, coupEv, keepSet){
  const removed = [];
  const p = parseReplayPos(coupEv && coupEv.pos);
  if(!p || !coupEv.word) return removed;
  [...coupEv.word].forEach((ch,i)=>{
    const r = coupEv.dir==="V" ? p.row+i : p.row;
    const c = coupEv.dir==="H" ? p.col+i : p.col;
    if(keepSet && keepSet.has(r+","+c)) return;
    if(r>=1 && r<=15 && c>=1 && c<=15 && snap.board[r-1][c-1]){
      const cur = snap.board[r-1][c-1];
      if(cur===ch || ch==="*"){ removed.push(cur); snap.board[r-1][c-1]=null; }
    }
  });
  return removed;
}
function replayKeepSet(chronological, target){
  const keep = new Set();
  const tIdx = chronological.indexOf(target);
  chronological.slice(0, tIdx).forEach(x=>{
    if(x.type!=="coup") return;
    const pp = parseReplayPos(x.pos);
    if(!pp || !x.word) return;
    [...x.word].forEach((ch,i)=>{
      const r = x.dir==="V" ? pp.row+i : pp.row;
      const c = x.dir==="H" ? pp.col+i : pp.col;
      keep.add(r+","+c);
    });
  });
  return keep;
}
function buildReplaySnapshots(source){
  if(!source) return {snapshots:[], labels:[]};
  if(Array.isArray(source.history) && source.history.length){
    const snaps = source.history.map(h=>h.snapshot||h);
    const labels = snaps.map(sn=>{
      const e = (sn.events||[])[0];
      return e ? describeReplayEvent(e, sn) : "Coup d'envoi — plateau vide";
    });
    return {snapshots:snaps, labels};
  }
  const names = source.names || {A:"Joueur A", B:"Joueur B"};
  const blank = ()=>({board:Array.from({length:15},()=>Array(15).fill(null)), scores:{A:0,B:0},
    racks:{A:"",B:""}, sanctionTotals:{A:0,B:0}, matchEnded:null, lastCells:[], lastMove:null,
    names, matchName:source.matchName||""});
  const snaps = [blank()];
  const labels = ["Coup d'envoi — plateau vide"];
  const chronological = [...(source.events||[])].reverse();
  chronological.forEach((e,idx)=>{
    if(e.snapAfter){
      const sn = JSON.parse(JSON.stringify(e.snapAfter));
      sn.names = names; sn.matchName = source.matchName||"";
      snaps.push(sn);
    } else {
      const prev = JSON.parse(JSON.stringify(snaps[snaps.length-1]));
      prev.lastCells = [];
      if(e.type==="coup"){
        const placed = [], placedKeys = [];
        const p = parseReplayPos(e.pos);
        if(p && e.word){
          [...e.word].forEach((ch,i)=>{
            const r = e.dir==="V" ? p.row+i : p.row;
            const c = e.dir==="H" ? p.col+i : p.col;
            if(r>=1 && r<=15 && c>=1 && c<=15 && !prev.board[r-1][c-1]){
              prev.board[r-1][c-1]=ch; placed.push(ch); placedKeys.push(r+","+c);
            }
          });
        }
        prev.scores[e.player] = (prev.scores[e.player]||0) + (e.score||0);
        prev.lastCells = placedKeys;
        if(e.rack) prev.racks[e.player] = removeLetters(e.rack, placed);
      } else if(e.type==="change"){
        prev.racks[e.player] = removeLetters(e.rack || prev.racks[e.player] || "", e.changedLetters||"");
      } else if(e.type==="contestation" && e.contestOutcome!=="all_admis"){
        const target = chronological.slice(0,idx).reverse().find(x=>x.type==="coup" && x.player===e.author && x.word===e.contestedWord);
        if(target){
          const removed = removeReplaySegment(prev, target, replayKeepSet(chronological, target));
          prev.scores[e.author] = (prev.scores[e.author]||0) - (target.score||0);
          if(removed.length) prev.racks[e.author] = (prev.racks[e.author]||"") + removed.join("");
        }
        if(e.sanctionPoints) prev.scores[e.player] = (prev.scores[e.player]||0) + e.sanctionPoints;
      } else if(e.type==="sanction"){
        if(e.sanctionPoints) prev.scores[e.player] = (prev.scores[e.player]||0) + e.sanctionPoints;
        if(e.effect==="annul"){
          const target = chronological.slice(0,idx).reverse().find(x=>x.type==="coup" && x.player===e.player);
          if(target){
            const removed = removeReplaySegment(prev, target, replayKeepSet(chronological, target));
            prev.scores[e.player] = (prev.scores[e.player]||0) - (target.score||0);
            if(removed.length) prev.racks[e.player] = (prev.racks[e.player]||"") + removed.join("");
          }
        }
        if(["matchLost","exclusion","abandon","abandonZero","forfait"].includes(e.effect)){
          prev.matchEnded = {kind:e.effect, loser:e.player, winner:e.player==="A"?"B":"A", label:e.sanctionLabel||"", reason:e.comment||""};
        }
      } else if(e.rack){
        prev.racks[e.player] = e.rack;
      }
      snaps.push(prev);
    }
    labels.push(describeReplayEvent(e, {names}));
  });
  return {snapshots:snaps, labels};
}
let replayState = {snapshots:[], labels:[], index:0, playing:false, timer:null};
function renderReplayStep(){
  const snap = replayState.snapshots[replayState.index];
  if(!snap) return;
  $("replayBoard").innerHTML = boardHTML(snap.board||[], snap.lastCells||[]);
  $("replayStepLabel").textContent = replayState.labels[replayState.index] || "État de la partie";
  $("replayCounter").textContent = `${replayState.index} / ${replayState.snapshots.length-1}`;
  const range = $("replayRange");
  if(range && +range.value !== replayState.index) range.value = String(replayState.index);
  const names = snap.names || state.names || {};
  $("replayScores").innerHTML = ["A","B"].map(p=>`<div class="summary-entry"><span class="w">${esc(names[p]||p)}</span><span class="s">${(snap.scores&&snap.scores[p])||0} pts</span></div>`).join("");
  const rem = bagRemainderFrom(snap);
  const bagTotal = Object.values(rem).reduce((sum,n)=>sum+Math.max(0,n),0);
  $("replayRacks").innerHTML = `<span class="summary-chip">🛍️ Sac : <b>${bagTotal}</b></span>`
    + `<span class="summary-chip">Chevalet ${esc(names.A||"A")} : <b>${esc((snap.racks&&snap.racks.A)||"—")}</b></span>`
    + `<span class="summary-chip">Chevalet ${esc(names.B||"B")} : <b>${esc((snap.racks&&snap.racks.B)||"—")}</b></span>`;
  $("replayPlayBtn").textContent = replayState.playing ? "⏸ Pause" : "▶ Lecture";
}
function stopReplayTimer(){
  replayState.playing = false;
  if(replayState.timer){ clearInterval(replayState.timer); replayState.timer = null; }
}
function toggleReplayPlay(){
  if(replayState.playing){ stopReplayTimer(); renderReplayStep(); return; }
  if(replayState.index >= replayState.snapshots.length-1) replayState.index = 0;
  replayState.playing = true;
  replayState.timer = setInterval(()=>{
    if(replayState.index >= replayState.snapshots.length-1){ stopReplayTimer(); renderReplayStep(); return; }
    replayState.index++;
    renderReplayStep();
  }, 1600);
  renderReplayStep();
}
function openReplay(snapshots, labels, title){
  if(!snapshots || !snapshots.length){ toast("Aucun arrêt à rejouer pour le moment.", "err"); return; }
  stopReplayTimer();
  replayState = {snapshots, labels:labels||[], index:0, playing:false, timer:null};
  $("replayTitle").textContent = title || "Revoir la partie";
  const range = $("replayRange");
  if(range){ range.max = String(snapshots.length-1); range.value = "0"; }
  $("replayOverlay").style.display = "flex";
  document.body.style.overflow = "hidden";
  if(window.SLUILayer) window.SLUILayer.opened("replay", closeReplay);
  renderReplayStep();
}
function closeReplay(){
  if(window.SLUILayer) window.SLUILayer.closed("replay");
  stopReplayTimer();
  const ov = $("replayOverlay"); if(ov) ov.style.display = "none";
  if($("summaryOverlay").style.display!=="flex" && $("archivesOverlay").style.display!=="flex") document.body.style.overflow = "";
}
async function openLiveReplay(){
  if(window.__connectedMode){
    try{
      const r = await fetch("/api/history");
      const d = await r.json();
      const snaps = (d.history||[]).map(h=>h.snapshot||h);
      if(snaps.length){
        const labels = snaps.map(sn=>{ const e=(sn.events||[])[0]; return e ? describeReplayEvent(e, sn) : "Coup d'envoi — plateau vide"; });
        openReplay(snaps, labels, state.matchName || "Revoir la partie");
        return;
      }
    }catch(e){}
    toast("Aucun historique serveur pour le moment : démarrez une partie puis envoyez des coups.", "err");
    return;
  }
  const built = buildReplaySnapshots(state);
  openReplay(built.snapshots, built.labels, state.matchName || "Revoir la partie");
}
function openArchiveReplay(id){
  const a = loadArchives().find(x=>x.id===id);
  if(!a){ toast("Archive introuvable.", "err"); return; }
  const built = buildReplaySnapshots(a);
  openReplay(built.snapshots, built.labels, a.matchName || "Revoir la partie");
}
$("replayCloseBtn").addEventListener("click", closeReplay);
$("replayPrevBtn").addEventListener("click", ()=>{ stopReplayTimer(); replayState.index = Math.max(0, replayState.index-1); renderReplayStep(); });
$("replayNextBtn").addEventListener("click", ()=>{ stopReplayTimer(); replayState.index = Math.min(replayState.snapshots.length-1, replayState.index+1); renderReplayStep(); });
$("replayPlayBtn").addEventListener("click", toggleReplayPlay);
$("replayRange").addEventListener("input", e=>{ stopReplayTimer(); replayState.index = +e.target.value; renderReplayStep(); });
$("replayOverlay").addEventListener("click", e=>{ if(e.target===$("replayOverlay")) closeReplay(); });

/* ================= Liaisons ================= */
$("playerBtnA").addEventListener("click", ()=>setFormPlayer("A"));
$("playerBtnB").addEventListener("click", ()=>setFormPlayer("B"));
document.querySelectorAll("#typePills .type-pill").forEach(b=>b.addEventListener("click", ()=>setType(b.dataset.type)));
$("dirH").addEventListener("click", ()=>setDir("H"));
$("dirV").addEventListener("click", ()=>setDir("V"));
document.querySelectorAll("#outcomeList .outcome-btn").forEach(b=>b.addEventListener("click", ()=>setContestOutcome(b.dataset.outcome)));
$("contestWrongMinus").addEventListener("click", ()=>setContestWrong(state.contestWrong-1));
$("contestWrongPlus").addEventListener("click", ()=>setContestWrong(state.contestWrong+1));
$("sanctionSelect").addEventListener("change", e=>{
  state.sanctionId = e.target.value; state.sanctionQty = 1;
  updateSanctionUI(true);
});
$("sanctionMinus").addEventListener("click", ()=>setSanctionQty(state.sanctionQty-1));
$("sanctionPlus").addEventListener("click", ()=>setSanctionQty(state.sanctionQty+1));
$("changedMinus").addEventListener("click", ()=>setChangedCount(state.changedCount-1));
$("changedPlus").addEventListener("click", ()=>setChangedCount(state.changedCount+1));
$("changedLettersInput").addEventListener("input", e=>{
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z*]/g,"").slice(0,7);
  const letters = getChangedLetters();
  if(letters) state.changedCount = letters.length;
  updateChangedUI();
});

$("miniBoard").addEventListener("click", e=>{
  const cell = e.target.closest(".mg-cell");
  if(!cell) return;
  $("posInput").value = COLS[+cell.dataset.c-1] + cell.dataset.r;
  $("posInput").classList.remove("invalid");
  updatePlacementUI();
});
$("rackInput").addEventListener("input", e=>{ e.target.value = e.target.value.toUpperCase(); renderRackPreview(); renderScorePanel(); updateChangedUI(); });
$("wordInput").addEventListener("input", e=>{ e.target.value = e.target.value.toUpperCase().replace(/[^A-Z*]/g,""); updatePlacementUI(); });
$("posInput").addEventListener("input", e=>{ e.target.value = e.target.value.toUpperCase(); updatePlacementUI(); });

$("nameAInput").addEventListener("input", e=>{ state.names.A = e.target.value.trim() || "Joueur A"; $("startNameAInput").value = state.names.A; renderPlayers(); renderFeed(); renderLastMove(); updateSanctionUI(false); updateAutoCommentPreview(); });
$("nameBInput").addEventListener("input", e=>{ state.names.B = e.target.value.trim() || "Joueur B"; $("startNameBInput").value = state.names.B; renderPlayers(); renderFeed(); renderLastMove(); updateSanctionUI(false); updateAutoCommentPreview(); });

/* Barre de démarrage : nom de la partie, positions, premier joueur, chronomètre */
$("startNameAInput").addEventListener("input", e=>{ state.names.A = e.target.value.trim() || "Joueur A"; $("nameAInput").value = state.names.A; renderPlayers(); renderFeed(); renderLastMove(); updateSanctionUI(false); updateAutoCommentPreview(); });
$("startNameBInput").addEventListener("input", e=>{ state.names.B = e.target.value.trim() || "Joueur B"; $("nameBInput").value = state.names.B; renderPlayers(); renderFeed(); renderLastMove(); updateSanctionUI(false); updateAutoCommentPreview(); });
$("matchNameInput").addEventListener("input", e=>{ state.matchName = e.target.value.trim() || "Scrabble classique — en direct"; renderMatchTitle(); });
document.querySelectorAll("#clockPills .clock-pill").forEach(b=>b.addEventListener("click", ()=>setClockPreset(+b.dataset.min)));
$("clockCustomInput").addEventListener("input", e=>{ const v = parseInt(e.target.value,10); if(e.target.value.trim()!=="" && isFinite(v)) setClockPreset(v); });
$("clockCustomInput").addEventListener("change", e=>{ const v = parseInt(e.target.value,10); setClockPreset(isFinite(v)?v:20); });
document.querySelectorAll(".first-btn").forEach(b=>b.addEventListener("click", ()=>setStartFirst(b.dataset.first)));
$("swapPositionsBtn").addEventListener("click", ()=>{
  if(state.demoRunning) return;
  if(state.events.length){ toast("Les positions se changent avant le premier envoi : démarrez une nouvelle partie pour les inverser.", "err"); return; }
  const na = state.names.A; state.names.A = state.names.B; state.names.B = na;
  renderSetupUI(); renderPlayers(); renderFeed(); renderLastMove(); updateSanctionUI(false); updateAutoCommentPreview();
  toast(`Positions inversées : position 1 = ${state.names.A}, position 2 = ${state.names.B}.`);
});
$("showClocksCheckbox").addEventListener("change", e=>{ state.showClocks = e.target.checked; renderClocks(); });
$("autoClockCheckbox").addEventListener("change", e=>{
  state.clockAutoRun = e.target.checked;
  if(state.started && !state.matchEnded) setClockPaused(!e.target.checked, false);
  renderClocks();
});
$("startMatchBtn").addEventListener("click", startMatchFromSetup);
$("setupToggleBtn").addEventListener("click", ()=>setSetupOpen(true));
$("summarySetupBtn").addEventListener("click", ()=>setSetupOpen(true));
$("clockToggleBtn").addEventListener("click", toggleClockPause);
$("emitClockPauseBtn").addEventListener("click", toggleClockPause);

$("sendBtn").addEventListener("click", sendCurrent);
$("undoBtn").addEventListener("click", undoLast);
document.addEventListener("keydown", e=>{
  if((e.ctrlKey || e.metaKey) && (e.key==="z" || e.key==="Z")
     && !(e.target && e.target.matches && e.target.matches("input,textarea,select"))){
    e.preventDefault(); undoLast();
  }
});
$("demoBtn").addEventListener("click", ()=>{
  if(state.demoRunning){ state.demoId++; stopDemoUI(); toast("Démo arrêtée. Vous pouvez continuer la saisie manuellement."); }
  else runDemo();
});
$("resetBtn").addEventListener("click", resetAll);
$("replayBtn").addEventListener("click", openLiveReplay);
$("summaryBtn").addEventListener("click", openSummary);
$("archivesBtnPhone").addEventListener("click", openArchives);
$("archiveNowBtn").addEventListener("click", ()=>{
  const done=()=>{ if(archiveCurrentMatch(false)) renderArchives(); };
  if(window.__connectedMode){ refreshServerArchives().then(done); } else done();
});
$("archivesBtn").addEventListener("click", openArchives);
$("archivesCloseBtn").addEventListener("click", closeArchives);
$("archivesOverlay").addEventListener("click", e=>{
  if(e.target===$("archivesOverlay")){ closeArchives(); return; }
  const chip = e.target.closest ? e.target.closest("[data-player]") : null;
  if(chip){ $("archiveSearchInput").value = chip.dataset.player; renderArchives(); return; }
  const btn = e.target.closest ? e.target.closest("[data-action]") : null;
  if(!btn) return;
  const id = btn.dataset.id;
  if(btn.dataset.action==="view") viewArchiveById(id);
  else if(btn.dataset.action==="export") exportArchiveById(id);
  else if(btn.dataset.action==="replay") openArchiveReplay(id);
  else if(btn.dataset.action==="delete"){
    if(btn.dataset.armed!=="1"){
      btn.dataset.armed="1"; btn.textContent="Confirmer la suppression ?";
      setTimeout(()=>{ if(btn.isConnected){ btn.dataset.armed=""; btn.textContent="🗑 Supprimer"; } }, 4000);
      return;
    }
    persistArchives(loadArchives().filter(a=>a.id!==id));
    renderArchives();
    toast("Archive supprimée.");
  }
});
$("archiveSearchInput").addEventListener("input", renderArchives);
$("archiveClearSearchBtn").addEventListener("click", ()=>{ $("archiveSearchInput").value=""; renderArchives(); $("archiveSearchInput").focus(); });
$("archiveCurrentBtn").addEventListener("click", ()=>{ if(archiveCurrentMatch(false)) openSummary(); });
$("exportAllArchivesBtn").addEventListener("click", exportAllArchives);
$("importArchivesInput").addEventListener("change", e=>{ importArchivesFromFile(e.target.files && e.target.files[0]); e.target.value=""; });
$("clearArchivesBtn").addEventListener("click", e=>{
  const btn = e.currentTarget;
  if(btn.dataset.armed!=="1"){
    btn.dataset.armed="1"; btn.textContent="Confirmer la suppression de toutes les archives ?";
    setTimeout(()=>{ if(btn.isConnected){ btn.dataset.armed=""; btn.textContent="Tout effacer"; } }, 4000);
    return;
  }
  persistArchives([]); memoryArchives=[];
  btn.dataset.armed=""; btn.textContent="Tout effacer";
  renderArchives();
  toast("Toutes les archives ont été supprimées.");
});
$("summaryCloseBtn").addEventListener("click", closeSummary);
$("summaryOverlay").addEventListener("click", e=>{ if(e.target===$("summaryOverlay")) closeSummary(); });
document.addEventListener("keydown", e=>{
  if(e.key!=="Escape") return;
  if($("replayOverlay").style.display==="flex") closeReplay();
  else if($("summaryOverlay").style.display==="flex") closeSummary();
  else closeArchives();
});

let wifiMode = true;
$("connChip").addEventListener("click", ()=>{
  wifiMode = !wifiMode;
  $("connText").textContent = wifiMode ? "Wi-Fi de la salle" : "Internet public";
  toast(wifiMode ? "Mode « Wi-Fi de la salle » : la salle suit la partie sur son réseau local, même sans Internet."
                 : "Mode « Internet public » : les spectateurs suivent la finale depuis n'importe où.");
});

/* ================= Initialisation ================= */
buildSanctionSelect();
updateUndoButton();
updateSanctionUI(false);
setContestOutcome("all_admis");
renderSetupUI();
setSetupOpen(true);
ensureClockTimer();
renderRackPreview();
/* En démonstration, le premier coup d'exemple est pré-rempli pour montrer
   le calcul automatique ; en mode connecté, le formulaire reste vide. */
if(window.__role === "demo") fillForm(DEMO_STEPS[0]);
renderRackPreview(); updateChangedUI(); updatePlacementUI(); updateAutoCommentPreview();
renderAll();
