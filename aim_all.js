// これは"aim_all.js"です

function drawNeonLine(x1, y1, x2, y2, mainColor, glowColor, dashPattern, width) {
  const lineW = width || 1.5;
  ctx.beginPath();
  ctx.setLineDash(dashPattern || Array.of());
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);

  ctx.strokeStyle = mainColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 9;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.stroke();

  // ネオンの極細の白い芯
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(0.45, lineW * 0.4);
  ctx.shadowBlur = 3;
  ctx.stroke();
}

function drawAimGuide() {
  if (!canUseAimSystem() || typeof project !== 'function') return;

  // 立ち位置（aimStep === 0）のときは補助線自体を表示しない
  if (aimStep === 0) return;

  const startZ = 0.6;
  const rad = (aimAngleDeg * Math.PI) / 180;
  const guideLen = 4.8;
  const endZ = startZ + guideLen;
  const endX = aimPosX + Math.tan(rad) * guideLen;

  const pStart = project(aimPosX, 0.01, startZ);
  const pEnd = project(endX, 0.01, endZ);
  if (!pStart || !pEnd) return;

  ctx.save();

  // 1. 投球の補助線（レーン平面上の細い点線・シアンネオン発光）
  drawNeonLine(
    pStart.x, pStart.y,
    pEnd.x, pEnd.y,
    'rgba(0, 255, 225, 0.92)',
    '#00d2ff',
    Array.of(9, 7),
    1.5
  );

  // 2. 回転角の矢印（aimStep >= 2：短め・もっと細め・先端は細長い三角形）
  if (aimStep >= 2) {
    const spinPlaneRad = rad + aimSpinDir * (Math.PI / 2);
    // 短めに設定（0.88m）
    const arrowDist = 0.88;
    // 先端の細長い三角形（矢尻）の寸法（長さ 0.21m / 左右の広がり角 0.18rad でシャープな細長三角）
    const headLen = 0.21;
    const headSpread = 0.18;

    const wStartX = aimPosX + Math.sin(spinPlaneRad) * 0.16;
    const wStartZ = startZ + Math.cos(spinPlaneRad) * 0.16;
    const wTipX = aimPosX + Math.sin(spinPlaneRad) * arrowDist;
    const wTipZ = startZ + Math.cos(spinPlaneRad) * arrowDist;

    // 軸線の終点は矢尻の根元までにして線と三角が綺麗に繋がるようにする
    const wShaftEndX = aimPosX + Math.sin(spinPlaneRad) * (arrowDist - headLen * 0.85);
    const wShaftEndZ = startZ + Math.cos(spinPlaneRad) * (arrowDist - headLen * 0.85);

    const wLeftX = wTipX - Math.sin(spinPlaneRad - headSpread) * headLen;
    const wLeftZ = wTipZ - Math.cos(spinPlaneRad - headSpread) * headLen;
    const wRightX = wTipX - Math.sin(spinPlaneRad + headSpread) * headLen;
    const wRightZ = wTipZ - Math.cos(spinPlaneRad + headSpread) * headLen;

    const pArrowStart = project(wStartX, 0.015, wStartZ);
    const pShaftEnd = project(wShaftEndX, 0.015, wShaftEndZ);
    const pArrowTip = project(wTipX, 0.015, wTipZ);
    const pArrowLeft = project(wLeftX, 0.015, wLeftZ);
    const pArrowRight = project(wRightX, 0.015, wRightZ);

    if (pArrowStart && pShaftEnd && pArrowTip && pArrowLeft && pArrowRight) {
      // 軸線（もっと細めの点線黄色ネオン：幅 1.05px）
      drawNeonLine(
        pArrowStart.x, pArrowStart.y,
        pShaftEnd.x, pShaftEnd.y,
        'rgba(255, 235, 59, 0.96)',
        '#ffaa00',
        Array.of(5, 4),
        1.05
      );

      // 先端の細長い三角形（シャープなネオン塗りつぶし矢尻）
      ctx.beginPath();
      ctx.setLineDash(Array.of());
      ctx.moveTo(pArrowTip.x, pArrowTip.y);
      ctx.lineTo(pArrowLeft.x, pArrowLeft.y);
      ctx.lineTo(pArrowRight.x, pArrowRight.y);
      ctx.closePath();

      ctx.fillStyle = 'rgba(255, 240, 80, 0.98)';
      ctx.shadowColor = '#ffaa00';
      ctx.shadowBlur = 10;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 0.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  ctx.restore();
}

function applyFixedGradientGauge(fillEl, pct) {
  if (!fillEl) return;
  const clamped = Math.max(0, Math.min(100, pct));
  // 要素自体は常に100%の高さでグラデーションを固定し、上側を clip-path で切り抜いて伸縮させる
  fillEl.style.height = '100%';
  fillEl.style.clipPath = `inset(${100 - clamped}% 0 0 0)`;
  fillEl.style.webkitClipPath = `inset(${100 - clamped}% 0 0 0)`;
}

function resetAimGaugesUI() {
  const pFill = document.getElementById('power-fill');
  const pCur = document.getElementById('power-cursor');
  const pTxt = document.getElementById('power-val-text');
  applyFixedGradientGauge(pFill, 0);
  if (pCur) pCur.style.bottom = '0%';
  if (pTxt) pTxt.textContent = '0%';

  const sFill = document.getElementById('spin-fill');
  const sCur = document.getElementById('spin-cursor');
  const sTxt = document.getElementById('spin-val-text');
  applyFixedGradientGauge(sFill, 0);
  if (sCur) sCur.style.bottom = '0%';
  if (sTxt) sTxt.textContent = '--%';
}

// 回転角メーターの下に独立した赤枠・赤文字の警告ボックスを用意する
function ensureSpinWarningBox(spinDialWrap) {
  if (!spinDialWrap) return null;
  let warnBox = document.getElementById('aim-spin-warning');
  if (!warnBox) {
    warnBox = document.createElement('div');
    warnBox.id = 'aim-spin-warning';
    warnBox.textContent = '⚠ この手順以降、BS / ESC で前の手順には戻れません';
    Object.assign(warnBox.style, {
      marginTop: '14px',
      padding: '5px 12px',
      border: '1.5px solid #ef4444',
      borderRadius: '6px',
      backgroundColor: 'rgba(127, 29, 29, 0.35)',
      color: '#f87171',
      fontSize: '12px',
      fontWeight: '700',
      letterSpacing: '0.03em',
      textAlign: 'center',
      boxShadow: '0 0 10px rgba(239, 68, 68, 0.28)',
      pointerEvents: 'none'
    });
    spinDialWrap.appendChild(warnBox);
  }
  return warnBox;
}

function updateAimHUD() {
  const hud = document.getElementById('aim-hud');
  if (!hud) return;

  if (!canUseAimSystem()) {
    hud.classList.add('hidden');
    return;
  }
  hud.classList.remove('hidden');

  // 1. ステップピル（aim-pill-0 〜 aim-pill-4）の切り替え
  for (let i = 0; i <= 4; i++) {
    const pill = document.getElementById(`aim-pill-${i}`);
    if (!pill) continue;
    pill.classList.remove('active', 'done');
    if (i < aimStep) {
      pill.classList.add('done');
    } else if (i === aimStep) {
      pill.classList.add('active');
    }
  }

  // 2. タイトル（aim-title）と操作説明（aim-sub）の更新
  const titleEl = document.getElementById('aim-title');
  const subEl = document.getElementById('aim-sub');

  const pct = Math.round(Math.abs(aimSpinDir) * 100);
  const spinDeg = Math.round(Math.abs(aimSpinDir) * 90);
  let spinText = 'ストレート 0% (0°)';
  if (pct >= 2) {
    spinText = aimSpinDir < 0
      ? `左フック ${pct}% (-${spinDeg}°)`
      : `右フック ${pct}% (+${spinDeg}°)`;
  }

  if (titleEl) {
    if (aimStep === 0) {
      titleEl.textContent = `① 立ち位置 (${aimPosX >= 0 ? '+' : ''}${aimPosX.toFixed(3)}m)`;
    } else if (aimStep === 1) {
      titleEl.textContent = `② 投球角度 (${aimAngleDeg > 0.05 ? '+' : ''}${aimAngleDeg.toFixed(1)}°)`;
    } else if (aimStep === 2) {
      titleEl.textContent = `③ 回転角 (${spinText})`;
    } else if (aimStep === 3) {
      titleEl.textContent = '④ 投げる強さ (SPACEでストップ)';
    } else if (aimStep === 4) {
      titleEl.textContent = '⑤ 回転の速さ (SPACEで投球)';
    }
  }

  if (subEl) {
    subEl.style.color = '';
    subEl.style.whiteSpace = 'pre-line';
    subEl.style.lineHeight = '1.5';
    if (aimStep === 0) {
      subEl.textContent = '← → / A D で立ち位置調整（Ctrl:高速 / Shift:超精密）\nSPACE / ENTER で決定';
    } else if (aimStep === 1) {
      subEl.textContent = '← → / A D で投球角度調整（Ctrl:高速 / Shift:超精密）\nSPACE で決定 ／ BS で戻る';
    } else if (aimStep === 2) {
      subEl.textContent = '← → / A D で回転角（最大±90°）を調整（Ctrl:高速 / Shift:超精密）\nSPACE で決定 ／ BS で戻る';
    } else if (aimStep === 3) {
      subEl.textContent = 'SPACE / ENTER で投げる強さをストップ！';
    } else if (aimStep === 4) {
      subEl.textContent = 'SPACE / ENTER で回転の速さをストップして投球！';
    }
  }

  // 3. 半円回転角ダイヤル（spin-dial-wrap & spin-needle）と独立警告ボックスの表示
  const spinDialWrap = document.getElementById('spin-dial-wrap');
  const spinNeedle = document.getElementById('spin-needle');
  if (spinDialWrap) {
    spinDialWrap.classList.toggle('hidden', aimStep !== 2);
    const warnBox = ensureSpinWarningBox(spinDialWrap);
    if (warnBox) {
      warnBox.style.display = (aimStep === 2) ? 'block' : 'none';
    }
  }
  if (spinNeedle) {
    const needleDeg = aimSpinDir * 90;
    spinNeedle.style.transform = `translateX(-50%) rotate(${needleDeg}deg)`;
  }

  // 4. タイミングゲージ（timing-gauge-wrap / POWER & SPIN）の表示切り替え
  const timingWrap = document.getElementById('timing-gauge-wrap');
  const colPower = document.getElementById('gauge-col-power');
  const colSpin = document.getElementById('gauge-col-spin');

  if (timingWrap) {
    timingWrap.classList.toggle('hidden', aimStep < 3);
  }
  if (colPower) {
    colPower.classList.toggle('active', aimStep === 3);
    colPower.classList.toggle('done', aimStep > 3);
  }
  if (colSpin) {
    colSpin.classList.toggle('active', aimStep === 4);
  }
}

var aimStep = 0; // 0:位置, 1:角度, 2:回転角, 3:強さ, 4:回転速
var aimPosX = 0;
var aimAngleDeg = 0;
var aimSpinDir = 0; // -1.0 (-90°) 〜 +1.0 (+90°)
var aimPowerRatio = 0;
var aimSpinRatio = 0;

var gaugeCursorPos = 0;
var gaugeDirection = 1;
var keysPressed = {};
var wasAimHidden = false;
var throwElapsedTimer = 0;
var pitEnteredTimer = 0;
var pinSettleWaitTimer = 0;
var throwEvaluatedThisRoll = false;

function canUseAimSystem() {
  if (typeof isTransitioning !== 'undefined' && isTransitioning) return false;
  if (typeof gameOver !== 'undefined' && gameOver) return false;
  if (typeof isMachineBusy !== 'undefined' && isMachineBusy) return false;
  if (typeof machine !== 'undefined' && machine.active) return false;
  if (typeof isReplaying !== 'undefined' && isReplaying) return false;
  if (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen) return false;
  if (typeof ball !== 'undefined' && ball.rolling) return false;

  const invModal = document.getElementById('inventory-modal');
  if (invModal && !invModal.classList.contains('hidden')) return false;
  const giveupModal = document.getElementById('giveup-modal');
  if (giveupModal && !giveupModal.classList.contains('hidden')) return false;

  return true;
}


function resetAimState() {
  aimStep = 0;
  aimPosX = 0;
  aimAngleDeg = 0;
  aimSpinDir = 0;
  aimPowerRatio = 0;
  aimSpinRatio = 0;
  gaugeCursorPos = 0;
  gaugeDirection = 1;
  wasAimHidden = false;
  throwElapsedTimer = 0;
  pitEnteredTimer = 0;
  pinSettleWaitTimer = 0;
  throwEvaluatedThisRoll = false;

  if (typeof resetAimGaugesUI === 'function') resetAimGaugesUI();
  if (typeof updateAimHUD === 'function') updateAimHUD();
}

function prevAimStep() {
  if (!canUseAimSystem()) return;
  if (aimStep >= 3) return;
  if (aimStep > 0) {
    aimStep--;
    if (typeof updateAimHUD === 'function') updateAimHUD();
  }
}

function advanceAimStep() {
  if (!canUseAimSystem()) return;

  if (aimStep < 2) {
    aimStep++;
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 2) {
    aimStep = 3;
    gaugeCursorPos = 0;
    gaugeDirection = 1;
    if (typeof resetAimGaugesUI === 'function') resetAimGaugesUI();
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 3) {
    aimPowerRatio = gaugeCursorPos;
    aimStep = 4;
    gaugeCursorPos = 0;
    gaugeDirection = 1;
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 4) {
    aimSpinRatio = gaugeCursorPos;
    launchConfiguredBall();
  }
}

function launchConfiguredBall() {
  if (typeof ball === 'undefined' || ball.rolling) return;

  const hud = document.getElementById('aim-hud');
  if (hud) hud.classList.add('hidden');
  wasAimHidden = true;
  throwElapsedTimer = 0;
  pitEnteredTimer = 0;
  pinSettleWaitTimer = 0;
  throwEvaluatedThisRoll = false;

  // 球速レンジ：15.0 〜 40.0 km/h（スコア表・リザルト表示用の球速はそのまま維持）
  const speedKmh = 15.0 + aimPowerRatio * 25.0;
  if (typeof pendingSpeedKmh !== 'undefined') {
    pendingSpeedKmh = speedKmh;
  }

  // 実際の3D空間上の投球スピードを60フィートレーンに合わせて高速化（0.36 -> 0.52）
  const speedWorld = speedKmh * 0.52;
  const rad = (aimAngleDeg * Math.PI) / 180;

  ball.x = aimPosX;
  ball.y = ball.radius;
  ball.z = 0.6;
  ball.vx = Math.sin(rad) * speedWorld;
  ball.vy = 0;
  ball.vz = Math.cos(rad) * speedWorld;

  const spinStrength = 0.12 + aimSpinRatio * 0.48;
  ball.hookSpin = aimSpinDir * spinStrength * 4.5;
  ball.spinAxisAngle = aimSpinDir * (Math.PI / 2);
  ball.spinRate = 0.08 + Math.pow(aimSpinRatio, 1.35) * 4.12;
  ball.inGutter = false;
  ball.rolling = true;

  aimStep = 0;

  if (typeof startRecordingReplay === 'function') {
    startRecordingReplay();
  }
}

function checkThrowCompletion(dt) {
  if (typeof ball === 'undefined' || !ball.rolling || throwEvaluatedThisRoll) return;
  if (typeof isMachineBusy !== 'undefined' && isMachineBusy) return;
  if (typeof machine !== 'undefined' && machine.active) return;

  throwElapsedTimer += dt;

  // ボールがピットに入った瞬間（ball.z > pitStartZ）からカウントを開始
  const enteredPit = (ball.z > pitStartZ);

  if (enteredPit) {
    pitEnteredTimer += dt;

    // レーン上（ピット手前）でまだ倒れかけ・動いているピンのみを監視（ピット内で転がるピンの微振動で無限待ちしない）
    let anyLanePinMoving = false;
    if (typeof pins !== 'undefined') {
      for (let i = 0; i < pins.length; i++) {
        const p = pins[i];
        if (p.lifted || p.z > pitStartZ) continue;
        const pSpeed = Math.hypot(p.vx, p.vz);
        if (pSpeed > 0.35 || (!p.knocked && p.fallAngle > 0.05)) {
          anyLanePinMoving = true;
          break;
        }
      }
    }

    if (!anyLanePinMoving) {
      pinSettleWaitTimer += dt;
    } else {
      pinSettleWaitTimer = 0;
    }

    // ピン静止から2.0秒、またはピット進入後最大2.4秒で確実に演出を開始
    if (pinSettleWaitTimer >= 2.0 || pitEnteredTimer >= 2.4 || throwElapsedTimer > 16.0) {
      throwEvaluatedThisRoll = true;
      ball.rolling = false;
      if (typeof evaluateThrow === 'function') {
        evaluateThrow();
      }
    }
  } else if (throwElapsedTimer > 16.0) {
    throwEvaluatedThisRoll = true;
    ball.rolling = false;
    if (typeof evaluateThrow === 'function') {
      evaluateThrow();
    }
  }
}

function updateAimSystem(dt) {
  checkThrowCompletion(dt);

  const hud = document.getElementById('aim-hud');
  const usable = canUseAimSystem();

  if (!usable) {
    if (hud && !hud.classList.contains('hidden')) {
      hud.classList.add('hidden');
    }
    wasAimHidden = true;
    return;
  }

  if (wasAimHidden || (hud && hud.classList.contains('hidden'))) {
    wasAimHidden = false;
    aimStep = 0;
    gaugeCursorPos = 0;
    gaugeDirection = 1;
    if (typeof resetAimGaugesUI === 'function') resetAimGaugesUI();
    if (typeof updateAimHUD === 'function') updateAimHUD();
  }

  const left = keysPressed['ArrowLeft'] || keysPressed['KeyA'];
  const right = keysPressed['ArrowRight'] || keysPressed['KeyD'];
  const dir = (right ? 1 : 0) - (left ? 1 : 0);

  const isFast = keysPressed['ControlLeft'] || keysPressed['ControlRight'];
  const isPrecise = keysPressed['ShiftLeft'] || keysPressed['ShiftRight'];
  const speedMul = isFast ? 2.4 : (isPrecise ? 0.25 : 1.0);

  if (aimStep === 0 && dir !== 0) {
    const maxPos = (typeof laneWidth !== 'undefined' ? laneWidth * 0.5 : 1.05) - 0.14;
    aimPosX = Math.max(-maxPos, Math.min(maxPos, aimPosX + dir * 0.85 * speedMul * dt));
    if (typeof ball !== 'undefined') ball.x = aimPosX;
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 1 && dir !== 0) {
    aimAngleDeg = Math.max(-18, Math.min(18, aimAngleDeg + dir * 16.0 * speedMul * dt));
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 2 && dir !== 0) {
    aimSpinDir = Math.max(-1, Math.min(1, aimSpinDir + dir * 1.15 * speedMul * dt));
    if (typeof updateAimHUD === 'function') updateAimHUD();
  } else if (aimStep === 3 || aimStep === 4) {
    const gaugeSpeed = (aimStep === 3) ? 1.35 : 1.55;
    gaugeCursorPos += gaugeDirection * gaugeSpeed * dt;
    if (gaugeCursorPos >= 1) {
      gaugeCursorPos = 1;
      gaugeDirection = -1;
    } else if (gaugeCursorPos <= 0) {
      gaugeCursorPos = 0;
      gaugeDirection = 1;
    }

    const pct = Math.round(gaugeCursorPos * 100);
    if (aimStep === 3) {
      const fill = document.getElementById('power-fill');
      const cur = document.getElementById('power-cursor');
      const txt = document.getElementById('power-val-text');
      if (typeof applyFixedGradientGauge === 'function') {
        applyFixedGradientGauge(fill, pct);
      } else if (fill) {
        fill.style.height = `${pct}%`;
      }
      if (cur) cur.style.bottom = `${pct}%`;
      if (txt) txt.textContent = `${pct}%`;
    } else {
      const fill = document.getElementById('spin-fill');
      const cur = document.getElementById('spin-cursor');
      const txt = document.getElementById('spin-val-text');
      if (typeof applyFixedGradientGauge === 'function') {
        applyFixedGradientGauge(fill, pct);
      } else if (fill) {
        fill.style.height = `${pct}%`;
      }
      if (cur) cur.style.bottom = `${pct}%`;
      if (txt) txt.textContent = `${pct}%`;
    }
  }
}

var isBallCamHeld = false;
var savedNormalCam = { x: 0, y: 3.35, z: -3.6 };
var ballCamX = 0;

function canUseBallCam() {
  if (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen) return false;
  if (typeof isPauseMenuOpen !== 'undefined' && isPauseMenuOpen) return false;
  if (typeof isInventoryOpen !== 'undefined' && isInventoryOpen) return false;
  if (typeof isGiveUpModalOpen !== 'undefined' && isGiveUpModalOpen) return false;
  if (typeof isReplaying !== 'undefined' && isReplaying) return false;
  if (typeof gameOver !== 'undefined' && gameOver) return false;

  // ピンセッター・スイーパー作動中は無効
  if (typeof isMachineBusy !== 'undefined' && isMachineBusy) return false;
  if (typeof machine !== 'undefined' && machine.active) return false;

  // 投球前（構え中）および投球判定終了後（ball.rolling === false）は無効
  // ※ピット落下後もピンが倒れきる（evaluateThrow 発火）まではそのまま視聴可能にする
  if (typeof ball === 'undefined' || !ball.rolling) return false;

  const resultModal = document.getElementById('result-modal');
  if (resultModal && !resultModal.classList.contains('hidden')) return false;

  return true;
}

function setBallCamHeld(active) {
  const nextState = Boolean(active) && canUseBallCam();
  if (isBallCamHeld === nextState) {
    syncBallCamButtonUI();
    return;
  }

  if (nextState) {
    savedNormalCam.x = cam.x;
    savedNormalCam.y = cam.y;
    savedNormalCam.z = cam.z;
    // 切り替え時の初期X位置をボール位置に合わせる（すでに奥まで達していれば中央から開始）
    const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
    const stopZ = targetPinZ - 5.2;
    ballCamX = (ball.z - 1.35 >= stopZ) ? 0 : (ball.x * 0.45);
    isBallCamHeld = true;
  } else {
    isBallCamHeld = false;
    cam.x = savedNormalCam.x;
    cam.y = savedNormalCam.y;
    cam.z = savedNormalCam.z;
  }

  syncBallCamButtonUI();
}

function syncBallCamButtonUI() {
  const btn = document.getElementById('ballCamBtn');
  if (!btn) return;

  const homeActive = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  btn.style.display = homeActive ? 'none' : 'flex';

  const usable = canUseBallCam();
  btn.disabled = !usable;
  btn.style.opacity = usable ? '1' : '0.42';
  btn.style.cursor = usable ? 'pointer' : 'not-allowed';

  if (isBallCamHeld && usable) {
    btn.style.background = 'rgba(2, 132, 199, 0.95)';
    btn.style.borderColor = '#00ffcc';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 0 16px rgba(0, 255, 204, 0.75)';
  } else {
    btn.style.background = 'rgba(15, 23, 42, 0.90)';
    btn.style.borderColor = '#38bdf8';
    btn.style.color = '#e2e8f0';
    btn.style.boxShadow = '0 3px 10px rgba(0, 0, 0, 0.55)';
  }
}

function applyBallFollowCamera(dt) {
  if (!isBallCamHeld) return;
  if (!canUseBallCam()) {
    setBallCamHeld(false);
    return;
  }

  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
  // ピンの手前（headPinZ - 5.2m 地点）でカメラのZ前進をピタッと停止
  const stopZ = targetPinZ - 5.2;
  const rawFollowZ = ball.z - 1.35;
  const reachedStop = rawFollowZ >= stopZ;
  const followZ = Math.min(rawFollowZ, stopZ);

  const stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0.016;

  if (reachedStop) {
    // 一番奥（停止地点）へ到達したら、X座標をレーン中央（0）へ滑らかに移動
    const centerEase = Math.min(1, 7.5 * stepDt);
    ballCamX += (0 - ballCamX) * centerEase;
    if (Math.abs(ballCamX) < 0.001) ballCamX = 0;
  } else {
    // 手前を走っている間はボールの横位置にそのまま追従
    ballCamX = ball.x * 0.45;
  }

  cam.x = ballCamX;
  cam.y = 1.05;
  cam.z = followZ;
}

function injectBallCamUI() {
  if (document.getElementById('ballCamBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'ballCamBtn';
  btn.type = 'button';
  btn.title = '投球中のみCキー長押し（またはボタン長押し）でボール視点カメラに切り替え';
  btn.innerHTML = '<span style="color:#00ffcc;font-size:12px;">🎥</span> BALL CAM [C] <small style="font-size:9px;opacity:0.85;">(長押し)</small>';

  Object.assign(btn.style, {
    position: 'fixed',
    bottom: '16px',
    left: '18px',
    zIndex: '25',
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    background: 'rgba(15, 23, 42, 0.90)',
    color: '#e2e8f0',
    border: '1.5px solid #38bdf8',
    borderRadius: '20px',
    padding: '7px 14px',
    fontSize: '11px',
    fontWeight: '900',
    letterSpacing: '1px',
    cursor: 'pointer',
    userSelect: 'none',
    transition: 'background 0.15s, box-shadow 0.15s, border-color 0.15s, opacity 0.15s'
  });

  // マウス長押し対応
  btn.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || btn.disabled) return;
    e.preventDefault();
    setBallCamHeld(true);
  });
  window.addEventListener('mouseup', () => {
    if (isBallCamHeld && !(typeof keysPressed !== 'undefined' && keysPressed['KeyC'])) {
      setBallCamHeld(false);
    }
  });

  // タッチ長押し対応
  btn.addEventListener('touchstart', (e) => {
    if (btn.disabled) return;
    e.preventDefault();
    setBallCamHeld(true);
  }, { passive: false });
  btn.addEventListener('touchend', () => {
    setBallCamHeld(false);
  });
  btn.addEventListener('touchcancel', () => {
    setBallCamHeld(false);
  });

  document.body.appendChild(btn);
}

function initBallCamSystem() {
  injectBallCamUI();

  // ピンセッター・スイーパー開始時に即座に通常カメラへ強制復帰
  if (typeof window.startMachineSequence === 'function') {
    const origStartMachine = window.startMachineSequence;
    window.startMachineSequence = function() {
      setBallCamHeld(false);
      origStartMachine.apply(this, arguments);
      syncBallCamButtonUI();
    };
  }

  // updatePhysics の前後で通常カメラ座標の退避と強制解除チェックを行う
  if (typeof window.updatePhysics === 'function') {
    const origUpdatePhysics = window.updatePhysics;
    window.updatePhysics = function(dt) {
      if (isBallCamHeld) {
        cam.x = savedNormalCam.x;
        cam.y = savedNormalCam.y;
        cam.z = savedNormalCam.z;
      }

      origUpdatePhysics.apply(this, arguments);

      savedNormalCam.x = cam.x;
      savedNormalCam.y = cam.y;
      savedNormalCam.z = cam.z;

      if (isBallCamHeld) {
        if (!canUseBallCam()) {
          setBallCamHeld(false);
        } else {
          applyBallFollowCamera(dt);
        }
      }
      syncBallCamButtonUI();
    };
  }

  // ホーム画面切り替え時のボタン表示同期
  if (typeof window.syncGameHUDVisibility === 'function') {
    const origSyncHUD = window.syncGameHUDVisibility;
    window.syncGameHUDVisibility = function(visible) {
      origSyncHUD.apply(this, arguments);
      if (!visible) setBallCamHeld(false);
      syncBallCamButtonUI();
    };
  }

  // Cキー長押し判定（投球中のみ有効）
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyC' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (!e.repeat && canUseBallCam()) {
        setBallCamHeld(true);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyC') {
      setBallCamHeld(false);
    }
  });

  window.addEventListener('blur', () => {
    setBallCamHeld(false);
  });

  syncBallCamButtonUI();
}

initBallCamSystem();
