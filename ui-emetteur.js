/* ============================================================
   SCRABBLE LIVE — écran ÉMETTEUR (téléphone)
   • navigation par onglets en bas d'écran (Partie / Saisie / Suivi) ;
   • feuille « Faire rejoindre les spectateurs » avec code QR ;
   • aide express, plein écran, retour haptique, anti-double envoi.
   ============================================================ */
(function () {
  "use strict";
  const body = document.body;
  if (!body.classList.contains("mode-emetteur")) return;
  const $ = id => document.getElementById(id);

  /* ------------------------------------------------------------
     Onglets
     ------------------------------------------------------------ */
  const nav = document.createElement("nav");
  nav.className = "sl-nav";
  nav.innerHTML =
    '<button type="button" data-t="partie"><span>🏁</span>Partie</button>' +
    '<button type="button" data-t="saisie"><span>⌨️</span>Saisie</button>' +
    '<button type="button" data-t="suivi"><span>📜</span>Suivi</button>';
  body.appendChild(nav);

  function tab(id) {
    body.dataset.etab = id;
    [...nav.children].forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === id)));
    window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
  }
  window.SLSetTab = tab; /* utilisé par les raccourcis internes */
  nav.addEventListener("click", e => {
    const b = e.target.closest("button[data-t]");
    if (!b) return;
    tab(b.dataset.t);
    window.SLHaptic(8);
  });
  tab(state.started ? "saisie" : "partie");
  const startBtn = $("startMatchBtn");
  if (startBtn) startBtn.addEventListener("click", () => setTimeout(() => tab("saisie"), 60));

  /* Raccourci « Saisir un coup » depuis l'onglet Partie */
  const goSaisie = document.getElementById("goSaisieBtn");
  if (goSaisie) goSaisie.addEventListener("click", () => { tab("saisie"); window.SLHaptic(8); });

  /* Raccourci « Publier le tirage » depuis l'onglet Partie : l'option doit être
     visible sans avoir à chercher dans les onglets. */
  if (goSaisie && !document.getElementById("goTirageBtn")) {
    const goTirage = document.createElement("button");
    goTirage.type = "button";
    goTirage.id = "goTirageBtn";
    goTirage.className = "mini-action-btn cta-tirage";
    goTirage.style.width = "100%";
    goTirage.innerHTML = "📣 Publier le tirage (sans le coup)";
    goTirage.title = "Dévoiler les 7 lettres aux spectateurs, sans le mot";
    goSaisie.after(goTirage);
    goTirage.addEventListener("click", () => {
      tab("saisie");
      window.SLHaptic(8);
      const r = document.getElementById("rackInput");
      const v = r ? (r.value || "").toUpperCase().replace(/[^A-Z*]/g, "") : "";
      setTimeout(() => {
        if (v.length === 7 && typeof sendTirage === "function") {
          sendTirage();
        } else {
          if (r) { r.focus(); if (r.setSelectionRange) r.setSelectionRange(r.value.length, r.value.length); }
          toast("Saisissez les 7 lettres du tirage, puis touchez « Publier le tirage (sans le coup) ».", "info");
        }
      }, 90);
    });
  }

  /* Si une partie est déjà en cours (reprise), on arrive directement sur la saisie */
  let navTouched = false;
  if (nav) nav.addEventListener("click", () => { navTouched = true; }, true);
  let autoTabbed = false;
  const autoTab = () => {
    if (autoTabbed || navTouched) return;
    if (state && state.started) { autoTabbed = true; tab("saisie"); }
  };
  setTimeout(autoTab, 900); setTimeout(autoTab, 2500);

  /* ------------------------------------------------------------
     En-tête : retour, plein écran, partage, aide
     ------------------------------------------------------------ */
  const row1 = document.querySelector(".phone-head .row1");
  if (row1) {
    const right = document.createElement("div");
    right.className = "sl-head-actions";
    right.innerHTML =
      '<button type="button" class="conn-chip conn-btn" id="helpBtn" title="Aide express">?</button>' +
      '<button type="button" class="conn-chip conn-btn" id="fullscreenBtn" title="Plein écran">⛶</button>';
    row1.appendChild(right);
    $("fullscreenBtn").addEventListener("click", () => window.SLFullscreen());
    $("helpBtn").addEventListener("click", () => openSheet("aide"));
  }

  /* Ligne d'audience : « 3 spectateurs connectés » */
  const head = document.querySelector(".phone-head");
  if (head) {
    const aud = document.createElement("div");
    aud.className = "sl-audience";
    aud.innerHTML = '<span class="sl-aud-dot"></span><span id="audienceCount">—</span>';
    head.appendChild(aud);
  }

  /* ------------------------------------------------------------
     Bouton « Rejoindre » : code QR + lien
     ------------------------------------------------------------ */
  const shareBtn = $("shareBtn");
  if (shareBtn) shareBtn.addEventListener("click", () => openSheet("rejoindre"));

  /* ------------------------------------------------------------
     Feuilles (bottom sheet) — aide et partage
     ------------------------------------------------------------ */
  let sheetEl = null;
  function closeSheet() {
    if (!sheetEl) return;
    const el = sheetEl;
    sheetEl = null;
    el.classList.remove("open");
    setTimeout(() => el.remove(), 180);
    if (window.SLUILayer) window.SLUILayer.closed("sheet");
  }
  function openSheet(kind) {
    closeSheet();
    const el = document.createElement("div");
    el.className = "sl-sheet-wrap";
    el.innerHTML = '<div class="sl-sheet-backdrop"></div><div class="sl-sheet" role="dialog" aria-modal="true"></div>';
    const sheet = el.querySelector(".sl-sheet");
    if (kind === "rejoindre") {
      const url = (typeof window.SLJoinUrl === "function") ? window.SLJoinUrl("/spectateur") : location.origin + "/spectateur";
      sheet.innerHTML =
        '<h3>Faire rejoindre les spectateurs</h3>' +
        '<p class="sl-sheet-sub">Chaque spectateur scanne ce code avec l\'appareil photo de son téléphone, ou tape l\'adresse ci-dessous. Aucune installation n\'est nécessaire.</p>' +
        '<div class="sl-qr" id="slQrBox"></div>' +
        '<div class="sl-join-badge attente" id="slQrEtat">Vérification de l\'adresse…</div>' +
        '<div class="sl-url"><code id="slJoinUrl">' + url + '</code></div>' +
        '<div class="sl-sheet-actions">' +
        '  <button type="button" class="mini-action-btn" id="slCopy">⧉ Copier le lien</button>' +
        '  <button type="button" class="mini-action-btn" id="slShare">⤴ Partager</button>' +
        '  <button type="button" class="mini-action-btn" id="slQrOpen">👁 Ouvrir la page spectateur</button>' +
        '  <button type="button" class="mini-action-btn" id="slQrCheck">⟳ Vérifier l\'adresse</button>' +
        '</div>' +
        '<p class="sl-sheet-note">Astuce : pour un vidéoprojecteur, ouvrez <b>' + location.origin + '/salle</b> sur l\'ordinateur relié au projecteur — la grille, les scores et le fil s\'y affichent en grand.</p>' +
        '<button type="button" class="sl-sheet-close">Fermer</button>';
      try {
        const box = sheet.querySelector("#slQrBox");
        box.innerHTML = window.SLQR.svg(url, { margin: 2, ecl: "M", dark: "#12263a" });
      } catch (e) {
        sheet.querySelector("#slQrBox").textContent = url;
      }
      function peindreEtatAdresse(){
        const box = sheet.querySelector("#slQrEtat");
        if(!box) return;
        const b = (typeof window.SLAdresseBadge === "function") ? window.SLAdresseBadge()
                                                               : { cls:"attente", txt:"Vérification…" };
        box.className = "sl-join-badge " + b.cls;
        box.textContent = b.txt;
      }
      peindreEtatAdresse();
      if(typeof window.SLAdresseEtat === "function"){
        const maj = () => { if(!sheet.isConnected) return document.removeEventListener("sl-adresse", maj); peindreEtatAdresse(); };
        document.addEventListener("sl-adresse", maj);
        window.SLAdresseEtat(true);
      }
      const btnCheck = sheet.querySelector("#slQrCheck");
      if(btnCheck) btnCheck.addEventListener("click", () => {
        const box = sheet.querySelector("#slQrEtat");
        if(box){ box.className = "sl-join-badge attente"; box.textContent = "Vérification en cours…"; }
        if(typeof window.SLAdresseEtat === "function") window.SLAdresseEtat(true);
      });

      sheet.querySelector("#slCopy").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(url);
          window.SLToast("Lien copié — collez-le dans un message ou sur le réseau social du club.", "ok");
        } catch (e) {
          window.SLToast("Copie impossible : sélectionnez l'adresse affichée.", "err");
        }
      });
      sheet.querySelector("#slShare").addEventListener("click", async () => {
        if (navigator.share) {
          try { await navigator.share({ title: "Scrabble Live", text: "Suivez la finale en direct", url }); } catch (e) {}
        } else {
          try { await navigator.clipboard.writeText(url); window.SLToast("Partage non disponible : lien copié.", "ok"); } catch (e) {}
        }
      });
      sheet.querySelector("#slQrOpen").addEventListener("click", () => window.open(url, "_blank"));
    } else {
      sheet.innerHTML =
        '<h3>Aide express — transmettre une partie</h3>' +
        '<ol class="sl-help">' +
        '<li><b>Partie</b> : nom de la rencontre, joueurs, qui commence, durée du chronomètre, puis <b>Démarrer la partie</b>.</li>' +
        '<li><b>Saisie</b> : le tirage (7 lettres, <b>*</b> pour un joker), le type d\'action, puis le mot. Touchez la <b>première case du mot</b> sur le plateau miniature : le score et le Scrabble (+50) sont calculés automatiquement.</li>' +
        '<li><b>Envoyer</b> : les spectateurs voient l\'action immédiatement. Une erreur ? <b>↩ Annuler le dernier envoi</b>.</li>' +
        '<li><b>Suivi</b> : l\'historique des envois, pour vérifier ce qui est déjà parti.</li>' +
        '</ol>' +
        '<p class="sl-sheet-note">Le téléphone garde la main : même si le réseau tombe, la saisie continue et tout est transmis dès le retour de la connexion. En cas de doute, l\'état de la diffusion est affiché en haut de l\'écran.</p>' +
        '<button type="button" class="sl-sheet-close">J\'ai compris</button>';
    }
    el.querySelector(".sl-sheet-close").addEventListener("click", closeSheet);
    el.querySelector(".sl-sheet-backdrop").addEventListener("click", closeSheet);
    body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));
    sheetEl = el;
    if (window.SLUILayer) window.SLUILayer.opened("sheet", closeSheet);
  }
  window.SLEmitterSheet = openSheet;

  /* ------------------------------------------------------------
     Anti-double envoi + retour haptique sur le bouton d'envoi
     ------------------------------------------------------------ */
  const sendBtn = $("sendBtn");
  if (sendBtn) {
    let last = 0;
    sendBtn.parentElement.addEventListener("click", e => {
      if (!e.target.closest("#sendBtn")) return;
      const now = Date.now();
      if (now - last < 700) {           // double appui : on ignore le second
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      last = now;
      const before = state.events.length;
      setTimeout(() => {
        if (state.events.length > before) window.SLHaptic(18);
        else if (document.querySelector(".invalid")) window.SLHaptic([30, 40, 30]);
      }, 80);
    }, true);
  }

  /* ------------------------------------------------------------
     Jokers et tirage (outils de saisie rapide)
     ------------------------------------------------------------ */
  const rack = $("rackInput");
  const rackWrap = $("rackPreview") && $("rackPreview").parentElement;
  if (rack && rackWrap) {
    const tools = document.createElement("div");
    tools.className = "sl-saisie-tools";
    tools.innerHTML =
      '<button type="button" class="mini-action-btn" id="slJokerBtn">+ Joker</button>' +
      '<button type="button" class="mini-action-btn tirage-btn" id="slTirageBtn">📣 Publier le tirage (sans le coup)</button>';
    rackWrap.appendChild(tools);
    /* Explication + état « la salle cherche depuis … » */
    const drawBox = document.createElement("div");
    drawBox.className = "sl-tirage-box";
    drawBox.innerHTML =
      '<p class="sl-tirage-hint" id="slTirageHint">Les 7 lettres partent <b>sans le mot</b> : la salle cherche pendant que le joueur réfléchit. Le résultat reste secret jusqu\'à l\'envoi du coup.</p>' +
      '<p class="sl-tirage-state" id="slTirageState" hidden></p>';
    tools.after(drawBox);
    window.__renderTirageStatus = () => {
      const el = document.getElementById("slTirageState");
      const btn = document.getElementById("slTirageBtn");
      const hint = document.getElementById("slTirageHint");
      if (!el || !btn || !hint) return;
      const pd = (typeof activePendingDraw === "function") ? activePendingDraw() : null;
      const current = (rack.value || "").toUpperCase().replace(/[^A-Z*]/g, "").slice(0, 7);
      const same = pd && pd.player === state.formPlayer && pd.rack === current;
      if (pd) {
        el.hidden = false;
        el.innerHTML = '⏱ <b>' + (state.names[pd.player] || "Le joueur") + '</b> : la salle cherche depuis <b>' +
          (typeof fmtWait === "function" ? fmtWait(pd.at) : "") + '</b> — les lettres <b>' + pd.rack + '</b> sont dévoilées, le mot reste secret.';
        hint.hidden = true;
      } else {
        el.hidden = true;
        hint.hidden = false;
      }
      btn.textContent = same ? "✓ Tirage publié — la salle cherche" : "📣 Publier le tirage (sans le coup)";
      btn.classList.toggle("done", !!same);
    };
    rack.addEventListener("input", () => { if (window.__renderTirageStatus) window.__renderTirageStatus(); });
    window.__renderTirageStatus();
    $("slJokerBtn").addEventListener("click", () => {
      if (rack.value.length >= 7) return;
      rack.value += "*";
      rack.dispatchEvent(new Event("input", { bubbles: true }));
      window.SLHaptic(8);
    });
    $("slTirageBtn").addEventListener("click", () => { if (typeof sendTirage === "function") sendTirage(); });
  }

  const word = $("wordInput");
  if (word) {
    const box = document.createElement("div");
    box.className = "sl-joker-box";
    word.after(box);
    let lastValue = "";
    const render = () => {
      const w = word.value.toUpperCase().replace(/[^A-Z]/g, "");
      box.innerHTML = "";
      if (!w) return;
      const label = document.createElement("div");
      label.className = "sl-joker-label";
      label.textContent = "Joker ? Touchez la lettre qu'il remplace :";
      box.appendChild(label);
      const row = document.createElement("div");
      row.className = "sl-joker-row";
      [...w].forEach((c, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sl-chip";
        b.textContent = c;
        b.setAttribute("aria-pressed", String(jokers.has(i)));
        b.addEventListener("click", () => {
          if (jokers.has(i)) jokers.delete(i); else jokers.add(i);
          render(); updatePlacementUI(); updateAutoCommentPreview();
          window.SLHaptic(8);
        });
        row.appendChild(b);
      });
      box.appendChild(row);
    };
    word.addEventListener("input", () => {
      if (word.value !== lastValue) { lastValue = word.value; jokers.clear(); render(); }
    }, true);
    sendBtn && sendBtn.addEventListener("click", () => setTimeout(() => {
      if (!word.value) { jokers.clear(); lastValue = ""; render(); }
    }, 10));
  }

  /* ------------------------------------------------------------
     Raccourcis clavier (utile quand l'émetteur est un ordinateur)
     ------------------------------------------------------------ */
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "1") tab("partie");
    if (k === "2") tab("saisie");
    if (k === "3") tab("suivi");
    if (k === "f") window.SLFullscreen();
  });
})();
