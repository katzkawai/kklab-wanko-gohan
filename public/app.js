const STORAGE_FEEDER_KEY = 'wanko_gohan_selected_feeder';
const STORAGE_FAMILY_KEY = 'wanko_gohan_family_key';

const SLOT_LABELS = {
  morning: '朝ごはん',
  evening: '夜ごはん',
};

const SLOT_ICONS = {
  morning: '☀️',
  evening: '🌙',
};

const state = {
  status: null,
  selectedFeeder: localStorage.getItem(STORAGE_FEEDER_KEY) || '',
  familyKey: localStorage.getItem(STORAGE_FAMILY_KEY) || '',
  qrSvgRaw: '',
  qrTargetUrl: '',
  isSubmitting: false,
  isOffline: !navigator.onLine,
};

const el = {
  appTitle: document.getElementById('app-title'),
  checkedAtLabel: document.getElementById('checked-at-label'),
  refreshBtn: document.getElementById('refresh-btn'),
  openQrBtn: document.getElementById('open-qr-btn'),
  openSettingsBtn: document.getElementById('open-settings-btn'),
  qrSourceBanner: document.getElementById('qr-source-banner'),
  offlineBanner: document.getElementById('offline-banner'),

  heroCard: document.getElementById('hero-card'),
  currentSlotBadge: document.getElementById('current-slot-badge'),
  stopPill: document.getElementById('stop-pill'),
  heroVisual: document.getElementById('hero-visual'),
  heroHeadline: document.getElementById('hero-headline'),
  heroSubtext: document.getElementById('hero-subtext'),

  lastFeedBox: document.getElementById('last-feed-box'),
  lastFeedTime: document.getElementById('last-feed-time'),
  lastFeedAgo: document.getElementById('last-feed-ago'),
  lastFeedFeeder: document.getElementById('last-feed-feeder'),
  lastFeedSlotLabel: document.getElementById('last-feed-slot-label'),

  memberChips: document.getElementById('member-chips'),
  feedBtn: document.getElementById('feed-btn'),
  feedBtnLabel: document.getElementById('feed-btn-label'),
  undoLatestBtn: document.getElementById('undo-latest-btn'),

  todayDateLabel: document.getElementById('today-date-label'),
  slotCardMorning: document.getElementById('slot-card-morning'),
  slotCardEvening: document.getElementById('slot-card-evening'),
  morningStateTag: document.getElementById('morning-state-tag'),
  eveningStateTag: document.getElementById('evening-state-tag'),
  morningDetail: document.getElementById('morning-detail'),
  eveningDetail: document.getElementById('evening-detail'),

  historyCount: document.getElementById('history-count'),
  historyList: document.getElementById('history-list'),
  emptyHistory: document.getElementById('empty-history'),

  qrModal: document.getElementById('qr-modal'),
  qrCardTitle: document.getElementById('qr-card-title'),
  qrSvgWrap: document.getElementById('qr-svg-wrap'),
  qrCardUrl: document.getElementById('qr-card-url'),
  printQrBtn: document.getElementById('print-qr-btn'),
  downloadQrBtn: document.getElementById('download-qr-btn'),

  doubleFeedModal: document.getElementById('double-feed-modal'),
  doubleFeedMessage: document.getElementById('double-feed-message'),
  confirmForceFeedBtn: document.getElementById('confirm-force-feed-btn'),

  settingsModal: document.getElementById('settings-modal'),
  settingsForm: document.getElementById('settings-form'),
  settingDogName: document.getElementById('setting-dog-name'),
  settingMembers: document.getElementById('setting-members'),
  settingMorningHour: document.getElementById('setting-morning-hour'),
  settingEveningHour: document.getElementById('setting-evening-hour'),

  authModal: document.getElementById('auth-modal'),
  authForm: document.getElementById('auth-form'),
  authKeyInput: document.getElementById('auth-key-input'),
  authErrorText: document.getElementById('auth-error-text'),

  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, 2800);
}

function formatHm(isoString) {
  const d = new Date(isoString);
  return new Intl.DateTimeFormat('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function formatMdHm(isoString) {
  const d = new Date(isoString);
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function formatYmdJa(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).format(dt);
}

function formatElapsed(minutes) {
  if (minutes === null || minutes === undefined) return '';
  if (minutes < 1) return 'たった今';
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hours < 24) {
    return rem === 0 ? `${hours}時間前` : `${hours}時間${rem}分前`;
  }
  const days = Math.floor(hours / 24);
  return `${days}日前`;
}

function dogSvg(mode) {
  if (mode === 'done') {
    // Happy satisfied dog with green check badge
    return `
      <svg width="96" height="84" viewBox="0 0 96 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="74" rx="28" ry="6" fill="#A7E0C5" opacity="0.55"/>
        <path d="M25 27C18 19 14 29 18 40C20 45 25 46 28 42" fill="#C98A55"/>
        <path d="M71 27C78 19 82 29 78 40C76 45 71 46 68 42" fill="#C98A55"/>
        <circle cx="48" cy="44" r="24" fill="#E6AE75"/>
        <ellipse cx="48" cy="52" rx="14" ry="11" fill="#FFF7EB"/>
        <path d="M36 40C37.5 37.5 40.5 37.5 42 40" stroke="#2B2118" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M54 40C55.5 37.5 58.5 37.5 60 40" stroke="#2B2118" stroke-width="2.8" stroke-linecap="round"/>
        <ellipse cx="48" cy="48" rx="4.2" ry="3.2" fill="#2B2118"/>
        <path d="M43 54C45.5 57.5 50.5 57.5 53 54" stroke="#2B2118" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="72" cy="22" r="12" fill="#0F766E"/>
        <path d="M67 22.3L70.4 25.6L77.2 18.8" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }
  // Hungry expectant dog with bowl
  return `
    <svg width="96" height="84" viewBox="0 0 96 84" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="48" cy="75" rx="30" ry="6" fill="#F5D69B" opacity="0.6"/>
      <path d="M27 24C21 12 16 20 19 34C21 40 26 41 29 38" fill="#C98A55"/>
      <path d="M69 24C75 12 80 20 77 34C75 40 70 41 67 38" fill="#C98A55"/>
      <circle cx="48" cy="41" r="23" fill="#E6AE75"/>
      <ellipse cx="48" cy="49" rx="13" ry="10" fill="#FFF7EB"/>
      <circle cx="39" cy="38" r="3" fill="#2B2118"/>
      <circle cx="57" cy="38" r="3" fill="#2B2118"/>
      <circle cx="40" cy="37" r="1" fill="#FFFFFF"/>
      <circle cx="58" cy="37" r="1" fill="#FFFFFF"/>
      <ellipse cx="48" cy="45" rx="4.2" ry="3.2" fill="#2B2118"/>
      <path d="M44 51.5C46 53.5 50 53.5 52 51.5" stroke="#2B2118" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M31 64H65L61 73H35L31 64Z" fill="#EA580C"/>
      <ellipse cx="48" cy="64" rx="17" ry="3.2" fill="#FDBA74"/>
    </svg>
  `;
}

function apiHeaders(extra = {}) {
  const headers = { ...extra };
  if (state.familyKey) {
    headers['X-Family-Key'] = state.familyKey;
  }
  return headers;
}

async function apiFetch(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    cache: 'no-store',
    headers: apiHeaders(options.headers || {}),
  });

  if (response.status === 401) {
    openModal('auth-modal');
    throw Object.assign(new Error('unauthorized'), { status: 401 });
  }

  return response;
}

function syncOfflineBanner() {
  el.offlineBanner.classList.toggle('hidden', !state.isOffline);
  if (state.isOffline) {
    el.feedBtn.disabled = true;
  }
}

async function fetchStatus(showSpin = false) {
  if (showSpin) {
    el.refreshBtn.classList.add('spinning');
  }

  try {
    const res = await apiFetch('/api/status');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.isOffline = false;
    state.status = data;
    syncSelectedFeeder();
    render();
  } catch (err) {
    if (err && err.status === 401) return;
    state.isOffline = true;
    syncOfflineBanner();
    if (!state.status) {
      el.heroHeadline.textContent = '通信できませんでした';
      el.heroSubtext.textContent = '電波を確認して右上の更新ボタンを押してください';
    }
  } finally {
    el.refreshBtn.classList.remove('spinning');
  }
}

function syncSelectedFeeder() {
  const members = state.status?.settings?.familyMembers || [];
  if (members.length === 0) return;
  if (!state.selectedFeeder || !members.includes(state.selectedFeeder)) {
    state.selectedFeeder = members[0];
    localStorage.setItem(STORAGE_FEEDER_KEY, state.selectedFeeder);
  }
}

function render() {
  const data = state.status;
  if (!data) return;

  syncOfflineBanner();

  const dogName = data.settings.dogName || 'わんこ';
  const slotLabel = SLOT_LABELS[data.currentSlot] || 'ごはん';
  const slotIcon = SLOT_ICONS[data.currentSlot] || '🍖';

  el.appTitle.textContent = `${dogName}のごはんあげた？`;
  document.title = `${dogName}のごはんあげた？`;
  el.checkedAtLabel.textContent = `${formatHm(data.now)} 時点の最新きろく`;

  el.currentSlotBadge.textContent = `${slotIcon} いまは「${slotLabel}」の時間帯`;

  // Hero state classification
  el.heroCard.classList.remove('state-loading', 'state-ready', 'state-done', 'state-caution');

  if (data.alreadyFedCurrentSlot) {
    el.heroCard.classList.add('state-done');
    el.stopPill.classList.remove('hidden');
    el.heroVisual.innerHTML = dogSvg('done');
    el.heroHeadline.textContent = `${slotLabel}はあげ済み！`;
    el.heroSubtext.textContent = `${dogName}はもう食べたよ。二重にあげないように気をつけてね。`;
  } else if (data.recentlyFed) {
    el.heroCard.classList.add('state-caution');
    el.stopPill.classList.remove('hidden');
    el.heroVisual.innerHTML = dogSvg('done');
    el.heroHeadline.textContent = `ついさっき食べたばかり！`;
    el.heroSubtext.textContent = `${formatElapsed(data.minutesSinceLastFeed)}に給餌済みです。あげる前に確認してね。`;
  } else {
    el.heroCard.classList.add('state-ready');
    el.stopPill.classList.add('hidden');
    el.heroVisual.innerHTML = dogSvg('ready');
    el.heroHeadline.textContent = `${slotLabel}、まだだよ！`;
    el.heroSubtext.textContent = data.latest
      ? `前回は ${formatMdHm(data.latest.fedAt)}（${data.latest.feederName}）`
      : `まだきろくがありません。あげたら下のボタンをタップ！`;
  }

  // Prominent last feeding card (always visible when there is at least one record)
  if (data.latest) {
    el.lastFeedBox.classList.remove('hidden');
    el.lastFeedTime.textContent = formatHm(data.latest.fedAt);
    el.lastFeedAgo.textContent = formatElapsed(data.minutesSinceLastFeed);
    el.lastFeedFeeder.textContent = data.latest.feederName;
    el.lastFeedSlotLabel.textContent = `${SLOT_ICONS[data.latest.slot]} ${SLOT_LABELS[data.latest.slot]}`;
  } else {
    el.lastFeedBox.classList.add('hidden');
  }

  // Family member chips
  el.memberChips.innerHTML = '';
  for (const member of data.settings.familyMembers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'member-chip';
    btn.role = 'radio';
    const checked = member === state.selectedFeeder;
    btn.setAttribute('aria-checked', String(checked));
    btn.textContent = member;
    btn.addEventListener('click', () => {
      state.selectedFeeder = member;
      localStorage.setItem(STORAGE_FEEDER_KEY, member);
      render();
    });
    el.memberChips.appendChild(btn);
  }

  // Primary CTA button
  el.feedBtn.disabled = state.isSubmitting || state.isOffline;
  if (data.stopDoubleFeed) {
    el.feedBtn.classList.add('is-guarded');
    el.feedBtnLabel.textContent = `追加で記録する（${state.selectedFeeder}）`;
  } else {
    el.feedBtn.classList.remove('is-guarded');
    el.feedBtnLabel.textContent = `${state.selectedFeeder}が${slotLabel}をあげた！`;
  }

  // Show quick undo button when latest record is recent (< 60 min) or in current slot
  const canQuickUndo =
    data.latest && (data.alreadyFedCurrentSlot || (data.minutesSinceLastFeed !== null && data.minutesSinceLastFeed <= 60));
  el.undoLatestBtn.classList.toggle('hidden', !canQuickUndo);

  // Today's 2-slot cards
  el.todayDateLabel.textContent = formatYmdJa(data.currentLocalDate);
  renderSlotCard(
    el.slotCardMorning,
    el.morningStateTag,
    el.morningDetail,
    data.today.morning,
    data.currentSlot === 'morning',
  );
  renderSlotCard(
    el.slotCardEvening,
    el.eveningStateTag,
    el.eveningDetail,
    data.today.evening,
    data.currentSlot === 'evening',
  );

  // History list
  renderHistory(data.history || []);
}

function renderSlotCard(cardEl, tagEl, detailEl, record, isCurrent) {
  cardEl.classList.toggle('is-current', isCurrent);
  cardEl.classList.toggle('is-done', Boolean(record));

  if (record) {
    tagEl.textContent = 'あげ済み ✓';
    detailEl.textContent = `${formatHm(record.fedAt)} ・ ${record.feederName}`;
  } else {
    tagEl.textContent = isCurrent ? 'いまここ' : 'まだ';
    detailEl.textContent = 'まだ記録がありません';
  }
}

function renderHistory(history) {
  el.historyList.innerHTML = '';
  el.emptyHistory.classList.toggle('hidden', history.length > 0);
  el.historyCount.textContent = history.length > 0 ? `最新${history.length}件` : '';

  for (const item of history) {
    const li = document.createElement('li');
    li.className = 'history-item';

    const left = document.createElement('div');
    left.className = 'history-left';

    const pill = document.createElement('span');
    pill.className = 'history-slot-pill';
    pill.textContent = `${SLOT_ICONS[item.slot]} ${item.slot === 'morning' ? '朝' : '夜'}`;

    const meta = document.createElement('div');
    meta.className = 'history-meta';

    const primary = document.createElement('span');
    primary.className = 'history-primary';
    primary.textContent = `${formatMdHm(item.fedAt)} ・ ${item.feederName}`;

    const secondary = document.createElement('span');
    secondary.className = 'history-secondary';
    secondary.textContent = SLOT_LABELS[item.slot];

    meta.append(primary, secondary);
    left.append(pill, meta);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-delete-btn';
    delBtn.setAttribute('aria-label', `${item.feederName}の記録を削除`);
    delBtn.textContent = '✕';
    delBtn.addEventListener('click', () => handleDeleteFeeding(item));

    li.append(left, delBtn);
    el.historyList.appendChild(li);
  }
}

async function submitFeeding(force = false) {
  if (state.isSubmitting || !state.status) return;
  if (!state.selectedFeeder) {
    showToast('担当者を選んでください');
    return;
  }

  // Client-side guard before hitting server if already fed
  if (!force && state.status.stopDoubleFeed) {
    showDoubleFeedModal(state.status);
    return;
  }

  state.isSubmitting = true;
  render();

  try {
    const res = await apiFetch('/api/feedings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        feederName: state.selectedFeeder,
        slot: state.status.currentSlot,
        force,
      }),
    });

    if (res.status === 409) {
      // Another family member just fed the dog seconds ago!
      const conflict = await res.json();
      if (conflict.status) {
        state.status = conflict.status;
        render();
        showDoubleFeedModal(conflict.status);
      }
      return;
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      showToast(errData.message || '記録に失敗しました');
      return;
    }

    const updated = await res.json();
    state.status = updated;
    closeModal('double-feed-modal');
    if (navigator.vibrate) navigator.vibrate(25);
    showToast(`${state.selectedFeeder}さんの給餌を記録しました 🐾`);
    render();
  } catch (err) {
    if (err && err.status === 401) return;
    state.isOffline = true;
    syncOfflineBanner();
    showToast('通信エラーが発生しました');
  } finally {
    state.isSubmitting = false;
    render();
  }
}

function showDoubleFeedModal(status) {
  const latest = status.latest;
  const slotLabel = SLOT_LABELS[status.currentSlot];
  if (latest) {
    el.doubleFeedMessage.textContent = `${formatHm(latest.fedAt)}（${formatElapsed(status.minutesSinceLastFeed)}）に「${latest.feederName}」さんがすでに給餌しています。本当に「${slotLabel}」として追加記録しますか？`;
  } else {
    el.doubleFeedMessage.textContent = `すでに給餌済みです。本当に追加で記録しますか？`;
  }
  openModal('double-feed-modal');
}

async function handleDeleteFeeding(item) {
  const ok = window.confirm(
    `${formatMdHm(item.fedAt)}（${item.feederName}・${SLOT_LABELS[item.slot]}）の記録を取り消しますか？`,
  );
  if (!ok) return;

  try {
    const res = await apiFetch(`/api/feedings/${item.id}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('取り消しに失敗しました');
      return;
    }
    const updated = await res.json();
    state.status = updated;
    showToast('記録を取り消しました');
    render();
  } catch (err) {
    if (err && err.status === 401) return;
    showToast('通信エラーが発生しました');
  }
}

/* QR Modal */
function buildBowlUrl() {
  const url = new URL(window.location.origin);
  url.searchParams.set('src', 'qr');
  if (state.familyKey) {
    url.searchParams.set('k', state.familyKey);
  }
  return url.toString();
}

async function openQrModal() {
  const dogName = state.status?.settings?.dogName || 'わんこ';
  state.qrTargetUrl = buildBowlUrl();
  el.qrCardTitle.textContent = `${dogName}のごはんあげた？`;
  el.qrCardUrl.textContent = state.qrTargetUrl;
  el.qrSvgWrap.innerHTML = '<span class="qr-loading">QRコード生成中...</span>';
  openModal('qr-modal');

  try {
    const qrApiUrl = `/api/qr.svg?url=${encodeURIComponent(state.qrTargetUrl)}`;
    const res = await apiFetch(qrApiUrl);
    if (!res.ok) throw new Error('QR fetch failed');
    const svg = await res.text();
    state.qrSvgRaw = svg;
    el.qrSvgWrap.innerHTML = svg;
  } catch (err) {
    if (err && err.status === 401) return;
    el.qrSvgWrap.innerHTML = '<span class="qr-loading">QRコードの読み込みに失敗しました</span>';
  }
}

async function downloadQrCardPng() {
  if (!state.qrSvgRaw) {
    showToast('QRコードの生成を待っています');
    return;
  }

  const dogName = state.status?.settings?.dogName || 'わんこ';
  const width = 720;
  const height = 920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Dashed cut border
  ctx.strokeStyle = '#CBB89D';
  ctx.lineWidth = 6;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.setLineDash([]);

  // Header badge
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 140, 62, 280, 48, 24);
  ctx.fill();

  ctx.fillStyle = '#92400E';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🐾 ごはん確認コード', width / 2, 94);

  // Title & subtitle
  ctx.fillStyle = '#2B2118';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(`${dogName}のごはんあげた？`, width / 2, 168);

  ctx.fillStyle = '#6E5D4F';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('あげる前にカメラで読み取って確認！', width / 2, 214);

  // Draw QR SVG onto canvas
  const svgBlob = new Blob([state.qrSvgRaw], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = svgUrl;
    });

    const qrSize = 520;
    const qrX = (width - qrSize) / 2;
    const qrY = 256;
    ctx.strokeStyle = '#EADFCE';
    ctx.lineWidth = 3;
    ctx.strokeRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);
    ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

    ctx.fillStyle = '#9A8878';
    ctx.font = '18px sans-serif';
    ctx.fillText(state.qrTargetUrl, width / 2, 838);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'wanko-gohan-qr-card.png';
    a.click();
    showToast('QRカードをPNG画像で保存しました');
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/* Settings Modal */
function populateHourSelects() {
  for (let h = 0; h <= 11; h++) {
    const opt = document.createElement('option');
    opt.value = String(h);
    opt.textContent = `${String(h).padStart(2, '0')}:00〜`;
    el.settingMorningHour.appendChild(opt);
  }
  for (let h = 12; h <= 23; h++) {
    const opt = document.createElement('option');
    opt.value = String(h);
    opt.textContent = `${String(h).padStart(2, '0')}:00〜`;
    el.settingEveningHour.appendChild(opt);
  }
}

function openSettingsModal() {
  const settings = state.status?.settings;
  if (!settings) return;
  el.settingDogName.value = settings.dogName;
  el.settingMembers.value = settings.familyMembers.join(', ');
  el.settingMorningHour.value = String(settings.morningStartHour);
  el.settingEveningHour.value = String(settings.eveningStartHour);
  openModal('settings-modal');
}

async function saveSettings(event) {
  event.preventDefault();
  const dogName = el.settingDogName.value.trim();
  const familyMembers = el.settingMembers.value
    .split(/[,、\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const morningStartHour = Number.parseInt(el.settingMorningHour.value, 10);
  const eveningStartHour = Number.parseInt(el.settingEveningHour.value, 10);

  if (familyMembers.length === 0) {
    showToast('家族メンバーを1人以上入力してください');
    return;
  }

  try {
    const res = await apiFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dogName,
        familyMembers,
        morningStartHour,
        eveningStartHour,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      showToast(errData.message || '設定の保存に失敗しました');
      return;
    }

    const updated = await res.json();
    state.status = updated;
    syncSelectedFeeder();
    closeModal('settings-modal');
    showToast('設定を保存しました');
    render();
  } catch (err) {
    if (err && err.status === 401) return;
    showToast('通信エラーが発生しました');
  }
}

/* Modal Helpers */
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('hidden');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('hidden');
}

/* Bootstrapping */
function handleQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const keyFromUrl = params.get('k')?.trim();
  if (keyFromUrl) {
    state.familyKey = keyFromUrl;
    localStorage.setItem(STORAGE_FAMILY_KEY, keyFromUrl);
  }
  if (params.get('src') === 'qr') {
    el.qrSourceBanner.classList.remove('hidden');
  }
}

function registerEvents() {
  el.refreshBtn.addEventListener('click', () => fetchStatus(true));
  el.openQrBtn.addEventListener('click', openQrModal);
  el.openSettingsBtn.addEventListener('click', openSettingsModal);
  el.feedBtn.addEventListener('click', () => submitFeeding(false));
  el.confirmForceFeedBtn.addEventListener('click', () => submitFeeding(true));

  el.undoLatestBtn.addEventListener('click', () => {
    if (state.status?.latest) {
      handleDeleteFeeding(state.status.latest);
    }
  });

  el.printQrBtn.addEventListener('click', () => window.print());
  el.downloadQrBtn.addEventListener('click', downloadQrCardPng);
  el.settingsForm.addEventListener('submit', saveSettings);

  el.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = el.authKeyInput.value.trim();
    if (!key) return;
    state.familyKey = key;
    localStorage.setItem(STORAGE_FAMILY_KEY, key);
    el.authErrorText.classList.add('hidden');
    try {
      const res = await fetch('/api/status', {
        cache: 'no-store',
        headers: { 'X-Family-Key': key },
      });
      if (res.status === 401) {
        el.authErrorText.classList.remove('hidden');
        return;
      }
      const data = await res.json();
      state.status = data;
      syncSelectedFeeder();
      closeModal('auth-modal');
      render();
    } catch {
      showToast('通信エラーが発生しました');
    }
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close')));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && backdrop.id !== 'auth-modal') {
        backdrop.classList.add('hidden');
      }
    });
  });

  window.addEventListener('online', () => {
    state.isOffline = false;
    syncOfflineBanner();
    fetchStatus(true);
  });

  window.addEventListener('offline', () => {
    state.isOffline = true;
    syncOfflineBanner();
  });

  // Auto-refresh whenever user switches back to the PWA or scans QR again
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      fetchStatus(false);
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal in dev environments without HTTPS
    });
  }
}

populateHourSelects();
handleQueryParams();
registerEvents();
registerServiceWorker();
fetchStatus(false);
