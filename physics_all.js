// これは"physics_all.js"です

// ============================================================================
// 完全3D剛体物理エンジン（重心運動 + クォータニオン姿勢 + 慣性テンソル + 多点接触ソルバー）
// ============================================================================
const PIN_H = 0.88;
const PIN_COM_Y = 0.31; // 公式ピンの重心高さ（全長0.88mの下から約35%）

// ピン輪郭の衝突サンプリング点（公式寸法プロポーションに完全一致）
const PIN_RIGID_SPHERES = [
  { ly: 0.066 - PIN_COM_Y, r: 0.066 }, // 底面エッジ付近（3Dモデルの底面半径0.066に一致）
  { ly: 0.145 - PIN_COM_Y, r: 0.114 }, // 下腹部
  { ly: 0.260 - PIN_COM_Y, r: 0.135 }, // 最大胴部（ベリー）
  { ly: 0.370 - PIN_COM_Y, r: 0.124 }, // 上腹部
  { ly: 0.485 - PIN_COM_Y, r: 0.090 }, // 肩部
  { ly: 0.580 - PIN_COM_Y, r: 0.054 }, // 首くびれ下
  { ly: 0.640 - PIN_COM_Y, r: 0.050 }, // 首くびれ最細部
  { ly: 0.760 - PIN_COM_Y, r: 0.070 }, // 頭部
  { ly: 0.825 - PIN_COM_Y, r: 0.044 }  // 頭頂部
];

// 底面円周上の8点（公式ピンの底面径2.25in比率）
const PIN_BASE_RIM_PTS = (() => {
  const pts = [];
  const rimR = 0.066;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    pts.push({ lx: Math.cos(a) * rimR, ly: -PIN_COM_Y, lz: Math.sin(a) * rimR });
  }
  return pts;
})();

// クォータニオンでローカルベクトルをワールドベクトルへ回転
function rotateVecByQuat(lx, ly, lz, qx, qy, qz, qw) {
  const ix = qw * lx + qy * lz - qz * ly;
  const iy = qw * ly + qz * lx - qx * lz;
  const iz = qw * lz + qx * ly - qy * lx;
  const iw = -qx * lx - qy * ly - qz * lz;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx
  };
}

// ワールドベクトルをローカルベクトルへ逆回転（クォータニオン共役）
function invRotateVecByQuat(wx, wy, wz, qx, qy, qz, qw) {
  return rotateVecByQuat(wx, wy, wz, -qx, -qy, -qz, qw);
}

// ピンのローカル軸（長軸=Y、横軸=X,Z）での慣性モーメント逆数（細長い円錐台のため横転がり軸は回りやすく、縦軸は細く回りやすい）
function applyPinInvInertiaWorld(p, tx, ty, tz, invMass) {
  const loc = invRotateVecByQuat(tx, ty, tz, p.qx, p.qy, p.qz, p.qw);
  // I_perp ≈ m * 0.058, I_axial ≈ m * 0.0068（実測ボウリングピンの慣性モーメント比）
  const invIPerp = invMass / 0.056;
  const invIAxial = invMass / 0.0072;
  return rotateVecByQuat(
    loc.x * invIPerp,
    loc.y * invIAxial,
    loc.z * invIPerp,
    p.qx, p.qy, p.qz, p.qw
  );
}

// 剛体ピンの特定ワールド座標 r = (rx, ry, rz)（重心からの相対位置）に3Dインパルス J = (jx, jy, jz) を加える
function applyRigidImpulse(p, rx, ry, rz, jx, jy, jz, invMass) {
  p.vx += jx * invMass;
  p.vy += jy * invMass;
  p.vz += jz * invMass;

  // トルクインパルス τ = r × J
  const tx = ry * jz - rz * jy;
  const ty = rz * jx - rx * jz;
  const tz = rx * jy - ry * jx;

  const dw = applyPinInvInertiaWorld(p, tx, ty, tz, invMass);
  p.wx += dw.x;
  p.wy += dw.y;
  p.wz += dw.z;
}

// 互換用：ピンの衝突球一覧をワールド座標で取得
function getPinBodySpheres(p) {
  if (typeof p.qw !== 'number') {
    p.cx = p.x;
    p.cy = p.y + PIN_COM_Y;
    p.cz = p.z;
    p.qx = 0; p.qy = 0; p.qz = 0; p.qw = 1;
    p.wx = 0; p.wy = 0; p.wz = 0;
  }
  const axis = rotateVecByQuat(0, 1, 0, p.qx, p.qy, p.qz, p.qw);
  return PIN_RIGID_SPHERES.map(s => ({
    x: p.cx + axis.x * s.ly,
    y: p.cy + axis.y * s.ly,
    z: p.cz + axis.z * s.ly,
    r: s.r
  }));
}

// 3D法線・接触点付きのボールvsピン判定
function checkBallPinShapeHit(b, p) {
  const nodes = getPinBodySpheres(p);
  let bestHit = null;
  let maxPenetration = 0;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const dx = n.x - b.x;
    const dy = n.y - b.y;
    const dz = n.z - b.z;
    const dist = Math.hypot(dx, dy, dz);
    const minDist = b.radius + n.r;
    if (dist < minDist && (minDist - dist) > maxPenetration) {
      maxPenetration = minDist - dist;
      const d = Math.max(0.0001, dist);
      const nx = dx / d;
      const ny = dy / d;
      const nz = dz / d;
      // 接触ワールド座標（ボール表面とピン表面の中点）
      const contactX = b.x + nx * b.radius;
      const contactY = b.y + ny * b.radius;
      const contactZ = b.z + nz * b.radius;
      bestHit = {
        dx, dy, dz,
        nx, ny, nz,
        contactX, contactY, contactZ,
        dist: d,
        overlap: minDist - dist
      };
    }
  }
  return bestHit;
}

// 3D法線・接触点付きのピンvsピン判定
function checkPinToPinShapeHit(p1, p2) {
  const nodes1 = getPinBodySpheres(p1);
  const nodes2 = getPinBodySpheres(p2);
  let bestHit = null;
  let maxPenetration = 0;

  for (let i = 0; i < nodes1.length; i++) {
    const n1 = nodes1[i];
    for (let j = 0; j < nodes2.length; j++) {
      const n2 = nodes2[j];
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const dz = n2.z - n1.z;
      const dist = Math.hypot(dx, dy, dz);
      const minDist = n1.r + n2.r;
      if (dist < minDist && (minDist - dist) > maxPenetration) {
        maxPenetration = minDist - dist;
        let nx = dx, ny = dy, nz = dz;
        let d = dist;
        if (d < 0.0001) {
          const a = p1.id * 1.7 + p2.id * 2.3;
          nx = Math.cos(a); ny = 0.05; nz = Math.sin(a);
          d = Math.hypot(nx, ny, nz);
        }
        nx /= d; ny /= d; nz /= d;
        bestHit = {
          dx, dy, dz,
          nx, ny, nz,
          contactX: n1.x + nx * n1.r,
          contactY: n1.y + ny * n1.r,
          contactZ: n1.z + nz * n1.r,
          dist: d,
          overlap: minDist - dist
        };
      }
    }
  }
  return bestHit;
}

// ボール（15ポンド）とピン（3.5ポンド）の真の3D剛体衝突
function resolveBallPinCollisions() {
  const w = (typeof pinWeight !== 'undefined') ? Math.max(0.3, pinWeight) : 1.0;
  const ballLbs = (typeof getEquippedBallWeightLbs === 'function') ? getEquippedBallWeightLbs() : 15;
  const ballMass = ballLbs;
  const pinMass = 3.5 * w;
  const invBallMass = 1.0 / ballMass;
  const invPinMass = 1.0 / pinMass;

  const ballInPit = (ball.z > pitStartZ);
  const minAllowedBallY = ballInPit ? -0.35 : (ball.inGutter ? 0.002 : ball.radius);

  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    if (p.lifted) continue;

    const hit = checkBallPinShapeHit(ball, p);
    if (!hit) continue;

    // 1. 重心位置のめり込み解消（ガター内のボールは溝のレールに拘束されているため横へ押し出さない）
    const ballPosRatio = (ballInPit || ball.inGutter) ? 0.0 : 1.0;
    const totalInvMass = invBallMass * ballPosRatio + invPinMass;
    const corr = (hit.overlap * 0.85) / totalInvMass;
    ball.x -= hit.nx * corr * invBallMass * ballPosRatio;
    ball.y = Math.max(ball.y - hit.ny * corr * invBallMass * ballPosRatio, minAllowedBallY);
    ball.z -= hit.nz * corr * invBallMass * ballPosRatio;

    p.cx += hit.nx * corr * invPinMass;
    p.cy += hit.ny * corr * invPinMass;
    p.cz += hit.nz * corr * invPinMass;

    // 2. 接触点での相対速度計算（ピンの角速度 v_contact = v_com + ω × r を含む）
    const rx = hit.contactX - p.cx;
    const ry = hit.contactY - p.cy;
    const rz = hit.contactZ - p.cz;

    const pinContactVx = p.vx + (p.wy * rz - p.wz * ry);
    const pinContactVy = p.vy + (p.wz * rx - p.wx * rz);
    const pinContactVz = p.vz + (p.wx * ry - p.wy * rx);

    const rvx = ball.vx - pinContactVx;
    const rvy = ball.vy - pinContactVy;
    const rvz = ball.vz - pinContactVz;

    const vn = rvx * hit.nx + rvy * hit.ny + rvz * hit.nz;
    if (vn <= 0) continue;

    // 3. 接触点の有効質量（角回転のしやすさを含む真の剛体インパルス式）
    // (r × n) × r / I
    const rCrossNx = ry * hit.nz - rz * hit.ny;
    const rCrossNy = rz * hit.nx - rx * hit.nz;
    const rCrossNz = rx * hit.ny - ry * hit.nx;
    const angEff = applyPinInvInertiaWorld(p, rCrossNx, rCrossNy, rCrossNz, invPinMass);
    const rotTerm = hit.nx * (angEff.y * rz - angEff.z * ry)
                  + hit.ny * (angEff.z * rx - angEff.x * rz)
                  + hit.nz * (angEff.x * ry - angEff.y * rx);

    const restitution = ballInPit ? 0.02 : 0.82; // ピット内ではほぼ跳ね返らないデッドな衝撃吸収
    const jNormal = ((1 + restitution) * vn) / (invBallMass + invPinMass + rotTerm);

    // 4. 表面摩擦（ボールのフック回転と接線滑りがピンを横へ弾き・スピンさせる）
    const tx = rvx - vn * hit.nx;
    const ty = rvy - vn * hit.ny;
    const tz = rvz - vn * hit.nz;
    const tLen = Math.hypot(tx, ty, tz);
    let jtx = 0, jty = 0, jtz = 0;
    if (tLen > 0.001) {
      const mu = ballInPit ? 0.02 : 0.28; // ピット内では横弾きをほぼゼロにする
      const jtMag = Math.min(jNormal * mu, (tLen * 0.42) / (invBallMass + invPinMass));
      jtx = (tx / tLen) * jtMag;
      jty = (ty / tLen) * jtMag;
      jtz = (tz / tLen) * jtMag;
    }

    // ボールのフック回転スピンによる接線グリップ追加
    if (!ballInPit) {
      const hookSpinVel = Math.sin(ball.spinAxisAngle || 0) * (ball.spinRate || 0.6) * 1.4;
      const sideTx = -hit.nz;
      const sideTz = hit.nx;
      jtx += sideTx * hookSpinVel * jNormal * 0.065;
      jtz += sideTz * hookSpinVel * jNormal * 0.065;
    }

    const impX = hit.nx * jNormal + jtx;
    const impY = hit.ny * jNormal + jty;
    const impZ = hit.nz * jNormal + jtz;

    // 5. ピンへ3Dインパルス適用（並進＋角速度が物理法則通りに同時発生）
    applyRigidImpulse(p, rx, ry, rz, impX, impY, impZ, invPinMass);

    // 6. ボール側への反作用（ピンに当たった際のディフレクション・軌道変化を強化）
    const ballReactionScale = ballInPit ? 0.04 : 1.45;
    ball.vx -= impX * invBallMass * ballReactionScale * 1.15;
    ball.vz -= impZ * invBallMass * ballReactionScale;

    // ボール回転軸へのフィードバック（衝突の衝撃で回転軸・回転数がより変化する）
    if (!ballInPit) {
      const hitCross = hit.nx * ball.vz - hit.nz * ball.vx;
      ball.spinAxisAngle = Math.max(-2.35, Math.min(2.35, (ball.spinAxisAngle || 0) + hitCross * 0.022 * w));
      if (typeof ball.spinRate === 'number') {
        ball.spinRate = Math.max(0.15, ball.spinRate - jNormal * 0.0035);
      }
    }

    if (!ballInPit && ball.vz < 3.6) {
      ball.vz = 3.6;
    }
  }
}

// ピン同士の真の3D剛体衝突（空中衝突・交差・押し倒しを角運動量で解決）
function resolveSinglePinPairCollision(p1, p2, w) {
  if (p1.lifted || p2.lifted) return;

  const hit = checkPinToPinShapeHit(p1, p2);
  if (!hit) return;

  const invMass = 1.0 / (3.5 * w);
  const p1Standing = (!p1.knocked && p1.fallAngle < 0.25);
  const p2Standing = (!p2.knocked && p2.fallAngle < 0.25);

  // 1. めり込み解消（直立ピンは地面に踏ん張らせて一切上に浮かせず、転がるピン側を押し戻す）
  const slop = 0.002;
  if (hit.overlap > slop) {
    const corr = (hit.overlap - slop) * 0.65;
    if (p1Standing && !p2Standing) {
      p2.cx += hit.nx * corr * 1.8;
      p2.cz += hit.nz * corr * 1.8;
      p2.cy = Math.max(p2.cy + Math.max(0, hit.ny) * corr * 1.4, 0.06);
    } else if (!p1Standing && p2Standing) {
      p1.cx -= hit.nx * corr * 1.8;
      p1.cz -= hit.nz * corr * 1.8;
      p1.cy = Math.max(p1.cy + Math.max(0, -hit.ny) * corr * 1.4, 0.06);
    } else {
      p1.cx -= hit.nx * corr;
      p1.cz -= hit.nz * corr;
      p2.cx += hit.nx * corr;
      p2.cz += hit.nz * corr;
    }
  }

  // 2. 接触点での相対速度（両ピンの角速度を含む）
  const r1x = hit.contactX - p1.cx, r1y = hit.contactY - p1.cy, r1z = hit.contactZ - p1.cz;
  const r2x = hit.contactX - p2.cx, r2y = hit.contactY - p2.cy, r2z = hit.contactZ - p2.cz;

  const v1x = p1.vx + (p1.wy * r1z - p1.wz * r1y);
  const v1y = p1.vy + (p1.wz * r1x - p1.wx * r1z);
  const v1z = p1.vz + (p1.wx * r1y - p1.wy * r1x);

  const v2x = p2.vx + (p2.wy * r2z - p2.wz * r2y);
  const v2y = p2.vy + (p2.wz * r2x - p2.wx * r2z);
  const v2z = p2.vz + (p2.wx * r2y - p2.wy * r2x);

  const rvx = v1x - v2x;
  const rvy = v1y - v2y;
  const rvz = v1z - v2z;

  const vn = rvx * hit.nx + rvy * hit.ny + rvz * hit.nz;
  if (vn <= 0) return;

  // 3. 両ピンの回転慣性を含めた有効質量計算
  const c1x = r1y * hit.nz - r1z * hit.ny, c1y = r1z * hit.nx - r1x * hit.nz, c1z = r1x * hit.ny - r1y * hit.nx;
  const c2x = r2y * hit.nz - r2z * hit.ny, c2y = r2z * hit.nx - r2x * hit.nz, c2z = r2x * hit.ny - r2y * hit.nx;

  const a1 = applyPinInvInertiaWorld(p1, c1x, c1y, c1z, invMass);
  const a2 = applyPinInvInertiaWorld(p2, c2x, c2y, c2z, invMass);

  const rot1 = hit.nx * (a1.y * r1z - a1.z * r1y) + hit.ny * (a1.z * r1x - a1.x * r1z) + hit.nz * (a1.x * r1y - a1.y * r1x);
  const rot2 = hit.nx * (a2.y * r2z - a2.z * r2y) + hit.ny * (a2.z * r2x - a2.x * r2z) + hit.nz * (a2.x * r2y - a2.y * r2x);

  const restitution = 0.78;
  const jn = ((1 + restitution) * vn) / (invMass * 2 + rot1 + rot2);

  // 接線摩擦（かすり衝突でスピンと傾きを生む）
  const tx = rvx - vn * hit.nx;
  const ty = rvy - vn * hit.ny;
  const tz = rvz - vn * hit.nz;
  const tLen = Math.hypot(tx, ty, tz);
  let jtx = 0, jty = 0, jtz = 0;
  if (tLen > 0.001) {
    const jt = Math.min(jn * 0.24, (tLen * 0.35) / (invMass * 2));
    jtx = (tx / tLen) * jt;
    jty = (ty / tLen) * jt;
    jtz = (tz / tLen) * jt;
  }

  const impX = hit.nx * jn + jtx;
  const impY = hit.ny * jn + jty;
  const impZ = hit.nz * jn + jtz;

  // 直立しているピンが上へ跳ね上がらないよう、直立ピン側への上向きインパルスをカット
  const imp1Y = p1Standing ? Math.min(0, -impY) : -impY;
  const imp2Y = p2Standing ? Math.min(0, impY) : impY;

  applyRigidImpulse(p1, r1x, r1y, r1z, -impX, imp1Y, -impZ, invMass);
  applyRigidImpulse(p2, r2x, r2y, r2z, impX, imp2Y, impZ, invMass);

  // 直立ピンは床に接地したまま踏ん張るよう上向き速度をゼロに固定
  if (p1Standing && p1.vy > 0) p1.vy = 0;
  if (p2Standing && p2.vy > 0) p2.vy = 0;
}

// 床面・側壁・ガター・ピットとの多点接触拘束ソルバー（底面の縁での踏ん張り・倒れ込み・バウンドをすべて統一解決）
function solvePinRigidContacts(p, pDt, halfLane, boxWallX, isSweeping, invMass) {
  // 全衝突候補点を収集（ボディ9球 + 底面リム8点）
  const axis = rotateVecByQuat(0, 1, 0, p.qx, p.qy, p.qz, p.qw);
  const contacts = [];

  for (let i = 0; i < PIN_RIGID_SPHERES.length; i++) {
    const s = PIN_RIGID_SPHERES[i];
    contacts.push({
      wx: p.cx + axis.x * s.ly,
      wy: p.cy + axis.y * s.ly,
      wz: p.cz + axis.z * s.ly,
      r: s.r,
      isRim: false
    });
  }
  for (let i = 0; i < PIN_BASE_RIM_PTS.length; i++) {
    const rp = PIN_BASE_RIM_PTS[i];
    const wpt = rotateVecByQuat(rp.lx, rp.ly, rp.lz, p.qx, p.qy, p.qz, p.qw);
    contacts.push({
      wx: p.cx + wpt.x,
      wy: p.cy + wpt.y,
      wz: p.cz + wpt.z,
      r: 0.002,
      isRim: true
    });
  }

  // 床の高さ決定（レーン上=0、ガター内=-0.16、ピット内=-0.50）
  const inPitArea = (p.cz > pitStartZ);
  const inGutterArea = (!inPitArea && Math.abs(p.cx) > halfLane + 0.04);
  if (inGutterArea && p.cy < 0.25 && !isSweeping) p.inGutter = true;
  if (inPitArea) p.inGutter = false;

  // 1. 床面との接触解決（各接触点のX・Z位置ごとの地形高さで判定し、ガター落下時のワープを防止）
  let deepestPen = 0;
  let deepestContact = null;
  let deepestBottomY = 0;

  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const cInPit = (c.wz > pitStartZ);
    const cInGutter = (!cInPit && Math.abs(c.wx) > halfLane + 0.03);
    const localFloorY = cInPit ? -0.50 : (cInGutter ? -0.16 : 0.0);

    const bottomY = c.wy - c.r;
    const pen = localFloorY - bottomY;
    if (pen > 0 && pen < 0.22 && pen > deepestPen) {
      deepestPen = pen;
      deepestContact = c;
      deepestBottomY = bottomY;
    }
  }

  if (deepestContact) {
    // 微小な食い込み(0.002m)を許容してバネのような浮き上がりを防止
    if (deepestPen > 0.002) {
      p.cy += Math.min(deepestPen - 0.002, 0.015) * 0.5;
    }

    const rx = deepestContact.wx - p.cx;
    const ry = deepestBottomY - p.cy;
    const rz = deepestContact.wz - p.cz;

    const cvx = p.vx + (p.wy * rz - p.wz * ry);
    const cvy = p.vy + (p.wz * rx - p.wx * rz);
    const cvz = p.vz + (p.wx * ry - p.wy * rx);

    if (cvy < 0) {
      const effMassY = invMass + (rx * rx + rz * rz) * (invMass / 0.056);
      const e = (cvy < -2.2) ? 0.16 : 0.0;
      const jn = (-(1 + e) * cvy) / effMassY;
      applyRigidImpulse(p, rx, ry, rz, 0, jn, 0, invMass);

      // 床面摩擦（転がり・横滑りの減衰）
      const slipSpeed = Math.hypot(cvx, cvz);
      if (slipSpeed > 0.001) {
        const mu = deepestContact.isRim ? 0.55 : 0.30;
        const maxJt = jn * mu;
        const jt = Math.min(maxJt, (slipSpeed * 0.4) / invMass);
        applyRigidImpulse(p, rx, ry, rz, -(cvx / slipSpeed) * jt, 0, -(cvz / slipSpeed) * jt, invMass);
      }
    }

    const groundAngDamp = Math.pow(0.12, pDt);
    p.wx *= groundAngDamp;
    p.wy *= groundAngDamp;
    p.wz *= groundAngDamp;
    if (p.vy > 0 && p.vy < 0.45) {
      p.vy *= 0.2;
    }
  }

  let maxRightPen = 0, rightContact = null;
  let maxLeftPen = 0, leftContact = null;
  let maxBackPen = 0, backContact = null;

  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    if (c.wx + c.r > boxWallX) {
      const pen = (c.wx + c.r) - boxWallX;
      if (pen > maxRightPen) { maxRightPen = pen; rightContact = c; }
    } else if (c.wx - c.r < -boxWallX) {
      const pen = -boxWallX - (c.wx - c.r);
      if (pen > maxLeftPen) { maxLeftPen = pen; leftContact = c; }
    }

    if (inPitArea && c.wy - c.r < -0.04 && c.wz - c.r < pitStartZ + 0.02) {
      const pen = (pitStartZ + 0.02) - (c.wz - c.r);
      if (pen > 0 && pen < 0.15) {
        p.cz += pen * 0.5;
        if (p.vz < 0) p.vz = -p.vz * 0.2;
      }
    }

    if (c.wz + c.r > laneLength - 0.04) {
      const pen = (c.wz + c.r) - (laneLength - 0.04);
      if (pen > maxBackPen) { maxBackPen = pen; backContact = c; }
    }
  }

  if (rightContact) {
    p.cx -= maxRightPen;
    const rx = boxWallX - p.cx, ry = rightContact.wy - p.cy, rz = rightContact.wz - p.cz;
    const cvx = p.vx + (p.wy * rz - p.wz * ry);
    if (cvx > 0) {
      const effMassX = invMass + (ry * ry + rz * rz) * (invMass / 0.056);
      const jn = (-(1 + 0.55) * cvx) / effMassX;
      applyRigidImpulse(p, rx, ry, rz, jn, 0, 0, invMass);
    }
  }
  if (leftContact) {
    p.cx += maxLeftPen;
    const rx = -boxWallX - p.cx, ry = leftContact.wy - p.cy, rz = leftContact.wz - p.cz;
    const cvx = p.vx + (p.wy * rz - p.wz * ry);
    if (cvx < 0) {
      const effMassX = invMass + (ry * ry + rz * rz) * (invMass / 0.056);
      const jn = (-(1 + 0.55) * cvx) / effMassX;
      applyRigidImpulse(p, rx, ry, rz, jn, 0, 0, invMass);
    }
  }
  if (backContact) {
    p.cz -= maxBackPen;
    const rx = backContact.wx - p.cx, ry = backContact.wy - p.cy, rz = (laneLength - 0.04) - p.cz;
    const cvz = p.vz + (p.wx * ry - p.wy * rx);
    if (cvz > 0) {
      const effMassZ = invMass + (rx * rx + ry * ry) * (invMass / 0.056);
      const jn = (-(1 + 0.22) * cvz) / effMassZ;
      applyRigidImpulse(p, rx, ry, rz, 0, 0, jn, invMass);
    }
  }
}

function updatePinPhysics(dt, halfLane, boxWallX) {
  const isSweeping = (typeof sweeper !== 'undefined' && sweeper.active);
  const w = (typeof pinWeight !== 'undefined') ? Math.max(0.3, pinWeight) : 1.0;
  const invMass = 1.0 / (3.5 * w);

  let maxPinSpeed = 0;
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    if (!p.lifted) {
      const s = Math.hypot(p.vx, p.vy, p.vz) + Math.hypot(p.wx, p.wy, p.wz) * 0.4;
      if (s > maxPinSpeed) maxPinSpeed = s;
    }
  }

  // 高精度剛体ステップ（底面エッジでの踏ん張りと3D回転を破綻なく積分）
  const pinSteps = Math.min(28, Math.max(6, Math.ceil((maxPinSpeed * dt) / 0.018)));
  const pDt = dt / pinSteps;
  const gravity = 9.81;

  for (let step = 0; step < pinSteps; step++) {
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      if (p.lifted) continue;
      if (p.hitCooldown > 0) p.hitCooldown -= pDt;

      // 初期同期ガード
      if (typeof p.qw !== 'number') {
        p.cx = p.x; p.cy = p.y + PIN_COM_Y; p.cz = p.z;
        p.qx = 0; p.qy = 0; p.qz = 0; p.qw = 1;
        p.wx = 0; p.wy = 0; p.wz = 0;
      }

      // 1. 重力加速度の適用
      p.vy -= gravity * pDt;

      // 2. 重心位置の積分
      p.cx += p.vx * pDt;
      p.cy += p.vy * pDt;
      p.cz += p.vz * pDt;

      // 3. クォータニオン姿勢の積分（q' = 0.5 * ω * q）
      const wx = p.wx, wy = p.wy, wz = p.wz;
      const qx = p.qx, qy = p.qy, qz = p.qz, qw = p.qw;
      const halfDt = 0.5 * pDt;
      p.qx += halfDt * (wx * qw + wy * qz - wz * qy);
      p.qy += halfDt * (wy * qw + wz * qx - wx * qz);
      p.qz += halfDt * (wz * qw + wx * qy - wy * qx);
      p.qw += halfDt * (-wx * qx - wy * qy - wz * qz);
      const qLen = Math.hypot(p.qx, p.qy, p.qz, p.qw) || 1;
      p.qx /= qLen; p.qy /= qLen; p.qz /= qLen; p.qw /= qLen;

      // 4. 空気抵抗・転がり抵抗・スピン暴走リミッター
      const linDamp = Math.pow(0.84, pDt);
      const angDamp = Math.pow(0.68, pDt);
      p.vx *= linDamp;
      p.vz *= linDamp;
      p.wx *= angDamp;
      p.wy *= angDamp;
      p.wz *= angDamp;

      // 踏ん張り復元トルク（約8度未満のわずかな揺れは底面の縁で踏みとどまり、それ以上傾いたら素直に倒れる）
      const curUp = rotateVecByQuat(0, 1, 0, p.qx, p.qy, p.qz, p.qw);
      const tiltCos = Math.max(-1, Math.min(1, curUp.y));
      const tiltRad = Math.acos(tiltCos);
      if (!p.inGutter && p.cz <= pitStartZ && p.cy <= PIN_COM_Y + 0.06) {
        if (tiltRad > 0.005 && tiltRad < 0.14) {
          const restoreStrength = 6.2 * (1.0 - tiltRad / 0.15);
          p.wx += curUp.z * restoreStrength * pDt;
          p.wz += -curUp.x * restoreStrength * pDt;
          p.vx *= Math.pow(0.65, pDt);
          p.vz *= Math.pow(0.65, pDt);
        }
      }

      // 過剰なスピンによる浮き上がり・物理破綻を防ぐ角速度上限（最大 14 rad/s）
      const maxAngVel = 14.0;
      const curAngVel = Math.hypot(p.wx, p.wy, p.wz);
      if (curAngVel > maxAngVel) {
        const scale = maxAngVel / curAngVel;
        p.wx *= scale;
        p.wy *= scale;
        p.wz *= scale;
      }

      // 異常な上向きワープ速度の抑制
      if (p.vy > 3.2) {
        p.vy = 3.2;
      }

      // 5. 床・側壁・ガター・ピットの多点剛体接触ソルバー
      solvePinRigidContacts(p, pDt, halfLane, boxWallX, isSweeping, invMass);

      // 6. 互換プロパティ（x, y, z, fallAngle, knocked）の同期（スコア判定・セッター・リプレイ用）
      const upAxis = rotateVecByQuat(0, 1, 0, p.qx, p.qy, p.qz, p.qw);
      const clampedUpY = Math.max(-1, Math.min(1, upAxis.y));
      p.fallAngle = Math.acos(clampedUpY);
      p.fallDir = Math.atan2(upAxis.x, upAxis.z);

      const bottomPos = rotateVecByQuat(0, -PIN_COM_Y, 0, p.qx, p.qy, p.qz, p.qw);
      p.x = p.cx + bottomPos.x;
      p.y = Math.max(p.inGutter ? -0.16 : (p.cz > pitStartZ ? -0.50 : 0), p.cy + bottomPos.y);
      p.z = p.cz + bottomPos.z;

      if (p.fallAngle > 0.52 || p.inGutter || p.cz > pitStartZ) {
        p.knocked = true;
      } else if (p.fallAngle < 0.30) {
        // 一度大きく揺れても直立範囲に戻った場合は倒れ判定を解除
        p.knocked = false;
      }

      // 静止スリープ判定（完全静止時の微振動防止）
      const linSpd = Math.hypot(p.vx, p.vy, p.vz);
      const angSpd = Math.hypot(p.wx, p.wy, p.wz);
      if (linSpd < 0.025 && angSpd < 0.04 && (p.fallAngle < 0.05 || p.fallAngle > 1.35)) {
        p.vx = 0; p.vy = 0; p.vz = 0;
        p.wx = 0; p.wy = 0; p.wz = 0;
        if (p.fallAngle < 0.05 && !p.inGutter && p.cz <= pitStartZ) {
          p.knocked = false;
          p.qx = 0; p.qy = 0; p.qz = 0; p.qw = 1;
          p.cy = PIN_COM_Y;
        }
      }
    }

    // 7. 全ピンペアの3D剛体衝突解決
    for (let i = 0; i < pins.length; i++) {
      const p1 = pins[i];
      if (p1.lifted) continue;
      for (let j = i + 1; j < pins.length; j++) {
        const p2 = pins[j];
        if (p2.lifted) continue;
        resolveSinglePinPairCollision(p1, p2, w);
      }
    }
  }
}

var sweeper = {
  active: false,
  y: 1.05,
  z: 26.85,
  sweepAll: false
};

var setter = {
  active: false,
  y: 1.62
};

var machine = {
  active: false,
  mode: 'none',
  step: 0,
  onClearSwept: null,
  onComplete: null
};

// ピンの最も手前側（Z最小値）を取得してスイープバーと正確に接触させる
function getPinMinZ(p) {
  if (typeof getPinBodySpheres !== 'function') {
    return p.z - 0.15;
  }
  const nodes = getPinBodySpheres(p);
  let minZ = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const zEdge = nodes[i].z - nodes[i].r;
    if (zEdge < minZ) minZ = zEdge;
  }
  return minZ;
}

// スイープバー前面でピンを押し出す共通処理
function pushPinsWithSweeper(dt, sweepAllPins) {
  const barFrontZ = sweeper.z + 0.04;
  pins.forEach(p => {
    if (!sweepAllPins && p.lifted) return;

    const pinFrontZ = getPinMinZ(p);
    if (pinFrontZ < barFrontZ) {
      const pushDist = barFrontZ - pinFrontZ;
      p.cz += pushDist;
      p.z += pushDist;
      p.vz = Math.max(p.vz, 4.5);
      p.vx *= 0.85;

      if (sweepAllPins) {
        p.knocked = true;
        p.wx = Math.max(p.wx, 6.0);
      }
    }
  });
}

// ズレたピンを正規の位置(homeX, homeZ)と直立姿勢へ戻すヘルパー（3D剛体姿勢も同期）
function realignPinToHome(p, ratio) {
  const targetX = (typeof p.homeX === 'number') ? p.homeX : p.x;
  const targetZ = (typeof p.homeZ === 'number') ? p.homeZ : p.z;
  if (ratio >= 1) {
    p.x = targetX;
    p.z = targetZ;
    p.cx = targetX;
    p.cy = p.y + PIN_COM_Y;
    p.cz = targetZ;
    p.qx = 0; p.qy = 0; p.qz = 0; p.qw = 1;
    p.fallAngle = 0;
    p.fallVel = 0;
    p.fallDir = 0;
  } else {
    p.x += (targetX - p.x) * ratio;
    p.z += (targetZ - p.z) * ratio;
    p.cx = p.x;
    p.cy = p.y + PIN_COM_Y;
    p.cz = p.z;
    p.qx *= (1 - ratio);
    p.qy *= (1 - ratio);
    p.qz *= (1 - ratio);
    p.qw += (1 - p.qw) * ratio;
    const qLen = Math.hypot(p.qx, p.qy, p.qz, p.qw) || 1;
    p.qx /= qLen; p.qy /= qLen; p.qz /= qLen; p.qw /= qLen;
    p.fallAngle += (0 - p.fallAngle) * ratio;
    p.fallVel = 0;
  }
  p.vx = 0; p.vy = 0; p.vz = 0;
  p.wx = 0; p.wy = 0; p.wz = 0;
}

// セッターの昇降に合わせてピンの底面(y)と3D重心(cy)を完全同期するヘルパー
function syncLiftedPinHeight(p, newBottomY) {
  const safeY = Math.max(0, newBottomY);
  p.y = safeY;
  p.cy = safeY + PIN_COM_Y;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.wx = 0;
  p.wy = 0;
  p.wz = 0;
}

function startMachineSequence(mode, onClearSwept, onComplete) {
  const restZ = headPinZ - 0.15;
  machine.active = true;
  machine.mode = mode;
  machine.step = 1;
  machine.onClearSwept = onClearSwept;
  machine.onComplete = onComplete;

  if (mode === 'spare_cycle') {
    setter.active = true;
    setter.y = 1.62;
    sweeper.active = false;
  } else {
    sweeper.active = true;
    sweeper.sweepAll = true;
    sweeper.y = 1.05;
    sweeper.z = restZ;
    setter.active = false;
  }
}

// ピン掃き＆再セット演出を即座に完了させる（ENTERキー用・UI表示なし）
function skipMachineSequence() {
  if (!machine.active) return;

  const restZ = headPinZ - 0.15;
  const topY = 1.62;

  if (machine.mode === 'spare_cycle') {
    // 倒れていないピンのみを残し、ズレた位置も元の定位置へ補正して再配置
    pins.forEach(p => { if (!p.knocked) p.lifted = true; });
    if (machine.onClearSwept) machine.onClearSwept();
    pins.forEach(p => {
      p.lifted = false;
      syncLiftedPinHeight(p, 0);
      realignPinToHome(p, 1);
    });
  } else if (machine.mode === 'reset_cycle') {
    // 10ピンを新品状態で即座に再セット
    initPins(0);
  }

  sweeper.active = false;
  sweeper.y = 1.05;
  sweeper.z = restZ;

  setter.active = false;
  setter.y = topY;

  machine.active = false;
  machine.mode = 'none';
  machine.step = 0;

  const cb = machine.onComplete;
  machine.onClearSwept = null;
  machine.onComplete = null;
  if (cb) cb();
}

function updateMachine(dt) {
  if (!machine.active) return;

  const restZ = headPinZ - 0.15;
  const sweepEndZ = pitStartZ + 0.78;
  const grabY = 1.10;
  const topY = 1.62;

  if (machine.mode === 'spare_cycle') {
    if (machine.step === 1) {
      setter.y -= 1.6 * dt;
      if (setter.y <= grabY) {
        setter.y = grabY;
        pins.forEach(p => {
          if (!p.knocked) {
            p.lifted = true;
            p.vx = 0;
            p.vy = 0;
            p.vz = 0;
            p.wx = 0;
            p.wy = 0;
            p.wz = 0;
            syncLiftedPinHeight(p, 0);
          }
        });
        machine.step = 2;
      }
    } else if (machine.step === 2) {
      setter.y += 1.6 * dt;
      const liftRatio = Math.min(1, (setter.y - grabY) / (topY - grabY));
      pins.forEach(p => {
        if (p.lifted) {
          syncLiftedPinHeight(p, setter.y - grabY);
          // セッターがピンを持ち上げながら、ズレた位置・傾きを元の定位置へ矯正する
          realignPinToHome(p, Math.min(1, liftRatio * 0.35 + 8 * dt));
        }
      });
      if (setter.y >= topY) {
        setter.y = topY;
        pins.forEach(p => {
          if (p.lifted) {
            syncLiftedPinHeight(p, topY - grabY);
            realignPinToHome(p, 1);
          }
        });
        sweeper.active = true;
        sweeper.sweepAll = false;
        sweeper.y = 1.05;
        sweeper.z = restZ;
        machine.step = 3;
      }
    } else if (machine.step === 3) {
      sweeper.y -= 2.0 * dt;
      if (sweeper.y <= 0.04) {
        sweeper.y = 0.04;
        machine.step = 4;
      }
    } else if (machine.step === 4) {
      sweeper.z += 4.5 * dt;
      pushPinsWithSweeper(dt, false);
      if (sweeper.z >= sweepEndZ) {
        machine.step = 5;
      }
    } else if (machine.step === 5) {
      sweeper.z -= 4.8 * dt;
      if (sweeper.z <= restZ) {
        sweeper.z = restZ;
        sweeper.y += 2.2 * dt;
        if (sweeper.y >= 1.05) {
          sweeper.y = 1.05;
          sweeper.active = false;
          if (machine.onClearSwept) machine.onClearSwept();
          machine.step = 6;
        }
      }
    } else if (machine.step === 6) {
      setter.y -= 1.6 * dt;
      pins.forEach(p => {
        if (p.lifted) {
          syncLiftedPinHeight(p, Math.max(0, setter.y - grabY));
        }
      });
      if (setter.y <= grabY) {
        setter.y = grabY;
        pins.forEach(p => {
          p.lifted = false;
          syncLiftedPinHeight(p, 0);
          realignPinToHome(p, 1);
        });
        machine.step = 7;
      }
    } else if (machine.step === 7) {
      setter.y += 2.0 * dt;
      if (setter.y >= topY) {
        setter.y = topY;
        setter.active = false;
        machine.active = false;
        if (machine.onComplete) machine.onComplete();
      }
    }
  } else if (machine.mode === 'reset_cycle') {
    if (machine.step === 1) {
      sweeper.y -= 2.0 * dt;
      if (sweeper.y <= 0.04) {
        sweeper.y = 0.04;
        machine.step = 2;
      }
    } else if (machine.step === 2) {
      sweeper.z += 4.5 * dt;
      pushPinsWithSweeper(dt, true);
      if (sweeper.z >= sweepEndZ) {
        machine.step = 3;
      }
    } else if (machine.step === 3) {
      sweeper.z -= 4.8 * dt;
      if (sweeper.z <= restZ) {
        sweeper.z = restZ;
        sweeper.y += 2.2 * dt;
        if (sweeper.y >= 1.05) {
          sweeper.y = 1.05;
          sweeper.active = false;
          initPins(topY - grabY);
          pins.forEach(p => {
            p.lifted = true;
            syncLiftedPinHeight(p, topY - grabY);
          });
          setter.active = true;
          setter.y = topY;
          machine.step = 4;
        }
      }
    } else if (machine.step === 4) {
      setter.y -= 1.6 * dt;
      pins.forEach(p => {
        if (p.lifted) {
          syncLiftedPinHeight(p, Math.max(0, setter.y - grabY));
        }
      });
      if (setter.y <= grabY) {
        setter.y = grabY;
        pins.forEach(p => {
          p.lifted = false;
          syncLiftedPinHeight(p, 0);
          realignPinToHome(p, 1);
        });
        machine.step = 5;
      }
    } else if (machine.step === 5) {
      setter.y += 2.0 * dt;
      if (setter.y >= topY) {
        setter.y = topY;
        setter.active = false;
        machine.active = false;
        if (machine.onComplete) machine.onComplete();
      }
    }
  }
}

function updatePhysics(dt) {
  const halfLane = laneWidth / 2;
  const boxWallX = halfLane + gutterWidth;
  const gutterRadius = gutterWidth / 2;
  const gutterFloorY = 0.002;

  if (typeof updateMachine === 'function') {
    updateMachine(dt);
  }

  if (ball.rolling) {
    const speed = Math.hypot(ball.vx, ball.vz);
    const totalMove = speed * dt;
    const minSubSteps = (typeof isRecordingReplay !== 'undefined' && isRecordingReplay) ? 4 : 1;
    const steps = Math.max(minSubSteps, Math.ceil(totalMove / 0.04));
    const subDt = dt / steps;

    for (let s = 0; s < steps; s++) {
      const rate = (typeof ball.spinRate === 'number') ? ball.spinRate : 0.6;
      const axisAngle = (typeof ball.spinAxisAngle === 'number') ? ball.spinAxisAngle : 0;
      const travelAngle = Math.atan2(ball.vx, Math.max(0.1, ball.vz));

      const effectiveAxisAngle = axisAngle - travelAngle * 0.55;
      const sideHookFactor = Math.sin(effectiveAxisAngle);
      const forwardRollFactor = Math.max(0, Math.cos(effectiveAxisAngle));
      const spinPower = Math.min(3.2, 0.25 + rate * 0.68);

      if (!ball.inGutter && ball.z > 1.3 && ball.z <= pitStartZ) {
        const isEdgeDry = Math.abs(ball.x) > halfLane * 0.87;
        const effectiveOilEndZ = oilEndZ + 1.0;

        if (ball.z <= effectiveOilEndZ) {
          const oilGrip = isEdgeDry ? 1.45 : 0.09;
          ball.vx += sideHookFactor * spinPower * oilGrip * subDt;
        } else {
          const dryRatio = Math.min(1.5, (ball.z - effectiveOilEndZ) / 9.8);
          const dryGrip = (isEdgeDry ? 5.2 : 4.1) * (0.48 + dryRatio);
          ball.vx += sideHookFactor * spinPower * dryGrip * subDt;
          const rollDrive = forwardRollFactor * spinPower * dryGrip * 0.14 * subDt;
          ball.vz += rollDrive;
        }
      }

      ball.x += ball.vx * subDt;
      ball.z += ball.vz * subDt;

      // 見た目の回転角度
      const currentSpeed = Math.hypot(ball.vx, ball.vz);
      const forwardAngVel = currentSpeed / ball.radius;
      const spinAngVel = rate * 8.5;
      ball.spinAngle += (forwardAngVel * 0.65 + spinAngVel) * subDt;

      if (!ball.inGutter && ball.z > 1.3 && ball.z <= pitStartZ) {
        const isEdgeDry = Math.abs(ball.x) > halfLane * 0.87;
        const effectiveOilEndZ = oilEndZ + 1.0;
        const inDryZone = (ball.z > effectiveOilEndZ || isEdgeDry);
        const updatedTravelAngle = Math.atan2(ball.vx, Math.max(0.1, ball.vz));

        if (!inDryZone) {
          const oilAxisLerp = 0.18 * subDt;
          ball.spinAxisAngle += (updatedTravelAngle - ball.spinAxisAngle) * oilAxisLerp;
        } else {
          const dryDepth = Math.max(0, (ball.z - effectiveOilEndZ) / (pitStartZ - effectiveOilEndZ));
          const frictionPower = (isEdgeDry ? 2.55 : 1.85) * (0.6 + dryDepth * 0.8) * (0.7 + rate * 0.25);
          const targetAxisAngle = updatedTravelAngle * 0.62;
          const lerpFactor = Math.min(1, frictionPower * subDt);
          ball.spinAxisAngle += (targetAxisAngle - ball.spinAxisAngle) * lerpFactor;
          ball.spinRate = Math.max(0.25, rate - 0.32 * frictionPower * subDt);
        }
      }

      if (ball.z <= pitStartZ) {
        if (!ball.inGutter && Math.abs(ball.x) > halfLane) {
          ball.inGutter = true;
          const side = Math.sign(ball.x);
          if (side * ball.vx < 0.6) {
            ball.vx = side * 0.6;
          }
          ball.spinAxisAngle += side * 0.2;
        }

        if (ball.inGutter) {
          const side = Math.sign(ball.x);
          const edgeX = side * halfLane;
          const gutterCenterX = side * (halfLane + gutterRadius);

          ball.vy -= 18.0 * subDt;
          ball.y += ball.vy * subDt;

          const dxEdge = ball.x - edgeX;
          const dyEdge = ball.y - 0.0;
          const distEdge = Math.hypot(dxEdge, dyEdge);
          if (distEdge < ball.radius) {
            const d = Math.max(0.0001, distEdge);
            const nx = dxEdge / d;
            const ny = dyEdge / d;
            ball.x = edgeX + nx * ball.radius;
            ball.y = 0.0 + ny * ball.radius;
            const vn = ball.vx * nx + ball.vy * ny;
            if (vn < 0) {
              ball.vx -= vn * nx;
              ball.vy -= vn * ny;
            }
          }

          if (ball.y <= gutterFloorY) {
            ball.y = gutterFloorY;
            ball.vy = 0;
            ball.x = gutterCenterX;
            ball.vx = 0;
            ball.spinAxisAngle *= Math.pow(0.08, subDt);
          } else {
            const toCenter = gutterCenterX - ball.x;
            ball.vx += toCenter * 45.0 * subDt;
            ball.vx *= Math.pow(0.04, subDt);
          }
        } else {
          ball.y = ball.radius;
          ball.vy = 0;
        }
      } else {
        if (ball.inGutter) {
          const side = Math.sign(ball.x);
          const minPitGutterX = side * (halfLane + gutterRadius);
          if (side * ball.x < side * minPitGutterX) {
            ball.x = minPitGutterX;
            if (side * ball.vx < 0) ball.vx = 0;
          }
        }
        if (ball.y >= ball.radius - 0.02 && Math.abs(ball.x) <= halfLane) {
          ball.vx += Math.sin(ball.spinAxisAngle) * spinPower * 1.4 * subDt;
        }

        if (Math.abs(ball.x) > boxWallX - ball.radius) {
          ball.x = Math.sign(ball.x) * (boxWallX - ball.radius);
          ball.vx = 0;
        }
        ball.vy -= 14.5 * subDt;
        ball.y += ball.vy * subDt;
        if (ball.y <= -0.35) {
          ball.y = -0.35;
          ball.vy = 0;
          const pitDamp = Math.pow(0.005, subDt);
          ball.vx *= pitDamp;
          ball.vz *= pitDamp;
          if (typeof ball.spinRate === 'number') {
            ball.spinRate *= Math.pow(0.02, subDt);
          }
        }
        if (ball.z > laneLength - 0.3) {
          ball.z = laneLength - 0.3;
          ball.vz = 0;
          ball.vx *= Math.pow(0.01, subDt);
        }
      }

      if (typeof isGoldBallEquipped === 'function' && isGoldBallEquipped()) {
        if (!ball.goldTriggered && ball.z >= headPinZ - 0.35) {
          ball.goldTriggered = true;
          if (typeof triggerGoldBallStrikeEffect === 'function') {
            triggerGoldBallStrikeEffect();
          }
        }
      }

      const nearPins = (ball.z >= headPinZ - 1.5);
      if (nearPins && !ball.goldTriggered && typeof resolveBallPinCollisions === 'function') {
        resolveBallPinCollisions();
      }

      // 軽量化モード時は、ボールがピン手前に到達する前の「完全静止ピン」の空回り計算をスキップ
      let needPinUpdate = true;
      if (typeof isLiteMode !== 'undefined' && isLiteMode && !nearPins) {
        needPinUpdate = false;
        for (let i = 0; i < pins.length; i++) {
          const p = pins[i];
          if (p.lifted || p.knocked || Math.abs(p.vx) > 0.001 || Math.abs(p.vy) > 0.001 || Math.abs(p.vz) > 0.001 || Math.abs(p.wx) > 0.001 || Math.abs(p.wz) > 0.001) {
            needPinUpdate = true;
            break;
          }
        }
      }

      if (needPinUpdate && typeof updatePinPhysics === 'function') {
        updatePinPhysics(subDt, halfLane, boxWallX);
      }

      if (typeof recordReplayFrame === 'function') {
        recordReplayFrame(subDt);
      }
    }

    cam.x = 0;
    cam.y = 3.35;
    cam.z = Math.max(-3.6, Math.min(ball.z - 4.7, headPinZ - 9.3));
  } else {
    if (typeof updatePinPhysics === 'function') {
      updatePinPhysics(dt, halfLane, boxWallX);
    }
    if (typeof recordReplayFrame === 'function') {
      recordReplayFrame(dt);
    }
  }
}
