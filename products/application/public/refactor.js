(() => {
  "use strict";
  const PLANS = {
    FREE: { code: "FREE", identity: "FOUNDATION", price: "$0 / month", cap: 10, dan: "locked", accent: "#A4ACB9", permissions: { analytics: true, matrix: false, reports: false, dan: false, reviews: false } },
    PRO: { code: "PRO", identity: "ASCEND", price: "$2.50 / month", cap: 30, dan: "locked", accent: "#B47748", permissions: { analytics: true, matrix: true, reports: true, dan: false, reviews: false } },
    PRO_MAX: { code: "PRO MAX", identity: "APEX", price: "$5 / month", cap: 50, dan: "coach", accent: "#C68A5B", permissions: { analytics: true, matrix: true, reports: true, dan: true, reviews: true } },
    ELITE: { code: "ELITE", identity: "SOVEREIGN", price: "$10 / month", cap: Infinity, dan: "sovereign", accent: "#D4A348", permissions: { analytics: true, matrix: true, reports: true, dan: true, reviews: true } }
  };
  const COPY = {
    en: {
      membership:"MEMBERSHIP", current:"CURRENT PLAN", compare:"COMPARE PLANS", choose:"SELECT PLAN", selected:"SELECTED", later:"Payments are verified before activation. Your plan activates only after confirmed payment : nothing is simulated.", included:"INCLUDED", locked:"LOCKED", trades:"TRADES THIS MONTH", remaining:"remaining", limit:"Monthly limit reached", viewPlans:"VIEW PLANS", unlimited:"No artificial numeric limit", coach:"DAN COACH active", sovereign:"DAN SOVEREIGN active", coachLocked:"DAN coaching locked",inherits:"Everything in %s, plus:", danLocked:"DAN COACH is available from the APEX plan ($5/month) and with SOVEREIGN.", plan:"MEMBERSHIP IDENTITY", foundation:"Foundation", active:"ACTIVE TRADING PLAN", open:"OPEN PLAN BUILDER", total:"TOTAL", activate:"ACTIVATE PLAN", ready:"SYSTEM READY", invalid:"Plan must total exactly 100%.", name:"Plan name", add:"Add confirmation", saved:"Plan saved", observation:"Observation based only on recorded journal data.", noData:"No real trading data yet.", review:"WEEKLY REVIEW", month:"MONTHLY REVIEW", merit:"MERIT BADGES", recent:"RECENT EXECUTION", noTrades:"No trading data yet", create:"CREATE FIRST TRADE", cap:"TRADES THIS MONTH", identity:"IDENTITY", statsOnly:"Stats only", danReview:"DAN review", noPayment:"Choose a plan to pay and upgrade. Payment is confirmed manually; automatic payment is not available yet."
    },
    fr: {
      membership:"MEMBERSHIP", current:"PLAN ACTUEL", compare:"COMPARER LES PLANS", choose:"SÉLECTIONNER", selected:"SÉLECTIONNÉ", later:"Les paiements sont vérifiés avant activation. Votre plan ne s’active qu’après paiement confirmé : rien n’est simulé.", included:"INCLUS", locked:"VERROUILLÉ", trades:"TRADES CE MOIS", remaining:"restants", limit:"Limite mensuelle atteinte", viewPlans:"VOIR LES PLANS", unlimited:"Aucune limite numérique artificielle", coach:"DAN COACH actif", sovereign:"DAN SOVEREIGN actif", coachLocked:"Coaching DAN verrouillé",inherits:"Tout %s, plus :", danLocked:"DAN COACH est disponible à partir du plan APEX (5 $ / mois) et avec SOVEREIGN.", plan:"IDENTITÉ MEMBERSHIP", foundation:"Foundation", active:"PLAN DE TRADING ACTIF", open:"OUVRIR PLAN BUILDER", total:"TOTAL", activate:"ACTIVER LE PLAN", ready:"SYSTÈME PRÊT", invalid:"Le plan doit totaliser exactement 100 %.", name:"Nom du plan", add:"Ajouter une confirmation", saved:"Plan enregistré", observation:"Observation basée uniquement sur les données réelles du journal.", noData:"Aucune donnée réelle de trading.", review:"REVUE HEBDOMADAIRE", month:"REVUE MENSUELLE", merit:"BADGES DE MÉRITE", recent:"EXÉCUTIONS RÉCENTES", noTrades:"Aucune donnée de trading", create:"CRÉER LE PREMIER TRADE", cap:"TRADES CE MOIS", identity:"IDENTITÉ", statsOnly:"Statistiques uniquement", danReview:"Revue DAN", noPayment:"Choisissez un plan pour payer et passer à la formule supérieure. Le paiement est confirmé manuellement ; le paiement automatique n’est pas encore disponible."
    }
  };
  COPY.en.badgeNote = "Objective process criteria only. P&L alone never grants a badge.";
  COPY.fr.badgeNote = "Critères objectifs de processus uniquement. Le P&L seul ne débloque jamais un badge.";
  Object.assign(COPY.en, { command:"COMMAND", dashboard:"Dashboard", journal:"Journal", addTrade:"Add Trade", builder:"Plan Builder", guardian:"Guardian", danNav:"DAN", evolution:"Evolution", analytics:"Analytics", matrix:"Matrix", psychology:"Psychology", weekly:"Weekly Review", monthly:"Monthly Review", account:"Account", settings:"Settings" });
  Object.assign(COPY.fr, { command:"COMMAND", dashboard:"Tableau de bord", journal:"Journal", addTrade:"Ajouter un trade", builder:"Plan Builder", guardian:"Guardian", danNav:"DAN", evolution:"Évolution", analytics:"Analytics", matrix:"Matrix", psychology:"Psychologie", weekly:"Revue hebdomadaire", monthly:"Revue mensuelle", account:"Compte", settings:"Réglages" });
  Object.assign(COPY.en, { analyticsLabel:"Analytics", matrixLabel:"Matrix", reviewsLabel:"Reviews", recorded:"recorded trades", snapshot:"Confirmations are captured in this trade snapshot.", version:"Version", confirmations:"confirmations", status:"STATUS", winRate:"WIN RATE", planGuardian:"Plan · Guardian", psychologySessions:"Psychology · Sessions", setupsScore:"Setups · Score", tradesPnl:"Trades · P&L", winR:"Win rate · R" });
  Object.assign(COPY.fr, { analyticsLabel:"Analytics", matrixLabel:"Matrix", reviewsLabel:"Revues", recorded:"trades enregistrés", snapshot:"Les confirmations sont enregistrées dans le snapshot de ce trade.", version:"Version", confirmations:"confirmations", status:"STATUT", winRate:"TAUX DE RÉUSSITE", planGuardian:"Plan · Guardian", psychologySessions:"Psychologie · Sessions", setupsScore:"Setups · Score", tradesPnl:"Trades · P&L", winR:"Taux de réussite · R" });
  const state = () => { try { return ST; } catch { return null; } };
  const lang = () => (state()?.settings?.lang || "en").startsWith("fr") ? "fr" : "en";
  window.tmLang = lang;
  const tx = key => COPY[lang()][key] || COPY.en[key] || key;
  const currentPlan = () => { const raw = String(window.tmAccount?.plan || state()?.settings?.membership || localStorage.getItem("tm_current_plan") || "FREE").toUpperCase(); const key = raw === "PRO MAX" ? "PRO_MAX" : raw; return PLANS[key] || PLANS.FREE; };
  const planBuilder = () => { const p = state()?.settings?.planBuilder; return p && Array.isArray(p.confirmations) ? p : { id:"plan-default", name:"My Trading Plan", version:1, active:false, confirmations:[] }; };
  const trades = () => { try { return window.computed?.().trades || state()?.trades || []; } catch { return state()?.trades || []; } };
  const monthlyTrades = () => { const now = new Date(); return trades().filter(t => { const d = new Date(`${t.date}T00:00:00`); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); }); };
  const esc = v => String(v ?? "").replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]));
  const total = rows => rows.reduce((n, r) => n + (Number(r.weight) || 0), 0);
  window.tmMembership = { PLANS, current: currentPlan, permissions: key => Boolean(currentPlan().permissions[key]), data: () => ({ ...currentPlan(), plan: currentPlan().code }) };

  function injectCss() {
    if (document.getElementById("tm-refactor-css")) return;
    const style = document.createElement("style"); style.id = "tm-refactor-css"; style.textContent = `
      :root{--plan-accent:#B47748;--plan-glow:rgba(180,119,72,.14);--plan-border:rgba(180,119,72,.35);--plan-surface:var(--tm-graphite,#161922);--plan-text:var(--tm-text,#F5F2EB)}
      [data-plan="FREE"]{--plan-accent:#A4ACB9;--plan-glow:rgba(164,172,185,.14);--plan-border:rgba(164,172,185,.35)}
      [data-plan="PRO"]{--plan-accent:#B47748;--plan-glow:rgba(180,119,72,.18);--plan-border:rgba(180,119,72,.42)}
      [data-plan="PRO_MAX"]{--plan-accent:#C68A5B;--plan-glow:rgba(198,138,91,.18);--plan-border:rgba(198,138,91,.42)}
      [data-plan="ELITE"]{--plan-accent:#D4A348;--plan-glow:rgba(212,163,72,.2);--plan-border:rgba(212,163,72,.46)}

      /* Navigation Desktop (>= 900px) */
      @media(min-width: 900px) {
        .sidebar {
          display: flex !important;
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          bottom: 0 !important;
          width: 250px !important;
          z-index: 70 !important;
          background: var(--tm-black-2, #12151B) !important;
          border-right: 1px solid var(--tm-line, rgba(255,255,255,0.08)) !important;
          flex-direction: column !important;
          padding: 18px 12px !important;
          box-sizing: border-box !important;
        }
        .sidebar .brand {
          display: flex !important;
          align-items: center !important;
          gap: 12px !important;
          padding: 6px 10px 18px !important;
          border-bottom: 1px solid var(--tm-line) !important;
        }
        .sidebar .brand-logo {
          width: 32px !important;
          height: 32px !important;
          border-radius: 6px !important;
        }
        .sidebar .brandtxt {
          font-family: var(--tm-serif) !important;
          font-size: 14px !important;
          letter-spacing: 0.04em !important;
          color: var(--tm-text) !important;
          line-height: 1.15 !important;
        }
        .sidebar .brandtxt small {
          display: block !important;
          font-family: var(--tm-mono) !important;
          font-size: 9.5px !important;
          letter-spacing: 0.14em !important;
          color: var(--tm-silver) !important;
          margin-top: 2px !important;
        }
        .sidebar nav {
          display: flex !important;
          flex-direction: column !important;
          gap: 4px !important;
          margin-top: 18px !important;
          flex: 1 !important;
        }
        .sidebar .navlink {
          display: flex !important;
          align-items: center !important;
          gap: 12px !important;
          padding: 10px 14px !important;
          border-radius: 6px !important;
          color: var(--tm-silver, #A4ACB9) !important;
          text-decoration: none !important;
          font: 500 13px var(--tm-sans, sans-serif) !important;
          transition: background 0.2s, color 0.2s !important;
          cursor: pointer !important;
          border-left: 2px solid transparent !important;
        }
        .sidebar .navlink:hover {
          background: rgba(180, 119, 72, 0.08) !important;
          color: var(--tm-text, #F5F2EB) !important;
        }
        .sidebar .navlink.active {
          background: rgba(180, 119, 72, 0.14) !important;
          color: var(--tm-copper-bright, #C68A5B) !important;
          border-left-color: var(--tm-copper, #B47748) !important;
          font-weight: 600 !important;
        }
        .sidebar .navlink svg {
          width: 17px !important;
          height: 17px !important;
          flex: none !important;
        }
        .sidebar .foot {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          padding: 12px 10px 0 !important;
          border-top: 1px solid var(--tm-line) !important;
        }
        .shell {
          margin-left: 250px !important;
          min-height: 100vh !important;
          box-sizing: border-box !important;
        }
        .topbar {
          position: sticky !important;
          top: 0 !important;
          z-index: 60 !important;
          background: rgba(12, 13, 17, 0.88) !important;
          backdrop-filter: blur(16px) !important;
          border-bottom: 1px solid var(--tm-line) !important;
          padding: 12px 28px !important;
          display: flex !important;
          justify-content: flex-end !important;
          align-items: center !important;
          box-sizing: border-box !important;
        }
        .topbar .brand { display: none !important; }
        .content {
          padding: 28px 36px 60px !important;
          max-width: 1400px !important;
          margin: 0 auto !important;
          box-sizing: border-box !important;
        }
        #orbitalDock, .bottomnav {
          display: none !important;
        }
      }

      /* Navigation Mobile (< 900px) */
      @media(max-width: 899px) {
        .sidebar {
          display: none !important;
        }
        .shell {
          margin-left: 0 !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
        .topbar {
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          z-index: 65 !important;
          background: rgba(12, 13, 17, 0.94) !important;
          backdrop-filter: blur(16px) !important;
          border-bottom: 1px solid var(--tm-line) !important;
          height: 56px !important;
          padding: 0 16px !important;
          display: flex !important;
          justify-content: space-between !important;
          align-items: center !important;
          box-sizing: border-box !important;
        }
        .topbar .brand {
          display: flex !important;
          align-items: center !important;
          gap: 10px !important;
        }
        .topbar .brand-logo {
          width: 28px !important;
          height: 28px !important;
          border-radius: 5px !important;
        }
        .topbar .brandtxt {
          font-family: var(--tm-serif) !important;
          font-size: 13px !important;
          letter-spacing: 0.04em !important;
        }
        .topbar .brandtxt small { display: none !important; }
        .content {
          padding-top: 68px !important;
          padding-bottom: 96px !important;
          padding-left: 14px !important;
          padding-right: 14px !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
        #orbitalDock, .bottomnav {
          display: flex !important;
          position: fixed !important;
          bottom: 14px !important;
          top: auto !important;
          left: 50% !important;
          transform: translateX(-50%) !important;
          width: min(440px, calc(100% - 24px)) !important;
          height: 60px !important;
          z-index: 80 !important;
          background: rgba(18, 21, 27, 0.96) !important;
          backdrop-filter: blur(20px) !important;
          border: 1px solid var(--tm-copper-border, rgba(180, 119, 72, 0.35)) !important;
          border-radius: 20px !important;
          box-shadow: 0 16px 45px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.06) !important;
          align-items: center !important;
          justify-content: space-around !important;
          padding: 0 6px !important;
          box-sizing: border-box !important;
        }
        .bottomnav button {
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
          background: transparent !important;
          border: 0 !important;
          color: var(--tm-silver, #A4ACB9) !important;
          padding: 6px 2px !important;
          min-height: 48px !important;
          font-size: 10px !important;
          font-family: var(--tm-sans, sans-serif) !important;
          gap: 3px !important;
          flex: 1 !important;
          cursor: pointer !important;
        }
        .bottomnav button.active {
          color: var(--tm-copper-bright, #C68A5B) !important;
        }
        .bottomnav button svg {
          width: 20px !important;
          height: 20px !important;
        }
        .bottomnav button[data-v="newtrade"], .bottomnav .btn-newtrade-center {
          position: relative !important;
          top: -10px !important;
          width: 50px !important;
          height: 50px !important;
          max-width: 50px !important;
          border-radius: 50% !important;
          background: var(--tm-copper, #B47748) !important;
          color: #0C0D11 !important;
          box-shadow: 0 8px 24px rgba(180, 119, 72, 0.5) !important;
          flex: 0 0 50px !important;
          font-size: 0 !important;
        }
        .bottomnav button[data-v="newtrade"] svg, .bottomnav .btn-newtrade-center svg {
          width: 24px !important;
          height: 24px !important;
          stroke: #0C0D11 !important;
          stroke-width: 2.2 !important;
        }
      }

      /* Composants Graphite + Copper */
      .brand-logo,.splash-logo{content:url('/assets/trademind-official-logo.jpg');object-fit:cover}.brand-logo{width:36px;height:36px;border-radius:8px}.splash-logo{width:140px;height:140px;border-radius:20px}
      .tm-card{background:var(--surface, #161922);border:1px solid var(--border, rgba(255,255,255,0.08));border-radius:8px;padding:20px;box-shadow:0 12px 36px rgba(0,0,0,0.3)}
      [data-theme="day"] .tm-card{background:#FFFFFF;border-color:rgba(20,24,30,0.1);box-shadow:0 12px 36px rgba(20,24,30,0.08)}
      .tm-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.tm-grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
      .tm-plan-head,.tm-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
      .tm-kicker,.tm-mini{font:700 9.5px/1.3 var(--fm);letter-spacing:1.6px;color:var(--plan-accent);text-transform:uppercase}
      .tm-card,.tm-plan-head>div{min-width:0}
      .tm-name{font:600 24px/1.1 'Cormorant Garamond',serif;color:var(--plan-text);margin:8px 0 4px}
      .tm-meta,.tm-muted{color:var(--txm);font-size:12px;line-height:1.5}
      .tm-rank{display:inline-flex;flex-direction:column;align-items:center;gap:3px;min-width:64px;padding:8px;border:1px solid var(--plan-border);border-radius:8px;color:var(--plan-accent);font:700 9px/1 var(--fm);letter-spacing:1px;text-transform:uppercase}
      .tm-rank strong{font:600 17px 'Cormorant Garamond',serif}
      .tm-feature-list{list-style:none;margin:14px 0;display:grid;gap:8px;min-height:88px}
      .tm-feature-list li{font-size:12px;color:var(--txm);border-bottom:1px solid var(--line);padding-bottom:7px}
      .tm-feature-list li.ok{color:var(--tx)}
      .tm-feature-list li.ok::before{content:'+';color:var(--plan-accent);margin-right:7px}
      .tm-feature-list li.locked{opacity:.6}
      .tm-feature-list li.locked::before{content:'—';color:var(--bad);margin-right:7px}
      .tm-current{box-shadow:0 0 0 1px var(--plan-accent),0 16px 45px var(--plan-glow)}
      .tm-membership-note{margin:12px 0;padding:12px 14px;border:1px solid var(--plan-border);border-radius:8px;color:var(--txm);font-size:12px}
      .tm-capacity-bar{height:6px;border-radius:99px;background:color-mix(in srgb,var(--txm) 18%,transparent);overflow:hidden;margin:8px 0}
      .tm-capacity-bar i{display:block;height:100%;background:var(--plan-accent);border-radius:inherit}
      .tm-command-grid{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:12px;margin:0 0 18px}
      .tm-review-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
      .tm-console{display:grid;grid-template-columns:1.2fr repeat(4,1fr);gap:8px;margin-top:10px}
      .tm-console-stat{padding:10px;border-left:1px solid var(--plan-border);background:color-mix(in srgb,var(--plan-accent) 5%,transparent)}
      .tm-console-stat small{display:block;color:var(--txm);font:700 8.5px var(--fm);letter-spacing:1px}
      .tm-console-stat strong{display:block;color:var(--plan-accent);font-size:21px;margin-top:5px}
      .tm-review-stat{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line);font-size:12px}
      .tm-review-stat b{color:var(--plan-accent)}
      .tm-merit-list{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
      .tm-merit{padding:8px 10px;border:1px solid var(--plan-border);border-radius:6px;color:var(--plan-accent);font:700 9px var(--fm);letter-spacing:.7px}
      .tm-confirmations{margin:14px 0;padding:14px;border:1px solid var(--plan-border);border-radius:8px;background:var(--surface)}
      .tm-confirm-row{display:grid;grid-template-columns:24px 1fr 90px;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}
      .tm-confirm-row small{color:var(--plan-accent);text-align:right;font:700 10px var(--fm)}
      .tm-builder-row{display:grid;grid-template-columns:1fr 100px 34px;gap:8px;align-items:center;margin-top:8px}
      .tm-builder-total{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid var(--plan-border);font:700 11px var(--fm);letter-spacing:1px}
      .tm-builder-total strong{font-size:20px;color:var(--plan-accent)}

      /* Command Palette Drawer */
      #tm-command-menu{display:none;position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:90;width:min(800px,calc(100% - 28px));padding:16px;grid-template-columns:repeat(3,1fr);gap:12px;background:rgba(18,21,27,0.96);border:1px solid var(--plan-border);border-radius:12px;box-shadow:0 24px 70px rgba(0,0,0,0.7);backdrop-filter:blur(20px)}
      #tm-command-menu.open{display:grid}
      #tm-command-menu div{display:grid;gap:6px;align-content:start}
      #tm-command-menu small{color:var(--plan-accent);font:700 9px var(--fm);letter-spacing:1px;padding:4px 6px}
      #tm-command-menu button{border:0;background:transparent;color:var(--txm);text-align:left;padding:8px 10px;border-radius:6px;font:500 12px var(--fb);cursor:pointer;transition:background 0.2s,color 0.2s}
      #tm-command-menu button:hover{color:var(--tx);background:color-mix(in srgb,var(--plan-accent) 14%,transparent)}
      [data-theme="day"] #tm-command-menu{background:rgba(255,255,255,0.96);box-shadow:0 24px 70px rgba(0,0,0,0.18)}

      @media(max-width:700px){
        .tm-grid,.tm-grid-3,.tm-command-grid,.tm-review-grid{grid-template-columns:1fr}
        .tm-console{grid-template-columns:1fr 1fr}
        .tm-console-stat:first-child{grid-column:1/-1}
        .tm-builder-row{grid-template-columns:1fr 78px 34px}
        .tm-name{font-size:22px}
        #tm-command-menu{top:64px;width:calc(100% - 20px);grid-template-columns:1fr;max-height:calc(100vh - 84px);overflow:auto}
      }
    `; document.head.appendChild(style);
  }
  function setIdentity() { const p = currentPlan(); document.documentElement.dataset.plan = p.code.replace(" ", "_"); document.documentElement.style.setProperty("--plan-accent", p.accent); document.title = `TRADEMIND ACADEMY : ${p.identity}`; document.querySelectorAll(".brand-logo,.splash-logo").forEach(img => img.src = "/assets/trademind-official-logo.jpg"); }
  function addNav() {
    if (!document.getElementById("tm-command-launcher")) {
      const b = document.createElement("button");
      b.id = "tm-command-launcher";
      b.type = "button";
      b.style.display = "none";
      document.body.appendChild(b);
    }
    if (!document.getElementById("tm-command-menu")) {
      const menu = document.createElement("div");
      menu.id = "tm-command-menu";
      menu.innerHTML = `<div><small>COMMAND</small><button data-command-view="dashboard">${tx("dashboard")}</button></div><div><small>EXECUTION</small><button data-command-view="journal">${tx("journal")}</button><button data-command-view="newtrade">${tx("addTrade")}</button><button data-command-view="settings">${tx("builder")}</button><button data-command-view="settings">${tx("guardian")}</button></div><div><small>INTELLIGENCE</small><button data-command-view="dashboard">${tx("danNav")}</button><button data-command-view="evolution">${tx("evolution")}</button><button data-command-view="analytics">${tx("analytics")}</button><button data-command-view="analytics">${tx("matrix")}</button></div><div><small>MIND / REPORTING / SYSTEM</small><button data-command-view="newtrade">${tx("psychology")}</button><button data-command-view="dashboard">${tx("weekly")}</button><button data-command-view="dashboard">${tx("monthly")}</button><button data-command-view="membership">${tx("membership")}</button><button data-command-view="settings">${tx("account")}</button><button data-command-view="settings">${tx("settings")}</button></div>`;
      menu.querySelectorAll("[data-command-view]").forEach(x => x.onclick = () => { go(x.dataset.commandView); menu.classList.remove("open"); });
      document.body.appendChild(menu);
    }
  }
  function membershipView() { if (document.getElementById("view-membership")) return; const content=document.querySelector(".content"); if(!content)return; const section=document.createElement("section"); section.id="view-membership"; section.className="view"; content.appendChild(section); }
  function planCard(key) { const p=PLANS[key], cur=currentPlan().code===p.code, dan=p.dan==="coach"?tx("coach"):p.dan==="sovereign"?tx("sovereign"):p.dan==="locked"?tx("coachLocked"):tx("statsOnly"); const cap=Number.isFinite(p.cap)?`${p.cap} trades / month`:tx("unlimited"); const order=["FREE","PRO","PRO_MAX","ELITE"], prev=PLANS[order[order.indexOf(key)-1]], pp=prev?prev.permissions:{}; const features=[cap]; if(p.dan!=="locked"&&(!prev||p.dan!==prev.dan))features.push(dan); if(p.permissions.analytics&&!pp.analytics)features.push(tx("analyticsLabel")); if(p.permissions.matrix&&!pp.matrix)features.push(tx("matrixLabel")); if(p.permissions.reports&&!pp.reports)features.push(tx("reviewsLabel")); if(prev)features.unshift("@@"+tx("inherits").replace("%s",prev.identity)); return `<article class="tm-card ${cur?'tm-current':''}" data-plan-card="${key}"><div class="tm-plan-head"><div><div class="tm-kicker">TRADEMIND</div><div class="tm-name">${p.identity}</div><div class="tm-meta">${p.price}</div></div><span class="tm-rank"><strong>TM</strong>${p.identity}</span></div><ul class="tm-feature-list">${features.map((x,i)=>x.startsWith("@@")?`<li class="inherit">${esc(x.slice(2))}</li>`:`<li class="ok">${esc(x)}</li>`).join("")}</ul><button class="btn ${cur?'':'primary'} sm" data-select-plan="${key}" type="button">${cur?tx("selected"):tx("choose")}</button></article>`; }
  function renderMembership() { const section=document.getElementById("view-membership"); if(!section)return; const p=currentPlan(); section.innerHTML=`<div class="eyebrow">${tx("membership")}</div><h1>${tx("compare")}</h1><p class="sub">${tx("noPayment")}</p><div class="tm-card" style="margin-bottom:14px"><div class="tm-kicker">${tx("current")}</div><div class="tm-plan-head"><div><div class="tm-name">${p.identity}</div><div class="tm-meta">${p.price}</div></div><span class="tm-rank"><strong>TM</strong>${p.identity}</span></div><div class="tm-membership-note">${tx("later")}</div></div><div class="tm-grid">${Object.keys(PLANS).map(planCard).join("")}</div>`; section.querySelectorAll("[data-select-plan]").forEach(btn=>btn.onclick=()=>selectPlan(btn.dataset.selectPlan)); window.tmPayment?.mountOrders(section); }
  // Le plan est appliqué UNIQUEMENT à partir de la réponse du serveur (jamais d'un clic) : appelé après confirmation réelle du paiement.
  window.tmApplyServerPlan = (user, opts = {}) => { if (!user) return; window.tmAccount = { ...(window.tmAccount || {}), ...user }; const code = user.plan || "FREE"; localStorage.setItem("tm_current_plan", code); if (state()?.settings) { state().settings.membership = code; if (typeof save === "function") save(); } const accountLabel = document.querySelector(".tm-auth-account span"); if (accountLabel) accountLabel.textContent = `${user.firstName ? user.firstName + " · " : ""}${user.tradeMindId ? user.tradeMindId + " · " : ""}${user.email || ""} · ${PLANS[code === "PRO MAX" ? "PRO_MAX" : code]?.identity || code}${(user.role || window.tmAccount?.role) === "OWNER" ? " · OWNER" : ""}`; setIdentity(); renderMembership(); renderSurfaces(); if (!opts.silent && typeof toast === "function") toast(`${PLANS[code === "PRO MAX" ? "PRO_MAX" : code]?.identity || code} : ${tx("selected")}`); };
  function selectPlan(key) { const p = PLANS[key]; if (!p || p.code === "FREE") return; if (window.tmAccount?.role === "OWNER") { const fr = lang() === "fr"; window.tmUI?.toast(fr ? "Compte Owner : accès SOVEREIGN gratuit, aucun paiement nécessaire." : "Owner account: free SOVEREIGN access, no payment needed.", { type: "success" }); return; } if (currentPlan().code === p.code && !(window.tmAccount?.subscription_end)) return; if (window.tmPayment) window.tmPayment.open(key); else if (typeof toast === "function") toast(tx("noPayment")); }
  function ensurePlanBuilder() { const settings=document.getElementById("view-settings"); if(!settings||document.getElementById("tm-plan-builder"))return; const heading=document.createElement("div"); heading.className="sechead"; heading.innerHTML=`<span class="idx">02</span><h2>${tx("active")}</h2><span class="rule"></span>`; const card=document.createElement("div"); card.className="tm-card"; card.id="tm-plan-builder"; const anchor=settings.querySelector(".sechead:nth-of-type(3)"); settings.insertBefore(heading,anchor||settings.firstChild); settings.insertBefore(card,anchor||settings.firstChild); renderPlanBuilder(); }
  function renderPlanBuilder() { const host=document.getElementById("tm-plan-builder"); if(!host)return; const p=planBuilder(); host.innerHTML=`<div class="fld"><label>${tx("name")}</label><input data-plan-title value="${esc(p.name||"My Trading Plan")}" placeholder="My Trading Plan"></div><div class="tm-card-head"><div><div class="tm-kicker">${tx("active")}</div><h3>${esc(p.name||tx("foundation"))}</h3><p class="tm-muted">${tx("version")} ${p.version||1} · ${p.confirmations.length} ${tx("confirmations")}</p></div><span class="tm-rank"><strong>TM</strong>${currentPlan().identity}</span></div><div class="tm-builder">${p.confirmations.map((r,i)=>`<div class="tm-builder-row" data-index="${i}"><input data-plan-name value="${esc(r.label)}" aria-label="Confirmation name"><input data-plan-weight type="number" min="0" max="100" step="1" value="${Number(r.weight)||0}" aria-label="Confirmation weight"><button class="iconbtn" data-remove-plan type="button" aria-label="Remove confirmation">×</button></div>`).join("")}</div><div class="tm-builder-total"><span>${tx("total")}</span><strong id="tm-plan-total">${total(p.confirmations)}%</strong></div><div class="tm-auth-error" id="tm-plan-error"></div><div class="tm-plan-actions"><button class="btn sm" id="tm-add-confirm" type="button">+ ${tx("add")}</button><button class="btn primary sm" id="tm-activate-plan" type="button">${p.active?tx("ready"):tx("activate")}</button></div>`; const readRows=()=>[...host.querySelectorAll(".tm-builder-row")].map(row=>({label:row.querySelector("[data-plan-name]").value.trim(),weight:Number(row.querySelector("[data-plan-weight]").value)||0})); const update=()=>{const n=total(readRows());host.querySelector("#tm-plan-total").textContent=`${n}%`;host.querySelector("#tm-plan-total").style.color=n===100?"var(--ok)":"var(--bad)";}; host.querySelectorAll("[data-plan-name],[data-plan-weight]").forEach(el=>el.addEventListener("input",update)); host.querySelectorAll("[data-remove-plan]").forEach(el=>el.onclick=()=>{el.closest(".tm-builder-row").remove();update();}); host.querySelector("#tm-add-confirm").onclick=()=>{const row=document.createElement("div");row.className="tm-builder-row";row.innerHTML=`<input data-plan-name placeholder="HTF Bias" aria-label="Confirmation name"><input data-plan-weight type="number" min="0" max="100" value="0" aria-label="Confirmation weight"><button class="iconbtn" data-remove-plan type="button">×</button>`;row.querySelector("[data-remove-plan]").onclick=()=>{row.remove();update();};row.querySelectorAll("input").forEach(el=>el.oninput=update);host.querySelector(".tm-builder").appendChild(row);}; host.querySelector("#tm-activate-plan").onclick=()=>{const rows=readRows(), names=rows.map(x=>x.label.toLowerCase()).filter(Boolean), error=host.querySelector("#tm-plan-error");if(!rows.length||total(rows)!==100||rows.some(x=>!x.label||x.weight<=0)||new Set(names).size!==names.length){error.textContent=tx("invalid");return;}const old=planBuilder();state().settings.planBuilder={id:old.id||crypto.randomUUID(),name:host.querySelector("[data-plan-title]").value.trim()||"My Trading Plan",version:(old.version||0)+1,active:true,confirmations:rows};if(typeof save==="function")save();error.textContent=tx("saved");renderPlanBuilder();renderAddTradeConfirmations();renderSurfaces();}; }
  function renderAddTradeConfirmations(){const form=document.getElementById("tradeForm");if(!form)return;let host=document.getElementById("tm-trade-confirmations");if(!host){host=document.createElement("div");host.id="tm-trade-confirmations";host.className="tm-confirmations";const smc=document.getElementById("smcChecklist");smc?.parentNode?.insertBefore(host,smc);}const p=planBuilder();host.innerHTML=`<div class="tm-kicker">${tx("active")}</div><h3 style="margin:6px 0 2px">${esc(p.name)}</h3><p class="tm-muted">${p.active&&p.confirmations.length?tx("snapshot"):(lang()==="fr"?"Activez un plan dans Plan Builder pour charger ses confirmations ici.":"Activate a Plan Builder plan to load confirmations here.")}</p>${p.active?p.confirmations.map((r,i)=>`<label class="tm-confirm-row"><input type="checkbox" data-trade-confirm="${i}" data-label="${esc(r.label)}" data-weight="${r.weight}" onchange="window.tmRefactorUpdateScore()"><span>${esc(r.label)}</span><small>${r.weight}%</small></label>`).join(""):""}<div class="tm-builder-total"><span>${lang()==="fr"?"SCORE DU PLAN":"PLAN SCORE"}</span><strong id="tm-trade-plan-score">—</strong></div>`;window.tmRefactorUpdateScore=()=>{const checks=[...host.querySelectorAll("[data-trade-confirm]")],score=checks.length?checks.reduce((n,el)=>n+(el.checked?Number(el.dataset.weight):0),0):null,output=document.getElementById("tm-trade-plan-score");if(output)output.textContent=score==null?"—":`${score} / 100`;return{score,checks};};}
  function snapshotTrade(){const r=window.tmRefactorUpdateScore?.()||{score:null,checks:[]},p=planBuilder();return{planId:p.id,planName:p.name,planVersion:p.version,planConfirmations:r.checks.map(el=>({label:el.dataset.label,weight:Number(el.dataset.weight),selected:el.checked})),planScore:r.score};}
  function guardTradeLimit(){const p=currentPlan();if(!Number.isFinite(p.cap))return true;const count=monthlyTrades().length;if(count>=p.cap){if(typeof toast==="function")toast(`${tx("limit")} : ${tx("viewPlans")}`);go("membership");return false;}return true;}
  // Quota mensuel : le compteur fait foi côté serveur (POST /api/trades/record). Un NOUVEAU trade (ajout ou duplication) n'est enregistré localement qu'après accord du serveur.
  let tradeToken = null, reserving = false;
  const newTradeToken = () => "t" + (window.crypto?.randomUUID ? crypto.randomUUID().replace(/-/g, "") : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  async function reserveTrade(token) {
    const fr = lang() === "fr";
    try {
      const response = await fetch("/api/trades/record", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tradeId: token }) });
      if (response.ok) return true;
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === "TRADE_LIMIT_REACHED") { if (typeof toast === "function") toast(`${tx("limit")} : ${tx("viewPlans")}`); go("membership"); return false; }
      if (response.status === 401) { if (typeof toast === "function") toast(fr ? "Session expirée. Reconnectez-vous." : "Session expired. Please sign in again."); setTimeout(() => location.reload(), 900); return false; }
      if (response.status === 429) { if (typeof toast === "function") toast(fr ? "Trop de requêtes. Réessayez dans un instant." : "Too many requests. Try again shortly."); return false; }
      if (typeof toast === "function") toast(fr ? "Impossible d'enregistrer le trade pour le moment." : "Could not save the trade right now.");
      return false;
    } catch { if (typeof toast === "function") toast(fr ? "Connexion requise pour enregistrer un nouveau trade." : "An internet connection is required to save a new trade."); return false; }
  }
  function gated(base, isNew) {
    return function (event) {
      const self = this, args = arguments;
      if (!isNew.apply(self, args)) return base.apply(self, args);
      event?.preventDefault?.();
      if (reserving) return false;
      if (!guardTradeLimit()) return false;
      reserving = true; tradeToken ||= newTradeToken();
      reserveTrade(tradeToken).then(ok => { reserving = false; if (!ok) return; tradeToken = null; base.apply(self, args); });
      return false;
    };
  }
  function wrapSubmit(){if(window.tmRefactorSubmitWrapped||typeof window.submitTrade!=="function")return;const baseSubmit=window.submitTrade;const plainSubmit=function(event){const before=document.getElementById("editId")?.value,snap=snapshotTrade(),result=baseSubmit.apply(this,arguments);setTimeout(()=>{const candidate=before?state().trades.find(t=>t.id===before):state().trades[state().trades.length-1];if(candidate&&!candidate.planId){Object.assign(candidate,snap);if(typeof save==="function")save();}},0);return result;};window.submitTrade=gated(plainSubmit,()=>!document.getElementById("editId")?.value);if(typeof window.dupTrade==="function"&&!window.tmDupWrapped){const baseDup=window.dupTrade;window.dupTrade=function(id){if(reserving)return;if(!guardTradeLimit())return;reserving=true;const token=newTradeToken();reserveTrade(token).then(ok=>{reserving=false;if(ok)baseDup.call(this,id);});};window.tmDupWrapped=true;}window.tmRefactorSubmitWrapped=true;}
  function danMarkup(){const p=currentPlan(),ts=trades();if(!p.permissions.dan)return`<div class="tm-card"><div class="tm-kicker">DAN</div><h3>DAN : Discipline & Analysis Navigator</h3><p class="tm-muted">${tx("danLocked")}</p><span class="tm-rank"><strong>TM</strong>${p.identity}</span></div>`;const wins=ts.filter(t=>t.result==="win").length;return`<div class="tm-card"><div class="tm-kicker">DAN</div><h3>DAN ${p.dan==="sovereign"?"SOVEREIGN":"COACH"}</h3><p class="tm-muted">${tx("observation")}</p><div class="tm-console"><div class="tm-console-stat"><small>${tx("status")}</small><strong>ACTIVE</strong></div><div class="tm-console-stat"><small>TRADES</small><strong>${ts.length}</strong></div><div class="tm-console-stat"><small>${tx("winRate")}</small><strong>${ts.length?Math.round(wins/ts.length*100):0}%</strong></div></div></div>`;}
  function reviewStats(ts){const pnl=ts.reduce((n,t)=>n+(Number(t.pnl)||0),0),wins=ts.filter(t=>t.result==="win").length,rs=ts.reduce((n,t)=>n+(Number(t.rMultiple)||Number(t.r)||0),0),scores=ts.map(t=>Number(t.planScore??t.smcScore)).filter(Number.isFinite),adherence=ts.length?Math.round(ts.filter(t=>!t.guardianStatus||t.guardianStatus!=="breach").length/ts.length*100):0;return{pnl,wins,rs,scores,adherence};}
  function reviewMarkup(month=false){const now=new Date(),ts=trades().filter(t=>{const d=new Date(`${t.date}T00:00:00`);return month?(d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()):(now-d<=7*86400000);}),s=reviewStats(ts),p=currentPlan(), dan=p.permissions.reviews?(p.dan==="sovereign"?"DAN SOVEREIGN REVIEW":"DAN COACH REVIEW"):tx("statsOnly");return`<div class="tm-card"><div class="tm-kicker">${month?tx("month"):tx("review")}</div><h3>${month?tx("month"):tx("review")}</h3>${ts.length?`<div class="tm-review-stat"><span>${tx("tradesPnl")}</span><b>${ts.length} · ${s.pnl>=0?"+":""}${s.pnl.toFixed(2)}</b></div><div class="tm-review-stat"><span>${tx("winR")}</span><b>${Math.round(s.wins/ts.length*100)}% · ${s.rs.toFixed(2)}R</b></div><div class="tm-review-stat"><span>${tx("planGuardian")}</span><b>${s.adherence}% · ${ts.filter(t=>t.guardianStatus==="breach").length}</b></div><div class="tm-review-stat"><span>${tx("psychologySessions")}</span><b>${ts.filter(t=>t.flags?.length).length} · ${new Set(ts.map(t=>t.session).filter(Boolean)).size}</b></div><div class="tm-review-stat"><span>${tx("setupsScore")}</span><b>${new Set(ts.map(t=>t.setup).filter(Boolean)).size} · ${s.scores.length?(s.scores.reduce((a,b)=>a+b,0)/s.scores.length).toFixed(0):"—"}</b></div><p class="tm-muted" style="margin-top:10px">${dan}</p>`:`<p class="tm-muted">${tx("noData")}</p><button class="btn sm" onclick="go('newtrade')">${tx("create")}</button>`}</div>`;}
  function meritMarkup(){const ts=trades(),plan=planBuilder(),badges=[];const planAligned=ts.length&&ts.filter(t=>!t.guardianStatus||t.guardianStatus!=="breach").length===ts.length;if(ts.length>=3&&planAligned)badges.push("PLAN KEEPER");if(ts.length>=5&&ts.every(t=>Number(t.risk||0)<=Number(state()?.settings?.plan?.maxRisk||999)))badges.push("RISK DISCIPLINE");if(ts.length>=10&&new Set(ts.map(t=>t.date)).size>=5)badges.push("CONSISTENCY");if(ts.length>=20&&plan.active)badges.push("PROCESS MASTER");return`<div class="tm-card"><div class="tm-kicker">${tx("merit")}</div><h3>${tx("merit")}</h3><p class="tm-muted">${tx("badgeNote")}</p><div class="tm-merit-list">${badges.length?badges.map(x=>`<span class="tm-merit">${x}</span>`).join(""):`<span class="tm-muted">${tx("noData")}</span>`}</div></div>`;}
  function renderSurfaces(){injectCss();setIdentity();addNav();membershipView();ensurePlanBuilder();renderPlanBuilder();renderAddTradeConfirmations();wrapSubmit();renderMembership();const dash=document.getElementById("view-dashboard");if(!dash)return;let command=document.getElementById("tm-command-surfaces");if(!command){command=document.createElement("div");command.id="tm-command-surfaces";const mount=dash.querySelector("#dashEmpty")||dash.querySelector(".hero");mount?.insertAdjacentElement("afterend",command);}const p=currentPlan(),count=monthlyTrades().length,cap=Number.isFinite(p.cap)?p.cap:null;command.innerHTML=`<div class="tm-command-grid"><div class="tm-card"><div class="tm-plan-head"><div><div class="tm-kicker">${tx("plan")}</div><div class="tm-name">${esc(planBuilder().name)}</div><div class="tm-meta">${p.identity} · ${p.price}</div></div><span class="tm-rank"><strong>TM</strong>${p.identity}</span></div><div style="margin-top:14px"><div class="tm-mini">${tx("trades")}</div>${cap==null?`<div class="tm-muted" style="margin-top:8px">${tx("unlimited")}</div>`:`<div class="tm-capacity-bar"><i style="width:${Math.min(100,count/cap*100)}%"></i></div><div class="tm-muted">${count} / ${cap} · ${count>=cap?tx("limit"):Math.max(0,cap-count)+" "+tx("remaining")}</div>`}</div><div class="tm-plan-actions"><button class="btn primary sm" onclick="go('membership')">${tx("viewPlans")}</button></div></div>${danMarkup()}<div class="tm-card"><div class="tm-kicker">${tx("recent")}</div><h3>${trades().length?`${trades().length} ${tx("recorded")}`:tx("noTrades")}</h3><p class="tm-muted">${tx("observation")}</p><span class="tm-rank"><strong>TM</strong>${p.identity}</span></div></div><div class="tm-review-grid">${reviewMarkup(false)}${reviewMarkup(true)}</div><div style="margin-top:12px">${meritMarkup()}</div>`;}
  function hook(){if(window.tmRefactorHooked)return;window.tmRefactorHooked=true;const oldRenderAll=window.renderAll;if(typeof oldRenderAll==="function")window.renderAll=function(){const r=oldRenderAll.apply(this,arguments);setTimeout(renderSurfaces,0);return r;};const oldGo=window.go;if(typeof oldGo==="function")window.go=function(v){const r=oldGo.apply(this,arguments);setTimeout(renderSurfaces,0);return r;};const oldLang=window.setLang;if(typeof oldLang==="function")window.setLang=function(){const r=oldLang.apply(this,arguments);setTimeout(renderSurfaces,0);return r;};const oldTheme=window.setThemeMode;if(typeof oldTheme==="function")window.setThemeMode=function(mode){const r=oldTheme.apply(this,arguments);if(document.documentElement.getAttribute("data-theme")!==mode)document.documentElement.setAttribute("data-theme",mode);setTimeout(renderSurfaces,0);return r;};document.addEventListener("tm:theme",()=>setTimeout(renderSurfaces,0));}
  function boot(){injectCss();hook();if(typeof applyTheme==="function")applyTheme();setTimeout(renderSurfaces,100);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
