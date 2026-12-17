/* Accent colour picker in the menu bar: Kandinsky's three Bauhaus colours (coral as the red, yellow, cobalt) and Stölzl's magenta, cobalt the default (since 2026-12-15),
   the choice remembered in localStorage. The drawings and the CSS tokens are still authored in orange, which is no longer
   in the row, so every accent, the default included, is applied as a pick.
   The <head> one-liner has already set <html data-accent> before the first paint; this builds the colour menu (a dot in the
   current colour that opens a panel with one row per colour, as the bar's Training menu does, since 2026-12-17) and
   recolours the Moka drawings and the project banners (they are <img>s). */
(function () {
  var ACCENTS = [
    // c accent, t tint (peach); s1, s2 the exploded Moka's shades; x1, x2 the Rome banner's shade and mid-tint
    // the tint t sits at L* 90; s1, s2, x1 are the colour times 0.88, 0.76, 0.83; x2 is the colour 55% into white, times 0.95
    // coral: PANTONE 16-1546 Living Coral, at its usual sRGB conversion
    { id: "coral",  c: "#FF6F61", t: "#FFDAD7", s1: "#E06255", s2: "#C2544A", x1: "#D45C51", x2: "#F2B5AF", en: "Coral",  it: "Corallo" },
    { id: "yellow", c: "#E8A317", t: "#F7E0B2", s1: "#CC8F14", s2: "#B07C11", x1: "#C18713", x2: "#E8CB8F", en: "Yellow", it: "Giallo" },
    { id: "cobalt", c: "#2F6BE0", t: "#D8E3F9", s1: "#295EC5", s2: "#2451AA", x1: "#2759BA", x2: "#99B3E5", en: "Cobalt", it: "Cobalto" },
    // magenta: Gunta Stölzl's, from the Bauhaus weaving workshop (the 2026-10-31 runner-up row), added 2026-12-14
    { id: "magenta", c: "#C2378A", t: "#F4DBEA", s1: "#AB3079", s2: "#932A69", x1: "#A12E73", x2: "#D89DC0", en: "Magenta", it: "Magenta" }
  ];
  var DEFAULT = "cobalt";  // the same id as the fallback in the <head> one-liner
  var root = document.documentElement;
  var lang = root.lang === "it" ? "it" : "en";
  var LABEL = lang === "it" ? "Colore d'accento" : "Accent colour";
  var nav = document.querySelector("nav");
  var langItem = nav && nav.querySelector("ul li.lang-item");
  if (!langItem) return;

  function find(id) {
    for (var i = 0; i < ACCENTS.length; i++) if (ACCENTS[i].id === id) return ACCENTS[i];
    return id === DEFAULT ? ACCENTS[0] : find(DEFAULT);  // nothing stored, or a colour that has left the row (orange, red, ochre): cobalt
  }
  var stored = root.getAttribute("data-accent");
  var current = find(stored);
  if (current.id !== stored) {
    try { localStorage.removeItem("accent"); } catch (e) {}  // forget the old colour, so the next visit opens in cobalt straight away
  }

  /* ---------- Moka drawings and project banners: fetch each SVG once, swap its orange family, show it as a blob ---------- */
  var svgs = {};
  function paintImages() {
    var a = current;
    document.querySelectorAll('img[data-accent-src], img[src*="assets/mokapot/"], img[src*="assets/projects/"]').forEach(function (img) {
      var src = img.getAttribute("data-accent-src") || img.getAttribute("src");
      img.setAttribute("data-accent-src", src);
      svgs[src] = svgs[src] || fetch(src).then(function (r) { if (!r.ok) throw r.status; return r.text(); });
      svgs[src].then(function (txt) {
        if (current !== a) return;  // a newer pick got there first
        txt = txt.replace(/#FF7A29/gi, a.c).replace(/#FFDCC2/gi, a.t).replace(/#E66A1F/gi, a.s1).replace(/#C45816/gi, a.s2)
                 .replace(/#D9621F/gi, a.x1).replace(/#F2C3A0/gi, a.x2);
        var url = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" }));
        var old = img.getAttribute("src");
        img.src = url;
        if (old && old.indexOf("blob:") === 0) URL.revokeObjectURL(old);
      }).catch(function () { img.style.visibility = "visible"; });
    });
  }

  function apply(a, remember) {
    current = a;
    root.setAttribute("data-accent", a.id);
    if (remember) {
      try { localStorage.setItem("accent", a.id); } catch (e) {}
    }
    paintImages();
  }

  /* ---------- the menu: a dot in the current colour and a small triangle; the panel lists the colours by name ----------
     It opens as the bar's Training menu does (menu.js): a mouse resting on it opens it and leaving closes it, after a beat;
     a click or a tap opens it until a second click, a click elsewhere, Esc or the focus leaving it. From the keyboard,
     Enter or Space opens it and Down goes into it. The rows are a radio group: the arrow keys move along them and pick as
     they go, a click picks one and closes the panel.
     The phone sheet (menu.js) copies the rows as its own dots: it reads #accent-menu, each row's role="radio",
     aria-checked, aria-label and --c, and clicks the row. */
  var li = document.createElement("li");
  li.className = "accent-item";
  var pick = document.createElement("div");
  pick.className = "accent-pick";
  var toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "accent-toggle";
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", "accent-menu");
  toggle.innerHTML = '<span class="accent-dot" aria-hidden="true"></span>' +
    '<svg class="caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M0 0h10L5 6z"/></svg>';
  var dot = toggle.firstChild;
  var menu = document.createElement("div");
  menu.className = "accent-menu";
  menu.id = "accent-menu";
  menu.setAttribute("role", "radiogroup");
  menu.setAttribute("aria-label", LABEL);
  var rows = ACCENTS.map(function (a) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", a[lang]);
    b.style.setProperty("--c", a.c);
    b.innerHTML = '<span class="accent-swatch" aria-hidden="true"></span><span class="accent-name"></span>';
    b.lastChild.textContent = a[lang];
    b.addEventListener("click", function () {
      var inside = menu.contains(document.activeElement);
      choose(a);
      if (isOpen) {
        set(false);
        if (inside) toggle.focus();
      }
    });
    menu.appendChild(b);
    return b;
  });
  pick.appendChild(toggle);
  pick.appendChild(menu);
  li.appendChild(pick);
  langItem.parentNode.insertBefore(li, langItem.nextSibling);

  function sync() {
    rows.forEach(function (b, i) {
      var on = ACCENTS[i] === current;
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    dot.style.setProperty("--c", current.c);
    toggle.setAttribute("aria-label", LABEL + ": " + current[lang]);
  }
  function choose(a) {
    apply(a, true);
    sync();
  }

  /* ---------- open and close ---------- */
  var isOpen = false, pinned = false, timer = 0;
  // the panel hangs from the bar's bottom rule with its swatches lined up under the dot, and never past the bar's
  // right edge (the dot sits near the end of the bar, so on narrow bars it moves left as far as it must)
  function place() {
    var lr = li.getBoundingClientRect(), dr = dot.getBoundingClientRect(), nr = nav.getBoundingClientRect();
    var cs = getComputedStyle(menu);
    var pad = parseFloat(getComputedStyle(rows[0]).paddingLeft) || 0;
    var top = Math.round(nr.bottom - parseFloat(cs.borderTopWidth) - lr.top);
    var left = dr.left - pad - parseFloat(cs.borderLeftWidth) - lr.left;
    var end = nr.right - (parseFloat(getComputedStyle(nav).paddingRight) || 0);
    var over = lr.left + left + menu.offsetWidth + 4 - end;  // 4: the panel's hard shadow (accent.css)
    if (over > 0) left -= over;
    menu.style.setProperty("--menu-top", top + "px");
    menu.style.setProperty("--menu-bridge", Math.max(0, top - lr.height) + "px");
    menu.style.setProperty("--menu-left", Math.round(left) + "px");
  }
  function set(on, how) {
    clearTimeout(timer);
    pinned = on ? (pinned || how === "click") : false;
    if (on === isOpen) return;
    isOpen = on;
    pick.classList.toggle("open", on);
    toggle.setAttribute("aria-expanded", on ? "true" : "false");
    if (on) place(); else refit();
  }
  toggle.addEventListener("click", function () {
    if (isOpen && !pinned) { pinned = true; return; }  // opened by the pointer resting on it: the click keeps it open
    set(!isOpen, "click");
  });
  li.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") set(true, "hover"); });
  li.addEventListener("pointerleave", function (e) {
    if (e.pointerType !== "mouse" || pinned) return;
    clearTimeout(timer);
    timer = setTimeout(function () { set(false); }, 220);
  });
  document.addEventListener("click", function (e) { if (isOpen && !li.contains(e.target)) set(false); });
  li.addEventListener("focusout", function (e) { if (isOpen && e.relatedTarget && !li.contains(e.relatedTarget)) set(false); });
  li.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (isOpen) { set(false); toggle.focus(); }
      return;
    }
    var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    var i = ACCENTS.indexOf(current);
    if (e.target === toggle) {
      if (e.key !== "ArrowDown") return;
      e.preventDefault();
      set(true, "click");
      rows[i].focus();
      return;
    }
    e.preventDefault();
    i = (i + step + ACCENTS.length) % ACCENTS.length;
    choose(ACCENTS[i]);
    rows[i].focus();
  });
  window.addEventListener("resize", function () { if (isOpen) place(); });
  var phone = window.matchMedia("(max-width: 720px)");
  function shut() { set(false); }
  if (phone.addEventListener) phone.addEventListener("change", shut); else phone.addListener(shut);
  window.addEventListener("pageshow", function (e) { if (e.persisted) shut(); });

  // when the row would make the bar taller, overflow it, or sit in a bar whose labels already wrap, the triangle goes and
  // the dot alone opens the panel (the footprint the folded dot had before 2026-12-17, which the pages' breakpoints were
  // measured with); measured, so it holds for EN and IT and any later nav change
  var pending = 0;
  function wraps() {
    var links = nav.querySelectorAll("ul a");
    for (var i = 0; i < links.length; i++) {
      var a = links[i], lh = parseFloat(getComputedStyle(a).lineHeight);
      if (a.offsetWidth && lh && a.offsetHeight > lh * 1.5) return true;
    }
    return false;
  }
  // a row only a few pixels too long spills into the bar's side padding, which scrollWidth counts as room, and labels
  // that cannot wrap (the page links, the icons) never show it by wrapping: so the list's right edge is checked too
  function spills() {
    var end = nav.getBoundingClientRect().right - (parseFloat(getComputedStyle(nav).paddingRight) || 0);
    return li.parentNode.getBoundingClientRect().right > end + 1;
  }
  function crowded() { return nav.scrollWidth > nav.clientWidth + 1 || spills() || wraps(); }
  var CLEAR = 7;  // px between the dot and its neighbours when the bar is tight (its stamp takes 4 of them)
  function fit() {
    pending = 0;
    if (isOpen) return;
    li.style.margin = "";
    pick.classList.add("tight");
    var h = nav.offsetHeight;
    pick.classList.remove("tight");
    if (nav.offsetHeight > h || crowded()) {
      pick.classList.add("tight");
      // still crowded with the dot alone: close the bar's gap around it down to CLEAR, whatever that gap is
      var gap = parseFloat(getComputedStyle(li.parentNode).columnGap) || 0;
      if (crowded() && gap > CLEAR) li.style.margin = "0 " + (CLEAR - gap) + "px";
    }
  }
  function refit() { if (!pending) pending = requestAnimationFrame(fit); }
  window.addEventListener("resize", refit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  window.addEventListener("load", refit);

  apply(current, false);
  sync();
  fit();
})();
