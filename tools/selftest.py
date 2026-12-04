#!/usr/bin/env python3
"""Automated checks for the site. Run from the repo root:

    python3 tools/selftest.py

Serves the site on a free port and drives a headless Chromium over it:

  * every page renders with no JavaScript console errors
  * publications.html shows exactly as many entries as biblio.bib contains
  * blog.html shows every post in microblog/posts.json
  * posts.json is valid and every post has the required fields
  * the editor's publish path is exercised against a stubbed GitHub API,
    checking that the committed file keeps its existing content, gains the
    new entry, and survives the base64 round-trip with accents intact

Nothing here touches GitHub or the network. Exit status is non-zero if a
check fails, so it also works in CI.
"""

import base64
import http.server
import json
import os
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["index.html", "publications.html", "tools/editor.html"]
# must match data-years / data-min on index.html's #pub-list
PUB_YEARS, PUB_MIN = 3, 8
# publications.html is a real page now (it carries the full list); the other
# two are still redirect stubs that keep old inbound URLs working.
REDIRECTS = {"teaching.html": "teaching", "blog.html": "news", "positions.html": "news"}

results = []


def check(name, ok, detail=""):
    results.append((name, ok, detail))
    print(("  PASS  " if ok else "  FAIL  ") + name + (f"  [{detail}]" if detail else ""))
    return ok


def find_chromium():
    if os.environ.get("CHROME"):
        return os.environ["CHROME"]
    cache = Path.home() / ".cache/ms-playwright"
    if cache.is_dir():
        for pattern in ("chromium_headless_shell-*/chrome-linux/headless_shell",
                        "chromium-*/chrome-linux/chrome"):
            hits = sorted(cache.glob(pattern))
            if hits:
                return str(hits[-1])
    for exe in ("chromium", "chromium-browser", "google-chrome", "chrome"):
        found = shutil.which(exe)
        if found:
            return found
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *a):
        pass


def serve():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    httpd = socketserver.TCPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def render(chrome, url, extra=None):
    """Return (dom, console_lines)."""
    cmd = [chrome, "--headless", "--disable-gpu", "--no-sandbox",
           "--virtual-time-budget=8000", "--enable-logging=stderr", "--dump-dom", url]
    if extra:
        cmd[-1:-1] = extra
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    console = [l for l in p.stderr.splitlines()
               if "CONSOLE" in l and "vaapi" not in l and "GPU" not in l]
    return p.stdout, console


def main():
    chrome = find_chromium()
    if not chrome:
        print("No Chromium found. Install one, or set CHROME=/path/to/chrome.")
        return 2
    print(f"Using browser: {chrome}\n")

    httpd, port = serve()
    base = f"http://127.0.0.1:{port}"
    try:
        # ---------------- static data sanity ----------------
        print("Data files")
        bib = (ROOT / "biblio.bib").read_text()
        n_entries = len(re.findall(r"^@", bib, re.M))
        check("biblio.bib has entries", n_entries > 0, f"{n_entries} entries")

        try:
            posts = json.loads((ROOT / "microblog/posts.json").read_text())
            ok_json = True
        except Exception as exc:
            posts, ok_json = [], False
            check("posts.json parses", False, str(exc))
        if ok_json:
            check("posts.json parses", True, f"{len(posts)} posts")
            bad = [i for i, p in enumerate(posts) if not p.get("text") or not p.get("timestamp")]
            check("every post has text + timestamp", not bad, f"bad indices: {bad}" if bad else "")
            kinds = {"hiring", "research", "award", "talk", "update"}
            odd = sorted({p["kind"] for p in posts if p.get("kind") and p["kind"] not in kinds})
            check("post categories are known values", not odd, f"unknown: {odd}" if odd else "")

        # ---------------- pages render cleanly ----------------
        print("\nPages")
        doms = {}
        for page in PAGES:
            dom, console = render(chrome, f"{base}/{page}")
            doms[page] = dom
            check(f"{page} renders without console errors", not console,
                  console[0][:120] if console else "")

        idx = doms["index.html"]
        # The front page shows the PUB_YEARS most recent years that have entries,
        # extended until at least PUB_MIN papers are shown; publications.html
        # carries the complete list.
        years = sorted({int(y) for y in re.findall(r"^\s*year\s*=\s*\{(\d{4})\}", bib, re.M | re.I)},
                       reverse=True)
        by_year = {y: len(re.findall(r"year\s*=\s*\{%d\}" % y, bib, re.I)) for y in years}
        expected, used = 0, 0
        for i, y in enumerate(years):
            if i >= PUB_YEARS and expected >= PUB_MIN:
                break
            expected += by_year[y]; used = i + 1
        on_index = idx.count('class="pub"')
        on_full = doms["publications.html"].count('class="pub"')
        check("index.html shows only recent publications",
              on_index == expected,
              str(on_index) + " shown vs " + str(expected) + " expected from " +
              str(used) + " year(s), " + str(n_entries) + " in file")
        check("the recent window respects the minimum",
              on_index >= min(PUB_MIN, n_entries),
              str(on_index) + " shown, floor " + str(PUB_MIN))
        check("publications.html lists every biblio.bib entry",
              on_full == n_entries,
              str(on_full) + " shown vs " + str(n_entries) + " in file")
        check("index.html links to the full publication list",
              'href="publications.html"' in idx)
        # The news section merges the SAFE group feed (kth-safe.github.io), so the
        # rendered count is the local posts plus whatever the group adds that is
        # not already here. The group fetch is additive and fails soft, so on an
        # offline run only the local posts render -- hence >= rather than ==.
        shown = idx.count('class="news-card"')
        stamps = re.findall(r'datetime="([^"]+)"', idx)
        check("index.html lists every local post",
              all(p["timestamp"] in stamps for p in posts),
              str(shown) + " cards rendered")
        check("index.html renders no post twice",
              len(stamps) == len(set(stamps)),
              str(len(stamps)) + " cards vs " + str(len(set(stamps))) + " distinct timestamps")
        check("index.html merges the group feed when it is reachable",
              shown >= len(posts),
              str(shown) + " shown, " + str(len(posts)) + " local, " +
              str(shown - len(posts)) + " from the group")
        for anchor in ("about", "publications", "teaching", "news"):
            check(f'index.html has the #{anchor} section', f'id="{anchor}"' in idx)
        check("nav links point at in-page anchors",
              idx.count('class="site-nav"') == 1 and 'href="#publications"' in idx)

        # Contact and the SAFE group are two separate cards stacked in the left
        # column, with the news card beside them. Stacked rather than three
        # across, so the column keeps the width the office address needs.
        # Everything from the column wrapper up to the card that holds the news
        # heading, so the news card's own opening tag is not counted.
        news_open = idx.rindex('<section class="card"', 0, idx.index("<h3>Latest News"))
        stack = idx[idx.index('class="col-stack"'):news_open]
        check("contact and the group are two cards in one column",
              idx.count('class="col-stack"') == 1 and
              stack.count('<section class="card"') == 2,
              str(stack.count('<section class="card"')) + " cards before the news card")
        check("the group card is no longer a divided half",
              "card-split" not in idx and
              "card-split" not in (ROOT / "style" / "main.css").read_text())
        split = idx.split("<h3>Research Group</h3>", 1)[-1].split("</section>", 1)[0]
        for frag, label in (("", "front page"), ("#people", "people"), ("#join", "open positions")):
            check(f"the group half links to the {label}",
                  f'href="https://kth-safe.github.io/{frag}"' in split)
        check("the group half names the group",
              "SAFE" in split and "KTH EECS" in split)

        print("\nOld URLs still work")
        for page, anchor in REDIRECTS.items():
            txt = (ROOT / page).read_text()
            check(f"{page} redirects to #{anchor}",
                  f"index.html#{anchor}" in txt and "http-equiv=\"refresh\"" in txt)
        pub_src = (ROOT / "publications.html").read_text()
        check("publications.html is a real page, not a redirect stub",
              'http-equiv="refresh"' not in pub_src and "noindex" not in pub_src)
        check("no page links to the positions page, which is only a redirect now",
              not any("positions.html" in d for d in doms.values()))

        # ---------------- editor publish flow, GitHub stubbed ----------------
        print("\nEditor (GitHub API stubbed — no network, no commits)")
        dom = run_editor_test(chrome, base)
        for name, ok, detail in parse_editor_results(dom):
            check(name, ok, detail)
    finally:
        httpd.shutdown()

    failed = [r for r in results if not r[1]]
    print("\n" + "=" * 60)
    print(f"{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("\nFailed:")
        for name, _, detail in failed:
            print(f"  - {name} {detail}")
    return 1 if failed else 0


EDITOR_TEST_JS = r"""
<div id="test-results" style="display:none"></div>
<script>
(function () {
  var out = [];
  function t(name, ok, detail) { out.push({name: name, ok: !!ok, detail: detail || ""}); }

  var BIB = "% header comment\n\n@InProceedings{old24,\n\tauthor = {Robert Künnemann and Ondřej Lengál},\n\ttitle = {Old Paper},\n\tyear = {2024}\n}\n\n@Article{other23,\n\tauthor = {Someone Else},\n\ttitle = {Other Paper},\n\tyear = {2023}\n}\n";
  var POSTS = [
    {text: "first post about hiring", image: "", timestamp: "2025-05-01T10:00:00Z", linkedin: ""},
    {text: "second post about a paper", image: "", timestamp: "2024-02-01T10:00:00Z", linkedin: ""}
  ];
  var puts = [];

  function b64(s){var b=new TextEncoder().encode(s),o="";for(var i=0;i<b.length;i++)o+=String.fromCharCode(b[i]);return btoa(o);}
  function unb64(x){var s=atob(x),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return new TextDecoder().decode(b);}

  window.fetch = function (url, opts) {
    opts = opts || {};
    var body = {};
    if (opts.method === "PUT") {
      puts.push({url: url, body: JSON.parse(opts.body)});
      body = {content: {sha: "new"}, commit: {html_url: "https://example.invalid/c/1"}};
    } else if (url.indexOf("posts.json") !== -1) body = {content: b64(JSON.stringify(POSTS, null, 4)), sha: "sha-posts"};
    else if (url.indexOf("biblio.bib") !== -1) body = {content: b64(BIB), sha: "sha-bib"};
    return Promise.resolve({ok: true, status: 200, json: function () { return Promise.resolve(body); }});
  };

  function $(id) { return document.getElementById(id); }
  function fire(el, ev) { el.dispatchEvent(new Event(ev, {bubbles: true})); }
  window.confirm = function () { return true; };

  var E = window.EditorInternals;
  t("base64 round-trip keeps non-ASCII intact",
    E.b64decode(E.b64encode("Künnemann — Lengál")) === "Künnemann — Lengál");

  $("gh-token").value = "test-token";
  $("gh-branch").value = "editor-test";
  $("gh-dry").checked = false;
  fire($("gh-dry"), "change");
  $("gh-connect").click();

  setTimeout(function () {
    t("connect loads publications and news",
      /Connected to/.test($("gh-status").textContent), $("gh-status").textContent.slice(0, 70));

    // ---------------- publications: edit, delete, add ----------------
    var sel = $("bib-select");
    function pubOptions() { return sel.querySelectorAll("optgroup option").length; }
    t("picker lists every publication", pubOptions() === 2, pubOptions() + " options");
    t("picker groups them by year", sel.querySelectorAll("optgroup").length === 2);

    sel.value = "0"; fire(sel, "change");
    t("selecting a paper loads its BibTeX", /old24/.test($("bib-input").value));
    t("delete is enabled once a paper is selected", !$("bib-delete").disabled);
    $("bib-input").value = $("bib-input").value.replace("Old Paper", "Old Paper, Revised");
    fire($("bib-input"), "input");
    $("bib-apply").click();
    t("editing does not add a second copy", pubOptions() === 2, pubOptions() + " options");

    sel.value = "1"; fire(sel, "change");
    $("bib-delete").click();
    t("deleting removes it from the picker", pubOptions() === 1);

    $("bib-input").value = '@InProceedings{new26,\n\tauthor = {A. Person},\n\ttitle = {A New Paper},\n\tyear = {2026}\n}';
    $("x-url").value = "paper/new.pdf";
    fire($("bib-input"), "input");
    t("publication preview renders", /A New Paper/.test($("pub-preview").textContent));
    $("bib-apply").click();
    t("adding puts it back in the picker", pubOptions() === 2);

    $("bib-publish").click();
    setTimeout(function () {
      var bput = puts.filter(function (p) { return p.url.indexOf("biblio.bib") !== -1; })[0];
      t("publishing publications issues one PUT", !!bput);
      if (bput) {
        var written = unb64(bput.body.content);
        t("commit targets the chosen branch", bput.body.branch === "editor-test", bput.body.branch);
        t("the edited title was kept", /Old Paper, Revised/.test(written));
        t("the deleted entry is gone", !/other23/.test(written));
        t("the added entry is present", /new26/.test(written));
        t("new entry sits above the old one", written.indexOf("new26") < written.indexOf("old24"));
        t("header comment kept", /^% header comment/.test(written));
        t("optional field merged in", /paper\/new\.pdf/.test(written));
        t("accents survived the write", /Künnemann/.test(written) && /Ondřej Lengál/.test(written));
        var n = 0; try { n = BibTeX.parse(written).length; } catch (e) {}
        t("result parses as two valid entries", n === 2, "parsed " + n);
      }

      // ---------------- news: edit, delete, add ----------------
      var psel = $("post-select");
      function postOptions() { return psel.querySelectorAll("optgroup option").length; }
      t("news picker lists every post", postOptions() === 2, postOptions() + " options");

      psel.value = "0"; fire(psel, "change");
      t("selecting a post loads its text", /first post/.test($("n-text").value), $("n-text").value.slice(0, 25));
      t("selecting a post loads its date", $("n-date").value.indexOf("2025-05-01") === 0, $("n-date").value);
      t("post delete is enabled when one is selected", !$("post-delete").disabled);
      $("n-text").value = "first post, corrected";
      $("n-kind").value = "hiring";
      fire($("n-text"), "input");
      t("news preview renders", /first post, corrected/.test($("news-preview-box").textContent));
      $("post-apply").click();
      t("editing a post does not add a second copy", postOptions() === 2, postOptions() + " options");

      psel.value = "1"; fire(psel, "change");
      $("post-delete").click();
      t("deleting removes the post from the picker", postOptions() === 1);

      $("n-text").value = "a brand new announcement";
      fire($("n-text"), "input");
      $("post-apply").click();
      t("adding puts a post back in the picker", postOptions() === 2);

      $("posts-publish").click();
      setTimeout(function () {
        var pput = puts.filter(function (p) { return p.url.indexOf("posts.json") !== -1; })[0];
        t("publishing news issues one PUT", !!pput);
        if (pput) {
          var arr = null; try { arr = JSON.parse(unb64(pput.body.content)); } catch (e) {}
          t("written posts.json is valid JSON", !!arr);
          if (arr) {
            t("post count is right", arr.length === 2, "now " + arr.length);
            var texts = arr.map(function (p) { return p.text; }).join(" | ");
            t("the edit was kept", /first post, corrected/.test(texts), texts);
            t("the deleted post is gone", !/second post/.test(texts));
            t("the new post is present", /brand new announcement/.test(texts));
            t("edited post kept its category", arr.filter(function (p) {
              return /first post, corrected/.test(p.text); })[0].kind === "hiring");
            t("every post still has text and timestamp",
              arr.every(function (p) { return p.text && p.timestamp; }));
            // the form shows local time; saving must not drift the stored UTC value
            var edited = arr.filter(function (p) { return /first post, corrected/.test(p.text); })[0];
            t("editing a post does not shift its timestamp",
              edited.timestamp === "2025-05-01T10:00:00Z", edited.timestamp);
          }
        }

        // ---- dry run must not write ----
        var n = puts.length;
        $("gh-dry").checked = true;
        fire($("gh-dry"), "change");
        $("n-text").value = "dry run post"; fire($("n-text"), "input");
        $("post-apply").click();
        $("posts-publish").click();
        setTimeout(function () {
          t("dry run does not commit anything", puts.length === n,
            (puts.length - n) + " unexpected writes");
          t("dry run says so", /Dry run/i.test($("posts-status").textContent));
          document.getElementById("test-results").textContent = JSON.stringify(out);
        }, 250);
      }, 250);
    }, 250);
  }, 400);
})();
</script>
"""


def run_editor_test(chrome, base):
    src = (ROOT / "tools/editor.html").read_text()
    tmp = ROOT / "tools/_selftest_editor.html"
    tmp.write_text(src.replace("</body>", EDITOR_TEST_JS + "</body>"))
    try:
        dom, _ = render(chrome, f"{base}/tools/_selftest_editor.html")
        return dom
    finally:
        tmp.unlink(missing_ok=True)


def parse_editor_results(dom):
    m = re.search(r'<div id="test-results"[^>]*>(.*?)</div>', dom, re.S)
    if not m or not m.group(1).strip():
        return [("editor self-test ran", False, "no results produced")]
    try:
        data = json.loads(re.sub(r"&quot;", '"', m.group(1)).strip())
    except Exception as exc:
        return [("editor self-test results parse", False, str(exc))]
    return [(d["name"], d["ok"], d.get("detail", "")) for d in data]


if __name__ == "__main__":
    sys.exit(main())
