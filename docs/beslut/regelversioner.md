# Regelversionerna 1–111 (historik)

Koden för version 1–110 togs bort 2026-12-25 (v0.910, Gustafs beslut): alla pågående spel låg på 111, som är grunden. Ett spel på en äldre version går inte
längre att spela eller lyfta. Nya versioner (112 och framåt) skrivs i kommentaren vid `RULES_VERSION` i src/shared/rules.js. Namnen på konstanter och fält nedan
kan vara borttagna ur koden.

```text
   1: reglerna sedan 2026-12-09 (versionerna före togs bort när alla gamla spel raderats, Gustafs beslut)
   2: gränsen växer bara vid jämn storlek, 2, 4, 6 … (Gustafs önskemål 2026-12-10; version 1: varje ny storlek från 2)
   3: att gå ut på vattnet (från land) kostar som att gå in på en flodruta utifrån: vattnets kostnad plus flodens
      extra, och extrasteget spärras (Gustafs önskemål 2026-12-10; version 2: 1 poäng som vidare på vattnet)
   4: läkning +2 på en egen boning och +1 inom egen gräns (Gustafs önskemål 2026-12-10; version 3: +3 och +2)
   5: matförråd (city.store, högst STORE_MAX) skilt från tillväxten: överskott fyller förrådet först, underskott tas ur
      förrådet; räcker det inte blir det en varningstur, sedan försvinner en enhet per tur och sist krymper boningen
      (Gustafs önskemål 2026-12-10; version 4: enhet försvann direkt och förrådet var tillväxten)
   6: arbetare med Fiske kan gå på sjöar på en flotte som på kustvatten (boatRules i terrain.js; Gustafs önskemål 2026-12-10)
   7: ingen överproduktion sparas när ett bygge blir klart – produktionen börjar om från 0 (Gustafs önskemål 2026-12-11;
      version 6: det som blev över fick nästa bygge)
   8: kontrollzon – vid Fientlig eller Krig tar ett steg från en ruta i zonen (med eller intill den andras stridande figur)
      till en annan ruta i zonen all förflyttning (Gustafs önskemål 2026-12-11)
   9: gränsen kan inte utökas längre än BORDER_REACH (3) rutor från boningen (Gustafs önskemål 2026-12-11)
  10: forskning som produktion – byter eller avbryter man en pågående forskning går poängen förlorade, och när en teknologi
      blir klar börjar poängen om från 0 (Gustafs önskemål 2026-12-11; version 9: poängen följde med / blev över)
  11: anlägger eller utökar en spelare sin gräns så att en annan spelares enhet hamnar inom den, flyttas enheten till närmaste
      ruta utanför – om spelaren saknar fri passage och de inte är i krig (Gustafs önskemål 2026-12-12; version 10: den stod kvar)
  12: kontrollzonen gäller redan i det drag som gör relationen till krig: utan fri passage gäller den andras zon för steg till
      eller från en ruta inom dennes gräns (Gustafs önskemål 2026-12-12; version 11: först från nästa drag)
  13: från en ruta i kontrollzonen går man inte alls in på en annan ruta i samma zon; anfalla figuren går om förflyttningen
      räcker. Zonen gäller bara vid Fientlig eller Krig, som i version 8–11 (version 12:s zon i draget som gör krig gäller inte)
      (Gustafs önskemål 2026-12-12; version 12: steget gick men tog all förflyttning)
  14: avböjer man en begäran om fri passage vid Vänlig blir relationen Neutral (Gustafs önskemål 2026-12-12; version 13: oförändrad)
  15: ett bygge som kräver en resurs tar den i anspråk när bygget börjar (city.buildClaim), inte när det är klart; byts eller
      avbryts bygget blir resursen ledig (Gustafs önskemål 2026-12-12)
  16: ett steg in på en ruta i en fientlig kontrollzon tar all förflyttning, både utifrån och från en annan ruta i zonen; anfall
      som förut (Gustafs önskemål 2026-12-12; version 13–15: zon till zon gick inte alls, in i zonen utifrån kostade som vanligt)
  17: förskansad läker +1 extra även på egen boning (3) och inom egen gräns (2); utanför som förut (1)
      (Gustafs önskemål 2026-12-13; version 16: förskansning gav inget extra där)
  18: en figur på en kulle kan bara beskjutas från rutan bredvid, om bågskytten inte själv står på en kulle
      (Gustafs önskemål 2026-12-13; version 17: på räckvidd 2 om sikten var fri)
  19: en bro förbrukar arbetaren som bygger den, som en träfästning (Gustafs önskemål 2026-12-13; version 18: arbetaren stod kvar)
  20: att inta någons boning (gå in i den) är krig, även en allierads eller med fri passage (Gustafs önskemål 2026-12-13;
      version 19: bara gränsen avgjorde, så en allierads tomma boning kunde tas utan krig)
  21: raseras en boning förstörs också dess utvinningar (Gustafs önskemål 2026-12-13; version 20: de stod kvar)
  22: tas en boning över eller raseras upphör de resurser den gav till den förra ägarens utrustning, broar och träfästningar,
      som om ägaren återkallat dem (Gustafs önskemål 2026-12-13; version 21: de stod kvar och räknades mot nya ägarens boning)
  23: in i en fientlig kontrollzon utifrån kostar som vanligt (man kan anfalla om förflyttningen räcker), men inte gå vidare
      till en annan zonruta samma tur; står man i zonen när turen börjar kan man ta ett steg till en annan zonruta, sedan
      inget mer (Gustafs önskemål 2026-12-13; version 16–22: steg in i zonen tog all förflyttning)
  24: Stenhuggning går att forska på (visar sten, arbetare kan bygga stenbrott; Gustafs beslut 2026-12-14)
  25: (även Kanotbygge: stridande enheter på kustvatten och sjöar) byggnader kräver teknologi: Pallisad – Träarbete, Större förråd – Jordbruk, Redskapsbod – Tidiga redskap (ny
      teknologi i stenåldern som man har från start; Träarbete kräver den och forskas fram) (Gustafs beslut 2026-12-14)
  26: ensidiga diplomatival (Komplimang, Förolämpning, Förklara krig, Avbryt vänlighet, Avsluta allians, Återkalla fri
      passage) börjar gälla när
      den som valde avslutar sin tur (Gustafs beslut 2026-12-14)
  27: den som försvarar en boning på en flod får +25 %; mot distansanfall ger floden ingen försvarsbonus (Gustafs beslut 2026-12-14)
  38: en utvunnen resurs ger 1 eller 2 (50 %) till boningen; mängden hör till rutan och resursen och är alltid densamma,
      även om utvinningen förstörs och görs om, byter boning eller tas av en annan spelare. Resurser som ger mat ger alltid 1
      (och 1 mat). Spelaren ser mängden först när rutan utvinns (resourceAmount; Gustafs beslut 2026-12-16; version 37: alltid 1)
  50: stenmur (BUILDINGS.stonewall): +50 % försvar, Stenhuggning, 1 sten; ersätter pallisaden och tvärtom (Gustafs beslut 2026-12-18)
  49: pjäser ser 2 rutor i stället för 3 (UNIT_SIGHT); boningar ser fortfarande 3 (Gustafs beslut 2026-12-18)
  48: i land från egen hamn till bryggans ruta förbrukar enhetens all förflyttning (galären behåller sin; den får fortfarande
      gå i land när som helst under turen). Gustafs beslut 2026-12-17; version 47: bara steget kostade
  47: ut på vattnet via egen hamn utan straff (och ombord på galären i hamnen utan att den förlorar förflyttning) bara från
      bryggans ruta (harborShore); från andra landrutor som ut på vattnet annars (Gustafs beslut 2026-12-17; version 46:
      från alla landrutor intill hamnen)
  46: i land från egen hamn utan straff (för enheten och galären) bara på rutan hamnens brygga går ut från (harborShore);
      till andra landrutor som från vattnet annars (Gustafs beslut 2026-12-17; version 45: alla landrutor intill hamnen)
  45: hästar ger +1 produktion till boningen om den har minst en, som trä (productionRules i resources.js;
      Gustafs beslut 2026-12-17; version 44: hästar gav ingen produktion)
  92: en bergsruta ger +1 produktion, även utan flod (tileYields; Gustafs beslut 2026-12-23)
  91: ny teknologi Trebuchet i medeltiden, kräver Katapulter, utan effekt än, och Kanoner kräver Trebuchet (techs.js; Gustafs beslut
      2026-12-22). Krut kräver nu 2 av 2 i medeltiden
      (förut 1 av 1): lyfts ett spel hit där någon har Krut men inte Trebuchet faller den spelaren tillbaka till medeltiden (playerEra)
  90: ny era Renässansen, som börjar med den nya teknologin Krut när man har 80 % av medeltiden (ERA_GATE i techs.js; Gustafs beslut
      2026-12-22), och teknologin Kanoner i renässansen. Ingen effekt än; utseende och bonusar är som i antiken
  89: nya teknologier utan effekt än (techs.js; Gustafs önskemål 2026-12-22): Belägring i tidiga antiken (kräver Stenhuggning) och
      Katapulter i järnåldern (kräver Belägring). De räknas i erornas 80 %: Järnsmide kräver 6 av 7 (förut 5 av 6), Riddarskap 2 av 2 (förut
      1 av 1). Lyfts ett spel hit där någon har Riddarskap men inte Katapulter faller den spelaren tillbaka till järnåldern (playerEra)
  88: ny era Medeltiden, som börjar med den nya teknologin Riddarskap när man har 80 % av järnåldern (ERA_GATE i techs.js; Gustafs
      beslut 2026-12-22). Ingen effekt än; utseende och bonusar är som i antiken
  87: medeltiden började när alla tidigare teknologier var klara; användes aldrig i något spel och är borttagen (samma som 86)
  86: distansanfall (bågskytt, även på galärens däck) kan döda civila enheter som står utan försvarare (attackProblem i combat.js;
      Gustafs beslut 2026-12-22; version 85: bara stridande enheter och murar kunde beskjutas)
  85: galärens hälsa är 15 (maxHp85; Gustafs beslut 2026-12-22; version 84: 10). Högsta hälsan sparas på enheten (unit.maxHp) när den
      byggs; lyfts ett spel hit ska dess galärer få maxHp 15 och 5 mer i hp
  84: en galär med en bågskytt ombord kan skjuta på upp till två rutors håll med bågskyttens distansstyrka och hälsa (shooterAt
      i combat.js; Gustafs beslut 2026-12-22). Mot en enhet på vattnet på rutan bredvid väljer man: skjuta, eller närstrid som förut.
      En krigare eller spjutman ombord kan anfalla land på rutan bredvid från galären, med −25 % (landerAt)
  83: en landenhet på en vattenruta (kanot, eka) läker inte heller, inte ens i egen hamn (Gustafs beslut 2026-12-22; version 82: +1
      inom egen, väns eller allierads gräns)
  82: en landenhet ombord på ett skepp läker inte alls, inte heller i egen hamn; den måste gå i land (Gustafs beslut 2026-12-22;
      version 81: +1 inom egen, väns eller allierads gräns, även när skeppet rört sig)
  81: ny teknologi Mönstring i tidiga antiken, utan effekt än (techs.js; Gustafs önskemål 2026-12-22). Den räknas i erans 80 %, så
      Järnsmide kräver 5 av 6 (version 80: 4 av 5)
  80: ny teknologi Pakter i tidiga antiken, utan effekt än (techs.js; Gustafs önskemål 2026-12-22). Den räknas i erans 80 %. Ny era
      Sena antiken – järnåldern, som börjar med Järnsmide när man har 80 % av tidiga antiken (ERA_GATE; Gustafs önskemål 2026-12-22)
  79: byggnaden Större förråd ger också +2 mat per runda, och en boning på en ruta med färskvatten får +2 mat för sin egen ruta
      (cityFoodBonus; Gustafs beslut 2026-12-22; version 78: förrådet bara större, färskvatten utan effekt)
  78: en landenhet utan distansanfall kan inte anfalla ett skepp (attackProblem; Gustafs beslut 2026-12-21; version 77: det gick)
  77: ett steg in i en egen boning kostar som ett fält (1), oavsett terrängen; en ny boning gör sin ruta till fält, utom kulle (flod
      blir kvar) (stepCost, foundCity; Gustafs beslut 2026-12-21; version 76: rutans terräng, t.ex. skog 2)
  76: ett bygge som avbryts när förutsättningen försvunnit (regelversion 72) förlorar sin produktion, som när ägaren byter eller avbryter
      (Gustafs beslut 2026-12-21; version 72–75: produktionen fanns kvar till nästa bygge)
  75: har boningen anfallits sedan ägarens förra tur går det inte heller att börja bygga en mur (träpallisad eller ringmur) där det
      inte står någon; city.wallHit sätts vid alla anfall mot boningen (wallWaits; Gustafs beslut 2026-12-21; version 74: bara
      reparation och en mur som ersätter en annan)
  74: kontrollzonen gäller bara mellan samma slags enheter: skepp påverkas inte av landenheters zon och landenheter (även på
      vattnet) inte av skeppens (sameZoc; Gustafs beslut 2026-12-21; version 73: alla stridande enheters zon gällde alla)
  73: skepp (galären) får inte avdraget −50 % som landenheter på vattnet (inCanoe i combat.js), och ett skepp som anfaller en
      landenhet på vattnet tar ingen skada (shipUnharmed; Gustafs beslut 2026-12-21; version 72: avdrag och skada som för andra)
  72: ett bygge vars förutsättning försvunnit avbryts när ägarens tur börjar, med en ruta om varför (buildGone; Gustafs önskemål
      2026-12-21: t.ex. ett skepp när hamnen förstörts). Produktionen finns kvar. Version 71: skeppet väntade på en ny hamn
  71: bågskyttens distansstyrka 2 i stenåldern och 3 från tidiga antiken (rangedStrength71; Gustafs beslut 2026-12-20; version 70: 3 och 4)
  70: från en vattenruta går bosättare och arbetare in på en ruta med ett eget skepp och står bredvid det, utan att gå ombord, precis
      som skeppet kan gå in till dem (reachableTiles; Gustafs beslut 2026-12-20; version 65–69: rutan var stängd från vattnet)
  69: ett anfall mot en boning med mur räknas även när muren redan är nedslagen (city.wallHit), och ägarens tur efter går det varken
      att reparera muren eller bygga en ny som ersätter den; ett sådant bygge som pågår står still (wallWaits; Gustafs beslut
      2026-12-20; version 68: bara reparation, och bara när muren själv tog skada)
  68: ombord på ett skepp i egen hamn från bryggans landruta: räcker med minst BOARD_MOVES (1) i förflyttning kvar; annars krävs alla
      poäng (reachableTiles; Gustafs beslut 2026-12-20; version 67: kostnaden ut på vattnet, 2, måste rymmas)
  67: sten ger +1 produktion till boningen om den har minst en, som trä (productionRules i resources.js; Gustafs beslut
      2026-12-20; version 66: sten gav ingen produktion)
  66: skeppet måste ha minst SHIP_LOAD_MOVES (1) i förflyttning kvar för att landsätta eller ta ombord en enhet, även i egen hamn
      (reachableTiles; Gustafs beslut 2026-12-20; version 65: gick även utan)
  65: ombord på ett skepp bara från en landruta, inte från vattnet (reachableTiles; Gustafs beslut 2026-12-20; version 64: även från
      en vattenruta, i kanot eller båt)
  64: byråkratin ger −2 produktion och −2 forskning per lös boning (förut −1), golv 1 som förut; maten oförändrad −1
      (bureaucracyPer; Gustafs beslut 2026-12-20)
  63: hamnar knyter samman boningar med sätet som vägar och floder: mellan egna hamnar vid samma vatten, när boningen ligger intill
      hamnen eller har väg till rutan bryggan går ut från (connectedTiles; Gustafs beslut 2026-12-20; version 62: bara väg, flod och bro)
  62: reparationen av en mur ger hälsa drag för drag: dragets produktion som andel av hela byggkostnaden, gånger murens fulla hälsa; klar
      när muren är hel (repairWall; Gustafs beslut 2026-12-19; version 60–61: hela hälsan först när hela kostnaden var betald)
  61: byråkratin får ta matöverskottet ned till 0 (förut 1); produktion och forskning som förut aldrig under 1
      (BUREAUCRACY_FOOD_FLOOR; Gustafs beslut 2026-12-19)
  60: pallisad och ringmur har hälsa (10 och 20) och hindrar andra från att gå in i boningen så länge de står; ett anfall mot
      boningen träffar då både muren och försvararen, var för sig, och muren skadar inte anfallaren. Muren repareras i boningens produktion, inte turen efter ett
      anfall (wallStands, REPAIRS, city.wallHp, city.wallHit; Gustafs beslut 2026-12-19; version 59: bara +50 % försvar)
  59: ingen läkning inom gränsen till en spelare man är fientlig eller i krig med, inte heller förskansad (Gustafs beslut
      2026-12-19; version 58: förskansad +1)
  58: boningens storlek ger produktion: +1 för storlek 1–2, +2 för 3–4, +3 för 5–6 … (sizeProduction; Gustafs beslut 2026-12-19)
  57: boningens egen ruta ger varken mat eller produktion; boningen har ändå minst 1 produktion (BARE_CENTER_RULES; Gustafs
      beslut 2026-12-19; version 56: rutans mat och produktion, minst 1 produktion på rutan)
  56: byråkrati: varje boning som inte är sammanknuten med ägarens säte (väg eller flod) ger −1 mat, −1 produktion och
      −1 forskning i alla ägarens boningar, dock aldrig under 1 (looseCities, bureaucracyCost; Gustafs beslut 2026-12-19)
  55: Beridet bågskytte kräver också Pilbåge (requires55 i techs.js; Gustafs beslut 2026-12-19; version 54: bara Hästridning)
  54: när en hamn står klar väljer ägaren vilken landruta intill den, inom den egna gränsen, som bryggan går ut från
      (chooseHarborShore; Gustafs önskemål 2026-12-19; version 53: första landgrannen, även utanför gränsen)
  53: sjöenheter läker som på en egen boning (+2) i en egen hamn, och alla enheter läker inom en vänligt sinnad eller
      allierad spelares gräns som inom den egna (Gustafs beslut 2026-12-18; version 52: hamnen och deras gränser gav inget)
  52: anspråk upphör bara när de återkallas: räcker boningens resurser inte längre behålls utrustning, enheter, byggnader,
      broar och fästningar (ingen nedräkning), och anspråken kan vara fler än resurserna. Inget nytt som kräver resursen går
      att göra förrän tillgången är större än anspråken (settleClaims; Gustafs beslut 2026-12-18; version 51: nedräkning)
  51: sjöenheter (galären) kostar åter 1 mat per runda som andra enheter (unitUpkeep; Gustafs beslut 2026-12-18;
      version 44–50: ingen mat)
  44: sjöenheter (galären) kostar inte sin boning någon mat (unitUpkeep; Gustafs beslut 2026-12-17; version 43: 1 mat som andra)
  43: en enhet ombord på en galär kan bara gå i land, inte vidare ut på vattnet (Gustafs beslut 2026-12-17; version 42:
      den kunde gå över till en vattenruta i kanot)
  42: att gå ombord på en galär och att landsättas från den förbrukar också galärens förflyttning (Gustafs beslut 2026-12-17;
      Claudes val: i en egen hamn inget straff, som för enheten). Version 41: bara enhetens
  41: samma regler för arbetare och bosättare som för stridande enheter när de går ut på vattnet (all förflyttning förbrukad)
      och i land (bara som turens första steg med alla poäng, och sedan all förflyttning förbrukad); via egen hamn utan straff
      (Gustafs beslut 2026-12-17; version 40: bara stridande enheter)
  40: en stridande enhet som går i land från vattnet (kanot, eka eller galär) får all förflyttning förbrukad, även extrasteget,
      och kan inte göra något mer den rundan (Gustafs beslut 2026-12-17; via egen hamn som förut utan straff). Den går
      fortfarande bara i land som turens första steg med alla poäng. Version 39: poängen som blev kvar fick användas
  39: en figur som förskansar sig på en av ägarens boningar är förskansad direkt (sköld och +25 % med en gång); annars som
      förut, klar när ägarens nästa tur börjar (fortifiesAtOnce; Gustafs beslut 2026-12-16; version 38: alltid nästa tur)
  37: en enhet till häst får +25 % när striden står på fält, tundra eller öken (försvararens ruta; floden spelar ingen roll)
      (horseOpen i combat.js; Gustafs beslut 2026-12-16)
  36: tidiga antiken börjar med Bronssmide: den är erans enda teknologi utan andra krav, och de andra i eran kräver den
      (ERA_GATE i techs.js; Gustafs beslut 2026-12-15). Teknologiträdet visar inte senare eror än ens egen (gränssnitt).
  35: en ny boning kostar inte längre bosättarens hemboning mat (tar bort den delen av 28; bosättare kan fortfarande inte
      överlåtas; Gustafs beslut 2026-12-15)
  34: slumpen i striderna tillbaka men nedtonad: oftast den väntade skadan, ±1 med 20 % chans åt vardera hållet
      (damageRolls i combat.js; Gustafs beslut 2026-12-15; version 32–33: ingen slump, 1–31: ±1 lika sannolikt)
  33: en boning med minst ett utvunnet trä får +1 produktion per runda, och med minst en utvunnen flinta +1, oavsett hur
      många och om de är i anspråk (cityProduction i resources.js; Gustafs beslut 2026-12-15)
  32: ingen slump i striderna: skadan är alltid den väntade (damageSpread i combat.js; Gustafs beslut 2026-12-15;
      version 31: ±DAMAGE_SPREAD)
  31: en boning på en kulle ger försvararen kullens försvarsbonus (+25 %); förut räknades boningen som ett fält
      (cityHillDefense i combat.js; Gustafs beslut 2026-12-15)
  30: teknologier i en senare era än spelarens egen går inte att forska på; man går över till nästa era när man har 80 % av
      sin eras teknologier (eraAllowed i techs.js; Gustafs beslut 2026-12-15; version 29: alla eror när som helst)
  29: en stridande enhet som går ut på vattnet (i kanot) får all förflyttning förbrukad, och den går bara i land som turens
      första steg med alla poäng kvar (Gustafs önskemål 2026-12-15; version 28: som andra steg)
  28: en boning som anläggs av en bosättare med hemboning kostar den hemboningen FOUNDED_FOOD (2) mat per runda så länge båda
      har samma ägare (city.founder), och en bosättare kan inte överlåtas till en annan boning (Gustafs beslut 2026-12-15)
  93: enheter kostar ingen mat (unitUpkeep); i stället håller en boning högst 3 enheter vid storlek 1, 4 vid 3, 5 vid 5 och så
      vidare (maxUnits). Full boning kan inte börja bygga eller ta emot en enhet, och ett pågående bygge väntar; enheter över
      taket får vara kvar. Vid svält krymper boningen; har den då fler enheter än taket försvinner en slumpad (Gustafs beslut 2026-12-23; version 92: 1 mat var)
  94: handel – en boning kan skicka resurser till en annan egen boning som den har förbindelse med (city.trades, startTrade;
      Gustafs beslut 2026-12-23; version 93: ingen handel)
  95: senare teknologier i stenåldern och alla i tidiga antiken kostar mer (cost95 i techs.js; Gustafs beslut 2026-12-23)
  96: trä, flinta och andra resurser med produktionsbonus (cityProduction) ger den bara om boningen har minst en ledig; är alla i
      anspråk (byggnader, broar, fästningar, utrustning, pågående bygge eller skickade till en annan boning) upphör bonusen
      (bonusResources; Gustafs beslut 2026-12-23; version 95: även i anspråk)
  97: en ny handelsväg tar en runda att sätta igång (pending i city.trades): resursen är i anspråk hos avsändaren direkt men kommer
      fram först när ägarens nästa tur har börjat (Gustafs beslut 2026-12-23; version 96: direkt)
  98: allianser kräver att båda spelarna har Pakter; med Pakter kan två vänliga eller allierade också komma överens om att
      förklara en tredje spelare krig tillsammans (requestWar; Gustafs beslut 2026-12-24; version 97: allians utan teknologi)
  99: Mönstring ger byggnaden Barack: boningen håller en enhet till (BUILDINGS.barracks, maxUnits; Gustafs beslut 2026-12-25;
      version 98: Mönstring utan effekt)
  100: Belägring ger enheten Murbräcka: anfaller bara murar, med dubbel skada (UNIT_TYPES.ram, siege; Gustafs beslut 2026-12-25;
      version 99: Belägring utan effekt)
  101: fästningar har hälsa och styrka som murarna (träfästningen som pallisaden, stenfästningen som ringmuren), stänger ute alla andra
      så länge de står och kan lagas av en arbetare, som inte förbrukas (fortWall, startRepair, forts[ruta].hp/.hit; Gustafs beslut
      2026-12-25; version 100: bara +50 % försvar)
  102: ny teknologi Skrift i tidiga antiken, som ger byggnaden Bibliotek: +2 forskning per runda (BUILDINGS.library; Gustafs beslut 2026-12-25).
      Skrift räknas i erans 80 % (version 101: ingen Skrift)
  103: Beridet bågskytte kräver också Mönstring, och Pakter kräver Skrift (requires103 i techs.js; Gustafs beslut 2026-12-25; version 102:
      Hästridning och Pilbåge, och för Pakter bara Bronssmide)
  104: byter eller avbryter man ett bygge eller en forskning försvinner bara hälften: resten ligger kvar på det man lämnade och räknas med
      när man väljer det igen (city.saved { bygge: produktion }, research[plats].saved { teknologi: poäng }; Gustafs beslut 2026-12-25;
      version 103: allt går förlorat)
  105: krigaren får +25 % när den anfaller en spjutman (ANTI_SPEAR i combat.js; Gustafs beslut 2026-12-25; version 104: ingen bonus)
  106: krigaren får sina +25 % mot spjutmän i alla strider, även när den försvarar sig (Gustafs beslut 2026-12-25; version 105: bara i anfall)
  107: balansering av landenheterna (Gustafs beslut 2026-12-25, efter simulering): spjutmannen har styrka 5 och kostar 24 (106: 4 och 32),
      krigaren får +25 % mot spjutmän bara till fots, bågskytten får inget +1 på skotten i tidiga antiken, och skadans decimaler avgörs av
      slumpen (2,6 ger 3 i 60 % av fallen, annars 2; damageOdds i combat.js; 106: vanlig avrundning)
  108: öknen tar 1 i hälsa av en enhet som står där när ägaren avslutar sin tur, och ingen läker där; vid 0 dör den. Förskansad inom
      egen gräns (eller väns, som vid läkning) får den i stället tillbaka 1 (inDesert i endTurn; Gustafs beslut 2026-12-25; version 107: som annan mark)
  109: samma sak för skepp (galären) på hav, inte i kustvatten eller sjö; sjunker skeppet går lasten under (hazardFor; Gustafs beslut
      2026-12-25; version 108: bara öknen)
  110: hopliten: en grekisk spjutman med färdiga kopparvapen heter hoplit och har +1 i styrka till, alltså 7 mot andras 6 (civunits.js;
      Gustafs beslut 2026-12-25; version 109: en vanlig spjutman med koppar)
  111: förstörs hamnen försvinner också det arbete på skepp som ligger kvar efter ett byte (city.saved, regelversion 104) när ägarens tur
      börjar (withoutShipWork; Gustafs beslut 2026-12-25; version 110: bara det pågående bygget)
  112: utrustning, broar och fästningar tar resursen från boningen på platsen eller en boning med förbindelse dit, och en enhet utrustas
      inom vilken egen gräns som helst (resourceSource i claims.js; Gustafs beslut 2026-12-25; version 111: bara hemboningen, och bara
      inom dess gräns)
  113: krigaren till fots får +50 % mot spjutmän i anfall och försvar (Gustafs beslut 2026-12-26; version 112: +25 %)
  114: långsammare tillväxt: nästa storlek kostar 15 + 6(n−1) + 2(n−1)² mat, och invånare från den fjärde och uppåt äter 3 mat i stället
      för 2 (growthNeeded och peopleEat i cities.js; Gustafs beslut 2026-12-26; version 113: 15 + 6(n−1), och 2 mat för alla)
  115: en skillnad i styrka märks tydligare i skadan: 3 × förhållandet^0,75 i stället för roten (DAMAGE_POWER i combat.js; Gustafs beslut 2026-12-26)
  116: dyrare tidig antik: spjutman 30 (24), galär, murbräcka, ringmur, barack och bibliotek 60 (40), costWas i units.js och buildings.js; skott räknas
      med roten som före 115 (expectedDamage; Gustafs beslut 2026-12-26)
  117: en boning håller en enhet färre, men aldrig under 3: 3, 3, 3, 3, 4, 4, 5 (maxUnits i cities.js; Gustafs beslut 2026-12-26; version 116: 3, 3, 4, 4, 5, 5, 6)
```
