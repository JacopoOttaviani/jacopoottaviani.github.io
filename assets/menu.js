/* The phone menu: a burger at the end of the bar opens a sheet under it with the page's sections, the links to the
   site's other pages, a strip with the language switch, the accent colours and the social links (Ko-fi's cup last among them),
   and the call to action, Contact me (Contattami), which opens the page's own email (menu.css shows the burger
   and the sheet only at 720px and below, where the bar keeps only the logo and the burger).
   Everything in the sheet is read from the bar itself, so a label changed in the nav changes here too, in either language.
   Loaded after accent.js (both deferred, in that order), whose dots it drives: a dot in the sheet clicks the bar's own.
   Above 720px it also opens the bar's Training menu (Formazione), the last section of this file. */
(function () {
  var nav = document.querySelector("nav");
  var ul = nav && nav.querySelector("ul");
  if (!ul) return;
  var root = document.documentElement;
  var phone = window.matchMedia("(max-width: 720px)");

  /* ---------- the burger, last in the bar ---------- */
  var item = document.createElement("li");
  item.className = "burger-item";
  var burger = document.createElement("button");
  burger.type = "button";
  burger.className = "burger";
  burger.setAttribute("aria-label", "Menu");
  burger.setAttribute("aria-expanded", "false");
  burger.setAttribute("aria-controls", "site-menu");
  burger.innerHTML = '<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>';
  item.appendChild(burger);
  ul.appendChild(item);

  /* ---------- the sheet, right after the nav ---------- */
  var sheet = document.createElement("div");
  sheet.id = "site-menu";
  sheet.className = "site-menu";
  sheet.setAttribute("role", "navigation");
  sheet.setAttribute("aria-label", "Menu");
  sheet.tabIndex = -1;
  sheet.inert = true;
  if (getComputedStyle(root).getPropertyValue("--chalk").trim()) sheet.classList.add("dark");
  var inner = document.createElement("div");
  inner.className = "sm-inner";
  sheet.appendChild(inner);

  var order = 0;
  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function anim(e) {
    e.classList.add("sm-anim");
    e.style.setProperty("--i", order++);
    return e;
  }

  // the sections, as the bar lists them
  var sections = el("ul", "sm-sections", inner);
  ul.querySelectorAll(":scope > li:not(.page-item):not(.lang-item):not(.accent-item):not(.nav-icon-item):not(.burger-item):not([hidden]) > a").forEach(function (a) {
    var link = el("a", "", anim(el("li", "", sections)));
    link.href = a.getAttribute("href");
    el("span", "sm-label", link).textContent = a.dataset.label || a.textContent.trim();  // the bar's button may carry its plain section name
  });
  if (!sections.children.length) sections.remove();

  // the site's other pages; the bar's Training menu comes as a row of its own under its name
  var pages = el("ul", "sm-pages");
  function pageLink(a, parent) {
    var link = el("a", "", el("li", "", parent));
    link.href = a.getAttribute("href");
    link.textContent = a.textContent.trim();
    if (a.hasAttribute("aria-current")) link.setAttribute("aria-current", a.getAttribute("aria-current"));
  }
  ul.querySelectorAll(":scope > li.page-item").forEach(function (li, n) {
    var direct = li.querySelector(":scope > a");
    if (direct) return pageLink(direct, pages);
    var panel = li.querySelector(".drop");
    if (!panel) return;
    var group = el("li", "sm-group", pages);
    var toggle = li.querySelector(".drop-toggle");
    var sub = el("ul", "sm-sub");
    if (toggle) {
      var label = el("span", "sm-group-label", group);
      label.id = "sm-group-" + n;
      label.textContent = toggle.textContent.trim();
      sub.setAttribute("aria-labelledby", label.id);
    }
    group.appendChild(sub);
    panel.querySelectorAll("a").forEach(function (a) { pageLink(a, sub); });
  });
  if (pages.children.length) inner.appendChild(anim(pages));

  var foot = el("div", "sm-foot", inner);

  // one strip for the three small things: the language switch, the accent colours and the social links.
  // The switch and the links are copies of the bar's own, so they keep the page's colours; the colours are
  // the bar's radios at one remove: these click them and mirror their state
  var strip = anim(el("div", "sm-strip", foot));
  var langSrc = nav.querySelector(".lang-switch");
  if (langSrc) {
    var lang = langSrc.cloneNode(true);
    lang.classList.add("sm-lang");
    strip.appendChild(lang);
  }
  var group = nav.querySelector("#accent-menu");
  var source = group ? Array.prototype.slice.call(group.querySelectorAll('[role="radio"]')) : [];
  var dots = [];
  if (source.length) {
    var row = el("div", "sm-dots", strip);
    row.setAttribute("role", "radiogroup");
    row.setAttribute("aria-label", group.getAttribute("aria-label"));
    dots = source.map(function (s, i) {
      var b = el("button", "", row);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", s.getAttribute("aria-label"));
      b.title = s.title;
      b.style.setProperty("--c", s.style.getPropertyValue("--c"));
      b.addEventListener("click", function () { pick(i); });
      return b;
    });
    row.addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      var now = 0;
      source.forEach(function (s, i) { if (s.getAttribute("aria-checked") === "true") now = i; });
      var next = (now + step + source.length) % source.length;
      pick(next);
      dots[next].focus();
    });
  }
  // the social links, and Ko-fi last among them as the bar's small cup: its tip goes (the link's label names it) and its
  // clip path is renamed so the copy does not point into the hidden original
  var socialSrc = nav.querySelectorAll("li.nav-icon-item a.nav-icon");
  if (socialSrc.length) {
    var social = el("div", "sm-social", strip);
    socialSrc.forEach(function (a) {
      var copy = a.cloneNode(true);
      if (copy.classList.contains("kofi")) {
        var tip = copy.querySelector(".kofi-tip");
        if (tip) tip.remove();
        copy.querySelectorAll("[id]").forEach(function (n) {
          var id = n.id;
          n.id = id + "-menu";
          copy.querySelectorAll('[clip-path="url(#' + id + ')"]').forEach(function (u) { u.setAttribute("clip-path", "url(#" + id + "-menu)"); });
        });
      }
      social.appendChild(copy);
    });
  }
  if (!strip.children.length) strip.remove();
  function pick(i) {
    source[i].click();
    syncDots();
  }
  function syncDots() {
    dots.forEach(function (b, i) {
      var on = source[i].getAttribute("aria-checked") === "true";
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
  }

  // the call to action, last: Contact me (Contattami). It opens the page's own email, so the subject line still says
  // which page it came from (Hello Jacopo on Home, Workshop enquiry on Teaching, Coaching session on Coaching)
  var mail = document.querySelector('a[href^="mailto:"]');
  if (mail) {
    var cta = anim(el("a", "sm-cta", foot));
    cta.href = mail.getAttribute("href");
    cta.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>';
    el("span", "", cta).textContent = /^it\b/i.test(root.lang) ? "Contattami" : "Contact me";
  }
  if (!foot.children.length) foot.remove();

  nav.insertAdjacentElement("afterend", sheet);

  /* ---------- open and close ---------- */
  var isOpen = false;
  var stilled = [];
  function place() { sheet.style.setProperty("--sm-top", Math.round(nav.getBoundingClientRect().bottom) + "px"); }
  function setOpen(on, refocus) {
    if (on === isOpen) return;
    isOpen = on;
    if (on) { place(); syncDots(); }
    sheet.classList.toggle("open", on);
    sheet.inert = !on;
    burger.setAttribute("aria-expanded", on ? "true" : "false");
    root.classList.toggle("sm-lock", on);
    // while the sheet covers the page, the page behind it leaves the tab order
    if (on) {
      Array.prototype.forEach.call(document.body.children, function (c) {
        if (c !== nav && c !== sheet && !c.inert && c.tagName !== "SCRIPT") { c.inert = true; stilled.push(c); }
      });
      sheet.focus({ preventScroll: true });
    } else {
      stilled.forEach(function (c) { c.inert = false; });
      stilled = [];
      if (refocus) burger.focus();
    }
  }
  burger.addEventListener("click", function () { setOpen(!isOpen); });
  // a link closes the sheet and then goes where it goes: the lock is off before the browser scrolls to a section
  sheet.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen) setOpen(false, true); });
  window.addEventListener("resize", function () { if (isOpen) place(); });
  function leave(e) { if (!e.matches) setOpen(false); }
  if (phone.addEventListener) phone.addEventListener("change", leave); else phone.addListener(leave);
  // back from Ko-fi or another page through the history cache: start closed
  window.addEventListener("pageshow", function (e) { if (e.persisted) setOpen(false); });

  /* ---------- the bar's Training menu (Formazione): Workshops and Coaching ----------
     A mouse resting on it opens it and leaving closes it, after a beat; a click or a tap opens it until a second click,
     a click elsewhere, Esc or the focus leaving it (a click on a menu opened by the pointer keeps it open instead).
     From the keyboard, Enter or Space opens it, Down goes into it and Up and Down move along it.
     The panel hangs from the bar's bottom rule, its rows lined up under the word, wherever the bar's breakpoints put it. */
  nav.querySelectorAll("li.drop-item").forEach(function (li) {
    var btn = li.querySelector(".drop-toggle");
    var panel = li.querySelector(".drop");
    if (!btn || !panel) return;
    li.classList.add("js-drop");
    var links = Array.prototype.slice.call(panel.querySelectorAll("a"));
    var open = false, pinned = false, timer = 0;
    function place() {
      var lr = li.getBoundingClientRect(), br = btn.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      var cs = getComputedStyle(panel), pad = links.length ? parseFloat(getComputedStyle(links[0]).paddingLeft) : 0;
      var top = Math.round(nr.bottom - parseFloat(cs.borderTopWidth) - lr.top);
      panel.style.setProperty("--drop-top", top + "px");
      panel.style.setProperty("--drop-bridge", Math.max(0, top - lr.height) + "px");
      panel.style.setProperty("--drop-left", Math.round(br.left + parseFloat(getComputedStyle(btn).paddingLeft) - pad - parseFloat(cs.borderLeftWidth) - lr.left) + "px");
    }
    function set(on, how) {
      clearTimeout(timer);
      pinned = on ? (pinned || how === "click") : false;
      if (on === open) return;
      open = on;
      if (on) place();
      li.classList.toggle("open", on);
      btn.setAttribute("aria-expanded", on ? "true" : "false");
    }
    btn.addEventListener("click", function () {
      if (open && !pinned) { pinned = true; return; }
      set(!open, "click");
    });
    li.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") set(true, "hover"); });
    li.addEventListener("pointerleave", function (e) {
      if (e.pointerType !== "mouse" || pinned) return;
      clearTimeout(timer);
      timer = setTimeout(function () { set(false); }, 220);
    });
    document.addEventListener("click", function (e) { if (open && !li.contains(e.target)) set(false); });
    li.addEventListener("focusout", function (e) { if (open && e.relatedTarget && !li.contains(e.relatedTarget)) set(false); });
    li.addEventListener("keydown", function (e) {
      var at = links.indexOf(document.activeElement);
      if (e.key === "Escape" && open) {
        set(false);
        btn.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (e.target === btn && e.key === "ArrowUp") return;
        e.preventDefault();
        if (!open) set(true, "click");
        var next = e.target === btn ? 0 : (at + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
        if (links[next]) links[next].focus();
      }
    });
    window.addEventListener("resize", function () { if (open) place(); });
    function shut() { set(false); }
    if (phone.addEventListener) phone.addEventListener("change", shut); else phone.addListener(shut);
    window.addEventListener("pageshow", function (e) { if (e.persisted) shut(); });
  });

  /* ---------- the scroll line: how far down the page you are ----------
     A rule in the accent under the bar (menu.css) whose length is the share of the page already scrolled: none at the
     top, full width at the foot. Measured again when the page changes height without scrolling (Home's keyword tabs,
     images and fonts arriving, a resize). */
  var line = document.createElement("div");
  line.className = "scroll-line";
  line.setAttribute("aria-hidden", "true");
  nav.insertBefore(line, nav.firstChild);
  function progress() {
    var doc = document.documentElement;
    var room = doc.scrollHeight - doc.clientHeight;
    var share = room > 0 ? Math.min(1, Math.max(0, (window.scrollY || doc.scrollTop) / room)) : 0;
    line.style.transform = "scaleX(" + share.toFixed(4) + ")";
  }
  window.addEventListener("scroll", progress, { passive: true });
  window.addEventListener("resize", progress);
  window.addEventListener("load", progress);
  if (window.ResizeObserver) new ResizeObserver(progress).observe(document.body);
  progress();
})();
