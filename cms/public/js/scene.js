import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BONE = new THREE.Color('#ece6da');
// акцент — золото макетов «20:14» (имя RED осталось от первой версии)
const RED = new THREE.Color('#f2b53c');
const BRONZE = new THREE.Color('#a8783f');

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// телефоны: ниже разрешение рендера — экономим батарею и держим 60 fps
const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
// clear/fog colour reaches the screen sRGB-encoded twice through the composer, so pre-linearise it
const INK = new THREE.Color(0x121110).convertSRGBToLinear();
renderer.setClearColor(INK, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(INK, 0.035);
// в вертикальном экране расширяем угол обзора, иначе плакаты и надписи не помещаются по ширине
const fovFor = aspect => (aspect < 1 ? 42 + (1 - aspect) * 40 : 42);
const camera = new THREE.PerspectiveCamera(fovFor(innerWidth / innerHeight), innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 0, 18);

// ---------- post: bloom + chromatic aberration / scanline ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// scene cross-fade lives on the canvas element (CSS opacity)
const finalPass = { uniforms: { uFade: { value: 1 }, uTime: { value: 0 } } };

// ---------- shared state ----------
// mouse/mouseS: parallax (starts centered); mouseActive gates the particle "push" until the pointer moves
const mouse = new THREE.Vector2(0, 0), mouseS = new THREE.Vector2();
let mouseActive = false;
const onPointer = e => { mouseActive = true; mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); };
addEventListener('pointermove', onPointer); addEventListener('pointerdown', onPointer, true);
const clock = new THREE.Clock();
const loader = new THREE.TextureLoader();
const texCache = {};
// текстура помнит, загрузилась ли она, и кого оповестить — плакаты проявляются только с готовой картинкой
const tex = url => texCache[url] ||= (() => {
  const waiters = [];
  const t = loader.load(url, () => { t.userData.ready = true; waiters.splice(0).forEach(f => f()); });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.onReady = f => (t.userData.ready ? f() : waiters.push(f));
  return t;
})();
const raycaster = new THREE.Raycaster();
let mode = null, group = null, api = {};

// ---------- ambient dust (always on) ----------
const dust = (() => {
  const n = MOBILE ? 900 : 2200, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 80; p[i * 3 + 1] = (Math.random() - .5) * 60; p[i * 3 + 2] = (Math.random() - .5) * 80; s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float rnd; uniform float uTime,uPR; varying float vA;
      void main(){ vec3 p=position; p.y+=mod(uTime*.25*(.3+rnd)+rnd*60.,60.)-30.; p.x+=sin(uTime*.2+rnd*20.)*.8;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(1.+rnd*2.5)*uPR*(14./-mv.z); vA=.08+.22*rnd; }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; gl_FragColor=vec4(vec3(.93,.9,.84),vA*(1.-d*2.)); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return pts;
})();

// ---------- helpers ----------
async function sampleText(str, n, w = 22) {
  await document.fonts.load('900 200px "Big Shoulders Display"');
  const c = document.createElement('canvas'), W = 1200, H = 420; c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '900 400px "Big Shoulders Display"'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(str, W / 2, H / 2 + 16);
  const d = x.getImageData(0, 0, W, H).data, cand = [];
  for (let y = 0; y < H; y += 2) for (let xx = 0; xx < W; xx += 2) if (d[(y * W + xx) * 4 + 3] > 128) cand.push(xx, y);
  const out = new Float32Array(n * 3), k = w / W;
  for (let i = 0; i < n; i++) { const j = (Math.random() * cand.length / 2 | 0) * 2; out[i * 3] = (cand[j] - W / 2) * k + (Math.random() - .5) * .04; out[i * 3 + 1] = -(cand[j + 1] - H / 2) * k; out[i * 3 + 2] = (Math.random() - .5) * .9; }
  return out;
}
// точки по контуру и заливке региона (контур — 60%, заливка — 40%)
let regionsData = null;
async function sampleRegion(key, n, w) {
  regionsData ||= await (await fetch('assets/regions.json')).json();
  const f = regionsData.features.find(x => x.properties.key === key);
  const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
  const k = Math.cos(48 * Math.PI / 180);
  const xs = ring.map(c => c[0] * k), ys = ring.map(c => c[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = w / (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const pts = ring.map((c, i) => [(xs[i] - cx) * s, (ys[i] - cy) * s]);
  const lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = lens[lens.length - 1], out = new Float32Array(n * 3);
  const inside = (x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (let i = 0; i < n; i++) {
    let x, y;
    if (i < n * .6) {
      const d = Math.random() * L; let j = 1; while (lens[j] < d) j++;
      const u = (d - lens[j - 1]) / (lens[j] - lens[j - 1] || 1);
      x = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u + (Math.random() - .5) * .06; y = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u + (Math.random() - .5) * .06;
    } else { do { x = (Math.random() - .5) * w; y = (Math.random() - .5) * (y1 - y0) * s; } while (!inside(x, y)); }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = (Math.random() - .5) * (i < n * .6 ? .3 : 1.6);
  }
  return out;
}
function disposeGroup(g) { g?.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); }
function clearLabels() { document.getElementById('labels').innerHTML = ''; }

const posterVS = `uniform float uTime,uBend; varying vec2 vUv; varying float vZ;
  void main(){ vUv=uv; vec3 p=position; p.z+=sin(uv.y*3.1416)*uBend + sin(uTime+uv.x*4.)*.04;
    vec4 mv=modelViewMatrix*vec4(p,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`;
const posterFS = `uniform sampler2D map; uniform float uColor,uOpacity,uTime,uReady; varying vec2 vUv; varying float vZ;
  void main(){ vec4 t=texture2D(map,vUv); float g=dot(t.rgb,vec3(.299,.587,.114)); vec3 bw=vec3(g)*vec3(1.04,1.,.92);
    vec3 c=mix(bw,t.rgb,uColor); float edge=smoothstep(0.,.015,vUv.x)*smoothstep(0.,.015,vUv.y)*smoothstep(0.,.015,1.-vUv.x)*smoothstep(0.,.015,1.-vUv.y);
    float fog=clamp(1.-(vZ-6.)/40.,0.,1.); c=pow(c,vec3(1.25))*(.5+.22*uColor);
    gl_FragColor=vec4(c*fog,uOpacity*edge*uReady); }`;
function posterMesh(url, w = 3, h = 4.1) {
  const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, vertexShader: posterVS, fragmentShader: posterFS,
    uniforms: { map: { value: tex(url) }, uColor: { value: 0 }, uOpacity: { value: 1 }, uTime: { value: 0 }, uBend: { value: .25 }, uReady: { value: 0 } } });
  // пока картинка не пришла, плакат невидим (раньше был чёрный прямоугольник), потом плавно проявляется
  const u = m.uniforms.uReady;
  m.uniforms.map.value.userData.onReady(() => (window.gsap ? gsap.to(u, { value: 1, duration: .8, ease: 'power2.out' }) : (u.value = 1)));
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, 12, 16), m);
}

// =====================================================================
// HOME: particle "20:14" ↔ "20:22" morph, then descending poster helix
// =====================================================================
async function buildHome(stands) {
  const g = new THREE.Group();
  const N = innerWidth < 760 ? 9000 : 16000;
  const vw = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 18 * (innerWidth / innerHeight);
  const tw = Math.min(22, vw * (innerWidth < 760 ? .92 : .78));
  const [A, B, D] = await Promise.all([sampleText('20:14', N, tw), sampleText('20:22', N, tw), sampleRegion('dnr', N, tw * .42)]);
  const C = new Float32Array(N * 3), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = 14 + Math.random() * 30, th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1);
    C[i * 3] = r * Math.sin(ph) * Math.cos(th); C[i * 3 + 1] = r * Math.cos(ph) * .6; C[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 10; rnd[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(A, 3));
  geo.setAttribute('posB', new THREE.BufferAttribute(B, 3));
  geo.setAttribute('posC', new THREE.BufferAttribute(C, 3));
  geo.setAttribute('posD', new THREE.BufferAttribute(D, 3));
  geo.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMorph: { value: 0 }, uScatter: { value: 1 }, uMouse: { value: new THREE.Vector3(99, 99, 0) }, uPR: { value: renderer.getPixelRatio() }, uAlpha: { value: 1 }, cA: { value: BONE }, cB: { value: RED } },
    vertexShader: `attribute vec3 posB,posC,posD; attribute float rnd; uniform float uTime,uMorph,uScatter,uPR,uAlpha; uniform vec3 uMouse;
      varying float vR; varying float vA;
      void main(){
        // uMorph: 0 = «20:14», 1 = контур ДНР, 2 = «20:22»
        float m1=smoothstep(rnd*.4,rnd*.4+.6,clamp(uMorph,0.,1.));
        float m2=smoothstep(rnd*.4,rnd*.4+.6,clamp(uMorph-1.,0.,1.));
        vec3 p=mix(mix(position,posD,m1),posB,m2);
        p+= sin(vec3(uTime*.7+rnd*30., uTime*.9+rnd*17., uTime*.5+rnd*9.))*.04;
        float wave=sin(m1*3.1416)+sin(m2*3.1416); p.z+= wave*(rnd-.5)*6.;
        p=mix(p,posC,smoothstep(rnd*.3,rnd*.3+.7,uScatter));
        vec3 d=p-uMouse; float f=exp(-dot(d.xy,d.xy)*.9); p+=normalize(d+.001)*f*1.2; p.z+=f*1.2;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=(1.+rnd*1.5+f*2.)*uPR*(16./-mv.z); vR=rnd; vA=uAlpha*(.3+.35*rnd);
      }`,
    fragmentShader: `uniform vec3 cA,cB; varying float vR; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; vec3 c=vR>.93?cB*1.6:cA; gl_FragColor=vec4(c,vA*(1.-d*1.8)); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; g.add(pts);
  if (innerWidth > 900) pts.position.x = vw * .14;

  // red horizon line
  const line = new THREE.Mesh(new THREE.PlaneGeometry(60, .02), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: .8 }));
  line.position.set(0, -3.6, -2); g.add(line);

  // helix of posters
  const helix = new THREE.Group(); helix.position.y = -40; g.add(helix);
  const R = 7.5, step = .62, dy = 1.25;
  stands.forEach((s, i) => {
    const m = posterMesh(s.img, 2.6, 3.56);
    const a = i * step; m.position.set(Math.sin(a) * R, -i * dy, Math.cos(a) * R); m.lookAt(0, -i * dy, 0);
    m.userData = { stand: s }; helix.add(m);
  });
  const helixLen = (stands.length - 1) * dy;

  let s = { hero: 0, helix: 0 };
  api = {
    set(v) { s = { ...s, ...v }; },
    pick() {
      raycaster.setFromCamera(mouse, camera);
      const hit = raycaster.intersectObjects(helix.children)[0];
      return hit?.object.userData.stand;
    },
  };

  const tmpV = new THREE.Vector3();
  const update = (t, dt) => {
    mat.uniforms.uTime.value = t;
    // auto morph loop: 20:14 → контур → 20:22 → контур → 20:14, с паузами на каждой форме
    const ph = (t * .16) % 4, seg = Math.floor(ph), mk = THREE.MathUtils.smoothstep(ph - seg, .45, 1);
    const stops = [0, 1, 2, 1, 0]; mat.uniforms.uMorph.value = stops[seg] + (stops[seg + 1] - stops[seg]) * mk;
    const intro = Math.max(0, 1 - t * .55);
    mat.uniforms.uScatter.value = Math.max(intro, THREE.MathUtils.smoothstep(s.hero, .05, .9));
    mat.uniforms.uAlpha.value = 1 - THREE.MathUtils.smoothstep(s.helix, .0, .08);
    // mouse in world on z=0 plane
    tmpV.set(mouseS.x, mouseS.y, .5).unproject(camera).sub(camera.position).normalize();
    const k = -camera.position.z / tmpV.z;
    // шейдер работает в локальных координатах облака, а оно на десктопе сдвинуто вправо
    if (mouseActive) pts.worldToLocal(mat.uniforms.uMouse.value.copy(camera.position).addScaledVector(tmpV, k));
    line.material.opacity = .8 * (1 - s.hero);
    line.scale.x = .2 + Math.min(1, t * .4);

    // camera path
    const hp = s.helix;
    if (hp <= 0) {
      camera.position.set(mouseS.x * 1.2, mouseS.y * .8 - s.hero * 3, 18 - s.hero * 6);
      camera.lookAt(0, -s.hero * 4, 0);
    } else {
      const y = -40 - hp * helixLen + 1.5, a = hp * (stands.length - 1) * step + Math.PI * 0;
      // в вертикальном экране камера уходит за ось спирали: до плаката дальше, и он помещается по ширине
      const cr = camera.aspect < 1 ? -3.2 : 1.2;
      camera.position.set(Math.sin(a) * cr + mouseS.x * .4, y + mouseS.y * .3, Math.cos(a) * cr);
      camera.lookAt(Math.sin(a) * R, y - 1.2, Math.cos(a) * R);
    }
    helix.children.forEach((m, i) => {
      m.material.uniforms.uTime.value = t + i;
      const d = Math.abs(i - hp * (stands.length - 1));
      m.material.uniforms.uColor.value += ((d < .6 ? 1 : 0) - m.material.uniforms.uColor.value) * .08;
      m.material.uniforms.uOpacity.value = THREE.MathUtils.clamp(hp * 30, 0, 1) * THREE.MathUtils.clamp(1.4 - d * .12, .15, 1);
    });
    scene.fog.density = hp > 0 ? .045 : .02;
  };
  return { g, update };
}

// =====================================================================
// CHRONOLOGY: fly through a corridor of stands
// =====================================================================
function buildChrono(stands) {
  const g = new THREE.Group(), gap = 7, list = [];
  stands.forEach((s, i) => {
    const m = posterMesh(s.img, 3.2, 4.4); const side = i % 2 ? 1 : -1;
    m.position.set(side * 2.9, .2, -i * gap); m.rotation.y = -side * .38; m.userData = { stand: s, i }; g.add(m); list.push(m);
    // year divider
    if (i === 16 || i === 0) {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const x = c.getContext('2d');
      x.font = '900 380px "Big Shoulders Display"'; x.fillStyle = '#f2b53c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i ? '2022' : '2014', 512, 220);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const yr = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.7), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .9, depthWrite: false }));
      yr.position.set(0, 4.5, -i * gap - 3); g.add(yr);
    }
  });
  // floor grid + red rail
  const grid = new THREE.GridHelper(20, 40, 0x3a332c, 0x1c1916); grid.scale.z = stands.length * gap / 20 * 1.2; grid.position.set(0, -2.4, -stands.length * gap / 2); g.add(grid);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(.04, .02, stands.length * gap + 20), new THREE.MeshBasicMaterial({ color: RED }));
  rail.position.set(0, -2.38, -stands.length * gap / 2); g.add(rail);
  const total = (stands.length - 1) * gap;
  let p = 0, hover = null;
  api = {
    set(v) { p = v.p; },
    pick() { raycaster.setFromCamera(mouse, camera); const h = raycaster.intersectObjects(list)[0]; return h?.object.userData.stand; },
    hovering() { raycaster.setFromCamera(mouse, camera); return !!raycaster.intersectObjects(list)[0]; },
  };
  let z = 8;
  const update = t => {
    const tz = 8 - p * total; z += (tz - z) * .08;
    camera.position.set(mouseS.x * .8, .4 + mouseS.y * .4, z);
    camera.lookAt(mouseS.x * 1.5, .2, z - 10);
    list.forEach((m, i) => {
      const u = m.material.uniforms; u.uTime.value = t + i;
      const d = Math.abs(m.position.z - (z - 6));
      u.uColor.value += ((d < 4 ? 1 : 0) - u.uColor.value) * .06;
      u.uBend.value = .15 + Math.min(1, d / 30) * 1.2;
      u.uOpacity.value = THREE.MathUtils.clamp((z - m.position.z + 2) / 3, 0, 1);
    });
    scene.fog.density = .04;
  };
  return { g, update };
}

// =====================================================================
// MAP: dotted relief of the region with event beacons
// =====================================================================
const LON0 = 29.4, LON1 = 40.6, LAT0 = 44.2, LAT1 = 50.8, SC = 2.2;
const toXZ = (lat, lon) => [(lon - (LON0 + LON1) / 2) * SC * Math.cos(47.5 * Math.PI / 180), -(lat - (LAT0 + LAT1) / 2) * SC];
function inPoly(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
const COAST = [[29.4, 45.2], [30.2, 45.9], [30.75, 46.45], [31.6, 46.65], [32.2, 46.5], [32.6, 46.1], [33.6, 46.15], [35.0, 45.9], [36.7, 45.2], [37.5, 44.9], [38.5, 44.3], [40.6, 43.5]];
const coastLat = lon => { for (let i = 0; i < COAST.length - 1; i++) { const [a, la] = COAST[i], [b, lb] = COAST[i + 1]; if (lon >= a && lon <= b) return la + (lb - la) * (lon - a) / (b - a); } return 45; };
const CRIMEA = [[32.5, 45.4], [33.6, 46.15], [34.5, 46.05], [35.0, 45.65], [35.5, 45.5], [36.6, 45.45], [36.0, 45.0], [35.1, 44.8], [34.0, 44.4], [33.4, 44.55], [33.5, 45.0]];
const AZOV = [[35.0, 46.2], [35.5, 46.4], [36.8, 46.7], [37.6, 47.05], [38.4, 47.15], [39.2, 47.25], [39.3, 47.05], [38.4, 46.65], [38.0, 46.3], [37.6, 45.8], [37.2, 45.35], [36.6, 45.4], [35.6, 45.48], [35.0, 45.75]];
const isLand = (lat, lon) => inPoly(lon, lat, CRIMEA) || (lat > coastLat(lon) && !inPoly(lon, lat, AZOV));
const AREAS = [
  ['dnr', 48.1, 37.9, 1.0], ['lnr', 48.6, 39.3, .9], ['crimea', 45.3, 34.2, 1.1], ['kharkiv', 49.6, 36.4, 1.0], ['odesa', 46.9, 30.2, 1.1], ['zap', 47.2, 35.6, .9],
];

function buildMap(events, regions, lang) {
  const g = new THREE.Group();
  // dotted terrain
  const pos = [], col = [], cA = new THREE.Color('#5d564c'), cHot = new THREE.Color('#ece6da');
  const h = (x, z) => Math.sin(x * .7) * Math.cos(z * .9) * .25 + Math.sin(x * 2.1 + z * 1.3) * .08;
  for (let lat = LAT0; lat < LAT1; lat += .055) for (let lon = LON0; lon < LON1; lon += .075) {
    const land = isLand(lat, lon); const [x, z] = toXZ(lat, lon);
    if (land) {
      let hot = 0; for (const [, la, lo, r] of AREAS) { const d = Math.hypot(lat - la, (lon - lo) * .7); hot = Math.max(hot, 1 - d / r); }
      pos.push(x, h(x, z) + hot * .15, z); const c = cA.clone().lerp(cHot, Math.max(0, hot) * .55); col.push(c.r, c.g, c.b);
    } else if (Math.random() < .22) { pos.push(x, -.35, z); col.push(.12, .14, .17); }
  }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexColors: true, uniforms: { uPR: { value: renderer.getPixelRatio() }, uTime: { value: 0 } },
    vertexShader: `uniform float uPR,uTime; varying vec3 vC; void main(){ vC=color; vec3 p=position; p.y+=sin(uTime*.6+p.x*.4+p.z*.3)*.03; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=2.1*uPR*(22./-mv.z); }`,
    fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; gl_FragColor=vec4(vC,1.-d*1.6); }` });
  const terrain = new THREE.Points(tg, tm); terrain.frustumCulled = false; g.add(terrain);

  // beacons
  const beacons = [], hits = [];
  const beamGeo = new THREE.CylinderGeometry(.012, .012, 1, 6); beamGeo.translate(0, .5, 0);
  const headGeo = new THREE.SphereGeometry(.07, 16, 12), hitGeo = new THREE.SphereGeometry(.28, 8, 6);
  const ringGeo = new THREE.RingGeometry(.12, .15, 40); ringGeo.rotateX(-Math.PI / 2);
  const placed = {};
  events.forEach(ev => {
    const [x, z] = toXZ(ev.lat, ev.lon); const k = `${ev.lat.toFixed(2)}${ev.lon.toFixed(2)}`; const stack = placed[k] = (placed[k] || 0) + 1;
    const b = new THREE.Group(); b.position.set(x + (stack - 1) * .05, 0, z + (stack - 1) * .05);
    const hgt = 1 + (ev.id % 5) * .35 + (stack - 1) * .2;
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: .55 })); beam.scale.y = hgt;
    const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .35, .35) })); head.position.y = hgt;
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, side: THREE.DoubleSide })); ring.position.y = .01;
    const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = hgt; hit.userData.ev = ev;
    b.add(beam, head, ring, hit); b.userData = { ev, vis: 1, tvis: 1, hgt, ring, head, beam, phase: Math.random() * 6 };
    g.add(b); beacons.push(b); hits.push(hit);
  });

  // labels (regions + towns)
  const L = document.getElementById('labels'); clearLabels();
  const labels = [];
  AREAS.forEach(([k, la, lo]) => { const el = document.createElement('div'); el.className = 'lbl reg'; el.textContent = regions[k][lang]; L.appendChild(el); labels.push({ el, v: new THREE.Vector3(...((a) => [a[0], .6, a[1]])(toXZ(la + .45, lo))) }); });
  const towns = {}; events.forEach(e => { towns[e.place] ||= e; });
  Object.values(towns).forEach(e => { const el = document.createElement('div'); el.className = 'lbl'; el.textContent = e.place; L.appendChild(el); const [x, z] = toXZ(e.lat, e.lon); labels.push({ el, v: new THREE.Vector3(x, -.15, z + .28), town: true }); });

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = .06; controls.minDistance = 4; controls.maxDistance = 30;
  controls.maxPolarAngle = 1.25; controls.minPolarAngle = .3; controls.enablePan = true; controls.screenSpacePanning = false;
  const [dx, dz] = toXZ(48.0, 37.8);
  controls.target.set(dx - 1.5, 0, dz + .5); camera.position.set(dx - 2, 9, dz + 11);
  let fly = null;

  api = {
    filter(fn) { beacons.forEach(b => b.userData.tvis = fn(b.userData.ev) ? 1 : 0); },
    pick() { raycaster.setFromCamera(mouse, camera); const h = raycaster.intersectObjects(hits.filter(o => o.parent.userData.vis > .5))[0]; return h?.object.userData.ev; },
    focus(ev) { const [x, z] = toXZ(ev.lat, ev.lon); fly = { t: new THREE.Vector3(x, 0, z), c: new THREE.Vector3(x - 1.2, 4.5, z + 5.5) }; beacons.forEach(b => b.userData.sel = b.userData.ev === ev); },
    reset() { beacons.forEach(b => b.userData.sel = false); },
    hovering() { return !!api.pick(); },
    dispose() { controls.dispose(); },
  };

  const v = new THREE.Vector3();
  const update = t => {
    tm.uniforms.uTime.value = t;
    if (fly) { controls.target.lerp(fly.t, .06); camera.position.lerp(fly.c, .05); if (camera.position.distanceTo(fly.c) < .05) fly = null; }
    controls.update();
    beacons.forEach(b => {
      const u = b.userData; u.vis += (u.tvis - u.vis) * .1;
      b.scale.setScalar(Math.max(.0001, u.vis) * (u.sel ? 1.35 : 1));
      const r = (t * .8 + u.phase) % 1; u.ring.scale.setScalar(1 + r * 2.2); u.ring.material.opacity = (1 - r) * .7 * u.vis;
      u.head.material.color.setRGB(u.sel ? 3.5 : 2.4, u.sel ? 2.2 : .35, u.sel ? 2.2 : .35);
    });
    labels.forEach(l => {
      v.copy(l.v).project(camera); const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const dist = camera.position.distanceTo(l.v);
      l.el.style.opacity = !vis ? 0 : l.town ? THREE.MathUtils.clamp((16 - dist) / 6, 0, 1) : THREE.MathUtils.clamp((dist - 4) / 6, 0, 1);
      l.el.style.transform = `translate(-50%,-50%) translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px)`;
    });
    scene.fog.density = .012;
  };
  return { g, update };
}

// =====================================================================
// PAGE: ambient monolith — floating archive shards
// =====================================================================
function buildPage(stands, seed = 0) {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < 9; i++) {
    const s = stands[(i * 5 + seed * 3) % stands.length]; const m = posterMesh(s.img, 2.4, 3.3);
    const a = i / 9 * Math.PI * 2; m.position.set(Math.cos(a) * 9 + 4, Math.sin(a * 2) * 3, Math.sin(a) * 6 - 14);
    m.rotation.set((Math.random() - .5) * .4, -a + 1.2, (Math.random() - .5) * .3); m.material.uniforms.uOpacity.value = .55; g.add(m); list.push(m);
  }
  // wire ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, .006, 6, 220), new THREE.MeshBasicMaterial({ color: RED }));
  ring.position.set(4, 0, -14); ring.rotation.x = 1.25; g.add(ring);
  let sp = 0;
  api = { set(v) { sp = v.p ?? 0; } };
  const update = t => {
    g.rotation.y = t * .03 + mouseS.x * .15; g.position.y = sp * 6;
    ring.rotation.z = t * .1;
    list.forEach((m, i) => { m.material.uniforms.uTime.value = t + i; m.position.y += Math.sin(t * .5 + i) * .002; });
    camera.position.set(mouseS.x * .6, mouseS.y * .4, 10); camera.lookAt(0, 0, -10);
    scene.fog.density = .03;
  };
  return { g, update };
}

// ---------- mode switching ----------
let current = null, token = 0;
export async function setMode(name, opts = {}) {
  const my = ++token;
  await fade(0, .35);
  if (my !== token) return;
  if (group) { scene.remove(group); disposeGroup(group); api.dispose?.(); }
  clearLabels(); api = {}; camera.position.set(0, 0, 18); camera.lookAt(0, 0, 0); clock.elapsedTime = 0; clock.start();
  let built;
  if (name === 'home') built = await buildHome(opts.stands);
  else if (name === 'chrono') built = buildChrono(opts.stands);
  else if (name === 'map') built = buildMap(opts.events, opts.regions, opts.lang);
  else if (name === 'none') built = { g: new THREE.Group(), update() {} };
  else built = buildPage(opts.stands, opts.seed);
  if (my !== token) { disposeGroup(built.g); return; }
  group = built.g; current = built; mode = name; scene.add(group);
  bloom.strength = name === 'map' ? 1.1 : name === 'home' ? .85 : .55;
  canvas.style.pointerEvents = name === 'map' ? 'auto' : 'none';
  fade(1, .9);
  return api;
}
// fade is driven by the render loop; resolve on a timer so a background tab never stalls routing
let fadeTo = 1, fadeSpeed = 3;
function fade(to, d) { fadeTo = to; fadeSpeed = 1 / d; return new Promise(r => setTimeout(r, d * 1000)); }
export const sceneApi = () => api;
export const getMode = () => mode;

// ---------- loop ----------
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  mouseS.lerp(mouse, .06);
  dust.material.uniforms.uTime.value = performance.now() / 1000;
  const u = finalPass.uniforms.uFade; u.value += Math.sign(fadeTo - u.value) * Math.min(Math.abs(fadeTo - u.value), dt * fadeSpeed); canvas.style.opacity = u.value;
  current?.update(t, dt);
  finalPass.uniforms.uTime.value = t;
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.fov = fovFor(camera.aspect); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});
