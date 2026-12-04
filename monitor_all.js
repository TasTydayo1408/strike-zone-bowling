// これは"monitor_all.js"です

var monitorPostReplayState = null;
var monitorPostReplayUntil = 0;

// リプレイ終了後（またはリプレイなし時）に大型LEDモニター専用エフェクトを発火
function triggerMonitorPostReplayEffect(outcome) {
  if (!outcome) return;
  const now = performance.now();

  if (outcome.isStrike) {
    const streak = outcome.consecutiveStrikes || 1;
    let mode = streak >= 12 ? 'perfect' : 'strike';
    let label = 'STRIKE!!';
    let color = '#ffdd00';
    let glow = '#ff8800';
    let sub = 'AWESOME SHOT!!';

    if (streak >= 12) {
      label = '★ PERFECT 300 ★';
      color = '#ffdd00';
      glow = '#ff2a85';
      sub = 'LEGENDARY!!';
    } else if (streak === 2) {
      label = 'DOUBLE!!';
      color = '#ffdd00';
      glow = '#ff6a00';
      sub = '2 CONSECUTIVE STRIKES!!';
    } else if (streak === 3) {
      label = 'TURKEY!!';
      color = '#00ffcc';
      glow = '#ffdd00';
      sub = '3 STRIKES IN A ROW!!';
    } else if (streak === 4) {
      label = 'FOUR-BAGGER!!';
      color = '#ff4d94';
      glow = '#ffdd00';
      sub = '4 STRIKES STREAK!!';
    } else if (streak === 5) {
      label = 'FIVE-BAGGER!!';
      color = '#ff4d94';
      glow = '#ffdd00';
      sub = '5 STRIKES STREAK!!';
    } else if (streak >= 6) {
      const packNames = {
        6: 'SIX-PACK!!', 7: 'SEVEN-PACK!!', 8: 'EIGHT-PACK!!',
        9: 'NINE-PACK!!', 10: 'TEN-PACK!!', 11: 'ELEVEN-PACK!!'
      };
      label = packNames[streak] || `${streak}-PACK!!`;
      color = '#ffffff';
      glow = '#ff2a85';
      sub = `UNSTOPPABLE ${streak} STREAK!!`;
    }

    monitorPostReplayState = { mode, streak, label, sub, color, glow };
    monitorPostReplayUntil = now + 2600;
  } else if (outcome.isSplitMake) {
    monitorPostReplayState = {
      mode: 'spare',
      label: 'SPLIT MAKE!!',
      sub: 'MIRACLE CLEAR!!',
      color: '#00ffcc',
      glow: '#ffdd00'
    };
    monitorPostReplayUntil = now + 2400;
  } else if (outcome.isSpare) {
    monitorPostReplayState = {
      mode: 'spare',
      label: 'SPARE!!',
      sub: 'NICE COVER!',
      color: '#00ffcc',
      glow: '#00d2ff'
    };
    monitorPostReplayUntil = now + 2200;
  } else if (outcome.isTrueGutter) {
    monitorPostReplayState = {
      mode: 'gutter',
      label: 'GUTTER...',
      sub: 'TRY AGAIN',
      color: '#94a3b8',
      glow: '#475569'
    };
    monitorPostReplayUntil = now + 1800;
  }
}

function clearMonitorPostReplayEffect() {
  monitorPostReplayState = null;
  monitorPostReplayUntil = 0;
}

// 現在のモニター状態と再生時刻を取得（リプレイ中は通常表示、リプレイ終了後にエフェクト発動）
function getMonitorDisplayPacket() {
  const now = performance.now();
  const nowSec = now / 1000;

  if (typeof isReplaying !== 'undefined' && isReplaying) {
    let recTime = nowSec;
    if (typeof replayFrames !== 'undefined' && Array.isArray(replayFrames) && replayFrames.length > 0) {
      const idx = Math.max(0, Math.min(replayFrames.length - 1, Math.floor(typeof replayIndex !== 'undefined' ? replayIndex : 0)));
      const frame = replayFrames.at(idx);
      if (frame && typeof frame.monitorTimeSec === 'number') {
        recTime = frame.monitorTimeSec;
      }
    }
    return {
      state: {
        mode: 'idle',
        label: 'STRIKE ZONE',
        sub: '',
        color: '#38bdf8',
        glow: '#00d2ff'
      },
      timeSec: recTime
    };
  }

  if (monitorPostReplayState && now < monitorPostReplayUntil) {
    return {
      state: monitorPostReplayState,
      timeSec: nowSec
    };
  }
  monitorPostReplayState = null;

  return {
    state: {
      mode: 'idle',
      label: 'STRIKE ZONE',
      sub: '',
      color: '#38bdf8',
      glow: '#00d2ff'
    },
    timeSec: nowSec
  };
}

// 軽量なLEDドットマトリクス格子を描画
function drawLedDotMatrix(sx, sy, sw, sh) {
  const pitch = sw / 115;
  if (pitch < 2.2) return;

  const dotRadius = pitch * 0.30;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.56)';
  for (let y = sy + pitch * 0.5; y < sy + sh; y += pitch) {
    for (let x = sx + pitch * 0.5; x < sx + sw; x += pitch) {
      ctx.fillRect(x - dotRadius, y - dotRadius, dotRadius * 2, dotRadius * 2);
    }
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let x = sx; x <= sx + sw; x += pitch) {
    ctx.moveTo(x, sy);
    ctx.lineTo(x, sy + sh);
  }
  for (let y = sy; y <= sy + sh; y += pitch) {
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + sw, y);
  }
  ctx.stroke();
}

// ストライク・ダブル以降・スペア・ガター時のエフェクト背景描画
function drawMonitorActionEffect(sx, sy, sw, sh, state, nowSec) {
  const cx = sx + sw * 0.5;
  const cy = sy + sh * 0.5;

  if (state.mode === 'strike' || state.mode === 'perfect') {
    const streak = state.streak || 1;
    const rays = streak >= 6 ? 24 : (streak >= 3 ? 20 : 16);
    const rot = nowSec * (1.4 + Math.min(2.0, streak * 0.25));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rays) * 0.75;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sw * 0.75, a0, a1);
      ctx.closePath();

      if (state.mode === 'perfect' || streak >= 6) {
        ctx.fillStyle = (i % 3 === 0)
          ? 'rgba(255, 42, 133, 0.30)'
          : (i % 3 === 1 ? 'rgba(0, 255, 204, 0.24)' : 'rgba(255, 221, 0, 0.28)');
      } else if (streak >= 3) {
        ctx.fillStyle = (i % 2 === 0)
          ? 'rgba(0, 255, 204, 0.24)'
          : 'rgba(255, 221, 0, 0.26)';
      } else if (streak === 2) {
        ctx.fillStyle = (i % 2 === 0)
          ? 'rgba(255, 136, 0, 0.26)'
          : 'rgba(255, 221, 0, 0.24)';
      } else {
        ctx.fillStyle = 'rgba(255, 221, 0, 0.22)';
      }
      ctx.fill();
    }
    ctx.restore();

    const waveCount = streak >= 2 ? 2 : 1;
    for (let w = 0; w < waveCount; w++) {
      const wave = ((nowSec * 1.6) + w * 0.5) % 1;
      ctx.strokeStyle = (w === 1 && streak >= 3)
        ? `rgba(0, 255, 204, ${(1 - wave) * 0.85})`
        : `rgba(255, 221, 0, ${(1 - wave) * 0.82})`;
      ctx.lineWidth = sw * 0.0065;
      ctx.beginPath();
      ctx.ellipse(cx, cy, sw * 0.48 * wave, sh * 0.46 * wave, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (state.mode === 'spare') {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 8);
    const grad = ctx.createLinearGradient(sx, sy, sx + sw, sy);
    grad.addColorStop(0, 'rgba(0, 210, 255, 0.05)');
    grad.addColorStop(0.5, `rgba(0, 255, 204, ${(0.18 + pulse * 0.16).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(0, 210, 255, 0.05)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);
  } else if (state.mode === 'gutter') {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4);
    ctx.fillStyle = `rgba(71, 85, 105, ${(0.14 + pulse * 0.10).toFixed(2)})`;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = sw * 0.004;
    ctx.strokeRect(sx + sw * 0.04, sy + sh * 0.12, sw * 0.92, sh * 0.76);
  }
}

function drawBackWallMonitor() {
  const monZ = laneLength + 0.35;
  const monX = 4.58;
  const monY0 = 1.12;
  const monY1 = 3.96;

  // 1. 壁全体を覆う外枠ベゼルフレーム
  drawPolygon(
    [{ x: -4.62, y: monY0 - 0.06, z: monZ + 0.03 }, { x: 4.62, y: monY0 - 0.06, z: monZ + 0.03 },
     { x: 4.62, y: 4.02, z: monZ + 0.03 }, { x: -4.62, y: 4.02, z: monZ + 0.03 }],
    '#070b14', '#334155', 2
  );

  // 2. スクリーン4隅の投影座標
  const pTL = project(-monX, monY1, monZ);
  const pTR = project(monX, monY1, monZ);
  const pBL = project(-monX, monY0, monZ);
  if (!pTL || !pTR || !pBL) return;

  const sx = pTL.x;
  const sy = pTL.y;
  const sw = pTR.x - pTL.x;
  const sh = pBL.y - pTL.y;
  if (sw <= 10 || sh <= 10) return;

  const packet = (typeof getMonitorDisplayPacket === 'function')
    ? getMonitorDisplayPacket()
    : { state: { mode: 'idle', label: 'STRIKE ZONE', sub: '', color: '#38bdf8', glow: '#00d2ff' }, timeSec: performance.now() / 1000 };

  const state = packet.state;
  const nowSec = packet.timeSec;

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();

  // 電光掲示板の漆黒LED基板ベース
  ctx.fillStyle = '#03060f';
  ctx.fillRect(sx, sy, sw, sh);

  // イベント時の背景光エフェクト
  if (state.mode !== 'idle' && typeof drawMonitorActionEffect === 'function') {
    drawMonitorActionEffect(sx, sy, sw, sh, state, nowSec);
  }

  // 上下端のLEDチェイサーランプ
  const lampCount = 48;
  const lampStep = sw / lampCount;
  const lampR = lampStep * 0.24;
  const chaseIdx = Math.floor(nowSec * 14) % lampCount;
  for (let i = 0; i < lampCount; i++) {
    const lx = sx + lampStep * (i + 0.5);
    const isLit = ((i + chaseIdx) % 4 === 0);
    ctx.fillStyle = isLit ? state.color : 'rgba(30, 41, 59, 0.55)';
    ctx.beginPath();
    ctx.arc(lx, sy + sh * 0.065, lampR, 0, Math.PI * 2);
    ctx.arc(lx, sy + sh * 0.935, lampR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 基準解像度(1000x305)で描画してスケーリング投影
  const baseW = 1000;
  const baseH = 305;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(sw / baseW, sh / baseH);

  if (state.mode === 'idle') {
    const fontSize = 148;
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const unitText = '    ★    STRIKE ZONE    ';
    const unitWidth = ctx.measureText(unitText).width;
    const scrollSpeed = 280;
    const offset = (nowSec * scrollSpeed) % Math.max(1, unitWidth);

    ctx.fillStyle = state.color;
    ctx.shadowColor = state.glow;
    ctx.shadowBlur = 24;

    for (let x = -offset; x < baseW + unitWidth; x += unitWidth) {
      ctx.fillText(unitText, x, baseH * 0.51);
    }
    ctx.shadowBlur = 0;
  } else {
    const pulseScale = 1 + Math.sin(nowSec * 10) * 0.035;
    const mainFontSize = (state.sub ? 122 : 152) * pulseScale;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${mainFontSize}px sans-serif`;
    ctx.fillStyle = state.color;
    ctx.shadowColor = state.glow;
    ctx.shadowBlur = 28;
    ctx.fillText(state.label, baseW * 0.5, baseH * (state.sub ? 0.43 : 0.51));

    if (state.sub) {
      ctx.font = '900 52px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 12;
      ctx.fillText(state.sub, baseW * 0.5, baseH * 0.76);
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // LEDドットマトリクス格子
  if (typeof drawLedDotMatrix === 'function') {
    drawLedDotMatrix(sx, sy, sw, sh);
  }

  ctx.restore();

  // 3. モニター外周のネオン発光フレーム枠線
  ctx.save();
  ctx.strokeStyle = state.color;
  ctx.shadowColor = state.glow;
  ctx.shadowBlur = 14;
  ctx.lineWidth = sw * 0.004;
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.restore();
}
