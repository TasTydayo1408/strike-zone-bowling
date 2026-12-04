// これは"screens.js"です

var isTransitioning = false;

function lockInputsDuringTransition(locked) {
  isTransitioning = Boolean(locked);
  if (isTransitioning) {
    if (typeof keysPressed !== 'undefined') {
      keysPressed = {};
    }
    if (typeof setBallCamHeld === 'function') {
      setBallCamHeld(false);
    }
    const aimHud = document.getElementById('aim-hud');
    if (aimHud) {
      aimHud.classList.add('hidden');
    }
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  } else {
    // ローディング完了後にターンタイマーを0から開始し、エイムUIを再同期
    if (typeof isHomeScreenOpen !== 'undefined' && !isHomeScreenOpen) {
      if (typeof startTurnTimer === 'function') startTurnTimer();
      if (typeof updateAimHUD === 'function') updateAimHUD();
    }
  }
}

// ローディング中のあらゆるキーボード操作・ボタン操作を最優先で完全ブロック
(function installTransitionInputBlocker() {
  const blockIfTransitioning = (e) => {
    if (!isTransitioning) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  window.addEventListener('keydown', blockIfTransitioning, true);
  window.addEventListener('keyup', blockIfTransitioning, true);
  window.addEventListener('keypress', blockIfTransitioning, true);
  document.addEventListener('click', blockIfTransitioning, true);
  document.addEventListener('mousedown', blockIfTransitioning, true);
  document.addEventListener('touchstart', blockIfTransitioning, { capture: true, passive: false });
})();

// リスタート用（中央プログレスバー）
function playRestartTransition(onMidpointReset) {
  if (isTransitioning) return;
  const overlay = document.getElementById('screen-transition-overlay');
  const fillEl = document.getElementById('loading-bar-fill');
  const pctEl = document.getElementById('loading-percent');

  if (!overlay || !fillEl || !pctEl) {
    if (onMidpointReset) onMidpointReset();
    return;
  }

  lockInputsDuringTransition(true);
  fillEl.style.width = '0%';
  pctEl.textContent = '0%';
  overlay.classList.remove('show-loader', 'show-corner-loader');
  overlay.classList.add('active');

  setTimeout(() => {
    if (onMidpointReset) onMidpointReset();
    overlay.classList.add('show-loader');

    const loadDuration = 1500;
    const startTime = performance.now();

    function updateLoader(now) {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / loadDuration);
      const pct = Math.floor(ratio * 100);

      fillEl.style.width = `${pct}%`;
      pctEl.textContent = `${pct}%`;

      if (ratio < 1) {
        requestAnimationFrame(updateLoader);
      } else {
        setTimeout(() => {
          overlay.classList.remove('show-loader', 'active');
          lockInputsDuringTransition(false);
        }, 180);
      }
    }

    requestAnimationFrame(updateLoader);
  }, 700);
}

// ホーム画面 ↔ プレイ画面 共通（左下スピナー＆ステータス表示）
function playCornerTransition(onReadyScreen, direction = 'toGame') {
  if (isTransitioning) return;
  const overlay = document.getElementById('screen-transition-overlay');
  const pctEl = document.getElementById('corner-loading-percent');
  const subEl = document.getElementById('corner-loading-sub');

  if (!overlay || !pctEl) {
    if (onReadyScreen) onReadyScreen();
    return;
  }

  const messages = (direction === 'toHome')
    ? Array.of('RETURNING TO LOBBY...', 'UPDATING RECORDS...', 'WELCOME BACK!')
    : Array.of('WAXING 40FT OIL PATTERN...', 'SETTING 10 PINS...', 'READY TO BOWL!');

  lockInputsDuringTransition(true);
  pctEl.textContent = '0%';
  if (subEl) subEl.textContent = messages.at(0);
  overlay.classList.remove('show-loader', 'show-corner-loader');
  overlay.classList.add('active');

  setTimeout(() => {
    if (onReadyScreen) onReadyScreen();
    overlay.classList.add('show-corner-loader');

    const loadDuration = 1650;
    const startTime = performance.now();

    function updateCornerLoader(now) {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / loadDuration);
      const pct = Math.floor(ratio * 100);

      pctEl.textContent = `${pct}%`;
      if (subEl) {
        if (pct < 35) subEl.textContent = messages.at(0);
        else if (pct < 75) subEl.textContent = messages.at(1);
        else subEl.textContent = messages.at(2);
      }

      if (ratio < 1) {
        requestAnimationFrame(updateCornerLoader);
      } else {
        setTimeout(() => {
          overlay.classList.remove('show-corner-loader', 'active');
          lockInputsDuringTransition(false);
        }, 240);
      }
    }

    requestAnimationFrame(updateCornerLoader);
  }, 650);
}

// 既存の呼び出し互換用
function playHomeToGameTransition(onReadyGame) {
  playCornerTransition(onReadyGame, 'toGame');
}

(function initStartupLoader() {
  const overlay = document.getElementById('startup-loader-overlay');
  const pctEl = document.getElementById('startup-loader-pct');
  const subEl = document.getElementById('startup-loader-sub');
  const homeOverlay = document.getElementById('home-overlay');

  const finishLoading = () => {
    isTransitioning = false;
    if (overlay) {
      overlay.classList.add('fade-out');
      setTimeout(() => {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 560);
    }
    if (typeof openHomeScreen === 'function') {
      try { openHomeScreen(); } catch (e) { console.error(e); }
    }
  };

  if (!overlay) {
    finishLoading();
    return;
  }

  isTransitioning = true;
  if (homeOverlay) homeOverlay.classList.add('hidden');

  const durationMs = 1500;
  const startTime = performance.now();

  function tick(now) {
    const elapsed = now - startTime;
    const ratio = Math.min(1, elapsed / durationMs);
    const pct = Math.floor(ratio * 100);

    if (pctEl) pctEl.textContent = `${pct}%`;
    if (subEl) {
      if (pct < 40) subEl.textContent = 'PREPARING 60FT LANE...';
      else if (pct < 80) subEl.textContent = 'SETTING UP PINS...';
      else subEl.textContent = 'READY!';
    }

    if (ratio < 1) {
      requestAnimationFrame(tick);
    } else {
      if (pctEl) pctEl.textContent = '100%';
      setTimeout(finishLoading, 200);
    }
  }

  requestAnimationFrame(tick);
})();

const GUIDE_TAB_LIST = Array.of('steps', 'keys', 'tips');

function renderGuideModalContent() {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;

  modal.innerHTML = `
    <div class="guide-card">
      <div class="guide-header">
        <span class="guide-top-badge">MANUAL &amp; CONTROLS</span>
        <h3>HOW TO PLAY</h3>
      </div>

      <div class="guide-tabs" role="tablist">
        <button type="button" class="guide-tab active" data-guide-tab="steps">① 投球ステップ</button>
        <button type="button" class="guide-tab" data-guide-tab="keys">② キー操作一覧</button>
        <button type="button" class="guide-tab" data-guide-tab="tips">③ レーン攻略＆機能</button>
      </div>

      <div class="guide-panel active" id="guide-panel-steps">
        <div class="guide-step-cards">
          <div class="g-step-card">
            <span class="g-step-num">STEP 1</span>
            <div class="g-step-body">
              <strong>立ち位置の決定</strong>
              <p><kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> で左右の位置を調整し、<kbd>SPACE</kbd> / <kbd>ENTER</kbd> で確定します。</p>
            </div>
          </div>
          <div class="g-step-card">
            <span class="g-step-num">STEP 2</span>
            <div class="g-step-body">
              <strong>投球角度の決定</strong>
              <p>レーン上のシアン色の点線ガイドを見ながらコースを決め、<kbd>SPACE</kbd> / <kbd>ENTER</kbd> で確定します。</p>
            </div>
          </div>
          <div class="g-step-card">
            <span class="g-step-num">STEP 3</span>
            <div class="g-step-body">
              <strong>回転方向（フック角）の設定</strong>
              <p>ダイヤルと黄色矢印で左フック・ストレート・右フック（最大±90°）を設定します。<br><span class="g-warn-note">※この手順を決定すると前の手順には戻れません</span></p>
            </div>
          </div>
          <div class="g-step-card">
            <span class="g-step-num">STEP 4</span>
            <div class="g-step-body">
              <strong>投げる強さ（POWER）</strong>
              <p>上下するゲージをタイミングよく <kbd>SPACE</kbd> / <kbd>ENTER</kbd> で止めて球速（15〜40km/h）を決定！</p>
            </div>
          </div>
          <div class="g-step-card">
            <span class="g-step-num">STEP 5</span>
            <div class="g-step-body">
              <strong>回転の速さ（SPIN）＆投球</strong>
              <p>回転ゲージを <kbd>SPACE</kbd> / <kbd>ENTER</kbd> で止めた瞬間に投球！高いほどドライゾーンで鋭く曲がります。</p>
            </div>
          </div>
        </div>
      </div>

      <div class="guide-panel" id="guide-panel-keys">
        <div class="guide-block">
          <h4>■ 投球・エイム調整・カメラ</h4>
          <div class="guide-key-grid">
            <div><kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> <span>左右調整</span></div>
            <div><kbd>SPACE</kbd> / <kbd>ENTER</kbd> <span>決定・ゲージ停止</span></div>
            <div><kbd>Ctrl</kbd> + 移動 <span>高速調整（2.4倍）</span></div>
            <div><kbd>Shift</kbd> + 移動 <span>超精密調整（0.25倍）</span></div>
            <div><kbd>BS</kbd> <span>1つ前の手順へ戻る（STEP 1〜2）</span></div>
            <div><kbd>C</kbd>（長押し） <span>ボール視点カメラ切替</span></div>
            <div><kbd>I</kbd> <span>ボールバッグ開閉</span></div>
          </div>
        </div>

        <div class="guide-block">
          <h4>■ リプレイ・演出スキップ</h4>
          <div class="guide-key-grid">
            <div><kbd>R</kbd> <span>等速リプレイ予約（単発）</span></div>
            <div><kbd>R</kbd>（等速再生中） <span>スローリプレイ追加</span></div>
            <div><kbd>Shift</kbd> + <kbd>R</kbd> <span>常時リプレイ切替（1回→スロー→OFF）</span></div>
            <div><kbd>SPACE</kbd> / <kbd>ENTER</kbd> <span>リプレイ・マシン早送り</span></div>
          </div>
        </div>

        <div class="guide-block">
          <h4>■ ポーズ・リザルト・確認画面</h4>
          <div class="guide-key-grid">
            <div><kbd>ESC</kbd> <span>ポーズ開閉 ／ ゲームに戻る</span></div>
            <div><kbd>R</kbd>（ポーズ中） <span>リセット確認へ</span></div>
            <div><kbd>G</kbd>（ポーズ中） <span>ギブアップ確認へ</span></div>
            <div><kbd>BS</kbd>（ポーズ・リザルト） <span>ホームへ戻る</span></div>
            <div><kbd>ENTER</kbd>（確認画面） <span>実行を確定</span></div>
            <div><kbd>SPACE</kbd> / <kbd>ENTER</kbd>（リザルト） <span>もう一度プレイ</span></div>
          </div>
        </div>
      </div>

      <div class="guide-panel" id="guide-panel-tips">
        <div class="guide-block">
          <h4>■ プロ60ft ハウスショット物理</h4>
          <ul class="guide-tips-list">
            <li><strong>手前40ft（オイルゾーン）</strong>：摩擦が少なくボールが直進しやすいエリアです。</li>
            <li><strong>奥20ft（ドライゾーン）</strong>：オイルが切れて摩擦が急上昇し、設定した回転方向へ大きく曲がります。</li>
            <li><strong>ガター付近（ドライエッジ）</strong>：レーン両端はオイルが薄く、外に出すぎたボールが内側へ戻りやすくなっています。</li>
          </ul>
        </div>

        <div class="guide-block">
          <h4>■ カメラ・リプレイ・スコア機能</h4>
          <ul class="guide-tips-list">
            <li><strong>ボール視点カメラ [C]</strong>：<kbd>C</kbd> キーまたは左下の「BALL CAM」ボタンを長押ししている間、ボールを追従するローアングル視点に切り替わります（ピン手前で停止）。</li>
            <li><strong>自動ハイライトリプレイ</strong>：ストライク時は「等速 → スロー」の2段階、スペア時は「等速」で自動再生されます。</li>
            <li><strong>リプレイ予約 [R]</strong>：通常投球前に <kbd>R</kbd> で等速リプレイを予約でき、さらに等速再生中に <kbd>R</kbd> を押すとスロー再生を追加できます。</li>
            <li><strong>詳細アナリティクス</strong>：ゲーム終了後のリザルト画面では、フレーム別推移グラフや1〜10番ピンの残り回数統計を確認できます。</li>
          </ul>
        </div>
      </div>

      <div class="guide-footer">
        <button id="closeGuideBtn" type="button">閉じる [ESC]</button>
      </div>
    </div>
  `;
}

function selectGuideTab(tabName) {
  const tabs = document.querySelectorAll('#guide-modal .guide-tab');
  const panels = document.querySelectorAll('#guide-modal .guide-panel');
  tabs.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.guideTab === tabName);
  });
  panels.forEach(panel => {
    const isTarget = panel.id === `guide-panel-${tabName}`;
    panel.classList.toggle('active', isTarget);
    if (isTarget) panel.scrollTop = 0;
  });
}

function moveGuideTab(delta) {
  const activeTab = document.querySelector('#guide-modal .guide-tab.active');
  const currentKey = activeTab ? activeTab.dataset.guideTab : 'steps';
  const idx = GUIDE_TAB_LIST.indexOf(currentKey);
  const nextIdx = (idx + delta + GUIDE_TAB_LIST.length) % GUIDE_TAB_LIST.length;
  selectGuideTab(GUIDE_TAB_LIST.at(nextIdx));
}

function initGuideSystem() {
  renderGuideModalContent();

  const modal = document.getElementById('guide-modal');
  if (!modal) return;

  modal.querySelectorAll('.guide-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.blur();
      selectGuideTab(btn.dataset.guideTab);
    });
  });

  const closeBtn = document.getElementById('closeGuideBtn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      closeBtn.blur();
      if (typeof closeGuideModal === 'function') closeGuideModal();
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal && typeof closeGuideModal === 'function') {
      closeGuideModal();
    }
  });

  if (typeof window.openGuideModal === 'function') {
    const origOpen = window.openGuideModal;
    window.openGuideModal = function() {
      origOpen.apply(this, arguments);
      selectGuideTab('steps');
    };
  }

  window.addEventListener('keydown', (e) => {
    if (typeof isGuideModalOpen === 'undefined' || !isGuideModalOpen) return;
    if (e.repeat) return;

    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveGuideTab(1);
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveGuideTab(-1);
    } else if (e.code === 'Digit1') {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectGuideTab('steps');
    } else if (e.code === 'Digit2') {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectGuideTab('keys');
    } else if (e.code === 'Digit3') {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectGuideTab('tips');
    } else if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (typeof closeGuideModal === 'function') closeGuideModal();
    }
  }, true);
}

initGuideSystem();

const RANKING_STORAGE_KEY = 'bowling_3d_ranking_v1';
const MAX_RANKING_ENTRIES = 10;

var isRankingModalOpen = false;
var lastRankInPosition = null;
var recordSavedThisGame = false;

function getRankTitleForScore(score) {
  if (score === 300) return '👑 GOD';
  if (score >= 200) return 'S ★ PRO';
  if (score >= 150) return 'A ★ GREAT';
  if (score >= 100) return 'B ★ GOOD';
  return 'C';
}

function formatRankingDate(timestamp) {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${day} ${hh}:${mm}`;
}

function loadRankingList() {
  try {
    const raw = localStorage.getItem(RANKING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(item => ({
      score: Number(item.score) || 0,
      strikes: Number(item.strikes) || 0,
      spares: Number(item.spares) || 0,
      rank: String(item.rank || getRankTitleForScore(Number(item.score) || 0)),
      date: Number(item.date) || Date.now()
    }));
  } catch (e) {
    return [];
  }
}

function saveRankingList(list) {
  try {
    localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    // ストレージ容量制限時は無視
  }
}

function clearRankingList() {
  lastRankInPosition = null;
  try {
    localStorage.removeItem(RANKING_STORAGE_KEY);
  } catch (e) {
    // 無視
  }
  renderRankingTable();
}

function recordScoreToRanking(finalScore, strikeCount, spareCount) {
  const list = loadRankingList();
  const entry = {
    score: Number(finalScore) || 0,
    strikes: Number(strikeCount) || 0,
    spares: Number(spareCount) || 0,
    rank: getRankTitleForScore(Number(finalScore) || 0),
    date: Date.now()
  };

  list.push(entry);
  list.sort((a, b) => (b.score - a.score) || (b.date - a.date));

  const trimmed = list.slice(0, MAX_RANKING_ENTRIES);
  saveRankingList(trimmed);

  const posIndex = trimmed.findIndex(item => item === entry);
  lastRankInPosition = posIndex !== -1 ? posIndex + 1 : null;
  return lastRankInPosition;
}

function renderRankingTable() {
  const tbody = document.getElementById('ranking-tbody');
  const emptyEl = document.getElementById('ranking-empty-msg');
  if (!tbody) return;

  const list = loadRankingList();
  tbody.innerHTML = '';

  if (list.length === 0) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');

  list.forEach((item, idx) => {
    const rankNum = idx + 1;
    const tr = document.createElement('tr');
    if (rankNum === 1) tr.classList.add('rank-top-1');
    else if (rankNum === 2) tr.classList.add('rank-top-2');
    else if (rankNum === 3) tr.classList.add('rank-top-3');

    if (item.score === 300) tr.classList.add('rank-perfect-row');

    const medal = rankNum === 1 ? '🥇' : rankNum === 2 ? '🥈' : rankNum === 3 ? '🥉' : `${rankNum}`;

    tr.innerHTML = `
      <td class="rk-pos">${medal}</td>
      <td class="rk-score">${item.score}</td>
      <td class="rk-grade">${item.rank}</td>
      <td class="rk-stat">${item.strikes} / ${item.spares}</td>
      <td class="rk-date">${formatRankingDate(item.date)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function openRankingModal() {
  const modal = document.getElementById('ranking-modal');
  if (!modal) return;
  isRankingModalOpen = true;
  renderRankingTable();
  modal.classList.remove('hidden');
}

function closeRankingModal() {
  const modal = document.getElementById('ranking-modal');
  if (!modal) return;
  isRankingModalOpen = false;
  modal.classList.add('hidden');
}

function injectRankingUI() {
  const homeOverlay = document.getElementById('home-overlay');
  if (homeOverlay && !document.getElementById('openRankingBtn')) {
    const rankBtn = document.createElement('button');
    rankBtn.id = 'openRankingBtn';
    rankBtn.type = 'button';
    rankBtn.innerHTML = '🏆 RANKING / スコア履歴';
    rankBtn.addEventListener('click', () => {
      rankBtn.blur();
      openRankingModal();
    });
    homeOverlay.appendChild(rankBtn);
  }

  if (!document.getElementById('ranking-modal')) {
    const modal = document.createElement('div');
    modal.id = 'ranking-modal';
    modal.className = 'hidden';
    modal.innerHTML = `
      <div class="ranking-card">
        <div class="ranking-header">
          <span class="ranking-sub">HALL OF FAME</span>
          <h3>HIGH SCORE RANKING</h3>
        </div>
        <div class="ranking-table-wrap">
          <table class="ranking-table">
            <thead>
              <tr>
                <th>順位</th>
                <th>SCORE</th>
                <th>RANK</th>
                <th>STR / SPR</th>
                <th>達成日時</th>
              </tr>
            </thead>
            <tbody id="ranking-tbody"></tbody>
          </table>
          <div id="ranking-empty-msg" class="ranking-empty hidden">
            まだ公式記録がありません。<br>ゲームを最後までプレイするとTOP10が記録されます！
          </div>
        </div>
        <div class="ranking-footer">
          <button id="closeRankingBtn" type="button">閉じる</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = document.getElementById('closeRankingBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        closeBtn.blur();
        closeRankingModal();
      });
    }

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeRankingModal();
    });
  }
}

function hookRankingLifecycle() {
  if (typeof window.fullReset === 'function') {
    const origReset = window.fullReset;
    window.fullReset = function() {
      recordSavedThisGame = false;
      origReset.apply(this, arguments);
    };
  }

  if (typeof window.saveGameRecord === 'function') {
    const origSave = window.saveGameRecord;
    window.saveGameRecord = function(finalScore, strikeCount) {
      const spareCount = (typeof stats !== 'undefined' && stats.spares) ? stats.spares : 0;
      recordScoreToRanking(finalScore, strikeCount, spareCount);
      origSave.apply(this, arguments);
    };
  }

  if (typeof window.clearBestRecords === 'function') {
    const origClear = window.clearBestRecords;
    window.clearBestRecords = function() {
      clearRankingList();
      origClear.apply(this, arguments);
    };
  }

  if (typeof window.showGameFinishModal === 'function') {
    const origShowFinish = window.showGameFinishModal;
    window.showGameFinishModal = function(finalScore) {
      lastRankInPosition = null;

      const isGivenUp = (typeof wasGameGivenUp !== 'undefined' && wasGameGivenUp);
      const usedGoldBall = (typeof goldSecretUsedThisGame !== 'undefined' && goldSecretUsedThisGame)
        || (typeof rolls !== 'undefined' && rolls.some(r => r.isGoldThrow));

      if (!isGivenUp && !usedGoldBall && !recordSavedThisGame && typeof window.saveGameRecord === 'function') {
        recordSavedThisGame = true;
        const strikeCount = (typeof stats !== 'undefined' && stats.strikes) ? stats.strikes : 0;
        window.saveGameRecord(Number(finalScore) || 0, strikeCount);
      }

      origShowFinish.apply(this, arguments);

      const modal = document.getElementById('result-modal');
      const card = modal ? modal.querySelector('.result-card') : null;
      if (!card) return;

      let badge = document.getElementById('result-rankin-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'result-rankin-badge';
        const scoreBox = card.querySelector('.final-score-box');
        if (scoreBox && scoreBox.parentNode) {
          scoreBox.parentNode.insertBefore(badge, scoreBox.nextSibling);
        }
      }

      if (lastRankInPosition !== null) {
        badge.textContent = lastRankInPosition === 1
          ? '👑 NEW HIGH SCORE!! (RANK #1) 👑'
          : `★ RANK IN! 歴代 #${lastRankInPosition} 位 ★`;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    };
  }
}

function initRankingSystem() {
  injectRankingUI();
  hookRankingLifecycle();

  window.addEventListener('keydown', (e) => {
    if (!isRankingModalOpen) return;
    if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) closeRankingModal();
    }
  }, true);
}

initRankingSystem();

var isHomeScreenOpen = true;
var isGuideModalOpen = false;
var resetRecordConfirmTimer = null;

const BOWLING_STORAGE_KEY = 'bowling_3d_records_v1';

// ホーム画面の背景用に、手前斜めから10本のピンを見上げるアングルへカメラを配置
function setHomeDiagonalPinCamera() {
  if (typeof cam === 'undefined') return;
  const targetPinZ = (typeof headPinZ !== 'undefined') ? headPinZ : 27.0;
  cam.x = -1.20; 
  cam.y = 0.99;
  cam.z = targetPinZ - 4.0;
  cam.yaw = 0.75;
}



function loadBestRecords() {
  try {
    const raw = localStorage.getItem(BOWLING_STORAGE_KEY);
    if (!raw) return { bestScore: 0, maxStrikes: 0, gamesPlayed: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestScore: Number(parsed.bestScore) || 0,
      maxStrikes: Number(parsed.maxStrikes) || 0,
      gamesPlayed: Number(parsed.gamesPlayed) || 0
    };
  } catch (e) {
    return { bestScore: 0, maxStrikes: 0, gamesPlayed: 0 };
  }
}

function saveGameRecord(finalScore, strikeCount) {
  const rec = loadBestRecords();
  rec.gamesPlayed += 1;
  if (finalScore > rec.bestScore) rec.bestScore = finalScore;
  if (strikeCount > rec.maxStrikes) rec.maxStrikes = strikeCount;
  try {
    localStorage.setItem(BOWLING_STORAGE_KEY, JSON.stringify(rec));
  } catch (e) {
    // ストレージ制限時は無視
  }
  syncHomeRecordsUI();
}

function clearBestRecords() {
  try {
    localStorage.removeItem(BOWLING_STORAGE_KEY);
  } catch (e) {
    // 無視
  }
  syncHomeRecordsUI();
}

function resetRecordButtonState() {
  if (resetRecordConfirmTimer) {
    clearTimeout(resetRecordConfirmTimer);
    resetRecordConfirmTimer = null;
  }
  const btn = document.getElementById('resetRecordBtn');
  if (btn) {
    btn.classList.remove('confirming');
    btn.textContent = '記録をリセット';
  }
}

function syncHomeRecordsUI() {
  const rec = loadBestRecords();
  const bestEl = document.getElementById('home-best-score');
  const strikesEl = document.getElementById('home-max-strikes');
  const gamesEl = document.getElementById('home-games-played');
  const resetBtn = document.getElementById('resetRecordBtn');

  if (bestEl) bestEl.textContent = rec.bestScore;
  if (strikesEl) strikesEl.textContent = rec.maxStrikes;
  if (gamesEl) gamesEl.textContent = rec.gamesPlayed;
  if (resetBtn) {
    resetBtn.disabled = (rec.bestScore === 0 && rec.maxStrikes === 0 && rec.gamesPlayed === 0);
  }
}

function syncGameHUDVisibility(visible) {
  const displayVal = visible ? '' : 'none';
  const scoreContainer = document.getElementById('scoreboard-container');
  const replayBtn = document.getElementById('replayToggleBtn');
  const controls = document.getElementById('controls');
  if (scoreContainer) scoreContainer.style.display = displayVal;
  if (replayBtn) replayBtn.style.display = displayVal;
  if (controls) controls.style.display = displayVal;
}

function openHomeScreen() {
  isHomeScreenOpen = true;
  closeGuideModal();
  resetRecordButtonState();

  const resultModalEl = document.getElementById('result-modal');
  if (resultModalEl) resultModalEl.classList.add('hidden');
  if (typeof clearConfetti === 'function') clearConfetti();
  if (typeof stopRankRoulette === 'function') stopRankRoulette();

  if (typeof initPins === 'function') initPins(0);
  setHomeDiagonalPinCamera();

  syncGameHUDVisibility(false);
  syncHomeRecordsUI();

  const homeEl = document.getElementById('home-overlay');
  if (homeEl) {
    const loader = document.getElementById('startup-loader-overlay');
    if (loader && !loader.classList.contains('fade-out')) {
      homeEl.classList.add('hidden');
    } else {
      homeEl.classList.add('hidden');
      void homeEl.offsetWidth;
      homeEl.classList.remove('hidden');
    }
  }
}

function startGameFromHome() {
  if (!isHomeScreenOpen || isTransitioning) return;
  resetRecordButtonState();

  const beginPlay = () => {
    if (typeof cam !== 'undefined') cam.yaw = 0;
    const homeEl = document.getElementById('home-overlay');
    if (homeEl) homeEl.classList.add('hidden');
    closeGuideModal();
    isHomeScreenOpen = false;
    syncGameHUDVisibility(true);
    fullReset();
  };

  if (typeof playCornerTransition === 'function') {
    playCornerTransition(beginPlay, 'toGame');
  } else {
    beginPlay();
  }
}

function openGuideModal() {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;
  isGuideModalOpen = true;
  modal.classList.remove('hidden');
}

function closeGuideModal() {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;
  isGuideModalOpen = false;
  modal.classList.add('hidden');
}

function initHomeControls() {
  const startBtn = document.getElementById('startGameBtn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      startBtn.blur();
      startGameFromHome();
    });
  }

  const howBtn = document.getElementById('howToPlayBtn');
  if (howBtn) {
    howBtn.addEventListener('click', () => {
      howBtn.blur();
      openGuideModal();
    });
  }

  const resetRecBtn = document.getElementById('resetRecordBtn');
  if (resetRecBtn) {
    resetRecBtn.addEventListener('click', () => {
      resetRecBtn.blur();
      if (!resetRecBtn.classList.contains('confirming')) {
        resetRecBtn.classList.add('confirming');
        resetRecBtn.textContent = '本当に消去しますか？';
        resetRecordConfirmTimer = setTimeout(() => {
          resetRecordButtonState();
        }, 3000);
      } else {
        clearBestRecords();
        resetRecordButtonState();
        if (typeof showMessage === 'function') {
          showMessage('RECORDS CLEARED', '', 1400);
        }
      }
    });
  }

  const closeGuideBtn = document.getElementById('closeGuideBtn');
  if (closeGuideBtn) {
    closeGuideBtn.addEventListener('click', () => {
      closeGuideBtn.blur();
      closeGuideModal();
    });
  }

  const backHomeBtn = document.getElementById('backHomeBtn');
  if (backHomeBtn) {
    backHomeBtn.addEventListener('click', () => {
      backHomeBtn.blur();
      if (typeof playCornerTransition === 'function') {
        playCornerTransition(() => {
          fullReset();
          openHomeScreen();
        }, 'toHome');
      } else {
        fullReset();
        openHomeScreen();
      }
    });
  }

  // ホーム画面表示中のキーボードショートカット（SPACE/ENTERで開始、ESCでガイド閉じる）
  window.addEventListener('keydown', (e) => {
    if (!isHomeScreenOpen) return;
    if (typeof isRankingModalOpen !== 'undefined' && isRankingModalOpen) return;

    if (isGuideModalOpen) {
      if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) closeGuideModal();
      }
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) startGameFromHome();
    }
  });

  syncHomeRecordsUI();
}
