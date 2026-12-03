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
- Spara förbrukning: skriv inte ut hela filer i chatten, ta få skärmbilder, korta svar. Läs bara den
  beslutsfil i docs/beslut/ som berör ändringen. Vid små ändringar i utseende och text: kör de
  vanliga testerna, inga extra prov i Node/jsdom. Starta gärna en ny session för ett nytt större område.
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

## Beslut (i docs/beslut/ – läs bara filen för det område ändringen gäller)
Allt som bestämts står ordagrant i en fil per område, med vem som bestämt ("Gustafs beslut",
"Claudes förslag"). Nya och ändrade beslut skrivs i den filen, inte här.
- `spel.md` – servern bestämmer allt, lobby, start, uppspelning, hastighet
- `karta.md` – kartans form, terräng, floder, resurser på kartan, sikt
- `boningar.md` – boningar, gränser och hur de växer, mat, produktion, boningens resurser, fönstret
- `enheter.md` – förflyttning, arbetare, vägar och broar
- `strid.md` – hälsa, anfall, anfallsrutan, distans (bågskytt), förskansning
- `forskning.md` – teknologier och forskning
- `grafik.md` – render-mappen, utseende, rörelser, färger (palette.js)
- `granssnitt.md` – kamera, klick och tryck, knappar, utropstecken

Kort om helheten: servern bestämmer allt och skickar bara spelarens vy (fog of war); reglerna i
`src/shared/` är samma kod på servern och i webbläsaren; grafiken i `src/client/render/`.

## Nästa steg (föreslagna, i ordning)
1. Fler teknologier och vad de låser upp; byggnader och vilka enheter/byggnader som kräver vilka
   resurser; boning → by → stad – Gustaf specificerar.
2. Spelarkonton (e-post + lösenord) innan riktiga vänner bjuds in – påbörjat på grenen
   `spelarkonton`. Därefter captcha för anonym inloggning.
3. Anfall mot boningar, fler stridsenheter, bättre animationer för anfall och försvar.
