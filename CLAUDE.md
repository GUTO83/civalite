# Civalite – anteckningar för Claude

Struktur, terräng, driftsättning i detalj och nästa steg: README.md (läs bara det avsnitt som behövs).

## Om projektet
- Enklare Civilization i webbläsaren: 2–6 spelare, asynkront, 3D lågpoly (three.js). Ägare: Gustaf
  (GitHub GUTO83). Spelet: https://guto83.github.io/civalite/ (Pages från main, ingen byggprocess).
- Server: Supabase-projektet `civalite` (ref `pmyzfnsfdtaeftpbchpc`), Edge Function `game`. Tabellerna
  är låsta (RLS utan policies); bara funktionen läser och skriver. Varje enhet loggar in anonymt och kopplas
  till ett spelarkonto (spelarnamn + fyrsiffrig kod, tabellerna accounts och account_sessions).
- Reglerna är delade i moduler (v0.912): listan i src/shared/game.js säger vad som ligger var. En modul använder bara dem som står före den i listan
  (tests/moduler.mjs); servern, webbläsaren och testerna hämtar allt från game.js. Filerna måste ligga direkt i src/shared/ för att komma med till servern.
- Servern bestämmer allt och skickar bara spelarens vy; reglerna i `src/shared/` är samma kod på
  servern och i webbläsaren; grafiken i `src/client/render/`.

## Arbetssätt (Gustafs önskemål)
- Svenska i svar, kod-kommentarer, commits och spelets texter.
- Händelser i ett spel anges i rundor (`turn`), inte i klocktid (Gustafs önskemål 2026-12-21).
- Små steg; fråga när beslutet är hans; föreslå nästa steg i stället för att börja på dem.
- Modell och ansträngning (Gustafs beslut 2026-12-22): innan arbetet med en uppgift börjar, skriv en rad med vad som ska göras och
  vilken modell och ansträngning som passar. Är den inställda för svag ELLER onödigt stark: stanna och vänta på Gustafs svar
  (han byter själv i appen). Passar den: kör direkt.
  Sonnet: utseende, texter, knappar, animationer, tydliga fel. Opus: regelversioner, strid, kartgenerering, svåra fel, prestanda.
- Spara förbrukning: korta svar, skriv inte ut hela filer, få skärmbilder, inga extra prov i
  Node/jsdom vid små ändringar i utseende och text.
  Inga skärmbilder (huvudlös Chrome) om Gustaf inte ber om det, utom bildförslagen när grafik ändras (se Grafik nedan).
  Läs smala utdrag (grep/sed -n) i stället för hela filer; vänta in Actions i samma kommando som pushen.
  En chatt per funktion: lämna över via docs/lage.md när en funktion är klar.
  Vid överlämning: ge Gustaf startmeningen till nästa chatt, med skrivrättighet (Gustafs önskemål 2026-12-22): "Lägg till repot
  GUTO83/civalite med skrivrättighet (push). Läs CLAUDE.md och avsnittet "Börja här" i docs/lage.md."
- Sjösättning (Gustafs beslut 2026-12-02): när testerna går igenom läggs ändringen direkt på main
  utan att fråga. Räkna upp versionen (`id="version"` i index.html, v0.196 → v0.197 …) i varje
  commit, vänta in GitHub Actions (`gh run list`) och säg vilken version som ska synas.
  Radering av data och annat som inte går att ångra: fråga först.
- Grafik (Gustafs beslut 2026-12-22): visa alltid ett bildförslag och vänta på hans ja innan en ändring i grafiken läggs på main,
  även små ändringar. Gäller före regeln om sjösättning utan att fråga.
- Regelversion (Gustafs beslut 2026-12-09): allt går till main, även regeländringar, men en regeländring som
  skulle störa pågående spel gäller bara spel med ny regelversion. Koden för version 1–110 är borttagen (v0.910); 111 är grunden. Höj `RULES_VERSION` i src/shared/rules.js
  (skriv vad versionen innebär i kommentaren där) och skydda det nya med `rulesAtLeast(state, N)`; äldre spel
  behåller sin version och spelar vidare som förut. Testa båda versionerna. Ändringar som inte påverkar
  pågående spel (utseende, texter, gränssnitt, nya tabeller och serveranrop) behöver ingen ny version.
- Commits: `git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit`, push med
  `git -c push.negotiate=true push`, med sessionens attributionsrader.
- Skicka aldrig serverkoden genom chatten (den läggs upp av GitHub Action vid push).

## Test
- `sh tests/kor-alla.sh` – skriver bara ut fel och en slutrad (`-v` för allt).
- `deno check supabase/functions/game/index.ts` när servern ändrats (om deno finns).

## Beslut (docs/beslut/ – läs bara filen för området; nya beslut skrivs där)
spel (server, lobby, start, civilisationer, uppspelning, hastighet) · karta · boningar (gränser,
mat, produktion) · enheter (förflyttning, arbetare, vägar) · strid · forskning · grafik ·
granssnitt (kamera, klick, knappar) · regelversioner (historik 1–114)
