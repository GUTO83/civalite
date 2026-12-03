# Spelet: server, lobby, start, uppspelning, hastighet

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Servern bestämmer allt; webbläsaren får bara spelarens vy (fog of war, ingen seed).
  Optimistisk låsning med `games.version`. Händelser i `game_events` (med vem som såg vad).
- Nytt spel = en lobby utan karta. Värden har plats 1, andra tar lediga platser via kod/länk och
  väljer civilisation (Sverige, England, Ryssland, Rom; unika, ännu utan effekt). Värden startar
  (minst 2); då skapas världen för just de spelarna och startplatserna lottas. Ingen hot-seat.
- Start: en nybyggare och en krigare (grottmänniska med klubba) per spelare.
- Uppspelning av andras drag (det man kunde se) när ens tur börjar, med Hoppa över och
  "▶ Förra rundan".
- Hastighet väljs i "Nytt spel" (`settings.speed`, `GAME_SPEEDS` i game.js): Långsam 0,6, Medel 1,
  Snabb 1,4. Bara Medel går att välja än (`available`). Faktorn multipliceras med produktionen
  (`cityYields(map, city, speedFactor(settings))`), senare även forskning m.m. Mat påverkas inte (än).
  Produktionen avrundas till en decimal. Spel utan `speed` räknas som Medel.
- Lobbyns spelarlista (Gustafs beslut 2026-12-03): ingen numrering och ingen etikett "värd" – värden är
  alltid den som står överst. Etiketten "du" finns kvar.
- Lobbyn utan texterna om hur många platser som är fyllda och utan förklaringen under "Börja spela";
  bara en kort rad om varför knappen är grå (Gustafs beslut 2026-12-03).
