// Civilisationer. Varje spelare väljer en i lobbyn, och en civilisation kan bara väljas
// av en spelare per spel. Än så länge är de lika; egenskaper som påverkar spelet
// (bonusar, egna enheter) läggs till här senare. Eget utseende på enheter och boningar per
// civilisation: CIV_LOOKS i src/client/render/looks.js.

// cityNames: namn på boningarna, i den ordning de anläggs. Sveriges lista är Gustafs (2026-12-19).
// flag: flaggan (SVG-innehåll i en ruta 24×24) som fyller civilisationens runda knapp uppe till höger
// (Gustafs beslut 2026-12-04; Rom har purpur).
export const CIVS = {
  // Sverige: tre guldkronor på mörkblått (Gustafs önskemål 2026-12-22; förut den blågula korsflaggan)
  sweden: { flag: `<rect width="24" height="24" fill="#0a2a5e"/><g fill="#f2c230" stroke="#f2c230" stroke-width=".5" stroke-linejoin="round"><path transform="translate(7.3 8.7)" d="M-2.9 2.3L-3.5-1.9-1.6-.1 0-2.6 1.6-.1 3.5-1.9 2.9 2.3z"/><path transform="translate(16.7 8.7)" d="M-2.9 2.3L-3.5-1.9-1.6-.1 0-2.6 1.6-.1 3.5-1.9 2.9 2.3z"/><path transform="translate(12 16)" d="M-2.9 2.3L-3.5-1.9-1.6-.1 0-2.6 1.6-.1 3.5-1.9 2.9 2.3z"/></g>`,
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
  // Spanien: ränderna med en förenklad vapensköld (Gustafs val 2026-12-22)
  spain: { flag: `<rect width="24" height="24" fill="#aa151b"/><rect y="6" width="24" height="12" fill="#f1bf00"/><g transform="translate(9.5 12)">
<path d="M-2.6-3.6L-2.9-5.6-1.4-4.6 0-5.9 1.4-4.6 2.9-5.6 2.6-3.6z" fill="#aa151b"/>
<path d="M-3-3h6V1.5Q3 4.3 0 4.8-3 4.3-3 1.5z" fill="#fff"/>
<path d="M-3-3H0V.6h-3z M0 .6h3v.9Q3 4.3 0 4.8z" fill="#aa151b"/>
<path d="M-2.3-.2V-1.8h.5v.5h.3v-.5h.6v.5h.3v-.5h.5V-.2z" fill="#f1bf00"/>
<path d="M.6-2.2h1.8v.7l-.5.3.6 1.4H.7l.5-1.3-.6-.5z" fill="#aa151b"/>
<path d="M-3-3h6V1.5Q3 4.3 0 4.8-3 4.3-3 1.5z" fill="none" stroke="#6b0f12" stroke-width=".4"/>
<g fill="#fff" stroke="#6b0f12" stroke-width=".3"><path d="M-5-2.8h1.1v7h-1.1zM3.900-2.8H5v7H3.900z"/></g></g>`,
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
  // USA (Gustafs önskemål 2026-12-22). Claudes val: boningsnamnen. Flaggan: en vit stjärna på mörkblått (Gustafs val)
  usa: { flag: `<rect width="24" height="24" fill="#0a1f4d"/><path d="M12.0 4.6L13.82 10.09L19.61 10.13L14.95 13.56L16.7 19.07L12.0 15.7L7.3 19.07L9.05 13.56L4.39 10.13L10.18 10.09z" fill="#ffffff"/>`,
    name: "USA", cityNames: ["Washington", "New York", "Boston", "Philadelphia", "Chicago", "San Francisco", "Los Angeles", "New Orleans", "Atlanta", "Seattle",
      "Denver", "Houston", "Detroit", "Miami", "Baltimore", "Charleston", "St. Louis", "Savannah", "Memphis", "Honolulu"] },
  // Mongolerna (Gustafs önskemål 2026-12-22). Claudes val: boningsnamnen. Flaggan: en vit sülde (härbanér) på blått (Gustafs val)
  mongolia: { flag: `<rect width="24" height="24" fill="#1a5f9e"/><g fill="#fff"><path d="M12 2c.6 1.600 1.200 2.800 0 4.600-1.200-1.800-.6-3 0-4.600z"/><path d="M6.800 3.500c0 2 .6 3.600 2.400 4.200h5.600c1.800-.6 2.400-2.200 2.400-4.200-.8 1.400-1.600 2.200-3 2.400v.6h-4.400v-.6c-1.400-.2-2.200-1-3-2.400z"/><rect x="11.300" y="6" width="1.400" height="16"/><ellipse cx="12" cy="9.400" rx="3.600" ry="1.100"/><path d="M8.600 9.800h6.800c.3 3 1 5.200 2.200 7.200l-2.400-1.200-.6 2.600-1.400-2.600-1.200 3-1.200-3-1.400 2.600-.6-2.600L6.4 17c1.200-2 1.900-4.200 2.200-7.200z"/></g>`,
    name: "Mongolerna", cityNames: ["Karakorum", "Avarga", "Shangdu", "Khanbaliq", "Sarai", "Almalik", "Tabriz", "Samarkand", "Bukhara", "Urgench",
      "Maragheh", "Soltaniyeh", "Bolghar", "Azaq", "Kashgar", "Besh Baliq", "Emil", "Qayaliq", "Merv", "Herat"] },
  // Bysans (Gustafs önskemål 2026-12-22). Claudes val: boningsnamnen. Flaggan: patriarkalkorset i guld på purpur (Gustafs val)
  byzantium: { flag: `<rect width="24" height="24" fill="#5b1650"/><circle cx="12" cy="12" r="9.7" fill="none" stroke="#f2c230" stroke-width="1"/><path d="M12 4v16M8.7 8h6.6M6.5 12h11" fill="none" stroke="#f2c230" stroke-width="2"/>`,
    name: "Bysans", cityNames: ["Konstantinopel", "Thessalonike", "Nikaia", "Trapezunt", "Adrianopel", "Antiokia", "Efesos", "Smyrna", "Nikomedia", "Chalkedon",
      "Mystras", "Monemvasia", "Kaisareia", "Serres", "Philippopolis", "Cherson", "Dyrrhachion", "Ikonion", "Amorion", "Attaleia"] },
  // Egypten (Gustafs önskemål 2026-12-22). Claudes val: boningsnamnen. Flaggan: ankh-korset i mörkblått på guld (Gustafs val)
  egypt: { flag: `<rect width="24" height="24" fill="#f2c230"/><g fill="none" stroke="#12335c" stroke-width="2.600"><path d="M12 12.500C9 10 7.800 8 7.800 6.200 7.800 3.800 9.700 2.500 12 2.500s4.200 1.300 4.200 3.700c0 1.800-1.200 3.800-4.200 6.300z"/></g><path d="M5.500 12h13v2.800h-13z M10.500 14h3L14 22h-4z" fill="#12335c"/>`,
    name: "Egypten", cityNames: ["Memfis", "Thebe", "Heliopolis", "Alexandria", "Abydos", "Giza", "Sakkara", "Amarna", "Elefantine", "Edfu",
      "Dendera", "Luxor", "Karnak", "Tanis", "Avaris", "Sais", "Bubastis", "Hermopolis", "Rosetta", "Kairo"] },
  // Grekland (Gustafs önskemål 2026-12-22). Claudes val: boningsnamnen. Flaggan: ett antikt tempel i vitt på blått (Gustafs val)
  greece: { flag: `<rect width="24" height="24" fill="#0d5eaf"/><g transform="translate(12 12) scale(.72) translate(-12 -11.9)"><g fill="#ffffff"><path d="M12 3.800L20 8.400H4z"/><path d="M4.300 8.900h15.4v1.3H4.300z"/><path d="M5.00 10.600h1.500v6.400h-1.500zM7.50 10.600h1.500v6.400h-1.500zM10.00 10.600h1.500v6.400h-1.500zM12.50 10.600h1.500v6.400h-1.500zM15.00 10.600h1.500v6.400h-1.500zM17.50 10.600h1.500v6.400h-1.500z"/><path d="M4.500 17.400h15v1.1h-15zM3.600 18.900h16.8V20H3.600z"/></g><path d="M12 5.300L17 8H7z" fill="#0d5eaf"/><circle cx="12" cy="6.900" r=".8" fill="#ffffff"/></g>`,
    name: "Grekland", cityNames: ["Aten", "Sparta", "Korinth", "Argos", "Mykene", "Delfi", "Olympia", "Megara", "Rhodos", "Knossos",
      "Marathon", "Eretria", "Chalkis", "Milet", "Syrakusa", "Epidauros", "Pella", "Patras", "Larissa", "Elis"] },
};

export const civName = id => CIVS[id]?.name ?? "";
