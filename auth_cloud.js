// これは"auth_cloud.js"です（Supabase アカウント登録・ログイン＆クラウドセーブ連携）

const SUPABASE_URL = "https://hxbtjfjvhrhwzvehtadv.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_rCJJGiHHevnxtHM2MWZyAA_3P8uMz9t";

var supabaseClient = null;
var currentCloudUser = null;
var authModalMode = 'login'; // 'login' または 'signup'

function initSupabaseCloud() {
  if (typeof window.supabase === 'undefined') {
    console.error('Supabase SDKが読み込まれていません。index.htmlを確認してください。');
    return;
  }
  if (!SUPABASE_URL || SUPABASE_URL === 'YOUR_SUPABASE_URL') {
    console.warn('Supabase設定が未入力です。');
    return;
  }

  try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('セッション取得エラー:', error);
        return;
      }
      currentCloudUser = data?.session?.user || null;
      syncAuthButtonUI();
      if (currentCloudUser) {
        loadUserDataFromCloud(currentCloudUser);
      }
    });

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentCloudUser = session?.user || null;
      syncAuthButtonUI();
      if (currentCloudUser) {
        loadUserDataFromCloud(currentCloudUser);
      }
    });
  } catch (err) {
    console.error('Supabase初期化エラー:', err);
  }
}

function getDisplayUserName(user) {
  if (!user) return '';
  if (user.user_metadata && user.user_metadata.username) {
    return user.user_metadata.username;
  }
  return (user.email || '').split('@')[0];
}

// クラウドからセーブデータを読み込み＆ローカルと統合
async function loadUserDataFromCloud(user) {
  if (!supabaseClient || !user) return;
  try {
    const { data, error } = await supabaseClient
      .from('player_saves')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      console.error('クラウド読込エラー:', error);
      return;
    }

    const localRec = (typeof loadBestRecords === 'function')
      ? loadBestRecords()
      : { bestScore: 0, maxStrikes: 0, gamesPlayed: 0 };
    const localRank = (typeof loadRankingList === 'function')
      ? loadRankingList()
      : [];

    if (data) {
      const cRec = data.records || {};
      const mergedRec = {
        bestScore: Math.max(Number(cRec.bestScore) || 0, localRec.bestScore),
        maxStrikes: Math.max(Number(cRec.maxStrikes) || 0, localRec.maxStrikes),
        gamesPlayed: Math.max(Number(cRec.gamesPlayed) || 0, localRec.gamesPlayed)
      };
      localStorage.setItem('bowling_3d_records_v1', JSON.stringify(mergedRec));

      const cloudRank = Array.isArray(data.ranking) ? data.ranking : [];
      const combined = [...cloudRank, ...localRank];
      const uniqueMap = new Map();
      combined.forEach(item => {
        const key = `${item.score}_${item.date}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, item);
      });
      const mergedRank = Array.from(uniqueMap.values())
        .sort((a, b) => (b.score - a.score) || (b.date - a.date))
        .slice(0, 10);
      localStorage.setItem('bowling_3d_ranking_v1', JSON.stringify(mergedRank));

      if (typeof data.is_lite_mode === 'boolean' && typeof setLiteMode === 'function') {
        setLiteMode(data.is_lite_mode);
      }
    }

    await saveUserDataToCloud();
    if (typeof syncHomeRecordsUI === 'function') syncHomeRecordsUI();
    if (typeof renderRankingTable === 'function') renderRankingTable();

    if (typeof showMessage === 'function') {
      showMessage('CLOUD SYNC COMPLETE!', '', 1400);
    }
  } catch (err) {
    console.error('クラウド同期例外:', err);
  }
}

// クラウドへ最新データを保存
async function saveUserDataToCloud() {
  if (!supabaseClient || !currentCloudUser) return;
  try {
    const rec = (typeof loadBestRecords === 'function')
      ? loadBestRecords()
      : { bestScore: 0, maxStrikes: 0, gamesPlayed: 0 };
    const rank = (typeof loadRankingList === 'function')
      ? loadRankingList()
      : [];

    const { error } = await supabaseClient.from('player_saves').upsert({
      user_id: currentCloudUser.id,
      username: getDisplayUserName(currentCloudUser),
      records: rec,
      ranking: rank,
      is_lite_mode: Boolean(typeof isLiteMode !== 'undefined' && isLiteMode),
      updated_at: new Date().toISOString()
    });
    if (error) console.error('クラウド保存エラー:', error);
  } catch (err) {
    console.error('クラウド保存例外:', err);
  }
}

function setAuthModalMode(mode) {
  authModalMode = mode === 'signup' ? 'signup' : 'login';
  const titleEl = document.getElementById('auth-modal-title');
  const descEl = document.getElementById('auth-modal-desc');
  const usernameWrap = document.getElementById('auth-username-wrap');
  const submitBtn = document.getElementById('auth-main-submit');
  const tabLogin = document.getElementById('auth-tab-login');
  const tabSignup = document.getElementById('auth-tab-signup');
  const errEl = document.getElementById('auth-error-text');

  if (errEl) {
    errEl.style.color = '#fb7185';
    errEl.textContent = '';
  }

  if (authModalMode === 'signup') {
    if (titleEl) titleEl.textContent = '新規アカウント登録';
    if (descEl) descEl.textContent = 'ゲーム内で表示するユーザー名と、メールアドレス・パスワードを入力してください。';
    if (usernameWrap) usernameWrap.style.display = 'block';
    if (submitBtn) {
      submitBtn.textContent = 'この内容で新規登録する';
      submitBtn.style.background = 'linear-gradient(90deg,#facc15,#f59e0b)';
      submitBtn.style.color = '#06101f';
    }
    if (tabSignup) {
      tabSignup.style.background = '#ffdd00';
      tabSignup.style.color = '#06101f';
    }
    if (tabLogin) {
      tabLogin.style.background = 'transparent';
      tabLogin.style.color = '#94a3b8';
    }
  } else {
    if (titleEl) titleEl.textContent = 'ログイン';
    if (descEl) descEl.textContent = '登録済みのメールアドレスとパスワードを入力してください。';
    if (usernameWrap) usernameWrap.style.display = 'none';
    if (submitBtn) {
      submitBtn.textContent = 'ログインする';
      submitBtn.style.background = 'linear-gradient(90deg,#00d2ff,#00ffcc)';
      submitBtn.style.color = '#06101f';
    }
    if (tabLogin) {
      tabLogin.style.background = '#00d2ff';
      tabLogin.style.color = '#06101f';
    }
    if (tabSignup) {
      tabSignup.style.background = 'transparent';
      tabSignup.style.color = '#94a3b8';
    }
  }
}

function injectCloudAuthUI() {
  const homeOverlay = document.getElementById('home-overlay');
  if (!homeOverlay || document.getElementById('cloudAuthBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'cloudAuthBtn';
  btn.type = 'button';
  Object.assign(btn.style, {
    position: 'absolute',
    top: '26px',
    left: '28px',
    zIndex: '10',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 18px',
    fontSize: '12px',
    fontWeight: '900',
    letterSpacing: '0.6px',
    color: '#ffffff',
    background: 'rgba(15, 23, 42, 0.90)',
    border: '1.5px solid #38bdf8',
    borderRadius: '999px',
    cursor: 'pointer',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.6)'
  });

  btn.addEventListener('click', async () => {
    btn.blur();
    if (!supabaseClient) {
      alert('Supabaseの接続準備ができていません。index.htmlの読み込み設定を確認してください。');
      return;
    }
    if (currentCloudUser) {
      if (confirm(`「${getDisplayUserName(currentCloudUser)}」からログアウトしますか？`)) {
        await supabaseClient.auth.signOut();
        if (typeof showMessage === 'function') showMessage('LOGGED OUT', '', 1300);
      }
    } else {
      openAuthModal('login');
    }
  });
  homeOverlay.appendChild(btn);

  const modal = document.createElement('div');
  modal.id = 'cloud-auth-modal';
  modal.className = 'hidden';
  Object.assign(modal.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '60',
    display: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(4, 7, 15, 0.85)',
    backdropFilter: 'blur(5px)'
  });

  modal.innerHTML = `
    <div style="width:90%;max-width:380px;background:linear-gradient(155deg,#1e293b,#0f172a);border:2px solid #00d2ff;border-radius:16px;padding:22px 24px;text-align:center;box-shadow:0 0 32px rgba(0,210,255,0.4);">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#090d16;padding:4px;border-radius:10px;border:1px solid #334155;margin-bottom:14px;">
        <button id="auth-tab-login" type="button" style="padding:8px;font-size:12px;font-weight:900;border-radius:7px;">ログイン</button>
        <button id="auth-tab-signup" type="button" style="padding:8px;font-size:12px;font-weight:900;border-radius:7px;">新規アカウント登録</button>
      </div>

      <h3 id="auth-modal-title" style="margin:0 0 6px 0;font-size:19px;color:#ffffff;">ログイン</h3>
      <p id="auth-modal-desc" style="margin:0 0 14px 0;font-size:11.5px;color:#94a3b8;">登録済みのメールアドレスとパスワードを入力してください。</p>

      <div style="display:flex;flex-direction:column;gap:10px;text-align:left;">
        <div id="auth-username-wrap" style="display:none;">
          <label style="font-size:11px;color:#94a3b8;font-weight:bold;">ユーザー名（表示名）
            <input id="auth-username-input" type="text" placeholder="例: ストライク太郎" style="width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border-radius:8px;border:1px solid #475569;background:#090d16;color:#fff;font-size:13px;">
          </label>
        </div>

        <label style="font-size:11px;color:#94a3b8;font-weight:bold;">メールアドレス
          <input id="auth-email-input" type="email" placeholder="example@gmail.com" style="width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border-radius:8px;border:1px solid #475569;background:#090d16;color:#fff;font-size:13px;">
        </label>

        <label style="font-size:11px;color:#94a3b8;font-weight:bold;">パスワード（6文字以上）
          <input id="auth-pass-input" type="password" placeholder="6文字以上のパスワード" style="width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border-radius:8px;border:1px solid #475569;background:#090d16;color:#fff;font-size:13px;">
        </label>

        <div id="auth-error-text" style="color:#fb7185;font-size:11.5px;min-height:16px;line-height:1.4;"></div>
        <button id="auth-main-submit" type="button" style="width:100%;padding:11px;font-size:13.5px;font-weight:900;border-radius:10px;">ログインする</button>
        <button id="auth-close-btn" type="button" style="width:100%;padding:8px;font-size:12px;background:#334155;color:#cbd5e1;border-radius:10px;margin-top:2px;">閉じる</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.addEventListener('keydown', (e) => { e.stopPropagation(); }, true);

  document.getElementById('auth-tab-login').addEventListener('click', () => setAuthModalMode('login'));
  document.getElementById('auth-tab-signup').addEventListener('click', () => setAuthModalMode('signup'));
  document.getElementById('auth-close-btn').addEventListener('click', closeAuthModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeAuthModal(); });

  document.getElementById('auth-main-submit').addEventListener('click', async () => {
    const email = document.getElementById('auth-email-input').value.trim();
    const pass = document.getElementById('auth-pass-input').value;
    const errEl = document.getElementById('auth-error-text');
    errEl.style.color = '#fb7185';
    errEl.textContent = '';

    if (!email || !email.includes('@')) {
      errEl.textContent = '正しいメールアドレスを入力してください。';
      return;
    }
    if (pass.length < 6) {
      errEl.textContent = 'パスワードは6文字以上で入力してください。';
      return;
    }

    if (authModalMode === 'signup') {
      const username = document.getElementById('auth-username-input').value.trim();
      if (!username) {
        errEl.textContent = 'ユーザー名を入力してください。';
        return;
      }

      const { data, error } = await supabaseClient.auth.signUp({
        email: email,
        password: pass,
        options: { data: { username: username } }
      });

      if (error) {
        errEl.textContent = '登録エラー: ' + error.message;
      } else if (!data.session) {
        errEl.style.color = '#00ffcc';
        errEl.textContent = '確認メールを送信しました。メール内のリンクをクリックして登録を完了してください。';
      } else {
        closeAuthModal();
      }
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: pass
      });
      if (error) {
        errEl.textContent = 'ログイン失敗: メールアドレスまたはパスワードが違います。';
      } else {
        closeAuthModal();
      }
    }
  });

  setAuthModalMode('login');
  syncAuthButtonUI();
}

function openAuthModal(defaultMode = 'login') {
  const modal = document.getElementById('cloud-auth-modal');
  if (!modal) return;
  setAuthModalMode(defaultMode);
  modal.classList.remove('hidden');
  modal.style.display = 'flex';
}

function closeAuthModal() {
  const modal = document.getElementById('cloud-auth-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.style.display = 'none';
}

function syncAuthButtonUI() {
  const btn = document.getElementById('cloudAuthBtn');
  if (!btn) return;
  if (currentCloudUser) {
    const name = getDisplayUserName(currentCloudUser);
    btn.innerHTML = `<span style="color:#10b981;">●</span> ${name} (ログアウト)`;
    btn.style.borderColor = '#10b981';
    btn.style.background = 'rgba(6, 78, 59, 0.90)';
  } else {
    btn.innerHTML = `<span style="color:#ffdd00;">👤</span> ログイン / 新規登録`;
    btn.style.borderColor = '#38bdf8';
    btn.style.background = 'rgba(15, 23, 42, 0.90)';
  }
}

function hookCloudSaveLifecycle() {
  if (typeof window.saveGameRecord === 'function') {
    const origSave = window.saveGameRecord;
    window.saveGameRecord = function() {
      origSave.apply(this, arguments);
      saveUserDataToCloud();
    };
  }
  if (typeof window.clearBestRecords === 'function') {
    const origClear = window.clearBestRecords;
    window.clearBestRecords = function() {
      origClear.apply(this, arguments);
      saveUserDataToCloud();
    };
  }
  if (typeof window.setLiteMode === 'function') {
    const origLite = window.setLiteMode;
    window.setLiteMode = function() {
      origLite.apply(this, arguments);
      saveUserDataToCloud();
    };
  }
}

window.addEventListener('load', () => {
  injectCloudAuthUI();
  hookCloudSaveLifecycle();
  initSupabaseCloud();
});
