# hnemati.github.io

Personal academic webpage, served by GitHub Pages as plain static files — no build step.
Push to `master` and the site updates.

## Structure

The site is a **single scrolling page**. `index.html` holds four sections and the nav
scrolls between them, highlighting whichever one you are reading.

| Section | Content source |
|---|---|
| `#about` | Edit the HTML directly; the *Latest News* card fills itself from `microblog/posts.json` |
| `#publications` | Rendered client-side from **`biblio.bib`** |
| `#teaching` | Edit the HTML directly |
| `#news` | Rendered client-side from **`microblog/posts.json`** — includes hiring announcements |

`publications.html`, `teaching.html` and `blog.html` still exist as one-line redirects
to the matching anchor, so links and bookmarks pointing at the old URLs keep working.

Shared look and feel lives in `style/main.css`. The rendering code is `js/bibtex.js`
(BibTeX parser), `js/publications.js`, `js/news.js`, and `js/site.js` (scroll-spy nav).

### Publication list density

The spacing of the publication entries is driven by custom properties at the top of
`style/main.css` (`--pub-*`, `--plink-*`, `--year-*`). Change those numbers to loosen
or tighten the list without touching any rules.

Open positions are announced as news posts with `"kind": "hiring"` rather than on a
separate page, so an opening is posted once and shows up on the News page, in the
"Latest News" box on the home page, and on LinkedIn.

## The editor — updating the site from a browser

`tools/editor.html` adds publications and news with a live preview rendered by the
*same code as the live site*, and commits the change to GitHub for you. Once deployed
it works from any browser, including a phone or iPad — no terminal, no git.

**One-time setup.** On GitHub: Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate. Repository access: **only** `hnemati.github.io`.
Permissions: **Contents → Read and write**, nothing else. Paste it into the editor's
*Publishing target* panel and press **Connect**.

**Then, for each update:** open <https://hnemati.github.io/tools/editor.html>. Both
sections work the same way — a dropdown lists what is already there (papers grouped by
year, posts by date). Pick one to load it into the form and **edit** or **Delete** it,
or leave the picker on “New” to add. Changes are staged in the browser until you press
**Publish**, so a batch becomes one commit. GitHub Pages rebuilds in about a minute.

Editing a paper rewrites only that BibTeX entry — the rest of `biblio.bib` stays
byte-identical, comments and formatting included.

Safety features:

- The lists load as soon as the page opens, so you can look before entering a token.
- **Dry run** (on by default) does everything except the commit.
- **Branch** is configurable, so you can practise against a scratch branch — Pages only
  serves `master`, so nothing else is visible to the public.
- Duplicate BibTeX keys and missing author/title/year are flagged before you publish.
- Concurrent edits are handled: if the file changed underneath you, the editor re-reads
  it and re-applies your addition rather than overwriting.

The token lives only in your browser and is sent only to `api.github.com`. Untick
*Remember* on a shared machine, and revoke it on GitHub whenever you like. The page
itself carries no credentials, so it is safe to have it deployed publicly — a visitor
without a token can preview but cannot write anything.

*Download* / *Copy* buttons remain if you would rather commit by hand.

See [TESTING.md](TESTING.md) for how to try all of this without touching the live site,
and run `python3 tools/selftest.py` for the automated checks.

Everything below describes editing the files by hand, which works just as well.

## Updating publications

Append a normal BibTeX entry to `biblio.bib` (e.g. copied from DBLP), commit, push.
Nothing else to edit. Entries are grouped by year automatically.

Optional extra fields recognised per entry:

```bibtex
@InProceedings{mykey,
  author    = {...},
  title     = {...},
  booktitle = {...},
  year      = {2026},
  url       = {paper/mypaper.pdf},        % "PDF" button (or any external link)
  doi       = {10.1145/...},              % "DOI" button
  eprint    = {2501.12890},               % "arXiv" button
  Artifact  = {https://github.com/...},   % "Artifact" button
  Abstract  = {...},                      % collapsible abstract
  Award     = {CSAW'21 3rd place},        % trophy badge
  Miscellaneous = {<a href='...'>Video recording</a>}  % extra link button
}
```

Put paper PDFs in `paper/` and reference them as `url = {paper/name.pdf}`.

## Updating news (and keeping LinkedIn in sync)

News lives in `microblog/posts.json`, newest first (the page sorts by timestamp
anyway). Add a post with the editor, with the helper script, or by editing the file:

```bash
python3 tools/add_news.py "We are hiring ..." \
    --kind hiring --image https://... --linkedin https://www.linkedin.com/posts/...
```

LinkedIn offers no public API/feed for personal posts, so automatic import is not
possible; the reliable workflow is the reverse direction:

1. Write the announcement in `posts.json` first (canonical version).
2. Paste the same text into LinkedIn.
3. Copy the LinkedIn post's link ("..." menu → *Copy link to post*) into the
   post's `"linkedin"` field — the site then shows a "View on LinkedIn" button.

Post fields: `text` (required, `\n` for line breaks, URLs auto-linked and shortened
to readable labels), `timestamp` (ISO-8601, required), `image`, `linkedin`, `title`,
and `kind` (`hiring`, `research`, `award`, `talk`, `update` — guessed from the text
if omitted) — all optional.

## Previewing locally

```bash
python3 tools/serve.py        # http://localhost:8000
```

Use this rather than a bare `python3 -m http.server`. It disables browser caching and
uses a port reserved for this project.

That matters because the group site is a separate project with the same file names
(`/index.html`, `/style/main.css`, …). Served on the same localhost port, the browser
treats them as one origin and will happily show you one site's cached files while you
think you are looking at the other. The group site's own `tools/serve.py` uses port
8001, so the two never collide. If you have already hit this, one hard reload
(Ctrl+Shift+R) clears it.
