/* ============================================================
   SCRABBLE LIVE — couche réseau (v3)

   ÉMETTEUR  → pousse un instantané complet de la partie au serveur.
     • file d'attente « hors ligne » : si le réseau tombe, l'envoi est
       conservé et rejoué automatiquement (aucune action perdue) ;
     • sauvegarde locale (localStorage) après chaque action : un
       rechargement de page, un plantage de Chrome ou un téléphone qui
       se verrouille ne font plus perdre la partie en cours ;
     • état de la liaison affiché en clair (En direct / Hors ligne…).

   SPECTATEUR → reçoit les instantanés en push (SSE), avec reprise
     automatique et repli sur une interrogation périodique.
   ============================================================ */
(function () {
  "use strict";

  const body = document.body;
  const role = body.classList.contains("mode-emetteur") ? "emetteur"
             : body.classList.contains("mode-spectateur") ? "spectateur" : "demo";
  if (role === "demo") return;                       // mode démonstration locale : aucun serveur
  window.__connectedMode = true;

  const isEmitter = role === "emetteur";
  const LS_STATE = "scrabbleLive.state.v3";
  const LS_TOKEN = "scrabbleLiveEmitterToken";
  const $ = id => document.getElementById(id);

  document.title = isEmitter ? "Scrabble Live — émetteur" : "Scrabble Live — en direct";

  /* ------------------------------------------------------------
     Petites aides
     ------------------------------------------------------------ */
  function setManifestRole(r) {
    const link = document.querySelector('link[rel="manifest"]');
    if (link) link.setAttribute("href", "manifest.webmanifest?role=" + r);
  }
  setManifestRole(isEmitter ? "emetteur" : body.classList.contains("salle") ? "salle" : "spectateur");

  function tokenValue() {
    try { return (localStorage.getItem(LS_TOKEN) || "").trim(); }
    catch (e) { return ""; }
  }
  function authHeaders(extra) {
    const h = extra || {};
    const t = tokenValue();
    if (t) h["X-Emitter-Token"] = t;
    return h;
  }
  window.emitterAuthHeaders = authHeaders;          // utilisé par la couche archives
  window.emitterTokenValue = tokenValue;

  /* ------------------------------------------------------------
     Snapshot : extraction / application
     ------------------------------------------------------------ */
  function extractSnapshot() {
    return JSON.parse(JSON.stringify({
      board: state.board, scores: state.scores, racks: state.racks, names: state.names,
      sanctionTotals: state.sanctionTotals, matchEnded: state.matchEnded, turn: state.turn,
      events: state.events, seq: state.seq, lastCells: state.lastCells, lastMove: state.lastMove,
      matchName: state.matchName, started: state.started, startFirst: state.startFirst,
      clockPresetMin: state.clockPresetMin, clockTotalSec: state.clockTotalSec,
      clock: state.clock, clockPaused: state.clockPaused, clockExpired: state.clockExpired,
      showClocks: state.showClocks, clockAutoRun: state.clockAutoRun, archivedId: state.archivedId,
      pendingDraw: state.pendingDraw || null
    }));
  }
  function applySnapshot(snap, opts) {
    if (!snap || typeof snap !== "object") return;
    const copy = JSON.parse(JSON.stringify(snap));
    Object.assign(state, copy);
    state.clockLastTick = Date.now();
    renderSetupUI();
    setSetupOpen(!state.started);
    renderAll();
    const lu = $("lastUpdate");
    if (lu && !(opts && opts.silent)) {
      lu.innerHTML = `Mis à jour à <b>${nowTime()}</b> · ${(state.events || []).length} événement(s)`;
    }
  }
  window.__applySnapshot = applySnapshot;

  /* ============================================================
     ÉMETTEUR
     ============================================================ */
  if (isEmitter) {
    /* ---------- État de la liaison ---------- */
    const connText = $("connText");
    const connChip = $("connChip");
    let online = true, pending = 0, lastOkAt = null, tokenMissing = false;

    function paintStatus() {
      let label, cls = "";
      if (!online) { label = pending ? `Hors ligne · ${pending} en attente` : "Hors ligne"; cls = "offline"; }
      else if (tokenMissing) { label = "Code requis"; cls = "offline"; }
      else if (pending) { label = `Envoi… (${pending})`; cls = "sending"; }
      else { label = "En direct"; cls = "live"; }
      if (connText) connText.textContent = label;
      if (connChip) {
        connChip.classList.remove("offline", "sending", "live");
        connChip.classList.add(cls);
        connChip.title = lastOkAt
          ? "Dernier envoi réussi à " + new Date(lastOkAt).toLocaleTimeString("fr-FR")
          : "État de la diffusion";
      }
      document.body.dataset.net = online ? "on" : "off";
    }
    paintStatus();

    /* ---------- Sauvegarde locale de la partie ---------- */
    let saveTimer = null;
    function saveLocal() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(LS_STATE, JSON.stringify({
            savedAt: Date.now(), snapshot: extractSnapshot()
          }));
        } catch (e) { /* quota : on ignore, le serveur reste la référence */ }
      }, 350);
    }
    function loadLocal() {
      try {
        const raw = localStorage.getItem(LS_STATE);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || !data.snapshot || !Array.isArray(data.snapshot.board)) return null;
        return data;
      } catch (e) { return null; }
    }
    function clearLocal() {
      try { localStorage.removeItem(LS_STATE); } catch (e) {}
    }
    window.__clearLocalState = clearLocal;

    window.addEventListener("pagehide", () => {
      try { localStorage.setItem(LS_STATE, JSON.stringify({ savedAt: Date.now(), snapshot: extractSnapshot() })); } catch (e) {}
    });

    /* ---------- File d'attente d'envoi ---------- */
    let retryTimer = null, retryDelay = 800, inFlight = false, sendAgain = false;
    const MAX_DELAY = 15000;

    function scheduleRetry() {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { retryDelay = Math.min(MAX_DELAY, Math.round(retryDelay * 1.7)); flush(); }, retryDelay);
    }
    function resetBackoff() { retryDelay = 800; clearTimeout(retryTimer); retryTimer = null; }

    let queued = null;      // {snapshot, reason}
    function enqueue(reason) {
      queued = { snapshot: extractSnapshot(), reason: reason || "update" };
      pending = 1;
      paintStatus();
      saveLocal();
    }

    function flush() {
      if (!queued) { pending = 0; paintStatus(); return; }
      if (inFlight) { sendAgain = true; return; }
      inFlight = true;
      const payload = queued;
      const bodyText = JSON.stringify({
        snapshot: payload.snapshot, reason: payload.reason, token: tokenValue() || undefined
      });
      fetch("/api/state", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: bodyText,
        cache: "no-store"
      }).then(r => {
        inFlight = false;
        if (r.ok) {
          online = true; tokenMissing = false; lastOkAt = Date.now();
          queued = null; pending = 0; resetBackoff();
          paintStatus();
          if (sendAgain) { sendAgain = false; if (queued) flush(); }
          return;
        }
        if (r.status === 401) {
          tokenMissing = true; pending = 1; paintStatus();
          scheduleRetry();
          return;
        }
        online = false; pending = 1; paintStatus(); scheduleRetry();
      }).catch(() => {
        inFlight = false;
        online = false; pending = 1; paintStatus(); scheduleRetry();
      });
    }

    /* Point d'entrée utilisé par toute l'application (app.js). */
    window.__pushState = function (reason, delay) {
      enqueue(reason);
      if (delay) {
        clearTimeout(window.__pushDebounce);
        window.__pushDebounce = setTimeout(flush, delay);
      } else {
        flush();
      }
    };

    window.addEventListener("online", () => { online = true; resetBackoff(); flush(); });
    window.addEventListener("offline", () => { online = false; paintStatus(); });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && queued) flush();
    });

    /* Avertit si l'on quitte la page avec un envoi non transmis. */
    window.addEventListener("beforeunload", e => {
      if (pending > 0 && !online) {
        e.preventDefault();
        e.returnValue = "Une action n'a pas encore été transmise aux spectateurs.";
        return e.returnValue;
      }
    });

    /* ---------- Battement d'horloge : resynchronise les chronos ----------
       Toutes les 15 s pendant que le chronomètre tourne, un instantané
       léger est poussé (motif « clock »). Les spectateurs restent ainsi
       alignés sans surcharger l'historique de replay (non enregistré). */
    let lastHeartbeat = 0;
    setInterval(() => {
      if (!state.started || state.matchEnded || state.clockPaused) return;
      if (Date.now() - lastHeartbeat < 15000) return;
      lastHeartbeat = Date.now();
      window.__pushState("clock");
    }, 5000);

    /* ---------- Démarrage : restauration de la partie ---------- */
    function boot() {
      const local = loadLocal();
      fetch("/api/config", { cache: "no-store" })
        .then(r => r.json())
        .catch(() => null)
        .then(cfg => {
          const tokenRequired = !!(cfg && cfg.tokenRequired);
          const wrap = $("emitterTokenWrap");
          if (wrap) wrap.style.display = tokenRequired ? "inline-flex" : "none";
          const tokEl = $("emitterTokenInput");
          if (tokEl) {
            tokEl.value = tokenValue();
            tokEl.addEventListener("change", () => {
              try { localStorage.setItem(LS_TOKEN, tokEl.value.trim()); } catch (e) {}
              fetch("/api/auth/check", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: tokEl.value.trim() })
              }).then(r => r.json()).then(d => {
                tokenMissing = !d.ok;
                paintStatus();
                if (d.ok) { resetBackoff(); flush(); }
              }).catch(() => {});
            });
          }
          if (tokenRequired && !tokenValue()) {
            tokenMissing = true;
            paintStatus();
            if (window.SLToast) window.SLToast("Ce serveur exige un code émetteur : saisissez-le dans le champ « Code émetteur » (onglet Partie, sous le bouton Démarrer).", "err");
          }
          /* Priorité à la partie locale (le téléphone est la référence) ;
             sinon on reprend l'état publié par le serveur. */
          if (local) {
            applySnapshot(local.snapshot, { silent: true });
            const age = Math.round((Date.now() - local.savedAt) / 60000);
            if (window.SLToast && local.snapshot.started) {
              window.SLToast(`Partie en cours restaurée sur cet appareil (sauvegarde il y a ${age < 1 ? "moins d'une minute" : age + " min"}).`, "ok");
            }
            window.__pushState("resume");
          } else {
            fetch("/api/state", { cache: "no-store" })
              .then(r => r.json())
              .then(d => { if (d && d.snapshot) applySnapshot(d.snapshot); })
              .catch(() => {})
              .finally(() => { online = true; paintStatus(); });
          }
        });

      /* Resynchronisation manuelle (toucher la pastille d'état). */
      if (connChip) connChip.addEventListener("click", () => {
        resetBackoff();
        fetch("/api/health", { cache: "no-store" }).then(r => r.json()).then(d => {
          online = true; paintStatus();
          if (window.SLToast) {
            window.SLToast(`Serveur joignable · ${d.clients} spectateur(s) connecté(s)${pending ? " · envois en attente relancés" : ""}`, "ok");
          }
          flush();
        }).catch(() => {
          online = false; paintStatus();
          if (window.SLToast) window.SLToast("Serveur injoignable : la partie continue sur cet appareil et sera transmise dès le retour du réseau.", "err");
        });
      });

      /* Nombre de spectateurs connectés, rafraîchi sans bruit. */
      setInterval(() => {
        if (document.hidden) return;
        fetch("/api/health", { cache: "no-store" })
          .then(r => r.json())
          .then(d => {
            const el = $("audienceCount");
            if (el) {
              el.textContent = d.clients === 0 ? "Personne n'est encore connecté" : (d.clients + (d.clients > 1 ? " spectateurs connectés" : " spectateur connecté"));
            }
          }).catch(() => {});
      }, 10000);
    }
    boot();
    return;
  }

  /* ============================================================
     SPECTATEUR
     ============================================================ */
  const liveBadge = $("specLiveBadge");
  const liveText = $("specLiveText");
  let lastVersion = -1;

  function setLive(stateName) {
    if (!liveBadge) return;
    liveBadge.classList.remove("warn", "off");
    if (stateName === "live") { liveText.textContent = "EN DIRECT"; }
    else if (stateName === "waiting") { liveText.textContent = "RECONNEXION…"; liveBadge.classList.add("warn"); }
    else { liveText.textContent = "HORS LIGNE"; liveBadge.classList.add("off"); }
  }

  /* ------------------------------------------------------------
     Reprise après redémarrage du serveur (ou hébergeur mis en veille)
     L'émetteur détient la vérité : si le serveur repart d'une partie vide,
     on republie au lieu d'afficher un écran blanc à la salle.
     ------------------------------------------------------------ */
  function isEmitterRole() { return document.body.classList.contains("mode-emetteur"); }
  function localHasMatch() { try { return !!(state && state.started); } catch (e) { return false; } }
  function serverIsEmpty(snap) { return !snap || !snap.started; }
  let lastRepublish = 0;
  function guardServerEmpty(snap) {
    if (!isEmitterRole() || !localHasMatch() || !serverIsEmpty(snap)) return false;
    if (Date.now() - lastRepublish > 8000) {
      lastRepublish = Date.now();
      if (window.__pushState) window.__pushState("republication");
    }
    return true;   // on n'écrase pas la partie locale par un écran vide
  }

  function applyIncoming(data) {
    if (!data) return;
    if (data.type === "state" && guardServerEmpty(data.snapshot)) { setLive("live"); return; }
    if (typeof data.version === "number") {
      if (data.version < lastVersion) return;    // jamais de retour en arrière
      lastVersion = data.version;
    }
    if (data.type === "archives") { if (window.refreshServerArchives) window.refreshServerArchives(); return; }
    if (data.type === "state" && data.snapshot) {
      applySnapshot(data.snapshot);
      setLive("live");
    }
  }

  let es = null, sseFailures = 0, pollTimer = null;

  /* ------------------------------------------------------------
     Chien de garde du flux temps réel.
     Certains intermédiaires (tunnels gratuits, proxys d'entreprise) acceptent la
     connexion SSE mais retiennent les paquets : la page reste alors figée sans
     aucune erreur. Le serveur envoie un battement nommé toutes les 15 s ; si rien
     n'arrive pendant 35 s, on passe en rafraîchissement périodique (4 s) — la
     salle suit alors avec un léger différé, jamais un écran mort.
     ------------------------------------------------------------ */
  let lastBeat = 0, watchdog = null, silentMode = false;
  function noteBeat() { lastBeat = Date.now(); if (silentMode) { silentMode = false; stopPolling(); } }
  function startWatchdog() {
    if (watchdog) return;
    lastBeat = Date.now();
    watchdog = setInterval(() => {
      if (document.hidden) return;
      if (!lastBeat) return;
      const silence = Date.now() - lastBeat;
      if (silence > 35000 && !silentMode) {
        silentMode = true;
        startPolling(4000);
        if (window.SLToast && document.body.classList.contains("mode-emetteur")) {
          window.SLToast("Flux temps réel retenu par le réseau : passage en rafraîchissement automatique (4 s).", "info");
        }
      }
    }, 5000);
  }
  function startPolling(ms) {
    if (pollTimer) return;
    pollTimer = setInterval(poll, ms || 5000);
  }
  function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function poll() {
    fetch("/api/state", { cache: "no-store" })
      .then(r => r.json())
      .then(d => {
        if (d && guardServerEmpty(d.snapshot)) { setLive("live"); return; }
        if (d && d.snapshot) {
          if (typeof d.version === "number" && d.version === lastVersion) { setLive("live"); return; }
          if (typeof d.version === "number") lastVersion = d.version;
          applySnapshot(d.snapshot);
        }
        setLive("live");
      })
      .catch(() => setLive("waiting"));
  }

  function connect() {
    try { es = new EventSource("/api/stream"); }
    catch (e) { startPolling(4000); return; }
    /* Rafraîchissement « provisoire » dès la connexion : si le flux est sain, le
       premier message (ou le premier battement, 15 s) l'arrête aussitôt ; s'il est
       retenu par un tunnel, la salle continue d'être à jour (4 s de différé) au
       lieu d'attendre le chien de garde. */
    startPolling(4000);
    startWatchdog();
    /* onopen ne prouve rien : les en-têtes peuvent arriver alors que les données
       sont retenues. Seuls un message ou un battement comptent comme preuve de vie. */
    es.onopen = () => { sseFailures = 0; setLive("live"); };
    /* Le battement du serveur sert de preuve de vivacité du flux. */
    try { es.addEventListener("ping", noteBeat); } catch (e) {}
    es.onerror = () => {
      sseFailures++;
      setLive("waiting");
      if (sseFailures >= 2) startPolling(5000);
      if (sseFailures >= 6) {                 // EventSource s'acharnerait : on relance proprement
        try { es.close(); } catch (e) {}
        es = null;
        setTimeout(connect, 4000);
      }
    };
    es.onmessage = ev => {
      noteBeat();
      try { applyIncoming(JSON.parse(ev.data)); } catch (e) {}
    };
  }

  /* Premier état : lecture directe (le flux envoie aussi l'état à l'ouverture). */
  const lu = $("lastUpdate");
  if (lu) lu.textContent = "Connexion au serveur de retransmission…";
  poll();
  connect();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    poll();
  });
  window.addEventListener("focus", poll);
  window.addEventListener("online", () => { poll(); connect(); });
  window.addEventListener("offline", () => { setLive("off"); });
  setInterval(() => { if (!document.hidden && (!es || es.readyState === 2)) poll(); }, 20000);
})();
