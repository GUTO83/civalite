# Läge (uppdateras vid överlämning mellan sessioner)

Senast: 2026-12-11, main på v0.333.

## Pågående spel
- 3 aktiva spel (7KGY, 7WF6, SKDS; JH8H och lobbyn 5Y6D raderade 2026-12-10, Gustafs beslut), 8 spelarkonton. Alla skapade efter att de gamla
  spelen raderades 2026-12-09 och har regelversion 1. Nya spel får regelversion 10 (2: gränsen växer vid 2, 4, 6 …,
  v0.292; 3: ut på vattnet kostar som in på en flodruta, v0.295; 4: läkning +2 på boning, +1 inom gräns, v0.297;
  5: matförråd skilt från tillväxten, v0.298, och byggnaden Större förråd, v0.300; 6: arbetare på sjöar, v0.301; 7: ingen
  överproduktion, v0.328; 8: kontrollzon, v0.329–0.330; 9: gränsen högst 3 rutor från boningen, v0.332; 10: forskning som produktion, v0.333). Nästa regeländring
  som skulle störa pågående spel: höj `RULES_VERSION` till 11 (se CLAUDE.md).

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
- Tips: `sh tests/kor-alla.sh | tail -1` döljer felkoden; kontrollera `$?` innan push.
