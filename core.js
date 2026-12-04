// これは"core.js"です

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- 見やすく歪みのない水平見下ろしカメラ（yaw: ホーム画面用の斜め首振り角） ---
const cam = { x: 0, y: 3.35, z: -4.1, yaw: 0 };

function project(x, y, z) {
  let dx = x - cam.x;
  let dz = z - cam.z;

  if (cam.yaw) {
    const cosY = Math.cos(cam.yaw);
    const sinY = Math.sin(cam.yaw);
    const rx = dx * cosY - dz * sinY;
    const rz = dx * sinY + dz * cosY;
    dx = rx;
    dz = rz;
  }

  if (dz <= 0.1) return null;
  const fov = Math.min(canvas.width * 0.62, canvas.height * 0.84);
  const scale = fov / dz;
  const pitchOffset = (dz * 0.072) * scale;
  return {
    x: canvas.width / 2 + dx * scale,
    y: canvas.height * 0.28 - (y - cam.y) * scale + pitchOffset,
    scale: scale
  };
}


// 超ロング60フィート・プロ仕様レーン寸法（幅2.28mのスケール比率に合わせた実寸60ftプロポーション）
const laneWidth = 2.28;
const gutterWidth = 0.50; // ボール直径(0.50m)に合わせたU字溝幅
const oilEndZ = 27.8;     // 約40フィート地点（ファウルラインから2/3地点）までオイルゾーン
const headPinZ = 41.0;    // 60フィート地点（ファウルライン1.30m + 39.70m = 1番ピン）
const pitStartZ = 43.4;   // ピット開始（10番ピン後方・約63フィート地点）
const laneLength = 46.2;  // 奥壁（クッション）まで

// ピンの重さ倍率（従来の標準公式ピン重量 = 1.0：約3ポンド8オンス）
var pinWeight = 1.0;

// 軽量化モード（ローカルストレージ保存対応）
const LITE_MODE_STORAGE_KEY = 'bowling_3d_lite_mode_v1';
var isLiteMode = (() => {
  try {
    return localStorage.getItem(LITE_MODE_STORAGE_KEY) === '1';
  } catch (e) {
    return false;
  }
})();

function setLiteMode(enabled) {
  isLiteMode = Boolean(enabled);
  try {
    localStorage.setItem(LITE_MODE_STORAGE_KEY, isLiteMode ? '1' : '0');
  } catch (e) {
    // ストレージ制限時は無視
  }
  if (typeof applyLiteModeGraphics === 'function') {
    applyLiteModeGraphics();
  }
  if (typeof syncLiteModeButtonsUI === 'function') {
    syncLiteModeButtonsUI();
  }
}

function toggleLiteMode() {
  setLiteMode(!isLiteMode);
}

const ball = {
  x: 0, y: 0.25, z: 0.6,
  vx: 0, vy: 0, vz: 0,
  radius: 0.25, // 公式ピン高さ0.88mに対する公式ボール比率（直径8.59in : 高さ15in = 0.50m : 0.88m）
  rolling: false,
  inGutter: false,
  spinAngle: 0,
  spinAxisAngle: 0, // 回転軸の傾き（ラジアン：フック方向に応じて傾く）
  spinRate: 1.0,    // 回転速度倍率
  hookSpin: 0
};

var pins = new Array();

function initPins(startY = 0) {
  pins = new Array();
  const startZ = headPinZ + 0.28;
  const spacingX = 0.68; // 公式ボウリングの正三角形配置（横12in間隔比率）
  const spacingZ = 0.59; // 縦間隔 = spacingX * √3 / 2 (約10.39in比率)
  const comHeight = 0.31; // 公式ピンの重心高さ（全長0.88mの下から約35%）
  let pinNumber = 1;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c <= r; c++) {
      const px = (c - r / 2) * spacingX;
      const pz = startZ + r * spacingZ;
      pins.push({
        id: pinNumber++,
        x: px,
        y: startY,
        z: pz,
        // 3D剛体物理用の重心座標・速度・姿勢クォータニオン・3D角速度
        cx: px,
        cy: startY + comHeight,
        cz: pz,
        vx: 0, vy: 0, vz: 0,
        qx: 0, qy: 0, qz: 0, qw: 1,
        wx: 0, wy: 0, wz: 0,
        homeX: px,
        homeZ: pz,
        knocked: false,
        inGutter: false,
        lifted: false,
        fallAngle: 0,
        fallVel: 0,
        fallDir: 0,
        spinVel: 0,
        rollAngle: 0,
        hitCooldown: 0
      });
    }
  }
}

var consecutiveStrikes = 0;
var strikeStreakTimer = null;

function checkIsSplit(standingPins) {
  if (standingPins.length < 2 || standingPins.length > 8) return false;
  if (standingPins.some(p => p.id === 1)) return false;

  const pinPos = {
    2: { c: -1, r: 1 }, 3: { c: 1, r: 1 },
    4: { c: -2, r: 2 }, 5: { c: 0, r: 2 }, 6: { c: 2, r: 2 },
    7: { c: -3, r: 3 }, 8: { c: -1, r: 3 }, 9: { c: 1, r: 3 }, 10: { c: 3, r: 3 }
  };

  const visited = new Set();
  const firstPin = standingPins.at(0);
  const queue = [firstPin.id];
  visited.add(firstPin.id);

  while (queue.length > 0) {
    const currId = queue.shift();
    const curr = pinPos[currId];
    for (const p of standingPins) {
      if (!visited.has(p.id)) {
        const target = pinPos[p.id];
        const dc = Math.abs(curr.c - target.c);
        const dr = Math.abs(curr.r - target.r);
        if ((dc === 2 && dr === 0) || (dc === 1 && dr === 1) || (dc === 0 && dr === 2)) {
          visited.add(p.id);
          queue.push(p.id);
        }
      }
    }
  }
  return visited.size < standingPins.length;
}

function getConsecutiveStrikeInfo(streak) {
  if (streak >= 12) {
    return { text: 'PERFECT 300!!', cls: 'perfect-alert' };
  }
  const names = {
    2: 'DOUBLE!!',
    3: 'TURKEY!!',
    4: 'FOUR-BAGGER!!',
    5: 'FIVE-BAGGER!!',
    6: 'SIX-PACK!!',
    7: 'SEVEN-PACK!!',
    8: 'EIGHT-PACK!!',
    9: 'NINE-PACK!!',
    10: 'TEN-PACK!!',
    11: 'ELEVEN-PACK!!'
  };
  const clamped = Math.max(2, Math.min(11, streak));
  return {
    text: names[clamped] || `${streak}-PACK!!`,
    cls: `streak-alert streak-${clamped}`
  };
}

function clearStrikeStreakFollowup() {
  if (strikeStreakTimer !== null) {
    clearTimeout(strikeStreakTimer);
    strikeStreakTimer = null;
  }
}

function evaluateThrow() {
  if (typeof stopReplayRecording === 'function') {
    stopReplayRecording();
  }
  clearStrikeStreakFollowup();

  const standingPins = pins.filter(p => !p.knocked);
  const remainingIds = standingPins.map(p => p.id);
  const remainingCount = standingPins.length;
  const knockedThisRoll = Math.max(0, pinsStanding - remainingCount);
  const isTrueGutter = Boolean(ball.inGutter) && (knockedThisRoll === 0);
  const isGoldBallNow = (typeof isGoldBallEquipped === 'function' && isGoldBallEquipped());

  // 10フレーム目の2投目・3投目でも「前の投球で全ピンリセットされた直後（10本新規セット）」かどうかを厳密に判定
  let isNewRackRoll = (rollInFrame === 0);
  if (currentFrame === 9 && rollInFrame > 0) {
    const prevRoll = rolls[rolls.length - 1];
    if (prevRoll && prevRoll.remainingIds && prevRoll.remainingIds.length === 0) {
      isNewRackRoll = true;
    }
  }
  const wasFullRackBeforeThrow = (pinsStanding === 10) && isNewRackRoll;

  let isStrike = false;
  let isSpare = false;
  let isSplit = false;
  let isSplitMake = false;

  if (wasFullRackBeforeThrow) {
    if (knockedThisRoll === 10) {
      isStrike = true;
    } else if (remainingCount >= 2) {
      isSplit = checkIsSplit(standingPins);
    }
  } else {
    if (remainingCount === 0) {
      isSpare = true;
      if (currentIsSplit) {
        isSplitMake = true;
      }
    }
  }

  // result_all.js が参照する全統計データを記録
  rolls.push({
    pins: knockedThisRoll,
    gutter: isTrueGutter,
    split: isSplit,
    splitMake: isSplitMake,
    speed: pendingSpeedKmh || 0,
    time: (typeof currentTurnElapsed === 'number') ? currentTurnElapsed : 0,
    wasFullRack: wasFullRackBeforeThrow,
    remainingIds: remainingIds,
    isGoldThrow: isGoldBallNow
  });

  if (pendingSpeedKmh > 0) {
    displayedSpeedKmh = pendingSpeedKmh;
  }

  // 画面中央の文字エフェクトはリプレイ開始時（投球評価時）に出す
  if (isStrike) {
    stats.strikes++;
    consecutiveStrikes++;
    if (typeof showMessage === 'function') {
      showMessage('STRIKE!!', '', consecutiveStrikes >= 2 ? 950 : 1850, 0.25, 0.22);
    }
    if (consecutiveStrikes >= 2) {
      const streakInfo = getConsecutiveStrikeInfo(consecutiveStrikes);
      strikeStreakTimer = setTimeout(() => {
        strikeStreakTimer = null;
        if (typeof showMessage === 'function' && !gameOver) {
          showMessage(streakInfo.text, streakInfo.cls, 2200, 0.28, 0.35);
        }
      }, 1020);
    }
  } else {
    consecutiveStrikes = 0;
    if (isSplitMake) {
      stats.spares++;
      stats.splitMakes++;
      if (typeof showMessage === 'function') {
        showMessage('SPLIT MAKE!!', 'split-make-alert', 2000);
      }
    } else if (isSpare) {
      stats.spares++;
      if (typeof showMessage === 'function') {
        showMessage('SPARE!!', '', 1850);
      }
    } else if (isSplit) {
      if (typeof showMessage === 'function') {
        showMessage('SPLIT!!', 'split-alert', 1800);
      }
    } else if (isTrueGutter) {
      if (typeof showMessage === 'function') {
        showMessage('GUTTER...', '', 1600);
      }
    }
  }

  const currentStreakForMonitor = consecutiveStrikes;
  currentIsSplit = isSplit;

  let needFullRack = false;
  let nextIsGameOver = false;

  if (currentFrame < 9) {
    if (isStrike || rollInFrame === 1) {
      currentFrame++;
      rollInFrame = 0;
      needFullRack = true;
      currentIsSplit = false;
    } else {
      rollInFrame = 1;
    }
  } else {
    const f10Start = rolls.length - (rollInFrame + 1);
    const f10First = rolls[f10Start] ? rolls[f10Start].pins : 0;

    if (rollInFrame === 0) {
      if (isStrike) {
        needFullRack = true;
        currentIsSplit = false;
      }
      rollInFrame = 1;
    } else if (rollInFrame === 1) {
      if (f10First === 10 || f10First + knockedThisRoll === 10) {
        if (isStrike || isSpare) {
          needFullRack = true;
          currentIsSplit = false;
        }
        rollInFrame = 2;
      } else {
        nextIsGameOver = true;
      }
    } else {
      nextIsGameOver = true;
    }
  }

  const finalScore = (typeof updateScoreboard === 'function') ? updateScoreboard() : 0;

  const proceedAfterReplay = () => {
    // リプレイが終わってからモニターのエフェクトを発火
    if (typeof triggerMonitorPostReplayEffect === 'function') {
      triggerMonitorPostReplayEffect({
        isStrike,
        isSpare,
        isSplitMake,
        isTrueGutter,
        consecutiveStrikes: currentStreakForMonitor
      });
    }

    if (nextIsGameOver) {
      gameOver = true;
      isTimingTurn = false;
      if (typeof updateGiveUpButtonState === 'function') updateGiveUpButtonState();
      if (typeof showGameFinishModal === 'function') {
        showGameFinishModal(finalScore);
      }
      return;
    }

    if (needFullRack) {
      pinsStanding = 10;
    } else {
      pinsStanding = remainingCount;
    }

    if (typeof startMachineSequence === 'function') {
      isMachineBusy = true;
      if (typeof updateGiveUpButtonState === 'function') updateGiveUpButtonState();

      // ピンセッター作動中は投球後のカメラ終着点（cam.x = 0, cam.y = 2.75, cam.z = headPinZ - 9.3）で完全に一致させる
      const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
      cam.x = 0;
      cam.y = 3.35;
      cam.z = targetPinZ - 9.3;

      const machineMode = needFullRack ? 'reset_cycle' : 'spare_cycle';
      startMachineSequence(
        machineMode,
        () => {
          pins = pins.filter(p => !p.knocked);
        },
        () => {
          isMachineBusy = false;
          resetBall();
          startTurnTimer();
          if (typeof updateGiveUpButtonState === 'function') updateGiveUpButtonState();
        }
      );
    } else {
      if (needFullRack) initPins(0);
      resetBall();
      startTurnTimer();
      if (typeof updateGiveUpButtonState === 'function') updateGiveUpButtonState();
    }
  };

  // ストライク・スペア・スプリットメイク達成時、またはリプレイ予約・常時リプレイ有効時にリプレイ起動
  const replayArmed = (typeof isReplayArmed !== 'undefined' && isReplayArmed);
  const autoMode = (typeof autoReplayMode !== 'undefined') ? autoReplayMode : 0;
  const shouldPlayReplay = (autoMode > 0) || replayArmed || isStrike || isSpare || isSplitMake;
  // ストライク時 または 常時スローモード(autoMode === 2)のときはスローまで再生
  const forceNormalOnly = !(isStrike || autoMode === 2);

  if (shouldPlayReplay && typeof startReplayPlayback === 'function') {
    if (replayArmed && typeof setReplayArmed === 'function') {
      setReplayArmed(false);
    }
    startReplayPlayback(proceedAfterReplay, { normalOnly: forceNormalOnly });
  } else {
    proceedAfterReplay();
  }
}

function buildScoreboardUI() {
  const container = document.getElementById('scoreboard-container');
  const headers = document.getElementById('frame-headers');
  const rollRow = document.getElementById('frame-rolls');
  const totalRow = document.getElementById('frame-totals');
  headers.innerHTML = '';
  rollRow.innerHTML = '';
  totalRow.innerHTML = '';

  for (let i = 0; i < 10; i++) {
    const th = document.createElement('th');
    th.id = `head-${i}`;
    th.textContent = i + 1;
    headers.appendChild(th);

    const tdRoll = document.createElement('td');
    tdRoll.id = `roll-${i}`;
    rollRow.appendChild(tdRoll);

    const tdTot = document.createElement('td');
    tdTot.id = `tot-${i}`;
    totalRow.appendChild(tdTot);
  }

  const thTotal = document.createElement('th');
  thTotal.className = 'summary-col total-col';
  thTotal.textContent = 'TOTAL';
  headers.appendChild(thTotal);

  const tdTotalRoll = document.createElement('td');
  tdTotalRoll.className = 'summary-col total-col summary-sub';
  tdTotalRoll.textContent = 'NOW';
  rollRow.appendChild(tdTotalRoll);

  const tdTotalVal = document.createElement('td');
  tdTotalVal.id = 'board-total';
  tdTotalVal.className = 'summary-col total-col summary-val';
  totalRow.appendChild(tdTotalVal);

  const thMax = document.createElement('th');
  thMax.className = 'summary-col max-col';
  thMax.textContent = 'MAX';
  headers.appendChild(thMax);

  const tdMaxRoll = document.createElement('td');
  tdMaxRoll.className = 'summary-col max-col summary-sub';
  tdMaxRoll.textContent = 'BEST';
  rollRow.appendChild(tdMaxRoll);

  const tdMaxVal = document.getElementById('board-max');
  const tdMaxValNew = document.createElement('td');
  tdMaxValNew.id = 'board-max';
  tdMaxValNew.className = 'summary-col max-col summary-val';
  totalRow.appendChild(tdMaxValNew);

  if (typeof buildTelemetryBar === 'function') {
    buildTelemetryBar(container);
  }
}

function calculateMaxPossibleScore() {
  if (gameOver) {
    return calculateCurrentEarnedScore();
  }

  const sim = rolls.map(r => r.pins);

  let idx = 0;
  for (let f = 0; f < 9; f++) {
    if (idx >= sim.length) {
      sim.push(10);
      idx += 1;
    } else if (sim[idx] === 10) {
      idx += 1;
    } else if (idx + 1 >= sim.length) {
      sim.push(10 - sim[idx]);
      idx += 2;
    } else {
      idx += 2;
    }
  }

  if (idx >= sim.length) {
    sim.push(10, 10, 10);
  } else if (idx + 1 === sim.length) {
    if (sim[idx] === 10) {
      sim.push(10, 10);
    } else {
      sim.push(10 - sim[idx], 10);
    }
  } else if (idx + 2 === sim.length) {
    const r1 = sim[idx];
    const r2 = sim[idx + 1];
    if (r1 === 10 || r1 + r2 === 10) {
      sim.push(10);
    }
  }

  let maxTotal = 0;
  let p = 0;
  for (let f = 0; f < 10; f++) {
    if (f < 9) {
      if (sim[p] === 10) {
        maxTotal += 10 + (sim[p + 1] || 0) + (sim[p + 2] || 0);
        p += 1;
      } else {
        const sum = sim[p] + (sim[p + 1] || 0);
        if (sum === 10) {
          maxTotal += 10 + (sim[p + 2] || 0);
        } else {
          maxTotal += sum;
        }
        p += 2;
      }
    } else {
      maxTotal += (sim[p] || 0) + (sim[p + 1] || 0) + (sim[p + 2] || 0);
    }
  }
  return maxTotal;
}

// ギブアップ時など、途中までの全投球から確定分＋ボーナス分を合算したスコアを算出
function calculateCurrentEarnedScore() {
  let idx = 0;
  let total = 0;
  for (let f = 0; f < 10; f++) {
    if (idx >= rolls.length) break;
    if (f < 9) {
      if (rolls[idx].pins === 10) {
        total += 10 + (rolls[idx + 1] ? rolls[idx + 1].pins : 0) + (rolls[idx + 2] ? rolls[idx + 2].pins : 0);
        idx += 1;
      } else {
        const r1 = rolls[idx].pins;
        const r2 = rolls[idx + 1] ? rolls[idx + 1].pins : 0;
        if (r1 + r2 === 10) {
          total += 10 + (rolls[idx + 2] ? rolls[idx + 2].pins : 0);
        } else {
          total += r1 + r2;
        }
        idx += 2;
      }
    } else {
      const r1 = rolls[idx] ? rolls[idx].pins : 0;
      const r2 = rolls[idx + 1] ? rolls[idx + 1].pins : 0;
      const r3 = rolls[idx + 2] ? rolls[idx + 2].pins : 0;
      total += r1 + r2 + r3;
    }
  }
  return total;
}

function updateScoreboard() {
  let rollIdx = 0;
  let runningTotal = 0;

  // isSecondRoll が true（2投目・スペア狙い投球）の場合、0本はガターでもそうでなくても常に「-」を表示
  const fmt = (rollObj) => {
    if (rollObj.pins === 0) {
      return rollObj.gutter ? 'G' : '-';
    }
    if (rollObj.split) return `<span class="split-mark">${rollObj.pins}</span>`;
    return `${rollObj.pins}`;
  };
  for (let f = 0; f < 10; f++) {
    const headCell = document.getElementById(`head-${f}`);
    const rollCell = document.getElementById(`roll-${f}`);
    const totCell = document.getElementById(`tot-${f}`);

    const isCurrent = (!gameOver && f === currentFrame);
    const frameStateClass = gameOver ? '' : (isCurrent ? 'active-frame' : 'compact-frame');

    if (headCell) headCell.className = frameStateClass;
    rollCell.className = frameStateClass;
    totCell.className = frameStateClass;

    rollCell.innerHTML = '';
    totCell.textContent = '';

    if (rollIdx >= rolls.length) continue;

    const r1 = rolls[rollIdx];

    if (f < 9) {
      if (r1.pins === 10) {
        rollCell.textContent = 'X';
        if (rollIdx + 2 < rolls.length || gameOver) {
          const b1 = rolls[rollIdx + 1] ? rolls[rollIdx + 1].pins : 0;
          const b2 = rolls[rollIdx + 2] ? rolls[rollIdx + 2].pins : 0;
          runningTotal += 10 + b1 + b2;
          totCell.textContent = runningTotal;
        }
        rollIdx += 1;
      } else {
        const r2 = rolls[rollIdx + 1];
        if (r2 === undefined) {
          rollCell.innerHTML = fmt(r1, false);
          if (gameOver) {
            runningTotal += r1.pins;
            totCell.textContent = runningTotal;
          }
          rollIdx += 1;
        } else {
          rollCell.innerHTML = (r1.pins + r2.pins === 10) ? `${fmt(r1, false)} /` : `${fmt(r1, false)} ${fmt(r2, true)}`;
          if (r1.pins + r2.pins === 10) {
            if (rollIdx + 2 < rolls.length || gameOver) {
              const b1 = rolls[rollIdx + 2] ? rolls[rollIdx + 2].pins : 0;
              runningTotal += 10 + b1;
              totCell.textContent = runningTotal;
            }
          } else {
            runningTotal += r1.pins + r2.pins;
            totCell.textContent = runningTotal;
          }
          rollIdx += 2;
        }
      }
    } else {
      const r2 = rolls[rollIdx + 1];
      const r3 = rolls[rollIdx + 2];
      let html = r1.pins === 10 ? 'X' : fmt(r1, false);
      if (r2 !== undefined) {
        if (r1.pins === 10) {
          html += ' ' + (r2.pins === 10 ? 'X' : fmt(r2, false));
        } else {
          html += ' ' + (r1.pins + r2.pins === 10 ? '/' : fmt(r2, true));
        }
      }
      if (r3 !== undefined) {
        if (r2.pins === 10 || (r1.pins !== 10 && r1.pins + r2.pins === 10)) {
          html += ' ' + (r3.pins === 10 ? 'X' : fmt(r3, false));
        } else {
          html += ' ' + (r2.pins + r3.pins === 10 ? '/' : fmt(r3, true));
        }
      }
      rollCell.innerHTML = html;

      if ((r2 !== undefined && ((r1.pins + r2.pins < 10) || r3 !== undefined)) || gameOver) {
        runningTotal += r1.pins + (r2 ? r2.pins : 0) + (r3 ? r3.pins : 0);
        totCell.textContent = runningTotal;
      }
    }
  }

  const boardTotalEl = document.getElementById('board-total');
  const boardMaxEl = document.getElementById('board-max');
  if (boardTotalEl) boardTotalEl.textContent = runningTotal;
  if (boardMaxEl) boardMaxEl.textContent = calculateMaxPossibleScore();

  return runningTotal;
}

var rolls = new Array();
var currentFrame = 0;
var rollInFrame = 0;
var pinsStanding = 10;
var currentIsSplit = false;
var gameOver = false;
var isMachineBusy = false;

var turnStartTime = 0;
var currentTurnElapsed = 0;
var pendingSpeedKmh = 0;
var displayedSpeedKmh = 0;
var isTimingTurn = false;

var stats = { strikes: 0, spares: 0, splitMakes: 0 };

function startTurnTimer() {
  turnStartTime = performance.now();
  currentTurnElapsed = 0;
  isTimingTurn = true;
}

function resetBall() {
  ball.rolling = false;
  ball.inGutter = false;
  ball.goldTriggered = false;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.x = 0;
  ball.y = ball.radius;
  ball.z = 0.6;
  ball.hookSpin = 0;
  ball.spinAxisAngle = 0;
  ball.spinRate = 1.0;
  cam.z = -3.6;
  cam.y = 3.35;
  cam.x = 0;
  if (typeof resetAimState === 'function') resetAimState();
}

function fullReset() {
  if (typeof closeGiveUpModal === 'function') closeGiveUpModal();
  if (typeof finishAllReplays === 'function') finishAllReplays(null);
  if (typeof autoReplayMode !== 'undefined') autoReplayMode = 0;
  if (typeof setReplayArmed === 'function') setReplayArmed(false);
  if (typeof replayFrames !== 'undefined') replayFrames = new Array();

  rolls = new Array();
  currentFrame = 0;
  rollInFrame = 0;
  pinsStanding = 10;
  currentIsSplit = false;
  gameOver = false;
  isMachineBusy = false;
  pendingSpeedKmh = 0;
  displayedSpeedKmh = 0;
  if (typeof machine !== 'undefined') machine.active = false;
  if (typeof sweeper !== 'undefined') sweeper.active = false;
  if (typeof setter !== 'undefined') setter.active = false;
  stats = { strikes: 0, spares: 0, splitMakes: 0 };
  if (typeof consecutiveStrikes !== 'undefined') consecutiveStrikes = 0;
  if (typeof clearStrikeStreakFollowup === 'function') clearStrikeStreakFollowup();

  const modal = document.getElementById('result-modal');
  if (modal) modal.classList.add('hidden');
  if (typeof clearConfetti === 'function') clearConfetti();
  if (typeof stopRankRoulette === 'function') stopRankRoulette();

  if (typeof resetInventoryForNewGame === 'function') resetInventoryForNewGame();

  initPins(0);
  resetBall();
  if (typeof updateScoreboard === 'function') updateScoreboard();
  startTurnTimer();
  if (typeof updateTelemetryUI === 'function') updateTelemetryUI(0, 0);
  if (typeof updateGiveUpButtonState === 'function') updateGiveUpButtonState();
  if (typeof syncReplayToggleUI === 'function') syncReplayToggleUI();
}

window.addEventListener('load', () => {
  if (typeof buildScoreboardUI === 'function') buildScoreboardUI();
  if (typeof initControls === 'function') initControls();
  if (typeof initInventoryControls === 'function') initInventoryControls();
  if (typeof initHomeControls === 'function') initHomeControls();
  fullReset();
  if (typeof openHomeScreen === 'function') openHomeScreen();
});

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  const homeActive = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  const transitionActive = (typeof isTransitioning !== 'undefined' && isTransitioning);
  const pauseActive = (typeof isPauseMenuOpen !== 'undefined' && isPauseMenuOpen);

  if (pauseActive) {
    drawScene();
    requestAnimationFrame(loop);
    return;
  }

  const replayingActive = (typeof isReplaying !== 'undefined' && isReplaying);

  if (isTimingTurn && !gameOver && !replayingActive && !homeActive && !transitionActive) {
    currentTurnElapsed = (now - turnStartTime) / 1000;
    if (typeof updateTelemetryUI === 'function') updateTelemetryUI(currentTurnElapsed, displayedSpeedKmh);
  }

  if (replayingActive) {
    updateReplayPlayback(dt);
  } else {
    if (typeof updateAimSystem === 'function') updateAimSystem(dt);
    if (typeof updatePhysics === 'function') updatePhysics(dt);
  }

  if (typeof updatePinDeckUI === 'function') updatePinDeckUI();
  if (typeof drawScene === 'function') drawScene();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
