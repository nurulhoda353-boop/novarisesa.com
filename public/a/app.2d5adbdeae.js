
// website build: restore the packed geometry (see make_web.py)
function unpack(gltf) {
  const done = new Set();
  gltf.scene.traverse(o => {
    const geo = o.geometry, k = geo && geo.userData.pk;
    if (!k || done.has(geo)) return;
    done.add(geo);
    const p = geo.attributes.position, out = new Float32Array(p.count * 3), src = p.array;
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < p.count; i++) {
      x = (x + src[i * 3]) << 16 >> 16; y = (y + src[i * 3 + 1]) << 16 >> 16; z = (z + src[i * 3 + 2]) << 16 >> 16;
      out[i * 3] = k[0] + x * k[3]; out[i * 3 + 1] = k[1] + y * k[4]; out[i * 3 + 2] = k[2] + z * k[5];
    }
    geo.setAttribute("position", new THREE.BufferAttribute(out, 3));
    const ix = geo.index.array;
    for (let i = 1; i < ix.length; i++) ix[i] += ix[i - 1];
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  });
  return gltf;
}
const grab = url => fetch(url).then(r => { if (!r.ok) throw new Error(r.status + " " + url); return r.arrayBuffer(); });
async function warmUp() {
  const gl = renderer.getContext(), ext = gl.getExtension("KHR_parallel_shader_compile");
  if (!ext) return;
  renderer.setRenderTarget(hq ? composer.readBuffer : null);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  const until = performance.now() + 25000;
  while (performance.now() < until && renderer.info.programs.some(p => !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)))
    await new Promise(r => setTimeout(r, 40));
  console.log("shaders", renderer.info.programs.length);
}
const MODEL = "a/office.a1fcde8134.glb";
const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const hash = new URLSearchParams(location.hash.slice(1));
let hq = !matchMedia("(pointer:coarse)").matches;

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance", logarithmicDepthBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.debug.checkShaderErrors = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.domElement.id = "view";
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xAFC8E6, 90, 240);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 420);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.03).texture;
THREE.RectAreaLightUniformsLib.init();

const hemi = new THREE.HemisphereLight(0xfff6ea, 0x5a5048, 0.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 0.8);
sun.position.set(14, 24, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, {left:-48, right:48, top:44, bottom:-44, near:1, far:120});
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.05;
scene.add(sun);
const warm = [], ceilingLights = [];
function spot(x, y, z, tx, ty, tz, power, angle, shadow) {
  const s = new THREE.SpotLight(0xffe4c2, power, 9, angle, 0.65, 1.2);
  s.position.set(x, y, z);
  s.target.position.set(tx, ty, tz);
  if (shadow) {
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.025;
  }
  scene.add(s, s.target);
  if (z < 0) ceilingLights.push([s, power]);
}
spot(0, 3.26, -3.9, 0, 0.4, -5.6, 0.6, 0.75, true);
spot(0.3, 3.26, -2.4, -1.5, 0.2, -3.3, 0.55, 0.8, true);
spot(-0.2, 3.26, -0.9, 1.2, 0.3, -1.6, 0.45, 0.8, true);
spot(-0.3, 3.26, -3.4, 1.9, 1.2, -3.6, 0.35, 0.75, false);
spot(0, 3.2, -5.2, 0, 2.3, -7, 0.3, 0.6, false);
spot(0, 3.4, 0.5, 0, 0.5, 0.9, 0.5, 1.0, false);
function rect(x, y, z, w, h, power, tx, ty, tz) {
  const r = new THREE.RectAreaLight(0xffd6a4, power, w, h);
  r.position.set(x, y, z);
  r.lookAt(tx, ty, tz);
  scene.add(r);
}
rect(-1.45, 1.7, -6.8, 0.06, 3.2, 3.5, -1.45, 1.7, 0);
rect(1.45, 1.7, -6.8, 0.06, 3.2, 3.5, 1.45, 1.7, 0);
rect(0, 3.28, -3.2, 2.4, 3.8, 0.6, 0, 0, -3.2);
ceilingLights.push([scene.children[scene.children.length - 1], 0.6]);
for (const x of [-10, -3.6, 3.6, 10]) {          // street lamps, lit at night
  const l = new THREE.PointLight(0xffc57a, 0, 11, 1.6);
  l.position.set(x, 4.2, 4.0);
  scene.add(l);
  warm.push(l);
}

// glTF is Y-up: signboard wall z = -7, door z = 0, street z > 0
const VIEWS = [
  {n:"প্রবেশদ্বার",   p:[-0.1,1.72,-0.3],  t:[0,1.45,-6.5]},
  {n:"সাইনবোর্ড",    p:[-0.45,1.65,-3.3], t:[0.05,1.75,-7]},
  {n:"সোফা ওয়াল",    p:[1.55,1.75,-4.85], t:[-1.6,1.1,-2.4]},
  {n:"টিভি ওয়াল",    p:[-1.45,1.8,-1.0],  t:[1.7,1.2,-4.5]},
  {n:"ডেস্ক থেকে",   p:[0.55,1.95,-6.55], t:[-0.15,1.3,-0.5]},
  {n:"দোকানের সামনে", p:[1.0,3.7,13.1],    t:[0,2.2,0]},
  {n:"পুরো রাস্তা",   orbit:true, street:true, p:[-31,23,23],  t:[3,0,15]},
  {n:"৩৬০° ভেতর",    orbit:true, p:[6.2,7.8,2.8],  t:[0,0.5,-3.5]},
  {n:"উপর থেকে",     orbit:true, p:[0,11.5,-3.49], t:[0,0,-3.5]},
];
const TOUR = [
  {p:[-33,16,13],     t:[0,1,1],        c:["আমাদের রাস্তা","দূর থেকেই চোখে পড়ে"]},
  {p:[-14,7,13.5],    t:[0,2.6,0],      c:["NOVARISE LOGISTICS","পাশে দোকান, সামনে পার্কিং আর ডেলিভারি ভ্যান"]},
  {p:[0.8,2.9,11.5],  t:[0,3.0,0],      c:["সামনের সাইনবোর্ড","নেভি ব্যাকগ্রাউন্ডে 3D লোগো"]},
  {p:[0.0,1.65,3.2],  t:[0,1.5,-2],     c:["পরিচ্ছন্ন কাচের ডিজাইন","একটি ফ্রস্টেড ব্যান্ড আর সরু সোনালি রেখা"]},
  {p:[0.0,1.65,0.3],  t:[0,1.5,-6],     c:["", ""]},
  {p:[-0.1,1.68,-2.2],t:[0,1.75,-7],    c:["সাইনবোর্ড ওয়াল","উঁচু প্যানেল, সোনালি রেখা আর পেছনে উষ্ণ আলো"]},
  {p:[0.5,1.65,-3.6], t:[-1.8,1.4,-3.3],c:["সোফা ওয়াল","ব্র্যান্ড ওয়ালপেপার, রুট ম্যাপ আর প্যানেল মোল্ডিং"]},
  {p:[-0.5,1.7,-3.5], t:[1.9,1.45,-3.9],c:["টিভি ওয়াল","উষ্ণ ওক স্ল্যাট আর লুকানো আলো"]},
  {p:[-0.5,1.95,-1.0],t:[0.2,1.3,-6],   c:["Moving with Purpose","Built on Trust"]},
  {p:[0.0,1.75,0.5],  t:[0,1.8,8],      c:["", ""], sky:2},
  {p:[-2.5,3.2,9.5],  t:[0,3.2,0],      c:["রাতের NOVARISE","জ্বলে ওঠা সাইনবোর্ড আর আলোকিত দোকান"], sky:2},
  {p:[-18,9,14],      t:[2,2,0],        c:["Novarise Logistics","Moving with Purpose. Built on Trust."], sky:2},
];
const SPOTS = [
  {at:[1.05,2.9,-6.84],  h:"সাইনবোর্ড ওয়াল", d:"আইভরি উঁচু প্যানেলে 3D লোগো ও ট্যাগলাইন, চারপাশে সোনালি রেখা আর নরম ব্যাকলাইট।"},
  {at:[0.6,0.8,-5.2],    h:"ম্যানেজার ডেস্ক", d:"নেভি সামনের অংশে লোগো, সাদা টপ ও সোনালি রেখা।"},
  {at:[-1.97,2.45,-4.1], h:"ব্র্যান্ড ওয়ালপেপার", d:"লোগোর তীর থেকে নেওয়া হালকা নকশা, তার উপর সোনালি ফ্রেমের রুট ম্যাপ।"},
  {at:[-1.98,1.9,-0.85], h:"প্যানেল মোল্ডিং", d:"লিনেন ওয়ালপেপারের উপর মোল্ডিং ও সরু সোনালি লাইন।"},
  {at:[1.95,2.65,-3.0],  h:"ওক স্ল্যাট ওয়াল", d:"টিভির পেছনে উষ্ণ কাঠের স্ল্যাট ও দুই পাশে আলো।"},
  {at:[-1.05,1.15,-0.03],h:"কাচের ডিজাইন", d:"১১০ | ১০০ | ১১০ সেমি ভাগে একটাই ফ্রস্টেড ব্যান্ড, দুই পাশে সরু সোনালি রেখা।"},
];

const orbit = new THREE.OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.48;
orbit.minDistance = 2.5;
orbit.autoRotateSpeed = 0.9;
orbit.enabled = false;

let mode = "walk", yaw = 0, pitch = 0, tourT = 0, info = true, current = 0, sky = 0, measuring = false, spinning = false, fly = null;
const keys = {}, groups = {}, mats = {}, movers = [], outdoor = new Map();
let door = null, doorAngle = 0;

function lookFrom(p, t) {
  camera.position.copy(p);
  const d = t.clone().sub(p).normalize();
  yaw = Math.atan2(-d.x, -d.z);
  pitch = Math.asin(d.y);
}
function hint(html) {
  const h = $("hint");
  h.innerHTML = html;
  h.style.opacity = 1;
  clearTimeout(h.t);
  h.t = setTimeout(() => h.style.opacity = 0, 7000);
}
const mark = i => [...$("nav").children].forEach((b, j) => b.classList.toggle("on", i === j));
function go(i, smooth) {
  stopTour();
  stopStory(true);
  setSpecial(null);
  current = i;
  finishBuild();
  const v = VIEWS[i], from = camera.position.clone();
  const fromT = V(0, 0, -3).applyQuaternion(camera.quaternion).add(from);
  mark(i);
  mode = v.orbit ? "orbit" : "walk";
  orbit.enabled = false;
  orbit.maxDistance = v.street ? 110 : 20;
  // glide between nearby views; jump when a wall would be in the way
  const sameSide = !v.orbit && (from.z < 0) === (v.p[2] < 0);
  fly = smooth && sameSide ? {t:0, p0:from, t0:fromT, p1:V(...v.p), t1:V(...v.t)} : null;
  if (v.orbit) {
    camera.position.set(...v.p);
    orbit.target.set(...v.t);
    orbit.enabled = true;
    orbit.update();
    hint("টেনে ঘোরাও<br>চাকা বা দুই আঙুলে জুম");
  } else {
    if (!fly) lookFrom(V(...v.p), V(...v.t));
    hint("টেনে চারদিকে তাকাও<br>W A S D বা তীর চিহ্নে হাঁটো<br>E / Q: উপরে / নিচে");
  }
  $("pad").style.display = mode === "walk" ? "grid" : "none";
}
VIEWS.forEach((v, i) => {
  const b = document.createElement("button");
  b.textContent = v.n;
  b.onclick = () => { setSpin(false); go(i, true); };
  $("nav").appendChild(b);
});

const pathP = new THREE.CatmullRomCurve3(TOUR.map(k => V(...k.p)), false, "centripetal");
const pathT = new THREE.CatmullRomCurve3(TOUR.map(k => V(...k.t)), false, "centripetal");
const SEG = 4.4;
let skyBefore = 0;
function startTour() {
  closePanels();
  closeLap();
  stopStory(true);
  setSpecial(null);
  setSpin(false);
  fly = null;
  mode = "tour";
  orbit.enabled = false;
  tourT = 0;
  finishBuild();
  skyBefore = sky;
  document.body.classList.add("tour");
  $("tourBtn").textContent = "■ থামাও";
}
function stopTour() {
  if (mode !== "tour") return;
  mode = "walk";
  setSky(skyBefore);
  document.body.classList.remove("tour");
  $("caption").classList.remove("show");
  $("tourBtn").textContent = "▶ ট্যুর";
}
function tourFrame(t) {
  const n = TOUR.length - 1;
  const u = clamp(t / SEG, 0, n);
  const i = Math.floor(u), f = u - i;
  const e = clamp((i + f - 0.11 * Math.sin(2 * Math.PI * f)) / n, 0, 1);   // slow down at each key view
  lookFrom(pathP.getPoint(e), pathT.getPoint(e));
  const want = TOUR[Math.min(n, Math.round(u))].sky ?? skyBefore;
  if (want !== sky) setSky(want);
  const key = TOUR[Math.min(n, Math.round(u))], cap = $("caption");
  const show = key.c[0] && Math.abs(u - Math.round(u)) < 0.4;
  if (show) { cap.querySelector("b").textContent = key.c[0]; cap.querySelector("i").textContent = key.c[1]; }
  cap.classList.toggle("show", !!show);
  return u >= n;
}
$("tourBtn").onclick = () => mode === "tour" ? go(current) : startTour();

// ---- day / evening / night
const SKIES = [
  {label:"☀ দিন",    bg:0xAFC8E6, sun:0xfff0d8, si:0.85, hemi:0.34, exp:0.84, lamp:0,   glow:0.35, env:1},
  {label:"🌇 বিকাল", bg:0xE9A878, sun:0xffa35c, si:0.7,  hemi:0.22, exp:0.82, lamp:0.5, glow:1.0,  env:0.6},
  {label:"☾ রাত",    bg:0x111B38, sun:0x7e97d8, si:0.14, hemi:0.12, exp:0.86, lamp:1.1, glow:1.8,  env:0.18},
];
scene.background = new THREE.Color(SKIES[0].bg).convertSRGBToLinear();
const now = {...SKIES[0], night:0, bgc:scene.background.clone(), sunc:new THREE.Color(SKIES[0].sun)};
function setSky(i) {
  sky = i;
  document.querySelectorAll("[data-sky]").forEach(b => b.classList.toggle("on", +b.dataset.sky === i));
}
function skyFrame(k) {                       // glide toward the chosen time of day
  const s = SKIES[sky], mix = (a, b) => a + (b - a) * k;
  for (const p of ["si", "hemi", "exp", "lamp", "glow", "env"]) now[p] = mix(now[p], s[p]);
  now.night = mix(now.night, [0, 0.4, 1][sky]);
  now.bgc.lerp(new THREE.Color(s.bg).convertSRGBToLinear(), k);
  now.sunc.lerp(new THREE.Color(s.sun), k);
  scene.background.copy(now.bgc);
  scene.fog.color.copy(now.bgc);
  sun.color.copy(now.sunc);
  sun.intensity = now.si;
  hemi.intensity = now.hemi;
  renderer.toneMappingExposure = now.exp;
  warm.forEach(l => l.intensity = now.lamp);
  signLight.intensity = now.night * 0.9;
  for (const [m, v] of outdoor) m.envMapIntensity = v * now.env;
  for (const n in mats) if (/Window warm|Shop sign|^Downlight|Lamp/.test(n)) mats[n].emissiveIntensity = /Shop sign/.test(n) ? now.glow * 0.4 : now.glow;
  stars.material.opacity = Math.max(0, now.night - 0.5) * 2;
  signHalo.material.opacity = now.night * 0.55;
  beams.forEach(b => b.opacity = now.night * 0.75);
}
document.querySelectorAll("[data-sky]").forEach(b => b.onclick = () => {
  setSky(+b.dataset.sky);
  if (sky === 2) hint(camera.position.z < 0 ? "রাত হয়েছে। বাইরের আলো দেখতে নিচে “দোকানের সামনে” চাপো" : "রাতের ভিউ ☾");
});


// ---- soft sprites drawn on canvases
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return new THREE.CanvasTexture(c);
}
const radial = rgb => canvasTex(128, 128, g => {
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, "rgba(" + rgb + ",1)"); r.addColorStop(1, "rgba(" + rgb + ",0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const glowMat = (tex, opacity) => new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, opacity, fog:false});
function flat(w, d, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  return m;
}
const signLight = new THREE.PointLight(0xffe0b0, 0, 8, 1.5);
signLight.position.set(0, 4.4, 1.6);
scene.add(signLight);
const signHalo = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.2), glowMat(radial("255,196,110"), 0));
signHalo.position.set(0, 4.42, 0.14);
scene.add(signHalo);
const starPts = [];
for (let i = 0; i < 700; i++) {
  const a = i * 2.39996, h = 0.12 + 0.88 * ((i * 0.7548777) % 1), r = Math.sqrt(1 - h * h);
  starPts.push(V(Math.cos(a) * r * 230, h * 230, Math.sin(a) * r * 230));
}
const stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(starPts),
  new THREE.PointsMaterial({color:0xffffff, size:1.6, sizeAttenuation:false, transparent:true, opacity:0, fog:false}));
scene.add(stars);

// ---- moving traffic
const traffic = new THREE.Group(), cars = [], beams = [];
scene.add(traffic);
let driving = true, driveT = 0;
function buildTraffic() {
  const template = (list, cx) => {
    const g = new THREE.Group();
    for (const o of list || []) {
      o.removeFromParent();
      o.position.x -= cx; o.position.z -= 8;
      o.castShadow = false;
      g.add(o);
    }
    return g;
  };
  const sedan = template(groups.Mover, -3), van = template(groups.VanMover, 3);
  window.templates = [sedan, van];
  delete groups.Mover; delete groups.VanMover;
  const shade = radial("0,0,0");
  const beam = canvasTex(256, 128, g => {
    const r = g.createRadialGradient(10, 64, 6, 40, 64, 210);
    r.addColorStop(0, "rgba(255,238,200,.95)"); r.addColorStop(1, "rgba(255,238,200,0)");
    g.fillStyle = r;
    g.beginPath(); g.moveTo(0, 44); g.lineTo(256, 2); g.lineTo(256, 126); g.lineTo(0, 84); g.fill();
  });
  const LANE = [{z:8.0, dir:1, speed:6.5}, {z:11.4, dir:1, speed:8.2}, {z:15.9, dir:-1, speed:7.0}, {z:19.4, dir:-1, speed:5.2}];
  [[0, sedan, 24, null], [0, sedan, 74, "#8E2A2A"], [0, van, 120, null],
   [1, van, 0, null], [1, sedan, 40, "#17191D"], [1, sedan, 95, "#2F7D57"],
   [2, sedan, 8, "#A9AEB5"], [2, sedan, 55, "#1F3B73"], [2, sedan, 101, null],
   [3, sedan, 30, "#C98F1E"], [3, van, 80, null], [3, sedan, 125, "#6B2F36"]].forEach(([ln, tpl, offset, paint]) => {
    const car = tpl.clone(true), rig = new THREE.Group(), isVan = tpl === van;
    if (paint) car.traverse(o => { if (o.isMesh && o.material.name === "Car white") { o.material = o.material.clone(); o.material.color.set(paint).convertSRGBToLinear(); } });
    const sh = flat(isVan ? 6.2 : 5.6, 2.9, new THREE.MeshBasicMaterial({map:shade, transparent:true, depthWrite:false, opacity:0.55}));
    sh.position.y = -0.105;
    const bm = glowMat(beam, 0);
    beams.push(bm);
    const light = flat(6.5, 3.2, bm);
    light.position.set((isVan ? 2.4 : 2.2) + 3.2, -0.09, 0);
    rig.add(car, sh, light);
    rig.rotation.y = LANE[ln].dir > 0 ? 0 : Math.PI;
    rig.position.z = LANE[ln].z;
    traffic.add(rig);
    cars.push({rig, ...LANE[ln], offset});
  });
}
function driveFrame(dt) {
  if (driving) driveT += dt;
  const clear = !story ? 0 : story.id ? STORIES[story.id].clear : story.t < 14 ? 9 : 0;
  for (const c of cars) c.rig.visible = c.z >= clear && (showPeople || !c.rider);
  for (const c of cars) c.rig.position.x = c.dir * (((c.offset + driveT * c.speed) % 150) - 75);
}
$("carBtn").onclick = e => { driving = !driving; e.currentTarget.classList.toggle("on", driving); };

// ---- presentation playing on the TV
const tvCanvas = document.createElement("canvas");
tvCanvas.width = 768; tvCanvas.height = 440;
const tg = tvCanvas.getContext("2d");
const tvTex = new THREE.CanvasTexture(tvCanvas);
tvTex.encoding = THREE.sRGBEncoding;
const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.17, 0.67), new THREE.MeshBasicMaterial({map:tvTex, toneMapped:false}));
tv.position.set(1.945, 1.90, -3.6);
tv.rotation.y = -Math.PI / 2;
const logoImg = new Image();
{
  const svg = document.querySelector("header svg").cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  svg.setAttribute("width", 640); svg.setAttribute("height", Math.round(640 * h / w));
  logoImg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.outerHTML);
}
const CITY = [[90,300],[230,190],[330,290],[470,160],[570,260],[690,170]];
function tvFrame(t) {
  if (tvFeed) { tg.globalAlpha = 1; tg.drawImage(dashCanvas, 0, 0, 768, 440); tvTex.needsUpdate = true; return; }
  const scene3 = Math.floor(t / 5) % 3, f = (t % 5) / 5, a = Math.min(1, f * 5, (1 - f) * 5);
  const bg = tg.createLinearGradient(0, 0, 768, 440);
  bg.addColorStop(0, "#1D2D5A"); bg.addColorStop(1, "#0C1430");
  tg.globalAlpha = 1; tg.fillStyle = bg; tg.fillRect(0, 0, 768, 440);
  tg.textAlign = "center"; tg.globalAlpha = a;
  if (scene3 === 0 && logoImg.complete) {
    const k = 0.9 + f * 0.08, w = 640 * k, h = logoImg.height * k;
    tg.drawImage(logoImg, 384 - w / 2, 205 - h / 2, w, h);
    tg.fillStyle = "#D39A2A"; tg.fillRect(384 - 200 * Math.min(1, f * 2), 340, 400 * Math.min(1, f * 2), 4);
  } else if (scene3 === 1) {
    tg.strokeStyle = "#D39A2A"; tg.lineWidth = 4;
    const reach = f * 1.25 * (CITY.length - 1);
    for (let i = 0; i < CITY.length - 1 && i < reach; i++) {
      const [x0, y0] = CITY[i], [x1, y1] = CITY[i + 1], k = Math.min(1, reach - i);
      const at = s => [x0 + (x1 - x0) * s, y0 + (y1 - y0) * s - Math.sin(Math.PI * s) * 70];
      tg.beginPath();
      for (let s = 0; s <= k + 1e-3; s += 0.04) tg.lineTo(...at(s));
      tg.stroke();
      if (k < 1) { tg.fillStyle = "#fff"; tg.beginPath(); tg.arc(...at(k), 9, 0, 7); tg.fill(); }
    }
    for (const [x, y] of CITY) { tg.fillStyle = "#FFE2A6"; tg.beginPath(); tg.arc(x, y, 7, 0, 7); tg.fill(); }
    tg.fillStyle = "#F8F7F3"; tg.font = "600 40px Poppins,sans-serif"; tg.fillText("PEOPLE  •  GOODS", 384, 370); tg.fillText("OPPORTUNITIES", 384, 416);
  } else {
    tg.fillStyle = "#F8F7F3"; tg.font = "600 52px Poppins,sans-serif"; tg.fillText("Moving with Purpose.", 384, 195 - (1 - a) * 20);
    tg.fillStyle = "#D39A2A"; tg.fillText("Built on Trust.", 384, 275 + (1 - a) * 20);
  }
  tvTex.needsUpdate = true;
}

// ---- the office assembling itself
let build = null;
const ORDER = {Floor:0, WallBack:0.9, WallAC:1.5, WallTV:1.9, Front:2.4, Door:2.6, Furniture:3.0, Lights:3};
function startBuild() {
  go(7);
  setSpin(true);
  const items = [];
  for (const g in groups) {
    if (/Exterior|Street|Ceiling/.test(g)) continue;
    groups[g].forEach((m, i) => {
      m.userData.y0 ??= m.position.y;
      m.userData.waiting = true;
      items.push({m, at:(ORDER[g] ?? 3) + i * (g === "Furniture" ? 0.22 : 0.06)});
    });
  }
  items.push({m:tv, at:6.5, tv:true});
  tv.userData = {y0:tv.position.y, waiting:true};
  build = {t:0, items};
}
function buildFrame(dt) {
  if (!build) return;
  build.t += dt;
  let busy = false;
  for (const {m, at} of build.items) {
    const k = clamp((build.t - at) / 0.9, 0, 1);
    m.userData.waiting = k <= 0;
    const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);    // drop with a small bounce
    m.position.y = m.userData.y0 + (1 - e) * 3.5;
    if (k < 1) busy = true;
  }
  renderer.shadowMap.needsUpdate = true;
  if (!busy) finishBuild();
}
function finishBuild() {
  if (!build) return;
  for (const {m} of build.items) { m.userData.waiting = false; m.position.y = m.userData.y0; }
  build = null;
  renderer.shadowMap.needsUpdate = true;
}
$("buildBtn").onclick = () => { stopTour(); startBuild(); hint("অফিস সেজে উঠছে ✨"); };


// ---- night dressing: lamp beams, light pools, moon, neon, roof line, fireworks
const nightFx = [];                    // [material, opacity at full night]
function lit(mesh, strength) {
  nightFx.push([mesh.material, strength]);
  mesh.material.opacity = 0;
  nightGroup.add(mesh);
  return mesh;
}
const nightGroup = new THREE.Group();
scene.add(nightGroup);
const fade = canvasTex(4, 128, g => {
  const r = g.createLinearGradient(0, 0, 0, 128);
  r.addColorStop(0, "rgba(255,206,140,1)"); r.addColorStop(1, "rgba(255,206,140,0)");
  g.fillStyle = r; g.fillRect(0, 0, 4, 128);
});
const pool = radial("255,194,120"), moonTex = radial("225,236,255");
for (const x of [-17, -10, -3.6, 3.6, 10, 17]) {
  const m = glowMat(fade, 0);
  m.side = THREE.DoubleSide;
  const cone = lit(new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.5, 28, 1, true), m), 0.2);
  cone.position.set(x, 2.18, 4.0);
  lit(flat(5.5, 5.5, glowMat(pool, 0)), 0.55).position.set(x, -0.108, 4.0);
}
for (const x of [-14.8, -10, -5.25, 0, 5.25, 10, 14.8])
  lit(flat(x ? 4.6 : 5.2, 2.8, glowMat(pool, 0)), x ? 0.42 : 0.6).position.set(x, 0.012, 1.2);
for (const x of [-20, -13.5, -7.2, 7.2, 13.5, 20])
  lit(flat(2.4, 2.4, glowMat(radial("150,255,170"), 0)), 0.4).position.set(x, 0.2, 2.75);
const moon = lit(new THREE.Mesh(new THREE.PlaneGeometry(16, 16), glowMat(moonTex, 0)), 0.9);
moon.position.set(48, 46, -95);
moon.lookAt(0, 2, 15);
const disc = lit(new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), new THREE.MeshBasicMaterial({color:0xf4f7ff, transparent:true, fog:false})), 1);
disc.position.set(47.9, 45.9, -94.7);
disc.lookAt(0, 2, 15);
const roofLine = lit(new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.045, 0.03), new THREE.MeshBasicMaterial({color:0xffc258, transparent:true, toneMapped:false})), 1);
roofLine.position.set(0, 6.69, 0.2);
const beamsUp = new THREE.Group();
scene.add(beamsUp);
for (const x of [-2.4, 2.4]) {
  const pivot = new THREE.Group(), m = glowMat(fade, 0.12);
  m.side = THREE.DoubleSide;
  const c = new THREE.Mesh(new THREE.ConeGeometry(2.4, 22, 28, 1, true), m);
  c.rotation.x = Math.PI;
  c.position.y = 11;
  pivot.add(c);
  pivot.position.set(x, 6.8, -1);
  beamsUp.add(pivot);
}
beamsUp.visible = false;
const sparkTex = radial("255,255,255"), bursts = [];
let party = 0, nextBurst = 0;
function burst() {
  const n = 170, pos = new Float32Array(n * 3), vel = [];
  const o = V((Math.random() - 0.5) * 18, 10 + Math.random() * 5, -2 - Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const v = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(2.6 + Math.random() * 2.4);
    vel.push(v);
    o.toArray(pos, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const colour = [0xffc24a, 0x6fb7ff, 0xff6f61, 0x8dffb0, 0xffffff][Math.floor(Math.random() * 5)];
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({color:colour, size:0.42, map:sparkTex, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, fog:false}));
  pts.frustumCulled = false;
  scene.add(pts);
  bursts.push({pts, vel, age:0});
}
function nightFrame(dt, t) {
  const k = now.night * now.night;
  nightGroup.visible = k > 0.01 && !(mode === "orbit" && !VIEWS[current].street);
  for (const [m, v] of nightFx) m.opacity = k * v;
  party = Math.max(0, party - dt);
  beamsUp.visible = party > 0;
  beamsUp.children.forEach((p, i) => p.rotation.z = Math.sin(t * 0.9 + i * 2.4) * 0.55);
  if (party > 0 && (nextBurst -= dt) <= 0) { nextBurst = 0.45; burst(); }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i], a = b.pts.geometry.attributes.position;
    b.age += dt;
    b.vel.forEach((v, j) => {
      v.y -= 2.2 * dt;
      v.multiplyScalar(1 - 0.9 * dt);
      a.setXYZ(j, a.getX(j) + v.x * dt, a.getY(j) + v.y * dt, a.getZ(j) + v.z * dt);
    });
    a.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.age / 2.2);
    if (b.age > 2.2) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
  // lit shopfronts, glowing sign letters, indoor lights
  for (const n in mats) if (/Shop glass/.test(n)) mats[n].emissiveIntensity = k * 0.5;
  for (const [m, v] of signGlow) m.emissiveIntensity = k * v;
  const on = lampsOn ? 1 : 0.2;
  lampLevel += (on - lampLevel) * Math.min(1, dt * 3);
  for (const [l, v] of ceilingLights) l.intensity = v * lampLevel;
  const dim = 0.4 + 0.6 * lampLevel;
  hemi.intensity = now.hemi * (camera.position.z < 0 ? dim : 1);
  renderer.toneMappingExposure = now.exp * (camera.position.z < 0 ? 0.85 + 0.15 * lampLevel : 1);
  for (const [m, v] of indoorEnv) m.envMapIntensity = v * dim;
  for (const n in mats) if (/Halo/.test(n)) mats[n].emissiveIntensity = 0.4 + (1 - lampLevel) * 0.8;
  for (const n in mats) if (/LED/.test(n)) mats[n].emissiveIntensity = ledBase[n] * (1 + 0.5 * k + (1 - lampLevel) * 0.6);
}
const signGlow = [], indoorEnv = new Map(), ledBase = {};
let lampsOn = true, lampLevel = 1;
function prepareNight() {
  for (const n in mats) {
    if (/Shop glass/.test(n)) mats[n].emissive.set(0xffa94d).convertSRGBToLinear();
    if (/LED/.test(n)) ledBase[n] = mats[n].emissiveIntensity;
  }
  const clones = new Map();
  for (const o of groups.Exterior || []) {           // our outdoor logo and gold trims light up
    const n = o.material.name;
    if (/car|road|shop/i.test(n) || !/white|gold/i.test(n)) continue;
    if (!clones.has(o.material)) {
      const c = o.material.clone();
      c.emissive.copy(c.color);
      c.emissiveIntensity = 0;
      clones.set(o.material, c);
      signGlow.push([c, /gold/i.test(n) ? 0.9 : 0.75]);
    }
    o.material = clones.get(o.material);
  }
  for (const g in groups) if (!/Exterior|Street|Mover/.test(g))
    groups[g].forEach(o => { if (!/gold/i.test(o.material.name)) indoorEnv.set(o.material, o.material.envMapIntensity); });
}
$("lampBtn").onclick = e => {
  lampsOn = !lampsOn;
  e.currentTarget.classList.toggle("on", lampsOn);
  hint(lampsOn ? "সব লাইট জ্বলছে" : "শুধু মুড লাইট (LED)");
};
$("partyBtn").onclick = () => {
  stopTour();
  setSky(2);
  go(5);
  pitch += 0.17;
  party = 14;
  hint("🎆 Grand Opening!");
};

// ---- measurements
const lineMat = new THREE.LineBasicMaterial({color:0xFFB020, depthTest:false, transparent:true});
const dims = new THREE.Group();
dims.visible = false;
dims.renderOrder = 10;
scene.add(dims);
const tags = [];
function dim(a, b, label, tick) {
  const A = V(...a), B = V(...b), k = V(...tick);
  const pts = [A, B, A.clone().sub(k), A.clone().add(k), B.clone().sub(k), B.clone().add(k)];
  const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
  l.renderOrder = 10;
  dims.add(l);
  const e = document.createElement("div");
  e.className = "tag";
  e.textContent = label;
  document.body.appendChild(e);
  tags.push({e, v:A.clone().add(B).multiplyScalar(0.5)});
}
dim([-2.02,0.05,-1.7], [2.02,0.05,-1.7], "প্রস্থ ৪.০৫ মি.", [0,0,0.12]);
dim([-1.2,0.05,0], [-1.2,0.05,-7], "দৈর্ঘ্য ৭.০০ মি.", [0.12,0,0]);
dim([1.9,0,-6.8], [1.9,3.45,-6.8], "উচ্চতা ৩.৪৫ মি.", [0.1,0,0]);
dim([-1.6,2.55,0], [-0.5,2.55,0], "কাচ ১১০ সেমি", [0,0.07,0]);
dim([-0.5,2.55,0], [0.5,2.55,0], "দরজা ১০০ সেমি", [0,0.07,0]);
dim([0.5,2.55,0], [1.6,2.55,0], "কাচ ১১০ সেমি", [0,0.07,0]);
$("measureBtn").onclick = e => { measuring = !measuring; dims.visible = measuring; e.currentTarget.classList.toggle("on", measuring); };

// ---- auto rotate, screenshot, fullscreen, panels
function setSpin(on) {
  spinning = on;
  orbit.autoRotate = on;
  $("spinBtn").classList.toggle("on", on);
}
$("spinBtn").onclick = () => {
  if (!spinning && mode !== "orbit") go(current >= 5 && current < 7 ? 6 : 7);
  setSpin(!spinning);
};
let wantShot = false;
$("shotBtn").onclick = () => wantShot = true;
$("fullBtn").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
function closePanels() { $("card").style.display = $("colors").style.display = $("more").style.display = $("stories").style.display = "none"; $("colorBtn").classList.remove("on"); $("moreBtn").classList.remove("on"); }
$("moreBtn").onclick = () => { const open = $("more").style.display !== "block"; closePanels(); if (open) { $("more").style.display = "block"; $("moreBtn").classList.add("on"); } };
document.querySelectorAll(".panel .close").forEach(b => b.onclick = closePanels);
$("colorBtn").addEventListener("click", () => document.querySelectorAll("[data-thumb]").forEach(b => { b.style.backgroundImage = thumb(b.dataset.thumb); delete b.dataset.thumb; }));
$("colorBtn").onclick = () => {
  const open = $("colors").style.display !== "block";
  closePanels();
  if (!open) return;
  $("colors").style.display = "block";
  $("colorBtn").classList.add("on");
};
$("infoBtn").onclick = e => { info = !info; e.currentTarget.classList.toggle("on", info); if (!info) closePanels(); };

const dots = SPOTS.map(s => {
  const b = document.createElement("button");
  b.className = "spot";
  b.title = s.h;
  b.onclick = () => {
    closePanels();
    $("card").querySelector("h3").textContent = s.h;
    $("card").querySelector("div").textContent = s.d;
    $("card").style.display = "block";
  };
  document.body.appendChild(b);
  return {b, v:V(...s.at)};
});
function screenXY(v) {
  const p = v.clone().project(camera);
  return {ok:p.z < 1 && Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.86, x:(p.x + 1) / 2 * innerWidth, y:(1 - p.y) / 2 * innerHeight};
}
function place(e, s, show) {
  e.style.display = show ? "block" : "none";
  if (show) { e.style.left = s.x + "px"; e.style.top = s.y + "px"; }
}
function overlays() {
  const inside = camera.position.z < 0 && mode === "walk";
  for (const {b, v} of dots) { const s = screenXY(v); place(b, s, info && inside && !measuring && s.ok && camera.position.distanceTo(v) < 5.5); }
  for (const t of tags) { const s = screenXY(t.v); place(t.e, s, measuring && mode !== "tour" && s.ok && (camera.position.z < 0 || mode === "orbit")); }
}

// ---- mini map (top = signboard wall)
const mc = $("map").getContext("2d");
const MX = x => 104 + x * 44, MY = z => 322 + z * 42;
const ROOMS = [["সাইনবোর্ড",0,-6.55],["সোফা",-1.35,-3.3],["টিভি",1.45,-3.6],["দরজা",0,-0.35]];
const PLAN = [[-0.75,0.75,-5.95,-5.2],[-1.95,-1.2,-4.4,-2.2],[0.9,1.5,-2.4,-1.0],[1.6,2.0,-5.9,-4.7],[1.55,2.0,-4.25,-2.75]];
function drawMap() {
  mc.clearRect(0, 0, 208, 360);
  mc.strokeStyle = "#D39A2A"; mc.lineWidth = 3;
  mc.strokeRect(MX(-2.025), MY(-7), 4.05 * 44, 7 * 42);
  mc.fillStyle = "#ffffff30";
  for (const [x0,x1,z0,z1] of PLAN)
    mc.fillRect(MX(x0), MY(z0), (x1 - x0) * 44, (z1 - z0) * 42);
  mc.fillStyle = "#F8F7F3"; mc.font = "17px 'Nirmala UI',sans-serif"; mc.textAlign = "center";
  for (const [n,x,z] of ROOMS) mc.fillText(n, MX(x), MY(z));
  const x = clamp(MX(camera.position.x), 10, 198), y = clamp(MY(camera.position.z), 10, 350);
  const d = V(0, 0, -1).applyQuaternion(camera.quaternion), a = Math.atan2(d.z, d.x);
  mc.fillStyle = "#D39A2A55";
  mc.beginPath(); mc.moveTo(x, y); mc.arc(x, y, 38, a - 0.55, a + 0.55); mc.fill();
  mc.fillStyle = "#FFB020";
  mc.beginPath(); mc.arc(x, y, 8, 0, 7); mc.fill();
}
$("map").onclick = e => {
  const r = e.target.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width * 208 - 104) / 44, z = ((e.clientY - r.top) / r.height * 360 - 322) / 42;
  if (mode !== "walk") go(0);
  fly = null;
  camera.position.set(clamp(x, -1.8, 1.8), 1.65, clamp(z, -6.7, 0.8));
  mark(-1);
};

function move(dx, dz) {
  const p = camera.position;
  let x = p.x + dx, z = p.z + dz;
  if ((z < 0) !== (p.z < 0) && Math.abs(x) > 0.42) z = p.z;       // only through the door
  if (z < 0) { x = clamp(x, -1.85, 1.85); z = Math.max(z, -6.75); }
  else { x = clamp(x, -70, 70); z = Math.min(z, 56); }
  p.x = x; p.z = z;
}
const step = (f, r) => move(-Math.sin(yaw) * f + Math.cos(yaw) * r, -Math.cos(yaw) * f - Math.sin(yaw) * r);
const code = e => ({KeyW:"w",ArrowUp:"w",KeyS:"s",ArrowDown:"s",KeyA:"a",ArrowLeft:"a",KeyD:"d",ArrowRight:"d",KeyE:"e",KeyQ:"q"})[e.code];
addEventListener("keydown", e => {
  if (e.code === "Escape") { stopTour(); stopStory(); setSpecial(null); closePanels(); closeLap(); document.body.classList.remove("clean"); }
  if (e.code === "KeyH") document.body.classList.toggle("clean");
  const k = code(e);
  if (k) { stopTour(); if (story) stopStory(); fly = null; keys[k] = true; e.preventDefault(); }
});
addEventListener("keyup", e => { const k = code(e); if (k) keys[k] = false; });
addEventListener("blur", () => Object.keys(keys).forEach(k => keys[k] = false));
document.querySelectorAll("#pad button").forEach(b => {
  const k = b.dataset.k;
  b.onpointerdown = e => { fly = null; keys[k] = true; b.setPointerCapture(e.pointerId); };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => keys[k] = false;
});
let drag = null;
const el = renderer.domElement;
el.addEventListener("pointerdown", e => {
  stopTour();
  closePanels();
  fly = null;
  if (mode === "walk") { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); }
});
el.addEventListener("pointermove", e => {
  if (!drag || mode !== "walk") return;
  yaw += (e.clientX - drag[0]) * 0.004;
  pitch = clamp(pitch + (e.clientY - drag[1]) * 0.0034, -1.2, 1.2);
  drag = [e.clientX, e.clientY];
});
el.addEventListener("pointerup", () => drag = null);
el.addEventListener("pointercancel", () => drag = null);
el.addEventListener("wheel", e => { if (mode === "walk") { fly = null; step(-Math.sign(e.deltaY) * 0.3, 0); } }, {passive:true});

const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, {samples:4, type:THREE.HalfFloatType});
const composer = new THREE.EffectComposer(renderer, target);
composer.addPass(new THREE.RenderPass(scene, camera));
composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.5, 0.96));
composer.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 84 : 60;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);

function cutaway() {
  const p = camera.position, o = mode === "orbit" && !VIEWS[current].street;
  traffic.visible = signHalo.visible = !o;
  tv.visible = !tv.userData.waiting && !tv.userData.off && !(o && p.x > 2.1);
  const hidden = {Ceiling:o, Exterior:o, Street:o, Front:o && p.z > 0.2, Door:o && p.z > 0.2,
                  WallTV:o && p.x > 2.1, WallAC:o && p.x < -2.1, WallBack:o && p.z < -7.1};
  for (const g in groups) groups[g].forEach(m => m.visible = !hidden[g] && !m.userData.waiting && !m.userData.off);
}

const clock = new THREE.Clock();
let clockT = 0, droning = false;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  clockT += dt;
  if (droning) {
    const a = Math.sin(clockT * 0.16 - 1.0);
    lookFrom(V(24 * a, 8.5 + 3 * Math.abs(a), 13 + 1.5 * (1 - Math.abs(a))), V(0, 2.2, 0));
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  } else if (mode === "tour") {
    tourT += dt;
    if (tourFrame(tourT)) { stopTour(); setSky(2); mode = "walk"; current = 5; mark(-1); }
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  } else if (mode === "walk") {
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 1.3);
      const k = fly.t * fly.t * (3 - 2 * fly.t);
      lookFrom(fly.p0.clone().lerp(fly.p1, k), fly.t0.clone().lerp(fly.t1, k));
      if (fly.t === 1) fly = null;
    }
    const s = (camera.position.z > 0 ? 4 : 1.9) * dt;
    step(((keys.w ? 1 : 0) - (keys.s ? 1 : 0)) * s, ((keys.d ? 1 : 0) - (keys.a ? 1 : 0)) * s);
    camera.position.y = clamp(camera.position.y + ((keys.e ? 1 : 0) - (keys.q ? 1 : 0)) * s, 0.5, camera.position.z < 0 ? 3.1 : 18);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
  } else if (mode === "orbit") orbit.update();
  if (door) {
    const near = story ? peopleNear() : mode !== "orbit" && Math.hypot(camera.position.x, camera.position.z) < 2.8;
    doorAngle += ((near ? 1.45 : 0) - doorAngle) * Math.min(1, dt * 2.6);
    door.rotation.y = doorAngle;
  }
  driveFrame(dt);
  skyFrame(Math.min(1, dt * 1.6));
  buildFrame(dt);
  tvFrame(clockT + 2);
  nightFrame(dt, clockT);
  extraFrame(dt, clockT);
  cutaway();
  overlays();
  if (hq) composer.render(); else renderer.render(scene, camera);
  drawMap();
  if (wantShot) {
    wantShot = false;
    const a = document.createElement("a");
    a.download = "Novarise_view_" + Date.now() + ".png";
    a.href = renderer.domElement.toDataURL("image/png");
    a.click();
    hint("ছবি Downloads ফোল্ডারে সেভ হয়েছে");
  }
}
// the plain renderer applies gamma itself; the HD composer does it in its last pass
const syncEncoding = () => renderer.outputEncoding = hq ? THREE.LinearEncoding : THREE.sRGBEncoding;
$("hqBtn").onclick = e => {
  hq = !hq;
  e.currentTarget.classList.toggle("on", hq);
  syncEncoding();
  scene.traverse(o => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
};


// =====================================================================================
//  Vector wallpapers: one description -> 3D texture, thumbnail, SVG, PDF and JPG
// =====================================================================================
const TILE = 512, TILE_IN = 0.9 / 0.0254;          // one repeat covers 0.9 m of wall
const KAPPA = 0.5523;

function pen() {
  const list = [];
  const add = (d, f, s, w) => list.push({d, f:f || null, s:s || null, w:w || 0});
  const P = {
    list,
    rect: (x, y, w, h, f) => add([["M",x,y],["L",x+w,y],["L",x+w,y+h],["L",x,y+h],["Z"]], f),
    poly: (pts, f, s, w, open) => add([["M",...pts[0]], ...pts.slice(1).map(p => ["L",...p]), ...(open ? [] : [["Z"]])], f, s, w),
    line: (pts, s, w) => P.poly(pts, null, s, w, true),
    oval: (cx, cy, rx, ry, f, s, w, rot) => {
      const c = Math.cos(rot || 0), n = Math.sin(rot || 0);
      const T = (x, y) => [cx + x * c - y * n, cy + x * n + y * c];
      const kx = rx * KAPPA, ky = ry * KAPPA;
      add([["M",...T(rx,0)], ["C",...T(rx,ky),...T(kx,ry),...T(0,ry)], ["C",...T(-kx,ry),...T(-rx,ky),...T(-rx,0)],
           ["C",...T(-rx,-ky),...T(-kx,-ry),...T(0,-ry)], ["C",...T(kx,-ry),...T(rx,-ky),...T(rx,0)], ["Z"]], f, s, w);
    },
    circle: (cx, cy, r, f, s, w) => P.oval(cx, cy, r, r, f, s, w),
    arc: (cx, cy, r, a0, a1, s, w) => {
      const pts = [];
      for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      P.line(pts, s, w);
    },
  };
  return P;
}
const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const grain = (P, rnd, n, colour, size) => { for (let i = 0; i < n; i++) P.rect(rnd() * 512, rnd() * 512, size, size, colour); };

// key : [name, background, drawing]
const PAPERS = {
  linen:  ["লিনেন (ডিফল্ট)", "#DED7CA", (P, r) => { for (let i = 0; i < 90; i++) P.rect(r() * 512, 0, 1.2, 512, i % 2 ? "#D2CABB" : "#E6E0D4"); for (let i = 0; i < 70; i++) P.rect(0, r() * 512, 512, 1, i % 2 ? "#D6CEC0" : "#E4DED2"); }],
  white:  ["সাদা", "#EFECE5", (P, r) => grain(P, r, 420, "#E3DFD6", 3)],
  greige: ["গ্রেজ", "#C9C1B4", (P, r) => { grain(P, r, 320, "#BDB4A6", 3); grain(P, r, 220, "#D5CEC2", 3); }],
  sage:   ["সেজ", "#AFBBA6", (P, r) => { grain(P, r, 320, "#A4B19B", 3); grain(P, r, 200, "#BCC7B3", 3); }],
  navy:   ["নেভি", "#1E2B52", (P, r) => { grain(P, r, 360, "#26345F", 3); grain(P, r, 220, "#182446", 4); }],
  stripe: ["স্ট্রাইপ", "#E4DDCF", P => { for (let x = 0; x < 512; x += 64) { P.rect(x, 0, 30, 512, "#D5CBB8"); P.rect(x + 31, 0, 2, 512, "#C7A65E"); } }],
  diamond:["ডায়মন্ড", "#DDD5C6", P => { for (let i = -6; i <= 12; i++) { const x = i * 512 / 6; P.line([[x, 0], [x + 512, 512]], "#C4A86C", 2); P.line([[x, 0], [x - 512, 512]], "#C4A86C", 2); } }],
  damask: ["ফুলেল", "#CDBFA6", P => { for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { const x = c * 128 + (r % 2) * 64, y = r * 128; for (let k = 0; k < 8; k++) P.oval(x + Math.cos(k * 0.785) * 22, y + Math.sin(k * 0.785) * 22, 20, 8, "#DBCFB9", null, 0, k * 0.785398); } }],
  wave:   ["রুট ওয়েভ", "#E6E0D3", P => { for (let j = 0; j < 8; j++) { const y = j * 64 + 32, pts = []; for (let x = 0; x <= 512; x += 16) pts.push([x, y + Math.sin(x / 512 * Math.PI * 4 + j * 1.57) * 16]); P.line(pts, j % 4 ? "#CFC5B0" : "#C4A15A", 3); } }],
  brick:  ["সাদা ইট", "#CFC9BF", (P, r) => { for (let j = 0; j < 12; j++) for (let c = -1; c < 4; c++) P.rect(c * 128 + (j % 2) * 64 + 3, j * 512 / 12 + 3, 122, 37, r() > 0.5 ? "#ECE8E0" : "#E2DDD3"); }],
  brand:  ["ব্র্যান্ড তীর", "#CDC3B1", P => { for (let r = -1; r <= 4; r++) for (let c = -1; c <= 4; c++) { const x = c * 128 + (Math.abs(r) % 2) * 64, y = r * 128; P.line([[x+30,y+80],[x+64,y+46],[x+98,y+80]], "#DED6C7", 6); P.line([[x+30,y+98],[x+64,y+64],[x+98,y+98]], "#CEB88C", 2.5); } }],
  // ---- ten new ones
  star:   ["আরবি তারা", "#EAE4D7", P => { const sq = (x, y, r, a) => [0,1,2,3].map(i => [x + Math.cos(a + i * Math.PI / 2) * r, y + Math.sin(a + i * Math.PI / 2) * r]);
             for (let r = 0; r <= 4; r++) for (let c = 0; c <= 4; c++) { const x = c * 128, y = r * 128;
               P.poly(sq(x, y, 40, 0), null, "#BFA264", 2); P.poly(sq(x, y, 40, Math.PI / 4), null, "#BFA264", 2); P.circle(x, y, 9, "#D3C29A");
               P.line([[x + 40, y], [x + 88, y]], "#CDBB8E", 1.5); P.line([[x, y + 40], [x, y + 88]], "#CDBB8E", 1.5);
               P.poly(sq(x + 64, y + 64, 17, 0), null, "#CDBB8E", 1.5); } }],
  hexa:   ["হানিকম্ব", "#E7E2D8", P => { const R = 512 / 12, h = Math.sqrt(3) * R, sy = 512 / 7;
             for (let c = -1; c <= 8; c++) for (let r = -1; r <= 7; r++) { const x = c * R * 1.5, y = r * sy + (Math.abs(c) % 2) * sy / 2;
               P.poly([0,1,2,3,4,5].map(i => [x + Math.cos(i * Math.PI / 3) * (R - 3), y + Math.sin(i * Math.PI / 3) * (sy / h) * (R - 3)]), null, (c + r * 3 + 30) % 9 ? "#CEC5B3" : "#C09A4E", 2); } }],
  deco:   ["আর্ট ডেকো", "#1F2C52", P => { for (let r = -1; r <= 8; r++) for (let c = -1; c <= 4; c++) { const x = c * 128 + (Math.abs(r) % 2) * 64, y = r * 64 + 64;
             P.oval(x, y, 62, 62, "#1F2C52"); for (const k of [62, 46, 30]) P.arc(x, y, k, Math.PI, Math.PI * 2, "#B8955A", 2); } }],
  herring:["হেরিংবোন", "#DDD4C3", P => { for (let c = 0; c < 8; c++) { const x = c * 64, up = c % 2 ? -1 : 1;
             for (let j = -3; j < 18; j++) { const y = j * 32; P.poly([[x + 2, y], [x + 62, y + 40 * up], [x + 62, y + 40 * up + 26], [x + 2, y + 26]], j % 2 ? "#D2C7B2" : "#E6DFD0"); } } }],
  flute:  ["ফ্লুটেড প্যানেল", "#D9D1C2", P => { for (let x = 0; x < 512; x += 32) { P.rect(x, 0, 8, 512, "#C6BCA9"); P.rect(x + 8, 0, 10, 512, "#D3CBBB"); P.rect(x + 18, 0, 8, 512, "#EAE4D8"); P.rect(x + 26, 0, 6, 512, "#E0D9CB"); } }],
  route:  ["লজিস্টিক রুট", "#E8E4DB", P => { const N = [[0,0],[170,60],[340,20],[60,200],[250,230],[420,170],[130,370],[330,390],[460,320]];
             const E = [[0,1],[1,2],[1,4],[3,4],[4,5],[2,5],[3,6],[4,7],[6,7],[7,8],[5,8]];
             for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
               const at = i => [N[i][0] + ox, N[i][1] + oy];
               for (const [a, b] of E) { const p = at(a), q = at(b); P.line([p, [q[0], p[1]], q], "#CBC3B2", 1.6); }
               for (const [a, b] of [[5,3],[8,6],[2,0]]) P.line([at(a), [at(a)[0], at(a)[1] + 60], [at(b)[0] + (a === 2 ? 512 : 0), at(a)[1] + 60]], "#D8CFBC", 1.2);
               N.forEach((p, i) => P.circle(p[0] + ox, p[1] + oy, i % 3 ? 4 : 7, i % 3 ? "#B9A878" : "#E8E4DB", i % 3 ? null : "#B58E3E", 2.5)); } }],
  rings:  ["সংযুক্ত বৃত্ত", "#ECE7DD", P => { for (let r = 0; r <= 4; r++) for (let c = 0; c <= 4; c++) P.circle(c * 128, r * 128, 90, null, "#C9B88C", 1.8); }],
  trellis:["ট্রেলিস", "#CBD1C6", P => { for (let r = -1; r <= 4; r++) for (let c = -1; c <= 4; c++) { const x = c * 128, y = r * 128, k = 64;
             P.oval(x + k, y + k, 52, 70, null, "#F1EEE4", 3); P.circle(x, y, 7, "#F1EEE4"); P.circle(x + k, y + k, 5, "#C4A15A"); } }],
  terrazzo:["টেরাজো", "#E6E1D7", (P, r) => { const col = ["#B9A98C", "#8F95A6", "#C9A55C", "#CFC7B8", "#A7A29A"];
             for (let i = 0; i < 190; i++) { const x = r() * 512, y = r() * 512, s = 3 + r() * 9, a = r() * 6.28;
               P.poly([0,1,2,3,4].map(k => [x + Math.cos(a + k * 1.256) * s * (0.55 + r() * 0.65), y + Math.sin(a + k * 1.256) * s * (0.55 + r() * 0.65)]), col[Math.floor(r() * col.length)]); } }],
  pinstripe:["নেভি পিনস্ট্রাইপ", "#1D2A4E", P => { for (let x = 0; x < 512; x += 128) { P.rect(x + 20, 0, 2, 512, "#C29A50"); P.rect(x + 28, 0, 1, 512, "#8F7A52"); P.rect(x + 80, 0, 24, 512, "#22325C"); } }],
};

const paperShapes = {};
function shapesOf(key) {
  if (!paperShapes[key]) { const P = pen(); PAPERS[key][2](P, seeded()); paperShapes[key] = P.list; }
  return paperShapes[key];
}
const trace = (g, d) => {
  g.beginPath();
  for (const c of d) {
    if (c[0] === "M") g.moveTo(c[1], c[2]);
    else if (c[0] === "L") g.lineTo(c[1], c[2]);
    else if (c[0] === "C") g.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
    else g.closePath();
  }
};
function paintShapes(g, list) {
  for (const s of list) {
    trace(g, s.d);
    if (s.f) { g.fillStyle = s.f; g.fill(); }
    if (s.s) { g.strokeStyle = s.s; g.lineWidth = s.w; g.stroke(); }
  }
}
// draw a wall of nx x ny repeats into a canvas context already scaled to tile units
function paintWall(g, key, wu, hu) {
  g.fillStyle = PAPERS[key][1];
  g.fillRect(0, 0, wu, hu);
  const list = shapesOf(key);
  for (let y = 0; y < hu; y += TILE) for (let x = 0; x < wu; x += TILE) { g.save(); g.translate(x, y); paintShapes(g, list); g.restore(); }
}

// ---------------- export
const num = v => Math.round(v * 100) / 100;
function wallSVG(key, win, hin, scale) {
  const W = win * 72 / scale, H = hin * 72 / scale, k = TILE_IN * 72 / TILE / scale;
  const wu = W / k, hu = H / k, list = shapesOf(key);
  const path = s => "<path d=\"" + s.d.map(c => c[0] + c.slice(1).map(num).join(" ")).join("") + "\" fill=\"" + (s.f || "none") + "\"" +
    (s.s ? " stroke=\"" + s.s + "\" stroke-width=\"" + s.w + "\"" : "") + "/>";
  const tile = list.map(path).join("\n");
  const out = ["<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
    "<svg xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" width=\"" + num(W) + "\" height=\"" + num(H) + "\" viewBox=\"0 0 " + num(W) + " " + num(H) + "\">",
    "<clipPath id=\"wall\"><rect width=\"" + num(W) + "\" height=\"" + num(H) + "\"/></clipPath>",
    "<g clip-path=\"url(#wall)\">",
    "<rect id=\"background\" width=\"" + num(W) + "\" height=\"" + num(H) + "\" fill=\"" + PAPERS[key][1] + "\"/>",
    "<g id=\"pattern\" transform=\"scale(" + k.toFixed(6) + ")\">"];
  for (let y = 0; y < hu; y += TILE) for (let x = 0; x < wu; x += TILE) out.push("<g transform=\"translate(" + x + " " + y + ")\">" + tile + "</g>");
  out.push("</g></g></svg>");
  return out.join("\n");
}
function wallPDF(key, win, hin, scale) {
  let W = win * 72 / scale, H = hin * 72 / scale;
  const unit = Math.max(1, Math.ceil(Math.max(W, H) / 14400));      // PDF page limit
  W /= unit; H /= unit;
  const k = TILE_IN * 72 / TILE / scale / unit, wu = W / k, hu = H / k;
  const rgb = h => [1, 3, 5].map(i => num(parseInt(h.substr(i, 2), 16) / 255 * 100) / 100).join(" ");
  const tile = shapesOf(key).map(s => {
    let o = "";
    if (s.f) o += rgb(s.f) + " rg ";
    if (s.s) o += rgb(s.s) + " RG " + s.w + " w ";
    o += s.d.map(c => c[0] === "Z" ? "h" : c.slice(1).map(num).join(" ") + " " + c[0].toLowerCase()).join(" ");
    return o + (s.f && s.s ? " B" : s.f ? " f" : " S");
  }).join("\n");
  const body = ["q 0 0 " + num(W) + " " + num(H) + " re W n", rgb(PAPERS[key][1]) + " rg 0 0 " + num(W) + " " + num(H) + " re f"];
  for (let y = 0; y < hu; y += TILE) for (let x = 0; x < wu; x += TILE)
    body.push("q " + k.toFixed(6) + " 0 0 " + (-k).toFixed(6) + " " + num(x * k) + " " + num(H - y * k) + " cm\n" + tile + "\nQ");
  body.push("Q");
  const stream = body.join("\n");
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + num(W) + " " + num(H) + "]" + (unit > 1 ? " /UserUnit " + unit : "") + " /Resources << >> /Contents 4 0 R >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"];
  let pdf = "%PDF-1.6\n";
  const at = objs.map((o, i) => { const p = pdf.length; pdf += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; return p; });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + at.map(p => String(p).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return pdf;
}
function wallCanvas(key, win, hin) {
  const dpi = Math.min(100, 8000 / Math.max(win, hin), Math.sqrt(36e6 / (win * hin)));
  const c = document.createElement("canvas");
  c.width = Math.round(win * dpi); c.height = Math.round(hin * dpi);
  const g = c.getContext("2d"), k = TILE_IN * dpi / TILE;
  g.scale(k, k);
  paintWall(g, key, c.width / k, c.height / k);
  return {c, dpi};
}
function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function downloadWall(kind, key, win, hin, scale) {
  if (!(win > 0 && hin > 0 && win <= 2000 && hin <= 2000)) return hint("ইঞ্চিতে সঠিক চওড়া আর উচ্চতা দিন");
  const name = "Novarise_wallpaper_" + key + "_" + win + "x" + hin + "in" + (scale > 1 && kind !== "jpg" ? "_1to" + scale : "");
  hint("ফাইল তৈরি হচ্ছে…");
  setTimeout(() => {
    if (kind === "svg") save(new Blob([wallSVG(key, win, hin, scale)], {type:"image/svg+xml"}), name + ".svg");
    if (kind === "pdf") save(new Blob([wallPDF(key, win, hin, scale)], {type:"application/pdf"}), name + ".pdf");
    if (kind === "jpg") {
      const {c, dpi} = wallCanvas(key, win, hin);
      c.toBlob(b => { save(b, name + ".jpg"); hint("JPG " + c.width + " × " + c.height + " px (" + Math.round(dpi) + " DPI)"); }, "image/jpeg", 0.92);
    } else hint(kind.toUpperCase() + " ডাউনলোড হলো" + (scale > 1 ? " (১:" + scale + " স্কেল)" : ""));
  }, 60);
}
const thumb = key => {
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  const g = c.getContext("2d");
  g.scale(112 / 320, 112 / 320);
  paintWall(g, key, 320, 320);
  return "url(" + c.toDataURL("image/png") + ")";
};

function buildDownloadBox(box) {
  const wrap = document.createElement("div");
  wrap.className = "dl";
  wrap.innerHTML = "<div class='sec'>⬇ ওয়ালপেপার ডাউনলোড: <b id='dlName'></b></div>" +
    "<label>দেয়াল<select id='dlWall'><option value='159.4x135.8'>লোগোর দেয়াল</option><option value='275.6x135.8'>লম্বা দেয়াল</option><option value=''>নিজের মাপ</option></select></label>" +
    "<label>চওড়া (ইঞ্চি)<input id='dlW' type='number' min='1' step='0.1' value='159.4'></label>" +
    "<label>উচ্চতা (ইঞ্চি)<input id='dlH' type='number' min='1' step='0.1' value='135.8'></label>" +
    "<label>PDF/SVG স্কেল<select id='dlS'><option value='1'>আসল মাপ</option><option value='10'>১:১০ (ইলাস্ট্রেটরে সুবিধা)</option></select></label>" +
    "<div class='chips'><button data-dl='pdf'>PDF</button><button data-dl='jpg'>JPG</button><button data-dl='svg'>SVG (ভেক্টর)</button></div>";
  box.appendChild(wrap);
  $("dlWall").onchange = e => {
    if (!e.target.value) return;
    const [w, h] = e.target.value.split("x");
    $("dlW").value = w; $("dlH").value = h;
    $("dlS").value = +w > 200 ? "10" : "1";            // Illustrator's normal artboard stops near 227 in
  };
  $("dlW").oninput = $("dlH").oninput = () => $("dlWall").value = "";
  wrap.querySelectorAll("[data-dl]").forEach(b => b.onclick = () =>
    downloadWall(b.dataset.dl, design.wall || "linen", +$("dlW").value, +$("dlH").value, +$("dlS").value));
}

// =====================================================================================
//  Company fleet (six kinds) and simple faceless workers, all built in the browser
// =====================================================================================
const GROUND = -0.11;
const linC = h => new THREE.Color(h).convertSRGBToLinear();
const std = (h, rough, metal) => new THREE.MeshStandardMaterial({color:linC(h), roughness:rough ?? 0.5, metalness:metal ?? 0, envMapIntensity:0.55});
const FM = {white:std("#EEF0F2", 0.25, 0.25), navy:std("#1D2D5A", 0.3, 0.25), gold:std("#D39A2A", 0.35, 0.6), tyre:std("#17181A", 0.85),
  glass:std("#2C4560", 0.06, 0.55), metal:std("#A9AEB5", 0.3, 0.8), dark:std("#2B2E34", 0.6), ice:std("#E3F0F6", 0.3, 0.2), blue:std("#2E78B8", 0.4),
  skin:std("#C69272", 0.65), box:std("#B98B57", 0.85), tape:std("#D39A2A", 0.5), lamp:new THREE.MeshBasicMaterial({color:0xfff1cc}), tail:new THREE.MeshBasicMaterial({color:0xd2322d})};

function part(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  parent.add(m);
  return m;
}
const block = (p, w, h, d, mat, x, y, z) => part(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
function wheel(p, x, z, r, w) {
  const t = part(p, new THREE.CylinderGeometry(r, r, w || 0.26, 22), FM.tyre, x, r, z);
  t.rotation.x = Math.PI / 2;
  const h = part(p, new THREE.CylinderGeometry(r * 0.55, r * 0.55, (w || 0.26) + 0.02, 14), FM.metal, x, r, z);
  h.rotation.x = Math.PI / 2;
}
const axle = (p, x, half, r) => { wheel(p, x, half, r); wheel(p, x, -half, r); };
function profile(p, pts, width, mat, bevel) {          // side outline (x, y) pushed across the width
  const s = new THREE.Shape(pts.map(a => new THREE.Vector2(...a)));
  const b = bevel ?? 0.06;
  const geo = new THREE.ExtrudeGeometry(s, {depth:width - 2 * b, bevelEnabled:true, bevelSize:b, bevelThickness:b, bevelSegments:2});
  geo.translate(0, 0, -(width - 2 * b) / 2);
  return part(p, geo, mat, 0, 0, 0);
}

// logo drawn from the same vector paths as the header, in light or navy lettering
const headerSVG = (() => {
  const svg = document.querySelector("header svg").cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  svg.setAttribute("width", 1024); svg.setAttribute("height", Math.round(1024 * h / w));
  return {text:svg.outerHTML, ratio:w / h};
})();
function logoMat(dark, sub) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = Math.round(1024 / headerSVG.ratio) + (sub ? 70 : 0);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    if (sub) { g.fillStyle = dark ? "#2E78B8" : "#FFE2A6"; g.font = "600 50px Poppins,Arial"; g.textAlign = "center"; g.fillText(sub, 512, c.height - 14); }
    t.needsUpdate = true;
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(dark ? headerSVG.text.replace(/#F8F7F3/gi, "#1D2D5A") : headerSVG.text);
  const m = new THREE.MeshStandardMaterial({map:t, transparent:true, roughness:0.4, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2});
  m.userData.h = c.height / 1024;
  return m;
}
const LOGO_DARK = logoMat(true), LOGO_LIGHT = logoMat(false), LOGO_COLD = logoMat(true, "COLD CHAIN");
function brand(p, mat, w, x, y, half) {                // on both sides
  for (const s of [1, -1]) {
    const m = part(p, new THREE.PlaneGeometry(w, w * mat.userData.h), mat, x, y, s * (half + 0.012));
    m.rotation.y = s > 0 ? 0 : Math.PI;
    m.renderOrder = 2;
  }
}
function lights(p, front, back, y, half) {
  for (const s of [-1, 1]) {
    block(p, 0.04, 0.12, 0.26, FM.lamp, front, y, s * half);
    block(p, 0.04, 0.14, 0.2, FM.tail, back, y, s * half);
  }
}

// ---------------- faceless worker: plain round head and uniform
function worker(shirt) {
  const g = new THREE.Group(), body = new THREE.Group(), top = std(shirt || "#1D2D5A", 0.8), legM = std("#23262E", 0.85);
  g.add(body);
  const capsule = (p, r, len, mat, x, y, z) => part(p, new THREE.CapsuleGeometry(r, len, 5, 12), mat, x, y, z);
  const torso = capsule(body, 0.17, 0.36, top, 0, 1.18, 0);
  torso.scale.set(1.08, 1, 0.72);
  block(body, 0.3, 0.05, 0.24, FM.gold, 0, 1.12, 0).scale.z = 1.04;
  part(body, new THREE.SphereGeometry(0.125, 24, 18), FM.skin, 0, 1.64, 0).scale.set(0.95, 1.12, 1);
  const limb = (x, y, len, r, mat, hand) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    capsule(pivot, r, len, mat, 0, -len / 2 - r * 0.4, 0);
    if (hand) part(pivot, new THREE.SphereGeometry(r * 0.95, 12, 10), FM.skin, 0, -len - r * 1.7, 0);
    body.add(pivot);
    return pivot;
  };
  const legs = [-0.095, 0.095].map(x => limb(x, 0.9, 0.7, 0.08, legM));
  const arms = [-0.24, 0.24].map(x => limb(x, 1.42, 0.5, 0.055, top, true));
  scene.add(g);
  g.visible = false;
  return {g, body, legs, arms};
}
function workerPose(w, kind, phase) {
  const swing = kind === "walk" || kind === "carrywalk" ? Math.sin(phase) * 0.55 : 0;
  w.body.position.y = 0;
  w.legs.forEach((l, i) => l.rotation.x = (i ? -1 : 1) * swing);
  w.arms.forEach((a, i) => { a.rotation.x = (i ? 1 : -1) * swing * 0.8; a.rotation.z = (i ? 1 : -1) * 0.06; });
  if (kind === "carry" || kind === "carrywalk") w.arms.forEach(a => { a.rotation.x = -1.15; a.rotation.z = 0; });
  if (kind === "wave") { w.arms[1].rotation.x = -0.4; w.arms[1].rotation.z = 2.3 + Math.sin(phase * 3) * 0.3; }
  if (kind === "ride") { w.legs.forEach(l => l.rotation.x = -1.35); w.arms.forEach(a => a.rotation.x = -1.05); }
}
function parcel(size, own) {
  const g = new THREE.Group();
  block(g, size, size * 0.72, size * 0.85, FM.box, 0, 0, 0);
  block(g, size * 1.01, size * 0.73, size * 0.17, own ? FM.tape : FM.dark, 0, 0, 0);
  if (own) brand(g, LOGO_DARK, size * 0.86, 0, size * 0.17, size * 0.425);
  return g;
}

// ---------------- vehicles: forward is +x, wheels stand on y = 0
const FLEET = {
  bike() {
    const g = new THREE.Group();
    for (const x of [-0.72, 0.72]) wheel(g, x, 0, 0.3, 0.12);
    profile(g, [[-0.75,0.5],[0.1,0.35],[0.55,0.75],[0.4,0.95],[0.1,0.65],[-0.2,0.82],[-0.8,0.8]], 0.3, FM.navy, 0.03);
    block(g, 0.06, 0.55, 0.06, FM.metal, 0.66, 0.6, 0).rotation.z = 0.3;
    block(g, 0.06, 0.04, 0.62, FM.dark, 0.54, 1.02, 0);
    block(g, 0.62, 0.52, 0.56, FM.navy, -0.82, 1.12, 0);
    block(g, 0.63, 0.06, 0.57, FM.gold, -0.82, 0.9, 0);
    brand(g, LOGO_LIGHT, 0.56, -0.82, 1.16, 0.28);
    lights(g, 0.8, -1.14, 0.88, 0.06);
    const rider = worker("#1D2D5A", "#D39A2A");
    rider.g.visible = true;
    workerPose(rider, "ride", 0);
    rider.g.position.set(-0.12, -0.04, 0);
    rider.g.rotation.y = Math.PI / 2;
    rider.body.rotation.x = 0.14;
    rider.body.position.set(0, 0, -0.12);
    g.add(rider.g);
    return {g, len:2.2, rider:rider.g};
  },
  minivan() {
    const g = new THREE.Group();
    profile(g, [[-2.0,0.36],[-2.0,1.95],[0.75,1.95],[1.45,1.25],[2.05,1.08],[2.05,0.36]], 1.78, FM.white, 0.1);
    profile(g, [[0.55,1.27],[0.55,1.8],[0.82,1.8],[1.36,1.25]], 1.8, FM.glass, 0.02);
    block(g, 4.1, 0.14, 1.8, FM.navy, 0.02, 0.46, 0);
    block(g, 2.5, 0.07, 1.8, FM.gold, -0.7, 0.72, 0);
    brand(g, LOGO_DARK, 2.0, -0.72, 1.32, 0.895);
    axle(g, -1.35, 0.8, 0.32); axle(g, 1.42, 0.8, 0.32);
    lights(g, 2.06, -2.01, 0.78, 0.6);
    return {g, len:4.2};
  },
  pickup() {
    const g = new THREE.Group();
    profile(g, [[-0.35,0.45],[-0.35,1.75],[0.85,1.75],[1.45,1.2],[2.45,1.05],[2.45,0.45]], 1.82, FM.white, 0.1);
    profile(g, [[-0.15,1.2],[-0.15,1.62],[0.82,1.62],[1.3,1.18]], 1.84, FM.glass, 0.02);
    block(g, 2.15, 0.12, 1.8, FM.dark, -1.45, 0.62, 0);
    for (const s of [-1, 1]) block(g, 2.15, 0.46, 0.08, FM.navy, -1.45, 0.9, s * 0.87);
    block(g, 0.08, 0.46, 1.8, FM.navy, -2.5, 0.9, 0);
    for (const [x, y, z, k] of [[-1.0,1.0,0.35,0.62],[-1.05,0.98,-0.42,0.55],[-1.85,1.02,0,0.7]]) { const b = parcel(k); b.position.set(x, y, z); g.add(b); }
    brand(g, LOGO_LIGHT, 1.7, -1.45, 0.9, 0.915);
    brand(g, LOGO_DARK, 1.0, 0.35, 0.86, 0.915);
    axle(g, -1.65, 0.84, 0.38); axle(g, 1.65, 0.84, 0.38);
    lights(g, 2.46, -2.55, 0.82, 0.65);
    return {g, len:5.1};
  },
  truck(cold) {
    const g = new THREE.Group();
    profile(g, [[1.35,0.6],[1.35,2.3],[2.65,2.3],[3.0,1.6],[3.05,0.6]], 2.1, cold ? FM.white : FM.navy, 0.12);
    profile(g, [[1.75,1.55],[1.75,2.1],[2.6,2.1],[2.9,1.55]], 2.12, FM.glass, 0.02);
    block(g, 4.5, 2.2, 2.3, cold ? FM.ice : FM.white, -1.05, 2.0, 0);
    block(g, 4.52, 0.2, 2.31, cold ? FM.blue : FM.navy, -1.05, 1.05, 0);
    block(g, 4.52, 0.06, 2.32, FM.gold, -1.05, 1.19, 0);
    block(g, 5.9, 0.16, 1.5, FM.dark, -0.2, 0.7, 0);
    if (cold) { block(g, 0.55, 0.6, 1.7, FM.metal, 1.45, 2.75, 0); block(g, 0.04, 0.4, 1.4, FM.dark, 1.74, 2.75, 0); }
    brand(g, cold ? LOGO_COLD : LOGO_DARK, 3.4, -1.05, 2.15, 1.15);
    axle(g, -2.2, 0.98, 0.45); axle(g, -0.95, 0.98, 0.45); axle(g, 2.25, 0.98, 0.45);
    lights(g, 3.08, -3.32, 0.9, 0.75);
    return {g, len:6.4};
  },
  reefer() { return FLEET.truck(true); },
  trailer(empty) {
    const g = new THREE.Group();
    profile(g, [[2.9,0.65],[2.9,2.85],[4.3,2.85],[4.65,1.9],[4.75,0.65]], 2.35, FM.navy, 0.14);
    profile(g, [[3.45,1.9],[3.45,2.55],[4.25,2.55],[4.55,1.9]], 2.37, FM.glass, 0.02);
    block(g, 9.2, 0.18, 1.5, FM.dark, -0.4, 0.9, 0);
    const box = empty ? null : container(6.8);
    if (box) { box.position.set(-1.5, 2.3, 0); g.add(box); }
    for (const x of [-4.2, -2.95, 2.3, 4.05]) axle(g, x, 1.05, 0.5);
    lights(g, 4.78, -5.02, 0.95, 0.85);
    return {g, len:10};
  },
};
function container(len) {
  const g = new THREE.Group();
  block(g, len, 2.5, 2.4, FM.navy, 0, 0, 0);
  for (let x = -len / 2 + 0.3; x < len / 2 - 0.1; x += 0.42) for (const s of [1, -1]) block(g, 0.07, 2.3, 0.03, FM.navy, x, 0, s * 1.2);
  for (const y of [-1.2, 1.2]) block(g, len + 0.04, 0.12, 2.44, FM.gold, 0, y, 0);
  brand(g, LOGO_LIGHT, Math.min(len * 0.66, 4.6), 0, 0.05, 1.22);
  return g;
}

// ---------------- the fleet joins the moving traffic
const fleetCars = [];
function addFleetTraffic() {
  const LANE = [{z:8.0, dir:1, speed:6.5}, {z:11.4, dir:1, speed:8.2}, {z:15.9, dir:-1, speed:7.0}, {z:19.4, dir:-1, speed:5.2}];
  const shade = radial("0,0,0");
  [[0,"bike",48], [0,"minivan",97], [1,"truck",67], [1,"pickup",127], [2,"trailer",31], [2,"reefer",128], [3,"minivan",55], [3,"trailer",103], [3,"bike",8]]
    .forEach(([ln, kind, offset]) => {
      const v = FLEET[kind](), rig = new THREE.Group();
      v.g.position.y = GROUND;
      const sh = flat(v.len + 1, 2.9, new THREE.MeshBasicMaterial({map:shade, transparent:true, depthWrite:false, opacity:0.5}));
      sh.position.y = GROUND + 0.006;
      rig.add(v.g, sh);
      rig.rotation.y = LANE[ln].dir > 0 ? 0 : Math.PI;
      rig.position.z = LANE[ln].z;
      traffic.add(rig);
      const car = {rig, ...LANE[ln], offset, rider:!!v.rider};
      cars.push(car);
      fleetCars.push(car);
    });
}

// =====================================================================================
//  People, story film, laptop presentation, design presets and extra features
// =====================================================================================
const PEOPLE_DATA = {manager:"a/manager.0d25101ba4.glb", ceo:"a/ceo.b105b4931f.glb"};
const actors = {};
const SIT_DROP = -0.43;
const MSEAT = [0.86, -6.2, -0.75, 0.36];           // the manager's chair: x, z, heading, heading when showing
const CSEAT = [0, -6.22, 0, 0.62];                 // the main chair

// ---------------- characters: poses are described as limb directions (x = their left, z = forward)
function makeActor(gltf) {
  const root = new THREE.Group(), model = gltf.scene;
  root.add(model);
  model.updateMatrixWorld(true);
  const bones = {}, rest = {};
  model.traverse(o => {
    if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; }
    if (o.isMesh) {
      const m = o.material;
      m.envMapIntensity = 0.45;
      m.depthWrite = true;
      if (m.map && /body|lips|ears|nails/i.test(m.name)) m.color.setScalar(0.82);
      if (/high-poly|eyes/i.test(m.name)) m.color.setScalar(0.6);
      if (/hair|lash/i.test(m.name)) { m.alphaTest = 0.12; m.transparent = false; m.side = THREE.DoubleSide; }
      else if (!/high-poly|eyes/i.test(m.name)) { m.transparent = false; m.side = THREE.FrontSide; }
    }
    if (o.isBone) bones[o.name] = o;
  });
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const n in bones) {
    const b = bones[n];
    b.matrixWorld.decompose(p, q, s);
    const pq = new THREE.Quaternion(), ps = new THREE.Vector3();
    b.parent.matrixWorld.decompose(new THREE.Vector3(), pq, ps);
    rest[n] = {w:q.clone(), pos:p.clone(), local:b.quaternion.clone(), at:b.position.clone(), pq, ps:ps.x};
  }
  const blob = flat(0.8, 0.8, new THREE.MeshBasicMaterial({map:radial("0,0,0"), transparent:true, depthWrite:false, opacity:0.45}));
  blob.position.y = 0.006;
  root.add(blob);
  scene.add(root);
  return {root, bones, rest, blob, phase:0, drop:0, last:null, first:true};
}

const ORDER_BONES = ["pelvis","spine_01","spine_02","spine_03","neck_01","head","clavicle_l","upperarm_l","lowerarm_l","hand_l",
                     "clavicle_r","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","thigh_r","calf_r","foot_r"];
const CHILD = {upperarm_l:"lowerarm_l", lowerarm_l:"hand_l", upperarm_r:"lowerarm_r", lowerarm_r:"hand_r",
               thigh_l:"calf_l", calf_l:"foot_l", thigh_r:"calf_r", calf_r:"foot_r"};
const I = new THREE.Quaternion();

function pose(a, spec, k) {
  const delta = {};
  for (const n of ORDER_BONES) {
    const b = a.bones[n], r = a.rest[n];
    if (!b) continue;
    const parent = delta[b.parent.name] || I;
    let d = parent.clone();
    const want = spec[n];
    if (want && want.dir) {
      const now = a.rest[CHILD[n]].pos.clone().sub(r.pos).normalize().applyQuaternion(parent);
      d = new THREE.Quaternion().setFromUnitVectors(now, want.dir.clone().normalize()).multiply(parent);
    } else if (want && want.rot) {
      d = want.rot.clone().multiply(parent);
    }
    if (n.startsWith("foot_")) d = I.clone();
    delta[n] = d;
    const local = r.pq.clone().invert().multiply(parent.clone().invert()).multiply(d).multiply(r.w);
    b.quaternion.slerp(local, k);
  }
  a.drop += ((spec.drop || 0) - a.drop) * k;
  const r = a.rest.pelvis;
  a.bones.pelvis.position.copy(r.at).add(V(0, a.drop, 0).applyQuaternion(r.pq.clone().invert()).divideScalar(r.ps));
}

const D = (x, y, z) => ({dir:V(x, y, z)});
const R = (x, y, z) => ({rot:new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z))});
function limbs(side, arm, fore) {          // side: 1 = their left, -1 = right
  const n = side > 0 ? "l" : "r", o = {};
  o["upperarm_" + n] = D(side * arm[0], arm[1], arm[2]);
  o["lowerarm_" + n] = D(side * fore[0], fore[1], fore[2]);
  return o;
}
const legs = (n, side, th, ca) => ({["thigh_" + n]:D(side * 0.05, -Math.cos(th), Math.sin(th)), ["calf_" + n]:D(0, -Math.cos(ca), Math.sin(ca))});
const POSES = {
  stand: t => ({...limbs(1, [0.13,-1,0], [0.07,-1,0.1]), ...limbs(-1, [0.13,-1,0], [0.07,-1,0.1]),
                ...legs("l", 1, 0, -0.02), ...legs("r", -1, 0, -0.02), spine_03:R(Math.sin(t * 1.7) * 0.012, 0, 0)}),
  walk: (t, ph) => {
    const L = Math.sin(ph) * 0.42, Rr = -L;
    const kl = Math.max(0, Math.cos(ph)) * 0.75, kr = Math.max(0, -Math.cos(ph)) * 0.75;
    return {...legs("l", 1, L, L - kl - 0.03), ...legs("r", -1, Rr, Rr - kr - 0.03),
            ...limbs(1, [0.12, -1, -L * 0.7], [0.07, -1, -L * 0.6 + 0.18]), ...limbs(-1, [0.12, -1, -Rr * 0.7], [0.07, -1, -Rr * 0.6 + 0.18]),
            spine_01:R(0.05, 0, 0), drop:0.022 * (Math.cos(2 * ph) - 1)};
  },
  sit: t => ({...limbs(1, [0.16,-1,0.12], [-0.12,-0.34,1]), ...limbs(-1, [0.16,-1,0.12], [-0.12,-0.34,1]),
              thigh_l:D(0.1,-0.04,1), thigh_r:D(-0.1,-0.04,1), calf_l:D(0,-1,0.04), calf_r:D(0,-1,0.04),
              neck_01:R(0.1 + Math.sin(t) * 0.02, 0, 0), drop:SIT_DROP}),
  sitShow: t => ({...POSES.sit(t), ...limbs(-1, [0.1,-0.7,0.7], [-0.2,0.02 + Math.sin(t * 2.4) * 0.07,1]), head:R(0.12, -0.2, 0)}),
  sitWave: t => ({...POSES.sit(t), ...limbs(-1, [0.8,0.05,0.35], [0.05 + Math.sin(t * 7) * 0.35,1,0.1])}),
  look: t => ({...POSES.stand(t), neck_01:R(-0.08, Math.sin(t * 1.1) * 0.45, 0), head:R(-0.1, Math.sin(t * 1.1) * 0.7, 0)}),
  up: t => ({...POSES.stand(t), neck_01:R(-0.2, 0, 0), head:R(-0.4, 0, 0)}),
  point: t => ({...POSES.stand(t), ...limbs(-1, [0.25,-0.55,0.8], [0.05,0.12 + Math.sin(t * 3) * 0.06,1]), head:R(0, -0.2, 0)}),
  present: t => ({...POSES.stand(t), spine_01:R(0.22, 0, 0), ...limbs(-1, [0.12,-0.75,0.65], [-0.25,-0.2 + Math.sin(t * 2.4) * 0.07,1]), head:R(0.2, 0, 0)}),
  shake: t => ({...POSES.stand(t), ...limbs(-1, [0.04,-0.85,0.52], [-0.18,-0.08 + Math.sin(t * 9) * 0.1,1])}),
  wave: t => ({...POSES.stand(t), ...limbs(-1, [0.8,0.05,0.35], [0.05 + Math.sin(t * 7) * 0.35,1,0.1])}),
};

const HEADING = (x, z) => Math.atan2(x, z);
function setActor(a, name, x, z, heading, t, k, dt) {
  a.root.visible = true;
  a.root.position.set(x, 0, z);
  let d = heading - a.root.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  a.root.rotation.y += d * (a.first ? 1 : Math.min(1, dt * 8));
  pose(a, POSES[name](t, a.phase), a.first ? 1 : k);
  a.blob.visible = !name.startsWith("sit");
  a.first = false;
}

// where they are when no film is playing
let showPeople = true, waveUntil = 0;
function idlePeople(t, dt) {
  const k = Math.min(1, dt * 7);
  if (!actors.ceo) return;
  if (!showPeople) { actors.ceo.root.visible = actors.manager.root.visible = false; return; }
  if (party > 0) {                                                 // opening ceremony at the door
    setActor(actors.ceo, party > 9 ? "present" : "wave", -0.55, 1.0, 0, t, k, dt);
    setActor(actors.manager, "wave", 0.75, 0.95, -0.15, t + 1.3, k, dt);
  } else {
    setActor(actors.ceo, "sit", CSEAT[0], CSEAT[1], CSEAT[2], t, k, dt);
    setActor(actors.manager, t < waveUntil ? "sitWave" : "sit", MSEAT[0], MSEAT[1], MSEAT[2], t, k, dt);
  }
}

// ---------------- opening ribbon
const ribbon = new THREE.Group();
scene.add(ribbon);
const ribbonMat = new THREE.MeshStandardMaterial({color:0xb3121f, roughness:0.4, side:THREE.DoubleSide});
const halves = [-1, 1].map(s => {
  const pivot = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.11), ribbonMat);
  m.position.x = -s * 0.675;
  pivot.add(m);
  pivot.position.set(s * 1.35, 1.0, 1.42);
  ribbon.add(pivot);
  return pivot;
});
function ribbonFrame() {
  ribbon.visible = party > 0 && !story;
  const cut = Math.max(0, Math.min(1, (10 - party) * 1.4));
  halves.forEach((h, i) => h.rotation.z = (i ? -1 : 1) * cut * 1.35);
}

// ---------------- the arrival car with an opening door
const storyCar = new THREE.Group();
scene.add(storyCar);
storyCar.visible = false;
const carDoors = [];
function buildStoryCar(template) {
  const body = template.clone(true);
  body.traverse(o => { if (o.isMesh && o.material.name === "Car white") { o.material = o.material.clone(); o.material.color.set("#101A3A").convertSRGBToLinear(); } });
  storyCar.add(body);
  const paint = new THREE.MeshStandardMaterial({color:new THREE.Color("#101A3A").convertSRGBToLinear(), roughness:0.2, metalness:0.5, side:THREE.DoubleSide});
  for (const x of [0.55, -0.55]) {                       // doors on the pavement side
    const pivot = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 0.05), paint);
    panel.position.set(-0.49, 0.28, 0);
    pivot.add(panel);
    pivot.position.set(x, 0.2, -0.935);
    storyCar.add(pivot);
    carDoors.push(pivot);
  }
}

// ---------------- laptop: 3D screen and the big presentation
const SHOTS = [
  {n:"সম্পূর্ণ প্ল্যান", top:true, p:[0,11.5,-3.49], t:[0,0,-3.5], h:"৪.০৫ × ৭.০০ মিটার", d:"দরজা থেকে ডেস্ক পর্যন্ত খোলা পথ, এক পাশে অতিথি লাউঞ্জ, অন্য পাশে কাজের কর্নার।"},
  {n:"সাইনবোর্ড ওয়াল", p:[0,1.75,-3.5], t:[0,1.9,-7], h:"ব্র্যান্ডের মূল দেয়াল", d:"উঁচু প্যানেলে 3D লোগো, সোনালি রেখা, পেছনে উষ্ণ আলো আর দুই পাশে ওক স্ল্যাট।"},
  {n:"অতিথি লাউঞ্জ", p:[1.55,1.75,-4.85], t:[-1.6,1.1,-2.4], h:"আরামদায়ক অপেক্ষার জায়গা", d:"নেভি সোফা, রুট ম্যাপ আর্ট, ব্র্যান্ড ওয়ালপেপার ও প্যানেল মোল্ডিং।"},
  {n:"টিভি ও কাজের কর্নার", p:[-1.45,1.8,-1.0], t:[1.7,1.2,-4.5], h:"প্রেজেন্টেশন ওয়াল", d:"ওক স্ল্যাটের উপর টিভি, নিচে স্টোরেজ কাউন্টার আর স্টাফ ডেস্ক।"},
  {n:"সামনের অংশ", p:[0.9,2.6,7.4], t:[0,2.4,0], h:"রাস্তা থেকে প্রথম দেখা", d:"3D সাইনবোর্ড, পরিচ্ছন্ন কাচের ডিজাইন আর আলোকিত প্রবেশপথ।"},
];
const shotCache = [];
function snap(s) {
  const keep = {p:camera.position.clone(), q:camera.quaternion.clone(), fov:camera.fov, sky:{...now}};
  const hidden = [];
  const hide = o => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
  for (const g in groups) groups[g].forEach(m => { if (!m.userData.off) m.visible = true; if (s.top && /Ceiling|Exterior|Street/.test(g)) hide(m); });
  [dims, ribbon, nightGroup, storyCar].forEach(hide);
  if (s.top) [traffic, actors.ceo && actors.ceo.root, actors.manager && actors.manager.root].forEach(hide);
  const bg = scene.background.clone(), si = sun.intensity, hi = hemi.intensity, ex = renderer.toneMappingExposure;
  scene.background = new THREE.Color(0xAFC8E6).convertSRGBToLinear();
  sun.intensity = 0.85; hemi.intensity = 0.34; renderer.toneMappingExposure = 0.84;
  camera.position.set(...s.p);
  camera.lookAt(...s.t);
  camera.fov = s.top ? 52 : 62;
  camera.updateProjectionMatrix();
  if (hq) composer.render(); else renderer.render(scene, camera);
  const src = renderer.domElement, c = document.createElement("canvas");
  c.width = 960; c.height = 600;
  const k = Math.max(960 / src.width, 600 / src.height);
  c.getContext("2d").drawImage(src, (960 - src.width * k) / 2, (600 - src.height * k) / 2, src.width * k, src.height * k);
  scene.background = bg; sun.intensity = si; hemi.intensity = hi; renderer.toneMappingExposure = ex;
  hidden.forEach(o => o.visible = true);
  camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.fov = keep.fov; camera.updateProjectionMatrix();
  return c.toDataURL("image/jpeg", 0.86);
}
const lap = $("lap");
let lapAt = 0;
function showSlide(i) {
  lapAt = i;
  const s = SHOTS[i];
  shotCache[i] ||= snap(s);
  lap.querySelector("img").src = shotCache[i];
  lap.querySelector("h4").textContent = s.n + " — " + s.h;
  lap.querySelector("p").textContent = s.d;
  [...lap.querySelectorAll("li")].forEach((li, j) => li.classList.toggle("on", i === j));
}
function openLap(auto) {
  shotCache.length = 0;                     // show the design as currently chosen
  SHOTS.forEach((s, i) => shotCache[i] = snap(s));
  showSlide(0);
  lap.classList.add("show");
  lap.classList.toggle("auto", !!auto);
}
const closeLap = () => lap.classList.remove("show");
SHOTS.forEach((s, i) => {
  const li = document.createElement("li");
  li.textContent = s.n;
  li.onclick = () => showSlide(i);
  lap.querySelector("ul").appendChild(li);
});
lap.querySelector(".x").onclick = closeLap;
lap.querySelector(".jump").onclick = () => {
  closeLap();
  stopStory();
  const s = SHOTS[lapAt];
  go(lapAt === 0 ? 8 : [0, 1, 2, 3, 5][lapAt]);
};
$("lapBtn").onclick = () => { closePanels(); lap.classList.contains("show") ? closeLap() : openLap(false); };

const screenTex = canvasTex(512, 320, g => {
  g.fillStyle = "#13214a"; g.fillRect(0, 0, 512, 320);
  g.fillStyle = "#D39A2A"; g.fillRect(0, 0, 512, 40);
  g.fillStyle = "#13214a"; g.font = "600 22px Poppins,Arial"; g.fillText("NOVARISE — OFFICE DESIGN", 16, 28);
  g.strokeStyle = "#F8F7F3"; g.lineWidth = 3; g.strokeRect(36, 66, 190, 232);
  g.fillStyle = "#D39A2A"; for (const [x, y, w, h] of [[90,88,82,34],[46,160,42,100],[180,210,36,60]]) g.fillRect(x, y, w, h);
  g.fillStyle = "#F8F7F3"; for (let i = 0; i < 5; i++) g.fillRect(256, 78 + i * 46, 210 - (i % 2) * 60, 16);
});
screenTex.encoding = THREE.sRGBEncoding;
const lapScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({map:screenTex, toneMapped:false}));
lapScreen.position.set(0, 0.91, -5.619);
lapScreen.rotation.y = Math.PI;
scene.add(lapScreen);

// ---------------- the film
const walk = (t0, t1, pts) => ({t0, t1, pts});
const hold = (t0, name, x, z, face) => ({t0, name, x, z, face});
const SCRIPT = {
  ceo: [
    hold(0, "gone"),
    hold(9.2, "sit", 0.55, 3.55, Math.PI), hold(10.4, "stand", 0.55, 3.1, Math.PI),
    hold(11.6, "up", 0.45, 2.9, Math.PI),
    walk(14.2, 18.6, [[0.45,2.9],[0.0,1.6],[0.0,-0.8],[-0.3,-2.7]]),
    hold(18.6, "look", -0.3, -2.7, HEADING(-1, -0.25)), hold(22.4, "look", -0.3, -2.7, HEADING(1, -0.4)),
    hold(26.2, "up", -0.3, -2.7, Math.PI),
    walk(28.6, 33.8, [[-0.3,-2.7],[-1.3,-4.2],[-1.25,-6.25],[0,-6.22]]),
    hold(33.8, "sit", 0, -6.22, 0),
    hold(53.2, "sit", 0, -6.22, 0.55),
    hold(58.4, "sitWave", 0, -6.22, 0),
  ],
  manager: [
    hold(0, "gone"),
    hold(9.8, "sit", 1.95, 3.55, Math.PI), hold(11.0, "stand", 2.0, 3.1, Math.PI),
    hold(12.2, "up", 2.0, 3.0, HEADING(-0.4, -1)),
    walk(14.6, 19.8, [[2.0,3.0],[0.5,2.4],[0.08,0.9],[0.15,-0.9],[0.6,-2.1]]),
    hold(19.8, "point", 0.6, -2.1, HEADING(-1, -0.6)), hold(23.0, "point", 0.6, -2.1, HEADING(1, -0.8)),
    hold(26.2, "point", 0.6, -2.1, HEADING(-0.15, -1)),
    walk(29.2, 34.4, [[0.6,-2.1],[1.4,-4.3],[1.45,-5.7],[MSEAT[0],MSEAT[1]]]),
    hold(34.6, "sitShow", MSEAT[0], MSEAT[1], MSEAT[2]),
    hold(53.2, "sit", MSEAT[0], MSEAT[1], MSEAT[2]),
    hold(58.4, "sitWave", MSEAT[0], MSEAT[1], MSEAT[2] + 0.5),
  ],
};
// time, camera position, look-at, cut
const CAM = [
  [0, [-34,19,26], [0,2,2], 1], [6.4, [-8,4.2,10], [-1,1.2,4.5]],
  [7.0, [4.6,1.9,1.0], [0.4,0.9,4.6], 1], [11.2, [3.9,1.8,0.7], [1.1,1.0,3.4]],
  [11.4, [2.6,1.2,6.4], [0.2,2.9,0], 1], [14.0, [2.2,1.35,6.0], [0.2,3.0,0]],
  [14.2, [-2.4,1.8,4.6], [0.4,1.1,1.6], 1], [17.0, [-1.1,1.7,2.9], [0.0,1.15,0]],
  [17.2, [0.3,1.85,-5.2], [0.0,1.25,-0.4], 1], [20.2, [0.55,1.75,-4.7], [-0.1,1.25,-1.6]],
  [20.4, [1.45,1.8,-0.7], [-1.0,1.2,-3.2], 1], [24.0, [1.35,1.75,-1.1], [-1.1,1.25,-3.5]],
  [24.2, [-1.5,1.8,-0.8], [1.1,1.25,-3.4], 1], [26.0, [-1.45,1.75,-1.2], [1.0,1.3,-3.7]],
  [26.2, [-1.2,1.55,-0.6], [0.1,1.75,-6.5], 1], [29.0, [-0.7,1.6,-1.7], [0.0,1.75,-7]],
  [29.2, [1.7,2.5,-1.4], [-0.4,0.8,-5.4], 1], [34.4, [1.5,2.0,-3.4], [-0.1,1.0,-6.1]],
  [34.6, [-1.25,1.75,-4.2], [0.25,1.15,-6.3], 1], [38.0, [-0.7,1.55,-4.6], [0.15,1.15,-6.3]],
  [38.2, [-0.55,1.75,-6.85], [0.2,0.85,-5.55], 1], [40.4, [-0.12,1.28,-6.18], [0.0,0.9,-5.6]],
  [53.0, [-0.12,1.28,-6.18], [0.0,0.9,-5.6]],
  [53.2, [0.05,1.65,-4.3], [0.0,1.2,-6.45], 1], [58.0, [0.0,1.55,-4.75], [0.0,1.25,-6.45]],
  [58.4, [-0.9,1.9,-1.4], [0.1,1.35,-6.2], 1], [61.0, [-0.2,1.9,-0.6], [0.0,1.4,-6]],
  [61.2, [0.4,2.2,6.0], [0.0,3.2,0], 1], [66.0, [-6,6,15], [1,3.4,0]], [72.0, [-22,12,26], [4,4,0]],
];
const LINES = [
  [0.4, 6.6, "একটি নতুন সকাল", "Novarise Logistics-এর অফিস পরিদর্শন"],
  [7.4, 11.0, "পৌঁছে গেলেন", ""],
  [11.4, 14.2, "NOVARISE LOGISTICS", "Moving with Purpose. Built on Trust."],
  [14.6, 17.4, "স্বাগতম", "ডিজাইন করা কাচের প্রবেশদ্বার"],
  [20.6, 24.0, "অতিথি লাউঞ্জ", "নেভি সোফা, রুট ম্যাপ আর ব্র্যান্ড ওয়ালপেপার"],
  [24.4, 26.0, "টিভি ওয়াল", "উষ্ণ ওক স্ল্যাট আর লুকানো আলো"],
  [26.4, 29.0, "সাইনবোর্ড ওয়াল", "ব্র্যান্ডের মূল পরিচয়"],
  [35.0, 38.4, "ল্যাপটপে পুরো পরিকল্পনা", "কোথায় কী কাজ হয়েছে, এক নজরে"],
  [54.6, 58.2, "অনুমোদিত ✓", "কাজ চমৎকার হয়েছে"],
  [61.6, 71.5, "Moving with Purpose", "Built on Trust"],
];
const FILM = 72;
let story = null, skyKeep = 0;
function startStory(id) {
  stopStory(true);
  stopTour();
  closePanels();
  closeLap();
  finishBuild();
  setSpin(false);
  setSpecial(null);
  fly = null;
  party = 0;
  skyKeep = sky;
  const def = STORIES[id];
  const wet = raining;
  setSky(def && def.sky !== undefined ? def.sky : 0);
  setRain(!!(def && def.rain));
  story = {id:def ? id : null, t:0, slide:-1, fired:false, wet};
  mode = "story";
  orbit.enabled = false;
  tv.scale.setScalar(def ? 1.3 : 1);
  Object.values(actors).forEach(a => { a.first = true; a.phase = 0; a.last = null; });
  document.body.classList.add("tour", "film");
  $("storyBtn").textContent = "■ থামাও";
}
function stopStory(stay) {
  if (!story) return;
  const wet = story.wet;
  story = null;
  closeLap();
  dashOverlay(false);
  tvFeed = false;
  tv.scale.setScalar(1);
  hideCast();
  setRain(wet);
  storyCar.visible = false;
  Object.values(actors).forEach(a => a.first = true);
  document.body.classList.remove("tour", "film");
  $("caption").classList.remove("show");
  $("storyBtn").textContent = "🎬 গল্প";
  if (!stay) { setSky(skyKeep); mode = "walk"; go(0); }
}
$("storyBtn").onclick = () => story ? stopStory() : showStories($("stories").style.display !== "block");

function track(list, t) {
  let seg = list[0];
  for (const s of list) if (s.t0 <= t) seg = s;
  return seg;
}
function driveStoryCar(t) {
  const path = [[-48,8],[-14,8],[-5,7.4],[-1.6,5.4],[1.2,4.65]];
  const curve = driveStoryCar.c ||= new THREE.CatmullRomCurve3(path.map(([x, z]) => V(x, 0, z)), false, "centripetal");
  const u = clamp(t / 7, 0, 1), e = 1 - Math.pow(1 - u, 2.2);
  const p = curve.getPointAt(e), d = curve.getTangentAt(Math.min(e, 0.999));
  storyCar.visible = true;
  storyCar.position.set(p.x, 0, p.z);
  storyCar.rotation.y = Math.atan2(-d.z, d.x);
  const open = (a, b) => clamp((t - a) * 1.6, 0, 1) * (1 - clamp((t - b) * 1.6, 0, 1));
  carDoors[0].rotation.y = -open(8.6, 12.6) * 1.15;
  carDoors[1].rotation.y = -open(8.0, 12.0) * 1.15;
}
function storyFrame(dt) {
  story.t += dt;
  const t = story.t;
  if (story.id) return logisticsFrame(dt);
  if (t >= FILM) { stopStory(true); mode = "walk"; current = 5; mark(-1); setSky(2); party = 12; return; }
  driveStoryCar(t);
  for (const name in SCRIPT) {
    const a = actors[name];
    if (!a) continue;
    const s = track(SCRIPT[name], t);
    if (s.name === "gone") { a.root.visible = false; continue; }
    const k = Math.min(1, dt * 7);
    if (s.pts) {
      const lens = s.pts.slice(1).map((p, i) => Math.hypot(p[0] - s.pts[i][0], p[1] - s.pts[i][1]));
      const total = lens.reduce((x, y) => x + y, 0), u = clamp((t - s.t0) / (s.t1 - s.t0), 0, 1);
      let dist = u * total, i = 0;
      while (i < lens.length - 1 && dist > lens[i]) dist -= lens[i++];
      const f = lens[i] ? dist / lens[i] : 1, A = s.pts[i], B = s.pts[i + 1];
      a.phase = u * total / 0.68 * Math.PI;
      setActor(a, u < 1 ? "walk" : "stand", A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f,
               u < 1 ? HEADING(B[0] - A[0], B[1] - A[1]) : a.root.rotation.y, t, k, dt);
    } else setActor(a, s.name, s.x, s.z, s.face, t, k, dt);
    if (!showPeople) a.root.visible = false;
  }
  // camera
  let i = 0;
  while (i < CAM.length - 1 && CAM[i + 1][0] <= t) i++;
  const A = CAM[i], B = CAM[i + 1];
  if (B && !B[3]) {
    const u = clamp((t - A[0]) / (B[0] - A[0]), 0, 1), e = u * u * (3 - 2 * u);
    lookFrom(V(...A[1]).lerp(V(...B[1]), e), V(...A[2]).lerp(V(...B[2]), e));
  } else lookFrom(V(...A[1]), V(...A[2]));
  camera.rotation.set(pitch, yaw, 0, "YXZ");
  // laptop presentation
  const slide = t >= 40.4 && t < 53 ? Math.min(SHOTS.length - 1, Math.floor((t - 40.4) / 2.5)) : -1;
  if (slide !== story.slide) {
    if (story.slide < 0) openLap(true);
    if (slide >= 0) showSlide(slide); else closeLap();
    story.slide = slide;
  }
  if (t > 60.8 && sky !== 2) setSky(2);
  if (t > 63 && !story.fired) { story.fired = true; party = 9; }
  const line = LINES.find(l => t >= l[0] && t < l[1]), cap = $("caption");
  if (line) { cap.querySelector("b").textContent = line[2]; cap.querySelector("i").textContent = line[3]; }
  cap.classList.toggle("show", !!line);
}

// ---------------- drive the van yourself, or let the drone fly
let special = null, drivecar = null, drone = 0;
const drive = {x:-20, z:11.4, a:0, v:0};
const droneP = new THREE.CatmullRomCurve3([[-30,10,14],[-6,6,12],[16,9,10],[34,16,24],[14,14,40],[0,18,70],[-26,20,46],[-44,14,26]].map(p => V(...p)), true, "centripetal");
const droneT = new THREE.CatmullRomCurve3([[0,2,0],[0,3,0],[0,3,0],[0,2,26],[0,4,46],[0,4,40],[0,2,24],[-8,2,4]].map(p => V(...p)), true, "centripetal");
function setSpecial(name) {
  if (special === name) name = null;
  const was = special;
  special = name;
  $("driveBtn").classList.toggle("on", name === "drive");
  $("droneBtn").classList.toggle("on", name === "drone");
  if (drivecar) drivecar.visible = name === "drive";
  if (name) {
    stopTour(); stopStory(true); closePanels(); fly = null; setSpin(false);
    mode = name; orbit.enabled = false;
    $("pad").style.display = name === "drive" ? "grid" : "none";
    mark(-1);
    if (name === "drive") { drive.v = 0; hint("▲ গতি, ▼ ব্রেক, ◀ ▶ স্টিয়ারিং<br>(বা W A S D)"); }
    else hint("ড্রোন শহর ঘুরে দেখাচ্ছে<br>থামাতে আবার বোতাম চাপো");
  } else if (was && (mode === "drive" || mode === "drone")) { mode = "walk"; go(5); }
}
$("driveBtn").onclick = () => setSpecial("drive");
$("droneBtn").onclick = () => setSpecial("drone");
function specialFrame(dt) {
  if (mode === "drive") {
    drive.v += ((keys.w ? 9 : 0) - (keys.s ? 12 : 0)) * dt;
    drive.v = clamp(drive.v * (1 - 0.35 * dt), -4, 17);
    drive.a += ((keys.a ? 1 : 0) - (keys.d ? 1 : 0)) * dt * 1.5 * clamp(drive.v / 5, -1, 1);
    drive.x = clamp(drive.x + Math.cos(drive.a) * drive.v * dt, -76, 76);
    drive.z = clamp(drive.z - Math.sin(drive.a) * drive.v * dt, 5.6, 20.4);
    drivecar.position.set(drive.x, 0, drive.z);
    drivecar.rotation.y = drive.a;
    const f = V(Math.cos(drive.a), 0, -Math.sin(drive.a));
    const want = V(drive.x, 4.6, drive.z).addScaledVector(f, -10);
    camera.position.lerp(want, Math.min(1, dt * 3));
    camera.lookAt(drive.x + f.x * 5, 1.4, drive.z + f.z * 5);
  } else if (mode === "drone") {
    drone = (drone + dt / 48) % 1;
    camera.position.copy(droneP.getPointAt(drone));
    camera.lookAt(droneT.getPoint(drone));
  }
}

// ---------------- rain
const DROPS = 2600;
const rainPos = new Float32Array(DROPS * 6);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({color:0xbfd6ff, transparent:true, opacity:0.42, depthWrite:false}));
rain.frustumCulled = false;
rain.visible = false;
scene.add(rain);
const drops = Array.from({length:DROPS}, () => [Math.random() * 60 - 30, Math.random() * 18, Math.random() * 40 + 0.9]);
let raining = false;
function rainFrame(dt) {
  rain.visible = raining && !(mode === "orbit" && !VIEWS[current].street);
  if (!rain.visible) return;
  drops.forEach((d, i) => {
    d[1] -= 14 * dt;
    if (d[1] < 0) d[1] += 18;
    const x = d[0] + clamp(camera.position.x, -50, 50), z = d[2] - 0.5;
    rainPos.set([x, d[1], z, x + 0.03, d[1] + 0.42, z], i * 6);
  });
  rainGeo.attributes.position.needsUpdate = true;
}
function setRain(on) {
  raining = on;
  $("rainBtn").classList.toggle("on", raining);
  for (const n of ["Road", "Sidewalk", "Road paint"]) if (mats[n]) { mats[n].roughness = raining ? 0.12 : 0.88; mats[n].metalness = raining && n === "Road" ? 0.55 : 0; }
}
$("rainBtn").onclick = () => { setRain(!raining); hint(raining ? "বৃষ্টি নামল 🌧 (রাতের ভিউতে আরও সুন্দর)" : "আকাশ পরিষ্কার"); };

// ---------------- place labels and bazaar string lights
const PLACES = [["NOVARISE অফিস",0,7.8,0.2],["বাজার",0,5,30],["সেন্ট্রাল মার্কেট",0,13.5,46],["পার্কিং",11,2.4,4.7]];
let labels = true;
const placeTags = PLACES.map(([n, x, y, z]) => {
  const e = document.createElement("div");
  e.className = "tag place";
  e.textContent = n;
  document.body.appendChild(e);
  return {e, v:V(x, y, z)};
});
$("labelBtn").onclick = e => { labels = !labels; e.currentTarget.classList.toggle("on", labels); };
const bulbs = [];
for (const z of [26.4, 29, 32, 35, 38])
  for (let x = -15.5; x <= 15.5; x += 0.62) bulbs.push(V(x, 3.55 - 0.35 * Math.abs(Math.sin(x * 0.8)), z));
const bulbMat = new THREE.PointsMaterial({map:radial("255,214,140"), color:0xffffff, size:0.42, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending});
const bulbPts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(bulbs), bulbMat);
scene.add(bulbPts);

// ---------------- design presets
const texCache = {};
function paper(kind) {
  if (texCache[kind]) return texCache[kind];
  const rnd = seeded();
  const t = canvasTex(PAPERS[kind] ? 1024 : 512, PAPERS[kind] ? 1024 : 512, g => {
    if (PAPERS[kind]) { g.scale(2, 2); return paintWall(g, kind, 512, 512); }
    const fill = c => { g.fillStyle = c; g.fillRect(0, 0, 512, 512); };
    const speck = (n, c, r) => { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(rnd() * 512, rnd() * 512, r, r); };
    if (kind === "marble") { fill("#EDEAE4"); g.strokeStyle = "rgba(130,125,118,.28)"; for (let i = 0; i < 16; i++) { g.lineWidth = rnd() * 2.5 + 0.4; let x = rnd() * 512, y = rnd() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += rnd() * 50 - 12; y += rnd() * 40 - 20; g.lineTo(x, y); } g.stroke(); } }
    if (kind === "plank") { fill("#9C7248"); for (let r = 0; r < 8; r++) { let x = -rnd() * 200; while (x < 512) { const w = 160 + rnd() * 160; g.fillStyle = ["#A67B4E", "#946B43", "#B08558", "#8C643F"][Math.floor(rnd() * 4)]; g.fillRect(x, r * 64 + 1, w - 2, 62); x += w; } } speck(3000, "rgba(60,35,15,.25)", 3); }
    if (kind === "grey") { fill("#A9A9A6"); speck(9000, "#9d9d9a", 3); speck(5000, "#b5b5b2", 3); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.encoding = THREE.sRGBEncoding;
  t.flipY = false;
  t.anisotropy = 8;
  return texCache[kind] = t;
}
const CHOICES = {
  wall:   {t:"ওয়ালপেপার (২১টি)", m:"Linen wallpaper", tex:true, o:Object.keys(PAPERS).map(k => [k === "linen" ? "" : k, PAPERS[k][0], PAPERS[k][1]])},
  floor:  {t:"মেঝে", m:"Beige tile image", tex:true, o:[["", "বেইজ টাইল", "#D6CAB6"], ["marble","সাদা মার্বেল","#EDEAE4"], ["grey","গ্রে","#A9A9A6"], ["plank","কাঠের ফ্লোর","#9C7248"]]},
  sofa:   {t:"সোফা", m:"Navy fabric", o:[["", "নেভি", "#1D2D5A"], ["#1F4D45","সবুজ","#1F4D45"], ["#6B2F36","মেরুন","#6B2F36"], ["#5B5F66","গ্রে","#5B5F66"], ["#8A6A48","ক্যামেল","#8A6A48"]]},
  wood:   {t:"কাঠের রং", m:"Warm oak", o:[["", "ওক", "#A87C50"], ["#9A7A66","স্মোকড","#9A7A66"], ["#6E5446","ওয়ালনাট","#6E5446"], ["#FFF0D2","হালকা","#E7CFA4"]]},
  ceo:    {t:"স্যুট ১", m:"ceo jacket", o:[["", "মেরুন", "#7E1220"], ["#182549","নেভি","#182549"], ["#33363D","চারকোল","#33363D"], ["#101014","কালো","#101014"]]},
  mgr:    {t:"স্যুট ২", m:"manager jacket", o:[["", "নেভি", "#182549"], ["#33363D","চারকোল","#33363D"], ["#101014","কালো","#101014"], ["#4A5568","স্লেট","#4A5568"]]},
};
const DECOR = {slat:"ওক স্ল্যাট", mould:"প্যানেল মোল্ডিং", brandpaper:"ব্র্যান্ড ওয়ালপেপার", art:"রুট ম্যাপ ছবি", halo:"সাইনের ব্যাকলাইট", plant:"গাছ", rug:"কার্পেট", furniture:"ফার্নিচার"};
const THEMES = [
  ["ডিফল্ট", {}],
  ["সাদা ক্লাসিক", {wall:"white", floor:"marble", sofa:"#5B5F66", wood:"#FFF0D2", off:["brandpaper"]}],
  ["নেভি এলিগ্যান্ট", {wall:"navy", floor:"marble", sofa:"#8A6A48", wood:"#6E5446", off:["brandpaper"]}],
  ["উষ্ণ কাঠ", {wall:"damask", floor:"plank", sofa:"#1F4D45"}],
  ["মডার্ন মিনিমাল", {wall:"greige", floor:"grey", off:["mould", "slat", "brandpaper", "rug"]}],
  ["ফ্রেশ সেজ", {wall:"sage", floor:"plank", sofa:"#8A6A48", wood:"#FFF0D2", off:["brandpaper"]}],
];
let design = {off:[]};
const originals = new Map();
function applyDesign(d) {
  for (const key in CHOICES) {
    const c = CHOICES[key], value = d[key] || "";
    const list = key === "ceo" || key === "mgr" ? suitMats[key] : mats[c.m] ? [mats[c.m]] : [];
    for (const m of list) {
      if (!originals.has(m)) originals.set(m, {map:m.map, color:m.color.clone()});
      const o = originals.get(m);
      m.map = value && c.tex ? paper(value) : o.map;
      if (value && c.tex) m.color.setRGB(1, 1, 1);
      else if (value) m.color.set(value).convertSRGBToLinear();
      else m.color.copy(o.color);
    }
  }
  const off = new Set(d.off || []);
  for (const g in groups) groups[g].forEach(m => m.userData.off = off.has(m.userData.tag) || (off.has("furniture") && g === "Furniture"));
  tv.userData.off = off.has("furniture");
  lapScreen.userData.off = off.has("furniture");
  renderer.shadowMap.needsUpdate = true;
}
function markDesign() {
  if ($("dlName")) $("dlName").textContent = PAPERS[design.wall || "linen"][0];
  document.querySelectorAll("[data-key]").forEach(b => b.classList.toggle("on", (design[b.dataset.key] || "") === b.dataset.val));
  document.querySelectorAll("[data-decor]").forEach(b => b.classList.toggle("on", !design.off.includes(b.dataset.decor)));
}
const setDesign = d => { design = {...d, off:[...(d.off || [])]}; applyDesign(design); markDesign(); };
const suitMats = {ceo:[], mgr:[]};
function buildDesignPanel() {
  const box = $("swatches");
  const head = t => { const h = document.createElement("div"); h.className = "sec"; h.textContent = t; box.appendChild(h); };
  const row = () => { const r = document.createElement("div"); r.className = "chips"; box.appendChild(r); return r; };
  const chip = (r, text, fn) => { const b = document.createElement("button"); b.textContent = text; b.onclick = fn; r.appendChild(b); return b; };
  head("এক ক্লিকে পুরো থিম");
  let r = row();
  for (const [name, d] of THEMES) chip(r, name, () => setDesign(d));
  for (const key in CHOICES) {
    const c = CHOICES[key];
    head(c.t);
    r = row();
    r.classList.add(key === "wall" ? "papers" : "dots");
    for (const [val, name, col] of c.o) {
      const b = chip(r, "", () => { design[key] = val; applyDesign(design); markDesign(); });
      b.style.background = col; b.title = name;
      if (key === "wall") { b.dataset.thumb = val || "linen"; b.innerHTML = "<span>" + name + "</span>"; }
      b.dataset.key = key; b.dataset.val = val;
    }
    if (key === "wall") buildDownloadBox(box);
  }
  head("দেওয়াল আর ঘরের সাজ (চাপলে থাকবে / থাকবে না)");
  r = row();
  for (const key in DECOR) {
    const b = chip(r, DECOR[key], () => {
      design.off.includes(key) ? design.off.splice(design.off.indexOf(key), 1) : design.off.push(key);
      applyDesign(design); markDesign();
    });
    b.dataset.decor = key;
  }
  head("আমার পছন্দ");
  r = row();
  chip(r, "💾 সেভ", () => { try { localStorage.novarise = JSON.stringify(design); hint("পছন্দ সেভ হলো"); } catch (e) { hint("এই ব্রাউজারে সেভ করা যাচ্ছে না"); } });
  chip(r, "📂 ফেরাও", () => { try { localStorage.novarise ? setDesign(JSON.parse(localStorage.novarise)) : hint("আগে সেভ করো"); } catch (e) { hint("সেভ পাওয়া যায়নি"); } });
  chip(r, "↺ রিসেট", () => setDesign({}));
  const cmp = chip(r, "👁 ডিফল্ট দেখো (চেপে ধরো)", () => {});
  cmp.onpointerdown = e => { applyDesign({}); cmp.setPointerCapture(e.pointerId); };
  cmp.onpointerup = cmp.onpointercancel = cmp.onlostpointercapture = () => applyDesign(design);
  markDesign();
}

// ---------------- hooks used by the main program
async function extraLoad(sedanTemplate, vanTemplate) {
  buildStoryCar(sedanTemplate);
  drivecar = vanTemplate.clone(true);
  drivecar.visible = false;
  scene.add(drivecar);
  const loader = new THREE.GLTFLoader();
  await Promise.all(Object.entries(PEOPLE_DATA).map(([name, b64]) => new Promise(done => {
    grab(b64).then(buf => loader.parse(buf, "", gltf => { actors[name] = makeActor(unpack(gltf)); done(); }, () => done()), () => done());
  })));
  for (const [name, key] of [["ceo", "ceo"], ["manager", "mgr"]])
    actors[name] && actors[name].root.traverse(o => { if (o.isMesh && (o.material.name === name + " jacket" || o.material.name === name + " trouser")) suitMats[key].push(o.material); });
  buildDesignPanel();
  addFleetTraffic();
}
function extraFrame(dt, t) {
  if (story) storyFrame(dt);
  else idlePeople(t, dt);
  specialFrame(dt);
  ribbonFrame();
  rainFrame(dt);
  bulbMat.opacity = now.night;
  const interiorCut = mode === "orbit" && !VIEWS[current].street;
  bulbPts.visible = now.night > 0.05 && !interiorCut;
  lapScreen.visible = !lapScreen.userData.off;
  const outside = labels && !story && (mode === "drone" || (mode === "orbit" && VIEWS[current].street));
  for (const p of placeTags) { const s = screenXY(p.v); place(p.e, s, outside && s.ok); }
}
const peopleNear = () => Object.values(actors).some(a => a.root.visible && Math.hypot(a.root.position.x, a.root.position.z) < 1.7);
function setPeople(on) {
  showPeople = on;
  for (const id of ["peopleBtn", "peopleBtn2"]) { $(id).classList.toggle("on", on); $(id).textContent = on ? "👤 লোকজন আছে" : "👤 লোকজন নেই"; }
  Object.values(actors).forEach(a => a.first = true);
}
$("peopleBtn").onclick = $("peopleBtn2").onclick = () => setPeople(!showPeople);
{                                           // click a person to get a wave
  const ray = new THREE.Raycaster();
  let down = null;
  renderer.domElement.addEventListener("pointerdown", e => down = [e.clientX, e.clientY]);
  renderer.domElement.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || story || !actors.manager) return;
    ray.setFromCamera({x:e.clientX / innerWidth * 2 - 1, y:1 - e.clientY / innerHeight * 2}, camera);
    const p = actors.manager.root.position;
    if (ray.ray.distanceSqToPoint(V(p.x, 1.1, p.z)) < 0.2) waveUntil = clockT + 3;
  });
}

// =====================================================================================
//  Four 30-second logistics stories + management dashboard
// =====================================================================================
const cast = new THREE.Group();                 // story sets, vehicles and parcels
scene.add(cast);
let C = null;                                   // built on first use

// ---------------- off-screen places: warehouse (x = -170) and port (x = +190)
const WH = -170, PORT = 190;
function buildWarehouse() {
  const g = new THREE.Group();
  g.position.x = WH;
  block(g, 30, 0.2, 18, std("#8D8F93", 0.8), 0, -0.1, 0);
  block(g, 30, 7, 0.2, std("#D8D4CA", 0.9), 0, 3.5, -8);
  block(g, 0.2, 7, 18, std("#C9C5BB", 0.9), -15, 3.5, 0);
  block(g, 12, 1.5, 0.06, std("#1D2D5A", 0.5), 0, 5.4, -7.85);
  const sign = part(g, new THREE.PlaneGeometry(7, 7 * LOGO_LIGHT.userData.h), LOGO_LIGHT, 0, 5.4, -7.8);
  sign.renderOrder = 2;
  for (const x of [-10, -4, 4, 10]) {
    for (const px of [-2.2, 2.2]) block(g, 0.1, 4.2, 0.9, FM.blue, x + px, 2.1, -6.6);
    for (const y of [0.5, 1.9, 3.3]) {
      block(g, 4.5, 0.08, 0.95, FM.gold, x, y, -6.6);
      for (let i = -3; i <= 3; i += 1.5) { const b = parcel(0.75 + ((i + x) % 3) * 0.08, (i + x + y) % 5 < 1); b.position.set(x + i * 0.95, y + 0.34, -6.6); g.add(b); }
    }
  }
  for (const x of [-8, 0, 8]) block(g, 3.5, 0.08, 0.4, FM.lamp, x, 6.4, -1);
  const l = new THREE.PointLight(0xfff2dd, 0.7, 30, 1.2);
  l.position.set(0, 5.5, 1);
  g.add(l);
  cast.add(g);
  const belt = new THREE.Group();
  belt.position.x = WH;
  block(belt, 18, 0.12, 1.1, FM.dark, 0, 0.82, 0);
  for (const s of [-0.58, 0.58]) block(belt, 18, 0.1, 0.06, FM.metal, 0, 0.92, s);
  for (let x = -8.5; x <= 8.5; x += 2.4) block(belt, 0.1, 0.8, 0.9, FM.metal, x, 0.4, 0);
  for (const s of [-0.75, 0.75]) block(belt, 0.14, 1.9, 0.14, FM.navy, 1.2, 0.95, s);
  block(belt, 0.4, 0.2, 1.65, FM.navy, 1.2, 1.98, 0);
  const scan = block(belt, 0.03, 0.9, 1.3, new THREE.MeshBasicMaterial({color:0x4dffa0, transparent:true, opacity:0.25, depthWrite:false}), 1.2, 1.35, 0);
  cast.add(belt);
  return {room:g, belt, scan};
}
function buildPort() {
  const g = new THREE.Group();
  g.position.x = PORT;
  block(g, 70, 0.4, 26, std("#77797D", 0.9), 0, -0.3, 6);
  block(g, 90, 0.2, 34, std("#1F5272", 0.12, 0.6), 0, -0.7, -24);
  const ship = new THREE.Group();
  ship.position.set(-2, 0, -13);
  profile(ship, [[-18,-0.6],[17,-0.6],[21,3.2],[-18,3.2]], 8, std("#14213F", 0.5), 0.3);
  block(ship, 38, 0.4, 8.1, std("#A2342E", 0.6), 1, 0, 0);
  block(ship, 4, 4.5, 6, FM.white, -15.5, 5.4, 0);
  const col = ["#B4393B", "#2E5C9A", "#2F7D57", "#D39A2A", "#8D8A83"];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    if ((i + j * 2 + k) % 7 === 3) continue;
    block(ship, 3.8, 1.6, 2.5, std(col[(i * 3 + j + k * 2) % 5], 0.7), -10 + i * 4, 4.05 + k * 1.65, -1.4 + j * 2.8);
  }
  g.add(ship);
  for (let i = 0; i < 12; i++) block(g, 5, 2, 2.2, std(col[i % 5], 0.7), -22 + (i % 6) * 5.4, 0.9 + (i > 5 ? 2.05 : 0), 15);
  const yellow = std("#E0A21E", 0.5, 0.3);
  for (const x of [-7, 7]) for (const z of [-4.5, 5]) block(g, 0.5, 13, 0.5, yellow, x, 6.4, z);
  for (const x of [-7, 7]) block(g, 0.6, 0.6, 26, yellow, x, 13, -7);
  block(g, 15, 0.6, 0.6, yellow, 0, 13.2, 5);
  const trolley = block(g, 2.4, 0.6, 1.6, FM.dark, 0, 12.6, 0);
  const cable = block(g, 0.07, 1, 0.07, FM.dark, 0, 10, 0);
  const load = container(6.8);
  g.add(load);
  cast.add(g);
  return {g, trolley, cable, load};
}
function forklift() {
  const g = new THREE.Group();
  block(g, 1.5, 0.7, 1.1, FM.gold, 0, 0.6, 0);
  for (const s of [-0.5, 0.5]) block(g, 0.08, 1.2, 0.08, FM.dark, -0.3, 1.55, s);
  block(g, 0.8, 0.08, 1.1, FM.dark, -0.3, 2.15, 0);
  for (const s of [-0.4, 0.4]) block(g, 0.1, 2.2, 0.1, FM.dark, 0.85, 1.2, s);
  const forks = new THREE.Group();
  for (const s of [-0.3, 0.3]) block(forks, 1.0, 0.06, 0.12, FM.dark, 1.4, 0, s);
  block(forks, 1.0, 0.1, 1.0, FM.box, 1.4, 0.08, 0);
  for (const [x, z] of [[1.2,-0.22],[1.2,0.24],[1.65,0]]) { const b = parcel(0.45); b.position.set(x, 0.3, z); forks.add(b); }
  g.add(forks);
  for (const x of [-0.5, 0.5]) axle(g, x, 0.55, 0.28);
  return {g, forks};
}

function buildCast() {
  const veh = kind => { const v = FLEET[kind](); cast.add(v.g); return v; };
  const man = (shirt, cap) => { const w = worker(shirt, cap); cast.add(w.g); return w; };
  C = {
    wh:buildWarehouse(), port:buildPort(), fork:forklift(),
    minivan:veh("minivan"), truck:veh("truck"), trailer:veh("trailer"), bare:(() => { const v = FLEET.trailer(true); cast.add(v.g); return v; })(),
    bike:veh("bike"), reefer:veh("reefer"),
    courier:man(), helper:man(), shop:man("#7A5340", false), client:man("#EDEAE2", false),
    box:parcel(0.46, true), box2:parcel(0.46, false), flow:[],
    umbrella:new THREE.Group(),
  };
  cast.add(C.fork.g, C.box, C.box2, C.umbrella);
  part(C.umbrella, new THREE.ConeGeometry(0.75, 0.3, 14, 1, true), new THREE.MeshStandardMaterial({color:linC("#8E1420"), side:THREE.DoubleSide, roughness:0.5}), 0, 2.15, 0);
  block(C.umbrella, 0.03, 1.0, 0.03, FM.dark, 0, 1.6, 0);
  for (let i = 0; i < 6; i++) { const b = parcel(0.55, i === 0); cast.add(b); C.flow.push(b); }
}

// ---------------- helpers
function along(keys, t) {                       // keys: [time, x, z]
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const [t0, x0, z0] = keys[i], [t1, x1, z1] = keys[i + 1];
  let u = clamp((t - t0) / (t1 - t0 || 1), 0, 1);
  u = u * u * (3 - 2 * u);
  return {x:x0 + (x1 - x0) * u, z:z0 + (z1 - z0) * u, dx:x1 - x0, dz:z1 - z0, moving:t > t0 && t < t1 && (x1 !== x0 || z1 !== z0),
          dist:Math.hypot(x1 - x0, z1 - z0) * u};
}
function putVehicle(v, x, z, heading, y) {
  v.g.visible = true;
  v.g.position.set(x, y ?? GROUND, z);
  v.g.rotation.y = heading || 0;
  if (v.rider) v.rider.visible = showPeople;
}
function putMan(w, keys, t, idle, face, carry) {
  const a = along(keys, t);
  w.g.visible = showPeople;
  w.g.position.set(a.x, 0, a.z);
  w.g.rotation.y = a.moving ? Math.atan2(a.dx, a.dz) : face ?? w.g.rotation.y;
  workerPose(w, a.moving ? (carry ? "carrywalk" : "walk") : idle || "stand", a.moving ? a.dist / 0.34 : t * 2);
  return a;
}
function carryBox(box, w) {                     // parcel held in front of the chest
  box.visible = showPeople;
  box.position.set(w.g.position.x + Math.sin(w.g.rotation.y) * 0.42, 1.12, w.g.position.z + Math.cos(w.g.rotation.y) * 0.42);
  box.rotation.y = w.g.rotation.y;
}
function shots(list, t) {                       // [time, position, target, cut]
  let i = 0;
  while (i < list.length - 1 && list[i + 1][0] <= t) i++;
  const A = list[i], B = list[i + 1];
  if (B && !B[3]) {
    const u = clamp((t - A[0]) / (B[0] - A[0]), 0, 1), e = u * u * (3 - 2 * u);
    lookFrom(V(...A[1]).lerp(V(...B[1]), e), V(...A[2]).lerp(V(...B[2]), e));
  } else lookFrom(V(...A[1]), V(...A[2]));
}
const chase = (x, z, off, aim) => lookFrom(V(x + off[0], off[1], z + off[2]), V(x + (aim ? aim[0] : 0), aim ? aim[1] : 1.3, z + (aim ? aim[2] : 0)));
const hideCast = () => {
  if (!C) return;
  cast.children.forEach(o => o.visible = false);
  C.umbrella.visible = false;
};
const officeSeats = (t, dt, k, look) => {
  if (!actors.ceo) return;
  setActor(actors.ceo, "sit", CSEAT[0], CSEAT[1], look ? CSEAT[3] : CSEAT[2], t, k, dt);
  setActor(actors.manager, look && t % 9 > 3 ? "sitShow" : "sit", MSEAT[0], MSEAT[1], look ? MSEAT[3] : MSEAT[2], t, k, dt);
};

// ---------------- dashboard (sample figures)
const dashCanvas = $("dashCanvas"), dg = dashCanvas.getContext("2d");
const HUBS = [["Jeddah",150,300],["Makkah",235,335],["Madinah",250,190],["Riyadh",560,250],["Dammam",705,205],["Taif",285,355],["Abha",345,455],["Tabuk",140,80]];
const ROUTES = [[0,3,"#D39A2A"],[3,4,"#4FB7FF"],[0,2,"#7BE0A0"],[0,6,"#FF8D7A"],[2,7,"#C9A6FF"],[0,1,"#D39A2A"],[3,6,"#4FB7FF"]];
function txt(s, x, y, size, colour, weight, align) {
  dg.fillStyle = colour || "#F8F7F3";
  dg.font = (weight || 500) + " " + size + "px Poppins,'Hind Siliguri','Nirmala UI',sans-serif";
  dg.textAlign = align || "left";
  dg.fillText(s, x, y);
}
function card(x, y, w, h) {
  dg.fillStyle = "#17254a"; dg.strokeStyle = "#D39A2A44"; dg.lineWidth = 1.5;
  dg.beginPath();
  dg.moveTo(x + 14, y); dg.arcTo(x + w, y, x + w, y + h, 14); dg.arcTo(x + w, y + h, x, y + h, 14); dg.arcTo(x, y + h, x, y, 14); dg.arcTo(x, y, x + w, y, 14);
  dg.fill(); dg.stroke();
}
function routeAt(r, u) {
  const a = HUBS[r[0]], b = HUBS[r[1]];
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u - Math.sin(Math.PI * u) * 45];
}
function drawDash(t) {
  const grow = clamp(t / 2.5, 0, 1), focus = t > 11;
  dg.fillStyle = "#0d1733"; dg.fillRect(0, 0, 1280, 720);
  txt("NOVARISE LOGISTICS  •  অপারেশন ড্যাশবোর্ড", 30, 48, 27, "#F8F7F3", 600);
  txt("ডেমো ডেটা (নমুনা সংখ্যা)", 1250, 46, 18, "#FFB86B", 600, "right");
  [["গুদামে", 38, "#4FB7FF"], ["পথে", 64, "#D39A2A"], ["পৌঁছে গেছে", 127, "#7BE0A0"], ["সময়মতো", 96, "#C9A6FF", "%"]].forEach(([n, v, c, u], i) => {
    const x = 30 + i * 310;
    card(x, 70, 290, 110);
    txt(n, x + 20, 106, 19, "#b9c4e4");
    txt(Math.round(v * grow) + (u || ""), x + 20, 162, 46, c, 600);
  });
  card(30, 200, 810, 495);
  txt("লাইভ রুট: কোন গাড়ি কোথায়", 52, 236, 20, "#FFE2A6", 600);
  dg.save();
  dg.translate(30, 195);
  for (const r of ROUTES) {
    dg.strokeStyle = r[2] + "88"; dg.lineWidth = 2.5; dg.setLineDash([8, 7]); dg.lineDashOffset = -t * 18;
    dg.beginPath();
    for (let u = 0; u <= 1.001; u += 0.05) dg.lineTo(...routeAt(r, u));
    dg.stroke();
  }
  dg.setLineDash([]);
  HUBS.forEach(([n, x, y]) => { dg.fillStyle = "#F8F7F3"; dg.beginPath(); dg.arc(x, y, 6, 0, 7); dg.fill(); txt(n, x + 10, y - 9, 14, "#d7ddf0"); });
  ROUTES.forEach((r, i) => {
    const [x, y] = routeAt(r, (t * (0.05 + i * 0.006) + i * 0.23) % 1);
    dg.fillStyle = r[2]; dg.fillRect(x - 11, y - 7, 15, 13); dg.fillRect(x + 5, y - 3, 7, 9);
    dg.fillStyle = "#0d1733"; for (const k of [-7, 6]) { dg.beginPath(); dg.arc(x + k, y + 8, 3, 0, 7); dg.fill(); }
  });
  if (focus) {
    const [x, y] = routeAt(ROUTES[0], (t * 0.05) % 1), pulse = 18 + 7 * Math.sin(t * 6);
    dg.strokeStyle = "#fff"; dg.lineWidth = 3; dg.beginPath(); dg.arc(x, y, pulse, 0, 7); dg.stroke();
    dg.fillStyle = "#F8F7F3"; dg.fillRect(x - 100, y - 100, 220, 62);
    txt("গাড়ি NV-07  •  পথে", x - 88, y - 75, 17, "#1D2D5A", 600);
    txt("Jeddah → Riyadh, আজই পৌঁছাবে", x - 88, y - 51, 13, "#1D2D5A");
  }
  dg.restore();
  card(860, 200, 390, 250);
  txt("সাপ্তাহিক ডেলিভারি", 880, 236, 19, "#FFE2A6", 600);
  ["শনি","রবি","সোম","মঙ্গল","বুধ","বৃহঃ","শুক্র"].forEach((d, i) => {
    const h = [92,118,105,141,133,158,74][i] * clamp(t / 3 - i * 0.12, 0, 1), x = 884 + i * 51;
    dg.fillStyle = i === 5 ? "#D39A2A" : "#4C6FC2"; dg.fillRect(x, 420 - h, 30, h);
    txt(d, x + 15, 440, 13, "#b9c4e4", 500, "center");
  });
  card(860, 465, 390, 230);
  txt("আজকের কাজের অবস্থা", 880, 500, 19, "#FFE2A6", 600);
  let a = -Math.PI / 2;
  [[0.55,"#7BE0A0","সম্পন্ন"],[0.28,"#D39A2A","চলছে"],[0.17,"#4FB7FF","অপেক্ষায়"]].forEach(([v, c, n], i) => {
    const b = a + v * Math.PI * 2 * grow;
    dg.strokeStyle = c; dg.lineWidth = 30; dg.beginPath(); dg.arc(968, 598, 62, a, b); dg.stroke();
    a = b;
    dg.fillStyle = c; dg.fillRect(1070, 548 + i * 44, 16, 16);
    txt(n + "  " + Math.round(v * 100) + "%", 1096, 563 + i * 44, 17);
  });
}
function drawAlert(t) {
  dg.fillStyle = "#0d1733"; dg.fillRect(0, 0, 1280, 720);
  dg.fillStyle = Math.sin(t * 7) > 0 ? "#E5533D" : "#8E1420"; dg.fillRect(0, 0, 1280, 120);
  txt("জরুরি অর্ডার", 640, 82, 62, "#fff", 700, "center");
  txt("ওষুধের পার্সেল  •  আজ রাতেই পৌঁছাতে হবে", 640, 270, 44, "#F8F7F3", 600, "center");
  txt("কাছের রাইডার নিযুক্ত করা হলো ✓", 640, 390, 40, "#7BE0A0", 600, "center");
  txt("বাকি সময়  " + Math.max(0, 25 - Math.floor(t)) + " মিনিট", 640, 520, 54, "#FFE2A6", 700, "center");
  txt("ডেমো", 1250, 690, 22, "#FFB86B", 600, "right");
}
let tvFeed = false;                              // true: the office TV shows the dashboard canvas
function dashOverlay(on, zoom) {
  const d = $("dash");
  d.classList.toggle("show", on);
  d.firstElementChild.style.transform = zoom ? "scale(" + (1 + zoom * 2.4) + ")" : "";
}

// ---------------- the four stories
const STORIES = {
  parcel:{name:"একটি পার্সেলের যাত্রা", icon:"📦", clear:9.5,
    lines:[[0.4,4,"একটি পার্সেলের যাত্রা","দোকান থেকে গ্রাহকের হাতে"],[4.2,7.8,"পিকআপ","দোকান থেকে পার্সেল বুঝে নেওয়া"],[8.4,15.6,"গুদামে বাছাই","স্ক্যান হলো, ঠিকানা অনুযায়ী আলাদা"],[16.4,22.6,"পথে","কোম্পানির গাড়িতে গন্তব্যের দিকে"],[26.4,30,"পৌঁছে গেছে ✓","Moving with Purpose. Built on Trust."]],
    frame(t) {
      if (t < 8) {
        const v = along([[0,-34,6.4],[3,-10,6.4],[7.3,-10,6.4],[8,-6,6.4]], t);
        putVehicle(C.minivan, v.x, v.z, 0);
        putMan(C.shop, [[0,-10.7,0.9],[8,-10.7,0.9]], t, t < 4.2 ? "carry" : "stand", 0.35);
        putMan(C.courier, [[0,-9.4,5.2],[2.8,-9.4,5.2],[4.0,-10.2,1.6],[4.8,-10.2,1.6],[6.8,-11.6,5.4],[8,-11.6,5.4]], t, t > 4 && t < 4.8 ? "carry" : "stand", Math.PI, t > 4.8);
        if (t < 3) C.courier.g.visible = false;
        if (t < 4.2) carryBox(C.box, C.shop); else if (t < 6.8) carryBox(C.box, C.courier);
        shots([[0,[-1,5,12],[-14,0.8,5]],[3,[-8.1,2.1,2.3],[-10.8,1.0,3.0]],[8,[-8.3,2.1,2.9],[-11.4,1.0,4.2]]], t);
      } else if (t < 16) {
        const s = t - 8;
        C.wh.room.visible = C.wh.belt.visible = true;
        C.flow.forEach((b, i) => { b.visible = true; b.position.set(WH - 4 + ((s * 0.85 + 3.4 - i * 1.75 + 21) % 12) - 2, 1.08, 0); });
        C.wh.scan.material.opacity = Math.abs(C.flow[0].position.x - WH - 1.2) < 0.45 ? 0.75 : 0.18;
        putMan(C.courier, [[8,WH-1.2,-1.25],[16,WH-1.2,-1.25]], t, "carry", 0);
        putMan(C.helper, [[8,WH+3.4,1.3],[16,WH+3.4,1.3]], t, "stand", Math.PI);
        const x = clamp(C.flow[0].position.x, WH - 3, WH + 4);
        shots([[8,[WH-9,5.5,9],[WH,1.5,-3]],[11,[x-2.6,2.5,3.6],[x+0.6,1.1,0]],[16,[x-1.4,2.2,3.2],[x+0.8,1.1,0]]], t);
      } else if (t < 23) {
        const x = -30 + (t - 16) * 7.2;
        putVehicle(C.minivan, x, 8.0, 0);
        t < 19.5 ? chase(x, 8, [-7.5,2.7,3.6], [3,1.2,0]) : chase(x, 8, [6.5,1.9,5.2], [-0.5,1.2,0]);
      } else {
        const v = along([[23,-4,6.4],[25.4,10,6.4],[30,10,6.4]], t);
        putVehicle(C.minivan, v.x, v.z, 0);
        putMan(C.client, [[23,10.9,0.9],[30,10.9,0.9]], t, t > 27.6 ? "carry" : "stand", -0.2);
        putMan(C.courier, [[23,8.6,5.4],[25.6,8.6,5.4],[27.6,10.5,1.7],[30,10.5,1.7]], t, t > 27.6 ? "wave" : "stand", 0.2, true);
        if (t < 25.5) C.courier.g.visible = false; else if (t < 27.8) carryBox(C.box, C.courier); else carryBox(C.box, C.client);
        shots([[23,[17,4,9],[8,1,4]],[25.6,[13.2,2.2,2.9],[10,1.1,2.8]],[30,[12.6,1.85,3.1],[10.4,1.2,1.4]]], t);
      }
    }},
  port:{name:"বন্দর থেকে দোকান", icon:"🚢", clear:12.5,
    lines:[[0.4,5,"বন্দর থেকে দোকান","বড় চালানের পুরো পথ"],[5.4,9.6,"কন্টেইনার খালাস","জাহাজ থেকে সরাসরি আমাদের ট্রেলারে"],[10.6,17.4,"মহাসড়কে","নিরাপদে শহরের পথে"],[18.4,23.6,"গুদামে নামানো","ফর্কলিফটে তাকে তাকে সাজানো"],[25,30,"দোকানে পৌঁছাল ✓","পাইকারি বাজার পর্যন্ত"]],
    frame(t) {
      if (t < 10) {
        const P = C.port;
        P.g.visible = true;
        const z = along([[0,0,-13],[2,0,-13],[5.5,0,0],[10,0,0]], t).z;
        const y = t < 2 ? 7 : t < 5.5 ? 8.6 : 8.6 - clamp((t - 5.5) / 3, 0, 1) * (8.6 - 2.19);
        P.load.visible = true;
        P.load.position.set(0, y, z);
        P.trolley.position.z = z;
        P.cable.position.set(0, (12.4 + y + 1.3) / 2, z);
        P.cable.scale.y = Math.max(0.1, 12.4 - y - 1.3);
        putVehicle(C.bare, PORT + 1.5, 0, 0);
        putMan(C.helper, [[0,PORT-5,3.4],[10,PORT-5,3.4]], t, t > 8.8 ? "wave" : "stand", 2.2);
        shots([[0,[PORT-34,17,30],[PORT,4,-8]],[5,[PORT-16,9,17],[PORT,5,-2]],[10,[PORT+13,4.4,11],[PORT-1,2.4,0]]], t);
      } else if (t < 18) {
        const x = -40 + (t - 10) * 7.6;
        putVehicle(C.trailer, x, 11.4, 0);
        t < 14 ? chase(x, 11.4, [-13,7,9], [3,1,0]) : chase(x, 11.4, [9,2.3,6.5], [-1,1.8,0]);
      } else if (t < 24) {
        C.wh.room.visible = true;
        putVehicle(C.bare, WH + 10, 2.2, Math.PI, 0);
        const f = along([[18,WH+4,2],[19,WH+4,2],[22,WH-3,-2.5],[23.2,WH-4,-4.2],[24,WH-4,-4.2]], t);
        C.fork.g.visible = true;
        C.fork.g.position.set(f.x, 0, f.z);
        C.fork.g.rotation.y = Math.atan2(-(f.dz || -1), f.dx || -0.01);
        C.fork.forks.position.y = 0.15 + clamp((t - 22.6) / 1.3, 0, 1) * 1.7;
        putMan(C.helper, [[18,WH+1,-2],[24,WH+1,-2]], t, "stand", 0.4);
        shots([[18,[WH+7,5,10],[WH,1,-2]],[24,[WH+1,3.2,5.5],[WH-3,1.5,-4]]], t);
      } else {
        const v = along([[24,24,19.4],[26.4,2,19.4],[30,2,19.4]], t);
        putVehicle(C.truck, v.x, v.z, Math.PI);
        if (t > 26.4) {
          putMan(C.courier, [[26.4,4.6,20.6],[28.8,1.2,23.6],[30,1.2,23.6]], t, "carry", 0, true);
          carryBox(C.box, C.courier);
          putMan(C.helper, [[26.4,2.6,21],[27,4,21],[29.4,-0.4,23.8],[30,-0.4,23.8]], t, "carry", 0, true);
          carryBox(C.box2, C.helper);
        }
        putMan(C.shop, [[24,0.4,24.6],[30,0.4,24.6]], t, "wave", Math.PI);
        shots([[24,[-10,6,12],[6,1.5,21]],[30,[-5,3.4,15],[1.6,1.4,22]]], t);
      }
    }},
  rain:{name:"বৃষ্টির রাতে জরুরি ডেলিভারি", icon:"🌧", clear:9.5, sky:2, rain:true,
    lines:[[0.4,5.6,"রাত ৯টা, ঝুম বৃষ্টি","অফিসে জরুরি অর্ডার এলো"],[6.4,12,"সাথে সাথে রওনা","আবহাওয়া যেমনই হোক"],[13,20,"পথে","অফিস থেকে লাইভ নজরে"],[24.6,30,"সময়ের আগেই পৌঁছাল ✓","Built on Trust."]],
    frame(t, dt, k) {
      const ride = showPeople ? C.bike : C.minivan;
      tvFeed = t < 6;
      if (t < 6) {
        drawAlert(t);
        officeSeats(t, dt, k, true);
        shots([[0,[-1.3,2.0,-6.6],[1.2,1.4,-4.2]],[2.6,[-0.9,1.95,-6.0],[1.9,1.85,-3.6]],[6,[0.0,1.9,-5.0],[1.9,1.9,-3.6]]], t);
        return;
      }
      if (t < 22) {
        const x = along([[6,0,6.6],[7.4,0,6.6],[9,5,8]], t).x;
        const u = t < 9 ? x : 5 + (t - 9) * 7;
        const z = t < 9 ? along([[6,0,6.6],[7.4,0,6.6],[9,5,8]], t).z : 8;
        const w = t < 14 ? u : u - 100;               // cut to the far end of the street
        putVehicle(ride, w, z, 0);
        if (t < 10) chase(w, z, [4.5,1.8,4.2], [0,1.1,0]);
        else if (t < 14) chase(w, z, [-6,2.4,2.4], [3,1,0]);
        else if (t < 18) chase(w, z, [8,1.2,3.4], [0,1.1,0]);
        else chase(w, z, [-4,5.5,8], [3,0.8,0]);
      } else {
        const v = along([[22,-30,6.4],[24.4,-10,6.4],[30,-10,6.4]], t);
        putVehicle(ride, v.x, v.z, 0);
        if (showPeople && t > 24.4) C.bike.rider.visible = false;
        putMan(C.client, [[22,-10.8,1.0],[30,-10.8,1.0]], t, t > 27 ? "carry" : "stand", 0.25);
        C.umbrella.visible = showPeople;
        C.umbrella.position.set(-11.1, 0, 1.0);
        if (t > 24.6) {
          putMan(C.courier, [[24.6,-9.6,5.2],[27,-10.6,1.8],[30,-10.6,1.8]], t, t > 27.2 ? "stand" : "carry", Math.PI, true);
          t < 27.2 ? carryBox(C.box, C.courier) : carryBox(C.box, C.client);
        }
        shots([[22,[-2,4,10],[-12,1,5]],[25,[-6,2.4,3.0],[-10.4,1.1,3.2]],[30,[-7.6,2.0,3.6],[-10.8,1.3,1.4]]], t);
      }
    }},
  dash:{name:"ম্যানেজমেন্ট ড্যাশবোর্ড ও লাইভ ট্র্যাকিং", icon:"📊", clear:9.5,
    lines:[[0.4,4.6,"আজকের কাজের হিসাব","বড় ডিসপ্লেতে পুরো অপারেশন"],[22.6,26.5,"ম্যাপ থেকে রাস্তায়","গাড়ি NV-07, লাইভ"],[26.8,30,"সব কিছু নজরে ✓","Moving with Purpose. Built on Trust."]],
    frame(t, dt, k) {
      tvFeed = t < 22;
      if (t < 22) {
        drawDash(Math.max(0, t - 1.5));
        officeSeats(t, dt, k, true);
        dashOverlay(t >= 5 && t < 22, t > 20 ? Math.pow((t - 20) / 2, 2) : 0);
        if (t < 20) shots([[0,[-1.4,2.2,-7],[0.9,1.3,-4.8]],[2.4,[-0.6,2.0,-6.9],[1.5,1.6,-4.0]],[5,[0.1,1.9,-5.2],[1.9,1.9,-3.6]]], t);
        return;
      }
      dashOverlay(false);
      const x = -32 + (t - 22) * 7;
      putVehicle(C.truck, x, 8.0, 0);
      const u = clamp((t - 22) / 3.4, 0, 1), e = u * u * (3 - 2 * u);
      lookFrom(V(x - 0.1 - 9 * e, 75 - 71.4 * e, 8.5 + 7 * e), V(x + 2 * e, 1.5 * e, 8));
    }},
};
function logisticsFrame(dt) {
  const def = STORIES[story.id], t = story.t;
  if (t >= (def.dur || 30)) { stopStory(); showStories(true); return; }
  if (!C) buildCast();
  hideCast();
  Object.values(actors).forEach(a => a.root.visible = false);
  def.frame(t, dt, Math.min(1, dt * 7));
  if (!showPeople) Object.values(actors).forEach(a => a.root.visible = false);
  camera.rotation.set(pitch, yaw, 0, "YXZ");
  const line = def.lines.find(l => t >= l[0] && t < l[1]), cap = $("caption");
  if (line) { cap.querySelector("b").textContent = line[2]; cap.querySelector("i").textContent = line[3]; }
  cap.classList.toggle("show", !!line);
}
function showStories(open) {
  if (open) { closePanels(); $("stories").style.display = "block"; }
  else $("stories").style.display = "none";
}
{
  const list = $("storyList");
  const add = (icon, name, time, fn) => {
    const b = document.createElement("button");
    b.innerHTML = "<span>" + icon + "</span>" + name + "<i>" + time + "</i>";
    b.onclick = () => { showStories(false); fn(); };
    list.appendChild(b);
  };
  for (const id in STORIES) add(STORIES[id].icon, STORIES[id].name, "৩০ সে.", () => startStory(id));
  add("🏢", "অফিস পরিদর্শন", "৭২ সে.", () => startStory());
}

// =====================================================================================
//  MASTER version: Umluj-centred city map, tracking, showroom, quote, brand kit,
//  two more films and synthesised sound
// =====================================================================================
const ADDRESS = "H7X9+X6R, Harmalah Bin Al Waleed St, Al Ajwad District, Jeddah 23466, Kingdom of Saudi Arabia";

// ---------------- extra interface (added from script so the Final version stays as it is)
document.head.insertAdjacentHTML("beforeend", `<style>
  #master{position:fixed;right:16px;top:70px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;padding:6px;border-radius:26px;max-width:min(900px,calc(100vw - 170px))}
  .clean #master,.clean button.city{display:none!important}
  #master button{padding:6px 11px;font-size:12.5px}
  .panel{top:122px;z-index:3}
  #tools,#master{z-index:3}
  @media (min-width:861px){#tools{max-width:calc(100vw - 250px)}#tools>button{padding:8px 9px}}
  #netPanel,#trackPanel,#shopPanel,#quotePanel,#kitPanel,#wherePanel{width:min(330px,92vw);max-height:calc(100vh - 210px);overflow-y:auto}
  .panel input[type=text],.panel input[type=number],#quotePanel select,#quotePanel textarea{width:100%;font:inherit;font-size:13px;padding:6px 9px;border-radius:9px;border:1px solid #ffffff44;background:#101a38;color:#fff}
  #quotePanel label{display:block;font-size:12px;margin-top:6px}
  .step{display:flex;gap:8px;align-items:center;font-size:12.5px;margin:5px 0;opacity:.45}.step.done{opacity:1}.step b{width:18px;height:18px;border-radius:50%;background:#ffffff22;display:inline-block;text-align:center;font-size:11px;line-height:18px}.step.done b{background:var(--gold);color:#101a38}
  button.city{position:fixed;transform:translate(-50%,-100%);display:none;padding:2px 9px;font-size:12px;background:#152347ee;border:1px solid #D39A2A99;border-radius:8px;white-space:nowrap}
  button.city.home{background:var(--gold);color:#101a38;font-weight:700;font-size:14px}
  .set #mapbox,.set #pad,.set .spot,.set #hint,.set #nav{display:none!important}
  .film #master button:not(#soundBtn):not([data-lang]){display:none}
  #title{position:fixed;left:0;right:0;bottom:9%;text-align:center;pointer-events:none;opacity:0;transition:opacity .7s;z-index:4;text-shadow:0 4px 26px #000c}
  #title.show{opacity:1}#title b{display:block;font-size:clamp(38px,8vw,92px);letter-spacing:.14em;color:#fff;font-weight:700}#title i{display:block;font-style:normal;font-size:clamp(14px,2.2vw,22px);color:#FFE2A6;margin-top:6px}
  #backBtn{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:none;background:var(--gold);color:#101a38;border-color:var(--gold);font-weight:600}
  .set #backBtn{display:block}
  @media (max-width:860px){#master{top:150px;right:8px;max-width:96vw}.panel{top:230px}}
</style>`);
document.body.insertAdjacentHTML("beforeend", `
<div id="master" class="glass">
  <button id="netBtn" class="gold">🗺 শহরের ম্যাপ</button><button id="trackBtn">📍 পার্সেল ট্র্যাক</button><button id="shopBtn">🚚 গাড়ি ও সার্ভিস</button>
  <button id="quoteBtn">🧾 কোটেশন</button><button id="kitBtn">👔 ব্র্যান্ড কিট</button><button id="whereBtn">📌 ঠিকানা</button><button id="soundBtn">🔇 সাউন্ড</button>
  <span class="seg"><button data-lang="bn" class="on">বাং</button><button data-lang="en">EN</button><button data-lang="ar">ع</button></span>
</div>
<div id="netPanel" class="panel glass"><h3>জেদ্দা থেকে আশেপাশের শহর</h3><div id="netInfo">শহরের নামে চাপ দিন।</div><p style="font-size:11px;opacity:.7;margin-top:8px">ম্যাপটি নকশা আকারে। দূরত্ব সরল রেখায় আনুমানিক, সড়কপথে বেশি হবে।</p><div class="chips"><button id="netNear" class="on">আশেপাশে</button><button id="netAll">পুরো সৌদি</button><button class="close">বন্ধ করুন</button></div></div>
<div id="trackPanel" class="panel glass"><h3>পার্সেল ট্র্যাক করুন (ডেমো)</h3><input type="text" id="trackNo" value="NV-2026-007" maxlength="20"><div class="chips"><button id="trackGo" class="on">খুঁজুন</button><button class="close">বন্ধ করুন</button></div><div id="trackInfo"></div></div>
<div id="shopPanel" class="panel glass"><h3>গাড়ি ও সার্ভিস</h3><div class="chips" id="shopList"></div><div id="shopInfo"></div><div class="chips"><button class="close">বন্ধ করুন</button></div></div>
<div id="quotePanel" class="panel glass"><h3>কোটেশন অনুরোধ</h3>
  <label>কোথা থেকে<select id="qFrom"></select></label><label>কোথায়<select id="qTo"></select></label>
  <label>মালের ধরন<select id="qKind"><option value="doc">কাগজ / ছোট পার্সেল</option><option value="gen" selected>সাধারণ মাল</option><option value="cold">ঠান্ডায় রাখার পণ্য</option><option value="box">কন্টেইনার</option></select></label>
  <label>ওজন (কেজি)<input type="number" id="qKg" value="250" min="1"></label>
  <div id="qOut" style="font-size:12.5px;margin-top:8px;color:#FFE2A6"></div>
  <textarea id="qText" rows="7" readonly dir="auto"></textarea>
  <div class="chips"><button id="qCopy" class="on">লেখা কপি করুন</button><button id="qWa">হোয়াটসঅ্যাপে পাঠান</button><button class="close">বন্ধ করুন</button></div></div>
<div id="kitPanel" class="panel glass"><h3>ব্র্যান্ড কিট</h3><p style="font-size:12px">নাম আর ফোন নম্বরের জায়গা খালি রাখা আছে। SVG ইলাস্ট্রেটরে খুলে বসান।</p><div id="kitList"></div><div class="chips"><button class="close">বন্ধ করুন</button></div></div>
<div id="wherePanel" class="panel glass"><h3>অফিসের ঠিকানা</h3><div dir="ltr" style="font-size:13px">${ADDRESS}</div><div class="chips"><button id="whereCopy">ঠিকানা কপি করুন</button><button id="whereMap">ম্যাপে দেখুন</button><button class="close">বন্ধ করুন</button></div></div>
<div id="title"><b></b><i></i></div>
<button id="backBtn">← অফিসে ফিরুন</button>`);
const PANELS = ["netPanel", "trackPanel", "shopPanel", "quotePanel", "kitPanel", "wherePanel"];
const closePanelsBase = closePanels;
closePanels = function () { closePanelsBase(); PANELS.forEach(id => $(id).style.display = "none"); };
const openPanel = id => { closePanels(); $(id).style.display = "block"; };
document.querySelectorAll(PANELS.map(id => "#" + id + " .close").join(",")).forEach(b => b.onclick = closePanels);
function copyText(s) {
  const done = () => hint("কপি হলো");
  const old = () => { const t = document.createElement("textarea"); t.value = s; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); done(); };
  navigator.clipboard ? navigator.clipboard.writeText(s).then(done, old) : old();
}

// ---------------- the street name outside
{
  const t = canvasTex(1024, 300, g => {
    g.fillStyle = "#0B5E3C"; g.fillRect(0, 0, 1024, 300);
    g.strokeStyle = "#fff"; g.lineWidth = 8; g.strokeRect(12, 12, 1000, 276);
    g.fillStyle = "#fff"; g.textAlign = "center";
    g.font = "700 108px Tahoma,Arial"; g.fillText("شارع حرملة بن الوليد", 512, 140);
    g.font = "600 66px Poppins,Arial"; g.fillText("Harmalah Bin Al Waleed  •  Jeddah", 512, 245);
  });
  t.encoding = THREE.sRGBEncoding;
  const sign = new THREE.Group();
  for (const s of [1, -1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), new THREE.MeshBasicMaterial({map:t}));
    face.position.set(0, 2.75, s * 0.012);
    face.rotation.y = s > 0 ? 0 : Math.PI;
    sign.add(face);
  }
  block(sign, 0.07, 2.5, 0.07, FM.metal, 0, 1.25, 0);
  sign.position.set(3.9, 0, 3.7);
  scene.add(sign);
}

// =====================================================================================
//  3D map: Umluj in the middle of its neighbouring cities (schematic)
// =====================================================================================
const MAP_Z = 900, DEG = 7;
const CITIES = {          // bn name, latitude, longitude, kind
  umluj:["উমলুজ",25.02,37.27,"port"], wajh:["আল ওয়াজহ",26.24,36.45,"port"], duba:["দুবা",27.35,35.70,"port"], tabuk:["তাবুক",28.38,36.57,"town"],
  neom:["নিওম",28.05,35.15,"new"], ula:["আল উলা",26.61,37.92,"rock"], madinah:["মদিনা",24.47,39.61,"city"], yanbu:["ইয়ানবু",24.09,38.06,"port"],
  rabigh:["রাবিগ",22.80,39.03,"port"], jeddah:["জেদ্দা",21.49,39.19,"home"], makkah:["মক্কা",21.39,39.86,"city"], taif:["তায়েফ",21.27,40.42,"town"],
  hail:["হাইল",27.51,41.72,"town"], buraydah:["বুরাইদা",26.36,43.97,"town"], riyadh:["রিয়াদ",24.71,46.68,"city"], dammam:["দাম্মাম",26.43,50.10,"port"],
  abha:["আবহা",18.22,42.50,"town"], jazan:["জাজান",16.89,42.55,"port"],
};
const NEAR = ["jeddah", "makkah", "taif", "rabigh", "yanbu", "madinah", "umluj", "abha"];
const WIDE = ["jeddah", "tabuk", "madinah", "jeddah", "hail", "riyadh", "dammam", "abha", "jazan"];
const ROADS = [["umluj","wajh"],["wajh","duba"],["duba","neom"],["duba","tabuk"],["umluj","yanbu"],["yanbu","rabigh"],["rabigh","jeddah"],["jeddah","makkah"],["makkah","taif"],
               ["yanbu","madinah"],["umluj","ula"],["ula","tabuk"],["ula","madinah"],["madinah","hail"],["hail","buraydah"],["buraydah","riyadh"],["riyadh","dammam"],["taif","riyadh"],["jeddah","abha"],["abha","jazan"]];
const at = (lat, lon) => [(lon - 37.27) * DEG, (25.02 - lat) * DEG * 1.08];
const cityXZ = k => at(CITIES[k][1], CITIES[k][2]);
const BEARINGS = ["উত্তরে", "উত্তর-পূর্বে", "পূর্বে", "দক্ষিণ-পূর্বে", "দক্ষিণে", "দক্ষিণ-পশ্চিমে", "পশ্চিমে", "উত্তর-পশ্চিমে"];
function km(a, b) {
  const r = Math.PI / 180, A = CITIES[a], B = CITIES[b];
  const h = Math.sin((B[1] - A[1]) * r / 2) ** 2 + Math.cos(A[1] * r) * Math.cos(B[1] * r) * Math.sin((B[2] - A[2]) * r / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) / 5) * 5;
}
const mapSet = new THREE.Group();
mapSet.position.z = MAP_Z;
mapSet.visible = false;
scene.add(mapSet);
const mapRoutes = [], mapShips = [];
let mapBuilt = false;
function slab(points, y0, y1, mat) {
  const shape = new THREE.Shape(points.map(([lat, lon]) => { const [x, z] = at(lat, lon); return new THREE.Vector2(x, -z); }));
  const geo = new THREE.ExtrudeGeometry(shape, {depth:y1 - y0, bevelEnabled:false});
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  const m = new THREE.Mesh(geo, mat);
  mapSet.add(m);
  return m;
}
function buildMap() {
  if (mapBuilt) return;
  mapBuilt = true;
  block(mapSet, 260, 1, 220, std("#15567F", 0.75, 0.05), 45, -1.6, 10);                       // sea
  slab([[29.36,34.96],[28.0,34.6],[27.3,35.7],[26.2,36.42],[25.02,37.22],[24.0,38.02],[22.8,38.98],[21.5,39.12],[20.2,40.25],[19.1,41.05],[17.5,42.35],[16.4,42.75],
        [17.4,43.3],[17.5,45.0],[17.3,46.8],[19.0,52.0],[20.0,55.0],[22.0,55.7],[22.7,55.2],[24.2,51.6],[24.8,50.75],[26.4,50.2],[27.5,49.3],[28.4,48.5],[28.5,47.7],
        [29.1,46.5],[30.0,44.7],[31.1,42.1],[32.1,39.2],[31.5,37.0],[30.0,37.7],[29.2,36.0]], -1.1, 0, std("#B8955F", 1.0));
  const rnd = seeded();
  for (let i = 0; i < 70; i++) {                                                           // western mountains
    const lat = 17.5 + rnd() * 11, coast = lat > 25 ? 37.3 - (lat - 25) * 0.75 : 37.3 + (25 - lat) * 0.68;
    const [x, z] = at(lat, coast + 0.55 + rnd() * 1.3), h = 0.6 + rnd() * 1.7;
    part(mapSet, new THREE.ConeGeometry(0.9 + rnd(), h, 6), std(rnd() > 0.5 ? "#8F7146" : "#7E6240", 1.0), x, h / 2, z);
  }
  for (let i = 0; i < 14; i++) {                                                           // islands off Umluj
    const [x, z] = at(24.75 + rnd() * 0.55, 36.55 + rnd() * 0.5);
    part(mapSet, new THREE.CylinderGeometry(0.25 + rnd() * 0.5, 0.45 + rnd() * 0.7, 1.2, 9), std("#EBDDB8", 0.95), x, -0.7, z);
  }
  const dome = (x, z, r) => part(mapSet, new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), FM.gold, x, 0.75, z);
  for (const k in CITIES) {
    const [x, z] = cityXZ(k), [, , , kind] = CITIES[k];
    part(mapSet, new THREE.CylinderGeometry(1.5, 1.5, 0.12, 28), std(kind === "home" ? "#1D2D5A" : "#E9E0C9", 0.9), x, 0.06, z);
    const n = kind === "city" ? 9 : kind === "home" ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = 0.35 + (i % 3) * 0.32, h = kind === "new" ? 1.0 + rnd() * 1.8 : 0.35 + rnd() * (kind === "city" ? 1.4 : 0.7);
      block(mapSet, 0.34, h, 0.34, kind === "new" ? FM.glass : i % 3 ? FM.white : std("#C9A983", 0.9), x + Math.cos(a) * d, h / 2, z + Math.sin(a) * d);
    }
    if (kind === "city") { block(mapSet, 0.14, 2.2, 0.14, FM.white, x + 0.95, 1.1, z - 0.4); dome(x + 0.95, z - 0.4, 0.2); }
    if (kind === "port") { block(mapSet, 0.1, 1.5, 0.1, FM.gold, x - 1.2, 0.75, z + 0.2); block(mapSet, 1.0, 0.1, 0.1, FM.gold, x - 1.55, 1.5, z + 0.2); }
    if (kind === "rock") for (const [dx, dz, h] of [[-0.9,0.5,1.6],[1.0,0.3,1.2],[0.2,-1.0,1.9]]) part(mapSet, new THREE.CylinderGeometry(0.22, 0.45, h, 7), std("#B4714A", 0.95), x + dx, h / 2, z + dz);
  }
  const [hx, hz] = cityXZ("jeddah");                                                        // the office pin
  const pin = new THREE.Group();
  part(pin, new THREE.ConeGeometry(0.75, 2.1, 20), FM.gold, 0, 1.05, 0).rotation.x = Math.PI;
  part(pin, new THREE.SphereGeometry(0.85, 24, 18), FM.gold, 0, 2.5, 0);
  const plate = part(pin, new THREE.PlaneGeometry(3.4, 3.4 * LOGO_LIGHT.userData.h + 0.5), std("#152347", 0.5), 0, 4.7, 0);
  part(plate, new THREE.PlaneGeometry(3.1, 3.1 * LOGO_LIGHT.userData.h), LOGO_LIGHT, 0, 0, 0.03);
  pin.position.set(hx, 0.4, hz);
  pin.scale.setScalar(1.45);
  mapSet.add(pin);
  mapSet.userData.pin = pin;
  const kinds = ["truck", "minivan", "trailer", "reefer", "pickup"];
  ROADS.forEach(([a, b], i) => {
    const [x0, z0] = cityXZ(a), [x1, z1] = cityXZ(b), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const len = Math.hypot(x1 - x0, z1 - z0), bend = Math.min(2.2, len * 0.09) * (i % 2 ? 1 : -1);
    const curve = new THREE.QuadraticBezierCurve3(V(x0, 0.2, z0), V(mx - (z1 - z0) / len * bend, 0.2, mz + (x1 - x0) / len * bend), V(x1, 0.2, z1));
    const road = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.34, 8), std("#2C3140", 0.9));
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.15, 8), new THREE.MeshBasicMaterial({color:0xffc04a, toneMapped:false}));
    glow.position.y = 0.26;
    mapSet.add(road, glow);
    const v = FLEET[kinds[i % kinds.length]]();
    v.g.scale.setScalar(0.46);
    mapSet.add(v.g);
    mapRoutes.push({a, b, curve, glow, v, speed:2.2 / len, off:(i * 0.37) % 1, count:glow.geometry.index.count});
  });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Group();
    profile(s, [[-1.5,0],[1.4,0],[1.9,0.6],[-1.5,0.6]], 0.8, FM.navy, 0.05);
    for (let k = 0; k < 4; k++) block(s, 0.45, 0.35, 0.65, [FM.gold, FM.blue, FM.white][k % 3], -0.7 + k * 0.5, 0.8, 0);
    s.position.y = -1.1;
    mapSet.add(s);
    mapShips.push({s, off:i / 3});
  }
}
const SEA = new THREE.CatmullRomCurve3([[28.2,34.4],[26.6,35.6],[25.0,36.2],[23.6,37.3],[21.6,38.4],[19.6,39.5]].map(([a, o]) => { const [x, z] = at(a, o); return V(x, -1.1, z); }));
let reveal = 1, revealStart = -10;
function mapFrame(t) {
  for (const r of mapRoutes) {
    const open = clamp(reveal * (1 + Math.hypot(...cityXZ(r.a)) / 40) - Math.hypot(...cityXZ(r.a)) / 40, 0, 1);
    r.glow.geometry.setDrawRange(0, Math.floor(r.count * open / 3) * 3);
    let u = (r.off + t * r.speed) % 2;
    const back = u > 1;
    if (back) u = 2 - u;
    const p = r.curve.getPoint(u), d = r.curve.getTangent(u);
    r.v.g.visible = open >= 1;
    r.v.g.position.set(p.x, 0.62, p.z);
    r.v.g.rotation.y = Math.atan2(-d.z, d.x) + (back ? Math.PI : 0);
  }
  for (const s of mapShips) {
    const u = (s.off + t * 0.012) % 1, p = SEA.getPoint(u), d = SEA.getTangent(u);
    s.s.position.copy(p);
    s.s.rotation.y = Math.atan2(-d.z, d.x);
  }
  mapSet.userData.pin.position.y = 0.5 + Math.sin(t * 2.2) * 0.3;
  mapSet.userData.pin.rotation.y = Math.sin(t * 0.5) * 0.35;
}
const mapPoint = (x, y, z) => V(x, y, z + MAP_Z);

const cityTags = Object.keys(CITIES).map(k => {
  const b = document.createElement("button");
  b.className = "city" + (k === "jeddah" ? " home" : "");
  b.textContent = CITIES[k][0];
  b.onclick = () => pickCity(k);
  document.body.appendChild(b);
  const [x, z] = cityXZ(k);
  return {b, k, v:mapPoint(x, k === "jeddah" ? 10.5 : 2.6, z)};
});

// ---------------- "sets": map and showroom live away from the office
let setName = null, glide = null, followRoute = null, skyHold = 0;
function enterSet(name) {
  stopStory(true); stopTour(); setSpecial(null); setSpin(false); finishBuild(); closeLap();
  if (!setName) skyHold = sky;
  setName = name;
  mode = "set";
  fly = null;
  followRoute = null;
  setSky(0);
  document.body.classList.add("set");
  orbit.enabled = true;
  orbit.maxDistance = name === "map" ? 190 : 24;
}
function leaveSet() {
  if (!setName) return;
  setName = null;
  followRoute = null;
  glide = null;
  orbit.enabled = false;
  document.body.classList.remove("set");
  setSky(skyHold);
}
$("backBtn").onclick = () => { closePanels(); leaveSet(); mode = "walk"; go(0); };
const goBase = go;
go = function (...a) { leaveSet(); return goBase(...a); };
const glideTo = (p, t, dur) => { glide = {p0:camera.position.clone(), t0:orbit.target.clone(), p1:p, t1:t, u:0, dur:dur || 1.6}; };
function openMap(all) {
  buildMap();
  const fresh = setName !== "map";
  enterSet("map");
  const centre = all ? mapPoint(at(23.6, 43)[0], 0, at(23.6, 43)[1]) : mapPoint(at(22.7, 39.6)[0], 0, at(22.7, 39.6)[1]);
  const from = all ? centre.clone().add(V(0, 98, 76)) : centre.clone().add(V(-4, 36, 31));
  if (fresh) { camera.position.copy(from.clone().add(V(0, 40, 30))); orbit.target.copy(centre); revealStart = clockT; }
  glideTo(from, centre, fresh ? 2.2 : 1.4);
  $("netNear").classList.toggle("on", !all);
  $("netAll").classList.toggle("on", !!all);
}
function pickCity(k) {
  const [x, z] = cityXZ(k), far = !NEAR.includes(k);
  followRoute = null;
  glideTo(mapPoint(x - 2, far ? 30 : 17, z + (far ? 28 : 17)), mapPoint(x, 0.5, z));
  if (k === "jeddah") $("netInfo").innerHTML = "<b>NOVARISE</b> অফিস এখানে<div dir='ltr' style='font-size:12px'>" + ADDRESS + "</div>";
  else {
    const [x0, z0] = cityXZ("jeddah"), deg = (Math.atan2(x - x0, -(z - z0)) * 180 / Math.PI + 360) % 360;
    $("netInfo").innerHTML = "<b>" + CITIES[k][0] + "</b><br><span>জেদ্দা থেকে দিক</span>: <span>" + BEARINGS[Math.round(deg / 45) % 8] + "</span><br><span>দূরত্ব (কিমি)</span>: ≈ " + km("jeddah", k);
  }
}
$("netBtn").onclick = () => { openPanel("netPanel"); openMap(false); };
$("netNear").onclick = () => openMap(false);
$("netAll").onclick = () => openMap(true);
$("whereBtn").onclick = () => openPanel("wherePanel");
$("whereCopy").onclick = () => copyText(ADDRESS);
$("whereMap").onclick = () => { openPanel("netPanel"); openMap(false); setTimeout(() => pickCity("jeddah"), 80); };

// ---------------- parcel tracking (demonstration)
$("trackBtn").onclick = () => openPanel("trackPanel");
$("trackGo").onclick = () => {
  const no = $("trackNo").value.trim().toUpperCase();
  if (!no) return hint("একটি নম্বর লিখুন");
  let h = 0;
  for (const ch of no) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  openMap(false);
  openPanel("trackPanel");
  const route = mapRoutes[[6, 7, 18, 5, 8, 19][h % 6]], stage = 2;
  followRoute = route;
  glide = null;
  revealStart = -10;
  $("trackInfo").innerHTML = "<div style='margin:8px 0;font-size:13px'><b dir='ltr'>" + no.replace(/[<>&]/g, "") + "</b><br><span>" + CITIES[route.a][0] + "</span> → <span>" + CITIES[route.b][0] + "</span></div>" +
    ["অর্ডার গ্রহণ", "গুদামে বাছাই", "পথে আছে", "ডেলিভারি"].map((s, i) => "<div class='step" + (i <= stage ? " done" : "") + "'><b>" + (i <= stage ? "✓" : "") + "</b><span>" + s + "</span></div>").join("") +
    "<div style='font-size:11px;opacity:.7'>নমুনা তথ্য। আসল ট্র্যাকিং কোম্পানির সিস্টেমের সাথে যুক্ত করলে হবে।</div>";
};

// ---------------- showroom: the six vehicles on a turntable
const SHOW_Z = -900;
const showroom = new THREE.Group();
showroom.position.z = SHOW_Z;
showroom.visible = false;
scene.add(showroom);
const SERVICE = [
  ["bike", "ডেলিভারি মোটরসাইকেল", "ছোট পার্সেল আর জরুরি কাগজ", "শহরের ভেতরে দ্রুততম"],
  ["minivan", "ছোট ভ্যান", "দোকান ও বাসার পার্সেল", "ঢাকা বডি, ধুলা ও রোদ থেকে সুরক্ষিত"],
  ["pickup", "পিকআপ", "মাঝারি মাল ও যন্ত্রপাতি", "খোলা বডি, দ্রুত ওঠানামা"],
  ["truck", "বক্স ট্রাক", "দোকান ও গুদামের বড় চালান", "তালাবদ্ধ বড় বক্স"],
  ["reefer", "ফ্রিজার ট্রাক", "ঠান্ডায় রাখার পণ্য", "তাপমাত্রা নিয়ন্ত্রিত"],
  ["trailer", "কন্টেইনার ট্রেলার", "বন্দর থেকে ভারী মাল", "দূরপাল্লার পরিবহন"],
];
let shown = null, showBuilt = null;
function buildShowroom() {
  if (showBuilt) return;
  part(showroom, new THREE.CylinderGeometry(30, 30, 0.4, 64), std("#16244A", 0.35, 0.3), 0, -0.5, 0);
  part(showroom, new THREE.CylinderGeometry(6.2, 6.4, 0.3, 64), std("#EFEBE1", 0.4), 0, -0.15, 0);
  part(showroom, new THREE.TorusGeometry(6.25, 0.07, 10, 90), FM.gold, 0, 0.02, 0).rotation.x = Math.PI / 2;
  const wall = part(showroom, new THREE.PlaneGeometry(10, 10 * LOGO_LIGHT.userData.h), LOGO_LIGHT, -4, 4.2, -11);
  wall.renderOrder = 2;
  const l = new THREE.PointLight(0xfff0d8, 0.6, 40, 1.2);
  l.position.set(4, 9, 6);
  showroom.add(l);
  showBuilt = SERVICE.map(([kind]) => { const v = FLEET[kind](); v.g.visible = false; showroom.add(v.g); return v; });
}
function showVehicle(i) {
  buildShowroom();
  shown = i;
  showBuilt.forEach((v, j) => v.g.visible = i === j);
  const [, name, load, point] = SERVICE[i], len = showBuilt[i].len;
  showBuilt[i].g.scale.setScalar(i === 0 ? 1.8 : 1);
  glideTo(V(len * 0.55 + 3.4, 2.8 + len * 0.2, len * 0.75 + 4.2 + SHOW_Z), V(0, 1.2, SHOW_Z), 1);
  $("shopInfo").innerHTML = "<b>" + name + "</b><div style='font-size:12.5px;margin:4px 0'>" + load + "</div><div style='font-size:12px;color:#FFE2A6'>" + point + "</div>";
  [...$("shopList").children].forEach((b, j) => b.classList.toggle("on", i === j));
}
SERVICE.forEach(([, name], i) => {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => showVehicle(i);
  $("shopList").appendChild(b);
});
$("shopBtn").onclick = () => {
  buildShowroom();
  openPanel("shopPanel");
  enterSet("show");
  camera.position.set(12, 6, 14 + SHOW_Z);
  orbit.target.set(0, 1.2, SHOW_Z);
  showVehicle(shown ?? 3);
};

// ---------------- quotation request (no prices: the company's rates are needed for that)
for (const id of ["qFrom", "qTo"]) for (const k in CITIES) $(id).add(new Option(CITIES[k][0], k, false, k === (id === "qFrom" ? "jeddah" : "riyadh")));
function quote() {
  const a = $("qFrom").value, b = $("qTo").value, kind = $("qKind").value, kg = Math.max(1, +$("qKg").value || 1);
  const pick = kind === "box" ? 5 : kind === "cold" ? 4 : kg <= 20 ? 0 : kg <= 400 ? 1 : kg <= 1000 ? 2 : kg <= 5000 ? 3 : 5;
  const dist = a === b ? 0 : km(a, b);
  $("qOut").innerHTML = "<span>প্রস্তাবিত গাড়ি</span>: <b>" + SERVICE[pick][1] + "</b><br><span>দূরত্ব (কিমি)</span>: ≈ " + dist;
  const en = k => EN_CITY[k] || k;
  $("qText").value = "Quotation request - Novarise Logistics\nFrom: " + en(a) + "\nTo: " + en(b) + "\nGoods: " +
    {doc:"Documents / small parcel", gen:"General cargo", cold:"Temperature controlled", box:"Container"}[kind] +
    "\nWeight: " + kg + " kg\nSuggested vehicle: " + ["Delivery motorbike","Small van","Pickup","Box truck","Refrigerated truck","Container trailer"][pick] + "\nPlease send price and pickup time.";
}
const EN_CITY = {umluj:"Umluj", wajh:"Al Wajh", duba:"Duba", tabuk:"Tabuk", neom:"NEOM", ula:"AlUla", madinah:"Madinah", yanbu:"Yanbu", rabigh:"Rabigh",
                 jeddah:"Jeddah", makkah:"Makkah", taif:"Taif", hail:"Hail", buraydah:"Buraydah", riyadh:"Riyadh", dammam:"Dammam", abha:"Abha", jazan:"Jazan"};
for (const id of ["qFrom", "qTo", "qKind", "qKg"]) $(id).oninput = quote;
$("quoteBtn").onclick = () => { openPanel("quotePanel"); quote(); };
$("qCopy").onclick = () => copyText($("qText").value);
$("qWa").onclick = () => window.open("https://wa.me/?text=" + encodeURIComponent($("qText").value), "_blank");

// ---------------- brand kit: vector artwork with the real logo paths
const LOGO = (() => {
  const svg = document.querySelector("header svg"), box = svg.getAttribute("viewBox").split(" ").map(Number);
  return {x:box[0], y:box[1], w:box[2], h:box[3], inner:svg.innerHTML};
})();
function logoAt(x, y, w, dark) {
  const k = w / LOGO.w;
  return "<g transform=\"translate(" + num(x - LOGO.x * k) + " " + num(y - LOGO.y * k) + ") scale(" + k.toFixed(5) + ")\">" +
    (dark ? LOGO.inner.replace(/#F8F7F3/gi, "#1D2D5A") : LOGO.inner) + "</g>";
}
const T2 = (x, y, size, colour, text, weight, anchor) => "<text x=\"" + x + "\" y=\"" + y + "\" font-family=\"Poppins, Arial\" font-size=\"" + size + "\" font-weight=\"" + (weight || 400) +
  "\" fill=\"" + colour + "\" text-anchor=\"" + (anchor || "start") + "\">" + text + "</text>";
const BOX = (w, h, fill, x, y) => "<rect x=\"" + (x || 0) + "\" y=\"" + (y || 0) + "\" width=\"" + w + "\" height=\"" + h + "\" fill=\"" + fill + "\"/>";
const logoH = w => w * LOGO.h / LOGO.w;
const KIT = [         // name, file, width mm, height mm, artwork (drawn in millimetres)
  ["ভিজিটিং কার্ড (সামনে)", "card_front", 90, 55, () => BOX(90, 55, "#152347") + logoAt(15, 22.5 - logoH(60) / 2, 60) + BOX(30, 0.5, "#D39A2A", 30, 37) + T2(45, 44, 3, "#FFE2A6", "Moving with Purpose. Built on Trust.", 400, "middle") + BOX(90, 2.2, "#D39A2A", 0, 52.8)],
  ["ভিজিটিং কার্ড (পেছনে)", "card_back", 90, 55, () => BOX(90, 55, "#F8F7F3") + BOX(2.2, 55, "#D39A2A") + logoAt(8, 6, 40, true) + T2(8, 27, 4.4, "#1D2D5A", "YOUR NAME", 600) + T2(8, 31.6, 3, "#8A6A22", "Your position") + T2(8, 39, 2.7, "#1D2D5A", "+966 5X XXX XXXX") + T2(8, 43.4, 2.7, "#1D2D5A", "Harmalah Bin Al Waleed St, Al Ajwad District") + T2(8, 47.6, 2.7, "#1D2D5A", "Jeddah 23466, Kingdom of Saudi Arabia")],
  ["আইডি কার্ড", "id_card", 54, 86, () => BOX(54, 86, "#F8F7F3") + BOX(54, 22, "#152347") + logoAt(7, 11 - logoH(40) / 2, 40) + "<circle cx=\"27\" cy=\"41\" r=\"13\" fill=\"#DAD6CC\" stroke=\"#D39A2A\" stroke-width=\"1\"/>" + T2(27, 42.5, 3.2, "#7b766c", "PHOTO", 600, "middle") + T2(27, 63, 4.4, "#1D2D5A", "YOUR NAME", 600, "middle") + T2(27, 68, 3, "#8A6A22", "Your position", 400, "middle") + T2(27, 74, 2.8, "#1D2D5A", "ID: NV-0000", 400, "middle") + BOX(54, 6, "#D39A2A", 0, 80)],
  ["পার্সেল স্টিকার", "parcel_label", 150, 100, () => BOX(150, 100, "#FFFFFF") + BOX(150, 30, "#152347") + logoAt(10, 15 - logoH(72) / 2, 72) + T2(140, 19, 6, "#FFE2A6", "HANDLE WITH CARE", 600, "end") + T2(10, 43, 5, "#1D2D5A", "FROM:", 600) + BOX(130, 0.4, "#c9c5bb", 10, 52) + T2(10, 63, 5, "#1D2D5A", "TO:", 600) + BOX(130, 0.4, "#c9c5bb", 10, 72) + T2(10, 84, 4.2, "#1D2D5A", "TRACKING: NV-________", 600) + BOX(150, 7, "#D39A2A", 0, 93)],
  ["গাড়ির স্টিকার", "vehicle_decal", 900, 300, () => BOX(900, 300, "#F8F7F3") + logoAt(90, 130 - logoH(720) / 2, 720, true) + BOX(900, 18, "#D39A2A", 0, 232) + BOX(900, 50, "#152347", 0, 250) + T2(450, 285, 30, "#F8F7F3", "PEOPLE  •  GOODS  •  OPPORTUNITIES", 600, "middle")],
  ["ইউনিফর্ম বুক ব্যাজ", "uniform_badge", 100, 40, () => BOX(100, 40, "#152347") + logoAt(8, 20 - logoH(84) / 2, 84)],
];
const kitSVG = item => { const [, , w, h, art] = item, k = 72 / 25.4;
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?><svg xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" width=\"" + num(w * k) + "\" height=\"" + num(h * k) + "\" viewBox=\"0 0 " + w + " " + h + "\">" + art() + "</svg>"; };
function kitImage(item, px, ready) {
  const [, , w, h] = item, img = new Image();
  img.onload = () => { const c = document.createElement("canvas"); c.width = px; c.height = Math.round(px * h / w); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ready(c); };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(kitSVG(item).replace(/width="[^"]*" height="[^"]*" viewBox/, "width=\"" + px + "\" height=\"" + Math.round(px * h / w) + "\" viewBox"));
}
const KIT_X = 60;
let kitBuilt = false;
function buildKit() {
  if (kitBuilt) return;
  kitBuilt = true;
  buildShowroom();
  const stand = new THREE.Group();
  stand.position.x = KIT_X;
  showroom.add(stand);
  part(stand, new THREE.CylinderGeometry(9, 9, 0.4, 64), std("#EFEBE1", 0.5), 0, -0.2, 0);
  const board = (i, x, y, w, ry) => {
    const [, , wmm, hmm] = KIT[i];
    kitImage(KIT[i], 1024, c => {
      const t = new THREE.CanvasTexture(c);
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 8;
      const m = part(stand, new THREE.PlaneGeometry(w, w * hmm / wmm), new THREE.MeshBasicMaterial({map:t, side:THREE.DoubleSide}), x, y, 0);
      m.rotation.y = ry || 0;
    });
  };
  board(0, -3.1, 3.5, 2.2, 0.12); board(1, -3.1, 2.0, 2.2, 0.12); board(2, -0.9, 2.7, 1.35); board(3, 1.5, 3.2, 2.5, -0.06); board(4, 0.4, 5.0, 4.8);
  const box = parcel(1.3, true);
  box.position.set(1.6, 0.5, 0.6);
  box.rotation.y = -0.45;
  stand.add(box);
  const w = worker("#1D2D5A");
  w.g.visible = true;
  w.g.position.set(4.2, 0, 0.3);
  w.g.rotation.y = -0.4;
  w.g.scale.setScalar(1.45);
  stand.add(w.g);
}
KIT.forEach(item => {
  const row = document.createElement("div");
  row.className = "chips";
  row.style.alignItems = "center";
  row.innerHTML = "<span style='flex:1;font-size:12px'>" + item[0] + "</span><button>SVG</button><button>PNG</button>";
  const [svgBtn, pngBtn] = row.querySelectorAll("button");
  svgBtn.onclick = () => save(new Blob([kitSVG(item)], {type:"image/svg+xml"}), "Novarise_" + item[1] + ".svg");
  pngBtn.onclick = () => kitImage(item, Math.min(4000, Math.round(item[2] / 25.4 * 300)), c => c.toBlob(b => save(b, "Novarise_" + item[1] + ".png")));
  $("kitList").appendChild(row);
});
$("kitBtn").onclick = () => {
  openPanel("kitPanel");
  buildKit();
  enterSet("kit");
  camera.position.set(KIT_X + 4, 4.4, 12 + SHOW_Z);
  orbit.target.set(KIT_X, 2.4, SHOW_Z);
  glideTo(V(KIT_X + 0.8, 3.6, 10.5 + SHOW_Z), V(KIT_X + 0.5, 2.6, SHOW_Z), 1.4);
};

// =====================================================================================
//  Two more films: the brand opening and the road ahead
// =====================================================================================
let filmMap = false;
function bigTitle(a, b) {
  const t = $("title");
  if (a) { t.querySelector("b").textContent = a; t.querySelector("i").textContent = b || ""; }
  t.classList.toggle("show", !!a);
}
function mapShot(t, from, to, rv) {
  buildMap();
  filmMap = true;
  mapSet.visible = true;
  reveal = rv;
  mapFrame(clockT + t);
  lookFrom(mapPoint(...from), mapPoint(...to));
}
STORIES.opening = {name:"People • Goods • Opportunities", icon:"✨", clear:9.5, dur:21, lines:[],
  frame(t, dt, k) {
    if (t < 7) {
      officeSeats(t, dt, k, false);
      shots([[0,[-1.4,2.3,-1.0],[0.2,1.4,-6.4]],[7,[-0.9,1.6,-4.4],[0.35,1.2,-6.4]]], t);
      bigTitle(t > 1 && t < 6.4 ? "PEOPLE" : "", "মানুষের আস্থাই আমাদের শুরু");
    } else if (t < 14) {
      C.wh.room.visible = C.wh.belt.visible = true;
      C.flow.forEach((b, i) => { b.visible = true; b.position.set(WH - 4 + ((t * 0.9 - i * 1.75 + 42) % 12) - 2, 1.08, 0); });
      putMan(C.courier, [[7,WH-1.2,-1.25],[14,WH-1.2,-1.25]], t, "carry", 0);
      putMan(C.helper, [[7,WH+3.4,1.3],[14,WH+3.4,1.3]], t, "stand", Math.PI);
      shots([[7,[WH-8,4.6,8],[WH,1.5,-2]],[14,[WH+1,2.4,4.2],[WH,1.2,0]]], t);
      bigTitle(t > 8 && t < 13.4 ? "GOODS" : "", "প্রতিটি পার্সেল যত্নে");
    } else {
      const u = clamp((t - 14) / 7, 0, 1);
      mapShot(t, [10 + 4 * u, 20 + 62 * u, 44 + 34 * u], [13.4 + 8 * u, 0, 26.7 - 20 * u], clamp((t - 14.5) / 5, 0, 1));
      bigTitle(t > 15 ? "OPPORTUNITIES" : "", "জেদ্দা থেকে সারা দেশে");
    }
  }};
STORIES.dream = {name:"আগামীর স্বপ্ন (কল্পচিত্র)", icon:"🚀", clear:12.5, dur:30,
  lines:[[0.5,6.6,"শুরুটা ছোট","একটি অফিস, একটি গাড়ি"],[7.4,15.4,"বহর বড় হবে","নানা কাজের নানা গাড়ি"],[16.4,21.6,"নিজের গুদাম","বড় পরিসরে সেবা"],[22.6,29.8,"সারা দেশে নেটওয়ার্ক","এটি একটি স্বপ্নের কল্পচিত্র"]],
  frame(t) {
    if (t < 16) {
      const first = along([[0,-30,6.4],[4,-3,6.4],[16,-3,6.4]], t);
      putVehicle(C.minivan, first.x, first.z, 0);
      [[C.truck,8,6,6.4],[C.reefer,9.4,-12,6.4],[C.trailer,10.8,-5,10.2],[C.bike,12.2,3.4,6.4]].forEach(([v, when, x, z]) => {
        if (t < when) return;
        const a = along([[when, x - 26, z], [when + 2.2, x + (v === C.truck ? 2 : 0), z]], t);
        putVehicle(v, a.x, a.z, 0);
      });
      shots([[0,[7,3,14],[-4,1.5,3]],[7,[10,3.4,13],[-3,1.5,2]],[16,[3,13,27],[-2,1,5]]], t);
    } else if (t < 22) {
      C.wh.room.visible = C.wh.belt.visible = true;
      C.flow.forEach((b, i) => { b.visible = true; b.position.set(WH - 4 + ((t - i * 1.75 + 42) % 12) - 2, 1.08, 0); });
      C.fork.g.visible = true;
      C.fork.g.position.set(WH - 8 + (t - 16) * 1.1, 0, 3.2);
      C.fork.g.rotation.y = 0;
      putVehicle(C.truck, WH + 8, 4.5, Math.PI, 0);
      shots([[16,[WH-11,6,12],[WH,1.5,-2]],[22,[WH+9,7,13],[WH,1.5,-2]]], t);
    } else {
      const u = clamp((t - 22) / 8, 0, 1);
      mapShot(t, [-2 + 16 * u, 24 + 82 * u, 22 + 70 * u], [28 * u, 0, 8 * u], clamp((t - 22.3) / 5.5, 0, 1));
    }
  }};
for (const id of ["opening", "dream"]) {
  const b = document.createElement("button");
  b.innerHTML = "<span>" + STORIES[id].icon + "</span>" + STORIES[id].name + "<i>" + (id === "opening" ? "২১ সে." : "৩০ সে.") + "</i>";
  b.onclick = () => { showStories(false); startStory(id); };
  id === "opening" ? $("storyList").prepend(b) : $("storyList").appendChild(b);
}
const startStoryBase = startStory;
startStory = function (id) { leaveSet(); closePanels(); return startStoryBase(id); };
const stopStoryBase = stopStory;
stopStory = function (stay) { filmMap = false; bigTitle(""); return stopStoryBase(stay); };

// ---------------- per frame: sets, labels, fog and background
const FOG = [scene.fog.near, scene.fog.far];
const extraFrameBase = extraFrame;
extraFrame = function (dt, t) {
  filmMap = false;
  extraFrameBase(dt, t);
  const onMap = setName === "map" || filmMap;
  mapSet.visible = onMap;
  showroom.visible = setName === "show" || setName === "kit";
  scene.fog.near = onMap || setName ? 4000 : FOG[0];
  scene.fog.far = onMap || setName ? 5000 : FOG[1];
  if (onMap) scene.background.set("#0d2c4a").convertSRGBToLinear();
  else if (setName) scene.background.set("#0d1733").convertSRGBToLinear();
  if (setName === "map") { reveal = clamp((clockT - revealStart) / 3.5, 0, 1); mapFrame(clockT); }
  if (setName) {
    if (glide) {
      glide.u = Math.min(1, glide.u + dt / glide.dur);
      const e = glide.u * glide.u * (3 - 2 * glide.u);
      camera.position.lerpVectors(glide.p0, glide.p1, e);
      orbit.target.lerpVectors(glide.t0, glide.t1, e);
      if (glide.u === 1) glide = null;
    }
    if (followRoute) {
      const p = followRoute.v.g.position, w = mapPoint(p.x, 0.6, p.z);
      orbit.target.lerp(w, Math.min(1, dt * 3));
      camera.position.lerp(w.clone().add(V(-3, 8, 8.5)), Math.min(1, dt * 1.6));
    }
    if (setName === "show" && showBuilt && shown !== null) showBuilt[shown].g.rotation.y += dt * 0.45;
    Object.values(actors).forEach(a => a.root.visible = false);
    orbit.update();
  }
  const labelsOn = setName === "map";
  for (const c of cityTags) {
    const s = screenXY(c.v);
    const wide = camera.position.y > 60;                      // whole-country view: only the big cities, so labels do not pile up
    place(c.b, s, labelsOn && s.ok && (wide ? WIDE.includes(c.k) : NEAR.includes(c.k) || camera.position.distanceTo(c.v) < 55));
  }
  soundFrame(dt);
};

// =====================================================================================
//  Sound, made in the browser (no audio files)
// =====================================================================================
let audio = null, soundOn = false;
function buildAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, freq) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; src.loop = true;
    f.type = type; f.frequency.value = freq;
    g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(out);
    src.start();
    return g;
  };
  const music = ctx.createBiquadFilter();
  music.type = "lowpass"; music.frequency.value = 1500;
  music.connect(out);
  const note = (freq, when, len, vol, type) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + Math.min(1.2, len / 3));
    g.gain.linearRampToValueAtTime(0, when + len);
    o.connect(g); g.connect(music);
    o.start(when); o.stop(when + len + 0.05);
  };
  audio = {ctx, out, note, rain:loop("highpass", 1800), road:loop("lowpass", 190), next:0, bar:0, line:""};
}
const CHORDS = [[196,246.9,293.7,392],[174.6,220,261.6,349.2],[164.8,207.7,246.9,329.6],[146.8,196,246.9,293.7]];
function soundFrame() {
  if (!audio || !soundOn) return;
  const {ctx, note} = audio, now2 = ctx.currentTime;
  if (now2 > audio.next - 0.4) {                                    // soft pad with a few bell notes
    const c = CHORDS[audio.bar++ % 4], start = Math.max(now2, audio.next);
    c.forEach(f => note(f, start, 4.6, 0.028, "triangle"));
    note(c[0] / 2, start, 4.6, 0.05);
    [0, 1, 2, 3].forEach(i => note(c[[2, 3, 1, 2][i]] * 2, start + 0.5 + i * 0.95, 0.9, 0.022));
    audio.next = start + 4;
  }
  const outside = camera.position.z > 0.2 && camera.position.z < 100;
  audio.rain.gain.setTargetAtTime(raining ? (outside ? 0.09 : 0.025) : 0, now2, 0.4);
  audio.road.gain.setTargetAtTime(outside && !setName ? 0.16 : story && story.id && camera.position.x < -100 ? 0.05 : 0, now2, 0.5);
  const line = ($("caption").classList.contains("show") ? $("caption").textContent : "") + ($("title").classList.contains("show") ? $("title").textContent : "");
  if (line && line !== audio.line) { note(880, now2, 0.7, 0.05); note(1318.5, now2 + 0.12, 0.8, 0.035); }
  audio.line = line;
}
$("soundBtn").onclick = e => {
  soundOn = !soundOn;
  if (soundOn && !audio) buildAudio();
  if (audio) soundOn ? audio.ctx.resume() : audio.ctx.suspend();
  e.currentTarget.classList.toggle("on", soundOn);
  e.currentTarget.textContent = soundOn ? "🔊 সাউন্ড" : "🔇 সাউন্ড";
};

// the lower bar and the panels sit under the real height of the bars above (Arabic text wraps the top bar)
function layoutBars() {
  const top = $("tools").getBoundingClientRect().bottom + 6;
  $("master").style.top = top + "px";
  const under = $("master").getBoundingClientRect().bottom + 8;
  document.querySelectorAll(".panel").forEach(p => p.style.top = under + "px");
}
const barWatch = new ResizeObserver(layoutBars);
barWatch.observe($("tools")); barWatch.observe($("master"));
addEventListener("resize", layoutBars);

// =====================================================================================
//  Bangla / English / Arabic.  Each row: Bangla (as written in the code) | English | Arabic
// =====================================================================================
const WORDS = `
আরও মজার ফিচার|More features|مزايا إضافية
🎬 কোন গল্প দেখবেন?|🎬 Choose a story|🎬 اختر قصة
ডিজাইন প্রিসেট|Design presets|أنماط التصميم
প্রবেশদ্বার|Entrance|المدخل
সাইনবোর্ড|Sign wall|جدار الشعار
সোফা ওয়াল|Sofa wall|جدار الأريكة
টিভি ওয়াল|TV wall|جدار الشاشة
ডেস্ক থেকে|From the desk|من المكتب
দোকানের সামনে|Shop front|واجهة المحل
পুরো রাস্তা|Whole street|الشارع كامل
৩৬০° ভেতর|360° inside|٣٦٠° من الداخل
উপর থেকে|Top view|من الأعلى
আমাদের রাস্তা|Our street|شارعنا
দূর থেকেই চোখে পড়ে|Seen from far away|يُرى من بعيد
পাশে দোকান, সামনে পার্কিং আর ডেলিভারি ভ্যান|Shops alongside, parking and delivery vans in front|محلات مجاورة ومواقف وسيارات توصيل
সামনের সাইনবোর্ড|Front signboard|اللوحة الأمامية
নেভি ব্যাকগ্রাউন্ডে 3D লোগো|3D logo on navy|شعار ثلاثي الأبعاد على خلفية كحلية
পরিচ্ছন্ন কাচের ডিজাইন|Clean glass design|تصميم زجاج أنيق
একটি ফ্রস্টেড ব্যান্ড আর সরু সোনালি রেখা|One frosted band with thin gold lines|شريط مصنفر واحد وخطوط ذهبية رفيعة
সাইনবোর্ড ওয়াল|Sign wall|جدار الشعار
উঁচু প্যানেল, সোনালি রেখা আর পেছনে উষ্ণ আলো|Raised panel, gold lines and warm backlight|لوح بارز وخطوط ذهبية وإضاءة دافئة
ব্র্যান্ড ওয়ালপেপার, রুট ম্যাপ আর প্যানেল মোল্ডিং|Brand wallpaper, route map and mouldings|ورق جدران الهوية وخريطة المسارات
উষ্ণ ওক স্ল্যাট আর লুকানো আলো|Warm oak slats and hidden light|شرائح بلوط دافئة وإضاءة مخفية
আইভরি উঁচু প্যানেলে 3D লোগো ও ট্যাগলাইন, চারপাশে সোনালি রেখা আর নরম ব্যাকলাইট।|3D logo and tagline on a raised ivory panel with gold trim and soft backlight.|الشعار والعبارة على لوح عاجي بإطار ذهبي وإضاءة ناعمة.
ম্যানেজার ডেস্ক|Manager's desk|مكتب المدير
নেভি সামনের অংশে লোগো, সাদা টপ ও সোনালি রেখা।|Logo on a navy front, white top and gold line.|الشعار على واجهة كحلية وسطح أبيض وخط ذهبي.
ব্র্যান্ড ওয়ালপেপার|Brand wallpaper|ورق جدران الهوية
লোগোর তীর থেকে নেওয়া হালকা নকশা, তার উপর সোনালি ফ্রেমের রুট ম্যাপ।|A soft pattern from the logo arrow with a gold-framed route map.|نقشة هادئة من سهم الشعار وخريطة بإطار ذهبي.
প্যানেল মোল্ডিং|Wall mouldings|إطارات الجدار
লিনেন ওয়ালপেপারের উপর মোল্ডিং ও সরু সোনালি লাইন।|Mouldings and fine gold lines on linen wallpaper.|إطارات وخطوط ذهبية على ورق كتان.
ওক স্ল্যাট ওয়াল|Oak slat wall|جدار شرائح البلوط
টিভির পেছনে উষ্ণ কাঠের স্ল্যাট ও দুই পাশে আলো।|Warm timber slats behind the TV, lit on both sides.|شرائح خشبية خلف الشاشة بإضاءة جانبية.
কাচের ডিজাইন|Glass design|تصميم الزجاج
১১০ | ১০০ | ১১০ সেমি ভাগে একটাই ফ্রস্টেড ব্যান্ড, দুই পাশে সরু সোনালি রেখা।|One frosted band across 110 | 100 | 110 cm sections with thin gold lines.|شريط مصنفر واحد على أقسام ١١٠ و١٠٠ و١١٠ سم بخطوط ذهبية.
টেনে ঘোরাও|Drag to rotate|اسحب للتدوير
চাকা বা দুই আঙুলে জুম|Scroll or pinch to zoom|مرّر أو استخدم إصبعين للتكبير
টেনে চারদিকে তাকাও|Drag to look around|اسحب للنظر حولك
W A S D বা তীর চিহ্নে হাঁটো|Walk with W A S D or arrows|تحرّك بالأزرار أو الأسهم
E / Q: উপরে / নিচে|E / Q: up / down|E / Q: أعلى / أسفل
■ থামাও|■ Stop|■ إيقاف
▶ ট্যুর|▶ Tour|▶ جولة
☀ দিন|☀ Day|☀ نهار
🌇 বিকাল|🌇 Evening|🌇 مساء
☾ রাত|☾ Night|☾ ليل
রাত হয়েছে। বাইরের আলো দেখতে নিচে “দোকানের সামনে” চাপো|It is night. Tap “Shop front” below to see the lights|حل الليل. اضغط "واجهة المحل" لرؤية الأضواء
রাতের ভিউ ☾|Night view ☾|منظر ليلي ☾
অফিস সেজে উঠছে ✨|The office is assembling ✨|المكتب يتشكّل ✨
সব লাইট জ্বলছে|All lights on|كل الأضواء مضاءة
শুধু মুড লাইট (LED)|Mood lights only (LED)|إضاءة هادئة فقط
প্রস্থ ৪.০৫ মি.|Width 4.05 m|العرض ٤٫٠٥ م
দৈর্ঘ্য ৭.০০ মি.|Length 7.00 m|الطول ٧٫٠٠ م
উচ্চতা ৩.৪৫ মি.|Height 3.45 m|الارتفاع ٣٫٤٥ م
কাচ ১১০ সেমি|Glass 110 cm|زجاج ١١٠ سم
দরজা ১০০ সেমি|Door 100 cm|الباب ١٠٠ سم
সোফা|Sofa|الأريكة
টিভি|TV|الشاشة
দরজা|Door|الباب
লোড হয়নি:|Could not load:|تعذّر التحميل:
🎬 গল্প|🎬 Stories|🎬 القصص
👤 লোকজন আছে|👤 People on|👤 مع الأشخاص
👤 লোকজন নেই|👤 People off|👤 بدون أشخاص
🎨 ডিজাইন|🎨 Design|🎨 التصميم
💻 ল্যাপটপ|💻 Laptop|💻 الحاسوب
✨ আরও|✨ More|✨ المزيد
🎆 উদ্বোধন|🎆 Grand opening|🎆 الافتتاح
✨ অফিস সাজানো|✨ Assemble office|✨ تجهيز المكتب
🚁 ড্রোন ভ্রমণ|🚁 Drone flight|🚁 جولة بالدرون
🚚 ভ্যান চালাও|🚚 Drive the van|🚚 قُد الشاحنة
🌧 বৃষ্টি|🌧 Rain|🌧 مطر
💡 ঘরের লাইট|💡 Room lights|💡 إضاءة الغرفة
🚗 রাস্তার গাড়ি|🚗 Traffic|🚗 حركة السير
📍 জায়গার নাম|📍 Place names|📍 أسماء الأماكن
📏 মাপ|📏 Measurements|📏 القياسات
⟳ ঘোরাও|⟳ Rotate|⟳ تدوير
ⓘ তথ্য বিন্দু|ⓘ Info points|ⓘ نقاط المعلومات
বন্ধ করুন|Close|إغلاق
3D-তে ওখানে যাও →|Go there in 3D →|انتقل إليه →
🎬 গল্পটা দেখুন|🎬 Watch a story|🎬 شاهد قصة
নিজে ঘুরে দেখুন|Explore yourself|تجوّل بنفسك
লিনেন (ডিফল্ট)|Linen (default)|كتان (افتراضي)
সাদা|White|أبيض
গ্রেজ|Greige|رمادي بيج
সেজ|Sage|مريمي
নেভি|Navy|كحلي
স্ট্রাইপ|Stripe|مخطط
ডায়মন্ড|Diamond|معيني
ফুলেল|Floral|زهري
রুট ওয়েভ|Route wave|موجة المسار
সাদা ইট|White brick|طوب أبيض
ব্র্যান্ড তীর|Brand arrow|سهم الهوية
আরবি তারা|Arabic star|نجمة عربية
হানিকম্ব|Honeycomb|خلية النحل
আর্ট ডেকো|Art deco|آرت ديكو
হেরিংবোন|Herringbone|عظم السمكة
ফ্লুটেড প্যানেল|Fluted panel|ألواح مخددة
লজিস্টিক রুট|Logistic routes|مسارات لوجستية
সংযুক্ত বৃত্ত|Linked circles|دوائر متشابكة
ট্রেলিস|Trellis|تعريشة
টেরাজো|Terrazzo|تيرازو
নেভি পিনস্ট্রাইপ|Navy pinstripe|كحلي بخطوط رفيعة
ইঞ্চিতে সঠিক চওড়া আর উচ্চতা দিন|Enter a valid width and height in inches|أدخل العرض والارتفاع بالبوصة
ফাইল তৈরি হচ্ছে…|Preparing the file…|جارٍ تجهيز الملف…
⬇ ওয়ালপেপার ডাউনলোড:|⬇ Download wallpaper:|⬇ تنزيل ورق الجدران:
দেয়াল|Wall|الجدار
লোগোর দেয়াল|Logo wall|جدار الشعار
লম্বা দেয়াল|Long wall|الجدار الطويل
নিজের মাপ|Custom size|مقاس خاص
চওড়া (ইঞ্চি)|Width (inch)|العرض (بوصة)
উচ্চতা (ইঞ্চি)|Height (inch)|الارتفاع (بوصة)
PDF/SVG স্কেল|PDF/SVG scale|مقياس PDF/SVG
আসল মাপ|Full size|الحجم الحقيقي
১:১০ (ইলাস্ট্রেটরে সুবিধা)|1:10 (easier in Illustrator)|١:١٠ (أسهل في Illustrator)
SVG (ভেক্টর)|SVG (vector)|SVG (متجهي)
সম্পূর্ণ প্ল্যান|Full plan|المخطط الكامل
৪.০৫ × ৭.০০ মিটার|4.05 × 7.00 m|٤٫٠٥ × ٧٫٠٠ م
দরজা থেকে ডেস্ক পর্যন্ত খোলা পথ, এক পাশে অতিথি লাউঞ্জ, অন্য পাশে কাজের কর্নার।|A clear path from door to desk, guest lounge on one side, work corner on the other.|ممر مفتوح من الباب إلى المكتب، صالة ضيوف في جهة وركن عمل في الأخرى.
ব্র্যান্ডের মূল দেয়াল|The main brand wall|جدار الهوية الرئيسي
উঁচু প্যানেলে 3D লোগো, সোনালি রেখা, পেছনে উষ্ণ আলো আর দুই পাশে ওক স্ল্যাট।|3D logo on a raised panel, gold lines, warm light and oak slats.|شعار بارز وخطوط ذهبية وإضاءة دافئة وشرائح بلوط.
অতিথি লাউঞ্জ|Guest lounge|صالة الضيوف
আরামদায়ক অপেক্ষার জায়গা|A comfortable place to wait|مكان انتظار مريح
নেভি সোফা, রুট ম্যাপ আর্ট, ব্র্যান্ড ওয়ালপেপার ও প্যানেল মোল্ডিং।|Navy sofa, route-map art, brand wallpaper and mouldings.|أريكة كحلية ولوحة مسارات وورق جدران الهوية.
টিভি ও কাজের কর্নার|TV and work corner|ركن الشاشة والعمل
প্রেজেন্টেশন ওয়াল|Presentation wall|جدار العروض
ওক স্ল্যাটের উপর টিভি, নিচে স্টোরেজ কাউন্টার আর স্টাফ ডেস্ক।|TV on oak slats with storage counter and staff desk.|شاشة على شرائح البلوط مع خزانة ومكتب موظف.
সামনের অংশ|The front|الواجهة
রাস্তা থেকে প্রথম দেখা|First sight from the road|أول ما يُرى من الطريق
3D সাইনবোর্ড, পরিচ্ছন্ন কাচের ডিজাইন আর আলোকিত প্রবেশপথ।|3D signboard, clean glass and a lit entrance.|لوحة بارزة وزجاج أنيق ومدخل مضاء.
একটি নতুন সকাল|A new morning|صباح جديد
Novarise Logistics-এর অফিস পরিদর্শন|A visit to the Novarise Logistics office|زيارة مكتب نوفارايز
পৌঁছে গেলেন|Arrived|وصلوا
স্বাগতম|Welcome|أهلاً وسهلاً
ডিজাইন করা কাচের প্রবেশদ্বার|The designed glass entrance|المدخل الزجاجي
নেভি সোফা, রুট ম্যাপ আর ব্র্যান্ড ওয়ালপেপার|Navy sofa, route map and brand wallpaper|أريكة كحلية وخريطة وورق الهوية
ব্র্যান্ডের মূল পরিচয়|The heart of the brand|قلب الهوية
ল্যাপটপে পুরো পরিকল্পনা|The whole plan on the laptop|الخطة كاملة على الحاسوب
কোথায় কী কাজ হয়েছে, এক নজরে|Every change at a glance|كل ما تم في لمحة
অনুমোদিত ✓|Approved ✓|تمت الموافقة ✓
কাজ চমৎকার হয়েছে|Excellent work|عمل ممتاز
▲ গতি, ▼ ব্রেক, ◀ ▶ স্টিয়ারিং|▲ speed, ▼ brake, ◀ ▶ steer|▲ سرعة، ▼ فرامل، ◀ ▶ توجيه
(বা W A S D)|(or W A S D)|(أو W A S D)
ড্রোন শহর ঘুরে দেখাচ্ছে|The drone is touring the town|الدرون يتجول في المدينة
থামাতে আবার বোতাম চাপো|Press the button again to stop|اضغط الزر مرة أخرى للإيقاف
বৃষ্টি নামল 🌧 (রাতের ভিউতে আরও সুন্দর)|Rain 🌧 (even better at night)|بدأ المطر 🌧
আকাশ পরিষ্কার|Clear sky|السماء صافية
NOVARISE অফিস|NOVARISE office|مكتب NOVARISE
বাজার|Bazaar|السوق
সেন্ট্রাল মার্কেট|Central market|السوق المركزي
পার্কিং|Parking|المواقف
ওয়ালপেপার (২১টি)|Wallpapers (21)|ورق الجدران (٢١)
মেঝে|Floor|الأرضية
কাঠের রং|Wood colour|لون الخشب
স্যুট ১|Suit 1|البدلة ١
স্যুট ২|Suit 2|البدلة ٢
বেইজ টাইল|Beige tile|بلاط بيج
সাদা মার্বেল|White marble|رخام أبيض
গ্রে|Grey|رمادي
কাঠের ফ্লোর|Timber floor|أرضية خشبية
সবুজ|Green|أخضر
মেরুন|Maroon|عنابي
ক্যামেল|Camel|جملي
ওক|Oak|بلوط
স্মোকড|Smoked|مدخّن
ওয়ালনাট|Walnut|جوز
হালকা|Light|فاتح
চারকোল|Charcoal|فحمي
কালো|Black|أسود
স্লেট|Slate|أردوازي
লাল|Red|أحمر
ওক স্ল্যাট|Oak slats|شرائح البلوط
রুট ম্যাপ ছবি|Route map art|لوحة المسارات
সাইনের ব্যাকলাইট|Sign backlight|إضاءة خلفية
গাছ|Plants|النباتات
কার্পেট|Carpet|السجاد
ফার্নিচার|Furniture|الأثاث
ডিফল্ট|Default|افتراضي
সাদা ক্লাসিক|White classic|أبيض كلاسيكي
নেভি এলিগ্যান্ট|Navy elegant|كحلي أنيق
উষ্ণ কাঠ|Warm wood|خشب دافئ
মডার্ন মিনিমাল|Modern minimal|عصري بسيط
ফ্রেশ সেজ|Fresh sage|مريمي منعش
এক ক্লিকে পুরো থিম|One-click themes|أنماط بضغطة واحدة
দেওয়াল আর ঘরের সাজ (চাপলে থাকবে / থাকবে না)|Wall and room details (tap to show or hide)|تفاصيل الغرفة (اضغط للإظهار أو الإخفاء)
আমার পছন্দ|My choice|اختياري
💾 সেভ|💾 Save|💾 حفظ
পছন্দ সেভ হলো|Saved|تم الحفظ
এই ব্রাউজারে সেভ করা যাচ্ছে না|This browser cannot save|المتصفح لا يدعم الحفظ
📂 ফেরাও|📂 Restore|📂 استرجاع
আগে সেভ করো|Save first|احفظ أولاً
সেভ পাওয়া যায়নি|No saved choice found|لا يوجد حفظ
↺ রিসেট|↺ Reset|↺ إعادة
👁 ডিফল্ট দেখো (চেপে ধরো)|👁 Hold to see default|👁 اضغط مطولاً لرؤية الأصل
NOVARISE LOGISTICS  •  অপারেশন ড্যাশবোর্ড|NOVARISE LOGISTICS  •  Operations dashboard|NOVARISE  •  لوحة العمليات
ডেমো ডেটা (নমুনা সংখ্যা)|Demo data (sample figures)|بيانات تجريبية
গুদামে|In warehouse|في المستودع
পথে|On the way|في الطريق
পৌঁছে গেছে|Delivered|تم التسليم
সময়মতো|On time|في الوقت
লাইভ রুট: কোন গাড়ি কোথায়|Live routes: where each vehicle is|المسارات المباشرة
গাড়ি NV-07  •  পথে|Vehicle NV-07  •  on the way|المركبة NV-07  •  في الطريق
Jeddah → Riyadh, আজই পৌঁছাবে|Jeddah → Riyadh, arrives today|جدة ← الرياض، تصل اليوم
সাপ্তাহিক ডেলিভারি|Weekly deliveries|التوصيل الأسبوعي
আজকের কাজের অবস্থা|Today's work status|حالة عمل اليوم
সম্পন্ন|Done|مكتمل
চলছে|In progress|جارٍ
অপেক্ষায়|Waiting|بالانتظار
শনি|Sat|سبت
রবি|Sun|أحد
সোম|Mon|اثنين
মঙ্গল|Tue|ثلاثاء
বুধ|Wed|أربعاء
বৃহঃ|Thu|خميس
শুক্র|Fri|جمعة
জরুরি অর্ডার|Urgent order|طلب عاجل
ওষুধের পার্সেল  •  আজ রাতেই পৌঁছাতে হবে|Medicine parcel  •  must arrive tonight|طرد أدوية  •  يجب أن يصل الليلة
কাছের রাইডার নিযুক্ত করা হলো ✓|Nearest rider assigned ✓|تم تكليف أقرب سائق ✓
ডেমো|Demo|تجريبي
একটি পার্সেলের যাত্রা|A parcel's journey|رحلة طرد
দোকান থেকে গ্রাহকের হাতে|From the shop to the customer|من المتجر إلى العميل
পিকআপ|Pickup|الاستلام
দোকান থেকে পার্সেল বুঝে নেওয়া|Collecting the parcel from the shop|استلام الطرد من المتجر
গুদামে বাছাই|Sorting at the warehouse|الفرز في المستودع
স্ক্যান হলো, ঠিকানা অনুযায়ী আলাদা|Scanned and sorted by address|مسح وفرز حسب العنوان
কোম্পানির গাড়িতে গন্তব্যের দিকে|Heading out in our own vehicle|في مركبتنا إلى الوجهة
পৌঁছে গেছে ✓|Delivered ✓|تم التسليم ✓
বন্দর থেকে দোকান|Port to shop|من الميناء إلى المتجر
বড় চালানের পুরো পথ|The whole road of a big shipment|رحلة شحنة كبيرة
কন্টেইনার খালাস|Container unloading|تفريغ الحاوية
জাহাজ থেকে সরাসরি আমাদের ট্রেলারে|From the ship straight to our trailer|من السفينة إلى مقطورتنا
মহাসড়কে|On the highway|على الطريق السريع
নিরাপদে শহরের পথে|Safely towards town|بأمان نحو المدينة
গুদামে নামানো|Unloading at the warehouse|التنزيل في المستودع
ফর্কলিফটে তাকে তাকে সাজানো|Shelved by forklift|ترتيب بالرافعة الشوكية
দোকানে পৌঁছাল ✓|Arrived at the shop ✓|وصلت إلى المتجر ✓
পাইকারি বাজার পর্যন্ত|All the way to the market|حتى سوق الجملة
বৃষ্টির রাতে জরুরি ডেলিভারি|Urgent delivery on a rainy night|توصيل عاجل في ليلة ممطرة
রাত ৯টা, ঝুম বৃষ্টি|9 pm, heavy rain|التاسعة مساءً ومطر غزير
অফিসে জরুরি অর্ডার এলো|An urgent order reaches the office|طلب عاجل يصل المكتب
সাথে সাথে রওনা|Off at once|انطلاق فوري
আবহাওয়া যেমনই হোক|Whatever the weather|مهما كان الطقس
অফিস থেকে লাইভ নজরে|Watched live from the office|متابعة مباشرة من المكتب
সময়ের আগেই পৌঁছাল ✓|Arrived early ✓|وصل قبل الموعد ✓
ম্যানেজমেন্ট ড্যাশবোর্ড ও লাইভ ট্র্যাকিং|Management dashboard and live tracking|لوحة الإدارة والتتبع المباشر
আজকের কাজের হিসাব|Today's operations|عمليات اليوم
বড় ডিসপ্লেতে পুরো অপারেশন|Everything on the big screen|كل شيء على الشاشة الكبيرة
ম্যাপ থেকে রাস্তায়|From map to road|من الخريطة إلى الطريق
গাড়ি NV-07, লাইভ|Vehicle NV-07, live|المركبة NV-07 مباشر
সব কিছু নজরে ✓|Everything in view ✓|كل شيء تحت المتابعة ✓
৩০ সে.|30 s|٣٠ ث
৭২ সে.|72 s|٧٢ ث
২১ সে.|21 s|٢١ ث
অফিস পরিদর্শন|Office visit|زيارة المكتب
🗺 শহরের ম্যাপ|🗺 City map|🗺 خريطة المدن
📍 পার্সেল ট্র্যাক|📍 Track parcel|📍 تتبع الطرد
🚚 গাড়ি ও সার্ভিস|🚚 Fleet & services|🚚 الأسطول والخدمات
🧾 কোটেশন|🧾 Quote|🧾 عرض سعر
👔 ব্র্যান্ড কিট|👔 Brand kit|👔 أدوات الهوية
📌 ঠিকানা|📌 Address|📌 العنوان
🔇 সাউন্ড|🔇 Sound|🔇 الصوت
🔊 সাউন্ড|🔊 Sound|🔊 الصوت
উমলুজ থেকে আশেপাশের শহর|Cities around Umluj|المدن حول أملج
শহরের নামে চাপ দিন।|Tap a city name.|اضغط على اسم المدينة.
ম্যাপটি নকশা আকারে। দূরত্ব সরল রেখায় আনুমানিক, সড়কপথে বেশি হবে।|Schematic map. Distances are approximate straight lines; road distances are longer.|خريطة توضيحية. المسافات تقريبية بخط مستقيم، وبالطريق أطول.
আশেপাশে|Nearby|القريبة
পুরো সৌদি|All Saudi|كل المملكة
অফিস এখানে|office is here|المكتب هنا
উমলুজ থেকে দিক|Direction from Umluj|الاتجاه من أملج
দূরত্ব (কিমি)|Distance (km)|المسافة (كم)
উত্তরে|North|شمالاً
উত্তর-পূর্বে|North-east|شمال شرق
পূর্বে|East|شرقاً
দক্ষিণ-পূর্বে|South-east|جنوب شرق
দক্ষিণে|South|جنوباً
দক্ষিণ-পশ্চিমে|South-west|جنوب غرب
পশ্চিমে|West|غرباً
উত্তর-পশ্চিমে|North-west|شمال غرب
উমলুজ|Umluj|أملج
আল ওয়াজহ|Al Wajh|الوجه
দুবা|Duba|ضباء
তাবুক|Tabuk|تبوك
নিওম|NEOM|نيوم
আল উলা|AlUla|العلا
মদিনা|Madinah|المدينة المنورة
ইয়ানবু|Yanbu|ينبع
রাবিগ|Rabigh|رابغ
জেদ্দা|Jeddah|جدة
মক্কা|Makkah|مكة المكرمة
তায়েফ|Taif|الطائف
হাইল|Hail|حائل
বুরাইদা|Buraydah|بريدة
রিয়াদ|Riyadh|الرياض
দাম্মাম|Dammam|الدمام
আবহা|Abha|أبها
জাজান|Jazan|جازان
পার্সেল ট্র্যাক করুন (ডেমো)|Track a parcel (demo)|تتبع الطرد (تجريبي)
খুঁজুন|Search|بحث
একটি নম্বর লিখুন|Enter a number|أدخل رقماً
অর্ডার গ্রহণ|Order received|استلام الطلب
পথে আছে|In transit|في الطريق
ডেলিভারি|Delivery|التسليم
নমুনা তথ্য। আসল ট্র্যাকিং কোম্পানির সিস্টেমের সাথে যুক্ত করলে হবে।|Sample data. Real tracking needs a link to the company's system.|بيانات تجريبية. التتبع الفعلي يتطلب ربطه بنظام الشركة.
গাড়ি ও সার্ভিস|Fleet and services|الأسطول والخدمات
ডেলিভারি মোটরসাইকেল|Delivery motorbike|دراجة توصيل
ছোট পার্সেল আর জরুরি কাগজ|Small parcels and urgent documents|طرود صغيرة ومستندات عاجلة
শহরের ভেতরে দ্রুততম|Fastest inside town|الأسرع داخل المدينة
ছোট ভ্যান|Small van|فان صغير
দোকান ও বাসার পার্সেল|Shop and home parcels|طرود المتاجر والمنازل
ঢাকা বডি, ধুলা ও রোদ থেকে সুরক্ষিত|Closed body, safe from dust and sun|صندوق مغلق يحمي من الغبار والشمس
মাঝারি মাল ও যন্ত্রপাতি|Medium loads and equipment|حمولات متوسطة ومعدات
খোলা বডি, দ্রুত ওঠানামা|Open bed, quick loading|صندوق مفتوح وتحميل سريع
বক্স ট্রাক|Box truck|شاحنة صندوقية
দোকান ও গুদামের বড় চালান|Large shop and warehouse loads|شحنات كبيرة للمتاجر والمستودعات
তালাবদ্ধ বড় বক্স|Large lockable box|صندوق كبير بقفل
ফ্রিজার ট্রাক|Refrigerated truck|شاحنة مبردة
ঠান্ডায় রাখার পণ্য|Temperature-controlled goods|بضائع مبردة
তাপমাত্রা নিয়ন্ত্রিত|Temperature controlled|تحكم بالحرارة
কন্টেইনার ট্রেলার|Container trailer|مقطورة حاويات
বন্দর থেকে ভারী মাল|Heavy cargo from the port|بضائع ثقيلة من الميناء
দূরপাল্লার পরিবহন|Long-haul transport|نقل المسافات الطويلة
কোটেশন অনুরোধ|Request a quotation|طلب عرض سعر
কোথা থেকে|From|من
কোথায়|To|إلى
মালের ধরন|Type of goods|نوع البضاعة
কাগজ / ছোট পার্সেল|Documents / small parcel|مستندات / طرد صغير
সাধারণ মাল|General cargo|بضائع عامة
কন্টেইনার|Container|حاوية
ওজন (কেজি)|Weight (kg)|الوزن (كجم)
প্রস্তাবিত গাড়ি|Suggested vehicle|المركبة المقترحة
লেখা কপি করুন|Copy text|نسخ النص
হোয়াটসঅ্যাপে পাঠান|Send on WhatsApp|إرسال عبر واتساب
কপি হলো|Copied|تم النسخ
ব্র্যান্ড কিট|Brand kit|أدوات الهوية
নাম আর ফোন নম্বরের জায়গা খালি রাখা আছে। SVG ইলাস্ট্রেটরে খুলে বসান।|Name and phone are left blank. Open the SVG in Illustrator to fill them.|الاسم والهاتف فارغان. افتح ملف SVG لإضافتهما.
ভিজিটিং কার্ড (সামনে)|Business card (front)|بطاقة العمل (أمام)
ভিজিটিং কার্ড (পেছনে)|Business card (back)|بطاقة العمل (خلف)
আইডি কার্ড|ID card|بطاقة الهوية
পার্সেল স্টিকার|Parcel label|ملصق الطرد
গাড়ির স্টিকার|Vehicle decal|ملصق المركبة
ইউনিফর্ম বুক ব্যাজ|Uniform badge|شارة الزي
অফিসের ঠিকানা|Office address|عنوان المكتب
ঠিকানা কপি করুন|Copy address|نسخ العنوان
ম্যাপে দেখুন|Show on map|عرض على الخريطة
← অফিসে ফিরুন|← Back to office|← العودة للمكتب
মানুষের আস্থাই আমাদের শুরু|It starts with people's trust|بدايتنا ثقة الناس
প্রতিটি পার্সেল যত্নে|Every parcel handled with care|كل طرد بعناية
জেদ্দা থেকে আশেপাশের শহর|Cities around Jeddah|المدن حول جدة
জেদ্দা থেকে দিক|Direction from Jeddah|الاتجاه من جدة
জেদ্দা থেকে সারা দেশে|From Jeddah to the whole Kingdom|من جدة إلى كل المملكة
উমলুজ থেকে সারা দেশে|From Umluj to the whole Kingdom|من أملج إلى كل المملكة
আগামীর স্বপ্ন (কল্পচিত্র)|The road ahead (a vision)|رؤية المستقبل (تصوّر)
শুরুটা ছোট|A small beginning|بداية صغيرة
একটি অফিস, একটি গাড়ি|One office, one van|مكتب واحد وسيارة واحدة
বহর বড় হবে|The fleet will grow|الأسطول سيكبر
নানা কাজের নানা গাড়ি|A vehicle for every job|مركبة لكل مهمة
নিজের গুদাম|Our own warehouse|مستودعنا الخاص
বড় পরিসরে সেবা|Service at scale|خدمة على نطاق أوسع
সারা দেশে নেটওয়ার্ক|A nationwide network|شبكة في كل المملكة
এটি একটি স্বপ্নের কল্পচিত্র|An illustration of a vision|تصوّر لطموحنا
`;
const DICT = new Map(WORDS.trim().split("\n").map(row => {
  const cell = row.split("|");
  // a few Bangla rows contain "|" themselves (the glass measurement)
  if (cell.length > 3) return [cell.slice(0, 3).join("|").trim(), [cell.slice(3, 6).join("|").trim(), cell.slice(6).join("|").trim()]];
  return [cell[0].trim(), [cell[1], cell[2]]];
}));
let lang = "bn";
function T(s) {
  if (lang === "bn" || !s) return s;
  const i = lang === "en" ? 0 : 1, key = s.trim(), hit = DICT.get(key);
  if (hit) return s.replace(key, hit[i]);
  if (key.includes(" — ")) return key.split(" — ").map(T).join(" — ");
  const left = key.match(/^বাকি সময়\s+(\d+) মিনিট$/);
  if (left) return i ? "الوقت المتبقي " + left[1] + " دقيقة" : left[1] + " minutes left";
  const pc = key.match(/^(\S+)\s+(\d+%)$/);
  if (pc && DICT.has(pc[1])) return DICT.get(pc[1])[i] + "  " + pc[2];
  const dl = key.match(/^(PDF|SVG) ডাউনলোড হলো.*$/);
  if (dl) return i ? "تم تنزيل " + dl[1] : dl[1] + " downloaded";
  return s;
}
// canvases: translate at the moment of drawing
const txtBase = txt;
txt = (s, ...rest) => txtBase(T(String(s)), ...rest);
const drawMapBase = drawMap;
drawMap = function () {
  if (lang === "bn") return drawMapBase();
  const f = mc.fillText;
  mc.fillText = function (s, x, y) { f.call(this, T(s), x, y); };
  drawMapBase();
  mc.fillText = f;
};
// the page: remember the Bangla original of every text and swap it
const originals2 = new WeakMap();
function translateNode(n) {
  if (n.nodeType === 3) {
    let rec = originals2.get(n);
    if (!rec || n.nodeValue !== rec.shown) rec = {bn:n.nodeValue, shown:n.nodeValue};
    rec.shown = T(rec.bn);
    originals2.set(n, rec);
    if (n.nodeValue !== rec.shown) n.nodeValue = rec.shown;
  } else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.tagName) && !(n instanceof SVGElement)) {
    if (n.title) { n.dataset.bnTitle ||= n.title; const t = T(n.dataset.bnTitle); if (n.title !== t) n.title = t; }
    n.childNodes.forEach(translateNode);
  }
}
new MutationObserver(list => {
  for (const m of list) {
    if (m.type === "characterData") translateNode(m.target);
    else m.addedNodes.forEach(translateNode);
  }
}).observe(document.body, {subtree:true, childList:true, characterData:true});
function setLang(l) {
  lang = l;
  document.documentElement.lang = l;
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === l));
  translateNode(document.body);
}
document.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => setLang(b.dataset.lang));
if (hash.has("lang")) setTimeout(() => setLang(hash.get("lang")), 0);
// test hooks for screenshots
setTimeout(function wait() {
  if (!$("swatches").children.length) return setTimeout(wait, 150);
  const set = hash.get("set");
  if (!set) return;
  if (set === "map" || set === "mapall") { $("netBtn").click(); if (set === "mapall") $("netAll").click(); glide.dur = 0.01; revealStart = -10; }
  if (set === "track") { $("trackBtn").click(); $("trackGo").click(); }
  if (set === "show") { $("shopBtn").click(); glide.dur = 0.01; }
  if (set === "quote") $("quoteBtn").click();
  if (set === "kit") { $("kitBtn").click(); glide.dur = 0.01; }
}, 300);

// =====================================================================================
//  The new floor plan (design, colours and furniture are the original ones): cameras, seats, paths
// =====================================================================================
const put = (list, i, o) => Object.assign(list[i], o);

[[2, [1.25,1.8,-1.5], [-1.6,0.8,-3.9]], [4, [0.15,1.95,-6.8], [-0.1,1.1,-1.0]]].forEach(([i, p, t]) => put(VIEWS, i, {p, t}));
dots[1].v.set(-0.45, 0.85, -5.3);
PLAN.splice(0, PLAN.length, [-1.99,-0.24,-6.14,-5.34], [-2,-1.5,-6.92,-6.3], [-2,-1.2,-5.12,-4.25], [-2,-1.2,-4.22,-2.3],
            [0.5,1.36,-3.85,-2.05], [1.37,1.97,-2.55,-2.05], [1.6,2.01,-5.04,-4.24], [1.17,1.99,-6.9,-5.1], [0.42,0.94,-6.58,-5.42],
            [1.45,1.95,-3.25,-2.75], [1.45,1.95,-3.87,-3.37], [-2,-1.2,-2.27,-1.37], [1.66,1.99,-1.78,-1.46]);

// ---------------- where the two people sit, and the office-visit film
CSEAT.splice(0, 4, -0.9, -6.5, 0, 0.77);
MSEAT.splice(0, 4, 1.56, -6.26, -Math.PI / 2, -0.2);
SCRIPT.ceo = [
  hold(0, "gone"),
  hold(9.2, "sit", 0.55, 3.55, Math.PI), hold(10.4, "stand", 0.55, 3.1, Math.PI),
  hold(11.6, "up", 0.45, 2.9, Math.PI),
  walk(14.2, 18.6, [[0.45,2.9],[0.0,1.6],[0.0,-0.8],[-0.35,-2.7]]),
  hold(18.6, "look", -0.35, -2.7, HEADING(-1, -0.25)), hold(22.4, "look", -0.35, -2.7, HEADING(1, -0.4)),
  hold(26.2, "up", -0.35, -2.7, Math.PI),
  walk(28.6, 33.8, [[-0.35,-2.7],[0.05,-4.9],[0.05,-6.55],[CSEAT[0],CSEAT[1]]]),
  hold(33.8, "sit", CSEAT[0], CSEAT[1], 0),
  hold(53.2, "sit", CSEAT[0], CSEAT[1], CSEAT[3]),
  hold(58.4, "sitWave", CSEAT[0], CSEAT[1], 0.2),
];
SCRIPT.manager = [
  hold(0, "gone"),
  hold(9.8, "sit", 1.95, 3.55, Math.PI), hold(11.0, "stand", 2.0, 3.1, Math.PI),
  hold(12.2, "up", 2.0, 3.0, HEADING(-0.4, -1)),
  walk(14.6, 19.8, [[2.0,3.0],[0.5,2.4],[0.08,0.9],[0.0,-0.9],[0.1,-1.8]]),
  hold(19.8, "point", 0.1, -1.8, HEADING(-1, -0.8)), hold(23.0, "point", 0.1, -1.8, HEADING(0.7, -1)),
  hold(26.2, "point", 0.1, -1.8, HEADING(-0.1, -1)),
  walk(29.2, 34.4, [[0.1,-1.8],[0.05,-4.4],[1.05,-5.4],[MSEAT[0],MSEAT[1]]]),
  hold(34.6, "sitShow", MSEAT[0], MSEAT[1], MSEAT[3]),
  hold(53.2, "sit", MSEAT[0], MSEAT[1], MSEAT[3]),
  hold(58.4, "sitWave", MSEAT[0], MSEAT[1], -0.7),
];
CAM.splice(0, CAM.length,
  ...CAM.filter(c => c[0] < 20.4),
  [20.4, [1.35,1.8,-1.0], [-1.2,0.9,-3.6], 1], [24.0, [1.1,1.75,-1.4], [-1.3,0.9,-3.9]],
  [24.2, [-1.4,1.85,-0.9], [1.4,0.9,-3.9], 1], [26.0, [-1.3,1.8,-1.4], [1.5,1.1,-4.4]],
  [26.2, [-0.4,1.6,-1.2], [-0.1,1.4,-6.8], 1], [29.0, [0.0,1.65,-2.2], [-0.2,1.4,-7]],
  [29.2, [0.9,2.55,-2.2], [-0.5,0.7,-5.8], 1], [34.4, [0.4,2.1,-3.5], [-0.2,0.9,-6.3]],
  [34.6, [0.3,1.8,-3.3], [0.2,0.9,-6.3], 1], [38.0, [0.1,1.6,-4.0], [0.2,0.95,-6.4]],
  [38.2, [-1.55,1.75,-6.9], [-0.75,0.85,-5.75], 1], [40.4, [-0.9,1.28,-6.22], [-0.9,0.9,-5.74]],
  [53.0, [-0.9,1.28,-6.22], [-0.9,0.9,-5.74]],
  [53.2, [0.2,1.7,-3.6], [0.1,1.0,-6.4], 1], [58.0, [0.05,1.6,-4.1], [0.0,1.05,-6.4]],
  [58.4, [-0.5,1.95,-1.8], [0.0,1.1,-6.3], 1], [61.0, [0.0,1.95,-0.9], [0.0,1.2,-6]],
  [61.2, [0.4,2.2,6.0], [0.0,3.2,0], 1], [66.0, [-6,6,15], [1,3.4,0]], [72.0, [-22,12,26], [4,4,0]]);
lapScreen.position.set(-0.9, 0.915, -5.7815);

put(SHOTS, 2, {p:[1.25,1.8,-1.4], t:[-1.6,0.8,-4.0]});
put(SHOTS, 3, {d:"ওক স্ল্যাটের উপর টিভি, সামনে স্টাফ ডেস্ক আর পাশে স্টোরেজ।"});

// ---------------- other stories that start inside the office (the TV stays on its wall)
const inOffice = (id, until, list) => {
  const base = STORIES[id].frame;
  STORIES[id].frame = function (t, dt, k) {
    base.call(this, t, dt, k);
    if (t < until) shots(list, t);
  };
};
inOffice("rain", 6, [[0,[-0.3,2.1,-2.9],[0.1,0.9,-6.4]],[2.6,[-0.9,2.0,-4.9],[1.6,1.7,-3.9]],[6,[-0.3,1.9,-4.3],[1.9,1.9,-3.6]]]);
inOffice("dash", 20, [[0,[-0.4,2.2,-2.8],[0.2,0.9,-6.4]],[2.4,[-0.8,2.0,-5.0],[1.5,1.6,-4.0]],[5,[-0.2,1.9,-4.4],[1.9,1.9,-3.6]]]);
inOffice("opening", 7, [[0,[0.2,2.2,-1.1],[-0.2,1.0,-6.4]],[7,[0.2,1.7,-3.7],[-0.1,1.0,-6.4]]]);

DICT.set("ওক স্ল্যাটের উপর টিভি, সামনে স্টাফ ডেস্ক আর পাশে স্টোরেজ।",
         ["TV on oak slats, staff desk in front and storage beside it.", "شاشة على ألواح البلوط، أمامها مكتب الموظفين وبجانبها التخزين."]);
const AREA = {"roads":[[3.6,[20.47,9.5,32.96,57.72,34.25,64.52,35.39,70.56,37.04,79.26,37.79,85.6,37.87,93.46,37.93,94.61,37.38,101.32,35.98,108.02,34.16,112.84,32.55,117.12,27.43,127.72,15.85,144.01,10.56,149.33,5.09,153.84,3.49,155.16,-4.91,160.45,-13.59,164.32,-33.67,171.18,-35.71,171.84,-47.52,175.01,-56.33,175.56,-65.44,174.81,-73.65,172.79,-79.45,170.05,-85.22,165.6,-96.84,158.03,-101.01,155.32,-106.63,152.52,-113.35,150.5,-120.67,149.43,-129.14,149.76,-138.42,151.57,-146.88,154.92,-152.04,158.62,-152.36,158.85,-161.47,167.29,-168.21,176.38,-180.89,195.68,-187.47,206.1,-191.93,211.29,-201.81,218.11,-208.11,221.37,-210.97,223.41,-222.58,229.01,-235.16,234.05,-245.27,237.41,-249.59,238.84,-285.65,251.82,-296.09,255.18,-301.38,255.99,-306.22,255.04,-309.06,253.98,-311.91,252.04,-315.61,247.89,-318.65,241.29,-320.53,235.32,-321.22,229.48,-321.08,222.65,-318.4,217.44,-315.33,214.4,-314.02,213.23,-309.69,209.35,-308.64,208.4,-299.62,198.84,-297.09,193.89,-296.23,187.07,-296.24,185.17,-296.27,181.28,-302.84,154.29,-302.41,145.21,-299.49,134.39,-291.45,118.97,-286.92,109.17,-283.29,98.36,-280.75,80.71,-280.29,78.55,-279.59,75.45,-278.92,65.94,-280.18,59.43,-282.41,53.49,-284.1,49.89,-286.68,46.43,-289.74,43.7,-294.62,40.54,-300.39,39.04,-302.56,38.75,-306.16,38.9,-311.24,40.2,-313.79,41.2,-316.46,42.25,-325.73,45.78,-332.08,48.07,-337.45,49.96,-342.75,50.96,-348.55,50.78,-354.26,49.87,-359.06,48.14,-363.79,46.43,-366.89,44.65,-369.04,42.88,-374.27,37.54,-377.48,33.56,-380.31,27.59,-383.53,17.46,-387.85,-0.58,-388.51,-6.65,-388.89,-10.1,-388.91,-15.93,-388.77,-21.99,-387.32,-30.13,-385.49,-36.24,-382.72,-42.17,-380.17,-46.51,-372.27,-59.97,-358.29,-81.86,-357.47,-83.44,-356.68,-85.42,-355.94,-89.17,-355.36,-91.83]],[3.6,[22.32,6.23,18.39,3.53,10.1,0.76,4.21,0.8,-3.66,4.54,-6.24,7.01,-13.29,20.61,-15.81,25.71,-20.69,32.29,-26.02,38.29,-36.69,44.47,-48.59,48.35,-60.49,49.06,-65.04,47.63,-69.55,46.06,-74.53,43.06,-79.5,38.29,-83.59,32.29,-86.61,21.71,-86.79,17.29,-86.43,12.35,-84.92,8.61,-76.13,-9.28,-75.42,-10.77,-62.61,-35.43,-58.46,-43.42,-52.5,-53.54,-21.76,-68.83,-13.58,-75.86,-9.65,-81.77,-7.37,-86.48,-5.91,-94.22]],[3.6,[-70.4,-42.36,-69.84,-34.81,-69.88,-29.87,-71.09,-25.34,-76.35,-15.38,-78.54,-12.84,-83.81,-6.73,-94.18,0.57,-100.15,3.68,-118.81,13.56,-123.79,20.45,-126.81,31.21,-131.66,47.07,-132.67,50.98,-136.22,59.2,-139.06,65.8,-142.96,73.09,-146.53,79.75,-154.66,88.85,-163.88,95.28,-176.4,99.86,-184.38,100.48,-195.01,100.3,-207.94,98.7,-220.36,92.71,-226.11,87.15,-229.85,78.16]],[3.6,[-323.28,220.55,-324.94,226.69,-324.35,231.92,-323.63,236.86,-322.71,240.81,-320.76,245.04,-317.59,250.75,-314.7,254.0,-311.58,256.17,-306.97,258.31,-302.52,259.11,-296.97,258.67,-291.3,257.16,-256.9,245.13,-248.45,242.15,-244.3,240.71,-221.65,232.8,-210.27,227.59,-207.31,225.85,-200.41,221.81,-192.15,216.04,-189.95,214.13,-184.19,208.26,-178.76,199.37,-168.84,183.76,-160.37,171.48,-151.65,162.38,-147.63,159.43,-142.58,156.91,-136.35,154.64,-129.97,153.38,-122.17,152.74,-114.51,153.56,-106.05,156.61,-99.01,160.62,-83.54,171.45,-82.25,172.28,-75.52,175.87,-66.05,178.05,-56.45,178.74,-47.76,178.3,-46.99,178.27,-34.44,174.72,-32.31,174.11,-29.46,173.31,-25.14,172.09,-4.86,163.85,3.42,159.18,7.4,156.06,12.18,152.31,18.92,145.61,25.46,136.83,30.36,129.17,35.43,119.06,37.22,114.13,38.98,109.28,40.49,102.83,41.24,96.8,41.34,89.66,41.37,86.94,40.24,77.67,37.8,63.45,36.51,55.96,33.36,43.63,23.8,11.51,22.32,6.23,-5.91,-94.22,-10.04,-110.99,-29.94,-181.41,-36.51,-203.06,-37.58,-208.41,-42.38,-216.0,-47.71,-220.41,-51.79,-221.4,-54.99,-222.17,-123.93,-202.58,-129.79,-198.7,-142.23,-184.94,-152.71,-180.53,-159.11,-180.53,-185.58,-183.35,-191.98,-182.82,-261.43,-163.51,-343.05,-140.82,-361.88,-135.47,-428.17,-121.66,-430.4,-121.41,-433.31,-120.49,-435.7,-119.86,-493.9,-104.48,-506.59,-100.57,-518.19,-97.77,-521.56,-95.89,-536.86,-91.53,-553.55,-86.31,-569.59,-81.93,-602.06,-73.07,-604.78,-72.32,-610.69,-70.71,-630.57,-65.07,-643.03,-61.24,-645.77,-60.46,-688.24,-48.17,-713.24,-41.11,-716.02,-40.28,-739.8,-33.07,-758.84,-27.3,-792.59,-17.78,-822.41,-9.08,-859.87,1.63,-889.91,9.79]],[3.6,[226.56,138.93,210.56,142.07,201.4,144.77,190.81,147.89,178.36,151.56,173.58,152.27,153.04,155.31,145.49,157.3,143.9,157.74,131.94,161.05,119.63,164.52,117.41,165.15,99.52,170.19,95.96,171.2,85.59,173.24,79.32,174.47,69.09,176.49,46.64,181.86,37.1,184.14,33.11,185.09,29.46,185.27,27.12,185.39,19.92,184.59,12.46,182.67,6.62,180.06,2.76,177.6,1.35,175.83,1.07,175.3,-4.86,163.85]],[3.6,[122.81,28.8,129.05,34.42,131.72,37.24,149.2,62.36,149.89,63.35,151.71,65.96,156.15,72.14,167.92,80.52,181.69,88.86,182.13,89.13,194.79,98.84,198.65,102.67,203.81,107.79,210.55,114.48,212.12,116.04,228.33,131.04,232.41,132.98,236.32,133.25,238.93,132.85,243.43,132.15,248.85,131.22,257.52,129.75,258.98,129.5,280.66,129.3,282.52,129.28,294.16,129.48,299.33,129.25,306.35,128.24,308.73,127.96,323.31,124.54,325.79,123.96,328.49,123.32,340.89,118.56,352.04,114.28,356.51,113.95,358.39,114.45,360.25,114.94,371.05,120.09,373.03,121.04,374.69,121.34,392.1,120.69,409.54,120.03,414.75,119.84,416.0,119.79,425.91,119.64,428.76,120.9,432.21,123.67,434.26,124.38,435.14,124.69,438.07,124.76,448.63,123.61,468.11,121.48]],[2.2,[-144.68,84.13,-139.17,88.49,-130.42,95.41,-119.69,103.88,-118.56,107.7,-116.86,113.47,-116.15,115.82,-114.51,121.43,-111.4,131.93,-106.63,152.52]],[2.2,[-111.4,131.93,-141.51,140.08,-144.26,129.9,-114.51,121.43,-98.81,116.96,-68.38,108.45]],[2.2,[-98.81,116.96,-95.92,127.28,-92.96,137.89,-89.86,149.01,-85.22,165.6]],[2.2,[-116.86,113.47,-104.9,110.1,-70.72,100.47,-41.8,92.32,-38.66,91.43,-25.62,87.76,-14.93,84.74,11.84,77.2,27.31,72.84,35.39,70.56]],[2.2,[-70.72,100.47,-68.38,108.45,-65.53,118.66,-62.49,129.31,-59.27,140.48]],[2.2,[-62.49,129.31,-92.96,137.89]],[2.2,[-95.92,127.28,-65.53,118.66]],[2.2,[-142.96,73.09,-139.13,75.75,-131.98,79.87,-123.48,85.94,-117.82,89.98,-108.98,96.29,-104.9,110.1]],[2.2,[-139.17,88.49,-144.0,94.29,-148.77,98.45,-154.06,102.39,-159.35,106.19,-165.67,110.05,-160.97,119.54,-150.68,113.34,-143.7,108.38,-137.31,102.9,-132.76,98.6,-130.42,95.41,-123.48,85.94,-118.28,77.58,-115.71,71.67,-113.87,66.34,-112.7,60.58,-112.3,56.81,-112.18,55.69,-112.31,53.85,-112.63,49.12,-113.36,39.05,-114.68,32.19,-115.71,28.61,-105.87,24.97,-99.7,45.4,-98.75,48.74,-98.3,50.36,-97.59,51.5,-96.24,53.64,-92.5,59.48,-87.79,64.44,-82.93,69.25,-80.64,70.65,-78.46,72.03,-72.99,75.06,-69.86,76.79,-63.47,80.33,-41.8,92.32]],[2.2,[-118.56,107.7,-138.89,113.71,-140.43,114.43,-141.43,115.47,-142.26,117.63,-143.21,119.11,-144.21,120.33,-147.48,123.72]],[2.2,[-89.86,149.01,-78.33,145.79,-59.27,140.48,-47.01,137.06,-41.06,135.4,-38.16,145.33,-56.05,150.15,-75.22,155.32,-78.33,145.79]],[2.2,[-54.98,106.28,-53.68,111.32,-47.01,137.06]],[2.2,[-53.68,111.32,-34.38,106.22]],[2.2,[-38.66,91.43,-34.38,106.22,-33.35,109.74,-32.06,111.63,-30.47,112.38,-26.83,111.38,-19.6,109.37,-16.88,108.62,-5.88,105.57,4.37,102.74,17.53,99.09,37.87,93.46]],[2.2,[-26.83,111.38,-15.52,153.73]],[2.2,[-16.88,108.62,-5.71,146.62]],[2.2,[4.37,102.74,10.67,124.97,11.27,128.06,10.59,130.4,8.54,132.81,4.37,138.02,3.42,138.94,1.06,141.24,0.19,142.09,-5.71,146.62,-7.17,147.74,-13.17,152.49,-15.52,153.73,-19.62,155.89,-26.3,158.67,-34.8,160.94,-51.88,165.97,-65.91,169.32]],[2.2,[-56.05,150.15,-51.88,165.97]],[2.2,[-5.88,105.57,3.42,138.94]],[2.2,[11.84,77.2,14.62,87.88,17.53,99.09,17.89,102.37,23.53,120.18]],[2.2,[14.62,87.88,-22.59,98.65]],[2.2,[-19.6,109.37,-22.59,98.65,-25.62,87.76,-28.77,76.47,-33.63,59.04,-36.62,48.86]],[2.2,[-28.77,76.47,-39.46,79.08,-44.37,80.29]],[2.2,[-39.46,79.08,-47.26,52.08]],[2.2,[-33.63,59.04,-28.35,56.83,-24.36,55.08,-23.66,54.57,-20.3,52.11,-16.54,49.06,-14.36,47.0,-13.25,45.94,-9.26,41.52,-5.36,36.65,-4.81,35.97,-1.44,31.25,2.53,23.78,3.46,22.03,5.69,20.05,11.82,18.07,24.03,61.24,27.31,72.84]],[2.2,[24.03,61.24,13.89,64.13,3.0,67.24,-7.73,70.29,-18.24,73.29]],[2.2,[-14.93,84.74,-18.24,73.29,-23.66,54.57]],[2.2,[13.89,64.13,2.53,23.78]],[2.2,[3.0,67.24,-5.36,36.65]],[2.2,[-7.73,70.29,-14.36,47.0]],[2.2,[-61.83,52.87,-64.11,58.31,-72.99,75.06]],[2.2,[-64.11,58.31,-53.9,63.84,-63.47,80.33]],[2.2,[-80.64,70.65,-84.21,73.2,-86.76,74.66,-89.55,75.12,-106.02,79.92,-106.43,80.04,-108.83,81.81,-117.82,89.98]],[2.2,[-98.75,48.74,-89.01,45.9,-84.89,51.53,-81.63,55.54,-79.23,58.08,-77.67,59.08,-82.93,69.25]],[2.2,[-131.98,79.87,-127.82,72.3,-125.47,66.62,-123.82,61.79,-123.27,57.27,-123.6,53.77,-124.0,46.36]],[2.2,[-123.6,53.77,-112.31,53.85]],[2.2,[-69.86,76.79,-72.61,82.33,-74.42,84.76,-77.03,85.62,-102.4,92.98,-106.02,79.92]],[2.2,[-235.84,66.05,-232.22,66.55,-229.83,67.91,-227.88,67.77,-222.41,62.55,-221.46,61.59,-208.28,48.23,-194.81,35.89,-190.6,31.43,-187.36,27.07,-187.05,26.47,-184.87,22.23,-183.15,17.49,-181.8,13.95,-177.13,1.82,-175.12,-3.62,-172.81,-7.53,-169.36,-10.87,-164.94,-13.82,-158.6,-15.63,-155.18,-15.93,-150.25,-17.35,-142.76,-20.4,-133.93,-25.17,-128.84,-28.7,-122.03,-34.61,-115.88,-41.86,-106.34,-50.88,-99.24,-58.65]],[2.2,[-106.34,-50.88,-88.49,-40.64,-86.0,-38.45,-84.51,-35.28,-83.86,-31.91,-84.08,-29.54,-84.51,-27.39,-86.24,-24.52,-87.7,-23.03,-88.62,-22.08,-89.84,-21.15,-92.95,-18.79,-96.64,-15.92,-102.7,-11.69,-107.97,-8.6,-113.82,-5.59,-118.14,-3.69,-120.82,-2.51,-127.53,2.08,-155.18,-15.93]],[2.2,[-89.84,-21.15,-101.57,-34.37,-125.66,-13.24,-118.14,-3.69]],[2.2,[-127.95,49.96,-131.66,47.07,-143.45,39.42,-169.36,21.78,-181.8,13.95]],[2.2,[-169.36,21.78,-164.58,9.15,-159.85,-3.35,-136.44,11.74,-137.8,16.45,-138.86,20.77,-140.14,24.51,-140.7,26.15,-141.47,30.95,-143.45,39.42]],[2.2,[-164.58,9.15,-140.14,24.51]],[2.2,[-187.05,26.47,-174.17,34.76,-148.2,51.47,-151.5,59.05,-153.54,62.91,-155.78,67.16,-158.11,71.51,-162.0,75.56,-165.2,78.55,-168.12,80.78,-171.62,82.61,-176.09,83.96,-180.56,84.93,-183.9,85.03,-186.79,85.12,-195.73,84.87,-200.59,84.74,-204.58,83.58,-208.56,81.07,-210.6,78.84,-214.0,73.44,-221.46,61.59]],[2.2,[-153.54,62.91,-164.52,56.24,-172.3,51.52,-178.42,57.89,-182.8,62.04,-190.87,69.77,-192.83,71.67,-195.15,73.92,-195.73,77.3,-195.73,84.87]],[3.6,[-8.5,-93.55,-7.37,-86.48,-2.7,-70.59,1.42,-55.98,12.83,-16.36,14.18,-11.45,16.64,-2.33,18.39,3.53,20.47,9.5]],[2.2,[-2.7,-70.59,-10.71,-63.76,-18.28,-58.39,-32.08,-49.25,-45.18,-42.13,-46.41,-41.46,-62.61,-35.43]],[2.2,[1.42,-55.98,-7.33,-49.12,-13.28,-44.42,-20.72,-39.85,-29.04,-34.71,-37.17,-30.77,-38.7,-29.95,-43.58,-27.33,-50.29,-24.4,-51.13,-23.5,-52.73,-21.78,-57.49,-12.82,-63.13,-2.21,-69.1,9.03,-71.34,14.18,-72.26,18.12,-72.05,22.36,-70.43,26.3,-68.09,29.43,-64.94,32.67,-60.97,34.79,-59.92,34.88,-56.29,35.19,-51.51,34.59,-46.12,33.17,-41.85,31.25,-37.48,29.03,-34.33,26.91,-30.97,23.78,-28.33,19.74,-25.57,14.95,-22.33,7.21,-21.93,6.53,-18.06,-0.06,-15.04,-4.64,-14.6,-5.31,-11.45,-8.04,-6.36,-10.87,-0.67,-12.99,0.52,-13.29,12.83,-16.36]],[2.2,[-51.13,-23.5,-35.37,-15.26,-15.04,-4.64]],[2.2,[-35.37,-15.26,-5.47,-33.59]],[2.2,[0.52,-13.29,-5.47,-33.59,-6.23,-36.16]],[2.2,[-45.18,-42.13,-38.7,-29.95]],[2.2,[-21.93,6.53,-34.85,-0.5,-46.56,-6.87,-57.49,-12.82]],[2.2,[-46.56,-6.87,-64.41,26.52]],[2.2,[-34.85,-0.5,-50.57,30.11]],[2.2,[-132.16,-42.33,-137.19,-57.5,-139.87,-67.01,-142.95,-78.07,-146.23,-89.12,-146.74,-92.21,-145.99,-95.39,-144.77,-97.46,-139.57,-101.27,-133.7,-104.43,-121.48,-110.45,-108.91,-115.73]],[2.2,[-45.16,-134.0,-42.44,-123.95,-31.73,-84.39,-32.12,-82.51,-41.37,-77.88,-51.02,-73.05,-58.56,-69.28,-62.39,-70.29,-75.02,-73.62,-88.18,-77.08]],[2.2,[-89.13,-122.18,-91.26,-122.0,-99.51,-124.86,-101.8,-127.92,-102.63,-131.03,-106.16,-144.22,-106.66,-146.19,-109.32,-155.95,-109.9,-158.05,-117.6,-186.27,-107.67,-189.17,-97.64,-192.09,-86.89,-195.23,-75.54,-198.54,-65.99,-201.33,-54.78,-204.6]],[2.2,[-57.12,-55.93,-58.56,-69.28]],[2.2,[-60.47,-105.88,-51.02,-73.05]],[2.2,[-71.92,-141.63,-92.26,-135.82]],[2.2,[-52.91,-120.79,-49.63,-108.57,-41.37,-77.88]],[2.2,[-102.99,-99.49,-108.91,-115.73,-113.13,-127.33]],[2.2,[-75.02,-73.62,-85.5,-110.94,-89.13,-122.18]],[2.2,[-49.63,-108.57,-60.47,-105.88,-70.92,-103.28]],[2.2,[-73.81,-114.47,-70.92,-103.28,-62.39,-70.29]],[2.2,[-75.17,-153.08,-71.92,-141.63,-68.38,-129.12]],[2.2,[-94.27,-101.53,-102.99,-99.49,-111.49,-94.94,-142.95,-78.07]],[2.2,[-39.25,-150.96,-61.65,-143.93]],[2.2,[-102.63,-131.03,-113.13,-127.33,-133.95,-118.46,-144.64,-113.9]],[2.2,[-42.44,-123.95,-52.91,-120.79,-73.81,-114.47,-85.5,-110.94]],[2.2,[-65.06,-155.97,-61.65,-143.93,-58.32,-132.21]],[2.2,[-89.13,-122.18,-86.94,-121.9,-73.5,-125.79,-45.16,-134.0,-40.26,-135.38,-34.96,-136.97,-21.79,-140.52]],[2.2,[-102.0,-117.75,-99.81,-114.2,-97.33,-113.8,-94.27,-101.53,-88.78,-79.48,-88.18,-77.08]],[2.2,[-17.92,-75.81,-19.62,-82.17,-34.96,-136.97]],[2.2,[-106.16,-144.22,-82.25,-151.06,-75.17,-153.08,-65.06,-155.97,-48.39,-160.74,-42.35,-162.47,-28.6,-166.19]],[2.2,[-139.87,-67.01,-118.5,-79.45,-106.69,-83.87,-111.49,-94.94,-115.02,-104.33,-146.23,-89.12]],[2.2,[-22.33,-142.48,-35.62,-138.77,-40.67,-137.12,-58.32,-132.21,-68.38,-129.12,-69.84,-128.67,-74.08,-127.44,-87.52,-123.52,-89.13,-122.18]],[3.6,[-348.97,-135.54,-341.45,-137.52,-335.55,-139.2,-317.76,-143.7,-295.79,-149.97,-260.61,-160.02,-238.79,-166.25,-193.29,-179.24,-191.27,-179.82,-184.51,-180.53,-165.12,-177.48,-163.19,-177.17,-152.71,-177.7,-142.76,-181.41,-138.14,-184.05,-127.13,-196.76,-121.8,-200.64,-56.59,-218.47,-49.48,-217.23,-44.86,-213.7,-40.42,-207.35,-38.61,-201.02,-29.39,-168.95,-28.6,-166.19,-26.16,-157.67,-22.85,-143.92,-22.33,-142.48,-21.79,-140.52,-12.34,-109.57,-8.5,-93.55,-10.57,-85.93,-14.73,-79.85,-17.92,-75.81,-22.35,-71.97,-24.27,-70.58,-53.4,-56.86,-57.12,-55.93,-73.65,-55.05,-85.02,-58.71,-93.37,-61.4,-96.68,-61.45,-104.32,-61.88,-109.2,-60.9,-115.63,-56.41,-132.16,-42.33,-143.97,-37.4,-155.08,-34.66,-169.23,-31.42,-180.73,-27.56,-186.91,-24.81,-190.15,-20.76,-192.77,-15.95,-196.22,-3.29,-197.52,9.36,-198.05,11.15,-199.87,15.93,-202.6,21.45,-210.59,30.76,-224.29,40.78,-230.2,46.22,-232.09,49.4,-233.94,58.1,-235.84,66.05]],[2.2,[34.39,154.12,41.03,161.48,40.95,162.9,1.07,175.3,-10.69,177.87,-22.21,182.27,-31.06,185.66,-37.28,187.26,-41.68,187.77,-45.84,187.75]],[2.2,[25.46,136.83,34.72,145.76,39.43,148.43,44.06,150.77,45.7,152.17,48.78,154.79,52.65,159.39,54.42,162.31]],[1.8,[5.09,153.84,7.4,156.06]],[2.2,[43.98,163.32,51.05,162.73,54.42,162.31,63.42,158.63,71.92,152.45,72.59,150.69,71.92,148.85,65.69,144.76]],[1.8,[34.16,112.84,37.22,114.13]],[2.2,[1.06,141.24,10.56,149.33]],[2.2,[38.98,109.28,46.76,111.23,49.36,112.82,50.88,115.41,68.47,136.9,71.75,139.32,81.77,144.34,83.2,144.0,85.81,138.49,88.89,139.12,90.27,139.41,93.63,139.24,96.16,139.16,99.35,139.74,101.63,141.66,105.92,147.01,107.94,148.1,111.81,148.43,115.84,147.76,116.27,147.68,128.98,142.33]],[1.2,[45.7,152.17,47.18,143.67,52.14,133.05]],[2.2,[145.49,157.3,148.92,146.51,149.51,143.42,149.18,140.41,148.06,137.61,146.97,134.87,143.88,127.12,142.61,125.95,138.99,123.94,137.96,123.65,118.01,118.09,112.58,116.58,102.66,113.81,86.82,109.4,84.94,108.61,84.04,108.22,76.04,103.71]],[1.2,[76.04,103.71,75.2,104.71,75.2,107.97,76.89,117.0,79.12,126.3]],[1.2,[72.0,123.52,79.12,126.3,85.47,128.79]],[2.2,[112.58,116.58,113.41,128.96,105.25,129.88,103.9,129.21,103.23,127.62,102.13,117.59,102.66,113.81]],[2.2,[41.34,89.66,53.66,85.32,58.87,85.15,63.76,85.57,65.34,86.44,66.03,86.82,87.66,100.03]],[2.2,[84.94,108.61,87.66,100.03,89.68,95.27,91.02,94.85,99.73,97.44,122.18,104.19,142.12,110.04,155.4,113.99]],[2.2,[99.73,97.44,104.32,83.4,113.33,83.73,127.06,87.92]],[2.2,[118.01,118.09,122.18,104.19,127.06,87.92,128.14,84.31,128.14,82.39,126.2,77.63,151.71,65.96]],[2.2,[128.14,84.31,132.68,84.23,143.88,88.16,145.56,88.16,146.32,87.16,149.9,79.98,152.2,75.37,156.15,72.14]],[1.2,[88.89,139.12,87.07,144.59,86.82,147.51,87.24,156.88]],[1.2,[104.32,83.4,101.95,83.04,99.09,83.2,94.71,85.13,91.85,85.21,87.89,83.2]],[2.2,[65.34,86.44,65.76,83.04,64.85,74.14,63.18,57.87,62.85,54.72,62.23,48.6,58.85,37.43]],[2.2,[34.25,64.52,37.8,63.45,39.08,63.06,63.18,57.87]],[2.2,[86.95,31.38,91.94,48.44,93.11,52.86,98.83,67.07,100.1,71.0,100.6,74.51,100.85,76.52,101.44,77.77,102.62,78.27,105.23,77.61,108.01,76.02,109.1,74.01,111.46,67.99]],[2.2,[62.85,54.72,74.93,48.35,76.6,47.9,77.12,47.76,91.94,48.44]],[2.2,[70.91,34.55,76.6,47.9,80.82,57.79,79.48,59.05]],[2.2,[64.85,74.14,73.75,72.51,75.77,77.94]],[3.6,[33.36,43.63,58.85,37.43,70.91,34.55,72.42,34.2,86.95,31.38,102.17,26.86,109.05,23.78]],[3.6,[119.48,18.69,118.65,18.17,117.69,17.95,116.72,18.03,115.82,18.42,115.09,19.07,114.61,19.92,114.42,20.88,114.55,21.84,115.02,22.75,115.46,23.18,115.75,23.46,116.69,23.88,117.71,23.97,118.7,23.72,119.56,23.16,120.17,22.34,120.48,21.37,120.45,20.35,120.1,19.44,119.48,18.69]],[3.6,[115.09,19.07,112.56,21.44,109.05,23.78]],[3.6,[109.05,23.78,111.35,23.47,115.46,23.18]],[3.6,[122.81,28.8,121.11,26.32,120.53,24.73,120.17,22.34]],[3.6,[116.69,23.88,119.77,26.19,122.81,28.8]],[3.6,[120.1,19.44,119.51,16.31,119.64,14.85,120.34,13.27,118.36,15.61,115.82,18.42]],[3.6,[120.34,13.27,124.49,10.29,130.42,7.72,137.5,5.16,139.15,4.86,148.66,3.13,153.48,1.67,157.9,0.34,171.67,-5.49,173.8,-5.87,178.05,-6.63,183.92,-7.26,194.25,-9.04,199.74,-11.06,202.8,-12.58,217.08,-18.28,227.54,-21.83,228.71,-22.09,241.19,-24.87,247.19,-25.38,252.39,-24.91,276.4,-22.72,283.54,-22.21,292.22,-23.35,308.16,-26.9,309.74,-27.13,315.18,-27.91,341.65,-30.74,349.39,-31.57,355.48,-32.22,366.96,-35.64,372.58,-38.31,376.66,-41.47,378.61,-43.32,380.38,-44.99,386.02,-51.02,389.29,-54.52,394.01,-56.8,400.27,-57.75,401.53,-57.94,414.36,-58.04,418.37,-58.07,424.75,-57.82,431.64,-56.42,437.63,-56.42,446.44,-57.42,452.17,-58.07,458.68,-60.35,463.27,-62.63,485.05,-77.89,498.35,-87.21,510.66,-96.68,522.08,-105.46,524.58,-108.05,528.45,-112.04,535.73,-121.06,544.03,-131.35,544.91,-132.44,550.34,-141.63,553.07,-146.25,556.4,-148.95,562.12,-150.89,567.22,-150.89,575.78,-149.29,577.49,-149.02,587.77,-147.39,592.62,-147.77,626.42,-169.95,628.59,-172.35,637.77,-189.08,640.07,-190.98,663.28,-203.01,667.49,-203.39,668.8,-203.19,674.13,-202.38,684.08,-204.41,689.27,-205.94,698.24,-208.59,705.72,-211.98,711.63,-214.67,721.07,-221.77,732.17,-232.28,751.04,-249.51,759.46,-254.58,769.54,-258.63,788.67,-266.14,816.36,-277.0,823.24,-280.8,828.54,-285.62,829.24,-286.25,831.59,-289.48,850.49,-315.9,853.86,-320.05,858.19,-323.75,864.7,-327.05,869.04,-327.68,889.83,-327.05,893.74,-328.13,896.72,-328.95,901.69,-332.24,906.28,-337.31,928.84,-372.38,930.65,-375.19,934.98,-380.26,955.78,-398.75,972.36,-409.27,983.33,-412.81,1002.72,-417.37,1020.7,-423.71,1064.31,-439.71,1067.65,-440.94,1114.59,-458.8]],[2.2,[120.48,21.37,137.65,22.18,142.65,22.41,154.54,22.97,168.28,22.73,170.2,22.69,173.64,23.19,175.3,24.09,181.01,27.16,184.08,28.82,187.59,30.16,190.69,31.35,198.82,33.28,206.79,35.16,212.65,35.75,213.4,35.82,227.25,36.21,237.77,36.5,238.9,36.53,255.43,36.99,259.79,37.12,272.69,37.48,274.58,37.53,280.64,38.34,283.24,38.69,294.68,39.79,299.43,39.63,300.44,39.39,303.4,38.69,307.9,35.93,310.45,33.28]],[2.2,[139.15,4.86,142.65,22.41]],[2.2,[153.48,1.67,153.92,10.48,154.54,22.97,158.23,45.34]],[2.2,[149.89,63.35,158.32,59.17,159.73,57.78,162.72,55.28,167.12,52.54,169.06,50.77,171.23,49.33,178.14,46.83,179.98,47.74,180.99,50.96,181.24,52.78,181.24,54.32,180.03,57.39]],[2.2,[149.2,62.36,155.18,58.98,155.47,58.4,155.38,57.58,142.18,37.95,141.26,35.83,137.65,22.18]],[2.2,[168.28,22.73,169.25,38.43,169.73,40.01,170.26,40.88,171.18,41.45,173.26,41.36,177.47,40.2,178.43,39.48,179.3,38.04,181.01,27.16]],[2.2,[153.92,10.48,175.34,8.76]],[2.2,[-137.19,-57.5,-104.67,-74.14,-103.79,-75.07,-103.79,-76.4,-106.69,-83.87]],[1.2,[-29.66,-154.05,-26.77,-144.0]],[1.2,[-26.16,-157.67,-29.66,-154.05,-32.77,-151.62,-33.08,-151.18,-33.25,-150.54,-33.19,-149.91,-31.97,-146.05,-31.5,-145.58,-30.55,-144.95,-29.27,-144.4,-27.64,-144.06,-26.77,-144.0,-25.64,-143.93,-22.85,-143.92]],[1.2,[-84.41,-65.17,-91.63,-67.08]],[1.2,[-85.02,-58.71,-84.8,-60.13,-84.3,-63.66,-84.41,-65.17,-84.58,-65.97,-84.91,-66.63,-89.96,-67.85,-90.96,-67.74,-91.63,-67.08,-93.37,-61.4]],[1.2,[-96.68,-61.45,-94.24,-66.03,-93.57,-68.24,-92.41,-72.98,-91.79,-75.68,-91.35,-76.78,-90.35,-77.78,-88.78,-79.48]],[2.2,[-25.57,14.95,-13.29,20.61]],[1.2,[14.18,-11.45,10.09,-10.3,9.34,-9.94,8.73,-9.33,8.37,-8.4,8.34,-7.32,8.48,-6.44,8.9,-6.0,9.68,-5.31,12.81,-3.27,14.17,-2.66,15.17,-2.38,16.64,-2.33]],[1.2,[-112.3,56.81,-107.73,56.08,-106.23,55.63,-103.79,54.75,-101.34,53.59,-97.59,51.5]],[2.2,[-76.13,-9.28,-63.13,-2.21]],[2.2,[149.9,79.98,162.89,86.24]],[2.2,[-131.14,-39.66,-132.16,-42.33]],[2.2,[-160.1,-52.35,-149.15,-55.44,-137.19,-57.5]],[2.2,[-158.93,-88.79,-149.15,-55.44]],[2.2,[-192.73,-44.31,-181.88,-45.71,-170.44,-46.62,-159.1,-49.32]],[2.2,[-155.08,-34.66,-159.1,-49.32,-160.1,-52.35,-168.41,-78.88,-170.49,-85.55,-171.19,-87.81,-171.8,-88.97,-172.61,-89.55,-173.75,-89.47,-201.12,-80.92,-202.17,-80.5,-202.62,-79.68,-202.67,-78.6,-200.27,-69.68,-192.73,-44.31,-186.91,-24.81]],[2.2,[-66.39,51.46,-65.04,47.63,-59.92,34.88]],[2.2,[-87.7,-23.03,-78.54,-12.84]],[1.2,[-22.35,-71.97,-25.5,-78.99,-25.5,-79.32,-25.24,-79.62,-19.62,-82.17]],[2.2,[-136.44,11.74,-134.69,12.51,-133.41,13.33,-132.21,14.1,-131.33,14.63,-130.69,14.96,-129.97,14.55,-129.16,13.14,-128.13,11.4,-127.38,10.33,-126.0,8.95,-125.22,8.2,-124.77,7.85,-124.69,7.46,-125.11,6.94,-126.08,5.72,-127.16,4.34,-127.55,3.35,-127.53,2.08]],[2.2,[-10.04,-110.99,1.99,-114.56,10.72,-117.05]],[1.2,[1.99,-114.56,15.25,-66.74,15.37,-66.16,15.52,-65.87,15.73,-65.62,15.95,-65.52,58.45,-77.83]],[2.2,[-77.67,59.08,-72.86,53.26,-71.13,49.99]],[2.2,[-124.69,7.46,-118.81,13.56]],[1.2,[-137.52,121.71,-116.15,115.82]],[3.6,[-57.66,-48.23,-58.52,-50.55,-60.12,-52.45,-62.28,-53.69,-64.73,-54.14,-67.04,-53.79,-69.12,-52.72,-70.75,-51.05,-71.76,-48.96,-72.05,-46.65,-71.58,-44.37,-70.4,-42.36,-68.64,-40.82,-66.48,-39.92,-64.14,-39.76,-61.88,-40.34,-59.91,-41.6,-58.46,-43.42,-57.64,-45.76,-57.66,-48.23]],[3.6,[-229.85,78.16,-232.22,66.55,-228.79,49.57,-223.64,43.39,-208.86,33.14,-202.54,27.16,-197.65,18.95,-195.21,11.75,-193.43,-3.2,-189.35,-16.26,-185.26,-21.91,-181.43,-24.27,-167.73,-28.84,-146.55,-33.05,-136.81,-36.64,-131.14,-39.66,-124.08,-45.11,-112.59,-55.8,-108.7,-58.06,-104.8,-59.12,-99.24,-58.65,-89.54,-56.01,-80.25,-52.27,-71.58,-44.37]],[3.6,[-86.51,1.14,-88.25,0.06,-90.25,-0.41,-92.3,-0.24,-94.18,0.57,-95.77,2.01,-96.79,3.88,-97.13,5.99,-96.75,8.09,-95.69,9.95,-94.08,11.36,-92.08,12.15,-89.93,12.24,-87.88,11.63,-86.14,10.37,-84.92,8.61,-84.36,6.65,-84.46,4.61,-85.2,2.71,-86.51,1.14]],[3.6,[-235.84,66.05,-236.13,70.74,-233.11,81.61,-227.97,90.23,-223.77,93.93,-217.8,97.4,-213.18,99.78,-206.37,102.02,-195.57,103.32,-188.97,103.76,-174.77,102.84,-172.62,102.07,-161.67,98.13,-152.72,91.78,-144.68,84.13,-143.3,82.43,-139.13,75.75,-135.65,68.67,-128.37,51.9,-127.95,49.96,-124.45,33.6,-121.88,22.62,-118.64,17.68,-113.04,13.54,-103.71,9.73,-95.69,9.95]],[1.8,[-15.81,25.71,-13.41,27.33]],[2.2,[-89.01,45.9,-81.56,42.11]],[2.2,[-74.08,-127.44,-73.5,-125.79]],[2.2,[-40.67,-137.12,-40.26,-135.38]],[2.2,[-35.62,-138.77,-39.25,-150.96,-42.35,-162.47]],[1.2,[41.83,-251.19,61.8,-216.5,79.58,-192.11,86.54,-185.19,124.94,-51.15]],[1.6,[-148.2,51.47,-136.22,59.2]],[2.2,[-48.39,-160.74,-49.29,-163.09]],[3.6,[-92.08,12.15,-90.48,16.59,-89.35,25.0,-86.47,34.52,-81.56,42.11,-71.13,49.99,-66.39,51.46,-61.83,52.87,-54.48,53.11,-47.26,52.08,-36.62,48.86,-30.18,45.95,-22.89,40.72,-15.69,32.27,-13.41,27.33,-8.5,16.71,-4.43,10.31,-2.11,7.47,1.33,5.01,6.31,3.76,9.12,3.76,11.95,4.54,16.41,6.57,20.47,9.5,23.8,11.51]]],"houses":[[27.54,8.5,3.31,2.57,-1.318,4,4],[16.98,11.23,2.43,2.84,-1.318,4,5],[13.92,12.02,2.94,2.35,-1.318,4,2],[28.41,11.67,2.96,2.68,-1.318,4,3],[17.87,14.39,2.98,2.69,-1.318,3,4],[14.61,15.24,2.22,2.62,-1.318,3,0],[29.18,14.89,2.76,2.55,-1.318,6,1],[18.69,17.6,2.82,2.71,-1.318,4,0],[15.47,18.44,2.99,2.57,-1.318,4,3],[30.08,18.58,3.05,2.45,-1.318,3,4],[19.87,21.23,2.55,2.26,-1.318,6,0],[16.27,22.15,2.68,2.88,-1.318,4,0],[31.26,22.18,2.45,2.93,-1.318,4,3],[20.68,24.91,3.38,2.52,-1.318,3,4],[17.25,25.8,2.96,2.82,-1.318,4,2],[31.77,25.4,3.11,2.29,-1.318,3,5],[21.63,28.03,2.32,2.25,-1.318,6,3],[18.15,28.93,2.41,2.65,-1.318,4,4],[32.6,28.61,2.97,2.29,-1.318,4,1],[22.15,31.32,2.2,2.89,-1.318,6,4],[18.85,32.17,2.56,2.91,-1.318,3,1],[33.8,31.85,2.32,2.99,-1.318,3,3],[23.05,34.63,2.51,2.82,-1.318,4,2],[20.02,35.42,2.66,2.26,-1.318,3,4],[34.36,35.41,2.95,2.3,-1.318,4,3],[24.19,38.04,3.2,2.31,-1.318,4,1],[20.83,38.91,2.95,2.45,-1.318,3,4],[35.23,38.64,3.33,2.36,-1.318,4,3],[24.92,41.31,2.92,2.54,-1.318,3,0],[21.42,42.22,2.25,2.97,-1.318,3,5],[25.71,44.85,2.41,2.78,-1.318,3,1],[22.48,45.68,2.47,2.65,-1.318,6,4],[26.71,48.27,2.52,2.56,-1.318,3,0],[23.45,49.12,2.41,2.5,-1.318,4,1],[38.05,48.7,2.6,2.79,-1.318,4,4],[27.47,51.44,3.34,2.67,-1.318,3,3],[39.0,52.36,2.78,2.78,-1.318,4,1],[28.62,55.05,3.4,2.26,-1.318,4,2],[39.76,55.92,3.3,2.48,-1.318,5,3],[29.22,58.65,3.28,2.9,-1.318,4,0],[40.43,59.9,2.93,2.26,-1.383,5,0],[29.83,61.92,3.39,2.9,-1.383,5,2],[30.6,65.38,2.24,2.68,-1.383,4,0],[41.72,66.83,2.51,2.21,-1.383,4,1],[31.41,68.79,3.01,2.36,-1.383,3,2],[42.58,70.47,2.44,2.54,-1.383,6,1],[43.3,73.68,3.22,2.77,-1.383,4,1],[32.62,75.7,2.34,2.58,-1.383,3,3],[29.26,76.34,2.66,2.62,-1.383,5,2],[44.02,77.23,2.58,2.86,-1.383,4,4],[33.2,79.29,2.25,2.77,-1.383,4,2],[29.83,79.93,2.57,2.83,-1.383,3,5],[44.29,81.01,3.2,2.39,-1.453,3,0],[33.83,82.25,3.38,2.29,-1.453,3,5],[44.7,84.41,3.19,2.4,-1.453,5,0],[34.06,85.67,3.11,2.63,-1.453,3,1],[30.59,86.08,2.47,2.82,-1.453,4,5],[34.24,89.03,3.04,2.38,-1.561,4,5],[30.75,89.06,2.67,2.56,-1.561,3,5],[44.96,92.66,2.98,2.6,-1.561,6,2],[30.67,92.8,2.45,2.78,-1.561,6,5],[44.69,97.05,2.67,2.27,-1.654,4,4],[44.56,100.26,2.61,2.54,-1.654,4,3],[33.94,99.38,3.3,2.37,-1.654,6,0],[30.62,99.1,2.71,2.23,-1.654,4,2],[44.08,104.72,3.4,2.92,-1.777,4,5],[33.18,102.45,3.03,2.96,-1.777,4,4],[30.19,101.82,3.34,2.27,-1.777,3,3],[32.61,105.92,3.21,2.65,-1.777,4,5],[29.17,105.2,2.66,2.88,-1.777,4,1],[31.95,108.65,2.69,2.29,-1.931,3,4],[40.63,115.38,3.39,2.3,-1.932,3,5],[30.51,111.56,2.4,2.94,-1.932,4,3],[27.38,110.37,3.3,2.84,-1.932,4,2],[39.75,118.62,3.28,2.95,-1.932,4,4],[29.6,114.79,2.58,2.35,-1.932,4,0],[26.44,113.6,3.31,2.3,-1.932,6,0],[38.12,122.12,2.54,2.78,-2.02,3,4],[28.31,117.39,2.8,2.6,-2.02,4,0],[36.51,125.37,2.23,2.71,-2.02,6,4],[26.72,120.65,2.94,2.63,-2.02,6,5],[35.16,128.42,2.36,2.93,-2.02,5,2],[25.35,123.69,3.28,2.45,-2.02,4,1],[32.56,132.6,3.07,2.41,-2.189,3,3],[23.86,126.42,3.2,2.54,-2.189,6,5],[21.09,124.45,2.35,2.52,-2.189,5,0],[30.7,135.28,3.19,2.49,-2.189,5,4],[22.0,129.09,2.96,2.47,-2.189,5,1],[19.18,127.09,3.16,2.59,-2.189,3,0],[19.93,132.11,2.34,2.34,-2.189,3,2],[17.19,130.16,3.31,2.28,-2.189,3,1],[26.43,141.36,2.59,2.57,-2.189,4,2],[17.61,135.08,2.72,2.68,-2.189,3,5],[14.76,133.06,3.04,2.88,-2.189,3,3],[24.32,144.12,2.43,2.33,-2.189,4,0],[15.77,138.03,2.59,2.27,-2.189,6,5],[12.73,135.87,3.25,2.93,-2.189,4,4],[22.29,147.04,3.17,2.41,-2.189,3,5],[13.68,140.92,3.09,2.33,-2.189,4,1],[10.67,138.78,3.28,2.9,-2.189,5,2],[19.07,150.6,3.07,2.26,-2.354,4,2],[11.68,143.24,2.76,2.21,-2.354,4,5],[16.79,153.08,2.46,2.52,-2.354,3,4],[13.8,155.66,2.34,2.29,-2.452,3,2],[11.43,157.83,2.61,2.63,-2.452,4,4],[4.42,149.33,2.88,3.0,-2.452,5,3],[2.5,146.99,3.17,2.26,-2.452,4,5],[8.59,160.14,2.39,2.58,-2.452,3,3],[1.71,151.78,2.85,2.68,-2.452,4,3],[-0.44,149.18,2.7,2.62,-2.452,4,2],[4.99,162.5,2.87,2.43,-2.58,5,5],[-0.62,153.6,2.56,2.21,-2.58,3,4],[1.84,164.37,3.1,2.24,-2.58,5,2],[-3.9,155.25,2.29,2.92,-2.58,4,5],[-5.73,152.35,2.77,2.98,-2.58,3,0],[-6.81,157.22,3.18,2.68,-2.58,3,0],[-8.59,154.4,2.95,2.56,-2.58,3,0],[-9.46,158.36,2.92,2.71,-2.723,5,3],[-8.41,169.77,2.35,2.58,-2.723,4,2],[-12.82,159.87,3.14,2.7,-2.723,4,2],[-14.22,156.74,2.53,2.75,-2.723,4,5],[-12.32,171.28,2.43,2.4,-2.812,5,1],[-15.72,161.33,3.25,2.23,-2.812,3,0],[-16.87,157.96,2.53,2.54,-2.812,4,0],[-18.88,162.16,2.86,2.7,-2.812,4,3],[-19.92,159.1,2.77,2.37,-2.812,4,3],[-22.35,163.28,2.95,2.82,-2.812,3,3],[-23.38,160.26,2.71,2.41,-2.812,6,1],[-25.6,164.33,3.1,2.94,-2.812,4,5],[-26.6,161.43,2.64,2.28,-2.812,4,0],[-28.82,165.82,3.19,2.21,-2.812,4,1],[-30.0,162.37,3.29,2.68,-2.812,5,2],[-32.17,166.83,2.99,2.46,-2.812,3,2],[-33.3,163.52,3.05,2.66,-2.812,5,2],[-35.47,167.7,3.32,2.92,-2.827,3,0],[-36.46,164.67,2.63,2.49,-2.827,4,5],[-39.38,165.61,2.88,2.34,-2.879,6,3],[-43.05,166.33,2.98,2.84,-2.879,3,4],[25.77,-0.18,2.92,2.89,2.538,3,0],[14.9,9.52,2.86,2.24,2.538,3,5],[10.5,8.25,3.01,2.35,2.82,4,4],[9.13,-3.06,3.4,2.84,-3.134,6,1],[5.78,7.9,2.75,2.62,-3.134,4,4],[5.69,-2.98,3.02,2.75,-3.134,5,3],[5.67,-6.31,2.31,2.6,-3.134,3,4],[1.91,9.97,2.29,2.99,-2.699,3,1],[-4.24,-3.02,3.1,2.56,-2.699,4,4],[-6.95,2.47,3.28,2.74,-2.377,3,3],[-9.35,-0.02,2.98,2.85,-2.377,4,5],[-9.89,6.18,2.49,2.45,-2.049,3,4],[-13.15,4.49,2.83,2.98,-2.049,3,2],[-1.95,14.03,2.4,2.48,-2.049,5,5],[-11.38,9.14,2.37,2.36,-2.049,3,5],[-14.49,7.53,2.4,2.58,-2.049,4,2],[-3.79,17.29,2.34,2.21,-2.049,5,0],[-13.13,12.44,3.24,2.44,-2.049,6,5],[-16.3,10.8,2.5,2.77,-2.049,3,3],[-5.08,20.56,2.53,2.93,-2.049,5,0],[-14.7,15.57,2.28,2.35,-2.049,3,3],[-17.95,13.88,2.55,2.88,-2.049,5,0],[-6.89,23.89,2.66,2.77,-2.049,4,0],[-8.4,26.59,2.65,2.46,-2.03,3,4],[-18.06,21.81,2.97,2.69,-2.03,3,4],[-21.12,20.3,2.21,2.73,-2.03,5,4],[-10.74,30.82,2.25,2.63,-2.209,3,1],[-19.41,24.38,2.43,2.57,-2.209,6,3],[-21.46,27.42,2.39,2.23,-2.209,3,1],[-24.3,25.31,3.25,2.5,-2.209,3,5],[-15.0,36.23,3.3,2.23,-2.209,3,1],[-23.43,29.98,2.54,2.35,-2.209,3,3],[-26.3,27.84,2.44,2.71,-2.209,3,0],[-17.4,39.32,2.38,2.65,-2.297,4,0],[-25.49,32.14,2.67,2.58,-2.297,3,4],[-28.13,29.79,2.23,2.85,-2.297,3,3],[-19.77,42.21,2.85,2.95,-2.297,3,1],[-28.04,34.86,2.66,2.77,-2.297,4,5],[-30.56,32.62,2.33,2.72,-2.297,4,2],[-24.28,45.6,2.32,2.79,-2.616,5,1],[-32.82,37.92,3.01,2.66,-2.616,4,2],[-34.57,34.88,3.4,2.87,-2.616,5,2],[-35.98,39.99,3.14,2.25,-2.616,5,4],[-37.74,36.96,2.54,2.46,-2.616,4,3],[-41.4,42.19,2.2,2.46,-2.826,4,3],[-42.49,38.84,3.39,2.71,-2.826,3,3],[-44.86,43.28,3.32,2.54,-2.826,4,4],[-45.91,40.09,2.68,2.45,-2.826,5,3],[-48.24,44.31,2.35,2.68,-2.826,5,0],[-49.32,40.98,2.71,2.88,-2.826,4,5],[-53.88,44.97,2.98,2.58,-3.082,3,0],[-54.09,41.43,2.9,2.88,-3.082,3,4],[-57.28,45.1,2.65,2.72,-3.082,4,3],[-57.48,41.74,2.86,2.67,-3.082,6,0],[-66.03,43.37,3.3,2.59,2.807,4,5],[-64.93,40.21,2.78,2.49,2.807,3,0],[-68.74,42.42,2.88,2.28,2.599,3,1],[-77.24,49.9,2.21,2.91,2.599,4,1],[-71.66,40.64,2.36,2.31,2.599,5,5],[-69.79,37.55,2.28,2.74,2.599,3,2],[-81.03,46.58,3.32,2.47,2.378,3,3],[-73.71,38.94,3.14,2.29,2.378,3,5],[-76.36,36.29,2.79,2.45,2.378,4,1],[-73.83,33.64,3.13,2.97,2.378,4,1],[-87.13,39.99,3.07,2.92,2.169,6,0],[-78.16,33.88,3.18,2.39,2.169,6,4],[-88.93,37.14,3.25,2.68,2.169,4,1],[-80.0,31.06,2.6,2.54,2.169,5,5],[-77.3,29.22,2.47,2.25,2.169,4,0],[-91.05,31.99,3.22,2.59,1.849,3,2],[-92.08,28.9,3.37,2.86,1.849,6,3],[-81.51,25.88,2.69,2.72,1.849,4,3],[-78.44,25.01,3.14,2.3,1.849,4,2],[-92.77,25.48,3.03,2.32,1.849,4,3],[-82.7,22.61,3.02,2.24,1.849,4,2],[-79.07,21.57,2.88,2.98,1.849,3,2],[-93.78,20.38,3.38,2.62,1.611,5,0],[-83.14,17.11,3.17,2.44,1.499,4,0],[-79.65,17.37,2.45,2.66,1.499,6,2],[-82.92,13.62,2.86,2.39,1.499,4,4],[-79.5,13.87,2.79,2.45,1.499,4,3],[-92.19,7.38,2.95,2.81,1.186,5,4],[-90.33,3.72,2.94,2.44,1.114,4,4],[-80.79,8.41,2.56,2.44,1.114,3,3],[-77.67,9.94,2.97,2.58,1.114,6,2],[-79.06,5.24,3.06,2.75,1.114,4,3],[-76.2,6.65,2.31,2.32,1.114,3,1],[-83.96,-1.37,3.13,2.29,1.114,3,3],[-74.59,3.23,3.16,2.2,1.114,4,3],[-75.96,-1.07,2.91,2.73,1.114,4,2],[-73.08,0.34,2.82,2.36,1.114,4,0],[-74.51,-4.1,2.84,2.67,1.114,3,1],[-71.54,-2.63,3.2,2.5,1.114,3,3],[-71.56,-10.39,2.62,2.39,1.092,5,5],[-68.5,-8.81,2.85,2.48,1.092,4,0],[-79.52,-18.45,3.02,2.77,1.092,4,4],[-69.99,-13.5,3.04,2.32,1.092,4,3],[-66.69,-11.79,2.88,2.94,1.092,4,0],[-77.58,-21.65,2.62,2.27,1.092,3,2],[-68.04,-16.7,2.34,2.83,1.092,3,4],[-65.08,-15.16,3.02,2.69,1.092,4,1],[-76.09,-24.61,3.12,2.35,1.092,6,0],[-66.66,-19.71,2.44,2.5,1.092,4,0],[-63.67,-18.16,3.08,2.44,1.092,4,3],[-74.74,-27.75,2.51,2.85,1.092,4,4],[-65.03,-22.71,2.61,2.62,1.092,3,1],[-62.09,-21.18,3.22,2.46,1.092,6,1],[-73.18,-30.63,3.21,2.74,1.092,3,0],[-63.4,-25.55,3.28,2.89,1.092,4,0],[-60.59,-24.09,2.26,2.43,1.092,4,3],[-61.91,-28.66,2.68,2.68,1.092,4,1],[-58.83,-27.06,2.8,2.82,1.092,4,3],[-60.56,-31.74,2.75,2.24,1.092,4,3],[-57.53,-30.17,3.16,2.27,1.092,4,0],[-56.08,-33.03,2.23,2.21,1.092,4,4],[-62.33,-44.25,3.04,2.83,1.092,3,5],[-65.41,-45.85,2.56,2.97,1.092,4,4],[-63.27,-49.32,3.27,2.68,1.039,3,3],[-53.9,-43.81,2.21,2.66,1.039,4,2],[-52.08,-46.79,2.47,2.79,1.039,5,2],[-49.26,-45.13,3.35,2.53,1.039,4,5],[-50.36,-50.14,2.5,2.34,1.039,4,3],[-47.45,-48.42,3.32,2.3,1.039,4,1],[-54.29,-60.54,2.6,2.53,0.461,4,4],[-50.94,-62.23,2.49,2.57,0.461,5,3],[-46.17,-52.63,2.93,2.48,0.461,4,2],[-44.69,-49.66,2.98,2.3,0.461,3,5],[-47.51,-63.79,2.32,2.29,0.461,3,2],[-42.78,-54.27,2.86,2.56,0.461,4,5],[-41.32,-51.34,2.9,2.3,0.461,4,4],[-44.34,-65.64,3.04,2.79,0.461,3,1],[-39.41,-55.72,2.51,2.96,0.461,3,1],[-38.05,-52.97,3.09,2.29,0.461,3,5],[-40.91,-67.05,2.88,2.26,0.461,5,5],[-36.25,-57.69,3.21,2.23,0.461,3,4],[-34.66,-54.49,3.08,2.59,0.461,4,5],[-37.85,-68.7,3.03,2.49,0.461,5,0],[-33.09,-59.12,3.11,2.5,0.461,5,3],[-31.61,-56.14,2.75,2.36,0.461,4,3],[-34.63,-70.31,2.2,2.52,0.461,3,1],[-29.75,-60.51,2.36,2.97,0.461,6,5],[-28.39,-57.77,2.91,2.31,0.461,6,0],[-31.36,-71.84,2.57,2.34,0.461,3,2],[-26.64,-62.34,2.97,2.48,0.461,3,5],[-25.18,-59.4,2.86,2.24,0.461,4,4],[-28.29,-73.5,3.19,2.57,0.461,6,0],[-23.47,-63.8,2.92,2.68,0.461,3,4],[-22.05,-60.95,2.64,2.25,0.461,5,2],[-20.29,-65.44,3.39,2.57,0.461,5,3],[-18.76,-62.37,3.05,2.64,0.461,4,0],[-16.64,-68.41,2.57,2.52,0.71,3,0],[-14.42,-65.82,2.92,2.54,0.71,6,0],[-14.09,-70.65,2.22,2.44,0.71,5,2],[-11.73,-67.91,2.61,2.88,0.71,4,2],[-11.21,-72.86,3.13,2.84,0.71,4,1],[-9.01,-70.3,3.24,2.79,0.71,3,2],[-8.75,-76.39,2.39,2.65,0.983,4,3],[-15.62,-85.52,3.38,2.51,0.983,3,5],[-14.26,-89.19,2.32,2.96,1.384,3,1],[-0.02,-86.5,2.2,2.83,1.384,3,5],[-13.26,-92.56,3.04,2.23,1.384,4,0],[0.6,-89.95,2.34,2.78,1.384,5,3],[-73.95,-41.29,2.53,2.43,-1.497,4,2],[-77.38,-41.04,2.3,2.52,-1.497,3,1],[-73.74,-37.54,2.79,2.58,-1.497,3,5],[-77.19,-37.29,2.93,2.7,-1.497,4,2],[-73.49,-34.51,2.7,2.49,-1.578,4,2],[-77.1,-31.28,3.02,2.87,-1.578,5,1],[-77.6,-28.16,2.44,2.55,-2.057,4,5],[-79.2,-25.24,2.35,2.66,-2.057,6,2],[-80.67,-22.39,2.44,2.59,-2.057,4,1],[-83.26,-12.81,2.36,2.31,-2.283,4,2],[-86.04,-15.2,2.97,2.84,-2.283,6,4],[-85.57,-10.46,3.24,2.75,-2.283,6,5],[-88.21,-12.75,2.79,2.93,-2.283,6,3],[-90.37,-6.53,3.31,2.42,-2.528,4,4],[-92.42,-9.44,2.28,2.74,-2.528,4,4],[-93.34,-4.54,3.11,2.58,-2.528,3,5],[-95.27,-7.28,2.3,2.5,-2.528,4,3],[-95.97,-2.77,3.02,2.78,-2.662,3,0],[-97.53,-5.76,2.81,2.72,-2.662,3,1],[-98.9,-1.33,3.19,2.93,-2.662,4,4],[-100.41,-4.22,3.33,2.66,-2.662,4,0],[-101.61,0.42,2.28,2.33,-2.662,3,4],[-103.31,-2.84,2.61,2.88,-2.662,4,1],[-104.8,1.89,2.68,2.72,-2.654,4,4],[-106.31,-0.95,2.61,2.35,-2.654,3,5],[-102.88,13.02,2.52,2.36,-2.654,5,5],[-107.89,3.57,2.45,2.64,-2.654,3,4],[-109.43,0.67,2.9,2.41,-2.654,5,0],[-105.87,14.63,2.93,2.39,-2.654,3,1],[-110.81,5.3,3.13,2.31,-2.654,6,3],[-112.44,2.22,2.53,2.49,-2.654,3,5],[-109.07,16.49,3.32,2.7,-2.654,4,4],[-114.12,6.95,2.59,2.5,-2.654,4,2],[-115.76,3.85,2.5,2.71,-2.654,6,1],[-112.31,18.13,2.64,2.55,-2.654,6,4],[-117.43,8.47,2.55,2.91,-2.654,6,4],[-118.89,5.72,2.24,2.34,-2.654,6,4],[-115.52,19.68,2.57,2.29,-2.654,4,0],[-123.8,14.43,2.43,2.26,-2.197,4,5],[-117.33,23.5,2.93,2.44,-2.197,4,4],[-125.93,17.29,3.03,2.37,-2.197,5,0],[-128.05,21.6,2.72,2.79,-1.844,5,4],[-131.41,20.66,2.42,2.96,-1.844,4,3],[-118.66,27.88,2.73,2.3,-1.844,4,4],[-129.04,24.97,3.1,2.88,-1.844,3,3],[-132.18,24.09,3.39,2.59,-1.844,6,5],[-119.34,31.43,2.52,2.89,-1.844,4,5],[-129.87,28.48,2.26,2.58,-1.844,5,3],[-133.11,27.57,3.09,2.51,-1.844,4,2],[-120.6,34.76,3.17,2.35,-1.868,4,4],[-130.73,31.66,2.47,2.43,-1.868,5,3],[-134.24,30.58,2.21,2.98,-1.868,4,0],[-121.55,38.21,2.63,2.55,-1.868,6,0],[-132.04,35.0,2.94,2.99,-1.868,6,4],[-135.13,34.06,2.2,2.65,-1.868,4,2],[-122.49,41.39,2.61,2.61,-1.868,4,0],[-132.72,38.26,3.3,2.39,-1.868,4,2],[-136.05,37.24,2.79,2.55,-1.868,3,3],[-133.96,41.37,2.96,2.95,-1.868,3,1],[-137.12,40.41,2.94,2.75,-1.868,5,2],[-135.63,48.19,2.48,2.32,-1.824,3,0],[-138.91,47.34,2.63,2.3,-1.824,4,0],[-136.75,51.14,2.33,2.57,-1.978,3,2],[-139.72,49.86,2.22,2.24,-1.978,4,3],[-138.21,54.31,3.29,2.74,-1.978,3,3],[-141.26,53.0,2.65,2.58,-1.978,3,3],[-141.04,60.79,2.9,2.8,-1.978,3,2],[-144.06,59.49,2.49,2.59,-1.978,3,4],[-142.2,64.19,2.33,2.23,-1.978,3,1],[-145.6,62.72,3.27,2.84,-1.978,4,3],[-143.71,66.89,3.06,2.36,-2.062,6,3],[-146.72,65.28,3.14,2.4,-2.062,6,0],[-145.52,70.14,2.21,2.5,-2.062,6,5],[-148.55,68.52,3.33,2.56,-2.062,6,0],[-147.15,73.23,3.03,2.45,-2.062,4,2],[-150.12,71.64,3.21,2.38,-2.062,4,0],[-148.78,76.53,3.26,2.21,-2.062,4,4],[-152.03,74.79,2.82,2.77,-2.062,4,3],[-150.42,78.6,3.11,2.54,-2.3,4,3],[1.34,168.41,2.73,2.43,0.514,3,4],[4.58,166.68,2.89,2.6,0.514,4,5],[8.46,164.49,2.86,2.98,0.664,4,1],[10.95,162.34,2.73,2.66,0.664,3,5],[13.97,160.1,2.73,2.87,0.665,3,1],[17.12,157.14,2.44,2.21,0.782,4,0],[19.5,154.84,3.33,2.29,0.782,4,3],[22.18,152.22,2.28,2.37,0.782,4,4],[25.39,148.82,3.33,2.6,0.931,6,3],[27.39,146.27,2.7,2.77,0.931,4,5],[33.3,137.39,2.82,2.21,1.002,5,4],[35.11,134.73,2.33,2.39,1.002,5,5],[37.23,131.36,2.99,2.64,1.106,5,5],[38.87,128.27,2.53,2.8,1.106,6,5],[40.4,125.02,3.26,2.64,1.106,4,5],[42.22,121.17,3.12,2.61,1.222,4,0],[43.52,118.04,2.54,2.92,1.222,4,1],[44.47,114.82,2.84,2.49,1.222,4,0],[46.5,107.52,2.25,2.25,1.341,3,5],[47.38,103.55,2.46,2.26,1.446,4,4],[47.97,100.35,2.98,2.63,1.446,6,4],[48.23,96.01,3.4,2.34,1.558,5,5],[48.26,92.23,3.16,2.32,1.558,3,5],[48.33,84.43,2.98,2.81,1.692,4,0],[47.83,80.83,2.9,2.7,1.692,4,1],[47.3,77.45,3.3,2.47,1.692,4,4],[46.69,73.93,2.77,2.37,1.741,3,1],[46.15,70.26,2.99,2.54,1.741,6,2],[45.64,66.84,2.27,2.71,1.741,6,3],[43.91,56.75,3.06,2.72,1.741,4,1],[43.02,52.47,2.25,2.74,1.821,6,3],[42.2,49.13,2.83,2.8,1.821,3,3],[41.38,45.97,2.99,2.77,1.821,4,0],[38.4,35.81,3.24,2.52,1.86,4,2],[37.66,32.68,2.67,2.9,1.86,6,2],[36.66,29.25,2.26,2.92,1.86,5,2],[35.73,26.18,3.09,2.91,1.86,4,0],[34.67,23.02,2.4,2.68,1.86,6,2],[33.72,19.73,2.83,2.73,1.86,6,4],[32.63,16.29,3.36,2.61,1.86,4,1],[31.42,12.84,3.38,2.26,1.86,4,2],[30.69,9.53,2.25,2.74,1.86,4,1],[29.82,6.31,2.86,2.8,1.843,3,4],[25.39,4.19,3.3,2.22,1.845,3,0],[28.92,3.19,2.38,2.76,1.845,4,4],[23.76,-2.28,2.43,2.57,1.845,4,3],[26.91,-3.17,2.29,2.32,1.845,4,4],[22.72,-5.68,2.81,2.41,1.845,6,3],[25.97,-6.59,3.25,2.36,1.845,4,3],[21.67,-9.32,2.43,2.36,1.845,6,0],[24.87,-10.22,2.72,2.22,1.845,5,2],[21.01,-12.54,2.52,2.84,1.845,4,2],[24.24,-13.45,2.87,2.75,1.845,5,4],[9.49,-12.76,2.49,2.82,1.845,3,5],[19.85,-15.67,2.7,2.29,1.845,4,1],[23.16,-16.6,3.31,2.36,1.845,5,3],[18.87,-19.02,3.06,2.22,1.845,3,1],[22.48,-20.03,2.56,2.91,1.845,6,2],[7.51,-19.52,2.93,2.98,1.845,3,5],[18.01,-22.47,2.95,2.42,1.845,5,1],[21.32,-23.4,3.22,2.5,1.845,4,3],[6.85,-22.99,2.96,2.37,1.845,6,1],[17.15,-25.89,2.21,2.62,1.845,4,0],[20.6,-26.86,2.43,2.99,1.845,4,1],[5.88,-26.11,3.32,2.55,1.845,6,0],[16.21,-29.02,2.27,2.51,1.845,4,2],[19.69,-29.99,2.52,2.94,1.845,6,1],[5.09,-29.28,2.59,2.37,1.845,3,3],[15.34,-32.16,2.43,2.52,1.845,3,1],[18.65,-33.09,2.58,2.61,1.845,5,0],[4.04,-32.66,2.87,2.56,1.845,3,2],[14.47,-35.59,3.16,2.7,1.845,4,1],[17.68,-36.49,3.39,2.57,1.845,5,1],[2.99,-36.25,2.76,2.63,1.845,3,5],[13.54,-39.22,3.32,2.89,1.845,4,3],[16.5,-40.05,3.0,2.23,1.845,4,1],[2.06,-39.4,2.2,2.72,1.845,4,1],[12.47,-42.32,2.63,2.51,1.845,4,5],[15.86,-43.27,2.79,2.75,1.845,3,3],[1.17,-42.58,2.41,2.73,1.845,4,0],[11.8,-45.56,3.36,2.96,1.845,5,0],[15.09,-46.49,3.13,2.99,1.845,6,2],[0.14,-46.14,2.41,2.77,1.845,3,4],[10.8,-49.13,3.03,2.97,1.845,4,2],[13.9,-50.01,3.06,2.61,1.845,3,3],[-0.56,-49.54,3.14,2.29,1.845,3,0],[9.86,-52.47,2.61,2.97,1.845,3,3],[13.12,-53.38,2.5,2.93,1.845,4,4],[8.58,-56.01,3.36,2.41,1.845,3,2],[11.92,-56.95,2.7,2.55,1.845,4,5],[-2.68,-56.47,2.48,2.63,1.845,4,2],[7.56,-59.34,2.52,2.26,1.845,5,4],[11.05,-60.33,2.5,2.72,1.845,4,0],[-3.42,-59.59,2.77,2.34,1.845,4,1],[6.81,-62.47,3.01,2.51,1.845,4,3],[9.95,-63.35,3.05,2.22,1.845,3,3],[-4.51,-62.75,2.34,2.73,1.845,5,2],[6.11,-65.73,2.24,2.92,1.845,4,4],[9.34,-66.64,2.65,2.83,1.845,4,5],[5.05,-69.14,3.13,2.72,1.845,5,5],[8.39,-70.08,3.37,2.86,1.845,5,2],[3.9,-72.58,2.6,2.37,1.845,3,1],[7.47,-73.59,3.38,2.99,1.845,3,2],[3.19,-75.87,3.32,2.79,1.845,3,1],[6.19,-76.71,2.33,2.22,1.845,3,2],[2.38,-78.99,2.75,2.91,1.845,3,4],[5.4,-79.84,3.35,2.39,1.845,5,1],[1.19,-82.45,3.03,2.49,1.845,5,1],[4.57,-83.4,2.4,2.71,1.845,4,3],[3.66,-86.93,2.47,2.88,1.845,4,2],[-1.38,-92.52,2.99,2.99,1.845,4,2],[1.76,-93.41,2.87,2.72,1.845,5,3],[-2.66,-95.71,2.48,2.22,1.812,6,1],[0.96,-96.6,2.64,2.87,1.812,6,2],[-13.59,-96.57,2.67,2.21,1.812,4,0],[-3.13,-99.15,3.23,2.94,1.812,4,3],[0.18,-99.96,2.79,2.96,1.812,6,1],[-14.43,-99.74,2.76,2.32,1.812,3,4],[-4.17,-102.27,2.42,2.42,1.812,4,5],[-0.87,-103.08,2.51,2.42,1.812,3,1],[-15.2,-102.89,2.74,2.3,1.812,5,0],[-4.93,-105.42,2.67,2.45,1.812,4,2],[-1.62,-106.24,2.68,2.47,1.812,3,5],[-16.06,-106.31,3.39,2.34,1.812,6,3],[-5.55,-108.9,2.44,2.92,1.812,4,1],[-2.39,-109.68,3.26,2.63,1.812,5,5],[-16.97,-109.4,3.08,2.6,1.846,4,2],[-17.78,-112.9,2.37,2.25,1.846,3,2],[-7.74,-115.74,2.36,2.21,1.846,4,4],[-4.46,-116.66,2.82,2.22,1.846,4,0],[-18.98,-115.96,3.29,2.9,1.846,6,3],[-8.32,-118.97,2.56,2.85,1.846,4,0],[-5.29,-119.83,2.36,2.35,1.846,6,5],[-19.81,-119.11,2.41,2.8,1.846,3,3],[-9.16,-122.13,2.33,2.95,1.846,3,4],[-6.04,-123.01,2.64,2.63,1.846,4,1],[-20.67,-122.76,2.64,2.45,1.846,5,0],[-10.3,-125.69,3.0,2.7,1.846,4,3],[-7.26,-126.55,3.01,2.2,1.846,4,5],[-21.82,-126.0,2.81,2.91,1.846,4,4],[-11.1,-129.03,2.26,2.97,1.846,3,1],[-8.08,-129.88,2.58,2.45,1.846,4,2],[-22.51,-129.32,2.65,2.44,1.846,5,3],[-12.28,-132.21,3.11,2.43,1.846,4,2],[-8.78,-133.2,2.86,2.91,1.846,4,0],[-23.75,-132.71,2.93,2.98,1.846,5,2],[-13.21,-135.69,2.28,2.53,1.846,4,4],[-9.89,-136.63,2.84,2.63,1.846,3,4],[-24.63,-135.88,2.77,2.95,1.846,4,5],[-13.98,-138.89,2.47,2.79,1.846,4,1],[-10.91,-139.75,2.58,2.36,1.846,6,0],[-15.27,-142.41,2.46,2.23,1.846,3,5],[-11.71,-143.42,3.16,2.82,1.846,4,5],[-16.11,-145.57,2.36,2.32,1.846,3,2],[-12.59,-146.56,3.17,2.83,1.846,4,1],[-16.95,-149.0,2.44,2.58,1.846,5,1],[-13.58,-149.95,2.53,2.77,1.846,6,5],[-17.81,-152.36,3.17,2.74,1.846,3,5],[-14.55,-153.28,2.67,2.72,1.846,3,3],[-18.72,-155.56,2.87,2.74,1.846,4,2],[-15.62,-156.44,3.39,2.37,1.846,4,0],[-19.72,-158.83,2.31,2.59,1.846,4,4],[-16.41,-159.77,2.86,2.67,1.846,4,3],[-31.18,-159.42,3.12,2.75,1.846,3,5],[-20.53,-162.43,3.04,2.98,1.846,6,0],[-17.56,-163.27,2.52,2.36,1.846,5,5],[-21.53,-165.73,2.49,2.86,1.846,3,0],[-18.33,-166.64,2.76,2.7,1.846,3,3],[-22.44,-169.15,3.27,2.97,1.846,5,4],[-19.26,-170.05,2.6,2.78,1.846,3,4],[125.99,26.46,2.88,2.93,-0.732,6,5],[121.02,31.98,2.43,2.32,-0.732,6,2],[118.78,34.47,3.4,2.21,-0.732,3,2],[128.3,28.98,2.65,2.29,-0.732,4,3],[130.79,26.21,2.65,2.92,-0.732,3,3],[123.42,34.41,2.23,2.72,-0.732,4,4],[121.22,36.85,2.34,2.48,-0.732,6,4],[130.93,31.31,3.05,2.33,-0.732,6,0],[133.29,28.7,2.71,2.57,-0.732,6,0],[126.14,36.65,2.26,2.42,-0.732,3,4],[123.72,39.33,2.57,2.83,-0.732,3,0],[133.64,34.15,2.3,2.24,-0.814,5,0],[136.16,31.77,2.71,2.37,-0.814,5,3],[128.28,39.21,2.91,2.91,-0.814,5,0],[126.05,41.32,2.37,2.25,-0.814,3,1],[136.0,37.07,3.13,2.42,-0.963,4,0],[137.95,39.69,2.47,2.64,-0.963,3,1],[132.0,43.84,2.72,2.28,-0.963,4,1],[129.12,45.84,2.62,2.48,-0.963,4,1],[140.08,42.78,3.27,2.6,-0.963,5,1],[133.86,47.1,3.24,2.95,-0.963,3,4],[131.24,48.93,3.1,2.55,-0.963,3,4],[142.29,45.7,3.37,2.89,-0.963,4,1],[136.19,49.94,2.69,2.37,-0.963,4,3],[133.46,51.84,3.06,2.21,-0.963,3,3],[144.12,48.37,2.29,2.83,-0.963,3,2],[137.91,52.69,2.5,2.68,-0.963,4,5],[135.26,54.54,2.47,2.36,-0.963,3,3],[146.14,51.38,2.47,2.72,-0.963,5,3],[140.11,55.57,2.63,2.37,-0.963,5,5],[137.21,57.59,2.46,2.62,-0.963,3,0],[148.34,54.3,2.33,3.0,-0.963,3,2],[142.01,58.71,2.37,2.84,-0.963,3,0],[139.26,60.62,2.79,2.74,-0.963,4,5],[150.12,57.5,2.44,2.26,-0.963,3,3],[144.21,61.61,3.33,2.54,-0.963,4,1],[141.31,63.64,2.78,2.82,-0.963,3,1],[146.12,64.53,2.31,2.74,-0.963,4,4],[143.24,66.54,2.91,2.97,-0.963,4,5],[156.19,65.82,3.14,2.65,-0.948,6,3],[159.03,63.78,2.49,2.83,-0.948,5,4],[150.26,70.08,2.92,2.36,-0.948,6,5],[147.56,72.02,3.37,2.2,-0.948,6,5],[149.31,74.73,2.67,2.52,-0.948,3,2],[-7.11,-60.07,3.22,2.61,-1.296,4,3],[-6.33,-56.84,3.02,2.85,-1.296,3,3],[-3.28,-46.52,2.65,2.67,-1.29,4,5],[-2.48,-43.21,3.37,2.97,-1.29,4,5],[-1.41,-40.02,2.51,2.69,-1.29,3,3],[-0.4,-36.52,2.9,2.68,-1.29,4,1],[0.52,-33.31,3.4,2.69,-1.29,3,4],[1.32,-30.16,3.11,2.88,-1.29,3,2],[2.25,-26.75,3.37,2.99,-1.29,4,4],[4.28,-19.93,2.74,2.86,-1.29,4,4],[11.64,-6.99,3.34,2.42,-1.307,6,1],[-32.97,-168.05,3.17,2.56,-1.291,4,3],[-36.37,-167.07,2.99,2.85,-1.291,3,5],[-34.12,-160.18,2.32,2.32,-1.291,4,0],[-33.47,-156.83,2.64,2.93,-1.291,4,3],[-27.09,-133.35,3.33,2.72,-1.275,3,4],[-26.09,-129.84,3.36,2.86,-1.275,4,3],[-24.83,-126.45,3.16,2.43,-1.275,4,3],[-23.93,-122.83,2.89,2.82,-1.275,3,0],[-22.63,-119.28,2.45,2.41,-1.275,6,0],[-20.41,-112.17,2.68,2.32,-1.275,4,5],[-18.91,-106.04,2.83,2.82,-1.335,4,1],[-17.87,-102.56,2.71,2.42,-1.335,3,0],[-17.38,-99.37,2.75,2.95,-1.335,4,4],[-16.53,-95.96,2.78,2.89,-1.335,6,4],[-16.04,-92.69,2.94,2.5,-1.837,4,4],[-16.78,-89.55,2.76,2.27,-1.837,6,3],[-22.32,-76.98,3.04,2.73,-2.427,4,2],[-28.34,-76.62,2.48,2.8,-2.701,5,0],[-31.3,-74.92,2.2,2.23,-2.701,4,4],[-34.41,-73.49,2.23,2.32,-2.701,3,4],[-37.5,-71.98,3.3,2.2,-2.701,4,2],[-40.6,-70.89,3.02,2.88,-2.701,3,1],[-44.04,-69.29,2.34,2.91,-2.701,3,1],[-47.13,-67.72,2.35,2.72,-2.701,5,3],[-50.15,-66.08,2.44,2.31,-2.701,3,2],[-53.21,-64.75,2.52,2.52,-2.701,4,3],[-59.99,-59.37,3.33,2.36,-3.088,3,0],[-63.47,-59.38,2.3,2.75,-3.088,6,1],[-63.64,-62.57,2.53,2.35,-3.088,4,1],[-66.8,-59.05,3.38,2.46,-3.088,6,2],[-67.0,-62.69,2.21,2.95,-3.088,6,4],[-70.38,-58.78,3.18,2.3,-3.088,6,5],[-70.56,-62.16,2.53,2.26,-3.088,6,2],[-74.99,-51.8,2.4,2.21,2.83,5,3],[-75.9,-59.85,3.35,2.95,2.83,4,3],[-74.88,-63.0,2.62,2.77,2.83,4,1],[-79.22,-60.92,2.9,2.95,2.83,3,0],[-78.22,-64.04,2.87,2.71,2.83,4,0],[-82.59,-61.94,2.32,2.84,2.83,5,2],[-81.52,-65.25,2.65,2.98,2.83,3,0],[-89.32,-64.05,2.64,2.73,2.83,3,5],[-97.91,-54.6,2.92,2.23,3.085,4,5],[-97.3,-65.34,2.5,2.9,3.085,6,4],[-97.13,-68.45,2.24,2.32,3.085,3,5],[-100.74,-65.58,2.25,2.98,3.085,3,2],[-100.55,-68.95,2.33,2.93,3.085,4,0],[-105.26,-65.54,3.05,2.74,-2.942,4,0],[-105.93,-68.84,3.28,2.67,-2.942,4,2],[-106.58,-54.31,3.12,2.34,-2.942,4,1],[-108.7,-64.83,2.8,2.72,-2.942,3,4],[-109.33,-67.92,2.68,2.22,-2.942,4,0],[-113.32,-62.58,3.22,2.66,-2.533,4,0],[-115.28,-65.39,2.53,2.73,-2.533,6,3],[-110.01,-51.82,2.2,2.37,-2.533,5,4],[-116.17,-60.66,2.92,2.78,-2.533,4,5],[-118.09,-63.41,3.29,2.7,-2.533,6,1],[-112.35,-50.0,2.81,2.41,-2.436,5,4],[-119.4,-58.28,3.17,2.94,-2.436,4,5],[-121.42,-60.64,2.93,2.35,-2.436,3,5],[-114.74,-47.7,2.97,2.82,-2.436,5,3],[-121.71,-55.88,3.05,2.27,-2.436,4,5],[-124.08,-58.65,2.29,2.77,-2.436,5,5],[-117.57,-45.2,2.92,2.94,-2.436,6,5],[-124.62,-53.47,2.82,2.38,-2.436,3,3],[-127.02,-56.29,2.75,2.98,-2.436,3,3],[-120.26,-43.35,3.23,2.28,-2.436,4,2],[-127.11,-51.39,3.34,2.44,-2.436,3,5],[-129.42,-54.11,2.33,2.79,-2.436,4,3],[-122.91,-40.92,2.89,2.54,-2.436,4,3],[-129.78,-48.98,3.34,2.23,-2.436,4,1],[-132.15,-51.77,2.99,2.76,-2.436,6,1],[-125.48,-38.84,2.4,2.37,-2.436,4,1],[-130.01,-35.71,2.48,2.26,-2.747,3,4],[-133.46,-34.3,2.86,2.22,-2.747,3,2],[-137.49,-43.96,2.86,2.32,-2.747,3,0],[-138.79,-47.08,2.94,2.27,-2.747,3,3],[-136.8,-32.55,3.28,2.88,-2.747,3,3],[-140.98,-42.58,2.88,2.46,-2.747,3,0],[-142.31,-45.76,3.35,2.55,-2.747,6,4],[-139.98,-31.41,2.82,2.53,-2.747,3,5],[-144.05,-41.16,2.47,2.2,-2.747,4,5],[-145.37,-44.34,3.39,2.28,-2.747,3,2],[-144.16,-30.24,3.26,2.22,-2.899,5,5],[-146.69,-40.44,2.82,2.4,-2.899,4,5],[-147.4,-29.06,3.13,2.96,-2.899,6,0],[-150.06,-39.82,3.31,2.81,-2.899,6,0],[-150.82,-42.88,2.79,2.33,-2.899,6,2],[-150.96,-28.18,3.16,2.95,-2.899,5,3],[-153.56,-38.7,2.79,2.32,-2.899,3,0],[-154.43,-42.21,2.22,2.76,-2.899,4,3],[-154.57,-27.29,3.23,2.98,-2.917,3,3],[-158.07,-26.8,2.51,2.39,-2.917,4,2],[-160.49,-37.38,2.84,2.92,-2.917,6,1],[-161.21,-40.54,2.93,2.6,-2.917,5,4],[-161.54,-25.74,2.49,2.91,-2.917,5,2],[-164.01,-36.53,2.22,2.84,-2.917,6,0],[-164.73,-39.68,2.69,2.5,-2.917,6,4],[-165.22,-25.13,2.56,2.45,-2.917,3,1],[-167.58,-35.46,2.82,2.34,-2.917,6,5],[-167.79,-24.62,2.95,2.21,-2.818,3,2],[38.66,46.02,3.07,2.35,0.239,5,4],[40.37,38.05,2.22,2.73,0.239,5,0],[43.67,37.51,3.27,2.23,0.239,3,1],[42.82,34.03,3.21,2.59,0.239,4,1],[45.38,44.53,2.83,2.63,0.239,3,5],[46.21,47.94,2.9,2.84,0.239,3,2],[46.83,36.54,2.33,2.62,0.239,3,0],[45.98,33.06,2.42,2.98,0.239,6,5],[48.62,43.89,2.57,2.92,0.239,4,3],[49.36,46.93,2.84,2.38,0.239,4,1],[50.57,35.82,2.24,2.25,0.239,6,4],[49.74,32.41,2.88,2.47,0.239,4,1],[52.24,42.69,2.29,2.3,0.239,4,2],[53.03,45.95,3.3,2.22,0.239,4,1],[53.65,34.79,2.76,2.78,0.239,3,2],[52.89,31.69,3.29,2.36,0.239,4,4],[55.45,42.18,2.79,2.83,0.239,4,0],[56.21,45.3,2.38,2.45,0.239,3,3],[57.27,33.94,2.28,2.73,0.239,5,0],[56.52,30.84,2.75,2.31,0.239,4,5],[60.81,33.14,3.3,2.63,0.234,4,1],[60.05,29.94,3.34,2.42,0.234,6,0],[62.56,40.46,2.23,2.81,0.234,4,1],[63.36,43.81,2.46,2.9,0.234,4,0],[64.18,32.17,2.83,2.96,0.234,3,5],[63.43,29.04,2.54,2.59,0.234,4,0],[65.93,39.51,3.29,2.54,0.234,4,5],[66.74,42.89,2.36,2.69,0.234,3,4],[67.4,31.72,3.32,2.35,0.234,6,1],[66.55,28.18,2.67,2.82,0.234,6,4],[69.13,38.98,2.88,2.98,0.234,4,2],[69.86,42.06,3.14,2.51,0.234,3,4],[70.59,31.0,3.22,2.27,0.233,4,4],[69.74,27.44,3.08,2.79,0.233,4,3],[73.94,29.98,2.83,2.9,0.192,4,1],[73.35,26.9,2.47,2.38,0.192,4,2],[75.38,37.4,2.3,2.61,0.192,3,3],[77.31,29.39,3.04,2.77,0.192,4,3],[76.65,26.01,2.96,2.86,0.192,4,1],[78.75,36.81,2.35,2.74,0.192,4,1],[79.37,40.0,2.41,2.44,0.192,4,5],[80.84,28.85,2.73,2.48,0.192,5,0],[80.17,25.38,2.34,2.76,0.192,4,5],[82.21,35.92,2.37,2.31,0.192,6,5],[82.9,39.45,2.78,2.71,0.192,4,1],[84.39,28.29,2.83,2.23,0.192,4,0],[83.69,24.69,2.35,2.76,0.192,3,5],[86.38,38.54,3.08,2.24,0.192,3,4],[87.51,27.45,3.23,2.4,0.289,3,5],[86.57,24.29,3.36,2.2,0.289,4,0],[90.65,26.53,2.21,2.39,0.289,3,1],[89.64,23.15,2.47,2.65,0.289,3,2],[92.77,33.67,3.08,2.91,0.289,3,0],[93.7,36.81,3.26,2.66,0.289,3,3],[94.28,25.44,2.95,2.42,0.289,6,5],[93.27,22.03,2.67,2.71,0.289,3,4],[96.4,32.56,3.09,2.85,0.289,6,4],[97.29,35.56,2.3,2.31,0.289,5,5],[97.78,24.42,2.5,2.37,0.289,4,0],[96.74,20.95,2.48,2.81,0.289,3,3],[99.83,31.34,2.97,2.47,0.289,4,1],[100.8,34.61,2.54,2.49,0.289,5,3],[100.96,23.38,2.62,2.55,0.289,4,4],[99.98,20.08,2.62,2.64,0.289,4,0],[103.05,30.39,2.86,2.48,0.289,4,5],[104.03,33.7,3.21,2.58,0.289,3,4],[103.72,22.03,2.57,2.75,0.42,3,4],[102.44,19.15,2.63,2.25,0.42,3,5],[106.7,28.7,2.83,2.26,0.42,3,1],[108.16,31.97,2.66,2.62,0.42,4,4],[106.69,20.59,2.95,2.95,0.42,4,0],[105.32,17.51,3.33,2.9,0.42,4,1],[109.83,27.63,3.17,2.87,0.42,4,3],[111.21,30.72,3.22,2.83,0.42,5,0],[113.02,16.11,2.42,2.37,-2.41,3,3],[110.66,13.48,2.39,2.64,-2.41,5,3],[116.83,30.98,3.21,2.51,-0.091,4,2],[125.11,14.55,3.12,2.36,2.261,4,1],[116.0,27.66,2.83,2.57,-2.552,6,2],[109.97,18.65,2.63,2.72,-2.552,4,3],[108.01,15.72,2.75,2.97,-2.552,5,0],[114.1,30.3,2.93,2.41,0.071,3,2],[128.15,24.17,3.04,2.45,2.172,4,0],[124.1,24.02,2.26,2.39,1.918,4,0],[123.66,17.96,2.27,2.74,1.755,4,5],[126.87,17.36,2.91,2.48,1.755,3,1],[116.37,11.94,2.67,2.98,-2.271,6,4],[114.05,9.98,3.18,2.25,-2.271,3,1],[118.94,9.95,3.24,2.23,0.623,6,5],[116.75,6.9,3.01,2.93,0.623,4,5],[121.82,7.48,2.83,2.87,0.623,3,1],[120.01,4.94,2.77,2.31,0.623,4,2],[125.75,5.62,2.97,2.76,0.408,4,3],[124.5,2.73,2.95,2.26,0.408,4,5],[128.79,12.63,2.44,2.92,0.408,5,5],[130.04,15.52,3.22,2.42,0.408,3,1],[129.21,4.07,2.75,2.9,0.348,6,4],[128.1,1.0,2.25,2.63,0.348,6,1],[131.78,11.15,2.88,2.56,0.348,5,5],[132.93,14.33,2.71,2.53,0.348,4,3],[132.73,2.94,2.75,2.62,0.348,4,5],[131.53,-0.37,2.83,2.86,0.348,6,0],[135.27,9.93,3.26,2.65,0.348,4,3],[136.36,12.94,2.24,2.26,0.348,4,3],[136.24,1.69,2.5,2.58,0.348,4,4],[135.03,-1.64,2.57,2.86,0.348,3,2],[140.25,0.87,2.85,2.66,0.18,3,3],[139.64,-2.46,3.25,2.62,0.18,6,5],[143.87,0.33,2.42,2.43,0.18,6,2],[143.22,-3.24,3.37,2.87,0.18,3,3],[145.2,7.67,2.28,2.89,0.18,4,1],[145.76,10.75,3.19,2.37,0.18,4,3],[147.34,-0.33,2.6,2.48,0.18,4,2],[146.75,-3.55,3.32,2.23,0.18,4,4],[148.69,7.08,3.39,2.98,0.18,3,1],[149.29,10.42,2.34,2.96,0.18,4,2],[150.37,-1.4,2.58,2.89,0.294,4,2],[149.43,-4.48,3.06,2.53,0.294,4,5],[154.01,-2.16,2.35,2.23,0.293,4,2],[153.01,-5.48,2.23,2.36,0.293,4,0],[157.09,-3.42,2.67,2.75,0.4,4,4],[155.84,-6.38,2.67,2.38,0.4,6,3],[159.97,3.39,2.28,2.43,0.4,3,0],[161.33,6.6,2.78,2.6,0.4,5,0],[160.62,-4.82,2.47,2.59,0.4,5,4],[159.36,-7.78,3.39,2.22,0.4,4,5],[163.5,1.99,2.77,2.6,0.4,4,0],[164.76,4.97,3.33,2.28,0.4,3,3],[164.16,-6.14,3.34,2.25,0.4,4,2],[162.78,-9.41,2.5,2.55,0.4,4,5],[166.93,0.4,2.5,2.35,0.4,3,0],[168.3,3.64,3.15,2.58,0.4,6,0],[167.57,-7.79,2.94,2.63,0.4,4,1],[166.31,-10.74,2.24,2.25,0.4,4,1],[170.43,-1.02,2.87,2.46,0.4,4,5],[171.76,2.14,2.99,2.52,0.4,4,3],[171.33,-12.61,3.37,2.54,0.176,4,2],[-66.81,-49.62,2.95,2.84,-2.345,3,1],[-68.17,-46.67,3.16,2.79,-1.367,4,3],[-78.91,-44.46,2.45,2.73,-1.367,4,1],[-61.33,-46.98,3.13,2.56,1.579,3,1],[-169.62,-20.89,2.68,2.28,0.322,4,4],[-166.08,-21.99,2.3,2.44,0.322,4,3],[-163.2,-22.35,2.31,2.88,0.197,4,5],[-159.83,-23.19,2.7,2.56,0.197,3,5],[-156.19,-23.9,3.39,2.59,0.197,4,4],[-152.47,-24.61,2.8,2.65,0.197,3,4],[-148.87,-25.31,2.73,2.68,0.197,3,4],[-145.16,-26.04,3.38,2.69,0.197,3,4],[-140.84,-27.68,2.62,2.43,0.352,6,0],[-137.66,-28.62,3.18,2.85,0.352,3,0],[-134.58,-29.97,2.38,2.44,0.352,3,3],[-130.39,-32.09,3.06,2.47,0.49,3,5],[-126.49,-34.28,2.21,2.6,0.657,4,3],[-123.79,-36.32,2.22,2.67,0.657,3,4],[-100.77,-51.75,2.85,2.41,-0.085,3,2],[-94.29,-53.67,2.31,2.21,-0.265,6,3],[-95.21,-50.29,2.7,2.41,-0.265,5,2],[-91.06,-52.48,2.67,2.82,-0.265,4,1],[-91.92,-49.31,3.18,2.59,-0.265,6,1],[-87.98,-51.37,3.19,2.63,-0.383,5,1],[-89.19,-48.36,2.56,2.34,-0.383,4,1],[-84.99,-50.14,2.85,2.68,-0.383,5,1],[-86.3,-46.88,2.53,2.91,-0.383,3,4],[-81.68,-48.77,2.27,2.75,-0.383,5,4],[-82.96,-45.59,3.27,2.81,-0.383,3,1],[-94.73,14.96,3.29,2.38,-0.379,3,1],[-96.09,18.38,3.37,2.94,-0.379,4,1],[-88.84,7.68,2.69,2.73,0.627,4,2],[-145.34,89.74,2.5,2.43,0.76,5,5],[-139.79,83.84,2.43,2.64,1.014,4,3],[-136.85,85.67,3.26,2.77,1.014,5,0],[-137.91,81.09,2.31,2.92,1.014,4,3],[-135.13,82.82,2.31,2.68,1.014,5,0],[-134.26,74.65,2.68,2.98,1.114,6,4],[-133.04,71.67,3.35,2.54,1.114,4,1],[-131.46,68.51,2.86,2.77,1.161,6,3],[-130.18,65.36,2.53,2.62,1.161,6,4],[-129.05,62.32,2.3,2.27,1.161,6,2],[-127.61,59.07,2.61,2.3,1.161,4,2],[-126.12,56.01,2.33,2.6,1.161,4,0],[-120.44,49.73,2.37,2.99,1.36,3,4],[-119.84,46.52,2.61,2.83,1.36,4,3],[-119.34,43.25,3.05,2.44,1.36,3,2],[-118.68,39.84,2.77,2.3,1.36,5,2],[-117.77,36.56,2.82,2.72,1.36,3,5],[-117.08,33.32,3.0,2.63,1.341,3,1],[-115.05,25.36,2.9,2.83,0.99,4,5],[-113.29,22.15,2.72,2.25,0.99,6,3],[-109.14,19.28,2.28,2.28,0.636,5,2],[-104.23,17.7,2.23,2.76,0.387,3,0],[-100.22,13.51,3.14,2.56,-0.027,4,5],[-100.31,16.89,2.96,2.52,-0.027,3,1],[-97.01,13.44,2.9,2.25,-0.027,3,0],[-96.68,23.51,2.55,2.53,-1.437,6,3],[-95.71,28.25,3.22,2.46,-1.277,4,1],[-94.62,31.43,2.85,2.21,-1.277,4,1],[-93.96,34.92,2.68,2.97,-1.277,3,0],[-91.55,39.65,2.45,2.51,-0.996,6,3],[-89.59,42.71,2.62,2.55,-0.996,4,1],[-81.02,51.47,2.8,2.69,-0.647,3,3],[-77.95,53.51,2.42,2.24,-0.647,4,1],[-72.85,57.06,2.25,2.93,-0.301,4,1],[-68.44,54.82,3.39,2.83,-0.301,4,5],[-69.36,57.78,3.25,2.24,-0.301,6,1],[-61.56,45.36,2.22,2.92,-0.3,3,5],[-60.6,56.79,2.22,2.95,-0.032,4,5],[-57.17,56.72,2.46,2.6,-0.032,6,4],[-52.93,56.65,2.56,2.65,0.141,3,5],[-52.46,59.95,2.84,2.52,0.141,4,2],[-49.24,56.3,3.14,3.0,0.141,4,3],[-48.81,59.35,3.39,2.36,0.141,3,1],[-42.05,54.45,3.12,2.75,0.294,3,0],[-41.04,57.79,2.42,2.94,0.294,4,3],[-38.92,53.47,2.62,2.69,0.294,4,5],[-37.91,56.82,3.35,2.88,0.294,4,3],[-32.18,51.04,3.31,2.82,0.425,4,0],[-30.89,53.89,2.34,2.3,0.425,5,4],[-29.06,49.62,3.33,2.82,0.425,5,0],[-27.65,52.74,3.36,2.86,0.425,6,5],[-23.28,49.94,3.38,2.93,0.622,3,4],[-20.57,47.75,3.32,2.52,0.622,4,4],[-16.54,44.37,2.35,2.79,0.865,4,1],[-14.14,41.49,2.84,2.72,0.865,3,4],[-11.83,38.81,3.36,2.76,0.865,4,4],[-12.17,33.08,2.58,2.28,1.138,4,4],[-9.01,34.54,2.24,2.43,1.138,4,0],[-7.39,31.39,2.56,2.74,1.138,4,2],[-5.77,28.05,2.65,2.87,1.138,3,1],[-1.75,19.0,2.5,2.27,1.003,6,0],[0.38,16.24,2.92,2.87,1.003,5,1],[2.75,12.94,3.27,2.97,0.621,4,3],[5.36,11.02,2.29,2.86,0.621,4,0],[8.1,10.73,2.54,2.33,-0.001,4,1],[-133.84,89.0,3.08,2.4,-0.669,3,0],[-131.57,86.14,2.51,2.91,-0.669,5,1],[-137.54,93.69,2.54,2.74,-0.669,4,2],[-139.73,96.46,3.25,3.0,-0.669,4,3],[-131.32,91.0,2.62,2.39,-0.669,4,4],[-129.15,88.25,3.26,2.59,-0.669,4,3],[-134.88,95.5,2.64,2.28,-0.669,4,2],[-137.13,98.35,3.15,2.74,-0.669,3,1],[-125.72,95.42,2.6,2.41,-0.669,6,0],[-123.44,92.53,3.03,2.96,-0.669,4,1],[-129.38,100.05,2.2,2.61,-0.669,4,4],[-131.57,102.81,3.25,2.85,-0.669,6,1],[-122.84,97.49,2.83,2.72,-0.669,6,1],[-120.71,94.79,3.09,2.8,-0.669,4,0],[-126.63,102.29,3.37,2.7,-0.669,5,5],[-128.7,104.9,3.21,2.57,-0.669,4,2],[-120.21,99.57,3.24,2.72,-0.669,4,0],[-118.12,96.92,3.34,2.68,-0.669,4,3],[-124.03,104.4,2.46,2.79,-0.669,5,4],[-126.13,107.07,2.69,2.79,-0.669,4,5],[-116.79,103.44,2.58,2.41,-1.283,4,2],[-113.35,102.42,2.47,2.78,-1.283,5,2],[-115.68,106.5,2.23,2.82,-1.283,4,0],[-112.44,105.54,2.35,2.77,-1.283,4,3],[-114.65,109.92,2.59,2.86,-1.283,4,5],[-111.68,109.04,2.94,2.24,-1.283,6,4],[-120.35,111.6,2.69,2.25,-1.283,6,0],[-123.66,112.58,2.72,2.34,-1.283,3,1],[-119.52,114.73,2.46,2.41,-1.28,5,5],[-112.98,116.51,2.46,2.3,-1.285,5,3],[-109.42,115.46,2.39,2.92,-1.285,4,2],[-110.82,123.09,2.49,2.73,-1.283,3,1],[-107.8,122.19,2.49,2.23,-1.283,4,2],[-116.59,124.79,2.44,2.51,-1.283,6,2],[-109.75,126.54,2.44,2.81,-1.283,4,1],[-106.75,125.65,2.61,2.28,-1.283,3,3],[-109.12,129.72,3.23,2.24,-1.283,5,1],[-105.51,128.65,2.54,2.96,-1.283,3,4],[-108.07,133.52,3.31,2.37,-1.343,4,3],[-104.67,132.73,3.28,2.55,-1.343,5,1],[-103.68,136.08,3.19,2.97,-1.343,4,3],[-119.88,119.82,3.16,2.63,0.277,4,5],[-106.59,116.14,2.58,2.44,0.277,4,0],[-105.0,121.72,3.14,2.37,0.277,4,4],[-104.07,124.99,3.34,2.36,0.277,4,2],[-103.33,114.97,2.93,2.9,0.277,4,4],[-101.69,120.75,3.37,2.32,0.277,3,0],[-100.66,124.34,2.87,2.99,0.277,4,2],[-100.18,114.16,2.94,2.73,0.277,5,5],[-96.78,113.25,2.91,2.64,0.273,4,2],[-95.16,119.06,2.36,2.61,0.273,4,5],[-94.29,122.16,2.22,2.26,0.273,3,3],[-93.52,112.51,2.77,2.33,0.273,6,2],[-91.9,118.29,3.07,2.89,0.273,5,2],[-91.01,121.49,2.88,2.74,0.273,4,1],[-90.02,111.25,2.95,2.86,0.273,3,2],[-88.38,117.13,3.11,2.56,0.273,5,1],[-87.46,120.43,3.08,2.6,0.273,4,2],[-86.57,110.44,2.26,2.57,0.273,4,1],[-84.95,116.25,2.39,2.71,0.273,4,4],[-84.06,119.41,2.67,2.46,0.273,4,3],[-83.39,109.6,2.46,2.46,0.273,3,1],[-81.76,115.42,2.28,2.82,0.273,3,0],[-80.9,118.49,3.04,2.4,0.273,5,4],[-79.75,108.65,2.35,2.34,0.273,5,4],[-78.14,114.42,2.96,2.85,0.273,4,3],[-77.28,117.49,2.99,2.43,0.273,3,0],[-76.68,107.49,2.71,2.93,0.273,6,2],[-74.97,113.61,2.26,2.99,0.273,4,5],[-74.14,116.6,2.36,2.39,0.273,5,3],[-73.11,106.74,2.47,2.44,0.273,4,3],[-71.55,112.32,3.25,2.34,0.273,4,4],[-70.58,115.77,3.01,2.72,0.273,3,4],[-98.45,129.0,2.36,2.4,-1.298,4,0],[-101.79,129.94,2.56,2.52,-1.298,5,4],[-91.92,130.69,3.26,2.49,-1.298,4,0],[-88.51,129.73,2.5,2.77,-1.298,4,4],[-97.51,132.25,3.28,2.33,-1.298,6,5],[-100.95,133.21,2.34,2.68,-1.298,4,5],[-91.0,134.23,2.35,2.35,-1.298,4,0],[-87.8,133.33,3.04,2.2,-1.298,3,1],[-96.49,135.76,2.53,2.26,-1.298,4,5],[-99.8,136.69,2.24,2.33,-1.298,4,5],[-95.56,139.03,3.15,2.21,-1.299,4,5],[-98.84,139.95,2.96,2.23,-1.299,4,1],[-89.04,140.8,2.55,2.59,-1.299,3,0],[-85.9,139.92,2.98,2.3,-1.299,3,2],[-94.75,142.39,2.88,2.47,-1.299,4,2],[-87.96,144.18,2.95,2.85,-1.299,5,0],[-84.97,143.35,2.59,2.25,-1.299,3,1],[-82.85,149.97,2.34,2.78,-1.298,3,3],[-100.11,105.78,2.66,2.32,0.275,3,2],[-101.09,102.28,3.02,2.78,0.275,6,0],[-96.69,104.56,2.41,2.81,0.275,4,2],[-97.58,101.42,3.17,2.53,0.275,4,3],[-95.06,110.37,2.23,2.46,0.275,5,2],[-93.23,103.88,2.52,2.24,0.275,3,4],[-94.19,100.46,2.94,2.54,0.275,4,3],[-89.87,102.92,2.69,2.26,0.275,6,3],[-90.83,99.51,3.24,2.55,0.275,4,5],[-88.29,108.52,3.37,2.57,0.275,3,2],[-86.78,101.78,2.64,2.78,0.275,5,2],[-87.65,98.67,3.12,2.44,0.275,6,1],[-83.35,101.03,2.23,2.36,0.275,4,0],[-84.25,97.82,2.21,2.24,0.275,4,4],[-81.73,106.77,3.28,2.77,0.275,4,1],[-79.96,100.0,2.72,2.51,0.275,4,5],[-80.91,96.65,2.98,2.66,0.275,5,3],[-76.55,99.11,2.83,2.38,0.275,4,4],[-77.55,95.54,2.8,2.98,0.275,3,0],[-73.23,97.88,3.2,2.94,0.275,4,3],[-74.15,94.61,2.46,2.93,0.275,4,4],[-69.56,96.92,2.36,2.8,0.275,3,1],[-70.42,93.88,3.21,2.31,0.275,4,4],[-66.01,96.23,2.27,2.2,0.275,5,1],[-67.03,92.59,2.77,2.96,0.275,4,4],[-64.48,101.65,2.73,2.27,0.275,5,0],[-63.46,105.26,2.56,2.97,0.275,6,1],[-62.51,95.01,2.41,2.65,0.275,3,5],[-63.41,91.82,3.27,2.48,0.275,4,0],[-60.85,100.9,3.23,2.79,0.275,5,4],[-59.92,104.19,2.83,2.83,0.275,3,1],[-59.05,94.16,3.36,2.42,0.275,3,2],[-59.95,90.98,3.12,2.2,0.275,4,3],[-57.42,99.93,3.29,2.79,0.275,4,2],[-56.51,103.18,2.89,2.75,0.275,4,2],[-55.57,92.98,2.6,2.8,0.275,4,4],[-56.42,89.97,3.07,2.25,0.275,4,3],[-53.91,98.86,2.54,2.63,0.275,5,2],[-53.02,102.04,2.46,2.43,0.275,5,0],[-52.22,92.21,2.95,2.46,0.275,5,3],[-50.63,97.86,2.61,2.49,0.275,6,2],[-49.71,101.12,3.15,2.45,0.275,4,5],[-47.31,97.1,2.45,2.82,0.275,5,3],[-46.42,100.25,2.25,2.57,0.275,4,1],[-44.15,96.1,3.36,2.61,0.275,4,1],[-43.28,99.2,2.9,2.24,0.275,4,5],[-42.31,89.37,2.23,2.54,0.275,4,4],[-43.22,86.15,2.39,2.43,0.275,4,3],[-40.65,95.26,2.8,2.9,0.275,4,0],[-39.72,98.58,3.17,3.0,0.275,3,2],[-39.02,88.56,2.45,2.32,0.275,3,1],[-39.98,85.16,2.9,2.6,0.275,4,4],[-35.72,87.3,2.68,2.96,0.275,4,2],[-36.61,84.11,2.77,2.78,0.275,3,4],[-34.01,93.34,3.06,2.81,0.275,4,0],[-33.09,96.6,3.19,2.77,0.275,3,0],[-32.25,86.7,2.67,2.23,0.275,4,2],[-33.22,83.23,2.55,2.63,0.275,5,4],[-30.67,92.29,2.39,2.59,0.275,6,2],[-29.71,95.69,2.77,2.85,0.275,4,2],[-29.1,85.53,3.36,2.78,0.275,3,5],[-30.05,82.15,2.38,2.99,0.275,3,3],[-27.43,91.45,3.04,2.74,0.275,3,3],[-26.56,94.51,3.09,2.3,0.275,4,1],[-21.94,83.77,2.94,2.27,0.275,5,1],[-22.94,80.21,2.82,2.87,0.275,5,5],[-20.36,89.37,2.77,2.56,0.275,4,1],[-19.48,92.5,2.41,2.27,0.275,4,1],[-18.49,82.82,3.26,2.22,0.275,4,2],[-19.43,79.51,2.64,2.31,0.275,6,5],[-16.94,88.34,2.49,2.45,0.275,4,2],[-16.04,91.54,2.29,2.28,0.275,6,2],[-13.74,87.46,2.76,2.47,0.275,6,4],[-12.78,90.88,3.32,2.78,0.275,4,2],[-12.2,80.87,2.69,2.57,0.275,6,1],[-13.08,77.75,2.78,2.24,0.275,3,2],[-10.58,86.61,2.92,2.55,0.275,3,1],[-9.63,90.01,2.79,2.82,0.275,5,0],[-8.62,79.7,2.51,2.88,0.275,5,0],[-9.52,76.52,2.84,2.69,0.275,3,5],[-6.92,85.73,2.31,2.85,0.275,4,2],[-6.08,88.72,3.11,2.25,0.275,3,0],[-5.07,78.73,2.28,2.82,0.275,6,5],[-5.97,75.56,3.26,2.62,0.275,6,1],[-3.37,84.77,2.59,2.92,0.275,6,2],[-2.44,88.07,2.48,2.99,0.275,6,4],[-1.74,78.0,2.79,2.42,0.275,4,0],[-2.72,74.52,3.34,2.85,0.275,3,4],[-0.15,83.61,3.33,2.44,0.275,3,2],[0.76,86.86,2.74,2.39,0.275,4,5],[1.52,77.08,2.39,2.42,0.275,5,3],[0.54,73.57,2.94,2.91,0.275,4,1],[3.09,82.64,2.76,2.34,0.275,5,5],[4.08,86.16,3.14,2.84,0.275,4,4],[4.9,75.83,2.97,3.0,0.275,4,0],[4.05,72.82,3.14,2.44,0.275,5,2],[6.61,81.9,3.14,2.81,0.275,3,0],[7.55,85.23,2.69,2.94,0.275,4,2],[8.63,75.1,3.24,2.38,0.275,3,0],[7.64,71.57,2.51,2.92,0.275,5,4],[10.23,80.77,2.39,2.61,0.275,5,5],[12.1,74.14,3.4,2.36,0.275,5,5],[11.18,70.88,3.08,2.31,0.275,4,0],[15.25,73.17,3.05,2.51,0.275,6,5],[14.32,69.87,2.94,2.56,0.275,4,2],[16.85,78.86,2.71,2.51,0.275,4,2],[17.77,82.11,2.91,2.47,0.275,4,3],[18.66,72.14,2.39,2.64,0.275,3,4],[17.72,68.82,3.33,2.74,0.275,4,1],[20.26,77.83,3.08,2.39,0.275,5,0],[21.17,81.06,2.99,2.31,0.275,4,3],[21.89,71.23,2.76,2.63,0.275,6,4],[21.02,68.14,2.56,2.25,0.275,6,0],[23.5,76.94,2.36,2.43,0.275,3,2],[24.41,80.18,2.96,2.36,0.275,4,4],[28.88,69.28,2.22,2.59,0.275,4,5],[27.98,66.1,2.27,2.39,0.275,5,0],[-66.7,103.98,3.2,2.34,-1.286,3,4],[-65.75,107.37,3.39,2.26,-1.286,3,2],[-64.51,110.78,3.36,2.8,-1.298,3,2],[-61.19,109.86,3.22,2.89,-1.298,4,5],[-63.68,113.91,2.98,2.71,-1.298,4,3],[-60.46,113.01,3.08,2.61,-1.298,4,1],[-62.86,117.14,2.6,2.56,-1.298,4,2],[-59.56,116.22,2.72,2.61,-1.298,4,5],[-61.98,120.47,3.39,2.43,-1.293,4,0],[-58.65,119.52,3.32,2.55,-1.293,4,3],[-67.58,122.07,2.82,2.41,-1.293,4,2],[-70.83,123.0,2.63,2.37,-1.293,5,3],[-61.18,123.67,2.56,2.22,-1.293,4,3],[-57.66,122.67,2.44,2.74,-1.293,4,4],[-66.74,125.26,2.5,2.55,-1.293,5,0],[-70.04,126.2,3.15,2.62,-1.293,4,5],[-60.0,126.72,2.99,2.81,-1.293,3,3],[-56.92,125.84,3.29,2.42,-1.293,6,3],[-58.99,130.24,3.2,2.82,-1.29,6,3],[-55.83,129.33,3.18,2.59,-1.29,4,5],[-57.99,133.43,2.88,2.97,-1.29,4,4],[-54.75,132.5,2.58,2.92,-1.29,5,1],[-63.92,135.14,2.36,2.58,-1.29,3,3],[-67.25,136.1,2.33,2.7,-1.29,6,2],[-57.18,136.88,2.77,2.6,-1.29,4,4],[-53.78,135.9,3.01,2.9,-1.29,6,5],[-62.93,138.54,3.18,2.55,-1.29,5,1],[-66.05,139.44,3.31,2.26,-1.29,3,5],[-69.23,134.2,2.44,2.37,-2.867,4,1],[-72.42,135.04,3.28,2.25,-2.867,6,1],[-71.43,138.55,2.34,2.75,-2.867,6,3],[-73.99,129.45,2.2,2.56,-2.867,4,1],[-74.87,126.32,2.8,2.27,-2.867,6,3],[-75.54,136.11,3.13,2.62,-2.867,5,4],[-74.59,139.48,2.37,2.81,-2.867,4,2],[-77.15,130.4,3.09,2.45,-2.867,5,1],[-78.07,127.14,3.1,2.43,-2.867,3,0],[-79.16,137.13,2.2,2.61,-2.867,3,1],[-78.22,140.48,2.48,2.78,-2.867,4,1],[-80.81,131.29,3.16,2.72,-2.867,4,5],[-81.69,128.17,2.96,2.4,-2.867,3,3],[-82.74,138.31,3.05,2.96,-2.867,4,3],[-81.91,141.28,2.63,2.32,-2.867,3,0],[-84.44,132.28,3.1,2.78,-2.867,3,5],[-85.39,128.91,3.26,2.98,-2.867,6,1],[-132.25,83.14,2.69,2.24,-0.62,4,3],[-126.12,80.57,2.22,2.27,-0.62,6,5],[-124.06,77.68,3.1,2.58,-0.62,6,3],[-115.63,83.71,2.58,2.55,-0.62,4,5],[-118.02,93.29,3.21,2.22,-0.62,4,0],[-111.87,90.58,2.26,2.53,-0.62,3,4],[-109.88,87.79,2.64,2.59,-0.62,3,4],[-115.32,95.42,2.58,2.56,-0.62,6,3],[-108.88,92.82,3.05,2.37,-0.62,4,5],[-106.88,90.02,2.72,2.46,-0.62,4,5],[-112.19,97.46,3.01,2.23,-0.62,3,5],[-105.65,97.11,2.63,2.52,-1.283,4,1],[-102.16,96.07,3.09,3.0,-1.283,4,5],[-114.47,99.71,2.83,2.26,-1.283,4,2],[-104.75,100.55,2.62,2.29,-1.283,5,1],[-110.48,102.24,2.91,2.85,-1.283,5,2],[-109.13,105.8,3.28,2.27,-1.283,6,0],[-139.92,99.48,2.7,2.99,-2.425,3,4],[-131.26,105.86,3.29,2.41,0.757,4,1],[-127.26,86.35,2.47,2.22,0.938,5,4],[-122.71,89.69,2.77,2.29,0.938,4,1],[-119.88,91.76,2.27,2.49,0.938,6,5],[-123.55,80.56,2.37,2.39,1.015,3,5],[-118.47,83.72,2.83,2.77,1.015,5,4],[-116.75,80.9,2.75,2.71,1.015,4,1],[-120.46,75.29,3.35,2.42,1.161,3,1],[-123.52,73.96,2.45,2.29,1.161,4,0],[-114.98,77.68,3.01,2.74,1.161,3,2],[-112.08,78.94,2.43,2.26,1.161,5,2],[-119.22,71.72,2.38,2.99,1.161,3,3],[-122.12,70.46,2.35,2.52,1.161,5,4],[-113.54,74.19,2.63,2.61,1.161,5,3],[-110.43,75.55,3.26,2.58,1.161,4,4],[-117.66,68.58,3.02,2.29,1.239,4,2],[-120.89,67.47,3.19,2.34,1.239,3,1],[-112.26,70.44,3.34,2.32,1.239,4,0],[-108.94,71.59,2.62,2.55,1.239,6,1],[-116.88,65.28,2.97,2.92,1.37,3,2],[-120.25,64.59,2.86,2.99,1.37,4,3],[-110.66,66.54,3.21,2.97,1.37,3,4],[-107.36,67.21,2.86,2.92,1.37,3,5],[-115.93,61.69,2.44,2.48,1.37,4,4],[-119.49,60.96,3.09,2.95,1.37,4,1],[-110.15,62.87,2.73,2.51,1.37,4,0],[-106.79,63.55,3.36,2.56,1.37,5,5],[-115.35,58.76,2.75,2.25,1.466,6,0],[-109.69,59.35,2.22,2.34,1.466,5,2],[-106.27,59.71,3.25,2.41,1.466,3,5],[-109.34,51.98,2.9,2.77,1.638,4,5],[-106.04,51.75,3.03,2.59,1.638,3,3],[-115.7,49.11,2.67,2.74,1.644,5,0],[-109.75,48.68,2.55,2.39,1.644,3,2],[-106.45,48.44,2.58,2.21,1.644,5,4],[-115.77,45.72,3.05,2.38,1.644,5,3],[-109.83,45.29,2.81,2.73,1.644,3,4],[-106.38,45.04,2.97,2.86,1.644,4,1],[-116.09,42.19,2.41,2.51,1.644,4,3],[-110.05,41.75,2.47,2.8,1.644,4,3],[-106.63,41.5,3.11,2.87,1.644,4,3],[-110.43,37.8,2.7,2.82,1.761,3,0],[-107.07,37.15,2.67,2.86,1.761,3,5],[-111.14,34.49,2.67,2.69,1.761,6,4],[-108.0,33.88,3.31,2.28,1.761,4,5],[-112.06,31.02,2.34,2.3,1.851,4,2],[-108.79,30.08,2.56,2.3,1.851,4,5],[-110.16,23.41,2.71,2.51,0.355,6,5],[-103.03,24.15,3.09,2.5,-1.277,4,1],[-99.84,23.19,3.09,2.37,-1.277,4,0],[-102.05,27.69,3.16,2.33,-1.277,3,2],[-98.77,26.69,2.65,2.39,-1.277,6,2],[-100.93,30.77,2.9,2.7,-1.277,4,4],[-99.97,34.3,2.48,2.5,-1.277,3,1],[-96.73,33.32,2.74,2.47,-1.277,4,4],[-98.75,37.81,3.24,2.8,-1.277,3,1],[-97.6,41.42,3.08,2.91,-1.277,3,3],[-94.43,40.46,3.29,2.73,-1.277,5,4],[-103.33,43.15,3.1,2.26,-1.277,4,3],[-96.61,44.94,3.08,2.78,-1.296,3,3],[-93.59,44.08,3.11,2.28,-1.296,6,4],[-102.56,46.61,2.9,2.77,-1.296,4,5],[-101.57,49.85,2.47,2.62,-1.297,3,0],[-94.6,50.73,3.02,2.47,-1.012,6,5],[-92.61,53.64,2.3,2.72,-1.0,3,4],[-89.91,51.91,3.08,2.34,-1.0,4,2],[-97.56,56.82,2.22,2.25,-1.0,3,0],[-100.4,58.65,2.61,2.21,-1.0,3,1],[-90.69,56.62,3.35,2.73,-1.0,6,3],[-87.98,54.89,3.02,2.36,-1.0,5,1],[-95.7,59.84,3.3,2.37,-1.0,4,3],[-98.67,61.74,2.95,2.63,-1.0,3,3],[-88.64,58.91,3.33,2.99,-0.812,3,0],[-93.0,63.04,2.43,2.23,-0.812,4,3],[-95.52,65.44,3.08,2.39,-0.812,6,2],[-86.36,61.63,3.38,2.54,-0.812,6,0],[-83.85,59.26,2.99,2.66,-0.812,3,3],[-90.7,65.74,2.73,2.59,-0.812,3,1],[-93.25,68.16,3.34,2.83,-0.812,3,2],[-83.98,63.99,3.1,2.6,-0.779,4,0],[-88.1,68.17,2.99,2.34,-0.779,4,5],[-90.64,70.74,3.18,2.76,-0.779,4,3],[-85.92,70.71,2.35,2.88,-0.779,6,3],[-79.12,68.1,2.68,2.53,-0.549,5,3],[-77.31,65.14,2.63,2.66,-0.549,5,0],[-84.08,76.21,3.3,2.88,-0.549,3,1],[-76.37,69.88,3.12,2.4,-0.505,4,0],[-74.64,66.74,2.67,2.76,-0.505,4,4],[-79.17,74.93,2.26,2.34,-0.505,4,3],[-80.94,78.13,2.56,2.87,-0.505,3,2],[-76.29,76.72,2.84,2.69,-0.505,3,2],[-77.83,79.5,2.79,2.25,-0.505,5,0],[-75.13,81.36,2.66,2.89,-0.505,3,2],[-67.46,74.78,3.35,2.45,-0.505,3,0],[-65.86,71.89,3.1,2.26,-0.505,6,0],[-64.46,76.57,3.13,2.23,-0.505,4,5],[-62.75,73.48,2.86,2.48,-0.505,4,3],[-67.35,81.8,2.26,2.93,-0.505,4,2],[-68.88,84.55,2.42,2.42,-0.505,3,4],[-64.05,83.49,2.39,2.7,-0.505,6,3],[-65.6,86.29,3.31,2.29,-0.505,3,2],[-58.0,79.76,3.14,2.89,-0.505,4,5],[-56.37,76.82,3.05,2.82,-0.505,3,3],[-60.88,84.97,3.28,2.22,-0.505,3,2],[-62.56,88.01,2.24,2.36,-0.505,4,5],[-55.03,81.44,2.5,2.82,-0.505,5,0],[-53.5,78.67,3.0,2.35,-0.505,3,4],[-58.06,86.92,3.27,2.89,-0.505,5,4],[-52.11,83.1,2.56,2.76,-0.505,5,5],[-50.43,80.05,3.03,2.91,-0.505,6,5],[-49.24,84.63,2.53,2.86,-0.505,6,5],[-47.57,81.62,2.95,2.94,-0.505,4,3],[-46.06,86.44,2.5,2.76,-0.505,4,4],[-44.45,83.55,3.0,2.58,-0.505,4,2],[-48.96,91.69,2.77,2.42,-0.505,6,4],[-128.94,113.82,2.97,2.46,-2.854,3,5],[-134.75,105.8,2.73,2.61,-2.854,4,4],[-79.75,143.25,2.27,2.26,0.272,3,2],[-74.87,147.87,2.34,2.46,0.272,5,1],[-73.96,151.13,3.08,2.43,0.272,4,4],[-71.69,147.09,2.34,2.66,0.272,4,2],[-70.74,150.51,2.58,2.95,0.272,6,3],[-68.3,146.06,3.23,2.51,0.272,3,1],[-67.37,149.38,3.15,2.6,0.272,3,2],[-64.86,145.19,2.37,2.68,0.272,6,0],[-64.0,148.28,3.26,2.29,0.272,4,2],[-61.45,144.2,2.82,2.6,0.272,5,1],[-60.55,147.44,3.21,2.52,0.272,4,4],[-58.31,143.21,3.27,2.38,0.272,3,5],[-57.37,146.57,2.79,2.56,0.272,5,4],[-54.99,142.5,3.3,2.8,0.272,5,4],[-54.12,145.62,2.83,2.48,0.272,3,1],[-51.52,141.44,3.1,2.61,0.272,3,4],[-50.58,144.8,3.37,2.79,0.272,4,3],[-47.83,140.56,2.87,2.91,0.272,4,4],[-46.97,143.64,2.41,2.5,0.272,4,4],[-44.37,139.29,2.48,2.32,0.272,4,1],[-43.42,142.71,3.35,2.63,0.272,6,4],[-42.38,132.83,3.25,2.26,0.272,4,3],[-43.31,129.49,2.99,2.38,0.272,4,5],[-37.33,137.25,2.84,2.71,-1.287,3,2],[-33.97,136.27,3.19,2.92,-1.287,6,0],[-36.38,140.41,3.1,2.78,-1.287,4,5],[-33.25,139.49,2.6,2.51,-1.287,4,2],[-35.73,143.6,2.96,2.24,-1.287,5,3],[-32.47,142.64,2.22,2.23,-1.287,4,0],[-39.99,148.83,2.71,2.42,-2.878,3,5],[-39.07,152.26,2.45,2.72,-2.878,4,0],[-43.05,149.92,2.48,2.93,-2.878,4,4],[-42.18,153.13,3.1,2.77,-2.878,4,2],[-46.75,150.75,2.64,2.61,-2.878,3,5],[-45.85,154.1,2.67,2.74,-2.878,3,1],[-49.95,151.55,2.59,2.48,-2.878,4,0],[-49.07,154.8,2.55,2.41,-2.878,4,1],[-59.59,154.35,3.0,2.87,-2.878,3,1],[-58.76,157.42,2.62,2.43,-2.878,5,3],[-63.09,155.21,2.54,2.71,-2.878,4,0],[-62.25,158.32,2.95,2.36,-2.878,3,5],[-66.3,155.83,2.96,2.23,-2.878,3,5],[-69.4,156.66,2.38,2.23,-2.878,5,0],[-79.81,151.02,2.42,2.64,1.886,4,3],[-51.98,106.32,2.26,2.39,-1.317,4,3],[-48.68,105.47,2.49,2.4,-1.317,5,3],[-57.77,107.83,3.23,2.77,-1.317,5,5],[-56.82,110.93,2.26,2.49,-1.317,6,5],[-56.14,114.07,3.28,2.74,-1.317,4,4],[-49.38,115.9,2.76,2.62,-1.317,6,5],[-46.21,115.08,2.57,2.37,-1.317,3,0],[-55.39,117.46,3.05,2.99,-1.317,3,1],[-48.66,119.21,2.29,2.35,-1.317,4,0],[-45.18,118.31,2.46,2.74,-1.317,5,5],[-54.46,120.71,2.87,2.82,-1.317,4,0],[-47.75,122.7,2.49,2.37,-1.317,3,1],[-44.27,121.8,2.45,2.76,-1.317,4,4],[-53.62,124.23,2.56,2.97,-1.317,4,0],[-47.0,125.84,2.99,2.24,-1.317,5,5],[-43.38,124.9,2.26,2.93,-1.317,4,5],[-52.75,127.33,3.18,2.84,-1.317,4,1],[-51.86,130.57,2.95,2.74,-1.317,3,5],[-44.96,132.44,2.43,2.89,-1.317,3,1],[-50.93,133.99,3.02,2.66,-1.317,3,1],[-47.67,102.97,2.51,2.88,0.258,3,2],[-45.26,112.1,2.51,2.41,0.258,5,0],[-43.57,105.51,2.71,2.69,0.258,3,4],[-42.0,111.47,3.26,2.85,0.258,3,4],[-41.12,114.79,3.39,2.92,0.258,4,1],[-40.33,104.52,3.25,2.94,0.258,5,1],[-41.11,101.55,2.6,2.28,0.258,4,5],[-38.72,110.6,2.67,2.84,0.258,3,0],[-37.86,113.87,2.95,2.8,0.258,5,5],[-34.27,112.91,2.23,2.78,0.258,4,0],[-32.45,101.62,2.98,2.87,-1.289,4,4],[-29.26,100.7,2.74,2.7,-1.289,3,4],[-31.63,105.19,2.46,2.44,-1.289,4,2],[-28.37,104.24,3.3,2.44,-1.289,3,2],[-30.68,108.42,3.29,2.47,-1.288,3,4],[-27.45,107.48,2.24,2.41,-1.288,5,3],[-34.36,117.58,3.22,2.52,-0.442,3,3],[-20.98,112.92,3.36,2.71,0.27,4,2],[-20.14,115.96,2.45,2.2,0.27,4,2],[-15.86,105.17,2.28,2.71,0.27,4,1],[-16.74,101.98,2.6,2.52,0.27,5,3],[-12.44,104.27,3.12,2.61,0.27,4,0],[-13.31,101.12,3.02,2.35,0.27,6,0],[-10.87,109.91,2.71,2.29,0.27,4,5],[-9.88,113.52,2.66,2.98,0.27,4,3],[-8.84,103.26,3.06,2.64,0.27,4,2],[-9.78,99.86,2.91,2.89,0.27,3,5],[-5.37,102.29,2.47,2.66,0.27,4,3],[-6.31,98.9,2.62,2.89,0.27,3,1],[-1.85,101.41,2.29,2.48,0.27,3,1],[-2.78,98.04,2.53,2.66,0.27,3,2],[-0.26,107.13,2.31,2.6,0.27,4,4],[0.67,110.48,2.56,2.75,0.27,4,4],[1.47,100.63,2.99,2.21,0.27,6,5],[0.51,97.15,3.08,2.62,0.27,4,2],[4.65,99.5,2.74,2.68,0.27,4,2],[3.79,96.39,2.75,2.34,0.27,4,5],[8.0,98.78,2.38,2.28,0.27,4,1],[7.06,95.37,3.15,2.55,0.27,4,0],[9.6,104.53,2.66,2.85,0.27,5,5],[10.46,107.67,2.3,2.56,0.27,4,5],[11.32,97.5,2.94,2.99,0.27,4,2],[10.48,94.45,2.24,2.5,0.27,4,2],[12.95,103.39,2.44,2.45,0.27,6,0],[13.88,106.75,2.68,2.61,0.27,4,1],[21.11,94.84,2.73,2.89,0.27,3,0],[20.19,91.54,3.24,2.93,0.27,4,0],[22.77,100.85,2.71,2.78,0.27,4,2],[23.66,104.05,2.64,2.62,0.27,3,0],[24.64,94.11,2.63,2.4,0.27,5,1],[23.71,90.77,3.17,2.54,0.27,5,2],[26.21,99.8,3.08,2.59,0.27,6,1],[27.11,103.04,2.29,2.52,0.27,4,3],[27.3,89.82,3.15,2.45,0.27,3,3],[-28.56,116.14,2.53,2.4,-1.31,5,1],[-31.79,117.0,2.3,2.28,-1.31,6,5],[-27.95,119.4,3.11,2.9,-1.31,4,0],[-31.04,120.23,2.81,2.49,-1.31,5,3],[-21.09,121.44,2.77,2.51,-1.31,4,3],[-17.91,120.59,2.72,2.28,-1.31,4,2],[-26.85,122.98,2.55,2.61,-1.31,3,4],[-29.93,123.8,3.06,2.2,-1.31,4,3],[-20.32,124.79,3.34,2.26,-1.31,4,4],[-16.94,123.89,2.85,2.45,-1.31,6,2],[-25.95,126.29,3.02,2.59,-1.31,5,5],[-29.41,127.22,2.82,2.96,-1.31,3,2],[-19.0,128.28,2.69,3.0,-1.31,3,4],[-15.94,127.47,3.08,2.54,-1.31,5,1],[-25.14,129.92,2.37,2.9,-1.31,5,2],[-28.19,130.74,2.58,2.42,-1.31,5,0],[-18.2,131.82,2.99,2.73,-1.31,5,4],[-15.0,130.96,2.79,2.56,-1.31,6,4],[-24.25,133.43,3.01,2.99,-1.31,3,4],[-27.36,134.27,2.93,2.64,-1.31,3,1],[-17.21,135.12,3.33,2.94,-1.31,5,1],[-14.02,134.27,2.67,2.74,-1.31,5,3],[-23.09,136.69,2.36,2.44,-1.31,4,0],[-26.53,137.61,3.2,2.76,-1.31,3,2],[-16.54,138.42,2.57,2.53,-1.31,3,5],[-13.31,137.56,2.21,2.41,-1.31,3,5],[-22.38,139.98,2.81,2.77,-1.31,4,1],[-25.4,140.79,2.9,2.21,-1.31,5,1],[-15.61,142.08,3.38,2.44,-1.31,5,3],[-12.08,141.14,2.21,2.94,-1.31,4,3],[-21.3,143.6,2.67,2.54,-1.31,4,5],[-24.76,144.53,2.98,2.91,-1.31,3,2],[-14.53,145.67,3.29,2.66,-1.31,6,3],[-11.43,144.84,2.52,2.29,-1.31,5,4],[-20.43,147.25,2.36,2.74,-1.31,3,1],[-23.82,148.15,2.76,2.96,-1.31,4,2],[-13.66,149.1,2.58,2.59,-1.31,4,2],[-19.35,150.62,2.69,2.4,-1.31,3,5],[-22.76,151.54,2.87,2.66,-1.31,3,0],[-12.72,112.05,2.8,2.64,-1.285,5,5],[-17.48,116.96,3.04,2.45,-1.285,4,3],[-10.99,118.68,2.58,2.23,-1.285,4,4],[-7.62,117.69,2.78,2.45,-1.285,4,5],[-9.74,122.06,2.62,2.73,-1.285,3,1],[-6.38,121.07,2.92,2.93,-1.285,4,0],[-8.71,125.65,2.74,2.67,-1.285,5,0],[-5.64,124.74,3.12,2.27,-1.285,5,1],[-7.82,129.18,2.23,2.39,-1.285,3,5],[-4.6,128.23,2.4,2.3,-1.285,5,5],[-6.69,132.38,2.32,2.76,-1.285,5,5],[-3.43,131.42,2.87,2.76,-1.285,3,1],[-5.79,135.57,2.69,2.67,-1.285,6,3],[-2.6,134.63,2.36,2.53,-1.285,4,5],[-4.78,138.84,2.87,2.76,-1.285,4,2],[-1.76,137.95,2.39,2.26,-1.285,5,4],[-4.08,142.07,3.38,2.29,-1.285,3,2],[2.54,107.6,2.61,2.78,-1.295,3,0],[10.36,112.67,3.12,2.72,-1.295,4,3],[13.59,111.76,2.93,2.63,-1.295,5,4],[4.4,114.36,3.34,2.87,-1.295,4,2],[1.15,115.28,3.34,2.82,-1.295,4,2],[11.37,116.33,3.25,2.67,-1.295,4,3],[14.64,115.4,2.31,2.67,-1.295,4,5],[5.66,117.95,2.44,2.4,-1.295,5,1],[2.28,118.91,3.25,2.64,-1.295,4,0],[12.28,119.98,2.77,2.42,-1.295,3,3],[15.75,119.0,3.13,2.85,-1.295,3,4],[6.49,121.62,2.37,2.81,-1.295,4,1],[3.19,122.56,2.43,2.87,-1.295,3,3],[13.32,123.54,2.72,2.49,-1.295,5,0],[16.59,122.61,3.14,2.48,-1.295,3,4],[7.75,125.11,3.11,2.3,-1.295,4,2],[4.43,126.05,2.23,2.39,-1.295,5,1],[14.18,127.46,2.82,2.54,-1.377,3,1],[8.25,128.62,2.53,2.75,-1.377,5,3],[5.07,129.24,2.83,2.42,-1.377,4,3],[5.17,132.37,3.13,2.4,-2.247,3,4],[7.35,138.87,2.7,2.32,-2.247,4,2],[-3.65,148.96,3.27,2.82,-2.487,3,5],[-24.7,154.55,3.04,2.98,-2.746,6,3],[-25.91,151.65,2.81,2.46,-2.746,4,0],[-30.84,156.91,3.18,2.34,-2.881,3,2],[-31.77,153.39,2.71,2.83,-2.881,6,4],[-34.18,157.64,2.81,2.65,-2.881,3,1],[-35.07,154.31,2.36,2.75,-2.881,5,4],[-37.73,158.85,3.0,2.27,-2.855,5,2],[-38.71,155.51,3.15,2.41,-2.855,4,0],[-41.37,159.81,2.65,2.48,-2.855,4,2],[-42.31,156.62,2.83,2.34,-2.855,3,2],[-44.77,160.93,3.13,2.26,-2.855,6,0],[-45.79,157.45,3.08,2.71,-2.855,3,0],[-47.92,161.79,3.07,2.38,-2.855,4,2],[-48.86,158.61,3.05,2.21,-2.855,3,0],[-58.87,161.0,2.29,2.7,-2.908,3,4],[-51.92,153.66,2.96,2.8,-1.313,3,3],[-51.17,157.15,3.06,2.46,-1.313,3,5],[-56.17,161.81,2.77,2.78,-1.313,4,5],[-7.83,110.36,2.89,2.93,-1.299,3,3],[-6.76,113.91,2.54,2.78,-1.299,5,2],[11.0,85.51,2.23,2.41,-1.317,3,1],[17.5,87.53,2.39,2.35,-1.317,5,4],[20.98,86.63,2.97,2.75,-1.317,3,0],[12.74,92.58,2.59,2.61,-1.317,3,1],[22.88,107.69,2.4,2.89,-1.264,3,1],[25.96,106.72,3.27,2.56,-1.264,4,4],[16.98,109.56,2.51,2.68,-1.264,3,0],[23.93,110.85,2.48,3.0,-1.264,4,5],[18.07,112.7,3.22,2.49,-1.264,3,0],[18.93,116.23,3.15,2.98,-1.264,6,5],[20.26,119.52,2.82,2.43,-1.264,5,5],[-20.85,94.95,2.61,2.73,-2.86,3,4],[-23.78,106.29,2.35,3.0,1.843,3,5],[-24.44,102.7,2.88,2.34,1.843,5,4],[-25.39,99.48,3.32,2.44,1.843,6,5],[-25.49,77.72,2.47,2.24,1.843,3,3],[-26.33,74.56,2.7,2.33,1.843,3,5],[-23.0,73.63,2.28,2.44,1.843,4,5],[-33.01,72.67,2.7,2.74,1.843,5,1],[-36.25,73.57,3.2,2.65,1.843,4,5],[-26.98,70.99,3.26,2.98,1.843,6,5],[-23.7,70.07,2.95,3.0,1.843,3,5],[-34.0,69.32,2.83,2.85,1.843,3,1],[-36.99,70.15,2.2,2.24,1.843,6,3],[-28.01,67.65,3.11,2.8,1.843,5,5],[-24.9,66.78,2.44,2.46,1.843,3,0],[-34.9,65.67,2.21,2.61,1.843,5,1],[-38.32,66.62,2.77,2.91,1.843,4,2],[-29.3,64.11,2.73,2.21,1.843,6,3],[-25.92,63.17,2.34,2.42,1.843,4,3],[-35.73,62.27,2.39,2.38,1.843,3,2],[-39.17,63.23,2.98,2.73,1.843,4,2],[-30.07,60.7,2.69,2.57,1.843,6,2],[-26.95,59.83,2.92,2.23,1.843,4,0],[-39.82,60.12,2.71,2.3,1.857,4,2],[-32.28,80.32,2.51,2.42,-2.902,3,3],[-35.66,81.3,2.25,2.71,-2.902,3,5],[-38.81,82.02,3.26,2.62,-2.901,4,5],[-43.35,77.15,2.4,2.2,-2.901,3,4],[-44.19,73.72,2.53,2.46,-2.901,6,0],[-46.86,76.47,2.87,2.57,1.852,5,3],[-47.7,73.11,2.5,2.31,1.852,5,3],[-45.42,68.87,2.85,2.39,1.852,4,2],[-48.78,69.84,2.83,2.58,1.852,4,5],[-46.55,65.82,2.49,2.86,1.852,4,4],[-49.7,66.72,2.51,2.6,1.852,4,0],[-47.47,62.64,3.18,2.86,1.852,4,1],[-50.72,63.57,2.7,2.81,1.852,5,0],[-19.55,59.46,2.98,2.55,0.631,6,1],[-18.88,54.67,2.67,2.41,0.631,5,0],[-16.78,57.54,2.27,2.72,0.631,3,5],[-16.26,52.58,3.24,2.41,0.681,6,2],[-10.74,47.81,3.32,2.83,0.837,4,4],[-8.31,50.0,2.84,2.58,0.837,3,0],[-8.36,45.09,2.25,2.73,0.837,4,1],[-5.94,47.27,3.3,2.43,0.837,5,3],[-1.17,41.67,3.03,2.62,0.896,4,4],[-1.47,36.64,3.04,2.83,0.951,6,0],[1.06,38.45,3.37,2.26,0.951,4,1],[0.43,33.67,2.48,2.45,0.951,3,3],[-2.7,27.36,2.32,2.47,1.082,5,1],[-1.11,24.52,2.83,2.33,1.082,3,4],[7.12,28.91,3.0,2.73,1.082,5,1],[0.26,21.38,3.28,2.87,1.081,4,5],[5.64,24.24,3.02,2.52,1.081,5,3],[8.51,25.77,2.58,2.21,1.081,3,0],[3.23,18.2,3.3,2.63,0.728,3,3],[7.66,16.38,2.64,2.38,0.312,4,2],[6.62,13.17,3.22,2.32,0.312,4,4],[9.42,21.83,2.69,2.27,0.312,6,3],[11.68,28.95,3.27,2.79,-1.295,3,5],[12.52,32.03,2.26,2.85,-1.295,4,0],[9.5,32.89,2.25,2.32,-1.295,5,0],[10.29,36.58,3.06,2.81,-1.295,3,0],[14.76,38.8,2.53,2.23,-1.295,6,3],[11.43,39.74,3.38,2.34,-1.295,5,5],[15.75,42.41,2.64,2.28,-1.295,4,1],[12.36,43.37,3.09,2.54,-1.295,3,1],[16.57,45.66,2.66,2.47,-1.295,4,5],[13.12,46.64,3.2,2.84,-1.295,4,1],[17.29,49.15,3.14,2.99,-1.295,5,4],[14.25,50.01,3.13,2.51,-1.295,3,5],[18.32,52.35,3.24,2.76,-1.295,3,4],[15.24,53.22,3.4,2.34,-1.295,5,4],[25.11,54.05,2.9,2.6,-1.295,5,2],[19.38,55.67,2.82,2.5,-1.295,3,5],[15.9,56.65,3.39,2.95,-1.295,4,2],[26.05,57.17,3.0,2.71,-1.295,3,3],[20.08,58.86,2.81,2.91,-1.295,6,3],[16.78,59.8,2.78,2.97,-1.295,4,2],[26.82,60.65,2.22,2.3,-1.295,3,3],[22.24,65.72,2.97,2.49,-1.295,4,0],[11.06,68.21,2.44,2.88,-2.864,4,3],[9.37,62.27,3.28,2.67,-2.864,4,1],[8.43,58.97,2.27,2.72,-2.864,4,3],[7.54,68.87,2.28,2.23,-2.864,3,3],[5.96,63.33,2.86,2.49,-2.864,4,2],[5.06,60.17,2.98,2.26,-2.864,3,2],[4.33,69.93,2.5,2.52,-2.864,4,4],[0.92,70.82,2.23,2.36,-2.864,6,4],[-0.74,65.0,2.47,2.95,-2.864,6,2],[-1.65,61.81,3.1,2.78,-2.864,3,3],[-4.28,66.29,3.22,2.4,-2.864,4,3],[-5.24,62.91,3.04,2.64,-2.864,4,4],[-10.93,68.12,2.59,2.53,-2.864,4,1],[-12.73,74.96,2.8,2.84,-2.864,6,2],[-14.43,69.0,2.88,2.76,-2.864,4,2],[-15.36,65.74,2.91,2.74,-2.864,4,0],[-17.95,63.01,2.29,2.87,1.853,4,0],[-14.72,62.08,2.65,2.81,1.853,3,3],[7.92,53.44,2.89,2.29,1.845,5,2],[4.63,54.37,2.52,2.34,1.845,3,3],[6.85,49.92,3.09,2.46,1.845,5,4],[3.55,50.85,2.23,2.52,1.845,3,2],[5.94,46.42,3.05,2.31,1.845,4,0],[2.61,47.35,2.46,2.43,1.845,3,2],[4.86,42.94,2.39,2.5,1.845,4,3],[1.7,43.83,2.78,2.26,1.845,5,5],[3.74,39.51,3.15,2.8,1.845,4,5],[2.8,36.14,3.14,2.78,1.845,3,1],[-2.64,57.36,3.06,2.27,1.837,4,1],[-5.98,58.27,3.39,2.4,1.837,4,5],[-3.78,53.95,3.03,2.68,1.837,4,5],[-6.93,54.82,3.34,2.4,1.837,3,2],[-4.75,50.83,2.94,2.9,1.837,5,3],[-12.45,64.02,3.24,2.24,1.848,3,0],[-14.36,57.31,2.7,2.23,1.848,3,2],[-64.14,64.46,2.88,2.3,-2.058,4,3],[-60.95,66.15,2.55,2.71,-2.058,3,3],[-69.22,61.76,3.04,2.41,-2.058,4,5],[-72.27,60.14,2.51,2.52,-2.058,4,3],[-65.8,67.53,3.33,2.24,-2.058,4,1],[-62.48,69.29,2.97,2.96,-2.058,6,5],[-71.03,64.76,3.19,2.8,-2.058,4,3],[-74.1,63.13,2.83,2.95,-2.058,5,1],[-61.87,62.97,2.4,2.66,-0.497,6,0],[-55.87,59.37,2.3,2.6,-0.497,3,1],[-52.67,68.03,2.74,2.93,-2.097,5,0],[-57.94,64.97,2.88,2.45,-2.097,4,2],[-54.53,70.83,2.56,2.52,-2.097,6,4],[-51.67,72.49,2.83,2.34,-2.097,4,2],[-53.2,75.69,3.34,2.9,-2.097,4,1],[-86.9,77.85,2.86,2.85,-2.978,6,0],[-86.38,81.03,3.38,2.5,-2.978,4,3],[-89.98,78.46,2.36,2.77,-2.858,6,0],[-93.64,79.47,3.21,2.66,-2.858,4,0],[-92.75,82.55,2.7,2.28,-2.858,6,3],[-95.38,73.53,3.28,2.92,-2.858,5,3],[-96.3,70.38,2.43,2.68,-2.858,4,0],[-96.99,80.56,3.24,2.88,-2.858,6,2],[-96.04,83.84,3.35,2.91,-2.858,3,2],[-98.72,74.63,2.29,2.67,-2.858,6,5],[-99.71,71.25,2.75,2.91,-2.858,5,1],[-100.19,81.17,3.17,2.26,-2.858,4,3],[-99.14,84.74,2.47,2.9,-2.858,4,2],[-101.83,75.52,2.82,2.71,-2.858,4,3],[-102.82,72.13,2.66,2.96,-2.858,3,1],[-105.03,76.68,2.21,2.27,-2.858,6,0],[-106.04,73.22,3.1,2.69,-2.858,4,4],[-109.42,78.39,3.13,2.81,-2.506,4,4],[-108.47,85.37,3.25,2.36,-2.404,6,0],[-90.75,49.45,3.37,2.43,0.284,4,3],[-84.09,47.66,3.26,2.46,-0.94,5,0],[-127.19,77.44,2.81,2.66,1.068,4,4],[-119.51,56.7,3.37,2.4,-0.007,6,2],[-71.5,85.79,2.55,2.52,-2.212,4,4],[-68.64,87.92,2.48,2.86,-2.212,5,3],[-76.3,88.4,3.25,2.35,-2.859,4,0],[-75.31,91.82,2.63,2.66,-2.859,4,1],[-77.96,82.68,2.59,2.77,-2.859,3,3],[-79.48,89.33,2.42,2.36,-2.859,4,4],[-78.46,92.82,2.38,2.83,-2.859,3,3],[-81.11,83.68,2.81,2.6,-2.859,4,2],[-83.1,90.33,3.15,2.26,-2.859,3,1],[-82.16,93.59,2.34,2.25,-2.859,3,1],[-84.73,84.72,3.14,2.62,-2.859,3,4],[-86.43,91.63,2.9,2.91,-2.859,4,5],[-85.56,94.61,2.56,2.32,-2.859,3,1],[-88.15,85.68,2.61,2.68,-2.859,6,4],[-89.11,82.36,2.91,2.79,-2.859,4,1],[-89.73,92.37,3.3,2.49,-2.859,4,4],[-88.75,95.76,2.71,2.75,-2.859,6,5],[-91.36,86.74,2.75,2.43,-2.859,5,4],[-93.22,93.4,2.66,2.53,-2.859,3,2],[-92.25,96.73,2.23,2.66,-2.859,5,1],[-94.83,87.84,2.72,2.26,-2.859,3,4],[-96.84,94.5,3.27,2.62,-2.859,4,2],[-95.95,97.56,3.23,2.2,-2.859,5,0],[-98.52,88.7,3.02,2.65,-2.859,3,0],[-99.11,98.52,3.34,2.27,-2.859,3,2],[-101.88,83.57,2.39,2.62,1.841,4,4],[-170.71,2.6,2.9,2.39,1.216,5,5],[-169.52,-0.4,2.91,2.53,1.216,4,1],[-171.35,-3.95,2.51,2.75,1.038,3,1],[-169.95,-6.39,2.81,2.21,0.768,4,4],[-167.46,-3.82,2.5,2.57,0.768,5,0],[-170.84,-13.53,2.87,2.68,0.59,3,3],[-167.56,-8.63,3.27,2.32,0.59,5,0],[-167.67,-15.57,3.13,2.54,0.59,6,1],[-169.57,-18.41,2.21,2.58,0.59,4,1],[-164.25,-10.46,2.47,2.95,0.59,6,4],[-162.42,-7.74,2.39,2.71,0.59,4,0],[-163.83,-17.38,2.88,2.84,0.278,4,0],[-160.24,-18.47,2.79,2.96,0.278,4,3],[-158.54,-12.54,2.32,2.58,0.278,3,4],[-157.6,-9.23,3.38,2.66,0.278,4,3],[-155.91,-18.69,2.74,2.22,0.088,6,4],[-155.41,-12.98,2.99,2.44,0.088,5,2],[-153.28,-19.58,3.04,2.57,0.28,6,1],[-150.09,-20.52,3.27,2.35,0.387,6,4],[-147.93,-15.23,2.76,2.28,0.387,3,0],[-147.11,-22.05,2.99,2.93,0.387,3,0],[-144.84,-16.46,3.14,2.32,0.387,3,1],[-143.54,-13.27,2.72,2.42,0.387,4,0],[-144.16,-23.13,2.35,2.72,0.495,3,1],[-141.29,-17.82,2.48,2.54,0.495,4,1],[-139.57,-14.64,2.72,2.97,0.495,3,4],[-141.2,-24.53,3.08,2.39,0.495,5,0],[-138.43,-19.41,3.3,2.45,0.495,5,1],[-136.79,-16.37,2.79,2.57,0.495,6,3],[-135.08,-20.96,2.41,2.92,0.495,3,0],[-133.56,-18.16,2.89,2.48,0.495,3,2],[-131.82,-23.08,2.78,2.44,0.606,3,4],[-129.9,-20.31,2.39,2.38,0.606,5,5],[-128.99,-24.86,3.24,2.73,0.606,4,4],[-127.15,-22.21,2.62,2.39,0.606,4,1],[-125.72,-27.21,2.28,2.93,0.715,4,2],[-123.53,-24.69,2.22,2.81,0.715,6,5],[-123.32,-29.34,2.76,2.86,0.715,3,5],[-121.1,-26.77,2.5,2.86,0.715,4,5],[-120.67,-31.94,2.48,2.41,0.715,6,0],[-118.51,-29.44,2.75,2.22,0.715,4,1],[-117.89,-35.13,3.37,2.24,0.868,4,5],[-115.05,-32.72,3.27,2.89,0.868,4,4],[-115.63,-37.63,3.1,2.44,0.868,4,2],[-113.02,-35.42,2.39,2.48,0.868,4,4],[-113.82,-39.91,3.12,2.26,0.757,3,5],[-111.28,-42.07,2.36,2.61,0.757,4,0],[-109.01,-39.66,2.27,2.44,0.757,4,2],[-108.66,-44.46,2.51,2.74,0.757,4,3],[-106.38,-42.05,2.77,2.57,0.757,5,2],[-106.07,-46.88,3.25,2.78,0.757,5,2],[-103.74,-44.42,3.04,2.76,0.757,5,3],[-98.78,-49.95,2.3,2.22,0.83,3,5],[-102.68,-41.34,2.53,2.71,-0.521,4,2],[-97.92,-42.78,2.46,2.27,-0.521,3,1],[-99.7,-39.69,2.28,2.6,-0.521,4,1],[-91.95,-45.9,2.87,2.29,-0.521,4,1],[-94.79,-40.94,3.28,2.36,-0.521,4,5],[-96.5,-37.96,2.6,2.43,-0.521,4,2],[-88.69,-44.08,3.25,2.38,-0.521,3,3],[-91.61,-39.01,2.87,2.53,-0.521,4,3],[-93.26,-36.12,2.92,2.38,-0.521,4,1],[-85.45,-41.69,2.99,2.2,-0.721,4,5],[-89.3,-37.31,2.28,2.67,-0.721,4,2],[-82.46,-38.35,2.94,2.92,-1.133,4,2],[-79.68,-39.65,3.36,2.26,-1.133,4,1],[-90.97,-34.36,2.37,2.26,-1.133,4,2],[-81.34,-34.49,3.16,2.54,-1.38,4,5],[-87.02,-33.4,2.87,2.23,-1.38,3,2],[-81.1,-30.15,2.44,2.41,-1.662,6,3],[-86.89,-30.69,3.09,2.4,-1.662,3,3],[-90.34,-31.0,3.19,2.54,-1.662,6,5],[-82.08,-25.47,3.05,2.75,-2.114,4,5],[-88.68,-26.48,2.61,2.81,-2.344,5,0],[-90.13,-16.97,3.37,2.9,-2.491,4,5],[-93.74,-21.71,3.31,2.21,-2.491,4,5],[-93.14,-14.81,3.0,2.64,-2.48,6,2],[-91.08,-12.16,2.58,2.56,-2.48,3,4],[-96.79,-19.49,2.25,2.43,-2.48,3,1],[-98.81,-22.09,2.79,2.2,-2.48,4,1],[-95.76,-12.66,2.2,2.95,-2.532,4,4],[-99.23,-17.64,3.02,2.39,-2.532,3,1],[-101.19,-20.45,2.8,2.44,-2.532,3,5],[-98.76,-10.9,3.2,2.41,-2.532,5,3],[-102.14,-15.74,2.41,2.6,-2.532,4,3],[-104.07,-18.51,2.75,2.56,-2.532,3,5],[-101.66,-8.97,2.24,2.33,-2.612,4,5],[-104.63,-14.04,3.31,2.61,-2.612,3,2],[-106.33,-16.96,2.55,2.56,-2.612,5,0],[-104.63,-7.28,2.63,2.25,-2.612,6,3],[-107.58,-12.32,2.96,2.63,-2.612,4,4],[-109.38,-15.41,2.37,2.97,-2.612,4,1],[-107.63,-5.36,2.49,2.69,-2.666,4,1],[-110.49,-10.9,2.88,3.0,-2.666,5,1],[-111.93,-13.7,2.37,2.49,-2.666,4,5],[-110.74,-3.79,2.89,2.62,-2.666,5,3],[-113.42,-9.01,2.75,2.31,-2.666,3,3],[-115.13,-12.33,2.43,2.99,-2.666,4,3],[-114.1,-1.97,2.44,3.0,-2.727,3,1],[-116.54,-7.51,2.38,2.31,-2.727,5,0],[-117.91,-10.64,3.37,2.33,-2.727,6,5],[-117.05,-0.71,2.96,2.94,-2.726,4,2],[-119.82,0.59,2.75,2.84,-2.542,6,5],[-123.22,-4.4,3.09,2.43,-2.542,4,2],[-125.08,-7.11,3.01,2.2,-2.542,4,1],[-122.75,2.55,2.26,2.77,-2.542,5,0],[-126.1,-2.36,3.0,2.32,-2.542,4,0],[-128.09,-5.27,2.58,2.57,-2.542,3,1],[-130.88,-3.26,2.83,2.39,-2.542,5,2],[-132.05,2.85,3.39,2.83,2.564,4,0],[-133.85,5.61,2.88,2.61,2.564,6,4],[-135.06,0.97,2.54,2.96,2.564,4,5],[-136.71,3.51,2.72,2.21,2.564,4,3],[-138.12,-1.24,2.77,2.6,2.564,5,5],[-139.89,1.48,2.31,2.29,2.564,4,0],[-134.82,-6.29,2.92,2.66,2.564,4,2],[-133.01,-9.07,2.5,2.5,2.564,4,1],[-140.98,-2.92,3.26,2.91,2.564,4,1],[-142.73,-0.23,2.41,2.53,2.564,4,5],[-137.71,-7.95,2.54,2.29,2.564,3,4],[-135.84,-10.81,2.85,2.32,2.564,5,1],[-143.54,-4.98,2.97,2.24,2.564,5,5],[-145.59,-1.83,2.39,2.96,2.564,6,1],[-140.3,-9.96,2.62,2.84,2.564,4,2],[-146.29,-6.69,2.68,2.39,2.564,3,2],[-148.11,-3.88,3.2,2.28,2.564,3,4],[-149.24,-8.31,2.27,2.89,2.564,4,2],[-151.05,-5.54,2.68,2.72,2.564,4,0],[-152.39,-10.33,3.3,2.95,2.564,3,4],[-154.18,-7.59,2.48,2.69,2.564,4,0],[-96.92,-24.91,3.08,2.2,2.296,3,4],[-92.64,-28.71,2.79,2.44,2.296,4,4],[-99.58,-27.41,2.78,2.86,2.296,4,5],[-102.08,-25.19,2.73,2.75,2.296,4,1],[-94.99,-31.48,2.3,2.59,2.296,4,0],[-101.84,-30.04,3.39,2.75,2.296,3,5],[-104.3,-27.86,3.07,2.54,2.296,4,5],[-97.4,-33.98,2.58,2.33,2.296,4,3],[-103.59,-36.4,3.1,2.32,-2.422,4,5],[-105.91,-39.04,2.97,2.56,-2.422,5,2],[-106.49,-34.04,3.29,2.59,-2.422,3,5],[-108.8,-36.67,2.72,2.8,-2.422,5,1],[-109.22,-31.9,2.59,2.97,-2.422,4,3],[-107.93,-24.7,2.55,2.75,-2.422,4,5],[-105.71,-22.17,3.04,2.68,-2.422,4,4],[-111.81,-29.13,2.88,2.23,-2.422,4,0],[-110.43,-22.52,2.5,2.73,-2.422,3,5],[-108.12,-19.89,2.85,2.92,-2.422,6,0],[-114.43,-27.09,2.79,2.62,-2.422,5,5],[-113.1,-20.29,2.41,2.57,-2.422,3,1],[-110.92,-17.8,3.09,2.38,-2.422,6,3],[-117.16,-24.91,3.1,2.94,-2.422,4,5],[-115.74,-18.04,2.28,2.45,-2.422,4,5],[-119.66,-22.51,3.14,2.63,-2.422,4,0],[-118.35,-15.71,2.88,2.52,-2.422,3,1],[-122.19,-20.08,2.39,2.31,-2.422,4,0],[-120.72,-13.38,2.89,2.9,-2.422,3,1],[-124.76,-17.99,2.87,2.55,-2.422,3,0],[-127.53,-15.71,3.12,2.78,-2.422,3,5],[-141.67,44.32,3.11,2.89,2.566,3,0],[-143.44,47.06,3.23,2.61,2.566,6,2],[-144.62,42.29,3.28,2.7,2.566,4,5],[-146.39,45.03,2.51,2.41,2.566,3,1],[-139.58,34.53,3.32,2.22,2.566,4,2],[-147.39,40.25,2.94,2.42,2.544,4,5],[-149.37,43.16,2.24,2.66,2.544,5,5],[-150.11,38.4,3.13,2.41,2.544,5,2],[-152.03,41.22,2.41,2.43,2.544,4,1],[-146.75,33.47,2.77,2.71,2.544,3,2],[-144.84,30.66,2.4,2.7,2.544,3,4],[-153.27,36.43,2.21,2.71,2.544,3,4],[-155.2,39.27,2.98,2.78,2.544,4,2],[-149.78,31.31,2.27,2.88,2.544,3,3],[-148.04,28.74,2.69,2.29,2.544,4,3],[-156.04,34.66,3.05,2.91,2.544,4,5],[-157.89,37.37,2.65,2.67,2.544,6,3],[-152.6,29.61,2.46,2.52,2.544,3,0],[-150.59,26.66,2.89,2.85,2.544,3,0],[-158.76,32.47,3.08,2.36,2.544,4,5],[-160.66,35.26,2.99,2.29,2.544,4,4],[-155.41,27.55,2.91,2.77,2.544,4,5],[-153.53,24.78,2.7,2.65,2.544,5,5],[-161.8,30.71,2.82,2.86,2.544,3,5],[-163.59,33.34,2.26,2.42,2.544,4,4],[-158.42,25.74,3.21,2.35,2.544,4,4],[-156.45,22.85,3.01,2.56,2.544,4,0],[-164.45,28.76,2.6,2.62,2.544,4,0],[-166.36,31.56,2.75,2.61,2.544,3,5],[-161.06,23.77,2.81,2.64,2.544,3,4],[-159.08,20.87,2.63,2.87,2.544,4,5],[-167.61,26.72,2.26,2.8,2.544,4,3],[-164.22,21.75,2.78,2.43,2.544,4,5],[-162.24,18.84,2.77,2.66,2.544,3,1],[-170.54,16.73,2.69,2.39,1.209,4,2],[-169.43,13.33,3.2,2.71,1.209,3,5],[-163.61,15.53,2.49,2.92,1.209,3,2],[-160.74,16.62,2.93,2.26,1.209,4,3],[-168.36,10.14,3.11,2.97,1.209,5,0],[-171.4,8.99,2.27,2.67,1.209,4,3],[-167.11,6.84,2.2,2.97,1.209,4,5],[-170.3,5.64,2.43,2.98,1.209,3,3],[-158.22,10.21,2.32,2.45,1.209,6,4],[-165.78,3.92,2.54,2.56,1.209,6,2],[-160.02,6.1,2.36,2.96,1.209,3,1],[-157.0,7.24,2.63,2.62,1.209,6,5],[-164.59,0.47,3.18,2.76,1.209,3,0],[-158.77,2.67,3.28,2.89,1.209,4,0],[-155.54,3.89,2.6,2.99,1.209,4,4],[-163.24,-2.88,2.6,2.61,1.209,4,2],[-156.58,-4.91,2.85,2.78,-0.572,3,3],[-153.88,-3.05,2.61,2.58,-0.572,4,2],[-150.85,-1.15,2.35,2.66,-0.572,6,5],[-147.88,0.84,3.0,2.54,-0.572,4,0],[-151.16,5.93,2.87,2.77,-0.572,3,2],[-152.85,8.56,2.38,2.23,-0.572,4,2],[-145.04,2.69,2.2,2.5,-0.572,3,0],[-148.24,7.65,3.26,2.51,-0.572,6,5],[-150.13,10.59,2.76,2.7,-0.572,4,0],[-142.32,4.5,2.81,2.41,-0.572,4,5],[-145.48,9.41,2.92,2.48,-0.572,4,5],[-147.42,12.41,2.28,2.82,-0.572,3,0],[-139.58,6.25,2.67,2.43,-0.572,4,5],[-142.79,11.22,3.11,2.59,-0.572,4,4],[-144.53,13.92,2.82,2.22,-0.572,5,5],[-136.63,7.82,3.06,2.98,-0.572,3,5],[-140.05,13.12,2.89,2.83,-0.572,3,0],[-141.77,15.79,2.84,2.38,-0.572,6,4],[-134.76,17.44,2.59,2.97,-1.812,6,0],[-135.78,21.01,2.22,2.7,-1.812,3,1],[-141.69,19.55,2.64,2.68,-1.812,3,5],[-144.77,18.8,2.57,2.22,-1.812,4,0],[-137.23,24.69,2.2,2.23,-1.9,4,3],[-137.81,27.59,3.33,2.77,-1.731,6,4],[-143.9,26.61,2.48,2.78,-1.731,3,3],[-147.26,26.07,3.34,2.77,-1.731,6,4],[-138.61,31.15,2.35,2.32,-1.731,3,0],[-140.28,38.23,3.36,2.24,-1.801,4,0],[-153.21,12.83,3.24,2.46,-0.561,4,0],[-156.3,17.76,2.69,2.36,-0.561,5,4],[-150.4,14.53,2.53,2.58,-0.561,4,5],[-153.57,19.56,2.22,2.52,-0.561,5,3],[-147.5,16.23,2.21,2.79,-0.561,6,5],[-150.84,21.54,2.91,2.95,-0.561,3,3],[-147.86,23.16,2.7,2.53,-0.561,5,0],[-167.16,35.59,2.71,2.8,-0.572,3,2],[-164.13,37.6,3.04,2.68,-0.572,4,0],[-161.31,39.57,2.79,2.43,-0.572,5,0],[-164.43,44.42,3.09,2.3,-0.572,3,3],[-158.02,41.35,3.27,2.98,-0.572,3,2],[-161.43,46.64,3.32,2.8,-0.572,4,5],[-163.23,49.44,2.5,2.65,-0.572,3,0],[-155.13,43.34,2.57,2.77,-0.572,3,4],[-158.41,48.43,3.29,2.54,-0.572,5,5],[-160.33,51.42,2.43,2.83,-0.572,4,2],[-152.14,45.47,2.31,2.44,-0.572,4,5],[-155.45,50.61,2.43,2.99,-0.572,5,5],[-157.17,53.29,2.36,2.57,-0.572,3,4],[-149.33,47.36,3.18,2.31,-0.572,5,4],[-152.5,52.29,2.89,2.63,-0.572,3,2],[-154.4,55.24,2.22,2.86,-0.572,3,0],[-147.05,56.26,2.49,2.52,-1.981,4,4],[-148.44,59.55,2.53,2.6,-1.981,4,1],[-150.27,62.93,2.76,2.39,-2.056,5,5],[-151.81,66.08,3.06,2.61,-2.056,3,3],[-153.5,68.96,2.5,2.32,-2.063,6,0],[-158.67,66.19,2.26,2.62,-2.063,4,0],[-154.81,71.96,2.33,2.85,-2.063,5,5],[-158.87,63.41,2.83,2.99,2.596,4,1],[-155.72,58.22,2.58,2.36,2.596,3,2],[-158.82,56.18,3.27,2.63,2.596,4,5],[-161.84,54.46,2.98,2.42,2.596,4,3],[-12.47,-58.95,3.18,2.41,-2.524,4,5],[-10.49,-56.17,2.54,2.43,-2.524,6,4],[-15.23,-56.72,3.25,2.86,-2.524,4,1],[-13.43,-54.18,3.04,2.27,-2.524,3,2],[-18.56,-54.74,2.58,2.38,-2.557,5,0],[-16.63,-51.82,2.73,2.59,-2.557,4,4],[-21.61,-52.52,2.84,2.71,-2.557,5,3],[-19.78,-49.75,2.76,2.55,-2.557,6,4],[-24.42,-50.53,3.01,2.93,-2.557,5,3],[-22.73,-47.98,3.34,2.25,-2.557,4,5],[-27.4,-48.73,2.79,2.63,-2.557,3,4],[-25.56,-45.95,2.55,2.5,-2.557,4,2],[-30.39,-46.98,2.25,2.25,-2.557,3,1],[-28.52,-44.17,3.37,2.21,-2.557,3,2],[-33.52,-51.72,3.21,2.31,-2.557,3,4],[-33.69,-45.17,2.79,2.23,-2.644,4,2],[-32.0,-42.05,3.16,2.54,-2.644,5,2],[-36.39,-50.13,3.0,2.26,-2.644,4,3],[-36.74,-43.12,2.22,2.92,-2.644,5,5],[-35.26,-40.39,2.34,2.34,-2.644,6,3],[-39.67,-48.5,3.25,2.53,-2.644,3,3],[-39.87,-41.63,2.59,2.56,-2.644,6,4],[-38.2,-38.56,3.1,2.75,-2.644,4,4],[-42.76,-46.95,2.73,2.76,-2.644,4,5],[-45.8,-45.29,2.46,2.74,-2.644,6,5],[-46.58,-38.4,3.28,2.22,-2.785,3,4],[-45.33,-35.04,2.4,2.6,-2.785,3,5],[-49.62,-37.01,2.62,2.71,-2.785,5,4],[-48.49,-33.95,3.09,2.44,-2.785,5,2],[-51.69,-42.55,2.96,2.33,-2.785,4,1],[-52.62,-35.86,3.21,2.77,-2.785,6,2],[-51.42,-32.62,2.22,2.88,-2.785,4,1],[-6.79,-53.46,2.87,2.78,-2.477,3,2],[-9.65,-50.95,2.38,2.35,-2.473,4,5],[-8.58,-44.16,2.38,2.82,-2.473,5,3],[-6.54,-41.57,2.91,2.61,-2.473,5,4],[-12.32,-48.89,2.49,2.43,-2.473,5,2],[-11.15,-42.02,2.91,3.0,-2.473,6,3],[-9.15,-39.48,2.46,2.66,-2.473,4,5],[-14.88,-46.73,2.74,2.22,-2.473,5,0],[-14.69,-40.09,2.76,2.5,-2.591,4,5],[-12.99,-37.32,2.58,2.21,-2.591,5,1],[-17.83,-45.2,2.51,2.71,-2.591,4,5],[-17.47,-38.46,2.45,2.36,-2.591,6,5],[-15.62,-35.44,2.39,2.65,-2.591,6,2],[-20.45,-43.3,3.07,2.2,-2.591,4,2],[-20.56,-36.54,2.83,2.38,-2.588,4,0],[-18.75,-33.6,2.87,2.49,-2.588,3,0],[-23.6,-41.46,3.25,2.36,-2.588,4,4],[-23.41,-34.5,3.15,2.86,-2.588,5,0],[-21.66,-31.66,2.79,2.74,-2.588,4,5],[-26.67,-39.76,2.38,2.71,-2.588,3,0],[-26.56,-32.93,2.86,2.22,-2.588,3,5],[-24.6,-29.76,3.33,2.88,-2.588,3,4],[-29.56,-37.79,2.22,2.4,-2.588,4,3],[-29.73,-31.05,2.78,2.58,-2.691,4,2],[-28.22,-27.93,3.15,2.71,-2.691,4,5],[-32.37,-36.5,2.43,2.73,-2.691,3,3],[-32.97,-29.47,3.13,2.61,-2.691,5,1],[-31.46,-26.34,3.16,2.76,-2.691,4,3],[-35.5,-34.7,2.88,2.22,-2.691,5,5],[-36.09,-28.14,2.84,2.26,-2.649,3,1],[-34.49,-25.16,3.37,2.22,-2.649,5,0],[-39.14,-26.44,2.45,2.37,-2.65,4,4],[-37.42,-23.24,2.98,2.84,-2.65,4,0],[-42.57,-24.53,2.55,2.55,-2.73,3,4],[-41.22,-21.44,2.88,2.5,-2.73,3,2],[-44.97,-30.02,2.7,2.65,-2.73,3,2],[-48.1,-28.78,2.92,2.87,-2.73,6,1],[-50.97,-27.21,2.32,2.28,-2.73,4,5],[-50.16,-19.98,2.3,2.81,-2.32,4,1],[-47.62,-17.62,3.4,2.95,-2.32,4,0],[-54.69,-24.19,2.31,2.75,-2.32,4,5],[-56.75,-20.72,2.43,2.7,-2.059,4,5],[-53.32,-14.69,2.62,2.22,-2.059,4,0],[-49.98,-12.92,3.08,2.98,-2.059,4,5],[-58.5,-17.44,3.19,2.71,-2.059,3,5],[-60.06,-14.34,3.23,2.56,-2.059,6,0],[-56.42,-8.5,3.02,2.54,-2.059,4,0],[-53.5,-6.95,3.02,2.37,-2.059,5,4],[-61.78,-11.35,3.39,2.79,-2.059,5,4],[-58.08,-5.3,2.89,2.62,-2.059,3,4],[-55.03,-3.68,3.27,2.74,-2.059,3,0],[-63.37,-8.11,3.38,2.57,-2.059,4,5],[-59.61,-2.36,2.82,2.67,-2.059,3,2],[-56.81,-0.87,2.68,2.21,-2.059,4,0],[-61.14,0.65,2.24,2.79,-2.059,4,2],[-58.06,2.28,2.24,2.97,-2.059,3,5],[-62.62,3.62,3.38,2.98,-2.059,4,0],[-59.71,5.17,3.24,2.77,-2.059,5,2],[-68.14,0.69,2.26,2.74,-2.059,3,0],[-64.52,6.74,2.83,2.55,-2.059,4,4],[-61.42,8.39,2.83,2.77,-2.059,6,3],[-69.62,4.03,3.31,2.21,-2.059,5,2],[-66.14,10.11,3.08,2.86,-2.059,5,5],[-63.23,11.66,3.22,2.65,-2.059,4,4],[-71.68,7.17,2.86,2.9,-2.059,3,0],[-67.76,13.15,3.02,2.35,-1.98,3,3],[-64.54,14.55,2.26,2.56,-1.98,4,4],[-73.09,10.84,3.14,2.48,-1.98,5,0],[-68.84,16.13,3.26,2.36,-1.799,4,1],[-65.34,16.94,2.35,2.73,-1.799,6,4],[-74.5,14.81,3.24,2.46,-1.799,3,3],[-75.34,18.96,2.2,2.84,-1.523,4,5],[-69.25,22.15,2.58,2.22,-1.523,4,1],[-65.54,21.97,2.42,2.85,-1.523,3,4],[-75.0,22.42,2.95,2.49,-1.523,3,3],[-67.86,24.62,2.71,2.63,-1.179,3,5],[-73.59,26.98,2.24,2.97,-1.179,4,0],[-71.17,30.55,3.23,2.88,-0.929,6,0],[-64.17,29.33,2.29,2.36,-0.798,4,3],[-61.61,26.83,3.06,2.72,-0.798,4,5],[-68.27,33.33,2.27,2.31,-0.798,4,4],[-61.82,30.86,2.85,2.72,-0.491,6,5],[-64.7,36.24,3.18,2.68,-0.491,3,5],[-59.37,28.54,2.88,2.52,-0.086,3,2],[-56.07,32.28,2.21,2.44,-0.086,3,0],[-55.76,28.72,2.41,2.79,-0.086,3,3],[-56.58,38.25,3.23,2.75,-0.086,4,0],[-52.99,31.8,2.54,2.49,0.126,4,4],[-52.21,37.89,2.48,2.98,0.126,4,3],[-48.34,36.84,2.65,2.56,0.256,4,5],[-46.83,30.06,2.22,2.85,0.422,4,5],[-44.37,35.53,2.97,2.33,0.422,6,0],[-43.84,28.69,2.87,2.92,0.422,3,5],[-45.23,25.6,2.5,2.89,0.422,3,5],[-41.35,34.25,3.3,2.47,0.422,6,4],[-40.96,27.51,2.42,2.47,0.47,3,0],[-42.46,24.56,2.38,2.29,0.47,4,4],[-38.33,32.69,2.54,2.36,0.47,3,2],[-38.2,25.67,3.22,2.98,0.592,4,2],[-40.03,22.95,3.39,2.75,0.592,4,4],[-34.77,30.77,3.16,2.51,0.592,4,1],[-35.61,23.94,3.01,2.69,0.751,3,4],[-31.61,28.23,3.35,2.24,0.751,6,0],[-33.51,22.08,2.5,2.7,0.991,4,2],[-36.21,20.31,2.63,2.36,0.991,4,2],[-28.31,25.48,2.49,2.92,0.991,3,0],[-31.61,19.07,2.7,2.82,0.991,3,0],[-34.36,17.27,2.48,2.6,0.991,4,4],[-26.66,22.31,2.83,2.21,0.991,4,3],[-29.68,16.43,3.12,2.24,1.048,3,2],[-32.69,14.69,3.06,2.4,1.048,5,1],[-24.49,19.41,2.53,2.93,1.048,6,5],[-28.29,13.51,2.23,2.76,1.048,3,2],[-31.13,11.88,2.64,2.5,1.048,4,1],[-26.81,10.51,2.49,2.33,1.174,4,4],[-30.15,9.11,2.83,2.76,1.174,6,3],[-21.34,12.8,2.23,2.73,1.174,3,1],[-28.63,5.9,2.93,2.43,1.174,4,1],[-19.89,9.56,3.21,2.92,1.174,4,0],[-18.6,6.81,2.88,2.62,1.04,4,0],[-21.93,0.58,2.82,2.64,1.04,5,3],[-24.78,-1.09,3.04,2.43,1.04,4,5],[-16.78,3.6,3.37,2.5,1.04,4,1],[-19.99,-2.58,2.58,2.61,0.989,4,1],[-22.87,-4.47,3.13,2.69,0.989,4,0],[-15.07,0.66,2.59,2.39,0.989,4,5],[-13.16,-2.39,3.02,2.22,0.989,4,5],[-15.41,-8.63,2.73,2.67,0.713,5,3],[-17.68,-11.25,3.22,2.81,0.713,4,0],[-11.56,-4.18,2.27,2.3,0.713,4,2],[-12.05,-11.25,2.54,2.79,0.508,5,0],[-13.65,-14.13,2.9,2.58,0.508,3,3],[-9.01,-5.79,3.1,2.89,0.508,3,2],[-7.49,-3.05,2.44,2.37,0.508,3,2],[-8.73,-12.96,2.24,2.55,0.508,3,1],[-10.47,-16.09,3.39,2.92,0.508,6,4],[-5.9,-7.88,2.26,2.27,0.508,4,2],[-5.36,-14.58,2.61,2.87,0.357,3,3],[-6.55,-17.77,2.73,2.87,0.357,3,1],[-3.18,-8.72,2.32,2.84,0.357,5,3],[-2.01,-5.57,2.95,2.78,0.357,6,0],[-0.21,-9.96,2.74,2.59,0.357,3,1],[0.92,-6.92,2.57,2.29,0.357,4,0],[2.59,-10.57,2.26,2.89,0.245,6,0],[3.35,-7.54,2.28,2.33,0.245,4,4],[5.72,-11.54,3.16,2.52,0.245,4,4],[-47.14,-14.19,2.53,2.6,-0.482,4,4],[-42.3,-15.53,3.02,2.54,-0.482,4,5],[-43.87,-12.54,2.78,2.5,-0.482,3,3],[-36.37,-18.98,2.64,2.27,-0.482,4,3],[-34.65,-22.26,2.23,2.88,-0.482,6,4],[-39.02,-13.91,3.15,2.38,-0.482,3,5],[-40.63,-10.83,2.91,2.54,-0.482,5,1],[-31.5,-20.54,2.46,2.74,-0.482,6,3],[-35.98,-11.98,3.0,2.99,-0.482,3,1],[-37.46,-9.14,3.12,2.58,-0.482,6,5],[-29.75,-15.77,2.44,2.7,-0.482,4,5],[-32.62,-10.29,2.7,2.87,-0.482,6,0],[-34.13,-7.4,2.42,2.58,-0.482,6,2],[-26.94,-14.17,2.77,2.48,-0.482,6,1],[-25.39,-17.13,3.08,2.35,-0.482,6,1],[-29.65,-8.99,2.21,2.41,-0.482,3,4],[-31.28,-5.87,2.2,2.67,-0.482,4,2],[-23.98,-12.59,3.31,2.42,-0.482,4,2],[-22.34,-15.73,2.63,2.69,-0.482,4,5],[-26.74,-7.32,2.29,2.69,-0.482,4,2],[-28.31,-4.3,2.6,2.69,-0.482,6,3],[-20.88,-11.22,3.29,2.86,-0.482,3,0],[-19.41,-14.04,3.08,2.42,-0.482,4,1],[-27.48,-23.66,2.64,2.68,0.55,4,4],[-24.59,-25.41,3.18,2.63,0.55,4,0],[-21.37,-20.16,3.1,2.89,0.55,3,0],[-19.66,-17.37,2.95,2.64,0.55,4,0],[-21.35,-27.32,2.43,2.51,0.55,4,1],[-18.17,-22.13,3.26,2.86,0.55,3,3],[-16.39,-19.22,2.58,2.89,0.55,4,2],[-18.4,-29.01,3.3,2.3,0.55,5,1],[-15.32,-23.99,2.66,2.67,0.55,6,5],[-13.55,-21.11,2.65,2.64,0.55,4,5],[-15.39,-30.83,3.11,2.26,0.55,4,3],[-12.4,-25.96,2.81,2.38,0.55,4,0],[-10.5,-22.86,2.56,2.84,0.55,3,3],[-12.56,-32.7,2.25,2.49,0.55,3,0],[-9.51,-27.73,2.31,2.37,0.55,3,2],[-7.72,-24.81,3.07,2.42,0.55,5,0],[-9.61,-34.47,2.83,2.42,0.55,6,2],[-4.64,-20.23,3.17,2.57,1.858,5,0],[1.04,-21.91,3.14,2.47,1.858,4,2],[-6.69,-27.25,3.16,2.54,1.858,3,3],[-2.03,-32.09,2.9,2.36,1.858,4,4],[-2.96,-35.53,2.33,2.51,1.858,3,2],[-27.4,0.15,2.61,2.58,2.643,4,1],[-33.38,3.75,2.37,2.66,2.643,4,2],[-35.03,6.79,2.91,2.78,2.643,4,2],[-30.55,-1.44,3.4,2.35,2.643,4,0],[-33.66,-3.2,3.13,2.48,2.644,3,1],[-39.36,0.26,2.45,2.25,2.644,3,0],[-40.99,3.26,2.86,2.28,2.644,3,5],[-36.61,-4.79,2.69,2.46,2.644,3,4],[-42.73,-1.22,2.51,2.87,2.644,5,0],[-44.26,1.58,3.19,2.45,2.644,3,0],[-39.8,-6.62,2.67,2.63,2.644,3,2],[-45.68,-2.88,3.29,2.76,2.644,3,2],[-47.21,-0.06,2.68,2.38,2.644,5,3],[-42.79,-8.18,2.71,2.5,2.644,3,3],[-45.97,-9.98,3.26,2.64,2.643,3,0],[-51.27,-4.67,3.05,2.85,-2.062,6,3],[-52.51,-1.69,2.67,2.23,-2.062,3,5],[-48.96,4.41,2.98,2.99,-2.062,3,5],[-46.3,5.83,3.32,2.22,-2.062,3,0],[-54.33,1.54,3.23,2.38,-2.062,6,0],[-50.74,7.61,2.38,2.88,-2.062,5,0],[-48.02,9.07,2.79,2.25,-2.062,4,3],[-56.02,4.79,2.28,2.29,-2.062,3,3],[-52.74,10.63,3.19,2.2,-2.062,3,4],[-49.73,12.24,2.56,2.23,-2.062,3,1],[-58.0,7.81,3.11,2.94,-2.062,6,4],[-54.22,13.73,3.37,2.51,-2.062,4,1],[-51.1,15.4,2.83,2.8,-2.062,3,0],[-59.57,10.87,2.5,2.83,-2.062,5,3],[-55.94,17.08,2.75,2.64,-2.062,3,5],[-53.08,18.61,3.1,2.33,-2.062,4,5],[-61.1,14.32,3.33,2.27,-2.062,5,2],[-57.67,20.29,2.3,2.61,-2.062,3,3],[-54.61,21.93,2.21,2.75,-2.062,6,4],[-62.9,17.49,2.23,2.46,-2.062,3,0],[-59.33,23.44,3.1,2.65,-2.062,6,1],[-56.3,25.06,2.91,2.73,-2.062,5,4],[-67.71,18.96,2.69,2.75,-2.062,4,4],[-37.3,10.84,3.09,2.6,-2.045,4,0],[-34.24,12.41,2.91,2.67,-2.045,3,2],[-42.55,8.15,3.09,2.39,-2.045,4,2],[-38.72,13.74,2.81,2.73,-2.045,6,5],[-35.89,15.19,2.99,2.29,-2.045,4,3],[-44.28,10.88,2.86,2.97,-2.045,4,4],[-40.41,16.85,2.47,2.56,-2.045,6,2],[-45.58,14.2,2.51,2.27,-2.045,4,5],[-42.1,20.12,2.56,2.53,-2.045,3,2],[-47.36,17.42,2.5,2.48,-2.045,3,3],[-48.82,20.39,2.74,2.37,-2.045,4,2],[-50.52,23.18,3.26,2.85,-2.045,3,1],[-51.98,26.17,3.3,2.71,-2.045,3,1],[-137.42,-49.23,2.81,2.23,1.891,4,5],[-138.74,-52.2,3.11,2.87,1.891,4,4],[-141.75,-51.21,3.32,2.41,1.891,4,5],[-141.64,-62.36,2.37,2.53,1.845,4,4],[-144.99,-61.42,2.45,2.7,1.845,4,1],[-135.91,-63.97,2.3,2.57,1.845,4,1],[-132.73,-64.87,2.79,2.38,1.845,4,1],[-142.58,-65.62,2.92,2.57,1.845,4,4],[-145.85,-64.7,3.0,2.57,1.845,4,0],[-143.64,-68.77,2.29,2.93,1.843,6,4],[-146.63,-67.94,3.03,2.32,1.843,6,4],[-144.3,-72.23,2.36,2.34,1.843,4,3],[-147.7,-71.28,3.08,2.6,1.843,4,1],[-138.79,-73.76,2.37,2.29,1.843,3,4],[-135.18,-74.77,2.75,2.99,1.843,3,5],[-145.52,-75.52,3.18,2.93,1.843,5,3],[-148.75,-74.62,2.69,2.83,1.843,3,5],[-139.53,-77.19,2.32,2.72,1.843,4,5],[-136.39,-78.07,2.99,2.45,1.843,4,1],[-146.22,-78.72,3.03,2.51,1.859,3,1],[-149.41,-77.77,3.07,2.35,1.859,3,0],[-147.43,-81.97,3.15,2.97,1.859,5,4],[-150.46,-81.07,3.21,2.48,1.859,4,0],[-141.31,-83.78,3.11,2.99,1.859,6,5],[-138.26,-84.69,3.39,2.55,1.859,3,5],[-148.13,-85.32,2.68,2.41,1.859,3,4],[-142.46,-87.01,2.85,2.62,1.859,3,2],[-139.05,-88.02,3.32,2.93,1.859,3,4],[-142.97,-94.91,2.52,2.28,1.039,5,3],[-138.65,-98.34,3.02,2.41,0.632,3,3],[-135.87,-100.01,3.12,2.32,0.494,3,3],[-132.55,-101.53,3.05,2.79,0.494,5,3],[-132.12,-108.56,2.29,2.62,0.458,4,2],[-129.4,-103.03,2.29,2.91,0.458,4,4],[-129.0,-110.08,2.24,2.58,0.458,4,2],[-126.37,-104.74,2.98,2.51,0.458,4,1],[-126.0,-111.64,3.27,2.74,0.458,4,4],[-127.43,-114.55,2.58,2.41,0.458,3,2],[-123.35,-106.26,3.32,2.46,0.458,4,3],[-122.88,-113.08,3.02,2.57,0.458,6,5],[-124.34,-116.03,2.31,2.34,0.458,3,0],[-120.21,-107.65,2.52,2.74,0.458,4,0],[-119.73,-114.46,2.99,2.65,0.398,3,5],[-121.01,-117.5,3.1,2.44,0.398,4,0],[-117.44,-109.02,2.53,2.37,0.398,3,0],[-116.54,-115.94,3.08,2.91,0.398,3,1],[-117.86,-119.07,2.29,2.89,0.398,5,3],[-114.11,-110.15,3.37,2.86,0.398,4,4],[-112.86,-107.19,3.39,2.5,0.398,3,4],[-113.04,-117.39,2.75,2.85,0.398,4,1],[-114.37,-120.54,3.38,2.89,0.398,4,3],[-110.66,-111.71,2.91,2.67,0.398,6,1],[-109.28,-108.43,3.01,2.99,0.398,3,0],[-40.9,-130.45,2.49,2.96,-1.306,3,2],[-37.68,-131.32,3.39,2.84,-1.306,3,3],[-46.86,-128.84,2.94,2.58,-1.306,3,2],[-50.12,-127.96,3.07,2.53,-1.306,6,2],[-39.92,-126.79,2.3,2.95,-1.306,3,0],[-36.68,-127.66,2.9,2.87,-1.306,5,0],[-39.05,-123.68,2.5,2.99,-1.306,5,1],[-36.08,-124.48,2.93,2.35,-1.306,3,5],[-38.4,-120.47,2.57,2.57,-1.306,5,4],[-34.97,-121.4,3.15,2.89,-1.306,5,2],[-44.36,-118.86,2.73,2.98,-1.306,4,1],[-47.62,-117.98,2.65,2.93,-1.306,5,1],[-37.71,-117.32,3.24,2.26,-1.306,5,0],[-34.11,-118.3,3.21,2.92,-1.306,4,1],[-43.32,-115.8,3.07,2.57,-1.306,4,5],[-46.59,-114.92,3.38,2.53,-1.306,4,0],[-36.55,-114.25,2.61,2.9,-1.306,6,0],[-33.31,-115.12,2.92,2.8,-1.306,6,1],[-42.47,-112.64,3.25,2.57,-1.306,6,5],[-45.79,-111.74,2.85,2.65,-1.306,4,0],[-35.75,-111.03,3.12,2.76,-1.306,3,4],[-32.67,-111.87,2.9,2.35,-1.306,3,1],[-41.69,-109.42,3.16,2.76,-1.306,4,1],[-45.06,-108.51,2.94,2.94,-1.306,3,4],[-35.04,-107.52,2.99,2.29,-1.306,6,2],[-31.7,-108.43,2.69,2.42,-1.306,6,2],[-40.69,-105.99,3.33,2.61,-1.306,4,2],[-44.06,-105.08,3.05,2.79,-1.306,6,4],[-34.16,-104.21,3.08,2.26,-1.306,4,2],[-30.81,-105.12,2.57,2.4,-1.306,5,1],[-39.94,-102.65,3.13,2.92,-1.306,4,5],[-43.01,-101.82,2.77,2.47,-1.306,3,0],[-32.99,-100.98,2.92,2.83,-1.306,3,4],[-29.78,-101.85,2.84,2.68,-1.306,5,5],[-38.77,-99.41,3.0,2.34,-1.306,3,3],[-42.34,-98.45,2.95,2.94,-1.306,6,4],[-32.18,-97.69,3.21,2.67,-1.306,5,2],[-29.11,-98.52,2.87,2.24,-1.306,3,3],[-37.92,-96.13,2.82,2.42,-1.306,5,2],[-41.41,-95.19,2.34,2.86,-1.306,3,0],[-31.42,-94.48,3.26,2.47,-1.306,6,0],[-27.89,-95.44,2.75,2.99,-1.306,5,1],[-37.0,-92.97,3.2,2.3,-1.306,4,0],[-40.46,-92.03,2.49,2.66,-1.306,5,0],[-30.28,-90.99,2.51,2.85,-1.306,6,5],[-26.99,-91.88,3.38,2.87,-1.306,5,2],[-36.27,-89.37,3.01,2.77,-1.306,3,3],[-39.5,-88.49,2.9,2.66,-1.306,6,0],[-29.5,-87.42,2.87,2.49,-1.306,3,5],[-26.1,-88.34,2.64,2.73,-1.306,4,0],[-35.28,-85.86,2.23,2.69,-1.306,6,4],[-38.68,-84.94,2.56,2.94,-1.306,3,0],[-29.09,-82.54,2.71,2.51,-1.78,5,5],[-25.74,-81.83,3.3,2.58,-1.78,4,0],[-33.3,-78.78,3.36,2.23,-2.678,6,5],[-36.55,-77.09,2.25,2.34,-2.678,6,5],[-39.13,-82.23,3.19,2.37,-2.678,6,5],[-39.7,-75.16,3.2,2.96,-2.678,4,3],[-43.03,-73.64,2.36,2.7,-2.678,4,2],[-45.69,-78.96,2.48,2.39,-2.678,3,1],[-47.21,-82.01,2.34,2.4,-2.678,5,2],[-45.98,-72.31,3.09,2.44,-2.678,3,1],[-48.59,-77.54,2.2,2.44,-2.678,6,4],[-50.19,-80.73,3.17,2.79,-2.678,4,3],[-49.16,-70.63,3.24,2.6,-2.678,4,0],[-52.44,-68.97,2.39,2.62,-2.678,4,4],[-55.07,-74.22,2.53,2.3,-2.678,4,5],[-56.71,-77.5,2.3,2.84,-2.678,6,2],[-58.45,-72.6,2.89,2.43,-2.678,4,4],[-60.07,-75.84,2.47,2.87,-2.678,3,2],[-61.42,-66.85,2.64,2.76,2.884,3,1],[-64.86,-67.84,3.31,2.59,2.884,4,1],[-68.21,-68.55,3.1,2.93,2.884,4,2],[-69.05,-65.36,2.34,2.73,2.884,4,5],[-66.61,-74.63,2.55,2.84,2.884,6,4],[-71.6,-69.71,2.63,2.4,2.884,6,0],[-72.47,-66.41,2.91,2.44,2.884,4,4],[-70.05,-75.58,3.17,2.93,2.884,3,1],[-69.21,-78.78,3.06,2.75,2.884,4,3],[-74.88,-70.52,2.83,2.51,2.884,6,3],[-75.74,-67.26,2.79,2.46,2.884,6,5],[-72.44,-79.75,2.39,2.99,2.884,3,1],[-78.46,-71.22,3.04,2.98,2.884,5,5],[-79.23,-68.3,2.27,2.22,2.884,3,1],[-81.67,-72.07,3.07,2.98,2.884,4,4],[-82.48,-68.99,2.28,2.54,2.884,4,4],[-80.11,-77.98,2.36,2.45,2.884,4,3],[-85.24,-73.04,2.79,2.92,2.884,4,2],[-86.07,-69.91,2.86,2.58,2.884,5,5],[-83.72,-78.85,3.33,2.3,2.884,6,0],[-82.78,-82.4,2.55,2.84,2.884,6,0],[-88.68,-73.92,2.29,2.96,2.884,3,5],[-89.48,-70.87,2.5,2.48,2.884,5,3],[-86.25,-83.14,3.1,2.51,2.884,5,2],[-90.16,-124.96,3.21,2.32,-3.06,4,1],[-90.44,-128.31,2.4,2.24,-3.06,3,5],[-94.18,-119.8,2.47,2.67,2.808,6,4],[-95.26,-116.67,3.26,2.5,2.808,3,2],[-97.34,-120.9,3.01,2.66,2.808,6,3],[-98.48,-117.63,3.2,2.78,2.808,5,1],[-95.38,-126.56,3.39,2.52,2.808,3,4],[-94.25,-129.82,2.5,2.62,2.808,4,0],[-102.12,-123.08,3.05,2.9,2.212,3,4],[-104.75,-121.12,2.72,2.66,2.212,6,2],[-104.04,-126.22,3.19,2.22,2.212,3,0],[-106.95,-124.05,3.01,2.68,2.212,3,4],[-99.48,-129.63,2.45,2.36,2.212,6,2],[-96.72,-131.68,3.35,2.43,2.212,6,4],[-106.53,-133.96,2.73,2.62,1.832,6,1],[-100.62,-135.54,2.93,2.81,1.832,4,0],[-97.32,-136.42,3.34,2.85,1.832,3,1],[-98.37,-139.86,2.83,2.59,1.832,4,5],[-60.75,-63.37,3.38,2.21,1.678,4,5],[-55.43,-67.26,2.73,2.39,1.678,3,5],[-56.57,-102.68,2.83,2.33,-1.29,6,1],[-53.12,-103.68,2.68,2.71,-1.29,4,4],[-62.31,-101.03,2.63,2.83,-1.29,5,1],[-65.3,-100.17,3.24,2.25,-1.29,4,4],[-55.5,-99.09,2.78,2.39,-1.29,3,0],[-52.24,-100.03,2.22,2.39,-1.29,4,1],[-61.04,-97.5,3.27,2.34,-1.29,4,2],[-64.41,-96.53,2.73,2.54,-1.29,4,0],[-54.29,-95.95,2.22,2.98,-1.29,6,0],[-51.16,-96.85,2.27,2.71,-1.29,4,1],[-60.21,-94.25,3.16,2.54,-1.29,4,5],[-63.69,-93.24,3.16,2.99,-1.29,3,0],[-53.43,-92.86,2.61,2.93,-1.29,4,3],[-50.16,-93.8,3.4,2.94,-1.29,6,3],[-59.19,-91.2,3.2,2.26,-1.29,3,2],[-62.64,-90.21,2.94,2.64,-1.29,4,4],[-52.42,-89.46,3.26,2.99,-1.29,4,2],[-49.19,-90.38,2.51,2.91,-1.29,4,4],[-58.52,-87.7,2.43,2.91,-1.29,4,1],[-61.82,-86.75,2.81,2.98,-1.29,5,4],[-51.69,-86.23,2.74,2.6,-1.29,5,3],[-48.55,-87.13,3.28,2.34,-1.29,5,5],[-57.52,-84.55,2.38,2.74,-1.29,6,5],[-60.58,-83.67,2.73,2.31,-1.29,6,4],[-56.37,-80.98,2.7,2.5,-1.29,4,3],[-59.86,-79.97,2.89,2.97,-1.29,4,4],[-75.46,-137.46,3.13,2.67,-2.863,4,2],[-74.56,-134.29,2.53,2.47,-2.863,3,2],[-77.11,-143.21,3.4,2.48,-2.863,5,4],[-78.05,-146.5,3.0,2.53,-2.863,3,2],[-79.02,-136.32,2.74,2.91,-2.863,3,4],[-78.09,-133.06,3.23,2.89,-2.863,5,5],[-80.67,-142.1,3.03,2.3,-2.863,4,1],[-81.67,-145.61,3.14,2.82,-2.863,5,2],[-82.53,-135.54,2.95,2.47,-2.863,3,2],[-81.54,-132.08,2.35,2.87,-2.863,4,2],[-84.15,-141.23,3.05,2.55,-2.863,5,5],[-85.14,-144.68,2.72,2.93,-2.863,3,2],[-85.78,-134.62,2.83,2.47,-2.863,6,1],[-84.78,-131.12,2.28,2.95,-2.863,4,0],[-87.45,-140.46,2.5,2.88,-2.863,4,4],[-88.32,-143.49,2.98,2.38,-2.863,4,3],[-89.44,-133.69,2.83,2.24,-2.863,3,4],[-88.47,-130.32,3.24,2.46,-2.863,3,3],[-91.02,-139.21,2.56,2.44,-2.863,6,2],[-91.97,-142.54,2.83,2.56,-2.863,4,3],[-54.88,-115.93,2.86,2.92,-1.308,3,0],[-58.0,-115.09,3.01,2.59,-1.308,4,2],[-53.66,-112.5,2.99,2.35,-1.308,4,5],[-56.98,-111.61,2.3,2.42,-1.308,3,1],[-46.48,-85.25,3.35,2.64,-1.308,5,5],[-49.68,-84.39,2.55,2.46,-1.308,4,5],[-107.29,-102.7,2.77,2.48,1.92,4,2],[-110.65,-101.48,3.05,2.82,1.92,5,5],[-101.59,-104.78,3.38,2.86,1.92,4,4],[-98.67,-105.84,2.36,2.28,1.92,5,3],[-102.94,-108.21,3.12,2.66,1.92,4,4],[-99.75,-109.37,2.44,2.65,1.92,5,3],[-104.23,-111.52,2.39,2.51,1.92,6,0],[-105.31,-114.72,2.21,2.66,1.92,4,4],[-106.7,-117.93,3.1,2.26,1.92,6,1],[-107.84,-121.38,2.32,2.48,1.92,4,0],[-70.94,-82.66,2.28,2.56,1.844,5,5],[-75.1,-85.07,3.14,2.64,1.844,4,3],[-71.75,-86.01,2.95,2.81,1.844,5,1],[-81.79,-86.53,2.54,2.66,1.844,4,2],[-84.91,-85.65,3.16,2.32,1.844,3,5],[-76.17,-88.11,3.3,2.22,1.844,4,2],[-72.76,-89.06,3.36,2.51,1.844,4,5],[-82.59,-90.16,2.69,2.24,1.844,3,0],[-86.15,-89.16,3.1,2.82,1.844,4,4],[-76.88,-91.76,2.51,2.83,1.844,5,4],[-73.83,-92.61,3.08,2.37,1.844,4,1],[-83.76,-93.58,2.96,2.62,1.844,3,2],[-87.02,-92.67,2.91,2.6,1.844,6,0],[-78.04,-95.19,2.61,2.45,1.844,6,3],[-74.65,-96.14,3.11,2.7,1.844,3,1],[-84.77,-96.67,2.63,2.91,1.844,6,2],[-87.93,-95.78,3.06,2.68,1.844,4,5],[-78.79,-98.34,2.56,2.7,1.844,3,0],[-75.68,-99.22,2.93,2.37,1.844,6,0],[-85.39,-100.16,2.73,2.21,1.844,4,3],[-88.67,-99.24,2.39,2.23,1.844,4,2],[-79.62,-101.78,2.36,2.97,1.844,3,4],[-76.7,-102.59,3.38,2.22,1.844,4,3],[-86.54,-103.35,2.48,2.71,1.844,4,5],[-89.8,-102.44,3.12,2.68,1.844,5,4],[-80.81,-104.96,2.38,2.39,1.844,4,0],[-77.59,-105.86,3.0,2.29,1.844,4,2],[-87.66,-106.87,2.98,2.96,1.844,3,2],[-90.86,-105.97,3.0,2.81,1.844,6,4],[-81.64,-108.55,2.35,2.73,1.844,4,5],[-78.51,-109.43,2.97,2.45,1.844,6,1],[-88.43,-110.06,3.18,2.73,1.844,3,1],[-91.66,-109.16,2.45,2.63,1.844,5,2],[-89.48,-113.31,3.09,2.73,1.884,6,3],[-92.83,-112.23,2.36,2.96,1.884,4,2],[-83.62,-115.2,2.9,2.8,1.884,5,0],[-80.32,-116.27,2.46,2.93,1.884,4,2],[-90.58,-116.65,3.05,2.75,1.884,4,2],[-84.93,-118.48,2.49,2.32,1.884,4,0],[-81.67,-119.53,2.87,2.37,1.884,3,5],[-61.29,-108.85,2.83,2.77,-2.898,4,3],[-62.13,-112.21,2.48,2.89,-2.898,4,0],[-64.61,-107.8,3.03,2.34,-2.898,6,0],[-65.49,-111.38,2.55,2.91,-2.898,3,2],[-67.98,-107.19,2.49,2.78,-2.898,4,5],[-68.76,-110.32,2.46,2.43,-2.898,6,1],[-75.58,-109.75,3.34,2.38,-1.318,4,5],[-73.69,-102.48,2.32,2.36,-1.318,4,5],[-71.93,-95.25,2.96,2.57,-1.318,4,4],[-70.94,-91.65,2.48,2.45,-1.318,3,0],[-69.13,-84.89,2.86,2.35,-1.318,3,1],[-70.94,-149.78,3.24,2.94,-1.295,5,3],[-67.65,-150.71,3.0,2.97,-1.295,3,1],[-70.14,-146.22,3.22,2.53,-1.295,3,2],[-66.91,-147.13,2.57,2.45,-1.295,6,2],[-69.16,-142.95,3.23,2.63,-1.295,4,2],[-65.8,-143.9,2.89,2.81,-1.295,4,2],[-68.07,-139.6,2.54,2.9,-1.295,3,3],[-65.0,-140.47,3.03,2.48,-1.295,6,1],[-67.44,-136.1,2.21,2.2,-1.295,6,1],[-64.11,-137.04,2.39,2.33,-1.295,4,4],[-66.37,-132.97,2.77,2.56,-1.295,3,3],[-63.07,-133.9,2.59,2.63,-1.295,4,5],[-72.09,-131.34,2.82,2.53,-1.295,6,4],[-75.51,-130.38,2.56,2.84,-1.295,3,5],[-97.96,-97.58,3.25,2.62,-2.911,3,1],[-97.19,-94.26,3.33,2.63,-2.911,6,0],[-101.34,-96.78,2.8,2.63,-2.911,4,0],[-100.58,-93.53,2.24,2.52,-2.911,4,1],[-106.63,-94.29,3.31,2.33,-2.65,6,2],[-104.93,-91.12,2.86,2.73,-2.65,5,3],[-112.81,-90.65,3.35,2.9,-2.649,4,2],[-111.36,-87.95,3.26,2.23,-2.649,4,3],[-115.63,-95.92,2.84,2.24,-2.649,4,0],[-117.38,-99.19,3.37,2.87,-2.649,4,5],[-115.89,-89.34,2.86,2.3,-2.649,4,1],[-114.3,-86.36,2.39,2.25,-2.649,3,1],[-118.71,-94.59,2.58,2.82,-2.649,4,4],[-120.21,-97.39,2.69,2.38,-2.649,4,3],[-118.82,-87.46,2.35,2.85,-2.649,4,5],[-117.35,-84.71,3.03,2.28,-2.649,6,0],[-121.8,-93.0,2.67,2.94,-2.649,6,4],[-123.24,-95.7,3.2,2.26,-2.649,4,1],[-121.74,-85.98,2.84,2.69,-2.649,3,4],[-120.14,-82.99,2.68,2.67,-2.649,4,3],[-124.66,-91.42,2.23,2.85,-2.649,3,1],[-126.14,-94.18,2.88,2.33,-2.649,3,2],[-124.74,-84.64,3.39,2.22,-2.649,5,1],[-122.96,-81.32,2.66,2.97,-2.649,3,4],[-127.5,-89.79,2.56,2.67,-2.649,6,5],[-129.1,-92.77,2.5,2.63,-2.649,3,2],[-127.48,-82.91,2.74,2.67,-2.649,4,2],[-125.94,-80.04,2.78,2.41,-2.649,4,1],[-130.26,-88.1,2.91,2.29,-2.649,5,4],[-131.87,-91.1,2.43,2.3,-2.649,3,2],[-130.66,-81.12,2.42,2.84,-2.649,5,4],[-129.11,-78.21,2.9,2.63,-2.649,3,1],[-133.64,-86.66,2.75,2.95,-2.649,4,5],[-135.17,-89.52,3.25,2.64,-2.649,4,2],[-133.67,-79.84,2.22,2.24,-2.649,3,1],[-131.9,-76.53,2.59,2.94,-2.649,6,2],[-42.37,-146.96,2.41,2.35,-2.838,4,5],[-41.28,-143.51,3.25,2.79,-2.838,4,5],[-44.13,-152.57,2.68,2.59,-2.838,4,0],[-45.12,-155.73,3.06,2.42,-2.838,5,0],[-45.35,-145.71,2.71,2.96,-2.838,5,4],[-44.4,-142.66,2.41,2.55,-2.838,6,1],[-47.16,-151.45,3.2,2.27,-2.838,4,0],[-48.21,-154.81,2.27,2.51,-2.838,3,4],[-48.82,-144.8,3.23,2.62,-2.838,4,4],[-47.8,-141.55,3.17,2.63,-2.838,3,0],[-50.64,-150.6,2.79,2.72,-2.838,3,3],[-51.68,-153.92,2.26,2.88,-2.838,4,1],[-52.08,-143.95,2.54,2.3,-2.838,4,5],[-51.07,-140.74,3.26,2.22,-2.838,5,0],[-53.85,-149.61,2.22,2.76,-2.838,3,3],[-54.85,-152.79,2.6,2.64,-2.838,4,0],[-55.48,-142.52,3.13,2.98,-2.838,4,2],[-54.49,-139.36,2.22,2.81,-2.838,3,0],[-57.32,-148.37,2.34,2.49,-2.838,5,2],[-58.37,-151.73,2.22,2.73,-2.838,3,4],[-115.51,-123.2,2.77,2.33,-2.739,4,1],[-118.56,-121.76,2.88,2.6,-2.739,4,3],[-121.67,-120.28,2.47,2.87,-2.739,4,0],[-47.4,-125.48,3.01,2.39,-2.848,4,2],[-50.57,-124.54,3.01,2.42,-2.848,4,5],[-54.24,-123.68,2.23,2.9,-2.848,4,2],[-55.13,-126.64,2.36,2.28,-2.848,4,2],[-57.4,-122.6,3.36,2.67,-2.848,5,2],[-58.32,-125.65,2.47,2.23,-2.848,5,4],[-60.82,-121.39,2.54,2.32,-2.848,3,2],[-61.84,-124.77,2.56,2.59,-2.848,3,5],[-64.22,-120.64,3.08,2.86,-2.848,3,1],[-65.13,-123.63,2.76,2.3,-2.848,3,5],[-67.5,-119.38,2.51,2.35,-2.848,3,4],[-68.46,-122.57,2.29,2.21,-2.848,4,0],[-69.29,-112.85,2.79,2.32,-2.848,4,1],[-70.96,-118.37,3.39,2.41,-2.848,4,2],[-71.95,-121.64,2.52,2.45,-2.848,4,1],[-74.18,-117.45,2.27,2.51,-2.848,3,5],[-75.21,-120.86,3.39,2.83,-2.848,4,4],[-77.49,-116.63,3.12,2.85,-2.848,4,1],[-78.38,-119.58,3.28,2.21,-2.848,4,3],[-60.94,-152.68,2.3,2.74,-1.294,4,2],[-60.12,-149.06,3.4,2.35,-1.294,5,2],[-57.03,-139.03,2.21,2.82,-1.295,6,1],[-56.14,-135.39,2.39,2.54,-1.295,5,1],[-29.72,-135.4,3.21,2.36,0.263,4,0],[-94.73,-91.64,3.3,2.26,-1.327,6,4],[-98.37,-90.74,3.01,2.97,-1.327,4,0],[-94.12,-88.29,3.24,2.7,-1.327,4,3],[-97.33,-87.49,2.69,2.53,-1.327,4,5],[-87.51,-86.56,2.62,2.48,-1.327,3,4],[-93.22,-85.13,3.02,2.48,-1.327,4,1],[-96.67,-84.28,2.86,2.79,-1.327,5,4],[-92.58,-81.71,2.64,2.9,-1.327,3,0],[-95.77,-80.92,3.05,2.66,-1.327,3,3],[-94.87,-77.33,3.27,2.66,-1.327,5,4],[-23.9,-86.12,2.64,2.71,1.844,4,2],[-27.0,-85.25,2.68,2.36,1.844,4,5],[-19.22,-91.31,2.41,2.29,1.844,4,0],[-19.85,-94.61,3.24,2.85,1.844,4,5],[-20.99,-98.01,3.23,2.49,1.844,4,1],[-22.1,-101.47,3.19,2.23,1.844,4,0],[-22.68,-104.71,2.86,2.85,1.844,4,1],[-23.9,-108.24,3.09,2.42,1.844,5,1],[-20.56,-109.18,2.9,2.56,1.844,5,0],[-24.68,-111.45,2.91,2.64,1.844,3,5],[-25.53,-114.58,2.85,2.69,1.844,4,5],[-22.34,-115.47,2.88,2.51,1.844,3,0],[-26.61,-118.2,2.82,2.55,1.844,3,3],[-27.74,-121.66,3.27,2.24,1.844,4,5],[-28.59,-125.17,2.91,2.51,1.844,3,3],[-29.58,-128.75,2.21,2.53,1.844,4,4],[-30.4,-131.94,2.42,2.66,1.844,3,3],[-90.84,-145.28,3.25,2.99,0.278,4,5],[-87.53,-146.54,2.35,2.38,0.278,4,4],[-84.06,-147.61,2.64,2.23,0.278,3,2],[-80.8,-148.54,3.18,2.23,0.279,4,2],[-77.47,-149.25,3.3,2.7,0.279,3,5],[-62.12,-159.74,2.84,2.22,0.278,6,3],[-58.56,-160.76,2.29,2.24,0.278,5,5],[-56.95,-155.12,2.34,2.7,0.278,6,1],[-55.28,-161.76,2.64,2.35,0.278,3,0],[-53.65,-156.05,2.81,2.71,0.278,6,1],[-51.95,-162.96,2.72,2.83,0.278,4,0],[-50.24,-156.99,3.32,2.8,0.278,3,5],[-45.21,-164.88,3.03,2.82,0.279,6,1],[-41.71,-165.73,3.17,2.57,0.264,3,0],[-131.63,-68.55,2.36,2.23,0.527,3,1],[-129.86,-65.5,3.27,2.48,0.527,4,4],[-128.38,-70.28,3.02,2.51,0.527,6,5],[-126.67,-67.33,3.07,2.52,0.527,4,3],[-125.47,-71.88,2.24,2.68,0.527,3,1],[-123.77,-68.96,3.35,2.63,0.527,5,3],[-122.26,-73.86,2.87,2.48,0.527,4,1],[-120.51,-70.86,2.89,2.63,0.527,4,4],[-119.16,-75.49,3.23,2.77,0.527,4,1],[-117.51,-72.65,2.8,2.54,0.527,6,5],[-113.27,-78.13,3.0,2.73,0.358,4,2],[-112.06,-74.92,2.56,2.8,0.358,5,2],[-111.9,-85.17,2.57,2.69,0.358,3,0],[-109.83,-79.64,2.8,2.32,0.358,4,2],[-108.64,-76.47,2.83,2.29,0.358,3,0],[-104.88,-87.26,2.38,2.62,1.98,6,3],[-101.63,-88.67,2.65,2.91,1.98,3,5],[-120.76,-104.99,2.55,2.82,-2.688,4,1],[-123.71,-103.24,2.71,2.26,-2.688,4,3],[-127.15,-101.64,3.05,2.4,-2.688,5,1],[-133.23,-98.58,2.57,2.22,-2.688,4,3],[-136.21,-97.32,2.5,2.56,-2.688,3,3],[-33.42,-142.47,2.8,2.54,-2.87,3,3],[-34.36,-145.84,2.97,2.74,-2.87,6,4],[-40.31,-140.59,3.12,2.98,-2.825,5,0],[-43.71,-139.38,2.24,2.57,-2.87,3,1],[-47.31,-138.4,3.29,2.63,-2.87,4,0],[-50.82,-137.35,3.31,2.47,-2.87,4,2],[-81.19,-128.55,3.15,2.72,-2.858,3,2],[-84.62,-127.68,3.16,2.96,-2.858,3,4],[37.18,152.68,3.32,2.67,-0.836,6,1],[32.77,156.66,2.74,2.4,-0.836,3,5],[30.2,158.98,3.33,2.53,-0.836,4,1],[39.57,155.63,2.9,2.26,-0.836,4,0],[42.26,153.2,2.74,2.71,-0.836,4,4],[35.34,159.45,2.92,2.34,-0.836,3,5],[32.63,161.9,2.24,2.85,-0.836,4,3],[42.04,158.24,2.53,2.43,-0.836,4,3],[44.61,155.92,2.44,2.55,-0.836,5,3],[41.6,165.94,3.24,2.79,-2.84,6,3],[38.19,166.84,2.95,2.48,-2.84,4,1],[34.88,167.94,3.28,2.64,-2.84,3,3],[29.72,163.14,3.3,2.81,-2.84,4,4],[26.13,164.27,3.14,2.78,-2.84,3,3],[25.16,161.15,2.28,2.51,-2.84,4,5],[22.98,165.26,2.36,2.76,-2.84,5,2],[21.98,162.06,2.25,2.66,-2.84,4,0],[19.58,166.59,2.92,2.23,-2.84,6,4],[18.56,163.32,2.67,2.29,-2.84,6,5],[16.38,167.37,2.67,2.65,-2.84,6,5],[15.39,164.17,2.41,2.55,-2.84,3,5],[13.26,168.28,3.28,2.77,-2.84,6,2],[12.32,165.25,2.69,2.31,-2.84,3,5],[10.18,169.43,2.87,2.4,-2.84,4,2],[6.65,170.54,2.89,2.38,-2.84,4,1],[3.44,171.28,3.25,2.86,-2.84,3,0],[33.04,140.21,2.99,2.26,-0.767,3,4],[35.82,142.75,2.23,2.46,-0.767,5,2],[38.29,140.19,2.27,2.77,-0.767,3,2],[31.6,147.14,2.79,2.92,-0.767,4,2],[29.35,149.47,3.26,2.6,-0.767,3,4],[38.38,144.25,2.62,2.83,-0.517,6,0],[35.36,149.56,2.84,2.57,-0.517,3,3],[41.38,146.15,2.95,2.44,-0.468,6,0],[43.0,142.94,2.58,2.82,-0.468,4,2],[49.96,147.32,2.51,2.7,-0.705,6,4],[50.63,152.38,2.56,2.67,-0.705,3,2],[52.7,149.95,3.36,2.25,-0.705,4,0],[44.61,159.45,2.63,2.3,-0.705,4,3],[53.23,155.32,2.71,2.72,-0.871,3,0],[55.7,153.25,3.08,2.38,-0.871,4,0],[48.64,159.19,2.85,2.47,-0.871,5,3],[55.5,158.29,2.98,2.61,-1.027,3,1],[58.38,156.55,3.36,2.54,-1.027,4,0],[59.05,153.49,3.28,2.63,0.388,5,2],[62.82,155.44,2.63,2.48,0.629,3,4],[65.85,153.26,3.25,2.43,0.629,4,2],[63.82,150.47,2.59,2.52,0.629,4,5],[68.5,151.18,3.01,2.66,0.629,4,4],[66.43,148.34,2.39,2.9,0.629,3,2],[75.03,152.31,3.05,2.32,1.205,5,4],[73.07,145.91,3.06,2.79,2.56,4,0],[70.0,144.15,3.31,2.35,2.56,4,2],[6.42,141.63,2.28,2.97,-0.706,4,1],[9.21,144.2,3.07,2.67,-0.706,5,1],[43.63,107.48,2.28,2.35,-0.246,3,2],[42.24,113.04,2.7,2.32,-0.246,4,0],[50.84,110.26,2.75,2.51,-0.547,5,4],[52.59,107.38,3.1,2.44,-0.547,5,5],[47.83,115.19,3.18,2.24,-0.547,3,1],[46.07,118.08,2.54,2.21,-0.547,3,1],[53.75,113.98,2.93,2.85,-0.885,6,5],[56.14,112.03,2.25,2.22,-0.885,3,0],[49.12,117.77,3.07,2.31,-0.885,3,1],[55.96,116.83,3.03,2.67,-0.885,3,2],[58.7,114.59,2.83,2.94,-0.885,3,0],[51.27,120.68,2.87,2.67,-0.885,3,4],[48.77,122.73,2.53,2.34,-0.885,4,4],[57.92,119.46,2.4,2.36,-0.885,5,4],[60.79,117.11,2.27,2.99,-0.885,4,4],[53.26,123.28,2.44,2.89,-0.885,5,1],[50.62,125.44,3.27,2.91,-0.885,3,3],[60.18,121.98,3.13,2.67,-0.885,6,4],[62.81,119.83,3.3,2.67,-0.885,5,5],[55.36,125.93,2.74,2.99,-0.885,4,2],[53.01,127.85,3.08,2.26,-0.885,4,2],[62.36,124.8,3.38,2.47,-0.885,3,5],[64.94,122.68,2.98,2.35,-0.885,3,5],[57.81,128.52,2.54,2.47,-0.885,4,5],[55.04,130.79,2.8,2.84,-0.885,4,4],[64.85,127.65,3.38,2.73,-0.885,4,5],[67.4,125.56,2.31,2.51,-0.885,5,1],[60.17,131.49,2.41,2.6,-0.885,4,2],[57.62,133.57,2.91,2.36,-0.885,6,1],[66.97,130.49,2.52,2.4,-0.885,6,4],[69.57,128.35,3.14,2.33,-0.885,4,0],[62.52,134.12,2.85,2.29,-0.885,3,1],[59.62,136.5,2.59,2.99,-0.885,5,0],[69.21,133.14,2.43,2.52,-0.885,3,3],[71.82,131.0,2.76,2.45,-0.885,4,4],[64.6,136.92,2.3,2.61,-0.885,4,3],[61.96,139.08,2.23,2.63,-0.885,6,4],[71.18,134.96,2.31,2.94,-0.636,3,5],[67.49,139.96,2.3,2.7,-0.636,3,1],[73.78,136.82,3.02,2.88,-0.465,6,4],[75.25,133.87,2.74,2.68,-0.465,4,0],[77.04,138.73,2.85,2.38,-0.465,4,0],[78.55,135.71,3.32,2.36,-0.465,5,0],[80.24,140.1,2.52,2.82,-0.465,4,2],[81.7,137.19,3.11,2.53,-0.465,3,2],[77.52,145.53,2.31,2.54,-0.465,4,2],[76.0,148.57,2.79,2.53,-0.465,3,1],[82.57,147.2,2.61,2.55,0.23,3,0],[89.69,144.79,2.24,2.21,1.129,3,1],[89.33,136.04,2.72,2.82,-0.203,4,4],[89.99,132.88,2.53,2.47,-0.203,3,3],[92.43,142.33,3.02,2.65,0.049,4,2],[95.94,136.31,2.27,2.31,0.033,5,0],[95.82,132.71,2.89,2.7,0.033,3,4],[96.14,142.17,3.39,2.63,0.033,3,0],[101.43,137.45,3.29,2.78,-0.702,4,0],[103.66,134.81,2.8,2.88,-0.702,3,3],[124.4,116.73,3.04,2.65,2.87,3,3],[125.3,113.5,3.15,2.56,2.87,4,5],[119.31,121.63,2.69,2.73,2.87,4,1],[115.84,120.64,2.25,2.68,2.87,4,0],[114.25,113.79,3.04,2.87,2.87,3,2],[115.12,110.68,2.59,2.53,2.87,3,4],[109.22,118.7,2.41,2.49,2.87,3,5],[108.25,122.19,3.08,2.95,2.87,4,4],[110.87,112.79,2.92,2.97,2.87,4,2],[111.71,109.77,2.54,2.45,2.87,3,2],[105.93,117.73,3.06,2.39,2.87,3,0],[105.01,121.02,2.84,2.43,2.87,6,1],[107.5,112.12,2.71,2.46,2.87,4,1],[108.39,108.92,2.47,2.29,2.87,4,0],[104.29,111.27,2.95,2.36,2.87,6,3],[105.27,107.73,3.02,2.91,2.87,4,0],[99.36,115.91,2.76,2.42,2.87,4,3],[98.47,119.11,3.31,2.25,2.87,6,0],[100.94,110.26,2.81,2.52,2.87,4,2],[101.91,106.78,2.72,2.94,2.87,4,2],[96.11,115.06,2.76,2.53,2.87,4,3],[95.17,118.45,2.37,2.76,2.87,3,2],[97.67,109.47,2.31,2.29,2.87,5,5],[98.64,105.98,2.27,2.73,2.87,4,3],[92.55,113.94,2.26,2.28,2.87,3,1],[91.57,117.48,3.12,2.82,2.87,3,2],[94.07,108.5,2.33,2.22,2.87,4,2],[94.98,105.23,2.65,2.2,2.87,4,5],[88.99,113.08,2.96,2.53,2.87,4,1],[88.09,116.3,2.81,2.42,2.87,4,3],[90.61,107.28,2.91,2.72,2.87,5,0],[91.49,104.09,3.24,2.53,2.87,4,2],[85.19,112.09,2.32,2.82,2.742,3,4],[83.84,115.29,2.7,2.97,2.742,4,3],[81.75,110.18,2.36,2.26,2.628,3,2],[80.0,113.3,3.28,2.61,2.628,5,4],[78.83,108.85,2.91,2.8,2.628,3,2],[81.83,103.54,3.23,2.57,2.628,3,5],[83.53,100.53,2.65,2.7,2.628,4,4],[78.74,101.62,3.23,2.88,2.628,6,5],[80.36,98.75,2.87,2.68,2.628,3,4],[116.13,123.93,2.94,2.71,-1.504,3,0],[110.13,124.33,2.25,2.52,-1.504,4,1],[108.05,132.6,3.19,2.64,-3.029,3,0],[107.4,126.78,2.47,2.27,-3.029,5,0],[99.95,126.76,3.26,2.93,1.679,3,3],[96.58,127.12,2.7,2.91,1.679,4,1],[99.75,123.36,3.33,2.58,1.679,6,4],[96.26,123.74,3.21,2.8,1.679,4,3],[49.72,89.69,3.37,2.22,0.339,3,2],[50.92,93.1,2.88,2.65,0.339,3,5],[51.18,82.83,3.23,2.94,0.339,4,2],[53.19,88.51,2.88,2.31,0.339,3,3],[54.38,91.9,2.29,2.7,0.339,4,0],[55.56,82.43,3.04,2.25,0.032,3,1],[55.45,78.88,2.94,2.56,0.032,4,4],[55.74,88.12,3.16,2.33,0.032,4,0],[58.75,82.03,2.24,2.85,0.032,6,4],[58.65,78.9,2.87,2.31,0.032,3,1],[58.95,88.28,3.16,2.86,0.032,4,3],[59.06,91.57,2.82,2.64,0.032,5,2],[62.34,82.36,2.71,2.75,-0.085,4,3],[62.61,79.23,2.72,2.23,-0.085,5,3],[68.26,80.89,2.56,2.34,-0.504,3,3],[63.78,89.01,3.05,2.62,-0.504,3,1],[62.15,91.97,2.7,2.56,-0.504,3,0],[69.7,85.34,2.9,2.95,-0.548,4,4],[71.3,82.73,3.23,2.28,-0.548,5,3],[66.4,90.74,2.47,2.9,-0.548,4,1],[64.78,93.41,2.3,2.34,-0.548,5,0],[72.63,87.23,3.11,2.79,-0.548,5,1],[74.3,84.49,2.71,2.4,-0.548,4,3],[69.36,92.58,2.39,2.96,-0.548,4,4],[67.59,95.47,3.34,2.93,-0.548,4,3],[75.34,89.02,2.47,2.56,-0.548,4,5],[77.18,86.02,2.43,2.8,-0.548,5,2],[72.31,93.99,2.46,2.3,-0.548,4,0],[70.51,96.93,3.17,2.39,-0.548,3,4],[78.2,90.62,3.3,2.81,-0.548,5,1],[79.98,87.7,2.38,2.84,-0.548,5,5],[74.96,95.91,2.29,2.8,-0.548,4,5],[73.15,98.87,3.31,2.94,-0.548,3,0],[81.37,92.59,2.35,2.74,-0.548,5,1],[83.04,89.84,3.34,2.38,-0.548,3,1],[84.6,94.45,2.4,2.94,-0.548,4,1],[86.19,91.85,2.59,2.23,-0.548,3,4],[91.22,99.16,2.27,2.49,1.17,5,2],[94.33,100.47,2.35,2.43,1.17,4,3],[89.28,92.21,3.34,2.67,0.301,5,3],[88.27,88.96,2.54,2.68,0.301,4,4],[94.44,92.71,2.45,2.65,-0.289,5,0],[95.36,89.6,2.59,2.32,-0.289,3,0],[97.89,93.81,2.86,2.51,-0.289,5,2],[98.82,90.66,3.31,2.26,-0.289,4,3],[99.36,100.4,3.12,2.49,-0.292,5,0],[104.59,95.62,2.97,2.88,-0.292,4,2],[105.47,92.69,3.12,2.2,-0.292,4,5],[102.84,101.45,3.33,2.49,-0.292,5,1],[107.91,96.68,3.23,2.76,-0.292,5,4],[108.87,93.5,2.25,2.6,-0.292,4,5],[106.15,102.56,2.64,2.73,-0.292,5,5],[111.53,97.7,2.21,2.9,-0.292,3,1],[112.49,94.51,3.32,2.76,-0.292,4,4],[109.74,103.65,2.96,2.74,-0.292,6,3],[115.04,98.73,2.64,2.94,-0.292,3,5],[116.01,95.51,2.33,2.85,-0.292,4,5],[113.26,104.66,2.96,2.65,-0.292,4,3],[118.22,99.96,2.92,2.41,-0.292,6,0],[119.25,96.54,2.97,2.74,-0.292,4,1],[116.48,105.74,3.22,2.85,-0.292,4,0],[126.25,98.89,2.34,2.25,-0.286,6,3],[123.6,107.91,2.39,2.95,-0.286,3,4],[122.64,111.18,2.25,2.96,-0.286,5,3],[128.92,103.11,2.82,2.46,-0.286,4,1],[129.85,99.96,2.78,2.24,-0.286,3,5],[127.27,108.73,2.78,2.46,-0.286,4,0],[132.1,104.02,2.53,2.52,-0.286,4,4],[133.07,100.72,2.24,2.6,-0.286,3,4],[130.41,109.78,2.21,2.71,-0.286,4,5],[129.44,113.06,3.32,2.74,-0.286,4,5],[135.62,105.07,3.36,2.48,-0.286,4,2],[136.58,101.8,2.46,2.5,-0.286,6,5],[100.5,85.26,2.62,2.71,1.255,3,1],[106.12,87.1,3.26,2.33,1.255,3,4],[109.62,88.24,3.36,2.9,1.255,4,5],[105.15,80.49,2.91,2.48,-0.037,3,4],[108.74,80.53,2.21,2.66,-0.037,3,0],[112.43,80.83,3.12,2.32,-0.037,4,4],[112.56,77.19,2.54,2.81,-0.037,4,2],[112.09,89.94,2.58,2.31,-0.037,4,3],[116.52,81.46,2.51,2.8,-0.296,3,3],[117.43,78.47,3.21,2.25,-0.296,4,5],[114.68,87.47,2.54,2.97,-0.296,4,0],[119.88,82.63,2.47,2.52,-0.296,5,3],[120.87,79.39,2.42,2.5,-0.296,3,4],[118.13,88.39,2.59,2.71,-0.296,4,0],[117.17,91.53,3.09,2.47,-0.296,4,1],[123.23,83.63,3.19,2.56,-0.296,4,5],[124.18,80.49,2.76,2.33,-0.296,5,5],[121.47,89.4,3.15,2.7,-0.296,6,3],[120.48,92.65,2.31,2.7,-0.296,4,4],[126.28,101.59,2.75,2.96,1.28,5,3],[128.07,94.9,2.22,2.55,1.28,3,0],[131.41,95.9,3.13,2.72,1.28,3,4],[129.16,91.34,3.06,2.6,1.28,4,4],[132.36,92.3,3.35,2.48,1.28,6,1],[130.24,88.07,2.27,2.79,1.28,4,5],[133.23,88.97,3.15,2.23,1.28,3,4],[129.81,78.98,3.09,2.27,1.957,4,3],[133.21,77.6,2.91,2.8,1.957,6,5],[126.0,74.56,3.2,2.35,0.429,4,2],[124.5,71.27,2.77,2.77,0.429,4,0],[129.25,72.83,2.78,2.79,0.429,5,1],[127.94,69.97,2.67,2.29,0.429,4,2],[133.26,81.59,2.65,2.88,0.429,4,0],[132.56,71.31,2.76,2.8,0.429,4,4],[131.21,68.36,2.69,2.49,0.429,6,2],[136.58,80.11,3.14,2.96,0.429,4,3],[135.79,70.11,2.3,2.3,0.429,6,5],[134.24,66.72,3.38,2.96,0.429,4,1],[138.26,75.51,2.35,2.78,0.429,4,1],[139.67,78.59,3.39,2.76,0.429,3,0],[138.71,68.71,2.64,2.42,0.429,3,2],[137.21,65.44,3.11,2.82,0.429,5,3],[141.09,73.9,2.84,2.21,0.429,4,5],[142.59,77.19,2.94,2.62,0.429,3,0],[144.47,72.65,3.25,2.75,0.429,4,5],[145.91,75.79,2.9,2.86,0.429,4,0],[139.75,83.73,2.47,2.23,-0.337,4,4],[137.77,89.38,2.8,2.95,-0.337,4,5],[136.74,92.32,2.87,2.37,-0.337,4,1],[142.93,84.82,2.9,2.27,-0.337,4,3],[144.15,81.35,2.76,2.83,-0.337,4,1],[141.06,90.15,3.32,2.21,-0.337,3,2],[139.9,93.45,2.9,2.42,-0.337,4,0],[145.39,90.99,2.41,2.26,-0.0,4,4],[71.75,78.46,2.49,2.65,1.673,6,2],[61.85,76.18,2.66,2.98,1.673,4,5],[61.5,72.43,2.53,2.9,1.673,6,0],[58.17,72.77,2.55,2.81,1.673,3,3],[61.21,68.82,2.97,2.75,1.673,4,5],[58.08,69.14,2.41,2.25,1.673,3,4],[67.36,68.19,2.79,2.81,1.673,4,1],[70.63,67.85,2.25,2.58,1.673,4,4],[60.87,65.16,2.32,2.68,1.673,3,0],[57.57,65.5,2.3,2.52,1.673,4,4],[66.73,64.56,2.79,2.29,1.673,4,4],[70.43,64.18,2.97,2.94,1.673,4,1],[60.58,61.87,3.1,2.58,1.673,4,0],[57.32,62.2,2.34,2.34,1.673,3,3],[66.43,61.27,2.81,2.37,1.673,6,0],[70.01,60.9,2.27,2.78,1.673,4,2],[66.13,57.82,2.89,2.48,1.673,3,0],[69.65,57.46,3.12,2.76,1.673,5,0],[60.03,55.21,2.37,2.31,1.674,6,0],[56.43,55.58,3.19,2.76,1.674,6,5],[69.33,54.25,2.29,2.78,1.674,3,3],[59.39,51.69,2.59,2.87,1.673,6,5],[56.31,52.0,2.86,2.26,1.673,4,4],[59.11,48.72,3.14,2.64,1.865,4,4],[64.97,46.95,2.43,2.8,1.865,4,4],[67.98,46.04,2.76,2.3,1.865,3,0],[48.06,58.15,3.29,2.43,0.212,4,5],[47.36,54.87,3.04,2.33,0.212,3,4],[49.28,63.81,2.9,2.36,0.212,4,3],[49.98,67.07,3.13,2.23,0.212,6,3],[51.58,57.19,2.63,2.81,0.212,6,5],[50.85,53.8,2.85,2.95,0.212,3,5],[52.84,63.02,2.4,2.31,0.212,4,1],[53.56,66.36,2.27,2.36,0.212,4,3],[93.17,41.96,2.41,2.6,-1.286,4,3],[96.44,41.0,2.41,2.61,-1.286,6,2],[87.23,43.7,3.39,2.98,-1.286,3,3],[84.12,44.61,2.93,2.67,-1.286,3,5],[94.18,45.01,2.77,2.82,-1.286,6,3],[97.42,44.06,2.57,2.78,-1.286,3,3],[95.2,48.33,3.3,2.95,-1.312,4,4],[98.37,47.5,3.11,2.72,-1.312,3,1],[95.98,51.64,3.38,2.78,-1.312,6,0],[99.05,50.83,2.35,2.32,-1.312,4,3],[90.23,53.16,2.96,2.32,-1.312,4,0],[86.77,54.08,2.99,2.69,-1.312,4,1],[96.87,54.67,3.31,2.23,-1.188,3,5],[100.31,53.29,3.38,2.85,-1.188,3,5],[91.45,56.86,2.98,2.67,-1.188,4,3],[88.24,58.15,2.55,2.78,-1.188,3,2],[98.5,57.77,3.31,2.93,-1.188,3,5],[101.57,56.54,2.57,2.74,-1.188,4,0],[92.75,60.09,3.29,2.66,-1.188,3,0],[89.57,61.37,2.5,2.72,-1.188,4,4],[99.55,61.01,2.97,2.46,-1.188,6,0],[102.93,59.65,2.24,2.94,-1.188,4,0],[94.18,63.17,2.33,2.32,-1.188,4,2],[90.95,64.47,3.24,2.48,-1.188,6,5],[100.94,64.27,2.75,2.59,-1.188,4,1],[104.27,62.93,3.38,2.99,-1.188,3,1],[95.25,66.56,2.24,2.87,-1.188,4,5],[92.29,67.75,2.57,2.45,-1.188,6,1],[102.32,67.54,2.6,2.95,-1.26,5,3],[105.29,66.58,2.51,2.39,-1.26,3,3],[96.35,69.45,3.27,2.78,-1.26,4,2],[93.17,70.47,2.66,2.67,-1.26,3,5],[103.13,71.47,3.38,2.48,-1.428,5,0],[106.69,70.96,3.0,2.86,-1.428,4,1],[97.34,72.3,2.7,2.43,-1.428,4,5],[103.65,75.24,2.29,2.46,-1.446,4,4],[97.57,76.0,2.47,2.98,-1.446,4,5],[94.49,76.39,3.31,2.39,-1.446,4,0],[101.11,80.96,2.27,2.72,-0.403,4,1],[112.5,73.27,3.28,2.38,1.197,6,1],[115.88,74.59,2.67,2.86,1.197,5,5],[108.33,67.71,2.33,2.63,1.197,4,3],[113.86,69.88,2.65,2.46,1.197,5,5],[117.26,71.21,3.19,2.94,1.197,4,2],[65.27,50.18,3.02,2.38,0.486,4,0],[72.72,56.62,3.36,2.37,0.486,4,2],[71.59,46.76,2.43,2.53,0.486,3,3],[74.44,52.15,2.88,2.87,0.486,4,4],[75.89,54.9,2.49,2.29,0.486,3,1],[79.73,44.96,2.46,2.43,-0.046,5,5],[82.76,51.03,2.74,2.61,-0.046,4,0],[82.59,54.54,2.4,2.83,-0.046,4,4],[86.55,51.12,2.64,2.44,-0.046,3,1],[81.18,42.46,2.98,2.48,-1.168,3,3],[71.85,53.48,2.5,2.94,-1.168,3,3],[74.89,60.27,2.83,2.67,-1.168,6,2],[69.41,76.44,3.26,2.77,0.181,3,5],[77.38,73.32,2.88,2.83,-1.215,3,4],[80.5,72.16,3.23,2.69,-1.215,4,4],[78.53,76.5,2.2,2.76,-1.215,3,4],[81.52,75.39,2.77,2.36,-1.215,6,3],[131.94,18.99,2.94,2.44,-0.047,3,0],[135.22,18.9,2.46,2.91,-0.047,5,0],[134.93,25.17,2.5,2.84,-0.047,4,2],[138.78,19.32,3.11,2.41,-0.047,6,5],[142.07,25.42,2.72,2.66,-0.047,4,5],[146.01,19.64,3.07,2.45,-0.047,3,4],[146.16,16.35,3.02,2.23,-0.047,3,3],[145.73,25.66,2.37,2.8,-0.047,3,5],[145.56,29.15,2.26,2.99,-0.047,3,4],[149.44,19.71,3.23,2.63,-0.047,4,3],[149.61,16.17,2.32,2.92,-0.047,4,1],[149.16,25.69,2.28,2.54,-0.047,5,0],[149.0,29.23,3.13,2.83,-0.047,4,3],[152.53,26.04,2.36,2.93,-0.047,5,0],[152.38,29.25,3.29,2.55,-0.047,3,3],[159.5,19.71,3.28,2.94,0.018,4,3],[159.45,16.62,3.31,2.33,0.018,4,4],[159.61,25.89,3.37,2.61,0.018,3,0],[159.67,29.14,3.34,2.32,0.018,4,0],[163.16,19.9,2.99,2.43,0.018,5,0],[163.1,16.6,3.24,2.24,0.018,3,1],[163.26,25.75,2.68,2.47,0.018,3,3],[163.32,29.37,2.44,2.91,0.018,3,1],[166.62,19.81,2.7,2.5,0.018,4,3],[166.57,16.47,2.82,2.38,0.018,4,2],[169.95,19.65,2.91,2.71,0.017,4,3],[169.89,16.3,2.53,2.59,0.017,4,0],[143.46,12.06,3.29,2.25,-1.374,3,1],[156.77,5.81,2.94,2.77,-1.521,3,2],[157.0,12.71,3.33,2.52,-1.521,5,5],[160.5,12.53,2.59,2.74,-1.521,6,2],[150.92,13.01,3.14,2.83,-1.521,5,3],[147.46,13.18,2.93,2.97,-1.521,3,3],[159.3,33.55,3.25,2.55,-1.408,4,1],[162.73,32.99,2.25,2.7,-1.408,5,4],[153.29,34.54,2.71,2.83,-1.408,6,4],[150.01,35.09,3.26,2.69,-1.408,4,1],[159.74,37.06,2.33,2.28,-1.408,5,5],[163.38,36.46,3.29,2.86,-1.408,3,0],[153.87,38.03,2.76,2.83,-1.408,3,5],[150.55,38.58,3.28,2.75,-1.408,3,2],[160.37,40.21,3.28,2.49,-1.408,4,4],[163.92,39.62,2.34,2.9,-1.408,4,2],[154.65,41.15,2.75,2.3,-1.408,4,3],[151.26,41.71,2.22,2.37,-1.408,3,2],[160.83,43.9,2.68,2.21,-1.408,4,3],[164.28,43.33,2.89,2.41,-1.408,6,2],[155.15,44.83,2.26,2.5,-1.408,5,4],[151.56,45.42,3.21,2.97,-1.408,4,1],[157.4,56.1,2.34,2.25,0.782,5,2],[160.33,53.37,2.37,2.6,0.695,4,2],[158.28,50.91,3.27,2.2,0.695,5,2],[163.34,51.22,3.01,2.84,0.557,6,4],[161.69,48.58,2.48,2.28,0.557,4,1],[156.04,53.54,2.7,2.22,2.162,3,5],[154.03,50.49,2.31,2.28,2.162,5,4],[156.93,48.54,2.69,2.47,2.162,4,4],[148.07,41.44,2.22,2.48,2.162,5,4],[146.27,38.58,2.29,2.69,2.162,4,4],[144.65,35.89,2.91,2.77,1.98,3,3],[138.01,34.8,2.49,2.36,1.829,3,4],[147.01,32.42,2.71,2.66,1.829,4,3],[142.78,29.79,2.72,2.63,1.829,4,5],[136.14,27.98,2.42,2.49,1.829,5,4],[165.52,27.5,2.89,2.69,-1.509,6,5],[165.66,31.12,2.34,2.86,-1.509,3,1],[165.88,34.54,3.03,2.84,-1.509,5,5],[165.55,12.59,2.44,2.67,0.08,4,3],[168.78,6.42,3.15,2.31,0.08,4,2],[169.26,12.4,2.93,2.89,0.08,5,2],[-131.95,-56.91,3.26,2.44,0.473,3,5],[-128.92,-58.51,2.33,2.34,0.473,3,0],[-100.89,-75.73,2.59,2.39,1.571,5,0],[-97.51,-75.73,2.37,2.36,1.571,4,4],[-102.1,-80.3,3.19,2.57,1.941,4,1],[-98.85,-81.56,2.72,2.74,1.941,6,3],[-103.32,-83.71,2.87,2.77,1.941,3,1],[-100.34,-84.86,3.14,2.35,1.941,6,2],[-24.17,22.54,3.14,2.41,-0.431,6,2],[-157.05,-56.39,3.2,2.72,0.275,4,3],[-157.98,-59.66,2.38,2.72,0.275,4,2],[-155.41,-50.57,3.02,2.57,0.275,6,1],[-154.49,-47.3,2.51,2.57,0.275,5,0],[-153.71,-57.21,3.28,2.48,0.275,4,5],[-154.68,-60.65,2.56,2.82,0.275,3,0],[-152.1,-51.5,2.65,2.59,0.275,6,0],[-151.16,-48.15,2.33,2.74,0.275,5,4],[-148.59,-52.53,2.87,2.5,0.275,5,5],[-147.69,-49.34,2.71,2.33,0.275,3,2],[-146.2,-58.97,2.21,2.56,0.171,6,1],[-145.2,-53.19,3.38,2.37,0.171,6,5],[-144.64,-49.91,3.18,2.24,0.171,5,4],[-142.84,-59.41,3.25,2.28,0.171,4,1],[-152.81,-78.93,3.21,2.79,-1.286,3,4],[-151.9,-75.81,2.68,2.78,-1.286,6,5],[-150.97,-72.41,2.82,2.66,-1.286,3,2],[-156.6,-70.75,3.38,2.29,-1.286,4,2],[-149.79,-68.91,3.25,2.95,-1.286,5,3],[-155.88,-67.12,2.27,2.95,-1.286,3,4],[-149.01,-65.24,2.33,2.38,-1.286,5,4],[-154.62,-63.6,3.13,2.51,-1.286,3,3],[-158.06,-62.59,3.27,2.88,-1.286,4,1],[-147.93,-62.1,2.33,2.7,-1.286,4,3],[-164.24,-44.93,2.84,2.76,0.235,6,1],[-160.78,-46.02,2.37,2.24,0.235,3,5],[-163.01,-51.52,2.66,2.66,1.874,5,0],[-87.31,-17.81,2.32,2.99,-0.838,4,1],[-131.09,11.18,2.52,2.74,-0.574,3,2],[-129.31,8.43,2.81,2.48,-0.574,3,5],[0.13,-117.13,2.6,2.58,0.288,6,3],[-0.84,-120.39,2.38,2.58,0.288,4,3],[3.33,-118.22,2.58,2.91,0.278,6,5],[2.42,-121.4,3.15,2.72,0.278,3,3],[5.04,-112.21,3.26,2.8,0.278,4,2],[5.93,-109.12,3.3,2.43,0.278,4,3],[6.75,-119.13,2.82,2.77,0.278,4,5],[5.85,-122.27,2.96,2.5,0.278,4,1],[8.48,-113.09,3.07,3.0,0.278,4,0],[9.35,-110.01,2.23,2.6,0.278,5,2],[-74.88,60.36,2.24,2.54,0.88,4,5],[-75.19,51.42,3.31,2.55,0.88,5,1],[-121.97,5.95,3.18,2.62,-0.804,4,1],[-35.82,-150.24,3.39,2.77,1.86,5,4],[-36.85,-153.59,2.77,2.61,1.834,4,1],[-37.67,-156.69,2.93,2.63,1.834,5,0],[-44.56,-158.64,3.38,2.86,1.834,3,4],[-38.83,-160.18,2.79,2.21,1.834,5,3],[-146.04,49.59,3.33,2.71,-0.573,4,1]],"mosques":[[13.84,35.58,-1.295],[3.38,-23.38,-1.29],[-77.42,1.84,1.114],[-21.89,76.72,1.843]],"routes":[[4.22,0.8,10.1,0.76,18.4,3.52,16.64,-2.32,14.18,-11.44,12.84,-16.36,1.42,-55.98,-2.7,-70.58,-7.36,-86.48,-5.9,-94.22,-10.04,-111.0],[4.22,0.8,10.1,0.76,18.4,3.52,20.48,9.5,23.8,11.52,33.36,43.64,58.84,37.42,70.92,34.56,72.42,34.2,86.96,31.38,102.16,26.86,109.06,23.78],[4.22,0.8,-3.66,4.54,-6.24,7.0,-13.28,20.6,-15.82,25.72,-13.4,27.32,-15.7,32.28,-22.9,40.72,-30.18,45.94,-36.62,48.86,-33.62,59.04,-28.76,76.46,-25.62,87.76,-22.58,98.64,-19.6,109.38],[4.22,0.8,-3.66,4.54,-6.24,7.0,-13.28,20.6,-25.58,14.96,-22.32,7.22,-21.92,6.52,-34.86,-0.5,-46.56,-6.86,-57.5,-12.82,-63.14,-2.2,-76.12,-9.28,-84.92,8.62,-84.36,6.66,-84.46,4.62,-85.2,2.72,-86.5,1.14,-88.26,0.06,-90.24,-0.42,-92.3,-0.24,-94.18,0.58,-83.8,-6.74,-78.54,-12.84,-87.7,-23.02,-88.62,-22.08,-89.84,-21.16,-92.96,-18.78,-96.64,-15.92,-102.7,-11.68,-107.96,-8.6],[4.22,0.8,10.1,0.76,18.4,3.52,16.64,-2.32,14.18,-11.44,12.84,-16.36,1.42,-55.98,-2.7,-70.58,-7.36,-86.48,-5.9,-94.22,-10.04,-111.0,1.98,-114.56,15.26,-66.74,15.38,-66.16,15.52,-65.86,15.74,-65.62,15.94,-65.52,58.46,-77.84],[4.22,0.8,-3.66,4.54,-6.24,7.0,-13.28,20.6,-15.82,25.72,-20.7,32.3,-26.02,38.3,-36.68,44.48,-48.58,48.36,-60.5,49.06,-65.04,47.64,-66.38,51.46,-71.14,49.98,-72.86,53.26,-77.68,59.08,-82.94,69.24,-80.64,70.64,-84.2,73.2]]};

// =====================================================================================
//  JEDDAH: the office's own quarter on the real streets (OpenStreetMap), the city with
//  its port, airport, railway and landmarks, and a film that flies from the sky to the door
// =====================================================================================
const AREA_X = 1500, CITY_X = -1500;
const areaSet = new THREE.Group(), citySet = new THREE.Group();
areaSet.position.x = AREA_X; citySet.position.x = CITY_X;
areaSet.visible = citySet.visible = false;
scene.add(areaSet, citySet);

const lin = h => new THREE.Color(h).convertSRGBToLinear();
const neon = h => new THREE.MeshBasicMaterial({color:lin(h), toneMapped:false, fog:false});
const dummy = new THREE.Object3D();
function many(parent, geo, mat, list) {          // list: [x, y, z, sx, sy, sz, ry, colour]
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, sx, sy, sz, ry, colour], i) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(0, ry || 0, 0); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (colour) m.setColorAt(i, lin(colour));
  });
  m.frustumCulled = false;
  parent.add(m);
  return m;
}
const pairs = flat => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
function ribbonRoads(parent, lines, mat, y) {     // lines: [width, [[x,z],...]] as one flat mesh with round joints
  const v = [];
  const tri = (a, b, c) => v.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1]);
  for (const [w, pts] of lines) {
    const h = w / 2;
    pts.forEach((p, i) => {
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2, b = (k + 1) / 10 * Math.PI * 2;
        tri(p, [p[0] + Math.cos(b) * h, p[1] + Math.sin(b) * h], [p[0] + Math.cos(a) * h, p[1] + Math.sin(a) * h]);
      }
      const q = pts[i + 1];
      if (!q) return;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / len * h, nz = (q[0] - p[0]) / len * h;
      const A = [p[0] + nx, p[1] + nz], B = [p[0] - nx, p[1] - nz], C2 = [q[0] - nx, q[1] - nz], D = [q[0] + nx, q[1] + nz];
      tri(A, D, C2); tri(A, C2, B);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  mat.side = THREE.DoubleSide;
  return part(parent, g, mat, 0, 0, 0);
}
function walker(pts) {                             // position and heading at a distance along a polyline
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return {total:cum[cum.length - 1], at(d) {
    let i = 1;
    while (i < pts.length - 1 && cum[i] < d) i++;
    const u = clamp((d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), 0, 1), a = pts[i - 1], b = pts[i];
    return {x:a[0] + (b[0] - a[0]) * u, z:a[1] + (b[1] - a[1]) * u, h:Math.atan2(-(b[1] - a[1]), b[0] - a[0])};
  }};
}
function beacon(parent, x, z, size) {              // the NOVARISE marker: light pillar, rings and floating logo
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const beam = part(g, new THREE.CylinderGeometry(size * 0.5, size * 0.9, size * 22, 24, 1, true),
    new THREE.MeshBasicMaterial({color:0xffc04a, transparent:true, opacity:0.2, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending}), 0, size * 11, 0);
  const rings = [0, 1, 2].map(() => {
    const r = part(g, new THREE.TorusGeometry(1, 0.035, 8, 64), new THREE.MeshBasicMaterial({color:0xffc04a, transparent:true, toneMapped:false}), 0, 0.35, 0);
    r.rotation.x = Math.PI / 2;
    return r;
  });
  const plate = new THREE.Group();
  const w = size * 7, h = w * LOGO_LIGHT.userData.h;
  part(plate, new THREE.PlaneGeometry(w * 1.14, h * 1.5), new THREE.MeshBasicMaterial({color:lin("#152347"), side:THREE.DoubleSide, toneMapped:false}), 0, 0, 0);
  part(plate, new THREE.PlaneGeometry(w, h), LOGO_LIGHT, 0, 0, 0.06);
  plate.position.y = size * 8;
  g.add(plate);
  parent.add(g);
  return {g, plate, frame(t) {
    plate.position.y = size * 8 + Math.sin(t * 1.8) * size * 0.35;
    plate.lookAt(camera.position.x, parent.position.y + plate.position.y, camera.position.z);
    rings.forEach((r, i) => { const u = (t * 0.45 + i / 3) % 1; r.scale.setScalar(size * (1 + u * 6)); r.material.opacity = 1 - u; });
    beam.material.opacity = 0.16 + Math.sin(t * 3) * 0.04;
  }};
}

// ---------------- the quarter -------------------------------------------------------
let area = null, areaNight = false;
const NIGHT_TINT = new THREE.Color(0.2, 0.25, 0.45);
function windowTex(lit) {
  const t = canvasTex(256, 256, g => {
    g.fillStyle = lit ? "#000" : "#fff"; g.fillRect(0, 0, 256, 256);
    let s = 3;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      s = (s * 97 + 13) % 101;
      g.fillStyle = lit ? (s % 3 ? "#ffcf7a" : "#000") : "#4a5a70";
      g.fillRect(14 + c * 48, 14 + r * 62, 28, 34);
      if (!lit) { g.fillStyle = "#b9a98c"; g.fillRect(11 + c * 48, 48 + r * 62, 34, 5); }
    }
  });
  t.encoding = THREE.sRGBEncoding;
  return t;
}
function buildArea() {
  if (area) return area;
  area = {cars:[], vans:[], lines:[]};
  part(areaSet, new THREE.CylinderGeometry(205, 207, 2, 96), std("#CDBB98", 1.0), 0, -1.05, 0);
  const lines = AREA.roads.map(([w, flat]) => [w, pairs(flat)]);
  ribbonRoads(areaSet, lines.map(([w, p]) => [w + 0.7, p]), std("#E6DCC4", 0.95), 0.03);
  ribbonRoads(areaSet, lines, std("#3A3F4C", 0.85), 0.07);
  ribbonRoads(areaSet, lines.filter(l => l[0] > 3).map(([, p]) => [0.16, p]), neon("#E9C766"), 0.1);

  const side = new THREE.MeshStandardMaterial({color:0xffffff, map:windowTex(false), emissive:0xffffff, emissiveMap:windowTex(true), emissiveIntensity:0, roughness:0.9, envMapIntensity:0.4});
  const roof = new THREE.MeshStandardMaterial({color:lin("#d9d2c2"), roughness:1, envMapIntensity:0.4});
  area.side = side;
  const TONES = ["#E8DCC3", "#DCC9A6", "#F1EBDD", "#CFB48E", "#E3D3BC", "#D8D5CC"];
  const box = new THREE.BoxGeometry(1, 1, 1), walls = [], rims = [], tanks = [];
  const rnd = seeded();
  for (const [x, z, w, d, a, floors, tone] of AREA.houses) {
    const h = floors * 0.62;
    walls.push([x, h / 2, z, w, h, d, a, TONES[tone]]);
    rims.push([x, h + 0.09, z, w + 0.12, 0.18, d + 0.12, a, TONES[(tone + 2) % 6]]);
    tanks.push([x + (rnd() - 0.5) * w * 0.5, h + 0.42, z + (rnd() - 0.5) * d * 0.5, 0.28, 0.5, 0.28, 0, rnd() > 0.5 ? "#f4f2ec" : "#b9bcc0"]);
    if (rnd() > 0.55) rims.push([x - w * 0.18, h + 0.4, z - d * 0.18, w * 0.36, 0.46, d * 0.36, a, TONES[tone]]);
  }
  many(areaSet, box, [side, side, roof, roof, side, side], walls);
  many(areaSet, box, roof, rims);
  many(areaSet, new THREE.CylinderGeometry(1, 1, 1, 10), roof, tanks);

  const white = std("#F6F3EA", 0.7), dome = std("#2E8B74", 0.35, 0.35);
  for (const [x, z, a] of AREA.mosques) {
    const g = new THREE.Group();
    block(g, 3.6, 1.8, 3.0, white, 0, 0.9, 0);
    part(g, new THREE.SphereGeometry(1.05, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), dome, 0, 1.8, 0);
    part(g, new THREE.CylinderGeometry(0.28, 0.36, 6.2, 12), white, 2.1, 3.1, 1.3);
    part(g, new THREE.CylinderGeometry(0.48, 0.48, 0.2, 12), white, 2.1, 5.2, 1.3);
    part(g, new THREE.ConeGeometry(0.34, 1.0, 12), dome, 2.1, 6.7, 1.3);
    part(g, new THREE.SphereGeometry(0.12, 10, 8), FM.gold, 2.1, 7.3, 1.3);
    g.position.set(x, 0, z); g.rotation.y = a;
    areaSet.add(g);
  }

  // palms and street lamps along the wider streets
  const trunks = [], crowns = [], poles = [], lamps = [];
  for (const [w, p] of lines.filter(l => l[0] > 3)) {
    const walk = walker(p);
    for (let d = 1, i = 0; d < walk.total; d += 3.1, i++) {
      const q = walk.at(d), s = i % 2 ? 1 : -1, off = w / 2 + 0.45;
      const x = q.x + Math.sin(q.h) * off * s, z = q.z + Math.cos(q.h) * off * s;
      if (Math.hypot(x, z) < 7) continue;
      if (i % 4 < 2) { poles.push([x, 0.8, z, 0.06, 1.6, 0.06]); lamps.push([x, 1.65, z, 0.16, 0.16, 0.16]); }
      else { trunks.push([x, 0.65, z, 0.1, 1.3, 0.1]); crowns.push([x, 1.45, z, 0.62, 0.34, 0.62, rnd() * 3]); }
    }
  }
  many(areaSet, new THREE.CylinderGeometry(0.8, 1, 1, 6), std("#8a6a48", 1), trunks);
  many(areaSet, new THREE.IcosahedronGeometry(1, 0), std("#3F7A46", 0.9), crowns);
  many(areaSet, new THREE.CylinderGeometry(1, 1, 1, 6), std("#555a66", 0.6, 0.5), poles);
  area.lamps = many(areaSet, new THREE.SphereGeometry(1, 8, 6), neon("#9a9488"), lamps);

  // traffic on the real streets
  const paint = ["#f3f3f0", "#1D2D5A", "#b8bcc4", "#7a1f1f", "#202226", "#D39A2A"].map(c => std(c, 0.35, 0.4));
  const drivable = lines.map(([w, p]) => ({w, walk:walker(p)})).filter(r => r.walk.total > 14);
  for (let i = 0; i < 60; i++) {
    const r = drivable[Math.floor(rnd() * drivable.length)], g = new THREE.Group();
    block(g, 0.9, 0.26, 0.45, paint[i % paint.length], 0, 0.28, 0);
    block(g, 0.46, 0.2, 0.42, FM.glass, -0.05, 0.5, 0);
    block(g, 0.04, 0.09, 0.36, neon("#fff3c4"), 0.46, 0.28, 0);
    block(g, 0.04, 0.09, 0.36, neon("#ff3b30"), -0.46, 0.28, 0);
    areaSet.add(g);
    area.cars.push({g, r, off:rnd() * r.walk.total * 2, speed:1.6 + rnd() * 2.2});
  }

  // the office itself: its front turned to the nearest street
  let near = null;
  for (const [w, p] of lines) for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const u = clamp((-ax * (bx - ax) - az * (bz - az)) / l2, 0, 1), px = ax + (bx - ax) * u, pz = az + (bz - az) * u, d = Math.hypot(px, pz);
    if (!near || d < near.d) near = {d, px, pz};
  }
  const face = Math.atan2(near.px, near.pz);
  const office = new THREE.Group();
  block(office, 5.4, 0.2, 4.4, std("#F3EFE4", 0.8), 0, 0.1, 0);
  block(office, 4.6, 3.4, 3.4, std("#1D2D5A", 0.45, 0.2), 0, 1.9, -0.2);
  block(office, 4.8, 0.22, 3.6, FM.gold, 0, 3.7, -0.2);
  block(office, 3.9, 1.35, 0.12, neon("#FFE3AE"), 0, 0.88, 1.52);
  for (const x of [-1.3, 0, 1.3]) block(office, 0.08, 1.35, 0.16, FM.gold, x, 0.88, 1.54);
  block(office, 4.3, 0.12, 0.6, FM.gold, 0, 1.68, 1.75);
  part(office, new THREE.PlaneGeometry(3.8, 3.8 * LOGO_LIGHT.userData.h), LOGO_LIGHT, 0, 2.65, 1.53);
  office.position.set(0, 0, 0); office.rotation.y = face;
  areaSet.add(office);
  area.face = face;
  area.mark = beacon(areaSet, 0, 0, 0.9);

  // delivery routes leaving the office along real streets
  const kinds = ["minivan", "bike", "minivan", "pickup", "bike", "truck"];
  AREA.routes.forEach((flat, i) => {
    const p = pairs(flat), walk = walker(p);
    const curve = new THREE.CurvePath();
    for (let k = 1; k < p.length; k++) curve.add(new THREE.LineCurve3(V(p[k - 1][0], 0.45, p[k - 1][1]), V(p[k][0], 0.45, p[k][1])));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(walk.total * 2), 0.2, 6), neon("#FFB731"));
    areaSet.add(tube);
    area.lines.push({tube, count:tube.geometry.index.count});
    const v = FLEET[kinds[i]]();
    v.g.scale.setScalar(kinds[i] === "bike" ? 0.75 : 0.42);
    areaSet.add(v.g);
    area.vans.push({v, walk, off:i / 6});
  });
  return area;
}
let areaStart = -20;
function areaFrame(t) {
  const a = buildArea();
  const grow = clamp((t - areaStart - 1.2) / 3.5, 0, 1);
  a.lines.forEach(l => l.tube.geometry.setDrawRange(0, Math.floor(l.count * grow / 3) * 3));
  for (const c of a.cars) {
    let d = (c.off + t * c.speed) % (c.r.walk.total * 2);
    const back = d > c.r.walk.total;
    if (back) d = c.r.walk.total * 2 - d;
    const q = c.r.walk.at(d), h = q.h + (back ? Math.PI : 0), lane = c.r.w * 0.23;
    c.g.position.set(q.x + Math.sin(h) * lane, 0, q.z + Math.cos(h) * lane);
    c.g.rotation.y = h;
  }
  for (const v of a.vans) {
    const d = ((v.off + t * 3.2 / v.walk.total) % 1) * v.walk.total, q = v.walk.at(d);
    v.v.g.visible = grow >= 1 && d > 4;
    v.v.g.position.set(q.x, 0.55, q.z);
    v.v.g.rotation.y = q.h;
  }
  a.mark.frame(t);
  a.side.emissiveIntensity = areaNight ? 1.25 : 0;
  if (a.dimmed !== areaNight) {
    a.dimmed = areaNight;
    areaSet.traverse(o => [].concat(o.material || []).forEach(m => {
      if (!m.isMeshStandardMaterial || m === LOGO_LIGHT || Object.values(FM).includes(m)) return;   // FM is shared with the office
      m.userData.day ||= {c:m.color.clone(), e:m.envMapIntensity};
      m.color.copy(m.userData.day.c);
      if (areaNight) m.color.multiply(NIGHT_TINT);
      m.envMapIntensity = m.userData.day.e * (areaNight ? 0.08 : 1);
    }));
  }
  a.lamps.material.color.copy(lin(areaNight ? "#ffd98a" : "#9a9488"));
}

// ---------------- the city ----------------------------------------------------------
const CU = 250;                                   // metres per unit
const here = [21.5999756, 39.268002];
const cat = (lat, lon) => [(lon - 39.19) * 103500 / CU, (21.59 - lat) * 110574 / CU];
const PLACE = {   // bn name, latitude, longitude, bn note, label height
  home:["NOVARISE অফিস", ...here, "আল-আজওয়াদ, হারমালা বিন আল-ওয়ালিদ রোড", 17],
  port:["জেদ্দা ইসলামিক বন্দর", 21.465, 39.163, "দেশের প্রধান সমুদ্রবন্দর, কন্টেইনার আসে এখানে", 8],
  air:["কিং আবদুলআজিজ বিমানবন্দর", 21.682, 39.155, "আকাশপথের মাল ও যাত্রী", 8],
  rail:["হারামাইন রেলস্টেশন", 21.494, 39.219, "মক্কা ও মদিনার দ্রুতগতির ট্রেন", 6],
  balad:["আল-বালাদ (পুরোনো শহর)", 21.485, 39.186, "ঐতিহাসিক বাজার এলাকা", 5],
  fountain:["কিং ফাহাদ ফোয়ারা", 21.515, 39.138, "সমুদ্রের বুকে বিখ্যাত ফোয়ারা", 16],
  tower:["জেদ্দা টাওয়ার", 21.742, 39.108, "নির্মাণাধীন আকাশচুম্বী ভবন", 31],
  stadium:["কিং আবদুল্লাহ স্পোর্টস সিটি", 21.763, 39.164, "বড় স্টেডিয়াম", 6],
  uni:["কিং আবদুলআজিজ বিশ্ববিদ্যালয়", 21.493, 39.249, "বিশ্ববিদ্যালয় এলাকা", 5],
};
const COAST = [[21.84,39.075],[21.775,39.085],[21.752,39.135],[21.738,39.098],[21.70,39.103],[21.65,39.112],[21.60,39.108],[21.56,39.118],[21.53,39.135],
               [21.505,39.155],[21.485,39.172],[21.462,39.153],[21.44,39.15],[21.43,39.17],[21.40,39.168],[21.36,39.158]];
const coastLon = lat => { for (let i = 1; i < COAST.length; i++) if (lat >= COAST[i][0]) { const a = COAST[i - 1], b = COAST[i]; return a[1] + (b[1] - a[1]) * (a[0] - lat) / ((a[0] - b[0]) || 1); } return 39.16; };
const STREETS = [
  [[21.76,39.115],[21.68,39.128],[21.60,39.125],[21.55,39.14],[21.51,39.165],[21.48,39.185]],
  [[21.80,39.135],[21.70,39.175],[21.60,39.17],[21.52,39.178],[21.49,39.19]],
  [[21.82,39.19],[21.70,39.21],[21.62,39.228],[21.55,39.228],[21.47,39.225],[21.40,39.235]],
  [[21.62,39.115],[21.605,39.18],[21.602,39.23],[21.598,39.268],[21.60,39.33]],
  [[21.525,39.14],[21.522,39.2],[21.52,39.25],[21.53,39.33]],
  [[21.482,39.188],[21.478,39.23],[21.46,39.29],[21.43,39.36]],
];
let city = null;
function buildCity() {
  if (city) return city;
  city = {cars:[], ships:[], arcs:[]};
  const rnd = seeded();
  block(citySet, 900, 1, 900, std("#14628C", 0.6, 0.1), 0, -1.2, -10);
  const land = new THREE.Shape([...COAST, [21.36,39.66], [21.84,39.66]].map(([a, o]) => { const [x, z] = cat(a, o); return new THREE.Vector2(x, -z); }));
  const lg = new THREE.ExtrudeGeometry(land, {depth:1, bevelEnabled:false});
  lg.rotateX(-Math.PI / 2); lg.translate(0, -1, 0);
  part(citySet, lg, std("#CBB38A", 1.0), 0, 0, 0);
  ribbonRoads(citySet, [[1.5, COAST.map(([a, o]) => cat(a, o))]], std("#EFE3C2", 1.0), 0.02);
  const roads = STREETS.map(s => s.map(([a, o]) => cat(a, o)));
  ribbonRoads(citySet, roads.map(p => [1.3, p]), std("#3A3F4C", 0.9), 0.06);
  ribbonRoads(citySet, roads.map(p => [0.18, p]), neon("#F4C65A"), 0.09);

  const taken = [["air",18],["port",11],["rail",6],["balad",6],["stadium",7],["uni",6],["home",5],["tower",5]].map(([k, r]) => [...cat(PLACE[k][1], PLACE[k][2]), r]);
  const nearRoad = (x, z) => roads.some(p => p.some((q, i) => {
    if (!i) return false;
    const a = p[i - 1], l2 = (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2 || 1, u = clamp(((x - a[0]) * (q[0] - a[0]) + (z - a[1]) * (q[1] - a[1])) / l2, 0, 1);
    return Math.hypot(x - a[0] - (q[0] - a[0]) * u, z - a[1] - (q[1] - a[1]) * u) < 1.3;
  }));
  const blocks = [], TONES = ["#EFE6D2", "#DEC9A4", "#F7F3E8", "#CBAE87", "#D9D6CE"];
  for (let lat = 21.40; lat < 21.80; lat += 0.0043) for (let lon = 39.09; lon < 39.31; lon += 0.0046) {
    const la = lat + (rnd() - 0.5) * 0.002, lo = lon + (rnd() - 0.5) * 0.002;
    if (lo < coastLon(la) + 0.006 || rnd() < 0.2) continue;
    const [x, z] = cat(la, lo);
    if (nearRoad(x, z) || taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r)) continue;
    const h = rnd() < 0.04 ? 3 + rnd() * 3.5 : 0.45 + rnd() * 0.9;
    blocks.push([x, h / 2, z, 0.9 + rnd() * 0.6, h, 0.9 + rnd() * 0.6, 0.1, TONES[Math.floor(rnd() * 5)]]);
  }
  many(citySet, new THREE.BoxGeometry(1, 1, 1), std("#ffffff", 0.9), blocks);
  const hills = [];
  for (let i = 0; i < 90; i++) { const [x, z] = cat(21.38 + rnd() * 0.45, 39.315 + rnd() * 0.08), h = 2 + rnd() * 6; hills.push([x, h / 2, z, 2 + rnd() * 3, h, 2 + rnd() * 3, rnd() * 3]); }
  many(citySet, new THREE.ConeGeometry(1, 1, 6), std("#9A7B52", 1.0), hills);

  const white = std("#F4F2EC", 0.55), dark = std("#33384a", 0.8);
  const put = k => { const g = new THREE.Group(), [x, z] = cat(PLACE[k][1], PLACE[k][2]); g.position.set(x, 0, z); citySet.add(g); return g; };
  // airport
  const air = put("air");
  block(air, 34, 0.1, 22, std("#BFB49A", 1), 0, 0.05, 0);
  for (const z of [-7.5, 7.5]) {
    block(air, 31, 0.12, 2.2, dark, 0, 0.1, z);
    for (let x = -13; x <= 13; x += 3) block(air, 1.4, 0.13, 0.18, neon("#ffffff"), x, 0.12, z);
  }
  block(air, 9, 1.4, 3.2, white, 0, 0.8, 0);
  part(air, new THREE.CylinderGeometry(1.7, 1.7, 9.2, 24, 1, false, 0, Math.PI), std("#dfe6ee", 0.25, 0.6), 0, 1.45, 0).rotation.z = Math.PI / 2;
  for (const x of [-3.6, 0, 3.6]) block(air, 0.7, 0.7, 6.6, white, x, 0.45, 0);
  part(air, new THREE.CylinderGeometry(0.35, 0.6, 6, 14), white, 6.6, 3, -2.6);
  part(air, new THREE.CylinderGeometry(1.0, 0.6, 1.0, 14), FM.glass, 6.6, 6.5, -2.6);
  const plane = () => {
    const p = new THREE.Group();
    part(p, new THREE.CapsuleGeometry(0.42, 3.4, 6, 14), white, 0, 0, 0).rotation.z = Math.PI / 2;
    block(p, 0.9, 0.08, 4.6, white, 0, 0, 0);
    block(p, 0.5, 0.07, 1.7, white, -1.8, 0.1, 0);
    block(p, 0.7, 1.0, 0.07, FM.gold, -1.85, 0.65, 0);
    p.scale.setScalar(1.15);
    return p;
  };
  city.flying = plane(); air.add(city.flying);
  for (const x of [-3.6, 3.6]) { const p = plane(); p.position.set(x, 0.55, 3.8); p.rotation.y = Math.PI / 2; p.scale.setScalar(0.8); air.add(p); }
  // port
  const port = put("port");
  block(port, 14, 0.6, 12, std("#9d9a92", 0.95), 0, 0.1, 0);
  const cont = [];
  for (let x = -2; x < 6; x += 1.5) for (let z = -4.5; z < 5; z += 0.8) for (let y = 0, n = 1 + Math.floor(rnd() * 3); y < n; y++)
    cont.push([x, 0.72 + y * 0.56, z, 1.3, 0.52, 0.62, 0, ["#1D2D5A", "#D39A2A", "#a33a2b", "#2f6d5c", "#e8e4da", "#3b6fa8"][Math.floor(rnd() * 6)]]);
  many(port, new THREE.BoxGeometry(1, 1, 1), std("#ffffff", 0.6, 0.2), cont);
  for (const z of [-4, 0, 4]) {
    for (const dz of [-0.7, 0.7]) for (const x of [-6.4, -4.2]) block(port, 0.22, 4.6, 0.22, FM.gold, x, 2.7, z + dz);
    block(port, 7.4, 0.35, 0.5, FM.gold, -6.8, 5.1, z);
    block(port, 0.5, 0.35, 0.5, dark, -8.6, 4.7, z);
  }
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Group();
    profile(s, [[-3,0],[2.8,0],[3.8,1.1],[-3,1.1]], 1.7, FM.navy, 0.08);
    for (let k = 0; k < 5; k++) for (let y = 0; y < 1 + (k % 2); y++) block(s, 0.85, 0.42, 1.4, [FM.gold, FM.blue, FM.white][(k + y) % 3], -1.8 + k * 0.92, 1.33 + y * 0.44, 0);
    block(s, 0.7, 1.2, 1.3, white, -2.6, 1.7, 0);
    citySet.add(s);
    city.ships.push({s, off:i / 4});
  }
  const [px, pz] = cat(PLACE.port[1], PLACE.port[2]);
  city.lane = new THREE.CatmullRomCurve3([V(-75, -0.8, pz + 45), V(-48, -0.8, pz + 16), V(px - 22, -0.8, pz + 2), V(px - 12, -0.8, pz - 2)]);
  // railway: station, line to the airport and line to Makkah
  const st = put("rail");
  block(st, 6, 0.9, 2.6, std("#C79A5B", 0.6), 0, 0.5, 0);
  for (let x = -2.5; x <= 2.5; x += 1) part(st, new THREE.CylinderGeometry(0.55, 0.55, 2.8, 12, 1, false, 0, Math.PI), FM.gold, x, 0.95, 0).rotation.x = Math.PI / 2;
  const rp = ([a, o]) => { const [x, z] = cat(a, o); return V(x, 0.3, z); };
  city.rails = [
    new THREE.CatmullRomCurve3([[21.682,39.168],[21.65,39.20],[21.57,39.222],[21.494,39.219]].map(rp)),
    new THREE.CatmullRomCurve3([[21.494,39.219],[21.465,39.245],[21.445,39.30],[21.42,39.38]].map(rp)),
  ];
  city.trains = city.rails.map((c, i) => {
    citySet.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, 0.22, 6), std("#6b6f7a", 0.5, 0.7)));
    const cars = [0, 1, 2, 3].map(k => { const g = new THREE.Group(); block(g, 1.7, 0.7, 0.75, white, 0, 0, 0); block(g, 1.72, 0.14, 0.77, FM.gold, 0, -0.14, 0); block(g, 1.4, 0.22, 0.78, FM.glass, 0, 0.14, 0); citySet.add(g); return g; });
    return {c, cars, off:i * 0.5};
  });
  // old town
  const old = put("balad");
  for (let i = 0; i < 38; i++) {
    const x = (rnd() - 0.5) * 8.5, z = (rnd() - 0.5) * 7, h = 1 + rnd() * 1.8;
    block(old, 0.85, h, 0.85, std(rnd() > 0.5 ? "#E7D5B0" : "#D8BE92", 0.95), x, h / 2, z);
    block(old, 0.45, h * 0.45, 0.14, std("#6d4a2b", 0.8), x, h * 0.6, z + 0.46);
  }
  // fountain
  const f = put("fountain");
  block(f, 1.4, 0.6, 1.4, std("#8d8a80", 0.9), 0, -0.5, 0);
  city.jet = part(f, new THREE.CylinderGeometry(0.25, 0.55, 13, 16, 1, true),
    new THREE.MeshBasicMaterial({color:0xeaf6ff, transparent:true, opacity:0.55, depthWrite:false, side:THREE.DoubleSide}), 0, 6, 0);
  const drops = new THREE.BufferGeometry();
  city.dropSeed = Array.from({length:500}, () => [rnd(), rnd() * Math.PI * 2, rnd()]);
  drops.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(1500), 3));
  city.drops = new THREE.Points(drops, new THREE.PointsMaterial({color:0xffffff, size:0.45, transparent:true, opacity:0.8, depthWrite:false}));
  city.drops.frustumCulled = false;
  f.add(city.drops);
  // Jeddah Tower
  const tw = put("tower");
  part(tw, new THREE.CylinderGeometry(0.12, 2.4, 26, 3), std("#a9c3d8", 0.12, 0.85), 0, 13, 0);
  part(tw, new THREE.CylinderGeometry(0.05, 0.05, 4, 6), FM.gold, 0, 28, 0);
  block(tw, 4.5, 0.2, 0.2, FM.gold, 1.6, 20, 0);
  // stadium and university
  const sd = put("stadium");
  part(sd, new THREE.TorusGeometry(3.4, 1.0, 12, 40), white, 0, 0.8, 0).rotation.x = Math.PI / 2;
  part(sd, new THREE.CylinderGeometry(2.7, 2.7, 0.2, 40), std("#3f8a4a", 0.9), 0, 0.2, 0);
  const un = put("uni");
  block(un, 9, 0.1, 8, std("#6f9a55", 1), 0, 0.06, 0);
  for (const [x, z, w, d] of [[-2.5,-2,3,2],[2.3,-2.2,3.4,1.6],[-2,2,4,1.8],[2.8,1.8,2,3]]) block(un, w, 1.5, d, white, x, 0.8, z);
  part(un, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), FM.gold, 0, 0.1, 0);

  roads.forEach((p, i) => {
    const walk = walker(p);
    for (let k = 0; k < 9; k++) {
      const m = block(citySet, 0.8, 0.4, 0.45, neon(["#ffffff", "#D39A2A", "#ff5a4d"][k % 3]), 0, 0.35, 0);
      city.cars.push({m, walk, off:(k / 9 + i * 0.13) % 1, back:k % 2});
    }
  });
  const [hx, hz] = cat(...here);
  for (const [k, i] of ["port", "air", "rail", "balad", "uni", "stadium"].map((k, i) => [k, i])) {
    const [x, z] = cat(PLACE[k][1], PLACE[k][2]), len = Math.hypot(x - hx, z - hz);
    const curve = new THREE.QuadraticBezierCurve3(V(hx, 1, hz), V((hx + x) / 2, 5 + len * 0.28, (hz + z) / 2), V(x, 1, z));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.17, 6), neon("#FFB731"));
    const dot = part(citySet, new THREE.SphereGeometry(0.6, 14, 10), neon("#fff1c9"), 0, 0, 0);
    citySet.add(tube);
    city.arcs.push({k, curve, tube, dot, count:tube.geometry.index.count, off:i / 6});
  }
  city.mark = beacon(citySet, hx, hz, 1.5);
  return city;
}
let cityStart = -20;
function cityFrame(t) {
  const c = buildCity();
  const grow = clamp((t - cityStart - 1) / 3, 0, 1);
  for (const a of c.arcs) {
    a.tube.geometry.setDrawRange(0, Math.floor(a.count * grow / 3) * 3);
    a.dot.visible = grow >= 1;
    a.dot.position.copy(a.curve.getPoint((t * 0.22 + a.off) % 1));
  }
  for (const s of c.ships) {
    const u = (s.off + t * 0.022) % 1, p = c.lane.getPoint(u), d = c.lane.getTangent(u);
    s.s.position.copy(p);
    s.s.rotation.y = Math.atan2(-d.z, d.x);
  }
  for (const tr of c.trains) {
    let u = (tr.off + t * 0.07) % 2;
    const back = u > 1;
    if (back) u = 2 - u;
    tr.cars.forEach((g, k) => {
      const q = clamp(u + (back ? 1 : -1) * k * 1.85 / tr.c.getLength(), 0, 1), p = tr.c.getPointAt(q), d = tr.c.getTangentAt(q);
      g.position.set(p.x, 0.75, p.z);
      g.rotation.y = Math.atan2(-d.z, d.x);
    });
  }
  for (const car of c.cars) {
    let u = (car.off + t * 5 / car.walk.total) % 1;
    if (car.back) u = 1 - u;
    const q = car.walk.at(u * car.walk.total);
    car.m.position.set(q.x + Math.sin(q.h) * (car.back ? -0.35 : 0.35), 0.35, q.z + Math.cos(q.h) * (car.back ? -0.35 : 0.35));
    car.m.rotation.y = q.h;
  }
  const u = (t % 9) / 9;                           // take-off along the north runway
  const roll = u < 0.45 ? (u / 0.45) ** 2 * 0.45 : u;
  c.flying.position.set(13 - roll * 48, 0.65 + Math.max(0, u - 0.45) ** 1.6 * 34, -7.5);
  c.flying.rotation.set(0, Math.PI, 0);
  c.flying.rotateZ(u > 0.45 ? 0.2 : 0);
  const pos = c.drops.geometry.attributes.position;
  c.dropSeed.forEach(([s, a, r], i) => {
    const q = (t * 0.5 + s) % 1, rad = q * q * (1 + r * 3);
    pos.setXYZ(i, Math.cos(a) * rad - q * q * 2, 12.5 - q * q * 12 + r, Math.sin(a) * rad);
  });
  pos.needsUpdate = true;
  c.jet.scale.x = c.jet.scale.z = 1 + Math.sin(t * 9) * 0.08;
  c.mark.frame(t);
}

// ---------------- interface -----------------------------------------------------------
document.head.insertAdjacentHTML("beforeend", `<style>
  #areaPanel,#jeddahPanel{width:min(330px,92vw);max-height:calc(100vh - 210px);overflow-y:auto}
  button.city.jd{font-size:12px}
  #arriveBtn{background:linear-gradient(90deg,#D39A2A,#FFD375);color:#101a38;font-weight:700;border-color:#FFD375}
</style>`);
document.body.insertAdjacentHTML("beforeend", `
<div id="areaPanel" class="panel glass"><h3>আমাদের মহল্লা, জেদ্দা</h3><div style="font-size:12.5px">রাস্তাগুলো আসল ম্যাপ থেকে নেওয়া। বাড়িঘর কল্পিত নকশা।</div>
  <div class="chips"><button id="areaDay" class="on">☀ দিন</button><button id="areaNight">☾ রাত</button><button id="areaClose">কাছ থেকে</button><button id="areaWide">উপর থেকে</button><button id="areaSpin">🔄 ঘুরাও</button><button class="close">বন্ধ করুন</button></div>
  <p style="font-size:10.5px;opacity:.65;margin-top:8px" dir="ltr">Streets © OpenStreetMap contributors</p></div>
<div id="jeddahPanel" class="panel glass"><h3>জেদ্দা শহরে আমাদের অবস্থান</h3><div id="jdInfo" style="font-size:13px">জায়গার নামে চাপ দিন।</div><div class="chips" id="jdList"></div>
  <p style="font-size:11px;opacity:.7;margin-top:8px">ম্যাপটি নকশা আকারে। দূরত্ব সরল রেখায় আনুমানিক।</p><div class="chips"><button id="jdAll">পুরো শহর</button><button class="close">বন্ধ করুন</button></div></div>`);
$("netBtn").insertAdjacentHTML("beforebegin", `<button id="arriveBtn">🛬 আকাশ থেকে অফিসে</button><button id="areaBtn">🏘 আমাদের মহল্লা</button><button id="jeddahBtn">⚓ জেদ্দা শহর</button>`);
$("netBtn").textContent = "🗺 সৌদি ম্যাপ";
$("netBtn").classList.remove("gold");
PANELS.push("areaPanel", "jeddahPanel");
for (const id of ["areaPanel", "jeddahPanel"]) document.querySelector("#" + id + " .close").onclick = closePanels;

const aPoint = (x, y, z) => V(x + AREA_X, y, z), cPoint = (x, y, z) => V(x + CITY_X, y, z);
const areaView = wide => {
  const f = buildArea().face, dist = wide ? 150 : 23, up = wide ? 140 : 15;
  glideTo(aPoint(Math.sin(f + 0.45) * dist, up, Math.cos(f + 0.45) * dist), aPoint(0, wide ? 0 : 3.5, 0), 2.4);
};
function openArea() {
  buildArea();
  enterSet("area");
  orbit.maxDistance = 220;
  orbit.maxPolarAngle = 1.45;
  openPanel("areaPanel");
  camera.position.copy(aPoint(40, 210, 190));
  orbit.target.copy(aPoint(0, 0, 0));
  areaStart = clockT;
  areaView(false);
  setNight(areaNight);
}
function setNight(n) {
  areaNight = n;
  setSky(n ? 2 : 0);
  $("areaDay").classList.toggle("on", !n);
  $("areaNight").classList.toggle("on", n);
}
function pickPlace(k) {
  const [name, lat, lon, note] = PLACE[k], [x, z] = cat(lat, lon), near = k === "home" ? 34 : k === "air" || k === "tower" ? 58 : 38;
  glideTo(cPoint(x + near * 0.35, near * 0.78, z + near), cPoint(x, k === "tower" ? 9 : 1.5, z), 1.8);
  const d = Math.hypot((lat - here[0]) * 110.574, (lon - here[1]) * 103.5);
  $("jdInfo").innerHTML = "<b>" + name + "</b><br><span>" + note + "</span>" + (k === "home" ? "" : "<br><span>অফিস থেকে দূরত্ব (কিমি)</span>: ≈ " + Math.round(d));
  [...$("jdList").children].forEach(b => b.classList.toggle("on", b.dataset.k === k));
}
const cityAll = dur => glideTo(cPoint(8, 108, 104), cPoint(-4, 0, 4), dur || 2.2);
function openCity() {
  buildCity();
  enterSet("city");
  orbit.maxDistance = 240;
  orbit.maxPolarAngle = 1.45;
  openPanel("jeddahPanel");
  setSky(0);
  camera.position.copy(cPoint(-30, 230, 190));
  orbit.target.copy(cPoint(0, 0, 0));
  cityStart = clockT;
  cityAll();
}
for (const k in PLACE) {
  const b = document.createElement("button");
  b.textContent = PLACE[k][0];
  b.dataset.k = k;
  b.onclick = () => pickPlace(k);
  $("jdList").appendChild(b);
}
$("areaBtn").onclick = openArea;
$("jeddahBtn").onclick = openCity;
$("areaDay").onclick = () => setNight(false);
$("areaNight").onclick = () => setNight(true);
$("areaClose").onclick = () => areaView(false);
$("areaWide").onclick = () => areaView(true);
$("areaSpin").onclick = e => { orbit.autoRotate = !orbit.autoRotate; e.currentTarget.classList.toggle("on", orbit.autoRotate); };
$("jdAll").onclick = () => cityAll(1.4);
const leaveSetBase = leaveSet;
leaveSet = function () {
  if (setName) { orbit.autoRotate = false; orbit.maxPolarAngle = Math.PI; $("areaSpin").classList.remove("on"); }
  return leaveSetBase();
};

const tag = (text, v, set, onclick, home) => {
  const b = document.createElement("button");
  b.className = "city jd" + (home ? " home" : "");
  b.textContent = text;
  b.onclick = onclick;
  document.body.appendChild(b);
  return {b, v, set};
};
const jdTags = Object.keys(PLACE).map(k => { const [x, z] = cat(PLACE[k][1], PLACE[k][2]); return Object.assign(tag(PLACE[k][0], cPoint(x, k === "home" ? 17 : PLACE[k][4], z), "city", () => pickPlace(k), k === "home"), {k}); });
for (const [text, lat, lon] of [["→ মক্কা", 21.43, 39.335], ["↑ মদিনা", 21.80, 39.215], ["↑ কিং আবদুল্লাহ বন্দর", 21.815, 39.10], ["লোহিত সাগর", 21.62, 39.04]]) {
  const [x, z] = cat(lat, lon);
  jdTags.push(tag(text, cPoint(x, 3, z), "city", () => {}));
}
jdTags.push(tag("NOVARISE অফিস", aPoint(0, 10.5, 0), "area", () => areaView(false), true));
jdTags.push(tag("মুআবিয়া আস-সুলামি সড়ক", aPoint(11, 1, 4), "area", () => {}));

// ---------------- film: from above the city, down to the quarter, through the door
let filmArea = false, filmCity = false;
const mix3 = (list, t) => {                       // [time, position, target]
  let i = 1;
  while (i < list.length - 1 && t > list[i][0]) i++;
  const [t0, p0, q0] = list[i - 1], [t1, p1, q1] = list[i];
  let u = clamp((t - t0) / (t1 - t0), 0, 1);
  u = u * u * (3 - 2 * u);
  return [p0.map((v, k) => v + (p1[k] - v) * u), q0.map((v, k) => v + (q1[k] - v) * u)];
};
STORIES.arrive = {name:"আকাশ থেকে আমাদের অফিসে", icon:"🛬", clear:12.5, dur:27,
  lines:[[0.6,8.4,"জেদ্দা","লোহিত সাগরের তীরে আমাদের শহর"],[9.4,17.4,"আল-আজওয়াদ","আমাদের মহল্লা"],[19,26.6,"স্বাগতম","NOVARISE LOGISTICS"]],
  frame(t, dt, k) {
    if (t < 9) {
      filmCity = true;
      if (cityStart > clockT - t || cityStart < clockT - t - 1) cityStart = clockT - t;
      cityFrame(clockT);
      const [hx, hz] = cat(...here);
      const [p, q] = mix3([[0,[-120,150,150],[-20,0,10]],[4.5,[-30,95,110],[0,0,0]],[9,[hx+4,22,hz+24],[hx,3,hz]]], t);
      lookFrom(cPoint(...p), cPoint(...q));
    } else if (t < 18) {
      filmArea = true;
      if (areaStart < clockT - (t - 9) - 1) areaStart = clockT - (t - 9);
      areaFrame(clockT);
      const f = buildArea().face, ring = (a, d, h) => [Math.sin(f + a) * d, h, Math.cos(f + a) * d];
      const [p, q] = mix3([[9,ring(-1.3,120,130),[0,0,0]],[13.5,ring(-0.4,52,34),[0,2,0]],[18,ring(0.1,15,5),[0,2.4,0]]], t);
      lookFrom(aPoint(...p), aPoint(...q));
    } else {
      const [p, q] = mix3([[18,[-11,6.5,19],[0,2.8,0]],[22,[0,1.9,6.5],[0,1.6,-2]],[24.5,[0.05,1.65,0.6],[-0.2,1.4,-6]],[27,[0.2,1.65,-2.4],[-0.4,1.3,-6.6]]], t);
      officeSeats(t, dt, k, false);
      lookFrom(V(...p), V(...q));
    }
  }};
{
  const b = document.createElement("button");
  b.innerHTML = "<span>🛬</span>আকাশ থেকে আমাদের অফিসে<i>২৭ সে.</i>";
  b.onclick = () => { showStories(false); startStory("arrive"); };
  $("storyList").prepend(b);
}
$("arriveBtn").onclick = () => startStory("arrive");
const stopStoryJd = stopStory;
stopStory = function (stay) { filmArea = filmCity = false; return stopStoryJd(stay); };

const extraFrameJd = extraFrame;
extraFrame = function (dt, t) {
  filmArea = filmCity = false;
  extraFrameJd(dt, t);
  const onArea = setName === "area" || filmArea, onCity = setName === "city" || filmCity;
  areaSet.visible = onArea;
  citySet.visible = onCity;
  if (onArea || onCity) {
    scene.fog.near = 4000; scene.fog.far = 5000;
    scene.background.set(onCity ? "#0d2c4a" : areaNight && setName ? "#0b1430" : "#9CC3E6").convertSRGBToLinear();
  }
  if (setName === "area") areaFrame(clockT);
  if (setName === "city") cityFrame(clockT);
  for (const c of jdTags) {
    const s = screenXY(c.v);
    const crowd = c.set === "city" && camera.position.y > 85 && c.k && !["home", "port", "air", "rail", "fountain", "tower"].includes(c.k);
    place(c.b, s, setName === c.set && s.ok && !crowd);
  }
};

// ---------------- words in the other two languages
`
আকাশ থেকে আমাদের অফিসে|From the sky to our office|من السماء إلى مكتبنا
🛬 আকাশ থেকে অফিসে|🛬 Sky to office|🛬 من السماء للمكتب
🏘 আমাদের মহল্লা|🏘 Our neighbourhood|🏘 حيّنا
⚓ জেদ্দা শহর|⚓ Jeddah city|⚓ مدينة جدة
🗺 সৌদি ম্যাপ|🗺 Saudi map|🗺 خريطة المملكة
২৭ সে.|27 s|27 ث
জেদ্দা|Jeddah|جدة
লোহিত সাগরের তীরে আমাদের শহর|Our city on the Red Sea|مدينتنا على البحر الأحمر
আল-আজওয়াদ|Al Ajwad|الأجواد
আমাদের মহল্লা|Our neighbourhood|حيّنا
স্বাগতম|Welcome|أهلاً وسهلاً
আমাদের মহল্লা, জেদ্দা|Our neighbourhood, Jeddah|حيّنا في جدة
রাস্তাগুলো আসল ম্যাপ থেকে নেওয়া। বাড়িঘর কল্পিত নকশা।|Streets are from the real map. Houses are illustrative.|الشوارع من الخريطة الحقيقية، والمباني تصوّرية.
☀ দিন|☀ Day|☀ نهار
☾ রাত|☾ Night|☾ ليل
কাছ থেকে|Close up|عن قرب
উপর থেকে|From above|من الأعلى
🔄 ঘুরাও|🔄 Rotate|🔄 تدوير
বন্ধ করুন|Close|إغلاق
জেদ্দা শহরে আমাদের অবস্থান|Where we are in Jeddah|موقعنا في جدة
জায়গার নামে চাপ দিন।|Tap a place name.|اضغط على اسم المكان.
ম্যাপটি নকশা আকারে। দূরত্ব সরল রেখায় আনুমানিক।|Schematic map. Distances are straight-line estimates.|خريطة تخطيطية، والمسافات تقريبية بخط مستقيم.
পুরো শহর|Whole city|المدينة كاملة
অফিস থেকে দূরত্ব (কিমি)|Distance from office (km)|المسافة من المكتب (كم)
NOVARISE অফিস|NOVARISE office|مكتب نوفارايز
আল-আজওয়াদ, হারমালা বিন আল-ওয়ালিদ রোড|Al Ajwad, Harmalah Bin Al Waleed St|الأجواد، شارع حرملة بن الوليد
জেদ্দা ইসলামিক বন্দর|Jeddah Islamic Port|ميناء جدة الإسلامي
দেশের প্রধান সমুদ্রবন্দর, কন্টেইনার আসে এখানে|The Kingdom's main seaport, where containers arrive|ميناء المملكة الرئيسي لوصول الحاويات
কিং আবদুলআজিজ বিমানবন্দর|King Abdulaziz Airport|مطار الملك عبدالعزيز
আকাশপথের মাল ও যাত্রী|Air cargo and passengers|الشحن الجوي والمسافرون
হারামাইন রেলস্টেশন|Haramain railway station|محطة قطار الحرمين
মক্কা ও মদিনার দ্রুতগতির ট্রেন|High-speed trains to Makkah and Madinah|قطار سريع إلى مكة والمدينة
আল-বালাদ (পুরোনো শহর)|Al-Balad (old town)|البلد (جدة التاريخية)
ঐতিহাসিক বাজার এলাকা|Historic market district|منطقة الأسواق التاريخية
কিং ফাহাদ ফোয়ারা|King Fahd Fountain|نافورة الملك فهد
সমুদ্রের বুকে বিখ্যাত ফোয়ারা|The famous fountain in the sea|النافورة الشهيرة في البحر
জেদ্দা টাওয়ার|Jeddah Tower|برج جدة
নির্মাণাধীন আকাশচুম্বী ভবন|Skyscraper under construction|ناطحة سحاب قيد الإنشاء
কিং আবদুল্লাহ স্পোর্টস সিটি|King Abdullah Sports City|مدينة الملك عبدالله الرياضية
বড় স্টেডিয়াম|Major stadium|ملعب كبير
কিং আবদুলআজিজ বিশ্ববিদ্যালয়|King Abdulaziz University|جامعة الملك عبدالعزيز
বিশ্ববিদ্যালয় এলাকা|University district|منطقة الجامعة
→ মক্কা|→ Makkah|→ مكة
↑ মদিনা|↑ Madinah|↑ المدينة
↑ কিং আবদুল্লাহ বন্দর|↑ King Abdullah Port|↑ ميناء الملك عبدالله
লোহিত সাগর|Red Sea|البحر الأحمر
মুআবিয়া আস-সুলামি সড়ক|Muawiyah As-Sulami St|شارع معاوية السلمي
`.trim().split("\n").forEach(row => { const [bn, en, ar] = row.split("|"); DICT.set(bn, [en, ar]); });
if (typeof lang !== "undefined" && lang !== "bn") translateNode(document.body);

// ---------------- screenshot hooks
setTimeout(function wait() {
  if (!$("swatches").children.length) return setTimeout(wait, 150);
  const set = hash.get("set"), pick = hash.get("place");
  if (set === "area" || set === "areanight" || set === "areawide") {
    openArea(); if (set === "areanight") setNight(true); if (set === "areawide") areaView(true);
    glide.dur = 0.01; areaStart = -20;
  }
  if (set === "city") { openCity(); if (pick) pickPlace(pick); glide.dur = 0.01; cityStart = -20; }
}, 350);

// =====================================================================================
//  One tidy website-style header: the same buttons, grouped into menus
// =====================================================================================
document.head.insertAdjacentHTML("beforeend", `<style>
  header{left:0;right:0;top:0;height:62px;border-radius:0;border-width:0 0 1px;padding:0 18px;gap:14px;z-index:6;background:#101b3cf2}
  header>svg{width:138px;flex:none}
  header>span{display:none}
  #menu{display:flex;align-items:center;gap:2px;margin-left:14px}
  #side{display:flex;align-items:center;gap:8px;margin-left:auto}
  .menu{position:relative}
  .menu>button{border-color:transparent;border-radius:8px;padding:9px 13px;font-size:13.5px;white-space:nowrap}
  .menu>button::after{content:"▾";font-size:9px;margin-left:6px;opacity:.6}
  .menu>button:hover,.menu.open>button{background:#ffffff12;border-color:transparent;color:#FFD98F}
  .drop{position:absolute;left:0;top:calc(100% + 8px);min-width:216px;padding:6px;border-radius:12px;display:none;flex-direction:column;gap:1px;background:#101b3cfa}
  .menu.open .drop{display:flex}
  .drop button{text-align:start;border-color:transparent;border-radius:8px;padding:8px 12px;font-size:13px;white-space:nowrap;width:100%}
  .drop button:hover{background:#ffffff12;border-color:transparent}
  .drop button.on{background:#D39A2A26;border-color:#D39A2A66;color:#FFE2A6}
  .drop button.gold{color:var(--ivory)}
  .drop .seg{display:flex;margin:3px 2px}.drop .seg button{text-align:center;padding:5px 6px;flex:1}
  .drop hr{border:0;border-top:1px solid #ffffff1f;margin:4px 6px}
  #side #soundBtn{padding:7px 11px;font-size:12px;white-space:nowrap}
  #side .seg button{padding:4px 9px;font-size:12px}
  #side #arriveBtn{border-radius:8px;padding:9px 15px;font-size:13px;white-space:nowrap}
  #tools,#master,#moreBtn,#more{display:none!important}
  #intro{z-index:8}
  .panel{top:74px!important;max-height:calc(100vh - 160px)!important}
  #mapbox{top:76px}
  #stopFilm{position:fixed;right:16px;top:14px;z-index:7;display:none;background:var(--gold);color:#101a38;border-color:var(--gold);font-weight:600}
  .film #stopFilm,.tour #stopFilm{display:block}
  .film header,.tour header,.clean header{display:none!important}
  @media (max-width:1180px){#menu{margin-left:0}.menu>button{padding:8px 8px;font-size:12.5px}#side #soundBtn{display:none}header>svg{width:112px}header{padding:0 10px;gap:8px}}
  @media (max-width:900px){header{height:auto;flex-wrap:wrap;padding:8px 8px 6px;row-gap:6px}#menu{order:3;width:100%;justify-content:space-between}
    #side #arriveBtn{padding:7px 10px;font-size:12px}.menu{position:static}.drop{left:8px;right:8px;top:100%}.panel{top:108px!important}}
</style>`);
{
  const bar = document.querySelector("header");
  bar.insertAdjacentHTML("beforeend", `<div id="menu"></div><div id="side"></div>`);
  const MENUS = [
    ["অফিস দেখুন", ["storyBtn", "tourBtn", "lapBtn", "-", "droneBtn", "driveBtn", "partyBtn"]],
    ["অবস্থান", ["areaBtn", "jeddahBtn", "netBtn", "-", "whereBtn"]],
    ["সেবা", ["shopBtn", "trackBtn", "quoteBtn", "-", "kitBtn"]],
    ["সাজসজ্জা", ["colorBtn", "sky", "peopleBtn", "lampBtn", "buildBtn", "measureBtn"]],
    ["সেটিংস", ["rainBtn", "carBtn", "labelBtn", "spinBtn", "infoBtn", "-", "shotBtn", "fullBtn", "hqBtn"]],
  ];
  const sky = document.querySelector("#tools .seg");
  $("shotBtn").textContent = "📷 ছবি সেভ";
  $("fullBtn").textContent = "⛶ পুরো পর্দা";
  $("hqBtn").textContent = "✨ HD মান";
  const menus = MENUS.map(([title, ids]) => {
    const m = document.createElement("div");
    m.className = "menu";
    m.innerHTML = "<button>" + title + "</button><div class='drop glass'></div>";
    const drop = m.lastChild;
    for (const id of ids) drop.appendChild(id === "-" ? document.createElement("hr") : id === "sky" ? sky : $(id));
    m.firstChild.onclick = e => {
      e.stopPropagation();
      const open = !m.classList.contains("open");
      menus.forEach(x => x.classList.remove("open"));
      if (open) { closePanels(); m.classList.add("open"); }
    };
    drop.addEventListener("click", e => {
      e.stopPropagation();
      if (e.target.closest("button") && !e.target.closest(".seg")) m.classList.remove("open");
    });
    $("menu").appendChild(m);
    return m;
  });
  addEventListener("pointerdown", e => { if (!e.target.closest(".menu")) menus.forEach(x => x.classList.remove("open")); });
  $("side").append($("soundBtn"), document.querySelector("#master .seg"), $("arriveBtn"));
  document.body.insertAdjacentHTML("beforeend", `<button id="stopFilm">■ থামাও</button>`);
  $("stopFilm").onclick = () => story ? stopStory() : go(current);
}
`
অফিস দেখুন|Explore office|جولة المكتب
অবস্থান|Location|الموقع
সেবা|Services|الخدمات
সাজসজ্জা|Design|التصميم
সেটিংস|Settings|الإعدادات
📷 ছবি সেভ|📷 Save photo|📷 حفظ صورة
⛶ পুরো পর্দা|⛶ Full screen|⛶ ملء الشاشة
✨ HD মান|✨ HD quality|✨ دقة عالية
■ থামাও|■ Stop|■ إيقاف
`.trim().split("\n").forEach(row => { const [bn, en, ar] = row.split("|"); DICT.set(bn, [en, ar]); });
if (hash.has("menu")) setTimeout(() => document.querySelectorAll(".menu>button")[+hash.get("menu")].click(), 2500);

// ---------------- never stutter: if this device cannot keep up, drop to the lighter quality by itself
if (!location.hash) {
  let frames = 0, since = 0, checked = 0;
  const watch = stamp => {
    if (document.hidden || $("intro")) { since = 0; return requestAnimationFrame(watch); }
    if (!since) { since = stamp; frames = 0; }
    frames++;
    if (stamp - since > 3000) {
      const fps = frames * 1000 / (stamp - since);
      since = 0;
      checked++;
      if (fps < 27 && hq) { $("hqBtn").click(); renderer.setPixelRatio(1); resize(); hint("মসৃণ চলার জন্য হালকা মান চালু হলো"); return; }
    }
    if (checked < 6) requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}
DICT.set("মসৃণ চলার জন্য হালকা মান চালু হলো", ["Switched to light quality to keep it smooth", "تم تفعيل الجودة الخفيفة لعرض أكثر سلاسة"]);

const failed = err => $("intro").querySelector(".go").textContent = "লোড হয়নি, পেজটি আবার খুলুন: " + err.message;
grab(MODEL).then(buf => new THREE.GLTFLoader().parse(buf, "", async gltf => {
  unpack(gltf);
  const meshes = [];
  gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  scene.add(gltf.scene);
  door = new THREE.Group();
  door.position.set(-0.49, 0, 0);
  scene.add(door);
  for (const o of meshes) {
    let n = o, name = "";
    while (n && !name) { if (n.name.startsWith("G-")) name = n.name; n = n.parent; }
    const [g, tag] = (name.split("-")[1] || "Furniture").split("~");
    o.userData.tag = tag;
    (groups[g] ||= []).push(o);
    const m = o.material, mn = m.name || "";
    mats[mn] = m;
    m.envMapIntensity = /gold/i.test(mn) ? 0.9 : /Car|Window|Shop glass/.test(mn) ? 0.8 : /Navy|Black|tile/i.test(mn) ? 0.35 : 0.22;
    const glow = /LED|Halo|Screen|Downlight|Lamp/i.test(mn);
    if (/Glass$|^Glass|Frost|Halo|Decal/i.test(mn) && !/Shop|Window/.test(mn)) {
      m.transparent = true;
      m.depthWrite = false;
      if (/Decal/.test(mn)) { m.alphaTest = 0.02; o.renderOrder = 2; }
    } else {
      o.castShadow = !glow && g !== "Ceiling" && !/Sand ground|Road|Sidewalk/.test(mn);
      o.receiveShadow = !glow;
    }
    if (/Halo/.test(mn)) { m.blending = THREE.AdditiveBlending; m.emissiveIntensity = 0.4; m.opacity = 0.75; }
    if (m.map) m.map.anisotropy = 8;
    if (g === "Door") door.attach(o);
  }
  const indoor = new Set();
  for (const g in groups) if (!/Exterior|Street|Mover/.test(g)) groups[g].forEach(o => indoor.add(o.material));
  for (const g of ["Exterior", "Street", "Mover", "VanMover"]) (groups[g] || []).forEach(o => { if (!indoor.has(o.material)) outdoor.set(o.material, o.material.envMapIntensity); });
  buildTraffic();
  prepareNight();
  scene.add(tv);
  window.officeMats = Object.keys(mats);

  resize();
  setSky(clamp(parseInt(hash.get("sky")) || 0, 0, 2));
  skyFrame(1);
  syncEncoding();
  $("hqBtn").classList.toggle("on", hq);
  await extraLoad(...window.templates);
  go(Math.min(VIEWS.length - 1, parseInt(hash.get("v")) || 0));
  await warmUp();
  renderer.shadowMap.needsUpdate = true;
  frame();

  const intro = $("intro"), enter = tour => {
    droning = false;
    document.body.classList.remove("clean");
    go(0);
    intro.style.opacity = 0;
    setTimeout(() => intro.remove(), 950);
    if (tour) startTour();
  };
  if (hash.has("v") || hash.has("t") || hash.has("s")) {
    intro.remove();
    if (hash.has("np")) setPeople(false);
    if (hash.has("s")) { startStory(hash.get("st")); const upto = parseFloat(hash.get("s")); for (let k = 0; k < upto * 20; k++) { storyFrame(0.05); if (story && (story.id || story.t > 7.5)) driveFrame(0); } }
    if (hash.has("cam")) { const c = hash.get("cam").split(",").map(Number); fly = null; mode = "cam"; camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); }
    if (hash.has("lap")) openLap(false);
    if (hash.has("theme")) setDesign(THEMES[+hash.get("theme")][1]);
    if (hash.has("more")) $("moreBtn").click();
    if (hash.has("drive")) $("driveBtn").click();
    if (hash.has("rain")) $("rainBtn").click();
    if (hash.has("t")) { startTour(); tourT = parseFloat(hash.get("t")); }
    if (hash.has("m")) $("measureBtn").click();
    if (hash.has("c")) $("colorBtn").click();
    if (hash.has("stories")) showStories(true);
    if (hash.has("wall")) { design.wall = hash.get("wall"); applyDesign(design); markDesign(); }
    if (hash.has("off")) { $("lampBtn").click(); lampLevel = 0.2; }
    if (hash.has("party")) { $("partyBtn").click(); skyFrame(1); for (let i = 0; i < 5; i++) { burst(); nightFrame(0.35, 0); } }
    if (hash.has("b")) { startBuild(); build.t = parseFloat(hash.get("b")); }
    return;
  }
  intro.classList.add("clear");
  droning = true;
  document.body.classList.add("clean");
  const box = intro.querySelector(".go");
  box.innerHTML = "<button class='on'>🎬 গল্পটা দেখুন</button><button>▶ ট্যুর</button><button>নিজে ঘুরে দেখুন</button>";
  box.children[0].onclick = () => { enter(false); showStories(true); };
  box.children[1].onclick = () => enter(true);
  box.children[2].onclick = () => enter(false);
}, failed), failed);