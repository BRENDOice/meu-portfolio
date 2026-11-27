// ==============================================================================
// AVATAR 3D INTERATIVO — BRENDO LIMA (ENGENHARIA DE SOFTWARE)
// Desenvolvido com Three.js procedural (Sem dependência de arquivos externos GLB)
// Personalizado com fidelidade às fotos do Brendo:
// - Cabelo cacheado definido com mechas/luzes loiras e douradas no topo
// - Óculos redondos finos de metal (armagem escura característica)
// - Bigode sutil alinhado
// - Tom de pele moreno claro/quente
// - Moletom Tech em Azul Marinho Profundo & Ciano Elétrico Neon
// ==============================================================================

(function () {
  "use strict";

  // ----------------------------------------------------------------------------
  // 1. CONFIGURAÇÃO DE CORES & PROPORÇÕES
  // ----------------------------------------------------------------------------
  const COLORS = {
    skin: 0xb57850,       // Moreno claro / caramelo quente
    nose: 0xbf7e55,       // Nariz com tom levemente mais quente
    earInner: 0x864f30,   // Sombra anatômica da orelha
    mouth: 0x3d1c14,      // Linha labial natural
    
    // Cabelo: Raiz preta/castanho escura + cachos loiros dourados marcantes
    hairDark: 0x130e0a,
    hairBlonde: 0xd6ba72,
    hairBlondeLight: 0xedd597,
    
    eye: 0x0a090c,
    brow: 0x18120e,
    
    // Óculos redondos finos
    glasses: 0x1b1d24,
    lens: 0x80e8ff,
    
    // Moletom Cyberpunk / Tech
    hoodie: 0x091428,     // Azul marinho profundo
    trim: 0x00f0ff,       // Ciano elétrico neon
    string: 0x00d4e6,     // Cordões em ciano
  };

  const HEAD = { rx: 0.86, ry: 1.05, rz: 0.84, n: 2.5, jaw: 0.1, front: 0.95 };
  let THREE = window.THREE;

  function initWhenReady() {
    try {
      if (!window.THREE) {
        console.warn("[Avatar 3D]: Aguardando Three.js ser carregado...");
        setTimeout(initWhenReady, 100);
        return;
      }
      THREE = window.THREE;
      initAvatarViewer("avatarCanvas");
    } catch (err) {
      console.error(err);
      const s = document.getElementById("status");
      if (s) s.innerText = "INIT_ERROR: " + err.message + "\n" + err.stack;
    }
  }

  // Deformação superelipsoide da cabeça
  function deform(v) {
    const n = HEAD.n;
    const len = (Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (1 / n);
    v.multiplyScalar(1 / (len || 1));
    const t = Math.max(0, -v.y);
    v.x *= HEAD.rx * (1 - HEAD.jaw * t * t);
    v.z *= HEAD.rz * (1 - 0.1 * t) * (v.z > 0 ? HEAD.front : 1);
    v.y *= HEAD.ry;
    return v;
  }

  // Profundidade Z na face para ancorar olhos, nariz, sobrancelhas e óculos
  function surfaceZ(x, y) {
    const n = HEAD.n;
    const uy = y / HEAD.ry;
    const t = Math.max(0, -uy);
    const ux = x / (HEAD.rx * (1 - HEAD.jaw * t * t));
    const inner = 1 - Math.abs(ux) ** n - Math.abs(uy) ** n;
    const uz = Math.max(0, inner) ** (1 / n);
    return uz * HEAD.rz * (1 - 0.1 * t) * HEAD.front;
  }

  function headShell({ scale = 1, thetaLength = Math.PI, tilt = 0 } = {}) {
    const g = new THREE.SphereGeometry(1, 48, 36, 0, Math.PI * 2, 0, thetaLength);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const xAxis = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyAxisAngle(xAxis, tilt);
      deform(v).multiplyScalar(scale);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  function mesh(geo, mat, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.scale.set(...s);
    m.rotation.set(...r);
    return m;
  }

  function taperedTube(curve, radius, mat, taper = () => 1, segs = 48, radial = 12) {
    const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
    const pos = g.attributes.position;
    const v = new THREE.Vector3(), c = new THREE.Vector3();

    for (let i = 0; i <= segs; i++) {
      curve.getPointAt(i / segs, c);
      const f = taper(i / segs);
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(f).add(c);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    return mat ? new THREE.Mesh(g, mat) : g;
  }

  function faceTube(points, radius, mat, { lift = 0.01, taper } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y]) => new THREE.Vector3(x, y, surfaceZ(x, y) + lift))
    );
    return taperedTube(curve, radius, mat, taper);
  }

  const roundEnds = (u) => Math.sin(Math.PI * u) ** 0.35;

  // ----------------------------------------------------------------------------
  // 2. MATERIAIS REALISTAS (PBR)
  // ----------------------------------------------------------------------------
  function makeMaterials() {
    const fabric = (color) => new THREE.MeshPhysicalMaterial({
      color: color,
      roughness: 0.82,
      sheen: 0.4,
      sheenColor: new THREE.Color(color),
    });

    return {
      skin: new THREE.MeshPhysicalMaterial({
        color: COLORS.skin,
        roughness: 0.54,
        sheen: 0.35,
        sheenColor: new THREE.Color(0xffb590),
        clearcoat: 0.06,
      }),
      nose: new THREE.MeshPhysicalMaterial({
        color: COLORS.nose,
        roughness: 0.5,
        sheen: 0.4,
        sheenColor: new THREE.Color(0xffaf88),
        clearcoat: 0.08,
      }),
      earInner: new THREE.MeshStandardMaterial({ color: COLORS.earInner, roughness: 0.7 }),
      mouth: new THREE.MeshStandardMaterial({ color: COLORS.mouth, roughness: 0.6 }),
      hairBase: new THREE.MeshStandardMaterial({ color: COLORS.hairDark, roughness: 0.8 }),
      curls: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.38,
        clearcoat: 0.28,
      }),
      eye: new THREE.MeshPhysicalMaterial({
        color: COLORS.eye,
        roughness: 0.1,
        clearcoat: 1.0,
      }),
      brow: new THREE.MeshStandardMaterial({ color: COLORS.brow, roughness: 0.6 }),
      glasses: new THREE.MeshStandardMaterial({
        color: COLORS.glasses,
        metalness: 0.85,
        roughness: 0.25,
      }),
      lens: new THREE.MeshPhysicalMaterial({
        color: COLORS.lens,
        transparent: true,
        opacity: 0.2,
        roughness: 0.05,
      }),
      hoodie: fabric(COLORS.hoodie),
      trim: new THREE.MeshStandardMaterial({
        color: COLORS.trim,
        roughness: 0.4,
        emissive: new THREE.Color(COLORS.trim),
        emissiveIntensity: 0.2,
      }),
      string: new THREE.MeshStandardMaterial({ color: COLORS.string, roughness: 0.5 }),
    };
  }

  // ----------------------------------------------------------------------------
  // 3. CABELO CACHEADO COM LUZES LOIRAS & ROSTO
  // ----------------------------------------------------------------------------
  function ringletGeometry() {
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const a = t * 1.55 * Math.PI * 2;
      const r = 1 - 0.55 * t;
      pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0.75 * t));
    }
    const taper = (u) => (1 - 0.55 * u) * Math.min(1, u * 8) ** 0.5 * Math.min(1, (1 - u) * 10) ** 0.6;
    return taperedTube(new THREE.CatmullRomCurve3(pts), 0.48, null, taper, 48, 10);
  }

  function buildHair(M) {
    const group = new THREE.Group();
    const THETA = 1.95, TILT = -0.9;
    const xAxis = new THREE.Vector3(1, 0, 0);

    // Base do couro cabeludo
    group.add(new THREE.Mesh(headShell({ scale: 1.02, thetaLength: THETA, tilt: TILT }), M.hairBase));

    const COUNT = 160, FRINGE = 30;
    const curlsGeo = ringletGeometry();
    const curls = new THREE.InstancedMesh(curlsGeo, M.curls, COUNT + FRINGE + 1);

    const dark = new THREE.Color(COLORS.hairDark);
    const blonde = new THREE.Color(COLORS.hairBlonde);
    const blondeLight = new THREE.Color(COLORS.hairBlondeLight);

    const tmp = new THREE.Object3D(), col = new THREE.Color();
    const Z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), spin = new THREE.Quaternion();
    const cosMax = Math.cos(THETA);
    let i = 0;

    while (i < COUNT + FRINGE) {
      const fringe = i >= COUNT;
      const y = fringe
        ? Math.cos(THETA - 0.05 - Math.random() * 0.28)
        : cosMax + Math.random() * (1 - cosMax);

      const phi = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      const v = new THREE.Vector3(r * Math.cos(phi), y, r * Math.sin(phi));
      const u = Math.acos(y) / THETA;

      deform(v.applyAxisAngle(xAxis, TILT));
      if (fringe && v.z < 0.42) continue;
      if (Math.abs(v.x) > 0.7 && v.y > -0.4 && v.y < 0.22 && v.z > -0.3) continue;

      n.copy(v).normalize();
      const depth = (0.08 + 0.14 * (1 - u)) * (0.6 + 0.4 * Math.random());
      tmp.position.copy(v).addScaledVector(n, depth);
      n.x += (Math.random() - 0.5) * 0.7;
      n.y += (Math.random() - 0.5) * 0.7;
      tmp.quaternion.setFromUnitVectors(Z, n.normalize());
      tmp.quaternion.multiply(spin.setFromAxisAngle(Z, Math.random() * Math.PI * 2));
      tmp.scale.setScalar(0.16 + Math.random() * 0.08);
      tmp.updateMatrix();

      curls.setMatrixAt(i, tmp.matrix);

      // Cachos no topo e frente recebem as luzes loiras características
      const isTopOrFront = v.y > 0.22 || fringe || v.z > 0.45;
      if (isTopOrFront) {
        col.copy(blonde).lerp(blondeLight, Math.random() * 0.8);
      } else {
        col.copy(dark).lerp(blonde, Math.random() < 0.35 ? 0.6 : 0.05);
      }

      curls.setColorAt(i, col);
      i++;
    }

    // Cacho saliente no topo
    tmp.position.copy(deform(new THREE.Vector3(0.05, 1, 0.1).normalize())).multiplyScalar(1.2);
    tmp.quaternion.setFromUnitVectors(Z, new THREE.Vector3(0.15, 1, 0.25).normalize());
    tmp.scale.setScalar(0.18);
    tmp.updateMatrix();
    curls.setMatrixAt(COUNT + FRINGE, tmp.matrix);
    curls.setColorAt(COUNT + FRINGE, blondeLight);

    group.add(curls);
    return group;
  }

  // ----------------------------------------------------------------------------
  // 4. ÓCULOS REDONDOS METÁLICOS & DETALHES FACIAIS
  // ----------------------------------------------------------------------------
  function buildGlasses(M, head) {
    const glasses = new THREE.Group();
    const wireMat = M.glasses;
    const lensMat = M.lens;

    for (const s of [-1, 1]) {
      const x = s * 0.3;
      const y = 0.06;
      const z = surfaceZ(x, y) + 0.09;

      // Aro redondo fino
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 16, 48), wireMat);
      rim.position.set(x, y, z);
      glasses.add(rim);

      // Lente translúcida
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.174, 32), lensMat);
      lens.position.set(x, y, z - 0.002);
      glasses.add(lens);

      // Haste lateral conectando em direção à orelha
      const earX = s * 0.88;
      const earY = -0.06;
      const earZ = -0.05;
      const templeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x + s * 0.18, y, z - 0.01),
        new THREE.Vector3(s * 0.55, y + 0.01, z * 0.55),
        new THREE.Vector3(earX, earY, earZ),
      ]);
      const temple = new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 20, 0.009, 8, false), wireMat);
      glasses.add(temple);
    }

    // Ponte central sobre o nariz
    const bridgeZ = surfaceZ(0, 0.09) + 0.095;
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.13, 0.06, surfaceZ(-0.13, 0.06) + 0.09),
      new THREE.Vector3(0, 0.10, bridgeZ),
      new THREE.Vector3(0.13, 0.06, surfaceZ(0.13, 0.06) + 0.09),
    ]);
    const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 16, 0.01, 8, false), wireMat);
    glasses.add(bridge);

    head.add(glasses);
    return glasses;
  }

  function buildFace(M, head) {
    // Nariz suave
    head.add(mesh(new THREE.SphereGeometry(1, 32, 24), M.nose, {
      p: [0, -0.17, surfaceZ(0, -0.17) + 0.025],
      s: [0.15, 0.11, 0.12],
    }));

    // Bigode fino alinhado
    const mustache = faceTube(
      [[-0.14, -0.29], [-0.07, -0.27], [0, -0.28], [0.07, -0.27], [0.14, -0.29]],
      0.014,
      M.brow,
      { lift: 0.006, taper: (u) => Math.sin(Math.PI * u) ** 0.55 }
    );
    head.add(mustache);

    // Sorriso sutil
    head.add(faceTube(
      [[-0.19, -0.42], [-0.09, -0.46], [0.03, -0.47], [0.14, -0.45], [0.22, -0.41]],
      0.01,
      M.mouth,
      { lift: 0.004, taper: (u) => 0.4 + 0.6 * Math.sin(Math.PI * u) ** 0.5 }
    ));

    // Sobrancelhas marcadas
    const brows = [];
    for (const s of [-1, 1]) {
      const pts = [[0.13, 0.33], [0.24, 0.37], [0.4, 0.375], [0.52, 0.34]].map(([x, y]) => [s * x, y]);
      const brow = faceTube(pts, 0.052, M.brow, { lift: 0.038, taper: roundEnds });
      head.add(brow);
      brows.push(brow);
    }

    // Orelhas
    for (const s of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(s * 0.9, -0.1, -0.04);
      ear.rotation.set(0, s * 0.45, -s * 0.12);
      ear.add(mesh(new THREE.SphereGeometry(1, 32, 24), M.skin, { s: [0.12, 0.25, 0.2] }));
      ear.add(mesh(new THREE.SphereGeometry(1, 24, 16), M.earInner, { p: [s * 0.05, 0, 0.02], s: [0.05, 0.15, 0.11] }));
      head.add(ear);
    }

    // Adiciona óculos característicos
    buildGlasses(M, head);

    return { brows };
  }

  function buildEye(M, side) {
    const base = new THREE.Vector2(side * 0.3, 0.06);
    const group = new THREE.Group();
    const eyeMesh = mesh(new THREE.SphereGeometry(1, 32, 24), M.eye, { s: [0.085, 0.12, 0.055] });
    group.add(eyeMesh);
    group.position.set(base.x, base.y, surfaceZ(base.x, base.y) + 0.02);
    return { group, base, eyeMesh };
  }

  // ----------------------------------------------------------------------------
  // 5. CORPO E MOLETOM TECH
  // ----------------------------------------------------------------------------
  function buildAvatar() {
    const M = makeMaterials();
    const root = new THREE.Group();
    const torso = new THREE.Group();
    root.add(torso);

    const profile = new THREE.SplineCurve([
      [0.001, -0.25], [0.5, -0.28], [1.05, -0.42], [1.42, -0.66],
      [1.66, -1.05], [1.8, -1.7], [1.85, -2.8],
    ].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60);
    profile.push(new THREE.Vector2(0.001, -2.8));

    const bodyGeo = new THREE.LatheGeometry(profile, 72);
    bodyGeo.scale(1, 1, 0.62);

    const navy = new THREE.Color(COLORS.hoodie);
    const cyan = new THREE.Color(COLORS.trim);
    const c = new THREE.Color();
    const bp = bodyGeo.attributes.position;
    const colors = new Float32Array(bp.count * 3);

    for (let i = 0; i < bp.count; i++) {
      const yVal = -bp.getY(i);
      const mixFactor = THREE.MathUtils.smoothstep(yVal, 1.25, 1.34) - THREE.MathUtils.smoothstep(yVal, 1.36, 1.45);
      c.copy(navy).lerp(cyan, Math.max(0, mixFactor) * 0.85);
      colors.set([c.r, c.g, c.b], i * 3);
    }

    bodyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const bodyMat = M.hoodie.clone();
    bodyMat.color.set(0xffffff);
    if (bodyMat.sheenColor) {
      bodyMat.sheenColor.set(0x00f0ff);
    }
    bodyMat.vertexColors = true;
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    torso.add(body);

    // Gola
    const hood = new THREE.Group();
    hood.position.set(0, -0.28, -0.1);
    hood.rotation.x = 0.32;
    hood.add(mesh(new THREE.TorusGeometry(0.56, 0.16, 20, 64), M.hoodie, {
      p: [0, 0.02, -0.08],
      r: [Math.PI / 2, 0, 0],
      s: [1.1, 0.85, 1],
    }));
    hood.add(mesh(new THREE.TorusGeometry(0.45, 0.1, 20, 64), M.trim, {
      p: [0, 0.08, 0.02],
      r: [Math.PI / 2, 0, 0],
      s: [1.1, 0.85, 1.2],
    }));
    torso.add(hood);

    // Cordões
    body.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const frontZ = (x, y) => {
      ray.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(body)[0];
      return hit ? hit.point.z : 0.6;
    };

    for (const s of [-1, 1]) {
      const pts = [[0.2, -0.42], [0.17, -0.7], [0.2, -1.0], [0.17, -1.3]].map(([x, y]) =>
        new THREE.Vector3(s * x, y, frontZ(s * x, y) + 0.04));
      pts[0].z += 0.08;
      const curve = new THREE.CatmullRomCurve3(pts);
      torso.add(taperedTube(curve, 0.026, M.string));
      const end = pts[pts.length - 1];
      torso.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 16), M.trim, {
        p: [end.x, end.y - 0.035, end.z],
      }));
    }

    // Pescoço
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, -0.3, -0.05);
    torso.add(neckPivot);
    neckPivot.add(mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 32), M.skin, { p: [0, 0.35, 0] }));

    // Cabeça
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.55, 0);
    neckPivot.add(headPivot);

    const head = new THREE.Group();
    head.position.set(0, 0.8, 0.05);
    headPivot.add(head);

    head.add(new THREE.Mesh(headShell(), M.skin));
    const { brows } = buildFace(M, head);
    const eyes = [-1, 1].map((s) => buildEye(M, s));
    eyes.forEach((e) => head.add(e.group));
    head.add(buildHair(M));

    return { root, torso, neckPivot, headPivot, head, eyes, brows };
  }

  // ----------------------------------------------------------------------------
  // 6. CONTROLADOR DE CENA & EVENTOS DE CURSOR
  // ----------------------------------------------------------------------------
  function initAvatarViewer(canvasId = "avatarCanvas") {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const container = canvas.parentElement;
    let width = container.clientWidth || 360;
    let height = container.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 50);
    camera.position.set(0, 0.35, 5.0);

    // Iluminação
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.25);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 1.8);
    dirLight.position.set(2.5, 3.5, 4);
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    fillLight.position.set(-3, 1, 2);
    scene.add(fillLight);

    // Rim light ciano nas costas (identidade visual)
    const rimLight = new THREE.DirectionalLight(0x00f0ff, 2.2);
    rimLight.position.set(0, 2.5, -3);
    scene.add(rimLight);

    const avatar = buildAvatar();
    avatar.root.position.set(0, -0.42, 0);
    scene.add(avatar.root);

    // Rastreio de cursor
    let targetX = 0, targetY = 0;
    let currentHeadX = 0, currentHeadY = 0;
    let currentTorsoY = 0;
    let isHovered = false;

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((clientY - rect.top) / rect.height) * 2 - 1);

      targetX = THREE.MathUtils.clamp(x * 0.7, -0.65, 0.65);
      targetY = THREE.MathUtils.clamp(y * 0.55, -0.45, 0.45);
    };

    window.addEventListener("mousemove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onPointerMove, { passive: true });

    container.addEventListener("mouseenter", () => { isHovered = true; });
    container.addEventListener("mouseleave", () => {
      isHovered = false;
      targetX = 0;
      targetY = 0;
    });

    let clickReactionTimer = 0;
    canvas.addEventListener("click", () => {
      clickReactionTimer = 0.45;
    });

    let blinkTimer = 0;
    let isBlinking = false;

    const onResize = () => {
      if (!container) return;
      width = container.clientWidth || 360;
      height = container.clientHeight || 420;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener("resize", onResize, { passive: true });

    let isVisible = true;
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
      }, { threshold: 0.05 });
      observer.observe(container);
    }

    const clock = new THREE.Clock();

    function animate() {
      requestAnimationFrame(animate);
      if (!isVisible) return;

      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      const lerpSpeed = isHovered ? 0.09 : 0.05;
      currentHeadX += (targetX - currentHeadX) * lerpSpeed;
      currentHeadY += (targetY - currentHeadY) * lerpSpeed;
      currentTorsoY += (targetX * 0.25 - currentTorsoY) * lerpSpeed;

      avatar.headPivot.rotation.y = currentHeadX * 0.65;
      avatar.headPivot.rotation.x = -currentHeadY * 0.55;
      avatar.headPivot.rotation.z = -currentHeadX * 0.12;
      avatar.torso.rotation.y = currentTorsoY;

      // Respiração contínua
      const breath = Math.sin(time * 1.8) * 0.008;
      avatar.torso.scale.y = 1 + breath;
      avatar.torso.position.y = Math.sin(time * 1.8) * 0.005;

      // Movimentação sutil das pupilas
      avatar.eyes.forEach((eye) => {
        eye.group.position.x = eye.base.x + currentHeadX * 0.028;
        eye.group.position.y = eye.base.y + currentHeadY * 0.022;
      });

      // Piscar orgânico
      blinkTimer += delta;
      if (blinkTimer > 3.6 + Math.random() * 2) {
        isBlinking = true;
        blinkTimer = 0;
      }

      if (isBlinking) {
        avatar.eyes.forEach((eye) => { eye.eyeMesh.scale.y = 0.06; });
        if (blinkTimer > 0.13) {
          avatar.eyes.forEach((eye) => { eye.eyeMesh.scale.y = 1.0; });
          isBlinking = false;
        }
      }

      // Reação ao clique
      if (clickReactionTimer > 0) {
        clickReactionTimer -= delta;
        avatar.brows.forEach((b) => { b.position.y = 0.038; });
      } else {
        avatar.brows.forEach((b) => { b.position.y = isHovered ? 0.015 : 0; });
      }

      renderer.render(scene, camera);
    }

    animate();
    console.log("%c[Avatar 3D]: Brendo Lima renderizado com sucesso.", "color: #00f0ff; font-weight: bold;");
  }

  window.initAvatarViewer = initAvatarViewer;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWhenReady);
  } else {
    initWhenReady();
  }
})();
