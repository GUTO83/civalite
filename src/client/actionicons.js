// Symboler på knapparna i enhetens ruta (Gustafs val 2026-12-25, efter provbild: färgade på mörkt), 48×48
import { RESOURCE_ICONS } from "./resourceicons.js";
const SVG = body => `<svg viewBox="0 0 48 48" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
const WOOD = 'fill="#b97b42" stroke="#4a2c12" stroke-width="1.2"';
const RAIL = 'fill="none" stroke="#c58a4e" stroke-width="2.6"';
const SHAFT = 'fill="none" stroke="#b97b42" stroke-width="5"';
const STONE = 'fill="#a9aeb2" stroke="#4c5358" stroke-width="1.3"';
const ROOF = 'fill="#b8482f" stroke="#5c1f12" stroke-width="1.3"';
const METAL = 'fill="#dfe7ec" stroke="#3f4a52" stroke-width="1.5"';
const ANCHOR = 'fill="none" stroke="#9fc6e3" stroke-width="4.5"';
const LINE = 'fill="none" stroke="rgba(40,28,18,.6)" stroke-width="1.7"';
const DARK = 'fill="#2a1a0e"';
const WATER = 'fill="none" stroke="#6fc0ea" stroke-width="3"';
const FLAME = 'fill="#e2502a"';
const GLOW = 'fill="#ffd55c"';
const SHIELD = 'fill="#4f8fe6" stroke="#17365f" stroke-width="1.5"';
const MOON = 'fill="#ffdf7a"';
const SLEEP = 'fill="none" stroke="#ffdf7a" stroke-width="3.5"';
const ARROW = 'fill="none" stroke="#8fd16b" stroke-width="5"';
const TIP = 'fill="#8fd16b"';
const CROSS = 'fill="none" stroke="#ff6a5c" stroke-width="7"';
const thick = (style, w) => style.replace(/stroke-width="[^"]*"/, `stroke-width="${w}"`);
export const ACTION_ICONS = {
  trabro: SVG(`<path ${RAIL} d="M7 25v-9"/><path ${RAIL} d="M15.5 19.5v-9"/><path ${RAIL} d="M24 17.5v-9"/><path ${RAIL} d="M32.5 19.5v-9"/><path ${RAIL} d="M41 25v-9"/><path ${RAIL} d="M4 18Q24 3 44 18"/><path ${WOOD} d="M2 25Q24 11 46 25V32Q24 18 2 32Z"/><path ${LINE} d="M13 20.500v6.500M20.500 18.300v6.500M27.500 18.300v6.500M35 20.500v6.500"/><path ${WATER} d="M3 37q5.250-4 10.500 0t10.500 0t10.500 0t10.500 0"/><path ${WATER} d="M3 43q5.250-4 10.500 0t10.500 0t10.500 0t10.500 0"/>`),   // Bygg träbro & brygga
  stenbro: SVG(`<path ${STONE} d="M2 13H46V34H37A13 13 0 0 0 11 34H2Z"/><path ${LINE} d="M2 19H46M12 13v6M24 13v6M36 13v6M7 19v7M41 19v7M2 26h11M35 26h11M18 19l1.500 4M30 19l-1.500 4"/><path ${WATER} d="M3 39q5.250-4 10.500 0t10.500 0t10.500 0t10.500 0"/><path ${WATER} d="M3 45q5.250-4 10.500 0t10.500 0t10.500 0t10.500 0"/>`),   // Bygg stenbro & brygga
  vag: SVG(`<path ${STONE} d="M18 5H30L45 43H3Z"/><path ${thick(LINE, 3.500)} d="M24 8v6M24 19v8M24 32v11"/>`),   // Bygg väg
  trafast: SVG(`<path ${WOOD} d="M2 22l3.700-5 3.700 5V43h-7.400Z"/><path ${WOOD} d="M10.2 22l3.700-5 3.700 5V43h-7.400Z"/><path ${WOOD} d="M30.4 22l3.700-5 3.700 5V43h-7.400Z"/><path ${WOOD} d="M38.6 22l3.700-5 3.700 5V43h-7.400Z"/><path ${WOOD} d="M16 14H32V43H16Z"/><path ${WOOD} d="M13 13L24 4L35 13Z"/><path ${LINE} d="M13 14H35M16 21H32M16 27H32"/><path ${DARK} d="M20.500 43V35a3.500 3.500 0 0 1 7 0V43Z"/><path ${LINE} d="M2 29H16M32 29H46"/>`),   // Bygg träfästning
  stenfast: SVG(`<path ${STONE} d="M8 6h7v5h5.500V6h7v5H33V6h7V20H37V43H11V20H8Z"/><path ${LINE} d="M8 20H40M11 27H20M28 27H37M11 34H18M30 34H37M24 20v6M16 27v7M32 27v7"/><path ${DARK} d="M19.500 43V34a4.500 4.500 0 0 1 9 0V43Z"/>`),   // Bygg stenfästning
  vila: SVG(`<path ${MOON} d="M27 5A20 20 0 1 0 43 33A17 17 0 0 1 27 5Z"/><path ${SLEEP} d="M31 17h9L32 27h9"/>`),   // Vila
  over: SVG(`<path ${ARROW} d="M6 32C8 10 32 6 38 26"/><path ${TIP} d="M46 22L39.500 37L28.500 25.500Z"/><circle ${TIP} cx="22" cy="36" r="5"/>`),   // Stå över
  forskansa: SVG(`<path ${SHIELD} d="M24 3L42 9V23C42 34 34 41 24 45C14 41 6 34 6 23V9Z"/><path ${thick(LINE, 2.500)} d="M24 9L36.500 13.200V23C36.500 31 31 36 24 39.200C17 36 11.500 31 11.500 23V13.200Z"/>`),   // Förskansa
  hamn: SVG(`<circle ${ANCHOR} cx="24" cy="8.500" r="4.500"/><path ${ANCHOR} d="M24 13V43M14 20H34M6 28C7 38 15 43 24 43C33 43 41 38 42 28"/><path ${METAL} d="M2 33L6 23L13 31ZM46 33L42 23L35 31Z"/>`),   // Bygg hamn
  reparera: SVG(`<path ${thick(SHAFT, 6)} d="M10 42L28 20"/><path ${METAL} d="M17 11L25 4Q36 6 42 16L45 19L39 25L35 22L31 25Z"/>`),   // Reparera fästningen
  forstor: SVG(`<path ${WOOD} d="M19 26H29L26 46H22Z"/><path ${FLAME} d="M24 1C27 8 35 12 35 20.500A11 10 0 0 1 13 20.500C13 16 16 14 17 9C20 11 21 12 21.500 14C24 10 25 6 24 1Z"/><path ${GLOW} d="M24 14C26 18 29 19 29 23A5 4.500 0 0 1 19 23C19 20 23 18 24 14Z"/>`),   // Förstör (utvinning, bro, fästning, hamn)
  boning: SVG(`<path ${WOOD} d="M9 23H39V43H9Z"/><path ${ROOF} d="M24 4L46 25H2Z"/><path ${LINE} d="M13 20L22 11M22 23L28 13M35 23L30 15"/><path ${DARK} d="M19 43V33a5 5 0 0 1 10 0V43Z"/>`),   // Anlägg boning
  overlat: SVG(`<path ${ROOF} d="M31 12L47 27H15Z"/><path ${WOOD} d="M19 26H43V43H19Z"/><path ${DARK} d="M28 43V35h6v8Z"/><path ${ARROW} d="M3 25V14Q3 8 9 8H16"/><path ${TIP} d="M15 1L25 8L15 15Z"/>`),   // Överlåt till en annan boning
  avbryt: SVG(`<path ${CROSS} d="M10 10L38 38M38 10L10 38"/>`),   // Avbryt arbetet
  utrusta: SVG(`<g transform="translate(0 9) scale(.82)"><path ${METAL} d="M44 3L42 13L20 35L13 28L35 6Z"/><path ${LINE} d="M39 8L18 30"/><path ${SHAFT} d="M8 25L23 40M14 34L5 43"/></g>`),   // Utrusta med vapen
};
const small = (r, at) => (RESOURCE_ICONS[r] ?? "").replace("<svg ", `<svg ${at} `);
// Utvinn: resursens egen symbol med en hacka
const PICK = `<g transform="translate(24 22.7) scale(.892) translate(-14 -14)"><g transform="translate(31 31) rotate(8)"><path ${SHAFT} d="M-10 13L6-7"/><path ${METAL} d="M-6-12Q8-13 15 4Q6-5-6-12Z"/></g></g>`;
export const improveIcon = r => SVG(small(r, 'x="-2" y="-1" width="40" height="40"') + PICK);
// Utrustning: svärd för kopparvapen, annars resursens symbol (häst, flinta)
export const equipIcon = item => (item === "copper" ? ACTION_ICONS.utrusta : SVG(small(item === "flintaxe" ? "flint" : item, 'x="2" y="2" width="44" height="44"')));
