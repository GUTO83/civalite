# Enheter: förflyttning, arbetare, vägar

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Förflyttning (Gustafs beslut 2026-12-03, ersätter "som Civ 5"): en enhet får bara gå in på en
  ruta om de återstående poängen räcker till rutans kostnad; undantag: med alla poäng kvar får den
  alltid gå in en ruta (annars kunde ingen gå in på skog/kulle med flod, kostnad 3). Animation när enheter går.
- Arbetare (`worker`, "Arbetare" – inte "byggare", för att inte förväxlas med nybyggare): kostar 15,
  civil. Ställs på en ruta med resurs och förädlar den för en resurs (även utanför gränserna, Gustafs beslut
  2026-12-03; inte inom en annan spelares gräns, Claudes förslag; resursen går till hemboningen)
  (`startImprove`, serveråtgärd `improve`); tar `IMPROVE_ROUNDS` (3) rundor. När rutan är förädlad är
  arbetaren förbrukad och försvinner (Gustafs beslut 2026-12-03, ersätter att den inte förbrukades; gäller
  också gårdar när de kommer). Att bygga vägar och broar förbrukar den inte. Går den iväg avbryts arbetet. Förädlade landrutor får ett litet staket. Medan den förädlar svingar
  den hackan med dammoln (`work` i render/motions.js); andra ser det (`working` i vyn, inte vilken resurs). (Kostnad och 3 rundor är
  Claudes förslag.)
- Vägar (Gustafs beslut): teknologin Vägbygge (12, kräver Träarbete) låter arbetare bygga väg på sin
  ruta (serveråtgärd `build_road`, `startRoad`/`roadProblem` i workers.js) på all land man kan gå på,
  även utanför egna gränser. Vid en flod tar vägen stopp; med Brobygge (16, kräver Vägbygge) bygger
  arbetaren en bro på flodrutan ("Bygg bro"; sparas som väg på flodrutan, `BRIDGE_NEEDED` annars),
  som räknas som väg så att vägen fortsätter på andra sidan och man korsar floden utan att stanna
  (Gustafs beslut). Längs floden kostar ett steg som ett vanligt fält, `RIVER_MOVE` = 1, oavsett terräng och
  flodens extra kostnad (Gustafs beslut 2026-12-03, ersätter att det kostade `ROAD_MOVE`); bara om steget följer
  flodens sträckning (`alongRiver`, riktningarna i `map.rivers`) – två flodrutor bredvid varandra som inte
  hänger ihop kostar som vanligt (Gustafs beslut 2026-12-03). Extrasteg (Gustafs beslut 2026-12-04): längs
  floden får figuren ta ett steg till utöver sina poäng, en gång per tur, och det blir det sista steget
  (poängen är då slut). Det går även med 0 poäng kvar om extrasteget inte är använt. Servern sparar
  `unit.riverStep` när det är använt; det nollställs när ägarens tur börjar. Extrasteget går inte efter ett steg in på en
  flodruta utifrån (inte längs floden, inte över en bro): då är figurens förflyttning slut (Gustafs beslut 2026-12-04;
  servern sparar `unit.viaRiver` = false tills turen börjar). Vägar ger också extrasteget (Gustafs beslut 2026-12-04):
  ett steg från väg till väg utöver poängen; floden och vägen delar på samma extrasteg, ett per tur (Claudes tolkning). Att gå in på en väg från en ruta utan väg spärrar inte extrasteget
  (Gustafs beslut 2026-12-04); spärren gäller bara steg in på en flodruta utifrån. Tar
  `ROAD_ROUNDS` (2) rundor, avbryts om arbetaren går. `state.roads` { rutindex: 1 }, syns för alla
  på utforskade rutor (`view.map.roads`), alla får gå på dem. Väg till väg kostar `ROAD_MOVE` (⅓, som
  Civ 4) oavsett terräng; en boning räknas som väg. Förflyttningen hålls i exakta
  tredjedelar och visas som 1⅓ osv. Ritas som grusband från rutans mitt mot grannar med väg/boning,
  med en träbro över floden (render/terrain.js). (Kostnader och 2 rundor: Claudes förslag.)
  Teknologier kan ha `effect` (text om vad de låter en göra) i techs.js.
- Utrustning (Gustafs beslut 2026-12-04, ersätter uppgradering till yxkrigare från 2026-12-03; yxkrigaren finns inte
  längre som enhetstyp): resurser ger inte nya enhetstyper som i Civilization, utan utrustning till stridande figurer
  (`EQUIPMENT` i equipment.js, `equipProblem`/`equipUnit`, serveråtgärd `equip`). Flintyxa: +1 styrka, krigaren, kräver
  Flintarbete och 1 flinta. Häst: +1 förflyttning, krigare och bågskytt ("alla stridande"), kräver 1 hästar och för krigaren
  Hästridning, för bågskytten Skjuta från hästryggen (`equipTech`; Gustafs beslut 2026-12-04).
  En figur kan ha båda. Figuren måste stå inom sin hembonings gräns och hemboningen ha resursen ledig; den tas i anspråk
  (`unit.gear` = { sak: { city, ready, lost? } }) och blir ledig igen om figuren dör. Att utrusta tar figurens tur
  (förskansning bryts) och är klart när ägarens nästa tur börjar. Räcker hembonings resurser inte längre (resursen
  försvinner eller fråntas) börjar en nedräkning på `GEAR_LOSS_ROUNDS` (3) av ägarens turer; sedan försvinner
  utrustningen. Kommer resursen tillbaka innan dess avbryts nedräkningen. Andra spelare ser färdig utrustning.
  Startkrigaren får spelarens första boning som hemboning när den anläggs (`foundCity`; äldre spel: `unitHomeCity`).
  Utseende: krigaren med flintyxa i stället för klubban (`axeWeapon`); med häst sitter figuren på en låg brun häst.
  Styrkan på brickan vid foten räknar med utrustningen. Knappar "Flintyxa (+1 styrka)" och "Häst (+1 förflyttning)"
  med infosymbol (grå med skälet när det inte går); vad figuren har och nedräkningen står i den stora rutan.
- Gustafs beslut 2026-12-04: en arbetare som står inom en annan egen boningsgräns kan överlåtas till den boningen (knapp
  "Överlåt till <namn>", `transferUnit`, serveråtgärd `transfer`). Boningen blir arbetarens hemboning, och resursen från rutor den
  förädlar går dit, även ett påbörjat arbete. Tar ingen förflyttning och går även när poängen är slut (Claudes förslag).
- Gustafs beslut 2026-12-05 (v0.155): att överlåta en arbetare tar dess drag – förflyttningspoängen blir 0 och extrasteget längs
  flod/väg spärras (`mp: 0, riverStep: true` i `transferUnit`), så den kan inte gå, förädla eller bygga väg mer den turen.
- Gustafs beslut 2026-12-05 (v0.157): alla enheter kan överlåtas till en annan egen boning, på samma sätt som arbetare (stå inom
  boningens gräns, knappen "Överlåt till <namn>", tar enhetens drag). Boningen blir enhetens hemboning (utrustning tas från den
  framöver); utrustning som redan tagit en resurs behåller den från sin gamla boning (Claudes lösning). `transferControls` i gameview.js.
- Gustafs beslut 2026-12-05 (v0.171): arbetare kan bygga en träfästning på sin ruta ("Bygg träfästning"; `startFort`/`fortProblem`,
  serveråtgärd `build_fort`). Kräver 1 ledigt trä i arbetarens hemboning, tar 3 rundor (`FORT_ROUNDS`) och förbrukar arbetaren. Fungerar
  som pallisaden (gör inget än); vägar kan byggas genom den. Claudes val: trät tas i anspråk redan när bygget börjar (så samma trä inte
  räcker till två) och hålls sedan av fästningen; land, inte på en boning eller inom en annan spelares gräns; en per ruta; överlåts
  arbetaren under bygget stannar anspråket i den gamla boningen. `state.forts { ruta: { owner, city } }`, i vyn `map.forts` på utforskade rutor.
- Gustafs beslut 2026-12-05 (v0.172): när en egen arbetare har förädlat klart en ruta får spelaren en ruta när turen börjar: "Arbetaren har
  förädlat rutan för vete åt London." (en ruta per förädling; turslutets `improved` skickas med i uppspelningen som "improved", bara till
  ägaren). Vägar och träfästningar ger ingen ruta (än).
- Gustafs beslut 2026-12-05 (v0.173, ersätter ⅓ per vägsteg): vägar fungerar som floder – ett steg från väg till väg (en boning räknas
  som väg) kostar som ett vanligt fält (`ROAD_MOVE` = `RIVER_MOVE` = 1) oavsett terräng, så kullar och skog straffar inte längs vägen, och
  vägen ger extrasteget (+1) som förut (floden och vägen delar på samma extrasteg, ett per tur).
- Gustafs beslut 2026-12-05 (v0.176, ersätter v0.174/v0.175): in på en väg från en ruta utan väg kostar som om vägen inte fanns –
  rutans vanliga kostnad (skog kostar för skogen) – men vägen stoppar inte (till skillnad från en flodruta utan bro), och en bro stoppar
  aldrig, inte heller upp på den utifrån. Bara steg från väg till väg kostar som ett fält och ger extrasteget.
- Gustafs beslut 2026-12-05 (v0.177): stridande figurer och arbetare kan förstöra broar – allas, ingen relationspåverkan, bara broar
  (inte vägar). Figuren står på bron och trycker "Förstör bron" (`destroyStructure`/`destroyProblem` i raze.js, serveråtgärd `destroy_bridge`); rutan
  blir en flodruta utan väg. Claudes val: tar figurens tur.
- Gustafs beslut 2026-12-05 (v0.178, ändrar v0.177): bara stridande figurer kan förstöra broar; arbetare bygger, de river inte.
- Gustafs önskemål 2026-12-06 (v0.209): två egna figurer av samma slag kan byta plats (man går till den andras ruta). Claudes val (godkänt av Gustaf 2026-12-07):
  bara mellan grannrutor, och den andra figuren måste själv kunna gå till den förstas ruta med sin förflyttning (det kostar den som
  ett vanligt steg och avbryter arbete och förskansning). En stridande figur och en civil står fortsatt på samma ruta utan byte.
  Fel rättat 2026-12-19 (v0.606, alla spel): bytet prövas alltid med det raka steget; förut gick det inte om en omväg (väg och flod) var lika bra.
- Gustafs önskemål 2026-12-10 (v0.296): på mobilen gick bytet knappt att göra – ett tryck på figuren valde den i stället. Trycker man nu
  på en egen figur som den valda kan byta plats med kommer en fråga: "Byt plats" eller "Välj den". (Med mus som förut: högerklick byter.)
- Gustafs önskemål 2026-12-06 (v0.209): man kan gå igenom rutor med andra spelares figurer om relationen inte är fientlig eller krig
  (neutral, vänlig, allierad), men inte stanna där. Egna figurer har alltid gått att gå igenom (`canPass`/`canStop` i reachableTiles).
- Gustafs beslut 2026-12-06 (v0.224): en bro kräver 1 ledigt trä i arbetarens hemboning, precis som träfästningen: trät tas i anspråk när bygget börjar och hålls sedan av bron (`state.bridges`, `BRIDGE_RESOURCE`). Bron syns under I anspråk i boningens Resurser och kan återkallas (bron försvinner efter nedräkningen); förstörs bron blir trät ledigt. Broar byggda före v0.224 håller inget trä.
- Gustafs önskemål 2026-12-06 (v0.229): flyttar man en arbetare som arbetar (förädlar, bygger väg, bro eller träfästning) – även när den byter plats med en annan – frågar en ruta först ("Avbryta arbetet?", vad den gör och hur många rundor som är kvar, att arbetet går förlorat) med Ja och Nej.
- Gustafs önskemål 2026-12-06 (v0.230): medan en arbetare arbetar visar enhetsrutan bara vad den gör och när den är klar, och knappen "Avbryt arbetet" (med Ja/Nej; serveråtgärd `cancel_work`, `cancelWork`). Arbetet går förlorat och trä som en bro eller träfästning under bygge höll blir ledigt. Att avbryta kostar ingen förflyttning (Claudes val, godkänt av Gustaf 2026-12-07): arbetaren kan gå samma tur.
- Gustafs önskemål 2026-12-06 (v0.233): enhetsrutan har en dödskalleknapp (💀) för egna enheter på ens tur. Den frågar först ("Upplösa …? Enheten försvinner för gott.") med Ja och Nej; vid Ja upplöses enheten (serveråtgärd `disband`, `disbandUnit`). Utrustning och arbete försvinner med den och resurser den höll blir lediga.
- Gustafs önskemål 2026-12-07 (v0.238): i spelets texter heter det utvinna i stället för förädla (knappen "Utvinn vete",
  "Utvinner …", "Förstör utvinningen", "(utvinns åt …)"). Koden och äldre beslut använder fortfarande förädla/improve.
- Gustafs önskemål 2026-12-07 (v0.240): att förstöra en bro tar en hel runda och avbryts om figuren anfalls (se strid.md).
- Gustafs beslut 2026-12-09 (v0.257): enheten nybyggare heter bosättare (bara namnet; typen är fortfarande `settler`).
- Gustafs önskemål 2026-12-09 (v0.277): arbetare vars ägare har Fiske går på kustvatten (inte hav eller sjö), 1 poäng per
  ruta (`boatMove`/`boatTech` i terrain.js, `unitMoveCost` i tiles.js). På vattnet står arbetaren i en liten båt i stället för
  sockeln; båten växer fram när den går ut (models.js `setAfloat`). Fisk utvinns som vilt: arbetaren förbrukas efter
  IMPROVE_ROUNDS rundor och boningen får 1 fisk (1 mat per runda). Den utvunna fisken får en fiskebåt med ägarens flagga.
  Claudes val: andra figurer kan inte gå ut på vattnet, så en arbetare i båt kan inte tas.
- Gustafs önskemål 2026-12-10 (v0.295): att gå ut på vattnet från land kostar som att gå in på en flodruta utifrån – vattnets
  1 poäng plus flodens extra (`FEATURES.river.move`), och extrasteget spärras den turen. Vidare på vattnet och tillbaka i land
  kostar som förut. Regelversion 3 (`embarks` i `reachableTiles`); spel med regelversion 1–2 behåller 1 poäng.
- Gustafs önskemål 2026-12-10 (v0.301): arbetare med Fiske kan också gå på sjöar, på en flotte som på kustvattnet (`boatMove`,
  `boatTech` och `boatRules: 6` på sjön i terrain.js). Ut på sjön från land kostar som in på en flodruta (regel 3 ovan). Regelversion 6;
  i spel med version 1–5 går det inte.
- Gustafs önskemål 2026-12-11 (v0.329, ändrat i v0.330): kontrollzon. Är man fientlig eller i krig med en annan spelare är rutan med
  dennes stridande figur och rutorna intill den (en rutas radie) en zon. Ett steg från en zonruta till en annan zonruta tar all
  förflyttning, även extrasteget längs flod och väg; man kommer alltså inte förbi eller igenom. In i zonen utifrån och ut ur den
  kostar som vanligt (v0.330; i v0.329 tog redan steget in i zonen all förflyttning). Claudes val: bara stridande figurer har en
  zon (inte arbetare och nybyggare), men den gäller alla figurer som går. I webbläsaren räknas bara figurer man ser. Regelversion 8
  (`zoc` i `reachableTiles`, `target.zoc` i `applyMove`); spel med version 1–7 som förut.
- Gustafs önskemål 2026-12-12 (v0.351): alla egna enheter med förflyttning kvar har knappen "Stå över" på ens tur. Den gör av med alla
  förflyttningspoäng (`skipUnit`, serveråtgärd `skip`). Claudes val: räknas inte som att enheten agerat (den läker som om den stått
  still). Inte för en upptagen enhet (v0.352, `unitBusy`): arbetar, förskansar sig eller är förskansad, förstör något eller utrustas.
- Gustafs önskemål 2026-12-13 (v0.362): stridande figurer kan förstöra en träfästning de står på ("Förstör träfästningen",
  `destroyStructure`/`destroyProblem` i raze.js, serveråtgärd `destroy_fort`). Som broar: allas fästningar, tar en hel runda (försvinner när
  ens nästa tur börjar, avbryts om figuren anfalls eller går därifrån); trät fästningen höll blir ledigt. Nytt val, ingen ny regelversion.
- Gustafs önskemål 2026-12-13 (v0.363): att bränna någon annans bro eller träfästning gör relationen fientlig (redan när det börjar;
  är den redan fientlig eller krig ändras inget). Varning innan, och ägaren får en ruta ("… har börjat bränna en bro/träfästning hos
  dig!"). `razeRelationRisks`. Broar byggda före v0.224 har ingen ägare och påverkar inget. Vyn visar andras broar på utforskade
  rutor med bara ägaren.
- Gustafs önskemål 2026-12-13 (v0.366, regelversion 19): en bro förbrukar arbetaren som bygger den, som en träfästning. Version 18: arbetaren stod kvar.
- Fel rättat 2026-12-13 (v0.381): rutan "Utvinningen av … är klar åt …" nämner boningen vars gräns rutan ligger inom (den som får resursen), inte arbetarens hemboning.
- Gustafs önskemål 2026-12-15 (v0.456, sett i GPA9; utvidgar v0.453 för förskansning): har en enhet poängen slut men extrasteget
  längs flod eller väg oanvänt där den står (`canAct`: inte `riverStep`, inte `viaRiver === false`, på en flodruta eller på
  väg/boning med väg/boning intill) kan den göra allt som kräver förflyttning kvar: anlägga boning, förädla, bygga väg/bro/
  träfästning, förskansa, förstöra, utrusta, Stå över. Anfall kräver fortfarande poäng. Ingen ny regelversion (lättar en spärr).
- Gustafs önskemål 2026-12-15 (v0.463, regelversion 29): en stridande enhet som går ut på vattnet (i kanot) får all förflyttning
  förbrukad, även extrasteget (`stop` i reachableTiles, `riverStep` i applyMove). I land går den bara som turens första steg, med
  alla poäng kvar. Claudes val: gäller bara stridande enheter, inte bosättare eller arbetare. Version 28: som andra steg (att gå ut
  kostade ändå oftast allt: vattnet plus flodens extra).
- Gustafs beslut 2026-12-16 (v0.491): ny enhet Spjutman, kräver Bronssmide (alltså regelversion 36 och senare; ingen ny version).
  Claudes förslag: styrka 5, kostnad 32, 2 i förflyttning, ingen särskild bonus (t.ex. mot hästar) än. Ser ut som krigaren i
  tidiga antiken (tunika, rund sköld) med ett långt brunt spjut med bronsspets i stället för svärdet (`spearman` i models.js).
  Står bland valen mellan Bågskytt och Arbetare; Bronssmide visar "Spjutman" i teknologiträdet.
- Gustafs beslut 2026-12-16 (v0.492, ändrar v0.491): Spjutmannen har styrka 4 (som krigaren i tidiga antiken), får +50 % mot en
  enhet till häst både när han anfaller och försvarar sig (`ANTI_HORSE`/`antiHorse` i combat.js; raden "Mot häst +50 %" i
  anfallsrutan) och kan inte sitta på häst (hästen gäller bara krigare och bågskyttar). Anfallet: spjutet fälls vågrätt, dras
  tillbaka och stöts fram mot fienden med ett kliv (`spearman` i motions.js).
- Gustafs beslut 2026-12-16 (v0.496): hamn. En arbetare som står på en kustvattenruta inom en egen boningsgräns kan bygga en hamn
  där när ägaren har Segling ("Bygg hamn"); tar 3 rundor som en förädling och arbetaren förbrukas (`harborProblem`, `startHarbor`,
  `state.harbors` { rutindex: { city } }, servern `build_harbor`). Ägarens enheter går ut på vattnet och i land via en egen hamn
  utan regelversion 29:s straff (inte all förflyttning förbrukad, i land utan alla poäng). Hamnen hör till boningen vars gräns
  den ligger inom (ägaren följer boningen). Ritas som en träbrygga på pålar från stranden med en flagga i ägarens färg.
  Ingen ny regelversion (nytt, gäller bara där hamnar finns). Hamnar kan inte förstöras än.
- Gustafs önskemål 2026-12-16 (v0.497): hamnen har en kaj (stenskoning och trädäck i landets höjd) längs hela kanten mot land,
  med pollare och en liten sjöbod med sadeltak; bryggan går från kajen ut mot rutans mitt. Hamnar kan förstöras som en
  träfästning: en stridande figur på hamnens ruta väljer "Förstör hamnen"; klar när dess nästa tur börjar, avbryts om den
  anfalls, och någon annans hamn gör relationen fientlig (`destroyStructure` i raze.js, servern `destroy_harbor`, ägaren får besked).
- Gustafs beslut 2026-12-16 (v0.498): **galär** (`galley`, `naval: true`): kräver Segling och en hamn i boningen, byggs i hamnen
  (väntar om hamnen saknas eller är upptagen), styrka 4, förflyttning 3, kostnad 40. Går bara på vatten, även hav, och kan strida
  mot det som står på vatten. Bär en enhet (`cargo: 1`): en egen enhet som går ut till galären går ombord (`unit.aboard`), det
  tar resten av förflyttningen; lasten följer med galären, i land från den gäller regelversion 29 (alla poäng, utom vid egen hamn).
  Claudes val: lasten kan inte anfalla, går under om galären sänks, och en lastad galär kan inte upplösas.
  En boning har bara en hamn (även en som byggs). Ingen ny regelversion (galären kräver hamn, som är ny).
- Gustafs beslut 2026-12-16 (v0.499): galären kräver 1 trä (`needs: "wood"`), som tas i anspråk när den är klar (`unit.uses`).
  Anspråket syns i boningens lista och kan återkallas; saknas träet räknar det ned som utrustningen (`kind: "unit"` i
  `cityClaims`) och galären försvinner efter 3 rundor, med enheten den bär.
- Fel rättat 2026-12-17 (v0.515, sett i SHBN): en arbetare som bygger hamn gav ett rött fel i webbläsaren (texten om arbetet räknade med en resurs). Nu "Bygger hamn". Servern startade bygget hela tiden.
- Gustafs beslut 2026-12-17 (v0.516): **kopparvapen** (`EQUIPMENT.copper`): krigare och spjutmän (inte bågskyttar) med Bronssmide
  och en ledig koppar i hemboningen; +1 styrka. Utseende: bröstharnesk och rundad hjälm i blank koppar, krigarens svärd och
  spjutmannens spjutspets i koppar (`swordsman(color, weapon, copper)` i models.js). Knappen för utrustning vars resurs inte
  syns (flintyxan efter Bronssmide) visas inte. Claudes val: ingen ny regelversion (ett nytt val, inget ändras för befintliga enheter).
- Gustafs beslut 2026-12-17 (v0.521, regelversion 40): en stridande enhet som går i land från vattnet (kanot, eka, galär) får all förflyttning förbrukad, även extrasteget, och kan inte göra något mer den rundan (`stop` i reachableTiles). Via egen hamn som förut utan straff. Fortfarande bara som turens första steg med alla poäng (v29). Version 39: poäng kunde bli kvar. AA5T, SHBN och PH2M lyftes från 39 till 40 samma dag (Gustafs beslut).
- Gustafs beslut 2026-12-17 (v0.524, regelversion 41): arbetare och bosättare följer samma regler som stridande enheter på vattnet: ut på vattnet förbrukar all förflyttning, i land bara som turens första steg med alla poäng och sedan all förflyttning förbrukad; via egen hamn utan straff. Version 40: bara stridande enheter. SHBN, AA5T och PH2M lyftes från 40 till 41 samma dag (Gustafs beslut).
- Gustafs beslut 2026-12-17 (v0.527, regelversion 42): att gå ombord på en galär och att landsättas från den förbrukar också
  galärens förflyttning (Claudes val: i egen hamn inget straff, som för enheten). Version 41: bara enhetens. SHBN, AA5T och PH2M lyftes från 41 till 42 samma dag (Gustafs beslut).
- Gustafs önskemål 2026-12-17 (v0.527): med en vald galär som bär en enhet ger ett tryck på land utan egen enhet frågan
  "Landsätta …?" (Ja/Nej); Ja går enheten i land (som om den valts och fått ordern). Galären 10 % större igen (GALLEY_SCALE 0,99).
- Gustafs beslut 2026-12-17 (v0.530, regelversion 43): en enhet ombord på en galär kan bara gå i land, inte vidare ut på vattnet. Version 42: den kunde gå över till en vattenruta i kanot.
- Gustafs beslut 2026-12-17 (v0.543, regelversion 46): i land från egen hamn utan straff (enheten och galären) bara på rutan
  hamnens brygga går ut från (`harborShore`); till andra landrutor intill hamnen som från vattnet. Version 45: alla landrutor
  intill hamnen. Landsättning visas bara på kustrutorna intill galären, med en böjd pil (v0.542). SHBN, AA5T och PH2M lyftes från 45 till 46 samma dag (Gustafs beslut).
- Gustafs beslut 2026-12-17 (v0.544, regelversion 47): ut på vattnet via egen hamn utan straff, och ombord på galären i hamnen
  utan att den förlorar förflyttning, bara från bryggans ruta. Version 46: från alla landrutor intill hamnen. SHBN, AA5T och PH2M
  lyftes från 46 till 47 samma dag.
- Gustafs beslut 2026-12-17 (v0.546, regelversion 48): i land från egen hamn på bryggans ruta förbrukar enhetens all
  förflyttning; galären behåller sin och landsättningen går när som helst under turen. Version 47: bara steget kostade. SHBN, AA5T och PH2M lyftes från 47 till 48 samma dag.
- Gustafs beslut 2026-12-17 (v0.531, regelversion 44): sjöenheter (galären) kostar inte sin boning någon mat (`unitUpkeep`).
  Galären håller redan 1 trä i anspråk (v0.499) och lasten går redan under när galären sänks eller försvinner utan trä; rättat
  samtidigt: faller en lastad galär när den själv anfaller går lasten också under (förut blev den kvar).
- SHBN, AA5T och PH2M lyftes från 42 till 44 (regelversion 43 och 44) 2026-12-17 (Gustafs beslut).

- Gustafs beslut 2026-12-18 (v0.551, regelversion 50): stenfästning – en arbetare bygger den som träfästningen, men den kräver
  Stenhuggning och tar 1 sten i anspråk. Ser exakt ut som stenmuren i en boning och ger samma +50 %. Byggs den där en
  träfästning står ersätts träfästningen när bygget är klart (och tvärtom); en varningsruta frågar först. `FORT_KINDS`,
  `forts[ruta].kind = "stone"`, `work.kind` under bygget.
- Gustafs beslut 2026-12-18 (v0.552, regelversion 50): stenbro – en arbetare bygger den som träbron, men den kräver Stenhuggning
  och tar 1 sten i anspråk. Byggs den där en träbro står ersätts träbron när bygget är klart (och tvärtom); en varningsruta
  frågar först. Ritas exakt som träbron, med båten, men i stenfärg. `BRIDGE_KINDS`, `bridges[ruta].kind = "stone"`.
- Gustafs beslut 2026-12-18 (v0.554, regelversion 51): galären kostar åter sin boning 1 mat per runda som andra enheter, utöver
  det trä den håller i anspråk (ändrar beslutet i v0.531; version 44–50: ingen mat).
- Gustafs önskemål 2026-12-19 (v0.608, regelversion 54): när en hamn står klar väljer ägaren vilken landruta intill den, inom den egna gränsen, som bryggan går ut från – gula rutor som när en boning växer, och valet måste göras innan turen avslutas (`harborShores`, `chooseHarborShore`, `harbors[i].shore`/`pick`, servern `harbor_shore`). Claudes val: berg räknas inte, finns bara en möjlig ruta väljs den direkt. Version 53: den första landgrannen i fast ordning, även utanför gränsen. XRGT, FFAP och 2FPR lyftes från 53 till 54 samma dag (Gustafs beslut), med valet öppnat för Sevillas hamn i XRGT.
- Gustafs beslut 2026-12-19: en arbetare eller bosättare som går från land till en ruta med en egen galär med plats vill alltid ombord; de ska inte kunna stå bredvid. Så fungerade det redan, ingen ändring.
- Gustafs önskemål 2026-12-20 (v0.652): en färdig hamn ritas inte förrän ägaren valt vilken landruta den ligger mot (`pick` i vyn, som nu
  skickas till alla spelare). Vägen fram till bryggan och "Hamn" i rutans rubrik väntar också. Finns bara en möjlig ruta syns den direkt.
- Gustafs beslut 2026-12-20 (v0.654, regelversion 65): en landenhet kan bara gå ombord på ett skepp med plats från en landruta, inte från en
  vattenruta (kanot, båt, flotte). Den kan då inte heller ställa sig på skeppets ruta. Version 64: även från vattnet. Hamnar på
  sjöar gick redan inte (bara `coast`); nu låst med test (tests/hamn.mjs). UXAQ och KBDT lyftes från 64 till 65 samma dag.
- Gustafs beslut 2026-12-20 (v0.655, regelversion 66): galären måste ha minst 1 i förflyttning kvar för att landsätta eller ta ombord en enhet
  (`SHIP_LOAD_MOVES`). Claudes tolkning: gäller även i egen hamn, där galären annars behåller sin förflyttning. Utan förflyttning kan enheten
  inte heller ställa sig bredvid galären på dess ruta. Version 65: gick även utan. UXAQ och KBDT lyftes från 65 till 66 samma dag.
- Gustafs beslut 2026-12-20 (v0.658, regelversion 68): ombord på ett skepp med plats i egen hamn, från landrutan bryggan går ut från
  (`harborShore`): räcker med minst 1 i förflyttning kvar (`BOARD_MOVES`). Utan hamn, eller från en annan ruta, krävs alla poäng. Galärens eget
  krav (regelversion 66) gäller som förut. Version 67: kostnaden ut på vattnet (1 + 1 från land) måste rymmas. UXAQ och KBDT lyftes till 68.
- Gustafs beslut 2026-12-20 (v0.663, regelversion 70): en bosättare eller arbetare på vattnet kan gå in på en vattenruta där ett eget skepp står,
  och står då bredvid (inte ombord), precis som skeppet kan gå in till dem. Från land går de ombord som förut. Stridande enheter kan inte dela
  ruta med skeppet. Version 65–69: skeppets ruta var stängd från vattnet. Rättat samtidigt: när två skepp byter plats följer lasten med sitt
  skepp, och en landenhet byter inte plats med ett skepp. UXAQ och KBDT lyftes från 68 till 70 samma dag.
- Gustafs beslut 2026-12-21 (v0.678, regelversion 77): ett steg in i en egen boning kostar som ett fält (1), oavsett terrängen under den (i KBDT kom
  en krigare med 1 kvar inte in i York på skog). En ny boning gör sin ruta till ett fält: skog, tundra och öken försvinner, en kulle och en flod
  blir kvar (resurs, förädling, fästning, bro och lämning försvann redan). Boningar anlagda före regelversion 77 behåller sin terräng.
- Gustafs önskemål 2026-12-22 (v0.712): finns flera vägar till samma ruta tar enheten den som lämnar mest förflyttning kvar, sedan den som
  har extrasteget kvar, sedan den kortaste och sist den som följer vägen mest (`betterRoute` i movement.js, testet `vagval.mjs`). Förut
  avgjorde slumpen vid lika poäng. Ingen ny regelversion (tar bort en nackdel, inga nya spärrar).
- Gustafs önskemål 2026-12-23 (v0.806, efter spelares synpunkt att det är svårt att se vad en arbetare kan göra; efter provbild): med en egen arbetare vald på sin tur visas vita brickor
  med resursens symbol på rutor inom tre rutor (`EXTRACT_RANGE`) där den kan utvinna något (`extractableTiles` i workers.js, `extractMaterial` i gameview.js). Resursen ska vara framforskad.
  Brickan försvinner när rutan utvinns och kommer tillbaka om utvinningen förstörs, även med ruinerna kvar. Inte på arbetarens egen ruta, inom andras gränser eller där en annan
  arbetare håller på. Avståndet är fågelvägen.
- Gustafs beslut 2026-12-25 (v0.868, regelversion 100): ny enhet Murbräcka (`ram`), kräver Belägring men ingen resurs (v0.869; i v0.868 1 trä i anspråk). Anfaller bara murar, från
  rutan bredvid, och gör dubbel skada (`siege`: styrka 4, faktor 2; ungefär 6 per anfall mot ringmuren). En försvarare innanför slår tillbaka men skadas
  inte. Civil som arbetare och bosättare: delar ruta med en stridande enhet, förstörs direkt om den anfalls utan försvarare, tar inga boningar
  och förstör inget annat. Claudes val: kostnad 40, hälsa 15, styrka 2 mot svaret, 2 i förflyttning, inte i kanot men på galären. Utseende: stock med
  bronsspets under tak av hudar; ingen egen animation, bara utfallet mot boningen (Gustafs val). Äldre spel har den inte.
- Gustafs beslut 2026-12-25 (v0.888, regelversion 107): spjutmannen har styrka 5 och kostar 24; mer i strid.md.
- Gustafs beslut 2026-12-25 (v0.914, regelversion 112): enklare resursanspråk. En enhet utrustas inom vilken egen gräns som helst, och resursen tas från boningen
  där eller automatiskt från en boning med förbindelse dit. Arbetarens broar och fästningar kostar fortfarande 1 resurs och hämtar den på samma sätt (Gustaf sa
  nej till att göra dem gratis). Hemboningen spelar ingen roll för resurser längre, bara för antalet enheter och för vad arbetaren utvinner utanför gränserna.
  Claudes val: finns resursen i flera boningar tas den i den på platsen, sedan den närmaste; bygger arbetaren utanför de egna gränserna räknas det från den närmaste
  egna boningen; bryts förbindelsen efteråt behålls det som är byggt. Oförändrat: allt håller 1 var tills det återkallas eller försvinner, och byggnader och
  galärer tar från den egna boningen. `resourceSource` i claims.js, tests/resurskalla.mjs.
- Gustafs beslut 2026-12-26 (v0.938): sjöväg. En arbetare på sjö eller kustvatten anlägger den med Vägbygge på 2 rundor och står kvar
  (`laneProblem`, `startLane`, serveråtgärd `build_lane`; `state.lanes`). Den ger bara förbindelse och handel (connections.js), ingen förflyttning.
  Gäller alla spel utan ny regelversion, eftersom den bara är ett nytt val. Går inte att förstöra (ingen sådan regel har beslutats).
  Gustaf avbröt först en idé om en brygga på sjö som förbrukar arbetaren.
