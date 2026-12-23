// Galär (Gustafs beslut 2026-12-16): kräver Segling och hamn, byggs i hamnen, går bara på vatten, bär en enhet på däck,
// lasten följer med och går under med galären; en boning har bara en hamn
import { createGame, foundCity, setCityBuild, fortifyProblem, unitUpkeep, harborProblem, endTurn, reachableTiles, applyMove, cityTerritory, playerView, disbandUnit, maxHp, unitHp } from "../src/shared/game.js";
import { isSea } from "../src/shared/terrain.js";
import { applyAttack, attackProblem } from "../src/shared/combat.js";
import { gridOf } from "../src/shared/grid.js";
let bad = 0, cases = 0, wet65 = 0, beside70 = 0;
const w2load = gal => ({ id: 621, owner: 0, type: "archer", q: gal.q, r: gal.r, mp: 2, hp: 10, aboard: gal.id });
const ok = (c, m) => { if (!c) { bad++; console.log("fel:", m); } };
const sea = t => t === "coast" || t === "ocean" || t === "sea";
for (let seed = 1; seed < 120 && cases < 3; seed++) {
  const base = { ...createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed }), rulesVersion: 37 };
  let st = foundCity(base, 0, base.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  const g = gridOf(st.map), city = st.cities[0], T = st.map.terrain;
  const mine = new Set(cityTerritory(st.map, city));
  const landOk = j => j !== undefined && ["field", "forest"].includes(T[j]) && !st.map.rivers?.[j]?.length;
  // hamnrutan: kustvatten inom gränsen med land intill och minst två vattenrutor intill
  const coast = [...mine].find(i => T[i] === "coast" && g.neighbors(i).some(({ j }) => landOk(j))
    && g.neighbors(i).filter(({ j }) => j !== undefined && isSea(T[j])).length >= 2);
  if (coast === undefined) continue;
  cases++;
  const land = g.neighbors(coast).find(({ j }) => landOk(j)).j;
  const water = g.neighbors(coast).filter(({ j }) => j !== undefined && isSea(T[j])).map(n => n.j);
  const techs = ["earlytools", "woodworking", "fishing", "canoebuilding", "archery", "bronzeworking", "sailing"];
  st = { ...st, techs: [techs, techs], currentSeat: 0, units: st.units.filter(u => u.owner !== 0) };
  let threw = null;
  try { setCityBuild(st, 0, city.id, "galley"); } catch (e) { threw = e.message; }
  ok(threw === "Boningen har ingen hamn", `utan hamn: ${threw}`);
  st = { ...st, harbors: { [coast]: { city: city.id } } };
  // en boning har bara en hamn
  const other = [...mine].find(i => T[i] === "coast" && i !== coast) ?? coast;
  const w2 = { id: 510, owner: 0, type: "worker", ...g.coord(other), mp: 2 };
  ok(/har redan en hamn/.test(harborProblem({ ...st, units: [...st.units, w2] }, w2, techs) ?? ""), `andra hamnen: ${harborProblem({ ...st, units: [...st.units, w2] }, w2, techs)}`);
  // 1 trä krävs (Gustafs beslut 2026-12-16)
  let noWood = null;
  try { setCityBuild(st, 0, city.id, "galley"); } catch (e) { noWood = e.message; }
  ok(noWood, "utan trä ska galären inte gå att välja");
  const forest = [...mine].find(i => T[i] === "forest" && !(st.cities.some(c => g.index(c.q, c.r) === i)));
  if (forest === undefined) { cases--; continue; }
  st = { ...st, improvements: { ...(st.improvements ?? {}), [forest]: "wood" }, improvedFor: { ...(st.improvedFor ?? {}), [forest]: city.id } };
  st = setCityBuild(st, 0, city.id, "galley").state;
  st = { ...st, cities: st.cities.map(c => (c.id === city.id ? { ...c, production: 40 } : c)) };
  // regelversion 85 (Gustafs beslut 2026-12-22): galären har 15 i hälsa, även i andras vy och när den läker; version 84: 10
  for (const [v, want] of [[84, 10], [85, 15]]) {
    const s = endTurn(endTurn({ ...st, rulesVersion: v }, 0).state, 1).state, ship = s.units.find(u => u.type === "galley" && u.owner === 0);
    ok(ship && maxHp(ship) === want && unitHp(ship) === want, `v${v}: galärens hälsa ${ship && unitHp(ship)} av ${ship && maxHp(ship)}`);
    if (!ship) continue;
    const seen = playerView({ ...s, units: [...s.units, { id: 990, owner: 1, type: "warrior", q: ship.q, r: ship.r, mp: 2, hp: 10 }] }, 1).units.find(u => u.id === ship.id);
    ok(seen && maxHp(seen) === want, `v${v}: andras vy`);
    const hurt = { ...s, currentSeat: 0, units: s.units.map(u => (u.id === ship.id ? { ...u, hp: want - 1 } : u)) };
    ok(unitHp(endTurn(hurt, 0).state.units.find(u => u.id === ship.id)) === want, `v${v}: läker till full hälsa men inte mer`);
  }
  st = endTurn(endTurn(st, 0).state, 1).state;   // seat 0:s boningar räknas när dess tur börjar
  const gal = st.units.find(u => u.type === "galley" && u.owner === 0);
  ok(gal && g.index(gal.q, gal.r) === coast, "galären ska dyka upp i hamnen");
  ok(gal?.uses?.resource === "wood", "galären håller 1 trä");
  if (!gal) continue;
  st = { ...st, currentSeat: 0, units: st.units.map(u => (u.id === gal.id ? { ...u, mp: 3 } : u)) };
  ok(![...reachableTiles(st, gal).keys()].some(i => !isSea(T[i])), "galären ska bara gå på vatten");
  ok(fortifyProblem({ ...st.units.find(u => u.id === gal.id), mp: 3 }, st) === null, "galären kan vila");
  // inte heller en landenhet på vattnet (Gustafs beslut 2026-12-17); på land går det
  ok(fortifyProblem({ id: 601, owner: 0, type: "warrior", ...g.coord(coast), mp: 2, hp: 10 }, st) === "Landenheter till havs kan inte förskansa sig", "krigare på vattnet kan inte förskansa sig");
  ok(fortifyProblem({ id: 603, owner: 0, type: "worker", ...g.coord(coast), mp: 2 }, st) === "Landenheter till havs kan inte vila", "arbetare på vattnet kan inte vila");
  ok(fortifyProblem({ id: 602, owner: 0, type: "warrior", ...g.coord(land), mp: 2, hp: 10 }, st) === null, "krigare på land kan förskansa sig");
  // regelversion 44 (Gustafs beslut 2026-12-17): galären kostar ingen mat; före 44 och från 51 (2026-12-18) 1 mat som andra enheter
  {
    const home = st.cities.find(c => c.id === st.units.find(u => u.id === gal.id).home);
    const others = unitUpkeep(st.units.filter(u => u.id !== gal.id), home, 44);
    ok(unitUpkeep(st.units, home, 44) === others && unitUpkeep(st.units, home, 43) === others + 1, "v44: galären kostar ingen mat");
    ok(unitUpkeep(st.units, home, 50) === others && unitUpkeep(st.units, home, 51) === others + 1, "v51: galären kostar 1 mat");
  }
  // en krigare går ombord: förflyttningen tar slut
  const w = { id: 600, owner: 0, type: "warrior", ...g.coord(land), mp: 2, hp: 10 };
  st = { ...st, units: [...st.units, w] };
  const step = reachableTiles(st, w).get(coast);
  ok(step?.board === gal.id && step.left === 0, `ombord: ${JSON.stringify(step && { board: step.board, left: step.left })}`);
  st = applyMove(st, 0, 600, ...Object.values(g.coord(coast))).state;
  ok(st.units.find(u => u.id === 600)?.aboard === gal.id, "krigaren ska vara ombord");
  {
    const pre = { ...st, units: st.units.filter(u => u.id !== 600).concat([w]) };
    const in42 = applyMove({ ...pre, rulesVersion: 42 }, 0, 600, ...Object.values(g.coord(coast))).state;
    ok(in42.units.find(u => u.id === gal.id).mp === 3, "v42: ombord i egen hamn tar inte galärens förflyttning");
  }
  ok(playerView(st, 1).units.find(u => u.id === 600)?.aboard === gal.id || !playerView(st, 1).units.some(u => u.id === 600), "andra ser att den är ombord");
  // regelversion 65 (Gustafs beslut 2026-12-20): ombord bara från land, inte från en vattenruta
  {
    const from = water.find(i => ["coast", "lake"].includes(T[i]));
    const at = (type, i, rulesVersion, more = []) => { const u = { id: 620, owner: 0, type, ...g.coord(i), mp: 2, hp: 10 };
      return reachableTiles({ ...st, rulesVersion, units: [...st.units.filter(x => x.id !== 600), u, ...more] }, u).get(coast); };
    for (const type of ["warrior", "worker", "settler"]) {
      ok(at(type, land, 65)?.board === gal.id, `v65: ${type} ombord från land`);
      if (from === undefined) continue;
      wet65++;
      ok(at(type, from, 64)?.board === gal.id, `v64: ${type} ombord från vattnet`);
      ok(!at(type, from, 65), `v65: ${type} inte ombord från vattnet, och inte bredvid galären`);
    }
    ok(!at("warrior", land, 65, [w2load(gal)]), "v65: full galär tar ingen från land");
  }
  // regelversion 66 (Gustafs beslut 2026-12-20): galären behöver minst 1 i förflyttning för att ta ombord och landsätta, även i egen hamn
  {
    const shipAt = (mp, rulesVersion, unit) => reachableTiles({ ...st, rulesVersion,
      units: [...st.units.filter(x => x.id !== 600 && x.id !== gal.id), { ...st.units.find(x => x.id === gal.id), mp }, unit] }, unit);
    for (const type of ["warrior", "worker", "settler"]) {
      const onLand = { id: 620, owner: 0, type, ...g.coord(land), mp: 2, hp: 10 }, onDeck = { ...onLand, ...g.coord(coast), aboard: gal.id };
      ok(shipAt(1, 66, onLand).get(coast)?.board === gal.id && shipAt(1, 66, onDeck).has(land), `v66: ${type} med 1 kvar`);
      ok(!shipAt(0, 66, onLand).has(coast), `v66: ${type} inte ombord utan förflyttning, och inte bredvid`);
      ok(shipAt(0, 66, onDeck).size === 0, `v66: ${type} inte i land utan förflyttning`);
      ok(shipAt(0, 65, onLand).get(coast)?.board === gal.id && shipAt(0, 65, onDeck).has(land), `v65: ${type} även utan förflyttning`);
      let threw = false;
      const s0 = { ...st, rulesVersion: 66, units: [...st.units.filter(x => x.id !== 600 && x.id !== gal.id), { ...st.units.find(x => x.id === gal.id), mp: 0 }, onDeck] };
      try { applyMove(s0, 0, 620, ...Object.values(g.coord(land))); } catch { threw = true; }
      ok(threw, "v66: servern nekar landsättning");
    }
  }
  // regelversion 68 (Gustafs beslut 2026-12-20): ombord via egen hamn med minst 1 kvar; utan hamn krävs alla poäng
  {
    const board = (mp, rulesVersion, harbor, type = "archer", more = []) => { const u = { id: 620, owner: 0, type, ...g.coord(land), mp, hp: 10 };
      return reachableTiles({ ...st, rulesVersion, harbors: harbor, units: [...st.units.filter(x => x.id !== 600), u, ...more] }, u).get(coast)?.board === gal.id; };
    const pier = { [coast]: { city: city.id, shore: land } }, elsewhere = g.neighbors(coast).find(({ j }) => j !== undefined && j !== land && !isSea(T[j]))?.j;
    for (const type of ["archer", "worker", "settler"])
      ok([2, 1, 2 / 3, 0].map(mp => board(mp, 68, pier, type)).join() === "true,true,false,false", `v68: ${type} via hamn`);
    ok([2, 1].map(mp => board(mp, 68, {})).join() === "true,false", "v68: utan hamn bara med alla poäng");
    ok(!board(1, 68, { [coast]: { city: -1, owner: 1, shore: land } }), "v68: någon annans hamn räknas inte");
    if (elsewhere !== undefined) ok([2, 1].map(mp => board(mp, 68, { [coast]: { city: city.id, shore: elsewhere } })).join() === "true,false", "v68: från en annan ruta än bryggans");
    ok(!board(1, 67, pier), "v67: 1 kvar räcker inte");
    ok(!board(1, 68, pier, "archer", [w2load(gal)]), "v68: full galär");
  }
  // regelversion 70 (Gustafs beslut 2026-12-20): från vattnet går civila in bredvid galären, utan att gå ombord; stridande kan inte stanna där
  {
    const from = water.find(i => T[i] === "coast");
    if (from !== undefined) {
      const units = u => [...st.units.filter(x => x.id !== 600), u], at = (type, i, rulesVersion, more = []) => {
        const u = { id: 620, owner: 0, type, ...g.coord(i), mp: 2, hp: 10 }; return { u, s: { ...st, rulesVersion, units: [...units(u), ...more] } }; };
      for (const type of ["worker", "settler"]) {
        const { u, s } = at(type, from, 70), step = reachableTiles(s, u).get(coast);
        ok(step && step.board == null, `v70: ${type} bredvid galären från vattnet`);
        const after = applyMove(s, 0, 620, ...Object.values(g.coord(coast))).state, me = after.units.find(x => x.id === 620);
        ok(g.index(me.q, me.r) === coast && me.aboard == null && after.units.find(x => x.id === gal.id).mp === st.units.find(x => x.id === gal.id).mp, `v70: ${type} inte ombord`);
        const old = at(type, from, 69); ok(!reachableTiles(old.s, old.u).has(coast), `v69: ${type} stängt från vattnet`);
        const ashore = at(type, land, 70); ok(reachableTiles(ashore.s, ashore.u).get(coast)?.board === gal.id, `v70: ${type} från land går ombord`);
        const two = at(type, from, 70, [{ id: 622, owner: 0, type: "worker", ...g.coord(coast), mp: 0 }]);
        ok(!reachableTiles(two.s, two.u).get(coast) || reachableTiles(two.s, two.u).get(coast).swap, `v70: inte två civila på rutan`);
      }
      for (const more of [[], [w2load(gal)]]) { const { u, s } = at("archer", from, 70, more); ok(!reachableTiles(s, u).has(coast), "v70: stridande kan inte stå bredvid galären"); }
      // två galärer byter plats: lasten följer med sin
      const g2 = { id: 630, owner: 0, type: "galley", ...g.coord(from), mp: 3, hp: 10 }, load = w2load(gal);
      const s2 = { ...st, rulesVersion: 70, units: [load, ...st.units.filter(x => x.id !== 600), g2] }, swap = reachableTiles(s2, g2).get(coast)?.swap;
      ok(swap?.id === gal.id, "galärer byter plats");
      if (swap) { const a = applyMove(s2, 0, 630, ...Object.values(g.coord(coast))).state, l = a.units.find(x => x.id === load.id); ok(g.index(l.q, l.r) === from && l.aboard === gal.id, "lasten följer med sin galär vid platsbyte"); }
      beside70++;
    }
  }
  // en till får inte plats
  const w3 = { id: 601, owner: 0, type: "archer", ...g.coord(land), mp: 2, hp: 10 };
  ok(!reachableTiles({ ...st, units: [...st.units, w3] }, w3).has(coast), "bara en enhet ombord");
  ok(attackProblem(st, st.units.find(u => u.id === 600), 0, 0) === "Krigaren är ombord på en galär", "lasten kan inte anfalla");
  let threw2 = null;
  try { disbandUnit(st, 0, gal.id); } catch (e) { threw2 = e.message; }
  ok(threw2, "en lastad galär ska inte kunna upplösas");
  // galären går: lasten följer med
  const dest = [...reachableTiles(st, st.units.find(u => u.id === gal.id)).keys()].find(i => i !== coast && sea(T[i]));
  if (dest !== undefined) {
    st = applyMove(st, 0, gal.id, ...Object.values(g.coord(dest))).state;
    const c = st.units.find(u => u.id === 600);
    ok(g.index(c.q, c.r) === dest, "lasten ska följa med galären");
    // regelversion 43 (Gustafs beslut 2026-12-17): ombord går den bara i land, inte ut på vattnet
    const cargoReach = v => [...reachableTiles({ ...st, rulesVersion: v, units: st.units.map(u => (u.id === 600 ? { ...u, mp: 2 } : u)) }, { ...c, mp: 2 }).keys()];
    ok(!cargoReach(43).some(i => i !== dest && sea(T[i])), "v43: ombord inte vidare på vattnet");
    // i land från galären utanför hamnen: bara med alla poäng (regelversion 29)
    const shore = g.neighbors(dest).find(({ j }) => landOk(j))?.j;
    if (shore !== undefined) {
      ok(!reachableTiles({ ...st, units: st.units.map(u => (u.id === 600 ? { ...u, mp: 1 } : u)) }, { ...c, mp: 1 }).has(shore), "i land kräver alla poäng");
      const land2 = applyMove({ ...st, units: st.units.map(u => (u.id === 600 ? { ...u, mp: 2 } : u)) }, 0, 600, ...Object.values(g.coord(shore))).state;
      ok(land2.units.find(u => u.id === 600)?.aboard == null, "i land: inte ombord längre");
      // regelversion 42 (Gustafs beslut 2026-12-17): landsättning och ombordstigning tar också galärens förflyttning
      const galMp = x => x.units.find(u => u.id === gal.id);
      const land42 = applyMove({ ...st, rulesVersion: 42, units: st.units.map(u => (u.id === 600 ? { ...u, mp: 2 } : u)) }, 0, 600, ...Object.values(g.coord(shore))).state;
      ok(galMp(land42).mp === 0 && galMp(land42).riverStep, "v42: landsättning tar galärens förflyttning");
      const old = applyMove({ ...st, rulesVersion: 41, units: st.units.map(u => (u.id === 600 ? { ...u, mp: 2 } : u)) }, 0, 600, ...Object.values(g.coord(shore))).state;
      ok(galMp(old).mp === galMp(st).mp, "v41: galären behåller sin förflyttning vid landsättning");
      const back = { ...land42, units: land42.units.map(u => (u.id === gal.id ? { ...u, mp: 3, riverStep: false } : u.id === 600 ? { ...u, mp: 2, riverStep: false } : u)) };
      const boarded = applyMove(back, 0, 600, ...Object.values(g.coord(dest))).state;
      ok(boarded.units.find(u => u.id === 600)?.aboard === gal.id && galMp(boarded).mp === 0, "v42: ombordstigning utanför hamn tar galärens förflyttning");
    }
    // regelversion 52 (Gustafs beslut 2026-12-18): utan trä finns galären och lasten kvar
    {
      let s5 = { ...st, rulesVersion: 52, improvements: {}, improvedFor: {} };
      for (let k = 0; k < 5; k++) s5 = endTurn(endTurn({ ...s5, currentSeat: 0 }, 0).state, 1).state;
      ok(s5.units.find(u => u.id === gal.id)?.uses?.resource === "wood" && s5.units.some(u => u.id === 600), "v52: galären och lasten finns kvar utan trä");
    }
    // före version 52: träet försvinner: galären (med lasten) försvinner efter 3 rundor
    {
      let s3 = { ...st, rulesVersion: 51, improvements: {}, improvedFor: {} };
      for (let k = 0; k < 2; k++) s3 = endTurn(endTurn({ ...s3, currentSeat: 0 }, 0).state, 1).state;
      ok(s3.units.some(u => u.id === gal.id), "galären ska finnas kvar under nedräkningen");
      // som utrustningen: första turstarten utan trä visar "försvinner om 3 rundor", sedan 3 rundor till
      ok(s3.units.find(u => u.id === gal.id)?.uses?.lost === 2, "nedräkningen ska stå på 2");
      for (let k = 0; k < 2; k++) s3 = endTurn(endTurn({ ...s3, currentSeat: 0 }, 0).state, 1).state;
      ok(!s3.units.some(u => u.id === gal.id) && !s3.units.some(u => u.id === 600), "galären och lasten ska försvinna utan trä");
    }
    // galären sänks: lasten går under
    const foe = g.neighbors(dest).find(({ j }) => j !== undefined && isSea(T[j]) && !st.units.some(u => g.index(u.q, u.r) === j))?.j;
    if (foe !== undefined) {
      const enemy = { id: 700, owner: 1, type: "galley", ...g.coord(foe), mp: 3, hp: 10 };
      let s2 = { ...st, currentSeat: 1, relations: { ...(st.relations ?? {}), "0-1": "war" }, units: [...st.units.map(u => (u.id === gal.id ? { ...u, hp: 1 } : u)), enemy] };
      const p = attackProblem(s2, enemy, ...Object.values(g.coord(dest)));
      ok(p == null, `anfall mot galären: ${p}`);
      if (p == null) {
        s2 = applyAttack(s2, 1, 700, ...Object.values(g.coord(dest))).state;
        ok(!s2.units.some(u => u.id === gal.id) && !s2.units.some(u => u.id === 600), "lasten ska gå under med galären");
        ok(s2.units.find(u => u.id === 700) && g.index(s2.units.find(u => u.id === 700).q, s2.units.find(u => u.id === 700).r) === dest, "anfallaren går in");
      }
      // den lastade galären anfaller och faller själv: lasten går under med den (2026-12-17)
      let s4 = { ...st, currentSeat: 0, relations: { ...(st.relations ?? {}), "0-1": "war" },
        units: [...st.units.map(u => (u.id === gal.id ? { ...u, hp: 1, mp: 3 } : u)), { ...enemy, hp: 10 }] };
      if (attackProblem(s4, s4.units.find(u => u.id === gal.id), ...Object.values(g.coord(foe))) == null) {
        let fell = false;
        for (let t = 0; t < 20 && !fell; t++) {
          const r = applyAttack({ ...s4, combats: t }, 0, gal.id, ...Object.values(g.coord(foe))).state;
          if (!r.units.some(u => u.id === gal.id)) { fell = true; ok(!r.units.some(u => u.id === 600), "lasten går under när den anfallande galären faller"); }
        }
      }
    }
  }
}
ok(cases > 0, "ingen karta med kust hittades");
ok(beside70 > 0, "v70: inget fall");
ok(wet65 > 0, "v65: inget fall från vattnet");
if (bad) { console.log(`galär: ${bad} fel`); process.exit(1); }
console.log(`galär: OK (${cases} kartor)`);
