// Boningens fönster (dubbelklick på en egen boning): namn och storlek överst, och tre flikar.
//   Översikt:   mat som en liggande stapel (hela stapeln = det som produceras, röd del = det
//               invånarna äter, resten = överskottet) och tillväxten, produktion per runda, vad
//               som byggs och boningens resurser som ikoner (förädlade rutor)
//   Produktion: pågående bygge med förlopp, och valen med kostnad och hur lång tid de tar
//   Resurser:   vad boningen har
//   Handel:     resurser till och från andra egna boningar (regelversion 94)
// Fönstret ritas om från grunden varje gång (render); gameview.js håller reda på läget.
import { buildCost, SWITCH_RULES, cityAfterSwitch, TRADE_START_RULES, FREE_BONUS_RULES, localResources, TRADE_RULES, cityTrades, tradableResources, tradeProblem, endTradeProblem, UNIT_CAP_RULES, maxUnits, cityUnits, unitRoomProblem, buildingUnits, buildWaitsForRoom, buildIcon, onlyRests, unitHp, maxHp, cityResearch, PROJECTS, cityHarbor, BRIDGE_KINDS, BUILDABLE, BUILDINGS, BUILDING_LIST, PROJECT_LIST, isProject, buildInfo, cityClaims, EQUIPMENT, UNIT_TYPES, buildProblem, cityYields, cityFood, citySize, buildTurnsLeft, cityTiles, unitUpkeep, foundedUpkeep, FOUNDED_FOOD, UNIT_FOOD, FOOD_PER_SIZE, isCapital,
  growthNeeded, growthOutlook, shrinkRounds, storeMax, buildExists, cityResourceBalance, bonusResources, buildResourceProblem, buildWaitsFor, resourceEffects, withoutBuildClaim, REPAIRS, wallWaits, wallWaitText, REPAIR_STEP_RULES, repairLeft, repairOf, wallOf, wallHp, wallMax, wallStrength, WALL_RULES, BUREAUCRACY, BUREAUCRACY_FLOOR, bureaucracyPer, bureaucracyFoodFloor, HARBOR_LINK_RULES, STORE_MAX, STORE_BIG, CITY_FOOD_RULES, foodSources, productionSources } from "../shared/game.js";
import { resourceInfo } from "../shared/resources.js";
import { buildingShort, UNIT_SHORT } from "./unitinfo.js";
import { gridOf } from "../shared/grid.js";
import { RESOURCE_ICONS, RESOURCES_ICON } from "./resourceicons.js";
import { watch as watchIcon } from "./watch.js";
const watch = n => watchIcon(n, "ingen produktion");

// Symboler för mat (ax) och produktion (hammare), ritade som SVG så att de ser likadana ut överallt
const ICONS = {
  // tre personer, en främst (Gustafs val efter provbilder 2026-12-23); masken gör en springa runt den främste
  units: `<svg viewBox="0 0 24 24" aria-hidden="true"><mask id="unitsGap"><path d="M-2-2h28v28H-2z" fill="#fff"/><circle cx="12" cy="5.3" r="4.6"/><path d="M5.500 23C5.500 14.500 8 9.800 12 9.800s6.500 4.700 6.500 13.200z"/></mask>
    <g transform="translate(2.9 2.85) scale(.82)" fill="currentColor"><g mask="url(#unitsGap)" opacity=".6"><circle cx="5" cy="8" r="2.85"/><path d="M0.6 21.5c0-5.8 1.4-9.3 4.4-9.3s4.4 3.5 4.4 9.3z"/><circle cx="19" cy="8" r="2.85"/><path d="M14.6 21.5c0-5.8 1.4-9.3 4.4-9.3s4.4 3.5 4.4 9.3z"/></g>
    <circle cx="12" cy="5.3" r="3.5"/><path d="M6.700 21.500c0-6.700 2-10.600 5.300-10.600s5.300 3.900 5.300 10.600z"/></g></svg>`,
  resources: RESOURCES_ICON,
  // Översikt: en stad i siluett, två hus med ett torn emellan (Gustafs val bland fyra 2026-12-23); fönster och port är hål
  overview: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M1 21V13.500L4 10.500L7 13.500V21zM3.200 15.300V17.300H4.800V15.300z
    M7.700 21V7.500H7V4.500H8.500V5.700H9.700V4.500H11.300V5.700H12.500V4.500H14V7.500H13.300V21H11.500V17.500a1 1 0 0 0-2 0V21zM9.900 10.300V11.500a.6.6 0 0 0 1.200 0V10.300a.6.6 0 0 0-1.200 0z
    M14 21V12L18.500 8L23 12V21zM17.400 14V16.600H19.600V14z"/></svg>`,
  // två pilar åt var sitt håll (Claudes val)
  trade: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.200h16M14.200 3.400L19 8.200l-4.800 4.800M21 15.800H5M9.800 11L5 15.800l4.800 4.800" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  food: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
    <g fill="currentColor"><ellipse cx="12" cy="4.6" rx="2.1" ry="3.1"/>
    <ellipse cx="8.7" cy="9.4" rx="1.9" ry="3" transform="rotate(-38 8.7 9.4)"/><ellipse cx="15.3" cy="9.4" rx="1.9" ry="3" transform="rotate(38 15.3 9.4)"/>
    <ellipse cx="8.7" cy="14.6" rx="1.9" ry="3" transform="rotate(-38 8.7 14.6)"/><ellipse cx="15.3" cy="14.6" rx="1.9" ry="3" transform="rotate(38 15.3 14.6)"/></g></svg>`,
  production: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z" fill="currentColor"/></svg>`,
  // samma flaska som på forskningsknappen (index.html)
  research: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6.2L4.8 18.4A1.8 1.8 0 0 0 6.4 21h11.2a1.8 1.8 0 0 0 1.6-2.6L14 9.2V3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M7.2 15h9.6l2 3.6a.9.9 0 0 1-.8 1.4H6a.9.9 0 0 1-.8-1.4z" fill="currentColor" opacity=".55"/></svg>`,
};
// fliken Handel: boningen den gäller, handelsvägen som är öppnad (tradeKey) och den nya man håller på att välja ({ to, resource, n })
let tradeUi = {};
const tradeKey = t => `${t.from}>${t.to}:${t.resource}`;
const num = n => String(n).replace(".", ",");
function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const icon = kind => { const s = el("span", `ico ${kind}`); s.innerHTML = ICONS[kind]; return s; };
// "12 [ax]" – ett tal med sin symbol
const amount = (kind, n) => { const s = el("span", "amount"); s.append(icon(kind), el("b", "", num(n))); return s; };
const whenText = n => (n == null ? "ingen produktion" : n === 1 ? "klar när din nästa tur börjar" : `klar om ${n} rundor`);

/**
 * @param {HTMLElement} root  fönstrets element
 * @param {object} o  { city, map, units, speed, techs, color, myTurn, tab, renameForm, onTab, onClose, onBuild, onRename,
 *                     onInfo(anchor, text) (liten förklaringsruta, t.ex. vad en resurs ger), onRevoke(claim) }
 *   units: spelarens enheter (för resurser som de tagit i anspråk)
 */
export function renderCityWindow(root, o) {
  const { city, map, speed, myTurn } = o;
  const trading = (o.rulesVersion ?? 1) >= TRADE_RULES;   // handel (regelversion 94)
  const tab = o.tab === "trade" && !trading ? "overview" : o.tab;
  const box = el("div", "cw-box");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", city.name);

  // Huvud: namn (eller namnfältet) med en penna för att byta namn, storlek och stäng
  const head = el("div", "cw-head");
  if (o.renameForm) head.append(o.renameForm);
  else {
    const title = el("div", "cw-title");
    title.append(el("h2", "", city.name));
    if (myTurn) {
      const pen = el("button", "cw-pen");
      pen.type = "button";
      pen.setAttribute("aria-label", "Byt namn");
      pen.title = "Byt namn";
      pen.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20z"
        fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M13.8 7l3.2 3.2" stroke="currentColor" stroke-width="1.9"/></svg>`;
      pen.addEventListener("click", o.onRename);
      title.append(pen);
    }
    head.append(title);
  }
  const size = el("span", "cw-size", String(citySize(city)));
  size.title = "Storlek";
  if (o.color) size.style.background = o.color;
  const close = el("button", "cw-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Stäng");
  close.addEventListener("click", o.onClose);
  // minimera (minustecken): bara översta raden syns, så att kartan syns (Gustafs önskemål 2026-12-23)
  const min = el("button", "cw-close cw-min");
  min.type = "button";
  min.title = "Minimera";
  min.setAttribute("aria-label", "Minimera");
  min.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>`;
  min.addEventListener("click", () => o.onMinimize?.());
  head.append(size, ...(o.onMinimize && !o.renameForm ? [min] : []), close);

  // Säte (Gustafs beslut 2026-12-06), under namnet (Gustafs önskemål 2026-12-21): visas, och med fler än en boning kan sätet flyttas hit (tar en tur)
  const own = (o.cities ?? []).filter(c => c.owner === city.owner);
  const capRow = el("div", "cw-capline");
  if (isCapital(own, city)) capRow.append(el("span", "cw-capital", "★ Ditt säte"));
  else if (city.capitalPending) {
    const undo = el("button", "cw-link", "Ångra");
    undo.type = "button";
    undo.disabled = !myTurn;
    undo.addEventListener("click", () => o.onCapital?.(null));
    const right = el("span", "", "Flyttas hit när din nästa tur börjar · ");
    right.append(undo);
    capRow.append(right);
  } else if (own.length > 1 && !myTurn) {
    // inte ens tur: knappen gick inte att trycka på men såg likadan ut (Gustafs önskemål 2026-12-15)
    capRow.append(el("span", "cw-muted", "Kan bli säte på din tur"));
  } else if (own.length > 1) {
    const move = el("button", "cw-link", "Gör till säte");
    move.type = "button";
    move.disabled = !myTurn;
    move.title = "Sätet flyttas hit när din nästa tur börjar";
    move.addEventListener("click", () => o.onCapital?.(city.id));
    capRow.append(move);
  }
  // Flikar
  const tabs = el("div", "cw-tabs");
  tabs.setAttribute("role", "tablist");
  for (const [id, label] of [["overview", "Översikt"], ["food", "Mat"], ["units", "Enheter"], ["production", "Produktion"], ["research", "Forskning"], ["resources", "Resurser"], ...(trading ? [["trade", "Handel"]] : [])]) {
    // symbolen i stället för namnet (Gustafs önskemål 2026-12-23)
    const b = el("button", id === tab ? "on" : "");
    b.dataset.tab = id;
    b.append(icon(id));
    b.title = label;
    b.setAttribute("aria-label", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(id === tab));
    b.addEventListener("click", () => o.onTab(id));
    tabs.append(b);
  }

  const body = el("div", "cw-body");
  // alla boningar behövs: en förädling inom en annan bonings gräns går dit, inte till arbetarens hemboning (Gustafs
  // önskemål 2026-12-06: rättat, förut räknades den i båda fönstren)
  // world som i vyn, för reglerna i game.js
  const world = { map, units: o.units ?? [], cities: o.cities, rulesVersion: o.rulesVersion, links: o.links }, techs = o.techs ?? [];
  const res = bonusResources(world, city, techs);   // vilt och vete ger mat; det som ger produktion ska ha en ledig (regelversion 96)
  const loose = o.loose?.length ?? 0;   // boningar utan förbindelse med sätet: byråkratin (regelversion 56)
  const y = cityYields(map, city, speed, res, o.blocked, o.rulesVersion ?? 1, loose);
  // rutor där en fiende i krig står ger inget (Gustafs önskemål 2026-12-06)
  const occupied = o.blocked ? cityTiles(map, city).filter(i => o.blocked.has(i)).length : 0;
  if (occupied) body.append(el("div", "cw-warn", `${occupied === 1 ? "En ruta" : `${occupied} rutor`} med fiender i krig ger ingen mat eller produktion.`));
  // boningens resurser: 1 per förädlad ruta (inom eller utanför gränsen), och hur många som är i anspråk
  const have = Object.entries(cityResourceBalance({ map, units: o.units ?? [], cities: o.cities }, city, o.techs ?? []));
  // Resurserna som ikoner med namnet under och antalet i ett litet märke i hörnet (Gustafs beslut 2026-12-03)
  const resourceGrid = () => {
    if (!have.length) return el("div", "cw-muted", "Inga resurser än");
    const grid = el("div", "cw-res");
    for (const [r, b] of have) {
      // klick på resursen: ett litet fönster med vad den ger (Gustafs beslut 2026-12-05)
      const item = el("button", "cw-res-item");
      item.type = "button";
      item.title = `Vad ${(resourceInfo(r)?.name ?? r).toLowerCase()} ger`;
      item.addEventListener("click", e => { e.stopPropagation(); o.onInfo?.(item, `${resourceInfo(r)?.name ?? r}: ${resourceEffects(r, o).join(". ")}.`); });
      const pic = el("span", "cw-res-icon");
      pic.innerHTML = RESOURCE_ICONS[r] ?? "";
      // lediga/alla (Gustafs önskemål 2026-12-23, förut i anspråk/alla); hela texten röd när inget är ledigt, annars grön (2026-12-19)
      const count = el("b", `cw-res-count ${b.used >= b.total ? "cw-res-full" : "cw-res-free"}`, `${Math.max(0, b.total - b.used)}/${b.total}`);
      count.title = `${Math.max(0, b.total - b.used)} av ${b.total} lediga`;
      pic.append(count);
      item.append(pic, el("span", "", resourceInfo(r)?.name ?? r));
      grid.append(item);
    }
    return grid;
  };
  const resourceHead = () => { const h = el("div", "cw-sub cw-reshead"); h.append(icon("resources"), el("span", "", "Resurser")); return h; };
  const homeUnits = cityUnits(o.units, city);   // boningens enheter
  // regelversion 93: antal/högsta antal (Gustafs önskemål 2026-12-23), rött om boningen har fler än den kan hålla
  const unitCap = (o.rulesVersion ?? 1) >= UNIT_CAP_RULES ? maxUnits(city) : null;
  const unitCount = () => {
    const n = el("span", unitCap != null && homeUnits.length > unitCap ? "cw-lack" : "", unitCap != null ? `${homeUnits.length}/${unitCap}` : String(homeUnits.length));
    if (unitCap != null) n.title = `${homeUnits.length} av högst ${unitCap} enheter`;
    return n;
  };
  const stock = city.production ?? 0;
  const science = cityResearch(city, speed, loose, o.rulesVersion ?? 1);   // boningens del av forskningen
  // handelsvägarna till och från boningen (Gustafs önskemål 2026-12-23)
  const trades = trading ? cityTrades(world, city, techs) : [];
  // "varav" i Mat och Produktion: en rad per del. parts: [[text, klass?]]. En resurs från en annan boning har avsändaren inom parentes
  const resourceFrom = x => `${(resourceInfo(x.resource)?.name ?? x.resource).toLowerCase()}${x.from != null ? ` (${(o.cities ?? []).find(c => c.id === x.from)?.name ?? "handel"})` : ""}`;
  const fromRows = parts => {
    const row = el("div", "cw-row cw-muted cw-from"), list = el("div");
    for (const [text, cls = ""] of parts) list.append(el("div", cls, text));
    row.append(el("span", "", "varav"), list);
    return row;
  };
  const tradeCount = () => {
    const n = el("span", trades.some(t => !t.taken) ? "cw-lack" : "", String(trades.length));
    n.title = trades.length === 1 ? "1 handelsväg" : `${trades.length} handelsvägar`;
    return n;
  };
  const cityName = id => o.cities.find(c => c.id === id)?.name ?? "";
  const resPic = r => { const s = el("span", "cw-claim-icon"); s.innerHTML = RESOURCE_ICONS[r] ?? ""; return s; };
  const resLabel = r => resourceInfo(r)?.name ?? r;
  if (tab === "trade") {
    const top = el("div", "cw-facts"), line = el("div", "cw-row"), title = el("span", "amount");
    title.append(icon("trade"), el("span", "", "Handelsvägar"));
    line.append(title, tradeCount());
    top.append(line);
    body.append(top);
    // en rad per handelsväg med status; tryck: ändra antalet. Ny handelsväg: vart, vilken resurs, hur många (Gustafs val bland fyra 2026-12-23)
    if (tradeUi.city !== city.id) tradeUi = { city: city.id };
    // rutan ritas om: behåll rullningen, och visa formuläret för en ny handelsväg när det öppnas
    const redraw = more => {
      const at = box.scrollTop, opened = more.draft && !tradeUi.draft;
      tradeUi = { city: city.id, ...more };
      o.onTab("trade");
      const now = root.querySelector(".cw-box");
      if (now) now.scrollTop = at;
      if (opened) root.querySelector(".cw-newtrade")?.scrollIntoView({ block: "nearest" });
    };
    const cityOf = id => own.find(c => c.id === id), linked = c => !tradeProblem(world, city, c);
    const button = (cls, text, off, run, label = "") => {
      const b = el("button", cls, text);
      b.type = "button";
      b.disabled = off;
      if (label) b.setAttribute("aria-label", b.title = label);
      b.addEventListener("click", run);
      return b;
    };
    const send = (...a) => { for (const b of body.querySelectorAll(".cw-step, .cw-tradego")) b.disabled = true; o.onTrade?.(...a); };
    const routes = new Map();
    for (const t of trades) { const k = tradeKey(t); if (!routes.has(k)) routes.set(k, []); routes.get(k).push(t); }
    const section = (heading, out) => {
      const mine = [...routes].filter(([, list]) => (list[0].from === city.id) === out);
      if (!mine.length) return;
      const box = el("div", "cw-choices");
      for (const [k, list] of mine) {
        const { from, to, resource: r } = list[0], other = cityName(out ? to : from), name = resLabel(r).toLowerCase(), open = tradeUi.open === k;
        const stuck = list.find(t => !t.taken), fresh = list.filter(t => t.taken && t.pending).length;
        const state = stuck ? `står still: ${stuck.cut ? "ingen förbindelse" : "resursen saknas"}` : fresh === list.length ? "på väg, framme nästa runda" : fresh ? `i gång, ${fresh} på väg` : "i gång";
        const wrap = el("div", `cw-route${stuck ? " stuck" : ""}${open ? " open" : ""}`), row = button("cw-routerow", "", false, () => redraw(open ? {} : { open: k }));
        row.setAttribute("aria-expanded", String(open));
        const label = el("span", "cw-name"), count = el("span", "cw-claim");
        label.append(el("span", "", `${out ? "Till" : "Från"} ${other}`), el("small", stuck ? "cw-lack" : "", state));
        count.append(resPic(r), el("b", "", String(list.length)));
        count.title = `${list.length} ${name}`;
        row.append(el("span", `cw-dir ${out ? "out" : "in"}`, out ? "→" : "←"), label, count, el("span", "cw-more", "›"));
        wrap.append(row);
        if (open) {
          const sender = cityOf(from), left = tradableResources(world, sender, techs)[r] ?? 0, off = !!tradeProblem(world, sender, cityOf(to));
          const why = list.some(t => !t.active) ? null : endTradeProblem(world, list[0], techs);
          const edit = el("div", "cw-row"), side = el("span", "cw-claim-right"), text = el("span", "cw-name");
          text.append(el("span", "", resLabel(r)), el("small", "", left ? `${left} ${left === 1 ? "ledig" : "lediga"} i ${sender.name}` : `Ingen ledig i ${sender.name}`));
          side.append(button("cw-step", "−", !myTurn || !!why, () => send(from, to, r, true), list.length === 1 ? "Avsluta handelsvägen" : `Skicka 1 ${name} mindre`), el("b", "cw-sent", String(list.length)),
            button("cw-step", "+", !myTurn || !left || off, () => send(from, to, r, false), `Skicka 1 ${name} till`));
          edit.append(text, side);
          wrap.append(edit, el("div", "cw-hint", why ? `${cityName(to)} använder all ${name} som skickas dit. Den går att ta tillbaka när den blir ledig där.` : "Minska till 0 för att avsluta handelsvägen."));
        }
        box.append(wrap);
      }
      body.append(el("div", "cw-sub", heading), box);
    };
    section("Skickar", true);
    section("Tar emot", false);
    const others = own.filter(c => c.id !== city.id), near = others.filter(linked), can = tradableResources(world, city, techs), kinds = Object.keys(can);
    const cannot = !others.length ? "Du behöver minst en boning till för att kunna handla." : !near.length ? "Ingen annan boning har förbindelse hit. Det som behövs är väg, flod eller hamnar."
      : !kinds.length ? "Boningen har ingen ledig resurs att skicka. Bara det den själv utvinner går att skicka." : null;
    if (tradeUi.draft && !cannot && myTurn) {
      const d = tradeUi.draft, to = near.find(c => c.id === d.to) ?? (near.length === 1 ? near[0] : null), r = can[d.resource] ? d.resource : kinds.length === 1 ? kinds[0] : null, n = r ? Math.min(d.n ?? 1, can[r]) : 1;
      const again = more => redraw({ draft: { to: to?.id, resource: r, n, ...more } });
      const form = el("div", "cw-newtrade"), title = (k, text) => { const h = el("div", "cw-stephead"); h.append(el("em", "", String(k)), text); return h; };
      const picks = (items, on, make) => { const box = el("div", "cw-tradeto"); for (const x of items) { const b = make(x); b.classList.toggle("on", x === on); b.setAttribute("aria-pressed", String(x === on)); box.append(b); } return box; };
      form.append(title(1, "Vart?"), picks([...near, ...others.filter(c => !near.includes(c))], to, c => {
        const b = button("", "", !near.includes(c), () => again({ to: c.id }));
        b.append(el("span", "", c.name), ...(near.includes(c) ? [] : [el("small", "", "Ingen förbindelse")]));
        return b;
      }), title(2, "Vilken resurs?"), picks(kinds, r, k => {
        const b = button("cw-pickres", "", false, () => again({ resource: k, n: 1 })), label = el("span", "cw-name");
        label.append(el("span", "", resLabel(k)), el("small", "", `${can[k]} ${can[k] === 1 ? "ledig" : "lediga"}`));
        b.append(resPic(k), label);
        return b;
      }));
      const amountRow = el("div", "cw-row"), side = el("span", "cw-claim-right");
      side.append(button("cw-step", "−", !r || n <= 1, () => again({ n: n - 1 }), "En mindre"), el("b", "cw-sent", String(n)), button("cw-step", "+", !r || n >= can[r], () => again({ n: n + 1 }), "En till"));
      amountRow.append(title(3, "Hur många?"), side);
      const go = button("cw-tradego", to && r ? `Skicka ${n} ${resLabel(r).toLowerCase()} till ${to.name}` : "Välj vart och vad", !to || !r, () => { tradeUi = { city: city.id }; send(city.id, to.id, r, false, n); });
      form.append(amountRow, go, el("div", "cw-hint", `${(o.rulesVersion ?? 1) >= TRADE_START_RULES ? "Det tar en runda att sätta igång. " : ""}Det som skickas är i anspråk här.${(o.rulesVersion ?? 1) >= FREE_BONUS_RULES ? " Är ingen ledig kvar ger resursen ingen produktionsbonus här." : ""}`),
        button("cw-stop", "Avbryt", false, () => redraw({})));
      body.append(el("div", "cw-sub", "Ny handelsväg"), form);
    } else {
      body.append(button("cw-tradego", "+ Ny handelsväg", !myTurn || !!cannot, () => redraw({ draft: {} })));
      if (cannot) body.append(el("div", "cw-hint", cannot));
    }
    if (!myTurn) body.append(el("div", "cw-hint", "Du kan ändra handeln när det är din tur."));
  } else if (tab === "resources") {
    body.append(resourceHead(), resourceGrid());
    // skickat till andra boningar (regelversion 94): räknas som i anspråk, ändras i fliken Handel
    const away = new Map();
    for (const t of trades) if (t.taken && t.from === city.id) { const k = `${t.to} ${t.resource}`; away.set(k, { ...t, n: (away.get(k)?.n ?? 0) + 1 }); }
    if (away.size) {
      const list = el("div", "cw-facts");
      for (const t of away.values()) {
        const row = el("div", "cw-row"), left = el("span", "cw-claim"), go = el("button", "cw-revoke", "Ändra");
        left.append(resPic(t.resource), `${t.n} till ${cityName(t.to)}`);
        go.type = "button";
        go.addEventListener("click", () => { tradeUi = { city: city.id, open: tradeKey(t) }; o.onTab("trade"); });
        row.append(left, go);
        list.append(row);
      }
      body.append(el("div", "cw-sub", "Skickas"), list);
    }
    // det som tagit resurserna i anspråk, med Återkalla (Gustafs beslut 2026-12-05)
    const claims = cityClaims({ map, units: o.units ?? [] }, city);
    if (claims.length) {
      body.append(el("div", "cw-sub", "I anspråk"));
      const list = el("div", "cw-facts");
      for (const c of claims) {
        const row = el("div", "cw-row");
        const name = c.kind === "gear" ? `${UNIT_TYPES[c.unitType]?.name ?? "Enhet"} – ${EQUIPMENT[c.item]?.name.toLowerCase()}`
          : c.kind === "unit" ? UNIT_TYPES[c.unitType]?.name ?? "Enhet"
          : c.kind === "building" ? BUILDINGS[c.building]?.name ?? c.building : c.kind === "bridge" ? BRIDGE_KINDS[c.resource === "stone" ? "stone" : "wood"].name : c.resource === "stone" ? "Stenfästning" : "Träfästning";
        const left = el("span", "cw-claim");
        const icon = el("span", "cw-claim-icon");
        icon.innerHTML = RESOURCE_ICONS[c.resource] ?? "";
        left.append(icon, name);
        const gone = c.kind === "gear" || c.kind === "unit" ? "försvinner" : "rivs";
        const right = c.revoked ? el("span", "cw-muted", `återkallad – ${gone} om ${c.lost} ${c.lost === 1 ? "runda" : "rundor"}`)
          : c.lost != null ? el("span", "cw-warn", `saknar resurs – ${gone} om ${c.lost} ${c.lost === 1 ? "runda" : "rundor"}`)
          : c.kind !== "building" ? null
          : (() => {
            const b = el("button", "cw-revoke", "Återkalla");
            b.type = "button";
            b.disabled = !myTurn;
            b.title = `Resursen blir ledig om 3 rundor; då ${gone} ${c.kind === "gear" ? "utrustningen" : c.kind === "unit" ? "enheten" : c.kind === "bridge" ? "bron" : "byggnaden"}.`;
            b.addEventListener("click", () => { b.disabled = true; o.onRevoke?.({ kind: c.kind, unitId: c.unitId, item: c.item, building: c.building, tile: c.tile }); });
            return b;
          })();
        // enheter, fästningar och broar: Se visar dem på kartan, där de kan återkallas (Gustafs önskemål 2026-12-21); bara byggnader här
        const see = c.kind === "building" ? null : el("button", "cw-revoke", "Se");
        if (see) { see.type = "button"; see.title = "Visa på kartan"; see.addEventListener("click", () => o.onShow?.({ kind: c.kind, unitId: c.unitId, tile: c.tile })); }
        const side = el("span", "cw-claim-right");
        if (right) side.append(right);
        if (see) side.append(see);
        row.append(left, side);
        list.append(row);
      }
      body.append(list);
      body.append(el("div", "cw-hint", "Återkallar du ett anspråk blir resursen ledig om 3 rundor; då försvinner utrustningen eller enheten, eller rivs byggnaden. Enheter, fästningar och broar återkallas där de är: tryck på Se."));
    }
  } else if (tab === "units") {
    // boningens alla enheter (hemboningen), även ute på kartan; tryck visar enheten på kartan (Gustafs önskemål 2026-12-23)
    const grid = gridOf(map), mine = homeUnits;
    const head = el("div", "cw-facts"), row = el("div", "cw-row"), title = el("span", "amount");
    title.append(icon("units"), el("span", "", "Enheter"));
    row.append(title, unitCount());
    head.append(row);
    body.append(head);
    const list = el("div", "cw-choices");
    for (const u of mine) {
      const b = el("button", "cw-choice cw-unit"), pic = el("span", "cw-claim-icon"), name = el("span", "cw-name"), hp = maxHp(u);
      b.type = "button";
      b.title = "Visa på kartan";
      pic.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${buildIcon(u.type, o.eras?.[u.owner])}</svg>`;
      name.append(el("span", "", UNIT_TYPES[u.type]?.name ?? u.type), el("small", "", [unitDoing(u), unitWhere(grid, city, u)].filter(Boolean).join(" · ")));
      b.append(pic, name, el("span", "cw-muted", hp ? `Hälsa ${unitHp(u)} av ${hp}` : ""));
      b.addEventListener("click", () => o.onUnit?.(u.id));
      list.append(b);
    }
    // en tom rad för varje enhet boningen har plats för (Gustafs önskemål 2026-12-23)
    for (let k = mine.length; k < (unitCap ?? 0); k++) list.append(el("div", "cw-empty", "Ledig plats"));
    body.append(list.childElementCount ? list : el("div", "cw-hint", "Inga enheter har boningen som hemboning."));
    if (mine.length) body.append(el("div", "cw-hint", "Tryck på en enhet för att visa den på kartan."));
    if (unitCap != null) body.append(el("div", "cw-hint", `${mine.length > unitCap ? "Boningen har fler enheter än den kan hålla. De får vara kvar, men den kan inte få nya, och krymper boningen försvinner en slumpad enhet. " : ""}Plats för en enhet till vid storlek ${2 * (unitCap - buildingUnits(city)) - 3}.`));
  } else if (tab === "research") {
    // bara vad boningen bidrar med: teknologierna hör till civilisationen, inte till en boning (Gustafs beslut 2026-12-23)
    const facts = el("div", "cw-facts"), title = el("span", "amount");
    const line = (cls, name, value, valueCls = "") => { const r = el("div", `cw-row${cls}`); r.append(typeof name === "string" ? el("span", "", name) : name, el("span", valueCls, value)); facts.append(r); };
    title.append(icon("research"), el("span", "", "Forskning"));
    line("", title, `${num(science.total)} per runda`);
    line(" cw-muted", `invånare (storlek ${citySize(city)})`, `+${num(science.size)}`);
    if (science.project) line(" cw-muted", PROJECTS[city.build].name, `+${num(science.project)}`);
    for (const b of (city.buildings ?? []).filter(b => BUILDINGS[b]?.research)) line(" cw-muted", BUILDINGS[b].name.toLowerCase(), `+${num(BUILDINGS[b].research)}`);
    if (science.bureaucracy) line(" cw-muted", "byråkrati", `−${num(science.bureaucracy)}`, "cw-lack");
    body.append(facts);
    body.append(el("div", "cw-hint", "Varje invånare ger 1 forskning per runda."));
  } else if (tab === "production") {
    // hur mycket boningen producerar (Gustafs önskemål 2026-12-21)
    const per = el("div", "cw-facts"), perRow = el("div", "cw-row"), perTitle = el("span", "amount");
    perTitle.append(icon("production"), el("span", "", "Produktion"));
    perRow.append(perTitle, el("span", "", `${num(y.production)} per runda`));
    per.append(perRow);
    // varav: storlek, byggnader och resurser, en rad var (Gustafs önskemål 2026-12-24), och det byråkratin drar
    const prodFrom = productionSources(city, res, trades, o.rulesVersion ?? 1).map(x => [`+${num(x.production)} från ${{ size: "storlek", building: BUILDINGS[x.building]?.name.toLowerCase() }[x.kind] ?? resourceFrom(x)}`]);
    if (y.bureaucracy) prodFrom.push([`−${num(y.bureaucracy)} byråkrati`, "cw-lack"]);
    if (prodFrom.length) per.append(fromRows(prodFrom));
    body.append(per);
    // Pågående bygge
    const now = el("div", "cw-now");
    if (city.build && isProject(city.build)) {
      // projekt (Gustafs önskemål 2026-12-13): pågår tills man byter
      const info = buildInfo(city.build);
      now.append(el("b", "", `Projekt: ${info.name.toLowerCase()}`), el("div", "cw-muted", `${info.about}, pågår tills du byter`));
      if (myTurn) {
        const stop = el("button", "cw-stop", "Avbryt projektet");
        stop.type = "button";
        stop.addEventListener("click", () => o.onBuild(null));
        now.append(stop);
      }
    } else if (city.build) {
      const cost = buildCost(city.build, o.rulesVersion ?? 1);
      const steps = REPAIRS[city.build] && (o.rulesVersion ?? 1) >= REPAIR_STEP_RULES;   // muren lagas drag för drag: visa dess hälsa
      // saknas resursen blir bygget inte klart: säg det i stället för att visa rundor (Gustafs beslut 2026-12-22)
      const waitsFor = buildWaitsFor({ map, units: o.units ?? [], cities: o.cities }, city, o.techs ?? []);
      const noRoom = !waitsFor && buildWaitsForRoom(o, city);   // full boning (regelversion 93)
      const resName = waitsFor ? (resourceInfo(waitsFor)?.name ?? waitsFor).toLowerCase() : "";
      const top = el("div", "cw-row");
      top.append(el("b", "", REPAIRS[city.build]?.doing ?? `Bygger ${buildInfo(city.build).name.toLowerCase()}`),
        waitsFor ? el("span", "cw-lack", `Väntar på 1 ${resName}`) : noRoom ? el("span", "cw-lack", "Väntar på plats") : watch(buildTurnsLeft(map, city, speed, o.blocked, res, o.rulesVersion ?? 1, loose)));
      const bar = el("div", "cw-bar");
      const fill = el("i");
      fill.style.width = `${Math.min(100, (steps ? wallHp(city) / wallMax(city) : stock / cost) * 100)}%`;
      bar.append(fill);
      const nums = el("div", "cw-row cw-muted");
      nums.append(steps ? el("span", "", `Hälsa ${wallHp(city)} av ${wallMax(city)} · ${num(repairLeft(city))} produktion kvar`) : amount("production", `${num(Math.min(stock, cost))} av ${cost}`), el("span", "", `+${num(y.production)} per runda`));
      now.append(top, bar, nums);
      if (waitsFor) now.append(el("div", "cw-hint", `Boningen har inte längre någon ledig resurs av den sort bygget kräver (${resName}). Bygget blir klart först när den får 1 ${resName} igen; produktionen sparas.`));
      if (noRoom) now.append(el("div", "cw-hint", `${unitRoomProblem(o, city)}. Bygget blir klart först när det finns plats; produktionen sparas.`));
      // avbryta bygget och inte bygga något alls (Gustafs önskemål 2026-12-11)
      if (myTurn) {
        const stop = el("button", "cw-stop", "Avbryt bygget");
        stop.type = "button";
        stop.addEventListener("click", () => o.onBuild(null));
        now.append(stop);
      }
    } else {
      now.append(el("b", "", "Bygger inget"));   // ingen text om sparad produktion (Gustafs önskemål 2026-12-13)
    }
    body.append(now);

    // Valen, i kategorier: enheter och byggnader (Gustafs önskemål). Det som kräver en teknologi spelaren
    // inte har syns inte (Gustafs beslut; buildProblem); en byggnad boningen redan har syns inte heller.
    // det pågående byggets anspråk släpps om man byter, så det räknas som ledigt för de andra valen
    const balance = cityResourceBalance({ map, units: o.units ?? [], cities: o.cities }, withoutBuildClaim(city), o.techs ?? []);
    const choices = types => {
      const list = el("div", "cw-choices");
      // ett skepp (galären) syns bara i en boning med hamn (Gustafs beslut 2026-12-16)
      const noHarbor = t => UNIT_TYPES[t]?.naval && cityHarbor({ map, harbors: o.harbors, cities: o.cities }, city.id) == null;
      for (const type of types.filter(t => !buildProblem(t, o.techs ?? [], o) && !noHarbor(t))) {   // o.rulesVersion: spelets regelversion
        const info = buildInfo(type);
        const lack = city.build === type ? null : buildResourceProblem(type, balance);   // saknar en resurs
        const waits = city.build !== type && wallWaits(city, type, o.rulesVersion ?? 1);   // nyss anfallen: inget arbete på muren
        const full = city.build !== type && UNIT_TYPES[type] && !!unitRoomProblem(o, city);   // ingen plats för fler enheter
        const row = el("button", "cw-choice" + (city.build === type ? " on" : "") + (lack || waits || full ? " locked" : ""));
        row.type = "button";
        row.disabled = !myTurn || !!lack || waits || full;
        const name = el("span", "cw-name"), building = REPAIRS[type]?.repairs ?? (BUILDINGS[type] ? type : null);
        name.append(el("span", "", info.name));
        if (building && !REPAIRS[type]) name.append(el("small", "", buildingShort(building, o, city.owner)));   // vad byggnaden ger (Gustafs önskemål 2026-12-23)
        else if (UNIT_SHORT[type]) name.append(el("small", "", UNIT_SHORT[type]));   // vad enheten är till för (Gustafs önskemål 2026-12-25)
        // resursen bygget tar i anspråk kan ta bort dess bonus (regelversion 96)
        const after = bonusResources(world, { ...withoutBuildClaim(city), ...(info.needs ? { buildClaim: info.needs } : {}) }, techs);
        const then = cityAfterSwitch(city, type, o.rulesVersion ?? 1);   // produktionen som bygget får om man väljer det
        const turns = buildTurnsLeft(map, then, speed, o.blocked, after, o.rulesVersion ?? 1, loose);
        const meta = el("span", "cw-meta");
        const needs = info.needs;
        // rundor som ett fickur (Gustafs beslut 2026-12-03)
        // reparation från regelversion 62: bara det som fattas
        meta.append(amount("production", REPAIRS[type] && (o.rulesVersion ?? 1) >= REPAIR_STEP_RULES ? repairLeft(then)
          : city.build !== type && city.saved?.[type] ? `${num(city.saved[type])} av ${buildCost(type, o.rulesVersion ?? 1)}` : buildCost(type, o.rulesVersion ?? 1)));   // det som ligger kvar sedan ett byte
        // saknas resursen: bara resursens symbol i rött, ingen text (Gustafs beslut 2026-12-05)
        if (lack) {
          const miss = el("span", "cw-res-missing");
          miss.innerHTML = RESOURCE_ICONS[needs] ?? "";
          miss.title = lack;
          miss.setAttribute("aria-label", lack);
          meta.append(miss);
        } else if (needs) {   // resursen finns: symbolen i en grå bricka (Gustafs val 2026-12-25; förut texten "tar 1 trä")
          const need = el("span", "cw-res-need"), text = `Tar 1 ${(resourceInfo(needs)?.name ?? needs).toLowerCase()}`;
          need.innerHTML = RESOURCE_ICONS[needs] ?? "";
          need.title = text;
          need.setAttribute("aria-label", text);
          meta.append(need);
        }
        if (city.build !== type || !buildWaitsFor({ map, units: o.units ?? [], cities: o.cities }, city, o.techs ?? [])) meta.append(watch(turns));
        row.append(name, meta);
        row.addEventListener("click", () => { if (city.build !== type) o.onBuild(type); });
        // infosymbolen framför namnet: en egen knapp ovanpå raden, så att den går att trycka på även när raden är låst
        const pick = el("div", "cw-pick"), dot = el("button", "infodot", "i");
        dot.type = "button";
        dot.setAttribute("aria-label", `Om ${info.name.toLowerCase()}`);
        dot.addEventListener("click", e => { e.stopPropagation(); o.onFacts?.(building ?? type); });
        pick.append(row, dot);
        list.append(pick);
      }
      return list;
    };
    body.append(el("div", "cw-sub", "Enheter"), choices(BUILDABLE.filter(u => buildExists(u, o))));
    if (unitRoomProblem(o, city)) body.append(el("div", "cw-hint", `${unitRoomProblem(o, city)}. Upplös eller överlåt en enhet, eller låt boningen växa.`));
    body.append(el("div", "cw-sub", "Byggnader"));
    const buildings = BUILDING_LIST.filter(b => !(city.buildings ?? []).includes(b) && buildExists(b, o));   // o.rulesVersion: spelets regelversion
    const canBuild = buildings.filter(b => !buildProblem(b, o.techs ?? [], o));
    // en skadad mur: reparation, som att bygga den på nytt men utan ny resurs (regelversion 60, Gustafs beslut 2026-12-19)
    const repair = (o.rulesVersion ?? 1) >= WALL_RULES ? repairOf(city) : null;
    if (repair) {
      body.append(choices([repair]));
      if (city.wallHit) body.append(el("div", "cw-hint", wallWaits(city, city.build, o.rulesVersion ?? 1)
        ? (city.build === repair ? "Muren har nyss anfallits: reparationen står still den här rundan." : "Boningen har nyss anfallits: bygget av muren står still den här rundan.")
        : `${wallWaitText(o.rulesVersion ?? 1)}.`));
    }
    // ingen mur alls: efter ett anfall går det inte att börja bygga en (regelversion 75)
    const blockedWall = !repair && city.wallHit && canBuild.some(b => city.build !== b && wallWaits(city, b, o.rulesVersion ?? 1));
    body.append(canBuild.length ? choices(canBuild) : el("div", "cw-hint", buildings.length ? "Fler byggnader kräver teknologier du inte har än."
      : "Boningen har alla byggnader som finns än."));
    if (blockedWall) body.append(el("div", "cw-hint", city.build && wallWaits(city, city.build, o.rulesVersion ?? 1) ? "Boningen har nyss anfallits: bygget av muren står still den här rundan." : `${wallWaitText(o.rulesVersion ?? 1)}.`));
    // projekt: blir aldrig klara, ger något varje runda tills man byter (Gustafs önskemål 2026-12-13)
    body.append(el("div", "cw-sub", "Projekt"));
    const projects = el("div", "cw-choices");
    for (const type of PROJECT_LIST) {
      const info = buildInfo(type);
      const row = el("button", "cw-choice" + (city.build === type ? " on" : ""));
      row.type = "button";
      row.disabled = !myTurn;
      const meta = el("span", "cw-meta");
      meta.append(el("span", "cw-muted", info.about));
      row.append(el("span", "cw-name", info.name), meta);
      row.addEventListener("click", () => { if (city.build !== type) o.onBuild(type); });
      projects.append(row);
    }
    body.append(projects, el("div", "cw-hint", "Ett projekt pågår tills du byter; under tiden sparas ingen produktion."));
    if (!myTurn) body.append(el("div", "cw-hint", "Du kan välja vad den ska bygga när det är din tur."));
    // regelversion 7: ingen överproduktion (Gustafs önskemål 2026-12-11)
    body.append(el("div", "cw-hint", (o.rulesVersion ?? 1) >= 7 ? "När något är klart börjar produktionen om från 0."
      : "Det som blir över när något är klart sparas till nästa bygge."));
    // byta eller avbryta ett pågående bygge nollställer produktionen (Gustafs beslut 2026-12-05)
    if (city.build) body.append(el("div", "cw-hint", (o.rulesVersion ?? 1) >= SWITCH_RULES ? "Byter du bygge försvinner hälften av produktionen. Resten ligger kvar på bygget."
      : "Byter du bygge går produktionen förlorad och det nya börjar från noll."));
  } else {
    // Översikt, och Mat med förråd och tillväxt (Gustafs önskemål 2026-12-21: Mat egen flik; i Översikt bara stapeln)
    const full = tab === "food";
    // Mat: hela stapeln är det som produceras, den röda delen det som äts, resten överskottet
    const unitFood = unitUpkeep(o.units, city, o.rulesVersion ?? 1);   // enheterna kostar 1 mat var (Gustafs beslut 2026-12-06)
    const daughterFood = foundedUpkeep(o.cities, city, o.rulesVersion ?? 1);   // regelversion 28: 2 mat per boning dess bosättare anlagt
    const upkeep = unitFood + daughterFood;
    const food = cityFood(map, city, speed, res, o.blocked, upkeep, loose, o.rulesVersion ?? 1);
    // I Översikt: med muspekaren över en rad lyser symbolen för dess flik och ett klick öppnar den (Gustafs önskemål 2026-12-23)
    const hint = (id, cls) => {
      const row = el("div", cls), light = on => tabs.querySelector(`[data-tab=${id}]`)?.classList.toggle("lit", on);
      row.dataset.hint = id;
      row.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") light(true); });
      row.addEventListener("pointerleave", () => light(false));
      row.addEventListener("click", () => o.onTab(id));
      return row;
    };
    const foodBox = full ? el("div", "cw-food") : hint("food", "cw-food");
    const top = el("div", "cw-row");
    const title = el("span", "amount");
    title.append(icon("food"), el("span", "", "Mat"));
    top.append(title, el("span", "", `${num(food.produced)} per runda`));
    // varav: all mat utöver rutornas (färskvatten, byggnader, resurser med avsändaren för det som skickats hit, och projektet Samla mat)
    const extra = foodSources(map, city, res, trades, o.rulesVersion ?? 1).map(x => [`+${num(x.food)} från ${{ water: "färskvatten", building: "större förråd", project: PROJECTS[city.build]?.name }[x.kind] ?? resourceFrom(x)}`]);
    const extraRow = extra.length ? fromRows(extra) : null;
    const bar = el("div", "cw-foodbar");
    const total = Math.max(food.produced, food.eaten, 1);
    const eaten = el("i", "eaten");
    eaten.style.width = `${(Math.min(food.eaten, food.produced) / total) * 100}%`;
    const surplus = el("i", "surplus");
    surplus.style.width = `${(Math.max(food.surplus, 0) / total) * 100}%`;
    bar.append(eaten, surplus);
    if (food.surplus < 0) { const lack = el("i", "lack"); lack.style.width = `${(-food.surplus / total) * 100}%`; bar.append(lack); }
    const legend = el("div", "cw-row cw-muted");
    // infosymbol: vad som äter maten och vad man kan göra åt det (Gustafs önskemål 2026-12-15); bara i fliken Mat (2026-12-23)
    const eatenText = el("span", "cw-eaten", `Konsumtion: ${num(food.eaten)}${full && (upkeep || food.bureaucracy) ? ` (varav ${[unitFood ? `enheter ${num(unitFood)}` : "", daughterFood ? `boningar ${num(daughterFood)}` : "", food.bureaucracy ? `byråkrati ${num(food.bureaucracy)}` : ""].filter(Boolean).join(", ")})` : ""} `);
    if (full) {
      const dot = el("button", "infodot", "i");
      dot.type = "button";
      dot.setAttribute("aria-label", "Vad som äter maten");
      dot.addEventListener("click", e => { e.stopPropagation(); o.onInfo?.(dot, consumptionText(city, o, unitFood, daughterFood, food.bureaucracy)); });
      eatenText.append(dot);
    }
    // i Översikt: när boningen växer eller minskar, med förrådet inräknat (Gustafs önskemål 2026-12-23); i Mat står det för sig
    const next = food.surplus < 0 ? shrinkRounds(city, food.surplus) : food.surplus > 0 ? growthOutlook(map, city, speed, res, o.blocked, upkeep, loose, o.rulesVersion ?? 1).rounds : null;
    const left = el("span", food.surplus < 0 ? "cw-lack" : "cw-surplus", food.surplus < 0 ? `−${num(-food.surplus)} underskott` : `+${num(food.surplus)} överskott`);
    legend.append(eatenText, left);
    if (!full && next != null) {
      legend.classList.add("cw-foodnext");
      left.append(el("small", "", `${food.surplus < 0 ? "Minskar" : "Växer"} om ${next} ${next === 1 ? "runda" : "rundor"}`));
    }
    // Tillväxt: överskottet samlas tills det når gränsen för nästa storlek (regelversion 5: när förrådet är fullt)
    const size = citySize(city), need = growthNeeded(size), stored = city.food ?? 0;
    const out = growthOutlook(map, city, speed, res, o.blocked, upkeep, loose, o.rulesVersion ?? 1);
    const growRow = el("div", "cw-row");
    growRow.append(el("span", "", `Tillväxt till storlek ${size + 1}`), el("span", "cw-muted", `${num(stored)} av ${need}`));
    const growBar = el("div", "cw-bar grow");
    const growFill = el("i");
    growFill.style.width = `${Math.min(100, (stored / need) * 100)}%`;
    growBar.append(growFill);
    // matförrådet (regelversion 5, Gustafs önskemål 2026-12-10): fylls före tillväxten och tas av vid brist
    const storeParts = [];
    if (city.store != null) {
      const storeRow = el("div", "cw-row");
      storeRow.append(el("span", "", "Förråd"), el("span", "cw-muted", `${num(city.store)} av ${storeMax(city)}`));
      const storeBar = el("div", "cw-bar grow");
      const storeFill = el("i");
      storeFill.style.width = `${Math.min(100, (city.store / storeMax(city)) * 100)}%`;
      storeBar.append(storeFill);
      storeParts.push(storeRow, storeBar);
    }
    const loss = out.unit ? "en enhet från boningen försvinner"
      : unitCap != null && size > 1 && homeUnits.length > maxUnits({ ...city, size: size - 1 }) ? "boningen krymper och en slumpad enhet försvinner" : "boningen krymper";
    const growText = out.kind === "grow" ? (out.rounds === 1 ? "Växer när din nästa tur börjar" : `Växer om ${out.rounds} rundor`)
      : out.kind === "draw" ? `Brist på mat – förrådet räcker ${out.rounds === 1 ? "1 runda" : `${out.rounds} rundor`}, sedan en varningsrunda innan ${loss}`
      : out.kind === "starve" && out.rounds === 2 ? `Brist på mat och förrådet räcker inte – består bristen ${loss} om 2 rundor`
      : out.kind === "starve" ? `Brist på mat – ${loss} när din nästa tur börjar`
      : out.kind === "shrink" ? (out.rounds === 1 ? "Krymper när din nästa tur börjar – maten räcker inte" : `Krymper om ${out.rounds} rundor – maten räcker inte`)
      : food.surplus < 0 ? "Maten räcker inte, men storlek 1 är minst" : "Står still – inget överskott";
    if (full) {
      foodBox.append(top, ...(extraRow ? [extraRow] : []), bar, legend, ...storeParts, growRow, growBar, el("div", ["shrink", "starve", "draw"].includes(out.kind) ? "cw-lack" : "cw-muted", growText));
      body.append(foodBox);
    } else foodBox.append(top, bar, legend);

    const facts = el("div", "cw-facts");
    const prodRow = hint("production", "cw-row");
    const prodTitle = el("span", "amount");
    prodTitle.append(icon("production"), el("span", "", "Produktion"));
    prodRow.append(prodTitle, el("span", "", `${num(y.production)} per runda`));
    // hur många enheter som har boningen som hemboning, mellan Mat och Produktion (Gustafs önskemål 2026-12-23)
    const unitRow = hint("units", "cw-row"), unitTitle = el("span", "amount");
    unitTitle.append(icon("units"), el("span", "", "Enheter"));
    unitRow.append(unitTitle, unitCount());
    facts.append(unitRow, prodRow);   // uppdelningen (varav …) står i fliken Produktion (Gustafs önskemål 2026-12-23)
    const sciRow = hint("research", "cw-row"), sciTitle = el("span", "amount");   // boningens forskning (Gustafs önskemål 2026-12-23)
    sciTitle.append(icon("research"), el("span", "", "Forskning"));
    sciRow.append(sciTitle, el("span", "", `${num(science.total)} per runda`));
    facts.append(sciRow);
    if ((o.rulesVersion ?? 1) >= WALL_RULES && wallOf(city)) {   // murens hälsa och styrka
      const row = el("div", "cw-row"), hp = wallHp(city);
      row.append(el("span", "", BUILDINGS[wallOf(city)].name), el("span", hp ? "" : "cw-lack", hp ? `Hälsa ${hp} av ${wallMax(city)} · styrka ${wallStrength(o, city)}` : "Nedslagen"));
      facts.append(row);
    }
    // Förbindelsen med sätet (regelversion 56); i sätet: hur många boningar som saknar den. Överst (Gustafs önskemål 2026-12-21)
    const link = el("div", "cw-facts");
    if (!full && o.loose && own.length > 1) {
      const row = el("div", "cw-row"), off = o.loose.includes(city.id), capital = isCapital(own, city);
      const right = el("span", (capital ? loose : off) ? "cw-lack" : "", capital ? (loose ? `${loose} av ${own.length - 1} saknar förbindelse ` : "Alla är sammanknutna ")
        : off ? "Saknas " : "Sammanknuten ");
      const info = el("button", "infodot", "i");
      info.type = "button";
      info.setAttribute("aria-label", "Om förbindelsen med sätet");
      info.addEventListener("click", e => { e.stopPropagation(); o.onInfo?.(info, bureaucracyText(o)); });
      right.append(info);
      row.append(el("span", "", capital ? "Boningar" : "Förbindelse med sätet"), right);
      link.append(row);
    }
    if (full) return finish();
    if (link.childElementCount) body.append(link);
    // Resurser som en rad i samma lista som produktion och forskning, med symbolerna för det boningen har på raden, utan antal (Gustafs önskemål 2026-12-23)
    const resRow = hint("resources", "cw-row"), resTitle = el("span", "amount");
    resTitle.append(icon("resources"), el("span", "", "Resurser"));
    const resIcons = el("span", have.length ? "cw-resline" : "cw-muted", have.length ? "" : "Inga än");
    for (const [r] of have) {
      const pic = el("span"), name = resourceInfo(r)?.name ?? r;
      pic.innerHTML = RESOURCE_ICONS[r] ?? "";
      pic.title = name;
      pic.setAttribute("role", "img");
      pic.setAttribute("aria-label", name);
      resIcons.append(pic);
    }
    resRow.append(resTitle, resIcons);
    facts.append(resRow);
    if (trading) {   // antal handelsvägar (Gustafs önskemål 2026-12-23), rött om någon står still
      const row = hint("trade", "cw-row"), title = el("span", "amount");
      title.append(icon("trade"), el("span", "", "Handel"));
      row.append(title, tradeCount());
      facts.append(row);
    }
    body.append(foodBox, facts);
    // byggnaderna, en per rad; tryck: vad den gör (Gustafs önskemål 2026-12-21). Gul infosymbol först, och till höger samma korta text som
    // när man väljer vad som ska byggas (Gustafs önskemål 2026-12-23)
    if (city.buildings?.length) {
      body.append(el("div", "cw-sub", "Byggnader"));
      const list = el("div", "cw-facts");
      for (const b of city.buildings) {
        const l = city.buildingLoss?.[b], item = el("button", "cw-row cw-building");
        item.type = "button";
        const name = el("span", "cw-claim"), pic = el("span", "cw-claim-icon");
        pic.innerHTML = BUILDINGS[b]?.icon ? `<svg viewBox="0 0 24 24">${BUILDINGS[b].icon}</svg>` : "";
        const dot = el("span", "infodot", "i");   // hela raden är knappen
        dot.setAttribute("aria-hidden", "true");
        name.append(dot, pic, BUILDINGS[b]?.name ?? b);
        item.append(name, el("span", `cw-right ${l ? "cw-lack" : "cw-muted"}`, l ? `rivs om ${l.lost} ${l.lost === 1 ? "runda" : "rundor"}` : buildingShort(b, o, city.owner)));
        item.addEventListener("click", e => { e.stopPropagation(); o.onInfo?.(item, buildingText(b, city, o)); });
        list.append(item);
      }
      body.append(list);
    }
  }

  return finish();
  function finish() {
  box.append(head, ...(capRow.childElementCount ? [capRow] : []), tabs, body);
  root.replaceChildren(box);
  root.hidden = false;
  }
}

// Boningarna utan förbindelse med sätet, "Rom, Pisa och Milano"
const looseNames = o => {
  const names = (o.cities ?? []).filter(c => o.loose?.includes(c.id)).map(c => c.name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} och ${names.at(-1)}` : names[0] ?? "";
};
// Vad en enhet håller på med, och var den är, i listan över boningens enheter
const unitDoing = u => (u.work ? (u.work.road ? (u.work.bridge ? "Bygger bro" : "Bygger väg") : u.work.fort ? "Bygger fästning" : u.work.repair ? "Reparerar fästning" : u.work.harbor ? "Bygger hamn"
  : u.work.resource ? `Utvinner ${(resourceInfo(u.work.resource)?.name ?? u.work.resource).toLowerCase()}` : "Arbetar")
  : u.raze ? "Förstör" : u.fortify && onlyRests(u) ? "Vilar" : u.fortify === "done" ? "Förskansad" : u.fortify === "pending" ? "Förskansar sig" : u.aboard != null ? "Ombord på ett skepp" : "");
const unitWhere = (grid, city, u) => { const d = grid.dist(city, u); return d === 0 ? "I boningen" : `${d} ${d === 1 ? "ruta" : "rutor"} bort`; };
// Infotexten om byråkratin (regelversion 56, Gustafs beslut 2026-12-19)
const bureaucracyText = o => [
  ...(o.loose?.length ? [`Saknar förbindelse med sätet: ${looseNames(o)}.`, ""] : []),
  `Varje boning som inte är sammanknuten med ditt säte ger −${BUREAUCRACY} mat, −${bureaucracyPer(o.rulesVersion ?? 1)} produktion och −${bureaucracyPer(o.rulesVersion ?? 1)} forskning per runda i alla dina boningar. Avdraget tar aldrig en boning under ${bureaucracyFoodFloor(o.rulesVersion ?? 1)} i matöverskott eller ${BUREAUCRACY_FLOOR} i produktion och forskning.`,
  "", "Så knyter du samman en boning med sätet:", "• Bygg väg hela vägen mellan dem, gärna via andra egna boningar.",
  "• Eller använd floden: båda ligger vid samma flod, eller har väg till en bro över den.",
  ...((o.rulesVersion ?? 1) >= HARBOR_LINK_RULES ? ["• Eller över vattnet: en egen hamn i varje ände. Ligger boningen inte intill hamnen behövs väg från boningen till rutan som bryggan går ut från."] : [])].join("\n");

// Vad en byggnad gör, i den lilla rutan när man trycker på den (Gustafs önskemål 2026-12-21)
function buildingText(b, city, o) {
  const info = BUILDINGS[b], held = info?.needs ? ` Håller 1 ${(resourceInfo(info.needs)?.name ?? info.needs).toLowerCase()} från boningen.` : "";
  if (b === "palisade" || b === "stonewall") {
    const hp = (o.rulesVersion ?? 1) >= WALL_RULES ? ` Hälsa ${wallHp(city)} av ${wallMax(city)}, styrka ${wallStrength(o, city)}.` : "";
    return `${info.name}: en mur runt boningen som skyddar den mot anfall; ett anfall träffar muren och försvararen var för sig.${hp} En ny mur ersätter den som står.${held}`;
  }
  if (b === "granary") return `${info.name}: matförrådet rymmer ${STORE_BIG} i stället för ${STORE_MAX}, så att boningen klarar längre perioder av brist på mat.${(o.rulesVersion ?? 1) >= CITY_FOOD_RULES ? ` Ger också +${info.food} mat per runda.` : ""}${held}`;
  if (b === "toolshed") return `${info.name}: +${info.production} produktion per runda.${held}`;
  if (b === "barracks") return `${info.name}: boningen kan hålla ${info.units} enhet till.${held}`;
  if (b === "library") return `${info.name}: +${info.research} forskning per runda.${held}`;
  return (info?.name ?? b) + "." + held;
}

// Texten i konsumtionens infosymbol: vad som äter boningens mat och vad man kan göra åt det
function consumptionText(city, o, unitFood, daughterFood, bureaucracy = 0) {
  const size = citySize(city);
  const lines = ["Det här äter maten varje runda:", `• Invånarna: ${size * FOOD_PER_SIZE} (${FOOD_PER_SIZE} per storlek, storlek ${size})`];
  if (unitFood) lines.push(`• Enheter med boningen som hemboning: ${unitFood} (${UNIT_FOOD} var)`);
  const daughters = (o.cities ?? []).filter(c => c.founder === city.id && c.owner === city.owner);
  if (daughterFood) lines.push(`• Boningar som dess bosättare anlagt: ${daughterFood} (${FOUNDED_FOOD} var: ${daughters.map(c => c.name).join(", ")})`);
  if (bureaucracy) lines.push(`• Byråkrati: ${num(bureaucracy)} (${looseNames(o)} saknar förbindelse med sätet)`);
  lines.push("", "Så kan du minska bristen:", ...(bureaucracy ? [`• Knyt samman boningarna med sätet med ${(o.rulesVersion ?? 1) >= HARBOR_LINK_RULES ? "väg, flod eller hamnar" : "väg eller flod"}.`] : []), ...(unitFood ? ["• Upplös enheter du inte behöver.",
    "• Överlåt en enhet till en annan egen boning (ställ den inom dess gräns; inte bosättare)."] : []),
    "• Utöka gränsen till rutor som ger mycket mat när boningen får utöka den.",
    "• Förädla vilt och vete inom gränsen (+1 mat var).",
    "• Välj projektet Samla mat (+2 mat per runda).");
  if (daughterFood) lines.push("• Kostnaden för anlagda boningar går inte att ta bort.");
  return lines.join("\n");
}
