// これは"render_all.js"です（Three.js WebGL 3Dレンダラー版）

var threeRenderer = null;
var threeScene = null;
var threeCamera = null;
var threePinMeshes = [];
var threeBallMesh = null;
var threeBallShadow = null;
var threePinShadows = [];
var threeSweeperGroup = null;
var threeSetterGroup = null;
var threeGuideGroup = null;
var threeMonitorMesh = null;
var threeMonitorCanvas = null;
var threeMonitorCtx = null;
var threeMonitorTexture = null;
var threeLeftWallLights = [];
var threeRightWallLights = [];
var threeStandardBallMat = null;
var threeGoldBallMat = null;
var threeInitialized = false;

// 1. マーブル＆フィンガーホール付きの3Dボールテクスチャ生成
function createBowlingBallTexture(isGold) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');

  // ベースカラー
  const grad = g.createLinearGradient(0, 0, 512, 512);
  if (isGold) {
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.5, '#d97706');
    grad.addColorStop(1, '#92400e');
  } else {
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.5, '#0369a1');
    grad.addColorStop(1, '#0c4a6e');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // マーブル模様（スワール）
  for (let i = 0; i < 28; i++) {
    g.beginPath();
    const y0 = (i / 28) * 512;
    g.moveTo(0, y0);
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin((x / 512) * Math.PI * 4 + i * 0.7) * 28;
      g.lineTo(x, y0 + wave);
    }
    g.strokeStyle = isGold
      ? (i % 2 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(254, 240, 138, 0.25)')
      : (i % 2 === 0 ? 'rgba(125, 211, 252, 0.25)' : 'rgba(0, 255, 204, 0.16)');
    g.lineWidth = 10 + (i % 4) * 4;
    g.stroke();
  }

  // 3つのフィンガーホール
  const drawHole = (hx, hy, hr, ringColor) => {
    g.beginPath();
    g.arc(hx, hy, hr + 4, 0, Math.PI * 2);
    g.fillStyle = ringColor;
    g.fill();

    g.beginPath();
    g.arc(hx, hy, hr, 0, Math.PI * 2);
    g.fillStyle = '#050811';
    g.fill();
  };
  const ring = isGold ? '#fef08a' : '#00ffcc';
  drawHole(232, 220, 15, ring);
  drawHole(280, 220, 15, ring);
  drawHole(256, 275, 19, isGold ? '#ffffff' : '#38bdf8');

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 2. ボウリングピンの滑らかな3Dテクスチャ（白ボディ＋首の赤2本ライン）
function createBowlingPinTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');

  // 白のベース
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(1, '#e2e8f0');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);

  // 首の2本の赤いストライプ（UVのVは下0〜上1なのでキャンバス上は上から24%〜38%付近）
  g.fillStyle = '#dc2626';
  g.fillRect(0, 512 * (1 - 0.76), 256, 512 * 0.05);
  g.fillRect(0, 512 * (1 - 0.67), 256, 512 * 0.05);

  return new THREE.CanvasTexture(c);
}

// 3. 自然で落ち着いたメープルウッド（39枚板・ストレート木目繊維）テクスチャ
function createLaneWoodTexture() {
  const W = 1024;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  const boards = 39;
  const bw = W / boards;

  // 白飛びしない落ち着いたメープルウッドの色調
  const woodPalette = Array.of(
    '#c67a28',
    '#b86d20',
    '#cf8432',
    '#ad631a',
    '#c27625',
    '#b3681e'
  );

  let seed = 1357;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < boards; i++) {
    const x0 = i * bw;
    g.fillStyle = woodPalette.at((i + Math.floor(rand() * 3)) % woodPalette.length);
    g.fillRect(x0, 0, bw + 0.5, H);

    // 板の中の繊細でまっすぐな木の繊維（縦筋）
    const fiberCount = 7;
    for (let f = 0; f < fiberCount; f++) {
      const fx = x0 + ((f + 0.5) / fiberCount) * bw;
      const isDark = (f % 2 === 0);
      g.fillStyle = isDark ? 'rgba(65, 25, 4, 0.14)' : 'rgba(255, 215, 160, 0.10)';
      g.fillRect(fx, 0, 1.4, H);
    }

    // さりげない板の横継ぎ目（1本だけ細く自然に）
    const jy = Math.floor(rand() * H);
    g.fillStyle = 'rgba(65, 25, 4, 0.25)';
    g.fillRect(x0, jy, bw, 1.2);

    // 板と板の間の縦の目地ライン
    const isMajor = (i % 5 === 0);
    g.fillStyle = isMajor ? 'rgba(58, 20, 2, 0.55)' : 'rgba(58, 20, 2, 0.35)';
    g.fillRect(x0, 0, isMajor ? 2.0 : 1.1, H);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 9);
  if (threeRenderer && threeRenderer.capabilities) {
    tex.anisotropy = threeRenderer.capabilities.getMaxAnisotropy();
  }
  return tex;
}

// 4. 公式ボウリングピン比率（高さ15in : 最大径4.766in : 底面2.25in : 首1.8in）のリアル3Dピンジオメトリ
function createBowlingPinGeometry() {
  const h = 0.88; // レーン幅(2.1m = 実寸2倍スケール)に合わせた公式38.1cm相当の高さ

  // 公式寸法の縦横比を忠実に再現した滑らかなボトル輪郭
  const profileCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.066, 0.000 * h), // 底面エッジ（公式 2.25in 比率）
    new THREE.Vector2(0.094, 0.075 * h), // 下腹部への立ち上がり
    new THREE.Vector2(0.124, 0.180 * h), // 下腹部
    new THREE.Vector2(0.138, 0.295 * h), // 最大胴部ベリー（公式 4.766in 比率：高さの約30%位置）
    new THREE.Vector2(0.129, 0.415 * h), // 上腹部
    new THREE.Vector2(0.095, 0.545 * h), // 肩部
    new THREE.Vector2(0.058, 0.645 * h), // 首くびれ下
    new THREE.Vector2(0.052, 0.715 * h), // 首くびれ最細部（公式 1.797in 比率）
    new THREE.Vector2(0.062, 0.785 * h), // 顎〜頭部下
    new THREE.Vector2(0.074, 0.865 * h), // 頭部最大径（公式 2.547in 比率）
    new THREE.Vector2(0.068, 0.935 * h), // 頭頂部カーブ
    new THREE.Vector2(0.044, 0.982 * h), // 頂点丸み
    new THREE.Vector2(0.000, 1.000 * h)  // 頂点中心
  ]);

  const pts = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(0.066, 0));

  const curvePts = profileCurve.getPoints(96);
  for (let i = 0; i < curvePts.length; i++) {
    pts.push(curvePts[i]);
  }

  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

function initThreeScene() {
  if (threeInitialized || typeof THREE === 'undefined') return;
  threeInitialized = true;

  // 既存の2D canvasの上に重ねるWebGL専用canvasを作成
  const oldCanvas = document.getElementById('gameCanvas');
  if (oldCanvas) oldCanvas.style.display = 'none';

  const glCanvas = document.createElement('canvas');
  glCanvas.id = 'threeCanvas';
  Object.assign(glCanvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    zIndex: '1',
    pointerEvents: 'none'
  });
  document.body.insertBefore(glCanvas, oldCanvas);

  threeRenderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true });
  threeRenderer.setSize(window.innerWidth, window.innerHeight);
  threeRenderer.setPixelRatio(
    (typeof isLiteMode !== 'undefined' && isLiteMode) ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  threeRenderer.shadowMap.enabled = !(typeof isLiteMode !== 'undefined' && isLiteMode);
  threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

  threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(0x040710);
  threeScene.fog = new THREE.FogExp2(0x040710, 0.014);

  // カメラ設定（既存 project() の fov = min(w*0.62, h*0.84) と完全一致させる）
  const aspect = window.innerWidth / window.innerHeight;
  const projFovPx = Math.min(window.innerWidth * 0.62, window.innerHeight * 0.84);
  const vFovDeg = 2 * Math.atan((window.innerHeight * 0.5) / projFovPx) * (180 / Math.PI);
  threeCamera = new THREE.PerspectiveCamera(vFovDeg, aspect, 0.1, 100);

  // ライティング（環境光＋天井スポットライト＋ピンデッキ照明）
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.62);
  threeScene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.68);
  dirLight.position.set(2.5, 9.5, 22.0);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 45;
  const d = 5;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  threeScene.add(dirLight);

  // ピンデッキ上部の専用スポットライト（ピンを立体的に照らす）
  const pinSpot = new THREE.PointLight(0xffffff, 1.15, 14);
  pinSpot.position.set(0, 2.6, headPinZ + 0.6);
  threeScene.add(pinSpot);

  const hw = laneWidth / 2;
  const gw = hw + gutterWidth;
  const deckW = gw + 0.25;

  // --- レーン＆アプローチ（白飛びを抑えた落ち着いた木目質感） ---
  const woodTex = createLaneWoodTexture();
  const laneMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.85,
    metalness: 0.0
  });

  // アプローチ（-5.0 〜 1.30）
  const approachGeo = new THREE.BoxGeometry(deckW * 2, 0.1, 6.3);
  const approachMesh = new THREE.Mesh(approachGeo, laneMat);
  approachMesh.position.set(0, -0.05, -1.85);
  approachMesh.receiveShadow = true;
  threeScene.add(approachMesh);

  // レーン本体（1.30 〜 pitStartZ）
  const laneLen = pitStartZ - 1.30;
  const laneGeo = new THREE.BoxGeometry(laneWidth, 0.1, laneLen);
  const laneMesh = new THREE.Mesh(laneGeo, laneMat);
  laneMesh.position.set(0, -0.05, 1.30 + laneLen / 2);
  laneMesh.receiveShadow = true;
  threeScene.add(laneMesh);

  // ファウルライン
  const foulGeo = new THREE.BoxGeometry(deckW * 2, 0.004, 0.12);
  const foulMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const foulMesh = new THREE.Mesh(foulGeo, foulMat);
  foulMesh.position.set(0, 0.002, 1.24);
  threeScene.add(foulMesh);

  // アプローチの立ち位置ドット（7個）＆スパット（三角マーク7個）
  const markMat = new THREE.MeshBasicMaterial({ color: 0x3b1502, side: THREE.DoubleSide });
  const dotGeo = new THREE.CircleGeometry(0.022, 16);
  dotGeo.rotateX(-Math.PI / 2);

  // スパット用の細長い二等辺三角形ジオメトリ
  const spotShape = new THREE.Shape();
  spotShape.moveTo(0, 0.30);
  spotShape.lineTo(-0.045, 0);
  spotShape.lineTo(0.045, 0);
  spotShape.closePath();
  const spotGeo = new THREE.ShapeGeometry(spotShape);
  spotGeo.rotateX(Math.PI / 2);

  for (let i = -3; i <= 3; i++) {
    // 公式39枚板の5枚目間隔（中央20枚目基準で ±5, ±10, ±15枚目）に準拠し、広げたレーン幅に連動
    const dx = ((i * 5) / 19.5) * hw;

    // 立ち位置ドット（z = 0.75）
    const dotMesh = new THREE.Mesh(dotGeo, markMat);
    dotMesh.position.set(dx, 0.003, 0.75);
    threeScene.add(dotMesh);

    // スパット（公式15フィート地点＝z = 11.2 付近の山型配置）
    const sz = 11.2 - Math.abs(i) * 0.36;
    const spotMesh = new THREE.Mesh(spotGeo, markMat);
    spotMesh.position.set(dx, 0.003, sz);
    threeScene.add(spotMesh);
  }

  // 40ft レンジファインダー（オイルゾーン終端の目印バー）
  const rangeGeo = new THREE.PlaneGeometry(0.065, 0.70);
  rangeGeo.rotateX(-Math.PI / 2);
  const rangeMat = new THREE.MeshBasicMaterial({ color: 0x3b1502, transparent: true, opacity: 0.72 });
  [-0.52, 0.52].forEach(rxRatio => {
    const rangeMesh = new THREE.Mesh(rangeGeo, rangeMat);
    rangeMesh.position.set(hw * rxRatio, 0.003, oilEndZ);
    threeScene.add(rangeMesh);
  });

  // 左右ガター（本物のような半円形U字溝）＆サイドデッキ
  const gutterMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.25,
    side: THREE.DoubleSide
  });
  const sideDeckMat = new THREE.MeshStandardMaterial({ color: 0x9a581c, roughness: 0.5 });
  const totalSideLen = laneLength - 1.30;
  const gutterLen = pitStartZ - 1.30;
  const gutterRadius = gutterWidth / 2;

  // 半円筒ジオメトリ（底が丸く窪んだU字型）
  const gutterGeo = new THREE.CylinderGeometry(
    gutterRadius,
    gutterRadius,
    gutterLen,
    24,
    1,
    true,
    Math.PI * 0.5,
    Math.PI
  );
  gutterGeo.rotateX(Math.PI / 2);
  gutterGeo.rotateZ(Math.PI);

  // 手前断面を塞ぐ半円キャップ
  const capGeo = new THREE.CircleGeometry(gutterRadius, 24, Math.PI, Math.PI);

  [-1, 1].forEach(side => {
    const gx = side * (hw + gutterRadius);
    const gz = 1.30 + gutterLen / 2;

    const gMesh = new THREE.Mesh(gutterGeo, gutterMat);
    gMesh.position.set(gx, 0.0, gz);
    gMesh.receiveShadow = true;
    threeScene.add(gMesh);

    // ガター手前（ファウルライン直後）の半円エンドキャップ
    const capMesh = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: 0x090d16, side: THREE.DoubleSide }));
    capMesh.position.set(gx, 0.0, 1.301);
    threeScene.add(capMesh);

    const dMesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, totalSideLen), sideDeckMat);
    dMesh.position.set(side * (gw + 0.125), -0.03, 1.30 + totalSideLen / 2);
    dMesh.receiveShadow = true;
    threeScene.add(dMesh);
  });

  // ピット床＆奥クッション（程よく落ち込み、影が濃く落ちるエリア）
  const pitLen = laneLength - pitStartZ;
  const pitDropY = -0.55; // ピットの底を程よい深さに調整（-0.80 → -0.55）
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x03050a, roughness: 0.95 });
  const pitWallMat = new THREE.MeshStandardMaterial({ color: 0x010205, roughness: 1.0 });

  // 深いピット床（影を受ける）
  const pitFloor = new THREE.Mesh(
    new THREE.BoxGeometry(gw * 2 + 0.1, 0.1, pitLen),
    pitMat
  );
  pitFloor.position.set(0, pitDropY, pitStartZ + pitLen / 2);
  pitFloor.receiveShadow = true;
  threeScene.add(pitFloor);

  // ピンデッキ後端の垂直落差壁（レーン幅 laneWidth のみにして、ガターU字溝の奥を塞がないようにする）
  const stepH = Math.abs(pitDropY);
  const pitFrontStep = new THREE.Mesh(
    new THREE.BoxGeometry(laneWidth, stepH, 0.06),
    pitWallMat
  );
  pitFrontStep.position.set(0, pitDropY / 2 - 0.005, pitStartZ + 0.03);
  threeScene.add(pitFrontStep);

  // ピンデッキ入口(cageStartZ)からピット手前(pitStartZ)までの自然な陰グラデーション
  const deckShadowStartZ = headPinZ - 0.2;
  const deckShadowLen = pitStartZ - deckShadowStartZ;

  const deckShadowCanvas = document.createElement('canvas');
  deckShadowCanvas.width = 64;
  deckShadowCanvas.height = 256;
  const dsCtx = deckShadowCanvas.getContext('2d');
  // Canvasの y=256 が手前(Z小)、y=0 が奥(Z大) に対応（rotation.x = -PI/2 のUV向き）
  const dsGrad = dsCtx.createLinearGradient(0, 256, 0, 0);
  dsGrad.addColorStop(0.00, 'rgba(2, 6, 23, 0.00)'); // ピンデッキ入口：陰ゼロ（完全透明）
  dsGrad.addColorStop(0.35, 'rgba(2, 6, 23, 0.00)'); // 1〜3番ピン付近まで：照明がしっかり当たる
  dsGrad.addColorStop(0.75, 'rgba(2, 6, 23, 0.14)'); // 7〜10番ピン付近：ごく自然に陰り始める
  dsGrad.addColorStop(1.00, 'rgba(2, 6, 23, 0.28)'); // ピット落ち際(pitStartZ)：自然な奥行き陰
  dsCtx.fillStyle = dsGrad;
  dsCtx.fillRect(0, 0, 64, 256);
  const deckShadowTex = new THREE.CanvasTexture(deckShadowCanvas);

  // レーン板の上面のみ（ガターやピット上空にはみ出さない寸法）にぴったり配置
  const deckGradShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(laneWidth, deckShadowLen),
    new THREE.MeshBasicMaterial({ map: deckShadowTex, transparent: true, depthWrite: false })
  );
  deckGradShadow.rotation.x = -Math.PI / 2;
  deckGradShadow.position.set(0, 0.004, deckShadowStartZ + deckShadowLen / 2);
  threeScene.add(deckGradShadow);

  // ピット底面にも同じ控えめな暗がりトーンを適用（真っ黒になりすぎないよう調整）
  pitMat.color.setHex(0x0f172a);
  pitWallMat.color.setHex(0x090d16);

  // ピット左右の暗がり側壁
  [-1, 1].forEach(side => {
    const pitSideWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, stepH + 0.8, pitLen),
      pitWallMat
    );
    pitSideWall.position.set(side * (gw + 0.07), pitDropY / 2 + 0.3, pitStartZ + pitLen / 2);
    threeScene.add(pitSideWall);
  });

  // ピット専用影用スポットライト（ピット内へ落ちるピンやボールに影を落とす）
  const pitShadowLight = new THREE.SpotLight(0x1e293b, 0.65, 5.0, Math.PI / 3, 0.8);
  pitShadowLight.position.set(0, 1.1, pitStartZ - 0.1);
  pitShadowLight.target.position.set(0, pitDropY, pitStartZ + pitLen * 0.6);
  pitShadowLight.castShadow = true;
  pitShadowLight.shadow.mapSize.width = 512;
  pitShadowLight.shadow.mapSize.height = 512;
  threeScene.add(pitShadowLight);
  threeScene.add(pitShadowLight.target);

  // 奥クッション（深い底まで届くよう縦幅を拡張）
  const cushionMesh = new THREE.Mesh(
    new THREE.BoxGeometry(gw * 2, 1.65, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 })
  );
  cushionMesh.position.set(0, 0.05, laneLength);
  cushionMesh.receiveShadow = true;
  threeScene.add(cushionMesh);

  // ピンケージ左右側壁＆天井まで覆う仕切り壁（マスキングウォール）
  const cageStartZ = headPinZ - 0.2;
  const cageLen = laneLength - cageStartZ;
  const ceilingY = 4.2;
  const openingTopY = 1.40; // モニター下端(1.40)まで開口部を引き上げ
  const wallXLimit = 4.65;

  const cageWallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35 });
  // 壁をクリーンな白に変更
  const frontWallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const neonTrimMat = new THREE.MeshBasicMaterial({ color: 0x00d2ff });

  [-1, 1].forEach(side => {
    // ピンケージ左右側壁も開口部上端(1.40)まで届かせる
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, openingTopY + 0.45, cageLen), cageWallMat);
    wMesh.position.set(side * (gw + 0.07), (openingTopY - 0.35) / 2, cageStartZ + cageLen / 2);
    threeScene.add(wMesh);

    // 開口部の左右の壁（床 y=0 〜 天井 y=4.2 まで）
    const sideWallStart = gw + 0.14;
    const sideWallW = wallXLimit - sideWallStart;
    const sideFrontWall = new THREE.Mesh(
      new THREE.BoxGeometry(sideWallW, ceilingY, 0.20),
      frontWallMat
    );
    sideFrontWall.position.set(side * (sideWallStart + sideWallW / 2), ceilingY / 2, cageStartZ);
    threeScene.add(sideFrontWall);

    // 開口部の縦ネオンライン（y=0 〜 1.40）
    const vTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, openingTopY, 0.22), neonTrimMat);
    vTrim.position.set(side * sideWallStart, openingTopY / 2, cageStartZ);
    threeScene.add(vTrim);
  });

  // 開口部の上〜天井までの全面壁（y=1.40 〜 y=4.2）
  const upperWallH = ceilingY - openingTopY;
  const headerMesh = new THREE.Mesh(
    new THREE.BoxGeometry((gw + 0.14) * 2, upperWallH, 0.20),
    frontWallMat
  );
  headerMesh.position.set(0, openingTopY + upperWallH / 2, cageStartZ);
  threeScene.add(headerMesh);

  // 開口部上端の横ネオンライン（モニター下端のすぐ下に配置）
  const hTrim = new THREE.Mesh(
    new THREE.BoxGeometry((gw + 0.14) * 2, 0.03, 0.22),
    neonTrimMat
  );
  hTrim.position.set(0, openingTopY - 0.015, cageStartZ);
  threeScene.add(hTrim);

  // ピンデッキ入口天井の照明バー＆細かいLEDスポットライト群（実物のピンライト再現）
  const lightBarZ = cageStartZ + 0.16; // 入口壁のすぐ内側
  const lightBarY = openingTopY - 0.025;
  const lightBarW = gw * 2 + 0.04;

  // 黒いアルミ製ライトバー本体（天井裏に埋め込まれた照明ユニット）
  const pinLightBar = new THREE.Mesh(
    new THREE.BoxGeometry(lightBarW, 0.04, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
  );
  pinLightBar.position.set(0, lightBarY + 0.01, lightBarZ);
  threeScene.add(pinLightBar);

  // 光の筋（ボリュームライトビーム）用の縦グラデーションテクスチャを作成
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 32;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d');
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.55)');
  bGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.18)');
  bGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.00)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 32, 128);
  const beamTex = new THREE.CanvasTexture(beamCanvas);

  // 細かい丸型LEDダウンライトを横一列（11個）に配置＋光の筋エフェクト
  const ledCount = 11;
  const ledBezelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.8 });
  window.pinDeckLeds = [];

  for (let i = 0; i < ledCount; i++) {
    const t = (i / (ledCount - 1)) - 0.5; // -0.5 〜 +0.5
    const lx = t * (lightBarW - 0.24);

    // 個別に発光・点滅制御できるマテリアル
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false
    });

    // 1. 小型メタルベゼル（ライト枠）
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.016, 16),
      ledBezelMat
    );
    bezel.position.set(lx, lightBarY - 0.012, lightBarZ);
    threeScene.add(bezel);

    // 2. 発光するLEDレンズ本体
    const bulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.018, 16),
      bulbMat
    );
    bulb.position.set(lx, lightBarY - 0.014, lightBarZ);
    threeScene.add(bulb);

    // 3. ふんわり広がる光のハロー（加算合成でキラキラ光る）
    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(0.085, 16),
      haloMat
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(lx, lightBarY - 0.024, lightBarZ);
    threeScene.add(halo);

    // 4. 下へ伸びる光の筋（ライトビームコーン：後ろへずらした1番ピンに斜めに照射）
    const beamH = 0.94;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.16, beamH, 16, 1, true),
      beamMat
    );
    beam.position.set(lx, lightBarY - 0.02 - beamH / 2, lightBarZ + 0.18);
    beam.rotation.x = -0.36; // 1番ピン(headPinZ + 0.32)へ光の筋が当たる角度へ調整
    threeScene.add(beam);

    window.pinDeckLeds.push({ bulbMat, haloMat, beamMat, halo, beam, index: i });
  }

  // ピンデッキ手前〜中央を明るく照らし、1番ピンからクッキリ浮かび上がらせる専用スポットライト
  window.pinDeckSpot = new THREE.SpotLight(0xfffbeb, 1.55, 7.2, Math.PI * 0.40, 0.58, 1.1);
  window.pinDeckSpot.position.set(0, lightBarY - 0.03, lightBarZ);
  window.pinDeckSpot.target.position.set(0, 0.25, headPinZ + 0.65);
  threeScene.add(window.pinDeckSpot);
  threeScene.add(window.pinDeckSpot.target);

  // 周囲の壁・床・ネオンチューブ（中央のレーン・ガター・ピットを塞がないよう左右2枚に分割）
  const wallX = 4.65;
  const sideInnerX = gw + 0.25; // サイドデッキの外縁と一致させる
  const sideFloorW = wallX - sideInnerX;
  const darkFloorMat = new THREE.MeshStandardMaterial({ color: 0x090f1e, roughness: 0.8 });

  [-1, 1].forEach(side => {
    const sideFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(sideFloorW, 58),
      darkFloorMat
    );
    sideFloor.rotation.x = -Math.PI / 2;
    sideFloor.position.set(side * (sideInnerX + sideFloorW / 2), 0.04, 22);
    threeScene.add(sideFloor);
  });

  const neonGeo = new THREE.CylinderGeometry(0.032, 0.032, 54, 12);
  neonGeo.rotateX(Math.PI / 2);
  const leftNeonMat = new THREE.MeshBasicMaterial({ color: 0x00d2ff });
  const rightNeonMat = new THREE.MeshBasicMaterial({ color: 0xff1470 });

  [1.15, 2.18].forEach(ny => {
    const lTube = new THREE.Mesh(neonGeo, leftNeonMat);
    lTube.position.set(-wallX + 0.05, ny, 21);
    threeScene.add(lTube);
    threeLeftWallLights.push(lTube);

    const rTube = new THREE.Mesh(neonGeo, rightNeonMat);
    rTube.position.set(wallX - 0.05, ny, 21);
    threeScene.add(rTube);
    threeRightWallLights.push(rTube);
  });

  // 天井パネル＆等間隔の天井LED照明バー（手前〜奥まで）
  const ceilingMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wallX * 2, 58),
    new THREE.MeshStandardMaterial({ color: 0x050914, roughness: 0.9 })
  );
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, 4.2, 22);
  threeScene.add(ceilingMesh);

  const ceilLightGeo = new THREE.BoxGeometry(2.9, 0.04, 0.28);
  const ceilLightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const ceilFrameGeo = new THREE.BoxGeometry(3.02, 0.02, 0.36);
  const ceilFrameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  for (let lz = -5.4; lz < laneLength - 1.5; lz += 4.2) {
    const lightBar = new THREE.Mesh(ceilLightGeo, ceilLightMat);
    lightBar.position.set(0, 4.17, lz);
    threeScene.add(lightBar);

    const frameBar = new THREE.Mesh(ceilFrameGeo, ceilFrameMat);
    frameBar.position.set(0, 4.185, lz);
    threeScene.add(frameBar);
  }

  // アプローチゾーン〜レーン手前を照らす天井補助ライトを追加
  const approachCeilLight = new THREE.PointLight(0xe0f2fe, 0.65, 18);
  approachCeilLight.position.set(0, 3.8, -1.0);
  threeScene.add(approachCeilLight);

  const frontCeilLight = new THREE.PointLight(0xe0f2fe, 0.55, 22);
  frontCeilLight.position.set(0, 3.8, 6.0);
  threeScene.add(frontCeilLight);

  const midCeilLight = new THREE.PointLight(0xe0f2fe, 0.55, 22);
  midCeilLight.position.set(0, 3.8, 17.0);
  threeScene.add(midCeilLight);

  const deepCeilLight = new THREE.PointLight(0xe0f2fe, 0.55, 22);
  deepCeilLight.position.set(0, 3.8, 29.0);
  threeScene.add(deepCeilLight);

  // 大型LEDモニター（ピンデッキ手前の仕切り壁に設置）
  threeMonitorCanvas = document.createElement('canvas');
  threeMonitorCanvas.width = 1024;
  threeMonitorCanvas.height = 312;
  threeMonitorCtx = threeMonitorCanvas.getContext('2d');
  threeMonitorTexture = new THREE.CanvasTexture(threeMonitorCanvas);

  // モニター寸法：下端(1.40)はそのまま、左右端(±4.65)と上端(4.20)を壁と天井に合わせる
  const monBottomY = 1.40;
  const monTopY = 4.20;
  const monW = 4.65 * 2;
  const monH = monTopY - monBottomY;
  const monY = monBottomY + monH / 2;

  // モニター画面本体（手前のカメラ側へ180度回転させて正面を向ける）
  const monMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(monW, monH),
    new THREE.MeshBasicMaterial({ map: threeMonitorTexture, fog: false })
  );
  monMesh.position.set(0, monY, cageStartZ - 0.115);
  monMesh.rotation.y = Math.PI;
  threeScene.add(monMesh);
  threeMonitorMesh = monMesh;

  // モニター外周のほっそいネオン発光縁（イベント色に連動）
  const thinBorder = 0.024;
  const borderZ = cageStartZ - 0.122;
  window.threeMonitorBorderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, fog: false });

  // 上下の極細縁（壁と天井の内側に収める）
  [-1, 1].forEach(dirY => {
    const hLine = new THREE.Mesh(
      new THREE.BoxGeometry(monW, thinBorder, 0.01),
      window.threeMonitorBorderMat
    );
    hLine.position.set(0, monY + dirY * (monH / 2 - thinBorder / 2), borderZ);
    threeScene.add(hLine);
  });

  // 左右の極細縁
  [-1, 1].forEach(dirX => {
    const vLine = new THREE.Mesh(
      new THREE.BoxGeometry(thinBorder, monH, 0.01),
      window.threeMonitorBorderMat
    );
    vLine.position.set(dirX * (monW / 2 - thinBorder / 2), monY, borderZ);
    threeScene.add(vLine);
  });

  // --- 本物の3Dピン（10本）生成 ---
  const pinGeo = createBowlingPinGeometry();
  const pinTex = createBowlingPinTexture();
  const pinMat = new THREE.MeshStandardMaterial({
    map: pinTex,
    roughness: 0.16,
    metalness: 0.05
  });

  threePinMeshes = [];
  for (let i = 0; i < 10; i++) {
    const pMesh = new THREE.Mesh(pinGeo, pinMat);
    pMesh.castShadow = true;
    pMesh.receiveShadow = true;
    threeScene.add(pMesh);
    threePinMeshes.push(pMesh);
  }

  // --- 本物の3Dボール生成 ---
  const ballGeo = new THREE.SphereGeometry(ball.radius, 36, 36);
  threeStandardBallMat = new THREE.MeshStandardMaterial({
    map: createBowlingBallTexture(false),
    roughness: 0.14,
    metalness: 0.12
  });
  threeGoldBallMat = new THREE.MeshStandardMaterial({
    map: createBowlingBallTexture(true),
    roughness: 0.12,
    metalness: 0.65
  });

  threeBallMesh = new THREE.Mesh(ballGeo, threeStandardBallMat);
  threeBallMesh.castShadow = true;
  threeScene.add(threeBallMesh);

  // --- スイーパー＆ピンセッター ---
  threeSweeperGroup = new THREE.Group();
  const swBar = new THREE.Mesh(
    new THREE.BoxGeometry(laneWidth + 0.08, 0.24, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
  );
  swBar.position.y = 0.12;
  threeSweeperGroup.add(swBar);
  threeScene.add(threeSweeperGroup);

  threeSetterGroup = new THREE.Group();
  const setterDeck = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.08, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  setterDeck.position.set(0, 0.32, headPinZ + 0.8);
  threeSetterGroup.add(setterDeck);
  threeScene.add(threeSetterGroup);

  // --- エイム補助ガイド（3Dライン） ---
  threeGuideGroup = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: 0x00ffe1 });
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.015, 0.6),
    new THREE.Vector3(0, 0.015, 5.4)
  ]);
  const aimLine = new THREE.Line(lineGeo, lineMat);
  aimLine.name = 'aimLine';
  threeGuideGroup.add(aimLine);

  const spinMat = new THREE.LineBasicMaterial({ color: 0xffeb3b });
  const spinGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.02, 0.6),
    new THREE.Vector3(0, 0.02, 1.4)
  ]);
  const spinLine = new THREE.Line(spinGeo, spinMat);
  spinLine.name = 'spinLine';
  threeGuideGroup.add(spinLine);
  threeScene.add(threeGuideGroup);

  window.addEventListener('resize', () => {
    if (!threeRenderer || !threeCamera) return;
    threeRenderer.setSize(window.innerWidth, window.innerHeight);
  });
}

var lastMonitorDrawTime = 0;

function applyLiteModeGraphics() {
  if (!threeRenderer) return;
  const lite = (typeof isLiteMode !== 'undefined' && isLiteMode);
  threeRenderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  threeRenderer.shadowMap.enabled = !lite;
  threeRenderer.shadowMap.needsUpdate = true;
  if (threeBallMesh) threeBallMesh.castShadow = !lite;
  if (Array.isArray(threePinMeshes)) {
    threePinMeshes.forEach(m => { m.castShadow = !lite; });
  }
  threeRenderer.setSize(window.innerWidth, window.innerHeight);
}

// 大型LEDモニターのテクスチャ更新（軽量化モード時は20fpsに間引いてCPU/GPU転送を削減）
function updateThreeMonitorTexture() {
  if (!threeMonitorCtx || !threeMonitorTexture) return;
  const nowMs = performance.now();
  if (typeof isLiteMode !== 'undefined' && isLiteMode) {
    if (nowMs - lastMonitorDrawTime < 50) return;
  }
  lastMonitorDrawTime = nowMs;
  const g = threeMonitorCtx;
  const w = 1024;
  const h = 312;

  const packet = (typeof getMonitorDisplayPacket === 'function')
    ? getMonitorDisplayPacket()
    : { state: { mode: 'idle', label: 'STRIKE ZONE', sub: '', color: '#38bdf8', glow: '#00d2ff' }, timeSec: performance.now() / 1000 };
  const state = packet.state;
  const nowSec = packet.timeSec;

   // 外周の極細ネオン縁カラーもモニター状態に連動させる
  if (window.threeMonitorBorderMat && state.color) {
    window.threeMonitorBorderMat.color.set(state.color);
  }

  // ピンデッキ入口LEDライト群のリアルタイムエフェクト（光の筋・ウェーブ・イベント発光）
  if (window.pinDeckLeds && window.pinDeckLeds.length > 0) {
    const leds = window.pinDeckLeds;
    const count = leds.length;
    const isStrike = (state.mode === 'strike' || state.mode === 'perfect');
    const isSpare = (state.mode === 'spare');
    const isGutter = (state.mode === 'gutter');

    // スポットライト全体の強度・色も連動
    if (window.pinDeckSpot) {
      if (isStrike) {
        window.pinDeckSpot.color.set(state.color || '#ffdd00');
        window.pinDeckSpot.intensity = 1.65 + Math.sin(nowSec * 18) * 0.35;
      } else if (isSpare) {
        window.pinDeckSpot.color.set('#00ffcc');
        window.pinDeckSpot.intensity = 1.50;
      } else if (isGutter) {
        window.pinDeckSpot.color.set('#64748b');
        window.pinDeckSpot.intensity = 0.75;
      } else {
        window.pinDeckSpot.color.set('#fffbeb');
        window.pinDeckSpot.intensity = 1.35;
      }
    }

    for (let i = 0; i < count; i++) {
      const item = leds[i];
      const norm = i / (count - 1); // 0.0 〜 1.0

      if (isStrike) {
        // ストライク時：高速チェイサーフラッシュ＆ゴールド／レインボー光の筋
        const flash = ((Math.floor(nowSec * 16) + i) % 2 === 0);
        const strikeCol = (state.mode === 'perfect' || (state.streak || 1) >= 4)
          ? `hsl(${(nowSec * 240 + i * 32) % 360}, 100%, 62%)`
          : (flash ? '#ffdd00' : '#ff8800');
        item.bulbMat.color.set(flash ? '#ffffff' : strikeCol);
        item.haloMat.color.set(strikeCol);
        item.beamMat.color.set(strikeCol);
        item.haloMat.opacity = flash ? 0.85 : 0.35;
        item.beamMat.opacity = flash ? 0.42 : 0.16;
        const s = flash ? 1.35 : 0.95;
        item.halo.scale.set(s, s, 1);
      } else if (isSpare) {
        // スペア時：左右から中央へ集まるシアン・エメラルドの光の波
        const distCenter = Math.abs(norm - 0.5) * 2;
        const wave = 0.5 + 0.5 * Math.sin(nowSec * 10 - distCenter * 5);
        item.bulbMat.color.set(wave > 0.6 ? '#ffffff' : '#00ffcc');
        item.haloMat.color.set('#00ffcc');
        item.beamMat.color.set('#00d2ff');
        item.haloMat.opacity = 0.35 + wave * 0.45;
        item.beamMat.opacity = 0.14 + wave * 0.24;
        const s = 0.95 + wave * 0.3;
        item.halo.scale.set(s, s, 1);
      } else if (isGutter) {
        // ガター時：暗く落ち着き、端からゆっくり明滅
        const dim = 0.3 + 0.2 * Math.sin(nowSec * 3 + i * 0.5);
        item.bulbMat.color.set('#94a3b8');
        item.haloMat.color.set('#64748b');
        item.beamMat.color.set('#475569');
        item.haloMat.opacity = dim * 0.5;
        item.beamMat.opacity = dim * 0.15;
        item.halo.scale.set(0.85, 0.85, 1);
      } else {
        // 通常時：上品なホワイトLEDに、左右へ流れるシアン＆ゴールドのきらめきウェーブ
        const sweep = 0.5 + 0.5 * Math.sin(nowSec * 3.5 - i * 0.65);
        item.bulbMat.color.set(sweep > 0.85 ? '#e0f2fe' : '#fffbeb');
        item.haloMat.color.set(sweep > 0.85 ? '#38bdf8' : '#fef3c7');
        item.beamMat.color.set(sweep > 0.85 ? '#bae6fd' : '#fef3c7');
        item.haloMat.opacity = 0.32 + sweep * 0.30;
        item.beamMat.opacity = 0.14 + sweep * 0.14;
        const s = 0.92 + sweep * 0.24;
        item.halo.scale.set(s, s, 1);
      }
    }
  }

  // 1. 漆黒LED基板ベース
  g.fillStyle = '#03060f';
  g.fillRect(0, 0, w, h);

  // 2. イベント時の豪華背景エフェクト（サンバースト光線・波動リング・グラデーションパルス）
  const cx = w * 0.5;
  const cy = h * 0.5;
  if (state.mode === 'strike' || state.mode === 'perfect') {
    const streak = state.streak || 1;
    const rays = streak >= 6 ? 24 : (streak >= 3 ? 20 : 16);
    const rot = nowSec * (1.4 + Math.min(2.0, streak * 0.25));

    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rays) * 0.75;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, w * 0.75, a0, a1);
      g.closePath();

      if (state.mode === 'perfect' || streak >= 6) {
        g.fillStyle = (i % 3 === 0)
          ? 'rgba(255, 42, 133, 0.34)'
          : (i % 3 === 1 ? 'rgba(0, 255, 204, 0.28)' : 'rgba(255, 221, 0, 0.32)');
      } else if (streak >= 3) {
        g.fillStyle = (i % 2 === 0)
          ? 'rgba(0, 255, 204, 0.28)'
          : 'rgba(255, 221, 0, 0.30)';
      } else if (streak === 2) {
        g.fillStyle = (i % 2 === 0)
          ? 'rgba(255, 136, 0, 0.30)'
          : 'rgba(255, 221, 0, 0.28)';
      } else {
        g.fillStyle = 'rgba(255, 221, 0, 0.26)';
      }
      g.fill();
    }
    g.restore();

    const waveCount = streak >= 2 ? 2 : 1;
    for (let waveIdx = 0; waveIdx < waveCount; waveIdx++) {
      const wave = ((nowSec * 1.6) + waveIdx * 0.5) % 1;
      g.strokeStyle = (waveIdx === 1 && streak >= 3)
        ? `rgba(0, 255, 204, ${(1 - wave) * 0.88})`
        : `rgba(255, 221, 0, ${(1 - wave) * 0.85})`;
      g.lineWidth = 6.5;
      g.beginPath();
      g.ellipse(cx, cy, w * 0.48 * wave, h * 0.46 * wave, 0, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (state.mode === 'spare') {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 8);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(0, 210, 255, 0.06)');
    grad.addColorStop(0.5, `rgba(0, 255, 204, ${(0.20 + pulse * 0.18).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(0, 210, 255, 0.06)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  } else if (state.mode === 'gutter') {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4);
    g.fillStyle = `rgba(71, 85, 105, ${(0.16 + pulse * 0.10).toFixed(2)})`;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    g.lineWidth = 4;
    g.strokeRect(w * 0.04, h * 0.12, w * 0.92, h * 0.76);
  }

  // 3. 上下端のLEDチェイサーランプ（流れる電飾ドット）
  const lampCount = 52;
  const lampStep = w / lampCount;
  const lampR = lampStep * 0.25;
  const chaseIdx = Math.floor(nowSec * 14) % lampCount;
  for (let i = 0; i < lampCount; i++) {
    const lx = lampStep * (i + 0.5);
    const isLit = ((i + chaseIdx) % 4 === 0);
    g.fillStyle = isLit ? state.color : 'rgba(30, 41, 59, 0.6)';
    g.beginPath();
    g.arc(lx, h * 0.065, lampR, 0, Math.PI * 2);
    g.arc(lx, h * 0.935, lampR, 0, Math.PI * 2);
    g.fill();
  }

  // 4. メインネオン発光テキスト描画
  if (state.mode === 'idle') {
    g.font = '900 148px sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';

    const unitText = '    ★    STRIKE ZONE    ';
    const unitWidth = g.measureText(unitText).width;
    const offset = (nowSec * 280) % Math.max(1, unitWidth);

    g.fillStyle = state.color;
    g.shadowColor = state.glow;
    g.shadowBlur = 26;

    for (let x = -offset; x < w + unitWidth; x += unitWidth) {
      g.fillText(unitText, x, h * 0.51);
    }
    g.shadowBlur = 0;
  } else {
    const pulseScale = 1 + Math.sin(nowSec * 10) * 0.035;
    const mainFontSize = (state.sub ? 122 : 152) * pulseScale;

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${mainFontSize}px sans-serif`;
    g.fillStyle = state.color;
    g.shadowColor = state.glow;
    g.shadowBlur = 30;
    g.fillText(state.label, w * 0.5, h * (state.sub ? 0.43 : 0.51));

    if (state.sub) {
      g.font = '900 52px sans-serif';
      g.fillStyle = '#ffffff';
      g.shadowBlur = 14;
      g.fillText(state.sub, w * 0.5, h * 0.76);
    }
    g.shadowBlur = 0;
  }

  // 5. 電光掲示板のLEDドットマトリクス格子オーバーレイ（軽量化モード時は省略）
  if (!(typeof isLiteMode !== 'undefined' && isLiteMode)) {
    const pitch = 8;
    g.fillStyle = 'rgba(2, 6, 23, 0.45)';
    for (let y = 0; y < h; y += pitch) {
      g.fillRect(0, y, w, 1.5);
    }
    for (let x = 0; x < w; x += pitch) {
      g.fillRect(x, 0, 1.5, h);
    }
  }

  threeMonitorTexture.needsUpdate = true;
}

function drawScene() {
  if (!threeInitialized) initThreeScene();
  if (!threeRenderer || !threeScene || !threeCamera) return;

  // 1. カメラ位置・向きの同期
  const w = window.innerWidth;
  const h = window.innerHeight;
  const projFovPx = Math.min(w * 0.62, h * 0.84);
  threeCamera.fov = 2 * Math.atan((h * 0.5) / projFovPx) * (180 / Math.PI);
  threeCamera.aspect = w / h;

  const isHome = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;

  if (isHome) {
    threeCamera.clearViewOffset();
    threeCamera.updateProjectionMatrix();
    threeCamera.position.set(1.70, 1.00, targetPinZ - 3.00);
    threeCamera.lookAt(-1.25, 0.44, targetPinZ + 0.85);
  } else {
    // プレイ中：元の project() の視点高さ・見下ろし角と完全一致させる
    threeCamera.setViewOffset(w, h, 0, h * 0.14, w, h);
    threeCamera.updateProjectionMatrix();

    threeCamera.position.set(-cam.x, cam.y, cam.z);
    const lookDist = 20.0;
    const yaw = cam.yaw || 0;
    const targetX = -cam.x - Math.sin(yaw) * lookDist;
    const targetZ = cam.z + Math.cos(yaw) * lookDist;
    const targetY = cam.y - lookDist * 0.11;
    threeCamera.lookAt(targetX, targetY, targetZ);
  }

  // 2. 10本の3Dピンの位置・3D剛体クォータニオン姿勢を同期
  if (typeof pins !== 'undefined' && Array.isArray(pins)) {
    for (let i = 0; i < threePinMeshes.length; i++) {
      const mesh = threePinMeshes[i];
      const p = pins[i];
      if (!p) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;

      if (typeof p.qw === 'number') {
        // X軸反転(x -> -x)に対応した正しいクォータニオン変換
        mesh.quaternion.set(p.qx, -p.qy, -p.qz, p.qw).normalize();

        if (p.lifted) {
          mesh.position.set(-p.x, Math.max(0, p.y), p.z);
        } else {
          // 物理空間でローカル(0, -0.315, 0)を回転させてからXを反転し、床面に隙間なく密着させる
          const physBottom = new THREE.Vector3(0, -0.315, 0).applyQuaternion(
            new THREE.Quaternion(p.qx, p.qy, p.qz, p.qw).normalize()
          );
          mesh.position.set(
            -(p.cx + physBottom.x),
            p.cy + physBottom.y - 0.004,
            p.cz + physBottom.z
          );
        }
      } else {
        const sinA = Math.sin(p.fallAngle);
        mesh.position.set(-p.x, p.y + sinA * 0.145, p.z);
        const axis = new THREE.Vector3(Math.cos(-p.fallDir), 0, -Math.sin(-p.fallDir)).normalize();
        const qTilt = new THREE.Quaternion().setFromAxisAngle(axis, p.fallAngle);
        const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rollAngle || 0);
        mesh.quaternion.multiplyQuaternions(qTilt, qRoll);
      }
    }
  }

  // 3. 3Dボールの位置・回転・マテリアル同期
  if (threeBallMesh && typeof ball !== 'undefined') {
    const isGold = (typeof isGoldBallEquipped === 'function' && isGoldBallEquipped());
    threeBallMesh.material = isGold ? threeGoldBallMat : threeStandardBallMat;
    threeBallMesh.position.set(-ball.x, ball.y, ball.z);

    // 進行方向と回転軸の傾き（アクシスローテーション）を反映したリアルな3D回転
    const spinAngle = ball.spinAngle || 0;
    const axisTilt = ball.spinAxisAngle || 0;
    const moveYaw = ball.rolling ? -Math.atan2(ball.vx || 0, Math.max(0.1, ball.vz || 1)) : 0;

    // 回転軸の向き（Y軸周りに回転角を傾け、さらにZ軸周りに少しチルトさせる）
    const qAxis = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, moveYaw - axisTilt * 0.85, axisTilt * 0.25, 'YXZ')
    );
    // 傾いた回転軸のローカルX軸周りにボールを回転させる
    const qSpin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), spinAngle);
    threeBallMesh.quaternion.multiplyQuaternions(qAxis, qSpin);
  }

  // 4. スイーパー＆ピンセッター同期
  if (threeSweeperGroup) {
    threeSweeperGroup.visible = Boolean(typeof sweeper !== 'undefined' && sweeper.active);
    if (threeSweeperGroup.visible) {
      threeSweeperGroup.position.set(0, sweeper.y, sweeper.z);
    }
  }
  if (threeSetterGroup) {
    threeSetterGroup.visible = Boolean(typeof setter !== 'undefined' && setter.active);
    if (threeSetterGroup.visible) {
      // 板のローカル高さが+0.32、ピンの高さが0.88なので、pin.y=0のとき板の下面がピン頭頂(0.88)に一致する位置
      threeSetterGroup.position.set(0, setter.y - 0.50, 0);
    }
  }

  // 5. エイム補助線同期
  if (threeGuideGroup) {
    const showGuide = (typeof canUseAimSystem === 'function' && canUseAimSystem() && typeof aimStep !== 'undefined' && aimStep >= 1);
    threeGuideGroup.visible = showGuide;
    if (showGuide) {
      const startZ = 0.6;
      const rad = (aimAngleDeg * Math.PI) / 180;
      const endZ = startZ + 4.8;
      const endX = aimPosX + Math.tan(rad) * 4.8;
      const aimLine = threeGuideGroup.getObjectByName('aimLine');
      if (aimLine) {
        aimLine.geometry.setFromPoints([
          new THREE.Vector3(-aimPosX, 0.015, startZ),
          new THREE.Vector3(-endX, 0.015, endZ)
        ]);
      }
      const spinLine = threeGuideGroup.getObjectByName('spinLine');
      if (spinLine) {
        spinLine.visible = (aimStep >= 2);
        const spinRad = rad + aimSpinDir * (Math.PI / 2);
        spinLine.geometry.setFromPoints([
          new THREE.Vector3(-aimPosX, 0.02, startZ),
          new THREE.Vector3(-(aimPosX + Math.sin(spinRad) * 0.9), 0.02, startZ + Math.cos(spinRad) * 0.9)
        ]);
      }
    }
  }

  // 6. モニター更新＆WebGLレンダリング実行
  updateThreeMonitorTexture();
  threeRenderer.render(threeScene, threeCamera);
}
