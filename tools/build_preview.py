#!/usr/bin/env python3
"""Assemble a self-contained, single-file copy of the site for sharing.

Takes index.html as-is and inlines the fonts, CSS, JS, data and images as
data URIs, so the result is one HTML file that renders identically offline.
Not part of the published site — a review aid.

    python3 tools/build_preview.py     # writes tools/site_preview.html
"""
import base64, json, re, urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
OUT = SITE / "tools" / "site_preview.html"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/120.0 Safari/537.36"}

MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".svg": "image/svg+xml", ".gif": "image/gif"}


def data_uri(path):
    path = Path(path)
    mime = MIME.get(path.suffix.lower(), "application/octet-stream")
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()


# ---- fonts: download the latin woff2 subsets and inline them ----
css_url = ("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700"
           "&family=Lora:ital,wght@0,500;0,600;1,500&display=swap")
css = urllib.request.urlopen(urllib.request.Request(css_url, headers=UA), timeout=20).read().decode()

font_css = []
for subset, face in re.findall(r"/\* ([a-z-]+) \*/\s*(@font-face \{[^}]+\})", css):
    if subset != "latin":
        continue
    url = re.search(r"url\((https://[^)]+)\)", face).group(1)
    woff = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read()
    b64 = base64.b64encode(woff).decode()
    font_css.append(re.sub(r"url\(https://[^)]+\)", f"url(data:font/woff2;base64,{b64})", face))
font_css = "\n".join(font_css)
print(f"fonts inlined: {len(font_css)//1024} KiB")

# ---- css: main.css plus explicit data-theme overrides for the viewer toggle ----
main_css = (SITE / "style/main.css").read_text()
dark_vars = re.search(r"@media \(prefers-color-scheme: dark\) \{\s*:root \{(.*?)\}\s*\}",
                      main_css, re.S).group(1)
light_vars = re.search(r":root \{(.*?)\n\}", main_css, re.S).group(1)
theme_css = (f':root[data-theme="dark"] {{{dark_vars}}}\n'
             f':root[data-theme="light"] {{{light_vars}\n}}')

# ---- data, with every referenced image inlined ----
bib = (SITE / "biblio.bib").read_text()
posts = json.loads((SITE / "microblog/posts.json").read_text())
for p in posts:
    url = p.get("image", "")
    if not url:
        continue
    local = re.sub(r"^https://raw\.githubusercontent\.com/[^/]+/[^/]+/[^/]+/", "", url)
    if (SITE / local).is_file():                      # an image that lives in this repo
        p["image"] = data_uri(SITE / local)
        continue
    try:                                              # a remote one: fetch it once
        raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20).read()
        mime = "image/png" if url.lower().endswith(".png") else "image/jpeg"
        p["image"] = f"data:{mime};base64," + base64.b64encode(raw).decode()
        print(f"  inlined remote image ({len(raw)//1024} KiB): ...{url[-28:]}")
    except Exception as exc:
        print(f"  could not fetch ...{url[-28:]}: {exc}")
        p["image"] = ""


def js_str(s):
    return json.dumps(s).replace("</", "<\\/")


# ---- take index.html verbatim and rewrite what a single file cannot fetch ----
index = (SITE / "index.html").read_text()
page_title = re.search(r"<title>(.*?)</title>", index, re.S).group(1).strip()
body = re.search(r"<body>(.*?)</body>", index, re.S).group(1)
for src in sorted(set(re.findall(r'src="(img/[^"]+)"', body))):
    body = body.replace(f'src="{src}"', f'src="{data_uri(SITE / src)}"')

note = ('<div class="preview-note">Design preview of the redesigned '
        '<b>hnemati.github.io</b> — the real page, with fonts, images and data '
        'inlined so it works as a single file.</div>')

scripts = "".join(
    f"<script>{(SITE / f).read_text()}</script>"
    for f in ("js/bibtex.js", "js/publications.js", "js/news.js", "js/site.js"))

html = f"""<title>{page_title}</title>
<style>
{font_css}
{main_css}
{theme_css}
.preview-note {{
  background: var(--accent-soft); color: var(--accent);
  font-size: .85rem; text-align: center; padding: .5rem 1rem;
  border-bottom: 1px solid var(--border);
}}
</style>
{note}
{body}
<script>
window.__INLINE_BIB__ = {js_str(bib)};
window.__INLINE_POSTS__ = JSON.parse({js_str(json.dumps(posts))});
</script>
{scripts}
"""

OUT.write_text(html)
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KiB)")
