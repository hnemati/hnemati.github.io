/*
 * Renders news items from microblog/posts.json, merged with the news feed
 * of the SAFE group site (https://kth-safe.github.io/). Entries that appear
 * in both are de-duplicated by timestamp, keeping the local copy.
 *
 * Each post: {
 *   "text":      "..."            (required; \n for line breaks, URLs auto-linked)
 *   "timestamp": "2026-01-31T09:00:00Z"   (required, ISO-8601)
 *   "image":     "" | url         (optional thumbnail)
 *   "linkedin":  "" | url         (optional; adds a "View on LinkedIn" button)
 *   "title":     "..."            (optional headline)
 *   "kind":      "hiring" | "research" | "award" | "talk" | "update"
 *                                 (optional; guessed from the text if omitted)
 * }
 *
 * To add a post use tools/editor.html or tools/add_news.py, or copy an
 * existing object in posts.json.
 * LinkedIn icon path: Font Awesome Free 6 (CC BY 4.0, fontawesome.com/license/free).
 */
(function () {
  "use strict";

  /* The group page is the source of truth for group announcements. */
  var GROUP_NEWS = "https://kth-safe.github.io/data/news.json";

  var LI_ICON = '<svg viewBox="0 0 448 512"><path d="M100.28 448H7.4V148.9h92.88zM53.79 108.1C24.09 108.1 0 83.5 0 53.8a53.79 53.79 0 0 1 107.58 0c0 29.7-24.1 54.3-53.79 54.3zM447.9 448h-92.68V302.4c0-34.7-.7-79.2-48.29-79.2-48.29 0-55.69 37.7-55.69 76.7V448h-92.78V148.9h89.08v40.8h1.3c12.4-23.5 42.69-48.3 87.88-48.3 94 0 111.28 61.9 111.28 142.3V448z"/></svg>';

  var KIND_LABELS = {
    hiring: "Hiring", research: "Research", award: "Award",
    talk: "Talk", update: "Update"
  };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* Guess a category so existing posts get a sensible chip without editing. */
  function kindOf(post) {
    if (post.kind) return post.kind.toLowerCase();
    var t = post.text.toLowerCase();
    if (/\b(hiring|postdoc|ph\.?d\.? position|phd position|positions? (open|available)|research engineer|vacanc|lediga-jobb|apply here)\b/.test(t))
      return "hiring";
    if (/\b(award|prize|best paper|1st place|2nd place|3rd place)\b/.test(t)) return "award";
    if (/\b(talk|keynote|invited|tutorial|panel)\b/.test(t)) return "talk";
    if (/\b(arxiv|paper|we show|we introduce|we analyzed|our work|toolchain|accepted)\b/.test(t))
      return "research";
    return "update";
  }

  /* Raw URLs make ugly link text; show a short readable label instead
     while keeping the full URL in href and title. */
  function prettyLabel(url) {
    var u;
    try { u = new URL(url); } catch (e) { return url; }
    var host = u.hostname.replace(/^www\./, "");
    var path = (u.pathname || "").replace(/\/+$/, "");
    if (host === "arxiv.org") {
      var id = (path.match(/(\d{4}\.\d{4,5})/) || [])[1];
      return id ? "arXiv:" + id : "arXiv";
    }
    if (host === "github.com") return "github.com" + path;
    if (host === "doi.org") return "doi.org" + path;
    if (/kth\.se$/.test(host) && /lediga-jobb/.test(path)) return "kth.se job ad";
    if (/kth\.se$/.test(host) && /\/nyheter\//.test(path)) return "kth.se news";
    if (path.length > 22) return host + "/…";
    return host + path;
  }

  function linkify(text) {
    var parts = esc(text).split(/(https?:\/\/[^\s<]+)/g);
    return parts.map(function (part, i) {
      if (i % 2 === 0) return part.replace(/\n/g, "<br>");
      var url = part.replace(/[.,;:)\]]+$/, "");
      var trailing = part.slice(url.length);
      return '<a href="' + url + '" target="_blank" rel="noopener" title="' + url + '">' +
        esc(prettyLabel(url)) + "</a>" + trailing;
    }).join("");
  }

  function fmtDate(iso, short) {
    var d = new Date(iso);
    return d.toLocaleDateString("en-GB", short
      ? { day: "numeric", month: "short", year: "numeric" }
      : { day: "numeric", month: "long", year: "numeric" });
  }

  function sorted(posts) {
    return posts.slice().sort(function (a, b) {
      return new Date(b.timestamp) - new Date(a.timestamp);
    });
  }

  function chip(kind) {
    return '<span class="kind kind-' + kind + '">' +
      (KIND_LABELS[kind] || KIND_LABELS.update) + "</span>";
  }

  /* One news card. Exposed via window.News so tools/editor.html previews a post
     exactly as this page renders it. */
  function cardHtml(p) {
    var thumb = p.image
      ? '<a class="news-thumb" href="' + esc(p.image) + '" target="_blank" rel="noopener">' +
        '<img src="' + esc(p.image) + '" alt="" loading="lazy"></a>'
      : "";
    var actions = p.linkedin
      ? '<div class="news-actions"><a class="icon-btn" href="' + esc(p.linkedin) +
        '" target="_blank" rel="noopener">' + LI_ICON + " View on LinkedIn</a></div>"
      : "";
    return '<article class="news-card">' +
        '<div class="news-head">' +
          '<time class="news-date" datetime="' + esc(p.timestamp) + '">' +
            fmtDate(p.timestamp) + "</time>" +
          chip(kindOf(p)) +
        "</div>" +
        '<div class="news-main' + (thumb ? " has-thumb" : "") + '">' +
          '<div class="news-body">' +
            (p.title ? "<h3>" + esc(p.title) + "</h3>" : "") +
            "<p>" + linkify(p.text) + "</p>" +
            actions +
          "</div>" + thumb +
        "</div>" +
      "</article>";
  }

  window.News = { cardHtml: cardHtml, kindOf: kindOf };

  /* Full news page: a timeline with year markers. */
  function renderFull(posts, container) {
    var lastYear = null;
    var html = sorted(posts).map(function (p) {
      var year = new Date(p.timestamp).getFullYear();
      var marker = "";
      if (year !== lastYear) {
        marker = '<li class="tl-year">' + year + "</li>";
        lastYear = year;
      }
      return marker + '<li class="tl-item">' + cardHtml(p) + "</li>";
    }).join("");
    container.innerHTML = '<ol class="timeline">' + html + "</ol>";
  }

  /* Compact preview (home page). */
  function renderPreview(posts, container, limit) {
    container.innerHTML = sorted(posts).slice(0, limit || 2).map(function (p) {
      /* Dropping the URL outright leaves dangling text such as "available at
         It scans…" when a post puts a link mid-sentence, which group posts do.
         The readable label keeps the sentence intact. */
      var words = p.text.replace(/https?:\/\/[^\s]+/g, function (u) {
        var bare = u.replace(/[.,;:)\]]+$/, "");
        return prettyLabel(bare) + u.slice(bare.length);
      }).split(/\s+/).filter(Boolean);
      var excerpt = words.slice(0, 24).join(" ") + (words.length > 24 ? "…" : "");
      return '<div class="news-preview-item">' +
        '<div class="meta"><span class="date">' + fmtDate(p.timestamp, true) + "</span>" +
        chip(kindOf(p)) + "</div>" +
        "<p>" + esc(excerpt) + "</p></div>";
    }).join("") +
    '<a class="more-link" href="#news">All news →</a>';
  }

  document.addEventListener("DOMContentLoaded", function () {
    var full = document.getElementById("news-list");
    var preview = document.getElementById("news-preview");
    if (!full && !preview) return;

    function go(posts) {
      if (full) renderFull(posts, full);
      if (preview) renderPreview(posts, preview, preview.dataset.limit);
    }

    if (window.__INLINE_POSTS__) { go(window.__INLINE_POSTS__); return; }

    /* Posts announced on the SAFE group page are pulled in live, so the two
       sites never drift. Several of them describe the same events as posts
       here, and those carry identical timestamps, so a timestamp is enough to
       de-duplicate; the local copy wins because it is written in my voice. */
    function merge(mine, theirs) {
      var seen = {};
      mine.forEach(function (p) { seen[p.timestamp] = 1; });
      return sorted(mine.concat(theirs.filter(function (p) { return !seen[p.timestamp]; })));
    }

    var mine = fetch("microblog/posts.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });

    /* Additive only: if the group site is unreachable the page still renders
       the local posts, so a failure there can never blank this section. */
    var theirs = fetch(GROUP_NEWS)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return (d && d.news) || []; })
      .catch(function () { return []; });

    Promise.all([mine, theirs])
      .then(function (res) { go(merge(res[0], res[1])); })
      .catch(function (err) {
        var target = full || preview;
        target.innerHTML = '<p class="no-results">Could not load news (' +
          esc(err.message) + ").</p>";
      });
  });
})();
