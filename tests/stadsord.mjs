// "Boning" visas som "stad" när ägaren är i tidiga antiken (Gustafs beslut 2026-12-19, src/client/words.js)
import assert from "node:assert/strict";
import { cityWords, placeText, useCityWords } from "../src/client/words.js";
import { createGame, foundCity, playerView } from "../src/shared/game.js";
import { TECHS } from "../src/shared/techs.js";
for (const [a, b] of [
  ["Boningen räknas redan som väg", "Staden räknas redan som väg"],
  ["Enhetens hemboning. Boningens namn", "Enhetens hemstad. Stadens namn"],
  ["inom en egen bonings gräns", "inom en egen stads gräns"],
  ["• Knyt samman boningarna, alla dina boningar, boningarnas", "• Knyt samman städerna, alla dina städer, städernas"],
  ["Hemboningen har", "Hemstaden har"], ["Örnboningen och besvärjelse", "Örnboningen och besvärjelse"],
]) assert.equal(cityWords(a), b);
assert.equal(cityWords("Boning · Min Boning (1) växer", ["Min Boning (1)", "Rom"]), "Stad · Min Boning (1) växer");

// ägarens era avgör, inte läsarens (Gustafs beslut 2026-12-19)
{
  const shown = t => cityWords(t).replaceAll("\u2060", "");   // läsare i antiken: hela sidan byts
  useCityWords(["stone", "ancient", "stone"], 0);   // läsare i stenåldern
  assert.equal(placeText("Boning, Rom", 1), "Stad, Rom");
  assert.equal(placeText("boningen", 2).replaceAll("\u2060", ""), "boningen");
  assert.equal(shown(placeText("boningen blir din", 2)), "boningen blir din");
  assert.equal(shown(placeText("boningen blir din", 1)), "staden blir din");
  assert.equal(placeText("boningen", null), "boningen");
}
// automatiska namn följer ägarens era i vyn, för alla; tillståndet behåller namnet
{
  let st = createGame({ settings: { shape: "pangea", size: "small", players: 2 }, seed: 7100 });
  for (const s of [0, 1]) st = foundCity({ ...st, currentSeat: s }, s, st.units.find(u => u.owner === s && u.type === "settler").id).state;
  st = { ...st, cities: st.cities.map((c, k) => ({ ...c, name: `Boning ${11 + k}` })), explored: st.explored.map(() => st.map.terrain.map((_, i) => i)),
    techs: [st.techs[0], Object.keys(TECHS)] };
  for (const s of [0, 1]) {
    const v = playerView(st, s);
    assert.deepEqual(v.eras.map(e => e === "stone"), [true, false]);
    assert.deepEqual(v.cities.map(c => [c.owner, c.name]), [[0, "Boning 11"], [1, "Stad 12"]]);
  }
}
// projekten byter namn från samma era (2026-12-22)
assert.equal(cityWords("Samla mat, Byäldste tänker"), "Odla mat, De vise filosoferar");
console.log("stadsord: OK");
