# Grafik: render-mappen, utseende, rörelser, färger

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Outforskade rutor: upphöjda beige sexkanter (inga molntussar), Gustafs önskemål.
- Utseende: kullar (som i Fields of Fallda) är ett sammanhängande upphöjt, grått och stenigt
  landskap: intill varandra växer de samman, mot andra rutor sluttar de ned och går över i gräs
  (`addHill`/`hillSurface` i render/terrain.js, ojämnhet i världskoordinater), kantiga stenar och högt gräs;
  floder slingrande band (Bezierkurvor som går vinkelrätt in i rutornas kanter, följer kullar) som
  börjar i en rund källa (prick).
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
- Figurernas riktning (Gustafs beslut 2026-12-03): en figur står kvar vänd åt det håll den senast gick
  eller anföll, hela tiden. Servern sparar vinkeln på enheten (`unit.facing`, `facingAngle` i movement.js)
  vid förflyttning och anfall och skickar den till alla som ser figuren, så att riktningen finns kvar
  efter omladdning, i uppspelningen och hos andra spelare. Utan sparad riktning: framsidan mot kameran.
- Havet är stilla: vågorna på havsytan är borttagna (Gustafs beslut 2026-12-03).
- Kullar utan de små grästuvorna (såg ut som små träd); bara stenar (Gustafs beslut 2026-12-03).

## Resurser och förädlade rutor (2026-12-03)
- Gustafs beslut 2026-12-03: resurserna var svåra att se (fisk, vilt) – varje resurs ritas som en klunga av flera
  figurer och större (två–fyra kärvar, tre hjortar, flera fiskar, större sten- och flintblock), uppe till vänster på rutan som förut.
- Gustafs beslut 2026-12-03: en förädlad ruta ska synas mycket tydligare. Byggnaden står på en jordplatta bredvid resursen:
  gård (vete), jägartält med hägn (vilt), skogshuggarstuga (trä), stenbrott (sten), gruva (flinta). Vilken byggnad som
  hör till vilken resurs står i `improvement` på resursens rad i `src/shared/resources.js`; färgerna i `COLORS.building` (palette.js).
- Gustafs beslut 2026-12-04: fog of war tydligare – rutor utom synhåll mörkare (`fogTint` i palette.js från [0.46, 0.5, 0.6] till [0.27, 0.3, 0.38]).
- Gustafs beslut 2026-12-04: flinta ritas som en stor hög med många små, kantiga, ljusa stenar; sten som en hög med större,
  rektangulära, ljusa block (två lager och en topp). Båda ljusa (flinta 0xe8e2d0, sten 0xd9d3c3 i resources.js).
- Gustafs beslut 2026-12-04: figurer som kan strida har sin styrka som en siffra i en liten rund bricka vid foten (till vänster
  i bilden; inte arbetare och nybyggare). Hälsostapeln är en enda stapel (inte tre rutor) vars fyllda höjd är hälsan och som
  sjunker när figuren tar skada (grön, gul under 2/3, röd under 1/3). Egna figurer med minst 1 förflyttningspoäng kvar på
  ens egen tur har ett lätt pulserande grönt sken under sig (`makeMoveGlow` i markers.js).
  Ligger enheten i kanot eller eka lyser skenet inte genom botten: ett osynligt lock i relingens höjd (`canoeLid` i models.js).
- Gustafs beslut 2026-12-04: bågskytten utan mössa, och bågen riktad framåt (buktar åt figurens framsida, strängen bakom).
- Gustafs beslut 2026-12-04: på sikt ska vissa enheter och boningar ha civilisationsspecifikt utseende; motorn tar höjd för det.
  `CIV_LOOKS` i render/looks.js (per civilisation: `units` som ersätter fält i UNIT_LOOKS, `settlement` för boningen; tomma nu),
  `unitLook(type, civ)` och `settlementLook(civ)`. makeUnit och makeCityPiece får spelarens civilisation (`civOf` i gameview.js,
  från `view.civs`). Nya procedurmodeller läggs i BUILDERS / SETTLEMENT_BUILDERS i models.js; rörelserna följer enhetstypen.
- Gustafs beslut 2026-12-04: styrkebrickan mitt på foten (framkanten i bilden), vit med svart siffra, i stället för mörk nere till vänster.
- Gustafs beslut 2026-12-04: det gröna skenet gäller egna figurer med förflyttningspoäng kvar (> 0) på ens egen tur, syns bara för
  ägaren och är större än foten så att det syns runt den. Markeringsringen ritas över skenet, och båda ligger över boningens mark
  så att de syns när figuren står på en boning.
- Gustafs beslut 2026-12-04: vägarna mörkare och tydligare (`road` i palette.js från 0xb39a6c till 0x8a7148).
- Gustafs beslut 2026-12-04: det gröna skenet mindre neon (dämpad grön 0x8fcf72, vanlig blandning, lägre styrka) och mindre (radie 0,46).
- Gustafs beslut 2026-12-04: det gröna skenet syntes inte (för likt gräset och för svagt utanför foten). Nu radie 0,42 (sticker precis ut under foten, radie 0,32), fullt sken ut till fotens kant, ljus blekgrön 0xd2f7a8 och starkare puls.
- Gustafs beslut 2026-12-04: flintyxan ritas som en klassisk stenyxa: rakt skaft och ett stort platt stenblad (smalt vid skaftet, bred böjd egg), ljust grå sten, surrat med läderremmar i kors.
- Gustafs beslut 2026-12-04: gränserna ritas inte över resurser och byggnader på förädlade rutor (de märker sina bildpunkter som figurerna, PIECE_STENCIL).
- Gustafs beslut 2026-12-04: det gröna skenet lite grönare (0xa8ec7a i stället för 0xd2f7a8).
- Gustafs beslut 2026-12-05 (v0.152): en boning med färdig pallisad får en trämur runt sig, innanför rutans ramar: spetsade
  stockar längs rutans sexkant (hörnen på 0,91 av rutans radie), en tvärslå på insidan och en port med två högre stolpar på den främre
  högra sidan (`makePalisade` i models.js, färgerna `palisade`/`palisadeTip`/`palisadeRail` i palette.js). Muren följer kullens yta.
  Hyddorna ritas 85 % så stora när muren finns, så att taken inte går igenom den.
- Gustafs beslut 2026-12-05 (v0.170): på kullar följer markeringarna marken i stället för att sjunka in i kullen: rutorna en figur kan gå
  till / anfalla / utöka gränsen med (`makeTileMark(..., heightAt)`, sexkanten delad i små trianglar med kullens höjd), det gröna
  skenet under figurer med förflyttning kvar och guldringen runt den markerade figurens fot (`unitGroundAt` i gameview.js). Andra rutor
  ritas som förut.
- Gustafs beslut 2026-12-05 (v0.171): träfästningen ritas som pallisaden (samma trämur runt rutan, följer kullar). Både fästningen och
  boningens pallisad får en port på varje sida där en väg går ut ur rutan (`roadGates` i gameview.js, `gates` i `makePalisade`); utan
  vägar en port på den främre högra sidan som förut.
- Gustafs beslut 2026-12-05 (v0.180): vattenrutorna (sjöar, kustvatten och hav) blänker i solen som floderna: de ritas i en egen
  instanslista med vattenmaterialet (`MAT.waterTile`, ytan `water` i palette.js) i stället för markens matta material. Klick träffar
  både land- och vattenrutor (`pickMeshes`).
- Gustafs beslut 2026-12-05 (v0.181): viltets kroppar på kartan är ljust gulbruna (`0xcfa064`, tidigare `0x9a6a3e`) så att de syns tydligt
  skilda från hästarna (`0x7a5236`). Benen blir som förut en mörkare ton av samma färg.
- Gustafs beslut 2026-12-05 (v0.183): där två boningar med samma ägare gränsar till varandra ritas inga breda band, utan en smal
  streckad skiljelinje mitt på kanten (ritas en gång, lite genomskinligare; `DASH_W`, `DASHES` i render/borders.js). Mot andra
  spelare och omarkerad mark: det breda bandet som förut.
- Gustafs beslut 2026-12-05 (v0.187): vid en bro ligger en liten roddbåt på floden bredvid vägen (spetsigt skrov, mörkare insida, tofta
  och en åra; `makeBoat` i render/terrain.js, färgerna `boat`/`boatInner`/`oar` i palette.js). Den ligger längs floden en bit från
  vägen, närmast rutans mitt; följer kullarnas dalgång och dunklet.
- Gustafs val 2026-12-22 (v0.704): vid bron finns också en brygga med T-ände (`makeJetty` i render/terrain.js), tätt intill och
  parallell med bron, i trä (vid stenbro i stenfärg). Båten ligger fritt en bit ut, längre från bron än förut. Ingen stig ned till
  bryggan (provad och bortvald).
- Gustafs val 2026-12-22 (v0.705, ändrar 2026-12-04): dunklet är nästan svart och ofärgat (`fog` i palette.js, `greyed` i
  render/terrain.js) i stället för mörkblått, för att nedtonat kustvatten liknade djupt hav. Bortvalda: gråare varianter, en
  linje vid siktgränsen och snedstreck.
- Gustafs önskemål 2026-12-22 (v0.706, ändrar 2026-12-09): båten på en utvunnen fisk är ekan från tidiga antiken
  (`makeFishingBoat` i render/models.js) med nätkorgen kvar, i alla eror. Claudes val: brun insida, inte spelarens färg (flaggan
  visar ägaren); mast och segel borta; en förstörd är svedd och utan korg.
- Gustafs önskemål 2026-12-22 (v0.707): fiskets eka har också ett litet segel och ett nät ut över sidan.
- Gustafs val 2026-12-22 (v0.708, ersätter v0.707): fiskebåten omritad: ekan med bredsidan mot kameran, ett trekantigt segel diagonalt ut
  över relingen, ett nät med flöten ut i vattnet och en korg med fångst. Förstörd: avbruten och sjunken, bara för och akter sticker upp.
  Ingen flagga: randen i seglet har ägarens färg (`paintBoat` i terrain.js).
- Gustafs önskemål 2026-12-22 (v0.709): den förstörda fiskebåten är inte svedd och det ryker inte; några små vrakdelar flyter intill.
- Gustafs val 2026-12-22 (v0.710): kustvatten och hav tonar över i varandra, både färg och vågor (`mixAt` i `addWater`, render/terrain.js;
  bredden styrs av `BLEND_P`). Sjöar är inte med, och i dunklet byts färgen fortfarande vid rutans kant. Bortvalda: smalare, ännu
  bredare och oregelbunden övergång.
  v0.761: smalare övergång, `BLEND_P` 3,2 i stället för 1,9, för att havet ska synas med kustvatten på båda sidor (Gustafs val efter provbild).
- Gustafs beslut 2026-12-05 (v0.191): en liten flagga i ägarens färg står bredvid förädlingens byggnad på varje förädlad ruta (tunn stång
  med en vimpel; `makeFlag` i models.js). Ägaren är boningen rutan ger sin resurs till (`improvementOwner`); andra spelares flaggor syns
  också. Följer kullar.
- Gustafs beslut 2026-12-05 (v0.192): en figur till häst har inga ben (underkroppen kapas) och sitter med bålen på hästryggen (`HORSE_BACK`;
  bålens botten mäts på delarna nära figurens mitt, så en hängande båge räknas inte). Flintyxans blad är vridet kring skaftet så att eggen
  pekar framåt.
- Gustafs önskemål 2026-12-06 (v0.201): träfästningens mur står en bit innanför rutans kant (hörnen på 0,8 av rutans radie,
  `FORT_R` i gameview.js) så att två figurers fötter bredvid varandra ändå ryms innanför, och den står på en låg jordvall
  (`rampart` i `makePalisade`, färgen `rampart` i palette.js) med öppningar vid portarna. Boningens pallisad är som förut.
- Gustafs önskemål 2026-12-06 (v0.202): styrkebrickan större (0,19 i stället för 0,13) med större siffra (ritad i 128 bildpunkter).
- Gustafs önskemål 2026-12-06 (v0.203): gränsbandet hänger ihop från ruta till ruta. Där gränsen fortsätter längs en grannruta i
  samma område ligger bandets inre hörn på kanten mellan rutorna (samma punkt från båda håll, samma bredd), i stället för
  in mot varje rutas mitt som gav hack (`cornerNeighbors` i render/borders.js). Utåtvända hörn som förut.
- Gustafs önskemål 2026-12-06 (v0.205): en figur som arbetar (förädlar, bygger väg eller träfästning) eller håller på att förskansa sig
  har ett dammoln runt foten: låga puffar som virvlar upp och löses upp (`makeDust` i models.js, färgen `dust` i palette.js). Syns för
  alla som ser figuren; därför skickas en påbörjad förskansning nu till andra som `fortifying` (ändrar strid.md: förut syntes bara färdig).
- Gustafs önskemål 2026-12-06 (v0.207): förädlingsflaggan högre (stång 0,56 i stället för 0,24) och större vimpel, så att den syns
  över skogens träd (en förädlad skog dolde den förut).
- Gustafs önskemål 2026-12-06 (v0.208): den streckade skiljelinjen mellan egna boningar lite bredare (`DASH_W` 0,03 → 0,045).
- Gustafs önskemål 2026-12-10 (v0.294): skiljelinjen ännu lite bredare (`DASH_W` 0,045 → 0,065).
- Gustafs önskemål 2026-12-06 (v0.213): en bro går alltid tvärs över hela floden vid flodens mitt på rutan, även utan väg till den; vägen från en granne med väg går fram till brons fäste på sin sida av floden (render/terrain.js). Utan bro ritas vägen som förut.
- Gustafs önskemål 2026-12-06 (v0.214): bron tydligare: däcket välver sig lite över vattnet och har räcken (stolpar och ledstång) på båda sidor där den går över floden (`addRailings` i render/terrain.js, färgen `bridgeRail`).
- Gustafs beslut 2026-12-06 (v0.215, ändrar v0.201): träfästningens mur står där den stod förut (hörnen på 0,91 som pallisaden); jordvallen under den är kvar.
- Gustafs beslut 2026-12-06 (v0.223): varje fält (`field`) inom en bonings gräns får en liten bondgård i nedre delen av rutan: en stuga med sadeltak och några åkerrader (`makeFarmstead` i models.js, färgerna `crop`/`furrow` i palette.js). Inte på boningsrutan, på förädlade rutor (de har redan sin byggnad) eller under en träfästning.
- Gustafs önskemål 2026-12-06 (v0.225): bondgårdarna på fälten större och mer utbredda: större stuga, en åker på var sida (5 rader var) och en höstack, nästan rakt i rutans nedre del.
- Gustafs önskemål 2026-12-07 (v0.237, ersätter utseendet från v0.225): bondgårdarna på fälten görs om. Två platta åkerlappar
  målade på marken (smala ränder; två av tre mogna i gult, annars gröna), en mindre stuga med ett träd bredvid och en liten höstack.
  Stugan och åkrarna fördelas på tre platser i en båge i rutans nedre del, med variation i läge och vridning som styrs av rutans
  nummer (`makeFarmstead` i models.js; färgerna `crop`, `cropRow`, `cropGreen`, `cropGreenRow`, `trunk`, `leaves` i palette.js).
- Gustafs önskemål 2026-12-07 (v0.244, för batteriet): scenen ritas för fullt bara när något rör sig (kameran, en pjäs
  som går, en engångsrörelse, när man rör vid kartan), och då högst 30 bilder/s på pekskärm (60 med mus); annars 10
  bilder/s, så att vatten, viloanimationer och facklor ändå lever. Skuggorna räknas om i varje bild bara när pjäser rör
  sig, annars fyra gånger i sekunden. Allt i render/activity.js (`wake`) och render/scene.js.
- Gustafs önskemål 2026-12-09 (v0.259): det batterisparande ritsättet från v0.244 tas bort igen; scenen ritas för fullt hela
  tiden som förut (render/activity.js borta).
- Gustafs önskemål 2026-12-10 (v0.290): båten under en arbetare på kustvatten var ful – den är nu en flotte av fem stockar
  i två trätoner, lite olika långa och med ljusa ändar, surrade med två band i spelarens färg (`boatBase` i models.js).
- Gustafs önskemål 2026-12-11 (v0.306): arbetarens bruna förkläde (som såg ut som en sköld på magen) är borttaget.
- Gustafs önskemål 2026-12-11 (v0.307): hackans metallhuvud är böjt i en båge med ändarna nedåt, ungefär som i Minecraft (sju bitar
  längs bågen, smalare mot spetsarna) i stället för ett rakt blad. v0.308: bågen vänd framåt–bakåt så att en spets pekar framåt.
- Gustafs önskemål 2026-12-11 (v0.309): arbetaren lutar sig bakåt när han lyfter hackan och framåt när den slås ned i marken. Överkroppen
  ligger i en led vid höften (`body` i `worker` i models.js, `work` i motions.js); hackan hoppar inte längre när varvet börjar om.
- Gustafs önskemål 2026-12-11 (v0.310): när en figur bränner något svingar facklans topp fram och tillbaka (rörelsen `raze` i
  motions.js), i stället för att veva i en cirkel med kroppen som vrids.
- Gustafs önskemål 2026-12-11 (v0.325): brickan med styrkan vid foten visar distansstyrkan för figurer som skjuter (bågskytten: 3),
  inte styrkan i närstrid (1). Andra stridande figurer visar styrkan som förut.
- Gustafs önskemål 2026-12-11 (v0.326): boningar på kullar svävar inte längre. Den nertrampade marken följer kullens yta (en sexkant
  delad i små trianglar, `conformedHex`), och hyddorna, eldstaden och flaggstången står på marken där de står. Hyddorna har en låg
  stengrund som går ned till marken i sluttningen (`makeSettlement(color, ground)`); på slät mark syns grunden som en tunn stenkant.
- Gustafs önskemål 2026-12-11 (v0.327): snyggare boningar (`makeSettlement(color, ground, size)`).
  - Växer med storleken: 3 hyddor vid storlek 1, sedan en till per storlek, högst 8 (`hutCount`, platserna i `HUT_SLOTS`; de två sista
    i en inre ring).
  - Hyddorna: rundhyddor med takskägg och en stolpe genom taket, och långhus (plats 3 och 6) med sadeltak och korsade gavelstolpar.
    Alla har stengrund och dörren mot mitten.
  - Detaljer: eldstaden mitt i byn med rök, stigar från eldstaden till varje dörr, en brunn, en vedtrave, en torkställning med en hud,
    ett staketstycke och flaggstången. Allt följer marken på kullar. Färgerna `path`, `hearthSmoke`, `well`, `wellWater`, `hide`.
- Gustafs önskemål 2026-12-13 (v0.371): vägen fram till en bro är en mjuk kurva (ut från kanten rakt in i rutan, in på bron längs brons riktning) i stället för raka band. Går floden genom kanten mellan två broar (eller bro och boning) flyttas vägens punkt på kanten 0,22 åt sidan (samma sida från båda rutorna), så att vägen inte går över vattnet.
- Gustafs önskemål 2026-12-14 (v0.396): figurer på en kulle med flod står på kullen som om floden inte var där (`unitStandAt` i
  terrain.js, `unitY` i gameview.js), i stället för nere i dalgången. Boningar, odlingar, ruiner och markeringen står kvar i dalen.
- Gustafs önskemål 2026-12-14 (v0.431): en boning på en flodruta låter floden synas rinna igenom byn. Hyddorna väljer platser
  (HUT_SLOTS, annars HUT_SPARE) som inte ligger i floden, eldstaden flyttas till torr mark nära mitten, den trampade marken ritas
  inte över floden, brunn/vedtrave/torkställning/staket utelämnas om de skulle stå i floden, flaggstången flyttas, inga stigar,
  och pallisaden har en öppning där floden rinner in och ut (`riverDistance` i terrain.js, `river` till makeCityPiece).
- Gustafs önskemål 2026-12-14 (v0.432): genom en boning är floden smalare (0,12 i stället för 0,2; vidgas till vanlig bredd ut
  mot rutans kant) och har en strand i byns trampade färg på båda sidor (0,38 bred, under vattnet), så att markens kant mot
  floden blir jämn i stället för taggig (`CITY_RIVER_W`, `SHORE_W`, shoreMesh i terrain.js).
- Gustafs önskemål 2026-12-14 (v0.437): en boning på en flod har en träbro över floden mitt i byn (samma bro som på en väg, terrain.js),
  eftersom boningen fungerar som en bro i reglerna; vägar från grannrutorna går fram till brons fästen.
- Gustafs önskemål 2026-12-15 (v0.452): floden ligger nedsänkt i en fåra, med vattenytan i samma höjd som sjöar och kustvatten
  (`WATER_LEVEL`), så att den möter dem jämnt där den mynnar; på kullar följer vattnet dalgången som förut men fåran skär ned i
  den. Fåran: 0,07 djup, botten 0,07 och slänter upp till 0,2 från mittlinjen (`channelAt`), slänterna i lerfärg (`riverBank`),
  genom en boning smalare och i byns trampade färg (ersätter strandbandet från v0.432). Rutor med flod ritas som en egen yta
  (`addSurface`, 18 steg) med rutans sexkant nedsänkt under fåran och en kant ned till den; rutnätslinjerna följer fåran.
  Bron ligger i samma höjd som förut. Figurer på en platt flodruta står kvar i markens höjd (Claude har inte sett det i 3D).
- Gustafs önskemål 2026-12-15 (v0.454): Träarbetes symbol är en tydlig yxa (skaft, utsvängt blad med rundad egg och en nacke),
  lutad 32° (techs.js).
- Gustafs önskemål 2026-12-15 (v0.459): stridande enheter i kanot sitter djupare (`CANOE_SEAT` −0,01: höftskynket under relingen
  och vattnet, bältet vid relingen) och kanoten är bredare och lite längre (radie 0,11 utdragen 1,45 gånger i sidled, längd 0,56),
  så att kroppen ryms inom den (models.js).
- Gustafs önskemål 2026-12-15 (v0.460): kanoten har tjocka kanter (en rund reling runt öppningen, insidan i mörkare trä) och rundad
  för och akter: skrovet är ett halvklot som smalnar av mot ändarna och relingen reser sig lite där (`canoeShape`/`canoeHull`,
  halva bredden 0,16, längd 0,84, djup 0,11; models.js). Ersätter den halva stocken med raka ändar.
- Gustafs önskemål 2026-12-15 (v0.461): bron mitt i en boning har inga räcken (de stack upp genom foten på figurer som står i
  boningen). Broar utanför boningar har kvar räckena.
- Gustafs önskemål 2026-12-15 (v0.467): en boning på en kulle med flod ligger inte längre nere i dalgången (under grannrutorna). På
  boningens kullruta finns ingen dalgång inom 0,45 från mitten (den kommer tillbaka ut mot kanterna, så att den möter grannkullarnas
  dal), bara flodens fåra; boningen och namnskylten står på kullens höjd (`standAt` utan dal och fåra, som figurerna).
- Gustafs önskemål 2026-12-15 (v0.483): proportionerna mellan boning och gårdar. Hyddorna i boningen 80 % av förut
  (`HUT_SCALE`), gårdens stuga, träd och höstack 1,6 gånger förut (`FARM_SCALE`, åkrarna lika stora), och pallisadens stockar
  85 % så höga (0,16–0,205, portstolparna 0,26), så att muren står i proportion till de mindre hyddorna.
- Gustafs önskemål 2026-12-15 (v0.484, ändrar v0.483): bondgårdarna på fälten inom en bonings gräns är borttagna helt
  (makeFarmstead och placeringen i gameview.js). Hyddorna i boningen behåller 80 % (`HUT_SCALE`); pallisaden och träfästningen
  har sin förra höjd igen (0,19–0,24, portstolparna 0,3).
- Gustafs önskemål 2026-12-15 (v0.485): när en spelare går in i tidiga antiken (med Bronssmide, regelversion 36; äldre spel vid
  80 %) får hens boningar antika byggnader i stället för hyddor (`SETTLEMENT_BUILDERS.classical`, `makeSettlement(…, "classical")`):
  kalkvita hus med låga valmade tegeltak och fönster på de runda hyddornas platser, och tempel (trappsteg, cella, tio kolonner,
  bjälklag, sadeltak i tegel, gaveln mot mitten) på långhusens. Eldstaden, brunnen och stigarna är kvar. Vyn har `eras` (varje
  spelares era, playerEra), så att alla ser rätt utseende på andras boningar.
- Gustafs önskemål 2026-12-15 (v0.489): krigaren i tidiga antiken och senare (ägarens era i vyns `eras`) är en enkel krigare
  (`swordsman` i models.js): knälång tunika i spelarfärg, läderbälte, sandaler, kort mörkt hår, kort bronssvärd i höger hand och
  en liten rund sköld (radie 0,08, spelarfärg med bronskant och buckla) på vänster arm, riktad rakt ut åt sidan. Samma leder som
  grottmänniskan, så rörelserna, hästen och kanoten fungerar som förut.
- Gustafs önskemål 2026-12-15 (v0.490): bågskytten i tidiga antiken och senare (`ancientArcher` i models.js): kortare tunika i
  spelarfärg, läderbälte, sandaler, pannband i spelarfärg, sammansatt båge i läder med svängda ändar och bronsgrepp vid höger
  sida (samma led `bow` som förut), koger med bronskant och tre fjädrade pilar på ryggen och en rem över bröstet. Stenålderns
  bågskytt har fått armar (armL, armR), höger hand vid bågen.
- Gustafs önskemål 2026-12-16 (v0.494): stridande enheter på vattnet sitter från tidiga antiken (ägarens era, `userData.era`) i
  en liten brun eka i stället för kanoten: samma bygge (skrov, mörkare insida, rund reling) men kortare (halva längden 0,33 i
  stället för 0,42), spetsig i fören (smalnar fortare och reser sig) och tvär i aktern (`ekaShape`, `canoeBase(true)`).
- Gustafs önskemål 2026-12-16 (v0.495): stenålderns kanot är en rak urholkad stock – lika bred hela vägen, tvärt avskuren i båda
  ändar (`canoeShape`: bredden delas med klotets rundning, ändarna trycks ihop till plana gavlar vid ±80 %), ingen uppåtböjd
  reling, och 12 % smalare än ekan (`CANOE_NARROW`), så att den skiljer sig tydligt från ekan i tidiga antiken.
- Gustafs önskemål 2026-12-16 (v0.498): galären (`makeGalley`, efter Gustafs lågpolybild): utformat skrov med böjda ändar, däck,
  balustrad, 14 åror per sida, bronsramm, randigt segel i spelarens färg och vimpel; inga ögon, ingen krok i aktern. Delarna slås
  ihop till en mesh per färg (`mergeByMaterial`, ~9 ritanrop i stället för ~170). Ingen sockel; 1,12 av egen storlek. Enheten
  den bär står på däck bakom masten i 0,72 utan sockel (`putAboard`) och går att klicka på.
- Gustafs önskemål 2026-12-16 (v0.503): koppar ritas som en trave tackor (`ingots`) i bronsmedaljens färg (#cd7f32), ikonen är
  staplade tackor (från v0.511 fyra större tackor utspridda på rutan); den utvunna rutan får flintgruvan med rundat tak (`copperMine`, halvklot i stället för kon).
- Gustafs önskemål 2026-12-16 (v0.510): boningens trampade mark klipps jämnt längs floden (`conformedHex` i models.js letar fram
  gränspunkten på varje triangelkant) i stället för att hela trianglar togs bort, vilket gav en taggig kant.
- Gustafs önskemål 2026-12-17 (v0.512): kopparns tackor lite mindre, en ligger snett över en annan, i blank metall (ytan `metal`
  i palette.js) med en ljusare blänk ovanpå. Resurser på kullar (flinta, koppar, sten …) ligger på kullens yta: varje del får
  höjden från `hillSurface` där den står, i stället för kullens fasta höjd (de svävade).
- Gustafs önskemål 2026-12-17 (v0.513): antika krigarens svärd 30 % större; skölden hos antika krigare och spjutmän brun i stället för spelarfärg.
- Gustafs önskemål 2026-12-17 (v0.517): förädlingar på kullar (gruvor m.m.) står på kullens yta (lägsta punkten under jordplattan) i stället för kullens fasta höjd; koppargruvans ingång flyttad fram så att den syns utanför kupolen.
- Gustafs önskemål 2026-12-17 (v0.518): kopparvapnens koppar ljusare (0xe0935a); med kopparvapen är skölden 25 % större och i koppar (kant och buckla i brons).
- Gustafs önskemål 2026-12-17 (v0.520): enheter som går från vatten till vatten (kanot, eka, galär) flyter fram utan hopp och lite lugnare (`stepTo(..., { float })` i animate.js, 480 ms i stället för 300); på land och vid i- och urstigning hoppar de som förut.
- Gustafs önskemål 2026-12-17 (v0.523): galären 10 % mindre (`GALLEY_SCALE` i models.js); enheten på däck behåller sin storlek. Förslaget med mindre skrov och försegel provades men ångrades.
- Gustafs önskemål 2026-12-18 (v0.563): vägarna slingrar sig i stället för raka streck (`roadEdge`, `roadCurves`, `addRoad` i terrain.js).
  Vägen korsar rutans kant lite vid sidan om mitten och snett (samma punkt och riktning räknas fram från båda rutorna, fast per kant),
  går i mjuka kurvor med små krökar, varierar lite i bredd och har ljusare upptrampad mitt och kanter som går över i marken. Där tre
  vägar möts eller en väg tar slut ligger en liten rund plan. Mot boningar, fästningar och hamnar går vägen rakt genom kantens mitt
  (där porten eller bryggan är). Broarna som förut. Bara utseende.
- Gustafs önskemål 2026-12-18 (v0.564): vägarna rakare – de små krökarna nästan borta, kvar är långa svaga böjar; jämnare bredd.
- Gustafs önskemål 2026-12-18 (v0.567): tunikorna (med ärmar) på krigare, spjutmän och bågskyttar i tidiga antiken och senare är vita
  (`TUNIC` i models.js) i stället för spelarfärg. Sockeln och bågskyttens pannband är kvar i spelarfärg.
- Gustafs önskemål 2026-12-19 (v0.578): havet ljusare djupblått (0x266da6/0x2973ae, förut 0x1b4f80/0x1d5486), fortfarande tydligt mörkare
  än kustvattnet. Havsytan utanför kartan har samma färg.
- Gustafs önskemål 2026-12-19 (v0.580, ändrar v0.517): utvinningar på kullar (gruva, koppargruva, stenbrott m.fl.) står på en avsats där
  kullen är utplanad (`campAt`, `hillSurface` i terrain.js; `makeTerrace` i resources.js), så att de varken sjunker in eller svävar.
  Går en flod nära väljs platsen längst från floden. Flaggan står på avsatsen (`campFlag`).
- Gustafs önskemål 2026-12-19 (v0.584): krigaren i tidiga antiken håller svärdet lätt lutat framåt med eggen framåt (även kopparsvärdet),
  så att den skiljer sig tydligare från spjutmannen.
- Gustafs önskemål 2026-12-19 (v0.587): stenålderns bågskytt: brun dräkt som krigarens skinn (`F.fur`) i stället för spelarfärg (sockeln visar
  ägaren), axlar i hudfärg, armarna rakt ut från axeln (`limb`) och höger hand om bågens grepp. Bågen (leden "bow") sitter i höger arm,
  så att den följer armen när han går och skjuter. Samma grepp på tidiga antikens bågskytt (Claudes val; den hade samma glapp).
- Gustafs önskemål 2026-12-19 (v0.593): båda bågskyttarnas bågarm är mer sträckt framåt, så att bågen hålls framför kroppen.

- **Boning på en kulle** (fel rättat 2026-12-19, v0.598): kullens yta ritas även på boningens ruta, så att den hänger ihop med kullarna bredvid. Byns mark och flodens band är finare indelade där, annars sticker marken upp genom dem.
- **Vägarna** (Gustafs önskemål 2026-12-19, v0.599): skarpa ytor, ljus mitt och mörka kanter, ingen toning ut i marken (den tonade vägen från 2026-12-18 såg suddig ut).
- **Hästar (resurs)** (Gustafs önskemål 2026-12-19, v0.600): halsen nästan lodrät (kortare från v0.605, också hans önskemål), huvudet lite nedåt, man längs halsen och öron, så att de syns vara hästar på håll.
- **Hus på kullar** (Gustafs önskemål 2026-12-19, v0.602): husen i en boning står på den högsta punkten under sig och stengrunden fyller ut nedåt, så att de inte sjunker in i sluttningen.
- **Stenfästningen** (Gustafs önskemål 2026-12-19, v0.607): en tredjedel högre och i samma färg som resursen sten. Stenmuren runt en boning är samma modell och ändrades likadant (Claudes val, enligt beslutet 2026-12-18 att de ser lika ut).
- **Gruvor på kullar** (Gustafs önskemål 2026-12-19, v0.609): kullen höjer sig själv till en knöl med en inskuren, timrad öppning, räls och vagn (`mineBump` i terrain.js, `makeMineOpening` i resources.js), i stället för en rund kupol ovanpå. Gäller koppar och flinta (Claudes val). På annan mark som förut.
- **Vägar rundar byggnader** (Gustafs önskemål 2026-12-19, v0.609): vägen på en förädlad ruta böjer av runt byggnaden, och runt resursen (Claudes val: alla slags byggnader och all mark, inte bara koppargruvor; `roundSpots` i terrain.js). Är det trångt emellan går byggnaden före.
- **Hästar (enheter)** (Gustafs önskemål 2026-12-19, v0.622): enheternas hästar är samma modell som resursen på kartan (`horseModel` i
  resources.js), uppförstorad; den bakåtlutade halsen är borta. Samma bruna färg som resursen.
- Gustafs önskemål 2026-12-19 (v0.623): stenålderns bågskytt blev mycket kortare än de andra när benen kapas (till häst, i kanot). Dräkten går nu
  ned över låren då (`lap` i models.js), så att han sitter lika högt som de andra; stående ser han ut som förut.
- Fel 2026-12-19 (v0.626): på Android kom ibland "Error creating WebGL context" och spelet gick inte att öppna förrän webbläsaren startats om. Nu görs
  fem försök under ca 8 s (`startRenderer` i scene.js), grafiken släpps när sidan laddas om, och annars visas en begriplig text. Orsaken är inte
  bekräftad (troligen webbläsarens grafikprocess efter bakgrund och omladdning).
- Gustafs önskemål 2026-12-19 (v0.640): stenarna på kullarna ljusare (`hillStones`), lite ljusare än kullen. De var nästan svarta för att färgen
  multiplicerades med stenmaterialets grå; materialet är nu vitt och varje sten har sin egen färg. Övriga stenar ser ut som förut.
- Gustafs önskemål 2026-12-19 (v0.641): stenarna på kullarna har samma färg som kullen (`hillStones` = `hillRock`).
- Gustafs önskemål 2026-12-19 (v0.642): grästuvorna på fälten ljusare (`grass` i palette.js), och öknen har låga sanddyner (`addDunes`,
  `duneGeometry` i terrain.js, dekor "dunes"): upp till fyra per ruta åt ungefär samma håll, i rutans färg, runt mitten och inte på flod, väg,
  resurs eller byggnad. Ruta med boning har inga. Bara utseende.
- Gustafs önskemål 2026-12-20 (v0.651): alla enheter till havs 10 % mindre: galären 0,99 → 0,891 (`GALLEY_SCALE`; enheten på däck krymper med
  skeppet), ensam landenhet på vatten 1,2 → 1,08 (`AFLOAT_SCALE` i gameview.js), landenhet som delar vattenruta 0,8 → 0,72.
- Gustafs önskemål 2026-12-20 (v0.659): kopparns hjälm, harnesk, sköld, svärd och spjutspets glimmar i solen: ytan `shine` i palette.js speglar en
  liten påhittad omgivning (`skyGlow`: himmel, sol och ljusa stråk under horisonten). Harnesk, hjälm och sköld är mjukt rundade, klingan slipad,
  ljusare och lite bredare med en glimt som löper längs den (`bladeGeo`). Kant och buckla på skölden i ljusare koppar (förut brons). Rättat:
  harneskets och tunikans ovansidor låg på samma höjd och flimrade, och håret stack ut genom hjälmen. Tackorna på kartan är som förut.
- Gustafs önskemål 2026-12-20 (v0.660): kopparns glans nedtonad (`shine`: mattare yta och svagare spegling, svagare sol och stråk i `skyGlow`).
- Gustafs önskemål 2026-12-20 (v0.661): alla landenheters överkroppar är mjukt rundade med runda axlar, som kopparharnesket; grunden är `torso`
  i models.js (ytan `torso` i palette.js), använd den för nya enheter. Remmen över bröstet är ett band runt kroppen (`chestStrap`), bältena runda.
- Gustafs önskemål 2026-12-21 (v0.668): kopparutrustningen i gyllene brons som på hans förebild (en mykensk bronsrustning):
  `COPPER` 0xe8904f → 0xc99a3e, kant 0xd9b05a, klinga 0xe8c574. Namnet koppar i spelet är oförändrat; tackorna på kartan är som förut.
- Gustafs önskemål 2026-12-21 (v0.671): kanotens och ekans insida i spelarens färg (lite mörkare), utsidan brun som förut; förslagen med hela
  båten eller bara kanten i färgen valdes bort. Ekan lika stor som kanoten men med sin spetsiga form. Stenålderns bågskytt har rufsigt brunt
  hår som krigaren.
- Gustafs önskemål 2026-12-21 (v0.677): vikingarnas flagga är en korp i vitt på svart (Claudes egen teckning i stil med korpfanan, bara
  fågeln), i stället för torshammaren.
- Gustafs önskemål 2026-12-21 (v0.679): koppartackorna på kartan i polerad, speglande metall (`shine`) med samma färgton (0xcd7f32);
  kopparrustning, sköld och vapen i samma ton och stil (`COPPER` 0xcd7f32), i stället för den gyllene bronsen från v0.668.
- Gustafs önskemål 2026-12-21 (v0.684): raserade boningar och förstörda utvinningar ritas som de såg ut innan, men utbrända. Boningen
  (`makeCityPiece` med `ruined`): samma hus, storlek, era och mur (muren som ruin), lägre sotiga väggar med kvarstående väggstycken, bara
  förkolnade takstolar och en nedfallen takås, kolonnerna delvis avbrutna, släckt eldstad, ingen flagga eller namnskylt. Servern sparar
  därför id, storlek, era och mur i `state.ruins` (äldre ruiner: storlek 1 och ägarens era nu). Utvinningen (`makeImprovementMarker(kind,
  true)`, ritas i terrain.js för `map.pillaged`): samma byggnad med svart trä och sotig sten, tak nedbrunna, tältskinn och segel borta,
  glesa staket, stenbrottets kran rasad; röken stiger ur byggnaden (Claudes val: röken från 2026-12-05 behölls). Ser spelaren inte
  resursen ritas de utbrända stockarna som förut. `makeRuins` borttagen.
- Gustafs önskemål 2026-12-21 (v0.685): rinner en flod genom rutan flyttas resursen och utvinningens byggnad (även den utbrända) bort från
  floden (`spotsAt` i terrain.js): närmaste plats där modellen får plats bredvid floden och inte står på den andra, annars där den
  kommer längst från floden. Utan flod står de som förut (resursen uppe till vänster, byggnaden uppe till höger); flaggan följer
  byggnaden. På kullar ersätter det campAt:s egen flykt från floden.
- Gustafs önskemål 2026-12-21 (v0.686): landenheten på galärens däck står framför seglet, mot fören (z 0,27), i stället för bakom masten.
- Gustafs önskemål 2026-12-21 (v0.687): när en egen landenhet går ombord hoppar den i en hög båge upp på däcket framför seglet och krymper
  till sin däcksstorlek (`jumpAboard` i gameview.js), i stället för att få en kanot och ro ut. Gäller egna drag; uppspelningen av andras
  drag är som förut.
- Gustafs önskemål 2026-12-22 (v0.694, ändrar 2026-12-19): i stället för enstaka dyner ligger sanden på ökenrutor i böljande vågor
  (`addDunes` i terrain.js): en sammanhängande yta som går i varandra mellan ökenrutor och planar ut mot andra rutor, flod, väg, resurs
  och byggnad. Markeringar, gränser och rutnät följer vågorna (`hillHeight`), figurerna står 0,03 högre. Bara utseende.
- Gustafs val 2026-12-22 (v0.695): fälten har bara färg: grästuvorna (trianglarna) borta, marken har mjuka fläckar i fyra gröna
  toner som går i varandra mellan rutorna (`addField` i terrain.js), och några blommor. Valt bland fyra provbilder.
- Gustafs val 2026-12-22 (v0.696): vattenrutorna har stilla vågor och strandskum (`addWater` i terrain.js): ljusare vågkammar,
  nästan slätt på sjöar, små vågor på kustvatten, längre på havet; mot land ljusare grunt vatten och en skumrand, bruten vid flodmynningar.
  Valt bland provbilder. Animationer på terrängrutor avvaktar (Gustaf); havet är fortfarande stilla (2026-12-03).
- Gustafs val 2026-12-22 (v0.715): Boskapsskötsel och resursen boskap har samma symbol, ett kohuvud med stora böjda horn.
- Gustafs val 2026-12-22 (v0.717): armarna är lätt böjda i armbågen i stället för raka (`limb` i models.js, alla figurer med armar). Händer och vapen sitter kvar, armen rörs från axeln som förut.
- Gustafs val 2026-12-22 (v0.723): kopparutrustningen, tackorna och kopparsymbolen 30 % mörkare (resursfärgen 0x8f5923, förut 0xcd7f32).
- Gustafs val 2026-12-22 (v0.724): marken under boningar och raserade boningar tonar ut i terrängen med en ojämn kant och skiftar lite i färg (`townGround` i models.js), i stället för en enfärgad sexkant som såg ut som en platta. Raserade: sot runt de brända husen. Bortvalt: trampat bara runt husen med gräs emellan.
- Rättat 2026-12-22 (v0.725): flodkanten i öknen var ett sågblad, för sanden var ett eget lager som hoppade över hela trianglar vid floden. Nu är sanden, slänten och fåran en enda yta på ökenrutor med flod (`addDunes` i terrain.js).
- Gustafs val 2026-12-22 (v0.726): enheterna har hud- och hårfärg efter civilisationens folkgrupp (`PEOPLES` i looks.js, nio grupper), bara färger, inga nya figurer. Två hårnyanser i några grupper; enhetens nummer väljer. En ny civilisation läggs in i en grupp (tests/civs.mjs säger till). Östasiens hudton ska inte göras gulare (nidbild).
- Gustafs önskemål 2026-12-22 (v0.728): boningar och andra byggnader (murar, ruiner, hamnar, fästningar, flaggor) på rutor man inte ser
  just nu ligger i samma dunkel som terrängen (`shadePiece` i terrain.js, anropas i `drawUnits`). Namnskylten förblir läsbar.
- Gustafs önskemål 2026-12-22 (v0.728): en flod genom en kulle skär rakt igenom i en ravin med vattnet i samma höjd som annars, i stället för
  att följa kullen uppåt (ersätter dalgången, även i boningar: v0.467). `VALLEY_IN`/`VALLEY_OUT`/`wall` i terrain.js; väggen lutar mindre än
  kameran ser nedåt, så att vattnet syns. Bron spänner från kant till kant, gruvor och stenbrott står i kullens höjd, eldstaden på
  den högsta torra platsen. Kullrutor med flod är dubbelt så fint delade (fyra gånger så många trianglar, inte mätt på iPhone).
- v0.733 (Gustafs val efter provbild 2026-12-22): huden i gruppen africa (zuluerna och Egypten) lite ljusare, 0x8b5d3b (förut 0x7b5031).
- Gustafs beslut 2026-12-22 (v0.736, efter provbild): inga skuggor, för att spelet hackade på hans iPhone 16. `SHADOWS` i scene.js; true ger
  tillbaka dem. Mätningen: docs/prestanda.md.
- Gustafs beslut 2026-12-22 (v0.739, efter provbild): alla landenheter 10 % mindre på land (`LAND_SIZE` 1,17 i models.js; skeppen 1,3), och 25 %
  större ombord på galär (`DECK_SCALE`). I kanot, eka och flotte är de lika stora som förut (`AFLOAT_SCALE` 1,2 av den mindre storleken).
  Enheten ombord har en egen hälsostapel (`addCargoHealthBar`) till vänster om sig; galärens är kvar till höger och är större även vid samma
  hälsa. Stapeln följer enhetens storlek, så i kanot är den oförändrad (8 % högre än galärens; Gustaf har fått frågan, inget beslut).
- Gustafs val 2026-12-22 (v0.763): utvunna resurser och utbrända utvinningar står på samma mjuka jord som boningarna (`softGround` i render/ground.js,
  delad med `townGround`; `addCampGround` i terrain.js) i stället för en jordplatta med skarp kant; utbrända har sot. Bara under byggnaden; bortvalt: även
  under resursen. Stenbrottets grusplan är borttagen, gruvor i kullar har jorden framför öppningen, och avsatsen på kullar ritas bara där marken lutar.
- Gustafs beslut 2026-12-23 (v0.781, ångrar v0.724 och v0.763): plattorna är tillbaka under boningar (sexkant) och utvinningar (rund), även raserade och utbrända,
  i stället för mark som tonar ut ojämnt. Enfärgade i de gamla färgerna, med lite mjuk kant (`PLATE_FADE` 0,06, vald efter provbild bland 0, 0,06 och 0,14)
  och lite rundade hörn (`groundPlate` i render/ground.js). Stenbrottet har grus i mitten. Gruvor i kullar har ingen platta.
- Fel rättat 2026-12-23 (v0.785, godkänt efter provbild): taggig, grön kant längs floden genom en boning. Marken mellan plattan och vattnet har plattans färg
  (`townAt` i terrain.js, `townCover` i ground.js), och en flodruta med boning delas tre gånger finare även på platt mark (`riverDetail`).
- Gustafs beslut 2026-12-23 (v0.787, efter provbild; ersätter v0.736): fasta skuggor från träd, hus, byggnader och annat som står still. De ritas en gång och sedan
  bara när något fast ändras (`shadowsChanged` i scene.js, `fixedKey` i gameview.js), och ändras inte när kameran vrids. VSM i stället för PCFSoft: en
  avläsning per bildpunkt. Mätningen: docs/prestanda.md.
- Gustafs beslut 2026-12-23 (v0.790, efter provbild): enheter som står på en ruta kastar samma fasta skugga som byggnader och terräng, även på sin egen platta.
  Ingen skugga medan de går, anfaller eller spelas upp (`setStanding` i models.js, `loosen` i gameview.js). Nej till en enkel mjuk skugga som följer med.
- Gustafs beslut 2026-12-23 (v0.796, efter provbild): gränslinjerna hamnar bakom träd och berg, som bakom enheter. Träden och bergen märks med `PIECE_STENCIL` och ritas
  efter marken (`standing` i terrain.js), så att en skymd trädtopp inte ger hål i linjen på en kulle. Linjen har ingen djuptest och sjunker inte ned i vatten eller kullar.
- Rättat 2026-12-23 (v0.797, efter provbild): mörka springor tvärs över floden mitt på rutan och vid kanten. Vattenbandets ändar skärs av vinkelrätt mot flodens riktning (`addRibbon`).
- Gustafs önskemål 2026-12-23 (v0.797, efter provbild): gränslinjerna följer flodens slänter ned till vattenytan och ligger på vågornas yta på vattenrutor, aldrig under
  vattnet (`borderHeight` i terrain.js; finare delning där, `SEG_WATER` i borders.js).
- Gustafs önskemål 2026-12-23 (v0.799, efter provbild): ingen skugga under molnen över outforskat område; alla andra skuggor är kvar.
- Gustafs beslut 2026-12-23 (v0.801, efter provbild): bergen har fyra formationer som slumpas per ruta (Topp, Tvillingar, Kam, Nålar; `FORMS` i mountains.js). Bergsrutor intill
  varandra går in i varandra: toppar av samma slag står på skarven och i hörnen där tre möts. Nej till Massiv (platt topp) och till kammar som väggar mellan rutorna.
  Bara utseende, slumpen kommer från rutans läge (gäller även pågående spel).
- v0.801: gränslinjerna har djuptest igen, men räknas 0,22 närmare kameran (`BIAS` i borders.js): berg och kullar framför skymmer dem, men de sjunker aldrig ned i marken
  eller vattnet. Över en bergskedja följer de bergets höjd, utjämnad (`borderHeight`). Träd och enheter skymmer med stencil som förut; bergen använder inte längre stencil.
- Gustafs beslut 2026-12-23 (v0.802, efter provbild): floder som börjar på ett berg kommer ut ur en svart grottmynning och forsar ned för två terrasser, eller ibland (35 %) rakt
  ned för en bergsvägg (`waterfall` i mountains.js, `addFall` i terrain.js). Alltid skum där det slår ned. Grannbergens toppar håller sig undan fallet (`fallOf`).
  Nej till: smalnande fall, lösa stenar vid mynningen, ränna i en slät bergssida, fall utan skum, fler än två terrasser. Tidigare varianter på grenen `vattenfall`.
- Gustafs beslut 2026-12-23 (v0.804, efter provbild, variant B): mjuka övergångar mellan terräng av olika slag på land. Marken tonas mot grannens färg 0,28 in på rutan (`blendAt` och
  `BLEND_W` i terrain.js); båda rutorna räknar fram samma färg på kanten. Inte mellan land och vatten. Nej till dekor från grannrutan (buskar, tuvor, sten): plottrigt.
- 2026-12-23: floder högt uppe på kullar, med hänsyn till vilket håll de rinner, påbörjades men lades ned (Gustaf: för komplext). Ravinen genom kullen är kvar.
- Gustafs beslut 2026-12-24 (v0.834, efter provbild): en flod som börjar på en kulle börjar i en rund källdamm uppe på kullen, som före v0.805, men vattnet ligger högt
  och forsar ned till kanten (`springs` i terrain.js). Forsen har inbyggda ljusa ränder (`rush` i `addRibbon`). Skum vid kanten där den kommer ned, och där floder
  rinner ut i sjö eller hav. Bron går en bit nedströms källdammen (inte i boningar). Floder som bara rinner igenom en kulle skär igenom den som förut.
  Grottöppningen från v0.805 togs bort. Nej även till: klippa som sticker upp ur kullen.
- Gustafs önskemål 2026-12-23 (v0.805): floderna har sjöarnas ljusblå färg (sötvatten), även vattenfallen (`FEATURES.river.look.color`).
- Gustafs val 2026-12-23 (v0.820, efter två omgångar provbilder; ändrar v0.694 och v0.695): fält, öken och vatten såg snarlika ut, alla med vågor. Vattnet är som
  förut. Fälten har stora, lugna fläckar i två gröna toner utan riktning (`fieldColor`, `softNoise`). Öknen har få, långa sandåsar med skarp rygg och skugga i lä
  (`ridge`; ytans punkter flyttas till ryggen, `toRidge`), låga i rutans mitt så att figurernas socklar går fria. Förkastat i första omgången: enfärgade fält, tuvor,
  kantiga ängslappar, små månformade dyner, sten och kaktus, sprucken mark.
- Gustafs önskemål 2026-12-24 (v0.845, efter provbild): en markerad terrängruta har samma pulserande guldsken som en markerad enhet, som en sexkant längs rutans kant som följer marken
  som gränslinjerna (`makeTileGlow`, `tileSurface`): kullar, sandvågor, flodfåror. På berg runt foten, på vatten strax över vågorna. Ersätter den platta, ljusa ramen. Vita och röda rutor är oförändrade.

- v0.860 (Gustaf 2026-12-24, valt efter provbilder): startsidans bild är en logga i stället för ön: spelets jordglob, helt upptäckt och med lutad pol, med ett
  evighetstecken i guld. Runt om: kogg på havet i norr, mörk industristad vid horisonten till höger, berg, rymdfärja nere till höger, antik stad nere till
  vänster, skog i vänsterkanten, stenfästning i vänstra öglan och en stenålderskrigare under den. Allt på marken står rakt ut från klotet. En färdig stillbild
  (`logga.webp`), ingen animation. Ritas om med `node docs/logga/rita.mjs`; platserna står i `docs/logga/logga.json`.

- v0.862 (Gustaf 2026-12-24, ja efter provbild): hälsomätare, siffror och namnskyltar (sprites) bakom horisonten ritas inte; förut lyste de igenom marken i himlens färg (BEHIND i bend.js).
- **Hopliten** (Gustafs val 2026-12-25 efter provbild med fyra förslag, v0.901): korintisk hjälm som täcker ansiktet, röd tagelkam framifrån och bak, kopparharnesk,
  läderflikar, benskydd och en större kopparsköld med ett rött lambda (förslag A med märket från B). `hoplite` i models.js, väljs av `build` i
  civunits.js. De fasta delarna är sammanslagna: 35 delar mot 33 för spjutmannen med koppar.
- Gustafs beslut 2026-12-26 (v0.920): flaggan på en stång i boningarna är borttagen, även den avbrända stången i utbrända boningar. Gränsen, listen på namnskylten och
  rutan med storleken visar vems boningen är. Flaggorna vid förädlade rutor (`makeFlag`) och på hamnarnas bryggor är kvar. Vald efter provbild.
- v0.934 (Gustaf 2026-12-26, figurerna valda efter provbild, rörelsen ville han se i spelet i stället för i ett klipp): trafik mellan egna boningar med förbindelse (`render/traffic.js`). En färd per boning till nästa
  egna boning på vägen till sätet (`homeRoutes`): oxkärra på väg, roddbåt på flod, segelbåt över havet mellan hamnar, med byte där vägen byter slag. Fram och tillbaka med en kort vila, vänder vid boningens kant.
  Följer vägens och flodens egna mittlinjer (`roadLinesOf`, `riverLinesOf` i terrain.js). Kärran rundar figurer på vägen; på broar och floder göms den i stället under figuren. Mörk utanför synhåll, borta under
  uppspelningar, stilla vid minskad rörelse, går inte att trycka på. Ändra: `SPEED`, `SIZE`, `REST`. Bortvalt: handkärra, täckt vagn, flotte.
- Gustafs val 2026-12-26 (v0.938, C av tre provbilder): sjövägen ritas som en ljus farled med rödvita bojar och en träbrygga där den når
  en väg eller boning i land (render/lanes.js). Seglet från traffic.js går längs den.
- Gustafs val 2026-12-26 (v0.940, efter provbilder): oxen och vagnen knappt 20 % mindre (`SIZE.cart` 1,35 → 1,1; ännu mindre provades och
  valdes bort). Roddbåten på floden är borta: samma segelbåt går på flod, sjöväg och mellan hamnar, lite mindre på floden så att den ryms. Ny
  båt med rundat skrov och råsegel som fylls av vind (snedsegel valdes bort).
- Gustafs önskemål 2026-12-26 (v0.946, godkänt efter provbild): floden är lika bred genom en boning som utanför (ändrar v0.432; `CITY_RIVER_W` är borttagen). Slänterna har kvar byns trampade färg.
- Gustafs önskemål 2026-12-26 (v0.948, godkänt efter provbild): en väg intill en sjöväg går fram till dess brygga, som vid en hamn (terrain.js, `roadGates`; sjövägarna ingår i `exploredKey`).
- Gustafs önskemål 2026-12-26 (v0.950, godkänt efter provbild): sjövägen är ungefär lika smal som landsvägen och kröker sig som den, med tätare bojpar. Linjerna räknas i
  `laneArms` (render/lanes.js), som båtarna också följer.
