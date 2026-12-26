# Strid: hälsa, anfall, distans, förskansning

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Hälsa (Gustafs beslut): enheter som kan strida har `maxHp` och `strength` i UNIT_TYPES (krigare
  10 och 3); civila (nybyggare, arbetare) har ingen. `unit.hp` (saknas = full, `unitHp`). Andra ser
  hälsan (Gustafs beslut 2026-12-03, ersätter att den var dold; playerView skickar `hp`). Tre rutor
  vertikalt bredvid alla stridande figurer, egna och andras, visar hälsan i
  tredjedelar: tre gröna, två gula, en röd (`addHealthBar`; en bild som alltid vänder sig mot kameran,
  på figurens mittaxel och förskjuten åt höger i bilden, ritad ovanpå allt: syns från alla håll).
- Strid (Gustafs beslut, src/shared/combat.js): anfall på granne-ruta (serveråtgärd `attack`), tar
  resten av förflyttningen. Båda tar skada: BASE_DAMAGE 3 × √(styrkekvot) åt försvararen och 3 / √
  åt anfallaren, ±1 slump (bestämd av servern: kartans seed + `state.combats`). Skadad figur slåss
  sämre (styrka × (0,5 + 0,5 × hälsa/max)). Försvararen får rutans `defense` (kulle +25 %, skog +25 %,
  flod +25 %; Claudes förslag). 0 i hälsa = död; dör försvararen går anfallaren in. Civila på rutan
  förstörs. Boningar kan inte anfallas än. Läkning (Gustafs beslut): figur som inte rört sig/anfallit
  läker `HEAL` 1 per runda, `HEAL_HOME` 2 inom egen gräns (`acted`). Klienten: röda rutor man kan
  anfalla; väljer man anfall öppnas anfallsrutan (Gustafs önskemål, src/client/attackwindow.js):
  båda sidornas stridsstyrka och vad den består av (grundstyrka, hälsa, terräng, flod,
  förskansning), en delad stapel med styrkeförhållandet och en bedömning (stor fördel … stor
  nackdel); knapparna centrerade längst ned. Tabellen "Sannolikt utfall" (skada och chans att falla)
  är borttagen (Gustafs beslut 2026-12-03). Siffrorna från `predictAttack` i combat.js (samma regler och slump som servern; fiendens
  hälsa syns). Esc/tryck utanför/Avbryt stänger. Sedan utfall, meddelande om
  resultatet; anfall spelas upp för den som såg det: anfallaren och den anfallne ställs ut, anfallaren
  gör utfallet (bågskytten skjuter), den som faller sjunker ned i marken och anfallaren går in om den
  gjorde det; de som står kvar syns resten av uppspelningen med hälsan de har nu (`showAttack` i
  gameview.js; tidigare visades bara texten – rättat 2026-12-03).
- Närstrid och distans (Gustafs beslut): bågskytten (`archer`, kräver Jakt, kostar 14, närstrid 2 → 1 från v0.185 (Gustafs beslut 2026-12-05),
  distans 3, hälsa 10, `requires`/`rangedStrength`/`range` i UNIT_TYPES) gör distansanfall: skjuter
  på en fiende inom räckvidd 2 och tar själv ingen skada, bara försvararen skadas; går inte in på
  rutan om fienden faller och skjuter bara på figurer som kan strida (civila klarar sig). På 2 rutors
  avstånd krävs fri sikt: en ruta med `blocksSight` (kulle, skog – Gustafs beslut; berg – Claudes
  tillägg) emellan begränsar till 1 ruta; ligger målet snett räcker det att en av de två rutorna
  emellan är fri (Claudes tolkning). Anfallen försvarar den sig med närstridsstyrkan.
  `hasLineOfSight`/`attackProblem`/`attackTargets` i combat.js. Klienten: bågen lyfts och siktar och en pil flyger i en
  båge till målet (`shoot` i animate.js, `makeArrow`, `archer` i motions.js); anfallsrutan säger
  "Skjuta?", "tar ingen skada" och bedömer skottets verkan.
- Förskansning (Gustafs beslut): figurer som kan strida kan förskansa sig (serveråtgärd `fortify`,
  `startFortify` i unitstate.js). Det tar figurens tur (förflyttningen går åt) och blir klart när ägaren
  avslutar turen (`unit.fortify` "pending" → "done"; Claudes tolkning av "tar en tur"). Förskansad
  figur får +`FORTIFY_BONUS` (25 %) i styrka när den försvarar sig, utöver terrängens (`defenseBonus`
  i combat.js), och en sköld i spelarens färg som svävar och vrider sig ovanför den – syns för alla
  (`fortified` i andras vy; att någon just börjat syns inte). Bryts när figuren går eller anfaller.
  Knapp "Förskansa" i figurpanelen; anfallsbekräftelsen och rutinfon visar förskansningen.
- Fields of Fallda (ett tidigare spel) används inte som stridssystem; strid blir Civ-lik med HP.
- Gustafs beslut 2026-12-04: för att få anfalla en annan spelares enhet (stridande eller civil) i närstrid måste ens figur ha kunnat
  gå in på rutan om enheten inte stått där (samma förflyttningsregler: poängen räcker, eller första steget med alla poäng, eller
  extrasteget längs flod/väg; `attackProblem` i combat.js). Distansanfall (bågskytt) påverkas inte (Claudes tolkning).
- Gustafs beslut 2026-12-04: förskansningen träder i kraft (och skölden syns) först när ägarens nästa tur börjar, inte när hen avslutar turen.
- Gustafs beslut 2026-12-04: en stridande figur kan gå in i en annan spelares boning där ingen av ägarens enheter står (som sista
  steg, enligt vanliga förflyttningsregler; civila kan inte). Spelaren väljer då "Ta över" (boningen blir ens egen, namn och
  storlek kvar, bygget nollställs) eller "Rasera" (boningen försvinner, ruiner återstår: `state.ruins`, syns på utforskade
  rutor). `applyMove(..., choice)`, `capture` i reachableTiles. Den förra ägarens enheter med boningen som hemboning förlorar
  den; förra ägaren får en ruta ("England har tagit över/raserat Rom!"). Vinner man ett närstridsanfall mot en boning går man in
  direkt (Gustafs beslut 2026-12-04, ersätter Claudes förslag om ett eget drag). Bågskytten går inte in.
- Gustafs beslut 2026-12-04 (v0.150, ersätter knapparna "Anfall och ta över"/"Anfall och rasera"): valet att ta över eller rasera
  görs först när boningen intagits, inte i anfallsrutan. Anfallsrutan har bara "Anfall". Faller försvararen går figuren in och
  boningen väntar på valet (`state.pendingCapture { seat, tile }`, i vyn `pendingCapture { q, r }`); en ruta "Du har intagit X!"
  med "Ta över" och "Rasera" (ingen Avbryt) visas direkt och igen tills valet är gjort. Servern tar inte emot andra drag och
  turen kan inte avslutas förrän spelaren valt (serveråtgärd `choose_capture`, `chooseCapture` i conquest.js; Claudes lösning).
  Den förra ägaren får rutan när valet är gjort. Att gå in i en tom boning frågar som förut innan figuren går.
- Gustafs beslut 2026-12-04: enheter i andra spelares boningar kan anfallas. En boning försvarar som ett fält: ingen bonus för
  terrängen eller en flod på boningens ruta (förskansning gäller). Kommande: byggnaden pallisad (trämur) ska ge försvar.
- Gustafs beslut 2026-12-05 (v0.161): stridande figurer kan förstöra andra spelares förädlingar. Figuren står på den förädlade rutan och
  trycker "Förstör förädlingen" (`pillage`/`pillageProblem` i raze.js, serveråtgärd `pillage`); förädlingen försvinner och ägarens
  boning förlorar resursen. Inom ägarens gräns → Krig, annars → Fientlig (blir aldrig bättre; varningsrutan visas först om relationen
  blir sämre, `pillageRelationRisks`). Claudes val: tar figurens tur, bara andras förädlingar (inte vägar), ägaren får en ruta
  ("X har förstört en förädling (vete) hos dig!"), och vyn visar vems en förädlad ruta är (`map.improvementOwners`).
- Gustafs beslut 2026-12-05 (v0.165): anfall mot en ruta med bara civila figurer (arbetare, nybyggare) visar ingen anfallsruta ("Förstöra?");
  anfallet sker direkt när man klickar. Varningen om krig/fientlighet visas fortfarande först när relationen blir sämre.
- Gustafs beslut 2026-12-05 (v0.182): en förstörd förädling lämnar ruiner – några utbrända svarta stockar och rök som stiger
  (`makePillageRuins` i models.js, `state.pillaged`, i vyn `map.pillaged` på utforskade rutor). Resursen finns kvar som om den aldrig
  förädlats (räknas inte till boningen) och arbetare kan förädla den igen; då försvinner ruinerna (även om en boning grundas där).
- Gustafs beslut 2026-12-05 (v0.185): bågskyttens närstridsstyrka (den den försvarar sig med) sänks från 2 till 1 (`strength` i UNIT_TYPES);
  distansstyrkan 3 och räckvidden 2 är oförändrade. (Flintyxan gäller bara krigare.)
- Gustafs beslut 2026-12-05 (v0.186): en bågskytt som står på en kulle når 2 rutor åt alla håll oavsett terräng emellan och på målrutan;
  bara ett berg emellan stoppar (`blocksSightFromHill` i terrain.js, `hasLineOfSight` i combat.js; snett mål: det räcker att en av de
  två rutorna emellan är fri från berg, som förut). Annars gäller fri sikt som förut (kulle, skog, berg emellan begränsar till 1 ruta).
- Gustafs beslut 2026-12-05 (v0.189): pallisaden ger +50 % i försvar (`WALL_DEFENSE` i combat.js) för den som försvarar sig i boningen;
  läggs till förskansningen (+25 %). Träfästningen fungerar som pallisaden och ger samma +50 % på sin ruta (läggs till terrängens
  bonus; gäller den som står där). Anfallsrutan visar "Pallisad +50 %" / "Träfästning +50 %". Inte när figuren själv anfaller.
- Gustafs beslut 2026-12-05 (v0.194, ändrar läkningen): en figur som inte gjort något under turen läker +3 på en egen boning
  (`HEAL_CITY`), +2 inom egen gräns (`HEAL_HOME`) och utanför egen gräns bara om den är förskansad, då +1 (`HEAL`).
- Gustafs önskemål 2026-12-06 (v0.204): i uppspelningen av ett anfall mot en egen figur står skadan den tog (även när den föll)
  och skadan den gav anfallaren, t.ex. "… anföll din krigare – den tog 3 i skada, anfallaren tog 2" (`dealtDamage` i replayFor).
- Gustafs önskemål 2026-12-06 (v0.205, ändrar ovan): andra ser också en påbörjad förskansning, som ett dammoln (`fortifying` i vyn); bonusen och skölden först när den är klar.
- Gustafs önskemål 2026-12-06 (v0.216): efter ett anfall kan figuren inte ta extrasteget längs floden eller vägen. Samma rättning för alla handlingar som tar turen (förskansa, förädla, bygga väg eller träfästning, utrusta): de sätter `riverStep`.
- Gustafs önskemål 2026-12-07 (v0.240, ändrar v0.161 och v0.177): att förstöra en utvinning eller en bro tar en hel runda. Figuren
  bränner (`unit.raze` { kind: "improvement" | "bridge", tile }; i andras vy `razing`) och det försvinner när ägarens nästa tur
  börjar (`razeDone` i endTurn). Anfalls figuren innan dess (närstrid eller distans) avbryts förstörelsen (`applyAttack`,
  `razeStopped` i anfallet). Under tiden håller figuren en brinnande fackla i stället för vapnet och vevar med den (`addTorch` i
  models.js, rörelsen "raze" i motions.js), synligt för alla som ser figuren. Claudes val: relationen blir sämre redan när
  förstörelsen börjar; utvinningens ägare får en ruta både då ("… har börjat bränna en utvinning …") och när den är förstörd
  (serverns uppspelning tar med spelarens eget senaste turslut, eftersom förstörelsen kan bli klar där).
- Gustafs önskemål 2026-12-07 (v0.241): förskansningen tar fortfarande en tur och gäller när ägarens nästa tur börjar. Anfalls
  figuren innan dess (närstrid eller distans) avbryts den (`fortify` "pending" tas bort i `applyAttack`, `fortifyStopped` i
  anfallet; uppspelningen säger "förskansningen avbröts"). En färdig förskansning står kvar när figuren anfalls.
- Gustafs önskemål 2026-12-10 (v0.297): läkningen sänks – +2 på en egen boning, +1 inom egen gräns (förut +3 och +2); förskansad
  utanför gränsen läker +1 som förut. Regelversion 4 (`healAmounts`, `HEAL_CITY_4`, `HEAL_HOME_4`); spel med version 1–3 behåller +3/+2.
- Gustafs önskemål 2026-12-12 (v0.341): blir man anfallen utanför sin gräns (relationen blir eller är fientlig) får man en notis:
  "Du har blivit anfallen av Kina (Test1)." och "Relationen är nu fientlig." (`hostileTo` i anfallets händelse, typen `attacked`).
  Inte vid krig (anfall inom gränsen ger krigsförklaringens notis).
- Gustafs önskemål 2026-12-12 (v0.343): blir det krig av ett drag får den andra en notis: "Kina (Test1) har gått in inom din gräns."
  (`intruded` i förflyttningen) eller "Du har blivit anfallen av Kina (Test1) inom din gräns." (`warTo` i anfallet), båda med
  "Relationen är nu krig." Bara när relationen blir krig, inte när den redan var det.
- Gustafs önskemål 2026-12-12 (v0.344, regelversion 12): kontrollzonen gäller redan i det drag som gör relationen till krig. Utan
  fri passage (eller allians) gäller den andras zon för steg till eller från en ruta inom dennes gräns, även vid Neutral/Vänlig.
  (Fientlig uppstår bara genom anfall, och efter ett anfall går figuren inte vidare.) Version 11: zonen gällde först nästa drag.
- Gustafs önskemål 2026-12-12 (v0.345, regelversion 13): står man i en fientlig spelares kontrollzon (Fientlig eller Krig) kan man
  inte gå in på en annan ruta i samma zon. Ut ur zonen går som vanligt. Den andras figur kan anfallas om förflyttningen räcker
  (`attackAt` i reachableTiles), även om rutan ligger i en annan figurs zon. Version 12: steget gick men tog all förflyttning.
  Från version 13 gäller zonen bara vid Fientlig eller Krig (Gustaf: "jag kan ha tänkt fel" om version 12).
- Gustafs önskemål 2026-12-12 (v0.356, regelversion 16): ett steg in på en ruta i en fientlig kontrollzon (Fientlig eller Krig) tar
  all förflyttning – både utifrån och från en annan ruta i zonen. Står man i zonen kan man alltså ta ett steg (även till en annan
  zonruta) och sedan inget mer. Ut ur zonen som vanligt; anfall om förflyttningen räcker. Version 13–15: zon till zon gick inte alls.
- Gustafs önskemål 2026-12-12 (v0.357): notisen "Du har blivit anfallen av …" kommer bara när anfallet gör relationen fientlig, inte när den redan var det.
- Gustafs önskemål 2026-12-13 (v0.359, regelversion 17): läkning per runda för en figur som stått still: egen boning +2, inom egen
  gräns +1, utanför 0 – och förskansad +1 utöver det (alltså 3, 2 och 1). Version 4–16: förskansning gav bara något utanför gränsen.
- Gustafs önskemål 2026-12-13 (v0.360, regelversion 18): en figur på en kulle kan bara beskjutas från rutan bredvid – om inte
  bågskytten själv står på en kulle (då räckvidd 2 som vanligt, med fri sikt). Version 17: räckvidd 2 om sikten var fri.
- Gustafs önskemål 2026-12-13 (v0.384, regelversion 20): att inta någons boning (gå in i den och ta över eller rasera) är krig, även en allierads eller med fri passage. Varning innan (moveRelationRisks) och den andra får notisen om krig. Version 19: bara gränsen avgjorde.
- Gustafs önskemål 2026-12-13 (v0.385, regelversion 21): raseras en boning förstörs också dess utvinningar (de som gav sin resurs till den); rutorna får ruiner som när en utvinning bränns. Den förra ägaren får veta det i rutan om raseringen. Tas boningen över står utvinningarna kvar.
- Gustafs önskemål 2026-12-13 (v0.386, regelversion 22): tas en boning över (eller raseras) upphör de resurser den gav till den förra
  ägarens utrustning (t.ex. flintyxa), broar och träfästningar, som om ägaren återkallat dem: de räknar ned 3 rundor hos den förra
  ägaren och försvinner. Pågående bygge av bro/träfästning med boningens trä avbryts; byggda enheters anspråk släpps. Utvinningarna
  följer med en övertagen boning. Den nya ägarens boning belastas aldrig av den förra ägarens anspråk (gäller bokföringen i alla spel).
- Gustafs önskemål 2026-12-13 (v0.387, regelversion 23): ett steg in i en fientlig kontrollzon utifrån kostar som vanligt, så man kan
  anfalla figuren om förflyttningen räcker – men samma tur går man inte vidare till en annan ruta i zonen. Står figuren i zonen när
  turen börjar kan den ta ett steg till en annan zonruta, sedan inget mer. Ut ur zonen som vanligt. Version 16–22: steget in tog allt.
- Gustafs beslut 2026-12-14 (v0.411): en stridande enhet i kanot (på kustvatten eller sjö) försvarar sig med −50 % (`CANOE_DEFENSE`
  i combat.js, läggs till de andra försvarsbonusarna); anfallsrutan visar "I kanot −50 %". Anfall från kanoten (även skott): −50 % (`CANOE_ATTACK`, Gustafs beslut 2026-12-14, v0.412).
- Gustafs beslut 2026-12-14 (v0.442, regelversion 27): den som försvarar en boning som står på en flod får +25 %
  (`RIVER_CITY_DEFENSE`, `riverCity` i combat.js); anfallsrutan visar "Boning vid flod +25 %". Äldre spel: ingen bonus.
- Gustafs beslut 2026-12-14 (v0.443, regelversion 27 – inga sådana spel fanns): mot distansanfall ger floden ingen försvarsbonus,
  varken på en flodruta ("Flod") eller i en boning vid floden ("Boning vid flod") (`riverHelps` i combat.js).
- Gustafs önskemål 2026-12-15 (v0.453, sett i GPA9): en stridande figur kan förskansa sig även när poängen är slut, om extrasteget
  längs flod eller väg är oanvänt och den kan ta det (`canStillStep`: inte `riverStep`, inte `viaRiver === false`, minst en ruta att
  gå till). Förskansningen spärrar extrasteget. Claudes val: ingen ny regelversion (lättar bara en spärr, gäller även pågående spel).
- Gustafs önskemål 2026-12-15 (v0.455): efter ett anfall får anfallaren ett besked överst (6 s, mörk ruta i stället för felens röda,
  `.gamemsg.info`): "Din krigare anföll: bågskytt tog 4 i skada (och föll). Din krigare tog 2." Distansanfall: "sköt". Servern skickar
  `attackOutcome` med svaret på draget (bara när en stridande enhet anfölls).
- Gustafs önskemål 2026-12-15 (v0.462): anfallsrutan visar anfallarens avdrag som en egen rad, t.ex. "I kanot −50 %" (förut syntes
  bara "Anfaller · ingen försvarsbonus" och styrkan halverades utan förklaring).
- Gustafs önskemål 2026-12-15 (v0.468, ersätter beskedet i v0.455 som låg ovanpå det vanliga): skadan fienden tog står i samma besked
  som efter varje eget anfall, t.ex. "Din figur tog 3 i skada, fiendens krigare tog 4 i skada och står kvar." (eller "och föll").
- Gustafs beslut 2026-12-15 (v0.469, regelversion 31): en boning på en kulle ger försvararen kullens försvarsbonus (+25 %, raden
  "Kulle" i anfallsrutan), utöver boning vid flod, pallisad och förskansning. Förut räknades boningens ruta alltid som ett fält.
  Andra terränger under en boning (t.ex. skog) räknas fortfarande som fält (Claudes tolkning).
- Gustafs beslut 2026-12-15 (v0.470, regelversion 32): ingen slump i striderna – skadan är alltid den väntade, avrundad
  (`damageSpread` i combat.js; samma i förhandsbeskedet). Version 31 och äldre: ±DAMAGE_SPREAD.
- Gustafs beslut 2026-12-15 (v0.476, regelversion 34, ändrar v0.470): slumpen tillbaka men nedtonad – skadan blir den väntade i
  60 % av fallen och 1 mindre eller 1 mer med 20 % chans vardera (`damageRolls`, `DAMAGE_SWING` i combat.js; samma i
  förhandsbeskedets sannolikheter). Förut ±1 med en tredjedel var. Version 32–33: ingen slump; 1–31: som förut.
- Gustafs beslut 2026-12-15 (v0.488): krigare och bågskyttar får +1 styrka (bågskyttar även +1 distansstyrka) när ägaren är i
  tidiga antiken eller senare (`eraStrength` i equipment.js; Bronssmide, alltså regelversion 36 och senare – ingen ny version, ingen i
  AA5T/PH2M är där än). Syns i styrkemärket, figurens ruta och anfallsrutans Grundstyrka; vyn har allas era (`eras`).
- Gustafs beslut 2026-12-16 (v0.493, regelversion 37): en enhet till häst (krigare eller bågskytt) får +25 % när striden står på
  fält, tundra eller öken, alltså på försvararens ruta – både när ryttaren försvarar sig där och när den anfaller (även skjuter)
  en enhet där. Floden spelar ingen roll. Raden "Till häst på öppen mark +25 %" i anfallsrutan (`horseOpen` i combat.js).
  Claudes tolkning: en boning på ett fält räknas också som fält.
- Gustafs beslut 2026-12-16 (v0.507, regelversion 39): en figur som förskansar sig på en av ägarens boningar är förskansad direkt
  (sköld och +25 % med en gång, `fortifiesAtOnce` i unitstate.js). Utanför ägarens boningar som förut: klar när ägarens nästa tur börjar.
  AA5T och PH2M lyftes från 38 till 39 samma dag (Gustafs beslut).
- Fel rättat 2026-12-17 (v0.514, sett i SHBN): anfall ut på vattnet (fiende i kanot) markerades inte i webbläsaren, eftersom anfallsrutorna räknades utan spelarens teknologier (att gå ut på vattnet kräver Kanotbygge). Nu samma värld som för förflyttningen. Servern tillät anfallet hela tiden.
- Gustafs beslut 2026-12-17 (v0.529): sjöenheter (galären) kan inte förskansa sig (`fortifyProblem`); knappen syns inte. Ingen ny regelversion: ingen galär var förskansad.
- Gustafs beslut 2026-12-18 (v0.556, regelversion 53): en sjöenhet i en egen hamn läker +2 per runda (som en landenhet på en egen
  boning), och alla enheter läker inom en vänligt sinnad eller allierad spelares gräns som inom den egna (+1, förskansad +2).
  Lasten ombord i hamnen läker som inom gränsen (+1; Claudes val). Andras hamnar och boningar ger bara gränsens läkning.
- Gustafs önskemål 2026-12-19 (v0.585): raden "Anfaller – ingen försvarsbonus" borttagen ur anfallsrutan (svårtolkad). Anfallarens egna
  avdrag (t.ex. i kanot) och "Skjuter – tar ingen skada" visas som förut.
- Gustafs önskemål 2026-12-19 (v0.586): beskedet efter ett eget anfall nämner enhetens sort ("Din krigare tog 3 i skada …", "Din krigare
  föll i striden") i stället för "Din figur".
- Gustafs önskemål 2026-12-19 (v0.610): förstörda fästningar och broar syns kvar som lämningar utan egenskaper och resursåtgång
  (`state.wrecks`, i vyn `map.wrecks` på utforskade rutor). Träfästning: samma modell svartbränd, med luckor och nedfallna stockar; stenfästning: raserade
  murar och nedfallna block; bro (trä och sten): vägen och brofästena kvar, resten löper ned i vattnet, ingen båt. Claudes val: lämningen försvinner när en ny
  fästning eller bro står klar där eller en boning anläggs, den står i rutans rubrik, och en återkallad fästning eller bro försvinner helt som förut
  (materialet tas hem). Ingen ny regelversion; sådant som förstörts före v0.610 har ingen lämning.
- Gustafs beslut 2026-12-19 (v0.625, regelversion 59): en enhet läker inte alls inom gränsen till en spelare den är fientlig eller i krig med,
  inte heller förskansad (försvarsbonusen är kvar). Neutral gräns och ingens mark: förskansad +1 som förut. Version 58 och äldre: som förut.
- Fel rättat 2026-12-19 (v0.626): anfallsrutan räknade inte med +1 styrka för krigare och bågskyttar från tidiga antiken (`eras` skickas nu till
  `predictAttack`). Bara visningen var fel, striden räknades rätt.
- Gustafs beslut 2026-12-19 (v0.634, regelversion 60): pallisad och ringmur (hette stenmur, namnet bytt i alla spel) har hälsa, 10 och 20
  (`city.wallHp`), som en blå stapel till vänster om boningen. Så länge muren står kan ingen annan gå in i boningen, och varje anfall mot den
  (närstrid, skott, även tom boning) träffar muren (`wallTarget`, `predictWall`), se v0.635 nedan. Styrka (`wallStrength`): pallisad 3 i
  stenåldern och 4 när ägaren är i tidiga antiken, ringmur 4. Reparation i boningens produktion (`REPAIRS`, `repair_palisade`,
  `repair_stonewall`): samma kostnad som att bygga, ingen ny resurs. Går inte turen efter ett anfall (`city.wallHit`, släpps när ägaren avslutar sin
  tur); en pågående reparation står still den rundan. Claudes val: full kostnad oavsett skada; kulle och flod ger muren
  bonus; en nedslagen mur (0) står kvar som ruin utan skydd och kan repareras, även av den som intar boningen; hälsan syns för alla.
  Version 59 och äldre: muren ger +50 % som förut. Fästningar (på rutor utan boning) är oförändrade.
- Gustafs beslut 2026-12-19 (v0.635, ändrar v0.634; fortfarande regelversion 60, inget spel hann skapas): ett anfall (närstrid eller skott) träffar
  både muren och försvararen i samma anfall, var för sig. Muren ger försvararen +50 % så länge den har hälsa, och skadar aldrig anfallaren;
  försvararen slår tillbaka som vanligt. Utan försvarare tar anfallaren ingen skada. Claudes val: skyddet räknas efter hur muren stod när anfallet
  började; faller försvararen men inte muren går ingen in och civila klarar sig; faller båda i samma närstridsanfall går anfallaren in som förut.
- Gustafs beslut 2026-12-19 (v0.638, regelversion 62): en mur som repareras får hälsa drag för drag: dragets produktion som andel av hela
  byggkostnaden, gånger full hälsa (`repairWall`). Claudes tolkning: klar när muren är hel, så kostnaden följer skadan (ändrar "full kostnad oavsett
  skada"); hela hälsopoäng, resten sparas till nästa drag; det som lagats finns kvar om man byter bygge. C5TQ lyft från 61 till 62 samma dag.
- Gustafs beslut 2026-12-20 (v0.662, regelversion 69): har boningen anfallits sedan ägarens förra tur går det varken att reparera muren eller
  bygga en ny som ersätter den, även när muren redan var nedslagen (`wallWaits`; `city.wallHit` sätts vid alla anfall mot en boning med mur,
  även en ruin). Claudes val: en pågående ny mur står still den rundan, som reparationen; samma spärr när muren skadats men står; en boning som
  aldrig haft mur får börja bygga en som förut. Version 68: bara reparationen spärrades, och bara när muren själv tog skada.
- Gustafs beslut 2026-12-20 (v0.664, regelversion 71): bågskyttarna var för starka: distansstyrkan 2 i stenåldern och 3 från tidiga antiken
  (`rangedStrength71` plus eran), förut 3 och 4. Närstridsstyrkan (1 och 2), räckvidden och skotten mot murar räknas som förut, men med den nya
  styrkan. Även bågskyttar till häst. UXAQ och KBDT lyftes från 70 till 71 samma dag.
- Gustafs önskemål 2026-12-20 (v0.665): en förstörd hamn syns kvar som lämning, som broarna: kajens mitt har rasat, sjöboden är svedd, bryggan är
  av och plankor flyter i vattnet (`makeHarborWreck`; `state.wrecks[i].harbor` = landrutan bryggan gick ut från). Inga egenskaper; rutans rubrik
  säger "Förstörd hamn", vägen dit ligger kvar, och lämningen försvinner när en ny hamn byggs på rutan. Ingen ny regelversion; hamnar som
  förstörts före v0.665 har ingen lämning.
- Gustafs beslut 2026-12-21 (v0.673, regelversion 73): skepp (galären) får inte avdraget −50 % i anfall och försvar som landenheter på vattnet
  (`inCanoe` i combat.js), och ett skepp som anfaller en landenhet på vattnet tar ingen skada (`shipUnharmed`; anfallsrutan: "Mot en båt – tar
  ingen skada"). Skepp mot skepp som förut. Landenheters avdrag heter "På vatten" i anfallsrutan i alla spel (förut "I kanot").
- Gustafs beslut 2026-12-21 (v0.674, regelversion 74): kontrollzonen gäller bara mellan samma slags enheter (`sameZoc`): skepp påverkas inte av
  landenheters zon, och landenheter (även i kanot eller båt) inte av skeppens. Gäller både förflyttningen och markeringen av zonen.
- Gustafs beslut 2026-12-21 (v0.675, regelversion 75): har boningen anfallits sedan ägarens förra tur går det inte heller att börja bygga en
  träpallisad eller ringmur där ingen mur står (`wallWaits`; `city.wallHit` sätts vid alla anfall mot boningen, även utan mur). Ett pågående
  murbygge står still den rundan, som tidigare.
- Gustafs beslut 2026-12-21 (v0.680, regelversion 78): en landenhet utan distansanfall (krigare, spjutman), även i båt, kan inte anfalla ett
  skepp (`attackProblem`). Bågskyttar och skepp kan det som förut.
- Gustafs beslut 2026-12-22 (v0.740, regelversion 82): en landenhet ombord på ett skepp läker inte alls, inte heller i egen hamn; den måste gå i
  land. Ändrar lastens +1 från version 53. Skeppet läker som förut. Lasten går fortfarande under med skeppet (Gustaf har frågat, ingen ändring).
- Gustafs beslut 2026-12-22 (v0.741, regelversion 83): inte heller en landenhet på en vattenruta (kanot, eka) läker, inte ens i egen hamn. Den
  kan inte heller förskansa sig, vilket gällde redan sedan 2026-12-17 i alla spel (`fortifyProblem`).
- Gustafs beslut 2026-12-22 (v0.742, regelversion 84): en galär med en bågskytt ombord kan skjuta på upp till två rutors håll med
  bågskyttens
  distansstyrka (`shooterAt`, `deckArcher` i combat.js; tests/dackskytt.mjs). Mot en enhet på vattnet på rutan bredvid
  väljer man i anfallsrutan: Galären anfaller (närstrid, egen styrka, förvalt) eller Bågskytten skjuter (`deckChoice`; v0.744). På land bredvid
  skjuter alltid bågskytten, för dit kan galären inte gå. Claudes val: bågskyttens hälsa räknas, inget avdrag för vattnet och ingen ryttarbonus ombord; vanliga regler
  för fri sikt och kullar; galären tar ingen skada; skottet tar både galärens och bågskyttens förflyttning; även murar kan beskjutas. Galären försvarar sig med sin egen styrka.
- Gustafs beslut 2026-12-22 (v0.745, regelversion 84): en galär med en krigare eller spjutman ombord kan anfalla land på rutan bredvid. Enheten
  på däck strider med sin egen styrka och hälsa och sina bonusar som på land, men −25 % ("Från galär", `DECK_ATTACK`; i kanot −50 %); galärens
  styrka räknas inte (`landerAt`). Som från kanot: enheten tar skadan, går i land om fienden faller, och behöver alla sina poäng. Claudes val:
  galären tar ingen skada och klarar sig om enheten faller, behöver minst 1 poäng och har 0 kvar efteråt; murar och boningar går att anfalla.
  Mål på vattnet anfaller galären själv, som förut.
- Gustafs beslut 2026-12-22 (v0.748, regelversion 85): galärens hälsa är 15 (förut 10). Sparas på enheten (`unit.maxHp`) när den byggs, så gamla
  galärer behåller 10. Lyfts ett spel till 85 ska dess galärer få `maxHp` 15 och 5 mer i `hp` i samma fråga.
- Gustafs beslut 2026-12-22 (v0.750, regelversion 86): en bågskytt kan döda arbetare och bosättare med distansanfall (förut träffade skott bara
  stridande enheter och murar). Claudes val: de dör alltid av ett skott, som i närstrid; står en stridande enhet på rutan tar den skottet och de
  civila klarar sig, även om den faller; bakom en mur som står träffas muren; bågskytten går inte in på rutan; gäller även bågskytten på galärens
  däck. Som i närstrid visas ingen anfallsruta, bara varningen om relationen blir sämre.
- Gustafs önskemål 2026-12-23 (v0.809, ändrar v0.529): arbetare, bosättare och sjöenheter kan "Vila": som förskansning (samma `unit.fortify` och
  serveråtgärd, tar turen, bryts när enheten går eller börjar arbeta, galären läker som förskansad) men utan försvarsbonus (`onlyRests`, `isResting`).
  Landenheter på vattenrutor kan varken förskansa sig eller vila. Claudes val: ingen sköld (den betyder försvarsbonus) och inget dammoln; ingen ny
  regelversion (bara ett nytt val, gäller även pågående spel).
- Gustafs beslut 2026-12-25 (v0.871, regelversion 101): fästningar har samma egenskaper som murarna i boningar: träfästningen som pallisaden (hälsa 10,
  styrka 3, 4 från tidiga antiken), stenfästningen som ringmuren (20, 4). `fortWall` gör fästningen till en boning med bara muren, så att murens
  funktioner gäller båda; `forts[ruta].hp` (bara när den är skadad) och `.hit`. Ett anfall träffar fästningen och försvararen var för sig, murbräckan gör
  dubbel skada, och ingen annan spelare (inte heller allierade) kommer in så länge den står. Nedslagen (0): ruin utan skydd, håller kvar sin resurs.
  Reparation: en arbetare på den egna fästningen (`startRepair`, `repair_fort`), förbrukas inte, ingen ny resurs, står still rundan efter ett anfall.
  Claudes val: från grunden tar det 3 rundor som att bygga, mindre skada går fortare; den som gått in i en ruin kan bränna den men inte ta över den; en
  anfallen fästning kan inte heller ersättas samma runda. Version 100 och äldre: bara +50 % försvar.
- Gustafs beslut 2026-12-25 (v0.886, regelversion 105): krigaren får +25 % när den anfaller en spjutman (`antiSpear` i combat.js), inte när den försvarar sig. Raden
  "Mot spjutman" i anfallsrutan. Läggs ihop med de andra bonusarna. Gäller även från galär och till häst (Claudes val; spjutmannen har kvar sina +50 % mot häst).
  Prov: tests/spjutbonus.mjs.
- Gustafs beslut 2026-12-25 (v0.887, regelversion 106, ändrar v0.886): krigarens +25 % mot spjutmän gäller i alla strider, även när den försvarar sig.
  Skadan avrundas, så bonusen ändrar utfallet i ungefär hälften av fallen; +50 % erbjöds, men han behöll 25 %.
- Gustafs beslut 2026-12-25 (v0.888, regelversion 107, Claudes förslag efter cirka 37 000 simulerade slag med spelets regler): balansering av landenheterna.
  1) Spjutmannen: styrka 5 (förut 4) och kostnad 24 (förut 32; `strength107`, `cost107`, `buildCost`). 2) Krigarens +25 % mot spjutmän gäller bara till fots.
  3) Bågskytten får inget +1 på skotten i tidiga antiken (2, förut 3); i närstrid som förut. 4) Decimalen i den väntade skadan är chansen till en poäng till (2,6 ger 3 i
  60 % av fallen, annars 2; `damageOdds`), även mot murar; sedan ±1 med 20 % som förut. Förut åt avrundningen upp bonusarna: +1 styrka gav 52 % i en jämn duell, nu 81 %.
  Vinst för samma produktion i tidiga antiken, 106 → 107: krigare mot spjutman 100 → 77 %, spjutman mot ryttare 13 → 93 %, ryttare mot bågskytt 72 → 88 %, bågskytt mot
  spjutman 100 → 68 %, bågskytt mot krigare 81 → 58 % (±12 procentenheter). Krigare och bågskyttar tillsammans är starkast. Stenåldern är nästan oförändrad; bågskytten är
  svag där (31 % mot krigare). Häst och koppar räknades som 5 produktion. Prov: tests/balans.mjs.
- Gustafs beslut 2026-12-25 (v0.895, regelversion 108): öknen tar 1 i hälsa av en enhet som står där när ägaren avslutar sin tur (`desertHurts`, `DESERT_DAMAGE`,
  i `endTurn`), och ingen läker där. Vid 0 dör den. Undantag: förskansad (eller vilande) inom egen gräns och stilla under turen får den +1 i stället för +2. Arbetare och
  bosättare har ingen hälsa och påverkas inte. Claudes val: en väns eller allierads gräns räknas som den egna, som vid all läkning; en egen boning på öken skyddar.
  Ägaren ser det först i nästa uppspelning, i samma rad som andras drag (`showDesert`; händelsen ligger i det egna turslutet, `payload.desert`). Andra spelare får ingen ruta.
  Prov: tests/lakning.mjs och tests/oppna-spel.mjs.
- Gustafs beslut 2026-12-25 (v0.897, regelversion 109): samma sak för galärer på hav (`seaHurts`, `hazardFor`): −1 i hälsa när ägaren avslutar sin tur, ingen läkning, vid 0
  sjunker den; vilande inom egen gräns +1. Kustvatten och sjöar räknas inte. Claudes val: en egen hamn skyddar, lasten rörs inte så länge galären flyter men går under med den
  (som i strid), och landenheter i kanot påverkas inte. Rutan i uppspelningen: "Din galär förlorade 1 i hälsa på havet" eller "Din galär sjönk på havet med en bosättare ombord".
- **Hopliten** (Gustafs beslut 2026-12-25, v0.901, regelversion 110): Greklands egen enhet. En grekisk spjutman vars kopparvapen är klara är en hoplit och har
  +1 i styrka till, alltså 7 mot andras 6. Försvinner kopparn blir den spjutman igen. I övrigt räknas den som spjutman (+50 % mot häst, krigarens +25 % mot den);
  `type` är oförändrad. Spel före version 110: som förut.
- **Civilisationernas egna enheter** (Gustafs beslut 2026-12-25, v0.902): en tabell, `CIV_UNITS` i src/shared/civunits.js, med en rad per enhet: civilisation, grundenhet,
  utrustning (eller ingen), regelversion, extra styrka, namn och figur. Hopliten är första raden. `ownKind` (vad enheten är nu), `ownUnitFor` (vad den kan bli), `unitName` och
  `theUnit` i unitnames.js tar spelet eller vyn; händelser i loggen har sorten i `kind` (`eventUnit`), så att uppspelningen visar rätt figur och namn även när enheten fallit.
  Särskilda förmågor behöver egen kod, och boningens bygglista visar grundenhetens namn. Inga ändrade regler.
- Rättat 2026-12-25 (v0.910): galärens eget anfall räknades med −50 % (avdraget för landenheter på vattnet) i själva striden, fast det togs bort i regelversion 73 och
  anfallsrutan visade full styrka. Nu stämmer striden med rutan. Gäller alla spel; inget pågående spel hade en galär. Prov: tests/kanot.mjs.
- **Enheternas tabell** (Gustafs önskemål 2026-12-25, v0.911): enheterna ligger i src/shared/units.js och koden frågar efter fält, aldrig efter en viss typ. Bonusar mot vissa
  fiender är `bonuses` (`foeBonuses` i combat.js ersätter `antiHorse` och `antiSpear`), även för civilisationernas egna enheter. Fälten beskrivs överst i units.js. En ny
  enhet är en rad där, dess plats i `BUILDABLE`, en figur och en ny regelversion. tests/enheter.mjs provar en påhittad enhet och stoppar villkor på en viss typ. Inga ändrade regler.
- Gustafs beslut 2026-12-26 (v0.916, regelversion 113): krigaren till fots får +50 % mot spjutmän (förut +25 %). Hans tanke med spjutmannen: stark mot ryttare, svag
  mot krigare till fots. Simulerade dueller en mot en på fält i tidiga antiken, så ofta vinner spjutmannen: mot krigare 50 → 24 %, mot ryttare 95 % som förut.
  Hopliten (7) hamnar under en krigare med koppar (7,5). Inte vald: spjutmannen 4 i styrka och +100 % mot häst (svagare även mot bågskyttar och murar).
- Gustafs beslut 2026-12-26 (v0.951, regelversion 115): en skillnad i styrka märks tydligare i skadan. Väntad skada är 3 × styrkeförhållandet upphöjt till 0,75 (förut 0,5, alltså
  roten; `DAMAGE_POWER` i combat.js), även mot murar och fästningar. Slumpen är som förut. Orsak: två spjutmän gav 3 och tog 4 mot en krigare med koppar i skog (WR75, runda 68).
  Inte valt: exponenten 1, eller halverad slump. Simulerade dueller i tidiga antiken, 114 → 115: spjutman mot krigare 26 → 13 %, spjutman mot ryttare 93 → 99 %, krigare med koppar
  mot krigare 80 → 89 %, anfall mot likadan enhet i skog 30 → 14 %. Bieffekt: bågskytten blir mycket svagare, även med två fria skott först (mot spjutman 88 → 30 %, mot krigare
  99 → 84 %). Prov: tests/skada.mjs.
- Gustafs beslut 2026-12-26 (v0.952, regelversion 116): skott räknas med roten igen, som före 115 (`shot` i `expectedDamage`), även mot murar, så att bågskytten inte blir svagare
  av den brantare skadan. Skottets styrka är kvar på 2; att höja den till 3 föreslogs och drogs tillbaka, eftersom det hade tagit tillbaka sänkningen i 107. Vinst efter två fria skott,
  114 / 115 / 116: mot krigare 99 / 84 / 92 %, krigare med koppar 85 / 28 / 53 %, spjutman 88 / 30 / 54 %, ryttare 87 / 31 / 49 %. Prov: tests/skada.mjs.
