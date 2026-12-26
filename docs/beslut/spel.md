# Spelet: server, lobby, start, uppspelning, hastighet

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Servern bestämmer allt; webbläsaren får bara spelarens vy (fog of war, ingen seed).
  Optimistisk låsning med `games.version`. Händelser i `game_events` (med vem som såg vad).
- Nytt spel = en lobby utan karta. Värden har plats 1, andra tar lediga platser via kod/länk och
  väljer civilisation (Sverige, England, Frankrike, Rom; unika, ännu utan effekt). Värden startar
  (minst 2); då skapas världen för just de spelarna och startplatserna lottas. Ingen hot-seat.
- Gustafs beslut 2026-12-06: Ryssland tas bort och ersätts av Frankrike (trikolor; städer Paris, Orléans, Reims …).
- Start: en nybyggare och en krigare (grottmänniska med klubba) per spelare.
- Uppspelning av andras drag (det man kunde se) när ens tur börjar, med Hoppa över och
  "▶ Förra rundan".
- Hastighet väljs i "Nytt spel" (`settings.speed`, `GAME_SPEEDS` i rules.js): Långsam 0,6, Medel 1,
  Snabb 1,4. Bara Medel går att välja än (`available`). Faktorn multipliceras med produktionen
  (`cityYields(map, city, speedFactor(settings))`), senare även forskning m.m. Mat påverkas inte (än).
  Produktionen avrundas till en decimal. Spel utan `speed` räknas som Medel.
- Lobbyns spelarlista (Gustafs beslut 2026-12-03): ingen numrering och ingen etikett "värd" – värden är
  alltid den som står överst. Etiketten "du" finns kvar.
- Lobbyn utan texterna om hur många platser som är fyllda och utan förklaringen under "Börja spela";
  bara en kort rad om varför knappen är grå (Gustafs beslut 2026-12-03).
- Gustafs önskemål 2026-12-07 (v0.236): i lobbyn kan spelaren byta sitt namn (förvalt "Spelare N"). Det egna namnet är en knapp
  med en penna; den öppnar ett fält med Spara och Avbryt (serveråtgärd `rename_player`, regel i src/shared/players.js).
  Claudes val: bara i lobbyn, högst 20 tecken, unikt i spelet (stora och små bokstäver räknas lika).

## Resultat vid turens början (2026-12-04)
- Gustafs beslut 2026-12-04: färdigforskade teknologier, klar produktion, tillväxt, arbetares arbete (förädling, vägar)
  m.m. ska dyka upp först när det blir spelarens tur igen, inte direkt när hen trycker på avsluta tur. Servern räknar
  därför det här i `endTurn` för spelaren som får turen (`p = nextSeat`): boningar samlar, byggen blir klara, arbetare
  räknas ned, forskningen räknas. Förskansning, läkning och ny förflyttning ligger kvar vid turens slut. Antalet egna
  turer det tar är oförändrat; texterna säger "klar när din nästa tur börjar". Test: `tests/turstart.mjs`.

## Relationer mellan civilisationer (2026-12-04)
- Gustafs beslut 2026-12-04: fem stadier – Krig, Fientlig, Neutral, Vänlig, Allierade (`RELATIONS`, `RELATION_NAMES` i relations.js).
  Alla börjar på Neutral. Vad som flyttar mellan stadierna och vad de innebär beskriver Gustaf senare.
- Relationen gäller ett par och är densamma åt båda hållen (`state.relations` { "a-b": stadium }, saknas = neutral; Claudes förslag).
- Upptäckt (Claudes förslag om hur): ömsesidig – när någon av två spelare ser en enhet eller boning som tillhör den andra har
  båda träffats (`state.met`, `updateContacts`, körs av servern efter varje drag). Vyn skickar `contacts` [{ seat, relation }].
- Gustafs beslut 2026-12-04: en upptäckt civilisation får en rund knapp uppe till höger, till vänster om turknappen (spelarens
  färg, civilisationens begynnelsebokstav; namn och relation när man håller över). På sikt öppnar den en dialog; nu händer inget.
- Gustafs beslut 2026-12-04 (rättning): i uppspelningen står en figur som gått kvar där den slutade (om det är inom synhåll)
  resten av uppspelningen, i stället för att försvinna när nästa figur spelas upp. Går eller strider den igen ersätts den.
- Gustafs beslut 2026-12-04: knappen "▶ Förra rundan" försvinner när spelaren börjat flytta figurer (någon egen figur har gått eller handlat den här turen).
- Gustafs beslut 2026-12-04: anfall mot en annan spelares enhet utanför dennes gränser → relationen blir Fientlig (för båda).
  Att gå in på en ruta inom en annan spelares gräns (utan lov – lov finns inte än) eller anfalla dennes enheter inom gränsen
  → Krig. Relationen blir aldrig bättre av detta (krig förblir krig); de två räknas också som upptäckta (`worsenRelation`,
  `borderOwners` i relations.js och territory.js; i applyMove och applyAttack). Hur man blir vänner igen bestäms senare.
- Gustafs beslut 2026-12-04: ingen chatt i dialogrutan, bara val som beror på relationen (`DIPLOMACY` i relations.js, fylls på
  över tid; `applyDiplomacy`, serveråtgärd `diplomacy`, bara på den egna turen). Neutral: "Förolämpning" → Fientlig,
  "Förklara krig" → Krig. Infosymbolen på valet säger vad relationen blir.
- Gustafs beslut 2026-12-04: den som ett diplomatival riktas mot får en ruta när hens tur börjar ("England har förklarat krig
  mot dig!" / "… har förolämpat dig!", med den nya relationen), stängs med OK. Händelsen följer med uppspelningen
  (`replayFor`, bara till den valet gällde) men spelas inte upp; visade val sparas i webbläsaren per spel.
- Gustafs beslut 2026-12-04: Fientlig har valen "Begär att upphöra med fientligheterna" (den andra spelaren måste acceptera;
  då blir relationen Neutral – Claudes tolkning) och "Förklara krig" (→ Krig). En begäran (`ask` i DIPLOMACY, `state.proposals`,
  `respondProposal`, serveråtgärd `respond`) väntar tills mottagaren svarar på sin tur: en ruta med Acceptera/Avböj när turen
  börjar, och i dialogrutan. Ändras relationen på annat sätt gäller begäran inte längre. Den som begärde får en ruta med svaret.
- Gustafs önskemål 2026-12-11 (v0.311): knappen heter "Begär slut på fientligheter" (förut "Begär att upphöra med fientligheterna",
  som bröts på fyra rader). Knappen är grön (`.primary.peace`), liksom "Begär fred" (v0.313); "Förklara krig" är röd (`.primary.war`, v0.314), liksom "Förolämpning" (v0.315). Rubriken är civilisationen med spelarens namn inom parentes, t.ex. "England
  (Test1)", och raden under visar bara ansiktet och relationen (v0.316).
- Gustafs önskemål 2026-12-11 (v0.317): vid Neutral finns valet "Komplimang" (först i raden, grön knapp). Det fungerar som
  förolämpningen men åt andra hållet: relationen blir Vänlig direkt, utan svar från den andra, som får notisen "… har gett dig en
  komplimang!". Vid Vänlig finns inga val än. Ett nytt val stör inte pågående spel, så ingen ny regelversion.
- Gustafs önskemål 2026-12-11 (v0.318): "Begär fri passage" (grön knapp) vid Neutral och Vänlig. Den andra spelaren måste acceptera;
  då får den som begärt flytta sina enheter inom den andras gräns utan att det blir krig (ingen varning heller). Inte ömsesidigt:
  den andra måste själv begära. Accepteras den vid Neutral blir relationen Vänlig (v0.319); vid Vänlig ändras den inte. `state.passage["a>b"]`, `hasPassage`; vyn får de passager spelaren är med i.
  Dialogrutan visar "Du har fri passage inom deras gräns" / "De har fri passage inom din gräns", och valet försvinner när man har den.
  Claudes val: blir relationen fientlig eller krig försvinner den fria passagen åt båda hållen; anfall inom gränsen är krig som förut.
  Nytt val, stör inte pågående spel, så ingen ny regelversion.
- Gustafs önskemål 2026-12-11 (v0.320): "Begär allians" (grön knapp) vid Vänlig; den andra måste acceptera, då blir relationen Allierade.
  Villkor: den andra får inte vara i krig med någon man själv är allierad med, och tvärtom (`allianceBlock`). Annars är knappen grå och
  går inte att trycka på, och info-knappen säger varför ("… är i krig med din allierade …" / "du är i krig med …, som är allierad med
  …"). Servern kontrollerar villkoret både när man begär och när den andra accepterar. Allierade har fri passage genom varandras
  gränser åt båda hållen (`hasPassage`). Nytt val, ingen ny regelversion.
- Gustafs önskemål 2026-12-11 (v0.321): vid Allierade finns "Avsluta allians" (röd knapp, på egen hand utan svar); relationen blir
  Vänlig och den ömsesidiga fria passagen försvinner. Den andra får notisen "… har avslutat er allians."
- Gustafs önskemål 2026-12-11 (v0.323, ersätter v0.322 där kriget spreds av sig självt): allianskallelse. Hamnar en allierad i krig med
  en tredje spelare (krigsförklaring åt något håll, eller annat som ger krig: intåg i en gräns, anfall inom gränsen) får den andra i
  alliansen en ruta när hens tur börjar: "Din allierade X är i krig med Y. Vill du hedra alliansen och också förklara Y krig?" med
  "Förklara krig" och "Avstå". Förklara krig → krig med Y (som i sin tur ger Y:s allierade frågan); Avstå → inget krig, men
  alliansen upphör och relationen blir Vänlig (v0.324), och den allierade får notisen om det. Frågan måste besvaras under turen:
  turen går inte att avsluta innan (frågan visas igen vid tryck på timglaset). Fientlighet ger ingen fråga. `state.calls`, `openCalls`,
  `answerCall`, serveråtgärd `answer_call`. Frågan gäller bara så länge alliansen och kriget består; Claudes val: den som är allierad
  med båda sidor får ingen fråga.
- Gustafs beslut 2026-12-04: vid Krig finns bara valet "Begär fred", en begäran som den andra måste acceptera (som begäran om
  att upphöra med fientligheterna). Accepterad fred ger Neutral (Gustafs beslut 2026-12-04; först Fientlig).
- Gustafs beslut 2026-12-04: en spelare som förlorat alla sina boningar (tagna eller raserade) är ute och får en ruta "Game over".
  Hos de andra blir civilisationens knapp genomskinlig. Claudes förslag (för att spelet inte ska fastna): den utslagnas enheter
  försvinner och hens turer hoppas över (`state.eliminated`). Vem som vinner är inte bestämt än.
- Gustafs beslut 2026-12-05 (v0.153): varningsruta före ett drag som försämrar relationen – en förflyttning in i en annan spelares
  gräns (→ Krig) eller ett anfall (inom den anfallnas gräns → Krig, annars → Fientlig). Texten "Varning – detta kommer innebära" och
  sedan "Krig" eller "Fientlighet" (med vem), knapparna "Ja" (fortsätt) och "Nej" (avbryt). Visas bara om relationen blir sämre än den
  är (`moveRelationRisks`/`attackRelationRisks` i relations.js, samma regler som servern; `warnRelation` i gameview.js). Vid anfall visas
  den när man tryckt Anfall i anfallsrutan; vid intåg i en boning före valet ta över/rasera. Med vem: Claudes tillägg.
- Rättelse 2026-12-10 (v0.303, efter att en spelare i 7WF6 hamnade i krig utan varning): andras gränser syntes bara om boningens
  egen ruta var utforskad, men servern räknade hela gränsen. Gick man in på en gränsruta till en boning man inte sett kom ingen
  varning, och ingen gränslinje syntes heller. Vyn skickar nu sådana gränsrutor (`foreignBorders`, bara ägaren och de utforskade
  rutorna); varningen (`borderOwners`) och gränslinjen tar med dem.
- Gustafs beslut 2026-12-05 (v0.166): när bara en spelare är kvar (alla andra har förlorat sina boningar) har hen vunnit (`state.winner`,
  sätts i `captureCity`; i vyn `winner`). Servern sätter spelets status till `finished` (inga fler drag; i listan "Avslutat"). Vinnaren
  får rutan "Du har vunnit!" med OK, som tar hen till startsidan (`announceVictory` i gameview.js).
- Gustafs beslut 2026-12-05 (v0.167): när vinnaren trycker OK i vinstrutan raderas det avslutade spelet helt ur databasen (spelet, spelarna
  och händelserna; serveråtgärd `close_game`, bara vinnaren och bara när spelet är `finished`). Stänger vinnaren fliken utan OK ligger
  spelet kvar tills hen öppnar det igen och trycker OK.
- Gustafs beslut 2026-12-05 (v0.168): pilen ‹ (till startsidan) under ett pågående spel frågar "Vill du ge upp eller bara ta en paus?" med
  "Ge upp", "Paus" (till startsidan som förut) och "Avbryt" (`askLeave` i gameview.js). Ge upp = samma som att förlora sin sista boning:
  ute, enheterna försvinner; boningarna blir ruiner (Claudes val). Går även utanför ens tur; är det ens tur går turen vidare. Är bara en
  spelare kvar har hen vunnit (`resign` i leaving.js, serveråtgärd `resign`). De andra får rutan "X har gett upp." Den som gett upp kommer
  till startsidan.
- Gustafs beslut 2026-12-06: alla spel och alla anonyma inloggningar raderades. Webbläsaren loggar nu in på nytt av sig själv när servern svarar att inloggningen inte finns (401 i `call`, api.js; v0.227).
- Gustafs beslut 2026-12-06 (v0.228): att anlägga en boning vars gräns omfattar en annan spelares förädling, eller utöka gränsen över en sådan ruta, är en fientlig handling: relationen blir fientlig (om den inte redan är sämre). Först kommer varningsrutan ("Varning – detta kommer innebära … Fientlig med …") med Ja och Nej (`foundRelationRisks`, `expandRelationRisks`, `claimedImprovementOwners`). Vid Nej vid utökning väljer man en annan ruta.
- Gustafs önskemål 2026-12-08 (v0.247): "Byt enhet eller app" på startsidan. Den gamla inloggningen visar en flytta-kod
  (6 tecken, gäller 10 minuter, en i taget); skrivs den in på den nya enheten (eller i hemskärmsappen på iPhone) flyttar
  servern platserna i alla spel, och de spel den skapat, till den nya inloggningen (`move_code`/`move_claim` i index.ts,
  tabellen `move_codes`, src/client/move.js). Claudes val: spel där den nya inloggningen redan är med hoppas över; spelen
  syns sedan inte längre i den gamla webbläsaren.
- Gustafs önskemål 2026-12-08 (v0.249): notisen säger bara "Din tur! (KOD)" med spelets kod, så att man ser vilket spel det gäller; trycket öppnar spelet.
- Gustafs önskemål 2026-12-08 (v0.253): påminnelse "Påminnelse: din tur! (KOD)" till den vars tur det är efter tre timmar
  utan aktivitet (inget sparat drag och ingen påminnelse sedan dess), inte 21.00–09.00 svensk tid; det som infaller på natten
  skickas strax efter 09.00. pg_cron-jobbet `civalite-remind` anropar servern var 15:e minut med hemligheten i tabellen
  `cron_config`; skickade påminnelser i `turn_reminders`. Claudes val: påminnelsen upprepas var tredje timme så länge
  ingenting händer.
- Gustafs beslut 2026-12-09 (v0.255): regelversion per spel (`RULES_VERSION`, `state.rulesVersion`, `rulesAtLeast` i rules.js).
  Ett spel får versionen när det skapas och behåller den, så att regeländringar kan läggas på main utan att störa pågående
  spel. Version 2: att förstöra en utvinning eller bro tar en runda och avbryts vid anfall; påbörjad förskansning avbryts
  vid anfall. Spel skapade före v0.255 har version 1 och spelar vidare med de gamla reglerna.
- Gustafs önskemål 2026-12-09 (v0.262): har alla andra gett upp säger vinstrutan "Alla andra har gett upp." (blandat:
  "… har gett upp eller förlorat sina boningar"). Spelet noterar vilka som gett upp (`state.resigned`); spel där någon
  gav upp före v0.262 visar den vanliga texten.
- Gustafs önskemål 2026-12-09 (v0.265): service workern (sw.js) registreras alltid och låter webbläsaren fråga servern
  om spelets egna filer varje gång (`cache: "no-cache"`), så att en ny version inte blandas med gamla skript ur
  webbläsarens minne (GitHub Pages: 10 minuter). Inget sparas för att spela utan nät.
- Gustafs önskemål 2026-12-09 (v0.279): fem nya civilisationer: Kina, Spanien, Zulu, Ottomanerna och Aztekerna (Gustaf
  skrev "Aztek"; Claudes val: "Aztekerna" som "Ottomanerna"). Claudes val: flaggorna (Kina röd med gula stjärnor, Spanien
  rött-gult-rött, Zulu sköld med spjut, Ottomanerna röd med vit halvmåne och stjärna, Aztekerna turkos med en sol) och
  boningsnamnen.
- Gustafs beslut 2026-12-09 (v0.283): alla spel raderades inför en större uppdatering, och koden för regelversionerna 1–3
  togs bort (förstöra tar alltid en runda, förskansning avbryts vid anfall, Fiske finns, gränsen växer vid varje ny
  storlek). Systemet finns kvar (`RULES_VERSION` = 1, `rulesAtLeast`, `fromRules` i techs.js) för framtida ändringar.
- Gustafs önskemål 2026-12-09 (v0.284): spelarkonto krävs för att spela: spelarnamn (2–20 tecken, unikt utan hänsyn till
  stora och små bokstäver) och en fyrsiffrig kod. Varje enhet loggar fortfarande in anonymt hos Supabase, och servern
  kopplar inloggningen till kontot (`account_sessions`); spelen och notiserna hör till kontot (`game_players.user_id` =
  kontots id), så samma konto når sina spel från alla enheter och spelen går inte förlorade med webbläsaren.
  Spelarnamnet används i lobbyn. Borttaget: flytta-kod ("Byt enhet eller app") och namnbyte i lobbyn.
  Claudes val: fem felaktiga koder i rad spärrar kontot i 15 minuter; koden sparas som PBKDF2-SHA256 med salt; en
  glömd kod kan bara återställas av Gustaf (via Claude i databasen); "Logga ut" finns på startsidan.
- Gustafs önskemål 2026-12-09 (v0.285): startsidan visas alltid först. Inloggningen är en ruta ovanpå som dyker upp när man
  trycker Skapa nytt spel, Gå med, öppnar en länk till ett spel eller trycker Logga in längst ned; efter inloggningen görs
  det man ville. Dina spel syns bara när man är inloggad. Rutan har Avbryt.
- Gustafs önskemål 2026-12-12 (v0.339): "Återkalla fri passage" (röd knapp) när den andra har fri passage inom ens gräns genom en
  accepterad begäran (inte genom alliansen). Vid Vänlig blir relationen Neutral, vid Neutral ändras den inte. Den andras enheter inom
  gränsen flyttas direkt till närmaste ruta utanför där de kan stå (inte in i en annan gräns de saknar passage till, inte på en annans
  boning eller enhet; förskansning och arbete avbryts). Den andra får notisen "… har återkallat din fria passage." `revokePassage`.
  Nytt val, ingen ny regelversion.
- Gustafs önskemål 2026-12-12 (v0.346, regelversion 14): avböjer man en begäran om fri passage blir relationen Neutral (från Vänlig;
  vid Neutral ändras den inte). Rutan med begäran säger det. Att återkalla fri passage gör redan relationen Neutral (v0.339).
- Gustafs önskemål 2026-12-12 (v0.348): varje spelare börjar med en bosättare och två krigare (förut en krigare). Krigarna står på
  de två bästa grannrutorna (lättast att gå på, sedan bäst mark). Gäller nya spel; påverkar inte pågående, så ingen ny regelversion.
- Gustafs önskemål 2026-12-12 (v0.349): i lobbyn väljer man färg bland de sex spelarfärgerna (rund knapp per färg under ens plats;
  färger som andra valt är gråa). Serveråtgärd `choose_color`, sparas i `game_players.color`; den som går med får första lediga
  färg. Spelet använder den valda färgen överallt (`colorOf` i gameview.js); utan val platsens färg som förut.

## Turlogg (2026-12-13)
- Gustafs önskemål 2026-12-13 (v0.388): varje spelarkonto har en logg över hur lång tid dragen tar, från att turen lämnades
  över från en annan spelare tills spelaren avslutar sin tur. Startsidan visar "snitt per drag" bredvid spelarnamnet, i timmar
  med en decimal, i dygn när snittet är över ett dygn (`formatTurnTime`, test `tests/turlogg.mjs`). Tabellen `turn_log`
  (konto, spelkod, runda, start, slut, sekunder); `games.turn_started_at` sätts i `saveState` när turen går till en annan plats.
  Claudes val: spelets första tur räknas inte (den lämnades inte över), inte heller tur som slutar med Ge upp; loggen fylldes i
  i efterhand ur `game_events` för spel som fanns kvar; loggen ligger kvar när spelet raderas.
- Gustafs önskemål 2026-12-13 (v0.389): speltempo väljs i Nytt spel (`settings.tempo`, `GAME_TEMPOS` i players.js): "Var på tå"
  (snitt per drag högst 1 timme), "Så snart du kan" (1 timme till 1 dygn, förval) och "Ses nästa vecka" (över 1 dygn). Tempot visas
  när man går med (länk) och i lobbyn. Passar ens snitt inte tempot kommer en varningsruta med "Gå med ändå"/"Avbryt", även när
  man går med med kod. Konto utan snitt passar alla tempon (Gustafs beslut). Äldre spel utan tempo: ingen rad, ingen varning.
- Gustafs önskemål 2026-12-13 (v0.390): spelarnamnen i lobbyn (och i listan när man går med) går att trycka på; en ruta visar när
  kontot skapades, antal spel och snitt per drag (serveranrop `player_info`). Claudes val: antal spel = startade spel som finns kvar
  plus raderade spel som finns i turloggen; lobbyer räknas inte. Spel raderade före turloggen (2026-12-13) syns inte.
- Gustafs önskemål 2026-12-13 (v0.391): det egna namnet på startsidan ("Inloggad som …") öppnar samma ruta; texten med snitt per
  drag på startsidan är borttagen.
- Gustafs beslut 2026-12-13 (v0.392): natten 00–06 svensk tid räknas inte i snitt per drag (`awakeSeconds` i players.js, med sommartid).
  Loggen sparar hela tiden (`seconds`); natten räknas bort när snittet räknas ut, så det gäller även redan loggade drag.
- Rättelse 2026-12-13 (v0.393): dubbla "Din tur"-notiser på samma telefon (Toll83 hade fyra Apple-prenumerationer). Webbläsaren
  skickar nu ett slumpat enhets-id (localStorage `civalite-device`) med `push_subscribe`, och servern tar bort enhetens äldre
  prenumerationer (`push_subscriptions.device_id`). Äldre rader utan id ligger kvar tills de tas bort.
- Gustafs önskemål 2026-12-14 (v0.414): speltempot "Ses nästa vecka" heter "Om en dag eller två" (nyckeln `week` är kvar).
- Gustafs önskemål 2026-12-14 (v0.415): texten under speltempot i Nytt spel är tempots `desc` ("Du väntas göra ditt drag snabbt så
  andra inte behöver vänta länge" / "… så snart du har möjlighet men max ett dygn" / "Lugnaste tempot, ingen särskild förväntan").
- Gustafs önskemål 2026-12-14 (v0.416): den som går med utan snitt per drag får också en ruta, med tempots `newcomer`-text
  (Var på tå / Så snart du kan: förväntan och att värden kan kicka; Om en dag eller två: att spelet är långsamt). Knappen heter
  då "Gå med". Obs: det finns ännu inget sätt för värden att kicka en spelare ur lobbyn.
- Gustafs önskemål 2026-12-14 (v0.418): värden kan kicka en spelare ur lobbyn med ett rött kryss längst till höger på spelarens rad
  (serveranrop `kick_player`; bara värden, bara i lobbyn). Platsen blir ledig. Den kickade hamnar i startmenyn med rutan "Du har
  blivit kickad av värden" nästa gång spelet hämtas (lobbyn frågar var 5:e sekund); tabellen `game_kicks` håller beskedet tills dess.
  Den kickade kan gå med igen via länken (Claudes val). Ingen fråga "Är du säker?" innan kicken.
- Gustafs önskemål 2026-12-14 (v0.419): den med snitt per drag högst en timme som går med i ett spel med "Så snart du kan" eller
  "Om en dag eller två" får texten "Detta spel matchar inte ditt snabba spelartempo, om det inte är i linje med dina förväntningar
  på spel - ta ingen plats i spelarlobbyn". Övriga som inte passar tempot: som förut.
- Gustafs önskemål 2026-12-14 (v0.420): snitt mellan en timme och ett dygn i ett "Om en dag eller två"-spel: "I det här spelet kan
  det dröja en dag eller mer innan en spelare gör sitt drag. Du har ett genomsnitt på mellan en timma och en dag. Om detta inte är i
  linje med dina förväntningar - ta ingen plats i spelarlobbyn".
- Gustafs önskemål 2026-12-14 (v0.421): långsammare snitt än spelets tempo: "Din genomsnittstid är långsammare än det speltempo som
  förväntas. Värden kan kicka dig för detta om du tar en plats i spelarlobbyn." Den allmänna rutan finns inte längre.
- Gustafs önskemål 2026-12-14 (v0.424): diplomativalet "Avbryt vänlighet" finns bara vid Vänlig (röd knapp). Det tar en runda:
  relationen blir Neutral när den som avbröt får sin nästa tur (`state.pendingDiplomacy`, endTurn), om den fortfarande är Vänlig.
  Den andra får beskedet direkt ("… har avbrutit er vänlighet. Relationen blir neutral när deras nästa tur börjar."); dialogrutan
  visar att det väntar och valet syns inte under tiden. Fri passage påverkas inte (som vid Neutral annars). Gäller alla spel.
- Gustafs beslut 2026-12-14 (v0.425): Avbryt vänlighet får effekt direkt för båda (relationen blir Neutral med en gång); den andra
  får beskedet "… har avbrutit er vänlighet. Relationen är nu neutral." Uppskjutningen (pendingDiplomacy) används inte längre.
- Gustafs beslut 2026-12-14 (v0.426, regelversion 26): ensidiga diplomatival – Komplimang, Förolämpning, Förklara krig, Avbryt
  vänlighet, Avsluta allians – börjar gälla när den som valde avslutar sin tur (`state.pendingDiplomacy`, `diplomacyDelayed`,
  endTurn). Den som valde får en ruta "… gäller från nästa spelares tur. Du ser den nya relationen när din nästa tur börjar.";
  under resten av turen finns inga fler val mot samma spelare. Den andra får beskedet på sin tur, när relationen redan gäller.
  Krig: allierade får frågan när kriget börjar gälla. Begäran och återkallad passage: som förut. Äldre spel: direkt som förut.
- Gustafs beslut 2026-12-14 (v0.427, regelversion 26 – inga sådana spel hade startat): även Återkalla fri passage gäller först när
  den som återkallade avslutar sin tur; då försvinner passagen och enheterna flyttas ut.
- Gustafs önskemål 2026-12-14 (v0.444): diplomatirutan visar också civilisationens relationer med de andra civilisationer man själv
  har mött ("Deras relationer:", med färgprick och smiley; "har inte mötts" om de inte har mötts). Vyn: `contacts[].others`.
  Utslagna civilisationer visas inte. v0.445: relationen med en själv står överst i listan ("Du: …") i stället för på egen rad.
- Gustafs önskemål 2026-12-15 (v0.464, ändrar 2026-12-14): dialogen med en annan civilisation visar alltid "Din relation:" med
  smiley och relationen, och till höger knappen "Se alla relationer". Den öppnar en liten ruta (samma som infosymbolerna) med
  deras relationer: med dig först, sedan med andra du har mött ("har inte mötts" annars; "De har inte mött någon annan
  civilisation." när listan är tom). Förut stod listan direkt i dialogen och bara när de hade mött fler än dig.
- Gustafs önskemål 2026-12-25 (v0.891, ändrar 2026-12-15): "Se alla relationer" öppnar en översikt (`openRelations` i gameview.js,
  ritas av relations.js): alla platser i spelet i en ring med dig längst ner, streckade linjer i relationens färg med smiley mellan dem
  som har mötts. De du inte har mött är tomma platser (antalet spelare syns ändå i lobbyn). Civilisationen du kom från är framlyft; ett
  tryck på en annan lyfter fram dess linjer, ett tryck till eller på tom yta visar alla. Utslagna: nedtonade, utan linjer. Krysset, Esc
  och klick utanför går tillbaka till dialogen. v0.894: knappen finns också i den egna rutan och öppnar då med alla linjer tända. Bakgrunden är beige som oupptäckt mark på jordgloben (hans val före kartans gråvita).
- Gustafs önskemål 2026-12-18 (v0.557): snitt per drag i spelet som ett märke med klocka uppe till höger på varje civilisations knapp
  (`turnTimeBadge`, `shortTurnTime`): min, tim, d. Röd text när snittet är längre än speltempots max (`tooSlow`), annars svart; spel
  utan tempo är alltid svarta. Servern räknar ur `turn_log` (`gameTurnTimes`, utan natten) och skickar `players[].turnTime`. Claudes
  val: den pågående turen räknas när den höjer snittet (`gameTurnTime`), så att det syns när någon slutat spela.
- Rättat 2026-12-18 (v0.557): `createGame` tog bort `settings.tempo` när spelet startade; startade spel hade inget tempo.
- Gustafs önskemål 2026-12-18 (v0.557): "Kicka spelare" i inställningarna startar en omröstning (mer än två spelare kvar). Alla kvar
  utom den det gäller måste rösta; mer än hälften ja = ute som vid Ge upp (`voteKick`, `settleKicks`, serveranrop `vote_kick`,
  `state.kickVotes`; ingen ny regelversion). Den kickade får beskedet i startmenyn (`game_kicks`). Claudes val: lika antal = kvar; den
  som startar röstar ja; röster kan inte ändras; den det gäller ser inte omröstningen; andra ser antal röster, inte vem som röstat
  vad; de som ska rösta får en notis; en ny omröstning kan startas direkt efter ett nej.
- Gustafs önskemål 2026-12-18 (v0.557): rutan för den med långsammare snitt än tempot säger att de andra spelarna kan rösta om att
  kicka hen under spelet (och som förut att värden kan kicka ur lobbyn).
- Gustafs önskemål 2026-12-18 (v0.558): snittiden på civilisationernas knappar är alltid svart (rödfärgningen från v0.557 borttagen).
- Gustafs önskemål 2026-12-18 (v0.558): speltempot "LAN party" (`lan`): spelarna förväntas sitta vid sina skärmar. Alla som går med
  får en ruta om det, oavsett snitt (`always` i `GAME_TEMPOS`; knappen heter "Gå med"). Inget snitt hör till tempot, så varningarna
  för de andra tempona är oförändrade. Tempona visas två och två i Nytt spel.
- Gustafs önskemål 2026-12-18 (v0.559): antal spel och snitt per drag loggas totalt och per speltempo och visas som en tabell i rutan
  om spelaren (`playerStats`, kolumnen `turn_log.tempo`). SHBN, AA5T och PH2M fylldes i som "Var på tå" (så skapades de); äldre
  raderade spel har okänt tempo och visas som "Äldre spel". Claudes val: bara tempon man spelat visas; varningen om speltempot när
  man går med bygger på totalsnittet utan LAN party. Turloggen läses i sidor om 1000 rader (databasens gräns).
- Gustafs önskemål 2026-12-18 (v0.560): raden "Äldre spel" borttagen ur tabellen; spel med okänt tempo räknas bara i totalen.
- Gustafs önskemål 2026-12-18 (v0.561): spel med okänt tempo räknas inte heller i totalen. Rutan när man går med i en lobby bygger på
  snittet i spel med samma speltempo (`turnTimes` från `account_status`; förut hela kontots snitt); utan snitt i det tempot visas
  tempots `newcomer`-text ("Du har ingen genomsnittstid för det här turtempot än"). I alla texter till spelarna heter speltempot
  "förväntat turtempo", så att det inte blandas ihop med Hastighet. I koden heter det fortfarande `tempo`.
- Gustafs beslut 2026-12-18 (v0.562): den vars snitt är snabbare än turtempot får ingen ruta när hen går med (texterna från v0.419
  och v0.420 borttagna). Ruta bara utan snitt i tempot, vid långsammare snitt och alltid för LAN party.
- Gustafs önskemål 2026-12-18 (v0.565): tiden på civilisationernas knappar kortas till m, h och d utan mellanslag (12m, 3,2h, 1,5d).
- Gustafs önskemål 2026-12-18 (v0.572): spelets första tur loggas också, från att spelet startar, så att den som börjar ser sin
  snittid på knappen direkt efter första draget (förut räknades den inte). Gäller spel som startas från och med nu.
- Gustafs beslut 2026-12-18 (v0.575): natten som inte räknas är 22–07 svensk tid (förut 00–06), i snitten, den pågående turen och
  "Väntat" i rutan "Väntar på" (förut verklig tid). Gäller även redan loggade drag. Drag som görs helt på natten räknas som 0 s och
  drar ned snittet (som förut); fråga till Gustaf om de i stället ska hoppas över och om LAN party ska räkna all tid.
- Gustafs beslut 2026-12-18 (v0.576): drag som görs helt på natten (22–07) hoppas över i snitten, och i LAN party räknas all tid, även
  natten, också i rutan "Väntar på" (`turnSeconds`). Gäller även redan loggade drag.
- Gustafs önskemål 2026-12-19 (v0.583): när värden startar spelet från lobbyn får alla andra spelare notisen "Spelet har startat! (KOD)"
  (`notifyStart`). Den som börjar får samma notis med "Du börjar – det är din tur." i stället för en separat "Din tur!".
- Gustafs beslut 2026-12-19 (v0.614): värden får frågan "Kicka …?" innan kicken ur lobbyn, och den kickade kan inte gå med i spelet
  igen (ändrar Claudes val i v0.418). Kontot sparas i händelsen `kick_player` (`payload.user`, `isBanned`); kickade före v0.614 spärras inte.
- Gustafs beslut 2026-12-19 (v0.624): Sveriges boningsnamn är hans egen lista (Stockholm först, 19 namn; Sundsvall stod två gånger och är
  med en gång). Zulu: Ondini (samma plats som Ulundi) utbytt mot Nodwengu (Claudes val). Gäller boningar som anläggs efteråt, i alla spel.
- Gustafs önskemål 2026-12-19 (v0.627): ny civilisation Vikingarna (`vikings`), flagga: vit torshammare på svart, egen ritning (hans förlaga var
  en vattenstämplad arkivbild). 20 boningsnamn, inget gemensamt med Sveriges lista (tests/civs.mjs). Claudes val: "Vikingarna" i bestämd form
  som Ottomanerna och Aztekerna.
- Gustafs önskemål 2026-12-19 (v0.628): vikingarnas torshammare mindre och tydligare: ögla, flätat skaft, utsvängt huvud med spets nedåt.
- Gustafs önskemål 2026-12-19 (v0.629): torshammaren helt utan mönster, en ren vit hammare (egen ritning; hans förlaga används inte, den är en
  omritad arkivbild).
- Gustafs önskemål 2026-12-20 (v0.649): turtempona justerade (`GAME_TEMPOS`). LAN party som förut; Var på tå: ett drag minst varannan timme
  (gräns 2 timmar, förut 1); Så snart du kan: minst 3 drag om dagen, snitt cirka 5 timmar (gräns 5 timmar, förut 1 dygn); "Om en dag eller två"
  heter "Ses imorgon" (nyckeln `week` kvar): ett drag om dagen (gräns 1 dygn, förut ingen). Gränsen styr varningen när man går med. Claudes val:
  Ses imorgon nämner nu att värden kan kicka, som de andra.
- Gustafs önskemål 2026-12-22 (v0.700): ny civilisation Japan (`japan`). Claudes val: flaggan (röd sol på vitt, Hinomaru) och 20
  boningsnamn (Kyoto först). Inga egna egenskaper eller utseenden; ingen ny regelversion.
- Gustafs önskemål 2026-12-22 (v0.701): ny civilisation USA (`usa`). Claudes val: förenklad flagga och 20 boningsnamn (Washington
  först). Inga egna egenskaper eller utseenden.
- Gustafs önskemål 2026-12-22 (v0.702): USA:s flagga är en vit stjärna på mörkblått.
- Gustafs önskemål 2026-12-22 (v0.703): från tidiga antiken heter projektet Samla mat "Odla mat" och Byäldste tänker "De vise
  filosoferar" (bara texten, efter spelarens egen era; words.js).
- Gustafs önskemål 2026-12-22 (v0.716): ny civilisation Mongolerna (`mongolia`). Flaggan: en vit sülde på blått (Gustafs val). Claudes val:
  20 boningsnamn ur mongolrikets historia.
- Gustafs önskemål 2026-12-22 (v0.718): ny civilisation Bysans (`byzantium`). Flaggan: patriarkalkorset i en ring, guld på purpur
  (Gustafs val). Claudes val: 20 boningsnamn.
- Gustafs önskemål 2026-12-22 (v0.719): ny civilisation Egypten (`egypt`). Flaggan: ankh-korset i mörkblått på guld (Gustafs val).
  Claudes val: 20 boningsnamn.
- Gustafs önskemål 2026-12-22 (v0.720): ny civilisation Grekland (`greece`). Flaggan: ett antikt tempel i vitt på blått (Gustafs val).
  Claudes val: 20 boningsnamn; Bysans Korinth och Aten byttes mot Kaisareia och Serres.
- Gustafs önskemål 2026-12-22 (v0.721): Sveriges flagga är tre enkla guldkronor på mörkblått i stället för korsflaggan.
- Gustafs val 2026-12-22 (v0.722): Spaniens flagga har en förenklad vapensköld (krona, fyrdelad sköld, två pelare) på ränderna.
- Gustafs önskemål 2026-12-24 (v0.853, efter provbild): civilisationen i lobbyn väljs i en egen lista (src/client/civpicker.js) i stället för telefonens, som inte visade att det fanns fler längre ned.
  Rullningslisten syns alltid, listan tonar ut längst ned med "7 till ↓" (tryck rullar vidare). Claudes val: flaggor, upptagna är nedtonade med spelarens namn, den valda har en bock. Stängs när lobbyn
  försvinner (`closeCivPicker`). v0.854: flaggan står även bredvid den valda civilisationen i lobbyn, för alla spelare.
- Gustafs beslut 2026-12-24 (v0.864, regelversion 98): allianser kräver att båda spelarna har forskat fram Pakter (`pactsMissing`); utan den är
  "Begär allians" grå och info-knappen säger vem som saknar den. Med Pakter hos båda finns också "Förklara krig tillsammans" (`requestWar`) vid
  Vänlig och Allierade: man väljer en tredje spelare och den andra måste acceptera; då är båda i krig med den direkt. Man får be någon gå med i
  ett krig man redan är i. Claudes val: båda ska ha mött den tredje, ingen av dem får vara allierad med den och den tillfrågade får inte redan vara
  i krig med den (`jointTargets`); en begäran i taget per spelare; avböjt ändrar inget; den tredje får veta vilka två det är när kriget börjar;
  övriga allierade får den vanliga frågan om att hedra alliansen. Äldre spel behåller allians utan Pakter och har inte gemensamt krig.
- Gustafs beslut 2026-12-25 (v0.872): datorspelare, steg 1. Värden trycker "Lägg till AI" på en ledig plats i lobbyn; så många det finns plats för.
  De heter AI 1, AI 2 …, får en slumpad civilisation som värden kan byta, och det finns en nivå. Röda krysset tar bort dem utan fråga.
  Ingen ny regelversion: bara spel med datorspelare har `state.bots` (platserna). Koden: src/shared/bot.js (`botTurn`, `playBots`), prov: tests/dator.mjs.
  Så fungerar den: allt bestäms ur `playerView`, så den vet bara det den har upptäckt. Den anlägger 2 boningar och sedan en till var 25:e runda (högst 6), bara
  när de andra har förbindelse; bygger vägar till sätet, utvinner, utökar gränser, forskar i ordningen `RESEARCH`, har en vakt i varje boning och utforskar med resten.
  Claudes val: den går aldrig in på andras område, tackar ja till fred och nej till allt annat (även allianskallelser), och anfaller inte.
  Servern: inget konto och ingen rad i game_players, utan `games.settings.bots` (`withBots` i loadGame, user_id null). `playAction` kör `playBots` efter varje drag tills en
  människa står på tur och sparar allt på en gång. Ger ett fel i datorns tur en tom tur. Omröstningar räknar bara människor. Är bara datorer kvar är spelet
  slut, och OK i Game over tar bort det. Platserna numreras om utan luckor när spelet startar (förut kunde en kickad spelares lucka ge fel plats).
  Tid: högst cirka 75 ms för fem datorspelare på stor karta (mätt på Claudes dator); `visibleTiles` gjordes om för det och är snabbare för alla drag.
- Gustafs önskemål 2026-12-25 (v0.873): för att prova datorspelaren går det att se dess karta: kugghjulet → "Visa karta: AI 1" (flera: en lista), och "Tillbaka" i raden
  överst. Man ser det den ser, även forskningen och vad boningarna bygger, men kan inte göra några drag. `get_game` med `watch: plats` ger vyn (`watching: true`). Claudes
  val: bara när man är ensam människa i spelet, även om andra människor har åkt ut, så att ingen kan fuska.
- Gustafs önskemål 2026-12-25 (v0.875): rykte. Överst i dialogen med en civilisation, under namnet, står "Rykte:" med titlar i punktform (`REPUTATIONS`,
  `state.reputation`, `addReputation` i relations.js; `contacts[].reputation` i vyn). Första titeln: Förrädare, när man har anfallit en enhet som tillhör en allierad
  (`applyAttack`, tests/relationer.mjs). Ingen ny regelversion: ryktet påverkar inga regler och gäller även pågående spel, men bara anfall från och med v0.875.
  Claudes val: titeln är kvar resten av spelet; alla som har mött civilisationen ser den; utan titlar står "Rykte: inget än"; att anfalla en tom mur eller
  fästning, eller att först avsluta alliansen och anfalla när det har börjat gälla, ger ingen titel.
- Gustafs beslut 2026-12-25 (v0.876): spelet ger inga varningar som rör ryktet. Det egna ryktet visas med ett tryck på den egna civilisationens symbol uppe till höger.
- Gustafs önskemål 2026-12-25 efter provbild (v0.881): "Rykte" är en rubrik med en ruta under, där titlarna står i punktform, var och en med en infosymbol som
  säger varför i allmänna ord (`REPUTATION_WHY`: "Angrep en allierad."), inte vilken händelse det var. Utan titlar står "Inget än" i rutan.
- Gustafs önskemål 2026-12-26 (v0.947): ryktet Falsk vän (`falseFriend`): en handling som tar någon man är vänlig eller allierad med till fientlig eller krig, utom anfallet på en allierads enhet (Förrädare). Gäller i `worsenRelation` (anfall, intrång, bygge eller förstörelse vid deras förädlingar, hedrad allianskallelse) och gemensamt krig mot en vän. Ingen ny regelversion. Claudes val: att hedra en allianskallelse mot en vän räknas; infotexten "Vände sig mot en vän."; att först avbryta vänskapen och sedan anfalla när det börjat gälla ger ingen titel.
