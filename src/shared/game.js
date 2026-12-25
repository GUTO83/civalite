// Spelets tillstånd och regler. Körs på servern (supabase/functions/game); webbläsaren
// får bara det playerView() ger. Delas så att webbläsaren kan använda samma regler för visning.

import { generateMap, findStartPositions, shapeFits, MAP_SHAPES, MAP_SIZES, PLAYER_COUNTS } from "./mapgen.js";
import { TERRAIN, FEATURES, isPassable, moveCost, terrainInfo, isSea } from "./terrain.js";
import { gridOf } from "./grid.js";
import { CIVS } from "./civs.js";
import { CIV_UNITS } from "./civunits.js";
import { RESOURCES, resourceVisible, tileResources, resourceInfo } from "./resources.js";
import { TECHS, START_TECHS, startTechs, playerTechs, availableTechs, techCost, playerEra } from "./techs.js";
import { makeRng } from "./rng.js";
import { GAME_TEMPOS } from "./players.js";

// Regelversion (Gustafs beslut 2026-12-09): ett spel får versionen när det skapas och behåller den. Regeländringar som
// inte får störa pågående spel gäller bara från en viss version (rulesAtLeast); äldre spel spelar vidare som förut.
// Höj RULES_VERSION, skriv här vad versionen innebär och skydda det nya med rulesAtLeast(state, N).
//   1: reglerna sedan 2026-12-09 (versionerna före togs bort när alla gamla spel raderats, Gustafs beslut)
//   2: gränsen växer bara vid jämn storlek, 2, 4, 6 … (Gustafs önskemål 2026-12-10; version 1: varje ny storlek från 2)
//   3: att gå ut på vattnet (från land) kostar som att gå in på en flodruta utifrån: vattnets kostnad plus flodens
//      extra, och extrasteget spärras (Gustafs önskemål 2026-12-10; version 2: 1 poäng som vidare på vattnet)
//   4: läkning +2 på en egen boning och +1 inom egen gräns (Gustafs önskemål 2026-12-10; version 3: +3 och +2)
//   5: matförråd (city.store, högst STORE_MAX) skilt från tillväxten: överskott fyller förrådet först, underskott tas ur
//      förrådet; räcker det inte blir det en varningstur, sedan försvinner en enhet per tur och sist krymper boningen
//      (Gustafs önskemål 2026-12-10; version 4: enhet försvann direkt och förrådet var tillväxten)
//   6: arbetare med Fiske kan gå på sjöar på en flotte som på kustvatten (boatRules i terrain.js; Gustafs önskemål 2026-12-10)
//   7: ingen överproduktion sparas när ett bygge blir klart – produktionen börjar om från 0 (Gustafs önskemål 2026-12-11;
//      version 6: det som blev över fick nästa bygge)
//   8: kontrollzon – vid Fientlig eller Krig tar ett steg från en ruta i zonen (med eller intill den andras stridande figur)
//      till en annan ruta i zonen all förflyttning (Gustafs önskemål 2026-12-11)
//   9: gränsen kan inte utökas längre än BORDER_REACH (3) rutor från boningen (Gustafs önskemål 2026-12-11)
//  10: forskning som produktion – byter eller avbryter man en pågående forskning går poängen förlorade, och när en teknologi
//      blir klar börjar poängen om från 0 (Gustafs önskemål 2026-12-11; version 9: poängen följde med / blev över)
//  11: anlägger eller utökar en spelare sin gräns så att en annan spelares enhet hamnar inom den, flyttas enheten till närmaste
//      ruta utanför – om spelaren saknar fri passage och de inte är i krig (Gustafs önskemål 2026-12-12; version 10: den stod kvar)
//  12: kontrollzonen gäller redan i det drag som gör relationen till krig: utan fri passage gäller den andras zon för steg till
//      eller från en ruta inom dennes gräns (Gustafs önskemål 2026-12-12; version 11: först från nästa drag)
//  13: från en ruta i kontrollzonen går man inte alls in på en annan ruta i samma zon; anfalla figuren går om förflyttningen
//      räcker. Zonen gäller bara vid Fientlig eller Krig, som i version 8–11 (version 12:s zon i draget som gör krig gäller inte)
//      (Gustafs önskemål 2026-12-12; version 12: steget gick men tog all förflyttning)
//  14: avböjer man en begäran om fri passage vid Vänlig blir relationen Neutral (Gustafs önskemål 2026-12-12; version 13: oförändrad)
//  15: ett bygge som kräver en resurs tar den i anspråk när bygget börjar (city.buildClaim), inte när det är klart; byts eller
//      avbryts bygget blir resursen ledig (Gustafs önskemål 2026-12-12)
//  16: ett steg in på en ruta i en fientlig kontrollzon tar all förflyttning, både utifrån och från en annan ruta i zonen; anfall
//      som förut (Gustafs önskemål 2026-12-12; version 13–15: zon till zon gick inte alls, in i zonen utifrån kostade som vanligt)
//  17: förskansad läker +1 extra även på egen boning (3) och inom egen gräns (2); utanför som förut (1)
//      (Gustafs önskemål 2026-12-13; version 16: förskansning gav inget extra där)
//  18: en figur på en kulle kan bara beskjutas från rutan bredvid, om bågskytten inte själv står på en kulle
//      (Gustafs önskemål 2026-12-13; version 17: på räckvidd 2 om sikten var fri)
//  19: en bro förbrukar arbetaren som bygger den, som en träfästning (Gustafs önskemål 2026-12-13; version 18: arbetaren stod kvar)
//  20: att inta någons boning (gå in i den) är krig, även en allierads eller med fri passage (Gustafs önskemål 2026-12-13;
//      version 19: bara gränsen avgjorde, så en allierads tomma boning kunde tas utan krig)
//  21: raseras en boning förstörs också dess utvinningar (Gustafs önskemål 2026-12-13; version 20: de stod kvar)
//  22: tas en boning över eller raseras upphör de resurser den gav till den förra ägarens utrustning, broar och träfästningar,
//      som om ägaren återkallat dem (Gustafs önskemål 2026-12-13; version 21: de stod kvar och räknades mot nya ägarens boning)
//  23: in i en fientlig kontrollzon utifrån kostar som vanligt (man kan anfalla om förflyttningen räcker), men inte gå vidare
//      till en annan zonruta samma tur; står man i zonen när turen börjar kan man ta ett steg till en annan zonruta, sedan
//      inget mer (Gustafs önskemål 2026-12-13; version 16–22: steg in i zonen tog all förflyttning)
//  24: Stenhuggning går att forska på (visar sten, arbetare kan bygga stenbrott; Gustafs beslut 2026-12-14)
//  25: (även Kanotbygge: stridande enheter på kustvatten och sjöar) byggnader kräver teknologi: Pallisad – Träarbete, Större förråd – Jordbruk, Redskapsbod – Tidiga redskap (ny
//      teknologi i stenåldern som man har från start; Träarbete kräver den och forskas fram) (Gustafs beslut 2026-12-14)
//  26: ensidiga diplomatival (Komplimang, Förolämpning, Förklara krig, Avbryt vänlighet, Avsluta allians, Återkalla fri
//      passage) börjar gälla när
//      den som valde avslutar sin tur (Gustafs beslut 2026-12-14)
//  27: den som försvarar en boning på en flod får +25 %; mot distansanfall ger floden ingen försvarsbonus (Gustafs beslut 2026-12-14)
//  38: en utvunnen resurs ger 1 eller 2 (50 %) till boningen; mängden hör till rutan och resursen och är alltid densamma,
//      även om utvinningen förstörs och görs om, byter boning eller tas av en annan spelare. Resurser som ger mat ger alltid 1
//      (och 1 mat). Spelaren ser mängden först när rutan utvinns (resourceAmount; Gustafs beslut 2026-12-16; version 37: alltid 1)
//  50: stenmur (BUILDINGS.stonewall): +50 % försvar, Stenhuggning, 1 sten; ersätter pallisaden och tvärtom (Gustafs beslut 2026-12-18)
//  49: pjäser ser 2 rutor i stället för 3 (UNIT_SIGHT); boningar ser fortfarande 3 (Gustafs beslut 2026-12-18)
//  48: i land från egen hamn till bryggans ruta förbrukar enhetens all förflyttning (galären behåller sin; den får fortfarande
//      gå i land när som helst under turen). Gustafs beslut 2026-12-17; version 47: bara steget kostade
//  47: ut på vattnet via egen hamn utan straff (och ombord på galären i hamnen utan att den förlorar förflyttning) bara från
//      bryggans ruta (harborShore); från andra landrutor som ut på vattnet annars (Gustafs beslut 2026-12-17; version 46:
//      från alla landrutor intill hamnen)
//  46: i land från egen hamn utan straff (för enheten och galären) bara på rutan hamnens brygga går ut från (harborShore);
//      till andra landrutor som från vattnet annars (Gustafs beslut 2026-12-17; version 45: alla landrutor intill hamnen)
//  45: hästar ger +1 produktion till boningen om den har minst en, som trä (productionRules i resources.js;
//      Gustafs beslut 2026-12-17; version 44: hästar gav ingen produktion)
//  92: en bergsruta ger +1 produktion, även utan flod (tileYields; Gustafs beslut 2026-12-23)
//  91: ny teknologi Trebuchet i medeltiden, kräver Katapulter, utan effekt än, och Kanoner kräver Trebuchet (techs.js; Gustafs beslut
//      2026-12-22). Krut kräver nu 2 av 2 i medeltiden
//      (förut 1 av 1): lyfts ett spel hit där någon har Krut men inte Trebuchet faller den spelaren tillbaka till medeltiden (playerEra)
//  90: ny era Renässansen, som börjar med den nya teknologin Krut när man har 80 % av medeltiden (ERA_GATE i techs.js; Gustafs beslut
//      2026-12-22), och teknologin Kanoner i renässansen. Ingen effekt än; utseende och bonusar är som i antiken
//  89: nya teknologier utan effekt än (techs.js; Gustafs önskemål 2026-12-22): Belägring i tidiga antiken (kräver Stenhuggning) och
//      Katapulter i järnåldern (kräver Belägring). De räknas i erornas 80 %: Järnsmide kräver 6 av 7 (förut 5 av 6), Riddarskap 2 av 2 (förut
//      1 av 1). Lyfts ett spel hit där någon har Riddarskap men inte Katapulter faller den spelaren tillbaka till järnåldern (playerEra)
//  88: ny era Medeltiden, som börjar med den nya teknologin Riddarskap när man har 80 % av järnåldern (ERA_GATE i techs.js; Gustafs
//      beslut 2026-12-22). Ingen effekt än; utseende och bonusar är som i antiken
//  87: medeltiden började när alla tidigare teknologier var klara; användes aldrig i något spel och är borttagen (samma som 86)
//  86: distansanfall (bågskytt, även på galärens däck) kan döda civila enheter som står utan försvarare (attackProblem i combat.js;
//      Gustafs beslut 2026-12-22; version 85: bara stridande enheter och murar kunde beskjutas)
//  85: galärens hälsa är 15 (maxHp85; Gustafs beslut 2026-12-22; version 84: 10). Högsta hälsan sparas på enheten (unit.maxHp) när den
//      byggs; lyfts ett spel hit ska dess galärer få maxHp 15 och 5 mer i hp
//  84: en galär med en bågskytt ombord kan skjuta på upp till två rutors håll med bågskyttens distansstyrka och hälsa (shooterAt
//      i combat.js; Gustafs beslut 2026-12-22). Mot en enhet på vattnet på rutan bredvid väljer man: skjuta, eller närstrid som förut.
//      En krigare eller spjutman ombord kan anfalla land på rutan bredvid från galären, med −25 % (landerAt)
//  83: en landenhet på en vattenruta (kanot, eka) läker inte heller, inte ens i egen hamn (Gustafs beslut 2026-12-22; version 82: +1
//      inom egen, väns eller allierads gräns)
//  82: en landenhet ombord på ett skepp läker inte alls, inte heller i egen hamn; den måste gå i land (Gustafs beslut 2026-12-22;
//      version 81: +1 inom egen, väns eller allierads gräns, även när skeppet rört sig)
//  81: ny teknologi Mönstring i tidiga antiken, utan effekt än (techs.js; Gustafs önskemål 2026-12-22). Den räknas i erans 80 %, så
//      Järnsmide kräver 5 av 6 (version 80: 4 av 5)
//  80: ny teknologi Pakter i tidiga antiken, utan effekt än (techs.js; Gustafs önskemål 2026-12-22). Den räknas i erans 80 %. Ny era
//      Sena antiken – järnåldern, som börjar med Järnsmide när man har 80 % av tidiga antiken (ERA_GATE; Gustafs önskemål 2026-12-22)
//  79: byggnaden Större förråd ger också +2 mat per runda, och en boning på en ruta med färskvatten får +2 mat för sin egen ruta
//      (cityFoodBonus; Gustafs beslut 2026-12-22; version 78: förrådet bara större, färskvatten utan effekt)
//  78: en landenhet utan distansanfall kan inte anfalla ett skepp (attackProblem; Gustafs beslut 2026-12-21; version 77: det gick)
//  77: ett steg in i en egen boning kostar som ett fält (1), oavsett terrängen; en ny boning gör sin ruta till fält, utom kulle (flod
//      blir kvar) (stepCost, foundCity; Gustafs beslut 2026-12-21; version 76: rutans terräng, t.ex. skog 2)
//  76: ett bygge som avbryts när förutsättningen försvunnit (regelversion 72) förlorar sin produktion, som när ägaren byter eller avbryter
//      (Gustafs beslut 2026-12-21; version 72–75: produktionen fanns kvar till nästa bygge)
//  75: har boningen anfallits sedan ägarens förra tur går det inte heller att börja bygga en mur (träpallisad eller ringmur) där det
//      inte står någon; city.wallHit sätts vid alla anfall mot boningen (wallWaits; Gustafs beslut 2026-12-21; version 74: bara
//      reparation och en mur som ersätter en annan)
//  74: kontrollzonen gäller bara mellan samma slags enheter: skepp påverkas inte av landenheters zon och landenheter (även på
//      vattnet) inte av skeppens (sameZoc; Gustafs beslut 2026-12-21; version 73: alla stridande enheters zon gällde alla)
//  73: skepp (galären) får inte avdraget −50 % som landenheter på vattnet (inCanoe i combat.js), och ett skepp som anfaller en
//      landenhet på vattnet tar ingen skada (shipUnharmed; Gustafs beslut 2026-12-21; version 72: avdrag och skada som för andra)
//  72: ett bygge vars förutsättning försvunnit avbryts när ägarens tur börjar, med en ruta om varför (buildGone; Gustafs önskemål
//      2026-12-21: t.ex. ett skepp när hamnen förstörts). Produktionen finns kvar. Version 71: skeppet väntade på en ny hamn
//  71: bågskyttens distansstyrka 2 i stenåldern och 3 från tidiga antiken (rangedStrength71; Gustafs beslut 2026-12-20; version 70: 3 och 4)
//  70: från en vattenruta går bosättare och arbetare in på en ruta med ett eget skepp och står bredvid det, utan att gå ombord, precis
//      som skeppet kan gå in till dem (reachableTiles; Gustafs beslut 2026-12-20; version 65–69: rutan var stängd från vattnet)
//  69: ett anfall mot en boning med mur räknas även när muren redan är nedslagen (city.wallHit), och ägarens tur efter går det varken
//      att reparera muren eller bygga en ny som ersätter den; ett sådant bygge som pågår står still (wallWaits; Gustafs beslut
//      2026-12-20; version 68: bara reparation, och bara när muren själv tog skada)
//  68: ombord på ett skepp i egen hamn från bryggans landruta: räcker med minst BOARD_MOVES (1) i förflyttning kvar; annars krävs alla
//      poäng (reachableTiles; Gustafs beslut 2026-12-20; version 67: kostnaden ut på vattnet, 2, måste rymmas)
//  67: sten ger +1 produktion till boningen om den har minst en, som trä (productionRules i resources.js; Gustafs beslut
//      2026-12-20; version 66: sten gav ingen produktion)
//  66: skeppet måste ha minst SHIP_LOAD_MOVES (1) i förflyttning kvar för att landsätta eller ta ombord en enhet, även i egen hamn
//      (reachableTiles; Gustafs beslut 2026-12-20; version 65: gick även utan)
//  65: ombord på ett skepp bara från en landruta, inte från vattnet (reachableTiles; Gustafs beslut 2026-12-20; version 64: även från
//      en vattenruta, i kanot eller båt)
//  64: byråkratin ger −2 produktion och −2 forskning per lös boning (förut −1), golv 1 som förut; maten oförändrad −1
//      (bureaucracyPer; Gustafs beslut 2026-12-20)
//  63: hamnar knyter samman boningar med sätet som vägar och floder: mellan egna hamnar vid samma vatten, när boningen ligger intill
//      hamnen eller har väg till rutan bryggan går ut från (connectedTiles; Gustafs beslut 2026-12-20; version 62: bara väg, flod och bro)
//  62: reparationen av en mur ger hälsa drag för drag: dragets produktion som andel av hela byggkostnaden, gånger murens fulla hälsa; klar
//      när muren är hel (repairWall; Gustafs beslut 2026-12-19; version 60–61: hela hälsan först när hela kostnaden var betald)
//  61: byråkratin får ta matöverskottet ned till 0 (förut 1); produktion och forskning som förut aldrig under 1
//      (BUREAUCRACY_FOOD_FLOOR; Gustafs beslut 2026-12-19)
//  60: pallisad och ringmur har hälsa (10 och 20) och hindrar andra från att gå in i boningen så länge de står; ett anfall mot
//      boningen träffar då både muren och försvararen, var för sig, och muren skadar inte anfallaren. Muren repareras i boningens produktion, inte turen efter ett
//      anfall (wallStands, REPAIRS, city.wallHp, city.wallHit; Gustafs beslut 2026-12-19; version 59: bara +50 % försvar)
//  59: ingen läkning inom gränsen till en spelare man är fientlig eller i krig med, inte heller förskansad (Gustafs beslut
//      2026-12-19; version 58: förskansad +1)
//  58: boningens storlek ger produktion: +1 för storlek 1–2, +2 för 3–4, +3 för 5–6 … (sizeProduction; Gustafs beslut 2026-12-19)
//  57: boningens egen ruta ger varken mat eller produktion; boningen har ändå minst 1 produktion (BARE_CENTER_RULES; Gustafs
//      beslut 2026-12-19; version 56: rutans mat och produktion, minst 1 produktion på rutan)
//  56: byråkrati: varje boning som inte är sammanknuten med ägarens säte (väg eller flod) ger −1 mat, −1 produktion och
//      −1 forskning i alla ägarens boningar, dock aldrig under 1 (looseCities, bureaucracyCost; Gustafs beslut 2026-12-19)
//  55: Beridet bågskytte kräver också Pilbåge (requires55 i techs.js; Gustafs beslut 2026-12-19; version 54: bara Hästridning)
//  54: när en hamn står klar väljer ägaren vilken landruta intill den, inom den egna gränsen, som bryggan går ut från
//      (chooseHarborShore; Gustafs önskemål 2026-12-19; version 53: första landgrannen, även utanför gränsen)
//  53: sjöenheter läker som på en egen boning (+2) i en egen hamn, och alla enheter läker inom en vänligt sinnad eller
//      allierad spelares gräns som inom den egna (Gustafs beslut 2026-12-18; version 52: hamnen och deras gränser gav inget)
//  52: anspråk upphör bara när de återkallas: räcker boningens resurser inte längre behålls utrustning, enheter, byggnader,
//      broar och fästningar (ingen nedräkning), och anspråken kan vara fler än resurserna. Inget nytt som kräver resursen går
//      att göra förrän tillgången är större än anspråken (settleClaims; Gustafs beslut 2026-12-18; version 51: nedräkning)
//  51: sjöenheter (galären) kostar åter 1 mat per runda som andra enheter (unitUpkeep; Gustafs beslut 2026-12-18;
//      version 44–50: ingen mat)
//  44: sjöenheter (galären) kostar inte sin boning någon mat (unitUpkeep; Gustafs beslut 2026-12-17; version 43: 1 mat som andra)
//  43: en enhet ombord på en galär kan bara gå i land, inte vidare ut på vattnet (Gustafs beslut 2026-12-17; version 42:
//      den kunde gå över till en vattenruta i kanot)
//  42: att gå ombord på en galär och att landsättas från den förbrukar också galärens förflyttning (Gustafs beslut 2026-12-17;
//      Claudes val: i en egen hamn inget straff, som för enheten). Version 41: bara enhetens
//  41: samma regler för arbetare och bosättare som för stridande enheter när de går ut på vattnet (all förflyttning förbrukad)
//      och i land (bara som turens första steg med alla poäng, och sedan all förflyttning förbrukad); via egen hamn utan straff
//      (Gustafs beslut 2026-12-17; version 40: bara stridande enheter)
//  40: en stridande enhet som går i land från vattnet (kanot, eka eller galär) får all förflyttning förbrukad, även extrasteget,
//      och kan inte göra något mer den rundan (Gustafs beslut 2026-12-17; via egen hamn som förut utan straff). Den går
//      fortfarande bara i land som turens första steg med alla poäng. Version 39: poängen som blev kvar fick användas
//  39: en figur som förskansar sig på en av ägarens boningar är förskansad direkt (sköld och +25 % med en gång); annars som
//      förut, klar när ägarens nästa tur börjar (fortifiesAtOnce; Gustafs beslut 2026-12-16; version 38: alltid nästa tur)
//  37: en enhet till häst får +25 % när striden står på fält, tundra eller öken (försvararens ruta; floden spelar ingen roll)
//      (horseOpen i combat.js; Gustafs beslut 2026-12-16)
//  36: tidiga antiken börjar med Bronssmide: den är erans enda teknologi utan andra krav, och de andra i eran kräver den
//      (ERA_GATE i techs.js; Gustafs beslut 2026-12-15). Teknologiträdet visar inte senare eror än ens egen (gränssnitt).
//  35: en ny boning kostar inte längre bosättarens hemboning mat (tar bort den delen av 28; bosättare kan fortfarande inte
//      överlåtas; Gustafs beslut 2026-12-15)
//  34: slumpen i striderna tillbaka men nedtonad: oftast den väntade skadan, ±1 med 20 % chans åt vardera hållet
//      (damageRolls i combat.js; Gustafs beslut 2026-12-15; version 32–33: ingen slump, 1–31: ±1 lika sannolikt)
//  33: en boning med minst ett utvunnet trä får +1 produktion per runda, och med minst en utvunnen flinta +1, oavsett hur
//      många och om de är i anspråk (cityProduction i resources.js; Gustafs beslut 2026-12-15)
//  32: ingen slump i striderna: skadan är alltid den väntade (damageSpread i combat.js; Gustafs beslut 2026-12-15;
//      version 31: ±DAMAGE_SPREAD)
//  31: en boning på en kulle ger försvararen kullens försvarsbonus (+25 %); förut räknades boningen som ett fält
//      (cityHillDefense i combat.js; Gustafs beslut 2026-12-15)
//  30: teknologier i en senare era än spelarens egen går inte att forska på; man går över till nästa era när man har 80 % av
//      sin eras teknologier (eraAllowed i techs.js; Gustafs beslut 2026-12-15; version 29: alla eror när som helst)
//  29: en stridande enhet som går ut på vattnet (i kanot) får all förflyttning förbrukad, och den går bara i land som turens
//      första steg med alla poäng kvar (Gustafs önskemål 2026-12-15; version 28: som andra steg)
//  28: en boning som anläggs av en bosättare med hemboning kostar den hemboningen FOUNDED_FOOD (2) mat per runda så länge båda
//      har samma ägare (city.founder), och en bosättare kan inte överlåtas till en annan boning (Gustafs beslut 2026-12-15)
//  93: enheter kostar ingen mat (unitUpkeep); i stället håller en boning högst 3 enheter vid storlek 1, 4 vid 3, 5 vid 5 och så
//      vidare (maxUnits). Full boning kan inte börja bygga eller ta emot en enhet, och ett pågående bygge väntar; enheter över
//      taket får vara kvar. Vid svält krymper boningen; har den då fler enheter än taket försvinner en slumpad (Gustafs beslut 2026-12-23; version 92: 1 mat var)
//  94: handel – en boning kan skicka resurser till en annan egen boning som den har förbindelse med (city.trades, startTrade;
//      Gustafs beslut 2026-12-23; version 93: ingen handel)
//  95: senare teknologier i stenåldern och alla i tidiga antiken kostar mer (cost95 i techs.js; Gustafs beslut 2026-12-23)
//  96: trä, flinta och andra resurser med produktionsbonus (cityProduction) ger den bara om boningen har minst en ledig; är alla i
//      anspråk (byggnader, broar, fästningar, utrustning, pågående bygge eller skickade till en annan boning) upphör bonusen
//      (bonusResources; Gustafs beslut 2026-12-23; version 95: även i anspråk)
//  97: en ny handelsväg tar en runda att sätta igång (pending i city.trades): resursen är i anspråk hos avsändaren direkt men kommer
//      fram först när ägarens nästa tur har börjat (Gustafs beslut 2026-12-23; version 96: direkt)
//  98: allianser kräver att båda spelarna har Pakter; med Pakter kan två vänliga eller allierade också komma överens om att
//      förklara en tredje spelare krig tillsammans (requestWar; Gustafs beslut 2026-12-24; version 97: allians utan teknologi)
//  99: Mönstring ger byggnaden Barack: boningen håller en enhet till (BUILDINGS.barracks, maxUnits; Gustafs beslut 2026-12-25;
//      version 98: Mönstring utan effekt)
//  100: Belägring ger enheten Murbräcka: anfaller bara murar, med dubbel skada (UNIT_TYPES.ram, siege; Gustafs beslut 2026-12-25;
//      version 99: Belägring utan effekt)
//  101: fästningar har hälsa och styrka som murarna (träfästningen som pallisaden, stenfästningen som ringmuren), stänger ute alla andra
//      så länge de står och kan lagas av en arbetare, som inte förbrukas (fortWall, startRepair, forts[ruta].hp/.hit; Gustafs beslut
//      2026-12-25; version 100: bara +50 % försvar)
//  102: ny teknologi Skrift i tidiga antiken, som ger byggnaden Bibliotek: +2 forskning per runda (BUILDINGS.library; Gustafs beslut 2026-12-25).
//      Skrift räknas i erans 80 % (version 101: ingen Skrift)
//  103: Beridet bågskytte kräver också Mönstring, och Pakter kräver Skrift (requires103 i techs.js; Gustafs beslut 2026-12-25; version 102:
//      Hästridning och Pilbåge, och för Pakter bara Bronssmide)
//  104: byter eller avbryter man ett bygge eller en forskning försvinner bara hälften: resten ligger kvar på det man lämnade och räknas med
//      när man väljer det igen (city.saved { bygge: produktion }, research[plats].saved { teknologi: poäng }; Gustafs beslut 2026-12-25;
//      version 103: allt går förlorat)
//  105: krigaren får +25 % när den anfaller en spjutman (ANTI_SPEAR i combat.js; Gustafs beslut 2026-12-25; version 104: ingen bonus)
//  106: krigaren får sina +25 % mot spjutmän i alla strider, även när den försvarar sig (Gustafs beslut 2026-12-25; version 105: bara i anfall)
//  107: balansering av landenheterna (Gustafs beslut 2026-12-25, efter simulering): spjutmannen har styrka 5 och kostar 24 (106: 4 och 32),
//      krigaren får +25 % mot spjutmän bara till fots, bågskytten får inget +1 på skotten i tidiga antiken, och skadans decimaler avgörs av
//      slumpen (2,6 ger 3 i 60 % av fallen, annars 2; damageOdds i combat.js; 106: vanlig avrundning)
//  108: öknen tar 1 i hälsa av en enhet som står där när ägaren avslutar sin tur, och ingen läker där; vid 0 dör den. Förskansad inom
//      egen gräns (eller väns, som vid läkning) får den i stället tillbaka 1 (inDesert i endTurn; Gustafs beslut 2026-12-25; version 107: som annan mark)
//  109: samma sak för skepp (galären) på hav, inte i kustvatten eller sjö; sjunker skeppet går lasten under (hazardFor; Gustafs beslut
//      2026-12-25; version 108: bara öknen)
//  110: hopliten: en grekisk spjutman med färdiga kopparvapen heter hoplit och har +1 i styrka till, alltså 7 mot andras 6 (civunits.js;
//      Gustafs beslut 2026-12-25; version 109: en vanlig spjutman med koppar)
//  111: förstörs hamnen försvinner också det arbete på skepp som ligger kvar efter ett byte (city.saved, regelversion 104) när ägarens tur
//      börjar (withoutShipWork; Gustafs beslut 2026-12-25; version 110: bara det pågående bygget)
export const RULES_VERSION = 111;
export const rulesAtLeast = (state, v) => (state?.rulesVersion ?? 1) >= v;
export const SIGHT = 3;   // hur många rutor pjäser och boningar ser åt alla håll
export const UNIT_SIGHT = 2;   // pjäser från regelversion 49 (Gustafs beslut 2026-12-18); boningar ser fortfarande SIGHT
export const PLAYER_COLORS = ["#d8453d", "#3a7bd5", "#e9b824", "#8e5cc9", "#2fa36b", "#e27b2e"];

// Spelets hastighet, vald när spelet skapas. factor multipliceras med det som driver spelet
// framåt (än så länge produktionen; senare t.ex. forskning). available: går att välja nu.
export const GAME_SPEEDS = {
  slow: { name: "Långsam", factor: 0.6, available: false },
  medium: { name: "Medel", factor: 1, available: true },
  fast: { name: "Snabb", factor: 1.4, available: false },
};
export const DEFAULT_SPEED = "medium";
export const speedFactor = settings => GAME_SPEEDS[settings?.speed ?? DEFAULT_SPEED]?.factor ?? 1;
// Avrundar till en decimal, så att faktorer som 0,6 inte ger långa decimaler i förrådet
const round1 = x => Math.round(x * 10) / 10;

// Enhetstyper. Civila enheter (bosättare) kan dela ruta med en militär enhet.
// cost: produktion det kostar att bygga enheten i en boning.
// maxHp: hälsa och strength: styrka i strid (bara enheter som kan strida; civila har ingen).
// icon: symbol (SVG-innehåll i en ruta 24×24, färg currentColor) på boningens produktionsknapp.
export const UNIT_TYPES = {
  settler: { name: "Bosättare", moves: 2, civilian: true, cost: 40,
    icon: `<path d="M3 14h13v-3H3z" fill="currentColor"/><path d="M4.5 11c0-4 2.5-6 5-6s5 2 5 6" fill="none" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="6" cy="17.5" r="2.3" fill="currentColor"/><circle cx="13.5" cy="17.5" r="2.3" fill="currentColor"/>
      <path d="M16 12.5h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>` },   // vagn
  warrior: { name: "Krigare", moves: 2, civilian: false, cost: 20, maxHp: 10, strength: 3,
    // som det krigaren håller i (Gustafs önskemål 2026-12-19): en knölig träklubba som blir tjockare uppåt, från tidiga antiken svärdet
    icon: `<g transform="translate(12 12) rotate(38)"><path d="M-1.4 11.2L-3.6-7.4C-4-13.2 4-13.2 3.6-7.4L1.4 11.2C1.2 12.6-1.2 12.6-1.4 11.2z" fill="currentColor"/>
      <g fill="#8a5a34"><circle cx="-2.9" cy="-7.2" r="1.5"/><circle cx="2.8" cy="-4.6" r="1.5"/><circle cx="-2.1" cy="-1.8" r="1.3"/><circle cx=".6" cy="-9.2" r="1.2"/></g></g>`,
    iconAncient: `<g transform="translate(12 12) rotate(38)" fill="currentColor"><path d="M0-12.5L2-9.3V4.2H-2V-9.3z"/>
      <rect x="-5.2" y="4.2" width="10.4" height="2.1" rx=".8"/><rect x="-1.1" y="6.3" width="2.2" height="4"/><circle cy="11" r="1.7"/></g>
      <path transform="translate(12 12) rotate(38)" d="M0-9.5V3.4" stroke="rgba(17,27,38,.45)" stroke-width=".8"/>` },
  // Bågskytt (Gustafs beslut): distansanfall – skjuter på fienden utan att själv ta skada (combat.js).
  // rangedStrength = styrkan när den skjuter, strength = när den själv blir anfallen; range = hur
  // långt den skjuter (2, men bara 1 om något som skymmer sikten står emellan). requires: teknologin
  // som behövs för att bygga den.
  // needs: resurs som enheten kräver 1 av (tas i anspråk när den är klar, se cityResourceBalance);
  // ingen enhet kräver någon just nu – resurser ger i stället utrustning (EQUIPMENT, Gustafs beslut 2026-12-04)
  archer: { name: "Bågskytt", moves: 2, civilian: false, cost: 28, maxHp: 10, strength: 1, rangedStrength: 3, rangedStrength71: 2, range: 2, requires: "hunting", requires25: "archery",   // regelversion 25: Pilbåge (Gustafs beslut 2026-12-14)
    icon: `<path d="M7 2.5c7.5 4 7.5 15 0 19" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M7 2.5v19" stroke="currentColor" stroke-width="1" opacity=".7"/>
      <path d="M3 12h17.5M20.5 12l-3.2-2.6M20.5 12l-3.2 2.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` },   // pilbåge
  // Spjutman (Gustafs beslut 2026-12-16): kräver Bronssmide (finns bara från regelversion 36). Styrka 4 (som krigaren i
  // tidiga antiken), +50 % mot enheter till häst (ANTI_HORSE i combat.js), kan inte sitta på häst (EQUIPMENT.horse.units).
  // Kostnad 32: Claudes förslag. Regelversion 107: styrka 5 och kostnad 24 (strength107, cost107; Gustafs beslut 2026-12-25).
  spearman: { name: "Spjutman", moves: 2, civilian: false, cost: 32, cost107: 24, maxHp: 10, strength: 4, strength107: 5, requires: "bronzeworking",
    icon: `<path d="M4 20L18 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M21.5 2.5l-6.2 2.2 4 4z" fill="currentColor"/>` },   // spjut
  // Galär (Gustafs beslut 2026-12-16): kräver Segling och en hamn i boningen, byggs i hamnen. Går bara på vatten (även
  // hav), strider, och bär en enhet (cargo 1: enheten står på däck, unit.aboard = galärens id).
  // needs: 1 trä i anspråk (Gustafs beslut 2026-12-16); saknas träet räknar anspråket ned och galären försvinner efter 3 rundor
  galley: { name: "Galär", moves: 3, civilian: false, cost: 40, maxHp: 10, maxHp85: 15, strength: 4, requires: "sailing", naval: true, cargo: 1, needs: "wood",
    icon: `<path d="M2.5 14.5h19l-2.5 4h-14z" fill="currentColor"/><path d="M12 3v11" stroke="currentColor" stroke-width="1.6"/>
      <path d="M7 5h10l-1.5 7.5h-7z" fill="currentColor" opacity=".8"/>` },   // skepp med segel
  // Murbräcka (Gustafs beslut 2026-12-25, regelversion 100): anfaller bara murar, från rutan bredvid, och gör dubbel skada på dem
  // (siege: styrkan och faktorn mot muren, wallFight i combat.js). En försvarare innanför slår tillbaka som mot andra, men skadas inte.
  // Kräver Belägring men ingen resurs (Gustafs beslut 2026-12-25). Civil som arbetare och bosättare (Gustafs beslut 2026-12-25): delar ruta med en stridande enhet,
  // och förstörs om den anfalls utan försvarare. Claudes val: styrka 2 (bara för svaret den får), hälsa 15, kostnad 40; inte i kanot.
  ram: { name: "Murbräcka", moves: 2, civilian: true, cost: 40, maxHp: 15, strength: 2, siege: { strength: 4, factor: 2 }, requires: "siege", rules: 100,
    icon: `<path d="M12 2.500L21.500 9H2.500z" fill="currentColor"/><path d="M5.500 9v9M18.500 9v9" stroke="currentColor" stroke-width="1.700"/><path d="M9 9v4M15 9v4" stroke="currentColor" stroke-width="1"/><path d="M4.500 13.700H21" stroke="currentColor" stroke-width="2.800"/><path d="M5 11.700v4L.8 14.900v-2.400z" fill="currentColor"/><path d="M3.500 18h17" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><circle cx="7" cy="20.2" r="2.4" fill="currentColor"/><circle cx="7" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/><circle cx="17" cy="20.2" r="2.4" fill="currentColor"/><circle cx="17" cy="20.2" r="0.77" fill="rgba(17,27,38,.85)"/>` },
  worker: { name: "Arbetare", moves: 2, civilian: true, cost: 30,
    icon: `<path d="M12 9v12.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M3 8.5c3-3.2 6-4.4 9-4.4s6 1.2 9 4.4c-3-1.4-6-2-9-2s-6 .6-9 2z" fill="currentColor"/>` },   // hacka
};
// Enhetens namn i bestämd form, för texter till spelaren: "krigaren" (Gustafs önskemål 2026-12-19: skriv vilken enhet det är, aldrig
// "figuren"). u: en enhet eller dess typ; theUnitCap: med stor bokstav först i en mening
const UNIT_THE = { spearman: "spjutmannen" };
// Civilisationernas egna enheter (civunits.js, t.ex. hopliten). ownUnitFor: sorten enheten kan bli i sin civilisation, även innan den har
// utrustningen; ownKind: sorten den är nu, eller null. Enheter i loggens händelser bär sorten själva (kind), eftersom utrustningen inte följer med.
export const ownUnitFor = (u, world) => { const civ = world?.civs?.[u?.owner]; return (civ && Object.keys(CIV_UNITS).find(k => { const o = CIV_UNITS[k]; return o.civ === civ && o.base === u.type && rulesAtLeast(world, o.rules); })) || null; };
export const ownKind = (u, world = null) => { if (u?.kind) return u.kind; const k = ownUnitFor(u, world), g = CIV_UNITS[k]?.gear; return k && (!g || u.gear?.[g]?.ready) ? k : null; };
const ownBonus = (u, world, key) => CIV_UNITS[ownKind(u, world)]?.[key] ?? 0;
const kindMark = (u, world) => { const kind = ownKind(u, world); return kind ? { kind } : {}; };
// Enheten i en händelse: id, typ och ägare (och sorten, för en egen enhet)
export const eventUnit = (u, world) => ({ id: u.id, type: u.type, owner: u.owner, ...kindMark(u, world) });
// Enhetens sort i texter: den egna enhetens nyckel eller typen. u: en enhet, en typ eller en sort
export const unitKind = (u, world = null) => ownKind(u, world) ?? u?.type ?? u;
export const unitName = (u, world = null) => { const k = unitKind(u, world); return (CIV_UNITS[k] ?? UNIT_TYPES[k])?.name; };
// world (spelet eller vyn, valfritt): behövs för de egna enheternas namn
export const theUnit = (u, world = null) => { const t = unitKind(u, world), n = unitName(u, world); return CIV_UNITS[t]?.the ?? UNIT_THE[t] ?? (n ? n.toLowerCase() + (/[aeiouyåäö]$/i.test(n) ? "n" : "en") : "enheten"); };
export const theUnitCap = (u, world = null) => { const s = theUnit(u, world); return s[0].toUpperCase() + s.slice(1); };
// Stridande enhet i reglernas mening: kan hota rutor, inta boningar och förstöra. Inte murbräckan, som bara slår på murar
export const fights = u => { const t = UNIT_TYPES[u?.type ?? u]; return !!t?.strength && !t.civilian && !t.siege; };
// Det boningar kan bygga, i den ordning valen visas
export const BUILDABLE = ["warrior", "archer", "spearman", "ram", "galley", "worker", "settler"];
// Byggnader (Gustafs beslut 2026-12-05): byggs i boningen som en enhet (city.build) och står sedan i
// city.buildings (en av varje). needs: resurs som tas i anspråk när byggnaden är klar (som för enheter).
// Pallisad (trämur): vad den gör bestämmer Gustaf senare; kostnaden är Claudes förslag.
// requires: teknologin som krävs, från regelversion requiresRules (Gustafs beslut 2026-12-14, regelversion 25).
export const BUILDINGS = {
  palisade: { name: "Träpallisad", cost: 30, hp: 10, strength: 3, strengthAncient: 4,   // murens hälsa och styrka från regelversion 60
    needs: "wood", requires: "woodworking", requiresRules: 25,
    icon: `<path d="M4 21V8l2-3 2 3v13zM10 21V7l2-3 2 3v14zM16 21V8l2-3 2 3v13z" fill="currentColor"/>
      <path d="M2.5 11.5h19M2.5 17h19" stroke="currentColor" stroke-width="1.6" opacity=".55"/>` },   // spetsade stockar
  // Större förråd (Gustafs önskemål 2026-12-10): matförrådet rymmer STORE_BIG i stället för STORE_MAX. Finns från start
  // men bara i spel med matförråd (rules: regelversion 5). Kostnaden är Claudes förslag, som pallisaden.
  granary: { name: "Större förråd", cost: 30, needs: "wood", rules: 5, food: 2,   // food: mat per runda från regelversion 79
    requires: "agriculture", requiresRules: 25,
    icon: `<path d="M3 10l9-6 9 6v11H3z" fill="currentColor"/><path d="M7 21v-6h10v6" fill="none" stroke="rgba(17,27,38,.75)" stroke-width="1.6"/>
      <path d="M7 18h10" stroke="rgba(17,27,38,.75)" stroke-width="1.4"/>` },   // bod med dörr
  // Redskapsbod (Gustafs önskemål 2026-12-13): +2 produktion per runda (production; inte gånger hastigheten), kräver ingen
  // resurs. Kostnaden är Claudes förslag, som de andra byggnaderna.
  toolshed: { name: "Redskapsbod", cost: 30, production: 2, requires: "earlytools", requiresRules: 25,
    // hus med samma hammare som produktionen, men svart, i boningens fönster (Gustafs önskemål 2026-12-19)
    icon: `<path d="M1.5 10.5L12 1.5l10.5 9V22.5h-21z" fill="currentColor"/>
      <g transform="translate(1.9 4.4) scale(.8)" color="#111b26"><path d="M5 20.5l8.5-8.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10.2 6.6l4.6-3.3 6.4 6.4-3.3 4.6-2.2-2.2-1.3 1.3-2.9-2.9 1.3-1.3z" fill="currentColor"/></g>` },
  // Stenmur (Gustafs beslut 2026-12-18, regelversion 50): +50 % i försvar som pallisaden, kräver Stenhuggning och tar 1 sten
  // i anspråk. Murarna ersätter varandra (WALLS): byggs stenmuren där det står en pallisad rivs pallisaden när stenmuren
  // är klar, och tvärtom. Kostnaden är Claudes förslag.
  stonewall: { name: "Ringmur", cost: 40, hp: 20, strength: 4,   // hette Stenmur till 2026-12-19 (Gustafs beslut)
    needs: "stone", rules: 50, requires: "masonry", requiresRules: 25,
    icon: `<path d="M3 21V9h3V6h3v3h2V6h2v3h2V6h3v3h3v12z" fill="currentColor"/>
      <path d="M3 13.5h18M3 17.5h18M8 13.5v4M16 13.5v4M12 17.5v3.5M12 9.5v4" stroke="rgba(17,27,38,.7)" stroke-width="1.2"/>` },   // murkrön
  // Barack (Gustafs beslut 2026-12-25, regelversion 99): boningen håller units enheter till (maxUnits). Kräver Mönstring men ingen resurs.
  // Kostnaden 40 är Claudes förslag, som ringmuren.
  barracks: { name: "Barack", cost: 40, units: 1, rules: 99, requires: "muster",
    icon: `<path d="M1.500 10.500L12 1.500l10.500 9V22.500h-21z" fill="currentColor"/>
      <g stroke="#111b26" stroke-linecap="round" fill="none"><path d="M7.200 10.200l8.600 8.600M16.800 10.200l-8.600 8.600" stroke-width="2"/><path d="M6.900 15.700l3.200 3.200M17.100 15.700l-3.200 3.200" stroke-width="1.500"/></g>` },   // hus med korsade svärd (Gustafs val 2026-12-25)
  // Bibliotek (Gustafs beslut 2026-12-25, regelversion 102): research forskning per runda till ägaren (inte gånger hastigheten, som redskapsbodens
  // produktion). Kräver Skrift men ingen resurs. Kostnad 40, som baracken.
  library: { name: "Bibliotek", cost: 40, research: 2, rules: 102, requires: "writing",
    icon: `<path d="M1.500 10.500L12 1.500l10.500 9V22.500h-21z" fill="currentColor"/>
      <path d="M12 11.800C10.300 10.400 7.800 10.200 5.600 10.700v8c2.200-.5 4.700-.3 6.400 1.100 1.700-1.400 4.200-1.600 6.400-1.100v-8c-2.200-.5-4.700-.3-6.400 1.100z" fill="#111b26"/><path d="M12 12v7.500" stroke="currentColor" stroke-width="1"/>` },   // hus med bok (Gustafs val 2026-12-25)
};
export const BUILDING_LIST = ["palisade", "stonewall", "granary", "toolshed", "barracks", "library"];
// Murar runt en boning: bara en åt gången; en ny ersätter den som står (Gustafs beslut 2026-12-18)
export const WALLS = ["palisade", "stonewall"];
// Muren som byggnaden `build` skulle ersätta i boningen, eller null
export const replacedWall = (city, build) => (WALLS.includes(build) ? (city.buildings ?? []).find(b => WALLS.includes(b) && b !== build) ?? null : null);
// Murens hälsa (regelversion 60, Gustafs beslut 2026-12-19). city.wallHp sparas bara när muren är skadad; 0 = nedslagen: den står
// kvar som en ruin, ger inget försvar och hindrar ingen, men kan repareras (Claudes val). city.wallHit: anfallen sedan ägarens
// senaste tur tog slut – då går den inte att reparera.
export const WALL_RULES = 60;
export const wallOf = city => (city?.buildings ?? []).find(b => WALLS.includes(b)) ?? null;
export const wallMax = city => BUILDINGS[wallOf(city)]?.hp ?? 0;
export const wallHp = city => Math.min(wallMax(city), city?.wallHp ?? wallMax(city));
// Har boningen en mur som står (och därmed hindrar andra)? world: spelet eller vyn (rulesVersion)
export const wallStands = (world, city) => rulesAtLeast(world, WALL_RULES) && wallHp(city) > 0;
// Murens styrka när den anfalls (Gustafs beslut 2026-12-19): pallisaden 3, och 4 när ägaren är i tidiga antiken eller senare;
// ringmuren 4. world: spelet eller vyn (eras)
export function wallStrength(world, city) {
  const info = BUILDINGS[wallOf(city)];
  if (!info) return 0;
  const era = world.eras ? world.eras[city.owner] : playerEra(playerTechs(world, city.owner), world.rulesVersion ?? 1);
  return (era && era !== "stone" ? info.strengthAncient : null) ?? info.strength;
}
// Reparation: som att bygga muren på nytt, samma kostnad oavsett skadan, men utan ny resurs (Gustafs beslut 2026-12-19)
export const REPAIRS = Object.fromEntries(WALLS.map(b => [`repair_${b}`, { name: `Reparera ${BUILDINGS[b].name.toLowerCase()}`,
  doing: `Reparerar ${BUILDINGS[b].name.toLowerCase()}`, cost: BUILDINGS[b].cost, repairs: b, rules: WALL_RULES, icon: BUILDINGS[b].icon }]));
// Reparationen som boningens mur behöver, eller null
export const repairOf = city => (wallOf(city) && wallHp(city) < wallMax(city) ? `repair_${wallOf(city)}` : null);
// Regelversion 62 (Gustafs beslut 2026-12-19): muren lagas drag för drag. Produktionen blir hel hälsa, och det som inte räcker till en
// hälsa till ligger kvar i city.production. repairLeft: produktionen som återstår tills muren är hel.
export const REPAIR_STEP_RULES = 62;
const wallPointCost = city => BUILDINGS[wallOf(city)].cost / wallMax(city);   // produktion per hälsa
export const repairLeft = city => (wallOf(city) ? Math.max(0, round1((wallMax(city) - wallHp(city)) * wallPointCost(city) - (city.production ?? 0))) : 0);
function repairWall(city) {
  const each = wallPointCost(city), stock = city.production ?? 0;
  const gain = Math.min(wallMax(city) - wallHp(city), Math.floor(stock / each + 1e-9)), hp = wallHp(city) + gain;
  if (hp < wallMax(city)) return { ...city, wallHp: hp, production: round1(stock - gain * each) };
  const { wallHp: _hp, ...whole } = city;
  return { ...whole, production: 0, build: null };
}
export const REPAIR_WAIT = "Muren har nyss anfallits: den kan repareras tidigast nästa tur, om den inte anfalls igen";
export const WALL_WAIT = "Boningen har nyss anfallits: muren kan repareras eller bytas mot en ny tidigast nästa tur, om boningen inte anfalls igen";
// Får boningen inte arbeta på sin mur just nu (nyss anfallen)? build: reparationen, eller (regelversion 69) muren som ersätter den
export const wallWaits = (city, build, rules = 1) => !!city.wallHit && (!!REPAIRS[build] || (rules >= 69 && !!replacedWall(city, build))
  || (rules >= 75 && WALLS.includes(build)));
export const wallWaitText = (rules = 1) => (rules >= 69 ? WALL_WAIT : REPAIR_WAIT);
// Enhetstypen eller byggnaden som ett bygge gäller
// Projekt (Gustafs önskemål 2026-12-13): väljs som ett bygge men blir aldrig klart – pågår tills spelaren byter. Under tiden
// sparas ingen produktion (Claudes val). food: mat per runda till boningen; research: forskning per runda (inte gånger
// hastigheten, Claudes val). icon: symbolen i boningens knapp.
export const PROJECTS = {
  gatherFood: { name: "Samla mat", project: true, food: 2, about: "+2 mat per runda",
    // samma ax, i samma gula färg, som symbolen för mat i boningens fönster (ICONS.food i citywindow.js; Gustafs önskemål 2026-12-19)
    icon: `<g color="#f3c24f"><path d="M12 22V8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g fill="currentColor"><ellipse cx="12" cy="4.6" rx="2.1" ry="3.1"/>
      <ellipse cx="8.7" cy="9.4" rx="1.9" ry="3" transform="rotate(-38 8.7 9.4)"/><ellipse cx="15.3" cy="9.4" rx="1.9" ry="3" transform="rotate(38 15.3 9.4)"/>
      <ellipse cx="8.7" cy="14.6" rx="1.9" ry="3" transform="rotate(-38 8.7 14.6)"/><ellipse cx="15.3" cy="14.6" rx="1.9" ry="3" transform="rotate(38 15.3 14.6)"/></g></g>` },
  elderThinks: { name: "Byäldste tänker", project: true, research: 2, about: "+2 forskning per runda",
    icon: '<path d="M9 3h6v2l-1 1v4l5 8a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l5-8V6L9 5z" fill="currentColor"/>' },
};
export const PROJECT_LIST = ["gatherFood", "elderThinks"];
export const isProject = type => !!PROJECTS[type];
// Symbolen för det en boning bygger. era: ägarens era; från tidiga antiken har vissa enheter en annan (iconAncient)
export const buildIcon = (type, era = null) => {
  const info = buildInfo(type);
  return (era && era !== "stone" ? info?.iconAncient : null) ?? info?.icon ?? "";
};
export const buildInfo = type => UNIT_TYPES[type] ?? BUILDINGS[type] ?? PROJECTS[type] ?? REPAIRS[type];
// Vad bygget kostar i spelets regelversion
export const BALANCE_RULES = 107;
export const buildCost = (type, rules = 1) => { const info = buildInfo(type); return (rules >= BALANCE_RULES ? info?.cost107 : null) ?? info?.cost; };
// Figurer med distansanfall (bågskytt)
export const isRanged = u => !!UNIT_TYPES[u.type]?.rangedStrength;
// Varför spelaren inte kan bygga typen (saknar teknologin), eller null. world: spelet eller vyn (rulesVersion), för
// krav som bara gäller från en viss regelversion (requiresRules; byggnader från regelversion 25)
// requires25: kravet i spel med regelversion 25 eller senare (Bågskytt: Pilbåge)
export const buildRequires = (type, world) => {
  const info = buildInfo(type);
  if (info?.requires25 && rulesAtLeast(world, 25)) return info.requires25;
  return info?.requires && !(info.requiresRules && !rulesAtLeast(world, info.requiresRules)) ? info.requires : null;
};
// Har ett pågående bygge förlorat sin förutsättning? Ger skälet, eller null (regelversion 72). Saknad resurs räknas inte: då väntar
// bygget som förut, eftersom resursen kan bli ledig igen.
export function buildGone(world, city) {
  if (!city.build || !rulesAtLeast(world, 72)) return null;
  if (UNIT_TYPES[city.build]?.naval && cityHarbor(world, city.id) == null) return "hamnen finns inte längre";
  if (BUILDINGS[city.build] && (city.buildings ?? []).includes(city.build)) return "boningen har den redan";
  return null;
}
// Regelversion 111: utan hamn finns inget sparat arbete på skepp kvar i boningen
export function withoutShipWork(world, city) {
  if (!city.saved || !rulesAtLeast(world, 111) || cityHarbor(world, city.id) != null) return city;
  return withSaved(city, Object.fromEntries(Object.entries(city.saved).filter(([build]) => !UNIT_TYPES[build]?.naval)));
}
export const buildProblem = (type, techs = [], world = null) => {
  const req = buildRequires(type, world);
  return req && !techs.includes(req) ? `Kräver ${TECHS[req]?.name ?? req}` : null;
};
// Finns typen i spelets regelversion? (byggnader med rules finns bara från den versionen)
export const buildExists = (type, world) => !(buildInfo(type)?.rules && !rulesAtLeast(world, buildInfo(type).rules));
// Vad det kostar att gå in på en ruta (från terrain.js). Typer som saknas går inte att gå på.
export const MOVE_COST = Object.fromEntries(Object.keys(TERRAIN).filter(isPassable).map(t => [t, moveCost(t)]));

// Rutans tillägg (floder) och vad det kostar att gå in på rutan, med tillägg. null = går inte.
export const hasRiver = (map, i) => !!map.rivers?.[i]?.length;
// Följer steget från rutan i riktning d flodens sträckning? (floden länkar åt båda hållen; en
// riktning ut i havet leder till en ruta man inte kan gå på)
export const alongRiver = (map, i, d) => !!map.rivers?.[i]?.includes(d);
// Ett steg längs floden kostar som ett vanligt fält (Gustafs beslut 2026-12-03)
export const RIVER_MOVE = TERRAIN.field.move;
export function tileMoveCost(map, i) {
  const base = moveCost(map.terrain[i]);
  if (base == null) return null;
  return base + (hasRiver(map, i) ? FEATURES.river.move ?? 0 : 0);
}

// Vad det kostar för enheten att gå in på rutan, eller null. Som tileMoveCost, men en arbetare vars ägare har
// teknologin går också på kustvatten, i en liten båt (boatMove/boatTech i terrain.js, Gustafs önskemål 2026-12-09).
// world = tillståndet (techs per spelare) eller spelarens vy (techs = spelarens egna).
function ownerTechs(world, owner) {
  const t = world.techs;
  if (!t?.length) return START_TECHS;
  return typeof t[0] === "string" ? t : (t[owner] ?? START_TECHS);
}
export function unitMoveCost(world, unit, i) {
  // ett skepp (galären) går bara på vatten, även hav (Gustafs beslut 2026-12-16)
  if (UNIT_TYPES[unit.type]?.naval) return isSea(world.map.terrain[i]) ? 1 : null;
  const cost = tileMoveCost(world.map, i);
  if (cost != null) return cost;
  const info = terrainInfo(world.map.terrain[i]);
  if (info.boatMove != null && unit.type === "worker" && ownerTechs(world, unit.owner).includes(info.boatTech)
    && (!info.boatRules || rulesAtLeast(world, info.boatRules))) return info.boatMove;   // boatRules: från den regelversionen (sjön: 6)
  // Kanotbygge (Gustafs beslut 2026-12-14, regelversion 25): stridande enheter går på kustvatten och sjöar (inte hav) i en
  // urgröpt stock, med samma regler för förflyttningen som arbetarna. En enhet till häst får inte plats (Gustafs beslut 2026-12-14).
  // Bosättare med Kanotbygge går också på vattnet, på arbetarnas flotte (Gustafs beslut 2026-12-14)
  if (info.boatMove != null && info.canoe && UNIT_TYPES[unit.type] && !UNIT_TYPES[unit.type].siege && (!UNIT_TYPES[unit.type].civilian || unit.type === "settler")
    && !unit.gear?.horse && rulesAtLeast(world, 25)
    && ownerTechs(world, unit.owner).includes("canoebuilding")) return info.boatMove;
  return null;
}

// Färskvatten: rutan har en flod eller ligger intill vatten som ger färskvatten (t.ex. en sjö)
// eller intill en ruta med flod (Gustafs beslut 2026-12-03, som med sjöar). Bra för en boning.
export function hasFreshWater(map, i) {
  if (hasRiver(map, i)) return true;
  return gridOf(map).neighbors(i).some(({ j }) => j !== undefined && (!!terrainInfo(map.terrain[j]).freshWater || hasRiver(map, j)));
}

// Vad en ruta ger en boning som brukar den: terrängens värden plus tillägg (flod)
// rules: regelversionen; laterProduction i terrain.js gäller från en viss version (berget +1 från 92)
export function tileYields(map, i, rules = 1) {
  const t = terrainInfo(map.terrain[i]), later = t.laterProduction && rules >= t.laterProduction.rules ? t.laterProduction.add : 0;
  const river = hasRiver(map, i) ? FEATURES.river : null;
  return { food: (t.food ?? 0) + (river?.food ?? 0), production: (t.production ?? 0) + later + (river?.production ?? 0) };
}

// ---- Boningar ----
// En boning har ett område (territory: rutornas index) som den brukar, och samlar det
// rutorna ger (mat och produktion) varje gång ägaren avslutar sin tur. Området börjar som
// den egna rutan och rutorna inom CITY_WORK_RADIUS, och sparas så att det kan växa senare.
// size är boningens storlek (börjar på 1). En ny boning får inte ligga närmare än
// CITY_MIN_DIST rutor från en annan (som i Civ: minst två rutor emellan).
export const CITY_WORK_RADIUS = 1;
export const CITY_MIN_DIST = 3;
export const CITY_NAME_MAX = 20;

// Rutorna inom radien runt en ruta (index), med rutan själv först
function tilesAround(map, center, radius) {
  const grid = gridOf(map);
  const c = grid.index(center.q, center.r);
  const out = [c];
  for (let i = 0; i < grid.count; i++) if (i !== c && grid.dist(center, grid.coord(i)) <= radius) out.push(i);
  return out;
}

// Boningens område (index). Boningar från innan området sparades får det ursprungliga.
export const cityTerritory = (map, city) => city.territory ?? tilesAround(map, city, CITY_WORK_RADIUS);
export const citySize = city => city.size ?? 1;

// Rutorna en boning brukar: området, utom rutor vars terräng är okänd (null)
export function cityTiles(map, city) {
  return cityTerritory(map, city).filter(i => map.terrain[i] != null);
}

// ---- Gränsen växer (Gustafs beslut) ----
// När en boning för första gången växer till en storlek där growsBorderAt är sann (varannan:
// 2, 4, 6 …) får den utöka sin gräns med en ruta (city.expand: antal rutor att välja; city.peak:
// största storleken den haft, så att den inte får en ruta igen om den krymper och växer). Ägaren
// väljer en utforskad ruta intill gränsen som inte hör till någon boning, land eller vatten
// (serveråtgärd expand_border); rutans mat och produktion går sedan till boningen.
// regelversion 2: varannan storlek, 2, 4, 6 … (Gustafs önskemål 2026-12-10); version 1: varje ny storlek 2, 3, 4 …
export const growsBorderAt = (size, state) => size >= 2 && (!rulesAtLeast(state, 2) || size % 2 === 0);

// Rutor boningen kan utöka gränsen med (index). explored: rutor ägaren utforskat (Set), eller null
// i spelarens vy (där är okända rutor null i map.terrain).
// regelversion 9 (Gustafs önskemål 2026-12-11): gränsen utökas högst så här många rutor från boningens ruta
export const BORDER_REACH = 3;
export function borderCandidates(world, city, explored = null) {
  const grid = gridOf(world.map);
  const reach = rulesAtLeast(world, 9) ? BORDER_REACH : Infinity;
  const own = new Set(cityTerritory(world.map, city));
  const taken = new Set((world.cities ?? []).flatMap(c => cityTerritory(world.map, c)));
  const out = new Set();
  for (const i of own) for (const { j } of grid.neighbors(i)) {
    if (j === undefined || taken.has(j) || world.map.terrain[j] == null) continue;
    if (explored && !explored.has(j)) continue;
    if (grid.dist(city, grid.coord(j)) > reach) continue;   // för långt från boningen
    out.add(j);
  }
  return out;
}

export function expandBorder(state, seat, cityId, q, r) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  if (!(city.expand > 0)) throw new Error("Boningen kan inte utöka sin gräns nu");
  const i = gridOf(state.map).index(q, r);
  if (!borderCandidates(state, city, new Set(state.explored[seat])).has(i)) throw new Error(`Rutan ligger inte intill gränsen, hör redan till en boning eller är mer än ${BORDER_REACH} rutor bort`);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, territory: [...cityTerritory(state.map, c), i], expand: c.expand - 1 } : c));
  // en annan spelares förädling inom den nya gränsen: fientlig (Gustafs beslut 2026-12-06)
  let next = { ...state, cities };
  for (const other of claimedImprovementOwners(state, seat, [i])) next = worsenRelation(next, seat, other, "hostile");
  next = moveClaims(expelFromNewBorder(next, seat, [i]), seat, cityId);
  return { state: next, event: { type: "expand_border", seat, payload: { cityId, tile: i } } };
}

// Boningens egen ruta ger alltid minst så här mycket (som stadsrutan i Civ), så att en
// boning bland bara fält också kan bygga något
export const CITY_CENTER_MIN = { food: 0, production: 1 };
// Regelversion 57 (Gustafs beslut 2026-12-19): rutans mat och produktion försvinner när boningen anläggs (resursen försvann redan
// förut); kulle och flod ger bara försvar och utseende. Boningen har alltid minst CITY_MIN_PRODUCTION, annars kunde den aldrig bygga.
export const BARE_CENTER_RULES = 57, CITY_MIN_PRODUCTION = 1;
// Regelversion 58 (Gustafs beslut 2026-12-19): storleken ger produktion utöver rutorna: 1, 1, 2, 2, 3, 3 …
export const SIZE_PRODUCTION_RULES = 58;
export const sizeProduction = (city, rules = 1) => (rules >= SIZE_PRODUCTION_RULES ? Math.ceil(citySize(city) / 2) : 0);

// Vad boningen samlar per runda. speed: spelets hastighetsfaktor (speedFactor), som
// produktionen multipliceras med.
// resources: boningens resurser { resurs: antal } (cityResources); resurser med cityFood ger mat
// per styck (vilt och vete +1, Gustafs beslut 2026-12-04)
// blocked: rutor (Set med index) där en fiendes stridande figur står; de ger varken mat eller produktion (enemyOccupied)
// rules: spelets regelversion – från 33 ger trä och flinta +1 produktion var om boningen har minst en (resourceProduction), från 96 minst en ledig
// (bonusResources)
export const PRODUCTION_RESOURCE_RULES = 33;
export const resourceProduction = (resources, rules = 1) => (rules < PRODUCTION_RESOURCE_RULES ? [] : Object.entries(resources ?? {})
  .filter(([r, n]) => n > 0 && resourceInfo(r)?.cityProduction && rules >= (resourceInfo(r).productionRules ?? 0)).map(([r]) => ({ resource: r, production: resourceInfo(r).cityProduction })));
// Regelversion 79 (Gustafs beslut 2026-12-22): mat per runda som boningen får av byggnader (Större förråd, BUILDINGS.food) och av att
// dess egen ruta har färskvatten (hasFreshWater). Som resursernas mat: inte gånger spelets hastighet.
export const CITY_FOOD_RULES = 79, FRESH_WATER_FOOD = 2;
export const freshWaterFood = (map, i, rules = 1) => (rules >= CITY_FOOD_RULES && hasFreshWater(map, i) ? FRESH_WATER_FOOD : 0);
export const buildingFood = (city, rules = 1) => (rules >= CITY_FOOD_RULES ? (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.food ?? 0), 0) : 0);
export const cityFoodBonus = (map, city, rules = 1) => ({ water: freshWaterFood(map, gridOf(map).index(city.q, city.r), rules), buildings: buildingFood(city, rules) });
// Maten utöver rutornas, till raden "varav" i fliken Mat (Gustafs önskemål 2026-12-24): [{ kind: "water" | "building" | "resource" | "project", food,
// resource?, from? }]. resources: som till cityYields; trades: cityTrades för boningen (det den tar emot får avsändarens id i from)
export function foodSources(map, city, resources = null, trades = [], rules = 1) {
  const { water, buildings } = cityFoodBonus(map, city, rules), out = [];
  if (water) out.push({ kind: "water", food: water });
  if (buildings) out.push({ kind: "building", food: buildings });
  for (const [resource, n] of Object.entries(resources ?? {})) {
    const each = resourceInfo(resource)?.cityFood;
    if (!each || n <= 0) continue;
    const sent = {};
    for (const t of trades) if (t.to === city.id && t.resource === resource && t.taken && t.active) sent[t.from] = (sent[t.from] ?? 0) + 1;
    const got = Object.values(sent).reduce((a, b) => a + b, 0);
    if (n > got) out.push({ kind: "resource", resource, food: each * (n - got) });
    for (const [from, k] of Object.entries(sent)) out.push({ kind: "resource", resource, food: each * k, from: Number(from) });
  }
  const project = PROJECTS[city.build]?.food;
  if (project) out.push({ kind: "project", food: project });
  return out;
}
// Produktionen utöver rutornas, till "varav" i fliken Produktion: [{ kind: "size" | "building" | "resource", production, building?, resource?, from? }].
// En resurs ger bonusen en gång; from bara när boningen inte har någon egen av den
export function productionSources(city, resources = null, trades = [], rules = 1) {
  const out = [], size = sizeProduction(city, rules);
  if (size) out.push({ kind: "size", production: size });
  for (const b of city.buildings ?? []) if (BUILDINGS[b]?.production) out.push({ kind: "building", building: b, production: BUILDINGS[b].production });
  for (const { resource, production } of resourceProduction(resources, rules)) {
    const got = trades.filter(t => t.to === city.id && t.resource === resource && t.taken && t.active);
    out.push({ kind: "resource", resource, production, ...(got.length && got.length >= resources[resource] ? { from: got[0].from } : {}) });
  }
  return out;
}
// loose: antal boningar hos ägaren utan förbindelse med sätet (looseCities), byråkratin
export function cityYields(map, city, speed = 1, resources = null, blocked = null, rules = 1, loose = 0) {
  const center = gridOf(map).index(city.q, city.r);
  let food = 0, production = 0;
  for (const [r, n] of Object.entries(resources ?? {})) food += (resourceInfo(r)?.cityFood ?? 0) * n;
  food += PROJECTS[city.build]?.food ?? 0;   // projektet Samla mat
  const extra = cityFoodBonus(map, city, rules);   // färskvatten och Större förråd (regelversion 79)
  food += extra.water + extra.buildings;
  const bare = rules >= BARE_CENTER_RULES;
  for (const i of cityTiles(map, city)) {
    if (blocked?.has(i) || (bare && i === center)) continue;
    const y = tileYields(map, i, rules);
    food += i === center ? Math.max(y.food, CITY_CENTER_MIN.food) : y.food;
    production += i === center ? Math.max(y.production, CITY_CENTER_MIN.production) : y.production;
  }
  // byggnader som ger produktion (Redskapsbod +2), lagt till efter hastigheten
  const bonus = (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.production ?? 0), 0)
    + sizeProduction(city, rules)
    + resourceProduction(resources, rules).reduce((sum, p) => sum + p.production, 0);   // trä och flinta (v33), efter hastigheten
  const made = Math.max(bare ? CITY_MIN_PRODUCTION : 0, round1(production * speed + bonus)), bureaucracy = bureaucracyCost(made, loose, BUREAUCRACY_FLOOR, bureaucracyPer(rules));
  return { food, production: round1(made - bureaucracy), ...(bureaucracy ? { bureaucracy } : {}) };
}

// Rutor där en stridande figur står som tillhör en spelare som owner är i krig med (Gustafs önskemål 2026-12-06):
// boningens ruta där ger varken mat eller produktion. world: tillståndet, eller spelarens vy med relationTo(seat).
export function enemyOccupied(world, owner) {
  const grid = gridOf(world.map), out = new Set();
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, owner, other));
  for (const u of world.units ?? []) {
    if (u.owner === owner || !fights(u)) continue;
    if (relationTo(u.owner) === "war") out.add(grid.index(u.q, u.r));
  }
  return out;
}

// ---- Mat och tillväxt ----
// Invånarna äter FOOD_PER_SIZE mat per storlek och runda (som i Civ). Överskottet samlas i
// city.food tills det når growthNeeded(storlek); då växer boningen med 1 och det som blir över
// sparas. Vid underskott minskar det samlade, och när det tar slut krymper boningen med 1 per
// runda (aldrig under 1) tills maten räcker.
export const FOOD_PER_SIZE = 2;
export const growthNeeded = size => 15 + 6 * (size - 1);   // som i Civ 5: 15, 21, 27 …
// matförrådet (regelversion 5, Gustafs önskemål 2026-12-10): högst 10 mat, samma för alla boningar
export const STORE_MAX = 10, STORE_BIG = 20;
// hur mycket boningens förråd rymmer (Större förråd: STORE_BIG)
export const storeMax = city => (city.buildings?.includes("granary") ? STORE_BIG : STORE_MAX);
// En runda med matförråd (regelversion 5): överskott fyller förrådet först och resten går till tillväxten; underskott
// tas ur förrådet. Räcker förrådet inte blir boningen svältande (starving): första gången bara varning, är den redan
// svältande dör en enhet (dies: true) eller, utan enheter, krymper boningen 1 (aldrig under 1). Ger de nya fälten.
export function feedCity(city, surplus, hasUnits) {
  let store = Math.min(city.store ?? 0, storeMax(city)), food = city.food ?? 0, size = citySize(city);   // rivet förråd: överskjutande försvinner
  if (surplus >= 0) {
    const fill = Math.min(Math.max(0, storeMax(city) - store), surplus);
    store = round1(store + fill); food = round1(food + surplus - fill);
    if (food >= growthNeeded(size)) { food = round1(food - growthNeeded(size)); size++; }
    return { size, food, store, starving: false };
  }
  const take = Math.min(store, -surplus);
  store = round1(store - take);
  if (take >= -surplus) return { size, food, store, starving: false };
  if (!city.starving) return { size, food, store, starving: true };   // varningsturen
  if (hasUnits) return { size, food, store, starving: true, dies: true };
  return { size: Math.max(1, size - 1), food, store, starving: true, shrank: size > 1 };
}
// Varje enhet kostar sin hemboning (unit.home) UNIT_FOOD mat per runda (Gustafs beslut 2026-12-06). Enheter utan
// hemboning (startenheterna) kostar inget.
export const UNIT_FOOD = 1;
// rules: spelets regelversion; i 44–50 kostar sjöenheter ingen mat, annars 1 som andra (Gustafs beslut 2026-12-18)
export const unitUpkeep = (units, city, rules = 1) => (rules >= UNIT_CAP_RULES ? 0 : (units ?? [])
  .filter(u => u.home === city.id && u.owner === city.owner && !(rules >= 44 && rules < 51 && UNIT_TYPES[u.type]?.naval)).length * UNIT_FOOD);
// Regelversion 93 (Gustafs beslut 2026-12-23): högsta antal enheter efter boningens storlek: 3 vid storlek 1, sedan en till vid 3, 5, 7 …
export const UNIT_CAP_RULES = 93;
// och byggnaderna som ger plats för fler (Barack, regelversion 99)
export const buildingUnits = city => (city?.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.units ?? 0), 0);
export const maxUnits = city => 3 + Math.floor((citySize(city) - 1) / 2) + buildingUnits(city);
export const cityUnits = (units, city) => (units ?? []).filter(u => u.home === city.id && u.owner === city.owner);
// Varför boningen inte kan få en enhet till, eller null. world: spelet eller ägarens vy (units, rulesVersion)
export function unitRoomProblem(world, city) {
  if (!rulesAtLeast(world, UNIT_CAP_RULES)) return null;
  const n = cityUnits(world.units, city).length, max = maxUnits(city);
  return n >= max ? `${city.name} håller redan ${n} av högst ${max} enheter` : null;
}
// Står det pågående bygget av en enhet still för att boningen är full?
export const buildWaitsForRoom = (world, city) => !!UNIT_TYPES[city.build] && !!unitRoomProblem(world, city);
// Regelversion 28 (Gustafs beslut 2026-12-15): varje boning som anlagts av en bosättare från boningen (city.founder) kostar
// den FOUNDED_FOOD mat per runda, för alltid, så länge båda har samma ägare. city.founder sätts bara från version 28.
export const FOUNDED_FOOD = 2;
// Regelversion 35 (Gustafs beslut 2026-12-15): kostnaden tas bort igen (rules: spelets regelversion)
export const foundedUpkeep = (cities, city, rules = 1) => (rules >= 35 ? 0
  : (cities ?? []).filter(c => c.founder === city.id && c.owner === city.owner).length * FOUNDED_FOOD);
// upkeep: maten enheterna kostar (unitUpkeep); loose: byråkratin (looseCities), som räknas in i det som äts
export function cityFood(map, city, speed = 1, resources = null, blocked = null, upkeep = 0, loose = 0, rules = 1) {
  const produced = cityYields(map, city, speed, resources, blocked, rules).food;
  const base = citySize(city) * FOOD_PER_SIZE + upkeep, bureaucracy = bureaucracyCost(produced - base, loose, bureaucracyFoodFloor(rules));
  const eaten = base + bureaucracy;
  return { produced, eaten, upkeep, surplus: produced - eaten, ...(bureaucracy ? { bureaucracy } : {}) };
}

// ---- Byråkrati och sammanknutna boningar (Gustafs beslut 2026-12-19, regelversion 56) ----
// Varje boning som inte är sammanknuten med ägarens säte ger BUREAUCRACY i avdrag på matöverskott, produktion och
// forskning i var och en av ägarens boningar (även sätet). Golv: avdraget tar aldrig en boning under BUREAUCRACY_FLOOR; en
// boning som redan ligger där eller lägre (t.ex. matbrist av många enheter) får inget avdrag, så byråkratin ger aldrig svält.
export const BUREAUCRACY_RULES = 56, BUREAUCRACY = 1, BUREAUCRACY_FLOOR = 1;
// Regelversion 61 (Gustafs beslut 2026-12-19): matöverskottet får gå ned till 0, men inte under
export const BUREAUCRACY_FOOD_FLOOR = 0;
export const bureaucracyFoodFloor = (rules = 1) => (rules >= 61 ? BUREAUCRACY_FOOD_FLOOR : BUREAUCRACY_FLOOR);
// Regelversion 64 (Gustafs beslut 2026-12-20): avdraget på produktion och forskning är 2 per lös boning; maten som förut
export const bureaucracyPer = (rules = 1) => (rules >= 64 ? 2 : BUREAUCRACY);
// per: avdraget per lös boning (bureaucracyPer för produktion och forskning)
export const bureaucracyCost = (amount, loose = 0, floor = BUREAUCRACY_FLOOR, per = BUREAUCRACY) => (loose > 0 ? round1(Math.min(loose * per, Math.max(0, amount - floor))) : 0);
// Rutorna som hänger ihop med spelarens säte: från väg till väg (egna boningar räknas som väg, andras inte) och längs
// flodens sträckning. Mellan väg och flod byter man på en bro (en väg på en flodruta) eller i en egen boning vid floden.
// Förbindelsen kan gå via andra boningar. Claudes val: allas vägar och broar räknas, och enheter på vägen bryter den inte.
// Regelversion 63 (Gustafs beslut 2026-12-20): även över vattnet, mellan egna hamnar som en galär kan gå emellan. Till hamnen kommer man
// från en egen boning intill den, eller på väg till rutan som bryggan går ut från (harborShore). Claudes val: bara egna hamnar räknas, och
// främmande skepp bryter inte förbindelsen.
export const HARBOR_LINK_RULES = 63;
// start: boningen man räknar från (sätet om inget anges)
export function connectedTiles(state, seat, start = null) {
  const grid = gridOf(state.map), roads = roadsOf(state);
  const own = state.cities.filter(c => c.owner === seat), capital = start ?? own.find(c => isCapital(state.cities, c));
  if (!capital) return new Set();
  const tileOf = c => grid.index(c.q, c.r);
  const ownTiles = new Set(own.map(tileOf)), foreign = new Set(state.cities.filter(c => c.owner !== seat).map(tileOf));
  const roadLike = i => ownTiles.has(i) || (!!roads[i] && !foreign.has(i));
  const seen = new Set([tileOf(capital)]), queue = [...seen];
  const add = j => { if (!seen.has(j)) { seen.add(j); queue.push(j); } };
  // landrutorna man når varje egen hamn från, och alla hamnar vid samma vatten
  const ports = !rulesAtLeast(state, HARBOR_LINK_RULES) ? [] : Object.keys(harborsOf(state)).map(Number).filter(i => harborOwner(state, i) === seat)
    .map(i => ({ i, quays: [...grid.neighbors(i).map(({ j }) => j).filter(j => ownTiles.has(j)), harborShore(state, i)].filter(j => j != null && roadLike(j)) }));
  const waterFrom = from => {
    const water = new Set([from]), next = [from];
    while (next.length) for (const { j } of grid.neighbors(next.pop())) if (j !== undefined && !water.has(j) && isSea(state.map.terrain[j])) { water.add(j); next.push(j); }
    return water;
  };
  const sailed = new Set();   // hamnar vars vatten redan är räknat
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (const port of ports) {
      if (sailed.has(port.i) || !port.quays.includes(i)) continue;
      const water = waterFrom(port.i);
      for (const p of ports) if (water.has(p.i)) { sailed.add(p.i); p.quays.forEach(add); }
    }
    for (const { j, d } of grid.neighbors(i)) {
      if (j === undefined || seen.has(j)) continue;
      if (!(roadLike(i) && roadLike(j)) && !(alongRiver(state.map, i, d) && hasRiver(state.map, j))) continue;
      add(j);
    }
  }
  return seen;
}
// Vägen hem till sätet från varje sammanknuten boning, ruta för ruta: { boningens id: [boningens ruta … sätets ruta] }. Den kortaste, med samma
// regler som connectedTiles (väg, flod, och över vattnet mellan egna hamnar). Till linjerna på jordgloben (Gustafs val 2026-12-24). I vyn
// kan vägen gå genom outforskat: då hoppar listan över gluggen där den är som smalast (world.loose säger vilka som saknar förbindelse).
// goal: en annan egen boning att räkna vägarna till (handelns linjer)
export function homeRoutes(world, seat, goal = null) {
  const { map } = world, grid = gridOf(map), roads = roadsOf(world), own = world.cities.filter(c => c.owner === seat), capital = goal ?? own.find(c => isCapital(world.cities, c)), out = {};
  if (!capital) return out;
  const tileOf = c => grid.index(c.q, c.r), ownTiles = new Set(own.map(tileOf)), foreign = new Set(world.cities.filter(c => c.owner !== seat).map(tileOf));
  const roadLike = i => ownTiles.has(i) || (!!roads[i] && !foreign.has(i)), sea = i => isSea(map.terrain[i]);
  const quays = new Map(!rulesAtLeast(world, HARBOR_LINK_RULES) ? [] : Object.keys(harborsOf(world)).map(Number).filter(i => harborOwner(world, i) === seat)
    .map(i => [i, new Set([...grid.neighbors(i).map(({ j }) => j).filter(j => ownTiles.has(j)), harborShore(world, i)].filter(j => j != null && roadLike(j)))]));
  const step = (i, j, d) => (sea(i) ? sea(j) || !!quays.get(i)?.has(j) : sea(j) ? !!quays.get(j)?.has(i)
    : (roadLike(i) && roadLike(j)) || (alongRiver(map, i, d) && hasRiver(map, j)));
  const spread = start => {   // ruta -> rutan före, på vägen från start
    const back = new Map([[start, null]]);
    for (const i of back.keys()) for (const { j, d } of grid.neighbors(i)) if (j !== undefined && !back.has(j) && step(i, j, d)) back.set(j, i);
    return back;
  };
  const trail = (back, i) => { const list = []; for (; i != null; i = back.get(i)) list.push(i); return list; };
  const home = spread(tileOf(capital)), wrap = grid.wrapWidth || 0, place = i => { const c = grid.coord(i); return grid.pos(c.q, c.r); };
  for (const c of own) {
    if (c === capital) continue;
    const start = tileOf(c);
    if (home.has(start)) { out[c.id] = trail(home, start); continue; }
    if (goal ? !world.links || world.links[c.id] !== world.links[goal.id] : !world.loose || world.loose.includes(c.id)) continue;
    const near = spread(start), ends = [...home.keys()].filter(i => !sea(i)).map(i => [i, place(i)]);
    let best = null;
    for (const a of near.keys()) {
      if (sea(a)) continue;
      const p = place(a);
      for (const [b, q] of ends) { let dx = p.x - q.x; if (wrap) dx -= wrap * Math.round(dx / wrap); const far = Math.hypot(dx, p.z - q.z); if (!best || far < best.far) best = { a, b, far }; }
    }
    if (best) out[c.id] = [...trail(near, best.a).reverse(), ...trail(home, best.b)];
  }
  return out;
}
// Spelarens boningar (id) utan förbindelse med sätet; tomt i äldre spel
export function looseCities(state, seat) {
  if (!rulesAtLeast(state, BUREAUCRACY_RULES)) return [];
  const own = state.cities.filter(c => c.owner === seat);
  if (own.length < 2) return [];
  const grid = gridOf(state.map), linked = connectedTiles(state, seat);
  return own.filter(c => !linked.has(grid.index(c.q, c.r))).map(c => c.id);
}

// ---- Handel (Gustafs beslut 2026-12-23, regelversion 94) ----
// En handelsväg skickar 1 av en resurs från en egen boning till en annan som den har förbindelse med (som till sätet: väg, flod
// eller hamn). Den sparas hos avsändaren: city.trades = [{ to, resource, cut?, pending? }], och gäller tills den avslutas. Från
// regelversion 97 tar den en runda att sätta igång (pending). Claudes val: den kostar inget och antalet begränsas bara av lediga resurser; bara resurser boningen själv utvinner kan skickas.
// Bryts förbindelsen står den still (cut) från ägarens nästa tur och resursen är tillbaka hos avsändaren tills den finns igen.
export const TRADE_RULES = 94;
// Vilka egna boningar som hänger ihop: { boningens id: grupp }, samma grupp = förbindelse. Räknas på servern (vyn: links)
export function cityLinks(state, seat) {
  const own = state.cities.filter(c => c.owner === seat), grid = gridOf(state.map), out = {};
  for (const c of own) {
    if (out[c.id] != null) continue;
    const linked = connectedTiles(state, seat, c);
    for (const d of own) if (linked.has(grid.index(d.q, d.r))) out[d.id] ??= c.id;
  }
  return out;
}
const linksOf = (world, seat) => world.links ?? cityLinks(world, seat);
export const TRADE_START_RULES = 97;
// Avsändarens handelsvägar med taken: resursen är i anspråk (inte bruten, mottagaren finns kvar och resursen räcker), och active: den
// kommer fram (en ny väg är på väg första rundan)
function sentTrades(world, city, techs) {
  if (!city.trades?.length) return [];
  const left = localResources(world, city, techs);
  return city.trades.map(t => {
    const there = (world.cities ?? []).some(c => c.id === t.to && c.owner === city.owner);
    const taken = there && !t.cut && (left[t.resource] ?? 0) > 0;
    if (taken) left[t.resource]--;
    return { from: city.id, ...t, taken, active: taken && !t.pending };
  });
}
// Alla handelsvägar till och från boningen. world = tillståndet eller ägarens vy
export const cityTrades = (world, city, techs = []) => (world.cities ?? []).filter(c => c.owner === city.owner && c.trades?.length)
  .flatMap(c => sentTrades(world, c, techs)).filter(t => t.from === city.id || t.to === city.id);
// Resurserna boningen kan skicka: { resurs: antal } – lediga, och utvunna av boningen själv (inte det som andra skickat hit)
export function tradableResources(world, city, techs = []) {
  const local = localResources(world, city, techs), out = {};
  for (const t of city.trades ?? []) local[t.resource] = (local[t.resource] ?? 0) - 1;   // även brutna vägar: de kommer i gång igen
  for (const [r, b] of Object.entries(cityResourceBalance(world, city, techs))) {
    const n = Math.min(b.free, local[r] ?? 0);
    if (n > 0) out[r] = n;
  }
  return out;
}
// Varför boningen from inte kan skicka resursen till boningen to, eller null (resource null: bara om de kan handla)
export function tradeProblem(world, from, to, resource = null, techs = []) {
  if (!rulesAtLeast(world, TRADE_RULES)) return "Handel finns inte i det här spelet";
  if (!from || !to || from.owner !== to.owner) return "Det är inte din boning";
  if (from.id === to.id) return "En boning kan inte handla med sig själv";
  const links = linksOf(world, from.owner);
  if (links[from.id] == null || links[from.id] !== links[to.id]) return `${from.name} och ${to.name} saknar förbindelse`;
  if (resource != null && !tradableResources(world, from, techs)[resource]) return `${from.name} har ingen ledig ${(resourceInfo(resource)?.name ?? resource).toLowerCase()} att skicka`;
  return null;
}
// count: hur många av resursen (en handelsväg var)
export function startTrade(state, seat, cityId, toId, resource, count = 1) {
  if (!Number.isInteger(count) || count < 1 || count > 50) throw new Error("Välj hur många som ska skickas");
  let next = state;
  for (let k = 0; k < count; k++) next = startOneTrade(next, seat, cityId, toId, resource);
  return { state: next, event: { type: "trade_start", seat, payload: { cityId, toId, resource, ...(count > 1 ? { count } : {}) } } };
}
function startOneTrade(state, seat, cityId, toId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const from = state.cities.find(c => c.id === cityId && c.owner === seat), to = state.cities.find(c => c.id === toId && c.owner === seat);
  const problem = tradeProblem(state, from, to, resource ?? "", playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, trades: [...(c.trades ?? []), { to: toId, resource, ...(rulesAtLeast(state, TRADE_START_RULES) ? { pending: true } : {}) }] } : c));
  return { ...state, cities };
}
// Varför handelsvägen inte kan avslutas, eller null: mottagaren använder resursen. (Utrustning och byggnader står kvar fast resursen
// försvinner, så annars kunde samma resurs användas i flera boningar.) En väg som står still går alltid att avsluta.
export function endTradeProblem(world, trade, techs = []) {
  if (!trade.active) return null;
  const to = world.cities.find(c => c.id === trade.to);
  return (cityResourceBalance(world, to, techs)[trade.resource]?.free ?? 0) < 1 ? `${to.name} har tagit resursen i anspråk` : null;
}
export function endTrade(state, seat, cityId, toId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const from = state.cities.find(c => c.id === cityId && c.owner === seat), techs = playerTechs(state, seat);
  const list = from ? sentTrades(state, from, techs) : [], same = list.filter(t => t.to === toId && t.resource === resource);
  if (!same.length) throw new Error("Handelsvägen finns inte");
  const trade = same.find(t => !t.active) ?? same.at(-1);
  const problem = endTradeProblem(state, trade, techs);
  if (problem) throw new Error(problem);
  const at = list.indexOf(trade);
  const cities = state.cities.map(c => (c.id === cityId ? withTrades(c, c.trades.filter((_, k) => k !== at)) : c));
  return { state: { ...state, cities }, event: { type: "trade_end", seat, payload: { cityId, toId, resource } } };
}
const withTrades = ({ trades: _t, ...c }, trades) => (trades.length ? { ...c, trades } : c);
// När spelarens tur börjar: vägar till boningar hen inte har kvar försvinner, och de utan förbindelse står still (cut)
function checkTrades(state, seat) {
  if (!state.cities.some(c => c.owner === seat && c.trades?.length)) return state;
  const links = cityLinks(state, seat);
  return { ...state, cities: state.cities.map(c => (c.owner !== seat || !c.trades?.length ? c
    : withTrades(c, c.trades.filter(t => links[t.to] != null).map(({ cut: _c, ...t }) => ({ ...t, ...(links[t.to] !== links[c.id] ? { cut: true } : {}) }))))) };
}

// ---- Boningens resurser (Gustafs beslut) ----
// Varje ruta som en arbetare förädlat för en resurs ger 1 av resursen till arbetarens hemboning
// (den boning som byggde arbetaren, unit.home), så länge rutan är förädlad (inget samlas per runda;
// två förädlade skogsrutor = 2 trä). Resurser hör till en boning; från regelversion 94 kan de skickas till en annan egen
// boning (handel ovan). state.improvements: { rutindex: resurs }; state.improvedFor:
// { rutindex: boningens id } (map.improvements / map.improvedFor i spelarens vy). Rutor utan
// improvedFor (äldre spel, arbetare utan hemboning) räknas till boningen vars gräns de ligger inom.
// Vissa enheter (och senare byggnader) kräver 1 av en resurs (`needs` i UNIT_TYPES): de kan bara
// väljas när boningen har en ledig, och när de är klara tas 1 i anspråk (unit.uses = { city,
// resource }). Dör enheten blir resursen ledig igen (Gustafs beslut).
// Resurserna på en ruta: inga på en boningsruta (där står bara boningen, Gustafs beslut 2026-12-03)
export function resourcesOnTile(world, i, techs = []) {
  const grid = gridOf(world.map);
  if ((world.cities ?? []).some(c => grid.index(c.q, c.r) === Number(i))) return [];
  return tileResources(world.map, i, techs);
}
// Vilken boning en förädlad ruta ger sin resurs till (Gustafs beslut 2026-12-05): ligger rutan inom en boningsgräns
// går den till den boningen – även om en arbetare från en annan boning förädlat den, eller om gränsen växt över
// rutan efteråt. Utanför alla gränser: boningen som förädlade den (improvedFor).
// world = tillståndet eller ägarens vy (map, improvements, improvedFor, cities)
export function improvementCity(world, i) {
  const inside = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(Number(i)));
  if (inside) return inside.id;
  return (world.improvedFor ?? world.map.improvedFor ?? {})[i] ?? null;
}
// Boningens resurser med handeln inräknad: det den utvinner, utan det den skickar, med det den tar emot
export function cityResources(world, city, techs = []) {
  const out = localResources(world, city, techs);
  for (const t of cityTrades(world, city, techs)) if (t.taken) {
    if (t.to === city.id) { if (t.active) out[t.resource] = (out[t.resource] ?? 0) + 1; }
    else if (!--out[t.resource]) delete out[t.resource];
  }
  return out;
}
// Det boningen själv utvinner, utan handel
export function localResources(world, city, techs = []) {
  const out = {};
  const improvements = world.improvements ?? world.map.improvements ?? {};
  // boningarna för äldre rutor utan improvedFor (boningen själv är alltid med)
  const cities = (world.cities ?? []).some(c => c.id === city.id) ? world.cities : [...(world.cities ?? []), city];
  for (const [k, r] of Object.entries(improvements)) {
    const i = Number(k);
    if (improvementCity({ ...world, cities }, i) !== city.id) continue;
    if (resourcesOnTile(world, i, techs).includes(r)) out[r] = (out[r] ?? 0) + resourceAmount(world, i, r);
  }
  return out;
}
// Hur mycket en utvunnen resurs ger (regelversion 38): 1 eller 2, fast för rutan och resursen. Räknas ur tillståndets hemliga
// amountSalt; i spelarens vy står mängden för de utvunna rutorna i map.amounts. Mat-resurser och äldre spel: alltid 1.
export function resourceAmount(world, i, r) {
  if (resourceInfo(r)?.cityFood) return 1;
  const shown = (world.amounts ?? world.map?.amounts)?.[i];   // vyn (finns bara från version 38)
  if (shown != null) return shown;
  if (!rulesAtLeast(world, 38) || world.amountSalt == null) return 1;
  let h = (world.amountSalt ^ Math.imul(Number(i) + 1, 0x9e3779b1)) >>> 0;
  for (const ch of r) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return makeRng(h)() < 0.5 ? 2 : 1;
}

// Resurser som boningens enheter, byggnader och träfästningar har tagit i anspråk: { resurs: antal }
export function resourcesInUse(units, city, forts = {}, bridges = {}) {
  const out = {};
  for (const b of city.buildings ?? []) { const r = BUILDINGS[b]?.needs; if (r) out[r] = (out[r] ?? 0) + 1; }
  // pågående bygge som kräver en resurs (regelversion 15): resursen är i anspråk från att bygget börjar
  if (city.buildClaim) out[city.buildClaim] = (out[city.buildClaim] ?? 0) + 1;
  // träfästningar: klara och under bygge tar 1 trä i arbetarens hemboning (Gustafs beslut 2026-12-05)
  // bara ägarens egna anspråk (en övertagen boning ärver inte den förra ägarens, regelversion 22)
  const mine = x => x?.owner == null || x.owner === city.owner;
  for (const f of Object.values(forts ?? {})) if (f?.city === city.id && mine(f)) out[fortResource(f)] = (out[fortResource(f)] ?? 0) + 1;
  for (const u of units) if (u.work?.fort && u.work.city === city.id && mine(u)) out[fortResource(u.work)] = (out[fortResource(u.work)] ?? 0) + 1;
  // broar: samma sak, 1 trä (Gustafs beslut 2026-12-06)
  for (const b of Object.values(bridges ?? {})) if (b?.city === city.id && mine(b)) out[bridgeResource(b)] = (out[bridgeResource(b)] ?? 0) + 1;
  for (const u of units) if (u.work?.bridge && u.work.city === city.id && mine(u)) out[bridgeResource(u.work)] = (out[bridgeResource(u.work)] ?? 0) + 1;
  for (const u of units) {
    if (!mine(u)) continue;
    if (u.uses?.city === city.id) out[u.uses.resource] = (out[u.uses.resource] ?? 0) + 1;
    for (const [g, v] of Object.entries(u.gear ?? {}))   // utrustning (flintyxa, häst) tar 1 var
      if (v?.city === city.id && EQUIPMENT[g]) out[EQUIPMENT[g].resource] = (out[EQUIPMENT[g].resource] ?? 0) + 1;
  }
  return out;
}
// Boningens resurser: { resurs: { total, used, free } }. world = tillståndet eller ägarens vy.
export function cityResourceBalance(world, city, techs = []) {
  const total = cityResources(world, city, techs);
  const used = resourcesInUse(world.units ?? [], city, world.forts ?? world.map?.forts, world.bridges ?? world.map?.bridges);
  // det som skickas till en annan boning är boningens egna, i anspråk (Gustafs beslut 2026-12-23)
  for (const t of cityTrades(world, city, techs)) if (t.taken && t.from === city.id) {
    total[t.resource] = (total[t.resource] ?? 0) + 1;
    used[t.resource] = (used[t.resource] ?? 0) + 1;
  }
  const out = {};
  for (const r of new Set([...Object.keys(total), ...Object.keys(used)]))
    out[r] = { total: total[r] ?? 0, used: used[r] ?? 0, free: Math.max(0, (total[r] ?? 0) - (used[r] ?? 0)) };
  return out;
}
// Resurserna som ger boningen mat och produktion (till cityYields): som cityResources, men från regelversion 96 ger en resurs med
// produktionsbonus inget när alla är i anspråk. world måste ha units och rulesVersion.
export const FREE_BONUS_RULES = 96;
export function bonusResources(world, city, techs = []) {
  const out = cityResources(world, city, techs);
  if (!rulesAtLeast(world, FREE_BONUS_RULES)) return out;
  const balance = cityResourceBalance(world, city, techs);
  for (const r of Object.keys(out)) if (resourceInfo(r)?.cityProduction && !balance[r]?.free) delete out[r];
  return out;
}
// Vad en resurs ger boningen, som korta rader (Gustafs beslut 2026-12-05: klick på resursen i boningsfönstret).
// Byggs ur regeldata: mat (cityFood), utrustning (EQUIPMENT), enheter och byggnader som kräver den (needs).
// world: spelet eller vyn (för regelversionen; byggnader som inte finns i spelet nämns inte)
export function resourceEffects(r, world = null) {
  const out = [];
  const food = resourceInfo(r)?.cityFood;
  if (food) out.push(`+${food} mat per runda`);
  const prod = resourceInfo(r)?.cityProduction;   // regelversion 33: +1 produktion om boningen har minst en
  if (prod && (world?.rulesVersion ?? 1) >= Math.max(PRODUCTION_RESOURCE_RULES, resourceInfo(r).productionRules ?? 0)) out.push(`+${prod} produktion per runda om boningen har minst en${rulesAtLeast(world, FREE_BONUS_RULES) ? " ledig (fler ger inte mer)" : " (fler ger inte mer, även i anspråk)"}`);
  for (const e of Object.values(EQUIPMENT).filter(e => e.resource === r)) {
    const who = e.units.map(t => UNIT_TYPES[t]?.name.toLowerCase()).join(" och ");
    const bonus = [e.strength ? `+${e.strength} styrka` : "", e.moves ? `+${e.moves} förflyttning` : ""].filter(Boolean).join(", ");
    out.push(`${e.name} till ${who} (${bonus})`);
  }
  for (const [, info] of [...Object.entries(UNIT_TYPES), ...Object.entries(BUILDINGS)].filter(([t, i]) => i.needs === r && (!world || buildExists(t, world))))
    out.push(`Behövs för att bygga ${info.name.toLowerCase()}`);
  return out.length ? out : ["Ger inget än"];
}
// Varför boningen inte kan bygga typen för att en resurs saknas, eller null
export function buildResourceProblem(type, balance) {
  const r = buildInfo(type)?.needs;
  if (!r || (balance[r]?.free ?? 0) >= 1) return null;
  return `Kräver 1 ${(resourceInfo(r)?.name ?? r).toLowerCase()} (boningen har ingen ledig)`;
}

// Resursen ett pågående bygge väntar på, eller null: boningen har ingen ledig kvar (t.ex. när rutan har hamnat i en annan
// bonings gräns), så bygget blir inte klart förrän den får en igen (endTurn). world = tillståndet eller ägarens vy
export function buildWaitsFor(world, city, techs = []) {
  if (!city.build || !buildResourceProblem(city.build, cityResourceBalance(world, withoutBuildClaim(city), techs))) return null;
  return buildInfo(city.build).needs;
}

// ---- Arbetare ----
// En arbetare förädlar en ruta (inom eller utanför gränserna, inte inom någon annans) för en resurs på rutan. Arbetet tar
// IMPROVE_ROUNDS rundor (räknas när ägaren avslutar turen); när rutan är förädlad är arbetaren
// förbrukad och försvinner (Gustafs beslut 2026-12-03; vägar och broar förbrukar den inte). Går
// den därifrån avbryts arbetet. unit.work = { tile, resource, left }.
export const IMPROVE_ROUNDS = 3;

// Varför arbetaren inte kan förädla sin ruta för resursen, eller null om det går.
// world = tillståndet (improvements) eller spelarens vy (map.improvements); techs = ägarens teknologier.
export function improveProblem(world, unit, resource, techs = []) {
  if (unit.type !== "worker") return "Bara en arbetare kan utvinna resurser";
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  const improvements = world.improvements ?? world.map.improvements ?? {};
  // rutor utanför gränserna går också (Gustafs beslut 2026-12-03), men inte inom en annan spelares
  // gräns (Claudes förslag); resursen går till arbetarens hemboning
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (cityOf && cityOf.owner !== unit.owner) return "Rutan ligger inom en annan spelares gräns";
  if (!cityOf && !(world.cities ?? []).some(c => c.owner === unit.owner && c.id === unit.home)) return "Arbetaren hör inte till någon boning";
  if (!resourcesOnTile(world, i, techs).includes(resource)) return "Rutan har inte den resursen";
  if (improvements[i] === resource) return "Resursen utvinns redan på rutan";
  if (unit.work?.tile === i && unit.work.resource === resource) return "Arbetaren utvinner redan resursen";
  return null;
}

// Rutorna inom ett visst avstånd där arbetaren kan utvinna något (Gustafs önskemål 2026-12-23, efter spelares synpunkter): ruta -> resurserna.
// Samma regler som improveProblem, som om arbetaren stod där med poäng kvar. Inte rutan den står på (där finns knapparna), och inte rutor
// som redan utvinns eller där en annan egen arbetare håller på. world som i improveProblem, även spelarens vy.
export const EXTRACT_RANGE = 3;
export function extractableTiles(world, unit, techs = [], range = EXTRACT_RANGE) {
  const out = new Map();
  if (unit?.type !== "worker") return out;
  const grid = gridOf(world.map), improvements = world.improvements ?? world.map.improvements ?? {};
  const foreign = new Set((world.foreignBorders ?? []).filter(b => b.owner !== unit.owner).flatMap(b => b.tiles));
  const busy = new Set((world.units ?? []).filter(u => u.id !== unit.id && u.work?.resource).map(u => u.work.tile));
  for (let i = 0; i < grid.count; i++) {
    const t = world.map.terrain[i], { q, r } = grid.coord(i);
    if (t == null || improvements[i] || foreign.has(i) || busy.has(i)) continue;
    const d = grid.dist(unit, { q, r });
    if (d === 0 || d > range) continue;
    const there = { ...unit, q, r, mp: 1, work: undefined };
    const res = resourcesOnTile(world, i, techs).filter(x => !improveProblem(world, there, x, techs));
    if (res.length) out.set(i, res);
  }
  return out;
}

// Arbetaren börjar förädla sin ruta (och har sedan gått klart den här rundan)
export function startImprove(state, seat, unitId, resource) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = improveProblem(state, unit, resource, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  // resursen går till arbetarens hemboning (äldre arbetare utan hemboning: boningen vars gräns rutan ligger inom)
  const city = unit.home ?? state.cities.find(c => c.owner === seat && cityTerritory(state.map, c).includes(tile))?.id ?? null;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, resource, left: IMPROVE_ROUNDS, city } } : u));
  return { state: { ...state, units }, event: { type: "improve_start", seat, payload: { unitId, tile, resource } } };
}

// ---- Överlåta en enhet (Gustafs beslut 2026-12-04, alla enheter från 2026-12-05) ----
// En enhet som står inom en annan egen boningsgräns kan överlåtas till den boningen: den blir
// enhetens hemboning, och för en arbetare går resursen från rutor den förädlar dit (även ett påbörjat
// arbete). Utrustning som redan tagit en resurs behåller den från sin boning (gear.city). Överlåtelsen tar enhetens drag.
export function transferProblem(world, unit, cityId) {
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city || city.owner !== unit.owner) return "Det är inte din boning";
  if (unitHomeCity(world, unit)?.id === cityId) return `Enheten hör redan till ${city.name}`;
  // regelversion 28 (Gustafs beslut 2026-12-15): bosättaren hör till boningen som byggde den
  if (unit.type === "settler" && rulesAtLeast(world, 28)) return "En bosättare kan inte överlåtas";
  if (!cityTerritory(world.map, city).includes(gridOf(world.map).index(unit.q, unit.r))) return `Enheten måste stå inom ${city.name}s gräns`;
  return unitRoomProblem(world, city);
}
// De egna boningar enheten kan överlåtas till där den står
export const transferTargets = (world, unit) => (world.cities ?? []).filter(c => !transferProblem(world, unit, c.id));
export function transferUnit(state, seat, unitId, cityId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = transferProblem(state, unit, cityId);
  if (problem) throw new Error(problem);
  // överlåtelsen tar enhetens drag (Gustafs beslut 2026-12-05): inga poäng kvar och inget extrasteg längs flod/väg
  const units = state.units.map(u => (u.id !== unitId ? u
    : { ...u, home: cityId, mp: 0, riverStep: true, ...(u.work?.resource ? { work: { ...u.work, city: cityId } } : {}) }));
  return { state: { ...state, units }, event: { type: "transfer", seat, payload: { unitId, cityId } } };
}

// ---- Vägar (Gustafs beslut) ----
// En arbetare bygger en väg på sin ruta när spelaren har Vägbygge: på all land man kan gå på
// (inte berg och is), även utanför egna gränser. På en ruta med flod tar vägen stopp: där behövs en
// bro, som kräver Brobygge (Gustafs beslut). Bron räknas som väg, så vägen kan fortsätta på andra
// sidan och man korsar floden utan att stanna (bron sparas som en väg på flodrutan). Bygget tar
// ROAD_ROUNDS rundor (räknas när ägaren avslutar turen,
// som förädling); går arbetaren iväg avbryts den. Vägar syns för alla på utforskade rutor och alla
// får gå på dem. Att gå från väg till väg kostar ROAD_MOVE, som ett vanligt fält precis som längs floden (Gustafs beslut
// 2026-12-05, tidigare en tredjedel), oavsett
// terräng; en boning räknas som väg (Claudes förslag, som i Civ). Längs floden (steget följer
// flodens egen sträckning, map.rivers) kostar det som ett vanligt fält (RIVER_MOVE); mellan två
// flodrutor som inte hänger ihop kostar det som vanligt (Gustafs beslut 2026-12-03). state.roads: { rutindex: 1 } (map.roads i spelarens vy).
export const ROAD_TECH = "roadbuilding", BRIDGE_TECH = "bridgebuilding";
export const ROAD_ROUNDS = 2;      // Claudes förslag
export const ROAD_MOVE = RIVER_MOVE;   // väg till väg: som ett fält, som längs floden (Gustafs beslut 2026-12-05)
export const BRIDGE_NEEDED = "Över floden behövs en bro, som kräver Brobygge";
export const roadsOf = world => world.roads ?? world.map.roads ?? {};
// En bro kräver 1 ledigt trä i arbetarens hemboning, precis som träfästningen (Gustafs beslut 2026-12-06): det tas i
// anspråk när bygget börjar och hålls sedan av bron (state.bridges { rutindex: { owner, city } }, map.bridges i vyn,
// city bara för egna). Återkallas anspråket försvinner bron efter nedräkningen. Broar byggda före detta håller inget.
export const BRIDGE_RESOURCE = "wood";
// Stenbro (Gustafs beslut 2026-12-18, regelversion 50): som träbron men kräver Stenhuggning och tar 1 sten. bridges[ruta].kind =
// "stone" (utan kind: trä); work.kind under bygget. Byggs den ena där den andra står ersätts den gamla när bygget är klart.
// Namnen: Gustafs önskemål 2026-12-20 (förut Träbro och Stenbro); def: bestämd form
export const BRIDGE_KINDS = {
  wood: { name: "Träbro & brygga", def: "Träbron & bryggan", resource: "wood" },
  stone: { name: "Stenbro & brygga", def: "Stenbron & bryggan", resource: "stone", requires: "masonry", rules: 50 },
};
export const bridgeKind = b => (b?.kind === "stone" ? "stone" : "wood");
export const bridgeResource = b => BRIDGE_KINDS[bridgeKind(b)].resource;   // b: en bro eller ett arbete (work)
export const bridgesOf = world => world.bridges ?? world.map?.bridges ?? {};
export const hasRoad = (world, i) => !!roadsOf(world)[i];

// Varför arbetaren inte kan bygga väg på sin ruta, eller null om det går.
// world = tillståndet eller spelarens vy; techs = ägarens teknologier.
// kind: "wood" (väg, eller träbro på en flodruta) eller "stone" (stenbro, bara på en flodruta)
export function roadProblem(world, unit, techs = [], kind = "wood") {
  if (unit.type !== "worker") return "Bara en arbetare kan bygga vägar";
  if (!techs.includes(ROAD_TECH)) return `Kräver ${TECHS[ROAD_TECH].name}`;
  const i = gridOf(world.map).index(unit.q, unit.r);
  const info = BRIDGE_KINDS[kind];
  if (kind === "stone") {
    if (!rulesAtLeast(world, info.rules)) return "Stenbro finns inte i det här spelet";
    if (!hasRiver(world.map, i)) return "En stenbro byggs över en flod";
    if (!techs.includes(info.requires)) return `Kräver ${TECHS[info.requires]?.name ?? info.requires}`;
  }
  if (tileMoveCost(world.map, i) == null) return "Det går inte att bygga väg här";
  // en bro av det andra slaget ersätts (Gustafs beslut 2026-12-18); en väg utan bro på flodrutan (från före resurserna) räknas som trä
  const here = bridgesOf(world)[i];
  if (hasRoad(world, i)) {
    if (!hasRiver(world.map, i)) return "Rutan har redan en väg";
    if (!rulesAtLeast(world, 50)) return "Rutan har redan en bro";
    if (bridgeKind(here) === kind) return `Rutan har redan en ${info.name.toLowerCase()}`;
    if (here?.owner != null && here.owner !== unit.owner) return "Bron är någon annans";
  }
  if ((world.cities ?? []).some(c => gridOf(world.map).index(c.q, c.r) === i)) return "Boningen räknas redan som väg";
  if (hasRiver(world.map, i) && !techs.includes(BRIDGE_TECH)) return BRIDGE_NEEDED;
  if (unit.work?.road && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (hasRiver(world.map, i)) {
    const home = unitHomeCity(world, unit);
    if (!home || home.owner !== unit.owner) return "Arbetaren hör inte till någon boning";
    if ((cityResourceBalance(world, home, techs)[info.resource]?.free ?? 0) < 1)
      return `Kräver 1 ${(resourceInfo(info.resource)?.name ?? info.resource).toLowerCase()} i ${home.name}`;
  }
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}

// Arbetaren börjar bygga väg på sin ruta (och har sedan gått klart den här rundan)
export function startRoad(state, seat, unitId, kind = "wood") {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!BRIDGE_KINDS[kind]) throw new Error("Okänd bro");
  const problem = roadProblem(state, unit, playerTechs(state, seat), kind);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  // bro: trät (stenen) tas i anspråk i hemboningen redan nu
  const bridge = hasRiver(state.map, tile) ? { bridge: true, city: unitHomeCity(state, unit).id, ...(kind === "stone" ? { kind } : {}) } : {};
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, road: true, left: ROAD_ROUNDS, ...bridge } } : u));
  return { state: { ...state, units }, event: { type: "road_start", seat, payload: { unitId, tile } } };
}

// Upplösa en egen enhet (Gustafs önskemål 2026-12-06): den försvinner. Utrustning och arbete försvinner med den, och
// resurser den höll blir lediga.
export function disbandUnit(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (state.units.some(u => u.aboard === unitId)) throw new Error("Galären bär en enhet: låt den gå i land först");
  return { state: { ...state, units: state.units.filter(u => u.id !== unitId) }, event: { type: "disband", seat, payload: { unitId, type: unit.type, at: [unit.q, unit.r] } } };
}

// Avbryta en arbetares pågående arbete (Gustafs önskemål 2026-12-06): arbetet går förlorat, och trä som en bro eller
// träfästning under bygge höll blir ledigt. Claudes val: kostar ingen förflyttning.
export function cancelWork(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!unit.work) throw new Error("Arbetaren arbetar inte");
  const units = state.units.map(u => (u.id === unitId ? (({ work, ...rest }) => rest)(u) : u));
  return { state: { ...state, units }, event: { type: "cancel_work", seat, payload: { unitId, tile: unit.work.tile } } };
}

// ---- Förstöra broar (Gustafs beslut 2026-12-05) ----
// En stridande figur som står på en bro (väg på en flodruta) kan förstöra den, oavsett vem som byggt den.
// Arbetare bygger bara, de river inte (Gustafs beslut 2026-12-05). Rutan blir en flodruta utan väg igen. Påverkar inte relationen; tar figurens tur (Claudes val).
export function bridgeProblem(world, unit) {
  if (!fights(unit)) return "Bara stridande enheter kan förstöra broar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (!hasRiver(world.map, i) || !hasRoad(world, i)) return "Här finns ingen bro";
  if (unit.raze) return `${theUnitCap(unit, world)} håller redan på att förstöra något`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}
export function destroyBridge(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = bridgeProblem(state, unit);
  if (problem) throw new Error(problem);
  const i = gridOf(state.map).index(unit.q, unit.r);

  // tar en hel runda (Gustafs önskemål 2026-12-07): bron försvinner när ägarens nästa tur börjar (razeDone), om
  // figuren inte anfallits innan dess; en förskansning eller ett arbete bryts
  const units = state.units.map(u => { if (u.id !== unitId) return u; const { fortify, work, ...rest } = u; return { ...rest, mp: 0, riverStep: true, acted: true, raze: { kind: "bridge", tile: i } }; });
  const owner = razeOwner(state, unit, "bridge");
  const next = owner == null ? { ...state, units } : worsenRelation({ ...state, units }, seat, owner, "hostile");
  return { state: next, event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind: "bridge", tile: i, at: [unit.q, unit.r], ...(owner != null ? { owner } : {}) } } };
}

// ---- Träfästning (Gustafs beslut 2026-12-05) ----
// En arbetare bygger en träfästning på sin ruta (land, inte en boning, inte inom en annan spelares gräns). Det
// kräver 1 ledigt trä i arbetarens hemboning, som tas i anspråk när bygget börjar (så att samma trä inte räcker
// till två) och sedan hålls av fästningen. Tar FORT_ROUNDS rundor; arbetaren förbrukas. Fästningen fungerar
// som pallisaden (gör inget än) och ritas som en trämur runt rutan; vägar går igenom den.
// state.forts: { rutindex: { owner, city } } (map.forts i spelarens vy, city bara för egna).
export const FORT_ROUNDS = 3, FORT_RESOURCE = "wood";
// Stenfästning (Gustafs beslut 2026-12-18, regelversion 50): som träfästningen men av sten – kräver Stenhuggning och tar 1 sten
// i anspråk, ser ut som stenmuren och ger samma +50 %. forts[ruta].kind = "stone" (utan kind: trä). Bygger en arbetare den ena
// där den andra står ersätts den gamla när bygget är klart. work.kind på arbetaren under bygget.
export const FORT_KINDS = {
  wood: { name: "Träfästning", resource: "wood" },
  stone: { name: "Stenfästning", resource: "stone", requires: "masonry", rules: 50 },
};
export const fortKind = f => (f?.kind === "stone" ? "stone" : "wood");
export const fortResource = f => FORT_KINDS[fortKind(f)].resource;   // f: en fästning eller ett arbete (work)
export const fortsOf = world => world.forts ?? world.map.forts ?? {};
// Fästningens hälsa (regelversion 101, Gustafs beslut 2026-12-25): fästningen som en boning med bara muren, så att murens funktioner
// (wallHp, wallMax, wallStrength, wallStands) gäller även den. forts[ruta].hp sparas bara när den är skadad; 0 = nedslagen: en ruin
// utan skydd som vem som helst kan gå in i, men som kan repareras. forts[ruta].hit: anfallen sedan ägarens senaste tur tog slut –
// då går den varken att reparera eller ersätta. Ger null i äldre spel.
export const FORT_HP_RULES = 101;
export function fortWall(world, i) {
  const f = rulesAtLeast(world, FORT_HP_RULES) ? fortsOf(world)[i] : null;
  if (!f) return null;
  return { ...gridOf(world.map).coord(Number(i)), owner: f.owner, buildings: [fortKind(f) === "stone" ? "stonewall" : "palisade"], fort: Number(i),
    ...(f.hp != null ? { wallHp: f.hp } : {}) };
}
// Rutorna med andras fästningar som står
const closedForts = (world, owner) => (rulesAtLeast(world, FORT_HP_RULES) ? Object.keys(fortsOf(world)).map(Number)
  .filter(i => fortsOf(world)[i].owner !== owner && wallStands(world, fortWall(world, i))) : []);
export const FORT_WAIT = "Fästningen har nyss anfallits: den kan repareras eller ersättas tidigast nästa tur, om den inte anfalls igen";
// Reparationen (regelversion 101): en arbetare på en egen skadad fästning lagar den drag för drag; från grunden tar det lika lång tid
// som att bygga den (FORT_ROUNDS). Arbetaren förbrukas inte och ingen ny resurs behövs. Står still rundan efter ett anfall.
const repairStep = wall => Math.ceil(wallMax(wall) / FORT_ROUNDS);
export const repairRounds = wall => Math.ceil((wallMax(wall) - wallHp(wall)) / repairStep(wall));
export function repairProblem(world, unit) {
  if (unit.type !== "worker") return "Bara en arbetare kan reparera en fästning";
  const i = gridOf(world.map).index(unit.q, unit.r), wall = fortWall(world, i);
  if (!wall || wall.owner !== unit.owner) return "Här finns ingen egen fästning";
  if (unit.work?.repair && unit.work.tile === i) return "Arbetaren reparerar redan";
  if (wallHp(wall) >= wallMax(wall)) return "Fästningen är hel";
  if (fortsOf(world)[i].hit) return FORT_WAIT;
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startRepair(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = repairProblem(state, unit);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r), left = repairRounds(fortWall(state, tile));
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, repair: true, left } } : u));
  return { state: { ...state, units }, event: { type: "repair_start", seat, payload: { unitId, tile } } };
}
export function fortProblem(world, unit, techs = [], kind = "wood") {
  const info = FORT_KINDS[kind], name = info.name.toLowerCase();
  if (info.rules && !rulesAtLeast(world, info.rules)) return `${info.name} finns inte i det här spelet`;
  if (unit.type !== "worker") return `Bara en arbetare kan bygga en ${name}`;
  if (info.requires && !techs.includes(info.requires)) return `Kräver ${TECHS[info.requires]?.name ?? info.requires}`;
  const grid = gridOf(world.map), i = grid.index(unit.q, unit.r);
  if (unit.work?.fort && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (fortsOf(world)[i] && fortKind(fortsOf(world)[i]) === kind) return `Rutan har redan en ${name}`;
  if (tileMoveCost(world.map, i) == null) return `Det går inte att bygga en ${name} här`;
  if (fortsOf(world)[i]?.hit) return FORT_WAIT;   // regelversion 101, som när en mur ska ersättas
  if ((world.cities ?? []).some(c => grid.index(c.q, c.r) === i)) return "Inte på en boning";
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (cityOf && cityOf.owner !== unit.owner) return "Rutan ligger inom en annan spelares gräns";
  const home = unitHomeCity(world, unit);
  if (!home || home.owner !== unit.owner) return "Arbetaren hör inte till någon boning";
  const free = cityResourceBalance(world, home, techs)[info.resource]?.free ?? 0;
  if (free < 1) return `Kräver 1 ${(resourceInfo(info.resource)?.name ?? info.resource).toLowerCase()} i ${home.name}`;
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startFort(state, seat, unitId, kind = "wood") {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!FORT_KINDS[kind]) throw new Error("Okänd fästning");
  const problem = fortProblem(state, unit, playerTechs(state, seat), kind);
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r), city = unitHomeCity(state, unit).id;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, fort: true, left: FORT_ROUNDS, city, ...(kind === "stone" ? { kind } : {}) } } : u));
  return { state: { ...state, units }, event: { type: "fort_start", seat, payload: { unitId, tile } } };
}

// ---- Hamn (Gustafs beslut 2026-12-16) ----
// En arbetare som står på en kustvattenruta inom en egen boningsgräns kan bygga en hamn där, när ägaren har Segling. Tar
// HARBOR_ROUNDS rundor (som en förädling) och arbetaren förbrukas. Ägarens enheter går ut på vattnet och i land via hamnen
// utan regelversion 29:s straff (all förflyttning förbrukad / i land bara med alla poäng). Hamnen hör till boningen vars
// gräns den ligger inom; ägaren är den boningens ägare. state.harbors: { rutindex: { city } } (map.harbors i vyn, med owner).
export const HARBOR_ROUNDS = IMPROVE_ROUNDS, HARBOR_TECH = "sailing";
export const harborsOf = world => world.harbors ?? world.map?.harbors ?? {};
// Landrutan som hamnens brygga går ut från: den valda (harbors[i].shore, regelversion 54), annars den första landgrannen, eller
// null. Vägen på den rutan går fram till bryggan. world: hela tillståndet eller vyns karta (som har harbors).
export function harborShore(world, i) {
  const chosen = harborsOf(world)[i]?.shore, map = world.map ?? world;
  return chosen ?? gridOf(map).neighbors(i).find(({ j }) => j !== undefined && !isSea(map.terrain[j]))?.j ?? null;
}
// Landrutorna bryggan kan gå ut från: intill hamnen, inom ägarens gränser och möjliga att gå på (inte berg, Claudes val)
export function harborShores(world, i, owner = harborOwner(world, i)) {
  const own = new Set((world.cities ?? []).filter(c => c.owner === owner).flatMap(c => [...cityTerritory(world.map, c)]));
  return new Set(gridOf(world.map).neighbors(i).map(({ j }) => j)
    .filter(j => j !== undefined && own.has(j) && !isSea(world.map.terrain[j]) && isPassable(world.map.terrain[j])));
}
// Spelaren väljer bryggans sida när hamnen står klar (harbors[i].pick); valet görs en gång
export function chooseHarborShore(state, seat, tile, q, r) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const h = harborsOf(state)[tile];
  if (!h || harborOwner(state, tile) !== seat) throw new Error("Det är inte din hamn");
  if (!h.pick) throw new Error("Hamnens sida är redan vald");
  const shore = gridOf(state.map).index(q, r);
  if (!harborShores(state, tile).has(shore)) throw new Error("Välj en landruta intill hamnen inom din egen gräns");
  const { pick: _p, ...rest } = h;
  return { state: { ...state, harbors: { ...state.harbors, [tile]: { ...rest, shore } } }, event: { type: "harbor_shore", seat, payload: { tile, shore } } };
}
export function harborOwner(world, i) {
  const h = harborsOf(world)[i];
  if (!h) return null;
  return h.owner ?? (world.cities ?? []).find(c => c.id === h.city)?.owner ?? null;
}
// Boningens hamn (rutindex) eller null. I vyn finns city bara för egna hamnar; annars räknas ägaren och gränsen.
export function cityHarbor(world, cityId) {
  const h = Object.entries(harborsOf(world)).find(([, v]) => v.city === cityId);
  if (h) return Number(h[0]);
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city) return null;
  const inside = new Set(cityTerritory(world.map, city));
  const v = Object.entries(harborsOf(world)).find(([i, x]) => x.city == null && x.owner === city.owner && inside.has(Number(i)));
  return v ? Number(v[0]) : null;
}
export function harborProblem(world, unit, techs = []) {
  if (unit.type !== "worker") return "Bara en arbetare kan bygga en hamn";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (world.map.terrain[i] !== "coast") return "En hamn byggs på kustvatten";
  if (unit.work?.harbor && unit.work.tile === i) return "Arbetaren bygger redan här";
  if (harborsOf(world)[i]) return "Rutan har redan en hamn";
  if (!techs.includes(HARBOR_TECH)) return "Kräver Segling";
  const cityOf = (world.cities ?? []).find(c => cityTerritory(world.map, c).includes(i));
  if (!cityOf || cityOf.owner !== unit.owner) return "Hamnen måste ligga inom en egen bonings gräns";
  // en boning har bara en hamn (Gustafs beslut 2026-12-16), även en som byggs
  if (cityHarbor(world, cityOf.id) != null || (world.units ?? []).some(u => u.id !== unit.id && u.work?.harbor && u.work.city === cityOf.id))
    return `${cityOf.name} har redan en hamn`;
  if (!canAct(world, unit)) return "Arbetaren har inga förflyttningspoäng kvar";
  return null;
}
export function startHarbor(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = harborProblem(state, unit, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const tile = gridOf(state.map).index(unit.q, unit.r);
  const city = state.cities.find(c => cityTerritory(state.map, c).includes(tile)).id;
  const units = state.units.map(u => (u.id === unitId ? { ...awake(u), mp: 0, riverStep: true, work: { tile, harbor: true, left: HARBOR_ROUNDS, city } } : u));
  return { state: { ...state, units }, event: { type: "harbor_start", seat, payload: { unitId, tile } } };
}

// ---- Förskansning (Gustafs beslut) ----
// En figur som kan strida kan förskansa sig. Det tar figurens tur (förflyttningen går åt) och blir
// klart när ägaren avslutar turen; då får figuren en sköld som alla ser och +FORTIFY_BONUS (25 %)
// i styrka när den försvarar sig (läggs till terrängens försvarsbonus). Förskansningen bryts när
// figuren rör sig eller anfaller. unit.fortify: "pending" (börjat) eller "done" (förskansad).
// Andra spelare ser bara färdig förskansning (fortified i vyn).
export const FORTIFY_BONUS = 0.25;
// Arbetare, bosättare och sjöenheter vilar i stället (Gustafs önskemål 2026-12-23): samma sak (unit.fortify), men utan
// försvarsbonus och sköld. Ingen ny regelversion: det är bara ett nytt val.
export const onlyRests = u => !fights(u) || !!UNIT_TYPES[u.type]?.naval;
export const isResting = u => onlyRests(u) && (u.fortify === "done" || u.fortified === true);
export const isFortified = u => !onlyRests(u) && (u.fortify === "done" || u.fortified === true);
// En arbetare som börjar arbeta vilar inte längre
const awake = ({ fortify, ...rest }) => rest;

// Varför figuren inte kan förskansa sig (eller vila), eller null om det går
// world (spelet eller vyn): med extrasteget längs flod eller väg kvar går det också att förskansa sig (canAct)
export function fortifyProblem(unit, world = null) {
  const rest = onlyRests(unit);
  // inte landenheter på vattnet (kanot, eka eller ombord på galären; Gustafs beslut 2026-12-17, ingen ny regelversion:
  // det stoppar bara nya förskansningar)
  if (!UNIT_TYPES[unit.type]?.naval && world?.map && isSea(world.map.terrain[gridOf(world.map).index(unit.q, unit.r)])) return `Landenheter till havs kan inte ${rest ? "vila" : "förskansa sig"}`;
  if (unit.work) return `${theUnitCap(unit, world)} arbetar`;
  if (unit.fortify === "done") return `${theUnitCap(unit, world)} ${rest ? "vilar redan" : "är redan förskansad"}`;
  if (unit.fortify === "pending") return `${theUnitCap(unit, world)} ${rest ? "vilar redan" : "förskansar sig redan"}`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}

// ---- Förstöra förädlingar (Gustafs beslut 2026-12-05) ----
// En stridande figur som står på en annan spelares förädlade ruta kan förstöra förädlingen (resursen försvinner
// från ägarens boning). Det tar figurens tur. Relationen till ägaren blir Krig om rutan ligger inom ägarens
// gräns, annars Fientlig (blir aldrig bättre). Ägaren får veta det (replayFor: "pillaged").
// Vems förädlingen är: i spelarens vy map.improvementOwners, annars boningen den ger sin resurs till
export function improvementOwner(world, i) {
  const known = world.map?.improvementOwners?.[i];
  if (known != null) return known;
  const id = improvementCity(world, i);
  return id == null ? null : (world.cities ?? []).find(c => c.id === id)?.owner ?? null;
}
export function pillageProblem(world, unit) {
  if (!fights(unit)) return "Bara stridande enheter kan förstöra utvinningar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (!(world.improvements ?? world.map.improvements ?? {})[i]) return "Här finns ingen utvinning";
  const owner = improvementOwner(world, i);
  if (owner == null || owner === unit.owner) return "Bara andra spelares utvinningar kan förstöras";
  if (unit.raze) return `${theUnitCap(unit, world)} håller redan på att förstöra något`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}
// Hur relationen till ägaren skulle ändras (för varningen; current(other) = relationen nu)
// Ägarna (andra spelare) till förädlingar på rutorna tiles: att ta in dem inom sin gräns – anlägga en boning
// eller utöka gränsen – är en fientlig handling (Gustafs beslut 2026-12-06). world = tillståndet eller vyn.
export function claimedImprovementOwners(world, seat, tiles) {
  const improvements = world.improvements ?? world.map.improvements ?? {}, out = new Set();
  for (const i of tiles) if (improvements[i]) { const o = improvementOwner(world, i); if (o != null && o !== seat) out.add(o); }
  return [...out];
}
export const foundRelationRisks = (world, unit, current) =>
  relationRisks(claimedImprovementOwners(world, unit.owner, tilesAround(world.map, unit, CITY_WORK_RADIUS)).map(other => ({ other, to: "hostile" })), current);
export const expandRelationRisks = (world, seat, i, current) =>
  relationRisks(claimedImprovementOwners(world, seat, [i]).map(other => ({ other, to: "hostile" })), current);
export function pillageRelationRisks(world, unit, current) {
  const i = gridOf(world.map).index(unit.q, unit.r), owner = improvementOwner(world, i);
  if (owner == null || owner === unit.owner) return [];
  return relationRisks([{ other: owner, to: borderOwners(world).get(i) === owner ? "war" : "hostile" }], current);
}
export function pillage(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = pillageProblem(state, unit);
  if (problem) throw new Error(problem);
  const grid = gridOf(state.map), i = grid.index(unit.q, unit.r);
  const owner = improvementOwner(state, i), resource = state.improvements[i];
  const inside = borderOwners(state).get(i) === owner;

  // tar en hel runda (Gustafs önskemål 2026-12-07): figuren bränner med en fackla och utvinningen försvinner när
  // ägarens nästa tur börjar (razeDone), om figuren inte anfallits innan dess. Claudes val: relationen blir sämre
  // redan nu, när förstörelsen börjar (det är då handlingen syns), och ägaren får veta det direkt.
  const units = state.units.map(u => { if (u.id !== unitId) return u; const { fortify, ...rest } = u; return { ...rest, mp: 0, riverStep: true, acted: true, raze: { kind: "improvement", tile: i } }; });
  const next = worsenRelation({ ...state, units }, seat, owner, inside ? "war" : "hostile");
  return { state: next, event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind: "improvement", tile: i, at: [unit.q, unit.r], resource, owner, inside } } };
}

// När ägarens nästa tur börjar: figurer som bränner (unit.raze) och står kvar på rutan förstör det de bränner.
// En utvinning lämnar ruiner (utbrända stockar och rök) tills rutan utvinns igen; resursen finns kvar på rutan
// som om den aldrig utvunnits (Gustafs beslut 2026-12-05). En bro försvinner (trät blir ledigt). Returnerar de
// ändrade delarna av tillståndet och vad som förstördes.
// ---- Förstöra träfästningar (Gustafs önskemål 2026-12-13) ----
// En stridande figur som står på en träfästning kan förstöra den, som en bro: allas fästningar, tar en hel runda (klar när
// ägarens nästa tur börjar, razeDone; avbryts om figuren anfalls); någon annans gör relationen fientlig (razeRelationRisks). Trät
// som fästningen höll blir ledigt.
// Att bränna någon annans bro eller träfästning gör relationen fientlig (om den inte redan är det eller krig; Gustafs
// önskemål 2026-12-13). Gäller redan när förstörelsen börjar, som för utvinningar. Broar från före v0.224 har ingen ägare.
const razeOwner = (world, unit, kind) => {
  const i = gridOf(world.map).index(unit.q, unit.r);
  const owner = kind === "harbor" ? harborOwner(world, i) : (kind === "fort" ? fortsOf(world) : bridgesOf(world))[i]?.owner;
  return owner == null || owner === unit.owner ? null : owner;
};
export function razeRelationRisks(world, unit, kind, current) {
  const owner = razeOwner(world, unit, kind);
  return owner == null ? [] : relationRisks([{ other: owner, to: "hostile" }], current);
}
export function destroyFortProblem(world, unit) {
  if (!fights(unit)) return "Bara stridande enheter kan förstöra träfästningar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (fortsOf(world)[i] == null) return "Här finns ingen träfästning";
  if (unit.raze) return `${theUnitCap(unit, world)} håller redan på att förstöra något`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}
export function destroyFort(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = destroyFortProblem(state, unit);
  if (problem) throw new Error(problem);
  const i = gridOf(state.map).index(unit.q, unit.r);
  const units = state.units.map(u => { if (u.id !== unitId) return u; const { fortify, work, ...rest } = u; return { ...rest, mp: 0, riverStep: true, acted: true, raze: { kind: "fort", tile: i } }; });
  const owner = razeOwner(state, unit, "fort");
  const next = owner == null ? { ...state, units } : worsenRelation({ ...state, units }, seat, owner, "hostile");
  return { state: next, event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind: "fort", tile: i, at: [unit.q, unit.r], ...(owner != null ? { owner } : {}) } } };
}
// ---- Förstöra hamnar (Gustafs önskemål 2026-12-16) ----
// Som en träfästning: en stridande figur som står på hamnens ruta (i båten) bränner den; klar när ägarens nästa tur börjar,
// avbryts om figuren anfalls; någon annans hamn gör relationen fientlig.
export function destroyHarborProblem(world, unit) {
  if (!fights(unit)) return "Bara stridande enheter kan förstöra hamnar";
  const i = gridOf(world.map).index(unit.q, unit.r);
  if (harborsOf(world)[i] == null) return "Här finns ingen hamn";
  if (unit.raze) return `${theUnitCap(unit, world)} håller redan på att förstöra något`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  return null;
}
export function destroyHarbor(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = destroyHarborProblem(state, unit);
  if (problem) throw new Error(problem);
  const i = gridOf(state.map).index(unit.q, unit.r);
  const units = state.units.map(u => { if (u.id !== unitId) return u; const { fortify, work, ...rest } = u; return { ...rest, mp: 0, riverStep: true, acted: true, raze: { kind: "harbor", tile: i } }; });
  const owner = razeOwner(state, unit, "harbor");
  const next = owner == null ? { ...state, units } : worsenRelation({ ...state, units }, seat, owner, "hostile");
  return { state: next, event: { type: "raze", seat, payload: { unitId, unitType: unitKind(unit, state), kind: "harbor", tile: i, at: [unit.q, unit.r], ...(owner != null ? { owner } : {}) } } };
}
// Lämningar (Gustafs önskemål 2026-12-19): en förstörd fästning eller bro syns kvar som ruin men har inga egenskaper och håller
// ingen resurs. state.wrecks: { rutindex: { fort?: "wood" | "stone", bridge?: "wood" | "stone", harbor?: landrutan bryggan gick ut från } } (map.wrecks i vyn). De försvinner när
// en ny fästning respektive bro står klar på rutan eller en boning anläggs där. Återkallade försvinner helt (materialet tas hem).
const addWreck = (wrecks, i, what, kind) => { wrecks[i] = { ...(wrecks[i] ?? {}), [what]: kind === "stone" ? "stone" : "wood" }; };
const clearWreck = (wrecks, i, what) => {
  if (!wrecks[i]) return;
  const { [what]: _w, ...rest } = wrecks[i];
  if (Object.keys(rest).length) wrecks[i] = rest; else delete wrecks[i];
};
function razeDone(state, p) {
  const grid = gridOf(state.map), wrecks = { ...(state.wrecks ?? {}) };
  const improvements = { ...(state.improvements ?? {}) }, improvedFor = { ...(state.improvedFor ?? {}) };
  const roads = { ...(state.roads ?? {}) }, bridges = { ...(state.bridges ?? {}) }, pillaged = { ...(state.pillaged ?? {}) };
  const forts = { ...(state.forts ?? {}) }, harbors = { ...(state.harbors ?? {}) };
  const razed = [];
  const units = state.units.map(u => {
    if (u.owner !== p || !u.raze) return u;
    const { raze, ...rest } = u, i = raze.tile;
    if (grid.index(u.q, u.r) !== i) return rest;
    if (raze.kind === "harbor") {
      if (harbors[i] != null) { wrecks[i] = { ...(wrecks[i] ?? {}), harbor: harborShore(state, i) }; delete harbors[i]; razed.push({ kind: "harbor", tile: i, at: [u.q, u.r], unitId: u.id }); }
    } else if (raze.kind === "fort") {
      if (forts[i] != null) { addWreck(wrecks, i, "fort", forts[i].kind); delete forts[i]; razed.push({ kind: "fort", tile: i, at: [u.q, u.r], unitId: u.id }); }
    } else if (raze.kind === "bridge") {
      if (roads[i] != null && hasRiver(state.map, i)) {
        addWreck(wrecks, i, "bridge", bridges[i]?.kind);
        delete roads[i]; delete bridges[i];
        razed.push({ kind: "bridge", tile: i, at: [u.q, u.r], unitId: u.id });
      }
    } else if (improvements[i] != null) {
      const owner = improvementOwner(state, i), resource = improvements[i];
      if (owner != null && owner !== p) {
        delete improvements[i]; delete improvedFor[i];
        pillaged[i] = 1;
        const seenBy = [];
        for (let s = 0; s < state.settings.players; s++) if (s !== p && visibleTiles(state, s).has(i)) seenBy.push(s);
        razed.push({ kind: "improvement", tile: i, at: [u.q, u.r], unitId: u.id, resource, owner, seenBy });
      }
    }
    return rest;
  });
  return { units, improvements, improvedFor, roads, bridges, forts, harbors, pillaged, wrecks, razed };
}

// Om förskansningen blir klar direkt: figuren står på en av ägarens boningar (regelversion 39). world: spelet eller vyn.
export const fortifiesAtOnce = (world, unit) => rulesAtLeast(world, 39)
  && (world.cities ?? []).some(c => c.owner === unit.owner && c.q === unit.q && c.r === unit.r);

// Figuren börjar förskansa sig (och har sedan gått klart den här rundan); på en egen boning är den förskansad direkt
export function startFortify(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = fortifyProblem(unit, state);
  if (problem) throw new Error(problem);
  const fortify = fortifiesAtOnce(state, unit) ? "done" : "pending";
  const units = state.units.map(u => (u.id === unitId ? { ...u, mp: 0, riverStep: true, fortify } : u));
  return { state: { ...state, units }, event: { type: "fortify", seat, payload: { unitId } } };
}

// Kan enheten fortfarande göra något den här turen: poäng kvar, eller extrasteget längs flod eller väg oanvänt där den står
// (på en flodruta, eller på väg/boning med väg/boning intill). Allt som kräver förflyttning kvar (anlägga boning, förädla,
// bygga, förskansa, förstöra, utrusta, stå över) går då också (Gustafs önskemål 2026-12-15, sett i GPA9). Anfall kräver poäng.
export function canAct(world, unit) {
  return movesLeft(unit) > 0 || (!unit.riverStep && unit.viaRiver !== false && onRoute(world, unit));
}
// Rörelsepoängen som inforutan visar (Gustafs önskemål 2026-12-23): { left, max }. Kan extrasteget användas där enheten
// står (vid en flod eller väg) är left en mer, max är alltid enhetens egna poäng: 3 / 2 för en bosättare på en flod.
export function moveStatus(world, unit) {
  const extra = !UNIT_TYPES[unit.type]?.naval && onRoute(world, unit) ? 1 : 0;
  return { left: movesLeft(unit) + (extra && !unit.riverStep && unit.viaRiver !== false ? 1 : 0), max: maxMoves(unit) };
}
// Står enheten där extrasteget finns: på en flodruta, eller på väg/boning med väg/boning intill
function onRoute(world, unit) {
  if (!world?.map) return false;
  const grid = gridOf(world.map), i = grid.index(unit.q, unit.r);
  if (world.map.rivers?.[i]?.length) return true;
  const roads = roadsOf(world), roadLike = j => !!roads[j] || (world.cities ?? []).some(c => grid.index(c.q, c.r) === j);
  return roadLike(i) && grid.neighbors(i).some(({ j }) => j !== undefined && roadLike(j));
}

// Upptagen (Gustafs önskemål 2026-12-12): arbetar, förskansar sig eller är förskansad, förstör något eller utrustas –
// då finns inget "Stå över"
export const unitBusy = u => !!(u.work || u.fortify || u.raze || Object.values(u.gear ?? {}).some(g => g && g.ready === false));
// Stå över (Gustafs önskemål 2026-12-12): enheten gör inget mer den här turen; alla förflyttningspoäng går åt.
// Den räknas inte som att den har agerat (läker som om den stått still). Inte för en upptagen enhet (unitBusy).
export function skipUnit(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (!canAct(state, unit)) throw new Error("Enheten har inga förflyttningspoäng kvar");
  if (unitBusy(unit)) throw new Error("Enheten är redan upptagen");
  const units = state.units.map(u => (u.id === unitId ? { ...u, mp: 0, riverStep: true } : u));
  return { state: { ...state, units }, event: { type: "skip", seat, payload: { unitId } } };
}

// ---- Utrustning (Gustafs beslut 2026-12-04, ersätter uppgradering till yxkrigare) ----
// Resurser ger inte nya enhetstyper utan utrustning till stridande figurer: en flintyxa (+1 styrka)
// och en häst (+1 förflyttning); en figur kan ha båda. Varje sak kräver en teknologi (equipTech). Att utrusta tar figurens tur och är klart när
// ägarens nästa tur börjar. Figuren måste stå inom sin hembonings gräns, och hemboningen måste ha en
// ledig av resursen, som sedan är i anspråk så länge figuren har utrustningen (dör figuren blir den
// ledig). Räcker hemboningens resurser inte längre (rutan förlorad m.m.) börjar en nedräkning på
// GEAR_LOSS_ROUNDS av ägarens turer; sedan försvinner utrustningen (kommer resursen tillbaka innan
// dess avbryts nedräkningen); från regelversion 52 behålls den tills anspråket återkallas. unit.gear = { flintaxe: { city, ready, lost? } }.
export const EQUIPMENT = {
  flintaxe: { name: "Flintyxa", resource: "flint", tech: "flintknapping", strength: 1, units: ["warrior"] },
  // teknologin per enhetstyp (Gustafs beslut 2026-12-04): krigare med Hästridning, bågskyttar med Beridet bågskytte
  horse: { name: "Häst", resource: "horse", tech: { warrior: "horseriding", archer: "horsearchery" }, moves: 1, units: ["warrior", "archer"] },
  // Kopparvapen (Gustafs beslut 2026-12-17): krigare och spjutmän (inte bågskyttar) får bröstharnesk, hjälm och vapen i koppar,
  // +1 styrka. Kräver Bronssmide (där flintan, och flintyxan, försvinner). Claudes val: ingen ny regelversion – det är ett nytt
  // val, inget som ändras för enheter som redan finns.
  copper: { name: "Kopparvapen", resource: "copper", tech: "bronzeworking", strength: 1, units: ["warrior", "spearman"] },
};
// Teknologin som krävs för att ge typen utrustningen
export const equipTech = (item, type) => { const t = EQUIPMENT[item]?.tech; return typeof t === "string" ? t : t?.[type] ?? null; };
export const GEAR_LOSS_ROUNDS = 3;
// Det figuren får av sin färdiga utrustning (key: "strength" eller "moves")
export const gearBonus = (u, key) => Object.entries(u.gear ?? {}).reduce((s, [g, v]) => s + (v?.ready ? EQUIPMENT[g]?.[key] ?? 0 : 0), 0);
// world (spelet eller vyn, valfritt): ägarens era kan ge mer styrka (eraStrength)
export const unitStrength = (u, world = null) => ((rulesAtLeast(world ?? {}, BALANCE_RULES) ? UNIT_TYPES[u.type]?.strength107 : null) ?? UNIT_TYPES[u.type]?.strength ?? 0) + gearBonus(u, "strength") + eraStrength(world, u)
  + ownBonus(u, world, "strength");
// rangedStrength71: från regelversion 71
export const unitRangedStrength = (u, world = null) => ((rulesAtLeast(world ?? {}, 71) ? UNIT_TYPES[u.type]?.rangedStrength71 : null) ?? UNIT_TYPES[u.type]?.rangedStrength ?? 0) + gearBonus(u, "strength")
  + ownBonus(u, world, "rangedStrength") + (rulesAtLeast(world ?? {}, BALANCE_RULES) ? 0 : eraStrength(world, u));   // regelversion 107: skotten blir inte starkare i tidiga antiken
// Krigare och bågskyttar får +1 styrka (och distansstyrka) när ägaren är i tidiga antiken eller senare (Gustafs beslut
// 2026-12-15; Bronssmide, så bara regelversion 36 och senare). Vyn har varje spelares era (eras), spelet räknar den.
export const ERA_STRONG = ["warrior", "archer"];
export function eraStrength(world, u) {
  if (!world || !ERA_STRONG.includes(u.type) || (world.rulesVersion ?? 1) < 36) return 0;
  const era = world.eras ? world.eras[u.owner] : playerEra(playerTechs(world, u.owner), world.rulesVersion ?? 1);
  return era && era !== "stone" ? 1 : 0;
}
// Figurens hemboning: unit.home, och för en startkrigare utan hemboning spelarens första boning
// (den får hemboningen när boningen anläggs; det här gäller spel som startade före det)
export function unitHomeCity(world, unit) {
  const own = (world.cities ?? []).filter(c => c.owner === unit.owner);
  if (unit.home != null) return own.find(c => c.id === unit.home) ?? null;
  return unit.type === "warrior" ? own.reduce((a, c) => (!a || c.id < a.id ? c : a), null) : null;
}
// Varför figuren inte kan få utrustningen, eller null. world = tillståndet eller ägarens vy.
export function equipProblem(world, unit, item, techs = []) {
  const e = EQUIPMENT[item];
  if (!e || !e.units.includes(unit.type)) return `${theUnitCap(unit, world)} kan inte få den utrustningen`;
  const tech = equipTech(item, unit.type);
  if (!techs.includes(tech)) return `Kräver ${TECHS[tech]?.name ?? tech}`;
  if (unit.gear?.[item]) return `${theUnitCap(unit, world)} har redan ${e.name.toLowerCase()}`;
  if (!canAct(world, unit)) return `${theUnitCap(unit, world)} har inga förflyttningspoäng kvar`;
  const home = unitHomeCity(world, unit);
  if (!home) return `${theUnitCap(unit, world)} hör inte till någon boning`;
  if (!cityTerritory(world.map, home).includes(gridOf(world.map).index(unit.q, unit.r))) return `${theUnitCap(unit, world)} måste stå inom ${home.name}s gräns`;
  if ((cityResourceBalance(world, home, techs)[e.resource]?.free ?? 0) < 1)
    return `Kräver 1 ${(resourceInfo(e.resource)?.name ?? e.resource).toLowerCase()} i ${home.name} (ingen ledig)`;
  return null;
}
export function equipUnit(state, seat, unitId, item) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = equipProblem(state, unit, item, playerTechs(state, seat));
  if (problem) throw new Error(problem);
  const home = unitHomeCity(state, unit);
  const { fortify, work, ...rest } = unit;   // en förskansning bryts
  const units = state.units.map(u => (u.id !== unitId ? u
    : { ...rest, home: home.id, mp: 0, riverStep: true, acted: true, gear: { ...(unit.gear ?? {}), [item]: { city: home.id, ready: false } } }));
  return { state: { ...state, units }, event: { type: "equip", seat, payload: { unitId, item } } };
}
// ---- Resursanspråk (Gustafs beslut 2026-12-05) ----
// Det som tagit en av boningens resurser i anspråk: utrustning på figurer, byggnader (pallisad) och träfästningar.
// Spelaren kan återkalla ett anspråk (`revokeClaim`): det räknar ned GEAR_LOSS_ROUNDS av ägarens turer och håller
// resursen så länge; sedan försvinner utrustningen (figuren blir som förut), byggnaden rivs eller fästningen
// försvinner, och resursen är ledig. Räcker boningens resurser inte (rutan förlorad m.m.) räknar det som inte får
// plats ned på samma sätt (kommer resursen tillbaka innan dess avbryts nedräkningen; ett återkallande avbryts inte).
// Från regelversion 52 räknar bara återkallade anspråk ned; de andra behålls även när resursen saknas.
// Nedräkningen: lost (rundor kvar) och revoked på utrustningen, city.buildingLoss { byggnad: { lost, revoked } }
// och forts[ruta].lost/revoked.
// Anspråken i en boning: [{ kind: "gear", unitId, item, resource, lost, revoked } | { kind: "building", building, … }
// | { kind: "fort", tile, … }]. world = tillståndet eller ägarens vy.
export function cityClaims(world, city) {
  const out = [];
  for (const u of world.units ?? []) for (const [g, v] of Object.entries(u.gear ?? {}))
    if (v?.city === city.id && EQUIPMENT[g] && u.owner === city.owner) out.push({ kind: "gear", unitId: u.id, unitType: u.type, item: g, resource: EQUIPMENT[g].resource, lost: v.lost ?? null, revoked: !!v.revoked });
  // enheter som kräver en resurs (galären: trä) – räknar ned som utrustning och försvinner (Gustafs beslut 2026-12-16)
  for (const u of world.units ?? []) if (u.uses?.city === city.id && u.owner === city.owner)
    out.push({ kind: "unit", unitId: u.id, unitType: u.type, resource: u.uses.resource, lost: u.uses.lost ?? null, revoked: !!u.uses.revoked });
  for (const b of city.buildings ?? []) if (BUILDINGS[b]?.needs) {
    const l = city.buildingLoss?.[b];
    out.push({ kind: "building", building: b, resource: BUILDINGS[b].needs, lost: l?.lost ?? null, revoked: !!l?.revoked });
  }
  for (const [k, f] of Object.entries(fortsOf(world))) if (f?.city === city.id && (f.owner == null || f.owner === city.owner))
    out.push({ kind: "fort", tile: Number(k), resource: fortResource(f), lost: f.lost ?? null, revoked: !!f.revoked });
  for (const [k, b] of Object.entries(bridgesOf(world))) if (b?.city === city.id && (b.owner == null || b.owner === city.owner))
    out.push({ kind: "bridge", tile: Number(k), resource: bridgeResource(b), lost: b.lost ?? null, revoked: !!b.revoked });
  return out;
}
export function revokeClaim(state, seat, cityId, claim) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  const c = cityClaims(state, city).find(x => x.kind === claim?.kind && (x.kind === "gear" ? x.unitId === claim.unitId && x.item === claim.item
    : x.kind === "unit" ? x.unitId === claim.unitId
    : x.kind === "building" ? x.building === claim.building : x.kind === claim.kind && x.tile === claim.tile));
  if (!c) throw new Error("Det finns inget sådant anspråk");
  if (c.revoked) throw new Error("Det är redan återkallat");
  const mark = { lost: GEAR_LOSS_ROUNDS, revoked: true };
  let next = state;
  if (c.kind === "gear") next = { ...state, units: state.units.map(u => (u.id !== c.unitId ? u : { ...u, gear: { ...u.gear, [c.item]: { ...u.gear[c.item], ...mark } } })) };
  if (c.kind === "unit") next = { ...state, units: state.units.map(u => (u.id !== c.unitId ? u : { ...u, uses: { ...u.uses, ...mark } })) };
  if (c.kind === "building") next = { ...state, cities: state.cities.map(x => (x.id !== cityId ? x : { ...x, buildingLoss: { ...(x.buildingLoss ?? {}), [c.building]: mark } })) };
  if (c.kind === "fort") next = { ...state, forts: { ...state.forts, [c.tile]: { ...state.forts[c.tile], ...mark } } };
  if (c.kind === "bridge") next = { ...state, bridges: { ...state.bridges, [c.tile]: { ...state.bridges[c.tile], ...mark } } };
  return { state: next, event: { type: "revoke", seat, payload: { cityId, claim: { kind: c.kind, unitId: c.unitId, item: c.item, building: c.building, tile: c.tile } } } };
}
// Anspråk följer med resursen (Gustafs önskemål 2026-12-12): tar en annan egen boning över resursrutan (t.ex. när en ny boning
// anläggs) har den förra boningen fler anspråk än resurser. Då flyttas flyttbara anspråk – träfästningar, broar, arbeten med dem,
// byggda enheters och utrustningens anspråk – till en egen boning som har resursen ledig, i första hand till prefer.
// Byggnader och återkallade anspråk flyttas inte. Görs när en boning anläggs, när gränsen utökas och när turen börjar.
export function moveClaims(state, seat, prefer = null) {
  const own = () => next.cities.filter(c => c.owner === seat);
  const bal = c => cityResourceBalance(next, c, playerTechs(next, seat));
  let next = state;
  for (const city of own()) {
    for (const [res, b] of Object.entries(bal(city))) {
      let over = b.used - b.total;
      while (over > 0) {
        const target = own().filter(c => c.id !== city.id && (bal(c)[res]?.free ?? 0) > 0)
          .sort((a, b2) => (b2.id === prefer) - (a.id === prefer))[0];
        if (!target) break;
        // ett flyttbart anspråk i city på res
        const fortKey = Object.keys(next.forts ?? {}).find(k => next.forts[k]?.city === city.id && !next.forts[k].revoked && fortResource(next.forts[k]) === res) ?? null;
        const bridgeKey = !fortKey ? Object.keys(next.bridges ?? {}).find(k => next.bridges[k]?.city === city.id && !next.bridges[k].revoked && bridgeResource(next.bridges[k]) === res) ?? null : null;
        const clear = v => { const { lost: _l, ...rest } = v; return { ...rest, city: target.id }; };
        if (fortKey) { next = { ...next, forts: { ...next.forts, [fortKey]: clear(next.forts[fortKey]) } }; over--; continue; }
        if (bridgeKey) { next = { ...next, bridges: { ...next.bridges, [bridgeKey]: clear(next.bridges[bridgeKey]) } }; over--; continue; }
        const u = next.units.find(u => u.owner === seat && ((u.work?.city === city.id && ((u.work.fort && res === fortResource(u.work)) || (u.work.bridge && res === bridgeResource(u.work))))
          || (u.uses?.city === city.id && u.uses.resource === res)
          || Object.entries(u.gear ?? {}).some(([g, v]) => v?.city === city.id && !v.revoked && EQUIPMENT[g]?.resource === res)));
        if (!u) break;
        let moved;
        if (u.work?.city === city.id && ((u.work.fort && res === fortResource(u.work)) || (u.work.bridge && res === bridgeResource(u.work)))) moved = { ...u, work: { ...u.work, city: target.id } };
        else if (u.uses?.city === city.id && u.uses.resource === res) moved = { ...u, uses: { ...u.uses, city: target.id } };
        else {
          const [g] = Object.entries(u.gear).find(([g, v]) => v?.city === city.id && !v.revoked && EQUIPMENT[g]?.resource === res);
          moved = { ...u, gear: { ...u.gear, [g]: clear(u.gear[g]) } };
        }
        next = { ...next, units: next.units.map(x => (x.id === u.id ? moved : x)) };
        over--;
      }
    }
  }
  return next;
}

// När spelarens tur börjar (endTurn): påbörjad utrustning blir klar; återkallade anspråk (före regelversion 52 även de som
// boningen inte längre har resurser till) räknar ned och försvinner. Ger { units, cities, forts, bridges, roads }.
function settleClaims(state, seat) {
  const techs = playerTechs(state, seat);
  let units = state.units.map(u => (u.owner === seat && u.gear
    ? { ...u, gear: Object.fromEntries(Object.entries(u.gear).map(([g, v]) => [g, { ...v, ready: true }])) } : u));
  let cities = state.cities, forts = { ...(state.forts ?? {}) }, bridges = { ...(state.bridges ?? {}) }, roads = { ...(state.roads ?? {}) };
  const world = { ...state, units, forts, bridges };
  const step = (v, keep) => {   // ny nedräkning: null = försvinner, annars { lost?, revoked? }
    if (v.revoked) return v.lost > 1 ? { lost: v.lost - 1, revoked: true } : null;
    if (keep) return {};   // resursen räcker: ingen nedräkning
    const lost = v.lost == null ? GEAR_LOSS_ROUNDS : v.lost - 1;
    return lost >= 1 ? { lost } : null;
  };
  for (const city of state.cities.filter(c => c.owner === seat)) {
    const claims = cityClaims(world, city);
    const byRes = new Map();
    for (const c of claims) { if (!byRes.has(c.resource)) byRes.set(c.resource, []); byRes.get(c.resource).push(c); }
    const total = cityResources(state, city, techs);
    let cityNext = { ...city, buildings: [...(city.buildings ?? [])], buildingLoss: { ...(city.buildingLoss ?? {}) } };
    for (const [res, list] of byRes) {
      // anspråk som inte räknar ned: byggda enheter (uses) och fästningar under bygge
      const fixed = units.filter(u => (u.work?.fort && u.work.city === city.id && res === fortResource(u.work))
        || (u.work?.bridge && u.work.city === city.id && res === bridgeResource(u.work))).length;
      let room = (total[res] ?? 0) - fixed - list.filter(c => c.revoked).length;
      // de som inte räknar ned behåller först, sedan de som räknat ned minst
      const order = list.filter(c => !c.revoked).sort((a, b) => (b.lost ?? 99) - (a.lost ?? 99));
      const keepSet = new Set();
      for (const c of order) if (room > 0 || rulesAtLeast(state, 52)) { room--; keepSet.add(c); }
      for (const c of list) {
        const n = step({ lost: c.lost, revoked: c.revoked }, keepSet.has(c));
        if (c.kind === "gear") units = units.map(u => {
          if (u.id !== c.unitId) return u;
          const gear = { ...u.gear }, { lost, revoked, ...base } = gear[c.item];
          if (n) gear[c.item] = { ...base, ...n }; else delete gear[c.item];
          return { ...u, gear };
        });
        if (c.kind === "unit") {   // enheten försvinner, med det den bär
          if (!n) units = units.filter(u => u.id !== c.unitId && u.aboard !== c.unitId);
          else units = units.map(u => (u.id !== c.unitId ? u : { ...u, uses: (({ lost, revoked, ...b }) => ({ ...b, ...n }))(u.uses) }));
        }
        if (c.kind === "building") {
          if (!n) {
            cityNext.buildings = cityNext.buildings.filter(b => b !== c.building); delete cityNext.buildingLoss[c.building];
            if (WALLS.includes(c.building)) { delete cityNext.wallHp; delete cityNext.wallHit; }
          }
          else if (n.lost != null) cityNext.buildingLoss[c.building] = n; else delete cityNext.buildingLoss[c.building];
        }
        if (c.kind === "fort") {
          if (!n) delete forts[c.tile];
          else { const { lost, revoked, ...base } = forts[c.tile]; forts[c.tile] = { ...base, ...n }; }
        }
        if (c.kind === "bridge") {   // bron försvinner: flodrutan blir utan väg igen
          if (!n) { delete bridges[c.tile]; delete roads[c.tile]; }
          else { const { lost, revoked, ...base } = bridges[c.tile]; bridges[c.tile] = { ...base, ...n }; }
        }
      }
    }
    if (!Object.keys(cityNext.buildingLoss).length) delete cityNext.buildingLoss;
    cities = cities.map(x => (x.id === city.id ? cityNext : x));
  }
  // återkallade anspråk vars boning inte längre är spelarens (övertagen eller raserad, regelversion 22): räknar ned som
  // andra återkallade och försvinner sedan
  const own = new Set(cities.filter(c => c.owner === seat).map(c => c.id));
  const orphan = v => v?.revoked && !own.has(v.city);
  const goneUnits = new Set(units.filter(u => u.owner === seat && orphan(u.uses) && !step(u.uses, false)).map(u => u.id));
  units = units.filter(u => !goneUnits.has(u.id) && !goneUnits.has(u.aboard))
    .map(u => (u.owner === seat && orphan(u.uses) ? { ...u, uses: (({ lost, revoked, ...b }) => ({ ...b, ...step(u.uses, false) }))(u.uses) } : u));
  units = units.map(u => {
    if (u.owner !== seat || !Object.values(u.gear ?? {}).some(orphan)) return u;
    const gear = { ...u.gear };
    for (const [g, v] of Object.entries(gear)) if (orphan(v)) { const n = step(v, false), { lost, revoked, ...base } = v; if (n) gear[g] = { ...base, ...n }; else delete gear[g]; }
    return { ...u, gear };
  });
  for (const [k, f] of Object.entries(forts)) if (f?.owner === seat && orphan(f)) {
    const n = step(f, false), { lost, revoked, ...base } = f;
    if (n) forts[k] = { ...base, ...n }; else delete forts[k];
  }
  for (const [k, b] of Object.entries(bridges)) if (b?.owner === seat && orphan(b)) {
    const n = step(b, false), { lost, revoked, ...base } = b;
    if (n) bridges[k] = { ...base, ...n }; else { delete bridges[k]; delete roads[k]; }
  }
  units = units.map(u => (u.gear && !Object.keys(u.gear).length ? (({ gear, ...r }) => r)(u) : u));
  return { units, cities, forts, bridges, roads };
}

// ---- Forskning ----
// Varje runda (när spelaren avslutar sin tur) ger spelarens boningar forskning: summan av deras
// storlek, gånger spelets hastighet. Den samlas tills den når kostnaden för teknologin spelaren
// forskar på; då får spelaren teknologin och det som blir över sparas till nästa.
export const playerResearch = (state, seat) => state.research?.[seat] ?? { tech: null, points: 0 };

// Forskning per runda för en spelare. cities: alla boningar som syns (bara spelarens egna räknas).
// loose: antal egna boningar utan förbindelse med sätet (looseCities); avdraget och golvet räknas per boning
export function researchPerRound(cities, seat, speed = 1, loose = 0, rules = 1) {
  const mine = cities.filter(c => c.owner === seat), extra = c => (PROJECTS[c.build]?.research ?? 0) + buildingResearch(c);
  return round1(mine.reduce((sum, c) => sum + citySize(c), 0) * speed + mine.reduce((sum, c) => sum + extra(c), 0)
    - mine.reduce((sum, c) => sum + bureaucracyCost(citySize(c) * speed + extra(c), loose, BUREAUCRACY_FLOOR, bureaucracyPer(rules)), 0));
}

// Forskningen boningens byggnader ger (Bibliotek, regelversion 102)
export const buildingResearch = city => (city.buildings ?? []).reduce((sum, b) => sum + (BUILDINGS[b]?.research ?? 0), 0);
// En bonings del av forskningen per runda: invånarna, projektet (Byäldste tänker), byggnaderna och byråkratins avdrag. Summan av alla egna
// boningars total är researchPerRound.
export function cityResearch(city, speed = 1, loose = 0, rules = 1) {
  const size = round1(citySize(city) * speed), project = PROJECTS[city.build]?.research ?? 0, buildings = buildingResearch(city);
  const bureaucracy = bureaucracyCost(citySize(city) * speed + project + buildings, loose, BUREAUCRACY_FLOOR, bureaucracyPer(rules));
  return { size, project, buildings, bureaucracy, total: round1(citySize(city) * speed + project + buildings - bureaucracy) };
}

// Hur många gånger spelaren ska avsluta sin tur innan teknologin är klar, eller null om aldrig
// rules: spelets regelversion (kostnaden kan bero på den, techCost)
export function researchTurnsLeft(research, tech, perRound, rules = 1) {
  const missing = techCost(tech, rules) - (research.points ?? 0);
  if (missing <= perRound) return 1;
  return perRound > 0 ? Math.ceil(missing / perRound) : null;
}

// Spelaren väljer vad hen forskar på (på sin tur). null = inget.
// Forskningsval (Gustafs beslut 2026-12-04, ersatt 2026-12-13 av alla tillgängliga): förut drogs slumpmässigt RESEARCH_CHOICES
// teknologier bland dem spelaren kan forska på (alla förutsättningar klara). Dragningen beror bara på
// spelaren och hur många teknologier hen har, så valen står kvar tills en teknologi blir klar och dras
// sedan om. state.researchSalt är spelets hemliga slump för detta (skickas inte till spelarna).
export const RESEARCH_CHOICES = 3;
// Valen: alla teknologier vars krav är uppfyllda (Gustafs önskemål 2026-12-13; förut 3 slumpade, RESEARCH_CHOICES).
// Gäller alla spel – det ändrar inget i spelets tillstånd, bara vad man får välja bland.
export function researchOffer(state, seat) {
  return availableTechs(playerTechs(state, seat), state.rulesVersion ?? 1);
}
// Byte av bygge eller forskning (regelversion 104): så mycket ligger kvar på det man lämnar
export const SWITCH_RULES = 104;
export const keptAfterSwitch = amount => round1((amount ?? 0) / 2);
// Förrådet efter ett val. cur: det som pågår (null = inget), next: det man väljer, stock: samlat nu, saved: det som ligger kvar på annat.
// Ger { stock, saved }. Pågår inget följer det samlade med till valet, som förut.
function switchStock(cur, next, stock, saved, rules) {
  if (cur === next) return { stock, saved };
  if (rules < SWITCH_RULES) return { stock: cur != null ? 0 : stock, saved };
  const { [next]: back = 0, ...rest } = saved ?? {}, kept = cur != null ? keptAfterSwitch(stock) : 0;
  return { stock: round1((cur != null ? 0 : stock) + back), saved: kept > 0 ? { ...rest, [cur]: kept } : rest };
}
const withSaved = (o, saved) => { const { saved: _s, ...rest } = o; return Object.keys(saved ?? {}).length ? { ...rest, saved } : rest; };
// Boningen med valt bygge, och forskningen med vald teknologi: som det blir när spelaren väljer det (även för listorna i fönstren)
export function cityAfterSwitch(city, build, rules = 1) {
  const { stock, saved } = switchStock(city.build ?? null, build ?? null, city.production ?? 0, city.saved, rules);
  return { ...withSaved(city, saved), build: build ?? null, production: stock };
}
export function researchAfterSwitch(research, tech, rules = 1) {   // före regelversion 10 följer poängen med vid byte
  const { stock, saved } = switchStock(rules >= 10 ? research.tech ?? null : null, tech ?? null, research.points ?? 0, research.saved, rules);
  return { ...withSaved(research, saved), tech: tech ?? null, points: stock };
}
export function setResearch(state, seat, tech) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (tech != null && !availableTechs(playerTechs(state, seat), state.rulesVersion ?? 1).includes(tech)) throw new Error("Det går inte att forska på den teknologin");
  if (tech != null && !researchOffer(state, seat).includes(tech)) throw new Error("Den teknologin finns inte bland valen just nu");
  const research = Array.from({ length: state.settings.players }, (_, s) => playerResearch(state, s));
  // regelversion 10: byter eller avbryter man en pågående forskning går poängen förlorade (som för produktionen); 104: hälften ligger kvar
  research[seat] = researchAfterSwitch(research[seat], tech, state.rulesVersion ?? 1);
  return { state: { ...state, research }, event: { type: "set_research", seat, payload: { tech: tech ?? null } } };
}

// Boningen efter en runda: { size, food }
export function growCity(city, surplus) {
  let size = citySize(city), food = (city.food ?? 0) + surplus;
  if (food >= growthNeeded(size)) { food -= growthNeeded(size); size++; }
  else if (food < 0) { food = 0; if (size > 1) size--; }
  return { size, food };
}

// Hur det går för boningen: { kind: "grow" | "shrink" | "still", rounds } – rounds är antalet
// rundor tills den växer eller krymper (null om den står still)
export function growthOutlook(map, city, speed = 1, resources = null, blocked = null, upkeep = 0, loose = 0, rules = 1) {
  const { surplus } = cityFood(map, city, speed, resources, blocked, upkeep, loose, rules);
  const food = city.food ?? 0, size = citySize(city);
  // regelversion 5 (boningen har city.store): förrådet fylls först och tas av vid brist; sedan varningstur, enhet, storlek
  if (city.store != null) {
    const store = city.store;
    if (surplus > 0) return { kind: "grow", rounds: Math.max(1, Math.ceil((Math.max(0, storeMax(city) - store) + growthNeeded(size) - food) / surplus)) };
    if (surplus === 0) return { kind: "still", rounds: null };
    if (!(upkeep > 0 || size > 1)) return { kind: "still", rounds: null };
    const covered = Math.floor(store / -surplus);   // rundor förrådet räcker
    if (covered > 0) return { kind: "draw", unit: upkeep > 0, rounds: covered };
    return { kind: "starve", unit: upkeep > 0, rounds: city.starving ? 1 : 2 };
  }
  // brist: när ägarens nästa tur börjar försvinner en enhet (om boningen har några), annars krymper boningen
  if (surplus < 0 && (upkeep > 0 || size > 1)) return { kind: "starve", unit: upkeep > 0, rounds: 1 };
  if (surplus > 0) return { kind: "grow", rounds: Math.max(1, Math.ceil((growthNeeded(size) - food) / surplus)) };
  if (surplus < 0 && size > 1) return { kind: "shrink", rounds: Math.floor(food / -surplus) + 1 };
  return { kind: "still", rounds: null };
}

// Rundor tills boningen krymper av matbrist när förrådet räknas med, eller null om den inte gör det (inget underskott, eller storlek 1).
// Som i feedCity utan enheter: förrådet tar slut, sedan en varningstur, sedan krymper boningen. Att enheter i dag försvinner före
// räknas inte med (Gustafs önskemål 2026-12-23); från regelversion 93 försvinner en enhet först när boningen krymper.
export function shrinkRounds(city, surplus) {
  if (surplus >= 0 || citySize(city) <= 1) return null;
  if (city.store == null) return Math.floor((city.food ?? 0) / -surplus) + 1;   // före regelversion 5: inget förråd
  return city.starving ? 1 : Math.floor(Math.min(city.store, storeMax(city)) / -surplus + 1e-9) + 2;
}

// Varför en bosättare inte kan anlägga en boning där den står, eller null om det går.
// world = hela tillståndet eller spelarens vy (med units och cities).
// ---- Säte (Gustafs beslut 2026-12-06) ----
// Spelarens första boning blir sätet (city.capital). Med fler än en boning kan sätet flyttas till en annan egen
// boning; det tar en tur: boningen markeras (city.capitalPending) och blir säte när spelarens nästa tur börjar
// (Claudes tolkning, som förskansningen). Saknar spelaren säte (äldre spel, eller sätet har tagits) räknas den
// äldsta kvarvarande boningen som säte (Claudes val).
export function isCapital(cities, city) {
  const own = (cities ?? []).filter(c => c.owner === city.owner);
  if (own.some(c => c.capital)) return !!city.capital;
  return own.length > 0 && city.id === Math.min(...own.map(c => c.id));
}
export function capitalProblem(world, seat, cityId) {
  const city = (world.cities ?? []).find(c => c.id === cityId);
  if (!city || city.owner !== seat) return "Det är inte din boning";
  if (isCapital(world.cities, city)) return `${city.name} är redan ditt säte`;
  if (city.capitalPending) return `Sätet flyttas redan till ${city.name}`;
  return null;
}
// Flyttar sätet till boningen cityId när turen avslutas; cityId = null ångrar en påbörjad flytt
export function setCapital(state, seat, cityId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (cityId != null) { const p = capitalProblem(state, seat, cityId); if (p) throw new Error(p); }
  const cities = state.cities.map(c => {
    if (c.owner !== seat) return c;
    const { capitalPending, ...rest } = c;
    return c.id === cityId ? { ...rest, capitalPending: true } : rest;
  });
  return { state: { ...state, cities }, event: { type: "set_capital", seat, payload: { cityId } } };
}

export function foundCityProblem(world, unit) {
  if (unit.type !== "settler") return "Bara en bosättare kan anlägga en boning";
  if (!canAct(world, unit)) return "Bosättaren har inga förflyttningspoäng kvar";
  const grid = gridOf(world.map);
  if (terrainInfo(world.map.terrain[grid.index(unit.q, unit.r)])?.sea) return "Det går inte att anlägga en boning på vattnet";
  const near = (world.cities ?? []).find(c => grid.dist(c, unit) < CITY_MIN_DIST);
  if (near) return `För nära ${near.name} (minst ${CITY_MIN_DIST - 1} rutor emellan)`;
  return null;
}

// Namnet på spelarens nästa boning: från civilisationens lista, annars "Boning N" (visas som "Stad N" när ägaren är i tidiga antiken eller senare, cityLabel)
function nextCityName(state, seat) {
  const count = state.cities.filter(c => c.owner === seat).length;
  const used = new Set(state.cities.map(c => c.name));
  const name = (CIVS[state.civs?.[seat]]?.cityNames ?? []).find(n => !used.has(n));
  return name ?? `Boning ${count + 1}`;
}
// Namnet som visas: det automatiska namnet "Boning N" följer ägarens era (Gustafs beslut 2026-12-19)
export const cityLabel = (state, c) => (/^Boning \d+$/.test(c.name) && playerEra(playerTechs(state, c.owner), state.rulesVersion ?? 1) !== "stone"
  ? c.name.replace("Boning", "Stad") : c.name);

// Bosättaren anlägger en boning på sin ruta och försvinner. Ger nytt tillstånd och en
// händelse för uppspelningen (med vilka andra spelare som såg rutan).
export function foundCity(state, seat, unitId) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  const problem = foundCityProblem(state, unit);
  if (problem) throw new Error(problem);

  const grid = gridOf(state.map);
  const tile = grid.index(unit.q, unit.r);
  const seenBy = [];
  for (let s = 0; s < state.settings.players; s++) if (s !== seat && visibleTiles(state, s).has(tile)) seenBy.push(s);

  const city = { id: state.nextId, owner: seat, name: nextCityName(state, seat), q: unit.q, r: unit.r, size: 1,
    territory: tilesAround(state.map, unit, CITY_WORK_RADIUS), food: 0, production: 0,
    ...(rulesAtLeast(state, 5) ? { store: 0 } : {}),   // matförråd (regelversion 5)
    // regelversion 28: boningen som byggde bosättaren betalar mat för den nya boningen (foundedUpkeep)
    ...(rulesAtLeast(state, 28) && !rulesAtLeast(state, 35) && state.cities.some(c => c.id === unit.home && c.owner === seat) ? { founder: unit.home } : {}) };
  // spelarens första boning blir hemboning för startkrigaren (Gustafs beslut 2026-12-03) och spelarens säte (2026-12-06)
  const first = !state.cities.some(c => c.owner === seat);
  if (first) city.capital = true;
  // på boningens ruta försvinner resursen och förädlingen (Gustafs beslut 2026-12-03); ett arbete där avbryts
  const units = state.units.filter(u => u.id !== unitId)
    .map(u => (first && u.owner === seat && u.type === "warrior" && u.home == null ? { ...u, home: city.id } : u))
    .map(u => (u.work?.tile === tile ? (({ work, ...rest }) => rest)(u) : u));
  const without = obj => (obj && tile in obj ? Object.fromEntries(Object.entries(obj).filter(([k]) => Number(k) !== tile)) : obj);
  // regelversion 77 (Gustafs beslut 2026-12-21): allt annat på rutan försvinner, den blir ett fält; en kulle (och en flod) blir kvar
  const flat = rulesAtLeast(state, 77) && state.map.terrain[tile] !== "hill" && state.map.terrain[tile] !== "field";
  const map = { ...state.map, resources: without(state.map.resources), ...(flat ? { terrain: state.map.terrain.map((t, i) => (i === tile ? "field" : t)) } : {}) };
  const next = { ...state, map, nextId: state.nextId + 1, units, cities: [...state.cities, city],
    ...(state.improvements ? { improvements: without(state.improvements) } : {}),
    ...(state.improvedFor ? { improvedFor: without(state.improvedFor) } : {}),
    ...(state.forts ? { forts: without(state.forts) } : {}),   // en träfästning där försvinner
    ...(state.bridges ? { bridges: without(state.bridges) } : {}),
    ...(state.wrecks ? { wrecks: without(state.wrecks) } : {}),
    ...(state.pillaged ? { pillaged: without(state.pillaged) } : {}) };
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  // en annan spelares förädling inom den nya boningens gräns: fientlig (Gustafs beslut 2026-12-06)
  for (const other of claimedImprovementOwners(state, seat, city.territory)) Object.assign(next, worsenRelation(next, seat, other, "hostile"));
  const out = moveClaims(expelFromNewBorder(next, seat, city.territory), seat, city.id);
  const shownCity = { id: city.id, owner: seat, name: city.name, q: city.q, r: city.r };
  return { state: out, event: { type: "found_city", seat, payload: { unitId, city: shownCity, seenBy } } };
}

// ---- Produktion ----
// En boning bygger en sak i taget (city.build: enhetstyp, byggnad eller null). Produktionen i förrådet
// går till bygget; när förrådet räcker till kostnaden blir enheten klar när ägaren avslutar
// turen, och det som blir över sparas till nästa bygge. Sedan väljer spelaren något nytt.

export const withoutBuildClaim = c => { if (!c?.buildClaim) return c; const { buildClaim: _b, ...rest } = c; return rest; };
// Spelaren väljer vad en egen boning ska bygga (på sin tur). null = bygg inget.
export function setCityBuild(state, seat, cityId, build) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  if (build != null && !BUILDABLE.includes(build) && !BUILDING_LIST.includes(build) && !PROJECT_LIST.includes(build) && !REPAIRS[build]) throw new Error("Det går inte att bygga");
  if (build != null && (city.buildings ?? []).includes(build)) throw new Error(`Boningen har redan ${BUILDINGS[build].name.toLowerCase()}`);
  if (build != null && !buildExists(build, state)) throw new Error("Finns inte i det här spelet");
  if (REPAIRS[build]) {
    if (repairOf(city) !== build) throw new Error("Det finns ingen skadad mur att reparera");
  }
  if (wallWaits(city, build, state.rulesVersion ?? 1) && city.build !== build) throw new Error(wallWaitText(state.rulesVersion ?? 1));
  if (build != null && buildProblem(build, playerTechs(state, seat), state)) throw new Error(buildProblem(build, playerTechs(state, seat), state));
  if (build != null && UNIT_TYPES[build]?.naval && cityHarbor(state, cityId) == null) throw new Error("Boningen har ingen hamn");
  // det egna pågående byggets anspråk släpps när man byter, så det räknas som ledigt här
  const lack = build != null ? buildResourceProblem(build, cityResourceBalance(state, withoutBuildClaim(city), playerTechs(state, seat))) : null;
  if (lack) throw new Error(lack);
  const full = UNIT_TYPES[build] && city.build !== build ? unitRoomProblem(state, city) : null;
  if (full) throw new Error(full);
  // byter man eller avbryter ett pågående bygge går produktionen förlorad och nästa bygge börjar från noll
  // (Gustafs beslut 2026-12-05); väljer man något när boningen inte bygger något finns produktionen kvar. Regelversion 104: hälften
  // ligger kvar på det man lämnade (cityAfterSwitch)
  const reset = city.build != null && city.build !== (build ?? null);
  // regelversion 15 (Gustafs önskemål 2026-12-12): resursen bygget kräver tas i anspråk direkt (city.buildClaim) och blir
  // ledig igen om bygget byts eller avbryts; när bygget är klart tar enheten eller byggnaden över anspråket
  const claim = build != null && rulesAtLeast(state, 15) ? buildInfo(build)?.needs ?? null : null;
  const cities = state.cities.map(c => (c.id === cityId ? { ...cityAfterSwitch(withoutBuildClaim(c), build, state.rulesVersion ?? 1),
    ...(claim ? { buildClaim: claim } : {}) } : c));
  return { state: { ...state, cities }, event: { type: "set_build", seat, payload: { cityId, build: build ?? null, ...(reset ? { reset: true } : {}) } } };
}

// Hur många gånger ägaren ska avsluta sin tur innan bygget är klart (1 = när turen avslutas
// nu), eller null om boningen inte bygger något eller aldrig blir klar (ingen produktion).
export function buildTurnsLeft(map, city, speed = 1, blocked = null, resources = null, rules = 1, loose = 0) {
  if (!city.build || isProject(city.build)) return null;   // ett projekt blir aldrig klart
  const missing = REPAIRS[city.build] && rules >= REPAIR_STEP_RULES ? repairLeft(city) : buildCost(city.build, rules) - (city.production ?? 0);
  const per = cityYields(map, city, speed, resources, blocked, rules, loose).production;
  const wait = wallWaits(city, city.build, rules) ? 1 : 0;   // reparationen står still en runda efter ett anfall
  if (missing <= per) return 1 + wait;
  return per > 0 ? Math.ceil(missing / per) + wait : null;
}

// Var en ny enhet ställs: på boningens ruta om det finns plats, annars på en ruta inom
// boningens område som går att gå på, utan fiender och utan en egen enhet av samma slag.
// Ger { q, r } eller null om allt är fullt.
function harborSpot(state, city) {
  const i = cityHarbor(state, city.id);
  if (i == null) return null;
  const grid = gridOf(state.map);
  if (state.units.some(u => grid.index(u.q, u.r) === i && (u.owner !== city.owner || (!UNIT_TYPES[u.type]?.civilian && !u.aboard)))) return null;
  return grid.coord(i);
}
function placeForNewUnit(state, city, type) {
  const grid = gridOf(state.map);
  const civilian = !!UNIT_TYPES[type].civilian;
  const free = i => isPassable(state.map.terrain[i]) && !state.units.some(u => grid.index(u.q, u.r) === i
    && (u.owner !== city.owner || !!UNIT_TYPES[u.type]?.civilian === civilian));
  const i = cityTerritory(state.map, city).find(free);
  return i === undefined ? null : grid.coord(i);
}

// Rensar ett namn som spelaren skrivit: inga styrtecken, enkla mellanslag, högst CITY_NAME_MAX tecken
export function cleanCityName(name) {
  return [...String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").replace(/\s+/g, " ").trim()]
    .slice(0, CITY_NAME_MAX).join("").trim();
}

// Spelaren döper om en egen boning (på sin tur). Namnet får inte vara upptaget av en annan boning.
export function renameCity(state, seat, cityId, name) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const city = state.cities.find(c => c.id === cityId);
  if (!city || city.owner !== seat) throw new Error("Det är inte din boning");
  const clean = cleanCityName(name);
  if (!clean) throw new Error("Skriv ett namn");
  if (state.cities.some(c => c.id !== cityId && c.name.toLowerCase() === clean.toLowerCase())) throw new Error(`Det finns redan en boning som heter ${clean}`);
  const cities = state.cities.map(c => (c.id === cityId ? { ...c, name: clean } : c));
  return { state: { ...state, cities }, event: { type: "rename_city", seat, payload: { cityId, from: city.name, name: clean } } };
}

export const maxMoves = u => (UNIT_TYPES[u.type]?.moves ?? 1) + gearBonus(u, "moves");
// Hälsa: högsta hälsan, enhetens egen om den har en (unit.maxHp, galären från regelversion 85), annars typens (null för civila), och enhetens nuvarande (full om den saknas)
export const maxHp = u => u.maxHp ?? UNIT_TYPES[u.type]?.maxHp ?? null;
export const unitHp = u => (maxHp(u) == null ? null : Math.min(u.hp ?? maxHp(u), maxHp(u)));
// Läkning per runda för en figur som inte rört sig eller anfallit (Gustafs beslut)
// Läkning (Gustafs beslut 2026-12-05): +3 på en egen boning, +2 inom egen gräns, +1 utanför men bara förskansad
export const HEAL = 1, HEAL_HOME = 2, HEAL_CITY = 3;
// regelversion 4 (Gustafs önskemål 2026-12-10): +2 på en egen boning, +1 inom egen gräns (förskansad utanför: HEAL som förut)
export const HEAL_HOME_4 = 1, HEAL_CITY_4 = 2;
export const healAmounts = state => (rulesAtLeast(state, 4) ? { city: HEAL_CITY_4, home: HEAL_HOME_4 } : { city: HEAL_CITY, home: HEAL_HOME });
// En ny enhet av en typ, med full förflyttning och hälsa
export const newUnit = (id, owner, type, q, r, rules = 1) => {
  const own = rules >= 85 ? UNIT_TYPES[type].maxHp85 : null, hp = own ?? UNIT_TYPES[type].maxHp;
  return { id, owner, type, q, r, mp: UNIT_TYPES[type].moves, ...(hp ? { hp } : {}), ...(own ? { maxHp: own } : {}) };
};
export const movesLeft = u => (u.mp ?? maxMoves(u));

// Skapar världen när spelet startar, för de spelare som tagit plats i lobbyn.
// Provar nya kartor tills alla får en bra startplats, och lottar vem som får vilken plats.
// `seed` styr kartan och lottningen och får aldrig skickas till spelarna (då kan de räkna
// fram hela världen). `decoSalt` är ett separat slumptal för utseendet (träd, stenar) som får skickas.
// civs: vald civilisation per plats (unika), eller tom.
/** @param {{ settings: { shape: string, size: string, players: number }, seed: number, decoSalt?: number, civs?: string[] }} opts */
// bots: platserna som datorn spelar (state.bots, Gustafs beslut 2026-12-25; bot.js). Reglerna är desamma för dem, så ingen ny regelversion
export const isBot = (state, seat) => !!state?.bots?.includes(seat);
export function createGame({ settings, seed, decoSalt = 1, civs = [], bots = [] }) {
  checkSettings(settings);
  const { shape, size, players, speed = DEFAULT_SPEED, tempo } = settings;
  if (civs.length && (civs.length !== players || civs.some(c => !CIVS[c]) || new Set(civs).size !== players))
    throw new Error("Alla spelare måste ha var sin civilisation");

  let map = null, starts = null;
  for (let attempt = 0; attempt < 60 && !starts; attempt++) {
    map = generateMap({ seed: ((seed >>> 0) + attempt * 104729) >>> 0, shape, size });
    // räcker inte avståndet efter 30 kartor godtas en ruta mindre, och sedan ännu en var sjätte karta: ett spel ska alltid gå att starta
    starts = findStartPositions(map, players, map.seed, Math.max(0, Math.ceil((attempt - 29) / 6)));
  }
  if (!starts) throw new Error("Kunde inte placera spelarna på kartan");

  // Slumpa vilken startplats varje spelare får
  const rng = makeRng((seed ^ 0x2f6b1d3) >>> 0);
  for (let i = starts.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [starts[i], starts[j]] = [starts[j], starts[i]];
  }

  const grid = gridOf(map);
  const units = [];
  let nextId = 1;
  starts.forEach((s, seat) => {
    // bosättaren på startrutan, två krigare på de två bästa grannrutorna (lättast att gå på, sedan bäst mark)
    // (Gustafs önskemål 2026-12-12: två krigare; förut en). Bara en passerbar granne: båda krigarna där.
    units.push(newUnit(nextId++, seat, "settler", s.q, s.r));
    const best = grid.neighbors(grid.index(s.q, s.r))
      .filter(n => n.j !== undefined && isPassable(map.terrain[n.j]))
      .map(n => ({ ...grid.coord(n.j), t: map.terrain[n.j] }))
      .sort((a, b) => moveCost(a.t) - moveCost(b.t) || terrainInfo(b.t).startValue - terrainInfo(a.t).startValue);
    for (const k of [0, 1]) { const at = best[k] ?? best[0]; units.push(newUnit(nextId++, seat, "warrior", at.q, at.r)); }
  });

  const state = {
    rulesVersion: RULES_VERSION,
    // speltempot följer med in i spelet (rättat 2026-12-18: det försvann när spelet startade)
    settings: { shape, size, players, speed, ...(tempo ? { tempo } : {}) },
    map,
    decoSalt: decoSalt >>> 0,
    researchSalt: Math.floor(rng() * 4294967296) >>> 0,   // slumpen för forskningsvalen (hemlig, researchOffer)
    amountSalt: Math.floor(makeRng((seed ^ 0x51ed27a3) >>> 0)() * 4294967296) >>> 0,   // resursmängderna (hemlig, resourceAmount)
    civs: civs.length ? [...civs] : undefined,
    ...(bots.length ? { bots: [...bots] } : {}),
    turn: 1,
    currentSeat: 0,
    nextId,
    units,
    cities: [],
    improvements: {},                 // { rutindex: resurs } – rutor som en arbetare förädlat (för en resurs)
    improvedFor: {},                  // { rutindex: boningens id } – boningen som får resursen (arbetarens hemboning)
    roads: {},                        // { rutindex: 1 } – rutor med väg
    techs: starts.map(() => [...startTechs(RULES_VERSION)]),   // per spelare: teknologier (techs.js)
    research: starts.map(() => ({ tech: null, points: 0 })),   // per spelare: vad man forskar på och insamlad forskning
    explored: starts.map(() => []),   // per spelare: index för rutor man sett
  };
  starts.forEach((_, seat) => { state.explored[seat] = [...visibleTiles(state, seat)].sort((a, b) => a - b); });
  return state;
}

// Inställningar från "Nytt spel": form, storlek, antal platser i lobbyn och hastighet
export function checkSettings({ shape, size, players, speed = DEFAULT_SPEED, tempo }) {
  if (tempo !== undefined && !GAME_TEMPOS[tempo]) throw new Error("Ogiltigt turtempo");
  if (!MAP_SHAPES[shape] || !MAP_SIZES[size] || !PLAYER_COUNTS.includes(players) || !GAME_SPEEDS[speed]) throw new Error("Ogiltiga inställningar");
  if (!shapeFits(shape, size)) throw new Error("Kontinenter kräver kartstorleken mellan eller stor");
  if (players > MAP_SIZES[size].maxPlayers) throw new Error(`Kartan rymmer högst ${MAP_SIZES[size].maxPlayers} spelare`);
  if (!GAME_SPEEDS[speed].available) throw new Error(`Hastigheten ${GAME_SPEEDS[speed].name} går inte att välja än`);
}

// Rutor som spelaren ser just nu (index i kartans terrain-lista)
// ---- Relationer mellan civilisationer (Gustafs beslut 2026-12-04) ----
// Fem stadier, från sämst till bäst; alla börjar på neutral. Vad som flyttar mellan stadierna och vad
// de innebär bestäms senare. Relationen gäller ett par spelare och är densamma åt båda hållen:
// state.relations = { "a-b": stadium } (a < b; saknas paret är det neutral). Spelare som har
// upptäckt varandra: state.met[seat] = [andra platser]. Att upptäcka är ömsesidigt: så fort någon av
// två spelare ser en enhet eller boning som tillhör den andra har båda träffats (updateContacts,
// körs av servern efter varje drag).
export const RELATIONS = ["war", "hostile", "neutral", "friendly", "allied"];
export const RELATION_NAMES = { war: "Krig", hostile: "Fientlig", neutral: "Neutral", friendly: "Vänlig", allied: "Allierade" };
export const START_RELATION = "neutral";
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const relationBetween = (state, a, b) => state.relations?.[pairKey(a, b)] ?? START_RELATION;
export const hasMet = (state, a, b) => !!state.met?.[a]?.includes(b);
// Vems gräns rutorna ligger inom: Map(rutindex -> ägarens plats)
export function borderOwners(state) {
  const out = new Map();
  for (const b of state.foreignBorders ?? []) for (const i of b.tiles) out.set(i, b.owner);   // bara i spelarens vy
  for (const c of state.cities ?? []) for (const i of cityTerritory(state.map, c)) out.set(i, c.owner);
  return out;
}
// Försämrar relationen mellan a och b till rel om den är bättre än så (blir aldrig bättre härav); de har då
// också träffats. Gustafs beslut 2026-12-04: anfall utanför den anfallnas gränser → fientlig; att gå in
// på en annan spelares område eller anfalla inom dennes gränser → krig.
// Varning före ett drag (Gustafs beslut 2026-12-05): vilka relationer draget skulle försämra. world = tillståndet
// eller spelarens vy; current(other) ger relationen nu. Ger [{ other, to }], bara där relationen blir sämre än den är
// (samma regler som applyMove och applyAttack: in i en annans gräns → krig; anfall inom den anfallnas gräns → krig,
// annars fientlig).
function relationRisks(changes, current) {
  const worst = new Map();
  for (const { other, to } of changes) if (!worst.has(other) || RELATIONS.indexOf(to) < RELATIONS.indexOf(worst.get(other))) worst.set(other, to);
  return [...worst].filter(([o, to]) => RELATIONS.indexOf(to) < RELATIONS.indexOf(current(o) ?? START_RELATION)).map(([other, to]) => ({ other, to }));
}
// path: förflyttningens rutor [[q, r], …] med startrutan först
export function moveRelationRisks(world, seat, path, current) {
  const owners = borderOwners(world), grid = gridOf(world.map);
  // regelversion 20: att gå in i någon annans boning (ta över/rasera) är krig, även med fri passage eller allians
  const [lq, lr] = path.at(-1) ?? [];
  const city = rulesAtLeast(world, 20) && lq != null ? (world.cities ?? []).find(c => c.owner !== seat && grid.index(c.q, c.r) === grid.index(lq, lr)) : null;
  return relationRisks([...path.slice(1).map(([q, r]) => owners.get(grid.index(q, r)))
    .filter(o => o != null && o !== seat && !hasPassage(world, seat, o)).map(other => ({ other, to: "war" })),
    ...(city ? [{ other: city.owner, to: "war" }] : [])], current);
}
export function attackRelationRisks(world, seat, q, r, current) {
  const grid = gridOf(world.map), i = grid.index(q, r);
  const victim = (world.units ?? []).find(u => u.owner !== seat && grid.index(u.q, u.r) === i)?.owner
    ?? (world.cities ?? []).find(c => c.owner !== seat && grid.index(c.q, c.r) === i && wallStands(world, c))?.owner   // en mur utan någon innanför
    ?? closedForts(world, seat).filter(k => k === i).map(k => fortsOf(world)[k].owner)[0];   // eller en tom fästning (regelversion 101)
  if (victim == null) return [];
  return relationRisks([{ other: victim, to: borderOwners(world).get(i) === victim ? "war" : "hostile" }], current);
}
// Rykte (Gustafs önskemål 2026-12-25): titlar som en civilisation får av det den gör och som alla som har mött den ser i dialogen.
// state.reputation = { plats: [id, …] }, varje titel en gång. Påverkar inga regler, så alla spel har det (ingen ny regelversion).
//   traitor   har anfallit en enhet som tillhör en allierad (applyAttack i combat.js)
export const REPUTATIONS = { traitor: "Förrädare" };
export const REPUTATION_WHY = { traitor: "Angrep en allierad." };   // bakom titelns infosymbol
export const reputationOf = (state, seat) => state.reputation?.[seat] ?? [];
export const addReputation = (state, seat, id) => (reputationOf(state, seat).includes(id) ? state
  : { ...state, reputation: { ...(state.reputation ?? {}), [seat]: [...reputationOf(state, seat), id] } });
export function worsenRelation(state, a, b, rel) {
  if (a === b || a == null || b == null) return state;
  const cur = relationBetween(state, a, b);
  const met = Array.from({ length: state.settings.players }, (_, s) => [...(state.met?.[s] ?? [])]);
  if (!met[a].includes(b)) met[a].push(b);
  if (!met[b].includes(a)) met[b].push(a);
  const next = { ...state, met: met.map(m => m.sort((x, y) => x - y)) };
  if (RELATIONS.indexOf(rel) >= RELATIONS.indexOf(cur)) return next;
  const out = dropPassage({ ...next, relations: { ...(state.relations ?? {}), [pairKey(a, b)]: rel } }, a, b, rel);
  return rel === "war" ? addCalls(out, a, b) : out;
}
// Allianskallelse (Gustafs önskemål 2026-12-11, ersätter att kriget spreds av sig självt): hamnar a och b i krig får a:s
// allierade (och b:s) en fråga när deras tur börjar – hedra alliansen och förklara krig mot den andra sidan, eller avstå.
// state.calls = [{ id, to, ally, enemy }]. Frågan gäller bara så länge to och ally är allierade, ally och enemy är i krig
// och to varken är i krig eller allierad med enemy (Claudes val: den som är allierad med båda får ingen fråga).
export const openCalls = state => (state.calls ?? []).filter(c => relationBetween(state, c.to, c.ally) === "allied"
  && relationBetween(state, c.ally, c.enemy) === "war" && !["war", "allied"].includes(relationBetween(state, c.to, c.enemy))
  && !state.eliminated?.includes(c.enemy));
function addCalls(state, a, b) {
  let calls = openCalls(state), id = (state.calls ?? []).reduce((m, c) => Math.max(m, c.id), 0);
  for (const [ally, enemy] of [[a, b], [b, a]])
    for (let z = 0; z < (state.settings?.players ?? 0); z++) {
      if (z === a || z === b || relationBetween(state, ally, z) !== "allied") continue;
      if (["war", "allied"].includes(relationBetween(state, z, enemy)) || calls.some(c => c.to === z && c.enemy === enemy)) continue;
      calls = [...calls, { id: ++id, to: z, ally, enemy }];
    }
  return { ...state, calls };
}
// Svar på en allianskallelse (på den egna turen, måste ges innan turen avslutas): Ja = krig mot fienden (som i sin tur kallar
// på allierade); Nej = inget krig, men alliansen upphör och relationen till den allierade blir Vänlig (Gustafs önskemål 2026-12-11)
export function answerCall(state, seat, callId, accept) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const call = openCalls(state).find(c => c.id === callId && c.to === seat);
  if (!call) throw new Error("Frågan gäller inte längre");
  let next = { ...state, calls: openCalls(state).filter(c => c.id !== callId) };
  if (!accept) {
    next = { ...next, relations: { ...(next.relations ?? {}), [pairKey(seat, call.ally)]: "friendly" } };
    next = { ...next, calls: openCalls(next) };   // andra frågor från samma allians gäller inte längre
    return { state: next, event: { type: "diplomacy", seat, payload: { other: call.ally, choice: "declineCall", relation: "friendly" } } };
  }
  next = worsenRelation(next, seat, call.enemy, "war");
  return { state: next, event: { type: "diplomacy", seat, payload: { other: call.enemy, choice: "declareWar", relation: "war" } } };
}
// Fri passage (Gustafs önskemål 2026-12-11): state.passage["a>b"] = true betyder att a får flytta sina enheter inom b:s
// gräns utan att det blir krig. Inte ömsesidigt; båda måste begära. Gäller bara vid Neutral eller bättre – blir relationen
// fientlig eller krig försvinner den åt båda hållen (Claudes val).
// Allierade har fri passage hos varandra (ömsesidigt, Gustafs önskemål 2026-12-11). world: tillståndet eller spelarens vy.
export const hasPassage = (state, a, b) => !!state.passage?.[`${a}>${b}`] || relationOf(state, a, b) === "allied";
// relationen mellan a och b: ur tillståndet, eller i spelarens vy ur contacts (där a eller b är spelaren själv)
function relationOf(world, a, b) {
  if (world.relations !== undefined || !world.contacts) return relationBetween(world, a, b);
  const other = a === world.seat ? b : b === world.seat ? a : null;
  return world.contacts.find(c => c.seat === other)?.relation ?? START_RELATION;
}
// Allians (Gustafs önskemål 2026-12-11): går inte om den andra är i krig med någon man själv är allierad med, eller
// tvärtom. Ger { kind: "theirWar" | "myWar", third } eller null.
export function allianceBlock(state, a, b) {
  for (let x = 0; x < (state.settings?.players ?? 0); x++) {
    if (x === a || x === b) continue;
    if (relationBetween(state, a, x) === "allied" && relationBetween(state, b, x) === "war") return { kind: "theirWar", third: x };
    if (relationBetween(state, b, x) === "allied" && relationBetween(state, a, x) === "war") return { kind: "myWar", third: x };
  }
  return null;
}
// Pakter (Gustafs beslut 2026-12-24, regelversion 98): allians och gemensamt krig kräver att båda har teknologin.
// Ger platserna som saknar den (tom lista: det går, eller äldre regler)
export const PACTS_RULES = 98;
export const pactsMissing = (state, a, b) => (rulesAtLeast(state, PACTS_RULES) ? [a, b].filter(s => !playerTechs(state, s).includes("pacts")) : []);
const needPacts = (state, a, b) => { if (pactsMissing(state, a, b).length) throw new Error("Båda måste ha forskat fram Pakter"); };
// Vilka a kan be b förklara krig mot tillsammans: spelare båda har träffat, som ingen av dem är allierad med och som b inte redan är
// i krig med. a får redan vara i krig med dem (Gustafs val): då är det bara b som förklarar krig.
export const jointTargets = (state, a, b) => Array.from({ length: state.settings?.players ?? 0 }, (_, x) => x)
  .filter(x => x !== a && x !== b && !state.eliminated?.includes(x) && hasMet(state, a, x) && hasMet(state, b, x)
    && relationBetween(state, a, x) !== "allied" && !["war", "allied"].includes(relationBetween(state, b, x)));
function dropPassage(state, a, b, rel) {
  if (RELATIONS.indexOf(rel) >= RELATIONS.indexOf("neutral") || !state.passage) return state;
  const { [`${a}>${b}`]: _x, [`${b}>${a}`]: _y, ...rest } = state.passage;
  return { ...state, passage: rest };
}

// Återkalla fri passage (Gustafs önskemål 2026-12-12): seat tar bort others fria passage inom sin gräns. Vid Vänlig blir
// relationen Neutral (to), vid Neutral ändras den inte. others enheter inom seats gräns flyttas direkt ut (expelUnits).
function revokePassage(state, seat, other, to) {
  const { [`${other}>${seat}`]: _x, ...passage } = state.passage ?? {};
  const next = { ...state, passage, ...(to ? { relations: { ...(state.relations ?? {}), [pairKey(seat, other)]: to } } : {}) };
  return expelUnits(next, seat, u => u.owner === other);
}
// Flyttar andra spelares enheter som står inom seats gräns (bara på rutorna tiles, om de ges) och som who(enhet) väljer
// till närmaste ruta utanför där de kan stå: inte inom seats gräns, inte inom en annan gräns de saknar passage till, inte
// på en annans boning eller enhet. Förskansning och arbete avbryts. Finns ingen sådan ruta står enheten kvar.
function expelUnits(state, seat, who, tiles = null) {
  const grid = gridOf(state.map), owners = borderOwners(state);
  const cities = new Set((state.cities ?? []).map(c => grid.index(c.q, c.r)));
  const only = tiles ? new Set(tiles) : null;
  let units = state.units, moved = new Set();
  for (const unit of state.units) {
    const at = grid.index(unit.q, unit.r);
    if (unit.owner === seat || owners.get(at) !== seat || (only && !only.has(at)) || !who(unit)) continue;
    const civilian = !!UNIT_TYPES[unit.type]?.civilian;
    const free = i => {
      const o = owners.get(i);
      if (o === seat || (o != null && o !== unit.owner && !hasPassage(state, unit.owner, o))) return false;
      if (unitMoveCost(state, unit, i) == null || cities.has(i)) return false;
      return !units.some(u => u.id !== unit.id && grid.index(u.q, u.r) === i && (u.owner !== unit.owner || !!UNIT_TYPES[u.type]?.civilian === civilian));
    };
    // närmaste först: bredden först ut från enheten över alla rutor
    const seen = new Set([at]);
    let ring = [at], target = null;
    while (ring.length && target == null) {
      const nextRing = [];
      for (const i of ring) for (const { j } of grid.neighbors(i)) if (j !== undefined && !seen.has(j)) { seen.add(j); nextRing.push(j); }
      target = nextRing.find(free) ?? null;
      ring = nextRing;
    }
    if (target == null) continue;
    const { work: _w, fortify: _f, ...rest } = unit;
    units = units.map(u => (u.id === unit.id ? { ...rest, ...grid.coord(target) } : u));
    moved.add(unit.owner);
  }
  if (!moved.size) return state;
  const next = { ...state, units };
  if (state.explored) next.explored = state.explored.map((e, s) => {
    if (!moved.has(s)) return e;
    const explored = new Set(e);
    for (const i of visibleTiles(next, s)) explored.add(i);
    return [...explored].sort((a, b) => a - b);
  });
  return next;
}
// Ny gräns (regelversion 11, Gustafs önskemål 2026-12-12): anlägger eller utökar seat sin gräns så att en annan spelares
// enhet hamnar inom den flyttas enheten ut, om spelaren inte har fri passage hos seat. Claudes val: inte vid krig.
const expelFromNewBorder = (state, seat, tiles) => !rulesAtLeast(state, 11) ? state
  : expelUnits(state, seat, u => !hasPassage(state, u.owner, seat) && relationBetween(state, seat, u.owner) !== "war", tiles);

// Diplomati (Gustafs beslut 2026-12-04): ingen chatt, bara val i dialogrutan, och vilka val som finns beror
// på relationen. Fylls på över tid. to: relationen valet leder till.
// joint: gäller en tredje spelare (third); accepteras det är båda i krig med den direkt (regelversion 98, Gustafs beslut 2026-12-24)
const JOINT_WAR = { id: "requestWar", name: "Förklara krig tillsammans", to: null, ask: true, joint: true };
export const DIPLOMACY = {
  neutral: [
    { id: "compliment", name: "Komplimang", to: "friendly" },   // som förolämpningen men åt andra hållet (Gustafs önskemål 2026-12-11)
    // fri passage: accepteras den får den som begär gå inom den andras gräns (passage, se hasPassage), och relationen blir Vänlig
    { id: "requestPassage", name: "Begär fri passage", to: null, passage: true, ask: true },
    { id: "revokePassage", name: "Återkalla fri passage", to: null, revoke: true },   // se revokePassage
    { id: "insult", name: "Förolämpning", to: "hostile" },
    { id: "declareWar", name: "Förklara krig", to: "war" },
  ],
  // ask: den andra spelaren måste acceptera (en begäran, state.proposals)
  hostile: [
    { id: "requestPeace", name: "Begär slut på fientligheter", to: "neutral", ask: true },
    { id: "declareWar", name: "Förklara krig", to: "war" },
  ],
  // krig: bara en begäran om fred, som leder till neutral (Gustafs beslut 2026-12-04)
  war: [
    { id: "makePeace", name: "Begär fred", to: "neutral", ask: true },
  ],
  friendly: [
    { id: "requestPassage", name: "Begär fri passage", to: null, passage: true, ask: true },
    { id: "requestAlliance", name: "Begär allians", to: "allied", ask: true, alliance: true },   // allianceBlock
    JOINT_WAR,
    { id: "revokePassage", name: "Återkalla fri passage", to: "neutral", revoke: true },   // Vänlig → Neutral
    // avbryt vänligheten på egen hand: relationen blir Neutral (Gustafs önskemål 2026-12-14)
    { id: "endFriendship", name: "Avbryt vänlighet", to: "neutral" },
  ],
  // avsluta alliansen på egen hand: relationen blir Vänlig (Gustafs önskemål 2026-12-11)
  allied: [
    JOINT_WAR,
    { id: "endAlliance", name: "Avsluta allians", to: "friendly" },
  ],
};
// world och seat/other (valfria): utan fri passage som man redan har
// återkalla: bara när den andra har fri passage hos en genom en accepterad begäran (inte genom alliansen)
// Ensidiga val (inte begäran eller återkallelse) börjar från regelversion 26 gälla när den som valde avslutar sin tur
// (state.pendingDiplomacy, endTurn; Gustafs beslut 2026-12-14): den andra ser den nya relationen på sin tur, den som
// valde på sin nästa. Medan valet väntar finns inga andra val mot samma spelare.
// Återkallad fri passage likaså (Gustafs beslut 2026-12-14): enheterna flyttas ut när den som återkallade avslutar sin tur.
export const diplomacyDelayed = (choice, world) => !!choice && rulesAtLeast(world, 26) && !choice.ask && !choice.passage;
export const pendingDiplomacy = (world, a, b) => (world?.pendingDiplomacy ?? [])
  .find(d => (d.from === a && d.to === b) || (d.from === b && d.to === a)) ?? null;
export const diplomacyChoices = (relation, world = null, seat = null, other = null) =>
  (DIPLOMACY[relation] ?? []).filter(c => !(world && pendingDiplomacy(world, seat, other)?.from === seat)
    && !(c.passage && world && hasPassage(world, seat, other))
    && !(c.joint && !(world && rulesAtLeast(world, PACTS_RULES)))
    && !(c.revoke && !(world && world.passage?.[`${other}>${seat}`])));
export const diplomacyChoice = id => Object.values(DIPLOMACY).flat().find(c => c.id === id) ?? null;
// Begäran som väntar på svar: state.proposals = [{ id, from, to, choice, at }] (at: relationen när den gjordes;
// ändras relationen på annat sätt gäller begäran inte längre)
// (gemensamt krig: inte heller om den tredje inte längre går att förklara krig)
export const openProposals = state => (state.proposals ?? []).filter(p => relationBetween(state, p.from, p.to) === p.at
  && (p.third == null || jointTargets(state, p.from, p.to).includes(p.third)));
export function applyDiplomacy(state, seat, other, choiceId, third = null) {   // third: den tredje spelaren vid gemensamt krig
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (other === seat || !hasMet(state, seat, other)) throw new Error("Ni har inte träffats");
  const relation = relationBetween(state, seat, other);
  const choice = diplomacyChoices(relation, state, seat, other).find(c => c.id === choiceId);
  if (!choice) throw new Error("Det valet finns inte just nu");
  if (choice.alliance || choice.joint) needPacts(state, seat, other);
  if (choice.joint && !jointTargets(state, seat, other).includes(third)) throw new Error("Ni kan inte förklara den spelaren krig tillsammans");
  if (choice.alliance && allianceBlock(state, seat, other)) throw new Error("Allians går inte: någon av er är i krig med den andras allierade");
  if (choice.ask) {
    if (openProposals(state).some(p => p.from === seat && p.to === other && p.choice === choice.id)) throw new Error("Begäran väntar redan på svar");
    const id = (state.proposals ?? []).reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const proposals = [...openProposals(state), { id, from: seat, to: other, choice: choice.id, at: relation, ...(choice.joint ? { third } : {}) }];
    return { state: { ...state, proposals }, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, proposal: id, ...(choice.joint ? { third } : {}) } } };
  }
  if (diplomacyDelayed(choice, state)) {   // gäller när seat avslutar sin tur (endTurn); den andra får beskedet då
    // rel: relationen valet leder till (samma id kan leda olika långt beroende på relationen, t.ex. Återkalla fri passage)
    const pendingDiplomacy = [...(state.pendingDiplomacy ?? []), { from: seat, to: other, choice: choice.id, at: relation, rel: choice.to ?? null }];
    return { state: { ...state, pendingDiplomacy }, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: choice.to ?? relation } } };
  }
  if (choice.revoke) {
    const next = revokePassage(state, seat, other, choice.to);
    return { state: next, event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: relationBetween(next, seat, other) } } };
  }
  return { state: setRelation(state, seat, other, choice.to), event: { type: "diplomacy", seat, payload: { other, choice: choice.id, relation: choice.to } } };
}
// Ny relation från ett ensidigt val: fri passage försvinner vid fientlig relation och krig; vid krig får allierade frågan
// om de hedrar alliansen
function setRelation(state, seat, other, to) {
  const set = dropPassage({ ...state, relations: { ...(state.relations ?? {}), [pairKey(seat, other)]: to } }, seat, other, to);
  return to === "war" ? addCalls(set, seat, other) : set;
}
// Svar på begäran om gemensamt krig: Ja = båda är i krig med den tredje direkt, och bådas och den tredjes allierade får frågan om de hedrar
// alliansen (inte de två själva, de är redan i krig). Nej = inget händer, relationen är oförändrad (Claudes val).
function respondJointWar(state, seat, p, accept) {
  let next = { ...state, proposals: openProposals(state).filter(x => x.id !== p.id) };
  if (accept) {
    const joining = [p.from, p.to].filter(s => relationBetween(state, s, p.third) !== "war");
    for (const s of joining) next = dropPassage({ ...next, relations: { ...(next.relations ?? {}), [pairKey(s, p.third)]: "war" } }, s, p.third, "war");
    for (const s of joining) next = addCalls(next, s, p.third);
  }
  return { state: next, event: { type: "diplomacy", seat, payload: { other: p.from, choice: p.choice, answer: accept ? "accepted" : "declined", relation: p.at, third: p.third } } };
}
// Svar på en begäran (på den egnas tur): accepteras den blir relationen vad valet leder till
export function respondProposal(state, seat, proposalId, accept) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const p = openProposals(state).find(x => x.id === proposalId && x.to === seat);
  if (!p) throw new Error("Begäran gäller inte längre");
  const choice = diplomacyChoice(p.choice);
  if (accept && (choice.alliance || choice.joint)) needPacts(state, p.from, p.to);
  if (choice.joint) return respondJointWar(state, seat, p, accept);
  if (accept && choice.alliance && allianceBlock(state, p.from, p.to)) throw new Error("Allians går inte: någon av er är i krig med den andras allierade");
  // accepterad fri passage vid Neutral gör relationen Vänlig (Gustafs önskemål 2026-12-11)
  const to = choice.passage ? (p.at === "neutral" ? "friendly" : null) : choice.to;
  // avböjd fri passage vid Vänlig: relationen blir Neutral (regelversion 14, Gustafs önskemål 2026-12-12)
  const declineTo = !accept && choice.passage && p.at === "friendly" && rulesAtLeast(state, 14) ? "neutral" : null;
  const relation = accept && to ? to : declineTo ?? p.at;
  const next = { ...state, proposals: openProposals(state).filter(x => x.id !== proposalId),
    ...((accept && to) || declineTo ? { relations: { ...(state.relations ?? {}), [pairKey(p.from, p.to)]: relation } } : {}),
    // fri passage: den som begärde får gå inom den andras gräns
    ...(accept && choice.passage ? { passage: { ...(state.passage ?? {}), [`${p.from}>${p.to}`]: true } } : {}) };
  return { state: next, event: { type: "diplomacy", seat, payload: { other: p.from, choice: p.choice, answer: accept ? "accepted" : "declined", relation } } };
}

export function updateContacts(state) {
  const players = state.settings.players;
  const met = Array.from({ length: players }, (_, s) => [...(state.met?.[s] ?? [])]);
  let changed = false;
  for (let s = 0; s < players; s++) {
    const vis = visibleTiles(state, s), grid = gridOf(state.map);
    for (const o of [...state.units, ...state.cities]) {
      if (o.owner === s || met[s].includes(o.owner) || !vis.has(grid.index(o.q, o.r))) continue;
      met[s].push(o.owner);
      if (!met[o.owner].includes(s)) met[o.owner].push(s);
      changed = true;
    }
  }
  return changed ? { ...state, met: met.map(m => [...m].sort((a, b) => a - b)) } : state;
}

export function visibleTiles(state, seat) {
  const grid = gridOf(state.map);
  const seen = new Set();
  const unitRange = rulesAtLeast(state, 49) ? UNIT_SIGHT : SIGHT;   // pjäser ser 2 rutor från regelversion 49
  for (const o of state.units) if (o.owner === seat) for (const i of tilesWithin(grid, o, unitRange)) seen.add(i);
  for (const o of state.cities) if (o.owner === seat) for (const i of tilesWithin(grid, o, SIGHT)) seen.add(i);
  return seen;
}
// Rutorna inom radien runt en ruta, sparade per rutnät: sikten räknas för alla spelare i varje drag (2026-12-25, för datorspelarnas turer)
const discs = new WeakMap();
function tilesWithin(grid, center, radius) {
  if (!discs.has(grid)) discs.set(grid, new Map());
  const known = discs.get(grid), id = grid.index(center.q, center.r) * 10 + radius;
  if (!known.has(id)) known.set(id, grid.indices().filter(i => grid.dist(center, grid.coord(i)) <= radius));
  return known.get(id);
}

// Det en spelare får se av partiet: utforskad terräng (övrigt är null), enheter och
// städer inom synhåll. Ingen seed. Det här är vad servern skickar till webbläsaren.
export function playerView(state, seat) {
  const visible = visibleTiles(state, seat);
  const explored = new Set(state.explored[seat]);
  for (const i of visible) explored.add(i);
  const grid = gridOf(state.map);
  const seen = o => visible.has(grid.index(o.q, o.r));
  // kartans form (rektangel som går runt, eller äldre sexhörning)
  const shape = state.map.width ? { width: state.map.width, height: state.map.height, wrapX: !!state.map.wrapX } : { radius: state.map.radius };
  return {
    rulesVersion: state.rulesVersion,
    seat,
    turn: state.turn,
    currentSeat: state.currentSeat,
    settings: state.settings,
    map: {
      ...shape,
      mapVersion: state.map.mapVersion,
      terrain: state.map.terrain.map((t, i) => (explored.has(i) ? t : null)),
      rivers: Object.fromEntries(Object.entries(state.map.rivers ?? {}).filter(([i]) => explored.has(Number(i)))),
      // resurser på utforskade rutor, utom de som kräver en teknologi spelaren inte har
      resources: Object.fromEntries(Object.entries(state.map.resources ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))),
      // förädlade rutor (som spelaren har utforskat och vars resurs spelaren ser)
      improvements: Object.fromEntries(Object.entries(state.improvements ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))),
      // hur mycket varje utvunnen ruta ger (regelversion 38; syns först när rutan utvinns)
      ...(rulesAtLeast(state, 38) ? { amounts: Object.fromEntries(Object.entries(state.improvements ?? {})
        .filter(([i, r]) => explored.has(Number(i)) && resourceVisible(r, playerTechs(state, seat)))
        .map(([i, r]) => [i, resourceAmount(state, Number(i), r)])) } : {}),
      // vilken av spelarens egna boningar en förädlad ruta ger sin resurs till (andras syns inte)
      improvedFor: Object.fromEntries(Object.entries(state.improvedFor ?? {})
        .filter(([, c]) => state.cities.some(x => x.id === c && x.owner === seat))),
      // vems en förädlad ruta är (andra spelares; behövs för att kunna förstöra den och varna, Gustafs beslut 2026-12-05)
      improvementOwners: Object.fromEntries(Object.keys(state.improvements ?? {})
        .filter(i => explored.has(Number(i)) && resourceVisible(state.improvements[i], playerTechs(state, seat)))
        .map(i => [i, improvementOwner(state, Number(i))]).filter(([, o]) => o != null && o !== seat)),
      // vägar på utforskade rutor (vem som byggt dem syns inte)
      roads: Object.fromEntries(Object.entries(state.roads ?? {}).filter(([i]) => explored.has(Number(i)))),
      // ruiner efter förstörda förädlingar på utforskade rutor
      pillaged: Object.fromEntries(Object.entries(state.pillaged ?? {}).filter(([i]) => explored.has(Number(i)))),
      // lämningar efter förstörda fästningar och broar på utforskade rutor
      wrecks: Object.fromEntries(Object.entries(state.wrecks ?? {}).filter(([i]) => explored.has(Number(i)))),
      // hamnar på utforskade rutor, med ägaren (boningens ägare); pick: ägaren har inte valt sida än, då ritas hamnen inte för någon
      harbors: Object.fromEntries(Object.entries(state.harbors ?? {}).filter(([i]) => explored.has(Number(i)))
        .map(([i, h]) => [i, { ...(harborOwner(state, Number(i)) === seat ? { owner: seat, city: h.city } : { owner: harborOwner(state, Number(i)) }),
          ...(h.pick && harborShores(state, Number(i)).size > 1 ? { pick: true } : {}),
          ...(h.shore != null ? { shore: h.shore } : {}) }])),
      // träfästningar på utforskade rutor (hemboningen bara för egna, för resursanspråket)
      forts: Object.fromEntries(Object.entries(state.forts ?? {}).filter(([i]) => explored.has(Number(i)))
        .map(([i, f]) => [i, f.owner === seat ? f : { owner: f.owner, ...(f.kind ? { kind: f.kind } : {}), ...(f.hp != null ? { hp: f.hp } : {}) }])),   // hälsan också, som murens   // slaget syns för alla
      // broar: egna med anspråket (för resursen), andras på utforskade rutor bara med ägaren (för varningen om relationen)
      bridges: Object.fromEntries(Object.entries(state.bridges ?? {}).filter(([i, b]) => b.owner === seat || explored.has(Number(i)))
        .map(([i, b]) => [i, b.owner === seat ? b : { owner: b.owner, ...(b.kind ? { kind: b.kind } : {}) }])),   // slaget syns för alla
    },
    decoSalt: state.decoSalt,
    civs: state.civs,
    ...(state.bots?.length ? { bots: state.bots } : {}),   // platserna som datorn spelar
    ...(reputationOf(state, seat).length ? { reputation: reputationOf(state, seat) } : {}),   // det egna ryktet
    // civilisationer spelaren har upptäckt och relationen till dem
    contacts: (state.met?.[seat] ?? []).map(s => ({ seat: s, relation: relationBetween(state, seat, s), ...(state.eliminated?.includes(s) ? { out: true } : {}),
      ...(reputationOf(state, s).length ? { reputation: reputationOf(state, s) } : {}),   // titlarna i deras rykte
      // varför allians inte går (bara vid Vänlig)
      ...(relationBetween(state, seat, s) === "friendly" && allianceBlock(state, seat, s) ? { allianceBlock: allianceBlock(state, seat, s) } : {}),
      // Pakter (regelversion 98): vilka av de två som saknar den, och vilka de kan förklara krig tillsammans
      ...(rulesAtLeast(state, PACTS_RULES) && ["friendly", "allied"].includes(relationBetween(state, seat, s))
        ? { pactsMissing: pactsMissing(state, seat, s), jointTargets: jointTargets(state, seat, s) } : {}),
      // deras relation med de andra civilisationer spelaren har mött (Gustafs önskemål 2026-12-14); null = de har inte mötts
      others: (state.met?.[seat] ?? []).filter(t => t !== s && !state.eliminated?.includes(t))
        .map(t => ({ seat: t, relation: (state.met?.[s] ?? []).includes(t) ? relationBetween(state, s, t) : null })) })),
    // egna boningar utan förbindelse med sätet (id); räknas här eftersom floden kan gå genom outforskad mark
    ...(rulesAtLeast(state, BUREAUCRACY_RULES) ? { loose: looseCities(state, seat) } : {}),
    ...(rulesAtLeast(state, TRADE_RULES) ? { links: cityLinks(state, seat) } : {}),   // vilka egna boningar som kan handla
    eliminated: state.eliminated ?? [],   // spelare som är ute (har förlorat alla boningar)
    resigned: state.resigned ?? [],       // av dem: de som gett upp
    kick: kickVotesFor(state, seat),      // omröstningar om att kicka en spelare
    ...(state.winner != null ? { winner: state.winner } : {}),   // den som vunnit (bara en spelare kvar)
    // intagen boning där spelaren ska välja att ta över eller rasera (efter en vunnen närstrid)
    ...(state.pendingCapture?.seat === seat ? { pendingCapture: (({ q, r }) => ({ q, r }))(gridOf(state.map).coord(state.pendingCapture.tile)) } : {}),
    // val som väntar på att få effekt (avbruten vänlighet) och som rör spelaren
    pendingDiplomacy: (state.pendingDiplomacy ?? []).filter(d => d.from === seat || d.to === seat),
    // begäran till och från spelaren som väntar på svar
    proposals: openProposals(state).filter(p => p.from === seat || p.to === seat).map(({ id, from, to, choice, third }) => ({ id, from, to, choice, ...(third != null ? { third } : {}) })),
    // allianskallelser till spelaren (hedra alliansen?)
    calls: openCalls(state).filter(c => c.to === seat),
    // fri passage där spelaren är med (åt något håll)
    passage: Object.fromEntries(Object.entries(state.passage ?? {}).filter(([k]) => k.split(">").map(Number).includes(seat))),
    visible: [...visible].sort((a, b) => a - b),
    techs: playerTechs(state, seat),
    // varje spelares era (för boningarnas utseende, Gustafs önskemål 2026-12-15)
    eras: (state.techs ?? []).map((_, s) => playerEra(playerTechs(state, s), state.rulesVersion ?? 1)),
    research: playerResearch(state, seat),
    researchOptions: researchOffer(state, seat),   // de slumpade teknologierna spelaren kan välja mellan
    // andras enheter syns med sin hälsa (Gustafs beslut 2026-12-03), men inte hur mycket förflyttning de har kvar; en arbetare som förädlar
    // syns som arbetande (working), men inte vilken resurs det gäller; en förskansad figur syns som
    // förskansad (fortified), och en som just börjat som fortifying (dammoln)
    units: state.units.filter(seen).map(u => (u.owner === seat ? u
      : { id: u.id, owner: u.owner, type: u.type, q: u.q, r: u.r, ...(u.hp != null ? { hp: u.hp } : {}), ...(u.maxHp != null ? { maxHp: u.maxHp } : {}), ...(u.facing != null ? { facing: u.facing } : {}), ...(u.work ? { working: true } : {}),
        ...(u.aboard != null ? { aboard: u.aboard } : {}),   // står på en galärs däck (syns för alla)
        ...(u.raze ? { razing: true } : {}),   // bränner med en fackla (syns för alla som ser figuren, Gustafs önskemål 2026-12-07)
        // färdig utrustning syns för alla (yxan, hästen), men inte varifrån resursen kommer
        ...(Object.values(u.gear ?? {}).some(v => v.ready) ? { gear: Object.fromEntries(Object.entries(u.gear).filter(([, v]) => v.ready).map(([g]) => [g, { ready: true }])) } : {}),
        ...(u.fortify === "done" ? { fortified: true } : {}),
        // en figur som börjat förskansa sig syns som upptagen (dammoln), men får inte bonusen förrän den är klar (Gustafs önskemål 2026-12-06)
        ...(u.fortify === "pending" ? { fortifying: true } : {}) })),
    // ruiner efter raserade boningar, på rutor spelaren känner till
    ruins: Object.fromEntries(Object.entries(state.ruins ?? {}).filter(([i]) => explored.has(Number(i)))),
    // andras boningar syns med namn, storlek, område och byggnader (pallisaden syns på kartan), men inte vad de har samlat
    // andras boningar (och därmed gränser) syns på utforskade rutor, även i dunklet utom sikt (Gustafs beslut 2026-12-05)
    cities: state.cities.filter(c => c.owner === seat || explored.has(grid.index(c.q, c.r))).map(c => (c.owner === seat ? { ...c, name: cityLabel(state, c) }
      : { id: c.id, owner: c.owner, name: cityLabel(state, c), q: c.q, r: c.r, size: citySize(c), territory: cityTerritory(state.map, c),
        ...(isCapital(state.cities, c) ? { capital: true } : {}),
        ...(c.buildings?.length ? { buildings: c.buildings } : {}),
        ...(c.wallHp != null ? { wallHp: c.wallHp } : {}) })),   // murens hälsa syns för alla, som enheternas
    // gränser på utforskade rutor för andras boningar vars ruta spelaren inte känner till (Claudes rättelse 2026-12-10):
    // servern förklarar krig när man går in där, så varningen och gränslinjen behöver dem. Bara ägaren och rutorna.
    foreignBorders: state.cities.filter(c => c.owner !== seat && !explored.has(grid.index(c.q, c.r)))
      .map(c => ({ owner: c.owner, tiles: cityTerritory(state.map, c).filter(i => explored.has(i)) })).filter(b => b.tiles.length),
  };
}

// ---- Förflyttning ----

// Rutor en enhet kan gå till den här turen, med vägen dit.
// world = { map: { width, height, wrapX (eller radius), terrain, rivers }, units, cities } – antingen hela
// tillståndet (servern) eller spelarens vy (webbläsaren, där okänd terräng är null och bara
// synliga enheter finns).
// Regler: en ruta kostar tileMoveCost (terräng + flod); enheten får bara gå in om poängen räcker,
// utom första steget när den har alla sina poäng kvar (Gustafs beslut 2026-12-03 – annars kunde
// ingen gå in på skog eller kulle med flod, som kostar 3).
// Fiender och deras boningar stoppar; egna enheter går att passera, men på en ruta får det stå högst en militär
// och en civil enhet.
// Ger Map(rutindex -> { i, q, r, left, path: [[q, r], …] }) utan startrutan.
// Andra spelares figurer går att gå igenom om relationen inte är fientlig eller krig, men man får inte stanna på
// deras ruta (Gustafs önskemål 2026-12-06). world.relationTo(seat) ger relationen i spelarens vy; annars state.relations.
const PASSABLE_RELATION = rel => rel !== "war" && rel !== "hostile";
// Har o en kontrollzon som gäller unit? Från regelversion 74 bara om båda är skepp eller båda landenheter (Gustafs beslut 2026-12-21)
const sameZoc = (world, unit, o) => !rulesAtLeast(world, 74) || !!UNIT_TYPES[o.type]?.naval === !!UNIT_TYPES[unit.type]?.naval;
// opts.direct: ge bara det raka steget till varje granne, utan platsbyten (används när platsbytet själv prövas)
// Rutor i kontrollzonen hos spelare som unit:s ägare är fientlig eller i krig med (stridande figurers ruta och grannar;
// regelversion 8 och senare). För markeringen av förflyttningen (Gustafs önskemål 2026-12-13).
export function enemyZocTiles(world, unit) {
  const out = new Set();
  if (!rulesAtLeast(world, 8)) return out;
  const grid = gridOf(world.map);
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, unit.owner, other));
  for (const o of world.units ?? []) {
    if (o.owner === unit.owner || !fights(o) || PASSABLE_RELATION(relationTo(o.owner)) || !sameZoc(world, unit, o)) continue;
    const i = grid.index(o.q, o.r);
    for (const k of [i, ...grid.neighbors(i).map(({ j }) => j)]) if (k !== undefined) out.add(k);
  }
  return out;
}
// Regelversion 66 (Gustafs beslut 2026-12-20): förflyttningen skeppet måste ha kvar för att landsätta eller ta ombord
export const SHIP_LOAD_MOVES = 1;
// Regelversion 68 (Gustafs beslut 2026-12-20): förflyttningen landenheten måste ha kvar för att gå ombord via egen hamn
export const BOARD_MOVES = 1;
// Vilken väg till samma ruta som är bäst (Gustafs önskemål 2026-12-22): den som lämnar mest förflyttning kvar, sedan den som
// har extrasteget kvar, sedan den kortaste och sist den som följer vägen mest (onRoad: antal steg från väg till väg)
const extraLeft = s => (s.bonus || s.zoc || s.stop || !s.viaRiver ? 0 : 1);
function betterRoute(a, b) {
  if (a.left !== b.left) return a.left > b.left;
  if (extraLeft(a) !== extraLeft(b)) return extraLeft(a) > extraLeft(b);
  if (a.path.length !== b.path.length) return a.path.length < b.path.length;
  return a.onRoad > b.onRoad;
}
export function reachableTiles(world, unit, opts = {}) {
  const grid = gridOf(world.map);
  const civilian = !!UNIT_TYPES[unit.type]?.civilian;
  const occupants = new Map();
  for (const u of world.units) {
    if (u.id === unit.id) continue;
    const i = grid.index(u.q, u.r);
    if (!occupants.has(i)) occupants.set(i, []);
    occupants.get(i).push(u);
  }
  const foreignCities = new Set((world.cities ?? []).filter(c => c.owner !== unit.owner).map(c => grid.index(c.q, c.r)));
  // en mur som står stänger ute alla andra (regelversion 60); opts.ignoreWalls: när muren själv anfalls (attackProblem)
  // och en fästning som står (regelversion 101)
  const walled = new Set(opts.ignoreWalls ? [] : [...(world.cities ?? []).filter(c => c.owner !== unit.owner && wallStands(world, c)).map(c => grid.index(c.q, c.r)),
    ...closedForts(world, unit.owner)]);
  // väg till väg (en boning räknas som väg) kostar ROAD_MOVE och längs floden RIVER_MOVE (båda som ett fält),
  // annars rutans vanliga kostnad. Längs floden = rivers[från] har riktningen d mot grannen (floden rinner dit);
  // två flodrutor bredvid varandra som inte hänger ihop räknas inte.
  const cityTiles = new Set((world.cities ?? []).map(c => grid.index(c.q, c.r)));
  const roads = roadsOf(world);
  const roadLike = i => !!roads[i] || cityTiles.has(i);
  // förflyttningen hålls i exakta tredjedelar (vägsteg), utan avrundningsfel som växer
  const thirds = x => { const t = Math.round(x * 3); return Math.abs(x * 3 - t) < 1e-6 ? t / 3 : x; };
  // längs floden: som ett vanligt fält, oavsett terräng och flodens extra kostnad (Gustafs beslut 2026-12-03)
  // in på en väg från en ruta utan väg: kostar som om vägen inte fanns – rutans vanliga kostnad (skog kostar för
  // skogen); men den stoppar inte, inte heller upp på en bro (Gustafs beslut 2026-12-05)
  // ut på vattnet från land (regelversion 3, Gustafs önskemål 2026-12-10): som in på en flodruta utifrån
  const embarks = (from, to) => rulesAtLeast(world, 3) && tileMoveCost(world.map, to) == null && tileMoveCost(world.map, from) != null;
  // regelversion 77: in i en egen boning kostar som ett fält
  const ownCityTiles = rulesAtLeast(world, 77) ? new Set((world.cities ?? []).filter(c => c.owner === unit.owner).map(c => grid.index(c.q, c.r))) : new Set();
  const stepCost = (from, to, d) => (roadLike(from) && roadLike(to) ? ROAD_MOVE
    : ownCityTiles.has(to) && !naval ? Math.min(TERRAIN.field.move, (unitMoveCost(world, unit, to) ?? 1))
    : alongRiver(world.map, from, d) ? RIVER_MOVE
    : (unitMoveCost(world, unit, to) ?? 1) + (embarks(from, to) ? FEATURES.river.move ?? 0 : 0));   // ombord: som ett fält
  // en stridande figur får gå in på en annan spelares boning där ingen av dennes enheter står, som sista
  // steg (capture: ta över eller rasera, Gustafs beslut 2026-12-04); andra går inte in på andras boningar
  const military = civilian ? !!UNIT_TYPES[unit.type].siege && opts.attackAt != null : !!UNIT_TYPES[unit.type]?.strength;   // murbräckan anfaller muren men går inte in
  const relationTo = other => (world.relationTo ? world.relationTo(other) : relationBetween(world, unit.owner, other));
  // ombord (Gustafs beslut 2026-12-16): en egen galär med plats tar en enhet som går ut till den; det tar resten av
  // förflyttningen. Gäller inte andra skepp.
  const naval = !!UNIT_TYPES[unit.type]?.naval;
  const carrierAt = i => (naval ? null : (occupants.get(i) ?? []).find(o => o.owner === unit.owner && UNIT_TYPES[o.type]?.naval
    && (world.units ?? []).filter(x => x.aboard === o.id && x.id !== unit.id).length < (UNIT_TYPES[o.type].cargo ?? 0)) ?? null);
  const boards = i => tileMoveCost(world.map, i) == null && !!carrierAt(i);   // även med kanot: in på galären = ombord
  const canPass = i => {
    const t = world.map.terrain[i];
    if (t == null || (unitMoveCost(world, unit, i) == null && !boards(i)) || (foreignCities.has(i) && !military) || walled.has(i)) return false;
    return (occupants.get(i) ?? []).every(o => o.owner === unit.owner || PASSABLE_RELATION(relationTo(o.owner)));
  };
  // kontrollzon (regelversion 8, Gustafs önskemål 2026-12-11): rutorna med och intill en stridande figur hos en spelare man
  // är fientlig eller i krig med. Ett steg från en zonruta till en annan zonruta tar all förflyttning (figuren kan inte gå
  // förbi/igenom); in i zonen utifrån och ut ur den kostar som vanligt (Gustafs önskemål 2026-12-11). Claudes val: bara
  // stridande figurer har en zon, men den gäller alla figurer som går
  // Regelversion 12 (Gustafs önskemål 2026-12-12): zonen gäller redan i det drag som gör relationen till krig – hos en spelare man
  // inte har fri passage hos gäller dennes zon för steg till eller från en ruta inom dennes gräns (där blir det krig).
  const zoc = new Map();   // ruta → ägarna vars zon den ligger i
  const sameMove = rulesAtLeast(world, 12) && !rulesAtLeast(world, 13);   // från version 13 bara vid Fientlig/Krig (Gustafs önskemål)
  const owners = sameMove ? borderOwners(world) : null;
  const passTo = o => !!world.passage?.[`${unit.owner}>${o}`] || relationTo(o) === "allied";
  const zoneNow = o => !PASSABLE_RELATION(relationTo(o));
  if (rulesAtLeast(world, 8))
    for (const o of world.units)
      if (o.owner !== unit.owner && fights(o) && sameZoc(world, unit, o) && (zoneNow(o.owner) || (sameMove && !passTo(o.owner)))) {
        const i = grid.index(o.q, o.r);
        for (const k of [i, ...grid.neighbors(i).map(({ j }) => j)]) if (k !== undefined) (zoc.get(k) ?? zoc.set(k, new Set()).get(k)).add(o.owner);
      }
  // regelversion 16 (Gustafs önskemål 2026-12-12): steg in på en ruta i zonen tar all förflyttning – från utanför eller från en
  // annan ruta i zonen (står man i zonen kan man alltså ta ett steg, sedan inget mer). Version 13–15: zon till zon gick inte alls.
  // regelversion 23 (Gustafs önskemål 2026-12-13): in i zonen utifrån kostar som vanligt; från zonen till zonen går bara som
  // turens första steg från rutan figuren står på (och tar då all förflyttning) – har den gått in i zonen den här turen
  // kan den inte gå vidare till en annan zonruta, bara anfalla (opts.attackAt) eller gå ut ur zonen.
  const v23 = rulesAtLeast(world, 23);
  const stopZoc = rulesAtLeast(world, 16) && !v23;
  const blockZoc = rulesAtLeast(world, 13) && !rulesAtLeast(world, 16);
  const entersZoc = b => [...(zoc.get(b) ?? [])].some(o => zoneNow(o));
  // steget från a till b går från zonen till zonen hos någon vars zon gäller för steget
  const zocStep = (a, b) => [...(zoc.get(b) ?? [])].some(o => zoc.get(a)?.has(o)
    && (zoneNow(o) || owners.get(a) === o || owners.get(b) === o));
  // stanna: ingen annan spelares figur, och ingen egen av samma slag (stridande + civil går bra)
  // (ombord på en egen galär går också; och ett skepp krockar inte med enheten det bär)
  const canStop = i => (!naval && !!carrierAt(i) && (occupants.get(i) ?? []).every(o => o.owner === unit.owner))
    || !(occupants.get(i) ?? []).some(o => (o.owner !== unit.owner || !!UNIT_TYPES[o.type]?.civilian === civilian) && !(o.aboard != null && naval));

  const startIdx = grid.index(unit.q, unit.r);
  const fullMoves = movesLeft(unit) >= maxMoves(unit);
  // regelversion 29 (Gustafs önskemål 2026-12-15): stridande enheter – ut på vattnet tar all förflyttning, i land bara som
  // turens första steg med alla poäng kvar
  // regelversion 41: även arbetare och bosättare
  const canoeRule = rulesAtLeast(world, 29) && (rulesAtLeast(world, 41) || (!!UNIT_TYPES[unit.type]?.strength && !UNIT_TYPES[unit.type]?.civilian));
  const wet = k => tileMoveCost(world.map, k) == null;
  // viaRiver: kom figuren hit längs floden (eller över en bro)? Efter ett steg in på en flodruta utifrån får den
  // inte gå vidare med extrasteget (Gustafs beslut 2026-12-04); unit.viaRiver === false sparas av applyMove.
  const best = new Map([[startIdx, { i: startIdx, q: unit.q, r: unit.r, left: movesLeft(unit), viaRiver: unit.viaRiver !== false, path: [[unit.q, unit.r]] }]]);
  const direct = new Map();   // det raka steget till varje granne, även när en omväg är lika bra eller bättre (platsbyte)
  const spent = ship => rulesAtLeast(world, 66) && !!ship && movesLeft(ship) < SHIP_LOAD_MOVES;
  if (unit.aboard != null && spent(world.units.find(u => u.id === unit.aboard))) return new Map();   // skeppet kan inte landsätta
  const queue = [...best.values()];
  while (queue.length) {
    queue.sort((a, b) => b.left - a.left);
    const cur = queue.shift();
    // extrasteget längs floden eller vägen (Gustafs beslut 2026-12-04): ett steg utöver poängen, ett per tur
    // (floden och vägen delar på det), och det blir alltid det sista steget (poängen är då slut)
    const bonusFree = !unit.riverStep && !cur.bonus && cur.viaRiver;
    if (cur.zoc || cur.stop || (cur.left <= 0 && !bonusFree)) continue;   // i en kontrollzon (och ut på vattnet, v29) tar förflyttningen slut
    for (const { j, d } of grid.neighbors(cur.i)) {
      if (j === undefined || !canPass(j)) continue;
      // via en egen hamn inget straff (Gustafs beslut 2026-12-16)
      const ownHarbor = k => harborOwner(world, k) === unit.owner;
      if (unit.aboard != null && wet(j) && rulesAtLeast(world, 43)) continue;   // ombord: bara i land (regelversion 43)
      // ombord bara från land (regelversion 65); från vattnet är skeppets ruta som vilken vattenruta som helst (regelversion 70)
      const beside = wet(cur.i) && boards(j) && rulesAtLeast(world, 65);
      if (beside && (!rulesAtLeast(world, 70) || unitMoveCost(world, unit, j) == null)) continue;
      if (!beside && boards(j) && spent(carrierAt(j))) continue;   // skeppet har ingen förflyttning kvar (regelversion 66): inte heller bredvid det
      const harborLanding = ownHarbor(cur.i) && (!rulesAtLeast(world, 46) || harborShore(world, cur.i) === j);   // regelversion 46
      const ashore = canoeRule && wet(cur.i) && !wet(j) && !harborLanding, afloat = canoeRule && !wet(cur.i) && wet(j)
        && !(ownHarbor(j) && (!rulesAtLeast(world, 47) || harborShore(world, j) === cur.i));   // regelversion 47
      if (ashore && !(cur.i === startIdx && fullMoves)) continue;   // i land: bara först, med alla poäng
      // regelversion 68: ombord från bryggans landruta i egen hamn med minst 1 kvar, annars bara som första steg med alla poäng
      const loading = rulesAtLeast(world, 68) && boards(j) && !beside;
      if (loading && !(ownHarbor(j) && harborShore(world, j) === cur.i ? cur.left >= BOARD_MOVES - 1e-6 : cur.i === startIdx && fullMoves)) continue;
      const cost = stepCost(cur.i, j, d);
      let bonus = false;
      if (!loading && cost > cur.left + 1e-6 && !(fullMoves && cur.i === startIdx)) {   // poängen räcker inte
        if (!(bonusFree && (alongRiver(world.map, cur.i, d) || (roadLike(cur.i) && roadLike(j))))) continue;
        bonus = true;
      }
      const inZoc = stopZoc ? entersZoc(j) : zocStep(cur.i, j);   // in i zonen (v16–22), annars från zonen till zonen
      if (v23 && inZoc && !(cur.i === startIdx && fullMoves) && j !== opts.attackAt) continue;
      // regelversion 13 (Gustafs önskemål 2026-12-12): från zonen till zonen går inte alls; ett anfall på en figur
      // (opts.attackAt) går om förflyttningen räcker, och kostar som vanligt
      if (inZoc && blockZoc && j !== opts.attackAt) continue;
      const aboard = boards(j) && !beside;   // ombord på en egen galär: resten av förflyttningen går åt
      const landed = (ashore && rulesAtLeast(world, 40))   // i land: all förflyttning går åt (regelversion 40)
        || (canoeRule && wet(cur.i) && !wet(j) && harborLanding && rulesAtLeast(world, 48));   // även via egen hamn (v48)
      const left = afloat || aboard || landed || (inZoc && !blockZoc && !(v23 && j === opts.attackAt)) ? 0 : Math.max(0, thirds(cur.left - cost));
      // spärr för extrasteget bara efter ett steg in på en flodruta utifrån; att gå in på en väg utifrån
      // spärrar inte (Gustafs beslut 2026-12-04)
      // en bro (väg på flodrutan) stoppar aldrig, inte heller upp på den utifrån; bara en flodruta utan bro gör det
      // (Gustafs beslut 2026-12-05)
      const viaRiver = (!hasRiver(world.map, j) || alongRiver(world.map, cur.i, d) || roadLike(j)) && !embarks(cur.i, j);
      const { q, r } = grid.coord(j);
      const step = { i: j, q, r, left, bonus, viaRiver, path: [...cur.path, [q, r]], ...(inZoc && !blockZoc ? { zoc: true } : {}),
        ...(afloat || aboard || landed ? { stop: true } : {}), ...(aboard ? { board: carrierAt(j).id } : {}), ...(foreignCities.has(j) ? { capture: true } : {}),
        onRoad: (cur.onRoad ?? 0) + (roadLike(cur.i) && roadLike(j) ? 1 : 0) };
      if (cur.i === startIdx) direct.set(j, step);
      const old = best.get(j);
      if (old?.board != null && step.board == null && rulesAtLeast(world, 70)) continue;   // kan den gå ombord gör den det
      if (old && !(step.board != null && old.board == null && rulesAtLeast(world, 70)) && !betterRoute(step, old)) continue;
      if (foreignCities.has(j)) { best.set(j, step); continue; }   // in i boningen, inte igenom
      best.set(j, step);
      queue.push(step);
    }
  }
  best.delete(startIdx);
  if (opts.direct) return new Map([...direct].filter(([i]) => canStop(i)));
  for (const i of [...best.keys()]) {
    const besideShip = rulesAtLeast(world, 70) && !naval && best.get(i).board == null && !!carrierAt(i);   // bredvid skeppet, inte ombord
    if (besideShip ? civilian && !(occupants.get(i) ?? []).some(o => o.owner !== unit.owner || UNIT_TYPES[o.type]?.civilian) : canStop(i)) continue;
    // platsbyte (Gustafs önskemål 2026-12-06; Claudes val: bara med en egen figur av samma slag på en granne, och den
    // andra måste själv kunna gå hit med sin egen förflyttning – det kostar den som ett vanligt steg). Båda tar det raka steget: fanns en lika bra omväg (t.ex. längs floden) gick bytet
    // förut inte (fel rättat 2026-12-19)
    const step = direct.get(i);
    const mates = occupants.get(i) ?? [];
    // lasten på ett skepp byter inte plats, och en landenhet byter inte plats med ett skepp (lasten hade blivit kvar; rättat 2026-12-20)
    const mate = mates.find(o => o.owner === unit.owner && o.aboard == null && !!UNIT_TYPES[o.type]?.civilian === civilian && (naval || !UNIT_TYPES[o.type]?.naval));
    const swap = mate && step && mates.every(o => o.owner === unit.owner) && !step.capture
      ? reachableTiles({ ...world, units: world.units.filter(u => u.id !== unit.id) }, mate, { direct: true }).get(startIdx) : null;
    if (swap) best.set(i, { ...step, swap: { id: mate.id, left: swap.left, bonus: swap.bonus, viaRiver: swap.viaRiver } });
    else best.delete(i);
  }
  return best;
}

// Flyttar en enhet. Kastar ett fel om draget inte är tillåtet. Ger nytt tillstånd och en
// händelse för uppspelningen: vägen steg för steg och, för varje steg, vilka andra spelare
// som såg den rutan i just det ögonblicket.
// Åt vilket håll en figur är vänd (Gustafs beslut 2026-12-03): vinkeln (rotation kring höjdaxeln,
// framsidan +z) från ruta a mot ruta b, avrundad. Sparas på enheten (unit.facing) när den går eller
// anfaller, så att den står kvar vänd åt det hållet – efter omladdning och för alla spelare.
export function facingAngle(grid, a, b) {
  const p = grid.pos(a.q, a.r), t = grid.pos(b.q, b.r);
  let dx = t.x - p.x;
  if (grid.wrapWidth) dx -= Math.round(dx / grid.wrapWidth) * grid.wrapWidth;   // kortaste vägen runt jorden
  return Math.round(Math.atan2(dx, t.z - p.z) * 100) / 100;
}

// Erövrade boningar (Gustafs beslut 2026-12-04): går en stridande figur in på en annan spelares boning väljer
// spelaren att ta över den (choice "take": boningen blir ens egen) eller rasera den ("raze": bara ruiner
// återstår, state.ruins { rutindex: { name, owner } }).
export const CAPTURE_CHOICES = ["take", "raze"];
// Ruinen efter en boning: utöver namn och ägare hur den såg ut (Gustafs önskemål 2026-12-21: ritas som boningen, men
// utbränd): id (husens vridning), storlek, ägarens era och muren. Ruiner från före v0.684 har bara namn och ägare.
const ruinOf = (state, c) => ({ name: c.name, owner: c.owner, id: c.id, size: citySize(c),
  era: playerEra(playerTechs(state, c.owner), state.rulesVersion ?? 1),
  ...(c.buildings?.includes("stonewall") ? { wall: "stone" } : c.buildings?.includes("palisade") ? { wall: "wood" } : {}) });

// Boningen på ruta ti blir spelarens (take) eller ruiner (raze); används när en figur går in i den och när
// spelaren valt efter ett vunnet närstridsanfall mot den (chooseCapture). Ger { state, captured } (captured följer med i händelsen).
export function captureCity(state, seat, ti, choice) {
  const grid = gridOf(state.map);
  const city = state.cities.find(c => grid.index(c.q, c.r) === ti);
  const captured = { cityId: city.id, name: city.name, from: city.owner, choice };
  let next = { ...state };
  // regelversion 22 (Gustafs önskemål 2026-12-13): resurser som boningen gav till den förra ägarens enheter (utrustning),
  // broar och träfästningar upphör, som om ägaren återkallat dem: de räknar ned och försvinner (settleClaims). Pågående
  // bygge av bro eller träfästning med boningens trä avbryts; byggda enheters anspråk (uses) släpps.
  if (rulesAtLeast(state, 22)) {
    const mark = v => (v.revoked ? v : { ...v, lost: GEAR_LOSS_ROUNDS, revoked: true });
    let n = 0;
    next.units = state.units.map(u => {
      if (u.owner !== city.owner) return u;
      let out = u;
      if (Object.values(u.gear ?? {}).some(v => v?.city === city.id)) {
        out = { ...out, gear: Object.fromEntries(Object.entries(u.gear).map(([g, v]) => [g, v?.city === city.id ? (n++, mark(v)) : v])) };
      }
      if (u.work && (u.work.fort || u.work.bridge) && u.work.city === city.id) { const { work, ...r } = out; out = r; n++; }
      if (u.uses?.city === city.id) { const { uses, ...r } = out; out = r; }
      return out;
    });
    for (const key of ["forts", "bridges"]) if (state[key]) next[key] = Object.fromEntries(Object.entries(state[key])
      .map(([k, v]) => [k, v?.city === city.id && v.owner === city.owner ? (n++, mark(v)) : v]));
    if (n) captured.revoked = n;
  }
  if (choice === "take") {
    next.cities = state.cities.map(c => (c.id !== city.id ? c : (({ capital, capitalPending, buildClaim: _bc, wallHit: _wh, trades: _tr, saved: _sv, ...rest }) => ({ ...rest, owner: seat, build: null, production: 0, expand: 0 }))(c)));
  } else {
    // regelversion 21 (Gustafs önskemål 2026-12-13): boningens utvinningar förstörs också (ruiner på rutorna, som när en
    // utvinning bränns). Vilka som hörde till den räknas innan den försvinner.
    if (rulesAtLeast(state, 21)) {
      const gone = Object.keys(state.improvements ?? {}).map(Number).filter(i => improvementCity(state, i) === city.id);
      if (gone.length) {
        const improvements = { ...state.improvements }, improvedFor = { ...(state.improvedFor ?? {}) }, pillaged = { ...(state.pillaged ?? {}) };
        for (const i of gone) { delete improvements[i]; delete improvedFor[i]; pillaged[i] = 1; }
        Object.assign(next, { improvements, improvedFor, pillaged });
        captured.improvements = gone.length;
      }
    }
    next.cities = state.cities.filter(c => c.id !== city.id);
    next.ruins = { ...(state.ruins ?? {}), [ti]: ruinOf(state, city) };
  }
  // den förra ägarens enheter som hörde hemma där får sätet som ny hemboning (Gustafs beslut 2026-12-06; förut
  // blev de utan hemboning). Finns ingen boning kvar blir de utan (och försvinner när spelaren är ute nedan).
  const capital = next.cities.find(c => c.owner === city.owner && isCapital(next.cities, c));
  next.units = next.units.map(u => (u.home !== city.id || u.owner === seat ? u
    : capital ? { ...u, home: capital.id } : (({ home, ...r }) => r)(u)));
  // har den förra ägaren inga boningar kvar är hen ute: Game over, enheterna försvinner och turerna
  // hoppas över (Gustafs beslut 2026-12-04)
  if (!next.cities.some(c => c.owner === city.owner)) {
    Object.assign(next, eliminate(next, city.owner));
    captured.eliminated = true;
    if (next.winner != null) captured.winner = next.winner;
  }
  return { state: next, captured };
}
// Spelaren är ute: enheterna försvinner, turerna hoppas över, och är bara en spelare kvar har hen vunnit
// och spelet är slut (Gustafs beslut 2026-12-04 och 2026-12-05)
function eliminate(state, seat) {
  const eliminated = [...new Set([...(state.eliminated ?? []), seat])].sort((a, b) => a - b);
  const next = { ...state, eliminated, units: state.units.filter(u => u.owner !== seat) };
  const left = [...Array(state.settings.players).keys()].filter(s => !eliminated.includes(s));
  if (left.length === 1) next.winner = left[0];
  return next;
}
// Ge upp (Gustafs beslut 2026-12-05): samma som att förlora sin sista boning – spelaren är ute, enheterna
// försvinner och boningarna blir ruiner (Claudes val). Går även när det inte är spelarens tur; är det hens
// tur går turen vidare till nästa spelare som är kvar.
export function resign(state, seat) {
  if (state.winner != null) throw new Error("Spelet är slut");
  if (state.eliminated?.includes(seat)) throw new Error("Du är redan ute");
  const grid = gridOf(state.map);
  const mine = state.cities.filter(c => c.owner === seat);
  const ruins = { ...(state.ruins ?? {}) };
  for (const c of mine) ruins[grid.index(c.q, c.r)] = ruinOf(state, c);
  const gone = new Set(mine.map(c => c.id));
  // vilka som gett upp (Gustafs önskemål 2026-12-09: vinstrutan säger om alla andra gett upp; saknas i spel från före v0.262)
  const resigned = [...new Set([...(state.resigned ?? []), seat])].sort((a, b) => a - b);
  let next = { ...state, cities: state.cities.filter(c => c.owner !== seat), ruins, resigned,
    units: state.units.map(u => (gone.has(u.home) && u.owner !== seat ? (({ home, ...r }) => r)(u) : u)) };
  // ett val ta över/rasera som gällde en av boningarna har inget kvar att välja; ett eget val försvinner
  const pc = state.pendingCapture;
  if (pc && (pc.seat === seat || !next.cities.some(c => grid.index(c.q, c.r) === pc.tile))) delete next.pendingCapture;
  next = eliminate(next, seat);
  if (next.winner == null && state.currentSeat === seat) next = endTurn(next, seat).state;   // turen går vidare
  return { state: next, event: { type: "resign", seat, payload: { cities: mine.map(c => c.name), ...(next.winner != null ? { winner: next.winner } : {}) } } };
}
// ---- Omröstning om att kicka en spelare (Gustafs önskemål 2026-12-18) ----
// Kräver mer än två spelare kvar. Alla kvarvarande utom den det gäller röstar; först när alla röstat avgörs det. Röstar mer än
// hälften ja är spelaren ute, som om hen gett upp; annars är hen kvar (lika antal räcker inte). Den som startar röstar ja.
// state.kickVotes = { plats: { by, votes: { röstande: true|false } } }; kickKept = { plats: { yes, no } } från senaste nejet.
export const activeSeats = state => [...Array(state.settings.players).keys()].filter(s => !state.eliminated?.includes(s));
// Datorspelare räknas inte: de röstar inte och kan inte kickas
const votingSeats = state => activeSeats(state).filter(s => !isBot(state, s));
export function voteKick(state, seat, target, yes) {
  if (state.winner != null) throw new Error("Spelet är slut");
  if (isBot(state, target)) throw new Error("Det går inte att kicka en datorspelare");
  const active = votingSeats(state);
  if (!active.includes(seat)) throw new Error("Du är ute ur spelet och kan inte rösta");
  if (active.length < 3) throw new Error("Det krävs mer än två spelare för att kicka någon");
  if (target === seat) throw new Error("Du kan inte kicka dig själv");
  if (!active.includes(target)) throw new Error("Spelaren är inte kvar i spelet");
  const vote = state.kickVotes?.[target];
  if (!vote && !yes) throw new Error("Det finns ingen sådan omröstning");
  if (vote && vote.votes[seat] != null) throw new Error("Du har redan röstat");
  const { [target]: _old, ...kept } = state.kickKept ?? {};
  return {
    state: { ...state, kickKept: kept, kickVotes: { ...(state.kickVotes ?? {}),
      [target]: { by: vote?.by ?? seat, votes: { ...(vote?.votes ?? {}), [seat]: !!yes } } } },
    event: { type: "kick_vote", seat, payload: { target, yes: !!yes, started: !vote } },
  };
}
// Avgör omröstningar där alla röstat. Körs efter varje drag: antalet röstande ändras också när någon åker ut.
// Ger { state, events, kicked: [platser] }
export function settleKicks(state) {
  let next = state;
  const events = [], kicked = [];
  for (const t of Object.keys(state.kickVotes ?? {}).map(Number)) {
    const active = votingSeats(next), vote = next.kickVotes[t];
    const voters = active.filter(s => s !== t), dropped = next.winner != null || !active.includes(t) || active.length < 3;
    if (!dropped && voters.some(s => vote.votes[s] == null)) continue;   // någon har inte röstat än
    const { [t]: _done, ...rest } = next.kickVotes;
    next = { ...next, kickVotes: rest };
    if (dropped) continue;
    const yes = voters.filter(s => vote.votes[s]).length;
    if (yes * 2 <= voters.length) { next = { ...next, kickKept: { ...(next.kickKept ?? {}), [t]: { yes, no: voters.length - yes } } }; continue; }
    const out = resign(next, t);
    next = out.state;
    events.push({ ...out.event, payload: { ...out.event.payload, kicked: true } });
    kicked.push(t);
  }
  return { state: next, events, kicked };
}
// Omröstningarna i spelarens vy: bara antalet röster och den egna rösten. Den det gäller ser inget, inte heller den som är ute.
function kickVotesFor(state, seat) {
  const active = votingSeats(state);
  if (!active.includes(seat)) return { votes: [], kept: [] };
  return {
    votes: Object.entries(state.kickVotes ?? {}).filter(([t]) => Number(t) !== seat).map(([t, v]) => {
      const voters = active.filter(s => s !== Number(t));
      return { seat: Number(t), by: v.by, voted: voters.filter(s => v.votes[s] != null).length, voters: voters.length, mine: v.votes[seat] ?? null };
    }),
    kept: Object.entries(state.kickKept ?? {}).filter(([t]) => Number(t) !== seat).map(([t, k]) => ({ seat: Number(t), ...k })),
  };
}
// Vunnen närstrid mot en boning (Gustafs beslut 2026-12-04): figuren går in och först då väljer spelaren
// att ta över eller rasera. Tills dess står valet i state.pendingCapture { seat, tile } och spelaren kan
// inte göra något annat (servern nekar andra drag, turen kan inte avslutas).
export function chooseCapture(state, seat, choice) {
  const pc = state.pendingCapture;
  if (!pc || pc.seat !== seat) throw new Error("Det finns ingen boning att ta över");
  if (!CAPTURE_CHOICES.includes(choice)) throw new Error("Välj att ta över eller rasera boningen");
  const { pendingCapture: _done, ...rest } = state;
  const { state: next, captured } = captureCity(rest, seat, pc.tile, choice);
  const { q, r } = gridOf(state.map).coord(pc.tile);
  return { state: next, event: { type: "capture", seat, payload: { at: [q, r], captured } } };
}
export function applyMove(state, seat, unitId, q, r, choice = null) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  const unit = state.units.find(u => u.id === unitId);
  if (!unit || unit.owner !== seat) throw new Error("Det är inte din enhet");
  if (movesLeft(unit) <= 0 && unit.riverStep) throw new Error("Enheten har inga förflyttningspoäng kvar");
  const grid = gridOf(state.map);
  const target = reachableTiles(state, unit).get(grid.index(q, r));
  if (!target) throw new Error("Enheten kan inte gå dit");
  if (target.capture && !CAPTURE_CHOICES.includes(choice)) throw new Error("Välj att ta över eller rasera boningen");

  const others = [];
  for (let s = 0; s < state.settings.players; s++) if (s !== seat) others.push([s, visibleTiles(state, s)]);
  const seenBy = target.path.map(([pq, pr]) => others.filter(([, vis]) => vis.has(grid.index(pq, pr))).map(([s]) => s));

  // målrutans riktiga koordinater (runt jorden kan samma ruta skrivas på två sätt)
  // en arbetare som går iväg avbryter sitt arbete, och en förskansad figur som går är inte förskansad längre
  const swap = target.swap;
  const wetAt = k => tileMoveCost(state.map, k) == null, inHarbor = k => harborOwner(state, k) === seat;
  const fromIdx = grid.index(unit.q, unit.r), toIdx = grid.index(target.q, target.r);
  const shipSpent = !rulesAtLeast(state, 42) ? null
    : target.board != null && !(inHarbor(toIdx) && (!rulesAtLeast(state, 47) || harborShore(state, toIdx) === (target.path?.length > 1 ? grid.index(...target.path[target.path.length - 2]) : fromIdx))) ? target.board
    : unit.aboard != null && !wetAt(toIdx) && !(inHarbor(fromIdx) && (!rulesAtLeast(state, 46) || harborShore(state, fromIdx) === toIdx)) ? unit.aboard : null;
  const units = state.units.map(u => {
    if (swap && u.id === swap.id) {
      // platsbyte: den andra figuren går till figurens förra ruta (avbryter arbete och förskansning som ett vanligt steg)
      const { work, fortify, viaRiver: _prev, ...rest } = u;
      return { ...rest, q: unit.q, r: unit.r, mp: swap.left, ...(swap.bonus ? { riverStep: true } : {}), ...(swap.viaRiver ? {} : { viaRiver: false }), acted: true, facing: facingAngle(grid, { q: target.q, r: target.r }, unit) };
    }
    // enheten galären bär följer med (Gustafs beslut 2026-12-16)
    if (u.aboard === unitId) return { ...u, q: target.q, r: target.r };
    if (swap && u.aboard === swap.id) return { ...u, q: unit.q, r: unit.r };   // och lasten på skeppet den byter plats med
    // regelversion 42: ombordstigning och landsättning tar också galärens förflyttning (inte i egen hamn)
    if (shipSpent != null && u.id === shipSpent) return { ...u, mp: 0, riverStep: true };
    if (u.id !== unitId) return u;
    const { work, fortify, viaRiver: _prev, aboard: _was, ...rest } = u;   // går man från galären är man inte ombord längre
    const [a, b] = target.path.slice(-2).map(([pq, pr]) => ({ q: pq, r: pr }));
    return { ...rest, ...(target.board != null ? { aboard: target.board } : {}), q: target.q, r: target.r, mp: target.left, ...(target.bonus || target.zoc || target.stop ? { riverStep: true } : {}),   // kontrollzon: inget extrasteg efteråt
       ...(target.viaRiver ? {} : { viaRiver: false }), acted: true, facing: facingAngle(grid, a, b) };   // acted: läker inte den här rundan
  });
  let next = { ...state, units };
  let captured = null;
  if (target.capture) {
    // regelversion 20 (Gustafs önskemål 2026-12-13): att inta någons boning är krig, även en allierads eller med fri passage
    const owner = next.cities.find(c => grid.index(c.q, c.r) === grid.index(target.q, target.r))?.owner;
    if (rulesAtLeast(state, 20) && owner != null && relationBetween(next, seat, owner) !== "war") {
      next = worsenRelation(next, seat, owner, "war");   // notisen: intruded nedan
    }
    ({ state: next, captured } = captureCity(next, seat, grid.index(target.q, target.r), choice));
  }
  const explored = new Set(state.explored[seat]);
  for (const i of visibleTiles(next, seat)) explored.add(i);
  next.explored = state.explored.map((e, s) => (s === seat ? [...explored].sort((a, b) => a - b) : e));

  // in på en annan spelares område utan lov: krig (Gustafs beslut 2026-12-04; lov finns inte än)
  const owners = borderOwners(state);
  let out = next;
  for (const [pq, pr] of target.path.slice(1)) {
    const o = owners.get(grid.index(pq, pr));
    if (o != null && o !== seat && !hasPassage(state, seat, o)) out = worsenRelation(out, seat, o, "war");   // fri passage: inget krig
  }
  // de som draget gjorde krig med får en notis (Gustafs önskemål 2026-12-12)
  const intruded = [...new Set(target.path.slice(1).map(([pq, pr]) => owners.get(grid.index(pq, pr))))]
    .filter(o => o != null && o !== seat && relationBetween(state, seat, o) !== "war" && relationBetween(out, seat, o) === "war");
  return {
    state: out,
    event: { type: "move", seat, payload: { unit: eventUnit(unit, state), path: target.path, seenBy, ...(captured ? { captured } : {}),
      ...(intruded.length ? { intruded } : {}),
      ...(swap ? { swap: (m => ({ unit: eventUnit(m, state), path: [[target.q, target.r], [unit.q, unit.r]],
        seenBy: [[target.q, target.r], [unit.q, unit.r]].map(([pq, pr]) => others.filter(([, vis]) => vis.has(grid.index(pq, pr))).map(([s]) => s)) }))(state.units.find(u => u.id === swap.id)) } : {}) } },
  };
}

// Avslutar turen: spelarens boningar samlar det deras rutor ger, och nästa spelare får turen
// och full förflyttning. Efter sista spelaren börjar en ny runda.
// Regelversion 108 (Gustafs beslut 2026-12-25): öknen tar DESERT_DAMAGE i hälsa när ägaren avslutar sin tur. Inte enheter utan hälsa
// (arbetare, bosättare), ombord på ett skepp eller i en egen boning.
export const DESERT_RULES = 108, DESERT_DAMAGE = 1;
export const desertHurts = (world, i) => rulesAtLeast(world, DESERT_RULES) && world.map.terrain[i] === "desert";
// Regelversion 109 (Gustafs beslut 2026-12-25): havet gör samma sak med skepp. Kustvatten och sjöar räknas inte, och en egen hamn skyddar.
export const SEA_RULES = 109;
export const seaHurts = (world, i) => rulesAtLeast(world, SEA_RULES) && world.map.terrain[i] === "water";
const hazardFor = (world, unit, i) => (maxHp(unit) == null || unit.aboard != null ? false
  : UNIT_TYPES[unit.type]?.naval ? seaHurts(world, i) && harborOwner(world, i) !== unit.owner : desertHurts(world, i));
export function endTurn(state, seat) {
  if (state.currentSeat !== seat) throw new Error("Det är inte din tur");
  if (state.pendingCapture?.seat === seat) throw new Error("Välj först om du vill ta över eller rasera boningen");
  // allianskallelsen måste besvaras under turen (Gustafs önskemål 2026-12-11)
  if (openCalls(state).some(c => c.to === seat)) throw new Error("Svara först om du hedrar alliansen");
  // spelare som är ute (har förlorat alla boningar) hoppas över (Gustafs beslut 2026-12-04)
  let nextSeat = seat;
  do nextSeat = (nextSeat + 1) % state.settings.players; while (state.eliminated?.includes(nextSeat) && nextSeat !== seat);
  const turn = nextSeat <= seat ? state.turn + 1 : state.turn;
  // Det som händer när en tur börjar (Gustafs beslut 2026-12-04): boningar samlar, byggen och arbetares arbete blir klara
  // och forskningen räknas för spelaren som står på tur (p), så att resultaten syns först då och inte direkt när
  // föregående spelare avslutar sin tur. Förskansning och läkning hör till turens slut (seat) och sker nedan.
  const p = nextSeat;
  state = checkTrades(state, p);   // handelsvägar som brutits eller kommit i gång igen (regelversion 94)
  // boningarna samlar, och byggen som är betalda blir klara (om det finns plats för enheten)
  let next = { ...state, units: [...state.units], cities: [] };
  const built = [], starved = [], cancelled = [], stalled = [];   // stalled: byggen som står still (en ruta till ägaren, ändrar inga regler)
  const loose = looseCities(state, p).length;   // byråkratin (regelversion 56), som läget var när turen började räknas
  for (let c of state.cities) {
    // turen efter ett anfall mot muren är slut för ägaren: sedan går den att reparera, om den inte anfalls igen
    if (c.owner === seat && c.wallHit) { const { wallHit, ...rest } = c; c = rest; }
    if (c.owner !== p) { next.cities.push(c); continue; }
    const res = bonusResources(state, c, playerTechs(state, p));   // vilt och vete ger mat
    const blocked = enemyOccupied(state, p);   // rutor där en fiende i krig står ger inget (Gustafs önskemål 2026-12-06)
    const y = cityYields(state.map, c, speedFactor(state.settings), res, blocked, state.rulesVersion ?? 1, loose);
    const { surplus } = cityFood(state.map, c, speedFactor(state.settings), res, blocked, unitUpkeep(next.units, c, state.rulesVersion ?? 1) + foundedUpkeep(state.cities, c, state.rulesVersion ?? 1), loose, state.rulesVersion ?? 1);
    // brist på mat när ägarens tur börjar (Gustafs beslut 2026-12-06): en slumpad enhet med boningen som hemboning
    // försvinner (en per tur, så länge bristen består); finns ingen sådan krymper boningen 1 (aldrig under 1). Claudes val:
    // förrådet av mat rörs inte den turen.
    let grown;
    if (rulesAtLeast(state, 5)) {
      const homed = next.units.filter(u => u.home === c.id && u.owner === c.owner);
      const { dies, shrank, starving, ...fed } = feedCity(c, surplus, homed.length > 0 && !rulesAtLeast(state, UNIT_CAP_RULES));   // regelversion 93: boningen krymper direkt
      if (dies) {
        const victim = homed[(((state.turn ?? 0) * 7919 + c.id * 104729 + (state.decoSalt ?? 0)) >>> 0) % homed.length];
        next.units = next.units.filter(u => u.id !== victim.id);
        starved.push({ cityId: c.id, name: c.name, unitType: unitKind(victim, state) });
      } else if (shrank) {
        // regelversion 93 (Gustafs beslut 2026-12-23): har den krympta boningen fler enheter än taket försvinner en slumpad.
        // Ett skepp med last lottas inte (Claudes val: annars blir lasten kvar ute på vattnet)
        const pool = rulesAtLeast(state, UNIT_CAP_RULES) && homed.length > maxUnits(fed) ? homed.filter(u => !next.units.some(x => x.aboard === u.id)) : [];
        const lost = pool.length ? pool[(((state.turn ?? 0) * 7919 + c.id * 104729 + (state.decoSalt ?? 0)) >>> 0) % pool.length] : null;
        if (lost) next.units = next.units.filter(u => u.id !== lost.id);
        starved.push({ cityId: c.id, name: c.name, shrank: true, ...(lost ? { unitType: unitKind(lost, state) } : {}) });
      }
      grown = { ...fed, starving };
    } else if (surplus < 0) {
      const homed = next.units.filter(u => u.home === c.id && u.owner === c.owner);
      if (homed.length) {
        const victim = homed[(((state.turn ?? 0) * 7919 + c.id * 104729 + (state.decoSalt ?? 0)) >>> 0) % homed.length];
        next.units = next.units.filter(u => u.id !== victim.id);
        starved.push({ cityId: c.id, name: c.name, unitType: unitKind(victim, state) });
      } else if (citySize(c) > 1) starved.push({ cityId: c.id, name: c.name, shrank: true });
      grown = { size: homed.length ? citySize(c) : Math.max(1, citySize(c) - 1), food: c.food ?? 0 };
    } else grown = growCity(c, surplus);
    // arbetet på muren står still en runda när den har anfallits (regelversion 60; 69: även en ny mur som ersätter den)
    const repair = REPAIRS[c.build], paused = wallWaits(c, c.build, state.rulesVersion ?? 1);
    let city = { ...c, ...grown, production: round1((c.production ?? 0) + (paused ? 0 : y.production)) };
    if (repair && repairOf(c) !== c.build) city = { ...city, build: null, production: 0 };   // muren är borta eller redan hel
    const gone = buildGone(next, city);   // förutsättningen borta (regelversion 72): bygget avbryts, produktionen finns kvar
    if (gone) {   // regelversion 76: produktionen går förlorad, som när ägaren själv byter eller avbryter
      const lost = rulesAtLeast(state, 76);
      cancelled.push({ cityId: c.id, name: c.name, build: c.build, why: gone, ...(lost ? { lost: true } : {}) });
      city = { ...withoutBuildClaim(city), build: null, ...(lost ? { production: 0 } : {}) };
    }
    city = withoutShipWork(next, city);
    // ny största storlek som ger en ruta till gränsen
    const peak = Math.max(c.peak ?? citySize(c), citySize(c));
    if (city.size > peak) {
      city.peak = city.size;
      if (growsBorderAt(city.size, state)) city.expand = (c.expand ?? 0) + 1;
    }
    if (isProject(city.build)) city.production = 0;   // projekt: ingen produktion sparas
    const cost = city.build && !isProject(city.build) ? buildCost(city.build, state.rulesVersion ?? 1) : null;
    const leftover = () => (rulesAtLeast(state, 7) ? 0 : round1(city.production - cost));   // regelversion 7: ingen överproduktion
    // kräver bygget en resurs som inte längre är ledig väntar det (produktionen sparas)
    const lacks = city.build ? buildResourceProblem(city.build, cityResourceBalance({ ...next, cities: state.cities }, withoutBuildClaim(city), playerTechs(state, p))) : null;
    // ägaren får en ruta när bygget börjar vänta på en resurs (en gång, city.lacking) och varje gång arbetet på muren står still
    // efter ett anfall (Gustafs önskemål 2026-12-22)
    if (lacks && !c.lacking) stalled.push({ cityId: c.id, name: c.name, build: city.build, resource: buildInfo(city.build).needs });
    else if (!lacks && paused && city.build) stalled.push({ cityId: c.id, name: c.name, build: city.build, attacked: true });
    if (lacks) city.lacking = true; else delete city.lacking;
    // regelversion 93: full boning – en enhet blir inte klar förrän det finns plats; en ruta till ägaren när väntan börjar
    const crowded = buildWaitsForRoom(next, city);
    if (crowded && !lacks && !c.crowded) stalled.push({ cityId: c.id, name: c.name, build: city.build, full: true });
    if (crowded) city.crowded = true; else delete city.crowded;
    if (REPAIRS[city.build]) {   // muren lagad: full hälsa igen
      if (rulesAtLeast(state, REPAIR_STEP_RULES)) {
        if (!paused) city = repairWall(city);
        if (!city.build) built.push({ cityId: city.id, building: repair.repairs, repaired: true });
      } else if (!paused && city.production >= cost) {
        built.push({ cityId: city.id, building: REPAIRS[city.build].repairs, repaired: true });
        const { wallHp: _hp, ...whole } = city;
        city = { ...whole, production: leftover(), build: null };
      }
    } else if (paused) {   // muren som ersätter den anfallna blir inte klar den här rundan
    } else if (cost != null && city.production >= cost && !lacks && BUILDINGS[city.build]) {   // byggnaden står i boningen
      built.push({ cityId: city.id, building: city.build });
      // en mur ersätter den som står (stenmur ↔ pallisad); en nedräkning för den rivna muren försvinner med den
      const old = replacedWall(city, city.build);
      const loss = { ...(city.buildingLoss ?? {}) }; if (old) delete loss[old];
      city = { ...withoutBuildClaim(city), buildings: [...(city.buildings ?? []).filter(b => b !== old), city.build], production: leftover(), build: null,
        ...(old && city.buildingLoss ? { buildingLoss: loss } : {}) };
      if (WALLS.includes(built.at(-1).building)) { const { wallHp: _hp, wallHit: _hit, ...whole } = city; city = whole; }   // en ny mur är hel
    } else if (cost != null && city.production >= cost && !lacks && !crowded) {
      // ett skepp byggs i boningens hamn (Gustafs beslut 2026-12-16); utan hamn (eller med något i vägen) väntar det
      const at = UNIT_TYPES[city.build]?.naval ? harborSpot(next, city) : placeForNewUnit(next, city, city.build);
      if (at) {
        const needs = UNIT_TYPES[city.build].needs;
        next.units.push({ ...newUnit(next.nextId, p, city.build, at.q, at.r, state.rulesVersion ?? 1), home: city.id,   // hemboning
          ...(needs ? { uses: { city: city.id, resource: needs } } : {}) });
        built.push({ cityId: city.id, unitId: next.nextId, type: city.build });
        next.nextId++;
        city = { ...withoutBuildClaim(city), production: leftover(), build: null };
      }
    }
    next.cities.push(city);
  }
  // arbetare som förädlar eller bygger väg: en runda till; klara rutor blir förädlade (arbetaren
  // förbrukas) eller får väg (arbetaren står kvar)
  const improvements = { ...(state.improvements ?? {}) };
  const improvedFor = { ...(state.improvedFor ?? {}) };
  const roads = { ...(state.roads ?? {}) };
  const forts = { ...(state.forts ?? {}) };
  // turen efter ett anfall mot fästningen är slut för ägaren: sedan går den att reparera, om den inte anfalls igen (som muren)
  for (const [i, f] of Object.entries(forts)) if (f.hit && f.owner === seat) { const { hit, ...rest } = f; forts[i] = rest; }
  const bridges = { ...(state.bridges ?? {}) };
  const harbors = { ...(state.harbors ?? {}) }, wrecks = { ...(state.wrecks ?? {}) };
  const improved = [], roadsBuilt = [], fortsBuilt = [];
  next.units = next.units.map(u => {
    if (u.owner !== p || !u.work) return u;
    const { tile } = u.work;
    if (forts[tile]?.hit && (u.work.fort || u.work.repair)) return u.work.repair ? { ...u, work: { ...u.work, left: repairRounds(fortWall({ ...next, forts }, tile)) } } : u;   // anfallen: arbetet står still (regelversion 101)
    if (u.work.repair) {   // fästningen lagas ett steg; arbetaren står kvar
      const wall = forts[tile]?.owner === u.owner ? fortWall({ ...next, forts }, tile) : null, hp = wall ? wallHp(wall) + repairStep(wall) : 0;
      if (wall && hp < wallMax(wall)) {
        forts[tile] = { ...forts[tile], hp };
        return { ...u, work: { ...u.work, left: repairRounds({ ...wall, wallHp: hp }) } };
      }
      if (wall) { const { hp: _hp, ...whole } = forts[tile]; forts[tile] = whole; }
      const { work, ...rest } = u;
      return rest;
    }
    const left = u.work.left - 1;
    if (left > 0) return { ...u, work: { ...u.work, left } };
    if (u.work.road) {
      roads[u.work.tile] = 1; roadsBuilt.push(u.work.tile);
      if (u.work.bridge) {
        // bron håller trät (stenbron stenen); en bro av det andra slaget ersätts (Gustafs beslut 2026-12-18)
        clearWreck(wrecks, u.work.tile, "bridge");
        bridges[u.work.tile] = { owner: u.owner, city: u.work.city, ...(u.work.kind === "stone" ? { kind: "stone" } : {}) };
        if (rulesAtLeast(state, 19)) return null;   // regelversion 19 (Gustafs önskemål 2026-12-13): bron förbrukar arbetaren
      }
    }
    else if (u.work.harbor) {   // hamnen står klar; arbetaren förbrukas
      // regelversion 54: bryggan läggs mot egen mark; finns flera rutor väljer spelaren (pick)
      const shores = rulesAtLeast(state, 54) ? [...harborShores(next, u.work.tile, u.owner)] : [];
      clearWreck(wrecks, u.work.tile, "harbor");
      harbors[u.work.tile] = { city: u.work.city, ...(shores.length ? { shore: shores[0] } : {}), ...(shores.length > 1 ? { pick: true } : {}) };
      return null;
    }
    else if (u.work.fort) {   // träfästningen står klar; arbetaren förbrukas
      // stenfästning (work.kind); en fästning av det andra slaget där ersätts (Gustafs beslut 2026-12-18)
      clearWreck(wrecks, u.work.tile, "fort");
      forts[u.work.tile] = { owner: u.owner, city: u.work.city, ...(u.work.kind === "stone" ? { kind: "stone" } : {}) };
      fortsBuilt.push(u.work.tile);
      return null;
    } else {
      improvements[u.work.tile] = u.work.resource;
      if (next.pillaged?.[u.work.tile]) { const { [u.work.tile]: _r, ...rest } = next.pillaged; next.pillaged = rest; }   // ruinerna försvinner
      if (u.work.city != null) improvedFor[u.work.tile] = u.work.city; else delete improvedFor[u.work.tile];
      improved.push({ tile: u.work.tile, resource: u.work.resource, unitId: u.id, ...(u.work.city != null ? { city: u.work.city } : {}) });
      return null;   // förbrukad
    }
    const { work, ...rest } = u;
    return rest;
  }).filter(Boolean);
  next.improvements = improvements;
  next.improvedFor = improvedFor;
  next.roads = roads;
  if (Object.keys(forts).length) next.forts = forts;
  if (state.wrecks) next.wrecks = wrecks;
  if (Object.keys(harbors).length) next.harbors = harbors;
  if (Object.keys(bridges).length) next.bridges = bridges;
  // figurer som bränner (en hel runda, Gustafs önskemål 2026-12-07): det de bränner försvinner nu, om de inte anfallits
  const rz = razeDone(next, p), razed = rz.razed;
  next.units = rz.units;   // unit.raze tas bort även när det inte fanns något kvar att förstöra
  if (razed.length) {
    Object.assign(next, { improvements: rz.improvements, improvedFor: rz.improvedFor, roads: rz.roads, pillaged: rz.pillaged, wrecks: rz.wrecks });
    if (next.bridges) next.bridges = rz.bridges;
    if (next.forts) next.forts = rz.forts;
    if (next.harbors) next.harbors = rz.harbors;
  }

  // utrustning för spelaren som får turen: blir klar, eller räknar ned när resursen saknas
  next = moveClaims(next, p);   // anspråken följer med resursen innan nedräkningen
  { const settled = settleClaims(next, p);   // utrustning, byggnader och fästningar som räknar ned
    next.units = settled.units; next.cities = settled.cities;
    if (Object.keys(settled.forts).length || next.forts) next.forts = settled.forts;
    if (Object.keys(settled.bridges).length || next.bridges) next.bridges = settled.bridges;
    if (next.roads || Object.keys(settled.roads).length) next.roads = settled.roads; }

  // ensidiga diplomatival (regelversion 26, Gustafs beslut 2026-12-14) börjar gälla när den som valde avslutar sin tur,
  // om relationen fortfarande är densamma (annars har något annat hänt och valet gäller inte)
  if (next.pendingDiplomacy?.some(d => d.from === seat)) {
    for (const d of next.pendingDiplomacy.filter(d => d.from === seat && relationBetween(next, d.from, d.to) === d.at)) {
      const choice = diplomacyChoice(d.choice);
      if (choice?.revoke) next = revokePassage(next, d.from, d.to, d.rel);
      else if (d.rel) next = setRelation(next, d.from, d.to, d.rel);
    }
    next.pendingDiplomacy = next.pendingDiplomacy.filter(d => d.from !== seat);
  }
  // förskansning blir klar när ägarens nästa tur börjar (Gustafs beslut 2026-12-04, tidigare vid turslut)
  next.units = next.units.map(u => (u.owner === p && u.fortify === "pending" ? { ...u, fortify: "done" } : u));
  // nya handelsvägar är i gång när ägarens nästa tur börjat; den turens mat och produktion är redan räknad utan dem (regelversion 97)
  next.cities = next.cities.map(c => (c.owner === p && c.trades?.some(t => t.pending && !t.cut)
    ? { ...c, trades: c.trades.map(t => (t.cut ? t : (({ pending: _p, ...rest }) => rest)(t))) } : c));
  // sätet flyttar när ägarens nästa tur börjar, som förskansningen (Gustafs beslut 2026-12-06: tar en tur)
  if (next.cities.some(c => c.owner === p && c.capitalPending))
    next.cities = next.cities.map(c => (c.owner !== p ? c : (({ capital, capitalPending, ...rest }) => (c.capitalPending ? { ...rest, capital: true } : rest))(c)));

  // läkning: en figur som inte rört sig eller anfallit den här rundan får tillbaka hälsa – HEAL_CITY på en egen
  // boning, HEAL_HOME inom en egen boningsgräns, och utanför bara om den är förskansad (HEAL; Gustafs beslut
  // 2026-12-05); sedan börjar en ny runda för spelarens figurer
  // regelversion 53 (Gustafs beslut 2026-12-18): vänligt sinnades och allierades gränser räknas som den egna
  const healsAt = owner => owner === seat || (rulesAtLeast(state, 53) && ["friendly", "allied"].includes(relationBetween(state, seat, owner)));
  const home = new Set(state.cities.filter(c => healsAt(c.owner)).flatMap(c => cityTerritory(state.map, c)));
  // regelversion 59 (Gustafs beslut 2026-12-19): ingen läkning alls inom en fientlig gräns
  const hostile = new Set(!rulesAtLeast(state, 59) ? [] : state.cities
    .filter(c => c.owner !== seat && ["hostile", "war"].includes(relationBetween(state, seat, c.owner))).flatMap(c => cityTerritory(state.map, c)));
  const grid = gridOf(state.map);
  const cityTiles = new Set(state.cities.filter(c => c.owner === seat).map(c => grid.index(c.q, c.r)));
  const heals = healAmounts(state);
  const desert = [];   // egna enheter som öknen eller havet tog hälsa av: visas i ägarens nästa uppspelning
  next.units = next.units.map(u => {
    if (u.owner !== seat) return u;
    const { acted, ...rest } = u;
    const max = maxHp(u), tile = grid.index(u.q, u.r);
    if (!cityTiles.has(tile) && hazardFor(state, u, tile)) {
      const change = (!acted && u.fortify && home.has(tile) ? heals.home + HEAL : 0) - DESERT_DAMAGE;   // annars läker ingen där
      const hp = Math.min(max, unitHp(u) + change);
      if (change < 0) desert.push({ id: u.id, type: u.type, ...kindMark(u, state), at: [u.q, u.r], hp, max, ...(UNIT_TYPES[u.type]?.naval ? { sea: true, ...(hp <= 0 ? { cargo: state.units.filter(x => x.aboard === u.id).map(x => unitKind(x, state)) } : {}) } : {}) });
      return { ...rest, hp };
    }
    if (acted || max == null || unitHp(u) >= max) return rest;
    if (u.aboard != null && rulesAtLeast(state, 82)) return rest;   // ombord: ingen läkning
    const i = grid.index(u.q, u.r);
    if (rulesAtLeast(state, 83) && !UNIT_TYPES[u.type]?.naval && isSea(state.map.terrain[i])) return rest;   // i kanot eller eka: ingen läkning
    // regelversion 17 (Gustafs önskemål 2026-12-13): förskansning ger +1 utöver platsens läkning även på boningen och inom gränsen
    const extra = rulesAtLeast(state, 17) && u.fortify && (cityTiles.has(i) || home.has(i)) ? HEAL : 0;
    // regelversion 53: ett skepp i en egen hamn läker som en landenhet på en egen boning
    const inHarbor = rulesAtLeast(state, 53) && UNIT_TYPES[u.type]?.naval && harborOwner(state, i) === seat;
    const heal = (cityTiles.has(i) || inHarbor ? heals.city : home.has(i) ? heals.home : u.fortify && !hostile.has(i) ? HEAL : 0) + extra;
    return { ...rest, hp: Math.min(max, unitHp(u) + heal) };
  });
  if (desert.some(x => x.hp <= 0)) next.units = next.units.filter(u => !desert.some(x => (x.id === u.id || x.id === u.aboard) && x.hp <= 0));   // lasten går under med skeppet

  // forskning: boningarnas storlek ger poäng; när de räcker får spelaren teknologin
  const research = Array.from({ length: state.settings.players }, (_, s) => playerResearch(state, s));
  const techs = Array.from({ length: state.settings.players }, (_, s) => playerTechs(state, s));
  let mine = { ...research[p], points: round1(research[p].points + researchPerRound(state.cities, p, speedFactor(state.settings), loose, state.rulesVersion ?? 1)) };
  let learned = null;
  if (mine.tech && TECHS[mine.tech] && TECHS[mine.tech].available !== false && mine.points >= techCost(mine.tech, state.rulesVersion ?? 1)
    && !techs[p].includes(mine.tech)) {
    learned = mine.tech;
    techs[p] = [...techs[p], mine.tech];
    // en resurs som försvinner med teknologin (flinta med Bronssmide): utrustningen av den försvinner från spelarens
    // enheter, färdig eller på väg (Gustafs beslut 2026-12-15)
    const goneRes = Object.keys(RESOURCES).filter(r => RESOURCES[r].hiddenBy === learned);
    const goneGear = Object.keys(EQUIPMENT).filter(g => goneRes.includes(EQUIPMENT[g].resource));
    // och spelarens förädlingar av resursen (flintgruvorna) tas bort (Gustafs önskemål 2026-12-15)
    const goneTiles = Object.keys(next.improvements ?? {}).filter(i => goneRes.includes(next.improvements[i]) && improvementOwner(next, Number(i)) === p);
    if (goneTiles.length) {
      const improvements = { ...next.improvements }, improvedFor = { ...(next.improvedFor ?? {}) };
      for (const i of goneTiles) { delete improvements[i]; delete improvedFor[i]; }
      next.improvements = improvements; next.improvedFor = improvedFor;
    }
    if (goneGear.length) next.units = next.units.map(u => {
      if (u.owner !== p || !goneGear.some(g => u.gear?.[g])) return u;
      const gear = Object.fromEntries(Object.entries(u.gear).filter(([g]) => !goneGear.includes(g)));
      const { gear: _g, ...rest } = u;
      return Object.keys(gear).length ? { ...rest, gear } : rest;
    });
    mine = { ...mine, tech: null, points: rulesAtLeast(state, 10) ? 0 : round1(mine.points - techCost(learned, state.rulesVersion ?? 1)) };   // v10: inget överskott
  }
  research[p] = mine;
  next.research = research;
  next.techs = techs;
  if (built.length) {
    const explored = new Set(state.explored[p]);
    for (const i of visibleTiles(next, p)) explored.add(i);
    next.explored = state.explored.map((e, s) => (s === p ? [...explored].sort((a, b) => a - b) : e));
  }
  const units = next.units.map(u => { if (u.owner !== nextSeat) return u; const { riverStep, viaRiver, ...rest } = u; return { ...rest, mp: maxMoves(u) }; });
  return {
    state: { ...next, units, currentSeat: nextSeat, turn },
    event: { type: "end_turn", seat, payload: { nextSeat, turn, ...(built.length ? { built } : {}), ...(improved.length ? { improved } : {}), ...(roadsBuilt.length ? { roads: roadsBuilt } : {}), ...(fortsBuilt.length ? { forts: fortsBuilt } : {}), ...(starved.length ? { starved } : {}), ...(cancelled.length ? { cancelled } : {}), ...(stalled.length ? { stalled } : {}), ...(razed.length ? { razed } : {}), ...(desert.length ? { desert } : {}), ...(learned ? { learned } : {}) } },
  };
}

// ---- Uppspelning ----

// Vilka av de andras drag en spelare såg, för uppspelningen när det blir hens tur.
// events: händelser i ordning ({ id, seat, type, payload }). Steg spelaren inte såg blir null,
// så att inget utanför synhåll avslöjas; drag där inget steg syntes tas bort.
// Ger [{ id, seat, type: "move", unit: { id, type, owner }, path: [[q, r] | null, …] }
//    | { id, seat, type: "found_city", unitId, city: { id, owner, name, q, r } }
//    | { id, seat, type: "diplomacy", choice, relation }   (bara till den valet gällde)
//    | { id, seat, type: "captured", name, choice }   (bara till den som förlorade boningen)
//    | { id, seat, type: "resigned", kicked? }   (en spelare har gett upp eller kickats)
//    | { id, seat, type: "improved", resource, city, tile }   (egen arbetare har förädlat klart en ruta)
//    | { id, seat, type: "desert", unit: { id, type, owner }, at, hp, max, sea?, cargo? }   (bara till ägaren: öknen, eller havet (sea), tog 1 i hälsa; hp 0 = död)
//    | { id, seat, type: "stalled", name, build, resource? | attacked? | full? }   (eget bygge står still)
//    | { id, seat, type: "pillaged", resource, at }   (bara till ägaren av den förstörda utvinningen; seat = den som förstörde)
//    | { id, seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), resource, at }     (bara till ägaren: en figur har börjat bränna utvinningen)
//    | { id, seat, type: "attack", attacker, at, defender, civilians, attackerDied, defenderDied, moved, yourDamage?, dealtDamage? }].
export const REPLAY_TYPES = ["move", "found_city", "attack", "diplomacy", "capture", "pillage", "raze", "resign", "end_turn"];
// events kan börja med spelarens eget senaste turslut: där kan en förstörelse hos spelaren ha blivit klar
// (den blir klar när den förstörandes tur börjar, alltså när föregående spelare avslutar sin tur).
export function replayFor(events, seat) {
  const out = [];
  const razedNote = (e, x) => out.push({ id: e.id, seat: e.payload?.nextSeat, type: "pillaged", resource: x.resource, at: x.at });
  for (const e of events) {
    if (e.seat === seat) {
      if (e.type === "end_turn") for (const x of e.payload?.razed ?? []) if (x.kind === "improvement" && x.owner === seat) razedNote(e, x);
      // öknen tog hälsa när spelaren avslutade sin tur (regelversion 108): först i uppspelningen, eftersom det hände före de andras drag
      if (e.type === "end_turn") for (const x of e.payload?.desert ?? []) out.push({ id: e.id, seat, type: "desert", unit: { id: x.id, type: x.type, owner: seat, ...(x.kind ? { kind: x.kind } : {}) }, at: x.at, hp: x.hp, max: x.max, ...(x.sea ? { sea: true, cargo: x.cargo ?? [] } : {}) });
      continue;
    }
    if (e.type === "attack") {
      // anfall: den som såg det får veta vad som hände; hälsa visas bara för egna figurer
      const p = e.payload ?? {};
      if (p.captured?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: p.captured.name, choice: p.captured.choice, ...(p.captured.improvements ? { improvements: p.captured.improvements } : {}), ...(p.captured.revoked ? { revoked: p.captured.revoked } : {}) });
      if (p.hostileTo === seat) out.push({ id: e.id, seat: e.seat, type: "attacked" });   // anfallen utanför gränsen: en ruta
      if (p.warTo === seat) out.push({ id: e.id, seat: e.seat, type: "attacked", war: true });   // anfallen inom gränsen: krig
      if (!Array.isArray(p.seenBy) || !p.seenBy.includes(seat)) continue;
      out.push({ id: e.id, seat: e.seat, type: "attack", attacker: p.attacker, at: p.at, defender: p.defender, civilians: p.civilians ?? [],
        attackerDied: p.attackerDied, defenderDied: p.defenderDied, moved: p.moved, ranged: !!p.ranged, ...(p.ship ? { ship: p.ship } : {}), ...(p.wall ? { wall: p.wall } : {}),
        // den anfallnas ägare: skadan den egna figuren tog och skadan den gav anfallaren (Gustafs önskemål 2026-12-06)
        ...(p.defender?.owner === seat ? { yourDamage: p.toDefender, dealtDamage: p.toAttacker, ...(p.razeStopped ? { razeStopped: true } : {}), ...(p.fortifyStopped ? { fortifyStopped: true } : {}) } : {}) });
      continue;
    }
    // turslutet som gav spelaren turen: rutor som spelarens arbetare förädlat klart (en ruta var, Gustafs beslut 2026-12-05)
    if (e.type === "end_turn") {
      const p = e.payload ?? {};
      if (p.nextSeat === seat) for (const x of p.improved ?? []) out.push({ id: e.id, seat: e.seat, type: "improved", resource: x.resource, city: x.city ?? null, tile: x.tile });
      // matbrist: en enhet försvann eller boningen krympte (Gustafs beslut 2026-12-06)
      // ett bygge som avbröts när förutsättningen försvann (regelversion 72)
      if (p.nextSeat === seat) for (const x of p.cancelled ?? []) out.push({ id: e.id, seat: e.seat, type: "cancelled", name: x.name, build: x.build, why: x.why, lost: !!x.lost });
      // ett bygge som står still: en resurs saknas eller boningen har anfallits (Gustafs önskemål 2026-12-22)
      if (p.nextSeat === seat) for (const x of p.stalled ?? []) out.push({ id: e.id, seat: e.seat, type: "stalled", name: x.name, build: x.build, ...(x.attacked ? { attacked: true } : x.full ? { full: true } : { resource: x.resource }) });
      if (p.nextSeat === seat) for (const x of p.starved ?? []) out.push({ id: e.id, seat: e.seat, type: "starved", name: x.name, unitType: x.unitType ?? null, shrank: !!x.shrank });
      // en förstörelse som blev klar: ägaren får veta det (Gustafs önskemål 2026-12-07; den förstörande är nextSeat)
      for (const x of p.razed ?? []) if (x.kind === "improvement" && x.owner === seat) razedNote(e, x);
      continue;
    }
    // en spelare har gett upp: alla andra får veta det (en ruta)
    if (e.type === "resign") { out.push({ id: e.id, seat: e.seat, type: "resigned", ...(e.payload?.kicked ? { kicked: true } : {}) }); continue; }
    // en figur har börjat bränna spelarens utvinning (klart när den förstörandes nästa tur börjar): ägaren får veta det
    if (e.type === "raze") {
      const p = e.payload ?? {};
      if (p.kind === "improvement" && p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), resource: p.resource, at: p.at });
      if ((p.kind === "bridge" || p.kind === "fort" || p.kind === "harbor") && p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "razing", ...(p.unitType ? { unitType: p.unitType } : {}), kind: p.kind, at: p.at });
      continue;
    }
    // förstörd förädling (spel från före v0.240, då det skedde direkt): ägaren får veta det (en ruta, spelas inte upp)
    if (e.type === "pillage") {
      const p = e.payload ?? {};
      if (p.owner === seat) out.push({ id: e.id, seat: e.seat, type: "pillaged", resource: p.resource, at: p.at });
      continue;
    }
    // valet efter en vunnen närstrid mot en boning: den förra ägaren får veta det
    if (e.type === "capture") {
      const c = e.payload?.captured;
      if (c?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: c.name, choice: c.choice });
      continue;
    }
    // diplomati riktad till spelaren (förolämpning, krigsförklaring …): visas som en ruta, spelas inte upp
    if (e.type === "diplomacy") {
      const { other, choice, relation, answer, proposal, pending, third } = e.payload ?? {};
      if (other === seat && !proposal) out.push({ id: e.id, seat: e.seat, type: "diplomacy", choice, relation, ...(answer ? { answer } : {}), ...(pending ? { pending } : {}), ...(third != null ? { third } : {}) });
      // gemensamt krig: den tredje får veta vilka två som förklarat krig
      if (third === seat && answer === "accepted") out.push({ id: e.id, seat: e.seat, type: "diplomacy", choice: "jointWar", relation: "war", with: other });
      continue;
    }
    if (e.type === "found_city") {
      const { unitId, city, seenBy } = e.payload ?? {};
      if (city && Array.isArray(seenBy) && seenBy.includes(seat)) out.push({ id: e.id, seat: e.seat, type: "found_city", unitId, city });
      continue;
    }
    if (e.type !== "move") continue;
    const { unit, path, seenBy, captured } = e.payload ?? {};
    // den som förlorade en boning får veta det (en ruta, spelas inte upp)
    if (captured?.from === seat) out.push({ id: e.id, seat: e.seat, type: "captured", name: captured.name, choice: captured.choice });
    if (e.payload?.intruded?.includes(seat)) out.push({ id: e.id, seat: e.seat, type: "intruded" });   // in inom gränsen: krig
    if (!Array.isArray(path) || !Array.isArray(seenBy)) continue;
    const seen = path.map((step, i) => (seenBy[i]?.includes(seat) ? step : null));
    if (seen.some(step => step != null)) out.push({ id: e.id, seat: e.seat, type: "move", unit, path: seen });
    // platsbyte: den andra figuren går tillbaka till den förstas ruta
    const sw = e.payload?.swap;
    if (sw && Array.isArray(sw.path) && Array.isArray(sw.seenBy)) {
      const swSeen = sw.path.map((step, i) => (sw.seenBy[i]?.includes(seat) ? step : null));
      if (swSeen.some(step => step != null)) out.push({ id: e.id, seat: e.seat, type: "move", unit: sw.unit, path: swSeen });
    }
  }
  return out;
}
