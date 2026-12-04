// これは"replay.js"です

var isReplaying = false;
var isRecordingReplay = false;
var isReplayArmed = false;
var autoReplayMode = 0; // 0: OFF, 1: 常に1回(1.0x), 2: 常にスローまで(1.0x + 0.30x)
var replayFrames = new Array();
var replayStartIdx = 0;
var replayIndex = 0;
var replaySpeed = 1.0;
var replayRecordSimTime = 0;
var lastReplayRecordedSimTime = -1;
var replayEndCallback = null;
var replayPhase = 'normal'; // 'normal'（1回目・等速） -> 'slow'（2回目・スロー）
var replayNormalOnly = false;

function syncReplayToggleUI() {
  const btn = document.getElementById('replayToggleBtn');
  if (!btn) return;

  const isAuto = autoReplayMode > 0;
  btn.classList.toggle('active', Boolean(isReplayArmed || isAuto));
  btn.classList.toggle('auto-1', autoReplayMode === 1);
  btn.classList.toggle('auto-2', autoReplayMode === 2);

  if (autoReplayMode === 2) {
    btn.innerHTML = '<span class="rt-dot"></span> AUTO REPLAY x2 (SLOW)';
  } else if (autoReplayMode === 1) {
    btn.innerHTML = '<span class="rt-dot"></span> AUTO REPLAY x1';
  } else {
    btn.innerHTML = '<span class="rt-dot"></span> REPLAY [R]';
  }

  const isNormalReplayNow = isReplaying && replayPhase === 'normal';
  const isSlowReplayNow = isReplaying && replayPhase === 'slow';
  const isFinished = (typeof gameOver !== 'undefined' && gameOver);

  btn.disabled = Boolean(isFinished || isSlowReplayNow);
  if (isNormalReplayNow) {
    btn.style.pointerEvents = 'auto';
  }
}

function cycleAutoReplayMode() {
  if (typeof gameOver !== 'undefined' && gameOver) return;
  autoReplayMode = (autoReplayMode + 1) % 3;
  if (autoReplayMode > 0) {
    isReplayArmed = false;
    if (isReplaying && replayPhase === 'normal' && autoReplayMode === 2) {
      replayNormalOnly = false;
    }
  }
  syncReplayToggleUI();
}

function setReplayArmed(armed) {
  isReplayArmed = Boolean(armed);
  syncReplayToggleUI();
}

function toggleReplayArmed() {
  if (typeof gameOver !== 'undefined' && gameOver) return;
  // 常時モードON中に通常のR/クリックを押した場合は常時モードを解除
  if (autoReplayMode > 0 && !isReplaying) {
    autoReplayMode = 0;
    isReplayArmed = false;
    syncReplayToggleUI();
    return;
  }
  if (isReplaying) {
    if (replayPhase === 'normal') {
      isReplayArmed = !isReplayArmed;
      if (isReplayArmed) {
        replayNormalOnly = false;
      }
      syncReplayToggleUI();
    }
    return;
  }
  isReplayArmed = !isReplayArmed;
  syncReplayToggleUI();
}

function showReplayOverlay(show) {
  const overlay = document.getElementById('replay-overlay');
  if (!overlay) return;
  overlay.classList.toggle('hidden', !show);
  if (!show) {
    overlay.classList.remove('slow-mode');
  }
}

function updateReplaySpeedBadge(isSlow) {
  const overlay = document.getElementById('replay-overlay');
  const modeEl = document.getElementById('replay-mode-label');
  const speedEl = document.getElementById('replay-speed-label');
  if (overlay) overlay.classList.toggle('slow-mode', Boolean(isSlow));
  if (modeEl) modeEl.textContent = isSlow ? 'SLOW REPLAY' : 'REPLAY';
  if (speedEl) speedEl.textContent = isSlow ? '0.30x' : '1.0x';
}

function startRecordingReplay() {
  replayFrames = new Array();
  isRecordingReplay = true;
  replayRecordSimTime = 0;
  lastReplayRecordedSimTime = -1;
  recordReplayFrame(0);
}

function startReplayRecording() {
  startRecordingReplay();
}

function stopReplayRecording() {
  isRecordingReplay = false;
}

function recordReplayFrame(dt) {
  if (isReplaying || !isRecordingReplay) return;
  const stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0.016;
  replayRecordSimTime += stepDt;

  if (lastReplayRecordedSimTime >= 0 && (replayRecordSimTime - lastReplayRecordedSimTime) < 0.008) {
    return;
  }
  lastReplayRecordedSimTime = replayRecordSimTime;

  const currentMonState = (typeof getMonitorDisplayPacket === 'function')
    ? getMonitorDisplayPacket().state
    : null;

  replayFrames.push({
    simTime: replayRecordSimTime,
    monitorTimeSec: performance.now() / 1000,
    monitorState: currentMonState,
    ball: {
      x: ball.x,
      y: ball.y,
      z: ball.z,
      vx: ball.vx,
      vy: ball.vy,
      vz: ball.vz,
      radius: ball.radius,
      rolling: ball.rolling,
      inGutter: ball.inGutter,
      spinAngle: ball.spinAngle,
      spinAxisAngle: ball.spinAxisAngle
    },
    pins: pins.map(p => ({
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      cx: p.cx,
      cy: p.cy,
      cz: p.cz,
      qx: p.qx,
      qy: p.qy,
      qz: p.qz,
      qw: p.qw,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      fallAngle: p.fallAngle,
      fallDir: p.fallDir,
      rollAngle: p.rollAngle,
      knocked: p.knocked,
      inGutter: p.inGutter,
      lifted: p.lifted
    }))
  });
}

function startReplayPlayback(onComplete, options) {
  stopReplayRecording();

  if (!replayFrames || replayFrames.length < 10) {
    if (onComplete) onComplete();
    return;
  }

  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
  let clipStart = 0;
  for (let i = 0; i < replayFrames.length; i++) {
    const f = replayFrames.at(i);
    if (f && f.ball.z >= targetPinZ - 3.2) {
      clipStart = Math.max(0, i - 2);
      break;
    }
  }
  if (clipStart >= replayFrames.length - 8) {
    clipStart = Math.max(0, replayFrames.length - 40);
  }

  replayNormalOnly = Boolean(options && options.normalOnly);
  replayStartIdx = clipStart;
  replayIndex = replayStartIdx;
  replaySpeed = 1.0;
  replayPhase = 'normal';
  isReplaying = true;
  replayEndCallback = onComplete;

  cam.x = 0;
  cam.y = 1.65;
  cam.z = targetPinZ - 3.6;

  syncReplayToggleUI();
  showReplayOverlay(true);
  updateReplaySpeedBadge(false);
}

function skipCurrentReplay() {
  if (!isReplaying) return;
  finishAllReplays();
}

function skipReplay() {
  skipCurrentReplay();
}

function restoreFinalRecordedState() {
  if (!replayFrames || replayFrames.length === 0) return;
  const lastFrame = replayFrames.at(replayFrames.length - 1);
  if (!lastFrame) return;

  if (typeof ball !== 'undefined' && lastFrame.ball) {
    ball.x = lastFrame.ball.x;
    ball.y = lastFrame.ball.y;
    ball.z = lastFrame.ball.z;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.radius = lastFrame.ball.radius;
    ball.rolling = false;
    ball.inGutter = Boolean(lastFrame.ball.inGutter);
    ball.spinAngle = lastFrame.ball.spinAngle;
    ball.spinAxisAngle = lastFrame.ball.spinAxisAngle;
  }

  if (typeof pins !== 'undefined' && Array.isArray(pins) && Array.isArray(lastFrame.pins)) {
    for (let i = 0; i < pins.length; i++) {
      const p = pins.at(i);
      const lp = lastFrame.pins.at(i);
      if (!p || !lp) continue;

      p.x = lp.x;
      p.y = lp.y;
      p.z = lp.z;
      p.cx = lp.cx;
      p.cy = lp.cy;
      p.cz = lp.cz;
      p.qx = lp.qx;
      p.qy = lp.qy;
      p.qz = lp.qz;
      p.qw = lp.qw;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.wx = 0;
      p.wy = 0;
      p.wz = 0;
      p.fallAngle = lp.fallAngle;
      p.fallDir = lp.fallDir;
      p.rollAngle = lp.rollAngle;
      p.knocked = Boolean(lp.knocked);
      p.inGutter = Boolean(lp.inGutter);
      p.lifted = Boolean(lp.lifted);
    }
  }
}

function finishAllReplays() {
  stopReplayRecording();
  if (!isReplaying && replayFrames.length === 0) return;

  restoreFinalRecordedState();

  isReplaying = false;
  isReplayArmed = false;
  replayFrames = new Array();
  replayStartIdx = 0;
  replayNormalOnly = false;
  showReplayOverlay(false);
  syncReplayToggleUI();

  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
  cam.x = 0;
  cam.y = 3.35;
  cam.z = targetPinZ - 9.3;

  const cb = replayEndCallback;
  replayEndCallback = null;
  if (cb) cb();
}

function finishReplayPlayback() {
  finishAllReplays();
}

function hermiteInterp(p0, p1, v0, v1, t, dt) {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * p0 + h10 * dt * v0 + h01 * p1 + h11 * dt * v1;
}

function lerpAngle(a0, a1, t) {
  let diff = a1 - a0;
  while (diff < -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;
  return a0 + diff * t;
}

// 3D姿勢クォータニオンの最短経路球面補間（スロー再生時の回転も滑らかに再現）
function slerpQuat(q0, q1, t) {
  let x0 = q0.qx || 0, y0 = q0.qy || 0, z0 = q0.qz || 0, w0 = (typeof q0.qw === 'number') ? q0.qw : 1;
  let x1 = q1.qx || 0, y1 = q1.qy || 0, z1 = q1.qz || 0, w1 = (typeof q1.qw === 'number') ? q1.qw : 1;

  let dot = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1;
  if (dot < 0) {
    x1 = -x1; y1 = -y1; z1 = -z1; w1 = -w1;
    dot = -dot;
  }

  let s0, s1;
  if (dot > 0.9995) {
    s0 = 1 - t;
    s1 = t;
  } else {
    const omega = Math.acos(Math.min(1, dot));
    const sinOmega = Math.sin(omega);
    s0 = Math.sin((1 - t) * omega) / sinOmega;
    s1 = Math.sin(t * omega) / sinOmega;
  }

  const rx = s0 * x0 + s1 * x1;
  const ry = s0 * y0 + s1 * y1;
  const rz = s0 * z0 + s1 * z1;
  const rw = s0 * w0 + s1 * w1;
  const len = Math.hypot(rx, ry, rz, rw) || 1;
  return { qx: rx / len, qy: ry / len, qz: rz / len, qw: rw / len };
}

function transitionToSlowReplayOrFinish() {
  if (replayPhase === 'normal' && (!replayNormalOnly || isReplayArmed)) {
    isReplayArmed = false;
    replayNormalOnly = false;
    replayPhase = 'slow';
    replaySpeed = 0.30;
    replayIndex = replayStartIdx;
    syncReplayToggleUI();
    updateReplaySpeedBadge(true);
  } else {
    finishAllReplays();
  }
}

function updateReplayPlayback(dt) {
  if (!isReplaying) return;

  const currentIdx = Math.floor(replayIndex);
  if (currentIdx >= replayFrames.length - 1) {
    transitionToSlowReplayOrFinish();
    return;
  }

  const f0 = replayFrames.at(currentIdx);
  const f1 = replayFrames.at(currentIdx + 1);
  if (!f0 || !f1) {
    finishAllReplays();
    return;
  }

  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
  const frameInterval = Math.max(0.004, f1.simTime - f0.simTime);
  replayIndex += (dt / frameInterval) * replaySpeed;

  const idx = Math.floor(replayIndex);
  if (idx >= replayFrames.length - 1) {
    transitionToSlowReplayOrFinish();
    return;
  }

  const alpha = replayIndex - idx;
  const cur = replayFrames.at(idx);
  const nxt = replayFrames.at(idx + 1);
  if (!cur || !nxt) {
    finishAllReplays();
    return;
  }

  const segDt = Math.max(0.004, nxt.simTime - cur.simTime);

  ball.x = hermiteInterp(cur.ball.x, nxt.ball.x, cur.ball.vx, nxt.ball.vx, alpha, segDt);
  ball.y = hermiteInterp(cur.ball.y, nxt.ball.y, cur.ball.vy, nxt.ball.vy, alpha, segDt);
  ball.z = hermiteInterp(cur.ball.z, nxt.ball.z, cur.ball.vz, nxt.ball.vz, alpha, segDt);
  ball.vx = cur.ball.vx + (nxt.ball.vx - cur.ball.vx) * alpha;
  ball.vy = cur.ball.vy + (nxt.ball.vy - cur.ball.vy) * alpha;
  ball.vz = cur.ball.vz + (nxt.ball.vz - cur.ball.vz) * alpha;
  ball.radius = cur.ball.radius;
  ball.rolling = cur.ball.rolling;
  ball.inGutter = cur.ball.inGutter;
  ball.spinAngle = cur.ball.spinAngle + (nxt.ball.spinAngle - cur.ball.spinAngle) * alpha;
  ball.spinAxisAngle = lerpAngle(cur.ball.spinAxisAngle || 0, nxt.ball.spinAxisAngle || 0, alpha);

  for (let i = 0; i < pins.length; i++) {
    const p = pins.at(i);
    const cp = cur.pins.at(i);
    const np = nxt.pins.at(i);
    if (!p || !cp || !np) continue;

    p.x = hermiteInterp(cp.x, np.x, cp.vx || 0, np.vx || 0, alpha, segDt);
    p.y = hermiteInterp(cp.y, np.y, cp.vy || 0, np.vy || 0, alpha, segDt);
    p.z = hermiteInterp(cp.z, np.z, cp.vz || 0, np.vz || 0, alpha, segDt);

    if (typeof cp.qw === 'number' && typeof np.qw === 'number') {
      p.cx = hermiteInterp(cp.cx, np.cx, cp.vx || 0, np.vx || 0, alpha, segDt);
      p.cy = hermiteInterp(cp.cy, np.cy, cp.vy || 0, np.vy || 0, alpha, segDt);
      p.cz = hermiteInterp(cp.cz, np.cz, cp.vz || 0, np.vz || 0, alpha, segDt);
      const q = slerpQuat(cp, np, alpha);
      p.qx = q.qx;
      p.qy = q.qy;
      p.qz = q.qz;
      p.qw = q.qw;
    }

    p.fallAngle = cp.fallAngle + (np.fallAngle - cp.fallAngle) * alpha;
    p.fallDir = lerpAngle(cp.fallDir || 0, np.fallDir || 0, alpha);
    p.rollAngle = lerpAngle(cp.rollAngle || 0, np.rollAngle || 0, alpha);
    p.knocked = cp.knocked;
    p.inGutter = cp.inGutter;
    p.lifted = cp.lifted;
  }

  cam.x = 0;
  cam.y = 1.65;
  cam.z = targetPinZ - 3.6;
}
