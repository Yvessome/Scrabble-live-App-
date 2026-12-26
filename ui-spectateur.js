/* ============================================================
   SCRABBLE LIVE — écran SPECTATEUR
   Trois usages, une seule page :
   • téléphone   : onglets Grille / Fil / Sac pour aller à l'essentiel ;
   • ordinateur  : page complète (grille + fil + sac côte à côte) ;
   • projecteur  : mode « écran de salle » (tout en grand, sans défilement,
     avec un code QR pour que le public rejoigne depuis son téléphone).
   ============================================================ */
(function () {
  "use strict";
  const body = document.body;
  if (!body.classList.contains("mode-spectateur")) return;
  const $ = id => document.getElementById(id);

  /* ------------------------------------------------------------
     Onglets (téléphone)
     ------------------------------------------------------------ */
  const tabs = document.createElement("nav");
  tabs.className = "sl-tabs";
  tabs.innerHTML =
    '<button type="button" data-tab="grille">♟ Grille</button>' +
    '<button type="button" data-tab="fil">📜 Fil</button>' +
    '<button type="button" data-tab="sac">🛍️ Sac</button>';
  body.appendChild(tabs);
  function setTab(id) {
    body.dataset.tab = id;
    [...tabs.children].forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tab === id)));
    window.scrollTo({ top: 0 });
  }
  tabs.addEventListener("click", e => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    setTab(b.dataset.tab);
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (err) {}
  });
  setTab("grille");

  /* ------------------------------------------------------------
     Barre d'outils : mode salle, thème, plein écran
     ------------------------------------------------------------ */
  const tools = document.createElement("div");
  tools.className = "sl-tools";
  tools.innerHTML =
    '<button type="button" data-act="salle" title="Affichage pour projecteur (touche S)">🖥 Écran de salle</button>' +
    '<button type="button" data-act="clair" class="only-salle" title="Fond clair / sombre">🎨</button>' +
    '<button type="button" data-act="full" class="only-salle" title="Plein écran (touche F)">⛶</button>';
  body.appendChild(tools);
  const salleBtn = tools.querySelector('[data-act="salle"]');

  function setSalle(on) {
    body.classList.toggle("salle", on);
    salleBtn.textContent = on ? "✕ Vue normale" : "🖥 Écran de salle";
    if (on) {
      renderJoinBlock();
      setTimeout(() => { try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } catch (e) {} }, 120);
    } else {
      const j = document.getElementById("slJoin");
      if (j) j.remove();
    }
  }
  tools.addEventListener("click", e => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    if (b.dataset.act === "salle") setSalle(!body.classList.contains("salle"));
    if (b.dataset.act === "clair") body.classList.toggle("clair");
    if (b.dataset.act === "full") window.SLFullscreen();
  });

  /* ------------------------------------------------------------
     Bloc « rejoindre » : code QR pour le public
     ------------------------------------------------------------ */
  function renderJoinBlock() {
    const target = document.querySelector(".spectator");
    if (!target) return;
    const url = (typeof window.SLJoinUrl === "function") ? window.SLJoinUrl("/spectateur") : location.origin + "/spectateur";
    let el = document.getElementById("slJoin");
    if (!el) {
      el = document.createElement("div");
      el.id = "slJoin";
      el.className = "sl-join";
      target.appendChild(el);
    }
    let qr = "";
    try { qr = window.SLQR.svg(url, { margin: 1, ecl: "M", dark: "#12263a" }); } catch (e) { qr = ""; }
    const b = (typeof window.SLAdresseBadge === "function") ? window.SLAdresseBadge()
                                                           : { cls: "attente", txt: "Vérification de l'adresse…" };
    /* Si l'adresse n'est pas joignable, on le dit franchement : mieux vaut
       un avertissement qu'un QR code mort projeté devant tout le monde. */
    el.innerHTML =
      '<div class="sl-join-qr">' + qr + '</div>' +
      '<div class="sl-join-txt"><b>Suivez la partie sur votre téléphone</b>' +
      '<span class="sl-join-url">' + url + '</span>' +
      '<span class="sl-join-hint">Scannez le code avec l\'appareil photo — aucun compte, aucune installation.</span>' +
      '<span class="sl-join-badge ' + b.cls + '">' + b.txt + '</span></div>';
  }

  /* L'état de l'adresse arrive du serveur : on redessine le bloc. */
  document.addEventListener("sl-adresse", () => {
    if (document.getElementById("slJoin")) renderJoinBlock();
  });

  /* L'adresse réseau arrive du serveur après le premier affichage :
     on redessine le bloc « rejoindre » pour que le QR soit le bon. */
  document.addEventListener("sl-net", () => {
    if (document.body.classList.contains("salle") && document.getElementById("slJoin")) renderJoinBlock();
  });

  /* ------------------------------------------------------------
     Raccourcis clavier (projecteur / ordinateur)
     ------------------------------------------------------------ */
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "s") setSalle(!body.classList.contains("salle"));
    if (k === "f") window.SLFullscreen();
    if (k === "1") setTab("grille");
    if (k === "2") setTab("fil");
    if (k === "3") setTab("sac");
  });

  /* Vérification périodique de l'adresse publique (bandeau du QR) */
  if (typeof window.SLAdresseEtat === "function") {
    window.SLAdresseEtat();
    setInterval(() => window.SLAdresseEtat(true), 25000);
  }

  /* Mode demandé par l'URL : /salle, ?ecran=salle */
  if (body.classList.contains("salle")) {
    salleBtn.textContent = "✕ Vue normale";
    renderJoinBlock();
  } else {
    /* Sur un téléphone : QR discret en bas de la page pour partager le lien. */
    renderJoinBlock();
  }
})();
