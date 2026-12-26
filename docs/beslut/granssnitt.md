# Gränssnitt: kamera, klick, knappar, utropstecken

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Kameran: dra, nyp, W/A/S/D; går runt jorden sömlöst. Rutinfo vid tryck på en ruta.
  En figur väljs bara när man träffar figuren själv (eller dess fot, sköld, hälsostapel); trycker
  man på marken runt den visas rutinfon, som listar figurerna på rutan (Gustafs önskemål).
  Trycker man på en vald figur som delar ruta med en annan egen figur växlar man till den.
  Gustafs önskemål 2026-12-06 (v0.206, ersätter raden ovan): ett tryck på den valda figuren avmarkerar den.
  Gustafs önskemål 2026-12-06: trycker man på en annan egen figur när en figur är vald växlar man till den
  (ingen order); för att gå till dess ruta trycker man på marken runt figuren.
  Med mus (Gustafs önskemål): vänsterklick väljer figur och visar rutinfo, högerklick ger order
  (gå till markerad ruta, anfalla röd ruta); högerdrag vrider kameran. Med finger gör ett tryck
  både och. Tipsen säger "Högerklicka" eller "Tryck" efter vad man använder (`usingMouse`). Lutningen är
  begränsad (`maxPolarAngle` 0,9) så att horisonten och kartans andra varv inte syns.
- Markerad pjäs (Gustafs önskemål): en pulserande guldring ligger runt pjäsens fot (`highlightPiece`),
  inget sken på pjäsen; rutan ramas inte in. Sexkantsramen används bara för rutinfo; den ligger på marken och döljs av figurer och träd framför den (Gustafs beslut 2026-12-03, ritades förut över allt).
- Spelvyn: ingen inforuta överst (bara bakåtpilen). Uppe till höger en rund knapp med timglas som
  avslutar turen; när det inte är ens tur visas en klocka i den spelarens färg med "Väntar på" och
  namnet under. Versionsnumret står i mitten överst i spelvyn.
- Produktionsknapp (Gustafs önskemål): rund knapp till höger om namnskylten på varje egen boning (Gustafs beslut 2026-12-03, tidigare ovanför; HTML som följer kameran,
  `drawCityBadges`/`placeCityBadges`): hammare + rött utropstecken när den inte bygger något, annars
  enhetens symbol (`icon` i UNIT_TYPES) med en ring som sluts med produktionen. Trycket öppnar
  boningens Produktion.
- Röda utropstecken (Gustafs önskemål): på forskningsknappen när man inte forskar på något (och kan),
  på produktionsknappen för en egen boning som inte bygger något, och under timglaset (på ens tur) om något
  av detta gäller. Trycket på det under timglaset visar skälen; ett skäl öppnar forskningsfönstret
  eller boningens Produktion.
- Gustafs beslut 2026-12-24 (v0.835, efter provbild): utropstecknet och frågetecknet är mörka, helt runda knappar (46 px) med röd respektive gul tunn, svag linje där en stark ljuspunkt
  löper runt (`shinerun` i index.html). Stilla sken för den som valt mindre rörelse. Nej till: fyllda röda och gula knappar, antal, pulserande sken.
  v0.836: samma löpande ljus runt timglaset när allt är gjort (i stället för det pulserande blå skenet) och runt forskningsknappen när man inte forskar. Gustaf vill att
  stilen (tunn linje, löpande ljus när något väntar) används för alla knappar framöver.
  Gustafs beslut 2026-12-25: löpande ljus bara på knappar där det finns något att göra, inte på alla. Så är det i dag (utropstecknet, frågetecknet, timglaset,
  forskningsknappen och produktionsknappen), och inga fler knappar ska ha det nu.
- Gustafs önskemål 2026-12-06: rund guldknapp med frågetecken under utropstecknet (på ens tur) när någon egen
  figur har rörelsepoäng kvar. Varje tryck väljer nästa sådan figur och centrerar kameran på den; efter den
  sista börjar det om från början. Ingen meny. Förskansade och vilande enheter, och de som håller på att förskansa sig, räknas inte
  (Gustafs önskemål 2026-12-24, v0.841–0.842); ringen runt timglaset följer samma lista.
- Vid norra och södra kanten tar det bara stopp: kamerans vinkel och avstånd ändras inte (Gustafs önskemål 2026-12-23, `clampTarget` i scene.js).
- Välvd karta (Gustafs beslut 2026-12-23, efter testerna i klot/ och valvd/): marken rundar sig bort mot en horisont, svagt nära och mer utzoomad
  (styrkan "Lite"). Bara bilden välvs, i `src/client/render/bend.js`; regler, rutor och kartans kanter är som förut. Kugghjulet: "Karta: välvd/platt",
  sparas i webbläsaren, välvd från början. Hittad is vid en pol fortsätter bortom kartans kant (hela den polen; beige innan dess): ungefär två rader och
  sedan himmel, med mjuk rund kant (`polarMat`), vid polen längst bort; utfylld närmast kameran (`facePoles`). Kameran stannar en bit före kanten (`EDGE_INSET` i scene.js). Och
  upptäckt is är alltid ljus, aldrig i dunkel (Gustafs önskemål 2026-12-23, terrain.js).
- Kameran på mobilen (Gustafs beslut 2026-12-03): att nypa med två fingrar zoomar bara (vrider och
  vinklar inte; egen nyp-hantering i scene.js, OrbitControls två-fingersgester av). Till vänster på
  skärmen, genomskinliga (bara pekskärm, `pointer: coarse`; flyttade från höger, Gustafs beslut 2026-12-03) två lodräta reglage: överst vrids spelplanen runt, under
  vinklas kameran uppåt/nedåt (`#camDials`, `setOrbit`/`getOrbit`). Reglagen följer kameran.
  På tvären (pekskärm, högst 500 px hög) står de bredvid varandra till höger om kugghjulet och inforutan börjar till höger om dem;
  förut täckte de kugghjulet och reglaget för mat/produktion (Gustafs felrapport 2026-12-22, v0.729).
  v0.731: fingret följs av egen kod (`followFinger` i gameview.js), inte av webbläsarens vridna range-reglage, som inte svarade på
  Gustafs iPhone på tvären. Hela ytan runt reglaget går att dra i; ett tryck en bit från knoppen flyttar den dit.
- iPhone på tvären (Gustafs beslut 2026-12-22, v0.732): kartan och bakgrunderna går ända ut i kanterna (`viewport-fit=cover`); knappar
  och rutor hålls innanför kamerautskärningen och hemindikatorn med `env(safe-area-inset-*)` (sist i stilmallen i index.html). Nya
  fasta knappar och rutor ska få samma marginaler.
- Mobil: inforutan (figur/ruta) ligger längst ned i fönstret; knappen "Spela upp igen" sitter mitt på höger kant (Gustafs beslut 2026-12-03).
- Inforutan (Gustafs beslut 2026-12-03): när man markerar en figur eller ruta visar den lilla inforutan
  bara vad det är (figurtyp, terräng eller boningens namn) – för figurer står handlingsknapparna kvar.
  Dubbelklick (två tryck) på figuren eller rutan öppnar en centrerad inforuta (`#infoWindow`) med allt
  annat: förflyttning, hälsa, mat och produktion, resurser, tips. Dubbelklick på en egen boning öppnar
  som förut boningens fönster.
- Gustafs önskemål 2026-12-10 (v0.291): på en förädlad ruta visar lilla inforutan under terrängen också "Utvinns (resurs) åt
  Boningen" – boningen som rutan ger sin resurs till (`improvementCity`); syns inte boningen står ägaren i stället.
- Gustafs beslut 2026-12-04: när en boning växer och får utöka gränsen visas i början av turen en ruta med texten
  "<namn> växer! Klicka på en ruta för att expandera gränsen." Den stängs bara med en OK-knapp; valläget (gula rutor) startar som förut.
- Gustafs beslut 2026-12-04: kamerans vinkel och vridning som spelaren ställt in bibehålls. Tidigare återställdes de när kameran
  flyttades till en boning (ny tur, växande boning); `lookAt` i render/scene.js flyttar nu bara blicken och avståndet.
- Gustafs beslut 2026-12-04: lilla rutan för en figur visar bara typen och vilken boning den hör hemma i (arbetaren och
  krigaren har en hemboning), plus knapparna. Förklarande text ersätts av en liten infosymbol (i): bredvid boningens
  namn, och uppe i högra hörnet på varje knapp; ett tryck ger en liten ruta med texten. Förklaringar som inte hör till en
  knapp (vad arbetaren gör just nu, varför vägen stannar vid floden m.m.) står i den stora rutan vid dubbelklick.
- Gustafs beslut 2026-12-04: knapparna för figurernas handlingar visar bara handlingen ("Förskansa", "Flintyxa", "Häst"); vad den ger
  (+25 % i försvar, +1 styrka …) står bara i infosymbolens ruta.
- Gustafs beslut 2026-12-04: civilisationsknapparna fylls med flaggan (Sverige, England, Ryssland; Rom purpur med SPQR i guld,
  `flag` i civs.js), med en kant i civilisationens gränsfärg (spelarens färg).
- Gustafs beslut 2026-12-04: webbläsarens högerklicksmeny är avstängd i hela spelvyn (inte bara på kartan), utom i textfält.
- Gustafs beslut 2026-12-04: när en teknologi blir färdigforskad visas en ruta med vad den innebär ("<namn> är färdigforskad! Den låser upp: …", samma text som i forskningsfönstret); stängs med OK. Flera rutor (även boning som växer) visas efter varandra. Vilka teknologier som redan visats sparas i webbläsaren per spel.
- Gustafs beslut 2026-12-04: civilisationsknapparna har en smiley i nedre högra hörnet för relationen: glad klargrön (allierade), lite glad ljusgrön (vänlig), rak mun gul (neutral), lite arg orange (fientlig), arg röd med rynkade ögonbryn (krig).
- Gustafs beslut 2026-12-04: dubbelklick på en civilisationsknapp öppnar en dialogruta mitt på skärmen (flagga, civilisationens namn, spelare och relation med smiley). Innehållet bestäms härnäst; stängs med krysset, Esc eller klick utanför.
- Gustafs beslut 2026-12-04: på mobilen ligger "▶ Förra rundan" längst ned till höger (inte mitt på höger kant).
- Gustafs beslut 2026-12-05 (v0.156): en rund knapp med den egna civilisationen direkt till vänster om turknappen, som de andra
  civilisationsknapparna (flagga, kant i egen färg) men utan smiley och lite avskild från dem. Gör inget än (`drawContacts` i gameview.js).
- Gustafs beslut 2026-12-05 (v0.159): valknapparna i rutorna mitt på skärmen (varningen Ja/Nej, ta över/rasera) står bredvid varandra
  med lika bredd i stället för under varandra (`buttonRow`, `.cw-btnrow`).
- Gustafs beslut 2026-12-05 (v0.160): alla valknappar i rutor står bredvid varandra med lika bredd: meddelanden (OK), begäran
  (Acceptera/Avböj) i meddelandet och i dialogen, diplomativalen i dialogen (med infosymbolen), varningen och ta över/rasera.
  Anfallsrutan hade redan knapparna bredvid varandra.
- Gustafs beslut 2026-12-05 (v0.179): smileyn för Fientlig är lite mörkare orange (#e67312 i stället för #f39c12).
- Gustafs beslut 2026-12-05 (v0.193): en inforuta längst ned till höger visar på ens egen tur hur många egna figurer som har förflyttning
  kvar ("3 enheter med förflyttning kvar"); förskansade räknas inte (`movesBox`).
- Gustafs beslut 2026-12-05 (v0.195): inforutan med antal enheter med förflyttning kvar (v0.193) är borttagen igen.
- Gustafs önskemål 2026-12-05 (v0.196): högerklick tål mer från en musplatta – räknas som högerklick om knapp 2 trycktes eller
  släpptes, eller Ctrl+klick på Mac; tål 14 bildpunkters rörelse och 0,9 s (vänsterklick som förut 7 bildpunkter och 0,45 s).
- Gustafs önskemål 2026-12-06 (v0.212): knapparna i enhetsrutan nere till vänster står bredvid varandra så långt det får plats (`groupButtons`, `.actrow`); rutan får vara upp till 440 bildpunkter bred (förut 300).
- Gustafs önskemål 2026-12-06 (v0.219): rutorna mitt på skärmen (boning, forskning, anfall, info, meddelanden) ryms i den synliga delen av mobilskärmen (`100dvh` i stället för Safaris `100vh`) och går att rulla upp och ned när innehållet är längre.
- Gustafs önskemål 2026-12-06 (v0.226): timglasknappen (avsluta turen) är grå (#b3b9be) i stället för guld.
- Gustafs önskemål 2026-12-06 (v0.231, ersätter grå): timglasknappen är mörkblå (#1f3f6e) med vitt timglas.
- Gustafs önskemål 2026-12-07 (v0.239): kameran kan zoomas ut längre (`maxDistance` 18 → 28 i gameview.js). Claudes val för att
  kartans kant inte ska synas: molnbandet utanför kartan är 16 rutor brett (förut 8, `CLOUD_MARGIN`) och dimman börjar på
  avståndet 34 och är tät vid 66, så det bortersta tonar mot himlen.
- Gustafs önskemål 2026-12-07 (v0.242): dubbeltryck på mobil ska fungera pålitligare. Claudes val: med finger tål ett tryck
  14 px rörelse (mus 7), trycken får komma inom 500 ms (mus 400), och det andra trycket räknas som samma om det träffar samma
  ruta eller ligger inom 28 px från det första (mus 10); då gäller den första rutan och figuren.
- Gustafs önskemål 2026-12-07 (v0.245, ändrar 2026-12-04): dialogen med en annan civilisation öppnas med ett tryck på dess knapp, inte dubbelklick.
- Gustafs önskemål 2026-12-09 (v0.260): pilen uppe till vänster i spelet blir ett kugghjul som öppnar en ruta med
  inställningar: "Huvudmeny" (förut Paus; först "Gå till huvudmenyn"), notiser av/på och "Ge upp" (bara under ett pågående spel där spelaren
  är kvar). Claudes val: Ge upp frågar en gång till innan det sker; rutan har en Stäng-knapp.
- Gustafs önskemål 2026-12-09 (v0.266): notisknappen finns inte på startsidan; notiser slås på och av under kugghjulet i
  ett spel (och i lobbyn) och gäller alla spel.
- Gustafs önskemål 2026-12-10 (v0.293): boningsmärkena (`#cityBadges`) från ett spel man nyss haft öppet syntes uppe till vänster
  bakom lobbyns ruta – de döljs nu i lobbyn som kartan och knapparna.
- Gustafs önskemål 2026-12-09 (v0.272): vertikalt reglage under kugghjulet med en liten hexagon som knopp. På (uppe, guld):
  varje utforskad ruta visar mat (ax) och produktion (hammare, samma symboler som i boningens fönster) som den ger en boning (tileYields: terräng och flod). Claudes
  val: rutor som inte ger något visar ingenting; valet sparas i webbläsaren.
- Gustafs önskemål 2026-12-09 (v0.280): när allt är gjort i rundan (inget under utropstecknet och inga figurer med
  förflyttningspoäng kvar) lyser en pulserande ring runt timglaset (neonblå sedan v0.282).
- Gustafs önskemål 2026-12-11 (v0.305): startsidans lista över spel hämtas på nytt när appen kommer fram igen (`refreshStartList` vid
  visibilitychange, pageshow och focus). Förut stod "Din tur" inte på spelkortet efter en notis, eftersom appen på mobilen öppnades där
  den lämnats utan att laddas om.
- Gustafs önskemål 2026-12-11 (v0.334): Ge upp-knappen är röd, både i inställningsrutan och i frågan om att ge upp.
- Gustafs önskemål 2026-12-12 (v0.336, rättat v0.350): diplomatins valknappar ligger i en enda kolumn, lika stora (56 px höga, full bredd, text i mitten), som knapparna i inställningsrutan. Ersätter rutnätet med två per rad (v0.335).
- Gustafs önskemål 2026-12-12 (v0.338): varningsrutan står i löptext ("Varning – detta kommer innebära krig med Kina."), och den
  sekundära knappen i valrutorna (Nej, Avböj …) är lika stor som Ja, med ram och bakgrund så att den syns som en knapp.
- Gustafs önskemål 2026-12-12 (v0.342): en begäran (fred, fri passage, allians …) besvaras bara i rutan som kommer när turen
  börjar (Acceptera/Avböj), inte i civilisationens dialogruta. Rutan kommer igen vid omladdning tills den besvarats. Rutorna i kön
  väntar om inställningarna, varningen eller ta över/rasera är öppna och visas när de stängs (förut kunde kön fastna).
- Gustafs önskemål 2026-12-12 (v0.353): i inställningsrutan står "Gäller alla dina spel" som en andra rad i notisknappen, inte som text under den.
- Gustafs önskemål 2026-12-12 (v0.354): i inställningarna "Avsluta runda kan göras när:" med en knapp som växlar mellan "Oavsett om det
  finns saker att göra" (som förut, förval) och "När allt som kan göras har gåtts igenom". I det senare leder timglaset först till
  forskningen (om man inte forskar), en boning som inte producerar något, sedan en figur som kan flyttas och inte är upptagen (en i
  taget, kameran dit); först när inget återstår avslutas rundan. Claudes val: sparas i webbläsaren (localStorage) och gäller alla spel.
- Gustafs önskemål 2026-12-12 (v0.355): knappen för när rundan får avslutas är blå med vit text och en pil längst till höger, som en rullgardinsmeny.
- Gustafs önskemål 2026-12-13 (v0.367): markerar man en ruta inom en gräns står det i inforutan vilken boning den hör till ("Inom Paris gräns", andras med spelaren inom parentes; syns inte boningen: "Inom gränsen för …").
- Gustafs önskemål 2026-12-13 (v0.368): markerar man en ruta med en egen bro eller träfästning som håller trä står det i inforutan vilken boning trät kommer från, med knappen "Återkalla" (samma som under Resurser); återkallad eller utan resurs: nedräkningen.
- Gustafs önskemål 2026-12-13 (v0.369): på startsidan ligger texten och knapparna ovanför ön (ön svävar med transform och hamnade annars ovanpå listan).
- Gustafs önskemål 2026-12-13 (v0.370): startsidans bild visar bara den största ön, med kustvatten bara runt den (inga poler, småöar eller kustremsor över kartkanten).
- Gustafs önskemål 2026-12-13 (v0.372): kugghjulet är en egen ritad, skuggad metallbild (SVG) i stället för tecknet ⚙, så att det ser likadant ut på datorn som på mobilen; det vrider sig lite när musen är över det.
- Gustafs regel 2026-12-13 (v0.373): i hela spelet nämns en spelare som civilisationen med spelarnamnet inom parentes, "Frankrike (Toll83)" (`playerLabel`); även i rutorna vid turens början.
- Fel rättat 2026-12-13 (v0.375): rutan med en begäran kom inte om en tidigare begäran i samma spel och fönster haft samma nummer (servern numrerar från de öppna begärandena). Klienten glömmer nu en begäran när den försvunnit ur vyn.
- Gustafs önskemål 2026-12-13 (v0.377): när en figur markeras får de rutor den kan gå till som ligger i kontrollzonen hos en fientlig spelare eller en spelare i krig en gul streckad ram (`enemyZocTiles`, markeringen "zoc"); övriga som förut.
- Gustafs önskemål 2026-12-13 (v0.378): när man förstör något står det i rutan överst: "Du förstörde krigare som tillhörde Kina (Test1), från Peking." (figurer i ett anfall, med hemboningen när den syns) och "Du förstörde träfästningen/bron/utvinningen (trä) som tillhörde …" när en bränning blir klar vid turens början. Claudes tolkning: "namn på enheten" = enhetens hemboning (enheter har inga egna namn).
- Gustafs önskemål 2026-12-13 (v0.379): knapp för helskärm under reglaget för mat och produktion uppe till vänster (Fullscreen API). Syns bara där webbläsaren tillåter helskärm: dator och Android, inte iPhone (Safari tillåter det inte för sidor; där kan spelet läggas på hemskärmen).
- Gustafs önskemål 2026-12-14 (v0.422): "Avsluta runda kan göras när" har förvalet "När allt som kan göras har gåtts igenom"
  (localStorage `civalite.endTurnWhenDone`: saknas = på, "0" = av). Den som tidigare stängt av det får förvalet igen en gång.
- Gustafs önskemål 2026-12-14 (v0.428): när mat och produktion visas på rutorna (knappen för avkastning) visas också resursen på
  rutan som en rund bricka med samma bild som i boningens fönster, ovanför mat och produktion (bara resurser spelaren känner
  till). Boskap har fått en bild (ko och får) i resourceicons.js.
  Ändrat 2026-12-19 (v0.611, Gustafs önskemål): även trä visas (när teknologin som visar trä är klar); två resurser på en ruta står bredvid varandra.
- Gustafs önskemål 2026-12-14 (v0.429): flaggknapparna överst (diplomati, även den egna) har en tjockare kant i civilisationens
  färg, 5px i stället för 3px. v0.430: 4px, med en svart rand på båda sidor om färgringen; v0.433: randen vit.
- Gustafs önskemål 2026-12-14 (v0.434): civilisationsknapparna står i en kolumn under turknappen (efter ! och ?), den egna överst;
  "Väntar på …" står till vänster om klockan. Färgringen 4,5px, utan rand.
- Gustafs önskemål 2026-12-14 (v0.435): forskningsknappen är lika stor som turknappen (58px) och står längst upp till vänster;
  kugghjulet under den, sedan reglaget för mat/produktion och helskärmsknappen, alla centrerade under varandra.
- Gustafs beslut 2026-12-14 (v0.436): civilisationsknapparna tillbaka i en rad till vänster om turknappen, "Väntar på …" under
  klockan (kolumnen från v0.434 ångrad); färgringen 4,5px utan rand är kvar.
- Gustafs önskemål 2026-12-14 (v0.438): resursens runda bricka ligger nu i samma mörka ruta som mat och produktion (överst),
  med vit bakgrund (yieldMaterial i gameview.js).
- Gustafs önskemål 2026-12-14 (v0.439): rutans rubrik i rutan nere till vänster visar också resursen, t.ex. "Tundra · Flinta",
  så att den syns även när rutan är hopfälld.
- Gustafs önskemål 2026-12-14 (v0.440): på mobil ligger rutan nere till vänster en bit upp från kanten (24px + hemknappens marginal).
- Gustafs önskemål 2026-12-15 (v0.449): infosymbol bredvid Konsumtion i boningens Översikt. Rutan visar vad som äter maten
  (invånare, enheter, boningar som dess bosättare anlagt, med namn) och vad man kan göra: upplösa enheter, överlåta dem (inte
  bosättare), utöka gränsen mot mat, förädla vilt och vete, projektet Samla mat. Inforutan (`.infopop`) radbryter vid \n.
- Infosymbolens stil gäller även i `.cw-box` (boningens fönster; i v0.449 saknades den där). Infosymbolen om enhetstypen i den
  stora rutan (v0.450) togs bort igen i v0.451 (Gustafs önskemål 2026-12-15).
- Gustafs önskemål 2026-12-15 (v0.458): den lilla inforutan nere till vänster visar för en terrängruta samma rubrik som den stora
  rutan: terrängen, "med flod" och resursen, t.ex. "Skog · Vilt" (förut bara terrängen).
- Gustafs önskemål 2026-12-15 (v0.471): forskningsknappen ligger under timglaset (avsluta tur) uppe till höger, och det röda
  utropstecknet och guldknappen med frågetecken under den. Förut låg forskningsknappen uppe till vänster.
- Gustafs önskemål 2026-12-15 (v0.473): reglaget för mat/produktion på rutorna ligger direkt under kugghjulet (top 66 px) och
  helskärmsknappen under det (122 px); förut var det plats för forskningsknappen ovanför. När det inte är ens tur ligger
  forskningsknappen under texten "Väntar på …" (den låg över texten på mobilen).
- Gustafs önskemål 2026-12-15 (v0.474, ändrar v0.473): rutan "Väntar på …" ligger till vänster om forskningsknappen, under
  civilisationernas knappar; forskningsknappen ligger direkt under klockan.
- Gustafs önskemål 2026-12-15 (v0.475): färgringen runt civilisationernas knappar är bredare (6,5 px i stället för 4,5).
- Gustafs önskemål 2026-12-15 (v0.477): rutan "Väntar på …" ligger mitt på skärmen i sidled, i samma höjd som förut (76 px
  från toppen, i höjd med forskningsknappen).
- Gustafs önskemål 2026-12-15 (v0.479): rutans text om gränsen: "Inom Londons gräns – Englands (Kromfield) territorium" (en annan
  spelares boning; den egna: "Inom Londons gräns"), utan boning: "Inom Englands (Kromfield) territorium".
- Gustafs önskemål 2026-12-17 (v0.525): trycker man med en vald enhet på en egen galär som den kan gå ombord på frågar spelet "Gå ombord på galären?" med Gå ombord / Välj den, som vid platsbyte.
- Gustafs önskemål 2026-12-18 (v0.566): produktionsknappen vid boningens namnskylt (och svältmärket ovanför) följer skylten: de ligger under
  alla rutor och knappar och växer och krymper lika mycket som skylten när man zoomar (`placeCityBadges`, 1,5 gånger skyltens höjd).
- Gustafs önskemål 2026-12-18 (v0.573): rutan "Väntar på" visar också hur länge man väntat sedan det blev spelarens tur
  (`turnStartedAt`, verklig tid, även natten) och spelarens snitt per drag i spelet: "Väntat 3,1h · Snitt 12m" (`drawWaitTimes`).
- Gustafs önskemål 2026-12-18 (v0.574): versionsnumret syns bara i startmenyn, inte i spelet eller lobbyn.
- Gustafs önskemål 2026-12-19 (v0.577): vad spelaren redan fått visat (färdigforskade teknologier, diplomatirutor, uppspelningen av
  andras drag) sparas per spelare på servern (`game_players.seen`, `mark_seen`, `mergeSeen`), så att det inte kommer igen på en annan
  enhet. Webbläsarens minne finns kvar och fylls på från servern (`takeSeen`, `reportSeen`).
- Gustafs önskemål 2026-12-19 (v0.579): namnskylten och produktionsknappen ligger alltid nedanför boningen på skärmen, även när kameran är
  vriden (`placeNamePlates`, `PLATE_OUT`). Förut satt de fast på södra sidan, så att knappen kunde hamna mitt på boningen och skymma figurer.
- Gustafs önskemål 2026-12-19 (v0.581): när man växlar tillbaka till spelet efter minst 20 s kollar sidan om en ny version finns och laddar
  då om sig själv (update.js). Aldrig mitt i något: inte om man hunnit trycka, skriver, har en ruta öppen, ett drag sparas eller en
  uppspelning pågår. Högst en gång per version. Pågående spel påverkas inte.
- Gustafs önskemål 2026-12-19 (v0.582): tunn vit linje (1,5 px) mellan flaggan och ringen i gränsfärgen på civilisationernas knappar.
- Gustafs önskemål 2026-12-19 (v0.589): rutinfon säger "Utvinner 1 flinta åt Toledo" i stället för "Utvinns (flinta, ger 1) åt Toledo".
- Gustafs önskemål 2026-12-19 (v0.590): redskapsbodens symbol är ett hus med en tydlig hammare.
- Gustafs rättelse 2026-12-19 (v0.591): hammaren i redskapsbodens symbol är samma som produktionens (form och orange ton).
- Gustafs rättelse 2026-12-19 (v0.592): hammaren i redskapsbodens symbol är svart, inte orange.
- Gustafs önskemål 2026-12-19 (v0.595): Samla mat har samma symbol som mat i boningens fönster (gult ax), förut en droppe.
- Gustafs önskemål 2026-12-19 (v0.596): krigarens symbol i produktionen är klubban figuren håller i (knölig, tjockare uppåt) i stenåldern
  och svärdet från tidiga antiken (`iconAncient`, `buildIcon` i buildings.js; boningens ägares era avgör).
- Gustafs önskemål 2026-12-19 (v0.597): rutinfons rubrik säger om det finns en väg: "Skog med väg · Trä, Vilt"; där vägen korsar en flod
  "Fält med flod och bro".
- Gustafs beslut 2026-12-19 (v0.616): från och med tidiga antiken heter boningar städer i allt spelaren läser (hemboning → hemstad);
  i stenåldern heter de boning. Ordet byts när texten hamnar på sidan (`src/client/words.js`), så koden och texterna skriver boning.
  Claudes val: läsarens egen era avgör, även för andras boningar; namn som spelare valt ändras inte; en ny stad utan namn kvar i listan
  heter "Stad N". Gäller även pågående spel (bara text).
- Gustafs beslut 2026-12-19 (v0.617, ändrar Claudes val i v0.616): det är ägarens era som avgör om en boplats heter boning eller stad, och alla
  ser samma ord oavsett egen era (`placeText`, vyns `eras`). Texter om boningar i allmänhet följer läsarens era. Automatiska namn
  ("Boning 11") visas som "Stad 11" när ägaren är i tidiga antiken (`cityLabel`).
- Fel rättat 2026-12-19 (v0.620): öppnades ett spel precis när en ny version lagts upp blandades gamla och nya filer ("Importing binding
  name … is not found"). Nu jämförs versionen när spelvyn hämtas, och sidan laddas om av sig själv (`loadMatching` i update.js, högst en gång per minut).
- Gustafs önskemål 2026-12-19 (v0.637): texter till spelaren säger vilken enhet det är ("krigaren", "spjutmannen") i stället för "figuren" (`theUnit`,
  `theUnitCap` i unitnames.js); flera sorter: "stridande enheter", "civila enheter". Vakt: tests/enhetsnamn.mjs.
- Fel rättat 2026-12-19 (v0.643): spelet kunde inte laddas ("shown.grid.index") när mat och produktion visades på rutorna och ett spel med
  regelversion 57+ var det första som öppnades. `showGame` sätter nu `shown.grid` samtidigt som kartan, före `drawYields`.
- Gustafs beslut 2026-12-19 (v0.644): `tests/oppna-spel.mjs` (i kor-alla.sh) öppnar spel i huvudlös Chrome före varje sjösättning, utan
  skärmbilder. Saknas Chrome, playwright eller three skriver testet "HOPPAR ÖVER" i stället för att ge fel; då är spelvyn inte provad.
- Rättat 2026-12-20 (v0.653): högerklick på en landruta med vald galär och en enhet ombord gjorde ingenting (bara tryck med finger frågade);
  nu samma fråga för båda (`askLanding`), och inom någon annans gräns följer krigsvarningen. Stjärnan på andras boningar kommer bara från
  serverns `capital` (`showsCapital`): förut fick den först upptäckta boningen stjärnan när sätet inte var upptäckt.
- Gustafs önskemål 2026-12-20 (v0.657–0.658): dubbelklick på en enhet som står i en egen boning visar enhetens inforuta, inte boningens
  fönster. Ett klick på boningens ruta markerar den (lilla inforutan), dubbelklick öppnar fönstret. (v0.657 öppnade det på ett klick, ångrat.)
- Gustafs önskemål 2026-12-20 (v0.666): träbron och stenbron heter "Träbro & brygga" och "Stenbro & brygga" (`BRIDGE_KINDS`: `name`, och `def` för
  bestämd form) på byggknappar, i rutans rubrik, arbetarens status och resurslistan. I löpande förklaringar står det fortfarande "bron".
- Gustafs önskemål 2026-12-21 (v0.672), boningens fönster: flikarna Översikt, Mat, Produktion, Resurser. Mat har stapeln, förrådet och tillväxten;
  Översikt har förbindelsen med sätet överst, matstapeln (utan förråd och tillväxt), produktionen, muren, resurserna och sist byggnaderna, en per
  rad och klickbara med en ruta om vad de gör (`buildingText`). Raderna "Bygger" och "Säte" är borta: under namnet står "★ Ditt säte" eller
  "Gör till säte". Produktion visar "Produktion N per runda" överst.
- Gustafs önskemål 2026-12-21 (v0.682): markerar man en egen enhet som håller en resurs (flintyxa, häst, kopparvapen, galärens trä) visar den lilla
  rutan "… håller 1 … från …" med Återkalla, som träfästningar och broar (`claimControls`). I boningens resursflik kan bara byggnader återkallas;
  enheter, fästningar och broar har Se, som stänger fönstret, centrerar kameran och markerar enheten (galären för last ombord) eller rutan.
- Gustafs beslut 2026-12-24 (v0.838): ringen runt den markerade pjäsens fot är ett helt varv i starkt guldsken med ljus linje, som pulserar mjukt på 2,4 s
  (`ringTexture`, `pulseFootRing`). Det ersätter det löpande ljuset i nästa punkt; på knapparna löper ljuset som förut.
- Tidigare (v0.836–0.837): runt den markerade pjäsens fot en tunn guldlinje med ett brett, starkt guldljus som löper runt (`ringTexture`,
  `pulseFootRing` i markers.js), i stället för den gula ringen från v0.688.
- Gustafs önskemål 2026-12-22 (v0.688): guldringen runt den markerade pjäsens fot är starkare: bredare (0,34–0,455 mot förut 0,31–0,39), klarare
  gul (`footRing`), med mörk kant på båda sidor (`footRingEdge`), aldrig under 85 % synlig och med större puls (12 %).
- Gustafs felrapport 2026-12-22 (v0.693): på iPhone kom ingen popup vid dubbeltryck utanför skärmens mitt. Rutorna mitt på skärmen
  stängs nu av ett tryck utanför bara om trycket började på bakgrunden (`closeOnBackdrop`), så att telefonens efterföljande klick
  inte stänger dem.
- Gustafs beslut 2026-12-22 (v0.747, efter provbild): rutorna man väljer bland när gränsen växer, och när en hamns brygga placeras, är vita som
  rutorna en enhet kan gå till (markeringen "reach"; förut gula).
- Gustafs önskemål 2026-12-23 (v0.768): lilla inforutan visar rörelsepoängen kvar / från början direkt under enhetens namn, bara för egna enheter: grönt = alla
  kvar, gult = delvis använda, rött = slut. Står enheten på en flod eller väg räknas extrasteget som en poäng till (`moveStatus`): en bosättare
  på en flod har 3/3 (Claudes tolkning).
- Gustafs önskemål 2026-12-23 (v0.769): rutan vid dubbelklick på en enhet säger inget om rörelsepoäng kvar eller om enheten har gått klart. I stället visar
  den enhetens egenskaper (hälsa, styrka, räckvidd, förflyttning, sikt, utrustning, mat) och vad en sådan enhet kan göra (src/client/unitinfo.js).
  Ändras reglerna för en enhet ska texterna där ändras också.
- Gustafs önskemål 2026-12-23 (v0.770, ändrar v0.768): lilla inforutan för en enhet visar i ordning namnet, "Står på fält med flod" (skog och öken:
  "i") och "Rörelsepoäng: 3 / 2". Extrasteget vid flod och väg räknas bara i täljaren; nämnaren är enhetens egna poäng.
- Gustafs önskemål 2026-12-23 (v0.771): boningens fönster har en rad för boningens forskning i Översikt och en flik Forskning (mellan Produktion och
  Resurser): boningens del (`cityResearch`), alla boningars summa, pågående forskning och en knapp till forskningsfönstret. Invånare × spelets hastighet.
- Gustafs önskemål 2026-12-23 (v0.772): i fliken Produktion står vad en byggnad ger under namnet, och varje enhet och byggnad har infosymbolen framför
  namnet. Den öppnar för enheter samma ruta som dubbelklick på kartan (en ny enhet från boningen), för byggnader en likadan (`buildingInfoLines`).
- Gustafs beslut 2026-12-23 (v0.773, ändrar v0.771): fliken Forskning i boningens fönster visar bara boningens eget bidrag. Teknologier hör till
  civilisationen och ska inte synas i en boning, så pågående forskning, knappen till forskningsfönstret och summan för alla boningar är borttagna.
- Gustafs önskemål 2026-12-23 (v0.774): Översikt i boningens fönster visar bara summorna för mat, produktion och forskning. Uppdelningen ("varav …") står i
  flikarna Mat, Produktion och Forskning.
- Gustafs önskemål 2026-12-23 (v0.775): i Översikt står en ruta till höger om maten med "Växer om:" och under det antalet rundor ("–" när boningen inte växer).
- Gustafs val 2026-12-23 (v0.776): gemensam symbol för resurser, en flätad korg med stock, sten och fisk (`RESOURCES_ICON` i resourceicons.js), framför
  rubriken Resurser i Översikt, lika stor som de andra symbolerna (v0.777, Gustafs val). Bortvalt: säck, trälåda, kristaller, kruka; vete, hjorthorn, koppar och flinta i korgen.
- Gustafs önskemål 2026-12-23 (v0.779): flikarna Mat, Produktion, Forskning och Resurser i boningens fönster visar sina symboler i stället för namnen (namnet
  finns som `title` och för skärmläsare). Översikt behåller texten (Claudes val, ingen symbol finns). Fliken Resurser har fått rubriken Resurser.
- Gustafs önskemål 2026-12-23 (v0.780): boningens fönster ligger alltid överst på skärmen, centrerat i sidled, och växer nedåt med innehållet, så att flikarna
  står still när man byter flik. Andra fönster är centrerade som förut.
- Gustafs önskemål 2026-12-23 (v0.782): Resurser i Översikt är en rad som Produktion och Forskning (samma avstånd, textstil och linje under), med resurserna
  under raden; utan resurser står "Inga än" till höger.
- Gustafs önskemål 2026-12-23 (v0.783): raden Enheter i Översikt, mellan Mat och Produktion: antalet enheter med boningen som hemboning. Symbol: tre personer,
  en främst, i lila (hans val; bortvalt bl.a. två personer, sköld, person med spjut). Egen flik: se v0.784.
- Gustafs önskemål 2026-12-23 (v0.784): fliken Enheter (mellan Mat och Produktion) listar boningens alla enheter med vad de gör, var de är och hälsan. Tryck
  på en enhet centrerar kartan på den, markerar den och minimerar fönstret. Pilen till vänster om krysset minimerar också. Minimerat är fönstret en rad längst
  ned till vänster (`#cityMin`, `cityMin` i gameview.js); tryck på den öppnar samma flik igen, krysset stänger (Claudes val av plats).
- Gustafs beslut 2026-12-23 (v0.786, ändrar v0.784): minimerat ligger boningens fönster kvar på samma ställe överst och visar bara översta raden: namnet,
  storleken, pilen (uppåt, öppnar igen) och krysset. Kartan runt om går att använda. På mobilen täcker raden kugghjulet och timglaset, som det öppna fönstret.
- Gustafs önskemål 2026-12-23 (v0.788): minimera-knappen är ett minustecken i stället för en pil; minimerat är den ett gult, lysande och pulserande plustecken.
- Gustafs beslut 2026-12-23 (v0.789, ersätter v0.775): rutan "Växer om" borttagen. I Översikt står det under "+6 överskott": "Växer om 5 rundor", och vid
  brist under "−2 underskott": "Minskar om 7 rundor" (`shrinkRounds`: förrådet, en varningstur, sedan krymper boningen). Att enheter i dag försvinner före räknas inte med.
- Gustafs önskemål 2026-12-23 (v0.791): infosymbolen vid Konsumtion är borta i boningens Översikt och finns kvar i fliken Mat.
- Gustafs beslut 2026-12-23 (v0.793): raderna i Översikt har ingen ram (provades i v0.791, ångrat). Med muspekaren över en rad
  lyser i stället symbolen för dess flik (`hint` i citywindow.js). Skenet gäller bara mus.
  Klick eller tryck på raden öppnar fliken (v0.794).
- Gustafs önskemål 2026-12-23 (v0.792): i Översikt står boningens resurser som små symboler på raden Resurser, utan antal och anspråk. De siffrorna, namnen och
  vad resursen ger finns i fliken Resurser.
- Gustafs önskemål 2026-12-23 (v0.798): raden under byggnadens namn i fliken Produktion säger vad den bidrar med, inte dess egenskaper: "Försvarsbonus & hinder" (murarna),
  "+2 produktion per runda", "+2 mat per runda & större matförråd". Hälsa och styrka finns i infosymbolens ruta (`buildingShort` i unitinfo.js).
- Gustafs önskemål 2026-12-23 (v0.800): byggnadernas rader i Översikt har den gula infosymbolen längst till vänster och till höger den korta texten om vad byggnaden
  bidrar med (`buildingShort`), samma som i fliken Produktion. Ska byggnaden rivas står "rivs om N rundor" i stället.
- Gustafs önskemål 2026-12-23 (v0.807): siffran på boningens resurser är lediga/alla (1/1 när inget är taget, 0/1 när den är i anspråk), förut i anspråk/alla. Röd när inget är ledigt.
- Gustafs felrapport 2026-12-23 (v0.813): på iPhone slutade boningens fönster svara när telefonen vridits på tvären och tillbaka. Efter en vridning räknas
  skärmens mått och rutornas läge om (`watchRotation` i viewport.js, bara iPhone och iPad). Felet gick inte att få fram i Chrome; på Gustafs iPhone fungerar det efter rättningen.
- Gustafs önskemål 2026-12-23 (v0.817, efter provbild): fliken Översikt i boningens fönster har en symbol i stället för text: en stad i siluett, två hus med ett
  torn emellan (hans val bland fyra), ljust gråvit.
- Gustafs önskemål 2026-12-23 (v0.821, efter provbild): handelsöversikt (src/client/tradewindow.js), steg 1. Knapp med handelns symbol direkt under
  forskningsknappen, över utropstecknet och frågetecknet; syns från regelversion 94. Bara en förenklad karta över hela skärmen med boningarna: skylten har boningens resurser som i
  fliken Resurser (lediga/alla, grönt eller rött). Tryck på en boning öppnar dess flik Handel (Claudes val). Förkastat som rörigt: lista med handelsvägar under
  kartan och handelsvägar som linjer med märken samtidigt. - Gustafs önskemål 2026-12-23 (v0.822, steg 2, efter provbild): handeln på kartan. En streckad linje per avsändare och mottagare, med resurser och antal på
  linjen och en pil vid mottagaren; strecken rör sig i riktningen. Blekt: på väg, rött: står still. Handel åt båda håll ger två böjda linjer. Dra flyttar kartan,
  nyp eller hjul zoomar. Får inte alla resursmärken gott om plats visas bara linjer och pilar, och man zoomar in för att se resurserna. Skylten hamnar ovanför boningen när linjerna går nedåt.
- Jordgloben (Gustafs önskemål 2026-12-23, utseendet från klottestet 2026-12-24, v0.825): knappen längst ned till höger (`globeBtn`) öppnar den kända
  världen som ett klot i 3D över hela skärmen (src/client/globewindow.js), bara som översikt. Öppnas vänd mot platsen man tittar på. Rullar fritt åt alla håll, även över polerna; långsamma drag är
  lugna, snabba svep ger mer fart; när man släpper tar klotet fart och saktar mjukt in, längre ju hårdare svepet var (`spinShape`). Nyp eller hjul zoomar. Ett tryck på en plats, boning eller enhet
  stänger klotet, flyttar kartan dit och väljer den egna enhet man tryckte på (annars markeras ingenting, Gustafs önskemål 2026-12-24), aldrig en order (`goFromGlobe`). Klotet
  krymper då ned till den lilla globen (`leaveGlobe`) medan spelplanen glider lugnt dit (`travel` i scene.js). Synliga enheter visas som på kartan: plattan mot
  marken, figuren lite lutad så att man ser den framifrån, ingen skugga (`globeUnits`, `faceUnits`). Knappen flyttas upp ovanför enhetens ruta på mobilen. "Norr uppåt" visas när klotet ligger snett. Verklighetstroget utseende (Gustafs önskemål 2026-12-24):
  mjuka kuster med ljus strandlinje (även sjöar), färgövergångar, kuperad mark, skog, berg med snö, skuggor, blänk i havet och ett blått sken. Outforskat är sandfärgat, kända rutor man inte ser just nu ligger i dunkel
  på båda globerna som på spelplanen (`visible`, `DUSK`; is är alltid ljus), gränser i ägarens färg och riket
  genomskinligt färgat (`REALM`),
  kända boningar som hus med namnet på en liten etikett med ägarens färg (`placeNames`; krockar två visas den egna). Knappen är själv en levande liten jordglob (src/client/miniglobe.js): den
  kända världen, riken och gränser i ägarnas färger, boningar som prickar; vrids med kameran när man flyttar sig. Ritad på en vanlig duk i skärmens fulla
  upplösning; terrängen (mjuka kuster, berg, träd, floder) fotas av från det stora klotet som en utrullad karta när den kända världen ändras (`terrainPicture`), 1,2 s
  efteråt så att inget hackar. Rundad skuggning och skugga
  bakom, men inget solblänk och ingen kantlinje. Tunna gränser och dunkel (Gustafs beslut 2026-12-24, v0.837: som den första bilden av knappen;
  rutiga versioner låg ute i v0.825–0.836; glänsande och lysande riken provades och valdes bort). Claudes val: "Förra
  rundan" till vänster om jordgloben, och andelen utforskat under rubriken. Huvudkartan ritas inte under tiden (`setPaused`).
- Sammanknytning på jordgloben (Gustafs önskemål och val efter provbild 2026-12-24, v0.839): knapparna Världen | Sammanknytning längst ned (`gw-modes`, bara med fler än en egen
  boning; börjar alltid i Världen, "Norr uppåt" ligger ovanför). I Sammanknytning döljs alla enheter, och en streckad linje går från varje egen boning längs den verkliga, kortaste vägen till
  sätet (väg, flod, båtleden mellan hamnar: `homeRoutes` i connections.js, samma regler som `connectedTiles`). Boningar som delar väg delar linje, strecken rör sig mot sätet. Sätet har en stjärna,
  boningar utan förbindelse röd etikett och ingen linje. Går vägen genom outforskat ritas den biten rak. Raka linjer valdes bort. Strecken ritas i 30 bilder/s utan att skuggorna räknas om.
- Handel på jordgloben (Gustafs önskemål och val efter provbild 2026-12-24, v0.840): tredje läget (från regelversion 94, trades.js och `tradeLinesOn`). En streckad linje per avsändare och
  mottagare längs den verkliga vägen, med pil vid mottagaren och resurserna på linjen; delar flera samma väg ligger de bredvid varandra, till höger i sin riktning. Rött: står still, blekt: på väg;
  finns ingen väg längre går linjen rakt. Etiketterna visar boningens resurser (lediga/alla). Märken som inte får plats döljs tills man zoomar.
  Knappen Handel på spelplanen och den gamla handelsöversikten (v0.821–0.822, tradewindow.js) är borttagna. Raka linjer valdes bort.
- Gustafs önskemål 2026-12-24 (v0.843, efter provbild): boningarna på jordgloben är mörka runda prickar över det mesta av rutan i alla lägen (`cityDots`), inga hus. De streckade linjerna ligger tätt mot
  marken och följer dess form (`groundHeight`); träd i vägen för en linje döljs i det läget (`clearTrees`). I Sammanknytning och Handel syns kända hamnar (brygga och segelbåt) och broar (trä brun, sten grå;
  linjen går över), även andras (`linkWorks`). Prick med kant i ägarens färg valdes bort. Den lilla globen är oförändrad.
- Gustafs önskemål 2026-12-24 (v0.844, efter provbilder), ersätter delar av ovan: prickarna är små runda brickor som flaggknapparna för diplomati (`cityCoins`: flagga, vit rand, kant i ägarens färg), alltid
  rättvända på skärmen. Linjerna är tunnare, följer flodens bågar och glider ihop där de möts. I Handel har linjen ingen pil; varje handel har ett märke vid varje boning med en pil inne i rutan åt det
  håll resursen går: röd ut från avsändaren, grön in till mottagaren. Märkena täcker inga boningar. Klotet följer fingret vid lugna drag och stannar när man släpper; bara ett svep
  (`SWIPE`, 650 px/s) snurrar vidare, och ett tryck får glida 10 px (`TOUCH`) innan det blir ett drag.
- Gustafs felrapport 2026-12-24 (v0.846): klotet hackade när man vred på det. Klotet följer nu fingret mjukt (`FOLLOW`, 55 ms efter) i jämn takt (`PACE`) och glider i mål när man släpper, i stället för att
  hoppa med varje händelse och tvärstanna. Hamnar och broar är en enda form (`bake`): 51 ritanrop per bild i stället för 289.
- Gustafs önskemål och val efter provbild 2026-12-24 (v0.847), ersätter ovan: i Handel har varje linje ett enda märke, mitt på linjen, med en svart pil åt det håll resursen går (röd och grön pil togs bort).
  Vattenrutorna på det stora klotet är riktiga sexkanter som på spelplanen; de indragna, mjuka kusterna finns bara kvar på den lilla globen.
- Gustafs önskemål 2026-12-24 (v0.848): i Sammanknytning och Handel gör ett tryck på klotet ingenting; bara i Världen kommer man till platsen på spelplanen. Ändrat samma dag (v0.850):
  ett tryck på en egen boning (brickan, etiketten eller rutan) öppnar boningens fönster på spelkartan, på fliken Handel från Handel och Översikt från Sammanknytning (`cityFromGlobe`). Allt annat gör ingenting.
- Gustafs önskemål 2026-12-24 (v0.852, efter provbild), ersätter ovan: i Sammanknytning och Handel markerar det första trycket en egen boning (`pickCity`): dess linjer får ett pulserande guldsken i takt med
  enheternas (alla handelsvägar till och från den; hela vägen till sätet; för sätet alla linjer). Ett tryck till öppnar fönstret. Har boningen inga linjer öppnas det direkt. Claudes val: övriga linjer och
  märken bleknar (`DIM`), etiketten får guldkant, och ett tryck någon annanstans tar bort markeringen.
- Gustafs önskemål 2026-12-24 (v0.855): knapparna Världen | Sammanknytning | Handel på jordgloben syns redan med en egen boning (förut två). Den har inga linjer, så ett tryck öppnar fönstret direkt.

- v0.857 (Gustaf 2026-12-24): en arbetare mitt i ett arbete räknas inte i frågetecknet eller i ringen runt timglaset, som förskansade och vilande enheter.

- v0.858 (Gustaf 2026-12-24, valt efter provbild): timglaset är ett timglas i trä med guldsand, fristående som kugghjulet. När allt är gjort får det en mörk rund platta och det löpande ljuset i cirkel.

- v0.859 (Gustaf 2026-12-24, valt efter provbild): väntklockan är ett fickur i trä, fristående som timglaset, med visaren i färgen för den man väntar på.

- v0.861 (Gustaf 2026-12-24, ja efter provbild): timglaset och väntklockan större (54 och 58 px, rund platta 70 px); civilisationsknapparna och texten "Väntar på" flyttade för att få plats.

- v0.863 (Gustaf 2026-12-24, ja efter provbild): i Handel på jordgloben delar två boningar som skickar till varandra en linje (förut två bredvid varandra), med en enda ruta mitt på: en rad för varje håll med resurs, antal och pil. Strecken står still när det går åt båda hållen; linjen är röd bara om båda hållen står still, annars bara raden.

- v0.865 (Gustaf 2026-12-25): dubbelklick på en boning visar alltid Översikt. iPhones efterklick kunde träffa en klickbar rad i det nyss öppnade fönstret och byta flik; klick vars tryck började utanför boningsfönstret räknas inte.
- Gustafs val 2026-12-25 efter provbild (v0.878): i boningens bygglista visas resursen ett bygge tar som symbol i en rund grå bricka (`cw-res-need`),
  inte som texten "tar 1 trä". Saknas den: den röda brickan som förut.
- Gustafs önskemål 2026-12-25 (v0.885): kort text under varje enhet i boningens lista över byggen, som under byggnaderna (`UNIT_SHORT` i unitinfo.js). Texterna är hans;
  "Grundar boningar" för bosättaren är Claudes förslag.
- Gustafs önskemål 2026-12-25 (v0.893): valen i boningens produktionsflik visar inte kostnaden i produktion, bara byggtiden (även sparad
  produktion och reparationer). Raden för det pågående bygget ("18 av 20") är kvar (Gustafs beslut samma dag).
- Gustafs önskemål 2026-12-25 (v0.899): uppspelningens ruta (`#replayBar`, med Hoppa över) ligger överst, på samma höjd som "Väntar på", i stället för längst ned. På smala
  skärmar till höger om knapparna i vänsterkanten. Rutor man stänger med OK är kvar mitt på skärmen (Claudes förslag). "Hoppa över" stack ut ur knappen: rättat.
- Gustafs önskemål 2026-12-25, valt efter provbild (v0.907): knapparna i enhetens ruta har färgade symboler på mörk botten med guldkant i stället för text
  (`symBtn` i gameview.js, symbolerna i actionicons.js). Infosymbolen är kvar och rutan börjar med vad knappen gör (Claudes förslag). Tryckt knapp: symbolen
  pulserar i stället för "Börjar…". "Återkalla" har kvar texten, den står i en mening. Bortvalt: mörka eller färgade symboler på guld, runda ljusa knappar.
- Gustafs önskemål 2026-12-25, valt efter provbild (v0.908): uppgraderingarna (`equipIcon` i actionicons.js) visar det enheten får med dubbla vinklar uppåt i guld:
  hästhuvud, svärd i koppar för krigaren, spjut och sköld i koppar för spjutmannen, flintyxa. Bortvalt: grön pil, vit pil i grön bricka.
- Gustafs önskemål 2026-12-26 (v0.917, ja efter provbild): i Handel på jordgloben ligger rikets resurser i en ruta överst (`showRealm`, `realmStock` i trades.js): symbol och
  lediga/alla för allt boningarna utvinner; det som skickas räknas en gång. Linjerna: grön när en handelsväg är i gång (`TRADING`), dagens färg med stillastående streck där
  det finns förbindelse men ingen handel (`openRoutes`), även blekt första rundan, och röd när handeln står still. Inte vald: rutan med resursernas namn (täcker klotets överkant).
- Gustafs önskemål 2026-12-26 (v0.918, ja efter provbild): Handel på jordgloben. Utzoomat står bara boningarnas namn; boningarnas resurser och handelns märken dyker upp när man
  zoomat in (`CLOSE` i globewindow.js, klassen `far`). Rutan med rikets resurser syns alltid. Högst två resurser i bredd på en boning. Handelns märke har en rad per resurs med egen
  pil, först det ena hållet och sedan det andra; röd eller blek rad gäller bara den resursen. Att även märkena göms utzoomat är Claudes tolkning, godkänd i provbilden.
- Gustafs beslut 2026-12-26 (v0.922): "▶ Förra rundan" ligger längst ned till höger igen, inte till vänster om jordgloben. Jordgloben ligger ovanför knappen så länge den syns.
  Knappen får ligga ovanpå inforutorna.

- v0.924 (Gustaf 2026-12-26): enhetens boning står sist på namnraden i inforutan, längst till höger, i mindre och dämpad stil, med infosymbolen kvar. Vald efter provbild (B), så att rutan blir en rad lägre.
- v0.925 (Gustaf 2026-12-26): när rundan avslutas avmarkeras allt som är markerat (enhet, ruta, boning) och inforutan stängs. Stoppas trycket för att något återstår att göra markeras det som förut.
- v0.926 (Gustaf 2026-12-26, ändrar v0.658): ett tryck på en egen boning, på marken i rutan eller på namnskylten, öppnar boningens fönster i stället för lilla inforutan. En figur i boningen väljs som förut, och är en
  enhet markerad som kan gå dit blir trycket på marken en order; skylten öppnar alltid. När fönstret stängs avmarkeras boningen. Andras boningar visar inforutan. Ett snabbt andra tryck (450 ms) gör inget i fönstret.
- v0.927 (Gustaf 2026-12-26, efter tre provbilder; ändrar v0.907): knapparna i enhetens ruta är ljusa som pergament med ett ord under symbolen, och symbolerna har en mörk kontur
  (`rim` i actionicons.js). Kantens färg säger sorten (`ACTION_KINDS`): blå försvar, guld uppgradera, grön bygga och utvinna, orange förstöra, grå vänta och övrigt; Upplös är mörkröd.
  "Testar" färgad kant. Infosymbolerna på knapparna är borta: håll inne knappen 0,4 s för förklaringen (`holdForInfo`), och en grå knapp visar varför den inte går. Bortvalt: ord bredvid
  symbolen, lista med förklaring, guldfylld huvudknapp, blågrå eller svart botten. Inte valda för kategorin: hela knappen tonad, färgat fält bakom ordet eller symbolen.
- v0.928 (Gustaf 2026-12-26, ja efter provbild): det byggnader och projekt ger i mat, produktion och forskning visas med siffra och symbol ("+2 [hammare]", `gains` i citywindow.js) i Översikt,
  bygglistan och projekten, utan "per runda". Annat (murar, barack, större matförråd) har kvar texten. Upplös har rutans egen bakgrund med tunn guldkant och dämpad text, inte mörkröd (ändrar v0.927).
- v0.929 (Gustaf 2026-12-26): jordglobens lägen heter Världen, Styre (förut Sammanknytning: hur sätet styr de andra boningarna) och Handel & Resurser (förut Handel). Boningarnas resurser och
  handelns märken syns redan vid 0,85 av hela klotets avstånd i stället för 0,6 (`CLOSE`). Bortvalda namn: Vägnät, Nätverk, Förbindelser, Riket, Kontroll, Makt, Välde.
- v0.930 (Gustaf 2026-12-26): när ett bygge blivit klart glider kartan till boningen när turen börjar, och en ruta strax ovanför den säger "Aten har byggt klart!" och vad (händelsen `built` i replay.js, bara till ägaren).
  Flera boningar kommer en i taget. `showNotice` har `focus`: boningen kameran ska till när rutan visas, och `above` för rutan ovanför; även "växer" och "Hamnen är klar" har `focus`, så att kameran är rätt när de kommer sist i kön.
  Gäller enheter, byggnader och lagade murar, inte projekt eller arbetarens byggen.
- v0.931 (Gustaf 2026-12-26, vald efter provbild): överlåtelsens knapp visar två hus med en pil i en båge från det ena till det andra, och bara ordet "Överlåt". Ett tryck frågar vart (Claudes förslag, inte
  uttryckligen besvarat): Ja/Nej, eller en knapp per boning om det finns flera (`choices` i `showNotice`). Bortvalt: rak pil mellan husen, från litet till stort hus.
- v0.932 (Gustaf 2026-12-26): lägre inforuta för enheter. "Förskansad +25 % försvar", "Förskansar sig" och "Vilar" står på samma rad som var enheten står; resten av förklaringen finns i den stora rutan.
  Resursen enheten håller ("Flintyxan håller 1 flinta") står utan vilken boning den kommer från, med en liten Återkalla på samma rad. Infosymbolen på den är borta: håll inne för förklaringen. Lika för broar och fästningar.
  Mobilen på höjden: kamerareglagen är kortare (108 i stället för 150 punkter var) och ligger strax under reglaget för mat/produktion, inte mitt på skärmen.
- v0.933 (Gustaf 2026-12-26): i enhetens inforuta mer luft under namnet, och raden om resursen enheten håller ligger under rörelsepoängen (ändrar 2026-12-21, då den låg längst ned), med en mindre Återkalla.
- v0.935 (Gustaf 2026-12-26), enhetens ruta: färdig utrustning står i namnet ("Krigare med flintyxa och häst"; koppar står
  som "kopparvapen", som i resten av spelet). Ordningen är namn, rörelsepoäng, var enheten står, resursen med Återkalla (bara färgad text) och hemboningen
  underst till vänster. Samma radavstånd överallt, även under namnet. Ersätter hemboningen på namnraden.
- v0.939 (Gustaf 2026-12-26): boningarnas produktionsring på spelkartan har en bit per runda och rundorna kvar i siffra, som forskningsringen
  (`ringBits`, `buildRounds`). Projekt: hel ring utan siffra. Väntar bygget på en resurs eller plats visas ingen siffra.
- v0.942 (Gustaf 2026-12-26), diplomatin: utan egen Pakter syns varken "Begär allians" eller "Förklara krig tillsammans". "Förklara krig tillsammans" är blå (`.primary.joint`).
- v0.945 (Gustaf 2026-12-26): uppspelningens ruta ligger längst ned igen (ändrar v0.899). Jordgloben och "Förra rundan" är dolda under uppspelningen.
