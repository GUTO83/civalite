# Kartan: terräng, floder, resurser, sikt

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Kartan: rektangel som går runt öster–väster (som Civ), inte över polerna. Liten 18×12,
  Mellan 28×17, Stor 36×22 (se beslut 2026-12-09 nedan). Form: Pangea. Is vid polerna (går inte att passera).
- Terräng i `src/shared/terrain.js`: hav, sjö, berg, is, kulle, tundra, skog, fält, plus floder
  (tillägg). Floder rinner genom all land utom berg (Gustafs beslut; `rivers: false` på berget),
  även kullar och is, och mynnar i hav och sjöar. Genom en kulle skär floden en dalgång med grön
  botten (`riverLines`/`valleyAt` i render/terrain.js; sammanhängande kullar med flod delas finare);
  pjäser står på markens verkliga höjd (`terrain.standAt`). Höjd, fukt och temperatur styr placeringen. Floder och sjöar ger färskvatten
  (`hasFreshWater`), floder +1 mat, +1 rörelse, +25 % försvar (försvar används när strid finns).
- Resurser i `src/shared/resources.js` (som terrain.js, en rad per resurs): Trä (all skog, `always`:
  följer terrängen, sparas inte i kartan, kommer utöver en utströdd resurs, ingen modell), Vete
  (fält), Vilt (skog, tundra), Sten (kulle), Flinta (kulle, tundra), Fisk (hav/sjö vid kusten) –
  Gustaf lägger till fler. Resurser ger ingen extra mat/produktion på rutan (Gustafs beslut), bara
  förrådet när rutan förädlats. `revealedBy` (Gustafs beslut): teknologin som både visar resursen på
  kartan och låter arbetare förädla den (playerView döljer den, improveProblem nekar). Teknologier
  i `src/shared/techs.js` (name, cost, requires). Alla har Träarbete från början (`START_TECHS`,
  `state.techs` per spelare; äldre spel via `playerTechs`). Forskas fram (Gustafs beslut; namn och
  kostnad Claudes förslag): Jakt 8 → Vilt, Fiske 8 → Fisk, Jordbruk 10 → Vete, Flintarbete 10 →
  Flinta (alla kräver Träarbete). Stenhuggning → Sten finns men `available: false` (kommer senare),
  så Sten är dold. Trä kräver Träarbete. Kartgeneratorn strör ut
  dem (`map.resources`, egen slump från kartans seed). `tileResources(map, i, techs)` ger alla resurser på en ruta. Syns på utforskade rutor, i rutinfon och som
  en liten modell uppe till vänster på rutan (former i render/resources.js).
- Sikt (Gustafs beslut 2026-12-18, regelversion 49): pjäser ser `UNIT_SIGHT` = 2 rutor, boningar `SIGHT` = 3. Tidigare
  (version 48 och äldre) såg pjäser och boningar `SIGHT` = 3 rutor åt alla håll. SHBN, AA5T och PH2M lyftes till 49 samma natt. Utforskat men inte
  synligt just nu ligger i dunkel (`setFog` i render/terrain.js, mörkare och blåare ton; över havet
  ett mörkt lager). Andras pjäser och boningar syns bara inom sikt (playerView).
- Vatten (Gustafs beslut 2026-12-03): vattenrutor är vanliga, täta terrängrutor (inget genomskinligt
  vatten över dem), bara lite nedsjunkna jämfört med land (`WATER_TOP` 0,24 mot land 0,3 i terrain.js)
  och med rutnät som andra rutor. Färger (look i terrain.js): hav mörkblått, kustvatten (havsruta intill
  land) klarblått, sjöar ljusblått. Havsytan i scene.js syns bara utanför kartan, i det djupa havets färg.
  Färskvatten finns också på rutor intill en flod, precis som intill en sjö (`hasFreshWater`).
- Gustafs beslut 2026-12-04: ny resurs Hästar (`horse`) på fält och tundra (andel 0,06, Claudes förslag), syns med den nya
  teknologin Hästtämjning (`horsetaming`, kostnad 10, kräver Jakt; först hette den Ridning). Förädlad ruta: en rund hage med vattentråg.
- Gustafs beslut 2026-12-05 (v0.154): flinta dubbelt så vanlig – chansen på kullar och tundra från 0,08 till 0,16 (`place` i
  resources.js; på kullar prövas sten först). Gäller nya spel; sparade spel har redan sin karta.
- Gustafs beslut 2026-12-05 (v0.163): andras boningar och deras gränser syns på alla utforskade rutor, även i dunklet utom sikt (playerView
  filtrerar på utforskat i stället för synligt). Boningen visas som den är nu (namn, storlek, område, byggnader). Pjäser syns
  fortfarande bara inom sikt.
- Gustafs önskemål 2026-12-09 (v0.256): ny terrängtyp kustvatten (`coast` i terrain.js): havet närmast land, ljusare och
  grundare blått. Sjöar påverkas inte. Claudes val: is räknas inte som land. Tills vidare samma egenskaper som hav (fisk
  kan finnas där); egna egenskaper kommer. Bara nya kartor (kartversion 4); pågående spel behåller sitt hav.
- Gustafs önskemål 2026-12-09 (v0.274): ny terrängtyp öken (`desert`): som fält (gå 1) men ger ingen mat eller produktion.
  Claudes val: hamnar på den torraste marken i varma trakter (fuktighet 0–0,14, temperatur 0,55–1; ungefär 7 % av
  landet), sandfärgad utan dekor, ingen startruta. Bara nya kartor (kartversion 5).
- Gustafs önskemål 2026-12-09 (v0.281): fortfarande bara Pangea, men mer variation mellan kartorna. Varje karta slumpar
  kontinentens läge i nord–syd, hur avlång och vriden den är, kustens flikighet (brusets skala och styrka, hur brant
  landet sluttar), en förvrängning av formen, 2–5 halvöar eller vikar och andelen land (ungefär 34–48 % av kartan).
  Kartversion 6; pågående spel behåller sina kartor.
- Gustafs beslut 2026-12-09 (v0.287): kartstorleken bestämmer hur många spelare som får plats – liten 18 × 12 högst 2,
  mellan 28 × 17 (förr 24 × 15) högst 4, stor 36 × 22 (förr 30 × 18) högst 6 (`maxPlayers` i `MAP_SIZES`, kontrolleras i
  `checkSettings`). Två nya spelarfärger (grön, orange) för plats 5 och 6. Pågående spel påverkas inte (kartan sparas när spelet startar).
- Gustafs önskemål 2026-12-10 (v0.302): något färre berg och mindre öken. Berg från höjd 0,945 (förut 0,93), öken vid fukt under
  0,115 (förut 0,14). Andel av landet på 36 provkartor: öken 5,7 → 4,7 %, berg 5,2 → 4,0 %. Gäller bara nya kartor (kartan sparas i
  spelet), så ingen ny regelversion.
- Gustafs önskemål 2026-12-18 (v0.568): alla utströdda resurser ovanligare, andelarna i resources.js sänkta med en tredjedel (Claudes val
  av mängd); trä följer skogen som förut. Mellanstor Pangea: i snitt 38 i stället för 56 per karta. Gäller bara nya spel, kartan
  skapas när spelet startar.
- Gustaf 2026-12-18: avvakta med ett minimikrav på startplatserna (Claudes förslag: inom två rutor minst en skog, en kulle eller en
  skog till, och tre fält). Mätt på 300 kartor med tre spelare: 17 % av starterna saknar skog, 7 % både skog och kulle.
- 2026-12-19: kartstorleken Mellanstor (32 × 20) lades till i v0.630 och togs bort igen i v0.631 (Gustaf ångrade sig).
- Gustafs önskemål 2026-12-19 (v0.633): spelarna börjar längre isär. Minsta avstånd i rutor (`startDistance` i `MAP_SIZES`, ersätter `startSpread`):
  liten 11; mellan 16/12/10 för 2/3/4 spelare; stor 20/15/13/11/10 för 2–6. Ryms det inte skapas en annan karta; efter 30 kartor godtas en ruta
  mindre. Platserna söks fram i stället för att slumpas, och bland de bästa väljs den med bäst mark. Gäller nya spel, ingen ny regelversion.
- Gustafs önskemål 2026-12-20 (v0.645): ny form Kontinenter (`continents` i `MAP_SHAPES`), bara på mellan och stor karta (`shapeFits`; på liten är
  valet grått). Två kontinenter, var och en formad som Pangea (`continent()`). Hans svar: spelarna delas jämnt (den största får den som blir
  över), kustväg mellan kontinenterna på ungefär hälften av kartorna (annars minst tre havsrutor, kräver galär), och storleken får skilja sig mycket
  (den minsta minst 25 % av landet). Claudes val: om kustväg finns syns inte i lobbyn; egna minsta startavstånd (mellan 16/10/8, stor
  20/13/11/10/8), eftersom det är trängre när flera delar kontinent. Pangea ger exakt samma kartor som förut. Ingen ny regelversion.
- Gustafs beslut 2026-12-20 (v0.647): Kontinenter ger på stor karta två eller tre kontinenter, slumpmässigt (hälften var); mellan har alltid två.
  Claudes val: varje par har kustväg på ungefär hälften av kartorna (`linkGroups`, kan gå via den tredje), minsta kontinenten av tre får minst
  18 % av landet, och med två spelare på tre kontinenter blir den minsta obebodd. Samma startavstånd som för två kontinenter.
- Gustafs beslut 2026-12-23 (v0.802): en flod som börjar på rutan intill ett berg börjar i stället på berget, det högsta om det finns flera (`makeRivers` i mapgen.js). Floder rinner
  fortfarande aldrig genom berg eller ut i ett bergs källa. Gäller nya kartor; i snitt tre vattenfall per karta. Bergsrutan räknas som flodruta (+1 mat, färskvatten åt grannarna).
