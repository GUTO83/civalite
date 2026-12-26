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
3. **Minnesläcka (rättad i v0.691, 2026-12-22):** `drawUnits` tog bort `shown.pieces` ur scenen men släppte inte geometrierna (`dispose`).
   KBDT med hela kartan synlig: ca 1 300 nya geometrier per omritning, 0,1 → 1,3 GB på 120 omritningar. Spelet kunde därför bli segare ju
   längre sidan var öppen.

### Förslag, i ordning (inga regler eller utseenden ändras, ingen ny regelversion)
1. Täta läckan: `shown.pieces.traverse(o => o.geometry?.dispose())` när de gamla pjäserna tas bort i `drawUnits`. **Gjort i v0.691.**
   Prov med ett litet spel, 20 omritningar: 214 geometrier hela tiden (förut 403 → 4 183), och bilden var identisk pixel för pixel.
2. Spara flodernas former mellan omritningar och räkna bara om rutor som ändrats (och deras grannar). Inte provat.
3. Kör databasanrop samtidigt där de inte beror på varandra, och kontrollera inloggningen utan anrop om det går.
   **Steg 1 gjort i v0.692 (2026-12-22):** spel och spelare hämtas i ett anrop (`loadGame`), samtidigt som kontot (`loadEarly`, `takeGame`);
   sex anrop i rad blev fyra steg. Före: median 0,60 s, p75 0,99 s, p95 3,2 s (1 709 POST av alla slag, dygnet före 2026-12-22 kl. 03).
   Kvar, inte beslutat: steg 2 inloggningen utan anrop (en spärrad inloggning kan gälla tills den löper ut), steg 3 spara draget och
   händelserna i en databasfunktion (allt eller inget; bara samtidigt räcker inte, då kan händelser loggas för nekade drag).

### Så mättes det
- Servern: Supabase-loggarna, `function_edge_logs`, `execution_time_ms` för POST. Drag skildes från hämtningar på
  `request.headers.content_length` > 36 (ungefärligt). 950 drag före och 689 efter 2026-12-20 kl. 04.48.
- Webbläsaren: huvudlös Chrome (swiftshader) med egen provsida (se "Provbilder" i lage.md), spelens riktiga `state`, tiden för `showGame`, och
  `renderer.info.memory.geometries` och `performance.memory` för minnet. Nya rutor härmades genom att ta bort rutor ur `explored`.
  Bromsningen: `Emulation.setCPUThrottlingRate` 4 via CDP, en grov motsvarighet till en mobil. Profilen: `Profiler` via CDP.
- Inte mätt: en riktig mobil, grafikkortets tid och nätet.

## Hackig bild på iPhone 16, 2026-12-22 (v0.735–0.736)
Mätt med spelens riktiga `state` i huvudlös Chrome (402 x 874, processorn bromsad 4 gånger), inte på en iPhone.
Tiderna är javascript per bild och varierar mellan körningar; anrop och trianglar är exakta.

| | KBDT: ritanrop, trianglar, tid | UXAQ: ritanrop, trianglar, tid |
|---|---|---|
| v0.649 | 2 187, 194 000 | 1 685, 376 000 |
| v0.693 | 2 312, 198 000 | 1 688, 381 000 |
| v0.696 (öken, fält, vatten) | 2 314, 340 000 | 1 689, 456 000 |
| v0.735 (även kullar, v0.728) | 2 370, 386 000, 64–82 ms | 1 776, 559 000, 39–45 ms |
| v0.736 (utan skuggor) | 481, 255 000, 29 ms | 408, 324 000, 19 ms |

Kvar om det ändå hackar: glesare trianglar i vatten, öken och fält (provbild först). Färre bilder per sekund när inget händer provades i
v0.244 och togs bort av Gustaf i v0.259 (grafik.md).

## Fasta skuggor, 2026-12-23 (v0.787)
Påhittat stort spel (7 boningar, 8 utvinningar, 8 enheter) i huvudlös Chrome, 430 x 800, grafiken räknad av processorn (swiftshader): tiderna går bara att
jämföra med varandra. Ritanropen är exakta. Inte mätt på en iPhone.

| | Ritanrop per bild | Tid per bild |
|---|---|---|
| Utan skuggor (v0.736–0.786) | 495 | 107 ms |
| Fasta, PCFSoft | 495 | 145 ms |
| Fasta, VSM (valt) | 495 | 127 ms |

Sedan v0.790 kastar även stillastående enheter skugga: skuggorna ritas om en gång när en enhet börjar röra sig och en gång när den står igen.

Hackar det på mobilen: sänk `sun.shadow.mapSize` (2048), eller stäng av med `renderer.shadowMap.enabled = false` i scene.js.

## Hack när nya rutor upptäcks, 2026-12-23 (v0.798)
Hela kartan byggs om när en ny ruta syns. Påhittat stort spel (792 rutor) i huvudlös Chrome, bara att jämföra inbördes, inte mätt på en iPhone:

| | Bygga om vyn | Första bilden, med skuggorna |
|---|---|---|
| v0.786 (utan skuggor) | 910 ms | 122 ms |
| v0.797 | 885 ms | 503 ms |
| v0.798 | 395 ms | 507 ms |

Varje punkt på rutornas ytor räknas nu ut en gång (`addSurface`) och senaste punkten i fåran sparas (`channelAt`); ytorna är bit för bit desamma. Kvar om det ännu
hackar: bygg bara om de rutor som ändrats, och skjut upp skuggornas omritning tills enheten står still.

## Mjuka övergångar mellan terräng, 2026-12-23 (v0.804)
Samma prov som ovan (792 rutor, huvudlös Chrome, bara att jämföra inbördes): ritanropen oförändrade (827), trianglarna 286 000 → 317 000, bygga om vyn cirka 480 → 570 ms.

## Hack när kameran flyttas, 2026-12-24 (v0.856)
Gustaf: spelplanen hackade på mobilen när kameran flyttades, det flöt bättre förr. Mätt i huvudlös Chrome (393 x 760, processorn bromsad 4 gånger, stor
karta med allt upptäckt, 4 boningar), inte på en iPhone. Trianglarna är exakta, tiderna ungefärliga.

| | Javascript per bild, kameran rör sig | Trianglar per bild |
|---|---|---|
| v0.798 | 12 ms | 721 000 |
| v0.823 (före den välvda kartan) | 13 ms | 1 275 000 |
| v0.824 (välvd karta) | 15 ms | 1 980 000 |
| v0.836–0.855 (den lilla globen) | 35–49 ms | 1 979 000 |
| v0.856 | 22–23 ms | 382 000 |

1. **Den lilla globen** räknades om punkt för punkt i varje bild när kameran rörde sig, cirka 20 ms. Nu raka talfält och vinklar ur tabell, och varannan bild i rörelse: cirka 5 ms.
2. **Fält och öken, vatten, kullar, berg och vägar** var var sin yta över hela kartan, som ritades även utanför bild och två gånger nära skarven. Nu block om `CELL` (`hillMesh` i
   terrain.js), så att bara det i bild ritas. Ritanropen 134 → 146. Nio vyer jämförda med v0.855: samma bild.

Kvar om det ännu hackar: träden och gränslinjerna i block, eller skuggornas upplösning.

## Kärror och båtar, 2026-12-26 (v0.934)
Varje sort är en form i ett anrop (InstancedMesh) hur många de än är, och de kastar ingen riktig skugga (då måste skuggorna ritas om i varje bild). Huvudlös Chrome, två färder: ritanropen 216 → 219,
trianglarna 170 900 → 171 500, uträkningen cirka 0,003 ms per bild. Inte mätt på en iPhone.

## Hackigt steg mellan land och kanot, 2026-12-26 (v0.943)
Gustaf: krigaren som går ut i en kanot hackar. Spelat upp i huvudlös Chrome (stor karta med allt upptäckt, processorn bromsad 4 gånger, grafiken räknad av processorn), inte på en
iPhone. v0.926 gav samma hack som v0.942, så kärrorna och båtarna var inte orsaken.
1. **Animationen hoppade fram.** Skuggorna ritas om i den första bilden, och den långa bilden åt upp tiden: kanoten var färdigvuxen direkt, och ibland hela steget borta. En bildruta räknas nu
   som högst 50 ms (`MAX_FRAME` i palette.js, `tween` och `setAfloat`).
2. **Storleken hoppade** 1,17 → 1,4 redan på land. Nu mjukt under steget (`resize` i animate.js).
3. **Dunklet** räknades om för hela kartan efter varje drag, cirka 450 ms. Nu bara rutor som ändrats (`setFog`); färgerna jämförda med en full omräkning, inga skillnader. Uppehållet när steget är
   klart: cirka 600 → 140–310 ms.

Kvar: upptäcker steget nya rutor byggs hela kartan om (cirka 1,2 s i samma prov) när enheten har kommit fram, och skuggornas omritning när den börjar gå.
