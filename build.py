"""Builds the TheoryBookChess static site from openings.json.
Usage: python build.py [BASE_URL]   e.g. python build.py https://name.github.io/tempo
"""
import json, re, sys, html, datetime, os, hashlib, subprocess

ROOT = os.path.dirname(os.path.abspath(__file__))
BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://example.com").rstrip("/")
SITE = "TheoryBookChess"
ops = json.load(open(os.path.join(ROOT, "openings.json"), encoding="utf8"))
puzzles = json.load(open(os.path.join(ROOT, "puzzles.json"), encoding="utf8"))
# link each puzzle to the course for its opening when there is one ("Caro-Kann Defense: ..." -> caro-kann-defense)
def _norm(t):
    return re.sub(r"[’']s?(?=\s|$)", "", t).lower()
for _z in puzzles:
    if not _z.get("opening"):
        _n = _norm(_z.get("name", ""))
        # the course name must appear in the opening's name ("Italian Game: Evans Gambit" -> Evans Gambit);
        # a course without a colon also matches by family ("King's Gambit Accepted" -> King's Gambit)
        _m = [o for o in ops if _norm(o["name"]) in _n or (":" not in o["name"] and _n.startswith(_norm(o["name"])))]
        _m.sort(key=lambda o: (-len(o["name"]), -_n.find(_norm(o["name"]))))
        _z["opening"] = (_m or [{"slug": None}])[0]["slug"]
by = {o["slug"]: o for o in ops}
def gen_line(o):
    g = sorted((z for z in puzzles if z.get("opening") == o["slug"] and z.get("gen")), key=lambda z: z["rating"])
    if not g:
        return ""
    return (f'<p class="practice-link">Puzzles: <a href="../puzzles.html?p={g[0]["id"]}">{len(g)} rated puzzle{"s" if len(g) > 1 else ""}</a> '
            f'come from mistakes in this opening, rated {g[0]["rating"]} to {g[-1]["rating"]}.</p>')
e = html.escape
side_name = {"w": "White", "b": "Black"}
LEVELS = [
    ("Beginner", "Under 1000 Elo", "beginner", "New to openings. Simple plans: take the center, develop, castle."),
    ("Intermediate", "1000 to 1500 Elo", "intermediate", "You know the basics. Lines with clearer pawn structures and a few tricks."),
    ("Advanced", "1500 to 2000 Elo", "advanced", "Sharper lines where move order matters and plans run deeper."),
    ("Master", "2000+ Elo", "master", "Concrete, theory-heavy systems played at the highest level."),
]
ELO = {l[0]: l[1] for l in LEVELS}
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
<html lang="en" data-theme="midnight">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{SITE}">
<meta name="application-name" content="{SITE}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta name="theme-color" content="#1F1510">
<meta name="google-site-verification" content="YutSeCFAC0hM-NueQ_4YPt6oKrl_ncrKyfS_hCR8iJs">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8' fill='%23E8CFA0'/%3E%3Cpath d='M0 0h4v4H0zM4 4h4v4H4z' fill='%238A5A35'/%3E%3C/svg%3E">
{FONTS}
<link rel="stylesheet" href="{prefix}assets/style.css?v={ver('style.css')}">
<script>try{{var t=new URLSearchParams(location.search).get('theme')||localStorage.getItem('tempo-theme');if(t==='paper')t='blossom';document.documentElement.dataset.theme=['midnight','walnut','tournament','ink','cobalt','blossom'].indexOf(t)>-1?t:'midnight'}}catch(e){{document.documentElement.dataset.theme='midnight'}}</script>
{extra}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
"""


ICON = {
    "openings": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
    "practice": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>',
    "puzzles": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4.5a2.5 2.5 0 1 1 5 0H18v4.5a2.5 2.5 0 1 1 0 5V21H4z"/></svg>',
    "sound": '<svg class="ic ic-on" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/></svg><svg class="ic ic-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 10l4 4M20 10l-4 4"/></svg>',
    "clock": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 3h5"/></svg>',
    "dice": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>',
    "review": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 16v-5M12 16V6M17 16v-8"/></svg>',
    "download": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
}


def topbar(prefix, current=""):
    return f"""<header class="topbar"><a class="logo" href="{prefix or './'}" aria-label="TheoryBookChess home">TheoryBook<span>Chess</span></a>
<nav aria-label="Main"><a class="nav-link" href="{prefix}openings/"{' aria-current="page"' if current == 'openings' else ''}>{ICON['openings']}<span>Openings</span></a><a class="nav-link" href="{prefix}play.html"{' aria-current="page"' if current == 'play' else ''}>{ICON['practice']}<span>Practice</span></a><a class="nav-link" href="{prefix}puzzles.html"{' aria-current="page"' if current == 'puzzles' else ''}>{ICON['puzzles']}<span>Puzzles</span></a>
<button type="button" class="sound-btn" data-sound-toggle aria-pressed="true" aria-label="Sound on. Turn sound off">{ICON['sound']}</button>
<div class="theme-wrap"><button type="button" class="theme-btn" data-settings-toggle aria-expanded="false" aria-controls="theme-pop"><span class="swatch" data-current-swatch aria-hidden="true"></span><span class="lbl">Theme</span></button>
<div class="theme-pop" id="theme-pop" hidden><div class="settings" data-settings></div></div></div></nav></header>"""


def footer():
    return f"""<footer class="footer"><span>{SITE}: a free, interactive chess opening trainer.</span><span>Works on phones, tablets and desktops. Your progress stays in this browser.</span></footer>"""


def ver(name):
    """Content hash so browsers fetch a fresh copy whenever a file changes."""
    return hashlib.md5(open(os.path.join(ROOT, "assets", name), "rb").read()).hexdigest()[:8]


def scripts(prefix, extra=()):
    names = ["fx.js", "sfx.js", "engine.js", "openings.js", *extra, "app.js"]
    return "".join(f'<script src="{prefix}assets/{n}?v={ver(n)}"></script>' for n in names)


def card(o, prefix):
    return f"""<a class="op" href="{prefix}openings/{o['slug']}.html" data-slug="{o['slug']}">
<div class="thumb" data-thumb="{o['slug']}"></div>
<div><h3>{e(o['name'])}</h3><p class="moves">{e(moves_text(o['lines'][0]['moves'], 6))}</p>
<p class="meta"><span>You play {side_name[o['side']]}</span><span>ECO {o['eco']}</span></p></div></a>"""


def build_home():
    title = f"{SITE}: Learn Chess Openings on an Interactive Board"
    desc = f"TheoryBookChess is a free chess opening trainer. Learn {len(ops)} chess openings move by move, from beginner to master. Play them on an interactive board, get corrected when you leave the line, and see the reason behind every move. Free."
    ld = {"@context": "https://schema.org", "@type": "WebSite", "name": SITE, "alternateName": ["Theory Book Chess", "TheoryBook Chess"], "url": BASE + "/", "description": desc}
    page = head(title, desc, "", "", f'<script type="application/ld+json">{json.dumps(ld)}</script>').replace("<body>", '<body class="home">') + topbar("") + f"""
<main id="main" class="hero">
  <div class="hero-board"><div data-hero role="img" aria-label="Chess board playing through the Italian Game"></div></div>
  <div class="hero-text">
    <h1>Every opening, square by square.</h1>
    <p class="lede">Choose a line. Move the pieces. Get corrected the moment you leave the book, with the reason behind every move.</p>
    <div class="actions"><a class="btn" href="openings/">{ICON['openings']}View openings</a><a class="btn ghost" href="play.html">{ICON['practice']}Practice vs Stockfish</a><a class="btn ghost" href="puzzles.html">{ICON['puzzles']}Opening puzzles</a></div>
    <p class="now"><span>Now showing: Italian Game</span><span data-hero-moves>Starting position</span></p>
  </div>
</main>
{scripts('')}
</body></html>"""
    open(os.path.join(ROOT, "index.html"), "w", encoding="utf8").write(page)


def build_index():
    title = f"All Chess Openings by Level, Beginner to Master | {SITE}"
    desc = f"{len(ops)} interactive chess openings sorted by rating: Beginner (under 1000), Intermediate (1000 to 1500), Advanced (1500 to 2000) and Master (2000+)."
    jump = "".join(f'<a href="#{k}">{n}<span>{elo}</span></a>' for n, elo, k, _ in LEVELS)
    secs = "".join(
        f"""<section class="level" id="{k}" aria-labelledby="h-{k}"><div class="level-head"><h2 id="h-{k}">{n}</h2><span class="elo">{elo}</span><p>{d}</p></div>
<div class="cards">{''.join(card(o, '../').replace('../openings/', '') for o in ops if o['level'] == n)}</div></section>"""
        for n, elo, k, d in LEVELS)
    page = head(title, desc, "openings/", "../") + topbar("../", "openings") + f"""
<main id="main">
<div class="page-head"><h1>Openings</h1><p>Pick a level that matches your rating. Each opening opens a guided board: you play your side, TheoryBookChess plays the other and explains every move.</p><nav class="jump" aria-label="Levels">{jump}</nav></div>
{secs}
</main>
{footer()}
{scripts('../')}
</body></html>"""
    open(os.path.join(ROOT, "openings", "index.html"), "w", encoding="utf8").write(page)


def build_opening(o):
    side = side_name[o["side"]]
    first = o["lines"][0]["moves"]
    title = f"{o['name']} ({o['eco']}): Learn It Move by Move | {SITE}"
    desc = f"Learn the {o['name']} interactively as {side}: {moves_text(first, 6)}. {o['summary']}"[:300]
    ld = {"@context": "https://schema.org", "@type": "LearningResource", "name": f"Learn the {o['name']}",
          "description": o["summary"], "educationalLevel": f"{o['level']} ({ELO[o['level']]})", "learningResourceType": "Interactive exercise",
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
    related = [x for x in ops if x["slug"] != o["slug"] and (x["level"] == o["level"] or x["group"] == o["group"])][:6]
    page = head(title, desc, f"openings/{o['slug']}.html", "../",
                f'<script type="application/ld+json">{json.dumps(ld)}</script>') + topbar("../") + f"""
<main id="main">
<section class="trainer" data-trainer="{o['slug']}">
  <div class="board-col"><div id="board" role="application" aria-label="Chess board"></div></div>
  <div class="panel">
    <div>
      <h1>{e(o['name'])}</h1>
      <p class="sub"><span class="lvl">{o['level']}, {ELO[o['level']]}</span><span>You play {side}</span><span>ECO {o['eco']}</span></p>
    </div>
    {tabs}
    <div class="coach" aria-live="polite" data-tone="neutral"></div>
    <div class="controls">
      <button type="button" class="primary" data-act="hint">Hint <kbd>H</kbd></button>
      <button type="button" data-act="back">Take back</button>
      <button type="button" data-act="restart">Restart</button>
    </div>
    <div class="after" hidden>
      <button type="button" class="btn" data-act="again">Practice again</button>
      <button type="button" class="btn ghost" data-act="test">Test mode</button>
      <button type="button" class="btn ghost" data-act="next">Next line</button>
      <a class="btn ghost" href="../play.html?opening={o['slug']}&amp;mode=coach">Play it vs Stockfish</a>
    </div>
    <div class="progress"><span class="progress-text">Move 1</span><div class="progress-bar"><div class="progress-fill"></div></div></div>
    <div class="mode"><span id="lbl-mode">Mode</span><div class="seg" role="group" aria-labelledby="lbl-mode"><button type="button" data-mode="learn" aria-pressed="true">Learn</button><button type="button" data-mode="test" aria-pressed="false">Test</button></div></div>
    <ol class="line-list" aria-label="Moves played"></ol>
    <p class="practice-link"><a href="../play.html?opening={o['slug']}&amp;mode=coach">Practice the {e(o['name'])} against Stockfish</a>, with a coach that guides you through the line.</p>
    {''.join(f'<p class="practice-link">Puzzle: <a href="../puzzles.html?p={z["id"]}">{e(z["name"])}</a>, a trap from this opening.</p>' for z in puzzles if z.get('opening') == o['slug'] and not z.get('gen'))}{gen_line(o)}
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
    open(os.path.join(ROOT, "assets", "puzzles-data.js"), "w", encoding="utf8").write(
        "window.PUZZLES = " + json.dumps(puzzles, ensure_ascii=False) + ";\n")
    urls = [BASE + "/", BASE + "/openings/", BASE + "/play.html", BASE + "/puzzles.html"] + [f"{BASE}/openings/{o['slug']}.html" for o in ops]
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf8").write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "".join(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>\n" for u in urls) + "</urlset>\n")
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf8").write(f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
    nf = head(f"Page not found | {SITE}", "This page does not exist.", "404.html", "./") + topbar("./") + \
        '<main id="main" class="section"><h2 class="wide" style="font-size:44px">That square is empty.</h2><p style="color:var(--muted);margin:16px 0 28px">The page you asked for does not exist.</p><a class="btn" href="./">See all openings</a></main>' + footer() + "</body></html>"
    open(os.path.join(ROOT, "404.html"), "w", encoding="utf8").write(nf)


def build_play():
    title = f"Practice Chess Openings vs Stockfish, with a Coach | {SITE}"
    desc = "Play Stockfish at any rating from 400 to 3000 Elo. Coach mode names your opening, guides you through it with hints and grades every move. Test mode is just you and the engine, or play a friend on the same device."
    levels = "".join(f'<button type="button" data-elo="{v}">{n}</button>' for n, v in [("Beginner", 800), ("Intermediate", 1250), ("Advanced", 1750), ("Master", 2200)])
    page = head(title, desc, "play.html", "") + topbar("", "play") + f"""
<main id="main">
<section class="trainer" data-play>
  <div class="board-col"><div class="board-wrap"><div class="evalbar" hidden role="img" aria-label="Evaluation"><span class="ev-num">0.0</span></div><div id="board" role="application" aria-label="Chess board"></div></div></div>
  <div class="panel">
    <div class="setup">
      <h1>Practice vs Stockfish</h1>
      <p class="intro">Play a full game against the world’s strongest chess engine, turned down to your level.</p>
      <div class="field"><span class="set-label" id="lbl-pmode">Mode</span>
        <div class="seg seg-wide" role="group" aria-labelledby="lbl-pmode"><button type="button" data-mode="coach" aria-pressed="true">Coach</button><button type="button" data-mode="free" aria-pressed="false">Test</button><button type="button" data-mode="friend" aria-pressed="false">Play a friend</button></div>
        <p class="mode-help" data-for="free" hidden>Just you and Stockfish: no hints or coaching. See how you did in the review at the end.</p>
        <p class="mode-help" data-for="friend" hidden>Two players, one device. Take turns on the same board; both sides get a full review at the end.</p>
        <p class="mode-help" data-for="coach">The coach names your opening, gives hints, and explains how good each of your moves was and why.</p>
      </div>
      <label class="field opening-row"><span class="set-label">Opening</span><select id="opening"></select><span class="opening-note"></span></label>
      <div class="field color-row"><span class="set-label" id="lbl-color">You play</span>
        <div class="seg" role="group" aria-labelledby="lbl-color"><button type="button" data-color="w" aria-pressed="true">White</button><button type="button" data-color="b" aria-pressed="false">Black</button><button type="button" data-color="random" aria-pressed="false">Random</button></div></div>
      <div class="field strength-row"><label class="set-label" for="elo">Stockfish strength</label>
        <div class="elo-row"><input type="range" id="elo" min="400" max="3000" step="50" value="1250"><output id="elo-out" for="elo"></output></div>
        <div class="elo-chips" role="group" aria-label="Strength presets">{levels}</div></div>
      <label class="field follow-row check"><input type="checkbox" id="follow" checked> <span>Stockfish plays the opening’s main line, then plays freely</span></label>
      <div class="field friend-row" hidden>
        <label class="check"><input type="checkbox" id="flip-each" checked> <span>Turn the board around after every move</span></label>
        <label class="check"><input type="checkbox" id="show-grades" checked> <span>Grade each move during the game</span></label>
      </div>
      <label class="field eval-row check"><input type="checkbox" id="show-eval" checked> <span>Show the evaluation bar</span></label>
      <div class="field hq-row"><label class="check"><input type="checkbox" id="hq"> <span>High accuracy analysis</span></label><span class="hq-note">Uses the full Stockfish engine for grading and game review. Downloads about 99 MB once, then stays on this device for every visit. Best on a computer.</span><span class="hq-status" aria-live="polite"></span></div>
      <button type="button" class="btn" data-act="start">Start game</button>
    </div>
    <div class="game" hidden>
      <div><p class="vs-row"><span class="vs"></span><span class="mode-tag"></span></p>
        <h1 class="op-name">Starting position</h1><p class="phase sub">Opening</p></div>
      <div class="coach" aria-live="polite" data-tone="neutral"></div>
      <div class="pause" hidden><button type="button" class="btn" data-act="back">Take back and try again</button><button type="button" class="btn ghost" data-act="resume">Play on with this move</button></div>
      <div class="controls">
        <button type="button" class="primary" data-act="hint">Hint <kbd>H</kbd></button>
        <button type="button" data-act="back">Take back</button>
        <button type="button" data-act="restart">Restart</button>
        <button type="button" data-act="setup">New game</button>
        <button type="button" data-act="finish">{ICON['review']}Finish &amp; review</button>
        <button type="button" data-act="pgn" class="icon-only" aria-label="Download game as PGN" title="Download PGN">{ICON['download']}</button>
      </div>
      <div class="review-bar">
        <button type="button" data-act="rv-first" aria-label="First move">&laquo;</button>
        <button type="button" data-act="rv-prev" aria-label="Previous move">&lsaquo;</button>
        <span class="review-pos">0 / 0</span>
        <button type="button" data-act="rv-next" aria-label="Next move">&rsaquo;</button>
        <button type="button" data-act="rv-last" aria-label="Last move">&raquo;</button>
        <button type="button" data-act="rv-exit">Done</button>
      </div>
      <div class="summary" hidden></div>
      <ol class="game-list" aria-label="Moves played"></ol>
    </div>
  </div>
</section>
</main>
<footer class="footer"><span>Stockfish 19 runs in your browser (<a href="https://github.com/official-stockfish/Stockfish">source</a>, <a href="https://github.com/nmrugg/stockfish.js">web build</a>, <a href="assets/stockfish/Copying.txt">GPL-3 license</a>). Opening names from <a href="https://github.com/lichess-org/chess-openings">Lichess</a> (public domain).</span></footer>
{scripts('', ('eco.js',))}<script src="assets/play.js?v={ver('play.js')}"></script>
</body></html>"""
    open(os.path.join(ROOT, "play.html"), "w", encoding="utf8").write(page)


def build_puzzles():
    title = f"Chess Opening Puzzles by Rating | {SITE}"
    pz_index = json.load(open(os.path.join(ROOT, "assets", "pz", "index.json"), encoding="utf8")) if os.path.exists(os.path.join(ROOT, "assets", "pz", "index.json")) else {"total": 0}
    total = len(puzzles) + pz_index["total"]
    desc = f"{total:,} interactive chess puzzles from real openings, rated 400 to 3000. Pick a rating range, beat the clock, keep your streak going and learn the traps."
    page = head(title, desc, "puzzles.html", "") + topbar("", "puzzles") + f"""
<main id="main">
<section class="trainer" data-puzzles>
  <div class="board-col"><div id="board" role="application" aria-label="Chess board"></div></div>
  <div class="panel">
    <div class="pz-meta">
      <span class="pz-badge">Puzzle rating <b class="pz-rating">-</b></span>
      <span class="pz-streak" title="Puzzles solved in a row on the first try, with no hints">Streak <b class="pz-run">0</b><small>Best <span class="pz-best">0</span></small></span>
      <span class="pz-clock">{ICON['clock']}<b class="pz-time" aria-live="off">0:00</b></span>
    </div>
    <div>
      <h1 class="pz-title">Opening puzzles</h1>
      <p class="sub pz-from"></p>
    </div>
    <div class="coach" aria-live="polite" data-tone="neutral"></div>
    <div class="controls">
      <button type="button" class="primary" data-act="hint">Hint <kbd>H</kbd></button>
      <button type="button" data-act="retry">Retry</button>
      <button type="button" data-act="next">Next puzzle</button>
      <button type="button" data-act="random">{ICON['dice']}Random puzzle</button>
    </div>
    <div class="pz-done" hidden><button type="button" class="btn" data-act="next">{ICON['puzzles']}Next puzzle</button></div>
    <div class="pz-range">
      <div class="pz-range-head"><span class="set-label" id="lbl-range">Puzzle rating range</span><output class="range-out" for="pz-lo pz-hi"></output></div>
      <div class="dual" role="group" aria-labelledby="lbl-range">
        <div class="dual-track"><i class="range-fill"></i></div>
        <input type="range" id="pz-lo" aria-label="Lowest puzzle rating">
        <input type="range" id="pz-hi" aria-label="Highest puzzle rating">
      </div>
      <div class="pz-range-foot"><span class="range-count"></span><span class="pz-count"></span></div>
    </div>
  </div>
</section>
</main>
<footer class="footer"><span>Most puzzles come from the <a href="https://database.lichess.org/#puzzles">Lichess puzzle database</a> (public domain), filtered to positions from the opening.</span></footer>
{scripts('', ('puzzles-data.js',))}<script src="assets/puzzles.js?v={ver('puzzles.js')}"></script>
</body></html>"""
    open(os.path.join(ROOT, "puzzles.html"), "w", encoding="utf8").write(page)


os.makedirs(os.path.join(ROOT, "openings"), exist_ok=True)
try:
    subprocess.run(["node", os.path.join(ROOT, "build-eco.js")], check=True)
except Exception as err:
    print("note: could not rebuild eco.js:", err)
build_misc()
build_play()
build_puzzles()
build_home()
build_index()
for o in ops:
    build_opening(o)
print("built", len(ops), "openings for", BASE)
