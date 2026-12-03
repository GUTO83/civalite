# Civalite – anteckningar för Claude

Läs detta först. Strukturen och hur man lägger till terräng står i README.md.

## Om projektet
- Ett enklare Civilization i webbläsaren: 2–4 spelare, asynkront (man gör sitt drag när det
  passar), 3D i lågpolygonstil (three.js). Ägare: Gustaf (GitHub GUTO83), skriver på svenska.
- Spelet: https://guto83.github.io/civalite/ (GitHub Pages från main, ingen byggprocess).
- Server: Supabase-projektet `civalite` (ref `pmyzfnsfdtaeftpbchpc`, eu-north-1), Edge Function
  `game`. Tabellerna `games`, `game_players`, `game_events`, `profiles` är låsta (RLS utan
  policies); bara funktionen läser och skriver. Spelare loggas in anonymt.

## Arbetssätt (Gustafs önskemål)
- Svara och skriv kod-kommentarer, commits och texter i spelet på svenska.
- Små steg. Bygg inte flera saker på en gång eller sådant som sedan måste göras om. Fråga när
  ett beslut är hans; föreslå nästa steg i stället för att börja på dem.
- Spara förbrukning: skriv inte ut hela filer i chatten, ta få skärmbilder, korta svar.
- Gustaf testar själv på https://guto83.github.io/civalite/ med Ctrl+Shift+R (GitHub Pages
  cachar i ~10 min). Testspelare 2: inkognitofönster.
- Sjösättning (Gustafs beslut 2026-12-02): när testerna går igenom lägger Claude ut ändringen
  direkt på main utan att fråga, räknar upp versionsnumret, väntar in GitHub Actions (servern och
  Pages) och säger till när den är uppe och vilken version som ska synas. Gustaf testar och säger
  till om något ska ändras. Radering av data och annat som inte går att ångra frågar Claude fortfarande om.
- Versionsnummer uppe till höger på sidan (`id="version"` i index.html). Räkna upp det (v0.3 → v0.4 …)
  i varje commit som läggs ut på main, så att Gustaf ser när den nya versionen har kommit fram.
- Commits: `git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit`, push med
  `git -c push.negotiate=true push`. Avsluta commit-meddelanden med de attributionsrader som
  sessionen anger.

## Driftsättning
- Webbsidan: push till main → GitHub Pages.
- Servern: push som ändrar `supabase/functions/**` eller `src/shared/**` → GitHub Action
  `.github/workflows/deploy-server.yml` lägger upp funktionen (via Supabase API, hemligheten
  `SUPABASE_ACCESS_TOKEN`) och kontrollerar att den svarar. Skicka aldrig serverkoden genom
  chatten. GitHub kan starta push-körningen långt efter pushen (sett 25 min); arbetsflödet lägger
  därför alltid upp senaste main och kör en i taget. Efter en push som ändrar servern: vänta in
  körningen eller starta den för hand. Kör för hand: `gh api -X POST repos/GUTO83/civalite/actions/workflows/deploy-server.yml/dispatches -f ref=main`.
- Databasändringar: Supabase-verktyget apply_migration. Testspel raderas med SQL (fråga först
  om spelet kan vara Gustafs).
- Från arbetsmiljön går det inte att nå supabase.co direkt; använd Supabase-verktygen eller
  den inbyggda webbläsaren.

## Test
- Regler och kartgenerator: `sh tests/kor-alla.sh` (Node). Alla "bad"/"fails"/"errs"/"leaks"
  ska vara 0.
- Servern typkontrolleras med `deno check supabase/functions/game/index.ts`.

## Beslut hittills
- Servern bestämmer allt; webbläsaren får bara spelarens vy (fog of war, ingen seed).
  Optimistisk låsning med `games.version`. Händelser i `game_events` (med vem som såg vad).
- Nytt spel = en lobby utan karta. Värden har plats 1, andra tar lediga platser via kod/länk och
  väljer civilisation (Sverige, England, Ryssland, Rom; unika, ännu utan effekt). Värden startar
  (minst 2); då skapas världen för just de spelarna och startplatserna lottas. Ingen hot-seat.
- Start: en nybyggare och en krigare (grottmänniska med klubba) per spelare.
- Kartan: rektangel som går runt öster–väster (som Civ), inte över polerna. Liten 18×12,
  Mellan 24×15, Stor 30×18. Form: Pangea. Is vid polerna (går inte att passera).
- Terräng i `src/shared/terrain.js`: hav, sjö, berg, is, kulle, tundra, skog, fält, plus floder
  (tillägg). Floder rinner genom all land utom berg (Gustafs beslut; `rivers: false` på berget),
  även kullar och is, och mynnar i hav och sjöar. Genom en kulle skär floden en dalgång med grön
  botten (`riverLines`/`valleyAt` i render/terrain.js; sammanhängande kullar med flod delas finare);
  pjäser står på markens verkliga höjd (`terrain.standAt`). Höjd, fukt och temperatur styr placeringen. Floder och sjöar ger färskvatten
  (`hasFreshWater`), floder +1 mat, +1 rörelse, +25 % försvar (försvar används när strid finns).
- Förflyttning som Civ 5 (får alltid gå in om poäng finns kvar). Animation när enheter går.
- Uppspelning av andras drag (det man kunde se) när ens tur börjar, med Hoppa över och
  "▶ Förra rundan".
- Kameran: dra, nyp, W/A/S/D; går runt jorden sömlöst. Rutinfo vid tryck på en ruta.
  En figur väljs bara när man träffar figuren själv (eller dess fot, sköld, hälsostapel); trycker
  man på marken runt den visas rutinfon, som listar figurerna på rutan (Gustafs önskemål).
  Trycker man på en vald figur som delar ruta med en annan egen figur växlar man till den.
  Med mus (Gustafs önskemål): vänsterklick väljer figur och visar rutinfo, högerklick ger order
  (gå till markerad ruta, anfalla röd ruta); högerdrag vrider kameran. Med finger gör ett tryck
  både och. Tipsen säger "Högerklicka" eller "Tryck" efter vad man använder (`usingMouse`). Lutningen är
  begränsad (`maxPolarAngle` 0,9) så att horisonten och kartans andra varv inte syns.
- Markerad pjäs (Gustafs önskemål): en pulserande guldring ligger runt pjäsens fot (`highlightPiece`),
  inget sken på pjäsen; rutan ramas inte in. Sexkantsramen används bara för rutinfo.
- Spelvyn: ingen inforuta överst (bara bakåtpilen). Uppe till höger en rund knapp med timglas som
  avslutar turen; när det inte är ens tur visas en klocka i den spelarens färg med "Väntar på" och
  namnet under. Versionsnumret står i mitten överst i spelvyn.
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
  Klienten ber om valet när turen börjar (en gång per boning och runda; gula ramar, panelen säger
  vad man ska göra, "Senare"/Esc/klick någon annanstans avbryter), rött utropstecken under timglaset
  ("X kan utöka sin gräns") och "Välj ruta" i boningens fönster. Gräns i ägarens färg runt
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
  (`cityFood`). Överskottet samlas i `city.food` tills det når `growthNeeded(storlek)` (15 + 6 per
  storlek, som Civ 5 – Claudes förslag); då växer boningen 1 och resten sparas (`growCity`). Vid
  underskott minskar det samlade; när det är slut krymper boningen 1 per runda (minst 1) tills maten
  räcker. Fönstret visar stapeln och "växer/krymper om N rundor" (`growthOutlook`).
- Arbetare (`worker`, "Arbetare" – inte "byggare", för att inte förväxlas med nybyggare): kostar 15,
  civil. Ställs på en ruta med resurs inom en egen boningsgräns och förädlar den för en resurs
  (`startImprove`, serveråtgärd `improve`); tar `IMPROVE_ROUNDS` (3) rundor, arbetaren förbrukas inte.
  Går den iväg avbryts arbetet. Förädlade landrutor får ett litet staket. Medan den förädlar svingar
  den hackan med dammoln (`work` i render/motions.js); andra ser det (`working` i vyn, inte vilken resurs). (Kostnad, 3 rundor och att
  den inte förbrukas är Claudes förslag.)
- Boningens resurser (Gustafs beslut 2026-12-03, ersätter förrådet): alla resurser kräver att en
  arbetare förädlat rutan (`state.improvements`: { rutindex: resurs }, en resurs per ruta). Resurser
  hör till en boning (Gustafs beslut): varje förädlad ruta ger 1 av resursen till arbetarens
  hemboning (boningen som byggde den, `unit.home`; sparas i `state.improvedFor` { rutindex: boning },
  även om rutan ligger inom en annan egen boningsgräns) så länge den är förädlad – inget samlas per
  runda (`cityResources`/`improvementCity`; två förädlade skogsrutor = 2 trä). Äldre rutor och
  arbetare utan hemboning räknas till boningen vars gräns rutan ligger inom. Att flytta resurser
  mellan boningar ska kräva en handelsman (enhet, kommer senare – Gustaf specificerar). Andra ser
  inte `improvedFor`. Vissa enheter och byggnader kräver 1 av
  en resurs (`needs` i UNIT_TYPES; ingen enhet kräver något än – bågskytten inte, Gustafs beslut):
  de kan bara väljas när boningen har en ledig (`buildResourceProblem`, servern nekar), och när de är
  klara tas 1 i anspråk (`unit.uses = { city, resource }`; bygget väntar om ingen längre är ledig).
  Dör enheten blir resursen ledig igen (Gustafs beslut; `cityResourceBalance` räknar total/i
  anspråk/ledig). Fönstret visar "Boningen har: Trä 2 (1 i anspråk)"; produktionslistan "tar 1 trä"
  eller "Kräver 1 trä". Andra ser inte vem som använder vad; förädlade rutor syns på utforskade
  rutor (`view.map.improvements`). Gamla spels `city.storage` används inte längre.
  Boning → by → stad (namn per storlek) är inte bestämt.
- Hastighet väljs i "Nytt spel" (`settings.speed`, `GAME_SPEEDS` i game.js): Långsam 0,6, Medel 1,
  Snabb 1,4. Bara Medel går att välja än (`available`). Faktorn multipliceras med produktionen
  (`cityYields(map, city, speedFactor(settings))`), senare även forskning m.m. Mat påverkas inte (än).
  Produktionen avrundas till en decimal. Spel utan `speed` räknas som Medel.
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
- Forskning (Gustafs beslut): forskning per runda = summan av spelarens boningars storlek × hastighet
  (`researchPerRound`). En teknologi i taget (`state.research[seat] = { tech, points }`,
  serveråtgärd `set_research`); när poängen räcker (vid turslut) får spelaren den och överskottet
  sparas. Forskningsknappen uppe till vänster bredvid bakåtpilen: kolv när man inte forskar, annars
  teknologins symbol (`icon` i techs.js) med en ring som sluts i takt med forskningen;
  fönstret i src/client/researchwindow.js. Ny teknologi visas som ett kort meddelande. Kartan ritas
  om när resurser eller förädlade rutor ändras.
- Produktionsknapp (Gustafs önskemål): rund knapp ovanför varje egen boning (HTML som följer kameran,
  `drawCityBadges`/`placeCityBadges`): hammare + rött utropstecken när den inte bygger något, annars
  enhetens symbol (`icon` i UNIT_TYPES) med en ring som sluts med produktionen. Trycket öppnar
  boningens Produktion.
- Röda utropstecken (Gustafs önskemål): på forskningsknappen när man inte forskar på något (och kan),
  på produktionsknappen för en egen boning som inte bygger något, och under timglaset (på ens tur) om något
  av detta gäller. Trycket på det under timglaset visar skälen; ett skäl öppnar forskningsfönstret
  eller boningens Produktion.
- Outforskade rutor: upphöjda beige sexkanter (inga molntussar), Gustafs önskemål.
- Sikt (Gustafs beslut): pjäser och boningar ser `SIGHT` = 3 rutor åt alla håll. Utforskat men inte
  synligt just nu ligger i dunkel (`setFog` i render/terrain.js, mörkare och blåare ton; över havet
  ett mörkt lager). Andras pjäser och boningar syns bara inom sikt (playerView).
- Utseende: kullar (som i Fields of Fallda) är ett sammanhängande upphöjt, grått och stenigt
  landskap: intill varandra växer de samman, mot andra rutor sluttar de ned och går över i gräs
  (`addHill`/`hillSurface` i render/terrain.js, ojämnhet i världskoordinater), kantiga stenar och högt gräs;
  floder slingrande band (Bezierkurvor som går vinkelrätt in i rutornas kanter, följer kullar) som
  börjar i en rund källa (prick).
- Hälsa (Gustafs beslut): enheter som kan strida har `maxHp` och `strength` i UNIT_TYPES (krigare
  10 och 3); civila (nybyggare, arbetare) har ingen. `unit.hp` (saknas = full, `unitHp`). Andra ser
  inte hälsan (playerView skickar den inte). Tre rutor vertikalt bredvid egna figurer visar hälsan i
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
  nackdel), och det sannolika utfallet: skada åt båda hållen (spann) och chansen att någon faller.
  Siffrorna från `predictAttack` i combat.js (samma regler och slump som servern; fiendens hälsa
  okänd, räknas som full). Esc/tryck utanför/Avbryt stänger. Sedan utfall, meddelande om
  resultatet; anfall spelas upp för den som såg det.
- Närstrid och distans (Gustafs beslut): bågskytten (`archer`, kräver Jakt, kostar 14, närstrid 2,
  distans 3, hälsa 10, `requires`/`rangedStrength`/`range` i UNIT_TYPES) gör distansanfall: skjuter
  på en fiende inom räckvidd 2 och tar själv ingen skada, bara försvararen skadas; går inte in på
  rutan om fienden faller och skjuter bara på figurer som kan strida (civila klarar sig). På 2 rutors
  avstånd krävs fri sikt: en ruta med `blocksSight` (kulle, skog – Gustafs beslut; berg – Claudes
  tillägg) emellan begränsar till 1 ruta; ligger målet snett räcker det att en av de två rutorna
  emellan är fri (Claudes tolkning). Anfallen försvarar den sig med närstridsstyrkan.
  `hasLineOfSight`/`attackProblem`/`attackTargets` i combat.js. Klienten: bågen lyfts och siktar och en pil flyger i en
  båge till målet (`shoot` i animate.js, `makeArrow`, `archer` i motions.js); anfallsrutan säger
  "Skjuta?", "tar ingen skada" och bedömer skottets verkan.
- Vägar (Gustafs beslut): teknologin Vägbygge (12, kräver Träarbete) låter arbetare bygga väg på sin
  ruta (serveråtgärd `build_road`, `startRoad`/`roadProblem` i game.js) på all land man kan gå på,
  även utanför egna gränser. Vid en flod tar vägen stopp; med Brobygge (16, kräver Vägbygge) bygger
  arbetaren en bro på flodrutan ("Bygg bro"; sparas som väg på flodrutan, `BRIDGE_NEEDED` annars),
  som räknas som väg så att vägen fortsätter på andra sidan och man korsar floden utan att stanna
  (Gustafs beslut). Från flod till flod kostar det också `ROAD_MOVE` (Gustafs beslut). Tar
  `ROAD_ROUNDS` (2) rundor, avbryts om arbetaren går. `state.roads` { rutindex: 1 }, syns för alla
  på utforskade rutor (`view.map.roads`), alla får gå på dem. Väg till väg kostar `ROAD_MOVE` (⅓, som
  Civ 4) oavsett terräng; en boning räknas som väg. Förflyttningen hålls i exakta
  tredjedelar och visas som 1⅓ osv. Ritas som grusband från rutans mitt mot grannar med väg/boning,
  med en träbro över floden (render/terrain.js). (Kostnader och 2 rundor: Claudes förslag.)
  Teknologier kan ha `effect` (text om vad de låter en göra) i techs.js.
- Förskansning (Gustafs beslut): figurer som kan strida kan förskansa sig (serveråtgärd `fortify`,
  `startFortify` i game.js). Det tar figurens tur (förflyttningen går åt) och blir klart när ägaren
  avslutar turen (`unit.fortify` "pending" → "done"; Claudes tolkning av "tar en tur"). Förskansad
  figur får +`FORTIFY_BONUS` (25 %) i styrka när den försvarar sig, utöver terrängens (`defenseBonus`
  i combat.js), och en sköld i spelarens färg som svävar och vrider sig ovanför den – syns för alla
  (`fortified` i andras vy; att någon just börjat syns inte). Bryts när figuren går eller anfaller.
  Knapp "Förskansa" i figurpanelen; anfallsbekräftelsen och rutinfon visar förskansningen.
- Fields of Fallda (ett tidigare spel) används inte som stridssystem; strid blir Civ-lik med HP.
- Grafik (Gustaf vill höja den över tid): all grafik i `src/client/render/` (se README), spelvyn
  bestämmer bara vad som visas. Figurernas utseende i `render/looks.js`: procedurmodell eller
  glTF-fil (laddas vid behov, procedurmodellen som reserv). Rörelser med namn (idle, walk, attack,
  work) i `render/motions.js`, unika per figurtyp (Gustafs önskemål; `PROCEDURAL`, en rad per typ):
  krigaren kliver med pendlande arm och slår med klubban vid anfall, arbetaren går med hackan på
  axeln och hugger i arbete, nybyggarens gubbe drar och vagnens hjul rullar. Armar, ben och hjul
  sitter i leder (`joint` i models.js). Modellfiler använder sina egna animationer (`clips` i
  looks.js). Hopp och utfall (animate.js) behålls för alla (Gustafs önskemål). Figurernas framsida
  är +z. När man klickat för att gå eller anfalla vrider sig figuren mjukt mot rutan först
  (`turnTowards`, Gustafs önskemål) och står sedan kvar vänd åt det hållet (`headings` i gameview,
  bara i webbläsarfliken); nya figurer och efter omladdning står de vända mot kameran. Alla färger och material i `render/palette.js` (`COLORS`, `SURFACES`, `material()`),
  med `TONE` för hela spelets färgton (mättnad, ljushet, värme; markeringar och gränser tonas inte).

## Nästa steg (föreslagna, i ordning)
1. Fler teknologier och vad de låser upp; byggnader och vilka enheter/byggnader som kräver vilka
   resurser; boning → by → stad – Gustaf specificerar.
2. Spelarkonton (e-post + lösenord) innan riktiga vänner bjuds in – påbörjat på grenen
   `spelarkonton`. Därefter captcha för anonym inloggning.
3. Anfall mot boningar, fler stridsenheter, bättre animationer för anfall och försvar.
