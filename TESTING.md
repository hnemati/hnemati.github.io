# Testing before going live

Nothing in this working copy has been pushed. Work through this in order; each
stage is safe and reversible, and the live site is untouched until the last one.

## 1 · Automated checks

```bash
python3 tools/selftest.py
```

Serves the site on a scratch port and drives a headless Chromium over it. It checks
that every page renders with no console errors, that the number of publications
shown matches `biblio.bib` and the number of news posts matches `posts.json`, and
that the editor's publish path produces a correct commit — against a **stubbed**
GitHub API, so it never touches the network or your repository.

Expect `56/56 checks passed`. If Chromium isn't found, set `CHROME=/path/to/chrome`.

## 2 · Look at the site yourself

```bash
python3 tools/serve.py
```

Then open <http://localhost:8000/>. (Use this rather than `python3 -m http.server`:
it disables caching, so you never see the group site's cached files by mistake.) It is one scrolling page. Worth checking:

- **Scrolling** — click each nav link and confirm the page scrolls to that section and
  the heading is not hidden behind the sticky header. Then scroll by hand and watch the
  nav highlight follow you. *Back to top* at the end of each section.
- **About** — portrait, links, research-interest chips; the *Contact* and *Latest News*
  cards should be exactly the same height, with *All news →* sitting on the bottom edge.
- **Publications** — 43 entries grouped by year, in the compact spacing; hover an entry
  to see it lift slightly; tab through with the keyboard to check the focus rings. Open an
  *Abstract* and a *BibTeX* panel; check the **Osiris** paper (2021) shows a small amber
  trophy badge, and that the 2022/2023 papers show *Video recording*, *CVE-2023-33936*
  and *OpenSSL OTC blog post* as normal buttons.
- **Teaching** — four courses.
- **News** — timeline with category chips; URLs appear as short labels (*kth.se job ad*,
  *arXiv:2504.06833*); thumbnails on the posts that have images.
- **Old URLs** — <http://localhost:8000/publications.html> should bounce you to
  `#publications`; same for `teaching.html` and `blog.html`.
- Narrow the window to phone width; switch your OS to dark mode and reload.

## 3 · Test the editor without committing anything

Open <http://localhost:8000/tools/editor.html>.

1. Create the token as described in the page's *How to create the token* section:
   fine-grained, **only** this repository, **Contents: Read and write**.
2. Leave **Dry run** ticked. Paste the token, press **Connect** — it should report the
   real number of publications and posts read from GitHub.
3. Paste a BibTeX entry, check the live preview, press **Add to list**, then
   **Publish (dry run)**. It does everything except the commit and tells you the
   resulting file size. Nothing changed on GitHub — verify that on github.com if you like.
4. Try the other direction too: pick an existing paper from the dropdown, change
   something, *Update entry*; and select a news post, edit its text, *Update entry*.
   Delete works the same way. All of it stays staged until you publish.

## 4 · Test a real commit, on a scratch branch

Create a throwaway branch so `master` (the branch GitHub Pages serves) stays untouched:

```bash
git push origin master:editor-test        # from a clone with push rights
```

In the editor set **Branch** to `editor-test`, untick **Dry run**, and publish a paper
and a news post. Each should report *Committed to editor-test* with a link. Open the
commits on GitHub and confirm the diff is exactly one added entry, that accented names
are intact, and that nothing else moved. The live site does **not** change, because
Pages builds only from `master`.

To see that branch rendered as a page, check out the branch locally and serve it:

```bash
git fetch origin editor-test && git checkout editor-test
python3 -m http.server 8000
```

Clean up when done:

```bash
git push origin --delete editor-test
```

## 5 · Go live

Only when you are happy with all of the above:

```bash
git add -A
git commit -m "Redesign site; add editor"
git push origin master
```

GitHub Pages rebuilds in about a minute. Pages is configured to serve **branch
`master`, path `/`** — verified with `gh api repos/hnemati/hnemati.github.io/pages`.

After that, the editor with **Branch = master** publishes straight to the live site.

## Rolling back

Every change is an ordinary commit, so `git revert <sha>` (or resetting `master`)
undoes it. `positions.html` was deleted in this branch and remains in history if you
ever want it back.
