/* «Serve aiuto?» / «Need help?»: the menu bar's button opens the dialog with what to do if you have a problem with alcohol.
   On the four alcol pages (map and cost page, Italian and English); the dialog's markup is in each page, #aiuto opens it. */
(function () {
  const dlg = document.getElementById("aiuto"), btn = document.getElementById("aiuto-btn");
  if (!dlg || !btn) return;
  const open = () => { if (!dlg.open) dlg.showModal(); };
  btn.addEventListener("click", open);
  document.getElementById("aiuto-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  if (location.hash === "#aiuto") open();
})();
