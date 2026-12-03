/*
 * Renders publications.html from biblio.bib.
 * To add a publication: append its BibTeX entry to biblio.bib — nothing else.
 * (tools/editor.html gives you a form + live preview for the same thing.)
 *
 * Recognised extra (non-standard) fields per entry:
 *   Abstract      — shown behind the "Abstract" toggle
 *   Artifact      — URL, shown as an "Artifact" button
 *   Award         — short text, shown as a trophy badge (e.g. {CSAW'21 3rd place})
 *   Miscellaneous — an <a> tag; re-rendered as a button (e.g. a video/CVE link)
 *
 * Icon paths derive from Font Awesome Free 6 (CC BY 4.0,
 * fontawesome.com/license/free) except cve/video/post, which are hand-drawn.
 */
(function () {
  "use strict";

  var ME = "Hamed Nemati";

  var ICONS = {
    pdf: '<svg viewBox="0 0 384 512"><path d="M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V160H256c-17.7 0-32-14.3-32-32V0H64zM256 0V128H384L256 0zM88 224h48c30.9 0 56 25.1 56 56s-25.1 56-56 56H112v32c0 13.3-10.7 24-24 24s-24-10.7-24-24V248c0-13.3 10.7-24 24-24zm48 64c4.4 0 8-3.6 8-8s-3.6-8-8-8H112v16h24z"/></svg>',
    link: '<svg viewBox="0 0 512 512"><path d="M320 0c-17.7 0-32 14.3-32 32s14.3 32 32 32h82.7L201.4 265.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L448 109.3V192c0 17.7 14.3 32 32 32s32-14.3 32-32V32c0-17.7-14.3-32-32-32H320zM80 32C35.8 32 0 67.8 0 112V432c0 44.2 35.8 80 80 80H400c44.2 0 80-35.8 80-80V320c0-17.7-14.3-32-32-32s-32 14.3-32 32V432c0 8.8-7.2 16-16 16H80c-8.8 0-16-7.2-16-16V112c0-8.8 7.2-16 16-16H192c17.7 0 32-14.3 32-32s-14.3-32-32-32H80z"/></svg>',
    doi: '<svg viewBox="0 0 640 512"><path d="M579.8 267.7c56.5-56.5 56.5-148 0-204.5c-50-50-128.8-56.5-186.3-15.4l-1.6 1.1c-14.4 10.3-17.7 30.3-7.4 44.6s30.3 17.7 44.6 7.4l1.6-1.1c32.1-22.9 76-19.3 103.8 8.6c31.5 31.5 31.5 82.5 0 114L422.3 334.8c-31.5 31.5-82.5 31.5-114 0c-27.9-27.9-31.5-71.8-8.6-103.8l1.1-1.6c10.3-14.4 6.9-34.4-7.4-44.6s-34.4-6.9-44.6 7.4l-1.1 1.6C206.5 251.2 213 330 263 380c56.5 56.5 148 56.5 204.5 0L579.8 267.7zM60.2 244.3c-56.5 56.5-56.5 148 0 204.5c50 50 128.8 56.5 186.3 15.4l1.6-1.1c14.4-10.3 17.7-30.3 7.4-44.6s-30.3-17.7-44.6-7.4l-1.6 1.1c-32.1 22.9-76 19.3-103.8-8.6C74 372 74 321 105.5 289.5L217.7 177.2c31.5-31.5 82.5-31.5 114 0c27.9 27.9 31.5 71.8 8.6 103.9l-1.1 1.6c-10.3 14.4-6.9 34.4 7.4 44.6s34.4 6.9 44.6-7.4l1.1-1.6C433.5 260.8 427 182 377 132c-56.5-56.5-148-56.5-204.5 0L60.2 244.3z"/></svg>',
    artifact: '<svg viewBox="0 0 512 512"><path d="M32 32H480c17.7 0 32 14.3 32 32V96c0 17.7-14.3 32-32 32H32C14.3 128 0 113.7 0 96V64C0 46.3 14.3 32 32 32zm0 128H480V416c0 35.3-28.7 64-64 64H96c-35.3 0-64-28.7-64-64V160zm128 80c0 8.8 7.2 16 16 16H336c8.8 0 16-7.2 16-16s-7.2-16-16-16H176c-8.8 0-16 7.2-16 16z"/></svg>',
    abstract: '<svg viewBox="0 0 448 512"><path d="M0 96C0 78.3 14.3 64 32 64H416c17.7 0 32 14.3 32 32s-14.3 32-32 32H32C14.3 128 0 113.7 0 96zM0 256c0-17.7 14.3-32 32-32H416c17.7 0 32 14.3 32 32s-14.3 32-32 32H32c-17.7 0-32-14.3-32-32zM448 416c0 17.7-14.3 32-32 32H32c-17.7 0-32-14.3-32-32s14.3-32 32-32H416c17.7 0 32 14.3 32 32z"/></svg>',
    bibtex: '<svg viewBox="0 0 448 512"><path d="M0 448c0 17.7 14.3 32 32 32h64c17.7 0 32-14.3 32-32V304c0-17.7-14.3-32-32-32H64V216c0-30.9 25.1-56 56-56h8c17.7 0 32-14.3 32-32V64c0-17.7-14.3-32-32-32h-8C53.7 32 0 85.7 0 152V448zm256 0c0 17.7 14.3 32 32 32h64c17.7 0 32-14.3 32-32V304c0-17.7-14.3-32-32-32H320V216c0-30.9 25.1-56 56-56h8c17.7 0 32-14.3 32-32V64c0-17.7-14.3-32-32-32h-8c-66.3 0-120 53.7-120 120V448z"/></svg>',
    trophy: '<svg viewBox="0 0 576 512"><path d="M400 0H176c-26.5 0-48.1 21.8-47.1 48.2c.2 5.3 .4 10.6 .7 15.8H24C10.7 64 0 74.7 0 88c0 92.6 33.5 157 78.5 200.7c44.3 43.1 98.3 64.8 138.1 75.8c23.4 6.5 39.4 26 39.4 45.6c0 20.9-17 37.9-37.9 37.9H192c-17.7 0-32 14.3-32 32s14.3 32 32 32H384c17.7 0 32-14.3 32-32s-14.3-32-32-32H357.9C337 448 320 431 320 410.1c0-19.6 15.9-39.2 39.4-45.6c39.9-11 93.9-32.7 138.2-75.8C542.5 245 576 180.6 576 88c0-13.3-10.7-24-24-24H446.4c.3-5.2 .5-10.4 .7-15.8C448.1 21.8 426.5 0 400 0zM48.9 112h84.4c9.1 90.1 29.2 150.3 51.9 190.6c-24.9-11-50.8-26.5-73.2-48.3c-32-31.1-58-76-63-142.3zM464.1 254.3c-22.4 21.8-48.3 37.3-73.2 48.3c22.7-40.3 42.8-100.5 51.9-190.6h84.4c-5.1 66.3-31.1 111.2-63 142.3z"/></svg>',
    copy: '<svg viewBox="0 0 512 512"><path d="M272 0H396.1c12.7 0 24.9 5.1 33.9 14.1l67.9 67.9c9 9 14.1 21.2 14.1 33.9V336c0 26.5-21.5 48-48 48H272c-26.5 0-48-21.5-48-48V48c0-26.5 21.5-48 48-48zM48 128h144v64H64V448H256V416h64v48c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V176c0-26.5 21.5-48 48-48z"/></svg>',
    cve: '<svg viewBox="0 0 24 24"><path d="M12 1.5 3.5 4.6v6.2c0 5 3.6 9.4 8.5 11.7 4.9-2.3 8.5-6.7 8.5-11.7V4.6L12 1.5Zm0 2.1 6.5 2.4v5c0 4-2.8 7.6-6.5 9.5-3.7-1.9-6.5-5.5-6.5-9.5v-5L12 3.6Z"/><path d="M11 7h2v5.5h-2zM11 14.5h2v2h-2z"/></svg>',
    video: '<svg viewBox="0 0 24 24"><path d="M3 5.5h11a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H3A2.5 2.5 0 0 1 .5 16V8A2.5 2.5 0 0 1 3 5.5Zm15.5 3.9 5-3.1v11.4l-5-3.1Z"/></svg>',
    post: '<svg viewBox="0 0 24 24"><path d="M4 2.5h12.5a1 1 0 0 1 1 1V19a2.5 2.5 0 0 0 2.5 2.5H5.5A2.5 2.5 0 0 1 3 19V3.5a1 1 0 0 1 1-1Zm2.5 4h8v2h-8Zm0 4h8v2h-8Zm0 4h5v2h-5Z"/><path d="M19.5 8.5h.5a2 2 0 0 1 2 2v8a1.5 1.5 0 0 1-3 0Z"/></svg>'
  };

  /* fields not included in the copyable BibTeX snippet */
  var PRIVATE_FIELDS = { abstract: 1, artifact: 1, award: 1, miscellaneous: 1, urn: 1 };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function formatAuthors(field) {
    if (!field) return "";
    return field.split(/\s+and\s+/).map(function (name) {
      name = name.trim();
      if (name.indexOf(",") !== -1) {           // "Last, First" -> "First Last"
        var p = name.split(",");
        name = p[1].trim() + " " + p[0].trim();
      }
      return name === ME
        ? '<span class="me">' + esc(name) + "</span>"
        : esc(name);
    }).join(", ");
  }

  function venueOf(e) {
    var f = e.fields;
    if (f.booktitle) return f.booktitle;
    if (f.journal) return f.journal;
    if (e.type === "phdthesis") return "PhD thesis, " + (f.school || "");
    if (e.type === "techreport") return "Technical report, " + (f.institution || "");
    if (f.eprint || (f.archiveprefix || "").toLowerCase() === "arxiv")
      return "arXiv preprint" + (f.eprint ? " arXiv:" + f.eprint : "");
    return f.howpublished || "";
  }

  function badgeOf(e) {
    var venue = (venueOf(e) || "").toLowerCase();
    if (e.type === "phdthesis") return "Thesis";
    if (e.type === "techreport") return "Report";
    if (e.type === "misc") return "Preprint";
    if (venue.indexOf("workshop") !== -1) return "Workshop";
    if (e.type === "article") return "Journal";
    return "Conference";
  }

  function bibtexOf(e) {
    var lines = [];
    Object.keys(e.rawFields).forEach(function (k) {
      if (PRIVATE_FIELDS[k]) return;
      lines.push("  " + k.padEnd(13) + " = {" + e.rawFields[k] + "}");
    });
    return "@" + e.type + "{" + e.key + ",\n" + lines.join(",\n") + "\n}";
  }

  function plink(href, icon, label) {
    return '<a class="plink" href="' + esc(href) + '" target="_blank" rel="noopener">' +
      ICONS[icon] + " " + label + "</a>";
  }

  /* Legacy `Miscellaneous` fields in biblio.bib hold raw Font Awesome anchors
     (e.g. <a class="fas fa-video" href='...'>). Rendering them verbatim puts the
     link text in the icon font, so parse out href/text/icon and rebuild them as
     normal buttons — which also removes the Font Awesome dependency. */
  var FA_ICONS = {
    "fa-bug": "cve", "fa-shield": "cve",
    "fa-video": "video", "fa-film": "video", "fa-youtube": "video",
    "fa-blog": "post", "fa-newspaper": "post", "fa-rss": "post",
    "fa-trophy": "trophy", "fa-file": "pdf", "fa-github": "artifact"
  };

  function parseMisc(raw) {
    var out = [], re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(raw))) {
      var attrs = m[1];
      var text = m[2].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
      var href = (attrs.match(/href\s*=\s*['"]([^'"]+)['"]/) || [])[1];
      var cls = (attrs.match(/class\s*=\s*['"]([^'"]+)['"]/) || [])[1] || "";
      if (!href || !text) continue;
      var icon = "link";
      Object.keys(FA_ICONS).forEach(function (k) {
        if (cls.indexOf(k) !== -1) icon = FA_ICONS[k];
      });
      out.push(plink(href, icon, text));
    }
    if (!out.length) {
      // no anchor found: link a bare URL, otherwise ignore the field
      var bare = raw.replace(/<[^>]*>/g, "").trim();
      if (/^https?:\/\/\S+$/.test(bare)) out.push(plink(bare, "link", "Link"));
    }
    return out.join("");
  }

  function actionsOf(e) {
    var f = e.fields, out = [], url = f.url || "";
    var doiHref = f.doi ? "https://doi.org/" + f.doi : null;
    var arxivHref = f.eprint ? "https://arxiv.org/abs/" + f.eprint : null;

    if (url) {
      var isDupDoi = doiHref && url.replace(/\/$/, "").indexOf(f.doi) !== -1;
      var isDupArxiv = arxivHref && url.indexOf("arxiv.org") !== -1;
      if (!isDupDoi && !isDupArxiv) {
        var isPdf = /\.pdf($|\?)/i.test(url) || url.indexOf("paper/") === 0;
        out.push(plink(url, isPdf ? "pdf" : "link", isPdf ? "PDF" : "Link"));
      }
    }
    if (doiHref) out.push(plink(doiHref, "doi", "DOI"));
    if (arxivHref) out.push(plink(arxivHref, "link", "arXiv"));
    if (f.artifact) out.push(plink(f.artifact, "artifact", "Artifact"));
    if (f.abstract)
      out.push('<button class="plink" data-toggle="abs">' + ICONS.abstract + " Abstract</button>");
    out.push('<button class="plink" data-toggle="bib">' + ICONS.bibtex + " BibTeX</button>");
    if (e.rawFields.miscellaneous) out.push(parseMisc(e.rawFields.miscellaneous));
    return out.join("");
  }

  /* One publication card. Exposed via window.Publications so tools/editor.html
     previews an entry exactly as this page renders it. */
  function cardHtml(e) {
    var f = e.fields;
    var badges = '<span class="badge">' + badgeOf(e) + "</span>";
    if (f.award) badges += ' <span class="badge award">' + ICONS.trophy + " " + esc(f.award) + "</span>";
    var titleHtml = f.url
      ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.title || e.key) + "</a>"
      : esc(f.title || e.key);
    return '<article class="pub">' +
      '<div class="pub-head">' +
        '<div class="pub-title">' + titleHtml + "</div>" +
        '<div class="badges">' + badges + "</div>" +
      "</div>" +
      '<div class="pub-authors">' + formatAuthors(f.author) + "</div>" +
      '<div class="pub-venue">' + esc(venueOf(e)) + "</div>" +
      '<div class="actions">' + actionsOf(e) + "</div>" +
      (f.abstract ? '<div class="foldout" data-pane="abs"><p class="abstract-text">' + esc(f.abstract) + "</p></div>" : "") +
      '<div class="foldout" data-pane="bib">' +
      '<button class="plink copy-bib">' + ICONS.copy + " Copy</button>" +
      "<pre>" + esc(bibtexOf(e)) + "</pre></div>" +
      "</article>";
  }

  /* Click handling for the Abstract/BibTeX toggles and the copy button. */
  function bindFoldouts(root) {
    root.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-toggle]");
      if (btn) {
        var pane = btn.closest(".pub").querySelector('[data-pane="' + btn.dataset.toggle + '"]');
        if (pane) pane.classList.toggle("open");
        return;
      }
      var copy = ev.target.closest(".copy-bib");
      if (copy) {
        var text = copy.parentElement.querySelector("pre").textContent;
        navigator.clipboard.writeText(text).then(function () {
          copy.innerHTML = ICONS.copy + " Copied!";
          setTimeout(function () { copy.innerHTML = ICONS.copy + " Copy"; }, 1500);
        });
      }
    });
  }

  window.Publications = { cardHtml: cardHtml, bindFoldouts: bindFoldouts };

  /* The front page shows recent work only and links to publications.html for
     the rest, which sets no attributes and renders everything. "Last N years"
     means the N most recent years that actually have entries, so a gap year
     does not silently shrink the list; data-min then keeps pulling in older
     years until at least that many papers are shown, so a quiet year cannot
     leave the section looking empty. */
  function windowed(entries, list) {
    var n = parseInt(list.getAttribute("data-years"), 10);
    if (!(n > 0)) return entries;
    var min = parseInt(list.getAttribute("data-min"), 10) || 0;
    var byYear = {};
    entries.forEach(function (e) {
      var y = e.fields.year || "Other";
      (byYear[y] = byYear[y] || []).push(e);
    });
    var years = Object.keys(byYear).sort(function (a, b) { return b - a; });
    var kept = [];
    for (var i = 0; i < years.length; i++) {
      if (i >= n && kept.length >= min) break;
      kept = kept.concat(byYear[years[i]]);
    }
    return kept;
  }

  function render(entries) {
    var list = document.getElementById("pub-list");
    entries = windowed(entries, list);
    var byYear = {};
    entries.forEach(function (e) {
      var y = e.fields.year || "Other";
      (byYear[y] = byYear[y] || []).push(e);
    });
    var years = Object.keys(byYear).sort(function (a, b) { return b - a; });

    var html = years.map(function (y) {
      var items = byYear[y].map(cardHtml).join("");
      // h3: the section itself owns the h2 on the single-page layout
      return '<section class="year-group"><h3 class="year-heading">' + esc(y) + "</h3>" + items + "</section>";
    }).join("");

    list.innerHTML = html;
    bindFoldouts(list);
  }

  function init(text) {
    try {
      render(BibTeX.parse(text));
    } catch (err) {
      document.getElementById("pub-list").innerHTML =
        '<p class="no-results">Could not parse biblio.bib: ' + esc(err.message) + "</p>";
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    // absent on pages that only borrow cardHtml (tools/editor.html)
    if (!document.getElementById("pub-list")) return;
    if (window.__INLINE_BIB__) { init(window.__INLINE_BIB__); return; }
    fetch("biblio.bib")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(init)
      .catch(function (err) {
        document.getElementById("pub-list").innerHTML =
          '<p class="no-results">Could not load biblio.bib (' + esc(err.message) +
          "). If you are previewing locally, serve the site with a web server, e.g. <code>python3 -m http.server</code>.</p>";
      });
  });
})();
