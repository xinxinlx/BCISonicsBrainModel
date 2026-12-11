/* =====================================================================
 * LIFU Human Brain Atlas — 应用层
 * 依赖 three.js r128 与 atlas-data.js 中的 ATLAS 对象。
 * ===================================================================== */
(function () {
  'use strict';

  if (typeof THREE === 'undefined') {
    document.getElementById('stage').innerHTML =
      '<div class="fallback">三维引擎未能加载。请检查网络，或将 three.js 放在本地 vendor/ 目录后重试。</div>';
    return;
  }

  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------------------------------------------------------
   * 1. 几何：MNI ↔ 场景坐标、脑壳隐函数、头皮面
   * --------------------------------------------------------------- */
  const CTR = { x: 0, y: -16, z: 16 };          // 脑壳椭球中心 (MNI)
  const RAD = { x: 68, y: 88, z: 62 };          // 半轴 (mm)
  const SCALP_OFFSET = 12;                      // 脑表面到头皮的平均距离 (mm)

  // MNI → three.js 场景：x 右, y 上(=MNI z), z 后(= -MNI y)
  function toScene(m) { return new THREE.Vector3(m[0], m[2], -m[1]); }
  function toMNI(v) { return [v.x, -v.z, v.y]; }

  // 方向相关的形变系数，把椭球捏成更接近真实脑的轮廓
  function shapeFactor(X, Y, Z) {
    // X 侧向, Y 前后(前为正), Z 上下(上为正)
    let s = 1.0;
    // 额极略收窄并前凸
    if (Y > 0.15) s *= 1 - 0.08 * (Y - 0.15);
    if (Y > 0.55) s *= 1 - 0.12 * (Y - 0.55);
    // 枕极圆钝
    if (Y < -0.45) s *= 1 - 0.04 * (-Y - 0.45);
    // 颅底压平 + 颞叶前下方明显隆起
    if (Z < -0.22) s *= 1 - 0.38 * Math.min(0.75, (-Z - 0.22));
    const temporal = Math.exp(-Math.pow((Z + 0.38) / 0.28, 2)) *
                     Math.exp(-Math.pow((Y - 0.05) / 0.50, 2)) *
                     Math.min(1, Math.max(0, (Math.abs(X) - 0.22) / 0.55));
    s *= 1 + 0.28 * temporal;
    // 纵裂加深
    if (Z > 0.35) s *= 1 - 0.09 * Math.exp(-Math.pow(X / 0.055, 2));
    // 轻微左右半球不对称（真实大脑常见）
    s *= 1 + 0.012 * Math.sign(X);
    return s;
  }

  // 简单 value noise，用于皮层褶皱
  function noise3(x, y, z) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return n - Math.floor(n);
  }
  function fbm(x, y, z) {
    let v = 0, a = 0.5, f = 1.0;
    for (let i = 0; i < 4; i++) {
      v += a * (noise3(x * f, y * f, z * f) * 2 - 1);
      a *= 0.5; f *= 2.1;
    }
    return v;
  }

  // 沿方向 d（场景坐标，单位向量）从中心出发的脑表面半径
  const CTRV = toScene([CTR.x, CTR.y, CTR.z]);
  function surfaceRadius(dir) {
    const X = dir.x, Z = dir.y, Y = -dir.z;              // 回到解剖轴向
    const s = shapeFactor(X, Y, Z);
    const e = Math.sqrt(
      Math.pow(X / RAD.x, 2) + Math.pow(Y / RAD.y, 2) + Math.pow(Z / RAD.z, 2)
    );
    return s / e;
  }
  // 幕下结构（小脑、脑干）不在大脑壳内，声程计算须取三者并集
  const CBM = { c: toScene([0, -62, -40]), r: [50, 26, 34] };
  const STM = { c: toScene([0, -30, -34]), r: [14, 34, 17] };

  function phiShell(p, pad) {
    const d = p.clone().sub(CTRV);
    const len = d.length();
    if (len < 1e-4) return -60;
    return len - (surfaceRadius(d.clone().normalize()) + pad);
  }
  function phiEll(p, e, pad) {
    const q = p.clone().sub(e.c);
    const k = Math.sqrt(
      Math.pow(q.x / (e.r[0] + pad), 2) +
      Math.pow(q.y / (e.r[1] + pad), 2) +
      Math.pow(q.z / (e.r[2] + pad), 2)
    );
    return (k - 1) * Math.min(e.r[0], e.r[1], e.r[2]);
  }
  // < 0 表示在头内（含幕下结构）
  function phiHead(p, pad) {
    return Math.min(phiShell(p, pad), phiEll(p, CBM, pad), phiEll(p, STM, pad));
  }
  function insideBrain(p, pad) { return phiHead(p, pad || 0) < 0; }

  /* ---------------------------------------------------------------
   * 2. 声窗与声程
   * --------------------------------------------------------------- */
  const WINDOWS = {
    temporal:  { zh: '颞窗',   dir: [1, 0.18, -0.10], skull: 3.0, note: '鳞部最薄，插入损失最低' },
    vertex:    { zh: '顶窗',   dir: [0.18, 1, -0.05], skull: 6.5, note: '声程直但颅骨厚' },
    frontal:   { zh: '额窗',   dir: [0.30, 0.35, -1], skull: 6.0, note: '须避开额窦与眶上缘' },
    occipital: { zh: '枕/枕下窗', dir: [0.20, -0.28, 1], skull: 8.0, note: '骨最厚，个体差异大' }
  };

  function windowGeometry(targetScene, winId, mirror) {
    const w = WINDOWS[winId];
    const sgn = mirror < 0 ? -1 : 1;
    const d = new THREE.Vector3(w.dir[0] * sgn, w.dir[1], w.dir[2]).normalize();
    // 从靶点沿 d 外推，直到穿出头皮面
    let p = targetScene.clone(), t = 0;
    for (; t < 220; t += 0.5) {
      p = targetScene.clone().addScaledVector(d, t);
      if (!insideBrain(p, SCALP_OFFSET)) break;
    }
    const entry = p.clone();
    // 数值法向
    const eps = 1.2;
    const f = (q) => phiHead(q, SCALP_OFFSET);
    const n = new THREE.Vector3(
      f(entry.clone().add(new THREE.Vector3(eps, 0, 0))) - f(entry.clone().add(new THREE.Vector3(-eps, 0, 0))),
      f(entry.clone().add(new THREE.Vector3(0, eps, 0))) - f(entry.clone().add(new THREE.Vector3(0, -eps, 0))),
      f(entry.clone().add(new THREE.Vector3(0, 0, eps))) - f(entry.clone().add(new THREE.Vector3(0, 0, -eps)))
    ).normalize();
    const incid = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(n.dot(d)))));
    return { entry: entry, dir: d, path: t, incidence: incid, skull: w.skull, id: winId, zh: w.zh, note: w.note };
  }

  const winCache = {};
  function bestWindow(targetScene, preferred, cacheKey) {
    const ck = cacheKey ? cacheKey + '|' + (preferred || 'auto') : null;
    if (ck && winCache[ck]) return winCache[ck];
    const r = computeWindow(targetScene, preferred);
    if (ck) winCache[ck] = r;
    return r;
  }

  function computeWindow(targetScene, preferred) {
    const mirror = targetScene.x >= 0 ? 1 : -1;
    const cands = Object.keys(WINDOWS).map((k) => windowGeometry(targetScene, k, mirror));
    cands.forEach((c) => { c.score = c.path + 1.6 * c.incidence + 3.0 * c.skull; });
    if (preferred) {
      const p = cands.find((c) => c.id === preferred);
      if (p) return p;
    }
    cands.sort((a, b) => a.score - b.score);
    return cands[0];
  }

  /* ---------------------------------------------------------------
   * 3. 声学计算
   * --------------------------------------------------------------- */
  function acoustics(opts) {
    const f = opts.f;                              // kHz
    const fM = f / 1000;                           // MHz
    const lam = ATLAS.meta.c_brain / (f * 1000) * 1000;   // mm
    const focal = opts.path + (opts.standoff || 0);   // 几何焦距 = 组织声程 + 导声柱
    const FnumRaw = focal / opts.aperture;
    const Fnum = Math.max(0.65, FnumRaw);            // F# < 0.65 的球面聚焦在工程上不可实现
    const lat = 1.02 * lam * Fnum;                 // 横向 FWHM, mm
    const ax = 7.0 * lam * Fnum * Fnum;            // 轴向 FWHM, mm
    const vol = Math.PI / 6 * lat * lat * ax;      // 焦域体积, mm^3

    const brainPath = Math.max(0, opts.path - SCALP_OFFSET) / 10; // cm
    const dBskull = ATLAS.meta.skullRefl + ATLAS.meta.skullAtten * (opts.skull / 10) * fM;
    const dBbrain = ATLAS.meta.absorb * brainPath * fM;
    const dBtot = dBskull + dBbrain;
    const gain = Math.pow(10, -dBtot / 10);        // 强度透过率

    const isppaIn = opts.isppa * gain;             // 在体 Isppa, W/cm²
    const pNeg = Math.sqrt(2 * ATLAS.meta.rhoC * isppaIn * 1e4) / 1e6; // MPa
    const MI = pNeg / Math.sqrt(fM);
    const ispta = isppaIn * (opts.dc / 100);       // W/cm²
    const alphaNp = ATLAS.meta.absorb * fM / 8.686 * 100; // Np/m
    const dT = 2 * alphaNp * (ispta * 1e4) * opts.dur / ATLAS.meta.heatCap; // K, 无灌注上界

    return {
      lam: lam, Fnum: Fnum, FnumRaw: FnumRaw, focal: focal, lat: lat, ax: ax, vol: vol,
      dBskull: dBskull, dBbrain: dBbrain, dBtot: dBtot,
      isppaIn: isppaIn, pNeg: pNeg, MI: MI, ispta: ispta, dT: dT
    };
  }

  /* ---------------------------------------------------------------
   * 4. 场景搭建
   * --------------------------------------------------------------- */
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('scene');
  const labelLayer = document.getElementById('labels');

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    precision: 'mediump'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 4000);

  const root = new THREE.Group();
  root.position.set(0, -6, 0);
  scene.add(root);

  scene.add(new THREE.AmbientLight(0x334455, 1.0));
  const key = new THREE.DirectionalLight(0x9fe8ff, 0.9); key.position.set(120, 180, 140); scene.add(key);

  // --- 脑壳 ---
  const clipUniform = { value: new THREE.Vector4(1, 0, 0, 999) }; // (nx,ny,nz,d) 丢弃 dot(p,n) > d

  function shellMaterial(base, rim, opacity) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBase: { value: new THREE.Color(base) },
        uRim: { value: new THREE.Color(rim) },
        uOpacity: { value: opacity },
        uClip: clipUniform
      },
      vertexShader: [
        'varying vec3 vN; varying vec3 vV; varying vec3 vW;',
        'void main(){',
        '  vN = normalize(normalMatrix * normal);',
        '  vec4 mv = modelViewMatrix * vec4(position,1.0);',
        '  vV = -mv.xyz;',
        '  vW = (modelMatrix * vec4(position,1.0)).xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uBase; uniform vec3 uRim; uniform float uOpacity; uniform vec4 uClip;',
        'varying vec3 vN; varying vec3 vV; varying vec3 vW;',
        'void main(){',
        '  if (dot(vW, uClip.xyz) > uClip.w) discard;',
        '  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);',
        '  vec3 col = mix(uBase, uRim, fres * 0.85);',
        '  gl_FragColor = vec4(col, uOpacity * (0.25 + 0.95 * fres));',
        '}'
      ].join('\n')
    });
  }

  function buildBrainShell() {
    const g = new THREE.IcosahedronGeometry(1, 5); // higher detail for folds
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const foldAmp = 3.8; // mm scale of gyri/sulci
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const X = v.x, Z = v.y, Y = -v.z;
      const s = shapeFactor(X, Y, Z);
      // 皮层褶皱（主要在大脑半球表面）
      const fold = fbm(X * 4.2, Y * 3.6, Z * 4.0) * foldAmp * Math.max(0, Z + 0.15);
      const rx = RAD.x * s + fold * Math.abs(X);
      const ry = RAD.z * s + fold * Math.max(0, Z);
      const rz = RAD.y * s + fold * Math.abs(Y);
      pos.setXYZ(i, v.x * rx, v.y * ry, v.z * rz);
    }
    g.computeVertexNormals();
    // 更接近真实皮质颜色：灰粉 + 冷色边缘
    const m = new THREE.Mesh(g, shellMaterial(0x8a6d7a, 0xd4b8c4, 0.78));
    m.position.copy(CTRV);
    return m;
  }

  const brain = buildBrainShell();
  root.add(brain);

  // 小脑 — 更接近真实颜色与比例
  const cbm = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), shellMaterial(0x7a5e6a, 0xc4a8b4, 0.62));
  cbm.scale.set(52, 28, 36);
  cbm.position.copy(toScene([0, -64, -42]));
  root.add(cbm);

  // 脑干
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(10, 14, 64, 22, 1, true),
    shellMaterial(0x6a5460, 0xb89aa8, 0.58));
  stem.position.copy(toScene([0, -32, -36]));
  stem.rotation.x = -0.18;
  root.add(stem);

  /* --- 靶点 --- */
  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const SPRITE = glowTexture();

  const groupHue = {};
  ATLAS.groups.forEach((g) => { groupHue[g.id] = g.hue; });

  const nodePos = [], nodeCol = [], nodeSize = [], nodeAlpha = [];
  ATLAS.targets.forEach((t) => {
    const p = toScene(t.mni);
    nodePos.push(p.x, p.y, p.z);
    const c = new THREE.Color().setHSL(groupHue[t.group] / 360, 0.72, 0.62);
    nodeCol.push(c.r, c.g, c.b);
    nodeSize.push(9);
    nodeAlpha.push(0.85);
    t._p = p;
  });

  const ngeo = new THREE.BufferGeometry();
  ngeo.setAttribute('position', new THREE.Float32BufferAttribute(nodePos, 3));
  ngeo.setAttribute('color', new THREE.Float32BufferAttribute(nodeCol, 3));
  ngeo.setAttribute('size', new THREE.Float32BufferAttribute(nodeSize, 1));
  ngeo.setAttribute('alpha', new THREE.Float32BufferAttribute(nodeAlpha, 1));

  const nmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: SPRITE }, uScale: { value: 1 } },
    vertexShader: [
      'attribute float size; attribute float alpha; varying vec3 vC; varying float vA;',
      'uniform float uScale;',
      'void main(){ vC = color; vA = alpha;',
      '  vec4 mv = modelViewMatrix * vec4(position,1.0);',
      '  gl_PointSize = size * uScale * (300.0 / -mv.z);',
      '  gl_Position = projectionMatrix * mv; }'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uMap; varying vec3 vC; varying float vA;',
      'void main(){ vec4 t = texture2D(uMap, gl_PointCoord);',
      '  gl_FragColor = vec4(vC, vA) * t; }'
    ].join('\n'),
    vertexColors: true
  });
  const nodes = new THREE.Points(ngeo, nmat);
  root.add(nodes);

  /* --- 环路层 --- */
  const circuitGroup = new THREE.Group(); root.add(circuitGroup);
  const flowGroup = new THREE.Group(); root.add(flowGroup);
  let flowCurves = [], flowPts = null, flowOffsets = [];

  function externalPos(nodeId, circuit) {
    // 环路里可能出现非靶点节点，给一组近似坐标
    const EXT = {
      vmPFC: [4, 48, -12], ctx: [0, 8, 62], TMN: [8, -6, -14], CeA: [22, -4, -16],
      RVM: [2, -36, -44], MB: [6, -10, -14], CING: [5, 8, 34], RN: [6, -20, -8],
      DMNh: [8, -56, 34], CENh: [42, 30, 34], ANG: [46, -62, 34], RMTg: [4, -26, -18],
      GPe: [24, -2, 2], RET: [26, 60, -34]
    };
    if (EXT[nodeId]) return toScene(EXT[nodeId]);
    const t = byId[nodeId];
    if (t) return t._p.clone();
    return new THREE.Vector3(0, 0, 0);
  }

  function clearCircuit3D() {
    while (circuitGroup.children.length) {
      const c = circuitGroup.children.pop();
      c.geometry.dispose(); c.material.dispose();
    }
    while (flowGroup.children.length) {
      const c = flowGroup.children.pop();
      c.geometry.dispose();
      if (c.material !== nmat) c.material.dispose();
    }
    flowCurves = []; flowPts = null; flowOffsets = [];
  }

  function drawCircuit3D(circuit) {
    clearCircuit3D();
    if (!circuit) return;
    const posMap = {};
    circuit.nodes.forEach((n) => { posMap[n.id] = externalPos(n.id, circuit); });

    const fp = [], fc = [];
    circuit.edges.forEach((e) => {
      const a = posMap[e[0]], b = posMap[e[1]];
      if (!a || !b) return;
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const bow = mid.clone().sub(CTRV).normalize().multiplyScalar(a.distanceTo(b) * 0.22);
      mid.add(bow);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const col = new THREE.Color(ATLAS.nt[e[2]] ? ATLAS.nt[e[2]].color : '#7A8794');
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 30, 0.85, 6, false),
        new THREE.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.34,
          blending: THREE.AdditiveBlending, depthWrite: false
        })
      );
      circuitGroup.add(tube);
      flowCurves.push(curve);
      for (let k = 0; k < 3; k++) {
        fp.push(0, 0, 0); fc.push(col.r, col.g, col.b);
        flowOffsets.push({ curve: flowCurves.length - 1, t: k / 3 });
      }
    });

    if (fp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
      g.setAttribute('size', new THREE.Float32BufferAttribute(new Array(fp.length / 3).fill(7), 1));
      g.setAttribute('alpha', new THREE.Float32BufferAttribute(new Array(fp.length / 3).fill(1), 1));
      flowPts = new THREE.Points(g, nmat);
      flowGroup.add(flowPts);
    }
  }

  /* --- 声束层 --- */
  const beamGroup = new THREE.Group(); root.add(beamGroup);
  let rings = [];

  function clearBeam() {
    while (beamGroup.children.length) {
      const c = beamGroup.children.pop();
      c.geometry.dispose(); if (c.material.dispose) c.material.dispose();
    }
    rings = [];
  }

  function drawBeam(target, win, ac, aperture, standoff) {
    clearBeam();
    if (!target || !win) return;
    const focus = target._p.clone();
    const entry = win.entry.clone().addScaledVector(win.dir, standoff || 0);
    const axis = focus.clone().sub(entry);
    const len = axis.length();
    const dir = axis.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    // 声锥
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(aperture / 2, len, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x33c9f0, transparent: true, opacity: 0.13,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    cone.quaternion.copy(q);
    cone.position.copy(entry.clone().addScaledVector(dir, len / 2));
    beamGroup.add(cone);

    // 换能器
    const td = new THREE.Mesh(
      new THREE.CylinderGeometry(aperture / 2, aperture / 2, 4, 32),
      new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.5 })
    );
    td.quaternion.copy(q); td.position.copy(entry);
    beamGroup.add(td);

    // 焦域（按真实 FWHM 缩放）
    const foc = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffd166, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    foc.scale.set(Math.max(ac.lat / 2, 0.6), Math.max(ac.ax / 2, 0.6), Math.max(ac.lat / 2, 0.6));
    foc.quaternion.copy(q); foc.position.copy(focus);
    beamGroup.add(foc);

    // 波阵面
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.5, 6, 32),
        new THREE.MeshBasicMaterial({
          color: 0x7ee8ff, transparent: true, opacity: 0.35,
          blending: THREE.AdditiveBlending, depthWrite: false
        })
      );
      beamGroup.add(r);
      rings.push({ mesh: r, phase: i / 3, entry: entry, dir: dir, len: len, ap: aperture, lat: ac.lat, q: q });
    }
  }

  /* ---------------------------------------------------------------
   * 5. 相机控制
   * --------------------------------------------------------------- */
  const cam = { theta: -0.75, phi: 1.28, dist: 380, tx: 0, ty: 0 };
  let dragging = false, lastX = 0, lastY = 0, idle = 0;

  function applyCamera() {
    const r = cam.dist;
    camera.position.set(
      r * Math.sin(cam.phi) * Math.sin(cam.theta),
      r * Math.cos(cam.phi),
      r * Math.sin(cam.phi) * Math.cos(cam.theta)
    );
    camera.lookAt(0, 0, 0);
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY; idle = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      cam.theta -= (e.clientX - lastX) * 0.006;
      cam.phi = Math.max(0.12, Math.min(3.02, cam.phi - (e.clientY - lastY) * 0.006));
      lastX = e.clientX; lastY = e.clientY; idle = 0;
    } else {
      hoverPick(e);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    dragging = false; idle = 0;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.dist = Math.max(150, Math.min(760, cam.dist + e.deltaY * 0.4)); idle = 0;
  }, { passive: false });
  canvas.addEventListener('click', (e) => {
    const hit = pickAt(e);
    if (hit) select(hit.id);
  });

  const VIEWS = {
    lat: { theta: -Math.PI / 2, phi: Math.PI / 2 },
    ant: { theta: Math.PI, phi: Math.PI / 2 },
    sup: { theta: -Math.PI / 2, phi: 0.22 },
    obl: { theta: -0.75, phi: 1.28 }
  };

  /* ---------------------------------------------------------------
   * 6. 拾取与标签
   * --------------------------------------------------------------- */
  const proj = new THREE.Vector3();
  function screenOf(v3) {
    proj.copy(v3).add(root.position).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return {
      x: (proj.x * 0.5 + 0.5) * r.width,
      y: (-proj.y * 0.5 + 0.5) * r.height,
      z: proj.z
    };
  }
  function pickAt(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    let best = null, bd = 20;
    ATLAS.targets.forEach((t) => {
      if (activeGroup && t.group !== activeGroup) return;
      const s = screenOf(t._p);
      if (s.z > 1) return;
      const d = Math.hypot(s.x - mx, s.y - my);
      if (d < bd) { bd = d; best = t; }
    });
    return best;
  }
  let hovered = null;
  function hoverPick(ev) {
    const h = pickAt(ev);
    if (h !== hovered) { hovered = h; canvas.style.cursor = h ? 'pointer' : 'grab'; labelsDirty = true; }
  }

  function renderLabels() {
    const show = [];
    if (selected) show.push({ t: selected, cls: 'sel' });
    if (hovered && hovered !== selected) show.push({ t: hovered, cls: 'hov' });
    if (activeCircuit) {
      activeCircuit.nodes.forEach((n) => {
        const t = byId[n.id];
        if (t && t !== selected && t !== hovered) show.push({ t: t, cls: 'cir' });
      });
    }
    const html = show.slice(0, 12).map((s) => {
      const p = screenOf(s.t._p);
      if (p.z > 1) return '';
      return '<b class="lbl ' + s.cls + '" style="left:' + p.x.toFixed(1) + 'px;top:' + p.y.toFixed(1) + 'px">' +
        s.t.abbr + '<i>' + s.t.zh.replace(/（.*/, '') + '</i></b>';
    }).join('');
    labelLayer.innerHTML = html;
  }

  /* ---------------------------------------------------------------
   * 7. 渲染循环
   * --------------------------------------------------------------- */
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    nmat.uniforms.uScale.value = Math.min(1.4, h / 620 + 0.35);
  }
  window.addEventListener('resize', resize);

  let clock = 0;
  let frameCount = 0;
  let labelsDirty = true;
  function tick() {
    requestAnimationFrame(tick);
    clock += 0.016; idle += 0.016;
    frameCount++;
    if (!dragging && idle > 6 && !REDUCED) cam.theta += 0.0012;
    applyCamera();

    // 选中节点的呼吸 — only update when needed
    const sizes = ngeo.attributes.size, alphas = ngeo.attributes.alpha;
    let needsSizeUpdate = false;
    ATLAS.targets.forEach((t, i) => {
      let s = 8, a = 0.7;
      if (activeGroup && t.group !== activeGroup) { s = 4; a = 0.18; }
      if (activeCircuit && activeCircuit.nodes.some((n) => n.id === t.id)) { s = 13; a = 1.0; }
      if (t === hovered) { s = 16; a = 1.0; }
      if (t === selected) { s = 20 + Math.sin(clock * 2.6) * 4; a = 1.0; }
      if (sizes.getX(i) !== s || alphas.getX(i) !== a) {
        sizes.setX(i, s); alphas.setX(i, a);
        needsSizeUpdate = true;
      }
    });
    if (needsSizeUpdate) {
      sizes.needsUpdate = true; alphas.needsUpdate = true;
    }

    // 环路流动
    if (flowPts && flowCurves.length) {
      const pa = flowPts.geometry.attributes.position;
      flowOffsets.forEach((o, i) => {
        const t = (o.t + clock * 0.12) % 1;
        const p = flowCurves[o.curve].getPoint(t);
        pa.setXYZ(i, p.x, p.y, p.z);
      });
      pa.needsUpdate = true;
    }

    // 波阵面推进
    rings.forEach((r) => {
      const t = (r.phase + clock * 0.22) % 1;
      const rad = THREE.MathUtils.lerp(r.ap / 2, Math.max(r.lat / 2, 1), t);
      r.mesh.scale.set(rad, rad, 1.4);
      r.mesh.quaternion.copy(r.q);
      r.mesh.rotateX(Math.PI / 2);
      r.mesh.position.copy(r.entry.clone().addScaledVector(r.dir, t * r.len));
      r.mesh.material.opacity = 0.42 * (1 - t) + 0.06;
    });

    renderer.render(scene, camera);

    // Throttle label DOM updates to every 2 frames or when dirty
    if (labelsDirty || frameCount % 2 === 0) {
      renderLabels();
      labelsDirty = false;
    }
  }

  /* ---------------------------------------------------------------
   * 8. UI
   * --------------------------------------------------------------- */
  const byId = {};
  ATLAS.targets.forEach((t) => { byId[t.id] = t; });
  const circById = {};
  ATLAS.circuits.forEach((c) => { circById[c.id] = c; });

  let selected = null, activeCircuit = null, activeGroup = null, activeIndication = null;
  let winPref = null;

  const el = {
    list: document.getElementById('list'),
    dossier: document.getElementById('dossier'),
    circuit: document.getElementById('circuit'),
    search: document.getElementById('search'),
    chips: document.getElementById('chips'),
    groups: document.getElementById('groups'),
    slice: document.getElementById('slice'),
    sliceAxis: document.getElementById('sliceAxis'),
    count: document.getElementById('count')
  };

  const used = {};
  ATLAS.targets.forEach((t) => t.indications.forEach((i) => { used[i] = (used[i] || 0) + 1; }));
  const allIndications = ATLAS.indications.filter((i) => used[i]);

  function renderChips() {
    el.chips.innerHTML = allIndications.map((i) =>
      '<button class="chip' + (activeIndication === i ? ' on' : '') + '" data-ind="' + i + '">' +
      i + '<b>' + used[i] + '</b></button>'
    ).join('');
  }
  function renderGroups() {
    el.groups.innerHTML = ATLAS.groups.map((g) =>
      '<button class="gchip' + (activeGroup === g.id ? ' on' : '') + '" data-grp="' + g.id + '" ' +
      'style="--h:' + g.hue + '">' + g.zh + '</button>'
    ).join('');
  }

  function filtered() {
    const q = (el.search.value || '').trim().toLowerCase();
    return ATLAS.targets.filter((t) => {
      if (activeGroup && t.group !== activeGroup) return false;
      if (activeIndication && t.indications.indexOf(activeIndication) < 0) return false;
      if (!q) return true;
      return (t.zh + t.en + t.abbr + t.id + t.indications.join('')).toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderList() {
    const items = filtered();
    el.count.textContent = items.length + ' / ' + ATLAS.targets.length;
    let html = '';
    ATLAS.groups.forEach((g) => {
      const sub = items.filter((t) => t.group === g.id);
      if (!sub.length) return;
      html += '<h3 style="--h:' + g.hue + '">' + g.zh + '<em>' + g.en + '</em></h3>';
      html += sub.map((t) => {
        const win = bestWindow(t._p, t.window, t.id);
        return '<button class="row' + (selected === t ? ' on' : '') + '" data-id="' + t.id + '" style="--h:' +
          groupHue[t.group] + '">' +
          '<span class="rn">' + t.zh.replace(/（.*/, '') + '<i>' + t.abbr + '</i></span>' +
          '<span class="rm">' + Math.round(win.path) + ' mm · ' + fmtVol(t.vol) + '</span>' +
          '</button>';
      }).join('');
    });
    el.list.innerHTML = html || '<p class="empty">没有匹配的靶点。清除筛选或换个关键词。</p>';
  }

  function fmtVol(v) {
    if (v < 1) return v.toFixed(2) + ' mm³';
    if (v < 1000) return Math.round(v) + ' mm³';
    return (v / 1000).toFixed(1) + ' cm³';
  }
  function ratioClass(r) {
    if (r <= 1.5) return 'ok';
    if (r <= 8) return 'warn';
    return 'bad';
  }

  /* --- 参数状态 --- */
  const P = { f: 500, isppa: 10, dc: 30, prf: 100, dur: 40, aperture: 60, standoff: 0 };

  function currentAcoustics() {
    if (!selected) return null;
    const win = bestWindow(selected._p, winPref || selected.window, selected.id);
    const ac = acoustics({
      f: P.f, isppa: P.isppa, dc: P.dc, dur: P.dur, standoff: P.standoff,
      path: win.path, aperture: P.aperture, skull: win.skull
    });
    ac.win = win;
    ac.ratio = ac.vol / selected.vol;
    return ac;
  }

  function renderDossier() {
    if (!selected) {
      el.dossier.innerHTML =
        '<div class="placeholder"><p>从左侧选择靶点，或直接点击脑内的发光节点。</p>' +
        '<p class="sm">右栏会给出该靶点的效应、证据强度、推荐声窗，以及在当前参数下焦域能否与核团尺度匹配。</p></div>';
      clearBeam();
      return;
    }
    const t = selected, ac = currentAcoustics(), win = ac.win;
    const g = ATLAS.groups.find((x) => x.id === t.group);

    let h = '';
    h += '<div class="dhead" style="--h:' + g.hue + '">' +
      '<h2>' + t.zh + '</h2><p>' + t.en + ' · ' + t.abbr + '</p>' +
      '<div class="dtags">' + t.indications.map((i) => '<span>' + i + '</span>').join('') + '</div></div>';

    h += '<section class="dsec"><h4>刺激后效应</h4><p>' + t.effect + '</p>' +
      '<p class="kv"><b>方向</b>' + t.direction + '</p></section>';

    h += '<section class="dsec"><h4>靶向可达性</h4><table class="tbl">' +
      row('MNI 坐标', t.mni.join(', ')) +
      row('结构体积（单侧）', fmtVol(t.vol)) +
      row('推荐声窗', win.zh + ' · ' + win.note) +
      row('头皮到靶点', Math.round(win.path) + ' mm') +
      row('入射角', win.incidence.toFixed(0) + '°' + (win.incidence > 35 ? ' ⚠ 偏大' : '')) +
      row('颅骨厚度估计', win.skull.toFixed(1) + ' mm') +
      '</table></section>';

    h += '<section class="dsec sel-metric"><h4>焦域与选择性</h4><table class="tbl">' +
      row('波长 λ', ac.lam.toFixed(2) + ' mm') +
      row('F 数', ac.Fnum.toFixed(2) +
        (ac.FnumRaw < 0.65 ? ' <b class="bad">声程过短，需加导声柱或缩小孔径</b>' : '')) +
      row('几何焦距', Math.round(ac.focal) + ' mm') +
      row('焦域 横向×轴向', ac.lat.toFixed(1) + ' × ' + ac.ax.toFixed(1) + ' mm') +
      row('焦域体积', Math.round(ac.vol) + ' mm³') +
      '</table>' +
      '<div class="ratio ' + ratioClass(ac.ratio) + '"><b>' +
      (ac.ratio < 1 ? '焦域小于核团' : ac.ratio.toFixed(ac.ratio > 20 ? 0 : 1) + ' ×') +
      '</b><span>焦域体积 / 核团体积</span></div>' +
      '<p class="note">' + selectivityNote(ac.ratio) + '</p></section>';

    h += '<section class="dsec"><h4>剂量与安全裕度</h4><table class="tbl">' +
      row('插入损失（颅骨+脑）', ac.dBtot.toFixed(1) + ' dB') +
      row('在体 I<sub>sppa</sub>', ac.isppaIn.toFixed(2) + ' W/cm²') +
      row('负压峰值', ac.pNeg.toFixed(2) + ' MPa') +
      row('MI', ac.MI.toFixed(2) + (ac.MI > 1.9 ? ' <b class="bad">超 1.9</b>' : ' <b class="ok">≤ 1.9</b>')) +
      row('自由场 I<sub>spta</sub>', (P.isppa * P.dc / 100 * 1000).toFixed(0) + ' mW/cm²') +
      row('在体 I<sub>spta</sub>', (ac.ispta * 1000).toFixed(0) + ' mW/cm²') +
      row('温升上界（无灌注）', ac.dT.toFixed(2) + ' °C' + (ac.dT > 2 ? ' <b class="bad">超 2 °C</b>' : ' <b class="ok">≤ 2 °C</b>')) +
      '</table><p class="note">温升为忽略灌注与颅骨产热的一阶估计，仅用于快速排除明显越界的参数组合，不能替代仿真。</p></section>';

    if (t.evidence && t.evidence.length) {
      h += '<section class="dsec"><h4>人体证据</h4>' + t.evidence.map((e) =>
        '<div class="ev"><b>' + e.t + (e.y ? ' (' + e.y + ')' : '') + '</b>' +
        '<span class="lvl ' + lvlClass(e.lvl) + '">' + e.lvl + (e.n ? ' · n=' + e.n : '') + '</span>' +
        '<p>' + e.o + '</p></div>').join('') + '</section>';
    }

    h += '<section class="dsec caveat"><h4>工程与解释上的限定</h4><p>' + t.caveat + '</p></section>';

    if (t.circuits && t.circuits.length) {
      h += '<section class="dsec"><h4>所在环路</h4><div class="clinks">' +
        t.circuits.map((c) => circById[c] ?
          '<button class="clink' + (activeCircuit && activeCircuit.id === c ? ' on' : '') +
          '" data-circ="' + c + '">' + circById[c].zh + '</button>' : '').join('') +
        '</div></section>';
    }

    h += '<div class="dact"><button id="exportBtn" class="act">导出协议卡 JSON</button>' +
      '<button id="copyBtn" class="act ghost">复制摘要</button></div>';

    el.dossier.innerHTML = h;
    el.dossier.scrollTop = 0;
    drawBeam(t, win, ac, P.aperture, P.standoff);
    syncWindowButtons(win.id);
  }

  function row(k, v) { return '<tr><th>' + k + '</th><td>' + v + '</td></tr>'; }
  function lvlClass(l) {
    if (/侵入式|II 期|获批/.test(l)) return 'l3';
    if (/人体/.test(l)) return 'l2';
    if (/灵长类|小样本|个案|早期/.test(l)) return 'l1';
    return 'l0';
  }
  function selectivityNote(r) {
    if (r < 1) return '焦域小于结构本身，可在结构内部做亚区定位——这是极少数情况。';
    if (r <= 1.5) return '焦域与核团尺度相当，仍会覆盖紧邻结构，靶向宣称应表述为"以该核团为中心"。';
    if (r <= 8) return '焦域为核团数倍，效应是焦域内多个结构的加权和；行为学方向由参数决定的募集比例给出，不是先验的。';
    if (r <= 100) return '焦域比核团大一个量级以上。此时"靶向该核团"在物理上只能是区域性表述，任何核团级选择性宣称都需要额外的独立证据。';
    return '相差两个数量级以上。该结构在当前频率下不可作为独立靶点，只能作为区域刺激中的一个成分来讨论。';
  }

  function syncWindowButtons(activeId) {
    document.querySelectorAll('[data-win]').forEach((b) => {
      b.classList.toggle('on', b.dataset.win === activeId);
    });
  }

  /* --- 环路面板 --- */
  function renderCircuitPanel() {
    if (!activeCircuit) {
      el.circuit.innerHTML = '<div class="cempty">' +
        ATLAS.circuits.map((c) => '<button class="cpick" data-circ="' + c.id + '">' + c.zh + '</button>').join('') +
        '</div>';
      drawCircuit3D(null);
      return;
    }
    const c = activeCircuit;
    const posMap = {}; c.nodes.forEach((n) => { posMap[n.id] = n.pos; });

    let paths = '', dots = '', i = 0;
    c.edges.forEach((e) => {
      const a = posMap[e[0]], b = posMap[e[1]];
      if (!a || !b) return;
      const nt = ATLAS.nt[e[2]] || ATLAS.nt.mix;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const nx = -dy, ny = dx, nl = Math.hypot(nx, ny) || 1;
      const cx = mx + nx / nl * 9, cy = my + ny / nl * 9;
      const d = 'M' + a[0] + ' ' + a[1] + ' Q' + cx + ' ' + cy + ' ' + b[0] + ' ' + b[1];
      paths += '<path d="' + d + '" stroke="' + nt.color + '" class="edge" ' +
        'style="animation-delay:' + (i * -0.35) + 's"/>';
      paths += '<path d="' + d + '" stroke="' + nt.color + '" class="edgebase"/>';
      const tx = a[0] + (cx - a[0]) * 0.62 + (b[0] - cx) * 0.16;
      const ty = a[1] + (cy - a[1]) * 0.62 + (b[1] - cy) * 0.16;
      dots += '<text x="' + tx + '" y="' + ty + '" class="sign" fill="' + nt.color + '">' + nt.sign + '</text>';
      i++;
    });

    let nodesSvg = '';
    c.nodes.forEach((n) => {
      const t = byId[n.id];
      const label = t ? t.abbr : (n.zh || n.id);
      const isT = !!t;
      nodesSvg += '<g class="cnode' + (isT ? ' t' : '') + (selected && selected.id === n.id ? ' on' : '') +
        '" data-node="' + n.id + '" transform="translate(' + n.pos[0] + ',' + n.pos[1] + ')">' +
        '<circle r="6.4"/><text y="1.6">' + label + '</text>' +
        '<text y="12.5" class="sub">' + (t ? t.zh.replace(/（.*/, '') : (n.zh || '')) + '</text></g>';
    });

    el.circuit.innerHTML =
      '<div class="cwrap">' +
      '<div class="cinfo"><div class="ctitle"><h3>' + c.zh + '</h3><p>' + c.en + '</p></div>' +
      '<div class="ctags">' + c.indications.map((i) =>
        '<button class="chip' + (activeIndication === i ? ' on' : '') + '" data-ind="' + i + '">' + i + '</button>'
      ).join('') + '</div>' +
      '<p class="cthesis">' + c.thesis + '</p>' +
      '<div class="clegend">' + Object.keys(ATLAS.nt).map((k) =>
        '<span><i style="background:' + ATLAS.nt[k].color + '"></i>' + ATLAS.nt[k].zh + '</span>').join('') + '</div>' +
      '<div class="centry"><b>可介入节点</b>' + c.entry.map((id) => byId[id] ?
        '<button class="clink" data-id="' + id + '">' + byId[id].zh.replace(/（.*/, '') + '</button>' : '').join('') +
      '</div><button class="cback">← 全部环路</button></div>' +
      '<svg class="cmap" viewBox="-6 -6 112 112" preserveAspectRatio="xMidYMid meet">' +
      paths + dots + nodesSvg + '</svg></div>';

    drawCircuit3D(c);
  }

  /* --- 参数沙盒 --- */
  function renderSandbox() {
    const box = document.getElementById('sandbox');
    box.innerHTML =
      slider('f', '频率', P.f, 200, 1000, 5, 'kHz') +
      slider('isppa', '自由场 I<sub>sppa</sub>', P.isppa, 1, 40, 0.5, 'W/cm²') +
      slider('dc', '占空比', P.dc, 1, 100, 1, '%') +
      slider('prf', 'PRF', P.prf, 1, 1000, 1, 'Hz') +
      slider('dur', '单次声照时长', P.dur, 0.1, 120, 0.1, 's') +
      slider('aperture', '换能器孔径', P.aperture, 20, 120, 1, 'mm') +
      slider('standoff', '导声柱/水囊', P.standoff, 0, 60, 1, 'mm') +
      '<div class="presets"><b>已发表参数集</b>' +
      ATLAS.protocols.filter((p) => p.f).map((p) =>
        '<button class="pset" data-p="' + p.id + '" title="' + p.outcome + '">' + p.name + '</button>').join('') +
      '</div>' +
      '<div class="wins"><b>声窗</b>' + Object.keys(WINDOWS).map((k) =>
        '<button class="wbtn" data-win="' + k + '">' + WINDOWS[k].zh + '</button>').join('') +
      '<button class="wbtn" data-win="">自动</button></div>';
  }
  function slider(k, label, v, min, max, step, unit) {
    return '<label class="sl"><span>' + label + '<b id="v_' + k + '">' + v + '</b><i>' + unit + '</i></span>' +
      '<input type="range" data-p="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"></label>';
  }

  /* --- 交互绑定 --- */
  function select(id) {
    selected = byId[id] || null;
    labelsDirty = true;
    if (selected && selected.circuits && selected.circuits.length) {
      const inCurrent = activeCircuit && selected.circuits.indexOf(activeCircuit.id) >= 0;
      if (!inCurrent) activeCircuit = circById[selected.circuits[0]] || activeCircuit;
    }
    location.hash = selected ? 'target=' + selected.id : '';
    renderList(); renderDossier(); renderCircuitPanel();
  }

  document.addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (row) { select(row.dataset.id); return; }
    const cl = e.target.closest('.clink[data-id]');
    if (cl) { select(cl.dataset.id); return; }
    const cc = e.target.closest('[data-circ]');
    if (cc) {
      activeCircuit = circById[cc.dataset.circ];
      labelsDirty = true;
      renderCircuitPanel(); renderDossier();
      document.getElementById('circuit').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'nearest' });
      return;
    }
    const cn = e.target.closest('.cnode.t');
    if (cn) { select(cn.dataset.node); return; }
    if (e.target.closest('.cback')) { activeCircuit = null; labelsDirty = true; renderCircuitPanel(); return; }
    const ch = e.target.closest('[data-ind]');
    if (ch) {
      activeIndication = activeIndication === ch.dataset.ind ? null : ch.dataset.ind;
      renderChips(); renderList(); return;
    }
    const gp = e.target.closest('[data-grp]');
    if (gp) {
      activeGroup = activeGroup === gp.dataset.grp ? null : gp.dataset.grp;
      labelsDirty = true;
      renderGroups(); renderList(); return;
    }
    const wb = e.target.closest('[data-win]');
    if (wb) { winPref = wb.dataset.win || null; renderDossier(); return; }
    const ps = e.target.closest('[data-p].pset');
    if (ps) {
      const pr = ATLAS.protocols.find((x) => x.id === ps.dataset.p);
      if (pr) {
        ['f', 'isppa', 'dc', 'prf', 'dur'].forEach((k) => { if (pr[k] != null) P[k] = pr[k]; });
        renderSandbox(); renderDossier();
        if (pr.target && byId[pr.target]) select(pr.target);
      }
      return;
    }
    const vb = e.target.closest('[data-view]');
    if (vb) {
      const v = VIEWS[vb.dataset.view];
      if (v) { cam.theta = v.theta; cam.phi = v.phi; idle = 0; }
      return;
    }
    if (e.target.id === 'exportBtn') exportJSON();
    if (e.target.id === 'copyBtn') copySummary();
  });

  document.addEventListener('input', (e) => {
    const p = e.target.dataset.p;
    if (p && e.target.type === 'range') {
      P[p] = parseFloat(e.target.value);
      const lab = document.getElementById('v_' + p);
      if (lab) lab.textContent = P[p];
      renderDossier();
    }
    if (e.target.id === 'search') renderList();
    if (e.target.id === 'slice' || e.target.id === 'sliceAxis') updateClip();
  });

  function updateClip() {
    const v = parseFloat(el.slice.value);
    const axis = el.sliceAxis.value;
    if (v >= 99) { clipUniform.value.set(1, 0, 0, 9999); return; }
    const map = {
      sag: new THREE.Vector3(1, 0, 0),
      cor: new THREE.Vector3(0, 0, -1),
      ax: new THREE.Vector3(0, -1, 0)
    };
    const n = map[axis] || map.sag;
    const span = 110;
    clipUniform.value.set(n.x, n.y, n.z, -span + (v / 100) * (span * 2));
  }

  function protocolCard() {
    const ac = currentAcoustics();
    return {
      target: { id: selected.id, zh: selected.zh, en: selected.en, mni: selected.mni, volume_mm3: selected.vol },
      window: { id: ac.win.id, zh: ac.win.zh, path_mm: +ac.win.path.toFixed(1), incidence_deg: +ac.win.incidence.toFixed(1), skull_mm: ac.win.skull },
      parameters: { frequency_kHz: P.f, isppa_freefield_Wcm2: P.isppa, duty_cycle_pct: P.dc, prf_Hz: P.prf, sonication_s: P.dur, aperture_mm: P.aperture },
      derived: {
        wavelength_mm: +ac.lam.toFixed(2), f_number: +ac.Fnum.toFixed(2),
        focal_lateral_mm: +ac.lat.toFixed(2), focal_axial_mm: +ac.ax.toFixed(2),
        focal_volume_mm3: +ac.vol.toFixed(1), focal_to_structure_ratio: +ac.ratio.toFixed(2),
        insertion_loss_dB: +ac.dBtot.toFixed(1), isppa_insitu_Wcm2: +ac.isppaIn.toFixed(2),
        p_neg_MPa: +ac.pNeg.toFixed(3), MI: +ac.MI.toFixed(2),
        ispta_freefield_mWcm2: +(P.isppa * P.dc / 100 * 1000).toFixed(0),
        ispta_insitu_mWcm2: +(ac.ispta * 1000).toFixed(0), delta_T_upper_C: +ac.dT.toFixed(2)
      },
      circuits: selected.circuits,
      caveat: selected.caveat,
      disclaimer: '估算口径，供工程设计与讨论使用；不构成临床方案。安全水平参照 ITRUSST 共识。',
      generated: new Date().toISOString()
    };
  }
  function exportJSON() {
    if (!selected) return;
    const blob = new Blob([JSON.stringify(protocolCard(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lifu-protocol-' + selected.id + '.json';
    a.click(); URL.revokeObjectURL(a.href);
  }
  function copySummary() {
    if (!selected) return;
    const ac = currentAcoustics();
    const s = [
      selected.zh + '（' + selected.en + '，MNI ' + selected.mni.join(', ') + '）',
      '声窗 ' + ac.win.zh + '，声程 ' + Math.round(ac.win.path) + ' mm，入射角 ' + ac.win.incidence.toFixed(0) + '°',
      P.f + ' kHz / ' + P.isppa + ' W·cm⁻² / DC ' + P.dc + '% / PRF ' + P.prf + ' Hz / ' + P.dur + ' s',
      '焦域 ' + ac.lat.toFixed(1) + '×' + ac.ax.toFixed(1) + ' mm（' + Math.round(ac.vol) + ' mm³），为结构体积的 ' + ac.ratio.toFixed(1) + ' 倍',
      'MI ' + ac.MI.toFixed(2) + '，Ispta ' + (ac.ispta * 1000).toFixed(0) + ' mW/cm²，温升上界 ' + ac.dT.toFixed(2) + ' °C',
      '限定：' + selected.caveat
    ].join('\n');
    navigator.clipboard.writeText(s).then(() => {
      const b = document.getElementById('copyBtn');
      if (b) { b.textContent = '已复制'; setTimeout(() => { b.textContent = '复制摘要'; }, 1600); }
    });
  }

  /* --- 安全条 --- */
  document.getElementById('safety').innerHTML =
    ATLAS.safety.items.map((i) => '<span><b>' + i.k + '</b> ' + i.v + '</span>').join('') +
    '<em>' + ATLAS.safety.src + '</em>';

  /* --- 启动 --- */
  renderChips(); renderGroups(); renderList(); renderSandbox(); renderDossier(); renderCircuitPanel();
  resize(); updateClip(); tick();

  const h = location.hash.match(/target=(\w+)/);
  if (h && byId[h[1]]) select(h[1]);
  else select('AMY');
  window.addEventListener('hashchange', () => {
    const m = location.hash.match(/target=(\w+)/);
    if (m && byId[m[1]] && (!selected || selected.id !== m[1])) select(m[1]);
  });
})();
