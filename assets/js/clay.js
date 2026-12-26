// clay.js: gedruckte Tasse zum Verformen (Projektseite "From Gesture to Object", Abschnitt "Try it").
//
// Jede Schicht ist ein eigener, runder Tonstrang. Die Knöpfe wählen eine der drei Gesten aus dem Projekt:
// Faust drückt den Ton nach innen, Zeigefinger lässt ihn stehen, offene Hand zieht ihn nach außen.
// Ton federt nicht: Der Eindruck bleibt, und die Stränge lösen sich dort zu Schlaufen.
// Nach 6 Sekunden ohne Berührung wird von unten neu gedruckt.
//
// Aufbau: Eine kleine Karte (Schichten mal Stützpunkte) merkt sich, wie weit der Ton verschoben ist.
// step() verändert die Karte, draw() schickt sie an die Grafikkarte (WebGL, ohne Bibliothek).
// Ohne WebGL bleibt das Standbild stehen, Anleitung und Knöpfe bleiben dann verborgen.
// Bei reduzierter Bewegung steht die Tasse still und fertig da und reagiert nur auf Berührung.
import { tilt } from "./pointer.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Stellschrauben ----------
const LAYERS = 56, H = 2.05;                          // Schichten und Höhe der Tasse (Radius = 1)
const EYE = [0, 3.1, 7.9], LOOK = [0, -0.05, 0], FOV = 0.345;   // Kamera: Ort, Blickpunkt, Öffnungswinkel
const IN = -0.19, OUT = 0.2;                          // wie weit Faust und offene Hand den Ton verschieben
const REACH_L = 3.4, REACH_A = 6.2;                   // Größe des Fingers in Schichten und Stützpunkten
const PRINT_SPEED = 21, REPRINT_SPEED = 15;           // Schichten pro Sekunde
const REST = 6;                                       // Sekunden bis zum neuen Druck
const TEX = 64, AROUND = 128;                         // Größe der Karte: Schichten, Stützpunkte je Runde

const box = document.querySelector(".clay");
if (box) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (gl && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) start(box, canvas, gl);
}

function start(box, canvas, gl) {
  // ---------- Zeichenprogramm ----------
  const F = (v) => Number(v).toFixed(5);
  const vertex = `precision highp float;
    attribute vec2 at; uniform sampler2D clay; uniform float layer, turn, aspect; uniform vec3 eye; uniform mat3 view; uniform float zoom;
    varying vec3 n, p; varying float nose, dent, round;
    const float A = ${AROUND}.; const float L = ${LAYERS}.; const float H = ${F(H)};
    vec2 field(float a, float l){                       // Verschiebung und Lockerung an einer Stelle der Karte
      float x = fract(a)*A, f = fract(x); l = (clamp(l,0.,L-1.)+.5)/${TEX}.;
      vec4 s = texture2D(clay, vec2((floor(x)+.5)/A, l)), t = texture2D(clay, vec2((mod(floor(x)+1.,A)+.5)/A, l));
      vec2 c = mix(vec2(s.r*255.*256.+s.g*255., s.b*255.*256.+s.a*255.), vec2(t.r*255.*256.+t.g*255., t.b*255.*256.+t.a*255.), f)/65535.;
      return vec2(c.x*2.-1., c.y); }
    vec3 place(float a, float phi, float l, out vec2 c){
      vec2 v = field(a, l); float th = (a-.5)*6.2831853, top = step(L-1.5, l);
      float s = th*24. + l*2.25, wave = sin(s), k = v.y*(1.-top);
      float wobble = .0045*sin(th*3.+l*.7) + .003*sin(th*7.-l*1.9) + .0035*sin(l*12.9898);
      float r = 1. + v.x + wobble + k*(.03+.05*wave);
      float b = mix(H/L*.56*(1.+k), .062, top), w = mix(.085, .1, top);          // die oberste Schicht ist die dicke Lippe
      float y = -H*.5 + (l+.5)*H/L + k*.022*cos(s+.5) - max(v.x,0.)*.16 + top*.022;
      c = vec2(cos(phi), sin(phi));
      float rr = r - w + sign(c.x)*(w-b) + b*c.x;
      return vec3(sin(th)*rr, y + b*c.y, cos(th)*rr); }
    void main(){
      float a = at.x, phi = at.y*6.2831853; vec2 c, z; vec3 q = place(a, phi, layer, c);
      vec3 q2 = place(a+.004, phi, layer, z), around = normalize(q2-q);
      float th = (a-.5)*6.2831853; vec3 radial = vec3(sin(th),0.,cos(th));
      float slope = (field(a,layer+1.5).x-field(a,layer-1.5).x)/(3.*H/L);
      vec3 m = normalize(radial*c.x + vec3(0.,c.y,0.) - vec3(0.,slope*.55*max(c.x,0.),0.));
      m = normalize(m - around*dot(m,around));
      float ct = cos(turn), st = sin(turn); mat3 R = mat3(ct,0.,-st, 0.,1.,0., st,0.,ct);
      n = R*m; p = R*q; dent = field(a, layer).x; nose = c.x; round = a;
      vec3 e = view*(p-eye); gl_Position = vec4(e.xy*zoom/vec2(aspect,1.), (-e.z-4.)/8.*(-e.z)*2.-(-e.z), -e.z); }`;
  const fragment = `precision highp float; varying vec3 n, p; varying float nose, dent, round;
    uniform vec3 eye; uniform float part, fresh;
    float hash(vec3 q){ return fract(sin(dot(q, vec3(12.9898,78.233,37.719)))*43758.5453); }
    float noise(vec3 q){ vec3 i = floor(q), f = fract(q); f = f*f*(3.-2.*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main(){
      if (round > part) discard;                                                                 // hier ist noch nicht gedruckt
      float grain = noise(p*46.)*.6 + noise(p*110.)*.4;
      vec3 m = normalize(n + (vec3(noise(p*60.),noise(p*60.+9.),noise(p*60.+21.))-.5)*.16), v = normalize(eye-p);
      vec3 c = vec3(.745,.678,.592)*(.92+.13*grain); c = c*c;                                    // Tonfarbe, linear gerechnet
      vec3 key = normalize(vec3(-.62,.62,.72)), rim = normalize(vec3(.9,.35,.1));
      float d = max(0.,(dot(m,key)+.22)/1.22), sky = .5+.5*m.y;
      float seam = mix(.34, 1., smoothstep(-.05,.85,nose));                                      // Fuge zwischen zwei Strängen
      float inside = nose < 0. ? .16 + .62*exp(-(${F(H / 2)}-p.y)*2.1) : 1.;                     // innen wird es nach unten dunkel
      float hollow = clamp(1.+dent*1.9, .42, 1.08);
      vec3 light = vec3(1.,.965,.91)*d*1.26 + vec3(.80,.87,1.)*sky*.36 + vec3(.95,.97,1.)*max(0.,dot(m,rim))*.22 + .09;
      vec3 o = c*light*(nose<0. ? 1. : seam)*inside*hollow;
      o += vec3(1.,.98,.95)*pow(max(0.,dot(m,normalize(key+v))),22.)*(.035+.16*fresh)*(nose<0.?.0:1.);   // frischer Ton glänzt feucht
      gl_FragColor = vec4(pow(clamp(o,0.,1.), vec3(.5)), 1.); }`;
  const compile = (type, code) => {
    const shader = gl.createShader(type); gl.shaderSource(shader, code); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u = Object.fromEntries(["clay", "layer", "turn", "aspect", "eye", "view", "zoom", "part", "fresh"].map((name) => [name, gl.getUniformLocation(program, name)]));

  // Netz eines Strangs: einmal herum, im Querschnitt rund. Es wird für jede Schicht wiederverwendet.
  const S = innerWidth < 900 ? 200 : 320, C = 12, points = [], faces = [];
  for (let i = 0; i <= S; i++) for (let j = 0; j <= C; j++) points.push(i / S, j / C);
  for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) { const k = i * (C + 1) + j; faces.push(k, k + 1, k + C + 1, k + 1, k + C + 2, k + C + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
  const slot = gl.getAttribLocation(program, "at"); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  gl.uniform1i(u.clay, 0); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

  // Kamera
  const sub = (a, b) => a.map((v, i) => v - b[i]), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const back = unit(sub(EYE, LOOK)), right = unit(cross([0, 1, 0], back)), up = cross(back, right), zoom = 1 / Math.tan(FOV / 2);
  gl.uniformMatrix3fv(u.view, false, [right[0], up[0], back[0], right[1], up[1], back[1], right[2], up[2], back[2]]);
  gl.uniform3fv(u.eye, EYE); gl.uniform1f(u.zoom, zoom);

  // ---------- Zustand ----------
  const shape = new Float32Array(TEX * AROUND), loose = new Float32Array(TEX * AROUND), bytes = new Uint8Array(TEX * AROUND * 4).fill(128);
  // Manche Schichten geben leichter nach als andere. So entstehen Bänder wie bei den echten Tassen.
  const soft = Array.from({ length: LAYERS }, (_, l) => 0.62 + 0.38 * Math.sin(l * 0.62 + 0.8) + 0.16 * Math.sin(l * 2.7));
  let built = calm ? LAYERS : 0, turn = 0, wet = 1, idle = 0, touched = false, healing = -1, seen = false, clock = 0, lost = false;

  // ---------- Bedienung ----------
  const figure = box.closest(".try"), hint = document.querySelector(".try__hint");
  const buttons = [...figure.querySelectorAll("[data-gesture]")], hand = { x: 0, y: 0, on: false };
  let gesture = "fist", keys = 0;
  for (const button of buttons) button.addEventListener("click", (event) => {
    gesture = button.dataset.gesture;
    for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
    if (event.detail === 0) keys = 0.9;               // mit der Tastatur gewählt: die Geste einmal vorn in der Mitte ausführen
  });
  const move = (event) => { hand.x = event.clientX; hand.y = event.clientY; hand.on = true; };
  const release = () => { hand.on = false; };
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerdown", move);
  box.addEventListener("pointerleave", release);
  box.addEventListener("pointercancel", release);
  addEventListener("pointerup", (event) => { if (event.pointerType !== "mouse") release(); });

  function hit() {                                    // Wo auf der Tasse liegt der Finger?
    const r = canvas.getBoundingClientRect();
    const x = ((hand.x - r.left) / r.width * 2 - 1) * r.width / r.height / zoom, y = (1 - (hand.y - r.top) / r.height * 2) / zoom;
    const ray = right.map((v, i) => v * x + up[i] * y - back[i]);
    const a = ray[0] ** 2 + ray[2] ** 2, b = 2 * (EYE[0] * ray[0] + EYE[2] * ray[2]), c = EYE[0] ** 2 + EYE[2] ** 2 - 1, q = b * b - 4 * a * c;
    if (q < 0) return null;
    const t = (-b - Math.sqrt(q)) / (2 * a), height = EYE[1] + ray[1] * t;
    if (Math.abs(height) > H / 2) return null;
    const angle = Math.atan2(EYE[0] + ray[0] * t, EYE[2] + ray[2] * t) - turn;
    return { a: (((angle / (Math.PI * 2) + 0.5) % 1) + 1) % 1 * AROUND, l: (height + H / 2) / H * LAYERS - 0.5 };
  }

  function press(at, dt) {
    if (gesture === "finger") return;                 // Zeigefinger: Die Bahn bleibt, wo sie ist
    const depth = gesture === "palm" ? OUT : IN;
    for (let l = Math.max(0, Math.floor(at.l - 11)); l < Math.min(LAYERS, at.l + 11); l++) for (let i = -20; i <= 20; i++) {
      const k = l * AROUND + (Math.floor(at.a) + i + AROUND) % AROUND, dl = l - at.l, da = i - (at.a % 1);
      const near = Math.exp(-(dl * dl) / (2 * REACH_L * REACH_L) - (da * da) / (2 * REACH_A * REACH_A));
      const wide = Math.exp(-(dl * dl) / 72 - (da * da) / 220);
      const goal = depth * near * soft[l] - depth * 0.2 * Math.max(0, wide - near);      // verdrängter Ton wölbt sich am Rand auf
      const deeper = Math.sign(goal) === Math.sign(shape[k]) ? Math.abs(goal) > Math.abs(shape[k]) : near > 0.12 || Math.abs(goal) > 0.004;
      if (deeper) shape[k] += (goal - shape[k]) * Math.min(1, dt * 5.5 * (0.15 + near));
      loose[k] = Math.min(1, loose[k] + near * near * soft[l] * soft[l] * dt * 1.5);
    }
  }

  // ---------- Ein Bild weiter ----------
  function step(dt) {
    clock += dt;
    if (!calm) turn += (tilt.x * -0.3 + Math.sin(clock * 0.45) * 0.09 - turn) * Math.min(1, dt * (hand.on ? 0.9 : 2.2));
    if (built < LAYERS) built = Math.min(LAYERS, built + dt * PRINT_SPEED);
    let at = null;
    if (built >= LAYERS) {
      if (hand.on) at = hit();
      else if (keys > 0) { keys -= dt; at = { a: (0.5 - turn / (Math.PI * 2)) * AROUND, l: LAYERS * 0.55 }; }
    }
    if (at) { press(at, dt); idle = 0; touched = true; healing = -1; wet = Math.min(1, wet + dt * 2); }
    else { idle += dt; if (built >= LAYERS) wet = Math.max(0, wet - dt * 0.25); }
    if (touched && idle > REST && !calm) { healing = 0; touched = false; }
    if (healing >= 0) {                               // neu drucken, Schicht für Schicht von unten
      healing += dt * REPRINT_SPEED; wet = Math.min(1, wet + dt);
      const fade = Math.exp(-dt * 7);
      for (let k = 0; k < Math.min(LAYERS, Math.ceil(healing)) * AROUND; k++) { shape[k] *= fade; loose[k] *= fade; }
      if (healing > LAYERS + 14) { shape.fill(0); loose.fill(0); healing = -1; }
    }
  }

  function draw() {
    for (let k = 0; k < LAYERS * AROUND; k++) {
      const a = Math.round((Math.max(-1, Math.min(1, shape[k])) + 1) / 2 * 65535), b = Math.round(loose[k] * 65535);
      bytes[k * 4] = a >> 8; bytes[k * 4 + 1] = a & 255; bytes[k * 4 + 2] = b >> 8; bytes[k * 4 + 3] = b & 255;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, AROUND, TEX, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.uniform1f(u.turn, turn); gl.uniform1f(u.aspect, canvas.width / canvas.height); gl.uniform1f(u.fresh, wet);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (let l = 0; l < Math.ceil(built); l++) {
      gl.uniform1f(u.layer, l); gl.uniform1f(u.part, Math.min(1, built - l));
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    }
    box.style.setProperty("--shadow", Math.min(1, built / 12));
  }

  // ---------- Los ----------
  const still = box.querySelector("img");
  const show = (ready) => {                           // Tasse und Bedienung zeigen oder zurück zum Standbild
    canvas.hidden = !ready; still.style.opacity = ready ? 0 : 1; if (hint) hint.hidden = !ready; figure.querySelector(".try__set").hidden = !ready;
  };
  canvas.setAttribute("aria-hidden", "true"); box.append(canvas); show(true);
  canvas.addEventListener("webglcontextlost", () => { lost = true; show(false); });
  const size = () => {
    const d = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(canvas.offsetWidth * d)); canvas.height = Math.max(1, Math.round(canvas.offsetHeight * d));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  new ResizeObserver(size).observe(box); size();

  let before = 0;
  function frame(now) {
    if (!seen || lost) return;                        // außerhalb des Bildschirms steht alles still
    step(Math.min(0.04, Math.max(0, (now - before) / 1000))); draw(); before = now;
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(([entry]) => {
    const was = seen; seen = entry.isIntersecting;
    if (seen && !was) requestAnimationFrame((now) => { before = now; frame(now); });
  }).observe(box);
}
