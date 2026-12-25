/* Çözüm sayfalarının 3B sahneleri (three.js).
   Sahne <body data-scene="..."> ile seçilir, .stage öğesinin olduğu yere hizalanır.
   Etiketler HTML'dedir (.labels span), sırası sahnedeki anchors dizisiyle aynıdır. */
(async function () {
  'use strict';
  const kind = document.body.dataset.scene, stage = document.querySelector('.stage'), canvas = document.getElementById('scene');
  if (!kind || !stage || !canvas) return;
  let THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, renderer;
  try {
    [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three'), import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { document.body.classList.add('no-3d'); return; }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth < 980;
  const DPR = Math.min(devicePixelRatio, small ? 1.5 : 1.75);
  renderer.setPixelRatio(DPR);
  const BG = 0x0c2254, CREAM = 0xf6ecdd, ORANGE = 0xf07a3a, BLUE = 0x3b82f6, SKY = 0x7dd3fc;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(BG);
  // arka plan: sahnenin arkasında aydınlanan mavi geçiş (sayfa zeminiyle aynı tonlar)
  const bgCanvas = document.createElement('canvas'); bgCanvas.width = 512; bgCanvas.height = 320;
  const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace;
  function paintBg(x, y) {
    const g = bgCanvas.getContext('2d'), w = 512, h = 320;
    const base = g.createLinearGradient(0, 0, 0, h); base.addColorStop(0, '#0c2254'); base.addColorStop(1, '#10295f'); g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, w * .62); r.addColorStop(0, 'rgba(58,118,226,.85)'); r.addColorStop(.4, 'rgba(38,86,186,.5)'); r.addColorStop(1, 'rgba(16,41,95,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    bgTex.needsUpdate = true; scene.background = bgTex;
  }
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 200);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  /* ---------- ortak parçalar ---------- */
  const GLOW = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.15, 'rgba(255,255,255,.5)'); r.addColorStop(.32, 'rgba(255,255,255,.16)'); r.addColorStop(.55, 'rgba(255,255,255,.04)'); r.addColorStop(.8, 'rgba(255,255,255,.008)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  function glow(color, size, opacity) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, opacity: opacity === undefined ? 1 : opacity, ...add })); s.scale.setScalar(size); return s;
  }
  function medallion(size) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    const r = g.createRadialGradient(175, 145, 0, 256, 256, 250); r.addColorStop(0, '#fffaf3'); r.addColorStop(.55, '#f6ecdd'); r.addColorStop(1, '#ead9c2');
    g.fillStyle = r; g.beginPath(); g.arc(256, 256, 226, 0, 7); g.fill();
    g.strokeStyle = '#f07a3a'; g.lineWidth = 5; g.setLineDash([12, 10]); g.beginPath(); g.arc(256, 256, 244, 0, 7); g.stroke();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const im = new Image(); im.onload = () => { g.drawImage(im, 141, 138, 230, 236); tex.needsUpdate = true; }; im.src = 'assets/sultangazi-smart-mark.png';
    const grp = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: .05, color: 0xe6e6e6 }));
    s.scale.setScalar(size); s.renderOrder = 2;
    const gl = glow(0xffe0b0, size * 4, .5); gl.renderOrder = -1; grp.add(gl, s); return grp; // ışıma logonun arkasında kalsın
  }
  function lights() {
    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x14254d, 1.5));
    const k = new THREE.DirectionalLight(0xfff1df, 2.2); k.position.set(4, 7, 8); scene.add(k);
    const o = new THREE.PointLight(ORANGE, 9, 14); o.position.set(-1, -2, 4); scene.add(o);
  }
  function dots(n, fn, color, size, opacity) {
    const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set(fn(i), i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ map: GLOW, color, size, opacity, ...add }));
  }
  // merkezden yayılan dalgalı nokta zemini
  function rippleFloor(R, y) {
    const N = small ? 80 : 120, p = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = (i / (N - 1) - .5) * 2 * R, z = (j / (N - 1) - .5) * 2 * R; if (x * x + z * z < R * R) p.push(x, y, z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const u = { uT: { value: 0 }, uR: { value: R }, uPR: { value: DPR } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
      vertexShader: `uniform float uT,uR,uPR; varying float vW; varying float vF;
        void main(){ vec3 p=position; float r=length(p.xz); float w=sin(r*2.1-uT*2.2); vW=smoothstep(.55,1.,w); vF=1.-smoothstep(uR*.35,uR,r);
        p.y+=w*.13*vF; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(1.+vW*1.5)*uPR*(22./-mv.z); }`,
      fragmentShader: `varying float vW; varying float vF;
        void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; vec3 c=mix(vec3(.2,.45,1.),vec3(1.,.42,.12),vW); gl_FragColor=vec4(c,(1.-smoothstep(.1,.5,d))*vF*(.55+vW*.45)); }` }));
    m.userData.u = u; return m;
  }

  /* ---------- 1) VATANDAŞ: konuşma baloncukları ve şehir zekası ---------- */
  function citizen() {
    lights();
    const floor = rippleFloor(8.5, -2.5); scene.add(floor);
    const med = medallion(2); scene.add(med);
    const N = small ? 1600 : 2800, ga = Math.PI * (3 - Math.sqrt(5));
    const shell = dots(N, i => { const y = 1 - i / (N - 1) * 2, r = Math.sqrt(1 - y * y), k = 1.72; return [Math.cos(ga * i) * r * k, y * k, Math.sin(ga * i) * r * k]; }, 0x5b9bff, .05, .85);
    scene.add(shell);

    const s = new THREE.Shape(), w = .62, h = .46, r = .2; // sivri uçlu baloncuk
    s.moveTo(-w + r, -h); s.lineTo(-w + .1, -h - .28); s.lineTo(-w + .52, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    const geo = new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4, curveSegments: 10 });
    const icons = ['M12 3a9 9 0 1 0 .01 0M12 7v5l3 2', 'M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7zM7 10l7 7', 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3', 'M3 5h18v14H3zM3 10h18M7 15h4', 'M3 4h18v17H3zM3 9h18M8 2v4M16 2v4', 'M5 12l5 5L20 7', 'M12 21s-7-6.500-7-12a7 7 0 0 1 14 0c0 5.500-7 12-7 12zM12 7a2 2 0 1 0 .01 0'];
    function iconTex(d, col) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.scale(128 / 24, 128 / 24); g.strokeStyle = col; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d));
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    }
    const styles = [[0xfff3e2, '#0b1d45'], [0xe0601c, '#ffffff'], [0x1d4ed8, '#ffffff']];
    const items = icons.map((d, i) => {
      const [col, ink] = styles[i % 3], g = new THREE.Group();
      g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: .38, metalness: .05 })));
      const ic = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), new THREE.MeshBasicMaterial({ map: iconTex(d, ink), transparent: true, depthWrite: false })); ic.position.z = .23; g.add(ic);
      scene.add(g);
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(75), 3)), new THREE.LineBasicMaterial({ color: i % 3 === 1 ? ORANGE : 0x60a5fa, opacity: .4, ...add }));
      line.frustumCulled = false; const dot = glow(i % 3 === 1 ? 0xffa060 : 0x9cc8ff, .5); scene.add(line, dot);
      return { g, line, dot, a: i / icons.length * Math.PI * 2, r: i % 2 ? 3.1 : 3.6, y: [1.5, -.3, .9, -1.1, 1.9, .1, -1][i], sp: .5 + (i % 3) * .15 };
    });
    const curve = new THREE.QuadraticBezierCurve3(V(), V(), V()), p = V();
    return { radius: 3.9, dir: V(0, .22, 1), look: V(0, 0, 0), sway: .16, anchors: [], update(t) {
      floor.userData.u.uT.value = t; shell.rotation.y = t * .15; shell.rotation.x = Math.sin(t * .3) * .2; shell.scale.setScalar(1 + Math.sin(t * 1.6) * .03);
      items.forEach((o, i) => {
        const a = o.a + t * .13;
        o.g.position.set(Math.cos(a) * o.r, o.y + Math.sin(t * .9 + i * 1.7) * .16, Math.sin(a) * o.r * .75);
        o.g.scale.setScalar(.95 + Math.sin(a) * .12); o.g.rotation.set(Math.sin(t * .6 + i) * .1, -Math.cos(a) * .4 + Math.sin(t * .5 + i) * .14, Math.sin(t * .7 + i * 2) * .06);
        curve.v0.copy(o.g.position); curve.v0.z -= .1; curve.v1.copy(o.g.position).multiplyScalar(.6); curve.v1.y += .8;
        const pos = o.line.geometry.attributes.position; for (let k = 0; k < 25; k++) { curve.getPoint(k / 24, p); pos.setXYZ(k, p.x, p.y, p.z); } pos.needsUpdate = true;
        const c = (t * o.sp * .6 + i * .37) % 2, u = c < 1 ? c : 2 - c; // gider ve yanıtla döner
        curve.getPoint(u, o.dot.position); o.dot.material.opacity = Math.min(1, Math.sin(u * Math.PI) * 1.6);
      });
    } };
  }

  /* ---------- 2) BELEDİYECİLİK: talepler zekadan geçip birimlere dağılır ---------- */
  function municipal() {
    lights();
    const floor = rippleFloor(8.5, -2.62); scene.add(floor);
    const med = medallion(1.7); med.position.y = 1.25; scene.add(med);
    const ringMat = new THREE.MeshStandardMaterial({ color: ORANGE, emissive: ORANGE, emissiveIntensity: .7, roughness: .4 });
    const rings = [1.25, 1.5].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, i ? .012 : .028, 10, 120), i ? new THREE.MeshBasicMaterial({ color: SKY }) : ringMat); m.position.y = 1.25; scene.add(m); return m; });
    const cols = [0x3b82f6, 0xf07a3a, 0x55b9f0, 0xe3d3b8], X = [-3, -1, 1, 3], tmp = new THREE.Object3D(), color = new THREE.Color();
    const bars = [];
    X.forEach((x, k) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, .1, 1.5), new THREE.MeshStandardMaterial({ color: 0x12295a, roughness: .5, metalness: .3 })); base.position.set(x, -2.4, 0); scene.add(base);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), new THREE.LineBasicMaterial({ color: cols[k], opacity: .8, ...add })); edge.position.copy(base.position); scene.add(edge);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const g = new THREE.BoxGeometry(.34, 1, .34); g.translate(0, .5, 0);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: cols[k], emissive: cols[k], emissiveIntensity: .16, roughness: .35, metalness: .1 }));
        m.position.set(x + (i - 1) * .44, -2.35, (j - 1) * .44); scene.add(m); bars.push({ m, h: rnd(.35, 1.15), off: rnd(0, 6.28), sp: rnd(.35, .8) });
      }
    });
    const lanes = X.map((x, k) => {
      const c = new THREE.CubicBezierCurve3(V(0, .45, 0), V(0, -.6, .5), V(x, .6, .35), V(x, -1.15, 0));
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(50)), new THREE.LineBasicMaterial({ color: cols[k], opacity: .5, ...add }))); return c;
    });
    const N = small ? 170 : 300, cards = new THREE.InstancedMesh(new THREE.BoxGeometry(.17, .115, .025), new THREE.MeshStandardMaterial({ roughness: .45, emissive: 0x224488, emissiveIntensity: .35 }), N);
    cards.frustumCulled = false; scene.add(cards);
    const items = Array.from({ length: N }, () => ({ off: Math.random(), a: rnd(0, 6.28), r: rnd(2.4, 4.4), y: rnd(-.3, 1.3), k: Math.floor(Math.random() * 4), sp: rnd(.055, .085), s: rnd(.8, 1.3) }));
    const pale = new THREE.Color(0xb9cdf2), target = cols.map(c => new THREE.Color(c)), p = V();
    return { radius: 4.1, dir: V(0, .24, 1), look: V(0, -.25, 0), sway: .3, anchors: X.map(x => V(x, -2.95, .9)), update(t) {
      floor.userData.u.uT.value = t; rings[0].rotation.set(Math.PI / 2 + Math.sin(t * .5) * .3, Math.cos(t * .4) * .3, 0); rings[1].rotation.set(Math.PI / 2 + Math.cos(t * .4) * .5, Math.sin(t * .3) * .5, 0);
      bars.forEach(b => { b.m.scale.y = b.h * (.72 + .28 * Math.sin(t * b.sp + b.off)); });
      items.forEach((o, i) => {
        const u = (t * o.sp + o.off) % 1; let sc = o.s;
        if (u < .62) { // sarmal: her yönden merkeze
          const v = u / .62, e = 1 - v * v, a = o.a + v * v * 5;
          p.set(Math.cos(a) * o.r * e, 1.25 + o.y * e, Math.sin(a) * o.r * e * .7); sc *= smooth(v, 0, .12) * (.45 + e * .55); color.copy(pale);
        } else { const v = (u - .62) / .38; lanes[o.k].getPoint(v, p); sc *= 1 - smooth(v, .9, 1); color.copy(target[o.k]); }
        tmp.position.copy(p); tmp.rotation.set(t * .5 + o.a, t * .7 + o.a * 2, 0); tmp.scale.setScalar(Math.max(sc, .001)); tmp.updateMatrix(); cards.setMatrixAt(i, tmp.matrix); cards.setColorAt(i, color);
      });
      cards.instanceMatrix.needsUpdate = true; cards.instanceColor.needsUpdate = true;
    } };
  }

  /* ---------- 3) AKILLI ŞEHİR: canlı şehir, sensörler ve veri taraması ---------- */
  function city() {
    lights();
    const G = small ? 7 : 9, B = 1.3, H = G * B / 2, blds = [], trees = [], c0 = (G - 1) / 2;
    const nodes = [[-3, -1], [-1, -3], [2, -2], [3, 1], [-1, 3]], parks = [[-2, 1], [1, 2], [-3, -3], [2, 0]];
    const has = (l, i, j) => l.some(n => n[0] === i && n[1] === j);
    for (let i = -c0; i <= c0; i++) for (let j = -c0; j <= c0; j++) {
      const x = i * B, z = j * B, d = Math.hypot(i, j);
      if (d > c0 + .7 || (!i && !j)) continue;
      if (has(parks, i, j)) { for (let k = 0; k < 11; k++) trees.push([x + rnd(-.42, .42), z + rnd(-.42, .42), rnd(.6, 1.2)]); continue; }
      if (has(nodes, i, j)) { blds.push([x, z, .72, .5, .72]); continue; }
      for (const [dx, dz] of [[-.24, -.24], [.24, -.24], [-.24, .24], [.24, .24]]) blds.push([x + dx, z + dz, rnd(.34, .43), .3 + Math.random() * .75 + Math.max(0, 2.7 - d * .75) * Math.random() * .8, rnd(.34, .43)]);
    }
    blds.push([0, 0, .8, 2.3, .8], [0, 0, .52, 2.9, .52]);
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
    const u = { uT: { value: 0 }, uFar: { value: H + 1.5 } };
    const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: u,
      vertexShader: `varying vec3 vL,vN,vW,vS; varying float vId;
        void main(){ vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vL=position*vS; vN=normal; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vId=fract(sin(dot(instanceMatrix[3].xz,vec2(12.99,78.23)))*4375.5); gl_Position=projectionMatrix*modelViewMatrix*w; }`,
      fragmentShader: `uniform float uT,uFar; varying vec3 vL,vN,vW,vS; varying float vId;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        void main(){
          float shade=vN.y>.5?1.15:(abs(vN.x)>.5?.62:.9);
          vec3 c=mix(vec3(.008,.028,.1),vec3(.035,.11,.34),clamp(vL.y/2.4,0.,1.))*shade;
          if(vN.y<.5){ float a=abs(vN.x)>.5?vL.z+vS.z*.5:vL.x+vS.x*.5; vec2 q=vec2(a/.095,vL.y/.13), id=floor(q), f=fract(q);
            float on=step(.52,h(id+vId*57.+vN.xz*9.)); on*=.75+.25*sin(uT*.8+h(id*3.1+vId)*40.);
            float win=step(.22,f.x)*step(f.x,.78)*step(.25,f.y)*step(f.y,.75)*step(.1,vL.y)*step(vL.y,vS.y-.06);
            vec3 wc=mix(vec3(1.,.62,.3),vec3(.5,.75,1.),step(.62,h(id.yx+vId*13.))); c+=wc*win*on*1.05; }
          else { vec2 e=vS.xz*.5-abs(vL.xz); float k=1.-smoothstep(.0,.03,min(e.x,e.y)); c+=vec3(.2,.5,1.)*k*.7; }
          float r=length(vW.xz), wave=mod(uT*1.5,uFar+2.), b=smoothstep(wave-.9,wave,r)*step(r,wave); c+=vec3(1.,.42,.14)*b*(.18+.5*step(.5,vN.y));
          c=mix(c,vec3(.012,.05,.2),smoothstep(uFar*.7,uFar*1.25,r)*.7); gl_FragColor=vec4(c,1.); }` }), blds.length);
    const o = new THREE.Object3D();
    blds.forEach((b, i) => { o.position.set(b[0], 0, b[1]); o.scale.set(b[2], b[3], b[4]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.frustumCulled = false; scene.add(mesh);
    const tm = new THREE.InstancedMesh(new THREE.ConeGeometry(.085, .28, 6), new THREE.MeshStandardMaterial({ color: 0x2f9e83, emissive: 0x0d4a3c, roughness: .8 }), trees.length);
    trees.forEach((q, i) => { o.position.set(q[0], .14 * q[2], q[1]); o.scale.setScalar(q[2]); o.updateMatrix(); tm.setMatrixAt(i, o.matrix); }); scene.add(tm);

    // yollarda akan araç ışıkları
    const roads = []; for (let i = -c0 - .5; i <= c0 + .5; i++) roads.push(i * B);
    const NC = small ? 130 : 260, cp = new Float32Array(NC * 3), cc = new Float32Array(NC * 3), cars = [];
    for (let i = 0; i < NC; i++) { const dir = Math.random() < .5 ? 1 : -1; cars.push({ ax: Math.random() < .5, lane: roads[Math.floor(Math.random() * roads.length)] + dir * .055, dir, sp: rnd(.35, .8), off: rnd(0, 2 * H) }); const q = dir > 0 ? [1, .85, .65] : [1, .28, .1]; cc.set(q, i * 3); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const carPts = new THREE.Points(cg, new THREE.PointsMaterial({ map: GLOW, size: .42, vertexColors: true, ...add })); carPts.frustumCulled = false; scene.add(carPts);
    const rl = []; roads.forEach(r => { const e = Math.sqrt(Math.max(0, (H + .4) ** 2 - r * r)); rl.push(r, .005, -e, r, .005, e, -e, .005, r, e, .005, r); });
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rl, 3)); scene.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x2a5cc0, opacity: .45, ...add })));
    const scan = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 128), new THREE.MeshBasicMaterial({ color: ORANGE, side: THREE.DoubleSide, ...add })); scan.rotation.x = -Math.PI / 2; scan.position.y = .02; scene.add(scan);

    const top = V(0, 4.75, 0), med = medallion(1.35); med.position.copy(top); scene.add(med);
    const pts = nodes.map((n, i) => {
      const at = V(n[0] * B, 1.5, n[1] * B), col = i % 2 ? SKY : ORANGE;
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(at.x, .5, at.z), at]), new THREE.LineBasicMaterial({ color: col, ...add })));
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(.15), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .9 })); core.position.copy(at);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.27, .014, 8, 48), new THREE.MeshBasicMaterial({ color: col })); halo.position.copy(at); const gl = glow(col, 1.2, .6); gl.position.copy(at);
      const mid = at.clone().lerp(top, .5); mid.y += 1.1; const curve = new THREE.QuadraticBezierCurve3(at, mid, top);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(50)), new THREE.LineBasicMaterial({ color: col, opacity: .6, ...add }));
      const dotsA = [0, .5].map(f => { const d = glow(col === ORANGE ? 0xffa060 : 0xaee4ff, .45); scene.add(d); return { d, f }; });
      scene.add(core, halo, gl, line); return { at, core, halo, curve, dotsA };
    });
    return { radius: 5.5, dir: V(.25, .52, 1), look: V(0, 1.5, 0), sway: .35, anchors: pts.map(q => q.at.clone().add(V(0, .5, 0))), update(t) {
      u.uT.value = t; const w = (t * 1.5) % (u.uFar.value + 2); scan.scale.setScalar(Math.max(w, .01)); scan.material.opacity = .8 * (1 - smooth(w, H * .6, H + 1));
      cars.forEach((c, i) => { let s = (c.off + t * c.sp) % (2 * H) - H; s *= c.dir; const vis = s * s + c.lane * c.lane < (H + .3) ** 2; cp.set(vis ? (c.ax ? [s, .05, c.lane] : [c.lane, .05, s]) : [0, -50, 0], i * 3); }); cg.attributes.position.needsUpdate = true;
      med.position.y = top.y + Math.sin(t * 1.1) * .07;
      pts.forEach((q, i) => { q.core.rotation.y = t * 1.2 + i; q.halo.rotation.set(Math.PI / 2 + Math.sin(t + i) * .35, 0, 0); q.dotsA.forEach(e => { const v = (t * .32 + e.f + i * .17) % 1; q.curve.getPoint(v, e.d.position); e.d.material.opacity = Math.sin(v * Math.PI); }); });
    } };
  }

  const S = { vatandas: citizen, belediyecilik: municipal, 'akilli-sehirler': city }[kind]();
  const dust = dots(small ? 250 : 500, () => [rnd(-16, 16), rnd(-7, 9), rnd(-16, 2)], 0x8fb8ff, .07, .6); scene.add(dust);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .55, .7, .8);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  /* ---------- yerleşim: sahne .stage kutusuna sığar ve ortalanır ---------- */
  const labels = Array.from(document.querySelectorAll('.labels span')), layer = document.querySelector('.labels');
  let W, HH, cx, cy, dist, heroH;
  function layout() {
    W = innerWidth; HH = innerHeight; const r = stage.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + scrollY + r.height / 2; heroH = stage.closest('section').offsetHeight;
    paintBg(cx / W, clamp(cy / HH, 0, 1));
    camera.aspect = W / HH; renderer.setSize(W, HH, false); composer.setSize(W, HH);
    dist = HH / 2 * S.radius / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(r.width, r.height * 1.12) / 2);
  }
  addEventListener('resize', layout); layout();

  const mouse = { x: 0, y: 0 }, sm = { x: 0, y: 0 };
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / HH * 2 - 1; }, { passive: true });
  const dir = S.dir.clone().normalize(), yaw = Math.atan2(dir.x, dir.z), pitch = Math.asin(dir.y), v = V(), clock = new THREE.Clock();
  let time = reduce ? 5 : 0, intro = reduce ? 1 : 0;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), .05), s = clamp(scrollY / heroH, 0, 1);
    const fade = 1 - s; canvas.style.opacity = fade.toFixed(3); layer.style.opacity = clamp(1 - s * 2.4, 0, 1) * smooth(intro, .7, 1);
    if (fade <= 0) return; // hero görünmüyorken çizme
    if (!reduce) { time += dt; intro = Math.min(1, intro + dt * .6); sm.x += (mouse.x - sm.x) * .045; sm.y += (mouse.y - sm.y) * .045; }
    const e = 1 - Math.pow(1 - intro, 3);
    const a = yaw + Math.sin(time * .16) * S.sway + sm.x * .22 - (1 - e) * .9, b = clamp(pitch - sm.y * .1 + s * .3, .02, 1.3), d = dist * (1 + (1 - e) * .5);
    camera.position.set(Math.sin(a) * Math.cos(b) * d, Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d).add(S.look); camera.lookAt(S.look);
    camera.setViewOffset(W, HH, W / 2 - cx, HH / 2 - (cy - scrollY * .7), W, HH);
    camera.updateMatrixWorld();
    S.update(time); dust.rotation.y = time * .008;
    labels.forEach((l, i) => { v.copy(S.anchors[i]).project(camera); l.style.transform = 'translate(' + ((v.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - v.y) / 2 * HH).toFixed(1) + 'px) translate(-50%,-50%)'; });
    composer.render();
  }
  frame(); document.body.classList.add('has-3d');
})();
