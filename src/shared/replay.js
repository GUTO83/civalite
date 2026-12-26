// Uppspelningen av de andras drag.

// ---- Uppspelning ----

// Vilka av de andras drag en spelare såg, för uppspelningen när det blir hens tur.
// events: händelser i ordning ({ id, seat, type, payload }). Steg spelaren inte såg blir null,
// så att inget utanför synhåll avslöjas; drag där inget steg syntes tas bort.
// Ger [{ id, seat, type: "move", unit: { id, type, owner }, path: [[q, r] | null, …] }
//    | { id, seat, type: "found_city", unitId, city: { id, owner, name, q, r } }
//    | { id, seat, type: "diplomacy", choice, relation }   (bara till den valet gällde)
//    | { id, seat, type: "captured", name, choice }   (bara till den som förlorade boningen)
//    | { id, seat, type: "resigned", kicked? }   (en spelare har gett upp eller kickats)
//    | { id, seat, type: "improved", resource, city, tile }   (egen arbetare har förädlat klart en ruta)
//    | { id, seat, type: "built", city, build, repaired? }   (eget bygge blev klart; build: enhetens eller byggnadens typ)
//    | { id, seat, type: "desert", unit: { id, type, owner }, at, hp, max, sea?, cargo? }   (bara till ägaren: öknen, eller havet (sea), tog 1 i hälsa; hp 0 = död)
//    | { id, seat, type: "stalled", name, build, resource? | attacked? | full? }   (eget bygge står still)
//    | { id, seat, type: "pillaged", resource, at }   (bara till ägaren av den förstörda utvinningen; seat = den som förstörde)
//    | { id, seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), resource, at }     (bara till ägaren: en figur har börjat bränna utvinningen)
//    | { id, seat, type: "attack", attacker, at, defender, civilians, attackerDied, defenderDied, moved, yourDamage?, dealtDamage? }].
export const REPLAY_TYPES = ["move", "found_city", "attack", "diplomacy", "capture", "pillage", "raze", "resign", "end_turn"];
// events kan börja med spelarens eget senaste turslut: där kan en förstörelse hos spelaren ha blivit klar
// (den blir klar när den förstörandes tur börjar, alltså när föregående spelare avslutar sin tur).
export function replayFor(events, seat) {
  const out = [];
  const razedNote = (e, x) => out.push({ id: e.id, seat: e.payload?.nextSeat, type: "pillaged", resource: x.resource, at: x.at });
  for (const e of events) {
    if (e.seat === seat) {
      if (e.type === "end_turn") for (const x of e.payload?.razed ?? []) if (x.kind === "improvement" && x.owner === seat) razedNote(e, x);
      // öknen tog hälsa när spelaren avslutade sin tur: först i uppspelningen, eftersom det hände före de andras drag
      if (e.type === "end_turn") for (const x of e.payload?.desert ?? []) out.push({ id: e.id, seat, type: "desert", unit: { id: x.id, type: x.type, owner: seat, ...(x.kind ? { kind: x.kind } : {}) }, at: x.at, hp: x.hp, max: x.max, ...(x.sea ? { sea: true, cargo: x.cargo ?? [] } : {}) });
      continue;
    }
    if (e.type === "attack") {
      // anfall: den som såg det får veta vad som hände; hälsa visas bara för egna figurer
      const p = e.payload ?? {};
      if (p.captured?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: p.captured.name, choice: p.captured.choice, ...(p.captured.improvements ? { improvements: p.captured.improvements } : {}), ...(p.captured.revoked ? { revoked: p.captured.revoked } : {}) });
      if (p.hostileTo === seat) out.push({ id: e.id, seat: e.seat, type: "attacked" });   // anfallen utanför gränsen: en ruta
      if (p.warTo === seat) out.push({ id: e.id, seat: e.seat, type: "attacked", war: true });   // anfallen inom gränsen: krig
      if (!Array.isArray(p.seenBy) || !p.seenBy.includes(seat)) continue;
      out.push({ id: e.id, seat: e.seat, type: "attack", attacker: p.attacker, at: p.at, defender: p.defender, civilians: p.civilians ?? [],
        attackerDied: p.attackerDied, defenderDied: p.defenderDied, moved: p.moved, ranged: !!p.ranged, ...(p.ship ? { ship: p.ship } : {}), ...(p.wall ? { wall: p.wall } : {}),
        // den anfallnas ägare: skadan den egna figuren tog och skadan den gav anfallaren (Gustafs önskemål 2026-12-06)
        ...(p.defender?.owner === seat ? { yourDamage: p.toDefender, dealtDamage: p.toAttacker, ...(p.razeStopped ? { razeStopped: true } : {}), ...(p.fortifyStopped ? { fortifyStopped: true } : {}) } : {}) });
      continue;
    }
    // turslutet som gav spelaren turen: rutor som spelarens arbetare förädlat klart (en ruta var, Gustafs beslut 2026-12-05)
    if (e.type === "end_turn") {
      const p = e.payload ?? {};
      if (p.nextSeat === seat) for (const x of p.improved ?? []) out.push({ id: e.id, seat: e.seat, type: "improved", resource: x.resource, city: x.city ?? null, tile: x.tile });
      // ett bygge som blev klart: en ruta över boningen (Gustafs önskemål 2026-12-26)
      if (p.nextSeat === seat) for (const x of p.built ?? []) out.push({ id: e.id, seat: e.seat, type: "built", city: x.cityId, build: x.building ?? x.type, ...(x.repaired ? { repaired: true } : {}) });
      // matbrist: en enhet försvann eller boningen krympte (Gustafs beslut 2026-12-06)
      // ett bygge som avbröts när förutsättningen försvann
      if (p.nextSeat === seat) for (const x of p.cancelled ?? []) out.push({ id: e.id, seat: e.seat, type: "cancelled", name: x.name, build: x.build, why: x.why, lost: !!x.lost });
      // ett bygge som står still: en resurs saknas eller boningen har anfallits (Gustafs önskemål 2026-12-22)
      if (p.nextSeat === seat) for (const x of p.stalled ?? []) out.push({ id: e.id, seat: e.seat, type: "stalled", name: x.name, build: x.build, ...(x.attacked ? { attacked: true } : x.full ? { full: true } : { resource: x.resource }) });
      if (p.nextSeat === seat) for (const x of p.starved ?? []) out.push({ id: e.id, seat: e.seat, type: "starved", name: x.name, unitType: x.unitType ?? null, shrank: !!x.shrank });
      // en förstörelse som blev klar: ägaren får veta det (Gustafs önskemål 2026-12-07; den förstörande är nextSeat)
      for (const x of p.razed ?? []) if (x.kind === "improvement" && x.owner === seat) razedNote(e, x);
      continue;
    }
    // en spelare har gett upp: alla andra får veta det (en ruta)
    if (e.type === "resign") { out.push({ id: e.id, seat: e.seat, type: "resigned", ...(e.payload?.kicked ? { kicked: true } : {}) }); continue; }
    // en figur har börjat bränna spelarens utvinning (klart när den förstörandes nästa tur börjar): ägaren får veta det
    if (e.type === "raze") {
      const p = e.payload ?? {};
      if (p.kind === "improvement" && p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), resource: p.resource, at: p.at });
      if ((p.kind === "bridge" || p.kind === "fort" || p.kind === "harbor") && p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), kind: p.kind, at: p.at });
      continue;
    }
    // förstörd förädling (spel från före v0.240, då det skedde direkt): ägaren får veta det (en ruta, spelas inte upp)
    if (e.type === "pillage") {
      const p = e.payload ?? {};
      if (p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "pillaged", resource: p.resource, at: p.at });
      continue;
    }
    // valet efter en vunnen närstrid mot en boning: den förra ägaren får veta det
    if (e.type === "capture") {
      const c = e.payload?.captured;
      if (c?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: c.name, choice: c.choice });
      continue;
    }
    // diplomati riktad till spelaren (förolämpning, krigsförklaring …): visas som en ruta, spelas inte upp
    if (e.type === "diplomacy") {
      const { other, choice, relation, answer, proposal, pending, third } = e.payload ?? {};
      if (other === seat && !proposal) out.push({ id: e.id, seat: e.seat, type: "diplomacy", choice, relation, ...(answer ? { answer } : {}), ...(pending ? { pending } : {}), ...(third != null ? { third } : {}) });
      // gemensamt krig: den tredje får veta vilka två som förklarat krig
      if (third === seat && answer === "accepted") out.push({ id: e.id, seat: e.seat, type: "diplomacy", choice: "jointWar", relation: "war", with: other });
      continue;
    }
    if (e.type === "found_city") {
      const { unitId, city, seenBy } = e.payload ?? {};
      if (city && Array.isArray(seenBy) && seenBy.includes(seat)) out.push({ id: e.id, seat: e.seat, type: "found_city", unitId, city });
      continue;
    }
    if (e.type !== "move") continue;
    const { unit, path, seenBy, captured } = e.payload ?? {};
    // den som förlorade en boning får veta det (en ruta, spelas inte upp)
    if (captured?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: captured.name, choice: captured.choice });
    if (e.payload?.intruded?.includes(seat)) out.push({ id: e.id, seat: e.seat, type: "intruded" });   // in inom gränsen: krig
    if (!Array.isArray(path) || !Array.isArray(seenBy)) continue;
    const seen = path.map((step, i) => (seenBy[i]?.includes(seat) ? step : null));
    if (seen.some(step => step != null)) out.push({ id: e.id, seat: e.seat, type: "move", unit, path: seen });
    // platsbyte: den andra figuren går tillbaka till den förstas ruta
    const sw = e.payload?.swap;
    if (sw && Array.isArray(sw.path) && Array.isArray(sw.seenBy)) {
      const swSeen = sw.path.map((step, i) => (sw.seenBy[i]?.includes(seat) ? step : null));
      if (swSeen.some(step => step != null)) out.push({ id: e.id, seat: e.seat, type: "move", unit: sw.unit, path: swSeen });
    }
  }
  return out;
}
