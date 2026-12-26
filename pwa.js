/* ============================================================
   SCRABBLE LIVE — comportement « application Android »
   • installation sur l'écran d'accueil (PWA) + mise à jour guidée ;
   • bouton « retour » d'Android : il ferme les fenêtres ouvertes au
     lieu de quitter l'application ;
   • écran maintenu allumé pendant la partie (Wake Lock) ;
   • retours haptiques légers, plein écran, aides de saisie.
   ============================================================ */
(function () {
  "use strict";

  const body = document.body;
  const role = body.classList.contains("mode-emetteur") ? "emetteur"
             : body.classList.contains("mode-spectateur") ? "spectateur" : "demo";
  const $ = id => document.getElementById(id);
  const isConnected = role !== "demo";

  /* ------------------------------------------------------------
     1. Retour haptique + notification
     ------------------------------------------------------------ */
  window.SLToast = typeof toast === "function" ? toast : function () {};
  window.SLHaptic = function (pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern || 12); } catch (e) {}
  };

  /* ------------------------------------------------------------
     2. Pile de fenêtres ↔ bouton retour (Android / navigateur)
     ------------------------------------------------------------ */
  const layerStack = [];
  let pushedEntry = false, suppressHistoryBack = false;
  const SLUILayer = {
    opened(id, closeFn) {
      const existing = layerStack.find(l => l.id === id);
      if (existing) { existing.close = closeFn; return; }
      layerStack.push({ id, close: closeFn });
      if (!pushedEntry) {
        try { history.pushState({ slLayer: id }, ""); pushedEntry = true; } catch (e) {}
      }
    },
    closed(id) {
      const i = layerStack.findIndex(l => l.id === id);
      if (i < 0) return;
      layerStack.splice(i, 1);
      if (!layerStack.length && pushedEntry) {
        pushedEntry = false;
        if (!suppressHistoryBack) { try { history.back(); } catch (e) {} }
      }
    }
  };
  window.SLUILayer = SLUILayer;
  window.addEventListener("popstate", () => {
    if (!layerStack.length) return;
    const top = layerStack.pop();
    suppressHistoryBack = true;
    try { top.close(); } catch (e) {}
    suppressHistoryBack = false;
    if (!layerStack.length) pushedEntry = false;
  });

  /* ------------------------------------------------------------
     3. Écran maintenu allumé (Wake Lock) et plein écran
     ------------------------------------------------------------ */
  let wakeLock = null;
  async function keepAwake() {
    if (!("wakeLock" in navigator) || !isConnected) return;
    if (document.visibilityState !== "visible") return;
    if (wakeLock && !wakeLock.released) return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } catch (e) { /* refusé (batterie faible) : sans gravité */ }
  }
  if (isConnected) {
    keepAwake();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") keepAwake();
    });
    document.addEventListener("click", () => { if (role === "emetteur") keepAwake(); }, { passive: true });
  }
  window.SLFullscreen = function () {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } catch (e) {}
  };

  /* ------------------------------------------------------------
     4. Service worker + installation
     ------------------------------------------------------------ */
  const standalone = window.matchMedia("(display-mode: standalone)").matches ||
                     window.matchMedia("(display-mode: fullscreen)").matches ||
                     navigator.standalone === true;
  if (standalone) body.classList.add("standalone");

  if (isConnected && location.protocol.startsWith("http") && "serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").then(reg => {
        reg.addEventListener("updatefound", () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener("statechange", () => {
            if (sw.state === "installed" && navigator.serviceWorker.controller) showUpdateBar();
          });
        });
      }).catch(() => {});
    });
  }

  /* Bandeau discret « nouvelle version » */
  function showUpdateBar() {
    if (document.getElementById("slUpdateBar")) return;
    const bar = document.createElement("div");
    bar.id = "slUpdateBar";
    bar.className = "sl-update";
    bar.innerHTML = '<span>Une nouvelle version est prête.</span><button type="button">Recharger</button>';
    bar.querySelector("button").addEventListener("click", () => location.reload());
    body.appendChild(bar);
  }

  /* ------------------------------------------------
     Invitation à installer l'application
     ------------------------------------------------ */
  let deferredPrompt = null;
  const INSTALL_KEY = "scrabbleLive.installDismissed";
  function dismissedRecently() {
    try {
      const t = Number(localStorage.getItem(INSTALL_KEY) || 0);
      return t && Date.now() - t < 7 * 24 * 3600 * 1000;
    } catch (e) { return false; }
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPrompt = e;
    if (!standalone && !dismissedRecently() && !body.classList.contains("salle")) showInstallBar();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    hideInstallBar();
    window.SLToast("Application installée : elle s'ouvre désormais comme une application Android.", "ok");
  });

  function hideInstallBar() {
    const bar = document.getElementById("slInstallBar");
    if (bar) bar.remove();
  }
  function showInstallBar() {
    if (document.getElementById("slInstallBar")) return;
    const bar = document.createElement("div");
    bar.id = "slInstallBar";
    bar.className = "sl-install";
    bar.innerHTML =
      '<div class="sl-install-icon">S</div>' +
      '<div class="sl-install-txt"><b>Installer Scrabble Live</b><span>Plein écran, icône sur l\'écran d\'accueil, démarrage immédiat.</span></div>' +
      '<button type="button" class="sl-install-go">Installer</button>' +
      '<button type="button" class="sl-install-no" aria-label="Plus tard">✕</button>';
    bar.querySelector(".sl-install-go").addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (e) {}
      deferredPrompt = null;
      hideInstallBar();
    });
    bar.querySelector(".sl-install-no").addEventListener("click", () => {
      try { localStorage.setItem(INSTALL_KEY, String(Date.now())); } catch (e) {}
      hideInstallBar();
    });
    body.appendChild(bar);
  }

  /* iOS : pas de beforeinstallprompt — on explique la marche à suivre une fois. */
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIOS && !standalone && !dismissedRecently() && isConnected) {
    setTimeout(() => {
      if (document.getElementById("slInstallBar") || body.classList.contains("salle")) return;
      const bar = document.createElement("div");
      bar.id = "slInstallBar";
      bar.className = "sl-install";
      bar.innerHTML =
        '<div class="sl-install-icon">S</div>' +
        '<div class="sl-install-txt"><b>Ajouter à l\'écran d\'accueil</b><span>Partager → « Sur l\'écran d\'accueil » pour un affichage plein écran.</span></div>' +
        '<button type="button" class="sl-install-no" aria-label="Fermer">✕</button>';
      bar.querySelector(".sl-install-no").addEventListener("click", () => {
        try { localStorage.setItem(INSTALL_KEY, String(Date.now())); } catch (e) {}
        hideInstallBar();
      });
      body.appendChild(bar);
    }, 4000);
  }

  /* ------------------------------------------------------------
     5. Confort de saisie sur téléphone
     ------------------------------------------------------------ */
  /* Les champs de lettres ne doivent jamais déclencher de correcteur. */
  document.querySelectorAll("input, textarea").forEach(el => {
    el.setAttribute("autocomplete", "off");
    el.setAttribute("autocorrect", "off");
    el.setAttribute("spellcheck", "false");
  });
  /* Un champ masqué par le clavier virtuel est ramené dans la vue. */
  document.addEventListener("focusin", e => {
    const el = e.target;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    setTimeout(() => {
      try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (err) {}
    }, 260);
  });
})();
