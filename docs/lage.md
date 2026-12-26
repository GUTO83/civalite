# Läge (uppdateras vid överlämning mellan sessioner)

Senast: 2026-12-26, main på v0.953, regelversion 117. Pågående spel: UXAQ, RMNZ och WR75, alla på 117 (V2PP och PH52 är lobbyer). WDSP raderat 2026-12-26 (Gustafs beslut); det som står om WDSP nedan är historik. Förut till 111 (Gustaf 2026-12-25; inget av dem hade hamnar, så inget ändrades). Tidigare: WDSP på 107 (lyft från 97 i runda 46, senast från 103 i runda 57, Gustaf 2026-12-25), RMNZ på 107 (lyft från 97 i runda 7) och UXAQ på 107 (lyft från 92 i runda 59, båda Gustaf 2026-12-25); KBDT raderat samma dag. TPQR raderat 2026-12-22 och 2FPR
2026-12-21 (Gustafs beslut).

## Börja här (överlämnat 2026-12-26)
Läs bara det här avsnittet; resten av filen är historik, sök i den (grep) vid behov. All kod ligger på main. Inget är påbörjat eller halvfärdigt.

**Senaste chatten** (v0.942–0.949, 2026-12-26), allt klart. Ingen regelversion höjdes. Alla pågående spel var redan på 114 (kontrollerat i databasen).
- v0.942: utan egen Pakter syns varken "Begär allians" eller "Förklara krig tillsammans"; den senare är blå (granssnitt.md).
- v0.943: mjukare steg mellan land och kanot (prestanda.md). Gustaf skulle testa, inget svar än: **fråga hur det känns på iPhone**. Kvar: upptäcker steget nya rutor byggs hela
  kartan om (cirka 1,2 s i provet). Claude föreslog att bara bygga om ändrade rutor; större arbete, obesvarat.
- v0.944: bara en ruta när en teknologi är färdigforskad (den man trycker bort). Inte sett på skärm.
- v0.945: uppspelningens ruta längst ned igen; jordgloben och "Förra rundan" är dolda under uppspelningen (granssnitt.md).
- v0.946: floden lika bred genom boningar (grafik.md, godkänt efter provbild).
- v0.947: ryktet Falsk vän (spel.md). Claudes val, inte kommenterade: en hedrad allianskallelse mot en vän räknas; infotexten "Vände sig mot en vän."
- v0.948: vägar går fram till bryggan vid en sjöväg intill (grafik.md, godkänt efter provbild).
- v0.950: smalare och krokigare sjöväg (grafik.md, sist). Båtarnas gång längs den är kontrollerad med räkning, inte sedd på skärm.
- v0.951: en skillnad i styrka märks tydligare i skadan (regelversion 115, strid.md, sist). Alla spel lyfta från 114.
- v0.952: dyrare tidig antik (boningar.md) och skotten som före 115 (strid.md), regelversion 116. Alla spel lyfta.
- v0.953: en enhet färre per boning, aldrig under 3 (regelversion 117, boningar.md, sist). Alla spel lyfta; Hedeby och Ulundi i UXAQ har en enhet över taket. **Fråga hur priserna, taket och striderna känns.**
- Gustaf bad om förslag på en snyggare diplomativy, såg provbilden (relationen under namnet, linje "Fientligt" mellan knapparna) och sa "skippa det": ta inte upp det.

**Chatten före den** (v0.924–0.941, 2026-12-26). Detaljer sist i granssnitt.md, grafik.md, enheter.md och forskning.md.
- **Sjöväg** (v0.938, enheter.md, sist): arbetaren anlägger den på sjö och kustvatten med Vägbygge på 2 rundor och står kvar; ger bara förbindelse och handel. Gäller alla spel.
  Gustaf har bestämt att den inte går att förstöra. Prövad i tests/sjovag.mjs och på provbild, inte i ett riktigt spel: **fråga hur den fungerar**.
  Känt: en flod som mynnar vid en sjöväg ger ingen förbindelse av sig själv (det krävs en boning eller väg vid stranden), datorspelarna bygger inga, och den ritas inte på jordgloben.
- **Kärror och båtar** mellan boningar med förbindelse (v0.934, storlek och ny båt med råsegel i v0.940, `SIZE` och `SPEED` i render/traffic.js). Claude har bara sett stillbilder:
  fråga om fart, om båten ser bra ut när den svänger och om kartan går mjukt på iPhone.
- **Ringarna** för forskning och boningarnas bygge har en bit per runda och rundorna kvar i siffra (v0.937, v0.939; `ringBits`, `buildRounds` i gameview.js). Produktionsringen är
  inte sedd på skärm av Claude: fråga om siffran syns och inte skymmer skylten.
- **Enhetens ruta** (v0.935–0.936): utrustningen i namnet, sedan rörelsepoäng, var den står, resursen med Återkalla som färgad text, knapparna och hemboningen underst till vänster.
- Knapparna i rutan är ljusa med ord, kontur och färgad kant efter sorts handling. Gustaf **testar**: fråga hur kanten känns och om det går att hålla inne knappen på iPhone.
- Ett färdigt bygge visas med en ruta ovanför boningen när turen börjar (v0.930): fråga om rutorna blir för många med flera boningar.
- Ett tryck på en egen boning eller dess skylt öppnar fönstret, och allt avmarkeras när rundan avslutas. Resurserna på jordgloben visas tidigare vid inzoomning.
- Obesvarat: ska "Ja" och "OK" i rutorna få guldfylld knapp? I dag ser bara "Nej" ut som en knapp.

**Dessförinnan** (v0.919–0.922, 2026-12-26):
- Långsammare tillväxt (v0.919, regelversion 114, "vi testar"): nya storlekar kostar allt mer mat, och invånare från den fjärde äter 3 (boningar.md, sist; tests/tillvaxt.mjs).
  UXAQ (runda 59) och RMNZ (runda 7) lyftes utan att någon boning fick underskott; WR75 är nytt och började på 114. **Fråga hur det känns.** För hårt mot stora boningar:
  höj `BIG_SIZE` eller mildra kurvan i `growthNeeded` (ny regelversion). På en kopia av WDSP fick boningar på storlek 7–9 underskott.
- Ingen flagga på boningarna (v0.920, ja efter provbild; grafik.md, sist). Flaggorna vid förädlade rutor och hamnar är kvar; erbjudet att ta bort dem, obesvarat.
- "Förra rundan" ligger längst ned till höger med jordgloben ovanför (v0.922, granssnitt.md, sist). Inte sett på skärm av Claude. Knappen kan täcka en symbol i enhetens ruta när
  en enhet är markerad; erbjudet att dölja den då, obesvarat.
- WDSP raderades efter Gustafs ja (raden i `games`; spelare, händelser och påminnelser följer med av sig själva).
- Provbilder av spelvyn utan inloggning: `showGame` räcker, men ta bort `hidden` på `#gameView` och ge spelarna färger som hex (`color: "#3a7bd5"`), annars blir bilden tom eller gränserna svarta.

**Enklare resursanspråk** (v0.914, regelversion 112, Gustaf 2026-12-25): klart, se enheter.md. Resursen till utrustning, broar och fästningar tas från boningen på platsen
eller en med förbindelse dit; enheten måste stå inom en egen gräns. Inte sett i spelet. UXAQ (runda 59), RMNZ (runda 7) och WDSP (runda 79) lyfta till 112 2026-12-26: bara `rulesVersion` ändrades, efter
jämförelse på kopior (samma vy, samma fem rundor, ingen enhet eller arbetare förlorade en möjlighet där den stod).

**Handel på jordgloben** (v0.917–0.918, Gustaf 2026-12-26): rikets resurser överst, gröna linjer där handeln är i gång, dagens färg där den är möjlig, en rad per handlad
resurs, och resurserna på klotet bara inzoomat (granssnitt.md). Vald efter
provbild, inte kommenterad i spelet.

**Spjutmannen** (v0.916, regelversion 113, Gustaf 2026-12-26): stark mot ryttare, svag mot krigare till fots; krigaren får +50 % mot den (strid.md). Alla tre spelen lyfta.
Fråga hur striderna känns.

**Städning av koden** (påbörjad 2026-12-25; Gustaf vill ha regler i tabeller och moduler, inte hårdkodat). Ett steg i taget, en version per steg:
1. Klart i v0.910: koden för regelversion 1–110 är borttagen, 111 är grunden (docs/beslut/regelversioner.md). `rulesAtLeast`, `rules` (enheter, byggnader, civunits.js) och
   `fromRules` (techs.js) finns kvar för nya versioner. Funktionerna tar inte längre `rules` som parameter, utom de i techs.js. Testerna prövar bara de nuvarande reglerna.
   Jämfört med koden före: de tre spelen, datorspelade partier och slumpade drag gav samma resultat, och fönstren samma texter. Enda skillnaden: galärens anfall (strid.md).
2. Klart i v0.911: enheterna ligger i src/shared/units.js med förmågorna som fält (strid.md, tests/enheter.mjs). Inga ändrade regler, samma jämförelse som i steg 1. Kvar med
   fasta typer: figurerna i models.js och looks.js (steg 4) och de längre texterna i unitinfo.js (`ABILITIES`; en enhet utan egen text får en allmän).
3. Klart i v0.912: game.js är delad i 26 moduler med listan i game.js (vad varje modul gör, från grunden och uppåt). Inga cirklar, vaktas av tests/moduler.mjs.
   Broar, fästningar och hamnar förstörs med samma kod: en rad per slag i `RAZABLE` (raze.js), `destroyProblem` och `destroyStructure` med slaget sist; knapparna i
   `destroyControls` (gameview.js). Inga ändrade regler: 306 av 316 funktioner är ordagrant som förut, och resten gav samma svar som den gamla koden i fyra
   datorspelade partier och 2 400 slumpade lägen. Enda skillnaden: knappen "Förstör fästningen" syns nu även när enheten bara har extrasteget kvar tack vare en
   egen boning intill (servern tillät det redan). Inte prövat i ett riktigt spel.
   Klart i v0.913: `endTurn` (turn.js) är en lista över nio namngivna steg i stället för 270 rader; ordningen är en del av reglerna. Nytt som ska hända när en
   tur börjar eller slutar läggs i sitt steg, och det som ska berättas i `log`. Samma svar som den gamla koden i fyra datorspelade partier och 9 000 slumpade lägen.
4. De största funktionerna i grafiken (`buildTerrain`, `renderCityWindow`): först när vi ändå ändrar där.
- Hopliten har kvar 7 i styrka: Gustaf tänkte på 6 men ångrade sig, eftersom den då blir lika stark som andras spjutmän med koppar.
- `deno check` (går att köra med `npx -y deno check …`) ger ett typfel om `third` i `applyDiplomacy` (index.ts); det fanns före städningen och stör inte driften.

**Förra chatten** (v0.903–0.909, 2026-12-25)
- Knapparna i enhetens ruta har symboler i stället för text (v0.907, granssnitt.md; `symBtn` i gameview.js, symbolerna i actionicons.js). Gustaf testar förslag C (färgade på
  mörkt); A, B och D är samma symboler i andra färger. Infosymbolens ruta börjar med vad knappen gör. "Återkalla" har kvar texten.
- Uppgraderingarna visar det enheten får med dubbla guldvinklar uppåt, spjut och sköld för spjutmannen (v0.908, Gustafs val).
- Knapparna är inte sedda i spelet av Claude (bara i provbild och mätta i testet) och inte kommenterade av Gustaf: fråga om symbolerna går att förstå utan text och om
  knapparna syns mot den mörka rutan på iPhone.
- Förstörs hamnen försvinner även det sparade arbetet på skepp (regelversion 111, v0.904, boningar.md, tests/hamn.mjs). Ingen ruta om det. UXAQ, RMNZ och WDSP lyfta till
  111; inget av dem hade hamnar, så regeln är inte prövad i ett riktigt spel. WDSP har spelats vidare efter lyftet (runda 79).

**Hopliten** (v0.901, regelversion 110, Gustaf 2026-12-25): klar, se strid.md och grafik.md, tests/hoplit.mjs. Vald efter provbild, inte kommenterad i spelet.
- WR75 har Grekland (plats 0). Alla spel lyfta till 110. Bara WDSP hade Grekland (plats 0): två spjutmän utan koppar i runda 66, så inget ändrades vid lyftet.
- Civilisationernas egna enheter är en tabell sedan v0.902 (src/shared/civunits.js, strid.md): ny enhet = en rad, en figur i `BUILDERS` (models.js) och en ny regelversion. Välj figuren efter provbild.

**Chatten före den** (v0.891–0.900, 2026-12-25)
- Uppspelningens ruta ligger överst, där "Väntar på" står (v0.899, granssnitt.md): inte kommenterad i spelet.
- Havet tar 1 i hälsa av galärer på samma sätt (regelversion 109, v0.897, strid.md); inte kustvatten, sjö eller egen hamn. Alla spel lyfta till 109; ingen galär fanns då.
- Öknen tar 1 i hälsa när turen avslutas (regelversion 108, v0.895, strid.md), med en ruta i uppspelningen. Alla spel lyfta till 108. Gustaf har sett rutan i spelet
  och bad bara om att flytta den. Datorspelaren undviker inte öknen.
- Bygglistan visar byggtiden men inte kostnaden (v0.893). "18 av 20" vid det pågående bygget är kvar (Gustafs beslut). "Se alla relationer" även i den egna rutan (v0.894).
- RMNZ och UXAQ till 107 (v0.892): bara `rulesVersion` ändrades, efter räkning på kopior. RMNZ påverkades inte. UXAQ: enheterna äter ingen mat, Stenhuggning och
  de andra senare teknologierna kostar mer (40 → 90 poäng, två spelare forskar på den), Hedeby och Ulundi är fulla (5 av 5 och 6 av 6). Fråga hur det känns.
- "Se alla relationer" i diplomatin öppnar en översikt med alla civilisationer i en ring och streckade linjer med smiley (relations.js, spel.md). Vald efter provbild, inte
  kommenterad i spelet: fråga om linjerna går att läsa på iPhone med många spelare.

**Dessförinnan** (v0.884–0.890, 2026-12-25)
- Byte av bygge och forskning (regelversion 104): hälften försvinner, resten ligger kvar på det man lämnade; en ruta varnar och frågar först (boningar.md, forskning.md, tests/byte.mjs).
- Kort text under varje enhet i bygglistan (v0.885, `UNIT_SHORT` i unitinfo.js). Texterna är Gustafs; "Grundar boningar" är Claudes förslag, inte kommenterat.
- Krigaren får +25 % mot spjutmän i alla strider (105–106), och balansering av landenheterna (107): spjutman 5 i styrka och 24 i kostnad, krigarens bonus bara till fots,
  inget +1 på bågskyttens skott i tidiga antiken, decimalen i skadan avgörs av slumpen (strid.md, tests/spjutbonus.mjs, tests/balans.mjs).
- WDSP lyft från 103 till 107 i runda 57: bara `rulesVersion` ändrades.
- Löpande ljus bara på knappar där det finns något att göra; inga fler knappar nu (granssnitt.md).
- Inte sett i spelet av Claude eller kommenterat: varningsrutorna vid byte, "6 av 30" i listorna, enhetstexterna, "Mot spjutman" i anfallsrutan. Fråga hur striderna känns i WDSP.
- Klart: förstörs hamnen förloras allt arbete på skepp, det pågående (regelversion 76) och det sparade (regelversion 111, v0.904, boningar.md).
- Kvar i balansen: bågskytten är svag på stenåldern (31 % mot krigare); Claude föreslog att vänta tills de har spelat. Spjutmannen vinner 93 % mot ryttare; +25 % i stället för
  +50 % mot häst ger ungefär 86 %. Murar, boningar och floder var inte med i simuleringen.
- Simulera strid igen: kopiera src utanför repot, ställ upp två lag på en fältkarta och spela med `applyMove`, `applyAttack`, `startFortify` och `endTurn` (cirka 50 ms per slag),
  lika mycket produktion på båda sidor, växla vem som börjar och vem som anfaller. Skripten är inte sparade.

**Tidigare** (v0.875–0.883, 2026-12-25)
- Rykte: titlar i dialogen med en civilisation, rubrik och ruta med en infosymbol per titel; det egna med ett tryck på den egna symbolen. Första titeln Förrädare (anfall mot
  en allierads enhet). Inga varningar om rykte. Fler titlar läggs i `REPUTATIONS` och `REPUTATION_WHY` i relations.js (spel.md). Erbjudet, obesvarat: Svikare (hedrade inte en
  allians), Fredsmäklare, Erövrare, och att bli av med en titel efter ett antal rundor.
- Regelversion 103: Beridet bågskytte kräver Mönstring, Pakter kräver Skrift; trädet visar ingen linje från Bronssmide när teknologin har ett annat krav i eran (forskning.md).
  Allianser kommer därför senare: forskningssimuleringen är inte gjord om.
- Bygglistan visar resursen som symbol i en grå bricka (granssnitt.md).
- Lyft WDSP: kopiera spelets `state`, jämför vyn och några rundor med `endTurn` under båda versionerna, kontrollera att ingen har eller forskar på något som får nya
  krav, och ändra sedan `rulesVersion` och `version` i samma fråga, villkorad på den `version` man läste.
- Inte sett i spelet av Claude eller kommenterat: ryktesrutan, resursbrickan och trädet utan linjer.
- Provbilder av fönster: rendera spelets egna moduler och stilar i huvudlös Chrome med en route som serverar repot (playwright finns under
  /home/claude/.npm-global/lib/node_modules/@playwright/mcp), nu och förslag i samma bild.

**Skrift och Bibliotek** (v0.874, regelversion 102, Gustaf 2026-12-25): klart, se forskning.md och boningar.md. Inte kommenterat i spelet. Forskningen tog slut runt runda 85
redan före biblioteket: räkna om med det när de dolda erorna ska visas.

**Datorspelaren** (pausad av Gustaf 2026-12-25; ta inte upp den självmant): steg 1 klart i v0.872, detaljer i docs/beslut/spel.md. Gustaf har inte provspelat än: fråga hur den spelar
och om väntan efter "Avsluta runda" känns kort. Kvar, börja med steg 2 när han säger till:
2. Försvar och diplomati: vaktar boningar, bygger murar, svarar på förslag om fred och allians. I dag slår den inte tillbaka och svarar nej på allt utom fred.
3. Anfall: samlar trupper, väljer mål, drar sig tillbaka. Svårast, kräver mest provspel.
- Den bygger inte bibliotek än (`wishes` i bot.js).
- Se AI:ns karta i spelet: kugghjulet → "Visa karta: AI 1" (v0.873, bara utan andra människor i spelet).
- Prova utan server: en slinga med `botTurn` på alla platser (`createGame({ …, bots })`), se tests/dator.mjs. I provspel 1–100 rundor: 3–5 boningar och alla teknologier runt runda 100.
- Servern är inte prövad mot den riktiga databasen, bara mot en attrapp i minnet: följ upp det första riktiga spelet.

**Tidigare samma dag** (v0.870–0.871, 2026-12-25; detaljer i docs/beslut/strid.md): löpande ljus på produktionsknappen; fästningar med hälsa som arbetare kan reparera (regelversion 101).

**Ännu tidigare** (v0.839–0.855, 2026-12-24; detaljer i docs/beslut/granssnitt.md, boningar.md, grafik.md och spel.md)
- Jordgloben (globewindow.js) har tre lägen: Världen | Sammanknytning | Handel, från första boningen. Boningarna är flaggbrickor som diplomatiknapparna (`cityCoins`), vattnet sexkanter.
  Sammanknytning: linjer längs den verkliga vägen till sätet (`homeRoutes` i connections.js), röd etikett utan förbindelse. Handel: en linje per handel med resursen och en svart pil (trades.js).
  Första trycket på en egen boning får dess linjer att lysa (`pickCity`), nästa öppnar fönstret. Hamnar och broar syns i de två lägena (`linkWorks`).
- Handelsknappen på spelplanen och den gamla handelsöversikten (tradewindow.js) är borttagna.
- Klotet följer fingret mjukt och snurrar vidare bara efter ett svep. Hamnar och broar slås ihop till en form (`bake`): många små delar gav 289 ritanrop per bild och hackade.
- Markerad terrängruta: samma guldsken som en markerad enhet, följer marken (`makeTileGlow`, `tileSurface`).
- Frågetecknet och ringen runt timglaset räknar inte förskansade eller vilande enheter.
- Boningens fönster: "varav" med en rad per del i Mat och Produktion, även det andra boningar skickar (`foodSources`, `productionSources`).
- Lobbyn: egen lista över civilisationer (civpicker.js) och flaggor. RMNZ lyft till regelversion 97.

**Gjort 2026-12-25:** kameran flyter bra på mobilen (Gustaf). v0.870 löpande ljus runt produktionsknappen när inget byggs; inte kommenterat i spelet. Jordgloben är bra som den är (Gustaf): raden under rubriken ändras inte.
v0.871 fästningar med hälsa, som arbetare kan reparera (regelversion 101, docs/beslut/strid.md).

**Nästa steg, erbjudet men obesvarat**
- Fälten: han såg fyra förslag 2026-12-24 (böljande kullar, högt gräs med skuggad kant, blomsterstråk, böljande äng med blommor och buskar) och lade det åt sidan "så länge". Ta inte upp det
  självmant. Koden är inte sparad i repot: höjden kom från `softNoise` i `addField`, med ljus och skugga efter lutningen som i öknen, platt mot annan mark, floder och byggnader.

**Äldre erbjudanden, obesvarade**
- Dölja arbetarens brickor när kartans resursläge är på, annars syns symbolerna dubbelt.
- Grenen `vattenfall` på GitHub har bara gamla varianter och kan raderas: fråga först.
- Nedlagt av Gustaf som för komplext: floder högt uppe på kullar som de rinner igenom. Föreslå det inte igen.

**Pågår: balansering, del för del** (Gustaf 2026-12-23). Analysen (simulering med reglerna, UXAQ och KBDT): en arbetare har inget att göra förrän
rätt teknologi är klar (0 av 450 startplatser), första utvinningen började runda 29–44; forskningen går från 6 rundor per teknologi (runda 1–25)
till 2,3 (runda 25–50). Gjort: järnåldern och framåt dolda (v0.766, `HIDDEN_ERAS`); trädet visar alla åtta erorna, tomma efter bronsåldern (v0.767).
Del 1: Gustaf sa nej till att börja med Träarbete och till att arbetaren räcker till två utvinningar, och nej till att dölja Pakter, Mönstring och
Belägring: föreslå det inte igen. Obesvarat: ett arbete utan teknologi, t.ex. odla upp ett fält för +1 mat.
Del 2: dyrare senare teknologier (regelversion 95, v0.814).
Forskningen simulerad 2026-12-25 (regelversion 98, Medel, 120 datorspelare per strategi; median): Bronssmide runda 50–55 med 1–3 boningar, 72 med 6
boningar och vägar, 76 utan vägar; allt klart runda 85 med 3 boningar; 7 rundor per teknologi i början, sedan ungefär 4. Gustafs beslut 2026-12-25: den
som expanderar utan vägar ska straffas hårt. Byråkratin är alltså avsiktlig: föreslå inte att mildra den. +10 % forskningskostnad per boning behövs
inte (många boningar ligger redan efter). Kvar: forskningen tar slut runt runda 85. De dolda eror
som kommer efter tidiga antiken måste göras dyrare innan de visas igen.

**Regelversion 93** (v0.810–0.811, Gustaf 2026-12-23): enheter kostar ingen mat, boningen har ett högsta antal enheter efter storlek (docs/beslut/boningar.md).
**Regelversion 94** (v0.812): handel med resurser mellan egna boningar med förbindelse, flik och rad i Översikt (docs/beslut/boningar.md). Med andra spelare: inte beslutat.
Vila för arbetare, bosättare och sjöenheter (v0.809, docs/beslut/strid.md).

**Tomma teknologier** (byggda 2026-12-22, utan effekt; src/shared/techs.js, docs/beslut/forskning.md)
- Tidiga antiken: Pakter, Mönstring, Belägring. Järnåldern: Järnsmide, Katapulter. Medeltiden: Riddarskap, Trebuchet. Renässansen: Krut, Kanoner.
- Järnsmide, Riddarskap och Krut är inträden till sina eror (`ERA_GATE`, 80 % av eran före). Gren: Stenhuggning → Belägring → Katapulter →
  Trebuchet → Kanoner. Järnåldern, medeltiden och renässansen har ingen egen bonus eller eget utseende än.
- Kostnaderna från Belägring och framåt är Claudes förslag; Gustaf har sett dem men inte kommenterat dem.
- Pakter: klart i regelversion 98 (v0.864, docs/beslut/spel.md). Mönstring: Barack, klart i regelversion 99 (v0.867, docs/beslut/boningar.md).
- Belägring: enheten Murbräcka, klart i regelversion 100 (v0.868, docs/beslut/enheter.md).
- Ny teknologi i en era höjer 80 %-kravet för nästa: kolla före lyft av spel att ingen faller tillbaka en era (`playerEra`).
- Symboler till teknologier: visa 3–4 förslag i en bild, stort och i 26 px på mörk bakgrund, och vänta på hans val.

**Så arbetar Gustaf** (utöver CLAUDE.md)
- En chatt per område: småsaker i samma område tas i samma chatt, ny chatt vid byte av område. Förra chatten: jordgloben, boningens fönster och lobbyn.
- Utseende: han väljer gärna bland förslag. Först korta förslag i text, sedan provbilder av alternativen i en samlad bild med rubriker
  (provritat i en kopia utanför repot, spelet ändras först när han valt).
- Provbilder: huvudlös Chrome finns (/usr/bin/google-chrome), se "Provbilder" nedan och tests/oppna-spel.mjs. Så gjordes de i förra chatten: kopiera index.html och src till /tmp, lägg
  `globalThis.VIEW = view;` efter `shown.pieces = pieces;` i kopians gameview.js, öppna ett påhittat spel med en kopia av oppna-spel.mjs (SPELROT = kopian), rikta med `VIEW.lookAt(x, z, avstånd)` och
  `VIEW.setOrbit({ azimuth, polar })` och ta skärmbild. Dunklet stängs av genom att byta `const dim = t => t >= 0` mot `const dim = t => false` i kopians terrain.js. Visa nu och förslag bredvid varandra.
- Han tyckte att det tog för lång tid 2026-12-24: skicka en stillbild av förslagen först, och filma bara det han valt. Spara koden till varje förslag tills han har bestämt sig,
  för han går gärna tillbaka till ett tidigare.
- Han skickar ofta nya önskemål medan man arbetar: gör klart, och ta med det nya i samma provbild om det hör ihop. Han svarar kort ("A", "ja"): läs det som ett ja till hela förslaget.
- Provbild av jordgloben: anropa `openGlobe` direkt med en påhittad `playerView` och byt läge med `.gw-modes [data-mode=…]`. Prova tryck med `page.touchscreen.tap` (hasTouch): samma tryck
  kan gå igenom till ett fönster som öppnas under fingret (rättat i `cityFromGlobe`).
- Säger han att något ska vara "som förut": visa en bild och fråga vilken version, innan du bygger.
- Vänta på Actions med en gräns för hur länge, och visa vad som händer: han frågade om jag hakat upp mig när en väntan aldrig tog slut. Sidans bygge kan vara märkt med förra commiten.

**Kamerareglagen på iPhone:** fungerar sedan v0.731 (Gustaf 2026-12-22).

**Gustaf har inte sagt hur det blev**
- v0.852 markerad boning på jordgloben (lysande linjer, andra trycket öppnar fönstret): vald efter provbild, inte kommenterad i spelet.
- v0.851 "varav" på egna rader i Mat och Produktion, och v0.845 guldskenet runt en markerad terrängruta: inte kommenterade i spelet.
- v0.843–0.844 jordgloben: flaggbrickor för boningar, tunna linjer mot marken, hamnar och broar, svart pil på handelns märken och sexkantigt vatten (v0.847): valda efter provbild, inte kommenterade i spelet.
- v0.844 klotet snurrar bara efter ett svep: känslan (`SWIPE`, `PACE`, `FOLLOW`, `TOUCH`, ändrat i v0.846 för att det hackade) är inte prövad på en riktig iPhone.
- v0.840 Handel på jordgloben: vald efter provbild, inte kommenterad i spelet. Fråga om det blir för trångt nära sätet.
- v0.839 Sammanknytning på jordgloben (linjer längs verkliga vägen till sätet, granssnitt.md): vald efter provbild, inte kommenterad i spelet. Linjerna rör sig hela tiden: fråga om det går mjukt på iPhone.
- v0.838 guldskenet runt markerad enhet, och v0.837 den lilla globen i spelet. Terrängen på den ritas om 1,2 s efter att nya rutor upptäckts (cirka 0,15 s på datorn): fråga om det
  hackar till på iPhone. Hackar det: dela upp `buildWorld`, eller vänta tills turen är slut.
- v0.834 källdammen där en flod börjar på en kulle: vald efter provbild, inte kommenterad i spelet.
- v0.820 lugnare fält och öken med långa sandåsar: vald efter provbild. Öknens rutor har cirka 30 % fler trianglar (`N` i `addDunes`), inte mätt på iPhone.
- v0.798: hackandet när rutor upptäcks har upphört (Gustaf 2026-12-23). Efter det har v0.801–0.805 lagt till trianglar (berg, övergångar, floder): fråga om det fortfarande går mjukt på iPhone.
  Förslag om det hackar: rita om skuggorna först när enheten står still, och bygg bara om ändrade rutor (prestanda.md).
- v0.801–0.805 berg, vattenfall, övergångar och floder på kullar: valda efter provbild, inte kommenterade i spelet. Vattenfallen syns först i ett nytt spel.
- v0.806 arbetarens brickor: inte kommenterade i spelet.
- v0.764–0.765 "Väntar på 1 trä" i boningsfönstret, och rutor när ett bygge står still (resurs saknas, eller anfall under murbygge): testade i koden, inte sedda i spelet.
- v0.781 plattorna tillbaka under boningar och utvinningar, med lite mjuk kant: vald efter provbild, inte kommenterad i spelet.
- v0.762 teknologiträdet visar alla eror, utan raden om antal: inte sett av Claude.
- v0.761 smalare övergång mellan kustvatten och hav (`BLEND_P` 3,2): vald efter provbild, inte kommenterad i spelet.
- v0.750–0.758: skott på civila, nya eror, teknologier, symboler och välkomstrutor: testade i koden, inte sedda i spelet av Claude.
- v0.733 ljusare hud för zuluerna och Egypten (Gustafs val efter provbild): inte sett i spelet.
- v0.732 kartan ut i kanterna på iPhone: inte sett av Gustaf.
- v0.724 marken under boningar, v0.725 flodkanten i öknen, v0.726 hud- och hårfärg: valda efter provbild, inte kommenterade i spelet.
- v0.696 vattnet (vågor och strandskum): inte sett i spelet. Skummets brytning vid flodmynningar har ingen sett.
- v0.695 fälten (färgfläckar): inte sett i spelet.
- v0.693 popup vid dubbeltryck på iPhone: inte provat på iPhone, orsaken är en trolig gissning.
- v0.685–0.688: resurser bort från floden, landenheten framför seglet, hoppet ombord, starkare guldring.

**Att följa upp**
- Servertiden efter v0.692: mät efter några dagars spel mot siffrorna i docs/prestanda.md (förslag 3), sedan avgör Gustaf om steg 2 och 3.
- Stora kartor: ritningstiden är inte mätt efter v0.694–0.696 (öken, fält och vatten har fler trianglar) och v0.728 (kullar med flod). Gäller särskilt iPhone.

**Erbjudet, obesvarat:** ett påbörjat bygge behåller sin resurs även om rutan byter boning (ny regelversion, boningar.md v0.764); hopp ombord även i uppspelningen av andras drag; guldpil över den markerade enheten om ringen inte räcker;
notisknapp i lobbyn; markering för boningar utan förbindelse; fler stadsnamn per civ; klädfärger per civ (nästa steg i
civ-egna utseenden, sedan egna enheter och byggnader); mjukare stigar mellan hyddorna; armar på arbetaren (har en) och bosättaren (har inga).

**Ändras inte tills vidare, ta inte upp igen** (Gustaf 2026-12-22): hamnar i instängda polarvikar, nattdrag i snittet, 
animationer på terrängrutor, notiserna på iPhone, gulare hud för östasien (nidbild).

### Gjort 2026-12-23–24 (v0.809–0.838; detaljer i docs/beslut/)
- Regler 93–97: enheter kostar ingen mat men boningen har ett enhetstak, handel mellan egna boningar (tar en runda att sätta igång), dyrare senare teknologier.
  Handel och sammanknytning med sätet använder samma förbindelse (`connectedTiles`, `cityLinks`).
- Handel: fliken i boningen och läget Handel på jordgloben (trades.js, v0.840; den gamla översikten är borttagen).
- Välvd karta med horisont och runda isiga poler (bend.js), kan stängas av under kugghjulet. Kameran stannar vid polerna.
- Jordgloben (globewindow.js): snurrar åt alla håll, tryck på en plats så glider kartan dit. Gustaf är nöjd med den: ändra inte utseendet när den lilla globen ändras.
- Den lilla globen (miniglobe.js, v0.837): terrängen fotas av från den stora globen (`terrainPicture`), riken och dunkel målas ovanpå, inget solblänk. Han provade
  många varianter och ångrade sig flera gånger; det här är den han pekade ut på en bild.
- Knappar: mörka runda med tunn linje och löpande ljus (`shinerun`): ! och ?, timglaset när allt är gjort, forskningen när inget forskas.
- Markerad enhet: pulserande starkt guldsken (v0.838).

### Gjort 2026-12-22 (v0.714–0.760; detaljer i docs/beslut/)
- v0.758 (regelversion 91): teknologin Trebuchet i medeltiden, utan effekt än; gren Belägring → Katapulter → Trebuchet → Kanoner (forskning.md).
  KBDT lyft till 91 (Gustaf 2026-12-22), UXAQ och RMNZ inte.
- v0.757 (regelversion 90): eran Renässansen, börjar med Krut; teknologin Kanoner. Utan effekt än (forskning.md). Pågående spel inte lyfta.
  Fyll på medeltiden innan någon når renässansen: fler teknologier där höjer kravet, och ett lyft spel kan falla tillbaka en era.
- v0.755 (regelversion 89): teknologierna Belägring (tidiga antiken) och Katapulter (järnåldern), utan effekt än (forskning.md). KBDT lyft
  till 89 (Gustaf 2026-12-22), UXAQ och RMNZ inte. Kolla före lyft: den som har Riddarskap men inte Katapulter faller tillbaka till järnåldern.
- v0.754 (inom regelversion 88): Riddarskap är inträdet i medeltiden, som Järnsmide i järnåldern (forskning.md). Ersätter v0.751. Gäller även KBDT.
- KBDT lyft från 84 till 88 (Gustaf 2026-12-22): galärerna fick 15 i hälsa. Båda hade alla teknologier och kan välja Riddarskap.
- v0.752 (regelversion 88): teknologin Riddarskap i medeltiden, utan effekt än (forskning.md). Pågående spel inte lyfta.
- v0.751 (regelversion 87): eran Medeltiden, börjar när alla teknologier är klara, utan effekt än (forskning.md). Pågående spel
  inte lyfta.
- v0.750 (regelversion 86): bågskytten kan döda arbetare och bosättare utan försvarare (strid.md). Pågående spel inte lyfta.
- v0.748 (regelversion 85): galärens hälsa 15 (strid.md, även hur spel lyfts dit).
- KBDT lyft från 79 till 84 (Gustaf 2026-12-22), alltså även med Pakter, Mönstring och järnåldern.
- v0.745 (regelversion 84): krigare och spjutman på galärens däck anfaller land bredvid, −25 % (strid.md).
- v0.742–0.744 (regelversion 84): bågskytt på galärens däck skjuter på två rutors håll (strid.md). Pågående spel inte lyfta; inte provat i spelet.
- v0.740–0.741 (regelversion 82–83): landenheter läker inte ombord på skepp eller i kanot och eka (strid.md). Pågående spel inte lyfta.
- v0.739: landenheter mindre på land, större ombord på galär och med egen hälsostapel där (grafik.md). Första steget: Gustaf vill göra mer med
  stridande landenheter ombord på galärer.
- v0.738 (regelversion 81): teknologin Mönstring i tidiga antiken, utan effekt än (forskning.md). Pågående spel inte lyfta.
- v0.737 (regelversion 80): Pakter och eran Sena antiken – järnåldern med Järnsmide, båda utan effekt än (forskning.md). Pågående spel
  ligger kvar på 79; Gustaf vill vänta med att lyfta dem.
- v0.734 (regelversion 79): Större förråd och färskvatten ger +2 mat var (boningar.md). KBDT, UXAQ och RMNZ lyfta till 79.
- v0.714: rörelseljuset lyser inte genom botten på kanot och eka. v0.715: kohuvud som symbol för Boskapsskötsel och Boskap.
- v0.716–0.722: nya civilisationer Mongolerna, Bysans, Egypten, Grekland (16 totalt); Sverige tre kronor, Spanien med vapen (civs.js).
- v0.717: lätt böjda armar. v0.723: mörkare koppar. v0.724: marken under boningar. v0.725: flodkanten i öknen.
- v0.726: hud- och hårfärg efter folkgrupp (`PEOPLES` i src/client/render/looks.js).
- v0.728: byggnader i dunkel som terrängen; floder skär rakt genom kullar i en ravin (grafik.md). Gustaf: ser bättre ut (provbild).
- v0.729: på tvären står kamerareglagen bredvid varandra till höger om kugghjulet (granssnitt.md).

### Gjort 2026-12-22 (v0.689–0.696; detaljer i docs/beslut/)
- v0.689: ny regel i CLAUDE.md om modell och ansträngning innan arbetet börjar.
- v0.691: minnesläckan i `drawUnits` tätad (docs/prestanda.md).
- v0.692: servern läser konto, spel och spelare samtidigt (docs/prestanda.md, förslag 3 steg 1).
- v0.693: rutorna mitt på skärmen stängs inte av iPhones klick efter dubbeltryck (granssnitt.md).
- v0.694: sanden i öknen i böljande vågor (grafik.md). Gustaf: bättre.
- v0.695: fälten har mjuka färgfläckar i stället för grästuvor (grafik.md).
- v0.696: vattnet har stilla vågor och strandskum (grafik.md).

### Gjort 2026-12-19–20 (v0.636–0.649; detaljer i docs/beslut/)
- v0.636–0.641: murar lagas drag för drag (v62), "figur" ersatt med enhetens namn (tests/enhetsnamn.mjs), stenar på kullar i kullens färg.
- v0.642: sanddyner i öknen, ljusare grästuvor (grafik.md).
- v0.643: rättat "Spelet kunde inte laddas (shown.grid.index)" när mat/produktion visades och ett nytt spel öppnades först. v0.644:
  tests/oppna-spel.mjs öppnar spel i huvudlös Chrome före varje sjösättning (hoppar över utan Chrome/playwright/three).
- v0.645–0.648: kartformen Kontinenter (mellan och stor; på stor slumpat två eller tre), spelarna jämnt fördelade, kustväg på ungefär hälften
  av paren (karta.md, tests/kontinenter.mjs). Pangea ger exakt samma kartor som förut.
- v0.646 (regelversion 63): egna hamnar vid samma vatten knyter samman boningar med sätet; inåt landet krävs väg till bryggans ruta
  (boningar.md, tests/byrakrati.mjs). Bara nya spel.
- v0.649: turtempon: Var på tå ≤ 2 h, Så snart du kan ≤ 5 h (minst 3 drag/dag), "Om en dag eller två" heter "Ses imorgon" (≤ 1 dygn) (spel.md).
- v0.650 (regelversion 64): byråkratin ger −2 produktion och −2 forskning per lös boning, golv 1; mat −1 som förut (boningar.md). UXAQ och
  KBDT lyfta till 64 (Gustaf 2026-12-20); 2FPR ligger kvar på 54.
- v0.651: alla enheter till havs 10 % mindre (grafik.md).
- v0.652: en ny hamn syns först när ägaren valt landruta (enheter.md).
- v0.653: rättat: högerklick med mus landsätter från vald galär (`askLanding`); stjärnan för andras säte visas bara när servern säger det.
- v0.654 (regelversion 65): ombord på skepp bara från land (enheter.md). UXAQ och KBDT lyfta till 65 (Gustaf 2026-12-20).
- v0.655 (regelversion 66): galären behöver minst 1 i förflyttning för att landsätta eller ta ombord (enheter.md). UXAQ och KBDT lyfta till 66.
- v0.656 (regelversion 67): sten ger +1 produktion som trä (boningar.md). UXAQ och
  KBDT lyfta till 67.
- v0.657–0.658: dubbelklick på en enhet i en egen boning ger enhetens inforuta; dubbelklick på boningens ruta öppnar fönstret (granssnitt.md).
- v0.658 (regelversion 68): ombord via egen hamn räcker med 1 i förflyttning, utan hamn krävs alla poäng (enheter.md). UXAQ och KBDT lyfta till 68.
- v0.659–0.660: kopparvapen och kopparrustning i polerad, speglande metall; flimret på överkroppen borta (grafik.md).
- v0.661: alla landenheter har rundad överkropp (`torso`, grafik.md).
- v0.662 (regelversion 69): anfall mot en boning med nedslagen mur hindrar också reparation och ny mur turen efter (strid.md).
- v0.663 (regelversion 70): bosättare och arbetare går från vattnet in bredvid ett eget skepp (enheter.md). UXAQ och KBDT lyfta till 70.
- v0.664 (regelversion 71): bågskyttens distansstyrka 2 (stenåldern) och 3 (tidiga antiken), förut 3 och 4 (strid.md). UXAQ och KBDT lyfta till 71.
- v0.665: förstörda hamnar syns som lämningar (`wrecks[i].harbor`, strid.md).
- v0.666: broarna heter Träbro & brygga och Stenbro & brygga (granssnitt.md). v0.667: rutan säger "håller 1 sten" för stenbro och stenfästning.
- v0.668: kopparrustning och kopparvapen i gyllene brons i stället för orangeröd koppar (grafik.md).
- v0.669: teknologier i nästa era visar kort vad de ger i stället för "Kräver …" i trädet (forskning.md).
- v0.670 (regelversion 72): ett bygge vars förutsättning försvunnit (skepp utan hamn) avbryts med en ruta (boningar.md).
- v0.671: kanotens och ekans insida i spelarens färg, ekan lika stor som kanoten, stenålderns bågskytt med brunt hår (grafik.md).
- v0.672: boningsfönstret: ny flik Mat, sätet under namnet, förbindelsen överst och byggnaderna som egen lista (granssnitt.md).
- v0.673 (regelversion 73): skepp utan −50 % på vattnet och oskadda mot landenheter på vattnet; "I kanot" heter "På vatten" (strid.md).
  KBDT, UXAQ och RMNZ lyfta till 73.
- v0.674 (regelversion 74): skepp och landenheter påverkas inte av varandras kontrollzon (strid.md). KBDT, UXAQ och RMNZ lyfta till 74.
- v0.675 (regelversion 75): efter ett anfall går det inte heller att börja bygga en mur där ingen står (strid.md). KBDT, UXAQ och RMNZ lyfta till 76.
- Utrett 2026-12-21: York (KBDT) fick ringmuren klar draget efter, för att 40+ produktion från den avbrutna galären fanns kvar (Claudes val i
  regelversion 72) och följde med när ett bygge valdes efter avbrottet. v0.676 (regelversion 76): produktionen går förlorad (boningar.md).
- v0.677: vikingarnas flagga är en korp i stället för torshammaren (grafik.md).
- v0.678 (regelversion 77): in i en egen boning kostar 1; en ny boning gör sin ruta till fält utom kulle (enheter.md, tests/egenboning.mjs).
  KBDT, UXAQ och RMNZ lyfta till 78.
- v0.679: koppartackorna polerade och speglande; kopparutrustningen åter i kopparresursens ton (grafik.md).
- v0.680 (regelversion 78): landenheter utan distansanfall kan inte anfalla skepp (strid.md). KBDT, UXAQ och RMNZ lyfta till 78.
- v0.681: rättat: i uppspelningen av anfall sitter enheter på vattnet i sin båt (och galären har sin last).
- v0.682: Återkalla på enheter som håller en resurs; i boningens resursflik bara byggnader med Återkalla, annars Se (granssnitt.md).
- v0.683: raden med Återkalla ligger längst ned i enhetens lilla ruta.
- v0.684: raserade boningar och förstörda utvinningar ritas som de såg ut, men utbrända (grafik.md). Gustaf: ser bra ut.
- v0.685: resurs och utvinning (även utbränd) flyttas bort från en flod som rinner genom rutan (grafik.md).
- v0.686: landenheten på galären står framför seglet, mot fören.
- v0.687: enheten hoppar upp på galären när den går ombord (egna drag, inte uppspelningen).
- v0.688: starkare guldring runt den markerade enheten (granssnitt.md).
- Prestanda: analys av seghet i docs/prestanda.md (2026-12-20). Gustaf: främst långsamt wifi, 5G går bra; inget ändrat. Där finns en bekräftad
  minnesläcka i `drawUnits` och förslag på åtgärder, inte beslutade.
- Frågorna om polvikar, färskvatten, nattdrag och erbjudandena härifrån: se "Börja här" (2026-12-22).

### Gjort 2026-12-19 (v0.565–0.649; detaljer i docs/beslut/)
- Gränssnitt och spel: tider som 5m/2h/1d, väntetid och snitt i "Väntar på", natten 22–07 räknas inte i snittet (LAN party räknar allt), rutor
  man sett delas mellan enheter (`game_players.seen`), sidan laddas om av sig själv vid ny version (update.js), versionsnumret bara i
  startmenyn, notis till alla utom värden när spelet startar, väg och bro i rutans rubrik, samma hästhuvud för de tre hästteknologierna.
- v0.598–0.603: boning på kulle hänger ihop med kullarna bredvid, hus på kullar sjunker inte in, skarpa vägar utan toning, hästar med
  nästan lodrät (v0.605 kortare) hals, kons rygg flimrar inte.
- v0.606: rättat platsbyte som nekades när en omväg var lika bra (`direct` i reachableTiles, tests/platsbyte.mjs).
- v0.607: stenfästning och stenmur högre och i stenresursens färg.
- v0.608 (regelversion 54): man väljer vilken landruta en ny hamn ligger mot, gula rutor (tests/hamnsida.mjs). Använt i XRGT.
- v0.609: gruvor på kullar är en knöl i själva kullen med öppning; vägar rundar byggnader och resurser (`roundSpots`).
- v0.610: lämningar efter förstörda fästningar och broar (`state.wrecks`), utan egenskaper. Inte sett i ett riktigt spel än.
- v0.611: trä syns i visningen av resurser, mat och produktion; två resurser bredvid varandra.
- v0.614 (regelversion 55): Beridet bågskytte kräver också Pilbåge. Värden får en fråga innan kick ur lobbyn, och den kickade kan
  inte gå med igen (`isBanned`). Inte provat i en riktig lobby än.
- v0.615 (regelversion 56): byråkrati och sammanknutna boningar (boningar.md, tests/byrakrati.mjs). Inte provat i ett riktigt spel än; bara
  nya spel. Fråga Gustaf om balansen och om blockad med enheter på vägen (han svarade inte; nu bryter de inget).
- v0.616–0.617: "boning" visas som "stad" när ägaren är i tidiga antiken eller senare (words.js; skriv texter med "boning" som vanligt, och
  texter om andras boningar genom `placeText(text, ägare)`).
- v0.618 (regelversion 57): boningens egen ruta ger varken mat eller produktion (boningar.md, tests/boningsruta.mjs). Bara nya spel.
- v0.619 (regelversion 58): storleken ger produktion, 1, 1, 2, 2, 3, 3 … (`sizeProduction`). Bara nya spel.
- v0.621: teknologiträdet omsorterat, tryck markerar kraven och följderna, knappen Forska under trädet (forskning.md).
- v0.625 (regelversion 59): ingen läkning inom fientlig gräns (strid.md). Bara nya spel.
- v0.626: anfallsrutan räknar med +1 styrka från tidiga antiken; flera försök att starta 3D-grafiken (Android, grafik.md). Fråga Gustaf om felet kommit tillbaka.
- v0.634–0.635 (regelversion 60): murar med hälsa och reparation, anfallet träffar mur och försvarare var för sig, stenmuren heter ringmur (strid.md, tests/murar.mjs). Bara nya spel. Inte provat i
  ett riktigt spel än; fråga Gustaf om balansen (pallisaden håller ungefär 4 anfall av jämnstarka, ringmuren 7).
- Claudes tidigare förslag (markeringens fläckar, ryttarnas hästar, "figuren" → "enheten", smalare ring, stänga Issues) är borttagna som
  utdaterade (Gustaf 2026-12-19); ta inte upp dem igen. Minimikrav på startplatser: Gustaf vill avvakta.

### Provbilder
- Spelet nås inte från sandlådan. Egen provsida utanför repot: three@0.160 via npm, playwright med chromium (`--use-angle=swiftshader`) och en
  route som serverar repot; index.html utan main.js kan visa ett provspel med `setActions` och `showGame` (gameview.js). Supabase-importen ersätts
  med en tom `createClient`. Laddningsskärmen "Världen skapas" måste tas bort i provet.

### Gjort 2026-12-16–18 (v0.501–0.553; detaljer i docs/beslut/)
- Resurser: utvunnen resurs ger 1–2, fast per ruta (v38, boningar.md); koppar med Bronssmide, +1 produktion, tackor och gruva med
  rundat tak och synlig ingång (forskning.md, grafik.md); resurser och gruvor på kullar ligger på kullens yta.
- Enheter (enheter.md): kopparvapen för krigare och spjutmän (+1 styrka, harnesk/hjälm/kopparsköld); ingen flintyxeknapp när
  flintan är borta; i land från vattnet tar all förflyttning (v40), samma vattenregler för arbetare/bosättare (v41); ombord och
  landsättning tar även galärens förflyttning, utom i egen hamn (v42); ombord bara i land (v43); galären kostar ingen mat (v44),
  kan inte förskansa sig, lasten går under med den; fråga "Gå ombord?"/"Landsätta …?" vid tryck; galären 0,99 i skala.
- Strid (strid.md): förskansning på egen boning direkt (v39); rättat: anfall ut på vattnet markerades inte i webbläsaren.
- Grafik/gränssnitt: teknologiträdet visar nästa era låst; jämn kant mellan boning och flod; enheter flyter mellan vattenrutor;
  antika krigarens större svärd och brun sköld; rättat: rött fel när en arbetare byggde hamn.
- CLAUDE.md: rekommendera annan modell/ansträngning när den inställda inte passar.
- v0.534–0.537: större stenbrott (bergvägg i terrasser, blockstapel, kran med block); ingen enhet på vattnet kan förskansa
  sig (även landenheter i kanot/eka/ombord, utan ny regelversion); bågskyttens skott med spänning, rekyl och salva om tre
  pilar som fastnar i marken; en enhet ombord går inte att välja – tryck väljer galären, som styr allt.
- v0.538 (regelversion 45): hästar ger +1 produktion som trä (boningar.md).
- v0.539: vald galär med en enhet ombord lyser upp landrutorna där enheten kan landsättas.
- v0.542: landsättning bara på kustrutorna intill galären, med böjd pil; vägen går fram till hamnens brygga
  (harborShore); rätt text vid landsättning från egen hamn; galärens ruta visar last (x av 1).
- v0.543 (regelversion 46): i land från egen hamn utan straff bara på bryggans ruta (tests/hamnlandning.mjs).
- v0.544 (regelversion 47): ut på vattnet / ombord via egen hamn utan straff bara från bryggans ruta.
- v0.546 (regelversion 48): i land via egen hamn (bryggans ruta) tar enhetens all förflyttning; galären behåller sin.
- v0.547–0.549: välkomstruta till bronsåldern; ensam landenhet på vattnet 20 % större; pjäser ser 2 rutor (regelversion 49,
  boningar 3; tests/sikt.mjs).
- v0.550 (regelversion 50): stenmur (Stenhuggning, 1 sten, +50 % försvar); ersätter pallisaden och tvärtom, med
  varningsruta (tests/stenmur.mjs).
- v0.551 (fortfarande regelversion 50): stenfästning (arbetare, Stenhuggning, 1 sten, +50 %, ser ut som stenmuren; ersätter
  träfästningen och tvärtom, med varningsruta; forts[ruta].kind = "stone"); pallisaden heter Träpallisad; stenmurens torn borttagna
  (Gustaf lägger till torn senare).
- v0.552 (fortfarande regelversion 50): stenbro (som träbron men 1 sten och Stenhuggning; ersätter träbron och tvärtom, med
  varningsruta; bridges[ruta].kind = "stone"; ritas som träbron, båten med, men i stenfärg).
- v0.545: vägen på bryggans landruta går fram till hamnen (terrain.js). v0.553: hamnkajen stenfärgad, bryggan av trä.
- v0.554 (regelversion 51): galären kostar åter 1 mat per runda, utöver 1 trä (enheter.md).
- v0.555 (regelversion 52): anspråk upphör bara när de återkallas (kan vara fler än resurserna); märket på resursen visar
  i anspråk/tillgängliga, röd täljare när inget är ledigt, annars grön (boningar.md).
- v0.556 (regelversion 53): skepp läker +2 i egen hamn; alla enheter läker inom vänligt sinnades och allierades gränser som
  inom den egna (strid.md, tests/lakning.mjs).
- v0.557: snitt per drag på civilisationernas knappar, omröstning om att kicka en spelare, tempot följer med in i spelet (spel.md,
  tests/kicka.mjs). Inte provat i ett riktigt spel än.
- v0.558: ingen rödfärgning av snittiden; speltempot LAN party (spel.md).
- v0.559: spel och snitt per drag totalt och per speltempo i rutan om spelaren (`turn_log.tempo`, spel.md).
- v0.563–0.564: svagt slingrande, slitna grusvägar (terrain.js, grafik.md).
- v0.568: alla resurser utom trä en tredjedel ovanligare på nya kartor (karta.md).
- Gustafs anteckningar ligger utanför GitHub (hans beslut 2026-12-19); han klistrar in dem i chatten. Lägg inte upp issues.
- Hamnar kräver ingen resurs (bara Segling) – Gustaf vill inte ändra det (2026-12-18).

### Öppet / förslag på nästa steg
- Spelprov av galären med de nya reglerna (bygga, gå ombord, landsätta, strid på vatten).
- Obesvarat sedan 2026-12-14: strid till och från vatten.
- Kopparvapnens utseende och gruvor på kullar är inte sedda i spelet av Claude – fråga Gustaf om de ser bra ut.
- Inte sett i spelet av Claude: stenmur/stenfästning (utan torn – Gustaf lägger till torn senare), stenbro, landsättningspilen,
  bågskyttens salva, det större stenbrottet, 20 % större landenhet på vattnet. Fråga Gustaf hur de ser ut.
- Supabase gratisplan (2026-12-17): ~1 900 anrop/dygn med 6 spelare (~300 per spelare) → taket 500 000/månad räcker till
  ~50 dagliga spelare. Erbjudet: se vad anropen består av och minska dem (obesvarat).

## Pågående spel
- UXAQ, RMNZ och WDSP, alla på regelversion 109 (2026-12-25). 2FPR raderades 2026-12-21 (Gustafs beslut); var på regelversion 54. FFAP spelades klart och stängdes av vinnaren 2026-12-19. Gustaf har lovat testarna att inte störa dem:
  regeländringar gäller bara nya spel om han inte ber om att lyfta. Lyft: ändra `rulesVersion` i state och räkna upp `games.version` i samma fråga.
- SHBN, AA5T, PH2M och lobbyn JP6Y raderades 2026-12-18 samt XRGT och C5TQ 2026-12-19 (Gustafs beslut). Konton och turloggen är kvar.
  Radering via Supabase-kopplingen kräver att Gustaf godkänner en fråga i appen inom två minuter.
- Eror (forskning.md): sju eror (sten → framtid), 80 % av erans teknologier ger nästa era; erabytet är klart
  (Gustaf 2026-12-18); välkomstrutan (v0.547–0.549) informerar bara spelaren om bytet.
- Teknologiträdet för nya spel (regelversion 25): Tidiga redskap från start; Träarbete, Jakt, Fiske, Flintarbete, Vägbygge kräver
  den; Jordbruk ← Jakt; Brobygge ← Vägbygge + Träarbete; nya: Pilbåge (ger Bågskytt), Boskapsskötsel (resurs Boskap), Kanotbygge
  (stridande enheter och bosättare på kustvatten/sjöar, −50 % i kanot). Antiken: Stenhuggning 40, Beridet bågskytte 44, Segling 48
  (Segling har ingen effekt än). Byggnader kräver teknologi.
- Spel (spel.md): turlogg och snitt per drag, speltempo med varningar, rutan om spelaren, värden kan kicka i lobbyn, en
  notisprenumeration per enhet, Avbryt vänlighet, ensidig diplomati gäller från nästa spelares tur (v26), deras relationer i
  diplomatirutan.
- Strid (strid.md): boning vid flod +25 % (v27), ingen flodbonus mot distansanfall (v27).
- Grafik/gränssnitt: figurer står på kullen trots flod, flod med strand och bro genom boningar, resurser i avkastningsrutan,
  forskningsknappen stor uppe till vänster, flaggknapparnas färgring.

## Gjort 2026-12-12–13 (v0.336–0.394; detaljer i docs/beslut/)
- Turlogg per spelarkonto (v0.388): snitt per drag på startsidan, tabellen `turn_log`, `games.turn_started_at` (spel.md). Speltempo i Nytt spel med varning när ens snitt inte passar (v0.389). Klickbara spelarnamn i lobbyn med ruta om spelaren (v0.390), även det egna namnet på startsidan (v0.391). Natten 00–06 räknas inte i snittet (v0.392). En notisprenumeration per enhet (v0.393; skickas vid start från v0.394).
- Regler (regelversion 11–23, se ovan). Utan ny version: återkalla fri passage, notiser om anfall/intrång/krig, Stå över (inte
  för upptagna), projekt (Samla mat, Byäldste tänker), byggnaden Redskapsbod, förstöra träfästningar, bränna andras bro/fästning
  gör relationen fientlig, start med 2 krigare, färgval i lobbyn, anspråk följer resursen till annan egen boning (`moveClaims`),
  alla teknologier med uppfyllda krav går att välja (inga 3 slumpade).
- Gränssnitt: diplomatins knappar i en kolumn, begäran bara i rutan vid turens början (och kön fastnar inte), inställningen
  "Avsluta runda kan göras när" (localStorage), helskärmsknapp, teknologiträd i forskningsfönstret (klickbart), inforutan visar
  vems gräns och kan återkalla bros/fästnings trä, "Du förstörde …" överst, spelare skrivs alltid "Civilisation (spelare)".
- Grafik: mjuka vägar till broar, gul streckad ram för rutor i fiendens kontrollzon, kugghjul som SVG, startbilden en ö,
  nya symboler för Flintarbete och Brobygge.
- Data: testspel raderade; alla fyra pågående spel flyttade till regelversion 23 (Gustafs beslut 2026-12-13).

## Gjort 2026-12-10–11 (v0.290–0.335; detaljer i docs/beslut/)
- Regler (regelversion 2–10, se ovan) och utan ny version: fri passage (begärs vid Neutral/Vänlig, ensidig; accepterad vid
  Neutral → Vänlig), Komplimang (Neutral → Vänlig), allians (vid Vänlig; spärras med grå knapp om någon är i krig med den andras
  allierade; ömsesidig fri passage), Avsluta allians (→ Vänlig), allianskallelse (`state.calls`, `answer_call`: den allierade
  tillfrågas om krig; Avstå → Vänlig; måste besvaras under turen). Knapp för att avbryta bygget.
- Rättelser: varning och gränslinje även för gräns till boning man inte sett (`foreignBorders` i vyn, v0.303; ledde till krig
  mellan Martin och Joppe i 7WF6); startsidans lista uppdateras när appen kommer fram igen (v0.305); platsbyte på mobilen (v0.296).
- Grafik: flotte för arbetare på vatten, böjd hacka, arbetaren lutar sig i hugget, facklan svingar, svältmärke ovanför boningen,
  styrkebrickan visar distansstyrkan, boningar följer kullar och växer med storleken (fler hyddor, långhus, detaljer), färgade
  diplomatiknappar (gröna/röda). Kartor: något färre berg och mindre öken.
- En annan session gjorde v0.334 (röd Ge upp-knapp) och v0.335 (diplomatins knappar två per rad; v0.336 gör dem till en kolumn).

## Gjort 2026-12-08–09 (detaljer i docs/beslut/)
- Spelarkonton (v0.284–0.289): spelarnamn + fyrsiffrig kod, tabellerna `accounts` och `account_sessions`;
  `game_players.user_id`, `games.created_by` och `push_subscriptions.user_id` pekar på `accounts`.
  Startsidan visas först; inloggningen är en ruta när man skapar/går med i ett spel. Fem fel i rad spärrar
  i 15 min. Glömd kod: räkna fram ny PBKDF2-hash (salt = slumpat UUID, 100 000 varv, SHA-256, base64) och
  uppdatera `pin_salt`/`pin_hash`. Skriv aldrig koder i repot (det är offentligt).
- Påminnelse om turen efter 3 timmar utan aktivitet, inte 21–09 (pg_cron `civalite-remind`, `cron_config`,
  `turn_reminders`).
- Regelversion per spel (`RULES_VERSION`, `rulesAtLeast`, `fromRules` i techs.js); gamla versioner borttagna.
- Karta: kustvatten, öken, mer varierad Pangea; startplatser minst 6 rutor isär.
- Fiske: arbetare med Fiske går på kustvatten i båt och utvinner fisk (fiskebåt med flagga).
- Gränsen växer vid varje ny storlek. Fem nya civilisationer (Kina, Spanien, Zulu, Ottomanerna, Aztekerna).
- Gränssnitt: kugghjul med inställningar (Huvudmeny, notiser, Ge upp), reglage för mat/produktion på rutorna,
  neonblå ring runt timglaset när allt är gjort, service worker som alltid hämtar senaste filerna.
- En annan session gjorde v0.287 (kartstorlek styr antal spelare: liten 2, mellan 4, stor 6) och v0.288
  (Skapa konto som eget läge).

## Öppet
- För lätt att bygga nya boningar: löst med byråkrati i v0.615 (regelversion 56). Tidigare: Gustaf valde 2 mat per runda till moderboningen (v0.448, regelversion 28). Claudes förslag
  (bosättaren kostar en invånare, dyrare per boning) ska inte göras (Gustaf 2026-12-15).
- Obesvarade frågor 2026-12-14: vad Segling ska ge; strid till/från vatten utöver −50 %; texten i lobbyn/varningen om tempot; ska den nya diplomatiregeln
  (v26) gälla även pågående spel (Claude avrådde utan att Gustaf beslutat).
- Teknologiträdet: att blanda teknologiernas ordning när ett spel skapas – Gustaf avvaktar (2026-12-13).
- Obesvarade frågor 2026-12-21: ska hamnar spärras i instängda polarvikar? Sötvatten ger ingen effekt – ska det? Ska nattdrag
  räknas in i snittiden per runda? Minnesläcka i drawUnits (figurernas geometrier frigörs aldrig, se docs/prestanda.md) –
  rättningen erbjuden men inte beställd.
- Återkalla/Se (v0.682–0.683) är inte provat i webbläsaren; be Gustaf säga till om något inte fungerar.
- Tabellen `move_codes` används inte längre; Gustaf vill vänta med att ta bort den.
- Byta kod i spelet (föreslaget, inte gjort).
- Gamla grenar på GitHub kan tas bort av Gustaf (allt finns på main): boning, boning-namn, flytta, notiser,
  spelarkonton, utveckling, utveckling-2, utveckling-inkompatibel, utveckling-kompatibel, versionsnummer.
- Notiser: bara Toll83 har registrerade enheter. Gustaf vill inte ha testknapp eller lobbytext (2026-12-11).
- Grafik som Claude inte sett i 3D (inga skärmbilder här): mjuka vägar till broar och vägen mellan två broar, gula streckade
  zonrutor, samt äldre: flotten, hackan, facklan, svältmärket, boningarna. Be Gustaf om skärmbilder vid behov.
- Obesvarade frågor: ny boning med fullt matförråd (nu tomt)? Svarstexter med "upphöra med fientligheterna" kvar.
- Claudes val (obekräftade): vid krig flyttas enheter inte ut när en gräns anläggs/utökas; matförrådet rörs inte under en tur med
  matbrist; allierad med båda sidor tillfrågas inte; all väg till krig ger allianskallelse; bara stridande figurer har
  kontrollzon; fri passage försvinner vid Fientlig/Krig; Större förråd och Redskapsbod kostar 30, Redskapsboden kräver ingen
  teknologi; projekt sparar ingen produktion och ger fast +2; Stå över räknas inte som agerat (läker); "namn på enheten" i
  "Du förstörde …" tolkat som hemboningen; ägaren till en bränd bro/fästning får en ruta.
- Tips: `sh tests/kor-alla.sh | tail -1` döljer felkoden; kontrollera `$?` innan push. Starta inte `kor-alla.sh` utan timeout
  (ett test som hänger blockerar i flera minuter). deno finns inte i sessionen, men `npm i deno` i en tom mapp utanför repot ger den.
- Telefonen kan ligga kvar på gammal version tills sidan laddas om; ny server + gammal sida kan ge fel (t.ex. `ev.unit.type`).
