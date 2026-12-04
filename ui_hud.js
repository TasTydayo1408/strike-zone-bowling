// これは"ui_hud.js"です

var msgEl = document.getElementById('message');
var msgHideTimer = null;

function formatMinutesSeconds(totalSeconds) {
  const secInt = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(secInt / 60);
  const secs = secInt % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function buildTelemetryBar(container) {
  if (!container || document.getElementById('telemetry-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'telemetry-bar';
  bar.innerHTML = `
    <div class="telemetry-stats">
      <div class="tele-item">
        <span class="tele-label">TIME</span>
        <strong id="tele-time">0:00</strong>
      </div>
      <div class="tele-item">
        <span class="tele-label">SPEED</span>
        <strong id="tele-speed">--.- km/h</strong>
      </div>
      <div class="tele-item">
        <span class="tele-label">FRAME</span>
        <strong id="tele-frame">1 / 10 (1投目)</strong>
      </div>
    </div>
    <div class="pin-deck-box" title="残りピン配置">
      <div class="pin-row">
        <span class="pin-dot" id="pdot-7">7</span>
        <span class="pin-dot" id="pdot-8">8</span>
        <span class="pin-dot" id="pdot-9">9</span>
        <span class="pin-dot" id="pdot-10">10</span>
      </div>
      <div class="pin-row">
        <span class="pin-dot" id="pdot-4">4</span>
        <span class="pin-dot" id="pdot-5">5</span>
        <span class="pin-dot" id="pdot-6">6</span>
      </div>
      <div class="pin-row">
        <span class="pin-dot" id="pdot-2">2</span>
        <span class="pin-dot" id="pdot-3">3</span>
      </div>
      <div class="pin-row">
        <span class="pin-dot" id="pdot-1">1</span>
      </div>
    </div>
  `;
  container.appendChild(bar);
}

function updateTelemetryUI(elapsedSec, speedKmh) {
  const timeEl = document.getElementById('tele-time');
  const speedEl = document.getElementById('tele-speed');
  const frameEl = document.getElementById('tele-frame');

  if (timeEl) {
    timeEl.textContent = formatMinutesSeconds(elapsedSec);
  }
  if (speedEl) {
    speedEl.textContent = speedKmh > 0 ? `${Number(speedKmh).toFixed(1)} km/h` : '--.- km/h';
  }
  if (frameEl) {
    if (typeof gameOver !== 'undefined' && gameOver) {
      frameEl.textContent = 'FINISH';
    } else if (typeof currentFrame !== 'undefined') {
      const fNum = Math.min(10, currentFrame + 1);
      const ballNum = (typeof rollInFrame !== 'undefined') ? (rollInFrame + 1) : 1;
      frameEl.textContent = `${fNum} / 10 (${ballNum}投目)`;
    }
  }
}

function updatePinDeckUI() {
  if (typeof pins === 'undefined') return;
  for (let id = 1; id <= 10; id++) {
    const dot = document.getElementById(`pdot-${id}`);
    if (!dot) continue;
    const pinObj = pins.find(p => p.id === id);
    const isStanding = pinObj && !pinObj.knocked;
    dot.classList.toggle('standing', Boolean(isStanding));
  }
}

function hideMessage(fadeOutSec = 0.3) {
  if (!msgEl) return;
  if (msgHideTimer) {
    clearTimeout(msgHideTimer);
    msgHideTimer = null;
  }
  msgEl.style.transition = `opacity ${fadeOutSec}s ease, transform 0.3s ease`;
  msgEl.style.opacity = 0;
  msgHideTimer = setTimeout(() => {
    msgEl.className = '';
    msgHideTimer = null;
  }, fadeOutSec * 1000);
}

function showMessage(text, alertType = '', duration = 1900, fadeInSec = 0.3, fadeOutSec = 0.3) {
  if (!msgEl) return;
  if (msgHideTimer) {
    clearTimeout(msgHideTimer);
    msgHideTimer = null;
  }

  msgEl.style.transition = 'none';
  msgEl.style.opacity = 0;
  msgEl.textContent = text;
  msgEl.className = '';
  void msgEl.offsetWidth;

  if (alertType) msgEl.className = alertType;
  msgEl.style.transition = `opacity ${fadeInSec}s ease, transform 0.3s ease`;
  msgEl.style.opacity = 1;

  if (duration > 0) {
    msgHideTimer = setTimeout(() => {
      hideMessage(fadeOutSec);
    }, duration);
  }
}

var controlsInitialized = false;

function initControls() {
  if (controlsInitialized) return;
  controlsInitialized = true;

  // 画面上の全ボタンのクリックを確実に拾う
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const id = btn.id || '';
    const text = (btn.textContent || '').trim();

    if (id === 'resetBtn') {
      btn.blur();
      if (typeof playRestartTransition === 'function') {
        playRestartTransition(() => {
          if (typeof fullReset === 'function') fullReset();
        });
      } else if (typeof fullReset === 'function') {
        fullReset();
      }
      return;
    }

    if (id === 'giveUpBtn') {
      btn.blur();
      if (typeof openGiveUpModal === 'function') openGiveUpModal();
      return;
    }

    if (id === 'cancelGiveUpBtn' || text.startsWith('ゲームを続ける')) {
      btn.blur();
      if (typeof closeGiveUpModal === 'function') closeGiveUpModal();
      return;
    }

    if (id === 'confirmGiveUpBtn' || text.startsWith('本当にギブアップする')) {
      btn.blur();
      if (typeof executeGiveUp === 'function') executeGiveUp();
      return;
    }

    if (id === 'replayToggleBtn' || text.includes('REPLAY [R]')) {
      btn.blur();
      if (typeof toggleReplayArmed === 'function') toggleReplayArmed();
      return;
    }

    if (id === 'skipReplayBtn' || text.includes('SKIP')) {
      btn.blur();
      if (typeof skipCurrentReplay === 'function') skipCurrentReplay();
      return;
    }

    if (id === 'playAgainBtn' || text.startsWith('もう一度プレイ')) {
      btn.blur();
      if (btn.disabled) return;
      if (typeof playRestartTransition === 'function') {
        playRestartTransition(() => {
          if (typeof fullReset === 'function') fullReset();
        });
      } else if (typeof fullReset === 'function') {
        fullReset();
      }
      return;
    }
  });

  window.addEventListener('keydown', (e) => {
    if (typeof keysPressed !== 'undefined') {
      keysPressed[e.code] = true;
    }

    // ホーム画面表示中は screens.js 側のキーイベントに委譲
    if (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen) {
      return;
    }

    // リザルト画面表示中（上下キーでスクロール、SPACE / ENTER で再プレイ、BS でホームへ戻る）
    const resultModal = document.getElementById('result-modal');
    if (resultModal && !resultModal.classList.contains('hidden')) {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        const card = resultModal.querySelector('.result-card');
        if (card) {
          e.preventDefault();
          card.scrollBy({ top: 75, behavior: e.repeat ? 'auto' : 'smooth' });
        }
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        const card = resultModal.querySelector('.result-card');
        if (card) {
          e.preventDefault();
          card.scrollBy({ top: -75, behavior: e.repeat ? 'auto' : 'smooth' });
        }
        return;
      }
      if (e.code === 'Backspace' && !e.repeat) {
        const backHomeBtn = document.getElementById('backHomeBtn');
        if (backHomeBtn && !backHomeBtn.disabled) {
          e.preventDefault();
          backHomeBtn.click();
        }
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        const playAgainBtn = document.getElementById('playAgainBtn');
        if (playAgainBtn && !playAgainBtn.disabled) {
          e.preventDefault();
          playAgainBtn.click();
        }
      }
      return;
    }

    // ギブアップ確認モーダル表示中（ESCでゲームに戻る、ENTERで確定）
    const giveupModal = document.getElementById('giveup-modal');
    if (giveupModal && !giveupModal.classList.contains('hidden')) {
      if (!e.repeat) {
        if (e.code === 'Escape' && typeof closeGiveUpModal === 'function') {
          e.preventDefault();
          closeGiveUpModal();
        } else if (e.code === 'Enter' && typeof executeGiveUp === 'function') {
          e.preventDefault();
          executeGiveUp();
        }
      }
      return;
    }

    // インベントリモーダル表示中は同ファイル内のインベントリ処理に委譲
    if (typeof isInventoryOpen !== 'undefined' && isInventoryOpen) {
      return;
    }

    // リプレイ再生中の操作（SPACE/ENTERでスキップ、Rキーでスロー追加予約、Shift+Rで常時モード切替）
    if (typeof isReplaying !== 'undefined' && isReplaying) {
      if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        if (e.shiftKey && typeof cycleAutoReplayMode === 'function') {
          cycleAutoReplayMode();
        } else if (typeof toggleReplayArmed === 'function') {
          toggleReplayArmed();
        }
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        const skipBtn = document.getElementById('skipReplayBtn');
        if (skipBtn) skipBtn.click();
        else if (typeof skipCurrentReplay === 'function') skipCurrentReplay();
      }
      return;
    }

    // ピンセッター・スイーパー作動中のアニメーションスキップ（SPACE と ENTER の両方に対応）
    const machineRunning = (typeof machine !== 'undefined' && machine.active)
      || (typeof isMachineBusy !== 'undefined' && isMachineBusy);
    if (machineRunning) {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        if (typeof skipMachineSequence === 'function') {
          skipMachineSequence();
        }
      }
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      if (e.shiftKey && typeof cycleAutoReplayMode === 'function') {
        e.preventDefault();
        cycleAutoReplayMode();
      } else {
        const replayBtn = document.getElementById('replayToggleBtn');
        if (replayBtn && !replayBtn.disabled) {
          replayBtn.click();
        }
      }
      return;
    }

    if ((e.code === 'Backspace' || e.code === 'Escape') && !e.repeat) {
      if (typeof aimStep !== 'undefined' && aimStep > 0 && aimStep <= 2) {
        e.preventDefault();
        if (typeof prevAimStep === 'function') {
          prevAimStep();
        }
      }
      return;
    }

    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      if (typeof canUseAimSystem === 'function' && canUseAimSystem()) {
        e.preventDefault();
        if (typeof advanceAimStep === 'function') {
          advanceAimStep();
        }
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (typeof keysPressed !== 'undefined') {
      keysPressed[e.code] = false;
    }
  });

  window.addEventListener('blur', () => {
    if (typeof keysPressed !== 'undefined') {
      keysPressed = {};
    }
  });
}

const MAX_INVENTORY_SLOTS = 5;

const BALL_CATALOG = {
  standard: {
    id: 'standard',
    name: 'STANDARD BLUE (15lb)',
    shortName: 'STANDARD',
    weightLbs: 15,
    description: '【重さ：15ポンド（約6.8kg）】標準的なハウスボール。15ポンドの安定した慣性と素直なフック性能を持ち、ピン負けしにくいバランス型。',
    consumable: false
  },
  gold: {
    id: 'gold',
    name: 'GOLDEN STRIKE BALL (15lb)',
    shortName: 'GOLD BALL',
    weightLbs: 15,
    description: '【重さ：15ポンド（約6.8kg）／1ゲーム限定】どこへ投げても（ガターでも）ピン到達時に全ピンをなぎ倒して必ずストライクになる伝説の黄金球。ゲーム終了時に消滅する。',
    consumable: false
  }
};

var ballInventory = new Array();
var equippedBallId = 'standard';
var isInventoryOpen = false;
var goldSecretUsedThisGame = false;
var secretKeyBuffer = '';

function getEquippedBallWeightLbs() {
  const spec = BALL_CATALOG[equippedBallId] || BALL_CATALOG.standard;
  return (typeof spec.weightLbs === 'number') ? spec.weightLbs : 15;
}

function resetInventoryForNewGame() {
  ballInventory = Array.of({ ...BALL_CATALOG.standard });
  equippedBallId = 'standard';
  goldSecretUsedThisGame = false;
  secretKeyBuffer = '';
  closeInventoryModal();
  syncInventoryUI();
}

// 最大5個まで収容・同じボールは重複不可
function addBallToInventory(ballId) {
  const spec = BALL_CATALOG[ballId];
  if (!spec) return false;

  if (ballInventory.some(item => item.id === ballId)) {
    return false;
  }
  if (ballInventory.length >= MAX_INVENTORY_SLOTS) {
    return false;
  }

  ballInventory.push({ ...spec });
  syncInventoryUI();
  return true;
}

function removeBallFromInventory(ballId) {
  if (ballId === 'standard') return;
  ballInventory = ballInventory.filter(item => item.id !== ballId);
  if (equippedBallId === ballId) {
    equippedBallId = 'standard';
  }
  syncInventoryUI();
}

function equipBall(ballId) {
  if (!ballInventory.some(item => item.id === ballId)) return;
  equippedBallId = ballId;
  syncInventoryUI();
}

function equipInventorySlot(slotIdx) {
  const item = ballInventory.at(slotIdx);
  if (item) {
    equipBall(item.id);
  }
}

function isGoldBallEquipped() {
  return equippedBallId === 'gold';
}

function canOpenInventory() {
  const homeOpen = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  const pauseOpen = (typeof isPauseMenuOpen !== 'undefined' && isPauseMenuOpen);
  const giveUpOpen = (typeof isGiveUpModalOpen !== 'undefined' && isGiveUpModalOpen);
  const replaying = (typeof isReplaying !== 'undefined' && isReplaying);
  const rolling = (typeof ball !== 'undefined' && ball.rolling);
  const busy = (typeof isMachineBusy !== 'undefined' && isMachineBusy);
  const finished = (typeof gameOver !== 'undefined' && gameOver);

  return !homeOpen && !pauseOpen && !rolling && !busy && !finished && !giveUpOpen && !replaying;
}

function openInventoryModal() {
  if (!canOpenInventory() || isInventoryOpen) return;
  const modal = document.getElementById('inventory-modal');
  if (!modal) return;
  isInventoryOpen = true;
  syncInventoryUI();
  modal.classList.remove('hidden');
}

function closeInventoryModal() {
  isInventoryOpen = false;
  const modal = document.getElementById('inventory-modal');
  if (modal) modal.classList.add('hidden');
}

function toggleInventoryModal() {
  if (isInventoryOpen) closeInventoryModal();
  else openInventoryModal();
}

function updateInventoryButtonState() {
  const btn = document.getElementById('inventoryBtn');
  if (!btn) return;
  btn.disabled = !canOpenInventory();
}

function syncInventoryUI() {
  const slotsWrap = document.getElementById('inv-slots-grid');
  const capEl = document.getElementById('inv-capacity');
  const titleEl = document.getElementById('inv-detail-title');
  const descEl = document.getElementById('inv-detail-desc');

  if (capEl) {
    capEl.textContent = `${ballInventory.length} / ${MAX_INVENTORY_SLOTS}`;
  }

  const equippedSpec = BALL_CATALOG[equippedBallId] || BALL_CATALOG.standard;
  if (titleEl) titleEl.textContent = `装備中: ${equippedSpec.name}`;
  if (descEl) descEl.textContent = equippedSpec.description;

  if (!slotsWrap) return;
  slotsWrap.innerHTML = '';

  for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
    const item = ballInventory.at(i);
    const slot = document.createElement('div');
    slot.className = 'inv-slot' + (item ? '' : ' empty');

    if (item) {
      const isEq = (item.id === equippedBallId);
      if (isEq) slot.classList.add('equipped');
      if (item.id === 'gold') slot.classList.add('gold-slot');

      slot.innerHTML = `
        <span class="inv-slot-num">${i + 1}</span>
        <div class="inv-ball-icon ball-${item.id}"></div>
        <div class="inv-slot-name">${item.shortName}</div>
        ${isEq ? '<span class="inv-equipped-tag">EQUIP</span>' : ''}
      `;

      slot.addEventListener('click', () => {
        equipBall(item.id);
      });
    } else {
      slot.innerHTML = `
        <span class="inv-slot-num">${i + 1}</span>
        <div class="inv-slot-name">EMPTY</div>
      `;
    }

    slotsWrap.appendChild(slot);
  }
}

function processSecretGoldChar(charKey) {
  if (!charKey || charKey.length !== 1 || !/^[a-zA-Z]$/.test(charKey)) return;
  secretKeyBuffer = (secretKeyBuffer + charKey.toUpperCase()).slice(-8);

  if (secretKeyBuffer.endsWith('GOLD')) {
    secretKeyBuffer = '';
    if (goldSecretUsedThisGame) {
      if (typeof showMessage === 'function') {
        showMessage('GOLD COMMAND ALREADY USED', '', 1400);
      }
      return;
    }

    const added = addBallToInventory('gold');
    if (added) {
      goldSecretUsedThisGame = true;
      equipBall('gold');
      if (typeof showMessage === 'function') {
        showMessage('★ SECRET: GOLDEN BALL GET!! ★', 'perfect-alert', 2200);
      }
    }
  }
}

// 隠しコマンド「GOLD」の検知（投球前かつ1ゲーム1回のみ有効）
function handleSecretCodeInput(e) {
  if (!canOpenInventory() || isInventoryOpen) return;
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  processSecretGoldChar(e.key);
}

// 外部互換ヘルパー
function handleSecretGoldKey(keyChar) {
  if (!canOpenInventory() || isInventoryOpen) return;
  processSecretGoldChar(keyChar);
}

// 黄金ボール投球時の強制ストライク発動処理（1回の衝撃波で一斉に吹き飛ばす）
function triggerGoldBallStrikeEffect() {
  pins.forEach((p, idx) => {
    if (!p.lifted && !p.knocked) {
      p.knocked = true;
      p.hitCooldown = 0.5; // 直後のボール接触による2重衝撃を防止
      const spreadX = (p.x === 0) ? ((idx % 2 === 0 ? 1 : -1) * 3.2) : (Math.sign(p.x) * (4.0 + Math.abs(p.x) * 2.8));
      p.vx = spreadX;
      p.vz = 13.5;
      p.vy = 1.1; // 高く跳ねすぎて時間差バウンド（第2波）になるのを防止
      p.fallDir = Math.atan2(p.vx, p.vz);
      p.fallVel = 8.5;
      p.spinVel = (idx % 2 === 0 ? 1 : -1) * 3.5;
    }
  });
}

var inventoryControlsInitialized = false;

function initInventoryControls() {
  if (inventoryControlsInitialized) return;
  inventoryControlsInitialized = true;

  const invBtn = document.getElementById('inventoryBtn');
  if (invBtn) {
    invBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      invBtn.blur();
      toggleInventoryModal();
    });
  }

  const closeInvBtn = document.getElementById('closeInventoryBtn');
  if (closeInvBtn) {
    closeInvBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeInvBtn.blur();
      closeInventoryModal();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen) return;
    if (typeof isPauseMenuOpen !== 'undefined' && isPauseMenuOpen) return;

    // インベントリ開閉（Iキー）
    if (e.code === 'KeyI' && !e.ctrlKey && !e.altKey && !e.repeat) {
      if (isInventoryOpen || canOpenInventory()) {
        e.preventDefault();
        toggleInventoryModal();
      }
      return;
    }

    // インベントリ開いている間の数字キー（1〜5）装備＆ESCで閉じる
    if (isInventoryOpen) {
      if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) closeInventoryModal();
        return;
      }
      if (e.code && e.code.startsWith('Digit')) {
        const slotIdx = Number(e.code.replace('Digit', '')) - 1;
        if (slotIdx >= 0 && slotIdx < MAX_INVENTORY_SLOTS) {
          e.preventDefault();
          equipInventorySlot(slotIdx);
        }
      }
      return;
    }

    // 隠しコマンド判定
    handleSecretCodeInput(e);
  });

  resetInventoryForNewGame();
}

initInventoryControls();

var isGiveUpModalOpen = false;
var giveUpAnimFrameId = null;
var wasGameGivenUp = false;

function updateGiveUpButtonState() {
  const giveUpBtn = document.getElementById('giveUpBtn');
  if (giveUpBtn) {
    giveUpBtn.disabled = gameOver || ball.rolling || isMachineBusy;
  }
  if (typeof updateInventoryButtonState === 'function') {
    updateInventoryButtonState();
  }
}

function stopGiveUpCountdown() {
  if (giveUpAnimFrameId !== null) {
    cancelAnimationFrame(giveUpAnimFrameId);
    giveUpAnimFrameId = null;
  }
}

function openGiveUpModal() {
  if (gameOver || ball.rolling || isMachineBusy || isGiveUpModalOpen) return;
  if (typeof closeInventoryModal === 'function') closeInventoryModal();

  const modal = document.getElementById('giveup-modal');
  const cancelBtn = document.getElementById('cancelGiveUpBtn');
  const confirmBtn = document.getElementById('confirmGiveUpBtn');
  if (!modal || !confirmBtn) return;

  stopGiveUpCountdown();
  isGiveUpModalOpen = true;

  const durationMs = 3000;
  const startTime = performance.now();

  if (cancelBtn) {
    cancelBtn.textContent = 'ゲームを続ける [ESC]';
  }
  confirmBtn.disabled = false;
  confirmBtn.style.setProperty('--giveup-progress', '100%');
  confirmBtn.textContent = '本当にギブアップする (3) [ENTER]';
  modal.classList.remove('hidden');

  function updateCountdown(now) {
    if (!isGiveUpModalOpen) return;

    const elapsed = now - startTime;
    const remainingMs = Math.max(0, durationMs - elapsed);
    const ratio = remainingMs / durationMs;
    const remainingSec = Math.ceil(remainingMs / 1000);

    confirmBtn.style.setProperty('--giveup-progress', `${(ratio * 100).toFixed(2)}%`);
    confirmBtn.textContent = `本当にギブアップする (${remainingSec}) [ENTER]`;

    if (remainingMs > 0) {
      giveUpAnimFrameId = requestAnimationFrame(updateCountdown);
    } else {
      giveUpAnimFrameId = null;
      closeGiveUpModal();
    }
  }

  giveUpAnimFrameId = requestAnimationFrame(updateCountdown);
}

function closeGiveUpModal() {
  stopGiveUpCountdown();
  isGiveUpModalOpen = false;
  const modal = document.getElementById('giveup-modal');
  if (modal) modal.classList.add('hidden');
}

function executeGiveUp() {
  if (gameOver) return;
  closeGiveUpModal();

  wasGameGivenUp = true;
  gameOver = true;
  isTimingTurn = false;
  updateGiveUpButtonState();

  const finalScore = (typeof updateScoreboard === 'function') ? updateScoreboard() : 0;
  if (typeof showMessage === 'function') {
    showMessage('GIVE UP...', 'split-alert', 1400);
  }
  if (typeof showGameFinishModal === 'function') {
    showGameFinishModal(finalScore);
  }
}

var pendingPauseConfirmType = null; // 'reset' | 'home' | null

function openPauseConfirm(type) {
  const confirmBox = document.getElementById('pause-confirm-overlay');
  const badgeEl = document.getElementById('pause-confirm-badge');
  const titleEl = document.getElementById('pause-confirm-title');
  const descEl = document.getElementById('pause-confirm-desc');
  const cancelBtn = document.getElementById('pauseConfirmCancelBtn');
  const okBtn = document.getElementById('pauseConfirmOkBtn');

  if (!confirmBox || !titleEl || !descEl || !okBtn) return;

  pendingPauseConfirmType = type;
  okBtn.classList.remove('confirm-reset', 'confirm-home');

  if (cancelBtn) {
    cancelBtn.textContent = 'ゲームに戻る [ESC]';
  }

  if (type === 'reset') {
    if (badgeEl) badgeEl.textContent = 'CONFIRM RESET';
    titleEl.textContent = '本当にリセットしますか？';
    descEl.innerHTML = '現在のフレームとスコアが破棄され、<br>1フレーム目から新しくやり直します。';
    okBtn.textContent = 'リセットする [ENTER]';
    okBtn.style.background = 'linear-gradient(90deg, #0284c7, #38bdf8)';
    okBtn.style.color = '#ffffff';
    okBtn.classList.add('confirm-reset');
  } else if (type === 'home') {
    if (badgeEl) badgeEl.textContent = 'CONFIRM EXIT';
    titleEl.textContent = 'ホームに戻りますか？';
    descEl.innerHTML = '現在のゲームは終了となり、<br>ここまでの途中経過は保存されません。';
    okBtn.textContent = 'ホームへ戻る [ENTER]';
    okBtn.style.background = 'linear-gradient(90deg, #d97706, #f59e0b)';
    okBtn.style.color = '#090d16';
    okBtn.classList.add('confirm-home');
  }

  confirmBox.classList.remove('hidden');
  confirmBox.style.display = 'flex';
}

function closePauseConfirm() {
  pendingPauseConfirmType = null;
  const confirmBox = document.getElementById('pause-confirm-overlay');
  if (confirmBox) {
    confirmBox.classList.add('hidden');
    confirmBox.style.display = 'none';
  }
}

function executeConfirmedPauseAction() {
  const actionType = pendingPauseConfirmType;
  if (!actionType) return;

  if (typeof closePauseMenu === 'function') {
    closePauseMenu();
  }

  if (actionType === 'reset') {
    if (typeof playRestartTransition === 'function') {
      playRestartTransition(() => {
        if (typeof fullReset === 'function') fullReset();
        if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
      });
    } else if (typeof fullReset === 'function') {
      fullReset();
      if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
    }
  } else if (actionType === 'home') {
    if (typeof playCornerTransition === 'function') {
      playCornerTransition(() => {
        if (typeof fullReset === 'function') fullReset();
        if (typeof openHomeScreen === 'function') openHomeScreen();
        if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
      }, 'toHome');
    } else {
      if (typeof fullReset === 'function') fullReset();
      if (typeof openHomeScreen === 'function') openHomeScreen();
      if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
    }
  }
}

function updatePauseButtonState() {
  const pauseBtn = document.getElementById('pauseToggleBtn');
  if (!pauseBtn) return;

  const homeActive = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  pauseBtn.style.display = homeActive ? 'none' : 'flex';

  const isFinished = (typeof gameOver !== 'undefined' && gameOver);
  pauseBtn.disabled = isFinished;
  pauseBtn.style.opacity = isFinished ? '0.45' : '1';
  pauseBtn.style.cursor = isFinished ? 'not-allowed' : 'pointer';

  const pauseGiveUpBtn = document.getElementById('pauseGiveUpBtn');
  if (pauseGiveUpBtn) {
    const busy = (typeof ball !== 'undefined' && ball.rolling)
      || (typeof isMachineBusy !== 'undefined' && isMachineBusy)
      || (typeof isReplaying !== 'undefined' && isReplaying);
    pauseGiveUpBtn.disabled = isFinished || busy;
  }
}

function injectPauseUI() {
  // 1. 左上ポーズボタン（REPLAYバッジ top:96px と被らないよう top:62px に配置）
  if (!document.getElementById('pauseToggleBtn')) {
    const pauseBtn = document.createElement('button');
    pauseBtn.id = 'pauseToggleBtn';
    pauseBtn.type = 'button';
    pauseBtn.title = 'ポーズメニューを開く [ESC]';
    pauseBtn.innerHTML = '<span style="color:#00ffcc;font-size:10px;">❚❚</span> PAUSE [ESC]';

    Object.assign(pauseBtn.style, {
      position: 'fixed',
      top: '62px',
      left: '18px',
      zIndex: '30',
      pointerEvents: 'auto',
      display: 'flex',
      alignItems: 'center',
      gap: '7px',
      background: 'rgba(15, 23, 42, 0.92)',
      color: '#e2e8f0',
      border: '1.5px solid #38bdf8',
      borderRadius: '20px',
      padding: '6px 14px',
      fontSize: '11px',
      fontWeight: '900',
      letterSpacing: '1.5px',
      cursor: 'pointer',
      boxShadow: '0 3px 10px rgba(0, 0, 0, 0.55)'
    });

    pauseBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      pauseBtn.blur();
      if (typeof togglePauseMenu === 'function') {
        togglePauseMenu();
      }
    }, true);

            document.body.appendChild(pauseBtn);
  }

  // 2. ポーズモーダル＆確認ダイアログ
  if (!document.getElementById('pause-modal')) {
    const modal = document.createElement('div');
    modal.id = 'pause-modal';
    modal.className = 'hidden';
    Object.assign(modal.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '45',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 7, 15, 0.82)',
      backdropFilter: 'blur(5px)'
    });

    modal.innerHTML = `
      <div class="pause-card" style="width:90%;max-width:360px;background:linear-gradient(155deg,rgba(30,41,59,0.98),rgba(15,23,42,0.98));border:2px solid #00d2ff;box-shadow:0 0 32px rgba(0,210,255,0.45);border-radius:16px;padding:22px 24px;text-align:center;">
        <div class="pause-badge" style="display:inline-block;font-size:10px;font-weight:900;letter-spacing:2px;color:#00ffcc;background:rgba(0,255,204,0.12);border:1px solid rgba(0,255,204,0.45);padding:3px 14px;border-radius:999px;margin-bottom:8px;">GAME PAUSED</div>
        <h3 style="margin:0 0 4px 0;font-size:21px;letter-spacing:2.5px;color:#ffffff;">PAUSE MENU</h3>
        <p class="pause-sub" style="margin:0 0 18px 0;font-size:11.5px;color:#94a3b8;">ゲームメニュー</p>
        <div class="pause-actions-list" id="pause-actions-list" style="display:flex;flex-direction:column;gap:11px;">
          <button id="resumeGameBtn" type="button" style="width:100%;padding:11px 16px;font-size:13.5px;font-weight:900;border-radius:12px;background:linear-gradient(90deg,#00d2ff,#00ffcc);color:#06101f;">ゲームに戻る [ESC]</button>
          <button id="pauseBackHomeBtn" type="button" style="width:100%;padding:11px 16px;font-size:13.5px;font-weight:900;border-radius:12px;background:#334155;color:#f8fafc;border:1.5px solid #64748b;">ホームに戻る（ゲーム終了） [BS]</button>
        </div>
      </div>
    `;

    // ポーズ枠（.pause-card）内の右下に「軽量化モード」トグルスイッチを配置
    const pauseCard = modal.querySelector('.pause-card');
    if (pauseCard) {
      const liteToggleWrap = document.createElement('div');
      liteToggleWrap.className = 'pause-lite-footer';

      const liteToggleBtn = document.createElement('button');
      liteToggleBtn.id = 'liteModeToggleBtn';
      liteToggleBtn.type = 'button';
      liteToggleBtn.title = '軽量化モードのON/OFFを切り替え';
      liteToggleBtn.innerHTML = `
        <span class="lite-label">⚡ 軽量化モード</span>
        <span class="lite-switch-track"><span class="lite-switch-thumb"></span></span>
      `;
      liteToggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        liteToggleBtn.blur();
        if (typeof toggleLiteMode === 'function') {
          toggleLiteMode();
        }
      });

      liteToggleWrap.appendChild(liteToggleBtn);
      pauseCard.appendChild(liteToggleWrap);
    }

    document.body.appendChild(modal);

    const confirmOverlay = document.createElement('div');
    confirmOverlay.id = 'pause-confirm-overlay';
    confirmOverlay.className = 'hidden';
    Object.assign(confirmOverlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '50',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(5, 10, 25, 0.72)',
      backdropFilter: 'blur(4px)'
    });

    confirmOverlay.innerHTML = `
      <div class="pause-confirm-card" style="width:88%;max-width:360px;background:linear-gradient(155deg,#1e293b,#0f172a);border:2px solid #ffdd00;box-shadow:0 0 32px rgba(255,221,0,0.4);border-radius:16px;padding:22px 24px;text-align:center;">
        <div class="pause-confirm-badge" id="pause-confirm-badge" style="display:inline-block;font-size:10px;font-weight:900;letter-spacing:1.8px;color:#ffdd00;background:rgba(255,221,0,0.14);border:1px solid rgba(255,221,0,0.5);padding:2px 12px;border-radius:999px;margin-bottom:8px;">CONFIRM</div>
        <h4 id="pause-confirm-title" style="margin:0 0 8px 0;font-size:18.5px;color:#ffffff;">本当に実行しますか？</h4>
        <p id="pause-confirm-desc" style="margin:0 0 18px 0;font-size:12.5px;line-height:1.55;color:#cbd5e1;"></p>
        <div class="pause-confirm-actions" style="display:flex;justify-content:center;gap:10px;">
          <button id="pauseConfirmCancelBtn" type="button" style="flex:1;padding:10px 12px;font-size:12.5px;font-weight:900;border-radius:10px;background:#334155;color:#f8fafc;">ゲームに戻る [ESC]</button>
          <button id="pauseConfirmOkBtn" type="button" style="flex:1;padding:10px 12px;font-size:12.5px;font-weight:900;border-radius:10px;">確定 [ENTER]</button>
        </div>
      </div>
    `;
    document.body.appendChild(confirmOverlay);

    const actionsList = document.getElementById('pause-actions-list');
    const backHomeBtn = document.getElementById('pauseBackHomeBtn');

    if (actionsList && backHomeBtn) {
      const pauseResetBtn = document.createElement('button');
      pauseResetBtn.id = 'pauseResetBtn';
      pauseResetBtn.type = 'button';
      pauseResetBtn.textContent = 'リセット [R]';
      Object.assign(pauseResetBtn.style, {
        width: '100%',
        padding: '11px 16px',
        fontSize: '13.5px',
        fontWeight: '900',
        borderRadius: '12px',
        background: '#1e293b',
        color: '#38bdf8',
        border: '1.5px solid #38bdf8'
      });
      pauseResetBtn.addEventListener('click', () => {
        pauseResetBtn.blur();
        if (typeof openPauseConfirm === 'function') openPauseConfirm('reset');
      });
      actionsList.insertBefore(pauseResetBtn, backHomeBtn);

      const pauseGiveUpBtn = document.createElement('button');
      pauseGiveUpBtn.id = 'pauseGiveUpBtn';
      pauseGiveUpBtn.type = 'button';
      pauseGiveUpBtn.textContent = 'ギブアップ [G]';
      Object.assign(pauseGiveUpBtn.style, {
        width: '100%',
        padding: '11px 16px',
        fontSize: '13.5px',
        fontWeight: '900',
        borderRadius: '12px',
        background: '#be123c',
        color: '#ffffff',
        border: '1.5px solid #fb7185'
      });
      pauseGiveUpBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pauseGiveUpBtn.blur();
        if (typeof closePauseMenu === 'function') closePauseMenu();
        if (typeof openGiveUpModal === 'function') openGiveUpModal();
      });
      actionsList.insertBefore(pauseGiveUpBtn, backHomeBtn);
    }

    const resumeBtn = document.getElementById('resumeGameBtn');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        resumeBtn.blur();
        if (typeof closePauseMenu === 'function') closePauseMenu();
      });
    }

    if (backHomeBtn) {
      backHomeBtn.addEventListener('click', () => {
        backHomeBtn.blur();
        if (typeof openPauseConfirm === 'function') openPauseConfirm('home');
      });
    }

    const confirmCancelBtn = document.getElementById('pauseConfirmCancelBtn');
    if (confirmCancelBtn) {
      confirmCancelBtn.addEventListener('click', () => {
        confirmCancelBtn.blur();
        if (typeof closePauseConfirm === 'function') closePauseConfirm();
        if (typeof closePauseMenu === 'function') closePauseMenu();
      });
    }

    const confirmOkBtn = document.getElementById('pauseConfirmOkBtn');
    if (confirmOkBtn) {
      confirmOkBtn.addEventListener('click', () => {
        confirmOkBtn.blur();
        if (typeof executeConfirmedPauseAction === 'function') executeConfirmedPauseAction();
      });
    }

    confirmOverlay.addEventListener('click', (e) => {
      if (e.target === confirmOverlay) {
        if (typeof closePauseConfirm === 'function') closePauseConfirm();
        if (typeof closePauseMenu === 'function') closePauseMenu();
      }
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal && typeof closePauseMenu === 'function') {
        closePauseMenu();
      }
    });
  }
}

var isPauseMenuOpen = false;

function canOpenPauseMenu() {
  if (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen) return false;
  if (typeof gameOver !== 'undefined' && gameOver) return false;
  if (typeof isTransitioning !== 'undefined' && isTransitioning) return false;

  const resultModal = document.getElementById('result-modal');
  if (resultModal && !resultModal.classList.contains('hidden')) return false;
  const invModal = document.getElementById('inventory-modal');
  if (invModal && !invModal.classList.contains('hidden')) return false;
  const giveupModal = document.getElementById('giveup-modal');
  if (giveupModal && !giveupModal.classList.contains('hidden')) return false;

  return true;
}

function openPauseMenu() {
  if (!canOpenPauseMenu() || isPauseMenuOpen) return;
  const modal = document.getElementById('pause-modal');
  if (!modal) return;

  if (typeof closePauseConfirm === 'function') closePauseConfirm();
  isPauseMenuOpen = true;

  if (typeof isTimingTurn !== 'undefined' && isTimingTurn) {
    isTimingTurn = false;
  }

  if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
  modal.classList.remove('hidden');
  modal.style.display = 'flex';
}

function closePauseMenu() {
  if (!isPauseMenuOpen) return;
  if (typeof closePauseConfirm === 'function') closePauseConfirm();

  const modal = document.getElementById('pause-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
  isPauseMenuOpen = false;

  const homeActive = (typeof isHomeScreenOpen !== 'undefined' && isHomeScreenOpen);
  const transActive = (typeof isTransitioning !== 'undefined' && isTransitioning);
  if (typeof gameOver !== 'undefined' && !gameOver && !homeActive && !transActive && typeof turnStartTime !== 'undefined') {
  const elapsedMs = (typeof currentTurnElapsed !== 'undefined' ? currentTurnElapsed : 0) * 1000;
    turnStartTime = performance.now() - elapsedMs;
    if (typeof isTimingTurn !== 'undefined') isTimingTurn = true;
  }

  if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
}

function togglePauseMenu() {
  if (isPauseMenuOpen) closePauseMenu();
  else openPauseMenu();
}

function hookPauseLifecycle() {
  if (typeof window.canUseAimSystem === 'function') {
    const orig = window.canUseAimSystem;
    window.canUseAimSystem = function() {
      return isPauseMenuOpen ? false : orig.apply(this, arguments);
    };
  }

  // スコアボードや REPLAY [R] と全く同じタイミングで表示を切り替える
  if (typeof window.syncGameHUDVisibility === 'function') {
    const origSyncHUD = window.syncGameHUDVisibility;
    window.syncGameHUDVisibility = function(visible) {
      origSyncHUD.apply(this, arguments);
      if (typeof updatePauseButtonState === 'function') {
        updatePauseButtonState();
      }
    };
  }

  if (typeof window.openHomeScreen === 'function') {
    const origOpenHome = window.openHomeScreen;
    window.openHomeScreen = function() {
      closePauseMenu();
      origOpenHome.apply(this, arguments);
      if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
    };
  }

  if (typeof window.updateGiveUpButtonState === 'function') {
    const origUpdateGiveUp = window.updateGiveUpButtonState;
    window.updateGiveUpButtonState = function() {
      origUpdateGiveUp.apply(this, arguments);
      if (typeof updatePauseButtonState === 'function') updatePauseButtonState();
    };
  }

  if (typeof window.updateAimHUD === 'function') {
    const origUpdateAimHUD = window.updateAimHUD;
    window.updateAimHUD = function() {
      origUpdateAimHUD.apply(this, arguments);
      const subEl = document.getElementById('aim-sub');
      if (subEl && subEl.textContent.includes('BS で戻る')) {
        subEl.textContent = subEl.textContent.replace('BS で戻る', 'BS で戻る ／ ESC でポーズ');
      }
    };
  }
}

function initPauseSystem() {
  if (typeof injectPauseUI === 'function') injectPauseUI();
  hookPauseLifecycle();
  if (typeof updatePauseButtonState === 'function') updatePauseButtonState();

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;

    // 確認ダイアログ表示中（ゲームに戻る＝ESC / 確定＝ENTER）
    if (typeof pendingPauseConfirmType !== 'undefined' && pendingPauseConfirmType !== null) {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof closePauseConfirm === 'function') closePauseConfirm();
        closePauseMenu();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof executeConfirmedPauseAction === 'function') executeConfirmedPauseAction();
      }
      return;
    }

    // ポーズメニュー表示中のキー操作（ESC:ゲームに戻る / R:リセット / G:ギブアップ / BS:ホームへ戻る）
    if (isPauseMenuOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePauseMenu();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof openPauseConfirm === 'function') openPauseConfirm('reset');
        return;
      }
      if (e.code === 'KeyG') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const pauseGiveUpBtn = document.getElementById('pauseGiveUpBtn');
        if (pauseGiveUpBtn && !pauseGiveUpBtn.disabled) {
          pauseGiveUpBtn.click();
        }
        return;
      }
      if (e.code === 'Backspace') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof openPauseConfirm === 'function') openPauseConfirm('home');
        return;
      }
      return;
    }

    if (e.code !== 'Escape') return;

    const invModal = document.getElementById('inventory-modal');
    if (invModal && !invModal.classList.contains('hidden')) return;
    const giveupModal = document.getElementById('giveup-modal');
    if (giveupModal && !giveupModal.classList.contains('hidden')) return;
    const rankModal = document.getElementById('ranking-modal');
    if (rankModal && !rankModal.classList.contains('hidden')) return;

    if (canOpenPauseMenu()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openPauseMenu();
    }
  }, true);
}

function syncLiteModeButtonsUI() {
  const lite = (typeof isLiteMode !== 'undefined' && isLiteMode);
  const liteBtn = document.getElementById('liteModeToggleBtn');
  if (liteBtn) {
    liteBtn.classList.toggle('active', lite);
  }
}

initPauseSystem();
syncLiteModeButtonsUI();
