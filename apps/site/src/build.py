#!/usr/bin/env python3
"""Gera a página em pt-PT (/), inglês (/en/) e espanhol (/es/) a partir de src/page.en.html e src/i18n.tsv.
Uso (na pasta apps/site): python3 src/build.py"""
import json, os, re

SRC = open("src/page.en.html", encoding="utf-8").read()
BASE = "https://hiemma.online"

def strings(html):
    s = re.sub(r"<script.*?</script>", "", html, flags=re.S)
    out = []
    def add(t):
        t = t.strip()
        if t and re.search(r"[A-Za-z]{2}", t) and t not in out: out.append(t)
    for t in re.findall(r">([^<>]+)<", s): add(t)
    for t in re.findall(r'(?:aria-label|alt|content|data-cycle|data-out)="([^"]*)"', s): add(t)
    for t in re.findall(r"data-lanes='([^']*)'", s): add("LANES " + t)
    return out

EN = strings(SRC)
# uma linha por texto: inglês, português, espanhol (separados por tabulação)
tables = {"pt": {}, "es": {}}
for line in open("src/i18n.tsv", encoding="utf-8").read().split("\n"):
    if not line: continue
    key, pt, es = line.split("\t")
    tables["pt"][key] = pt
    tables["es"][key] = es
# iguais em todas as línguas
KEEP = {"Emma", "Pipeline", "Website", "Ana Ribeiro", "Ana Ribeiro.", "Ana Ribeiro · Website", "João Ferreira · Platform",
        "Ana Ribeiro · Website · 912 345 678", "Emma · 3 min 12 s", "© 2026 Emma · hiemma.online", "width=device-width, initial-scale=1",
        "website", "https://hiemma.online/", "https://hiemma.online/assets/og.png", "summary_large_image", "Thu, 10:00"}
for lang, table in tables.items():
    missing = [t for t in EN if t not in table and t not in KEEP]
    assert not missing, (lang, missing)
tables["pt"].setdefault("João Ferreira · Platform", "João Ferreira · Plataforma")
tables["es"].setdefault("João Ferreira · Platform", "João Ferreira · Plataforma")

LANGS = {"pt": ("pt-PT", "pt_PT", "/", "index.html"), "en": ("en", "en_GB", "/en/", "en/index.html"), "es": ("es", "es_ES", "/es/", "es/index.html")}
SUBJECTS = {"pt": ("Falar%20com%20a%20Emma", "Agendar%20demonstra%C3%A7%C3%A3o"), "es": ("Hablar%20con%20Emma", "Agendar%20una%20demo")}

def translate(html, table):
    def text(t):
        core = t.strip()
        return t.replace(core, table[core]) if core in table else t
    html = re.sub(r">([^<>]+)<", lambda m: ">" + text(m.group(1)) + "<", html)
    html = re.sub(r'(aria-label|alt|content|data-cycle|data-out)="([^"]*)"', lambda m: f'{m.group(1)}="{text(m.group(2))}"', html)
    return re.sub(r"data-lanes='([^']*)'", lambda m: "data-lanes='" + table.get("LANES " + m.group(1), m.group(1)) + "'", html)

def switcher(lang):
    links = "".join(f'<a href="{v[2]}" hreflang="{v[0]}" lang="{v[0]}"{" aria-current=\"true\"" if k == lang else ""}>{k.upper()}</a>' for k, v in LANGS.items())
    return f'<span class="lang">{links}</span>'

for lang, (code, locale, path, out) in LANGS.items():
    body = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', "", SRC, flags=re.S)
    if lang != "en":
        body = translate(body, tables[lang])
        talk, demo = SUBJECTS[lang]
        body = body.replace("subject=Talk%20to%20Emma", "subject=" + talk).replace("subject=Book%20a%20demo", "subject=" + demo)
    body = body.replace('name="lang" value="en"', f'name="lang" value="{lang}"')
    body = body.replace('<html lang="en">', f'<html lang="{code}">')
    alternates = "".join(f'<link rel="alternate" hreflang="{v[0]}" href="{BASE}{v[2]}">\n' for v in LANGS.values())
    body = body.replace('<link rel="canonical" href="https://hiemma.online/">', f'<link rel="canonical" href="{BASE}{path}">\n{alternates}<link rel="alternate" hreflang="x-default" href="{BASE}/">\n<meta property="og:locale" content="{locale}">')
    body = body.replace('<meta property="og:url" content="https://hiemma.online/">', f'<meta property="og:url" content="{BASE}{path}">')
    # caminhos a partir da raiz, para servirem também em /en/ e /es/
    body = re.sub(r'(href|src)="(assets/|vendor/|styles\.css|scroll\.js|site\.js|effects\.js|form\.js)', r'\1="/\2', body)
    body = body.replace('<span class="nav-actions">', '<span class="nav-actions">' + switcher(lang))
    body = body.replace('<span class="foot-lang"></span>', '<span class="foot-lang">' + switcher(lang) + '</span>')
    title = re.search(r"<title>(.*?)</title>", body).group(1)
    desc = re.search(r'<meta name="description" content="([^"]*)">', body).group(1)
    faq = re.findall(r"<details(?: open)?><summary>(.*?)</summary><p>(.*?)</p></details>", body)
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Organization", "@id": BASE + "/#org", "name": "Emma", "url": BASE + "/", "logo": BASE + "/assets/icone-180.png", "email": "hello@hiemma.online"},
        {"@type": "SoftwareApplication", "name": "Emma", "applicationCategory": "BusinessApplication", "operatingSystem": "Web", "description": desc, "url": BASE + path, "publisher": {"@id": BASE + "/#org"}},
        {"@type": "FAQPage", "inLanguage": code, "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}]}
    body = body.replace("</head>", '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + "</script>\n</head>")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    open(out, "w", encoding="utf-8").write(body)
    print(out, title)

open("sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    "".join(f"<url><loc>{BASE}{v[2]}</loc></url>" for v in LANGS.values()) + "</urlset>\n")
