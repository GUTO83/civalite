# Läge (uppdateras vid överlämning mellan sessioner)

Senast: 2026-12-15, main på v0.476.

## Pågående spel
- Aktiva spel (kontrollera i databasen): GPA9 med regelversion 28 (Gustafs testspel); 7WF6, A4AK och 6UPY med regelversion 23 (flyttade dit 2026-12-13, Gustafs
  beslut); SKDS, EKBK och lobbyn 7NSF raderade 2026-12-15. Raderade testspel antecknas inte här. Nya spel får regelversion 34 (2: gränsen växer vid 2, 4, 6 …,
  v0.292; 3: ut på vattnet kostar som in på en flodruta, v0.295; 4: läkning +2 på boning, +1 inom gräns, v0.297;
  5: matförråd skilt från tillväxten, v0.298, och byggnaden Större förråd, v0.300; 6: arbetare på sjöar, v0.301; 7: ingen
  överproduktion, v0.328; 8: kontrollzon, v0.329–0.330; 9: gränsen högst 3 rutor från boningen, v0.332; 10: forskning som produktion, v0.333; 11: ny gräns flyttar ut andras enheter, v0.340; 12: kontrollzon redan i draget som gör krig, v0.344; 13: från zonen till zonen går inte, anfall går, och zonen bara vid Fientlig/Krig igen, v0.345; 14: avböjd fri passage vid Vänlig → Neutral, v0.346; 15: byggets resurs i anspråk från start, v0.347; 16: steg in i kontrollzon tar all förflyttning, v0.356; 17: förskansad läker +1 extra överallt, v0.359; 18: kulle beskjuts bara från rutan bredvid, v0.360; 19: bron förbrukar arbetaren, v0.366; 20: inta någons boning är krig, v0.384; 21: raserad boning förlorar sina utvinningar, v0.385; 22: övertagen/raserad bonings anspråk upphör, v0.386; 23: in i kontrollzon utifrån kostar som vanligt, v0.387; 24: Stenhuggning forskningsbar, v0.397; 25: byggnader kräver teknologi, Tidiga redskap från start i stället för Träarbete och som krav för Jakt, Fiske, Jordbruk, Flintarbete, Vägbygge; Brobygge kräver Vägbygge + Träarbete, v0.400–0.403; 26: ensidig diplomati gäller från nästa spelares tur, v0.426; 27: boning vid flod +25 % försvar, ingen flodbonus mot distansanfall, v0.442–0.443; 28: ny boning kostar bosättarens hemboning 2 mat per runda, bosättare kan inte överlåtas, v0.448; 29: stridande enheter ut på vattnet förbrukar all förflyttning, i land bara med alla poäng, v0.463; 30: ingen forskning i en senare era än ens egen, v0.466; 31: boning på kulle +25 % försvar, v0.469; 32: ingen slump i striderna, v0.470; 33: trä och flinta +1 produktion var, v0.472; 34: nedtonad slump i striderna (60 % väntad skada, ±1 20 % vardera), v0.476). Nästa regeländring
  som skulle störa pågående spel: höj `RULES_VERSION` till 35 (se CLAUDE.md).

## Gjort 2026-12-13–14 (v0.395–0.446; detaljer i docs/beslut/ forskning, spel, strid, grafik, granssnitt)
- Eror (forskning.md): sju eror (sten → framtid), 80 % av erans teknologier ger nästa era; bara visning i trädet än. Erabytets
  effekter (boningar, enheter, resurser) är inte bestämda – nästa stora steg.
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
- För lätt att bygga nya boningar: Gustaf valde 2 mat per runda till moderboningen (v0.448, regelversion 28). Claudes förslag
  (bosättaren kostar en invånare, dyrare per boning) ska inte göras (Gustaf 2026-12-15).
- Obesvarade frågor 2026-12-14: vad Segling ska ge; ska Beridet bågskytte också kräva Pilbåge; bekräftelse innan kick och om en
  kickad får gå med igen; strid till/från vatten utöver −50 %; texten i lobbyn/varningen om tempot; ska den nya diplomatiregeln
  (v26) gälla även pågående spel (Claude avrådde utan att Gustaf beslutat).
- Teknologiträdet: att blanda teknologiernas ordning när ett spel skapas – Gustaf avvaktar (2026-12-13).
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
  (ett test som hänger blockerar i flera minuter). deno finns inte i sessionen; servern typkontrolleras inte här.
- Telefonen kan ligga kvar på gammal version tills sidan laddas om; ny server + gammal sida kan ge fel (t.ex. `ev.unit.type`).
