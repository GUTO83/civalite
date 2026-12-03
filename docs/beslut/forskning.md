# Forskning och teknologier

Beslut hittills (flyttade ordagrant från CLAUDE.md 2026-12-03). Nya beslut skrivs här.

- Forskning (Gustafs beslut): forskning per runda = summan av spelarens boningars storlek × hastighet
  (`researchPerRound`). En teknologi i taget (`state.research[seat] = { tech, points }`,
  serveråtgärd `set_research`); när poängen räcker (vid turslut) får spelaren den och överskottet
  sparas. Forskningsknappen uppe till vänster bredvid bakåtpilen: kolv när man inte forskar, annars
  teknologins symbol (`icon` i techs.js) med en ring som sluts i takt med forskningen;
  fönstret i src/client/researchwindow.js. Ny teknologi visas som ett kort meddelande. Kartan ritas
  om när resurser eller förädlade rutor ändras.
