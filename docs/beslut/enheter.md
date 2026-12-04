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
  ruta (serveråtgärd `build_road`, `startRoad`/`roadProblem` i game.js) på all land man kan gå på,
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
  servern sparar `unit.viaRiver` = false tills turen börjar). Tar
  `ROAD_ROUNDS` (2) rundor, avbryts om arbetaren går. `state.roads` { rutindex: 1 }, syns för alla
  på utforskade rutor (`view.map.roads`), alla får gå på dem. Väg till väg kostar `ROAD_MOVE` (⅓, som
  Civ 4) oavsett terräng; en boning räknas som väg. Förflyttningen hålls i exakta
  tredjedelar och visas som 1⅓ osv. Ritas som grusband från rutans mitt mot grannar med väg/boning,
  med en träbro över floden (render/terrain.js). (Kostnader och 2 rundor: Claudes förslag.)
  Teknologier kan ha `effect` (text om vad de låter en göra) i techs.js.
- Uppgradering och yxkrigare (Gustafs beslut 2026-12-03): med Flintarbete kan en krigare uppgraderas
  till yxkrigare (`axeman`, "Yxkrigare", styrka 4, hälsa 10; `UPGRADES`, `upgradeProblem`/`upgradeUnit`,
  serveråtgärd `upgrade`). Kräver 1 ledig flinta i figurens hemboning (boningen styr vilka enheter som
  kan uppgraderas), som tas i anspråk (`unit.uses`) och blir ledig igen om figuren dör. Bara inom egna
  gränser och med förflyttning kvar; efteråt kan figuren inte göra något mer den rundan (förskansning
  bryts). Hälsan behålls. Startkrigaren får spelarens första boning som hemboning när den anläggs
  (`foundCity`; äldre spel: `unitHomeCity`). Yxkrigaren kan också byggas direkt (kostnad 14, Claudes
  förslag). Utseende: samma grottmänniska med en flintyxa (träskaft, mörkt flintblad, surrning) i
  stället för klubban (`caveman`/`axeWeapon` i models.js); rör sig som krigaren. Knapp "Uppgradera till
  yxkrigare – tar 1 flinta" i figurpanelen (grå med skälet när det inte går).
