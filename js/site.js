/*
 * Single-page navigation: highlights the nav link for whichever section is
 * currently in view. Progressive enhancement — the anchors work without it.
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var links = Array.prototype.slice.call(
      document.querySelectorAll('.site-nav a[href^="#"]'));
    if (!links.length || !("IntersectionObserver" in window)) return;

    var byId = {};
    var sections = links.map(function (a) {
      var el = document.getElementById(a.getAttribute("href").slice(1));
      if (el) byId[el.id] = a;
      return el;
    }).filter(Boolean);
    if (!sections.length) return;

    var visible = {};

    function highlight() {
      // topmost section currently on screen wins
      var current = sections.filter(function (s) { return visible[s.id]; })[0];
      if (!current) return;
      links.forEach(function (a) {
        a.classList.toggle("active", byId[current.id] === a);
      });
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      highlight();
    }, {
      // a band just below the sticky header, so the "current" section is the
      // one the reader is actually looking at
      rootMargin: "-20% 0px -70% 0px",
      threshold: 0
    });
    sections.forEach(function (s) { io.observe(s); });

    // clicking a link should win immediately, before the observer catches up
    links.forEach(function (a) {
      a.addEventListener("click", function () {
        links.forEach(function (o) { o.classList.toggle("active", o === a); });
      });
    });
  });
})();
