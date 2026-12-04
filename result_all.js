// これは"result_all.js"です

// 1. 各フレームの獲得点と累計スコア配列を算出（グラフ用）
function computeFrameBreakdown() {
  const frameEarned = new Array();
  const frameCumulative = new Array();
  let idx = 0;
  let running = 0;

  for (let f = 0; f < 10; f++) {
    let earned = 0;
    if (idx < rolls.length) {
      const r1Obj = rolls.at(idx);
      const r2Obj = rolls.at(idx + 1);
      const r3Obj = rolls.at(idx + 2);

      if (f < 9) {
        if (r1Obj && r1Obj.pins === 10) {
          earned = 10 + (r2Obj ? r2Obj.pins : 0) + (r3Obj ? r3Obj.pins : 0);
          idx += 1;
        } else {
          const r1 = r1Obj ? r1Obj.pins : 0;
          const r2 = r2Obj ? r2Obj.pins : 0;
          if (r1 + r2 === 10) {
            earned = 10 + (r3Obj ? r3Obj.pins : 0);
          } else {
            earned = r1 + r2;
          }
          idx += 2;
        }
      } else {
        const r1 = r1Obj ? r1Obj.pins : 0;
        const r2 = r2Obj ? r2Obj.pins : 0;
        const r3 = r3Obj ? r3Obj.pins : 0;
        earned = r1 + r2 + r3;
      }
    }
    running += earned;
    frameEarned.push(earned);
    frameCumulative.push(running);
  }

  return { frameEarned, frameCumulative };
}

// 2. 投球統計とピン残り統計の計算
function computeDetailedStats() {
  const fullRackRolls = rolls.filter(r => r.wasFullRack);
  const spareAttemptRolls = rolls.filter(r => !r.wasFullRack);

  const strikeRate = fullRackRolls.length > 0
    ? Math.round((stats.strikes / fullRackRolls.length) * 100)
    : 0;
  const spareRate = spareAttemptRolls.length > 0
    ? Math.round((stats.spares / spareAttemptRolls.length) * 100)
    : 0;

  const firstBallAvg = fullRackRolls.length > 0
    ? (fullRackRolls.reduce((acc, r) => acc + r.pins, 0) / fullRackRolls.length).toFixed(1)
    : '0.0';

  const speeds = rolls.map(r => r.speed).filter(s => s > 0);
  const avgSpeed = speeds.length > 0
    ? (speeds.reduce((a, b) => a + b, 0) / speeds.length).toFixed(1)
    : '0.0';
  const maxSpeed = speeds.length > 0
    ? Math.max(...speeds).toFixed(1)
    : '0.0';

  const times = rolls.map(r => r.time).filter(t => t >= 0);
  const avgTime = times.length > 0
    ? (times.reduce((a, b) => a + b, 0) / times.length)
    : 0;

  // ピン残り統計（1投目終了時に各ピン1〜10が何回残ったか）
  const leaveCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 };
  fullRackRolls.forEach(r => {
    if (Array.isArray(r.remainingIds)) {
      r.remainingIds.forEach(id => {
        if (leaveCounts[id] !== undefined) leaveCounts[id]++;
      });
    }
  });

  let maxLeaveCount = 0;
  let mostLeftPins = new Array();
  for (let id = 1; id <= 10; id++) {
    if (leaveCounts[id] > maxLeaveCount) {
      maxLeaveCount = leaveCounts[id];
      mostLeftPins = Array.of(id);
    } else if (leaveCounts[id] === maxLeaveCount && maxLeaveCount > 0) {
      mostLeftPins.push(id);
    }
  }

  const headpinHits = fullRackRolls.length - leaveCounts[1];
  const headpinRate = fullRackRolls.length > 0
    ? Math.round((headpinHits / fullRackRolls.length) * 100)
    : 0;

  let openFrames = 0;
  let rIdx = 0;
  for (let f = 0; f < 10; f++) {
    if (rIdx >= rolls.length) break;
    const r1 = rolls[rIdx];
    if (f < 9) {
      if (r1.pins === 10) {
        rIdx += 1;
      } else {
        const r2 = rolls[rIdx + 1];
        if (r2 !== undefined && r1.pins + r2.pins < 10) {
          openFrames++;
        }
        rIdx += 2;
      }
    } else {
      const r2 = rolls[rIdx + 1];
      if (r1.pins < 10 && r2 !== undefined && r1.pins + r2.pins < 10) {
        openFrames++;
      }
    }
  }

  return {
    strikeRate,
    spareRate,
    openFrames,
    firstBallAvg,
    avgSpeed,
    maxSpeed,
    avgTime,
    leaveCounts,
    maxLeaveCount,
    mostLeftPins,
    headpinRate
  };
}

// 3. フレーム別グラフ（Canvas描画：棒グラフ＋累計折れ線）
function drawResultFrameGraph(canvasEl, frameEarned, frameCumulative) {
  if (!canvasEl) return;
  const gctx = canvasEl.getContext('2d');
  const w = canvasEl.width;
  const h = canvasEl.height;

  gctx.clearRect(0, 0, w, h);

  const padL = 32;
  const padR = 14;
  const padT = 20;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  gctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  gctx.fillStyle = '#94a3b8';
  gctx.font = '10px sans-serif';
  gctx.textAlign = 'right';
  gctx.textBaseline = 'middle';

  const gridValues = Array.of(0, 100, 200, 300);
  gridValues.forEach(val => {
    const y = padT + plotH - (val / 300) * plotH;
    gctx.beginPath();
    gctx.moveTo(padL, y);
    gctx.lineTo(w - padR, y);
    gctx.stroke();
    gctx.fillText(val, padL - 5, y);
  });

  const colW = plotW / 10;

  for (let i = 0; i < 10; i++) {
    const earnedVal = frameEarned.at(i) || 0;
    const cx = padL + colW * (i + 0.5);
    const barW = colW * 0.48;
    const barH = (Math.min(30, earnedVal) / 30) * (plotH * 0.45);
    const by = padT + plotH - barH;

    gctx.fillStyle = earnedVal >= 20
      ? 'rgba(255, 221, 0, 0.28)'
      : 'rgba(56, 189, 248, 0.24)';
    gctx.fillRect(cx - barW / 2, by, barW, barH);

    gctx.fillStyle = '#cbd5e1';
    gctx.font = 'bold 10px sans-serif';
    gctx.textAlign = 'center';
    gctx.textBaseline = 'top';
    gctx.fillText(`${i + 1}`, cx, padT + plotH + 6);
  }

  gctx.beginPath();
  gctx.strokeStyle = '#00ffcc';
  gctx.lineWidth = 2.5;
  for (let i = 0; i < 10; i++) {
    const cumVal = frameCumulative.at(i) || 0;
    const cx = padL + colW * (i + 0.5);
    const cy = padT + plotH - (cumVal / 300) * plotH;
    if (i === 0) gctx.moveTo(cx, cy);
    else gctx.lineTo(cx, cy);
  }
  gctx.stroke();

  for (let i = 0; i < 10; i++) {
    const cumVal = frameCumulative.at(i) || 0;
    const cx = padL + colW * (i + 0.5);
    const cy = padT + plotH - (cumVal / 300) * plotH;

    gctx.beginPath();
    gctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    gctx.fillStyle = '#ffdd00';
    gctx.fill();
    gctx.strokeStyle = '#0f172a';
    gctx.lineWidth = 1;
    gctx.stroke();

    gctx.fillStyle = '#ffdd00';
    gctx.font = 'bold 9px sans-serif';
    gctx.textAlign = 'center';
    gctx.textBaseline = 'bottom';
    gctx.fillText(cumVal, cx, cy - 5);
  }
}

var resultPlayAgainAnimId = null;

function stopResultPlayAgainCountdown() {
  if (resultPlayAgainAnimId !== null) {
    cancelAnimationFrame(resultPlayAgainAnimId);
    resultPlayAgainAnimId = null;
  }
}

// ギブアップボタンと逆パターン：0%から100%へ溜まってカウントダウン後に有効化
function startResultPlayAgainCountdown(durationMs = 3000) {
  const btn = document.getElementById('playAgainBtn');
  if (!btn) return;

  stopResultPlayAgainCountdown();

  const startTime = performance.now();
  btn.disabled = true;
  btn.classList.remove('countdown-ready');
  btn.classList.add('countdown-charging');
  btn.style.setProperty('--playagain-progress', '0%');
  btn.textContent = 'もう一度プレイ (3)';

  function update(now) {
    const modal = document.getElementById('result-modal');
    if (!modal || modal.classList.contains('hidden')) {
      stopResultPlayAgainCountdown();
      return;
    }

    const elapsed = now - startTime;
    const ratio = Math.min(1, elapsed / durationMs);
    const remainingSec = Math.max(1, Math.ceil((durationMs - elapsed) / 1000));

    btn.style.setProperty('--playagain-progress', `${(ratio * 100).toFixed(2)}%`);

    if (ratio < 1) {
      btn.textContent = `もう一度プレイ (${remainingSec})`;
      resultPlayAgainAnimId = requestAnimationFrame(update);
    } else {
      resultPlayAgainAnimId = null;
      btn.disabled = false;
      btn.classList.remove('countdown-charging');
      btn.classList.add('countdown-ready');
      btn.style.setProperty('--playagain-progress', '100%');
      btn.textContent = 'もう一度プレイ [SPACE]';
    }
  }

  resultPlayAgainAnimId = requestAnimationFrame(update);
}

function hookResultCountdownLifecycle() {
  if (typeof window.showGameFinishModal === 'function') {
    const origShowFinish = window.showGameFinishModal;
    window.showGameFinishModal = function() {
      origShowFinish.apply(this, arguments);
      // モーダルがフェードインするタイミング（450ms後）に合わせてカウントダウン開始
      setTimeout(() => {
        startResultPlayAgainCountdown(3000);
      }, 450);
    };
  }

  if (typeof window.fullReset === 'function') {
    const origFullReset = window.fullReset;
    window.fullReset = function() {
      stopResultPlayAgainCountdown();
      const btn = document.getElementById('playAgainBtn');
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('countdown-charging', 'countdown-ready');
        btn.style.removeProperty('--playagain-progress');
        btn.textContent = 'もう一度プレイ';
      }
      origFullReset.apply(this, arguments);
    };
  }
}

hookResultCountdownLifecycle();

var resultModal = document.getElementById('result-modal');
var rankRouletteTimer = null;

function stopRankRoulette() {
  if (rankRouletteTimer) {
    clearTimeout(rankRouletteTimer);
    rankRouletteTimer = null;
  }
}

function launchConfetti() {
  const modal = resultModal || document.getElementById('result-modal');
  if (!modal) return;
  clearConfetti();
  const colors = Array.of('#ffdd00', '#00ffcc', '#ff2a85', '#38bdf8', '#ffffff', '#ff8800');
  for (let i = 0; i < 90; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.backgroundColor = colors.at(i % colors.length);
    piece.style.width = `${6 + Math.random() * 8}px`;
    piece.style.height = `${10 + Math.random() * 12}px`;
    piece.style.animationDuration = `${2.2 + Math.random() * 2.5}s`;
    piece.style.animationDelay = `${Math.random() * 0.8}s`;
    modal.appendChild(piece);
  }
}

function clearConfetti() {
  const modal = resultModal || document.getElementById('result-modal');
  if (!modal) return;
  modal.querySelectorAll('.confetti-piece').forEach(el => el.remove());
}

// ランクルーレット演出（ゴールデンボール使用時も通常のパーフェクト演出・ランクをそのまま出す）
function startRankRoulette(finalRank, isPerfect, card, titleEl) {
  stopRankRoulette();
  const rankEl = document.getElementById('result-rank');
  if (!rankEl) return;

  const candidates = Array.of(
    'RANK C',
    'RANK B ★ GOOD',
    'RANK A ★ GREAT',
    'RANK S ★ PRO',
    '👑 PERFECT 300 ★ GOD'
  );

  let step = 0;
  const totalSteps = 18;
  rankEl.classList.remove('rank-locked');
  rankEl.classList.add('rank-spinning');

  function tick() {
    if (step < totalSteps) {
      rankEl.textContent = candidates.at(step % candidates.length);
      step++;
      const delay = 45 + Math.pow(step / totalSteps, 2.2) * 180;
      rankRouletteTimer = setTimeout(tick, delay);
    } else {
      rankEl.classList.remove('rank-spinning');
      rankEl.classList.add('rank-locked');
      rankEl.textContent = finalRank;

      if (isPerfect) {
        if (card) card.classList.add('perfect-card');
        if (titleEl) titleEl.textContent = 'PERFECT GAME!!';
        launchConfetti();
      }
    }
  }

  tick();
}

// スクロールインジケーターの制御（一番下までスクロールしたら自動で隠す）
function setupResultScrollHint(card) {
  if (!card) return;
  let hint = document.getElementById('result-scroll-hint');
  if (!hint) {
    hint = document.createElement('div');
    hint.id = 'result-scroll-hint';
    hint.innerHTML = '<span>SCROLL</span><i class="scroll-arrow">▼</i>';
    card.appendChild(hint);

    hint.addEventListener('click', () => {
      card.scrollTo({ top: card.scrollHeight, behavior: 'smooth' });
    });
  }

  const updateHintVisibility = () => {
    const canScroll = card.scrollHeight > card.clientHeight + 12;
    const isNearBottom = card.scrollTop + card.clientHeight >= card.scrollHeight - 16;
    if (canScroll && !isNearBottom) {
      hint.classList.remove('hint-hidden');
    } else {
      hint.classList.add('hint-hidden');
    }
  };

  card.onscroll = updateHintVisibility;
  card.scrollTop = 0;
  requestAnimationFrame(updateHintVisibility);
}

// スコアボックス直下に「※このスコアは記録されません」の黄色注意文を配置・更新
function updateUnrecordedNotice(card, showNotice) {
  if (!card) return;
  let noticeEl = document.getElementById('result-unrecorded-notice');
  if (!noticeEl) {
    noticeEl = document.createElement('div');
    noticeEl.id = 'result-unrecorded-notice';
    noticeEl.textContent = '※このスコアは記録されません';
    Object.assign(noticeEl.style, {
      color: '#facc15',
      fontSize: '12.5px',
      fontWeight: '700',
      letterSpacing: '0.04em',
      marginTop: '-4px',
      marginBottom: '10px',
      textAlign: 'center',
      textShadow: '0 0 8px rgba(250, 204, 21, 0.45)'
    });
    const scoreBox = card.querySelector('.final-score-box');
    if (scoreBox && scoreBox.parentNode) {
      scoreBox.parentNode.insertBefore(noticeEl, scoreBox.nextSibling);
    } else {
      card.appendChild(noticeEl);
    }
  }
  noticeEl.style.display = showNotice ? 'block' : 'none';
}

function showGameFinishModal(finalScore) {
  const modal = resultModal || document.getElementById('result-modal');
  if (!modal) return;
  resultModal = modal;

  const usedGoldBall = (typeof goldSecretUsedThisGame !== 'undefined' && goldSecretUsedThisGame)
    || (typeof rolls !== 'undefined' && rolls.some(r => r.isGoldThrow));
  const givenUp = (typeof wasGameGivenUp !== 'undefined' && wasGameGivenUp);
  // 次ゲーム用にリセットしておく
  if (typeof wasGameGivenUp !== 'undefined') {
    wasGameGivenUp = false;
  }

  const isUnrecorded = usedGoldBall || givenUp;
  // ゴールデンボール使用時でも300点ならパーフェクト演出・ランクをしっかり出す
  const isPerfect = (finalScore === 300);
  const card = modal.querySelector('.result-card');
  const titleEl = card ? card.querySelector('h2') : null;

  let finalRank = 'RANK C';
  if (isPerfect) finalRank = '👑 PERFECT 300 ★ GOD';
  else if (finalScore >= 200) finalRank = 'RANK S ★ PRO';
  else if (finalScore >= 150) finalRank = 'RANK A ★ GREAT';
  else if (finalScore >= 100) finalRank = 'RANK B ★ GOOD';

  if (card) card.classList.remove('perfect-card');
  if (titleEl) titleEl.textContent = 'GAME FINISH';
  clearConfetti();

  const scoreEl = document.getElementById('final-score');
  const strikesEl = document.getElementById('stat-strikes');
  const sparesEl = document.getElementById('stat-spares');
  const splitsEl = document.getElementById('stat-splits');

  // 「(参考)」は付けず純粋なスコアのみ表示
  if (scoreEl) scoreEl.textContent = finalScore;
  if (strikesEl) strikesEl.textContent = stats.strikes;
  if (sparesEl) sparesEl.textContent = stats.spares;
  if (splitsEl) splitsEl.textContent = stats.splitMakes;

  // ゴールデンボール使用時 または ギブアップ時に黄色文字の注意書きを表示
  updateUnrecordedNotice(card, isUnrecorded);

  try {
    let extraBox = document.getElementById('result-extra-analytics');
    if (!extraBox && card) {
      extraBox = document.createElement('div');
      extraBox.id = 'result-extra-analytics';
      const actionsBox = card.querySelector('.result-actions') || document.getElementById('playAgainBtn');
      card.insertBefore(extraBox, actionsBox);
    }

    if (extraBox && typeof computeDetailedStats === 'function' && typeof computeFrameBreakdown === 'function') {
      const dStats = computeDetailedStats();
      const { frameEarned, frameCumulative } = computeFrameBreakdown();

      const mostLeftText = dStats.maxLeaveCount > 0
        ? `${dStats.mostLeftPins.map(id => id + '番').join('・')} (${dStats.maxLeaveCount}回)`
        : 'なし（全倒！）';

      const renderPinLeaveDot = (id) => {
        const cnt = dStats.leaveCounts[id] || 0;
        const cls = cnt >= 2 ? 'leave-hot' : (cnt === 1 ? 'leave-mid' : 'leave-zero');
        return `
          <div class="leave-pin-item ${cls}">
            <span class="lp-num">${id}</span>
            <span class="lp-cnt">${cnt}回</span>
          </div>
        `;
      };

      const row4 = Array.of(7, 8, 9, 10).map(renderPinLeaveDot).join('');
      const row3 = Array.of(4, 5, 6).map(renderPinLeaveDot).join('');
      const row2 = Array.of(2, 3).map(renderPinLeaveDot).join('');
      const row1 = Array.of(1).map(renderPinLeaveDot).join('');

      extraBox.innerHTML = `
        <div class="res-section">
          <div class="res-sec-title">SCORE SHEET</div>
          <div id="res-scoreboard-wrap" class="res-scoreboard-wrap"></div>
        </div>

        <div class="res-grid-2col">
          <div class="res-section">
            <div class="res-sec-title">THROW STATS（投球統計）</div>
            <div class="res-detail-grid">
              <div><span>STRIKE率</span><strong>${dStats.strikeRate}%</strong></div>
              <div><span>SPARE率</span><strong>${dStats.spareRate}%</strong></div>
              <div><span>OPEN数</span><strong>${dStats.openFrames}</strong></div>
              <div><span>1投目平均</span><strong>${dStats.firstBallAvg}本</strong></div>
              <div><span>平均球速</span><strong>${dStats.avgSpeed} km/h</strong></div>
              <div><span>最高球速</span><strong>${dStats.maxSpeed} km/h</strong></div>
              <div><span>平均時間</span><strong>${formatMinutesSeconds(dStats.avgTime)}</strong></div>
              <div><span>1番ピンヒット</span><strong>${dStats.headpinRate}%</strong></div>
            </div>
          </div>

          <div class="res-section">
            <div class="res-sec-title">PIN LEAVE STATS（ピン残り統計）</div>
            <div class="leave-pyramid">
              <div class="leave-row">${row4}</div>
              <div class="leave-row">${row3}</div>
              <div class="leave-row">${row2}</div>
              <div class="leave-row">${row1}</div>
            </div>
            <div class="leave-summary">最多残り: <strong>${mostLeftText}</strong></div>
          </div>
        </div>

        <div class="res-section">
          <div class="res-sec-title">FRAME PROGRESSION（フレーム別グラフ）</div>
          <canvas id="result-frame-canvas" width="560" height="145"></canvas>
        </div>
      `;

      const origBoard = document.getElementById('scoreboard');
      const wrap = document.getElementById('res-scoreboard-wrap');
      if (origBoard && wrap) {
        const cloned = origBoard.cloneNode(true);
        cloned.removeAttribute('id');
        cloned.classList.add('res-mini-board');
        cloned.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        cloned.querySelectorAll('.compact-frame, .active-frame').forEach(el => {
          el.classList.remove('compact-frame', 'active-frame');
        });
        wrap.appendChild(cloned);
      }

      const graphCanvas = document.getElementById('result-frame-canvas');
      if (typeof drawResultFrameGraph === 'function') {
        drawResultFrameGraph(graphCanvas, frameEarned, frameCumulative);
      }
    }
  } catch (err) {
    console.error('Result analytics render error:', err);
  }

  setTimeout(() => {
    modal.classList.remove('hidden');
    setupResultScrollHint(card);
    startRankRoulette(finalRank, isPerfect, card, titleEl);
  }, 450);
}
