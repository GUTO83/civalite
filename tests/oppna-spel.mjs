// Öppnar spel i en riktig webbläsare (huvudlös Chrome), som efter en omladdning: spelvyn ska gå att visa (Gustafs beslut 2026-12-19,
// efter felet i v0.618–0.642 som regeltesterna inte såg). En liten och en stor karta, med och utan mat och produktion på rutorna.
// Servern och Supabase ersätts av en attrapp. Behöver Chrome och playwright; three hämtas en gång med npm, i den version som index.html
// använder. Saknas något skrivs "HOPPAR ÖVER", och kor-alla.sh säger till. SPELROT=/sökväg provar en annan kopia av spelet.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const skip = why => { console.log(`HOPPAR ÖVER oppna-spel: ${why}`); process.exit(0); };
const ROOT = process.env.SPELROT ?? fileURLToPath(new URL("..", import.meta.url));
const page0 = readFileSync(join(ROOT, "index.html"), "utf8");

const chrome = [process.env.CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium"].find(p => p && existsSync(p));
if (!chrome) skip("Chrome saknas");
let chromium;
for (const dir of ["/opt/npm-tools/", ROOT]) try { ({ chromium } = createRequire(join(dir, "x.js"))("playwright")); break; } catch { /* nästa */ }
if (!chromium) skip("playwright saknas");

const version = /npm\/three@([\d.]+)\//.exec(page0)?.[1];
assert.ok(version, "three saknas i index.html");
const cache = join(tmpdir(), `civalite-three-${version}`), three = join(cache, "node_modules/three");
if (!existsSync(join(three, "build/three.module.js"))) try {
  mkdirSync(cache, { recursive: true });
  execFileSync("npm", ["install", "--prefix", cache, "--no-save", "--silent", `three@${version}`], { stdio: "ignore", timeout: 120000 });
} catch { skip("three gick inte att hämta"); }

const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(req.url.split("?")[0]));
  try {
    let body = path.startsWith("/three/") ? readFileSync(join(three, path.slice(7))) : readFileSync(join(ROOT, path));
    if (path === "/index.html") body = String(body).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+/g, "/three").replace(/<script type="module" src="[^"]*main\.js"><\/script>/, "");
    if (path.endsWith("client/api.js")) body = String(body).replace(/import \{ createClient \} from "[^"]+";/,
      'const createClient = () => new Proxy(function () {}, { get: (t, k) => (k === "then" ? undefined : createClient()), apply: () => createClient() });');
    res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const problems = [];
let opened = 0;
try {
  for (const yields of ["1", "0"]) for (const first of ["liten", "stor"]) {   // en ny sida per fall: det första spelet efter laddningen är det känsliga
    const name = `mat/produktion ${yields === "1" ? "på" : "av"}, ${first} karta först`;
    const context = await browser.newContext({ viewport: { width: 390, height: 700 } });
    await context.route(u => u.hostname !== "127.0.0.1", r => r.abort());   // inget nät
    await context.addInitScript(v => localStorage.setItem("civalite-yields", v), yields);
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", e => problems.push(`${name}: ${e.message}`));
    await page.goto(url);
    const result = await page.evaluate(async first => {
      const G = await import("/src/shared/game.js"), V = await import("/src/client/gameview.js");
      await V.prepareView();
      const make = (code, size) => {
        const settings = { shape: "pangea", size, players: 2 };
        let st = G.createGame({ settings, seed: 7101 });
        st = G.foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
        const players = [0, 1].map(seat => ({ seat, name: `P${seat}`, color: seat }));
        return { game: { code, status: "active", currentSeat: 0, players, settings }, seat: 0, view: G.playerView(st, 0), seen: null };
      };
      const games = [make("AAAA", "small"), make("BBBB", "large")];
      if (first === "stor") games.reverse();
      const errors = [];
      let opened = 0;
      const later = async (what, run) => { try { await run(); opened++; } catch (e) { errors.push(`${what}: ${e.message}`); } };
      const attempt = (what, run) => { try { run(); opened++; } catch (e) { errors.push(`${what}: ${e.message}`); } };
      attempt("första spelet", () => V.showGame(games[0]));
      attempt("samma spel igen", () => V.showGame(games[0], { keepCamera: true }));
      attempt("byte till annat spel", () => V.showGame(games[1]));
      attempt("tillbaka", () => V.showGame(games[0]));
      // översikten över relationer (v0.891): fyra platser, en inte mött, en linje per par som har mötts, och krysset går tillbaka till dialogen
      attempt("relationer", () => {
        const must = (c, why) => { if (!c) throw new Error(why); }, all = s => document.querySelectorAll(s), g = games[0];
        const contacts = [{ seat: 1, relation: "war", others: [{ seat: 2, relation: "allied" }] }, { seat: 2, relation: "neutral", others: [{ seat: 1, relation: "allied" }] }];
        V.showGame({ ...g, view: { ...g.view, contacts, settings: { ...g.view.settings, players: 4 } } }, { keepCamera: true });
        all("#contacts .contactwrap:not(.self) .contact")[0].click();
        document.querySelector("#dialogWindow .dlg-all").click();
        must(all(".rr-node").length === 3 && all(".rr-empty").length === 1, "fel antal platser");
        must(all(".rr-pair line:not(.rr-edge)").length === 3 && all(".rr-pair.on line:not(.rr-edge)").length === 2, "fel antal linjer");
        must(all("#dialogWindow .rr-key span").length === 5, "förklaringen saknas");
        document.querySelector("#dialogWindow .cw-close").click();
        must(document.querySelector("#dialogWindow .dlg-all") && !document.getElementById("dialogWindow").hidden, "krysset ska gå tillbaka till dialogen");
        document.querySelector("#dialogWindow .cw-close").click();
        must(document.getElementById("dialogWindow").hidden, "dialogen stängdes inte");
        // från den egna rutan: inget framlyft
        document.querySelector("#contacts .contactwrap.self .contact").click();
        document.querySelector("#dialogWindow .dlg-all").click();
        must(all(".rr-node").length === 3 && all(".rr-node.on").length === 0, "översikten från den egna rutan");
        document.querySelector("#dialogWindow .cw-close").click();
        document.querySelector("#dialogWindow .cw-close").click();
        V.showGame(g, { keepCamera: true });
      });
      // ett tryck på namnskylten eller på marken i en egen boning öppnar fönstret, och inforutan kommer inte fram när det stängs (v0.926)
      const tapping = async () => {
        const must = (c, why) => { if (!c) throw new Error(why); }, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
        const canvas = document.querySelector("#gameView canvas"), st = games[0].view;
        V.showGame({ ...games[0], view: { ...st, units: st.units.filter(u => u.owner !== 0) } }, { keepCamera: false });
        $("gameView").hidden = false;
        await wait(1500);
        const b = document.querySelector(".citybadge").getBoundingClientRect();
        const tap = (x, y) => { for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: "touch", bubbles: true })); };
        for (const [what, x, y] of [["namnskylten", b.left - 14, b.top + b.height / 2], ["marken", b.left - 40, b.top - 60]]) {
          tap(x, y);
          must(!$("cityWindow").hidden, `${what} öppnade inte fönstret`);
          document.querySelector("#cityWindow .cw-close:not(.cw-min)").click();
          must($("cityWindow").hidden && $("unitPanel").hidden, `${what}: inforutan syns efter stängning`);
          await wait(600);
        }
        V.showGame(games[0]);
      };
      try { await tapping(); } catch (e) { errors.push(`tryck på boningen: ${e.message}`); }
      // boningens fönster: flikarna, och infosymbolerna i Produktion som öppnar en faktaruta (Gustafs önskemål 2026-12-23)
      await later("boningens fönster", async () => {
        const must = (c, why) => { if (!c) throw new Error(why); }, $ = id => document.getElementById(id);
        document.querySelector(".citybadge").click();
        must(!$("cityWindow").hidden, "fönstret öppnades inte");
        const picks = [...document.querySelectorAll("#cityWindow .cw-pick")], seen = [];
        for (let k = 0; k < picks.length; k++) {
          document.querySelectorAll("#cityWindow .cw-pick .infodot")[k].click();
          must(!$("infoWindow").hidden && $("infoWindow").querySelector(".cw-facts .cw-row"), "faktarutan saknas");
          const [name, title] = [picks[k].querySelector(".cw-name span").textContent, $("infoWindow").querySelector("h2").textContent];
          must(name === title, `${name} visar ${title}`);
          seen.push(name);
          dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
          must($("infoWindow").hidden && !$("cityWindow").hidden, "Esc ska bara stänga faktarutan");
        }
        must(seen.length >= 3, `för få val: ${seen}`);
        for (let k = 0; k < 6; k++) document.querySelectorAll("#cityWindow .cw-tabs button")[k].click();
        // Översikt: med musen över en rad lyser symbolen för dess flik, och ingen infosymbol vid maten (Gustafs önskemål 2026-12-23)
        document.querySelectorAll("#cityWindow .cw-tabs button")[0].click();
        must(!document.querySelector("#cityWindow .cw-eaten .infodot"), "infosymbol i Översikt");
        for (const id of ["food", "units", "production", "research", "resources"]) {
          const row = document.querySelector(`#cityWindow [data-hint=${id}]`), lit = () => [...document.querySelectorAll("#cityWindow .cw-tabs .lit")].map(b => b.dataset.tab).join();
          row.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "touch" }));
          must(lit() === "", `fliken ${id} lyser vid tryck`);
          row.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
          must(lit() === id, `fliken ${id} lyser inte`);
          row.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
          must(lit() === "", `fliken ${id} slocknar inte`);
          row.click();
          must(document.querySelector("#cityWindow .cw-tabs .on").dataset.tab === id, `raden öppnade inte fliken ${id}`);
          document.querySelectorAll("#cityWindow .cw-tabs button")[0].click();
        }
        // fliken Enheter: en enhet visas på kartan och fönstret minimeras; raden öppnar det igen på samma flik
        document.querySelectorAll("#cityWindow .cw-tabs button")[2].click();
        document.querySelector("#cityWindow .cw-unit").click();
        must($("cityWindow").hidden && !$("cityMin").hidden && !$("unitPanel").hidden, "fönstret minimerades inte när enheten visades");
        // enhetens knappar har en symbol och ett ord (Gustafs val 2026-12-26); håller man inne knappen kommer förklaringen, och klicket efteråt gör inget
        const syms = [...document.querySelectorAll("#unitPanel .act button.sym")];
        must(syms.length && syms.every(b => b.querySelector("svg, i") && b.querySelector("small")?.textContent && b.title), `knappar utan symbol eller ord (${syms.length})`);
        syms[0].dispatchEvent(new PointerEvent("pointerdown", { clientX: 5, clientY: 5, bubbles: true }));
        const until = performance.now() + 5000;
        while ($("infoPop").hidden && performance.now() < until) await new Promise(r => setTimeout(r, 50));
        syms[0].click();
        must(!$("infoPop").hidden && $("infoPop").querySelector(".infotitle").textContent === syms[0].title, "rutan säger inte vad knappen gör");
        must(syms[0].isConnected && !syms[0].disabled, "klicket efter ett långt tryck utförde handlingen");
        document.body.click();
        must($("infoPop").hidden, "förklaringen stängdes inte");
        document.querySelector("#cityMin .cw-min").click();
        must(!$("cityWindow").hidden && $("cityMin").hidden && document.querySelector("#cityWindow .cw-unit"), "raden öppnade inte fönstret igen");
        document.querySelector("#cityWindow .cw-min").click();
        must($("cityWindow").hidden && !$("cityMin").hidden, "pilen minimerade inte");
        document.querySelector("#cityMin .cw-close:not(.cw-min)").click();
        must($("cityMin").hidden, "krysset stängde inte raden");
        document.querySelector(".citybadge").click();
        dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        must($("cityWindow").hidden, "Esc stängde inte boningens fönster");
      });
      // kärrorna mellan boningar med förbindelse (v0.934): en färd när vägen är hel, ingen när den är bruten, och spelvyn ritar dem utan fel
      const Tr = await import("/src/client/render/traffic.js"), { gridOf } = await import("/src/shared/grid.js");
      attempt("kärrorna", () => {
        const must = (c, why) => { if (!c) throw new Error(why); }, g = games[0], home = g.view.cities[0], grid = gridOf(g.view.map), start = grid.index(home.q, home.r);
        const mid = [...grid.neighbors(start)][0].j, end = [...grid.neighbors(mid)].find(n => n.j !== start && ![...grid.neighbors(start)].some(k => k.j === n.j)).j;
        const world = roads => ({ ...g.view, loose: roads ? [] : [777], units: [], map: { ...g.view.map, rivers: [], terrain: g.view.map.terrain.map((t, i) => ([start, mid, end].includes(i) ? "field" : t)), roads: roads ? { [mid]: true } : {} },
          cities: [{ ...home, capital: true }, { ...home, id: 777, name: "Sparta", capital: false, ...grid.coord(end) }] });
        const line = [[-0.8, 0, 0.3], [0, 0, 0.3], [0.8, 0, 0.3]], terrain = { roadLinesOf: () => [line, line.map(([x, z, y]) => [z, x, y])], riverLinesOf: () => [], borderHeight: () => null, landTop: 0.3, waterLevel: 0.24 };
        const t = Tr.createTraffic(), draw = roads => { t.setRoutes({ world: world(roads), seat: 0, grid, terrain, color: "#2fa36b", units: [] }); for (let k = 0; k < 400; k++) t.update(0.1, k / 10); return t.trips.length; };
        must(draw(true) === 1 && t.group.children.some(m => m.count === 1), "ingen kärra på en hel väg");
        must(draw(false) === 0, "kärra utan förbindelse");
        const warn = console.warn, said = [];
        console.warn = (...a) => said.push(a.join(" "));
        try { V.showGame({ ...g, view: world(true) }, { keepCamera: true }); V.showGame(g, { keepCamera: true }); } finally { console.warn = warn; }
        must(!said.some(s => s.includes("trafiken")), said.join("; "));
      });
      // norra och södra kanten: det tar stopp, men kamerans vinkel och avstånd ändras inte (Gustafs önskemål 2026-12-23)
      const { createScene } = await import("/src/client/render/scene.js"), T3 = await import("three");
      attempt("kartans kant", () => {
        const box = document.body.appendChild(document.createElement("div"));
        box.style.cssText = "width: 300px; height: 300px";
        const v = createScene(box, new T3.WebGLRenderer()), { camera, controls } = v;
        v.setWrap({ width: 60, halfZ: 10 });
        v.lookAt(0, 0);
        for (const way of [-1, 1]) {
          const was = v.getOrbit(), dist = camera.position.distanceTo(controls.target);
          for (let k = 0; k < 6; k++) { controls.target.z += way * 5; camera.position.z += way * 5; controls.update(); }
          const now = v.getOrbit();
          if (controls.target.z * way < 3 || controls.target.z * way > 10) throw new Error(`stannade inte vid kanten: ${controls.target.z}`);
          const stop = controls.target.z;
          controls.target.z += way; camera.position.z += way; controls.update();
          if (Math.abs(controls.target.z - stop) > 0.01) throw new Error("gick att dra förbi kanten");
          if (Math.abs(now.polar - was.polar) > 1e-3 || Math.abs(camera.position.distanceTo(controls.target) - dist) > 1e-2) throw new Error("vinkeln ändrades vid kanten");
        }
        v.renderer.dispose(); box.remove();
      });
      // välvd karta (Gustafs beslut 2026-12-23): ett tryck mitt på en ruta träffar samma ställe på den platta kartan, nära och långt ut
      attempt("välvd karta", () => {
        const box = document.body.appendChild(document.createElement("div"));
        box.style.cssText = "width: 300px; height: 500px";
        const v = createScene(box, new T3.WebGLRenderer()), ray = new T3.Raycaster(), ground = new T3.Plane(new T3.Vector3(0, 1, 0), -0.1);
        for (const curved of [true, false]) for (const dist of [6, 20, 40]) {
          v.setCurved(curved);
          v.lookAt(3, -2, dist);
          v.camera.updateMatrixWorld();
          let seen = 0;
          for (let x = -20; x <= 20; x += 2) for (let z = -20; z <= 20; z += 2) {
            const p = v.toScreen(new T3.Vector3(x, 0.1, z));
            if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) continue;
            ray.setFromCamera(p, v.camera);
            v.aim(ray.ray);
            const hit = ray.ray.intersectPlane(ground, new T3.Vector3());
            if (!hit || Math.hypot(hit.x - x, hit.z - z) > 0.3) throw new Error(`trycket på ${x}, ${z} träffade ${hit?.x}, ${hit?.z} (avstånd ${dist})`);
            seen++;
          }
          if (seen < 4) throw new Error(`för få punkter i bild: ${seen}`);
        }
        v.renderer.dispose(); box.remove();
      });
      // fliken Handel (regelversion 94): två egna boningar med förbindelse och en resurs att skicka
      attempt("handel", () => {
        const must = (c, why) => { if (!c) throw new Error(why); }, g = structuredClone(games.find(x => x.game.code === "AAAA")), pv = g.view, a = pv.cities[0];
        pv.cities[0] = { ...a, trades: [{ to: 901, resource: "wood" }, { to: 901, resource: "stone" }] };
        pv.cities.push({ ...a, id: 901, name: "Konstantinopel", r: a.r + 2, capital: false, territory: [] }, { ...a, id: 902, name: "Annan", r: a.r - 2, capital: false, territory: [] });
        pv.links = { [a.id]: 1, 901: 1, 902: 2 };
        const land = a.territory;
        pv.techs = [...pv.techs, "earlytools", "woodworking"];
        for (const i of land) { pv.map.terrain[i] = "forest"; pv.map.improvements[i] = "wood"; }
        pv.map.amounts = Object.fromEntries(land.map(i => [i, 2]));
        g.game.code = "CCCC";
        document.getElementById("gameView").hidden = false;   // annars har rutan inga mått
        V.showGame(g);
        document.querySelector(".citybadge").click();
        document.querySelector("#cityWindow .cw-tabs button").click();   // Översikt
        const row = document.querySelector("#cityWindow [data-hint=trade]");
        must(row?.lastChild.textContent === "2", "antalet handelsvägar i Översikt");
        row.click();
        const win = document.getElementById("cityWindow");
        must(win.querySelector(".cw-tabs .on").dataset.tab === "trade", "fliken Handel öppnades inte");
        // en rad per handelsväg: i gång och stillastående; tryck öppnar − och +
        const routes = () => [...win.querySelectorAll(".cw-route")], off = () => [...win.querySelectorAll(".cw-step")].map(b => b.disabled).join(), fits = () => must(box().clientWidth > 300 && box().scrollWidth <= box().clientWidth, `fönstrets bredd: ${box().scrollWidth} av ${box().clientWidth}`);
        const box = () => win.querySelector(".cw-box"), sent = [];
        must(routes().length === 2 && /Till Konstantinopel[^]*i gång[^]*1/.test(routes()[0].textContent) && routes()[1].classList.contains("stuck") && /står still: resursen saknas/.test(routes()[1].textContent), "handelsvägarna");
        fits();
        V.setActions({ onTrade: (...a) => sent.push(a) });
        routes()[1].firstChild.click();
        must(off() === "false,true" && routes()[1].classList.contains("open"), `stillastående väg: ${off()}`);
        routes()[0].firstChild.click();
        must(off() === "false,false" && win.querySelectorAll(".cw-route.open").length === 1, `väg i gång: ${off()}`);
        fits();
        win.querySelectorAll(".cw-step")[0].click();
        must(off() === "true,true", "knapparna ska vänta på svaret");
        routes()[0].firstChild.click();
        must(!win.querySelector(".cw-step"), "raden stängdes inte");
        // ny handelsväg: enda boningen och resursen är förvalda, antalet går att öka
        win.querySelector(".cw-tradego").click();
        const towns = [...win.querySelectorAll(".cw-tradeto")[0].children];
        must(towns.length === 2 && towns[0].className === "on" && towns[1].disabled && /Ingen förbindelse/.test(towns[1].textContent), "vart");
        must(win.querySelectorAll(".cw-pickres.on").length === 1 && off() === "true,false", `resurs och antal: ${off()}`);
        fits();
        box().style.maxHeight = "200px"; box().scrollTop = 60;
        const at = box().scrollTop;
        document.head.append(Object.assign(document.createElement("style"), { id: "lag", textContent: "#cityWindow .cw-box { max-height: 200px !important; }" }));
        win.querySelectorAll(".cw-step")[1].click();
        must(at === 60 && box().scrollTop === at, `rullningen: ${at} blev ${box().scrollTop}`);
        document.getElementById("lag").remove();
        must(/Skicka 2 trä till Konstantinopel/.test(win.querySelector(".cw-tradego").textContent), "antalet ökade inte");
        win.querySelector(".cw-tradego").click();
        must(JSON.stringify(sent) === JSON.stringify([[a.id, 901, "wood", true], [a.id, 901, "wood", false, 2]]), `anropen: ${JSON.stringify(sent)}`);
        V.setActions(null);
        // handeln på jordgloben (Gustafs val 2026-12-24): resurserna på etiketterna och ett märke per handelslinje, med en rad och en pil per resurs (2026-12-26)
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        document.getElementById("globeBtn").click();
        const gt = document.getElementById("globeWindow"), mode = gt.querySelector(".gw-modes [data-mode=trade]");
        must(mode && gt.querySelectorAll(".gw-goods, .gw-res").length === 0, "läget Handel på jordgloben");
        mode.click();
        const rows = [...gt.querySelectorAll(".gw-pair .gw-goods")];
        must(gt.querySelectorAll(".gw-pair").length === 1 && rows.length === 2 && rows.every(x => x.querySelectorAll(".gw-arrow").length === 1) && rows[1].classList.contains("stuck") && !rows[0].classList.contains("stuck") && /\d\/\d/.test(gt.querySelector(".gw-res").textContent), "handeln på jordgloben");
        must(/till Konstantinopel: 1 trä$/.test(rows[0].getAttribute("aria-label")) && /till Konstantinopel: 1 sten, står still$/.test(rows[1].getAttribute("aria-label")), `märket: ${rows.map(x => x.getAttribute("aria-label"))}`);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        // jordgloben: öppnas, stängs med Escape och lämnar ingen grafikyta efter sig, och går att öppna igen
        const gw = document.getElementById("globeWindow"), gb = document.getElementById("globeBtn");
        must(!gb.hidden, "jordgloben i hörnet");
        for (let k = 0; k < 2; k++) {
          gb.click();
          must(!gw.hidden && gw.querySelector("canvas")?.width > 100 && /% utforskat/.test(gw.textContent), "jordgloben öppnades inte");
          // växlingen till sammanknytningen och tillbaka (Gustafs önskemål 2026-12-24)
          const [world, links] = gw.querySelectorAll(".gw-modes button"), stars = () => [...gw.querySelectorAll(".gw-name")].filter(n => n.textContent.startsWith("★")).length;
          must(world.classList.contains("on") && stars() === 0, "jordgloben ska börja i Världen");
          links.click();
          must(links.classList.contains("on") && stars() === 1, "sammanknytningen visades inte");
          world.click();
          must(world.classList.contains("on") && stars() === 0, "tillbaka till Världen");
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          must(gw.hidden && !gw.querySelector("canvas"), "jordgloben stängdes inte");
        }
        V.showGame(games[1]); V.showGame(games[0]);
      });
      // öknen (regelversion 108): en ruta i uppspelningen för varje drabbad enhet, först den som överlevde och sedan den som dog
      try {
        const must = (c, why) => { if (!c) throw new Error(why); }, g = games[0], text = () => document.getElementById("replayText").textContent;
        const u = g.view.units.find(x => x.owner === 0 && G.maxHp(x)) ?? g.view.units[0], at = [u.q, u.r];
        const { gridOf } = await import("/src/shared/grid.js"), wet = g.view.map.terrain.findIndex(t => t === "coast" || t === "water"), w = gridOf(g.view.map).coord(Math.max(0, wet)), sea = [w.q, w.r];
        const wait = async (test, why) => { for (let k = 0; k < 300 && !test(); k++) await new Promise(r => setTimeout(r, 100)); must(test(), why); };
        V.showGame({ ...g, replay: [{ id: 901, seat: 0, type: "desert", unit: { id: u.id, type: "warrior", owner: 0 }, at, hp: 4, max: 10 },
          { id: 901, seat: 0, type: "desert", unit: { id: 9999, type: "archer", owner: 0 }, at, hp: 0, max: 10 },
          { id: 901, seat: 0, type: "desert", unit: { id: 9998, type: "galley", owner: 0 }, at: sea, hp: 3, max: 15, sea: true, cargo: [] },
          { id: 901, seat: 0, type: "desert", unit: { id: 9998, type: "galley", owner: 0 }, at: sea, hp: 0, max: 15, sea: true, cargo: ["settler"] }] });
        must(text() === "Din krigare förlorade 1 i hälsa i öknen, 4 av 10 kvar · 1 av 4", `rutan: ${text()}`);
        // rutan ligger längst ned, utan jordgloben och "Förra rundan" (v0.945), och "Hoppa över" ryms i knappen (v0.899)
        const box = e => e.getBoundingClientRect(), bar = document.getElementById("replayBar"), skipBtn = document.getElementById("replaySkip"), b = box(bar);
        must(Math.round(innerHeight - b.bottom) === 16 && b.left >= 0 && b.right <= innerWidth, `rutans plats ${JSON.stringify(b)}`);
        must(document.getElementById("globeBtn").hidden && document.getElementById("replayAgain").hidden, "jordgloben och Förra rundan ska vara dolda under uppspelningen");
        must(skipBtn.scrollWidth <= skipBtn.clientWidth && box(skipBtn).right <= b.right, "Hoppa över ryms inte");
        for (const e of document.querySelectorAll("#gameView button, #gameView input")) {
          const c = box(e);
          if (!bar.contains(e) && c.width && c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top && getComputedStyle(e).visibility !== "hidden" && !e.closest(".citybadges, .citywin")) must(false, `krockar med ${e.id || e.className}`);
        }
        await wait(() => text() === "Din bågskytt dog i öknen · 2 av 4", "den andra rutan kom inte");
        await wait(() => text() === "Din galär förlorade 1 i hälsa på havet, 3 av 15 kvar · 3 av 4", "galärens ruta kom inte");
        await wait(() => text() === "Din galär sjönk på havet med en bosättare ombord · 4 av 4", "galären sjönk inte");
        await wait(() => document.getElementById("replayBar").hidden, "uppspelningen tog inte slut");
        V.showGame(g);
        opened++;
      } catch (e) { errors.push(`öken: ${e.message}`); }
      document.getElementById("yieldSwitch").click();
      await new Promise(r => setTimeout(r, 300));   // några bildrutor: fel i ritningen kommer som sidfel
      return { errors, opened };
    }, first);
    opened += result.opened;
    problems.push(...result.errors.map(e => `${name}, ${e}`));
    await context.close();
  }
} finally { await browser.close(); server.close(); }
assert.deepEqual(problems, []);
assert.equal(opened, 44);
console.log("spel öppnade i webbläsaren:", opened);
