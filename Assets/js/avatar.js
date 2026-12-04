// ==============================================================================
// AVATAR 3D INTERATIVO — BRENDO LIMA (ENGENHARIA DE SOFTWARE)
// Desenvolvido com Three.js procedural (Sem dependência de arquivos externos GLB)
// Personalizado com fidelidade às fotos do Brendo:
// - Rosto estilizado proporcionado com olhos expressivos, nariz e lábios suaves
// - Corte taper fade escuro nas laterais + coroa de cachos loiros definidos
// - Óculos redondos finos de metal (armação escura característica)
// - Moletom crewneck escuro em camadas sobre camiseta branca + corrente prata
// ==============================================================================

(function () {
  "use strict";

  // ----------------------------------------------------------------------------
  // 1. CONFIGURAÇÃO DE CORES & PROPORÇÕES FACIAIS
  // ----------------------------------------------------------------------------
  const COLORS = {
    skin: 0xb67a56,         // Moreno claro / caramelo quente
    skinShadow: 0x9b6240,   // Pálpebra e sombreamento suave
    nose: 0xbc7f5a,         // Nariz levemente aquecido
    earInner: 0x875234,     // Sombra interna da orelha
    upperLip: 0x935548,     // Lábio superior natural
    lowerLip: 0xa66658,     // Lábio inferior natural
    mouthLine: 0x4b241d,    // Divisão sutil entre lábios

    // Cabelo: Fade escuro rente nas laterais + raiz escura + cachos loiros dourados
    hairDark: 0x16110e,
    hairRoot: 0x291e17,
    hairBlonde: 0xd8bc75,
    hairBlondeLight: 0xefd99d,

    // Olhos anatômicos
    sclera: 0xeceef2,
    iris: 0x2b1810,
    pupil: 0x070609,
    brow: 0x18120e,

    // Óculos redondos finos
    glasses: 0x1d222e,
    lens: 0xb8eeff,

    // Roupa: Crewneck streetwear azul-grafite + gola interna branca + corrente prata
    sweater: 0x1e2738,
    sweaterRib: 0x161e2c,
    innerTee: 0xeef2f7,
    silver: 0xdbe3ee,
    accentTag: 0x00d4e6,
  };

  const HEAD = { rx: 0.81, ry: 1.03, rz: 0.83, n: 2.4, jaw: 0.21, front: 0.96 };
  let THREE = window.THREE;

  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function initWhenReady() {
    try {
      if (!window.THREE) {
        setTimeout(initWhenReady, 100);
        return;
      }
      THREE = window.THREE;
      initAvatarViewer("avatarCanvas");
    } catch (err) {
      console.error("[Avatar 3D]: Erro ao inicializar:", err);
    }
  }

  function deform(v) {
    const n = HEAD.n;
    const len = (Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (1 / n);
    v.multiplyScalar(1 / (len || 1));
    const t = Math.max(0, -v.y);
    v.x *= HEAD.rx * (1 - HEAD.jaw * t * t);
    v.z *= HEAD.rz * (1 - 0.11 * t) * (v.z > 0 ? HEAD.front : 1);
    v.y *= HEAD.ry;
    return v;
  }

  function surfaceZ(x, y) {
    const n = HEAD.n;
    const uy = THREE.MathUtils.clamp(y / HEAD.ry, -0.999, 0.999);
    const t = Math.max(0, -uy);
    const ux = x / (HEAD.rx * (1 - HEAD.jaw * t * t));
    const inner = 1 - Math.abs(ux) ** n - Math.abs(uy) ** n;
    const uz = Math.max(0, inner) ** (1 / n);
    return uz * HEAD.rz * (1 - 0.11 * t) * HEAD.front;
  }

  function headShell({ scale = 1, thetaLength = Math.PI, tilt = 0 } = {}) {
    const g = new THREE.SphereGeometry(1, 56, 42, 0, Math.PI * 2, 0, thetaLength);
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

  function taperedTube(curve, radius, mat, taper = () => 1, segs = 36, radial = 10) {
    const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const c = new THREE.Vector3();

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

  function faceTube(points, radius, mat, { lift = 0.01, taper, segs = 36 } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, y]) => new THREE.Vector3(x, y, surfaceZ(x, y) + lift))
    );
    return taperedTube(curve, radius, mat, taper, segs, 10);
  }

  const roundEnds = (u) => Math.sin(Math.PI * u) ** 0.42;

  // ----------------------------------------------------------------------------
  // 2. MATERIAIS PBR NATURAIS
  // ----------------------------------------------------------------------------
  function makeMaterials() {
    const fabric = (color, roughness = 0.88) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness,
        sheen: 0.35,
        sheenRoughness: 0.8,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
      });

    return {
      skin: new THREE.MeshPhysicalMaterial({
        color: COLORS.skin,
        roughness: 0.72,
        sheen: 0.22,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color(0xffbfa0),
      }),
      skinShadow: new THREE.MeshPhysicalMaterial({
        color: COLORS.skinShadow,
        roughness: 0.76,
      }),
      nose: new THREE.MeshPhysicalMaterial({
        color: COLORS.nose,
        roughness: 0.68,
        sheen: 0.24,
        sheenRoughness: 0.75,
        sheenColor: new THREE.Color(0xffb490),
      }),
      earInner: new THREE.MeshStandardMaterial({ color: COLORS.earInner, roughness: 0.82 }),
      upperLip: new THREE.MeshPhysicalMaterial({
        color: COLORS.upperLip,
        roughness: 0.56,
        sheen: 0.2,
      }),
      lowerLip: new THREE.MeshPhysicalMaterial({
        color: COLORS.lowerLip,
        roughness: 0.5,
        sheen: 0.25,
      }),
      mouthLine: new THREE.MeshStandardMaterial({ color: COLORS.mouthLine, roughness: 0.75 }),
      hairBase: new THREE.MeshStandardMaterial({ color: COLORS.hairDark, roughness: 0.9 }),
      curls: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.54,
        sheen: 0.22,
        sheenColor: new THREE.Color(0xfff4d2),
      }),
      sclera: new THREE.MeshPhysicalMaterial({
        color: COLORS.sclera,
        roughness: 0.26,
        clearcoat: 0.35,
      }),
      iris: new THREE.MeshPhysicalMaterial({
        color: COLORS.iris,
        roughness: 0.16,
        clearcoat: 0.9,
      }),
      pupil: new THREE.MeshBasicMaterial({ color: COLORS.pupil }),
      eyeShine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      brow: new THREE.MeshStandardMaterial({ color: COLORS.brow, roughness: 0.72 }),
      glasses: new THREE.MeshStandardMaterial({
        color: COLORS.glasses,
        metalness: 0.82,
        roughness: 0.26,
      }),
      lens: new THREE.MeshPhysicalMaterial({
        color: COLORS.lens,
        transparent: true,
        opacity: 0.06,
        roughness: 0.05,
        depthWrite: false,
      }),
      sweater: fabric(COLORS.sweater, 0.86),
      sweaterRib: fabric(COLORS.sweaterRib, 0.9),
      innerTee: fabric(COLORS.innerTee, 0.82),
      silver: new THREE.MeshStandardMaterial({
        color: COLORS.silver,
        metalness: 0.92,
        roughness: 0.18,
      }),
      accentTag: new THREE.MeshStandardMaterial({
        color: COLORS.accentTag,
        roughness: 0.45,
      }),
    };
  }

  // ----------------------------------------------------------------------------
  // 3. CABELO: FADE LIMPO + COROA DENSA DE CACHOS LOIROS (SEM FAIXA NA TESTA)
  // ----------------------------------------------------------------------------
  function ringletGeometry() {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = t * 1.95 * Math.PI * 2;
      const r = 0.88 - 0.5 * t;
      pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0.72 * t));
    }
    const taper = (u) =>
      (1 - 0.46 * u) * Math.min(1, u * 7) ** 0.5 * Math.min(1, (1 - u) * 9) ** 0.6;
    return taperedTube(new THREE.CatmullRomCurve3(pts), 0.34, null, taper, 38, 8);
  }

  function buildHair(M) {
    const group = new THREE.Group();
    const rand = createRng(20261205);
    const xAxis = new THREE.Vector3(1, 0, 0);

    // Base do fade inclinada para trás para NÃO criar faixa preta artificial na testa
    group.add(
      new THREE.Mesh(
        headShell({ scale: 1.008, thetaLength: 1.62, tilt: -0.72 }),
        M.hairBase
      )
    );

    const THETA = 1.28;
    const TILT = -0.2;
    const COUNT = 260;
    const FRINGE = 65;
    const TOTAL = COUNT + FRINGE;
    const curlsGeo = ringletGeometry();
    const curls = new THREE.InstancedMesh(curlsGeo, M.curls, TOTAL);

    const dark = new THREE.Color(COLORS.hairDark);
    const root = new THREE.Color(COLORS.hairRoot);
    const blonde = new THREE.Color(COLORS.hairBlonde);
    const blondeLight = new THREE.Color(COLORS.hairBlondeLight);

    const tmp = new THREE.Object3D();
    const col = new THREE.Color();
    const Z = new THREE.Vector3(0, 0, 1);
    const n = new THREE.Vector3();
    const spin = new THREE.Quaternion();
    const cosMax = Math.cos(THETA);

    let i = 0;
    let attempts = 0;
    while (i < TOTAL && attempts < 5000) {
      attempts++;
      const fringe = i >= COUNT;
      const y = fringe
        ? Math.cos(THETA - 0.02 - rand() * 0.28)
        : cosMax + rand() * (1 - cosMax);

      const phi = rand() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const v = new THREE.Vector3(r * Math.cos(phi), y, r * Math.sin(phi));
      const u = Math.acos(THREE.MathUtils.clamp(y, -1, 1)) / THETA;

      deform(v.applyAxisAngle(xAxis, TILT));

      // Franja orgânica na linha da testa sem cobrir sobrancelhas
      if (fringe && (v.z < 0.22 || v.y < 0.34)) continue;

      // Laterais limpas acima das orelhas (fade curto acompanhando as têmporas)
      if (v.y < 0.12 && v.z < 0.25) continue;
      if (Math.abs(v.x) > 0.72 && v.y < 0.24) continue;

      n.copy(v).normalize();
      if (n.lengthSq() < 0.0001) continue;

      const depth = (0.045 + 0.08 * (1 - u)) * (0.65 + 0.35 * rand());
      tmp.position.copy(v).addScaledVector(n, depth);

      n.x += (rand() - 0.5) * 0.65;
      n.y += (rand() - 0.5) * 0.55;
      n.z += (rand() - 0.5) * 0.45;
      n.normalize();

      tmp.quaternion.setFromUnitVectors(Z, n);
      tmp.quaternion.multiply(spin.setFromAxisAngle(Z, rand() * Math.PI * 2));
      tmp.scale.setScalar(0.11 + rand() * 0.042);
      tmp.updateMatrix();
      curls.setMatrixAt(i, tmp.matrix);

      const heightFactor = THREE.MathUtils.smoothstep(v.y, 0.34, 0.9);
      const isHighlight = fringe || rand() < 0.22 + heightFactor * 0.72;
      if (isHighlight) {
        col.copy(blonde).lerp(blondeLight, rand() * 0.78);
      } else {
        col.copy(dark).lerp(root, rand() * 0.85);
      }
      curls.setColorAt(i, col);
      i++;
    }

    while (i < TOTAL) {
      tmp.position.set(0, 0.95, 0);
      tmp.scale.setScalar(0.001);
      tmp.updateMatrix();
      curls.setMatrixAt(i, tmp.matrix);
      curls.setColorAt(i, dark);
      i++;
    }

    curls.instanceMatrix.needsUpdate = true;
    if (curls.instanceColor) curls.instanceColor.needsUpdate = true;
    group.add(curls);
    return group;
  }

  // ----------------------------------------------------------------------------
  // 4. ÓCULOS REDONDOS METÁLICOS & ROSTO EQUILIBRADO
  // ----------------------------------------------------------------------------
  function buildGlasses(M, head) {
    const glasses = new THREE.Group();
    const wireMat = M.glasses;
    const lensMat = M.lens;

    for (const s of [-1, 1]) {
      const x = s * 0.29;
      const y = 0.055;
      const z = surfaceZ(x, y) + 0.1;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.0085, 14, 48), wireMat);
      rim.position.set(x, y, z);
      glasses.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), lensMat);
      lens.position.set(x, y, z - 0.002);
      glasses.add(lens);

      const earX = s * 0.84;
      const earY = 0.03;
      const earZ = -0.05;
      const templeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x + s * 0.192, y + 0.01, z - 0.01),
        new THREE.Vector3(s * 0.6, y + 0.02, z * 0.45),
        new THREE.Vector3(earX, earY, earZ),
      ]);
      glasses.add(new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 18, 0.007, 8, false), wireMat));
    }

    const bridgeZ = surfaceZ(0, 0.09) + 0.105;
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.098, 0.065, surfaceZ(-0.098, 0.065) + 0.1),
      new THREE.Vector3(0, 0.095, bridgeZ),
      new THREE.Vector3(0.098, 0.065, surfaceZ(0.098, 0.065) + 0.1),
    ]);
    glasses.add(new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 14, 0.0075, 8, false), wireMat));

    head.add(glasses);
    return glasses;
  }

  function buildFace(M, head) {
    // Nariz suave e equilibrado
    head.add(
      faceTube(
        [[0, 0.065], [0, -0.03], [0, -0.125]],
        0.045,
        M.skin,
        { lift: 0.018, taper: (u) => 0.72 + 0.32 * u }
      )
    );
    head.add(
      mesh(new THREE.SphereGeometry(1, 26, 20), M.nose, {
        p: [0, -0.155, surfaceZ(0, -0.155) + 0.032],
        s: [0.095, 0.072, 0.086],
      })
    );
    for (const s of [-1, 1]) {
      head.add(
        mesh(new THREE.SphereGeometry(1, 18, 14), M.nose, {
          p: [s * 0.072, -0.172, surfaceZ(s * 0.072, -0.172) + 0.018],
          s: [0.056, 0.044, 0.05],
        })
      );
    }

    // Lábios proporcionais com sorriso natural (visual limpo sem traço artificial de bigode)
    head.add(
      faceTube(
        [[-0.17, -0.355], [-0.07, -0.338], [0, -0.348], [0.07, -0.338], [0.17, -0.355]],
        0.026,
        M.upperLip,
        { lift: 0.012, taper: (u) => 0.25 + 0.75 * Math.sin(Math.PI * u) ** 0.5 }
      )
    );
    head.add(
      faceTube(
        [[-0.148, -0.382], [-0.065, -0.402], [0, -0.408], [0.065, -0.402], [0.148, -0.382]],
        0.032,
        M.lowerLip,
        { lift: 0.011, taper: (u) => 0.2 + 0.8 * Math.sin(Math.PI * u) ** 0.45 }
      )
    );
    head.add(
      faceTube(
        [[-0.165, -0.365], [-0.06, -0.372], [0, -0.374], [0.06, -0.372], [0.165, -0.365]],
        0.0058,
        M.mouthLine,
        { lift: 0.026, taper: roundEnds }
      )
    );

    // Sobrancelhas limpas e expressivas
    const brows = [];
    for (const s of [-1, 1]) {
      const pts = [[0.135, 0.245], [0.255, 0.275], [0.39, 0.27], [0.495, 0.235]].map(([x, y]) => [
        s * x,
        y,
      ]);
      const brow = faceTube(pts, 0.032, M.brow, { lift: 0.028, taper: roundEnds });
      head.add(brow);
      brows.push(brow);
    }

    // Orelhas proporcionais
    for (const s of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(s * 0.85, -0.08, -0.04);
      ear.rotation.set(0, s * 0.42, -s * 0.1);
      ear.add(mesh(new THREE.SphereGeometry(1, 26, 20), M.skin, { s: [0.11, 0.22, 0.175] }));
      ear.add(
        mesh(new THREE.SphereGeometry(1, 18, 14), M.earInner, {
          p: [s * 0.044, 0, 0.02],
          s: [0.045, 0.13, 0.095],
        })
      );
      head.add(ear);
    }

    buildGlasses(M, head);
    return { brows };
  }

  function buildEye(M, side) {
    const base = new THREE.Vector2(side * 0.29, 0.055);
    const group = new THREE.Group();
    const blinkGroup = new THREE.Group();
    group.add(blinkGroup);

    const sclera = mesh(new THREE.SphereGeometry(1, 28, 22), M.sclera, {
      s: [0.104, 0.072, 0.052],
    });
    blinkGroup.add(sclera);

    const irisGroup = new THREE.Group();
    irisGroup.position.set(0, 0, 0.028);
    blinkGroup.add(irisGroup);

    irisGroup.add(
      mesh(new THREE.SphereGeometry(1, 24, 18), M.iris, {
        s: [0.066, 0.064, 0.028],
      })
    );
    irisGroup.add(
      mesh(new THREE.SphereGeometry(1, 16, 12), M.pupil, {
        p: [0, 0, 0.017],
        s: [0.032, 0.032, 0.015],
      })
    );
    irisGroup.add(
      mesh(new THREE.SphereGeometry(0.014, 10, 8), M.eyeShine, {
        p: [0.02, 0.022, 0.027],
      })
    );

    // Pálpebra superior suave para expressão calma e confiante
    const lidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.106, 0.004, 0.018),
      new THREE.Vector3(-0.05, 0.056, 0.044),
      new THREE.Vector3(0.05, 0.056, 0.044),
      new THREE.Vector3(0.106, 0.004, 0.018),
    ]);
    blinkGroup.add(taperedTube(lidCurve, 0.02, M.skinShadow, roundEnds, 24, 8));

    group.position.set(base.x, base.y, surfaceZ(base.x, base.y) + 0.012);
    return { group, blinkGroup, irisGroup, base };
  }

  // ----------------------------------------------------------------------------
  // 5. CORPO CONTÍNUO COM OMBROS NATURAIS + GOLA DUPLA + CORRENTE PRATA
  // ----------------------------------------------------------------------------
  function buildOutfit(torso, M) {
    // Malha única contínua com ombros caídos naturais (sem esferas separadas)
    const chestProfile = new THREE.SplineCurve(
      [
        [0.001, -0.32],
        [0.45, -0.35],
        [0.95, -0.49],
        [1.34, -0.76],
        [1.54, -1.16],
        [1.64, -1.8],
        [1.68, -2.7],
      ].map(([x, y]) => new THREE.Vector2(x, y))
    ).getPoints(56);
    chestProfile.push(new THREE.Vector2(0.001, -2.7));

    const bodyGeo = new THREE.LatheGeometry(chestProfile, 64);
    bodyGeo.scale(1.06, 1, 0.58);
    const body = new THREE.Mesh(bodyGeo, M.sweater);
    torso.add(body);

    // Gola dupla em camadas (camiseta branca interna + ribana do moletom)
    const collarPivot = new THREE.Group();
    collarPivot.position.set(0, -0.33, -0.02);
    collarPivot.rotation.x = 0.22;
    torso.add(collarPivot);

    collarPivot.add(
      mesh(new THREE.TorusGeometry(0.39, 0.042, 16, 48), M.innerTee, {
        p: [0, 0.042, 0.015],
        r: [Math.PI / 2, 0, 0],
        s: [1.04, 0.88, 1.0],
      })
    );
    collarPivot.add(
      mesh(new THREE.TorusGeometry(0.45, 0.068, 18, 48), M.sweaterRib, {
        p: [0, 0.0, 0.01],
        r: [Math.PI / 2, 0, 0],
        s: [1.06, 0.9, 1.05],
      })
    );

    body.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const prevSide = body.material.side;
    body.material.side = THREE.DoubleSide;
    const frontZ = (x, y) => {
      ray.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
      const hits = ray.intersectObject(body);
      return hits.length ? Math.max(...hits.map((h) => h.point.z)) : 0.6;
    };

    // Corrente prata + cruz minimalista bem visível no peito acima da tag de hint
    const chainPts = [
      [-0.36, -0.35, frontZ(-0.36, -0.35) + 0.055],
      [-0.25, -0.46, frontZ(-0.25, -0.46) + 0.045],
      [-0.11, -0.56, frontZ(-0.11, -0.56) + 0.045],
      [0, -0.61, frontZ(0, -0.61) + 0.05],
      [0.11, -0.56, frontZ(0.11, -0.56) + 0.045],
      [0.25, -0.46, frontZ(0.25, -0.46) + 0.045],
      [0.36, -0.35, frontZ(0.36, -0.35) + 0.055],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

    const chainCurve = new THREE.CatmullRomCurve3(chainPts);
    torso.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 44, 0.013, 8, false), M.silver));

    const pendantZ = frontZ(0, -0.66) + 0.052;
    const pendant = new THREE.Group();
    pendant.position.set(0, -0.67, pendantZ);
    pendant.rotation.x = -0.32;
    pendant.add(mesh(new THREE.BoxGeometry(0.02, 0.105, 0.014), M.silver));
    pendant.add(mesh(new THREE.BoxGeometry(0.068, 0.02, 0.014), M.silver, { p: [0, 0.018, 0] }));
    torso.add(pendant);

    const tagZ = frontZ(0.62, -0.64) + 0.024;
    torso.add(
      mesh(new THREE.BoxGeometry(0.13, 0.026, 0.014), M.accentTag, {
        p: [0.62, -0.64, tagZ],
        r: [0.15, 0.38, 0],
      })
    );
    body.material.side = prevSide;
  }

  function buildAvatar() {
    const M = makeMaterials();
    const root = new THREE.Group();
    const torso = new THREE.Group();
    root.add(torso);

    buildOutfit(torso, M);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, -0.29, -0.04);
    torso.add(neckPivot);
    neckPivot.add(
      mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.85, 32), M.skin, { p: [0, 0.35, 0] })
    );

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.54, 0);
    neckPivot.add(headPivot);

    const head = new THREE.Group();
    head.position.set(0, 0.8, 0.04);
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
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 0.28, 6.15);
    camera.lookAt(0, 0.22, 0);

    const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0x1e293b, 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.45);
    keyLight.position.set(2.8, 3.8, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    fillLight.position.set(-3.2, 1.4, 2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x00e5ff, 1.35);
    rimLight.position.set(-0.5, 2.4, -3.5);
    scene.add(rimLight);

    const avatar = buildAvatar();
    avatar.root.position.set(0, -0.32, 0);
    scene.add(avatar.root);

    let targetX = 0;
    let targetY = 0;
    let currentHeadX = 0;
    let currentHeadY = 0;
    let currentTorsoY = 0;
    let isHovered = false;

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((clientY - rect.top) / rect.height) * 2 - 1);

      targetX = THREE.MathUtils.clamp(x * 0.65, -0.6, 0.6);
      targetY = THREE.MathUtils.clamp(y * 0.5, -0.42, 0.42);
    };

    window.addEventListener("mousemove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onPointerMove, { passive: true });

    container.addEventListener("mouseenter", () => {
      isHovered = true;
    });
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
    let nextBlinkAt = 3.2;
    let isBlinking = false;
    let blinkProgress = 0;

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
      const observer = new IntersectionObserver(
        ([entry]) => {
          isVisible = entry.isIntersecting;
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    const clock = new THREE.Clock();

    function animate() {
      requestAnimationFrame(animate);
      if (!isVisible) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const time = clock.getElapsedTime();

      const lerpSpeed = isHovered ? 0.09 : 0.05;
      currentHeadX += (targetX - currentHeadX) * lerpSpeed;
      currentHeadY += (targetY - currentHeadY) * lerpSpeed;
      currentTorsoY += (targetX * 0.25 - currentTorsoY) * lerpSpeed;

      avatar.headPivot.rotation.y = currentHeadX * 0.62;
      avatar.headPivot.rotation.x = -currentHeadY * 0.48;
      avatar.headPivot.rotation.z = -currentHeadX * 0.1;
      avatar.torso.rotation.y = currentTorsoY;

      const breath = Math.sin(time * 1.8) * 0.006;
      avatar.torso.scale.y = 1 + breath;
      avatar.torso.position.y = Math.sin(time * 1.8) * 0.004;

      avatar.eyes.forEach((eye) => {
        eye.irisGroup.position.x = currentHeadX * 0.022;
        eye.irisGroup.position.y = currentHeadY * 0.015;
      });

      blinkTimer += delta;
      if (!isBlinking && blinkTimer >= nextBlinkAt) {
        isBlinking = true;
        blinkProgress = 0;
        blinkTimer = 0;
        nextBlinkAt = 3.2 + Math.random() * 2.4;
      }

      if (isBlinking) {
        blinkProgress += delta / 0.15;
        if (blinkProgress >= 1) {
          avatar.eyes.forEach((eye) => {
            eye.blinkGroup.scale.y = 1.0;
          });
          isBlinking = false;
        } else {
          const squash = 1.0 - Math.sin(Math.PI * blinkProgress) * 0.92;
          avatar.eyes.forEach((eye) => {
            eye.blinkGroup.scale.y = Math.max(0.08, squash);
          });
        }
      }

      if (clickReactionTimer > 0) {
        clickReactionTimer -= delta;
        avatar.brows.forEach((b) => {
          b.position.y = 0.032;
        });
      } else {
        avatar.brows.forEach((b) => {
          b.position.y = isHovered ? 0.012 : 0;
        });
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
