# Forskning och teknologier

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Forskning (Gustafs beslut): forskning per runda = summan av spelarens boningars storlek × hastighet
  (`researchPerRound`). En teknologi i taget (`state.research[seat] = { tech, points }`,
  serveråtgärd `set_research`); när poängen räcker (vid turslut) får spelaren den och överskottet
  sparas. Forskningsknappen uppe till vänster bredvid bakåtpilen: kolv när man inte forskar, annars
  teknologins symbol (`icon` i techs.js) med en ring som sluts i takt med forskningen;
  fönstret i src/client/researchwindow.js. Ny teknologi visas som ett kort meddelande. Kartan ritas
  om när resurser eller förädlade rutor ändras.
- Forskningsfönstret (Gustafs beslut 2026-12-03): mindre beskrivande text (ingen förklaring av hur
  forskning räknas, inget "Låser upp:"-prefix, kortare effekttexter). Antalet rundor kvar visas som ett
  runt fickur med siffran i tavlan (`watch` i researchwindow.js), ett streck när ingen forskning sker;
  kostnaden visas bara i förloppet för det man forskar på.
- Forskningsfönstret stängs direkt när man valt en teknologi (Gustafs beslut 2026-12-03).
- Gustafs beslut 2026-12-04 (ersätter Ridning samma dag): Hästtämjning (`horsetaming`, kräver Jakt, kostnad 10, nu 20) visar hästar och
  låter arbetare förädla dem; Hästridning (`horseriding`, kräver Hästtämjning, 14, nu 28) ger krigare häst; Skjuta från hästryggen
  (`horsearchery`, kräver Hästridning, 18, nu 36) ger bågskyttar häst. Kostnaderna är Claudes förslag. Utrustning kräver alltid sin teknologi. Flintarbete ger nu flintyxa till krigare (inte uppgradering till yxkrigare).
- Gustafs beslut 2026-12-04: forskningsvalen slumpas. Varje gång spelaren ska välja dras `RESEARCH_CHOICES` (3) teknologier
  bland dem spelaren kan forska på (alla förutsättningar klara); finns färre visas alla. Valen står kvar tills en teknologi
  blir klar och dras då om (`researchOffer` i research.js; beror på spelaren och antalet teknologier hen har, Claudes lösning så att
  de inte går att slumpa om genom att ladda om). Bara de tre kan väljas (servern nekar andra); man kan byta mellan dem.
  Spelets hemliga slump `state.researchSalt` skickas inte till spelarna (äldre spel använder decoSalt). Vyn: `researchOptions`.
- Gustafs beslut 2026-12-04: Fiske är gömd (available: false) tills fisk kan förädlas; fisken syns därför inte på kartan så länge.
- Gustafs beslut 2026-12-04 (v0.149): alla teknologier kostar dubbelt så mycket forskning som förut (`cost` i techs.js ×2).
- Gustafs önskemål 2026-12-09 (v0.276): Fiske tillbaka (fisken syns på kartan med den), men bara i spel med regelversion 3
  (`fromRules: 3` i techs.js); pågående spel får inte nya forskningsval. Fisk kan fortfarande inte utvinnas.
- Gustafs önskemål 2026-12-11 (v0.333): forskningen följer samma logik som produktionen. Byter eller avbryter man en pågående forskning
  går poängen förlorade (spelet frågar först om det finns poäng), och när en teknologi blir klar börjar poängen om från 0. Poäng som
  samlas medan ingen forskning pågår sparas till nästa val. Regelversion 10; spel med version 1–9 behåller poängen vid byte och överskottet.
- Gustafs önskemål 2026-12-13 (v0.374): Flintarbetes symbol är samma kantiga flintskärva som resursen flinta (förut en diamantliknande spets).
- Gustafs önskemål 2026-12-13 (v0.376): Brobygges symbol är en enkel stenbro med ett valv över en våg.
- Gustafs önskemål 2026-12-13 (v0.380): forskningsfönstret har "Visa teknologiträdet": kolumner efter djup, linjer från kraven, klar (grön), forskar nu (guld), kraven uppfyllda (ljus), låst (dov); bara teknologier som finns i spelets regelversion. På mobilen kan trädet dras i sidled. (Att blanda teknologiernas ordning per spel avvaktar Gustaf med; de slumpade 3 valen är kvar.)
- Gustafs önskemål 2026-12-13 (v0.382): "Visa teknologiträdet" är en knapp direkt över "Välj forskning". I trädet går de teknologier som står bland valen just nu att trycka på (på ens tur) för att börja forska på dem; de med uppfyllda krav som inte är bland de 3 valen är streckade, "Inte bland valen nu".
- Gustafs önskemål 2026-12-13 (v0.383): begränsningen till 3 slumpade val är borta – listan och trädet visar alla teknologier vars krav är uppfyllda (`researchOffer` = `availableTechs`), i alla spel (ändrar inget i spelets tillstånd). Ersätter beslutet 2026-12-04 om slumpade val.
- Gustafs beslut 2026-12-14 (v0.397, regelversion 24): Stenhuggning går att forska på i nya spel (`fromRules: 24`); den visar sten
  och arbetare kan bygga stenbrott. Äldre spel har den inte. `researchOffer`/`setResearch` tar nu hänsyn till `fromRules`.
- Gustafs plan 2026-12-14 för eror: stenåldern, antiken, medeltiden, renässansen, industrialismen, modern, framtiden. Man går
  vidare till nästa era när man har forskat fram 80 % av sin eras teknologier; alla teknologier räknas. Erabytet ska ändra
  boningars och enheters utseende och egenskaper med mera. Stenhuggning hör till antiken. Ej byggt än.
- Gustafs beslut 2026-12-14 (v0.398): erorna finns i koden utan verkan i spelet: `ERAS` och `era` på varje teknologi i techs.js,
  `eraProgress`/`playerEra` (80 %, `ERA_SHARE`; alla teknologier räknas, bara de som finns i spelets regelversion). Teknologiträdet
  visar erorna bredvid varandra med namn, "x av y" och hur många som krävs för nästa era; djupet räknas inom eran och krav från en
  tidigare era ritas utan linje (Claudes val, annars går linjen genom hela stenåldern). Stenåldern: dagens tio; antiken: Stenhuggning.
- Gustafs beslut 2026-12-14 (v0.399): teknologier i senare eror går att forska på när som helst (inget lås), men man går in i en
  ny era först när 80 % av den tidigare erans teknologier är klara. Varje teknologi har sin egen kostnad (ingen lägsta kostnad per
  era); senare eror kostar mer. Stenhuggning kostar 40 (Claudes förslag; inga spel med regelversion 24 fanns, så ingen ny version).
- Gustafs beslut 2026-12-14 (v0.400, regelversion 25): byggnaderna kräver teknologi: Pallisad – Träarbete (som man har från start),
  Större förråd – Jordbruk, Redskapsbod – Tidiga redskap. Tidiga redskap (`earlytools`) är en ny teknologi i stenåldern; kostnad 20
  och krav Träarbete är Claudes förslag. `requires`/`requiresRules` på byggnaden (buildings.js), `buildProblem(type, techs, world)`.
  Byggnader man inte kan bygga syns inte; forskningen visar byggnaden bland det teknologin låser upp. Äldre spel: som förut.
- Gustafs beslut 2026-12-14 (v0.401, regelversion 25, inga spel med den versionen fanns): Tidiga redskap är teknologin man har
  från start (kostnad 0) i stället för Träarbete. Träarbete kräver Tidiga redskap och forskas fram (kostnad 12, Claudes förslag);
  trä syns först med den. `startTechs(rules)` i techs.js; äldre spel börjar som förut med Träarbete (`START_TECHS`).
  Test som förutsätter Träarbete från start använder tests/hjalp-tra.mjs.
- Gustafs beslut 2026-12-14 (v0.402, regelversion 25): Jakt, Fiske, Jordbruk och Flintarbete kräver Tidiga redskap i stället för
  Träarbete (`requires25` i techs.js, `techRequires(t, rules)`); äldre spel har kvar Träarbete som krav.
- Gustafs beslut 2026-12-14 (v0.403, regelversion 25): Vägbygge kräver Tidiga redskap; Brobygge kräver både Vägbygge och Träarbete.
- Gustafs beslut 2026-12-14 (v0.404): Skjuta från hästryggen hör till antiken (Hästridning stannar i stenåldern) och kostar 44 i
  spel med regelversion 25 (`cost25`, `techCost(t, rules)`); äldre spel 36. Stenåldern har nu 10 teknologier i nya spel (8 krävs).
- Gustafs önskemål 2026-12-14 (v0.405): Skjuta från hästryggen heter Beridet bågskytte (i alla spel; bara namnet).
- Gustafs beslut 2026-12-14 (v0.406, regelversion 25): Jordbruk kräver Jakt (i stället för Tidiga redskap).
- Gustafs önskemål 2026-12-14 (v0.407, regelversion 25): teknologin Boskapsskötsel (`husbandry`, stenåldern) visar resursen Boskap
  (`cattle`), som fungerar som vilt: +1 mat per runda när rutan är förädlad. Claudes val: kräver Jakt, kostar 20, förädlas med hage
  (`pasture`, som hästar), ligger på fält och tundra. Utseende: en ko och ett får. Förekomst i nya kartor: vete, vilt och boskap
  ungefär lika vanliga, boskap lite ovanligare (vilt 0,1 → 0,123; boskap 0,082; ca 480/490/420 per 60 kartor). Stenåldern har nu
  11 teknologier i nya spel (9 krävs).
- Gustafs beslut 2026-12-14 (v0.408, regelversion 25): teknologin Pilbåge (`archery`, stenåldern, kräver Jakt, kostnad 20 – Claudes
  förslag) ger Bågskytt; i nya spel kräver Bågskytt Pilbåge i stället för Jakt (`requires25` på enheten, `buildRequires`).
  Stenåldern har nu 12 teknologier i nya spel (10 krävs).
- Gustafs beslut 2026-12-14 (v0.409, regelversion 25): Kanotbygge (`canoebuilding`, stenåldern, kräver Träarbete och Fiske; kostnad
  24 – Claudes förslag). Stridande enheter går på kustvatten och sjöar, inte hav, med samma förflyttningsregler som arbetarna
  (`canoe` i terrain.js, unitMoveCost). Utseende: enheten sitter utan underkropp i en halv urgröpt stock (models.js, canoeBase,
  seatInCanoe); sockeln döljs på vattnet. Enheter till häst kan inte gå i kanot (Gustafs beslut 2026-12-14, v0.410). Strid från eller mot vattnet följer de vanliga reglerna (inget särskilt än).
- Gustafs beslut 2026-12-14 (v0.413): bosättare med Kanotbygge går också på kustvatten och sjöar (inte hav), på arbetarnas flotte;
  en boning kan inte anläggas på vattnet (foundCityProblem).
- Gustafs önskemål 2026-12-14 (v0.423, regelversion 25): Segling (`sailing`, antiken) kräver Träarbete och Kanotbygge. Ingen
  effekt än; kostnad 48 (Claudes förslag).
- Gustafs beslut 2026-12-15 (v0.466, regelversion 30): teknologier i en senare era än ens egen går inte att forska på (inte bland
  valen, servern nekar `set_research`). Man går över till nästa era när man har 80 % av sin eras teknologier (`playerEra`,
  `eraAllowed` i techs.js). I teknologiträdet står "Kräver antiken" (osv.) på sådana teknologier i stället för kostnaden.
  Version 29 och äldre: alla eror när som helst.
- Gustafs önskemål 2026-12-15 (v0.480): eran som hette Antiken heter "Tidiga antiken – bronsåldern" (bara namnet; id `ancient`).
- Gustafs beslut 2026-12-15 (v0.481, regelversion 36): ny teknologi Bronssmide (tidiga antiken, kostnad 36 – Claudes förslag, ingen
  effekt än, städ och hammare). När man går över till tidiga antiken är den erans enda val; alla andra teknologier i eran kräver
  den utöver sina egna krav (`ERA_GATE` i techs.js). Version 35 och äldre: ingen Bronssmide.
- Gustafs önskemål 2026-12-15 (v0.481): teknologiträdet visar inte teknologier i en senare era än ens egen (regelversion 30 och
  senare; förut med texten "Kräver …"). Eran man är i säger fortfarande hur många som krävs för nästa era.
- Gustafs beslut 2026-12-15 (v0.482, ändrar v0.481 inom regelversion 36): man går in i tidiga antiken först när Bronssmide är
  framforskad. Bronssmide går att forska på när man har 80 % av stenålderns teknologier (`playerEra`, `eraAllowed`); den syns i
  trädet först då, och stenålderns rad säger "11 för Bronssmide". Version 30–35: 80 % räcker för nästa era.
- Gustafs beslut 2026-12-15 (v0.486): när en spelare forskat fram Bronssmide (går in i tidiga antiken) försvinner flinta som
  resurs för hen (`hiddenBy: "bronzeworking"` i resources.js: syns inte, ger ingen produktion, ingen utrustning), och flintyxan
  försvinner från hens enheter, färdig eller på väg (endTurn, när teknologin lärs). Claudes val: ingen ny regelversion, eftersom
  Bronssmide bara finns från version 36 och ingen i de pågående spelen (AA5T, PH2M) har den än. Förädlingen (gruvan) står kvar på kartan.
- Gustafs önskemål 2026-12-15 (v0.487): när Bronssmide lärs tas också spelarens förädlingar av flinta (gruvorna) bort från kartan
  (endTurn; ägaren enligt improvementOwner). Andras flintgruvor står kvar tills de själva lär sig Bronssmide.
- Gustafs önskemål 2026-12-16 (v0.503): Bronssmide visar resursen koppar (`copper` i resources.js), som arbetare kan utvinna.
  Utströdd när kartan skapas, vanligast på kullar och ovanligare på fält, öken och tundra (andelarna Claudes förslag: kulle 15 %,
  fält 3 %, öken 4 %, tundra 3 % före de andra resurserna; i praktiken ca 9 % av kullarna och 2–4 % av de andra). Ger inget mer
  än resursen än. Ingen ny regelversion. AA5T och PH2M fick koppar strödd på sina kartor samma dag (Gustafs beslut; ingen
  hade Bronssmide): samma andelar på rutor utan resurs, slumpat i databasen. AA5T fick 4 (2 kullar, 2 fält), PH2M 1 (tundra).
- Gustafs beslut 2026-12-16 (v0.505): en boning med minst en utvunnen koppar får +1 produktion per runda, oavsett mängd och om
  den är i anspråk (`cityProduction: 1`, samma regel som trä och flinta från version 33). Claudes val: ingen ny regelversion,
  eftersom ingen i de pågående spelen har Bronssmide än.
- Gustafs önskemål 2026-12-16 (v0.509): teknologiträdet visar också nästa era (låst), så att stenåldersspelare ser tidiga antiken.
  Bronssmide står som "Kräver N av stenåldern", de andra som "Kräver tidiga antiken – bronsåldern". Eror längre fram syns inte.
- Gustafs önskemål 2026-12-22 (v0.762): teknologiträdet visar alla eror och alla teknologier (senare eror låsta), och raden "x av y · N för …"
  under erans namn är borttagen. Ersätter "Eror längre fram syns inte" (v0.509).
- Gustafs önskemål 2026-12-19 (v0.594): välkomstrutan till bronsåldern säger också att flinta inte längre är en resurs men att koppar nu är det.
- Gustafs önskemål 2026-12-19 (v0.604): Hästtämjning, Hästridning och Beridet bågskytte har samma symbol, bara ett hästhuvud.
- Gustafs beslut 2026-12-19 (v0.614, regelversion 55): Beridet bågskytte kräver Pilbåge utöver Hästridning (`requires55`). Pågående
  spel (version 54 och äldre) behåller bara Hästridning.
- Gustafs önskemål 2026-12-19 (v0.621): teknologiträdet sorterat i höjdled så att inga linjer korsar varandra (`placeRows` i techlayout.js, förut
  9 korsningar) och teknologier som hör ihop ligger i höjd med varandra. Ett tryck markerar en teknologi, kraven ett led bak, det den
  leder till ett led fram och linjerna emellan; krav från en tidigare era får då en streckad linje. Claudes val: forskningen startas med
  knappen Forska under trädet (ändrar v0.382, där ett tryck i trädet startade den direkt); där står också vad teknologin ger.
- Gustafs önskemål 2026-12-21 (v0.669): i teknologiträdet visar rutorna för nästa eras teknologier kort vad de ger (`SHORT` i researchwindow.js,
  t.ex. "Koppar, spjutman") i stället för "Kräver tidiga antiken …". Trycker man på en står kravet kvar i rutan under trädet. Undertexten är en rad.
- Gustafs beslut 2026-12-22 (v0.737, regelversion 80): ny teknologi Pakter (`pacts`) i tidiga antiken, tom tills vidare, symbol handslag. Ny era
  Sena antiken – järnåldern (`iron`), som börjar när Järnsmide (`ironworking`) är framforskat; det går att forska på vid 80 % av tidiga antiken
  (4 av 5), som Bronssmide. Samma symbol som Bronssmide. Järnsmide har ingen effekt än, och utseende och bonusar är som i tidiga antiken.
  Kostnaderna (Pakter 40, Järnsmide 60) är Claudes förslag. Pågående spel lyfts inte än (Gustaf): vänta tills teknologierna ger något.
- Gustafs beslut 2026-12-22 (v0.738, regelversion 81): ny teknologi Mönstring (`muster`) i tidiga antiken, tom tills vidare, symbol fälttecken.
  Kostnad 40 är Claudes förslag. Eran har nu sex teknologier, så Järnsmide kräver 5 av 6.
- Gustafs beslut 2026-12-22 (v0.751, regelversion 87): ny era Medeltiden (`medieval`), som börjar när spelaren har forskat fram alla teknologier i
  stenåldern, bronsåldern och järnåldern (`ALL_BEFORE`, `needsAllBefore` i techs.js), alltså inte vid 80 % och utan inträdesteknologi. Den har
  inga teknologier och ingen effekt än; utseende och bonusar är som i antiken. En ruta välkomnar spelaren. Claudes val: i teknologiträdet står
  "alla för medeltiden" vid järnåldern, och medeltiden får ingen egen kolumn förrän den har teknologier.
- Gustafs beslut 2026-12-22 (v0.752, regelversion 88): medeltidens första teknologi Riddarskap (`chivalry`), tom tills vidare, symbol riddarhjälm
  (hans val bland fyra). Går att forska på så fort man är i medeltiden. Kostnad 80 är Claudes förslag.
- Gustafs beslut 2026-12-22 (v0.754, ändrar v0.751–0.752 inom regelversion 88): Riddarskap är medeltidens inträdesteknologi (`ERA_GATE`), som
  Bronssmide och Järnsmide. Medeltiden börjar när den är framforskad, inte när alla tidigare teknologier är klara. Claudes tolkning: den går att
  forska på vid 80 % av järnåldern, som de andra; nu räcker alltså Järnsmide. `ALL_BEFORE` är borttagen (inget spel använde version 87).
- Gustafs beslut 2026-12-22: Riddarskap ska kräva 80 % av järnåldern, som de andra inträdesteknologierna (inte alla tidigare teknologier).
- Gustafs beslut 2026-12-22 (v0.755, regelversion 89): två nya teknologier, tomma tills vidare: Belägring (`siege`) i tidiga antiken, kräver
  Stenhuggning, symbol murbräcka; Katapulter (`catapults`) i järnåldern, kräver Belägring, symbol katapult (hans val). Kostnaderna 48 och 70 är
  Claudes förslag. Järnsmide kräver nu 6 av 7 och Riddarskap 2 av 2.
- Gustafs beslut 2026-12-22 (v0.757, regelversion 90): ny era Renässansen (`renaissance`), som börjar när Krut (`gunpowder`, symbol kruttunna) är
  framforskat; går att forska på vid 80 % av medeltiden (i dag Riddarskap). I eran finns också Kanoner (`cannons`, symbol kanon), som kräver Krut.
  Eran och båda teknologierna är tomma tills vidare. Kostnaderna 100 och 110 är Claudes förslag.
- Gustafs beslut 2026-12-22 (v0.758, regelversion 91): ny teknologi Trebuchet (`trebuchet`) i medeltiden, kräver Katapulter, och Kanoner kräver
  Trebuchet (`requires91`). Grenen blir Stenhuggning → Belägring → Katapulter → Trebuchet → Kanoner. Tom tills vidare, symbol laddad trebuchet med
  motvikt (hans val). Kostnad 90 är Claudes förslag. Krut kräver nu 2 av 2 i medeltiden.
- Gustafs beslut 2026-12-23 (v0.766), tills vidare: järnåldern, medeltiden och renässansen är dolda (`HIDDEN_ERAS` i techs.js). De syns inte i
  teknologiträdet och går inte att forska på; tidiga antiken – bronsåldern är sista eran. Koden är kvar: ta bort eran ur listan för att visa den igen.
  Ingen ny regelversion behövdes, inget spel låg på 80 eller högre.
- Gustafs beslut 2026-12-23 (v0.767): teknologiträdet visar alla åtta erorna, från Stenåldern till Framtiden. Eror utan synliga teknologier (allt efter
  bronsåldern) är tomma med bara namnet. Upplysningen mellan renässansen och industrialismen övervägdes men togs inte med.
- Gustafs beslut 2026-12-23 (v0.814, regelversion 95): forskningen gick för fort senare i spelet (UXAQ: cirka 5,5 rundor per teknologi till runda 30, sedan 2–3).
  Den enkla lösningen först: senare teknologier i stenåldern och alla i tidiga antiken är dyrare (`cost95`). Talen är Claudes förslag, uträknade för 4–6 rundor
  per teknologi med spelarnas takt i UXAQ. Oförändrade: Träarbete 12, Jakt 16, Fiske 16, Flintarbete 20, Vägbygge 24. Pilbåge och Jordbruk 20 → 28, Hästtämjning
  och Boskapsskötsel 20 → 35, Kanotbygge 24 → 45, Brobygge 32 → 55, Hästridning 28 → 60, Bronssmide 36 → 80, Stenhuggning, Pakter och Mönstring 40 → 90,
  Beridet bågskytte 44 → 110, Segling 48 → 110, Belägring 48 → 120. De dolda erorna (60–110) måste höjas innan de visas igen.
- Gustafs beslut 2026-12-25 (v0.874, regelversion 102): ny teknologi Skrift (`writing`) i tidiga antiken, som ger byggnaden Bibliotek (boningar.md). Kräver bara Bronssmide,
  kostar 90 som Pakter och Mönstring. Symbol: fjäderpenna (hans val). Tidiga antiken har nu åtta teknologier. Äldre spel har ingen Skrift.
- Gustafs beslut 2026-12-25 (v0.879, regelversion 103): Beridet bågskytte kräver också Mönstring (utöver Hästridning, Pilbåge och Bronssmide), och Pakter kräver
  Skrift (`requires103`). Version 102: utan dem. Den som redan har teknologin behåller den. Claudes val: datorspelaren forskar på Skrift före Pakter.
- Gustafs beslut 2026-12-25 efter provbild (v0.882): trädet visar ingen linje från erans inträde (Bronssmide) till en teknologi som har ett annat krav i samma era
  (Beridet bågskytte, Belägring, Pakter; `treeRequires`). Kravet att vara i eran gäller som förut.
- Gustafs beslut 2026-12-25 (v0.884, regelversion 104): byter man forskning försvinner hälften av poängen, och resten ligger kvar på den teknologin
  (`research[plats].saved`, `researchAfterSwitch`), som för produktionen (boningar.md). En ruta varnar och frågar först. Version 103: allt går förlorat.
- v0.929 (Gustaf 2026-12-26): kort beskrivning av Brobygge: "broar och bryggor, så att enheter inte stannar vid floder". Reglerna är oförändrade.
- v0.937 (Gustaf 2026-12-26, val B av två förslag): forskningsknappens ring har en bit per runda forskningen tar med dagens takt, de
  avklarade blå, och rundorna kvar står i en siffra nere till höger. Ersätter ringen efter forskningspoäng. Boningarnas produktionsring
  är oförändrad.
