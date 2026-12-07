"""Liste de mise en ligne dans un vrai navigateur : bandeau, contraste AA, appel à l'action, piège anti-spam, panneau d'audience Owner."""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = str(Path(__file__).resolve().parents[2]); PORT = 7100 + int(time.time()) % 80; BASE = f"http://127.0.0.1:{PORT}"
env = dict(os.environ, PORT=str(PORT), TM_DATA_DIR=tempfile.mkdtemp(prefix="tm-lc-"), TM_ROOT=ROOT, TM_TRUST_XFF="1", OWNER_SETUP_TOKEN="setup-token-test-12345678")
srv = subprocess.Popen(["node", "server.mjs"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
ok_n = fail_n = 0
def check(name, ok, detail=""):
    global ok_n, fail_n
    ok_n += bool(ok); fail_n += (not ok); print(("  PASS " if ok else "  FAIL ") + name, "" if ok else detail)
CONTRAST_JS = """(()=>{const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
const parse=s=>{const m=s.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const p=m[1].split(',').map(x=>parseFloat(x));return {c:p.slice(0,3),a:p.length>3?p[3]:1}};
const bgOf=e=>{let L=[];for(let n=e;n&&n.nodeType===1;n=n.parentElement){const cs=getComputedStyle(n);if(cs.backgroundImage&&cs.backgroundImage!=='none')return null;const b=parse(cs.backgroundColor);if(b&&b.a>0){L.push(b);if(b.a>=.99)break}}let base=[255,255,255];for(let i=L.length-1;i>=0;i--){const l=L[i];base=base.map((v,k)=>Math.round(l.c[k]*l.a+v*(1-l.a)))}return base};
const bad=[];let n=0;for(const e of document.querySelectorAll('body *')){const cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.display==='none'||parseFloat(cs.opacity)<.5)continue;if(![...e.childNodes].some(x=>x.nodeType===3&&x.textContent.trim().length>1))continue;const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.bottom<0)continue;const fg=parse(cs.color),bg=bgOf(e);if(!fg||!bg)continue;n++;
const fgc=fg.a<1?fg.c.map((v,k)=>Math.round(v*fg.a+bg[k]*(1-fg.a))):fg.c;const a=lum(fgc),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);const size=parseFloat(cs.fontSize),bold=parseInt(cs.fontWeight)>=700;const need=(size>=24||(size>=18.66&&bold))?3:4.5;if(ratio<need)bad.push({t:(e.textContent||'').trim().slice(0,24),r:Math.round(ratio*100)/100,need,sel:e.tagName.toLowerCase()+'.'+String(e.className).split(' ')[0]})}return {n,bad}})()"""
BANNER_JS = """(()=>[...document.querySelectorAll('.tm-consent')].length)()"""
try:
    for _ in range(80):
        try: urllib.request.urlopen(BASE + "/api/billing/catalog"); break
        except Exception: time.sleep(.15)
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        pg = b.new_context(viewport={"width": 1280, "height": 800}).new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/"); pg.wait_for_timeout(1600)
        check("5. Bandeau d'information visible à la première visite, avec deux choix et un lien « en savoir plus »", pg.evaluate(BANNER_JS) == 1 and pg.locator(".tm-consent button").count() == 2 and pg.locator('.tm-consent a[href="/legal.html#cookies"]').count() == 1)
        pg.locator(".tm-consent button.ok").click(); pg.reload(); pg.wait_for_timeout(1500); check("5. Après le choix, le bandeau ne réapparaît pas", pg.evaluate(BANNER_JS) == 0)
        check("20. Lien principal vers la plateforme visible dès l'ouverture", pg.evaluate("[...document.querySelectorAll('a[href=\"/app\"]')].some(a=>{const r=a.getBoundingClientRect();return r.width>0&&r.top<innerHeight})"))
        pg.evaluate("document.querySelector('#start').scrollIntoView({behavior:'instant'})"); pg.wait_for_timeout(400); check("20. Appel à l'action visible en fin de page", pg.evaluate("[...document.querySelectorAll('#start a')].some(a=>a.getBoundingClientRect().width>0)"))
        for (w, h) in [(1280, 800), (390, 844)]:
            c2 = b.new_context(viewport={"width": w, "height": h}); c2.add_init_script("try{localStorage.setItem('tm_consent_v1','essential')}catch(e){}")
            for path_, label in [("/", "accueil"), ("/legal.html", "mentions légales"), ("/page-introuvable", "page 404")]:
                q = c2.new_page(); q.goto(BASE + path_); q.wait_for_timeout(1200); res = q.evaluate(CONTRAST_JS)
                check(f"13. Contraste AA ({label}, {w}px) : {res['n']} textes mesurés, {len(res['bad'])} sous le seuil", not res["bad"], str(sorted(res["bad"], key=lambda x: x["r"])[:3])); q.close()
            c2.close()
        ap = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ap.goto(BASE + "/app"); ap.wait_for_timeout(1500)
        f = ap.evaluate("""(()=>{const f=document.querySelector('#tm-auth-card form');if(!f)return null;const hp=f.querySelector('input[name=website]');const r=hp.getBoundingClientRect();return {hidden:r.left<-100||r.width<=2,ac:[...f.querySelectorAll('input:not([name=website])')].every(i=>i.autocomplete)}})()""")
        check("17-18. Formulaire d'authentification : piège anti-spam invisible, saisie assistée sur tous les champs", bool(f) and f["hidden"] and f["ac"], str(f))
        # Owner : audience et installation
        octx = b.new_context(viewport={"width": 1280, "height": 900}); req = octx.request; H = {"content-type": "application/json", "x-forwarded-for": "10.60.0.1"}
        req.post(BASE + "/api/owner/setup", data=json.dumps({"token": "setup-token-test-12345678", "email": "o@example.com", "password": "Owner-Password-2026!x", "confirmPassword": "Owner-Password-2026!x"}), headers=H)
        req.post(BASE + "/api/auth/login", data=json.dumps({"email": "o@example.com", "password": "Owner-Password-2026!x"}), headers=H)
        op = octx.new_page(); op.on("pageerror", lambda e: errs.append(str(e))); op.goto(BASE + "/owner"); op.wait_for_timeout(3500)
        check("19. Centre de mission : panneau d'audience anonyme affiché", op.locator(".of-audience").count() == 1, op.evaluate("document.querySelector('#of-mission')?'mission présent':'mission absent'"))
        check("Owner : manifeste d'application lié (installable)", op.locator('link[rel=manifest][href="/owner-manifest.webmanifest"]').count() == 1)
        check("Aucune erreur JavaScript", not errs, str(errs[:2])); b.close()
finally: srv.terminate()
print(f"RÉSULTAT: {ok_n} réussis, {fail_n} échoués"); sys.exit(1 if fail_n else 0)
