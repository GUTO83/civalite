# Prestanda

## Analys 2026-12-20 (v0.665): "en sekund eller två innan spelet registrerar"

**Utfall:** Gustaf provade samma sak på mobilen med 5G och det gick tillräckligt bra; han tror att det främst var ett långsamt wifi.
Nätet ingår inte i mätningarna nedan. Inget är ändrat i koden, åtgärderna nedan är bara förslag. Prova alltid ett annat nät först.

Inte orsaken: dagens ändringar (v0.650–0.665). v0.649 gav samma tider, både i webbläsaren och på servern.

### Vad väntan består av

| Del | Tid | När |
|---|---|---|
| Servern (Edge Function `game`) | median 0,49 s, p75 0,72 s, p95 1,3 s (v0.649 och äldre: 0,48 / 0,66 / 1,2) | varje drag och knapptryck |
| Kartan ritas om (`buildTerrain`) | ca 0,3 s, 1,15 s med processorn bromsad 4 gånger | bara när `exploredKey` ändras: nya rutor, resurser, förädlingar, vägar, boningar |
| Enheter och boningar (`drawUnits`) | ca 0,01 s, 0,05 s bromsad (UXAQ, 9 enheter och 3 boningar); ca 0,07 s obromsad (KBDT, 18 enheter och 11 boningar) | varje drag |
| Nätet | inte mätt | varje drag |

1. **Kartan:** allt ritas om även när en enda ruta tillkommer. Cirka två tredjedelar av `buildTerrain` är `channelAt` i terrain.js (flodernas form,
   räknas per hörn på alla flodrutor). Märks mest på stora kartor som utforskas.
2. **Servern:** minst sex anrop i följd per drag: `auth.getUser`, `accountFor`, `games`, `game_players`, spara `games`, spara `game_events`
   (fler vid avslutad tur). Funktionen svarar från eu-central-1 (Frankfurt), databasen ligger i eu-north-1 (Stockholm). Enstaka anrop tar
   flera sekunder, troligen kallstart efter en paus eller en ny version (inte bekräftat).
3. **Minnesläcka (bekräftad, äldre än v0.649):** `drawUnits` tar bort `shown.pieces` ur scenen men släpper inte geometrierna (`dispose`).
   KBDT med hela kartan synlig: ca 1 300 nya geometrier per omritning, 0,1 → 1,3 GB på 120 omritningar. Spelet kan därför bli segare ju
   längre sidan är öppen. Tills det är rättat: ladda om sidan.

### Förslag, i ordning (inga regler eller utseenden ändras, ingen ny regelversion)
1. Täta läckan: `shown.pieces.traverse(o => o.geometry?.dispose())` när de gamla pjäserna tas bort i `drawUnits`. Provat i en kopia:
   192 geometrier i stället för över 11 000, och dragen tog lika lång tid. Utseendet är inte kontrollerat efteråt.
2. Spara flodernas former mellan omritningar och räkna bara om rutor som ändrats (och deras grannar). Inte provat.
3. Kör databasanrop samtidigt där de inte beror på varandra, och kontrollera inloggningen utan anrop om det går. Inte provat.

### Så mättes det
- Servern: Supabase-loggarna, `function_edge_logs`, `execution_time_ms` för POST. Drag skildes från hämtningar på
  `request.headers.content_length` > 36 (ungefärligt). 950 drag före och 689 efter 2026-12-20 kl. 04.48.
- Webbläsaren: huvudlös Chrome (swiftshader) med egen provsida (se "Provbilder" i lage.md), spelens riktiga `state`, tiden för `showGame`, och
  `renderer.info.memory.geometries` och `performance.memory` för minnet. Nya rutor härmades genom att ta bort rutor ur `explored`.
  Bromsningen: `Emulation.setCPUThrottlingRate` 4 via CDP, en grov motsvarighet till en mobil. Profilen: `Profiler` via CDP.
- Inte mätt: en riktig mobil, grafikkortets tid och nätet.
