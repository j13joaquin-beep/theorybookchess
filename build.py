"""Builds the Tempo static site from openings.json.
Usage: python build.py [BASE_URL]   e.g. python build.py https://name.github.io/tempo
"""
import json, sys, html, datetime, os

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://example.com").rstrip("/")
SITE = "Tempo"
ops = json.load(open(os.path.join(ROOT, "openings.json"), encoding="utf8"))
by = {o["slug"]: o for o in ops}
e = html.escape
side_name = {"w": "White", "b": "Black"}
GROUPS = [
    ("white", "Openings for White", "You make the first move and set the plan."),
    ("e4", "Defenses against 1.e4", "You play Black after White opens with the king's pawn."),
    ("d4", "Defenses against 1.d4", "You play Black after White opens with the queen's pawn."),
]
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400;62..125,600;62..125,700;62..125,800&family=Noto+Sans+Symbols+2&display=swap" rel="stylesheet">')


def moves_text(moves, n=None):
    out = []
    for i, m in enumerate(moves[:n] if n else moves):
        out.append((f"{i // 2 + 1}." if i % 2 == 0 else "") + m[0])
    return " ".join(out)


def num(i, san):
    return f"{i // 2 + 1}." + ("…" if i % 2 else "") + san


def head(title, desc, path, prefix, extra=""):
    url = BASE + "/" + path
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta name="theme-color" content="#1F1510">
<meta name="google-site-verification" content="YutSeCFAC0hM-NueQ_4YPt6oKrl_ncrKyfS_hCR8iJs">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8' fill='%23E8CFA0'/%3E%3Cpath d='M0 0h4v4H0zM4 4h4v4H4z' fill='%238A5A35'/%3E%3C/svg%3E">
{FONTS}
<link rel="stylesheet" href="{prefix}assets/style.css">
{extra}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
"""


def topbar(prefix, current=""):
    return f"""<header class="topbar"><a class="logo" href="{prefix or './'}">TEMPO</a>
<nav aria-label="Main"><a href="{prefix}#openings"{' aria-current="page"' if current == 'openings' else ''}>Openings</a><a class="hide-sm" href="{prefix}#how">How it works</a><a href="{prefix}#themes">Board themes</a></nav></header>"""


def footer():
    return f"""<footer class="footer"><span>{SITE}: a free, interactive chess opening trainer.</span><span>Works on phones, tablets and desktops. Your progress stays in this browser.</span></footer>"""


def scripts(prefix):
    return f'<script src="{prefix}assets/engine.js"></script><script src="{prefix}assets/openings.js"></script><script src="{prefix}assets/app.js"></script>'


def card(o, prefix):
    return f"""<a class="op" href="{prefix}openings/{o['slug']}.html" data-slug="{o['slug']}">
<div class="thumb" data-thumb="{o['slug']}"></div>
<div><h4>{e(o['name'])}</h4><p class="moves">{e(moves_text(o['lines'][0]['moves'], 6))}</p>
<p class="meta"><span class="lvl">{o['level']}</span><span>You play {side_name[o['side']]}</span><span>{o['eco']}</span></p></div></a>"""


def build_home():
    title = f"{SITE}: Learn Chess Openings on an Interactive Board"
    desc = f"Learn {len(ops)} chess openings move by move. Play them on an interactive board, get corrected when you leave the line, and see the reason behind every move. Free."
    ld = {"@context": "https://schema.org", "@type": "WebSite", "name": SITE, "url": BASE + "/", "description": desc}
    groups = "".join(
        f"""<div class="group"><h3>{t}<span>{s}</span></h3><div class="cards">{''.join(card(o, '') for o in ops if o['group'] == g)}</div></div>"""
        for g, t, s in GROUPS)
    page = head(title, desc, "", "", f'<script type="application/ld+json">{json.dumps(ld)}</script>') + f"""
<main id="main">
<section class="hero">
  <div class="hero-board" data-hero role="img" aria-label="Chess board showing the Italian Game"></div>
  <div class="hero-text">
    <a class="logo" href="./">TEMPO</a>
    <h1>Every opening, square by square.</h1>
    <p class="lede">Choose a line. Move the pieces. Get corrected the moment you leave the book, with the reason behind every move.</p>
    <div class="actions"><a class="btn" href="#openings">Browse {len(ops)} openings</a><a class="btn ghost" href="openings/italian-game.html">Start with the Italian Game</a></div>
    <p class="now"><span>Now showing: Italian Game</span><span data-hero-moves>Starting position</span></p>
  </div>
</section>
<section class="section" id="openings">
  <div class="section-head"><h2>Openings</h2><p>Each one opens a guided board. You play your side; Tempo plays the other and explains every move.</p></div>
  {groups}
</section>
<section class="section" id="how">
  <div class="section-head"><h2>How it works</h2></div>
  <ol class="steps">
    <li><h3>Pick an opening</h3><p>Start with a Beginner line, or jump to the one you face most often.</p></li>
    <li><h3>Play the moves</h3><p>Drag or tap your pieces. The other side answers instantly, and each move comes with a short reason.</p></li>
    <li><h3>Get corrected</h3><p>Leave the line and the move is taken back with an explanation. Hints go from an idea, to the piece, to the exact move.</p></li>
  </ol>
</section>
<section class="section" id="themes">
  <div class="theme-demo">
    <div><div class="section-head"><h2>Board themes</h2></div><p style="color:var(--muted);max-width:30em;margin-bottom:28px">Six boards and three piece sets. Your choice is saved and used on every opening.</p><div class="settings" data-settings></div></div>
    <div class="thumb-lg" data-thumb="ruy-lopez" style="max-width:440px;width:100%"></div>
  </div>
</section>
</main>
{footer()}
{scripts('')}
</body></html>"""
    open(os.path.join(ROOT, "index.html"), "w", encoding="utf8").write(page)


def build_opening(o):
    side = side_name[o["side"]]
    first = o["lines"][0]["moves"]
    title = f"{o['name']} ({o['eco']}): Learn It Move by Move | {SITE}"
    desc = f"Learn the {o['name']} interactively as {side}: {moves_text(first, 6)}. {o['summary']}"[:300]
    ld = {"@context": "https://schema.org", "@type": "LearningResource", "name": f"Learn the {o['name']}",
          "description": o["summary"], "educationalLevel": o["level"], "learningResourceType": "Interactive exercise",
          "url": f"{BASE}/openings/{o['slug']}.html", "isAccessibleForFree": True, "inLanguage": "en"}
    tabs = ""
    if len(o["lines"]) > 1:
        tabs = '<div class="tabs" role="group" aria-label="Line">' + "".join(
            f'<button type="button" data-line="{i}" aria-pressed="{str(i == 0).lower()}">{e(l["name"])}</button>' for i, l in enumerate(o["lines"])) + "</div>"
    lines_html = ""
    mistakes = []
    for l in o["lines"]:
        lines_html += f"<h3>{e(l['name'])}</h3><ol class=\"moves-full\">" + "".join(
            f"<li><b>{e(num(i, m[0]))}</b><span>{e(m[1])}</span></li>" for i, m in enumerate(l["moves"])) + "</ol>"
        for i, m in enumerate(l["moves"]):
            if len(m) > 3:
                for bad, why in m[3].items():
                    key = (num(i, bad), why)
                    if key not in [(x[0], x[1]) for x in mistakes]:
                        mistakes.append((num(i, bad), why, num(i, m[0])))
    mist_html = "".join(f'<p class="mistake"><b>{e(b)}</b> instead of {e(g)}. {e(w)}</p>' for b, w, g in mistakes[:8])
    related = [x for x in ops if x["slug"] != o["slug"] and (x["group"] == o["group"])][:5]
    page = head(title, desc, f"openings/{o['slug']}.html", "../",
                f'<script type="application/ld+json">{json.dumps(ld)}</script>') + topbar("../") + f"""
<main id="main">
<section class="trainer" data-trainer="{o['slug']}">
  <div class="board-col"><div id="board" role="application" aria-label="Chess board"></div></div>
  <div class="panel">
    <div>
      <h1>{e(o['name'])}</h1>
      <p class="sub"><span class="lvl">{o['level']}</span><span>You play {side}</span><span>ECO {o['eco']}</span></p>
    </div>
    {tabs}
    <div class="coach" aria-live="polite" data-tone="neutral"></div>
    <div class="controls">
      <button type="button" class="primary" data-act="hint">Hint <kbd>H</kbd></button>
      <button type="button" data-act="back">Take back</button>
      <button type="button" data-act="restart">Restart</button>
      <button type="button" data-act="flip">Flip board</button>
    </div>
    <div class="after" hidden>
      <button type="button" class="btn" data-act="again">Practice again</button>
      <button type="button" class="btn ghost" data-act="test">Test mode</button>
      <button type="button" class="btn ghost" data-act="next">Next line</button>
    </div>
    <div class="progress"><span class="progress-text">Move 1</span><div class="progress-bar"><div class="progress-fill"></div></div></div>
    <div class="mode"><span id="lbl-mode">Mode</span><div class="seg" role="group" aria-labelledby="lbl-mode"><button type="button" data-mode="learn" aria-pressed="true">Learn</button><button type="button" data-mode="test" aria-pressed="false">Test</button></div></div>
    <ol class="line-list" aria-label="Moves played"></ol>
    <details class="board-settings"><summary>Board and pieces</summary><div class="settings" data-settings></div></details>
  </div>
</section>
<article class="guide">
  <div>
    <h2>How the {e(o['name'])} works</h2>
    <p>{e(o['summary'])}</p>
    <h3>Key ideas</h3>
    <ul>{''.join(f'<li>{e(i)}</li>' for i in o['ideas'])}</ul>
    {'<h3>Common mistakes</h3>' + mist_html if mist_html else ''}
    <h3>More openings like this</h3>
    <p class="more">{''.join(f'<a href="{x["slug"]}.html">{e(x["name"])}</a>' for x in related)}</p>
  </div>
  <div>
    <h2>Every move, explained</h2>
    {lines_html}
  </div>
</article>
</main>
{footer()}
{scripts('../')}
</body></html>"""
    os.makedirs(os.path.join(ROOT, "openings"), exist_ok=True)
    open(os.path.join(ROOT, "openings", o["slug"] + ".html"), "w", encoding="utf8").write(page)


def build_misc():
    open(os.path.join(ROOT, "assets", "openings.js"), "w", encoding="utf8").write(
        "window.OPENINGS = " + json.dumps(ops, ensure_ascii=False) + ";\n")
    today = datetime.date.today().isoformat()
    urls = [BASE + "/"] + [f"{BASE}/openings/{o['slug']}.html" for o in ops]
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf8").write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "".join(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>\n" for u in urls) + "</urlset>\n")
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf8").write(f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
    nf = head(f"Page not found | {SITE}", "This page does not exist.", "404.html", "./") + topbar("./") + \
        '<main id="main" class="section"><h2 class="wide" style="font-size:44px">That square is empty.</h2><p style="color:var(--muted);margin:16px 0 28px">The page you asked for does not exist.</p><a class="btn" href="./">See all openings</a></main>' + footer() + "</body></html>"
    open(os.path.join(ROOT, "404.html"), "w", encoding="utf8").write(nf)


build_misc()
build_home()
for o in ops:
    build_opening(o)
print("built", len(ops), "openings for", BASE)
