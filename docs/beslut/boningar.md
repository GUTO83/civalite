# Boningar: gränser, mat, produktion, resurser, fönster

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Boning: nybyggaren anlägger den på sin ruta (behöver förflyttning kvar) och försvinner. Minst två
  rutor till närmaste boning (`CITY_MIN_DIST`). Brukar sin ruta + rutorna runt (`CITY_WORK_RADIUS`)
  och samlar mat (tillväxt) och produktion när ägaren avslutar turen; andra ser inte vad den samlat.
  Fiender kan inte gå in i en boning. Namn ur civilisationens lista (`cityNames` i civs.js).
  Andra spelare ser anläggningen i uppspelningen om de såg rutan.
- Boningen har `size` (börjar på 1) och `territory` (rutornas index). Gränsen växer (Gustafs
  beslut): första gången boningen når storlek 2, 4, 6 … (`growsBorderAt`, varannan; `city.peak` =
  största storlek, så krympa och växa igen ger ingen ny) får den `city.expand` += 1. Ägaren väljer en
  utforskad ruta intill gränsen som inte hör till någon boning, land eller vatten (`borderCandidates`,
  serveråtgärd `expand_border`/`expandBorder`); rutans mat och produktion går sedan till boningen.
  Spelaren måste välja direkt när det blir dennes tur (Gustafs beslut 2026-12-03): valläget startar av
  sig självt (efter uppspelningen), gula ramar, panelen säger vad man ska göra, och det går inte att
  lämna eller avsluta turen förrän en ruta är vald (utom när ingen ruta finns: "Stäng"). Valet finns
  inte längre i boningens fönster. Rött utropstecken under timglaset ("X kan utöka sin gräns"). Gräns i ägarens färg runt
  området. Namnskylt under boningen med storleken längst till höger. Ägaren kan byta namn på sin
  tur (`rename_city`, högst `CITY_NAME_MAX` tecken, unikt); fältet öppnas direkt när boningen anläggs.
  Gränsen (render/borders.js, Gustafs önskemål) följer kullarnas yta (`terrain.hillHeight`) och
  ritas alltid ovanpå terrängen och vattnet (ingen djuptest), men aldrig genom figurer och boningar:
  de märker sina bildpunkter i stencilbufferten (`PIECE_STENCIL` i palette.js) och gränsen hoppar
  över dem. Markeringar ritas ovanpå gränsen.
- Boningens fönster (src/client/citywindow.js): dubbelklick (dubbeltryck) på en egen boning öppnar
  ett större fönster med flikarna Översikt (mat som liggande stapel: hela = produceras, röd = äts,
  resten = överskott; tillväxt; produktion per runda, bygge,
  resurser inom gränsen; pennan bredvid namnet byter namn) och Produktion (förlopp och val, i kategorierna
  Enheter och Byggnader – Gustafs önskemål; inga byggnader finns än, Gustaf bestämmer vilka).
  Teknologikrav (Gustafs beslut): vissa enheter och byggnader kräver en teknologi (`requires`) för att
  både synas och kunna produceras – utan den syns de inte i produktionslistan (`buildProblem`;
  servern nekar `set_build`). Forskningsfönstret visar vad en teknologi låser upp. Byggnader ska
  följa samma regel när de läggs till. Esc/tryck utanför stänger.
  Ett klick visar kort info.
- Produktion: En sak byggs i taget (`city.build`); kostnad `cost` i
  UNIT_TYPES (krigare 10, nybyggare 20 – Gustaf kan justera). Förrådets produktion går till bygget;
  enheten blir klar när ägaren avslutar turen och ställs i boningen (eller på en ledig ruta inom
  området), överskottet sparas och spelaren väljer nytt. Nybyggare minskar inte storleken (än).
  Boningens egen ruta ger minst 1 produktion (`CITY_CENTER_MIN`, som i Civ).
- Mat och tillväxt (Gustafs beslut): invånarna äter `FOOD_PER_SIZE` (2) mat per storlek och runda
  (`cityFood`; ändrat i regelversion 114, sist i filen). Överskottet samlas i `city.food` tills det når `growthNeeded(storlek)` (15 + 6 per
  storlek, som Civ 5 – Claudes förslag); då växer boningen 1 och resten sparas (`growCity`). Vid
  underskott minskar det samlade; när det är slut krymper boningen 1 per runda (minst 1) tills maten
  räcker. Fönstret visar stapeln och "växer/krymper om N rundor" (`growthOutlook`).
- Boningens resurser (Gustafs beslut 2026-12-03, ersätter förrådet): alla resurser kräver att en
  arbetare förädlat rutan (`state.improvements`: { rutindex: resurs }, en resurs per ruta). Resurser
  hör till en boning (Gustafs beslut): varje förädlad ruta ger 1 av resursen till arbetarens
  hemboning (boningen som byggde den, `unit.home`; sparas i `state.improvedFor` { rutindex: boning },
  även om rutan ligger inom en annan egen boningsgräns) så länge den är förädlad – inget samlas per
  runda (`cityResources`/`improvementCity`; två förädlade skogsrutor = 2 trä). Äldre rutor och
  arbetare utan hemboning räknas till boningen vars gräns rutan ligger inom. Att flytta resurser
  mellan boningar ska kräva en handelsman (enhet, kommer senare – Gustaf specificerar). Andra ser
  inte `improvedFor`. Vissa enheter och byggnader kräver 1 av
  en resurs (`needs` i UNIT_TYPES; ingen enhet kräver någon nu – resurser ger utrustning, se enheter.md, Gustafs beslut 2026-12-04):
  de kan bara väljas när boningen har en ledig (`buildResourceProblem`, servern nekar), och när de är
  klara tas 1 i anspråk (`unit.uses = { city, resource }`; bygget väntar om ingen längre är ledig).
  Dör enheten blir resursen ledig igen (Gustafs beslut; `cityResourceBalance` räknar total/i
  anspråk/ledig). Fönstret visar "Boningen har: Trä 2 (1 i anspråk)"; produktionslistan "tar 1 trä"
  eller "Kräver 1 trä". Andra ser inte vem som använder vad; förädlade rutor syns på utforskade
  rutor (`view.map.improvements`). Gamla spels `city.storage` används inte längre.
  Boning → by → stad (namn per storlek) är inte bestämt.
- Boningens ruta (Gustafs beslut 2026-12-03): när en boning anläggs försvinner all terräng och alla
  resurser från rutan – kvar står bara boningen. Utseende: ingen dekor (träd, gräs, stenar) och ingen
  resursmodell på boningsrutan (terrain.js, cityTiles). Regler: resursen och en förädling på rutan tas
  bort i `foundCity` (ett arbete där avbryts), och `resourcesOnTile` ger inga resurser på en boningsruta
  (inte heller sådana som alltid hör till terrängen). Rutans mat och produktion räknas som förut.
- Boningsfönstret stängs direkt när man valt vad som ska produceras (Gustafs beslut 2026-12-03).
- Boningsfönstrets resurser (Gustafs beslut 2026-12-03): en tredje flik "Resurser" bredvid Produktion
  (senare ska man där kunna föra över resurser till andra boningar; än så länge visar den vad boningen
  har och hur många som är i anspråk). I Översikt visas boningens resurser bara som ikoner med namnet
  under och antalet i ett litet märke i ikonens hörn (`RESOURCE_ICONS` i resourceicons.js); raderna
  "Resurser på marken" och "Boningen har" och den långa förklaringen är borttagna.
- Produktionsfliken visar rundor kvar som ett fickur med siffran i tavlan, som forskningsfönstret (`watch.js`; Gustafs beslut 2026-12-03).
- Gustafs beslut 2026-12-04: alla enheter kostar dubbelt så mycket produktion (nybyggare 40, krigare 20, bågskytt 28, arbetare 30);
  kalibreras mer senare.
- Gustafs beslut 2026-12-04: Vilt och Vete ger boningen +1 mat per runda för varje sådan resurs den har tillgänglig (förädlad
  ruta som hör till boningen; `cityFood` på resursens rad i resources.js, `cityYields(map, city, speed, resources)`). Ersätter att
  resurser inte ger någon mat (de ger fortfarande inget på själva rutan).
- Gustafs beslut 2026-12-05 (v0.151): första byggnaden, Pallisad (trämur, `palisade` i `BUILDINGS` i buildings.js). Kräver att boningen
  har 1 ledigt trä; byggs som en enhet (`city.build`) och står sedan i `city.buildings` (en av varje), trät tas i anspråk när den
  är klar (`resourcesInUse`). Kostnad 30 produktion (Claudes förslag). Visas under Byggnader i produktionsfliken och i Översikt.
  Vad den gör (försvar) bestämmer Gustaf senare. Från v0.152 syns den som en trämur på kartan, även för andra som ser boningen
  (Claudes val: vyn skickar boningens `buildings` till alla som ser den; se grafik.md).
- Gustafs beslut 2026-12-05 (v0.158): resursikonerna i boningsfönstret (Översikt och Resurser) går att klicka på; ett litet fönster
  (samma som infosymbolerna) förklarar vad resursen ger, t.ex. "Vete: +1 mat per runda." Texten byggs ur regeldata
  (`resourceEffects` i cityresources.js: mat, utrustning, enheter/byggnader som kräver resursen; annars "Ger inget än").
- Gustafs beslut 2026-12-05 (v0.162): i fliken Resurser visar märket på resursikonen lediga/alla (t.ex. 0/1: täljaren är de som inte
  tagits i anspråk, nämnaren alla boningen har); texten "N i anspråk"/"alla lediga" är borttagen. Översikt visar bara antalet som förut.
- Gustafs beslut 2026-12-05 (v0.164): i produktionslistan visas en resurs som saknas för en enhet eller byggnad bara som resursens symbol
  på röd rund botten, utan text (`.cw-res-missing`; förklaringen bara som verktygstips). Finns resursen står "tar 1 trä" som förut.
- Gustafs beslut 2026-12-05 (v0.184): byter man eller avbryter ett pågående bygge går produktionen förlorad och det nya bygget börjar
  från noll (`setCityBuild`). Väljer man något när boningen inte bygger något (t.ex. efter att ett bygge blivit klart) finns den sparade
  produktionen kvar. Produktionsfliken säger det i en rad. Arbetare börjar redan om från början när arbetet avbryts (de går därifrån).
- Gustafs beslut 2026-12-05 (v0.188, ändrar ovanstående om improvedFor): en förädlad ruta inom en boningsgräns ger sin resurs till den
  boningen – även om en arbetare från en annan boning förädlat den, eller om gränsen växer över rutan efteråt. Utanför alla gränser går
  den till boningen som förädlade den (`improvedFor`). `improvementCity` i cityresources.js. Gäller även en annan spelares boning vars gräns
  växer över rutan (Claudes tolkning).
- Gustafs beslut 2026-12-05 (v0.190): allokering av boningens resurser. Fliken Resurser listar under "I anspråk" det som tagit
  resurserna: utrustning på figurer, pallisaden och träfästningar, med knappen "Återkalla" (`cityClaims`/`revokeClaim`, serveråtgärd
  `revoke`). Ett återkallat anspråk räknar ned 3 av ägarens turer och håller resursen så länge (utrustningen och byggnaden fungerar
  under tiden); sedan försvinner utrustningen (figuren blir som förut: krigare med flintyxa → krigare, bågskytt med häst → bågskytt),
  pallisaden rivs eller fästningen försvinner, och resursen är ledig. Saknas resursen (rutan förlorad m.m.) räknar även byggnader och
  fästningar ned som utrustningen gör och rivs (`settleClaims` i claims.js, `city.buildingLoss`, `forts[ruta].lost`); kommer resursen
  tillbaka innan dess avbryts nedräkningen. Ett återkallande går inte att ångra (Claudes val). Översikt visar "Pallisad (rivs om N rundor)".
- Gustafs önskemål 2026-12-06 (v0.210): byter man ett pågående bygge som har produktion frågar en ruta mitt på skärmen först ("Byta produktion i …?", att produktionen går förlorad och bygget börjar från början) med Ja och Nej.
- Gustafs önskemål 2026-12-06 (v0.211): står en stridande figur från en spelare man är i krig med på en av boningens rutor ger rutan varken mat eller produktion (`enemyOccupied`, `blocked` i cityYields). Boningens fönster säger hur många rutor som är ockuperade. Fientlig (inte krig) och civila figurer stoppar inte.
- Gustafs önskemål 2026-12-06 (v0.217): Översikten i boningens fönster visar också resurserna som lediga/alla (t.ex. 1/2), som fliken Resurser.
- Rättning 2026-12-06 (v0.218, Gustaf såg felet): en förädling inom en boning A:s gräns ger resursen till A även om arbetaren kom från boning B. Servern räknade redan så, men boningens fönster räknade bara med den egna boningen och visade då resursen hos B (och hos A). Fönstret får nu alla boningar.
- Gustafs beslut 2026-12-06 (v0.220): varje enhet kostar sin hemboning (`unit.home`, samma ägare) 1 mat per runda (`UNIT_FOOD`, `unitUpkeep`; läggs till det invånarna äter i cityFood). Enheter utan hemboning kostar inget; startkrigaren får den första boningen som hemboning och kostar alltså också. Matens rad i boningens fönster visar "varav enheter".
- Gustafs beslut 2026-12-06 (v0.221): säte. Spelarens första boning blir automatiskt sätet (`city.capital`), med en liten guldstjärna i
  namnskyltens övre vänstra hörn (syns för alla). Med fler än en boning kan sätet flyttas i boningens Översikt ("Gör till säte",
  serveråtgärd `set_capital`, `setCapital` i founding.js). Det tar en tur: Claudes tolkning, som förskansningen – boningen markeras och blir
  säte när spelarens nästa tur börjar; flytten kan ångras innan dess. Claudes val: tas eller raseras sätet (och i äldre spel utan säte)
  räknas spelarens äldsta kvarvarande boning som säte (`isCapital`). Sätet ger ännu inga fördelar.
- Gustafs beslut 2026-12-06 (v0.222): erövras eller raseras enheternas hemboning får de sätet som ny hemboning (`captureCity`; förut blev de utan hemboning). Var det sätet som togs går de till den boning som då räknas som säte (den äldsta kvarvarande).
- Gustafs beslut 2026-12-06 (v0.232, ändrar hur underskott fungerar): brist på mat (mindre mat än invånarna och enheterna äter) syns
  som en rad i listan under det röda utropstecknet ("… har brist på mat", öppnar boningens Översikt) och i Översikten. Består bristen
  när ägarens nästa tur börjar försvinner en slumpad enhet med boningen som hemboning, en per tur så länge bristen består; finns
  ingen sådan krymper boningen 1 (aldrig under 1). Ägaren får en ruta om det. Claudes val: matförrådet rörs inte en tur med brist
  (förut åts förrådet först och boningen krympte när det tog slut).
- Gustafs önskemål 2026-12-10 (v0.298): matförråd skilt från tillväxten (`city.store`, högst `STORE_MAX` = 10, ny boning 0). Överskott
  fyller förrådet först, resten går till tillväxten; tillväxt tömmer inte förrådet. Vid underskott tas maten ur förrådet (tillväxten
  rörs inte). Räcker förrådet inte blir boningen svältande (`starving`): första turen bara varning, sedan försvinner en enhet med
  boningen som hemboning per tur, och finns ingen krymper boningen 1 per tur (aldrig under 1). Översikten visar förrådet och hur länge
  det räcker. Regelversion 5 (`feedCity`); spel med version 1–4 behåller den gamla regeln.
- Gustafs önskemål 2026-12-10 (v0.299): en svältande egen boning får ett märke ovanför namnskylten – axet för mat med ett rött
  snedstreck (`.hungermark`, öppnar Översikten). Svältande = förrådet räcker inte för bristen eller boningen svälter redan
  (`starvingNow`); i spel med regelversion 1–4: brist på mat.
- Gustafs önskemål 2026-12-10 (v0.300): ny byggnad Större förråd (`granary` i `BUILDINGS`), från start: matförrådet rymmer 20 i stället
  för 10 (`storeMax`, `STORE_BIG`). Kräver 1 ledigt trä som pallisaden; kostnad 30 produktion (Claudes förslag). Finns bara i spel med
  matförråd, regelversion 5 (`rules: 5`, `buildExists`; servern nekar annars `set_build`). Rivs den när trät saknas försvinner det
  som är över 10.
- Gustafs önskemål 2026-12-09 (v0.278): gränsen får en ruta varje gång boningen växer till en ny största storlek (2, 3, 4 …),
  inte bara varannan. Regelversion 4 (`growsBorderAt(size, state)`); pågående spel behåller varannan storlek.
- Gustafs önskemål 2026-12-10 (v0.292): tillbaka till varannan storlek – gränsen får en ruta vid 2, 4, 6 … (första gången).
  Regelversion 2 (`growsBorderAt(size, state)`); spel med regelversion 1 behåller en ruta vid varje ny storlek.
- Gustafs önskemål 2026-12-11 (v0.328): ingen överproduktion – när ett bygge (enhet eller byggnad) blir klart börjar boningens
  produktion om från 0 i stället för att det som blev över går till nästa bygge. Regelversion 7; spel med version 1–6 sparar överskottet.
- Gustafs önskemål 2026-12-11 (v0.331): knappen "Avbryt bygget" under det pågående bygget i boningens produktionsflik (på ens tur);
  boningen bygger då inget. Finns produktion på bygget frågar spelet först ("Avbryta bygget i …?"), eftersom den går förlorad.
- Gustafs önskemål 2026-12-11 (v0.332): gränsen kan inte utökas till en ruta som ligger mer än 3 rutor från boningens ruta
  (`BORDER_REACH` i `borderCandidates`). Finns ingen sådan ruta kvar väntar utökningen (turen spärras inte). Regelversion 9;
  spel med version 1–8 har ingen gräns.
- Gustafs önskemål 2026-12-12 (v0.340, regelversion 11): anlägger eller utökar en spelare sin gräns så att en annan spelares enhet
  hamnar inom den, flyttas enheten direkt till närmaste ruta utanför där den kan stå (samma som när fri passage återkallas,
  `expelUnits`). Inte om spelaren har fri passage (eller allians). Claudes val (obekräftat): inte heller vid krig. Version 10: den stod kvar.
- Gustafs önskemål 2026-12-12 (v0.347, regelversion 15): ett bygge som kräver en resurs (t.ex. pallisad, Större förråd) tar den i
  anspråk när bygget börjar (`city.buildClaim`), inte när det är klart. Byts eller avbryts bygget blir resursen ledig; när det är
  klart tar enheten eller byggnaden över anspråket. Arbeten (träfästning, bro) tog redan trät i anspråk från start. Version 14: vid klart.
- Gustafs önskemål 2026-12-12 (v0.358): anspråk följer med resursen. Tar en annan egen boning över resursrutan (ny boning, utökad
  gräns) och den förra boningen har fler anspråk än resurser, flyttas flyttbara anspråk (träfästningar, broar, arbeten med dem,
  byggda enheters och utrustningens anspråk) till en egen boning med resursen ledig, i första hand den nya; nedräkningen nollställs.
  Byggnader och återkallade anspråk flyttas inte. `moveClaims`, körs vid anläggning, utökning och turens början. Claudes val: en
  felrättelse, så ingen ny regelversion (gäller även pågående spel; ditt spel rättas när din nästa tur börjar).
- Gustafs önskemål 2026-12-13 (v0.361): när boningen inte bygger något står bara "Bygger inget" – ingen text om sparad produktion. Regeln att produktionen samlas och följer med till nästa bygge (2026-12-05) finns kvar.
- Gustafs önskemål 2026-12-13 (v0.364): under Produktion finns Projekt, som väljs som ett bygge men aldrig blir klart – det pågår
  tills man byter. "Samla mat": +2 mat per runda till boningen. "Byäldste tänker": +2 forskning per runda. `PROJECTS`/`PROJECT_LIST`.
  Claudes val: under ett projekt sparas ingen produktion (även den som samlats utan bygge går förlorad), forskningen räknas inte
  gånger spelets hastighet, och boningens knapp visar en hel ring. Nytt val, ingen ny regelversion.
- Gustafs önskemål 2026-12-13 (v0.365): ny byggnad Redskapsbod: +2 produktion per runda, kräver ingen resurs. Claudes val: kostar 30
  (som de andra byggnaderna), kräver ingen teknologi, +2 läggs till efter spelets hastighet, ingen ny regelversion (nytt val).
- Gustafs beslut 2026-12-15 (v0.448, regelversion 28): en boning som anläggs av en bosättare med hemboning kostar hemboningen
  2 mat per runda för alltid (`FOUNDED_FOOD`, `foundedUpkeep`, `city.founder`), läggs till det boningen äter. Claudes val: bara så
  länge båda boningarna har samma ägare (tas eller raseras någon av dem upphör kostnaden); startbosättaren (utan hemboning) kostar
  inget. En bosättare kan inte överlåtas till en annan boning (`transferProblem`). Boningens fönster visar "varav enheter N,
  boningar M". Version 27: ingen kostnad, bosättare kan överlåtas.
- Gustafs önskemål 2026-12-15 (v0.457, ändrar v0.299): svältmärket ovanför namnskylten visas så fort boningen äter mer än den får,
  även när matförrådet täcker bristen (och när den redan svälter). Verktygstipset: "… har brist på mat".
- Gustafs önskemål 2026-12-15 (v0.465): "Gör till säte" när det inte är ens tur gick inte att trycka på men såg likadan ut; nu står
  "Kan flyttas hit på din tur" i grått. Länkknappar som inte går att trycka på (`.cw-link:disabled`) är grå.
- Gustafs beslut 2026-12-15 (v0.472, regelversion 33): en boning med minst ett utvunnet trä får +1 produktion per runda, och med
  minst en utvunnen flinta +1, oavsett hur många den har och om de är i anspråk (`cityProduction` i resources.js,
  `resourceProduction`/`cityYields` i cities.js; läggs till efter spelets hastighet, som Redskapsboden). Översikten visar raden
  "varav resurser: +1 från trä, +1 från flinta" under Produktion, och resursens inforuta säger det.
- Gustafs beslut 2026-12-17 (v0.538, regelversion 45): hästar ger också +1 produktion om boningen har minst en, oavsett
  antal, som trä (`productionRules: 45` i resources.js).
- Gustafs beslut 2026-12-15 (v0.478, regelversion 35): kostnaden på 2 mat per runda för boningar som en boningens bosättare anlagt
  tas bort (`foundedUpkeep` ger 0 från version 35, `founder` sätts inte längre). Bosättare kan fortfarande inte överlåtas. De
  pågående spelen AA5T och PH2M lyftes från 34 till 35 (nystartade, Gustafs beslut).
- Gustafs beslut 2026-12-16 (v0.501, regelversion 38): en utvunnen resurs ger 1 eller 2 (50 %) till boningen. Mängden är fast
  för rutan och resursen (`resourceAmount` i cityresources.js, räknad ur den hemliga `state.amountSalt`), så den blir densamma om
  utvinningen förstörs och görs om, byter boning eller tas av en annan spelare. Resurser som ger mat (vete, vilt, fisk, boskap)
  ger alltid 1 och 1 mat. Spelaren ser mängden först när rutan utvinns (vyns `map.amounts`, bara utvunna rutor; inforutan
  "Utvinns (trä, ger 2)"). Äldre spel: alltid 1. AA5T och PH2M lyftes från 37 till 38 samma dag (Gustafs beslut). Produktionsbonusen från trä/flinta (version 33) är oförändrad (+1 om minst en).

- Gustafs beslut 2026-12-18 (v0.550, regelversion 50): stenmur (`BUILDINGS.stonewall`) som pallisaden: +50 % försvar, kräver
  Stenhuggning och tar 1 sten i anspråk. En boning har bara en mur (`WALLS`): stenmuren ersätter pallisaden när den är klar,
  och en pallisad ersätter stenmuren; en varningsruta frågar först. Kostnad 40 (Claudes förslag).
- Gustafs önskemål 2026-12-18 (v0.551): pallisaden heter Träpallisad; stenmuren ritas utan torn (Gustaf lägger till dem senare).
- Gustafs beslut 2026-12-18 (v0.555, regelversion 52): utrustning, enheter, byggnader, broar och fästningar som håller en resurs
  försvinner bara när anspråket återkallas, inte när boningen förlorar resursen. Anspråken kan därför vara fler än resurserna, och
  inget nytt som kräver resursen går att göra förrän tillgången är större än anspråken. Före version 52: nedräkning på 3 rundor.
  Oförändrat: erövras eller raseras boningen räknas dess anspråk som återkallade (version 22), och ett pågående bygge vars resurs
  förlorats väntar tills en är ledig.
- Gustafs önskemål 2026-12-18 (v0.555): märket på resursikonen visar i anspråk/tillgängliga (förut lediga/alla), i alla spel;
  täljaren är röd när den är lika med eller större än nämnaren (`.cw-res-full`).
- Gustafs önskemål 2026-12-18: försvinner det som håller en resurs (enhet, utrustad figur, byggnad, fästning, bro, bygge eller arbete)
  upphör anspråket direkt. Det gällde redan, eftersom anspråken räknas ur det som finns; nu provat i tests/ansprakslut.mjs.
- Gustafs beslut 2026-12-18 (v0.569, ändrar märket från v0.555): märket på resursikonen visar åter lediga/alla. Täljaren (alla minus i
  anspråk) kan bli noll eller negativ när anspråken är fler än resurserna, och är då röd.
- Gustafs beslut 2026-12-18 (v0.570): ändringen i v0.569 ångrad; märket visar i anspråk/tillgängliga som i v0.555, röd täljare när
  den är lika med eller större än nämnaren.
- Gustafs önskemål 2026-12-18 (v0.571): täljaren på resursmärket är grön när den inte är röd (`.cw-res-free`).
- Gustafs önskemål 2026-12-19 (v0.588): hela texten på resursmärket (inte bara täljaren) är röd när anspråken är lika många som eller fler än
  resurserna, annars grön.
- Gustafs beslut 2026-12-19 (v0.615, regelversion 56): byråkrati, för att det är för lätt att bygga nya boningar. Varje boning som inte är
  sammanknuten med sätet ger −1 mat, −1 produktion och −1 forskning per runda i alla ägarens boningar (även sätet), aldrig under 1 i en
  boning. Sammanknuten = hel väg till sätet, samma flod, eller väg till en bro över floden (`connectedTiles`, `looseCities`,
  `bureaucracyCost`). Ersätter tanken bakom den borttagna kostnaden för moderboningen (regelversion 28–34). Claudes val: golvet för mat
  gäller överskottet, så byråkratin ger aldrig svält (en brist som redan finns lindras inte); förbindelsen får gå via andra egna boningar och
  blanda väg och flod; allas vägar och broar räknas men inte genom andras boningar; enheter på vägen bryter inget, bara att vägen eller
  bron förstörs; intagna boningar räknas som nya; floder kräver ingen teknologi. Version 55 och äldre: inget.
- Gustafs beslut 2026-12-19 (v0.618, regelversion 57): när en boning anläggs försvinner rutans mat och produktion (resursen försvann
  redan, se 2026-12-03). Kulle och flod på rutan ger bara utseende och försvar, som förut. Claudes val: boningen har alltid minst
  1 produktion (`CITY_MIN_PRODUCTION`, Gustafs golv från byråkratin), annars kunde ungefär var tredje–fjärde startboning aldrig
  bygga. Två startkrigare ger matbrist på ca 1 % av startplatserna (19 av 1800 i prov). Version 56 och äldre: som förut.
- Gustafs beslut 2026-12-19 (v0.619, regelversion 58): storleken ger produktion utöver rutorna: +1 för storlek 1 och 2, +2 för 3 och 4, +3 för
  5 och 6 … (`sizeProduction`). Byråkratin dras av efteråt, golvet 1 gäller fortfarande. Version 57 och äldre: inget.
- Gustafs beslut 2026-12-19 (v0.636, regelversion 61): byråkratin får ta matöverskottet ned till 0 (förut 1), men aldrig under, så den ger fortfarande
  aldrig svält. Produktion och forskning: golvet 1 som förut. Testspelet C5TQ lyftes från 60 till 61 samma dag.
- Gustafs beslut 2026-12-20 (v0.646, regelversion 63): hamnar ger förbindelse med sätet på samma sätt som vägar, floder och broar
  (`connectedTiles`): egna hamnar vid samma vatten hänger ihop. En boning intill hamnen är med direkt; ligger den en bit in i landet krävs
  väg från boningen till rutan bryggan går ut från (`harborShore`). Claudes val: även över öppet hav, bara egna hamnar, och främmande
  skepp bryter inte förbindelsen. En förstörd hamn bryter den. Version 62: bara väg, flod och bro; pågående spel är inte lyfta.
- Gustafs beslut 2026-12-20 (v0.650, regelversion 64): skarpare byråkrati: −2 produktion och −2 forskning per boning utan förbindelse (förut −1),
  golvet 1 per boning som förut. Maten är oförändrad, −1 med golv 0 (`bureaucracyPer`). UXAQ (från 62) och KBDT (från 63) lyftes till 64
  samma dag. Version 63 och äldre: −1.
  Når en kontinent isen kan den dela havet i två: hamnar vid skilda hav knyts inte samman (en galär kan inte heller gå mellan dem).
- Gustafs beslut 2026-12-20 (v0.656, regelversion 67): sten ger +1 produktion till boningen om den har minst en, oavsett mängd och även i anspråk,
  som trä (`productionRules` i resources.js). Version 66: ingen produktion. UXAQ och KBDT lyftes från 66 till 67 samma dag.
- Gustafs önskemål 2026-12-21 (v0.670, regelversion 72): försvinner förutsättningen för ett pågående bygge avbryts det när ägarens tur börjar, och
  ägaren får en ruta om varför (`buildGone`, händelsen `cancelled` i end_turn). Fall: ett skepp när boningens hamn är förstörd (en byggnad som
  boningen redan har räknas också, men händer inte i dag). Claudes val: produktionen finns kvar till nästa bygge och anspråket släpps; saknad
  resurs avbryter inte (bygget väntar som förut, resursen kan bli ledig igen). Version 71: skeppet väntade på en ny hamn.
- Gustafs beslut 2026-12-21 (v0.676, regelversion 76): ett bygge som avbryts när förutsättningen försvunnit förlorar sin produktion, som när ägaren
  själv byter eller avbryter. Version 72–75: produktionen fanns kvar (Claudes val), vilket i KBDT gav York en ringmur på en runda med produktion
  från en galär som väntat i fem rundor utan hamn.
- Gustafs beslut 2026-12-22 (v0.734, regelversion 79): Större förråd ger också +2 mat per runda, och en boning på en ruta med färskvatten
  (`hasFreshWater`: flod på rutan, eller intill en sjö eller en flodruta) får +2 mat för sin egen ruta (`cityFoodBonus`). Inte gånger spelets
  hastighet, som resursernas mat (Claudes val). KBDT, UXAQ och RMNZ lyftes från 78 till 79 samma dag (Gustafs beslut).
- Gustafs beslut 2026-12-22 (v0.764): har ett pågående bygge ingen ledig resurs kvar visar boningsfönstret "Väntar på 1 trä" i stället för
  klockan (`buildWaitsFor`). Regeln är oförändrad: resursen följer rutan, så en ny boning vars gräns tar rutan tar också resursen, och bygget väntar
  med produktionen sparad (hände i FOB i UXAQ). Förslag, inte beslutat: ett påbörjat bygge behåller sin resurs (ny regelversion).
- Gustafs önskemål 2026-12-22 (v0.765): en ruta när turen börjar om ett bygge står still (`stalled` i turslutets händelse): när det börjar vänta på en
  resurs (en gång, `city.lacking`), och varje gång ett murbygge eller en reparation står still efter ett anfall. Inga regler ändras, så det gäller alla spel.
- Gustafs beslut 2026-12-23 (v0.802, regelversion 92): en bergsruta innanför gränsen ger +1 produktion, även utan flod (`laterProduction` i terrain.js, `tileYields`). Alla pågående spel lyfts till 92.
- Gustafs beslut 2026-12-23 (v0.810, regelversion 93, ändrar v0.220): enheter kostar ingen mat. I stället håller en boning ett högsta antal enheter
  efter storlek (`maxUnits`): 3 vid storlek 1, 4 vid 3, 5 vid 5. Alla enheter med boningen som hemboning räknas, även arbetare, bosättare och skepp.
  Översikt och fliken Enheter visar antal/högsta antal, och Enheter har en tom rad per ledig plats.
  Claudes val: fortsätter med en till vid 7, 9 …; en full boning kan inte börja bygga en enhet eller få en överlåten (`unitRoomProblem`); blir den full
  under ett bygge väntar bygget med sparad produktion och ägaren får en ruta en gång (`city.crowded`); enheter över taket (spelet lyftes, eller
  enheter från en förlorad boning) får vara kvar tills boningen krymper. Vid svält krymper boningen efter varningsturen.
- Gustafs beslut 2026-12-23 (v0.811, i regelversion 93; inget spel låg på 93 än): krymper en boning och då har fler enheter än taket försvinner en
  slumpad enhet, en per krympning. Ägaren får besked i samma ruta. Claudes val: ett skepp med last lottas inte.
- Gustafs beslut 2026-12-23 (v0.812, regelversion 94): handel. En boning kan skicka resurser till en annan egen boning som den har förbindelse med
  (väg, flod eller hamnar, som till sätet; `cityLinks`). Egen flik Handel, och rad i Översikt med antal handelsvägar (till och från boningen).
  Ingen handelsman behövs (ändrar 2026-12-03). Sparas hos avsändaren: `city.trades` = [{ to, resource, cut? }]; `startTrade`, `endTrade`, serveråtgärd `trade`.
  Claudes val: 1 resurs per handelsväg; gäller direkt, tills den avslutas; kostar inget, inget högsta antal; bara lediga resurser som boningen själv
  utvinner (inte vidare); går inte att avsluta medan mottagaren använder resursen (utrustning står kvar utan resurs, så den kunde annars användas dubbelt).
  Bryts förbindelsen står vägen still från ägarens nästa tur och resursen är tillbaka hos avsändaren, tills förbindelsen finns igen (`checkTrades`).
  Tas en av boningarna upphör handeln. Symbolen (två pilar) är Claudes val.
- Gustafs önskemål 2026-12-23 (v0.815): i fliken Handel väljer man själv vad som skickas. Förut visades de lediga resurserna som symboler vid boningen, så det såg
  ut som att de skickades av sig själva. Nu väljer man boning under "Skicka till" och ställer in antalet per resurs med − och +. "Tar emot" visar bara; det
  ändras hos avsändaren. Reglerna är oförändrade: inget skickas utan att spelaren valt det.
- Gustafs beslut 2026-12-23 (v0.816, regelversion 96, ändrar v0.472): produktionsbonusen från en resurs (+1, `cityProduction`) kräver att boningen har minst en
  ledig. Är alla i anspråk upphör den (`bonusResources`): byggnader, broar, fästningar, utrustning, pågående bygge och det som skickas. Gäller alla boningar,
  även utan handel. En skickad resurs räknas som i anspråk hos avsändaren (Resurser visar lediga/alla, och "Skickas" med Ändra) och som mottagarens egen
  hos mottagaren. Mat från vilt, vete, fisk och boskap följer den resurs som skickas, en för en.
- Gustafs beslut 2026-12-23 (v0.818, regelversion 97): det tar en runda att sätta igång en handelsväg (`pending` i `city.trades`). Resursen är i anspråk hos
  avsändaren direkt, men mottagaren får den först när ägarens nästa tur har börjat; mat och produktion därifrån räknas från turen efter. Claudes val: en väg
  som är på väg går att ångra direkt, och en bruten väg som får förbindelse igen startar utan ny väntan.
- Gustafs val bland fyra 2026-12-23 (v0.819, efter provbild, ändrar v0.815): fliken Handel är en lista med handelsvägar, under "Skickar" och "Tar emot". En rad per
  boning och resurs med status (i gång, på väg, står still); tryck öppnar − och +, även för det boningen tar emot. "+ Ny handelsväg" öppnar tre val: vart, vilken
  resurs, hur många (det enda möjliga är förvalt). Serveråtgärden `trade` tar `count`. Inte valda: fördelning per resurs, tabell för hela riket (Claudes förslag
  som nästa steg vid fler boningar) och vägar ritade på kartan.
- Gustafs önskemål 2026-12-24 (v0.849): raden "varav" i fliken Mat visar all mat utöver rutornas (`foodSources`): färskvatten, Större förråd, resurser och projektet Samla mat. Det som en annan boning
  skickar har avsändaren inom parentes: "+1 från vilt (Aten)". Bara visning, reglerna är oförändrade. v0.851: en rad per del, och likadant i fliken Produktion (`productionSources`): storlek, byggnader (Redskapsbod),
  resurser med avsändaren, och minus för byråkrati.
- Gustafs beslut 2026-12-25 (v0.867, regelversion 99): Mönstring ger byggnaden Barack (`barracks`), och en boning med barack kan hålla en enhet
  till (`units` i BUILDINGS, `maxUnits`). En per boning, ingen resurs. Kostnad 40: Claudes förslag, som ringmuren. Symbol: hus med korsade
  svärd (Gustafs val). Äldre spel har ingen barack.
- Gustafs beslut 2026-12-25 (v0.874, regelversion 102): Skrift ger byggnaden Bibliotek (`library`): +2 forskning per runda (`research` i BUILDINGS, `buildingResearch`),
  oavsett boningens storlek och spelets hastighet. En per boning, ingen resurs, kostnad 40 som baracken. Byråkratin drar av som på annan forskning. Egen rad i boningens
  flik Forskning. Symbol: hus med uppslagen bok (hans val). Prov: tests/bibliotek.mjs.
- Gustafs beslut 2026-12-25 (v0.884, regelversion 104): byter eller avbryter man ett bygge försvinner hälften av produktionen, och resten ligger kvar på det bygget
  (`city.saved`, `cityAfterSwitch`). Den räknas med när man väljer bygget igen; varje byte halverar på nytt. Finns produktion på bygget varnar en ruta och frågar om man
  vill fortsätta. Listan visar det som ligger kvar ("6 av 30"). Den som intar boningen får inget av det. Version 103: allt går förlorat. Oförändrat: ett bygge som avbryts
  för att hamnen är borta förlorar allt (regelversion 76; bekräftat av Gustaf 2026-12-25: allt arbete ska försvinna om hamnen förstörs). Från regelversion 111 (v0.904, Gustaf
  2026-12-25) gäller det även det sparade arbetet på skepp (`withoutShipWork`, tests/hamn.mjs), när ägarens tur börjar; har boningen en annan hamn kvar ligger
  arbetet kvar, och andra byggens sparade arbete påverkas inte. Ingen ruta om det. Rättat i alla versioner: listans rundor räknade med produktion som ändå försvann vid bytet. Prov: tests/byte.mjs.
- Gustafs beslut 2026-12-26 (v0.919, regelversion 114): boningarna växte för mycket sedan enheterna slutade kosta mat (regelversion 93). Nästa storlek kostar allt mer
  mat: 15, 23, 35, 51, 71 … (`growthNeeded`; förut 15, 21, 27, 33, 39), och invånare från den fjärde och uppåt äter 3 mat i stället för 2 (`peopleEat`, `BIG_SIZE`).
  Simulerat med tolv datorspelare i 100 rundor (första boningen, median): storlek 5 i runda 50 och 7 i runda 100, mot 7 och 9 förut; störst 8 mot 11; lika många
  teknologier (21) i runda 100. Andra förslag: bara kostnaden (6 och 8), bara maten (6 och 7), 4 mat från den fjärde (5 och 6). Prov: tests/tillvaxt.mjs.
- Gustafs beslut 2026-12-26 (v0.952, regelversion 116): det som kräver en teknologi från tidiga antiken är dyrare: spjutman 24 → 30, galär, murbräcka, ringmur, barack och
  bibliotek 40 → 60. Den gamla kostnaden står i `costWas`, och `buildCost(typ, världen)` väljer. Att reparera en ringmur följer dess pris. Prov: tests/priser.mjs.
- Gustafs beslut 2026-12-26 (v0.953, regelversion 117): en boning håller en enhet färre, men aldrig under 3: 3, 3, 3, 3, 4, 4, 5 (`maxUnits`; förut 3, 3, 4, 4, 5, 5, 6). Baracken ger en till som
  förut. Först valde han en färre överallt (2 vid storlek 1), men båda startkrigarna hör till den första boningen, som då är full direkt: varken arbetare eller bosättare gick att bygga förrän
  storlek 3 (median runda 8, som värst 31 i 30 slumpade spel). Enheter över taket är kvar tills boningen krymper. Prov: tests/enhetstak.mjs (båda versionerna).
