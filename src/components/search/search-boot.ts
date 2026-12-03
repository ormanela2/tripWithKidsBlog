/**
 * Search starter, on every page (a few hundred bytes). The real search code (search-core.ts, ~40 KB with the engine)
 * is loaded only when it is needed: on the home and search pages right after load, elsewhere when the visitor
 * opens the search from the menu (button or the "/" key).
 */
let core: Promise<typeof import("./search-core")> | null = null;
const loadCore = () => (core ??= import("./search-core"));

const needsAtOnce = !!document.querySelector("[data-sx-page], [data-sx-hero]");
if (needsAtOnce) {
  const start = () => loadCore();
  "requestIdleCallback" in window ? (window as any).requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 300);
  // a visitor who clicks before it is ready still gets it: load on first interaction
  document.addEventListener("focusin", e => { if ((e.target as HTMLElement).closest?.(".sx-bar")) loadCore(); }, { once: true });
}

async function open(btn?: HTMLElement) {
  const heroInput = document.querySelector<HTMLInputElement>("[data-sx-hero] .sx-input, [data-sx-page] > .sx-bar .sx-input, [data-sx-page] .sx-input");
  const inView = heroInput && heroInput.getBoundingClientRect().bottom > 0 && heroInput.getBoundingClientRect().top < innerHeight;
  const mod = await loadCore();
  if (heroInput && inView) heroInput.focus();
  else mod.openOverlay(btn);
}
document.addEventListener("click", e => {
  const b = (e.target as HTMLElement).closest?.("[data-sx-open]") as HTMLElement | null;
  if (b) { e.preventDefault(); open(b); }
});
document.addEventListener("keydown", e => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t.closest?.("input, textarea, select, [contenteditable='true']")) return;
  e.preventDefault();
  open();
});
