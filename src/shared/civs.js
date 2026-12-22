// Civilisationer. Varje spelare väljer en i lobbyn, och en civilisation kan bara väljas
// av en spelare per spel. Än så länge är de lika; egenskaper som påverkar spelet
// (bonusar, egna enheter) läggs till här senare. Eget utseende på enheter och boningar per
// civilisation: CIV_LOOKS i src/client/render/looks.js.

// cityNames: namn på boningarna, i den ordning de anläggs. Sveriges lista är Gustafs (2026-12-19).
// flag: flaggan (SVG-innehåll i en ruta 24×24) som fyller civilisationens runda knapp uppe till höger
// (Gustafs beslut 2026-12-04; Rom har purpur).
export const CIVS = {
  sweden: { flag: `<rect width="24" height="24" fill="#006aa7"/><path d="M0 10h24v4H0zM7 0h4v24H7z" fill="#fecc00"/>`,
    name: "Sverige", cityNames: ["Stockholm", "Göteborg", "Malmö", "Linköping", "Sundsvall", "Jönköping", "Lund", "Visby", "Kalmar", "Luleå",
      "Örebro", "Kiruna", "Nyköping", "Södertälje", "Nynäshamn", "Östersund", "Västerås", "Helsingborg", "Växsjö"] },
  england: { flag: `<rect width="24" height="24" fill="#ffffff"/><path d="M0 10h24v4H0zM10 0h4v24h-4z" fill="#ce1124"/>`,
    name: "England", cityNames: ["London", "York", "Winchester", "Canterbury", "Bristol", "Norwich", "Oxford", "Exeter", "Lincoln", "Chester"] },
  france: { flag: `<rect width="8" height="24" fill="#002654"/><rect x="8" width="8" height="24" fill="#ffffff"/><rect x="16" width="8" height="24" fill="#ce1126"/>`,
    name: "Frankrike", cityNames: ["Paris", "Orléans", "Reims", "Tours", "Rouen", "Chartres", "Lyon", "Bordeaux", "Toulouse", "Marseille"] },
  rome: { flag: `<rect width="24" height="24" fill="#6b1f6e"/><text x="12" y="14.6" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="6.4" fill="#e8c14a">SPQR</text>`,
    name: "Rom", cityNames: ["Roma", "Antium", "Cumae", "Neapolis", "Ravenna", "Capua", "Arretium", "Mediolanum", "Ostia", "Tarentum"] },
  // Fem nya (Gustafs önskemål 2026-12-09). Claudes val: flaggor och boningsnamn
  china: { flag: `<rect width="24" height="24" fill="#de2910"/><path d="M6 3.2l1.2 3.6h3.8l-3.1 2.2 1.2 3.6L6 10.4 2.9 12.6l1.2-3.6L1 6.8h3.8z" fill="#ffde00"/>`
      + `<g fill="#ffde00"><circle cx="13" cy="3.5" r="1"/><circle cx="15.5" cy="6.5" r="1"/><circle cx="15.5" cy="10" r="1"/><circle cx="13" cy="13" r="1"/></g>`,
    name: "Kina", cityNames: ["Chang'an", "Luoyang", "Beijing", "Nanjing", "Kaifeng", "Hangzhou", "Suzhou", "Chengdu", "Guangzhou", "Yangzhou"] },
  spain: { flag: `<rect width="24" height="24" fill="#aa151b"/><rect y="6" width="24" height="12" fill="#f1bf00"/>`,
    name: "Spanien", cityNames: ["Madrid", "Toledo", "Sevilla", "Córdoba", "Granada", "Valencia", "Barcelona", "Salamanca", "Zaragoza", "Burgos"] },
  zulu: { flag: `<rect width="24" height="24" fill="#2f6b3a"/><path d="M4 21L20 3M4 3l16 18" stroke="#d9c7a1" stroke-width="1.4"/>`
      + `<ellipse cx="12" cy="12" rx="5" ry="8.5" fill="#f4efe4" stroke="#3a2a1c" stroke-width="1"/><path d="M12 3.5v17" stroke="#3a2a1c" stroke-width="1.2"/>`
      + `<g fill="#3a2a1c"><ellipse cx="9.6" cy="8" rx="1.3" ry="1.8"/><ellipse cx="14.3" cy="15" rx="1.4" ry="2"/></g>`,
    name: "Zulu", cityNames: ["Ulundi", "uMgungundlovu", "kwaBulawayo", "Dukuza", "Nobamba", "eShowe", "Nongoma", "Babanango", "Mahlabathini", "Nodwengu"] },
  ottoman: { flag: `<rect width="24" height="24" fill="#c8102e"/><circle cx="10" cy="12" r="6" fill="#ffffff"/><circle cx="11.6" cy="12" r="4.8" fill="#c8102e"/>`
      + `<path d="M16.2 12l3.4-1.1-2.1 2.9v-3.6l2.1 2.9z" fill="#ffffff"/>`,
    name: "Ottomanerna", cityNames: ["Istanbul", "Bursa", "Edirne", "Konya", "Ankara", "Izmir", "Trabzon", "Sivas", "Kayseri", "Bagdad"] },
  aztec: { flag: `<rect width="24" height="24" fill="#1f8a84"/><circle cx="12" cy="12" r="5.2" fill="#e8b23a"/>`
      + `<g stroke="#e8b23a" stroke-width="1.6" stroke-linecap="round"><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></g>`
      + `<circle cx="12" cy="12" r="2.2" fill="#b3261e"/>`,
    name: "Aztekerna", cityNames: ["Tenochtitlan", "Texcoco", "Tlacopan", "Tlatelolco", "Xochimilco", "Coyoacan", "Chapultepec", "Iztapalapa", "Tula", "Teotihuacan"] },
  // Vikingarna (Gustafs önskemål 2026-12-19): förut en torshammare; från 2026-12-21 en korp i vitt på svart, Claudes egen teckning i
  // stil med korpfanan (Gustafs önskemål). Namnen är Claudes val
  // och får inte finnas i Sveriges lista.
  vikings: { flag: `<rect width="24" height="24" fill="#0b0b0d"/><g fill="none" stroke="#f2efe6" stroke-linecap="round" stroke-linejoin="round" transform="translate(.6 .4)"><path d="M9.9 8.2c-.2-1.8-1.4-3-3-3.1-1.4-.1-2.8.5-4.4 1.7l3.6.7c-.5.3-.8.8-.8 1.4" stroke-width="1.1"/><circle cx="7.3" cy="6.7" r=".7" stroke-width=".75"/><path d="M7.6 9l2.2 1.2M6.9 10.3l2.2 1.2" stroke-width=".95"/><path d="M10 8.1c1.1-2.8 3.5-4.3 6.1-4 1.7.2 3.1 1.2 4 2.8" stroke-width="1.05"/><path d="M11.1 10c1.4-2.2 3.6-3.2 5.9-2.8 1.2.2 2.2.9 2.9 1.9" stroke-width="1.05"/><path d="M12 12.1c1.5-1.5 3.5-2 5.4-1.5.9.3 1.7.8 2.3 1.6" stroke-width="1.05"/><path d="M6.2 11.2c-.9 2-.8 4.3.4 6.1 1 1.5 2.6 2.5 4.4 2.7" stroke-width="1.1"/><path d="M9 12.8c.2 2 1 3.6 2.3 4.6M11.1 13.4c.6 1.8 1.6 3.2 3 4M13.3 13.8c.9 1.5 2.2 2.6 3.6 3.1" stroke-width=".95"/><path d="M11.4 20.1l-.4 2M13.1 19.7l.2 2.1M14.8 19.1l.8 1.9" stroke-width=".95"/></g>`,
    name: "Vikingarna", cityNames: ["Hedeby", "Birka", "Ribe", "Kaupang", "Jelling", "Roskilde", "Nidaros", "Lejre", "Jomsborg", "Aros",
      "Dyflin", "Holmgård", "Könugård", "Aldeigjuborg", "Brattahlid", "Björgvin", "Tunsberg", "Viborg", "Uppåkra", "Fyrkat"] },
  // Japan (Gustafs önskemål 2026-12-22). Claudes val: flaggan (röd sol på vitt) och boningsnamnen
  japan: { flag: `<rect width="24" height="24" fill="#ffffff"/><circle cx="12" cy="12" r="6.4" fill="#bc002d"/>`,
    name: "Japan", cityNames: ["Kyoto", "Nara", "Edo", "Osaka", "Kamakura", "Nagasaki", "Sendai", "Kanazawa", "Hiroshima", "Nagoya",
      "Sakai", "Nikko", "Hakata", "Kagoshima", "Matsumoto", "Himeji", "Odawara", "Shizuoka", "Niigata", "Hakodate"] },
  // USA (Gustafs önskemål 2026-12-22). Claudes val: flaggan (förenklad stjärnbaner) och boningsnamnen
  usa: { flag: `<rect width="24" height="24" fill="#ffffff"/><path d="M0 0.0h24v1.85H0zM0 3.69h24v1.85H0zM0 7.38h24v1.85H0zM0 11.08h24v1.85H0zM0 14.77h24v1.85H0zM0 18.46h24v1.85H0zM0 22.15h24v1.85H0z" fill="#b22234"/>`
      + `<rect width="13.6" height="12.92" fill="#3c3b6e"/><g fill="#ffffff"><circle cx="2" cy="2.2" r=".75"/><circle cx="5.2" cy="2.2" r=".75"/><circle cx="8.4" cy="2.2" r=".75"/><circle cx="11.6" cy="2.2" r=".75"/><circle cx="3.6" cy="4.6" r=".75"/><circle cx="6.8" cy="4.6" r=".75"/><circle cx="10" cy="4.6" r=".75"/><circle cx="2" cy="7" r=".75"/><circle cx="5.2" cy="7" r=".75"/><circle cx="8.4" cy="7" r=".75"/><circle cx="11.6" cy="7" r=".75"/><circle cx="3.6" cy="9.4" r=".75"/><circle cx="6.8" cy="9.4" r=".75"/><circle cx="10" cy="9.4" r=".75"/><circle cx="2" cy="11.2" r=".75"/><circle cx="5.2" cy="11.2" r=".75"/><circle cx="8.4" cy="11.2" r=".75"/><circle cx="11.6" cy="11.2" r=".75"/></g>`,
    name: "USA", cityNames: ["Washington", "New York", "Boston", "Philadelphia", "Chicago", "San Francisco", "Los Angeles", "New Orleans", "Atlanta", "Seattle",
      "Denver", "Houston", "Detroit", "Miami", "Baltimore", "Charleston", "St. Louis", "Savannah", "Memphis", "Honolulu"] },
};

export const civName = id => CIVS[id]?.name ?? "";
