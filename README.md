# Civalite

Ett strategispel i webbläsaren, inspirerat av Civilization, för 2–4 spelare som gör sina drag när det passar dem.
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
  game.js               spelets tillstånd och regler: skapa/starta parti, synlighet, förflyttning, boningar, produktion, turer
  civs.js               civilisationer (Sverige, England, Ryssland, Rom)
src/client/             webbläsaren
  main.js               växlar mellan sidorna
  api.js                anrop till servern (anonym inloggning via Supabase)
  newgame.js            valen för nytt spel
  gameview.js           spelvyn
  render/               3D: scen, terräng och outforskade rutor, modeller för enheter och städer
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

## Köra lokalt

Starta valfri statisk webbserver i mappen, till exempel:

```
npx serve .
```

och öppna adressen den skriver ut.
