// Välvd karta (Gustafs beslut 2026-12-23): marken rundar sig bort mot en horisont, svagt nära och mer när man zoomar ut.
// Spelet räknar med en platt karta överallt. Först när bilden ritas läggs varje punkt på en kula som nuddar marken där kameran
// tittar (i skuggprogrammet för alla material). Det som går mellan skärmen och kartan i JavaScript räknas om med samma formel:
// toScreen (skyltar), aimRay (tryck) och vad som är i bild. Skuggorna ritas platt. Bara spelets egen scen välvs: scene.js slår på
// kulan (bendFor) före varje ritning och av (bendOff) efteråt, så att andra 3D-fönster är orörda.
import * as THREE from "three";

const NEAR = 1 / 120, FAR = 1 / 26, NEAR_D = 8, FAR_D = 40;   // 1/kulans radie nära och långt ut, vid dessa avstånd från kameran
const MAX = 2.4;                                              // så långt runt kulan (radianer) ritas marken
const BIG = 5;                                                // föremål större än så ritas alltid

// Kulan just nu: x, y = mitten på marken (x, z), z = 1/radien (0 = platt). Ett vanligt objekt: three.js kopierar då inte värdet till varje material
const ball = { x: 0, y: 0, z: 0, w: 0 };
const BEND = /* glsl */`
  if (bend.z > 0.0 && projectionMatrix[2][3] != 0.0) {   // skuggornas kamera (parallell) lämnas platt
    vec2 bendOff = bendAt.xz - bend.xy;
    float bendLen = length(bendOff), bendR = 1.0 / bend.z;
    if (bendLen > 0.0001) {
      float bendA = min(bendLen * bend.z, ${MAX.toFixed(2)}), bendH = bendR + bendAt.y;
      bendAt.xz = bend.xy + bendOff / bendLen * bendH * sin(bendA);
      bendAt.y = bendH * cos(bendA) - bendR;
    }
    mvPosition = viewMatrix * bendAt;
  }`;
// Skyltar och mätare (sprites) ritas ovanpå allt, så de bakom horisonten måste tas bort här: annars syns de genom marken,
// i himlens färg av diset. Flyttas bakom kameran; samma prov som i toScreen nedan.
const BEHIND = /* glsl */`
  if (bend.z > 0.0 && projectionMatrix[2][3] != 0.0) {
    vec3 ballMid = vec3(bend.x, -1.0 / bend.z, bend.y);
    if (dot(bendAt.xyz - ballMid, cameraPosition - ballMid) * bend.z * bend.z < 1.0) mvPosition.z = 1000.0;
  }`;
const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`three.js har ändrats: ${from}`); return text.replace(from, to); };
const chunk = THREE.ShaderChunk, sprite = THREE.ShaderLib.sprite;
chunk.common += "\nuniform vec4 bend;\n";
chunk.project_vertex = swap(chunk.project_vertex, "mvPosition = modelViewMatrix * mvPosition;", `vec4 bendAt = modelMatrix * mvPosition;\nmvPosition = modelViewMatrix * mvPosition;${BEND}\n`);
sprite.vertexShader = swap(sprite.vertexShader, "vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );",
  `vec4 bendAt = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );\nvec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );${BEND}${BEHIND}\n`);
for (const lib of Object.values(THREE.ShaderLib)) lib.uniforms.bend = { value: ball };

// Kulan för en kamera: mitten är där blicken träffar marken
const look = new THREE.Vector3(), smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function ballFor(camera) {
  camera.updateMatrixWorld();
  camera.getWorldDirection(look);
  const e = camera.matrixWorld.elements, d = -e[13] / Math.min(look.y, -0.05);
  return { x: e[12] + look.x * d, y: e[14] + look.z * d, z: NEAR + (FAR - NEAR) * smooth((d - NEAR_D) / (FAR_D - NEAR_D)) };
}
export function bendFor(camera) { Object.assign(ball, ballFor(camera)); }
export function bendOff() { ball.z = 0; }

function bendPoint(v, b) {
  const dx = v.x - b.x, dz = v.z - b.y, len = Math.hypot(dx, dz), R = 1 / b.z;
  if (len < 1e-4) return v;
  const a = Math.min(len * b.z, MAX), h = R + v.y;
  return v.set(b.x + dx / len * h * Math.sin(a), h * Math.cos(a) - R, b.y + dz / len * h * Math.sin(a));
}

// Som v.project(camera), men på den välvda kartan. Det som ligger bakom horisonten får z = 2 (syns inte)
export function toScreen(v, camera) {
  const b = ballFor(camera), R = 1 / b.z, e = camera.matrixWorld.elements;
  bendPoint(v, b);
  const hidden = (v.x - b.x) * (e[12] - b.x) + (v.y + R) * (e[13] + R) + (v.z - b.y) * (e[14] - b.y) < R * R;
  v.project(camera);
  if (hidden) v.z = 2;
  return v;
}

// Ett tryck: riktar ray (efter setFromCamera) mot samma ställe, med samma lutning mot marken, på den platta kartan
const UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), mid = new THREE.Vector3(), out = new THREE.Vector3(), TOP = 0.1;
export function aimRay({ origin, direction }, camera) {
  const b = ballFor(camera), R = 1 / b.z, r = R + TOP;
  mid.set(b.x, -R, b.y);
  out.subVectors(origin, mid);
  const m = out.dot(direction), q = m * m - out.lengthSq() + r * r;
  if (q < 0) { origin.set(0, 1000, 0); direction.set(0, 1, 0); return; }   // himlen
  const t = -m - Math.sqrt(q);
  out.copy(origin).addScaledVector(direction, t).sub(mid).normalize();
  const far = Math.acos(Math.min(1, out.y)) * R / (Math.hypot(out.x, out.z) || 1);
  direction.applyQuaternion(turn.setFromUnitVectors(out, UP)).normalize();
  origin.set(b.x + out.x * far, TOP, b.y + out.z * far).addScaledVector(direction, -t);
}

// three.js hoppar över det som är utanför bild: det måste avgöras efter välvningen (inte för skuggorna, vars kamera är parallell)
const frustum = THREE.Frustum.prototype, setMatrix = frustum.setFromProjectionMatrix, inside = frustum.intersectsSphere, bent = new THREE.Sphere();
frustum.setFromProjectionMatrix = function (m, ...rest) {
  const e = m.elements;
  this.flat = e[3] === 0 && e[7] === 0 && e[11] === 0;
  return setMatrix.call(this, m, ...rest);
};
frustum.intersectsSphere = function (s) {
  if (this.flat || !(ball.z > 0)) return inside.call(this, s);
  if (s.radius > BIG) return true;
  bent.copy(s);
  bendPoint(bent.center, ball);
  bent.radius = s.radius * 1.2 + 0.2;
  return inside.call(this, bent);
};
