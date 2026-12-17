/* The bar follows the page (2026-12-17): as the page scrolls, the bar's link to the section on screen turns the accent
   colour, and so does its row in the phone sheet (menu.js builds the sheet from the bar, so load this after it).
   The section on screen is the last one whose top has passed a line a little under the bar (a fifth of the window,
   120px at most, so a section reached from its link in the bar is always the one marked); at the foot of the page, the last one.
   Every section with an id counts, linked or not, so on the sections the bar has no link for (Home's newsletter and
   contact, Teaching's FAQ) nothing is lit. The bar's buttons (Newsletter, Say hi) keep their own look.
   The links are marked aria-current="location"; each page's style sheet colours them, next to the hover stamp,
   colour only, so the bar's measured rows and breakpoints hold. */
(function () {
  var nav = document.querySelector("nav");
  if (!nav) return;
  var each = Array.prototype.forEach;
  var parts = Array.prototype.filter.call(document.querySelectorAll("header[id], section[id], footer[id]"), function (s) {
    return !nav.contains(s);
  });
  var byId = {}, any = false;
  each.call(document.querySelectorAll('nav ul > li:not([hidden]):not(.cta-item) > a[href^="#"], .sm-sections a[href^="#"]'), function (a) {
    var id = decodeURIComponent(a.getAttribute("href").slice(1));
    if (!id || !document.getElementById(id)) return;
    (byId[id] = byId[id] || []).push(a);
    any = true;
  });
  if (!any || !parts.length) return;

  var here = null, queued = false;
  function mark(id) {
    if (id === here) return;
    (byId[here] || []).forEach(function (a) { a.removeAttribute("aria-current"); });
    here = id;
    (byId[id] || []).forEach(function (a) { a.setAttribute("aria-current", "location"); });
  }
  function pick() {
    queued = false;
    var doc = document.documentElement;
    var line = nav.getBoundingClientRect().bottom + Math.min(120, window.innerHeight * 0.2);
    var foot = window.innerHeight + (window.scrollY || doc.scrollTop) >= doc.scrollHeight - 2;
    var id = null;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p.getClientRects().length) continue;  // hidden (Home's Skills)
      if (foot || p.getBoundingClientRect().top <= line) id = p.id;
      else break;
    }
    mark(id);
  }
  function soon() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(pick);
  }
  window.addEventListener("scroll", soon, { passive: true });
  window.addEventListener("resize", soon);
  window.addEventListener("load", soon);
  if (window.ResizeObserver) new ResizeObserver(soon).observe(document.body);  // Home's keyword tabs, images and fonts arriving
  pick();
})();
