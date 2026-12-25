// Skrift och Bibliotek (Gustafs beslut 2026-12-25): +2 forskning per runda i boningen
import assert from "node:assert/strict";
import { createGame, foundCity, setCityBuild, endTurn, playerView, researchPerRound, cityResearch } from "../src/shared/game.js";
import { availableTechs, eraTechs, techCost, techRequires } from "../src/shared/techs.js";
import { buildingShort } from "../src/client/unitinfo.js";

const stone = eraTechs("stone"), known = [...stone, "bronzeworking"];
assert.ok(!availableTechs(stone).includes("writing"));          // inte före Bronssmide
assert.ok(availableTechs(known).includes("writing"));
assert.deepEqual(techRequires("writing"), ["bronzeworking"]);
assert.equal(techCost("writing"), 90);

const start = techs => {
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 12 });
  st = foundCity(st, 0, st.units.find(u => u.owner === 0 && u.type === "settler").id).state;
  return { ...st, techs: [techs, st.techs[1]] };
};
const build = st => setCityBuild(st, 0, st.cities[0].id, "library").state;
assert.throws(() => build(start(known)), /Kräver Skrift/);

// klar i boningen: forskningen ökar med 2, i boningens del och i summan, och i poängen när rundan går
let st = build(start([...known, "writing"]));
const round = s => endTurn(endTurn(s, 0).state, 1).state;
const before = researchPerRound(st.cities, 0, 1, 0);
st = round({ ...st, cities: st.cities.map(c => ({ ...c, production: 100 })) });
const city = st.cities[0];
assert.deepEqual(city.buildings, ["library"]);
assert.equal(city.build, null);
assert.equal(researchPerRound(st.cities, 0, 1, 0), before + 2);
assert.equal(cityResearch(city, 1, 0).buildings, 2);
assert.equal(cityResearch(city, 1, 0).total, before + 2);
assert.throws(() => build(st), /har redan bibliotek/);
const points = s => round({ ...s, research: [{ tech: "masonry", points: 0 }, s.research[1]] }).research[0].points;
assert.equal(points(st) - points({ ...st, cities: st.cities.map(({ buildings, ...c }) => c) }), 2);
// inte gånger hastigheten, och byråkratin drar som vanligt; summan av boningarna är hela forskningen
assert.equal(cityResearch({ ...city, size: 1 }, 1.4, 0).total, 3.4);
const two = [{ ...city, size: 2 }, { ...city, id: 99, size: 3, buildings: [] }];
assert.equal(researchPerRound(two, 0, 1, 1), cityResearch(two[0], 1, 1).total + cityResearch(two[1], 1, 1).total);
assert.equal(buildingShort("library", playerView(st, 0), 0), "+2 forskning per runda");
console.log("bibliotek: bad 0");
