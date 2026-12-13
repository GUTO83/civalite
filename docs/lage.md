# Läge (uppdateras vid överlämning mellan sessioner)

Senast: 2026-12-12, main på v0.387.

## Pågående spel
- 3 aktiva spel (7KGY, 7WF6, SKDS; JH8H och lobbyn 5Y6D raderade 2026-12-10, testspelen 2R85 och ND98 med Test1 och Toll83 raderade 2026-12-12; testspelet 7DU2 flyttat till regelversion 17 och sedan raderat, och testspelet W8W9 raderat, 2026-12-13, Gustafs beslut), 8 spelarkonton. Alla skapade efter att de gamla
  spelen raderades 2026-12-09 och har regelversion 1. Nya spel får regelversion 23 (2: gränsen växer vid 2, 4, 6 …,
  v0.292; 3: ut på vattnet kostar som in på en flodruta, v0.295; 4: läkning +2 på boning, +1 inom gräns, v0.297;
  5: matförråd skilt från tillväxten, v0.298, och byggnaden Större förråd, v0.300; 6: arbetare på sjöar, v0.301; 7: ingen
  överproduktion, v0.328; 8: kontrollzon, v0.329–0.330; 9: gränsen högst 3 rutor från boningen, v0.332; 10: forskning som produktion, v0.333; 11: ny gräns flyttar ut andras enheter, v0.340; 12: kontrollzon redan i draget som gör krig, v0.344; 13: från zonen till zonen går inte, anfall går, och zonen bara vid Fientlig/Krig igen, v0.345; 14: avböjd fri passage vid Vänlig → Neutral, v0.346; 15: byggets resurs i anspråk från start, v0.347; 16: steg in i kontrollzon tar all förflyttning, v0.356; 17: förskansad läker +1 extra överallt, v0.359; 18: kulle beskjuts bara från rutan bredvid, v0.360; 19: bron förbrukar arbetaren, v0.366; 20: inta någons boning är krig, v0.384; 21: raserad boning förlorar sina utvinningar, v0.385; 22: övertagen/raserad bonings anspråk upphör, v0.386; 23: in i kontrollzon utifrån kostar som vanligt, v0.387). Nästa regeländring
  som skulle störa pågående spel: höj `RULES_VERSION` till 24 (se CLAUDE.md).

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
- Tabellen `move_codes` används inte längre; Gustaf vill vänta med att ta bort den.
- Byta kod i spelet (föreslaget, inte gjort).
- Gamla grenar på GitHub kan tas bort av Gustaf (allt finns på main): boning, boning-namn, flytta, notiser,
  spelarkonton, utveckling, utveckling-2, utveckling-inkompatibel, utveckling-kompatibel, versionsnummer.
- Matförrådet rörs inte under en tur med matbrist (Claudes val, obekräftat).
- Notiser: bara Toll83 har registrerade enheter; övriga spelare har inte slagit på notiser. Gustaf vill inte ha testknapp eller
  lobbytext (2026-12-11).
- 7WF6: Martin och Joppe hamnade i krig utan varning (felet rättat i v0.303). Erbjudet att återställa relationen till Neutral – obesvarat.
- Grafik som inte setts av Claude (inga skärmbilder av 3D här): flotten, hackan, lutningen, facklan, svältmärket, nya boningar.
  Gustaf har ombetts skicka skärmbilder.
- Obesvarade frågor: ska förskansad utanför gränsen läka 0 eller mer (nu +1 i version 4)? Ny boning med fullt matförråd (nu tomt)?
  Svarstexter med "upphöra med fientligheterna" kvar. Produktion som samlas utan bygge sparas fortfarande.
- Claudes val (obekräftat): vid krig flyttas enheter inte ut när en gräns anläggs/utökas (regelversion 11).
- Claudes val (obekräftade): allierad med båda sidor tillfrågas inte; all väg till krig (intåg, anfall) ger allianskallelse;
  bara stridande figurer har kontrollzon; fri passage försvinner vid Fientlig/Krig; kostnaden 30 för Större förråd.
- Tips: `sh tests/kor-alla.sh | tail -1` döljer felkoden; kontrollera `$?` innan push. Starta inte `kor-alla.sh` utan timeout
  (ett test som hänger blockerar i flera minuter).
