# Civalite

Ett strategispel i webbläsaren, inspirerat av Civilization, för 2–6 spelare som gör sina drag när det passar dem.
3D-grafik i lågpolygonstil med [three.js](https://threejs.org). Partierna sparas i Supabase (projektet `civalite`).

Spelet: https://guto83.github.io/civalite/

## Struktur

```
index.html              sidan (startsida, nytt spel, spelvy)
src/shared/             regler och kartgenerator – körs både i webbläsaren och på servern
  hex.js                hexmatematik (axiella koordinater)
  grid.js               kartans rutnät: grannar, avstånd, läge; rektangel som går runt öster–väster
  rng.js                seedad slump och brus
  terrain.js            terrängtyperna: rörelse, avkastning, var de hamnar på kartan, utseende
  resources.js          resurserna: vilken terräng de ligger på, hur vanliga, teknologi, utseende
  techs.js              teknologierna: namn, kostnad, vad de kräver, och vilka alla har från början
  mapgen.js             kartgenerator: former, storlekar, floder, startplatser
  game.js               skapar ett spel, och skickar vidare allt från reglernas moduler: listan där säger vad varje modul gör (rules.js, cities.js,
                        trade.js, workers.js, research.js, relations.js, movement.js, raze.js, turn.js …). Hämta reglerna härifrån
  units.js, civunits.js enheterna, och civilisationernas egna
  combat.js, bot.js     strid, och datorspelaren
  civs.js               civilisationer (Sverige, England, Frankrike, Rom)
src/client/             webbläsaren
  main.js               växlar mellan sidorna
  api.js                anrop till servern (anonym inloggning via Supabase)
  newgame.js            valen för nytt spel
  gameview.js           spelvyn: bestämmer *vad* som visas och när (ingen grafik här)
  render/               all grafik, *hur* det ser ut:
    palette.js          alla färger, materialens ytor och hela spelets färgton (TONE)
    scene.js            scen, kamera, ljus, hav
    terrain.js          terräng, kullar, floder, outforskade rutor, dunkel
    models.js           figurer, boningar, namnskyltar, hälsa
    looks.js            figurernas utseendetabell (procedurmodell eller glTF-fil)
    resources.js        resursernas små modeller, staket på förädlade rutor
    markers.js          rutor man kan gå till/anfalla, ringen runt markerad pjäs
    borders.js          gränserna runt boningarnas områden
    animate.js          förflyttning: hoppa fram, utfall, växa fram, glida
    motions.js          figurernas rörelser (står, går, anfaller, arbetar)
supabase/functions/game/ servern (Edge Function): partier, lobby, förflyttning, boningar, produktion och turbyte
```

Servern läggs upp automatiskt av GitHub Action `.github/workflows/deploy-server.yml` när
`supabase/functions/` eller `src/shared/` ändras på main (kräver hemligheten
`SUPABASE_ACCESS_TOKEN`). Webbsidan publiceras av GitHub Pages från main.

Servern är den enda som läser och skriver tabellerna, och den skickar bara det en spelare
får se (fog of war). Den driftsätts med `src/shared` bredvid sig, så att reglerna är samma kod.

Ingen byggprocess: filerna körs direkt som ES-moduler.

## Lägga till eller justera en terrängtyp

Allt om terrängtyperna står i `src/shared/terrain.js`, en rad per typ. Ändra siffrorna där
(rörelse, mat, produktion, hur vanlig typen är, färger) eller lägg till en ny rad, till exempel:

```js
desert: {
  name: "Öken", passable: true, move: 1,
  food: 0, production: 1, startValue: 0.5,
  place: { moisture: [0, 0.15], elevation: [0, 0.8] },   // torraste 15 % av låglandet
  look: { colors: [0xd9c27a, 0xd2ba70], side: 0xa8904e, decor: "grass" },
},
```

Typerna prövas uppifrån och ned när kartan skapas, så en ny typ ska stå ovanför `field`.
Var en typ hamnar styrs av höjd, fukt och temperatur (kallt vid polerna, varmt vid ekvatorn);
is täcker raderna närmast polerna. Sjöar (`lake`) ger färskvatten åt rutorna runt omkring,
precis som floder.

Floder är ett tillägg ovanpå terrängen (`FEATURES.river` i samma fil): extra mat, extra
rörelsekostnad, färskvatten och försvar, samt hur många och hur långa de blir.
Ändringar i `src/shared` läggs upp på servern automatiskt när de pushas till main.

## Lägga till eller justera en resurs

Allt om resurserna står i `src/shared/resources.js`, en rad per resurs, till exempel:

```js
gold: {
  name: "Guld",
  place: { terrains: ["hill"], chance: 0.05 },   // 5 % av kullarna
  revealedBy: "bronsgjutning",                    // syns och kan förädlas först med teknologin
  look: { model: "stones", color: 0xe8c547 },     // lånar stenformen i guldfärg
},
```

`place.terrains` är terrängtyperna i `terrain.js` som resursen kan ligga på, `chance` hur stor
andel av de rutorna som får den, och `coast: true` begränsar vattenresurser till rutor intill
land. `always: true` betyder att varje ruta av terrängtyperna har resursen (som trä i skog); den
sparas inte i kartan utan följer terrängen och kommer utöver en eventuell annan resurs.
En resurs ger ingen extra mat eller produktion på rutan; den fyller boningens förråd först när en
arbetare har förädlat rutan för resursen, och då ger rutan 1 enhet per runda.
`revealedBy: "teknologi"` betyder att resursen syns på kartan, och kan förädlas, först när
spelaren har forskat fram teknologin (utan fältet syns den alltid och kan förädlas direkt).
En ruta har högst en utströdd resurs; resurserna prövas uppifrån och ned. `look: null` ritar
ingen modell. Formerna (`look.model`) finns i `src/client/render/resources.js`: `sheaf`, `deer`, `stones`,
`shards`, `fish`. Nya resurser hamnar på kartor som skapas efter ändringen.

## Ändra färger

Alla färger i grafiken står i `src/client/render/palette.js` (`COLORS`, grupperade: himmel och
hav, terräng, figurer, boningar, resurser, markeringar), utom terrängtypernas och resursernas
egna färger (`look` i `src/shared/terrain.js` och `resources.js`) och spelarnas färger
(`PLAYER_COLORS` i `src/shared/rules.js`). `SURFACES` anger hur matta eller blanka ytorna är.
`TONE` ändrar hela spelets färgton på en gång: `saturation` (mättnad), `brightness` (ljushet)
och `warmth` (kallare/varmare); 1, 1 och 0 betyder oförändrat. Markeringar, gränser, skyltar
och knappar påverkas inte av `TONE`.

## Byta en figur mot en 3D-modell

Figurernas utseende står i `src/client/render/looks.js`, en rad per enhetstyp:

```js
warrior: { build: "warrior", model: "assets/units/warrior.glb", scale: 1, tint: "Spelarfarg",
  clips: { idle: "Idle", walk: "Walk", attack: "Attack" } },
```

`build` är procedurmodellen i `models.js`, som alltid finns som reserv. `model` är en glTF-fil
(.glb) som laddas första gången figuren behövs; tills den laddats, eller om den inte går att
ladda, visas procedurmodellen, och när den är klar ritas figurerna om. `scale` justerar
storleken (procedurfigurerna är ungefär 0,6 höga, med fötterna i 0), och materialet som heter
som `tint` får spelarens färg. `clips` anger vilken animation i filen som spelas för varje
rörelse (`idle` står, `walk` går, `attack` anfaller, `work` arbetar); rörelserna styrs av
`render/motions.js`, där varje figurtyp också har sina egna procedurrörelser (`PROCEDURAL`).
En ny figur får egna rörelser genom en rad där; armar och ben som ska röras läggs i leder
(`joint` i models.js) med namn som rörelserna använder. Hoppet fram när en figur går och utfallet vid anfall (`animate.js`) är
desamma för alla figurer; modellfilens animation spelas ovanpå och anpassas till samma tid.

## Köra lokalt

Starta valfri statisk webbserver i mappen, till exempel:

```
npx serve .
```

och öppna adressen den skriver ut.

## Driftsättning

- Webbsidan: push till main → GitHub Pages (cachar i ~10 min; ladda om med Ctrl+Shift+R).
- Servern: push som ändrar `supabase/functions/**` eller `src/shared/**` → GitHub Action
  `.github/workflows/deploy-server.yml` lägger upp funktionen (via Supabase API, hemligheten
  `SUPABASE_ACCESS_TOKEN`) och kontrollerar att den svarar. GitHub kan starta push-körningen långt
  efter pushen (sett 25 min); arbetsflödet lägger därför alltid upp senaste main och kör en i taget.
  Kör för hand: `gh api -X POST repos/GUTO83/civalite/actions/workflows/deploy-server.yml/dispatches -f ref=main`.
- Databasändringar: Supabase-verktyget apply_migration. Testspel raderas med SQL.
- Från Claudes arbetsmiljö går det inte att nå supabase.co direkt; använd Supabase-verktygen eller
  den inbyggda webbläsaren.

## Nästa steg (föreslagna, i ordning)

1. Fler teknologier och vad de låser upp; byggnader och vilka enheter/byggnader som kräver vilka
   resurser; boning → by → stad – Gustaf specificerar.
2. Spelarkonton (e-post + lösenord) innan riktiga vänner bjuds in – påbörjat på grenen
   `spelarkonton`. Därefter captcha för anonym inloggning.
3. Anfall mot boningar, fler stridsenheter, bättre animationer för anfall och försvar.
