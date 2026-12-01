/**
 * Behaviour for "משפחות שטסו ממליצות" (FamilyTips.astro). The tips are already in the page as HTML;
 * this only filters / sorts / animates them and runs the share-a-tip wizard (sends to Formspree).
 * Plausible events: FamilyTips-Compose-Open, FamilyTips-Submit, FamilyTips-Helpful, FamilyTips-DayTag.
 */
type Pl = (n: string, o?: { props: Record<string, string | number> }) => void;
const track = (n: string, props: Record<string, string | number> = {}) => { try { (window as unknown as { plausible?: Pl }).plausible?.(n, { props }); } catch { /* analytics never breaks the page */ } };
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T; } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const root = $("#families");
const data = JSON.parse($("#ftData")?.textContent || "{}") as { topics: Record<string, string>; wa: string; email: string; months: string[] };
const guide = root?.dataset.guide ?? "";

// ---------- toast ----------
let toastT = 0;
function toast(msg: string) {
  const t = $("#ftToast"); if (!t) return;
  t.hidden = true; void t.offsetWidth; t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = window.setTimeout(() => (t.hidden = true), 2600);
}

// ---------- feed: filter, sort, FLIP, carousel dots ----------
const feed = $("#ftFeed");
const cards = feed ? $$<HTMLElement>(".ft-card", feed) : [];
const state = { day: "", age: new Set<string>(), topic: new Set<string>(), sort: "top" };
const bucket = (a: number) => (a <= 5 ? "0-5" : a <= 10 ? "6-10" : "11+");

function apply(animate = true) {
  if (!feed) return;
  const before = new Map(cards.filter(c => !c.hidden).map(c => [c, c.getBoundingClientRect()]));
  const noFilter = !state.day && !state.age.size && !state.topic.size;
  let shown = 0;
  for (const c of cards) {
    const ages = (c.dataset.ages || "").split(",").filter(Boolean).map(Number);
    const topics = (c.dataset.topics || "").split(",").filter(Boolean);
    const ok = (!state.day || c.dataset.day === state.day) && (!state.age.size || ages.some(a => state.age.has(bucket(a)))) && (!state.topic.size || topics.some(k => state.topic.has(k)));
    c.hidden = !ok; if (ok) shown++;
  }
  const order = [...cards].sort(state.sort === "new"
    ? (a, b) => (b.dataset.month || "").localeCompare(a.dataset.month || "")
    : (a, b) => +(a.dataset.rank || 0) - +(b.dataset.rank || 0));
  order.forEach(c => feed.appendChild(c));
  const firstShown = order.find(c => !c.hidden);
  cards.forEach(c => c.classList.toggle("ft-card--feature", c === firstShown && noFilter && state.sort === "top" && cards.length > 1));
  const carousel = feed.scrollWidth > feed.clientWidth + 4;
  if (animate && !RM && !carousel) {
    for (const c of cards) {
      if (c.hidden) continue;
      const b = before.get(c);
      if (!b) { c.classList.remove("is-new"); void c.offsetWidth; c.classList.add("is-new"); continue; }
      const a = c.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
      if (dx || dy) c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
  const empty = $("#ftEmpty"); if (empty) empty.hidden = shown > 0;
  const n = state.age.size + state.topic.size, badge = $("#ftMoreCount");
  if (badge) { badge.hidden = !n; badge.textContent = String(n); }
  const count = $("#ftCount");
  if (count) count.textContent = noFilter ? `${cards.length} טיפים` : `מציג ${shown} מתוך ${cards.length}`;
  const clear = $("#ftClear"); if (clear) clear.hidden = noFilter;
  dots();
}
function dots() {
  const d = $("#ftDots"); if (!d || !feed) return;
  const visible = cards.filter(c => !c.hidden);
  d.innerHTML = visible.length > 1 ? visible.map((_, i) => `<span class="${i ? "" : "is-on"}"></span>`).join("") : "";
}
feed?.addEventListener("scroll", () => {
  const visible = cards.filter(c => !c.hidden); if (!visible.length) return;
  const r = feed.getBoundingClientRect(), mid = r.left + r.width / 2;
  let best = 0, bd = Infinity;
  visible.forEach((c, i) => { const b = c.getBoundingClientRect(), dd = Math.abs(b.left + b.width / 2 - mid); if (dd < bd) { bd = dd; best = i; } });
  $$("#ftDots span").forEach((s, i) => s.classList.toggle("is-on", i === best));
}, { passive: true });

const setDay = (day: string) => {
  state.day = day;
  $$<HTMLButtonElement>(".ft-daychips .ft-pill").forEach(x => x.setAttribute("aria-pressed", String((x.dataset.day ?? "") === day)));
};
$$<HTMLButtonElement>(".ft-daychips .ft-pill").forEach(b => b.addEventListener("click", () => { setDay(b.dataset.day ?? ""); apply(); }));
$$(".ft-fgroup").forEach(g => g.addEventListener("click", e => {
  const c = (e.target as Element).closest<HTMLButtonElement>(".ft-pill"); if (!c) return;
  const set = state[(g as HTMLElement).dataset.filter as "age" | "topic"], on = c.getAttribute("aria-pressed") !== "true";
  c.setAttribute("aria-pressed", String(on)); on ? set.add(c.dataset.v!) : set.delete(c.dataset.v!); apply();
}));
$("#ftMoreBtn")?.addEventListener("click", () => {
  const b = $("#ftMoreBtn")!, open = b.getAttribute("aria-expanded") === "true";
  b.setAttribute("aria-expanded", String(!open)); $("#ftMore")!.hidden = open;
});
$("#ftClear")?.addEventListener("click", () => {
  setDay(""); state.age.clear(); state.topic.clear();
  $$(".ft-fgroup .ft-pill").forEach(c => c.setAttribute("aria-pressed", "false")); apply();
});
$$<HTMLButtonElement>(".ft-seg button").forEach((b, i) => b.addEventListener("click", () => {
  $$(".ft-seg button").forEach(x => x.setAttribute("aria-checked", String(x === b)));
  $(".ft-seg")?.classList.toggle("is-2", i === 1); state.sort = b.dataset.sort!; apply();
}));

// ---------- "עזר לי": per-browser toggle + a Plausible event (no public counter: no server) ----------
const helped = new Set(store.get<string[]>("ft-helped") ?? []);
const SPARK = ["#1a6b72", "#e8a045", "#2f7d55", "#f07060"];
$$<HTMLButtonElement>("[data-helpful]").forEach(b => {
  const id = b.dataset.helpful!;
  b.setAttribute("aria-pressed", String(helped.has(id)));
  b.addEventListener("click", () => {
    const on = !helped.has(id); on ? helped.add(id) : helped.delete(id); store.set("ft-helped", [...helped]);
    b.setAttribute("aria-pressed", String(on));
    if (!on) return;
    track("FamilyTips-Helpful", { guide, tip: id });
    toast("תודה! זה עוזר לנו להבליט את הטיפים הטובים 👍");
    if (RM) return;
    b.classList.remove("is-pop"); void b.offsetWidth; b.classList.add("is-pop");
    for (let i = 0; i < 7; i++) {
      const p = document.createElement("span"), a = (Math.PI * 2 * i) / 7;
      p.className = "ft-spark"; p.style.setProperty("--x", `${Math.cos(a) * 26}px`); p.style.setProperty("--y", `${Math.sin(a) * 22}px`); p.style.background = SPARK[i % 4];
      b.appendChild(p); setTimeout(() => p.remove(), 600);
    }
  });
});

// ---------- from the route: day tag / quote -> the feed, filtered to that day ----------
$$<HTMLButtonElement>("[data-ft-goto]").forEach(b => b.addEventListener("click", () => {
  const day = b.dataset.ftGoto!;
  track("FamilyTips-DayTag", { guide, day });
  if ($(".ft-daychips")) { setDay(day); state.age.clear(); state.topic.clear(); $$(".ft-fgroup .ft-pill").forEach(c => c.setAttribute("aria-pressed", "false")); apply(false); }
  root?.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "start" });
  window.setTimeout(() => cards.filter(c => !c.hidden && (c.dataset.day === day)).forEach(c => { c.classList.remove("is-flash"); void c.offsetWidth; c.classList.add("is-flash"); }), RM ? 0 : 550);
}));
// from a tip: back to its day in the route (open it if closed)
$$<HTMLAnchorElement>("[data-ft-scroll-day]").forEach(a => a.addEventListener("click", e => {
  const card = document.getElementById(`day-${a.dataset.ftScrollDay}`); if (!card) return;
  e.preventDefault();
  const btn = $<HTMLButtonElement>(".day__btn", card);
  if (btn?.getAttribute("aria-expanded") === "false") btn.click();
  card.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "center" });
  if (!RM) card.animate([{ boxShadow: "0 0 0 0 rgba(26,107,114,.45)" }, { boxShadow: "0 0 0 12px rgba(26,107,114,0)" }], { duration: 900, delay: 400 });
}));

// ---------- share-a-tip wizard ----------
const sheet = $("#ftSheet"), form = $<HTMLFormElement>("#ftForm");
if (sheet && form) {
  let step = 1, opener: HTMLElement | null = null, sending = false;
  const draft = { kids: [5], day: "", dayLabel: "", topics: new Set<string>(), emoji: "" };
  const LABEL = { name: $<HTMLInputElement>("#ftName")!, month: $<HTMLSelectElement>("#ftMonth")!, year: $<HTMLSelectElement>("#ftYear")!, loved: $<HTMLInputElement>("#ftLoved")!, tip: $<HTMLTextAreaElement>("#ftTip")!, ok: $<HTMLInputElement>("#ftOk")! };

  const whenText = () => (LABEL.month.value ? `${data.months[+LABEL.month.value - 1]} ${LABEL.year.value}` : "");
  function sync() {
    $<HTMLInputElement>("#ftKidsVal")!.value = draft.kids.join(", ");
    $<HTMLInputElement>("#ftWhenVal")!.value = whenText();
    $<HTMLInputElement>("#ftDayVal")!.value = draft.dayLabel;
    $<HTMLInputElement>("#ftTopicsVal")!.value = [...draft.topics].map(k => data.topics[k]).join(", ");
  }
  function kidsUI(added = false) {
    const box = $("#ftKids")!;
    box.innerHTML = draft.kids.map((a, i) =>
      `<span class="ft-kidc${added && i === draft.kids.length - 1 ? " is-new" : ""}"><button type="button" data-k="${i}" data-d="-1" aria-label="פחות">−</button><output aria-live="polite">🧒 בגיל ${a}</output><button type="button" data-k="${i}" data-d="1" aria-label="יותר">+</button>${draft.kids.length > 1 ? `<button type="button" class="ft-rm" data-rm="${i}" aria-label="הסרת ילד">✕</button>` : ""}</span>`).join("") +
      (draft.kids.length < 6 ? `<button type="button" class="ft-addkid" data-add>＋ ילד</button>` : "");
  }
  $("#ftKids")!.addEventListener("click", e => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button"); if (!b) return;
    if (b.dataset.add !== undefined) { draft.kids.push(8); kidsUI(true); }
    else if (b.dataset.rm) { draft.kids.splice(+b.dataset.rm, 1); kidsUI(); }
    else { const i = +b.dataset.k!; draft.kids[i] = Math.min(17, Math.max(0, draft.kids[i] + +b.dataset.d!)); kidsUI(); $$("output", $("#ftKids")!)[i]?.closest("span")?.querySelector<HTMLButtonElement>(`[data-d="${b.dataset.d}"]`)?.focus(); }
    preview();
  });
  $$<HTMLElement>(".ft-chips[data-single]").forEach(g => g.addEventListener("click", e => {
    const c = (e.target as Element).closest<HTMLButtonElement>(".ft-pill"); if (!c) return;
    $$(".ft-pill", g).forEach(x => x.setAttribute("aria-pressed", String(x === c)));
    draft.day = c.dataset.v ?? ""; draft.dayLabel = c.textContent?.trim() ?? ""; preview();
  }));
  $$<HTMLElement>(".ft-chips[data-multi]").forEach(g => g.addEventListener("click", e => {
    const c = (e.target as Element).closest<HTMLButtonElement>(".ft-pill"); if (!c) return;
    const on = c.getAttribute("aria-pressed") !== "true"; c.setAttribute("aria-pressed", String(on));
    on ? draft.topics.add(c.dataset.v!) : draft.topics.delete(c.dataset.v!); preview();
  }));
  $$<HTMLElement>(".ft-chips[data-emoji]").forEach(g => g.addEventListener("click", e => {
    const c = (e.target as Element).closest<HTMLButtonElement>(".ft-pill"); if (!c) return;
    const on = c.getAttribute("aria-pressed") !== "true";
    $$(".ft-pill", g).forEach(x => x.setAttribute("aria-pressed", String(on && x === c)));
    draft.emoji = on ? c.dataset.v! : "";
    LABEL.loved.value = (draft.emoji ? draft.emoji + " " : "") + LABEL.loved.value.replace(/^\p{Extended_Pictographic}\s*/u, "");
    preview();
  }));
  [LABEL.name, LABEL.loved].forEach(i => i.addEventListener("input", preview));
  [LABEL.month, LABEL.year].forEach(s => s.addEventListener("change", preview));
  LABEL.tip.addEventListener("input", () => {
    const n = LABEL.tip.value.length; $("#ftTipCount")!.textContent = String(n);
    const m = $("#ftMeter")!; m.style.width = `${Math.min(100, n / 2.8)}%`; m.style.background = n < 15 ? "var(--amber)" : n > 250 ? "#c2410c" : "var(--teal)";
    preview();
  });

  let tickT = 0;
  function preview() {
    sync();
    const name = LABEL.name.value.trim() || "המשפחה שלכם";
    const init = name.replace(/^משפחת\s*/, "").trim()[0] || "?";
    const tip = LABEL.tip.value.trim(), loved = LABEL.loved.value.trim();
    const kids = draft.kids.map(a => `<span class="ft-kid">🧒 ${a}</span>`).join("");
    $("#ftPreview")!.innerHTML =
      `<article class="ft-card"><div class="ft-card__head"><span class="ft-av ft-av--lg" style="--h:34">${esc(init)}</span><div class="ft-who"><b>${esc(name)}</b><span class="ft-meta">${esc(whenText() || "מתי טסתם?")} · <span class="ft-kids">${kids}</span></span></div></div>` +
      `<p class="ft-card__tip">${tip ? esc(tip) : '<span style="color:var(--ft-ink-2)">הטיפ שלכם יופיע כאן…</span>'}</p>` +
      `<div class="ft-card__info">${loved ? `<span><b>אהבו:</b> ${esc(loved)}</span>` : ""}${[...draft.topics].slice(0, 2).map(k => `<span>${data.topics[k]}</span>`).join("")}</div>` +
      `<div class="ft-card__foot"><span class="ft-helpful" aria-hidden="true"><span class="ft-ico">👍</span> עזר לי</span><span class="ft-dayln">📍 ${draft.day ? esc(draft.dayLabel) : "כללי"}</span></div></article>`;
    if (!RM) { const c = $("#ftPreview .ft-card")!; c.classList.add("is-tick"); clearTimeout(tickT); tickT = window.setTimeout(() => $("#ftPreview .ft-card")?.classList.remove("is-tick"), 280); }
  }

  function go(n: number, dir: "fwd" | "back" = "fwd") {
    const prev = step; step = n;
    $$<HTMLElement>(".ft-step", sheet).forEach(s => { s.hidden = +s.dataset.step! !== n; s.classList.remove("is-fwd", "is-back"); });
    const cur = $<HTMLElement>(`.ft-step[data-step="${n}"]`, sheet)!;
    if (!RM && prev !== n) { void cur.offsetWidth; cur.classList.add(dir === "back" ? "is-back" : "is-fwd"); }
    $$<HTMLElement>("#ftSteps li[data-s]").forEach(li => { const s = +li.dataset.s!; li.classList.toggle("is-on", s === n); li.classList.toggle("is-done", s < n); });
    $("#ftStepsFill")!.style.width = `${(Math.min(n, 3) - 1) * 50}%`;
    $("#ftSteps")!.hidden = n === 4; $("#ftBack")!.hidden = n === 1 || n === 4; $("#ftFoot")!.hidden = n === 4; $("#ftPreviewWrap")!.hidden = n === 4;
    $("#ftNext")!.textContent = n === 3 ? "שליחה ✓" : "המשך ←"; $("#ftErr")!.hidden = true;
    (cur.querySelector<HTMLElement>("input:not([type=checkbox]), textarea, select") ?? cur.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
  }
  function err(msg: string, html = false) {
    if (step !== 3) { toast(msg); return false; }
    const e = $("#ftErr")!; e.hidden = true; void e.offsetWidth; html ? (e.innerHTML = msg) : (e.textContent = msg); e.hidden = false; return false;
  }
  function valid() {
    if (step === 1 && !LABEL.name.value.trim()) { LABEL.name.focus(); return err("איך לחתום אתכם? אפשר רק שם פרטי"); }
    if (step === 1 && !LABEL.month.value) { LABEL.month.focus(); return err("בחרו באיזה חודש טסתם"); }
    if (step === 3 && LABEL.tip.value.trim().length < 15) { LABEL.tip.focus(); return err("עוד קצת: טיפ של משפט אחד לפחות (15 תווים)"); }
    if (step === 3 && !LABEL.ok.checked) return err("כדי לפרסם צריך לסמן את האישור");
    return true;
  }
  async function send() {
    if (sending) return; sending = true; sync();
    const next = $<HTMLButtonElement>("#ftNext")!; next.disabled = true; next.textContent = "שולח…";
    try {
      const r = await fetch(form!.action, { method: "POST", body: new FormData(form!), headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("form");
      track("FamilyTips-Submit", { guide });
      go(4); confetti();
    } catch {
      err(`לא הצלחנו לשלוח כרגע. אפשר לנסות שוב, או לשלוח את הטיפ <a href="${data.wa}?text=${encodeURIComponent("טיפ ממשפחה: " + LABEL.tip.value.trim())}" target="_blank" rel="noopener">בוואטסאפ</a>.`, true);
    } finally { sending = false; next.disabled = false; if (step === 3) next.textContent = "שליחה ✓"; }
  }
  $("#ftNext")!.addEventListener("click", () => { if (!valid()) return; step < 3 ? go(step + 1) : send(); });
  $("#ftBack")!.addEventListener("click", () => go(step - 1, "back"));

  function open(btn: HTMLElement) {
    opener = btn; if (step === 4) reset();
    sheet!.hidden = false; sheet!.classList.remove("is-closing"); document.documentElement.style.overflow = "hidden";
    kidsUI(); preview(); go(step);
    track("FamilyTips-Compose-Open", { guide, from: btn.dataset.ftCompose ?? "" });
  }
  function reset() {
    form!.reset(); step = 1; draft.kids = [5]; draft.day = ""; draft.dayLabel = ""; draft.topics.clear(); draft.emoji = "";
    $$(".ft-chips .ft-pill", sheet!).forEach(x => x.setAttribute("aria-pressed", "false")); $("#ftTipCount")!.textContent = "0"; $("#ftMeter")!.style.width = "0";
  }
  function close() {
    const done = () => { sheet!.hidden = true; sheet!.classList.remove("is-closing"); document.documentElement.style.overflow = ""; if (step === 4) reset(); opener?.focus(); };
    if (RM) return done(); sheet!.classList.add("is-closing"); window.setTimeout(done, 190);
  }
  $$<HTMLElement>("[data-ft-compose]").forEach(b => b.addEventListener("click", () => open(b)));
  sheet.addEventListener("click", e => { if ((e.target as Element).closest("[data-ft-close]")) close(); });
  document.addEventListener("keydown", e => {
    if (sheet.hidden) return;
    if (e.key === "Escape") return close();
    if (e.key !== "Tab") return;
    const f = $$<HTMLElement>("button, input:not([type=hidden]):not(.ft-hp), textarea, select", $("#ftPanel")!).filter(x => x.offsetParent !== null && !(x as HTMLButtonElement).disabled);
    const first = f[0], last = f.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  });

  function confetti() {
    if (RM) return;
    const cv = $<HTMLCanvasElement>("#ftConfetti")!, r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    cv.width = r.width * dpr; cv.height = r.height * dpr; const g = cv.getContext("2d"); if (!g) return; g.scale(dpr, dpr);
    const cols = ["#1a6b72", "#e8a045", "#2f7d55", "#f07060", "#00966e"];
    const ps = Array.from({ length: 90 }, () => ({ x: r.width / 2, y: r.height * 0.35, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 8 - 3, s: 4 + Math.random() * 5, c: cols[(Math.random() * 5) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3 }));
    const t0 = performance.now();
    const frame = (t: number) => {
      const k = (t - t0) / 1300; g.clearRect(0, 0, r.width, r.height); if (k >= 1) return;
      for (const p of ps) { p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.globalAlpha = 1 - k; g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
apply(false);
