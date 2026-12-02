/* ═══════════════════════════════════════════════════
   ANIME AI // ChatGPT-Style Multilingual Frontend
   ═══════════════════════════════════════════════════ */

const LANGUAGES = [
  { code: 'ja', label: '🇯🇵 日本語 (Japanese - Default)', bcp47: 'ja-JP' },
  { code: 'auto', label: '🌐 Auto-Detect Language', bcp47: 'ja-JP' },
  { code: 'en', label: '🇺🇸 English', bcp47: 'en-US' },
  { code: 'ta', label: '🇮🇳 தமிழ் (Tamil)', bcp47: 'ta-IN' },
  { code: 'hi', label: '🇮🇳 हिन्दी (Hindi)', bcp47: 'hi-IN' },
  { code: 'te', label: '🇮🇳 తెలుగు (Telugu)', bcp47: 'te-IN' },
  { code: 'ml', label: '🇮🇳 മലയാളം (Malayalam)', bcp47: 'ml-IN' },
  { code: 'kn', label: '🇮🇳 ಕನ್ನಡ (Kannada)', bcp47: 'kn-IN' },
  { code: 'ar', label: '🇸🇦 العربية (Arabic)', bcp47: 'ar-SA' },
  { code: 'ko', label: '🇰🇷 한국어 (Korean)', bcp47: 'ko-KR' },
  { code: 'es', label: '🇪🇸 Español (Spanish)', bcp47: 'es-ES' },
  { code: 'fr', label: '🇫🇷 Français (French)', bcp47: 'fr-FR' },
  { code: 'de', label: '🇩🇪 Deutsch (German)', bcp47: 'de-DE' },
  { code: 'zh', label: '🇨🇳 中文 (Chinese)', bcp47: 'zh-CN' }
];

const state = {
  activeCharId: 'tanjiro',
  panel: 'chat',
  galleryCategory: 'all',
  language: localStorage.getItem('anime_ai_lang') || 'ja',
  spoilerMode: 'no-spoilers',
  autoSpeak: true,
  subtitles: true,
  muted: false,
  paused: false,
  selectedVoiceURI: '',
  favOnly: false,
  favorites: [],
  customCharacters: [],
  histories: {},
  avatarCache: {},
  voiceDb: {},
  resolvedVoices: {},
  lastSpoken: '',
  lastLang: 'en'
};

function allCharacters() {
  return [...BASE_CHARACTERS, ...(state.customCharacters || [])];
}
function getChar(id) {
  return allCharacters().find(ch => ch.id === id);
}
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function formatTime(d = new Date()) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function fallbackSvg(char, size = 64) {
  const p = char.palette || { hair: '#1e293b', eyes: '#38bdf8', outfit: char.color || '#06b6d4' };
  return `
    <svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-label="${escapeHtml(char.name)}">
      <rect width="120" height="120" fill="#181b28"/>
      <path d="M22 118 C25 88, 42 82, 60 82 C78 82, 95 88, 98 118 Z" fill="${p.outfit}"/>
      <circle cx="60" cy="54" r="24" fill="#ffe5d0"/>
      <path d="M34 52 C34 26, 86 26, 86 52 C78 40, 68 38, 60 44 C52 38, 42 40, 34 52 Z" fill="${p.hair}"/>
      <circle cx="50" cy="54" r="4" fill="${p.eyes}"/>
      <circle cx="70" cy="54" r="4" fill="${p.eyes}"/>
      <path d="M54 67 Q60 72 66 67" stroke="#be123c" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>
  `;
}

const AVATAR_LS_KEY = 'anime_ai_avatar_cache_v1';

function loadAvatarCache() {
  try {
    return JSON.parse(localStorage.getItem(AVATAR_LS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveAvatarCache() {
  try {
    localStorage.setItem(AVATAR_LS_KEY, JSON.stringify(state.avatarCache));
  } catch (_) {}
}

window.__handleAvatarErr = function (imgEl, charId, size) {
  const ch = getChar(charId);
  if (!ch || !imgEl.parentElement) return;
  imgEl.parentElement.innerHTML = fallbackSvg(ch, size);
};

function avatarHtml(char, size = 48) {
  const url = char.image || state.avatarCache[char.id];
  if (url) {
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(char.name)}" loading="lazy" onerror="window.__handleAvatarErr(this, '${escapeHtml(char.id)}', ${size})" />`;
  }
  return fallbackSvg(char, size);
}

async function fetchClientAniListAvatar(char) {
  try {
    const query = `
      query ($search: String) {
        Page(perPage: 5) {
          characters(search: $search) {
            name { full }
            image { large medium }
            media(perPage: 5) {
              nodes { title { romaji english } }
            }
          }
        }
      }
    `;
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: char.name } })
    });
    if (!res.ok) return '';
    const json = await res.json();
    const candidates = json?.data?.Page?.characters || [];
    if (!candidates.length) return '';

    const targetAnime = char.anime.toLowerCase();
    const matched = candidates.find(cand =>
      (cand.media?.nodes || []).some(m => {
        const r = (m.title?.romaji || '').toLowerCase();
        const e = (m.title?.english || '').toLowerCase();
        return r.includes(targetAnime) || e.includes(targetAnime) || targetAnime.includes(r) || targetAnime.includes(e);
      })
    ) || candidates[0];

    return matched?.image?.large || matched?.image?.medium || '';
  } catch {
    return '';
  }
}

async function preloadAllAvatars() {
  Object.assign(state.avatarCache, loadAvatarCache());
  const chars = allCharacters().filter(c => !c.image && !state.avatarCache[c.id]);
  if (chars.length === 0) return;

  try {
    const res = await fetch('/api/avatars/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characters: chars.map(c => ({ id: c.id, name: c.name, anime: c.anime })) })
    });
    if (res.ok) {
      const data = await res.json();
      const map = data.avatars || {};
      for (const [id, url] of Object.entries(map)) {
        if (url) state.avatarCache[id] = url;
      }
    }
  } catch (_) {}

  // Resolve any remaining characters directly from browser AniList with anime-series verification
  const remaining = allCharacters().filter(c => !c.image && !state.avatarCache[c.id]);
  for (let i = 0; i < remaining.length; i += 6) {
    const batch = remaining.slice(i, i + 6);
    await Promise.all(batch.map(async ch => {
      const url = await fetchClientAniListAvatar(ch);
      if (url) state.avatarCache[ch.id] = url;
    }));
    saveAvatarCache();
    renderSidebarList();
    renderChatHeader();
    renderMessages();
    if (state.panel === 'gallery') renderGallery();
    const tanjiro = getChar('tanjiro');
    const welcomeEl = document.getElementById('welcomeAvatar');
    if (welcomeEl && tanjiro) welcomeEl.innerHTML = avatarHtml(tanjiro, 220);
  }
}

async function ensureAvatar(char) {
  if (!char || char.image || state.avatarCache[char.id]) return;
  try {
    const res = await fetch(`/api/avatar?id=${encodeURIComponent(char.id)}&name=${encodeURIComponent(char.name)}`);
    const data = await res.json();
    let url = data.url || '';
    if (!url) url = await fetchClientAniListAvatar(char);
    if (url) {
      state.avatarCache[char.id] = url;
      saveAvatarCache();
      if (state.activeCharId === char.id) {
        renderChatHeader();
        renderMessages();
      }
      renderSidebarList();
    }
  } catch (_) {}
}

// ── Server Persistence ──
async function syncServer() {
  try {
    const [hRes, sRes, imgRes, voiceRes] = await Promise.all([
      fetch('/api/health'),
      fetch('/api/store'),
      fetch('/api/character-images'),
      fetch('/api/character-voices')
    ]);
    if (hRes.ok) {
      const h = await hRes.json();
      const el = document.getElementById('llmStatusText');
      if (h.llmConfigured) {
        el.textContent = `AI Ready (${h.provider.toUpperCase()})`;
        el.classList.add('ok');
      } else {
        el.textContent = 'Local / Wiki Mode';
        el.classList.remove('ok');
      }
    }
    if (sRes.ok) {
      const s = await sRes.json();
      state.favorites = s.favorites || [];
      state.customCharacters = s.customCharacters || [];
      state.histories = s.histories || {};
    }
    if (imgRes.ok) {
      const imgData = await imgRes.json();
      for (const item of (imgData.images || [])) {
        if (item.verified && item.image) state.avatarCache[item.id] = item.image;
      }
      saveAvatarCache();
    }
    if (voiceRes.ok) {
      const vData = await voiceRes.json();
      for (const v of (vData.voices || [])) {
        state.voiceDb[v.id] = v;
      }
    }
  } catch (_) {}
}

async function saveStore() {
  try {
    await fetch('/api/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        favorites: state.favorites,
        customCharacters: state.customCharacters,
        histories: state.histories
      })
    });
  } catch (_) {}
}

// ── Voice TTS (Speak, Pause/Resume, Mute, Voice Selection, Subtitles) ──
function populateVoices() {
  if (!('speechSynthesis' in window)) return;
  const sel = document.getElementById('voiceSelect');
  const voices = window.speechSynthesis.getVoices();
  sel.innerHTML = '<option value="">Default System Voice</option>' +
    voices.map(v => `<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(v.name)} (${escapeHtml(v.lang)})</option>`).join('');
  if (state.selectedVoiceURI) sel.value = state.selectedVoiceURI;
}

let activeAudio = null;

function charHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

const CHARACTER_VOICE_TUNING = {
  tanjiro: { pitch: 1.06, rate: 0.98, gender: 'male', style: 'Warm & Earnest' },
  nezuko: { pitch: 1.32, rate: 0.94, gender: 'female', style: 'Soft & Gentle' },
  zenitsu: { pitch: 1.22, rate: 1.12, gender: 'male', style: 'High & Expressive' },
  muzan: { pitch: 0.74, rate: 0.88, gender: 'male', style: 'Cold & Commanding' },
  naruto: { pitch: 1.12, rate: 1.08, gender: 'male', style: 'Energetic & Bold' },
  sasuke: { pitch: 0.84, rate: 0.94, gender: 'male', style: 'Cool & Focused' },
  hinata: { pitch: 1.24, rate: 0.88, gender: 'female', style: 'Shy & Sweet' },
  itachi: { pitch: 0.78, rate: 0.88, gender: 'male', style: 'Calm & Philosophical' },
  madara: { pitch: 0.72, rate: 0.86, gender: 'male', style: 'Deep & Regal' },
  luffy: { pitch: 1.16, rate: 1.10, gender: 'male', style: 'Cheerful & Carefree' },
  nami: { pitch: 1.18, rate: 1.02, gender: 'female', style: 'Sharp & Witty' },
  zoro: { pitch: 0.78, rate: 0.90, gender: 'male', style: 'Gruff & Stoic' },
  doflamingo: { pitch: 0.92, rate: 1.02, gender: 'male', style: 'Theatrical & Mocking' },
  goku: { pitch: 1.10, rate: 1.06, gender: 'male', style: 'Upbeat & Pure' },
  bulma: { pitch: 1.16, rate: 1.04, gender: 'female', style: 'Bright & Confident' },
  vegeta: { pitch: 0.82, rate: 0.98, gender: 'male', style: 'Proud & Intense' },
  frieza: { pitch: 1.06, rate: 0.94, gender: 'male', style: 'Polite & Menacing' },
  eren: { pitch: 0.88, rate: 0.98, gender: 'male', style: 'Fierce & Driven' },
  mikasa: { pitch: 1.02, rate: 0.92, gender: 'female', style: 'Calm & Protective' },
  levi: { pitch: 0.76, rate: 0.92, gender: 'male', style: 'Direct & Disciplined' },
  reiner: { pitch: 0.80, rate: 0.90, gender: 'male', style: 'Heavy & Stoic' },
  yuji: { pitch: 1.08, rate: 1.04, gender: 'male', style: 'Friendly & Spirited' },
  nobara: { pitch: 1.14, rate: 1.05, gender: 'female', style: 'Bold & Sassy' },
  gojo: { pitch: 0.96, rate: 1.05, gender: 'male', style: 'Playful & Confident' },
  sukuna: { pitch: 0.70, rate: 0.84, gender: 'male', style: 'Ancient & Intimidating' },
  deku: { pitch: 1.12, rate: 1.03, gender: 'male', style: 'Earnest & Analytical' },
  uraraka: { pitch: 1.26, rate: 1.02, gender: 'female', style: 'Bright & Cheerful' },
  bakugo: { pitch: 0.94, rate: 1.14, gender: 'male', style: 'Fierce & Fast' },
  shigaraki: { pitch: 0.82, rate: 0.90, gender: 'male', style: 'Raspy & Cynical' },
  l: { pitch: 0.92, rate: 0.90, gender: 'male', style: 'Quiet & Analytical' },
  misa: { pitch: 1.30, rate: 1.08, gender: 'female', style: 'Bubbly & Idol-like' },
  light: { pitch: 0.90, rate: 0.98, gender: 'male', style: 'Composed & Confident' },
  ichigo: { pitch: 0.90, rate: 1.02, gender: 'male', style: 'Blunt & Protective' },
  rukia: { pitch: 1.08, rate: 0.96, gender: 'female', style: 'Dignified & Crisp' },
  aizen: { pitch: 0.78, rate: 0.86, gender: 'male', style: 'Smooth & Calculating' },
  takemichi: { pitch: 1.08, rate: 1.02, gender: 'male', style: 'Emotional & Determined' },
  mikey: { pitch: 0.94, rate: 0.95, gender: 'male', style: 'Chill & Commanding' },
  jinwoo: { pitch: 0.78, rate: 0.90, gender: 'male', style: 'Deep & Composed' },
  haein: { pitch: 1.12, rate: 0.96, gender: 'female', style: 'Graceful & Clear' },
  asta: { pitch: 1.15, rate: 1.14, gender: 'male', style: 'Loud & Unstoppable' },
  noelle: { pitch: 1.18, rate: 1.02, gender: 'female', style: 'Proud & Elegant' },
  gon: { pitch: 1.18, rate: 1.06, gender: 'male', style: 'Youthful & Curious' },
  killua: { pitch: 1.04, rate: 1.05, gender: 'male', style: 'Sharp & Playful' },
  hisoka: { pitch: 1.02, rate: 0.88, gender: 'male', style: 'Smooth & Unpredictable' },
  denji: { pitch: 1.04, rate: 1.08, gender: 'male', style: 'Scrappy & Casual' },
  power: { pitch: 1.22, rate: 1.10, gender: 'female', style: 'Loud & Chaotic' },
  makima: { pitch: 1.00, rate: 0.84, gender: 'female', style: 'Soft & Hypnotic' },
  loid: { pitch: 0.88, rate: 0.96, gender: 'male', style: 'Polished & Professional' },
  yor: { pitch: 1.16, rate: 0.96, gender: 'female', style: 'Polite & Gentle' },
  anya: { pitch: 1.42, rate: 1.06, gender: 'female', style: 'Cute & Childlike' },
  edward: { pitch: 1.04, rate: 1.06, gender: 'male', style: 'Fiery & Clever' },
  winry: { pitch: 1.16, rate: 1.02, gender: 'female', style: 'Warm & Energetic' },
  'hinata-shoyo': { pitch: 1.18, rate: 1.10, gender: 'male', style: 'Hyper & Positive' },
  kageyama: { pitch: 0.88, rate: 0.98, gender: 'male', style: 'Strict & Focused' },
  saitama: { pitch: 0.94, rate: 0.92, gender: 'male', style: 'Deadpan & Chill' },
  genos: { pitch: 0.90, rate: 1.00, gender: 'male', style: 'Formal & Precise' },
  kirito: { pitch: 0.94, rate: 0.98, gender: 'male', style: 'Calm & Steady' },
  asuna: { pitch: 1.14, rate: 1.00, gender: 'female', style: 'Warm & Strategic' },
  ash: { pitch: 1.12, rate: 1.06, gender: 'male', style: 'Adventurous & Upbeat' },
  pikachu: { pitch: 1.48, rate: 1.12, gender: 'male', style: 'Playful Electric' },
  natsu: { pitch: 1.08, rate: 1.09, gender: 'male', style: 'Fired-Up & Loud' },
  erza: { pitch: 0.96, rate: 0.94, gender: 'female', style: 'Strong & Disciplined' },
  isagi: { pitch: 1.04, rate: 1.02, gender: 'male', style: 'Focused & Determined' }
};

const VOICE_PREFS_KEY = 'anime_ai_voice_prefs_v2';

const VOICE_ARCHETYPES = {
  // Male Hero & Side Voices
  'male-hero-calm': { label: 'Male · Calm & Confident Hero', gender: 'male', pitch: 0.94, rate: 0.96, volume: 0.98 },
  'male-hero-funny': { label: 'Male · Funny & Energetic Hero', gender: 'male', pitch: 1.12, rate: 1.09, volume: 1.0 },
  'male-young': { label: 'Male · Young Anime Boy', gender: 'male', pitch: 1.20, rate: 1.08, volume: 0.98 },
  'male-deep': { label: 'Male · Deep & Powerful', gender: 'male', pitch: 0.78, rate: 0.92, volume: 1.0 },
  'male-calm': { label: 'Male · Calm & Mature', gender: 'male', pitch: 0.86, rate: 0.94, volume: 0.95 },
  'male-soft': { label: 'Male · Soft & Friendly', gender: 'male', pitch: 1.04, rate: 0.97, volume: 0.94 },
  // Male Villain Voices
  'male-villain': { label: 'Male Villain · Deep & Threatening', gender: 'male', pitch: 0.68, rate: 0.84, volume: 1.0 },
  'male-villain-calm': { label: 'Male Villain · Cold & Frightening', gender: 'male', pitch: 0.76, rate: 0.86, volume: 0.96 },
  'male-villain-theatrical': { label: 'Male Villain · Mocking & Dangerous', gender: 'male', pitch: 0.94, rate: 1.02, volume: 1.0 },
  // Female Heroine & Side Voices
  'female-soft': { label: 'Female · Cute & Sweet', gender: 'female', pitch: 1.26, rate: 0.91, volume: 0.92 },
  'female-young': { label: 'Female · Young Anime Girl', gender: 'female', pitch: 1.40, rate: 1.06, volume: 0.98 },
  'female-calm': { label: 'Female · Calm & Gentle', gender: 'female', pitch: 1.08, rate: 0.94, volume: 0.94 },
  'female-heroine': { label: 'Female · Funny & Cheerful', gender: 'female', pitch: 1.20, rate: 1.06, volume: 1.0 },
  'female-mature': { label: 'Female · Mature & Emotional', gender: 'female', pitch: 0.98, rate: 0.90, volume: 0.95 },
  'female-warrior': { label: 'Female · Confident & Powerful', gender: 'female', pitch: 0.96, rate: 0.96, volume: 1.0 },
  // Female Villain Voices
  'female-villain-cold': { label: 'Female Villain · Cold & Frightening', gender: 'female', pitch: 0.94, rate: 0.84, volume: 0.94 },
  'female-villain-dark': { label: 'Female Villain · Dark & Mysterious', gender: 'female', pitch: 0.88, rate: 0.88, volume: 0.98 }
};

const EMOTION_MODIFIERS = {
  neutral: { pitchDelta: 0, rateMult: 1.0, volMult: 1.0 },
  happy: { pitchDelta: 0.08, rateMult: 1.06, volMult: 1.0 },
  funny: { pitchDelta: 0.10, rateMult: 1.10, volMult: 1.0 },
  excited: { pitchDelta: 0.14, rateMult: 1.14, volMult: 1.0 },
  confident: { pitchDelta: -0.02, rateMult: 1.02, volMult: 1.0 },
  serious: { pitchDelta: -0.06, rateMult: 0.92, volMult: 0.98 },
  mysterious: { pitchDelta: -0.07, rateMult: 0.86, volMult: 0.88 },
  whispering: { pitchDelta: -0.04, rateMult: 0.85, volMult: 0.52 },
  sad: { pitchDelta: -0.08, rateMult: 0.84, volMult: 0.85 },
  crying: { pitchDelta: -0.10, rateMult: 0.78, volMult: 0.80 },
  scared: { pitchDelta: 0.16, rateMult: 1.15, volMult: 0.88 },
  angry: { pitchDelta: -0.04, rateMult: 1.12, volMult: 1.0 },
  shouting: { pitchDelta: 0.10, rateMult: 1.16, volMult: 1.0 },
  romantic: { pitchDelta: 0.04, rateMult: 0.88, volMult: 0.86 }
};

const CHAR_LANG_PREFS_KEY = 'anime_ai_char_lang_v1';
function loadCharLangs() {
  try { return JSON.parse(localStorage.getItem(CHAR_LANG_PREFS_KEY) || '{}'); } catch { return {}; }
}
function saveCharLang(charId, lang) {
  if (!charId) return;
  const map = loadCharLangs();
  map[charId] = lang;
  try { localStorage.setItem(CHAR_LANG_PREFS_KEY, JSON.stringify(map)); } catch (_) {}
}

function loadVoicePrefs() {
  try { return JSON.parse(localStorage.getItem(VOICE_PREFS_KEY) || '{}'); } catch { return {}; }
}
function saveVoicePrefs(prefs) {
  try { localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
}

function detectEmotionFromText(text) {
  const s = String(text || '');
  const low = s.toLowerCase();
  if (/(\*whispers?\*|quietly|secret|shh|そっと)/i.test(s)) return 'whispering';
  if (/(sob|cry|tears|😭|😢|泣)/i.test(s)) return 'crying';
  if (/(scared|afraid|terrified|waaah|😨|怖)/i.test(s)) return 'scared';
  if (/(love|heart|dear|romantic|💖|好き|愛)/i.test(low)) return 'romantic';
  if (/(!!+|SHOUT|FIGHT|BASTARD|DAMN|くそ|てめえ)/.test(s)) return 'shouting';
  if (/(angry|furious|fool|tch|😠|怒)/i.test(low)) return 'angry';
  if (/(sorry|sad|miss|pain|alone|悲|ごめん)/i.test(low)) return 'sad';
  if (/(shishishi|waku waku|awesome|fired up|excited|⚡|やった)/i.test(low)) return 'excited';
  if (/(haha|hehe|lol|shishishi|funny|joke|😂|😄|笑)/i.test(low)) return 'funny';
  if (/(mystery|secret|shadow|plan|since when|fufu|🕵|謎)/i.test(low)) return 'mysterious';
  if (/(i'd win|obviously|strongest|trust me|believe it|😎)/i.test(low)) return 'confident';
  if (/(happy|glad|welcome|smile|😊|うれしい|ありがとう)/i.test(low)) return 'happy';
  if (/(must|focus|truth|strategy|serious|覚悟)/i.test(low)) return 'serious';
  return 'neutral';
}

function defaultArchetypeForChar(char) {
  if (!char) return 'male-hero-calm';
  const base = CHARACTER_VOICE_TUNING[char.id] || {
    pitch: char.voice?.pitch || 1,
    rate: char.voice?.rate || 1,
    gender: (char.role === 'Heroine') ? 'female' : 'male'
  };
  if (base.gender === 'female') {
    if (char.role === 'Villain') {
      return char.id === 'makima' ? 'female-villain-cold' : 'female-villain-dark';
    }
    if (char.id === 'anya' || char.id === 'nezuko' || char.id === 'misa') return 'female-young';
    if (char.id === 'erza' || char.id === 'nobara') return 'female-warrior';
    if (char.id === 'power' || char.id === 'bulma' || char.id === 'nami' || char.id === 'winry') return 'female-heroine';
    if (char.id === 'hinata' || char.id === 'uraraka') return 'female-soft';
    if (char.id === 'yor' || char.id === 'noelle' || char.id === 'asuna') return 'female-mature';
    return 'female-calm';
  }
  if (char.role === 'Villain') {
    if (char.id === 'aizen' || char.id === 'light') return 'male-villain-calm';
    if (char.id === 'doflamingo' || char.id === 'hisoka' || char.id === 'frieza' || char.id === 'shigaraki') return 'male-villain-theatrical';
    return 'male-villain';
  }
  if (char.id === 'itachi') return 'male-villain-calm';
  if (char.id === 'gon' || char.id === 'killua' || char.id === 'zenitsu' || char.id === 'ash' || char.id === 'hinata-shoyo' || char.id === 'takemichi' || char.id === 'pikachu') return 'male-young';
  if (char.id === 'luffy' || char.id === 'naruto' || char.id === 'goku' || char.id === 'denji' || char.id === 'natsu' || char.id === 'asta') return 'male-hero-funny';
  if (char.id === 'levi' || char.id === 'zoro' || char.id === 'vegeta' || char.id === 'jinwoo') return 'male-deep';
  if (char.id === 'l' || char.id === 'loid' || char.id === 'saitama' || char.id === 'sasuke') return 'male-calm';
  if (char.id === 'tanjiro' || char.id === 'deku') return 'male-soft';
  return 'male-hero-calm';
}

function getEffectiveVoiceConfig(char) {
  if (!char) return { archetype: 'male-hero-calm', ...VOICE_ARCHETYPES['male-hero-calm'], voiceURI: '' };
  const allPrefs = loadVoicePrefs();
  const saved = allPrefs[char.id];
  const dbVoice = state.voiceDb?.[char.id];
  const base = CHARACTER_VOICE_TUNING[char.id] || {
    pitch: dbVoice?.pitch || 1,
    rate: dbVoice?.rate || 1,
    gender: dbVoice?.gender || (char.role === 'Heroine' ? 'female' : 'male')
  };
  const archetypeKey = saved?.archetype || dbVoice?.archetype || defaultArchetypeForChar(char);
  const arch = VOICE_ARCHETYPES[archetypeKey] || VOICE_ARCHETYPES['male-hero-calm'];
  const microPitch = ((charHash(char.id) % 5) - 2) * 0.015;
  const microRate = ((charHash(char.id + '_r') % 5) - 2) * 0.01;
  return {
    archetype: archetypeKey,
    gender: dbVoice?.gender || arch.gender,
    defaultEmotion: dbVoice?.defaultEmotion || 'neutral',
    pitch: saved?.pitch ?? dbVoice?.pitch ?? Number(((base.pitch ?? arch.pitch) + microPitch).toFixed(2)),
    rate: saved?.rate ?? dbVoice?.rate ?? Number(((base.rate ?? arch.rate) + microRate).toFixed(2)),
    volume: saved?.volume ?? dbVoice?.volume ?? arch.volume ?? 1.0,
    voiceURI: saved?.voiceURI ?? state.selectedVoiceURI ?? ''
  };
}

function getCharVoiceTuning(char) {
  const cfg = getEffectiveVoiceConfig(char);
  const base = CHARACTER_VOICE_TUNING[char?.id] || {};
  return { ...cfg, style: VOICE_ARCHETYPES[cfg.archetype]?.label || base.style || 'Custom' };
}

const FEMALE_VOICE_RE = /female|woman|girl|nanami|haruka|ayumi|sayaka|kyoko|o-ren|zira|samantha|aria|jenny|ana|lekha|heera|kalpana|victoria|karen|natasha|libby|sonia|clara|emma|olivia|swara|valluvar|shruti|neerja/i;
const MALE_VOICE_RE = /\bmale\b|\bman\b|david|mark|guy|christopher|steffan|keita|ichiro|otoya|hattori|ravi|hemant|daniel|alex|george|ryan|prabhat|madhur|william|eric|andrew|brian|roger/i;

function isFemaleVoiceName(name) {
  return FEMALE_VOICE_RE.test(name) && !MALE_VOICE_RE.test(name);
}

function isMaleVoiceName(name) {
  return MALE_VOICE_RE.test(name) && !FEMALE_VOICE_RE.test(name);
}

function pickBestVoiceForLang(langCode, char) {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const cfg = getEffectiveVoiceConfig(char);
  const preferFemale = (char?.gender || cfg.gender) === 'female';

  if (cfg.voiceURI) {
    const manual = voices.find(v => v.voiceURI === cfg.voiceURI);
    if (manual) return manual;
  }

  const langObj = LANGUAGES.find(l => l.code === langCode) || LANGUAGES[1];
  const prefix = langObj.bcp47.split('-')[0].toLowerCase();
  const matching = voices.filter(v => v.lang.toLowerCase().startsWith(prefix));
  const pool = matching.length ? matching : voices;

  // Strict gender-locked voice selection (cached per character + language for 100% consistency)
  const cacheKey = `${char?.id || 'default'}:${prefix}`;
  if (state.resolvedVoices[cacheKey]) {
    const cached = voices.find(v => v.voiceURI === state.resolvedVoices[cacheKey]);
    if (cached) return cached;
  }

  let selected = null;
  const gendered = pool.filter(v => preferFemale ? isFemaleVoiceName(v.name) : isMaleVoiceName(v.name));
  if (gendered.length) {
    const idx = char ? charHash(char.id) % gendered.length : 0;
    selected = gendered[idx];
  } else {
    const nonOpposite = pool.filter(v => preferFemale ? !isMaleVoiceName(v.name) : !isFemaleVoiceName(v.name));
    const finalPool = nonOpposite.length ? nonOpposite : pool;
    const idx = char ? charHash(char.id) % finalPool.length : 0;
    selected = finalPool[idx];
  }

  if (selected) state.resolvedVoices[cacheKey] = selected.voiceURI;
  return selected;
}

function setSpeakingVisual(active) {
  document.getElementById('headerAvatar')?.classList.toggle('is-speaking', active);
  document.getElementById('emptyCharPic')?.classList.toggle('is-speaking', active);
}

function unlockSpeech() {
  if (!('speechSynthesis' in window)) return;
  try { window.speechSynthesis.resume(); } catch (_) {}
}

function stopAllSpeech() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  window.speechSynthesis?.cancel();
  setSpeakingVisual(false);
  const subBar = document.getElementById('liveSubtitleBar');
  if (subBar) subBar.hidden = true;
}

function speakWithWebSpeech(text, langCode, char, showSub, hideSub, emotionOverride = 'auto') {
  if (!('speechSynthesis' in window)) return;
  const langObj = LANGUAGES.find(l => l.code === langCode) || LANGUAGES[1];
  const chosenVoice = pickBestVoiceForLang(langCode, char);
  const cfg = getEffectiveVoiceConfig(char);
  let emotion = (emotionOverride && emotionOverride !== 'auto') ? emotionOverride : detectEmotionFromText(text);
  if (emotion === 'neutral' && cfg.defaultEmotion) emotion = cfg.defaultEmotion;
  const em = EMOTION_MODIFIERS[emotion] || EMOTION_MODIFIERS.neutral;

  const chunks = (text.match(/[^.!?\n。！？]+[.!?\n。！？]*/g) || [text])
    .map(s => s.trim())
    .filter(Boolean);

  let idx = 0;
  function speakNext(useFallbackVoice = false) {
    if (idx >= chunks.length || state.muted) {
      setSpeakingVisual(false);
      hideSub();
      return;
    }
    const utter = new SpeechSynthesisUtterance(chunks[idx]);
    utter.lang = langObj.bcp47;
    if (!useFallbackVoice && chosenVoice) utter.voice = chosenVoice;

    // Enforce strict gender-appropriate pitch range for all intros & replies
    const isFemaleChar = (cfg.gender || char?.gender) === 'female';
    let targetPitch = cfg.pitch + em.pitchDelta;
    if (isFemaleChar) {
      const minFemalePitch = (cfg.archetype === 'female-villain-dark' || cfg.archetype === 'female-villain-cold') ? 0.92 : 1.04;
      targetPitch = Math.min(1.55, Math.max(minFemalePitch, targetPitch));
    } else {
      const osVoiceIsFemale = chosenVoice && isFemaleVoiceName(chosenVoice.name);
      const maxMalePitch = cfg.archetype === 'male-young' ? 1.26 : 1.04;
      targetPitch = osVoiceIsFemale
        ? Math.min(cfg.archetype === 'male-young' ? 0.86 : 0.76, Math.max(0.58, targetPitch * 0.72))
        : Math.min(maxMalePitch, Math.max(0.62, targetPitch));
    }
    utter.pitch = targetPitch;
    utter.rate = Math.min(1.45, Math.max(0.65, cfg.rate * em.rateMult));
    utter.volume = Math.min(1.0, Math.max(0.1, cfg.volume * em.volMult));

    utter.onstart = () => {
      setSpeakingVisual(true);
      showSub(emotion);
    };
    utter.onend = () => {
      idx += 1;
      speakNext(false);
    };
    utter.onerror = () => {
      if (!useFallbackVoice && chosenVoice) speakNext(true);
      else { idx += 1; speakNext(false); }
    };
    window.speechSynthesis.speak(utter);
  }
  speakNext(false);
}

const ttsBlobCache = new Map();

async function speakText(text, langCode = 'ja', char = null) {
  if (!state.autoSpeak || state.muted) return;
  stopAllSpeech();
  state.paused = false;
  document.getElementById('voicePauseBtn').textContent = '⏸';

  const emotionSel = document.getElementById('emotionSelect')?.value || 'auto';
  const showSub = (emotion) => {
    const bar = document.getElementById('liveSubtitleBar');
    const spk = document.getElementById('liveSubtitleSpeaker');
    const txt = document.getElementById('liveSubtitleText');
    if (!bar || !spk || !txt) return;
    if (!state.subtitles) { bar.hidden = true; return; }
    const who = char?.name || 'Anime AI';
    const tag = emotion && emotion !== 'neutral' ? ` (${emotion})` : '';
    spk.textContent = `${who}${tag}:`;
    txt.textContent = text;
    bar.hidden = false;
  };
  const hideSub = () => {
    setSpeakingVisual(false);
    const bar = document.getElementById('liveSubtitleBar');
    if (bar) bar.hidden = true;
  };

  // Try server neural TTS first (ElevenLabs streaming / OpenAI if configured)
  try {
    const cfg = getEffectiveVoiceConfig(char);
    const cacheKey = `${char?.id || 'default'}|${langCode}|${text.slice(0, 600)}`;
    let blob = ttsBlobCache.get(cacheKey);
    if (!blob) {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: langCode, character: { ...char, archetype: cfg.archetype } })
      });
      const ctype = res.headers.get('content-type') || '';
      if (res.ok && ctype.includes('audio/')) {
        blob = await res.blob();
        if (ttsBlobCache.size >= 30) {
          const oldest = ttsBlobCache.keys().next().value;
          if (oldest) ttsBlobCache.delete(oldest);
        }
        ttsBlobCache.set(cacheKey, blob);
      }
    }
    if (blob) {
      const url = URL.createObjectURL(blob);
      activeAudio = new Audio(url);
      activeAudio.volume = cfg.volume;
      activeAudio.onplay = () => {
        setSpeakingVisual(true);
        showSub(emotionSel !== 'auto' ? emotionSel : detectEmotionFromText(text));
      };
      activeAudio.onended = () => {
        hideSub();
        URL.revokeObjectURL(url);
      };
      await activeAudio.play();
      return;
    }
  } catch (_) {}

  speakWithWebSpeech(text, langCode, char, showSub, hideSub, emotionSel);
}

// ── Dedicated Welcome Page (Before Message Page) ──
const TANJIRO_LAUNCH_JA = 'こんにちは！ようこそ、Anime AIへ！僕は竈門炭治郎です。今日は何について話しましょうか？';
const TANJIRO_LAUNCH_EN = "Hello! Welcome to Anime AI! I'm Tanjiro Kamado. What would you like to talk about today?";

async function initWelcome() {
  const tanjiro = getChar('tanjiro');
  state.activeCharId = 'tanjiro';
  state.muted = false;

  const welcomeEl = document.getElementById('welcomeScreen');
  const appEl = document.getElementById('appLayout');
  const avatarBox = document.getElementById('welcomeAvatar');
  const subEl = document.getElementById('welcomeSubtitle');

  if (avatarBox) avatarBox.innerHTML = avatarHtml(tanjiro, 220);
  ensureAvatar(tanjiro).then(() => {
    if (avatarBox) avatarBox.innerHTML = avatarHtml(tanjiro, 220);
  });

  // Ensure Tanjiro's full greeting is in his chat thread
  const greetMsg = `「${TANJIRO_LAUNCH_JA}」\n"${TANJIRO_LAUNCH_EN}"`;
  if (!state.histories.tanjiro || state.histories.tanjiro.length === 0) {
    state.histories.tanjiro = [{ role: 'model', text: greetMsg, time: formatTime(), lang: 'ja' }];
    saveStore();
  }

  let enteredChat = false;
  const enterChat = () => {
    if (enteredChat) return;
    enteredChat = true;
    if (welcomeEl) welcomeEl.hidden = true;
    if (appEl) appEl.hidden = false;
    selectCharacter('tanjiro', false);
  };

  let hasSpokenWelcome = false;

  const playWelcomeVoice = (isAuto = false) => {
    if (hasSpokenWelcome) return;
    if (state.muted || !('speechSynthesis' in window)) return;
    try {
      if (!isAuto) window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const u = new SpeechSynthesisUtterance(TANJIRO_LAUNCH_JA);
      u.lang = 'ja-JP';
      const jpVoice = pickBestVoiceForLang('ja', tanjiro);
      if (jpVoice) u.voice = jpVoice;
      const cfg = getEffectiveVoiceConfig(tanjiro);
      u.pitch = cfg.pitch;
      u.rate = cfg.rate;
      u.volume = cfg.volume;

      u.onstart = () => {
        hasSpokenWelcome = true;
        if (subEl) subEl.textContent = `🔊 “${TANJIRO_LAUNCH_EN}”`;
      };
      u.onend = () => {
        if (subEl) subEl.textContent = `“${TANJIRO_LAUNCH_EN}”`;
      };
      window.speechSynthesis.speak(u);
    } catch (_) {}
  };

  // Speak automatically as soon as the welcome page opens (no click required)
  playWelcomeVoice(true);
  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (!hasSpokenWelcome) playWelcomeVoice(true);
    }, { once: true });
  }

  // Fallback if browser blocks unmuted autoplay on a fresh tab: play on first interaction
  const unlockOnce = e => {
    if (hasSpokenWelcome || enteredChat) return;
    if (e.target?.id === 'enterChatBtn') return;
    playWelcomeVoice(false);
    document.removeEventListener('pointerdown', unlockOnce);
    document.removeEventListener('keydown', unlockOnce);
  };
  document.addEventListener('pointerdown', unlockOnce);
  document.addEventListener('keydown', unlockOnce);

  document.getElementById('enterChatBtn')?.addEventListener('click', () => {
    unlockSpeech();
    if (!hasSpokenWelcome) playWelcomeVoice(false);
    enterChat();
  });
}

// ── Panel Switching ──
function switchPanel(panelName) {
  state.panel = panelName;
  document.querySelectorAll('.side-tab').forEach(b => b.classList.toggle('active', b.dataset.panel === panelName));
  document.querySelectorAll('.panel-view').forEach(p => { p.hidden = p.id !== `panel-${panelName}`; });
  if (panelName === 'gallery') renderGallery();
}

// ── Sidebar Character List (Only characters the user has talked to + active chat) ──
function hasUserTalkedTo(charId) {
  const hist = state.histories[charId] || [];
  return hist.some(m => m.role === 'user');
}

function renderSidebarList() {
  const q = document.getElementById('sideSearch').value.trim().toLowerCase();
  const anime = document.getElementById('sideAnimeFilter').value;
  const listEl = document.getElementById('sidebarCharList');
  listEl.innerHTML = '';

  const talkedList = allCharacters().filter(c => {
    const isTalkedOrActive = hasUserTalkedTo(c.id) || c.id === state.activeCharId;
    const mFav = !state.favOnly || state.favorites.includes(c.id);
    const mAnime = anime === 'all' || c.anime === anime;
    const mQ = !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q) || c.role.toLowerCase().includes(q);
    return isTalkedOrActive && mFav && mAnime && mQ;
  });

  for (const ch of talkedList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `side-char${state.activeCharId === ch.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="avatar-sm">${avatarHtml(ch, 38)}</div>
      <div class="side-char__info">
        <div class="side-char__name">${escapeHtml(ch.name)}</div>
        <div class="side-char__sub">${escapeHtml(ch.anime)} · ${escapeHtml(ch.role)}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      unlockSpeech();
      switchPanel('chat');
      selectCharacter(ch.id, true);
      document.getElementById('sidebar').classList.remove('open');
    });
    listEl.appendChild(btn);
  }

  const browseHint = document.createElement('button');
  browseHint.type = 'button';
  browseHint.className = 'btn btn--ghost btn--sm';
  browseHint.style.cssText = 'width:100%;margin-top:8px;font-size:0.76rem;';
  browseHint.textContent = '🎭 Browse all characters in Gallery →';
  browseHint.addEventListener('click', () => {
    switchPanel('gallery');
    document.getElementById('sidebar').classList.remove('open');
  });
  listEl.appendChild(browseHint);
}

// ── Select Character & Chat Rendering ──
function selectCharacter(charId, speakOpener = false) {
  const char = getChar(charId);
  if (!char) return;
  stopAllSpeech();
  state.activeCharId = charId;

  const rememberedLang = loadCharLangs()[charId] || 'ja';
  state.language = rememberedLang;
  const chatLangEl = document.getElementById('chatLangSelect');
  const settingsLangEl = document.getElementById('settingsLangSelect');
  if (chatLangEl) chatLangEl.value = rememberedLang;
  if (settingsLangEl) settingsLangEl.value = rememberedLang;

  ensureAvatar(char);
  renderSidebarList();
  renderChatHeader();
  renderMessages();
  document.getElementById('chatInput').placeholder =
    `Message ${char.name} in English, தமிழ், हिन्दी, 日本語, or any language...`;

  if (speakOpener) {
    const greet = getCharacterJapaneseGreeting(char);
    const speakLang = rememberedLang === 'en' ? 'en' : 'ja';
    const greetText = speakLang === 'en' ? greet.en : greet.jp;
    if (!state.histories[charId] || state.histories[charId].length === 0) {
      state.histories[charId] = [{ role: 'model', text: greetText, time: formatTime(), lang: speakLang }];
      saveStore();
      renderMessages();
    }
    state.lastSpoken = greetText;
    state.lastLang = speakLang;
    speakText(greetText, speakLang, char);
  }
}

function renderChatHeader() {
  const char = getChar(state.activeCharId);
  if (!char) return;
  document.getElementById('headerAvatar').innerHTML = avatarHtml(char, 54);
  document.getElementById('headerCharName').textContent = char.name;
  document.getElementById('headerCharAnime').textContent = char.anime;
  const roleEl = document.getElementById('headerCharRole');
  roleEl.textContent = char.role;
  roleEl.dataset.role = char.role;
  const tuning = getCharVoiceTuning(char);
  const dbVoice = state.voiceDb?.[char.id];
  const authLabel = dbVoice?.voiceAuthorizationLabel || 'Original AI Voice (Synthetic)';
  const shortAuth = dbVoice?.voiceAuthorizationStatus === 'official-authorized' ? 'Official Authorized' : 'Original AI Voice';
  document.getElementById('headerCharPersonality').textContent = `${char.anime} · Voice: ${tuning.style || 'Custom'} · ${shortAuth}`;
  const authBadgeEl = document.getElementById('voiceAuthBadge');
  if (authBadgeEl) {
    authBadgeEl.textContent = `${authLabel} · JA ID: ${dbVoice?.japaneseVoiceId || dbVoice?.assignedVoiceId || 'auto'} · EN ID: ${dbVoice?.englishVoiceId || dbVoice?.assignedVoiceId || 'auto'}`;
  }

  const isFav = state.favorites.includes(char.id);
  const cfg = getEffectiveVoiceConfig(char);
  const archSel = document.getElementById('voiceArchetypeSelect');
  if (archSel) archSel.value = cfg.archetype;
  const pEl = document.getElementById('pitchSlider');
  const rEl = document.getElementById('rateSlider');
  const vEl = document.getElementById('volSlider');
  if (pEl) { pEl.value = cfg.pitch; document.getElementById('pitchVal').textContent = Number(cfg.pitch).toFixed(2); }
  if (rEl) { rEl.value = cfg.rate; document.getElementById('rateVal').textContent = Number(cfg.rate).toFixed(2); }
  if (vEl) { vEl.value = cfg.volume; document.getElementById('volVal').textContent = `${Math.round(cfg.volume * 100)}%`; }
  const favBtn = document.getElementById('headerFavBtn');
  favBtn.textContent = isFav ? '♥' : '♡';
  favBtn.style.color = isFav ? '#fb7185' : '';
}

function renderMessages() {
  const char = getChar(state.activeCharId);
  const msgs = state.histories[state.activeCharId] || [];
  const listEl = document.getElementById('messagesList');
  const emptyEl = document.getElementById('chatEmpty');

  if (msgs.length === 0) {
    emptyEl.hidden = false;
    listEl.innerHTML = '';
    document.getElementById('emptyCharPic').innerHTML = avatarHtml(char, 112);
    document.getElementById('emptyCharTitle').textContent = `Chat with ${char.name}`;
    const prompts = [
      'Explain Machine Learning simply',
      'Write a Python function for Fibonacci',
      'Artificial Intelligence என்றால் என்ன?',
      char.id === 'tanjiro' ? 'What do you think about Nezuko?' :
      char.id === 'naruto' ? 'What do you think about Sasuke?' :
      char.id === 'gojo' ? 'What do you think about Sukuna?' :
      char.id === 'luffy' ? 'Who is Zoro?' : 'Tell me about your abilities!'
    ];
    const chipsEl = document.getElementById('promptChips');
    chipsEl.innerHTML = '';
    prompts.forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'prompt-chip';
      b.textContent = p;
      b.addEventListener('click', () => sendMessage(p));
      chipsEl.appendChild(b);
    });
    return;
  }

  emptyEl.hidden = true;
  listEl.innerHTML = '';
  msgs.forEach((m, idx) => {
    const isUser = m.role === 'user';
    const row = document.createElement('div');
    row.className = `msg-row ${isUser ? 'msg-row--user' : 'msg-row--ai'}`;

    const avatarPart = isUser ? '' : `<div class="msg-avatar">${avatarHtml(char, 38)}</div>`;
    const actionsPart = isUser
      ? ''
      : `
        <button class="msg-action copy-btn" type="button">Copy</button>
        <button class="msg-action speak-btn" type="button">🔊 Speak</button>
        ${idx === msgs.length - 1 ? '<button class="msg-action regen-btn" type="button">↻ Regenerate</button>' : ''}
      `;

    row.innerHTML = `
      ${avatarPart}
      <div class="msg-body">
        <div class="msg-bubble">${escapeHtml(m.text)}</div>
        <div class="msg-meta">
          <span>${escapeHtml(m.time || formatTime())}</span>
          ${actionsPart}
        </div>
      </div>
    `;

    if (!isUser) {
      row.querySelector('.copy-btn').addEventListener('click', e => {
        navigator.clipboard?.writeText(m.text);
        e.target.textContent = 'Copied ✓';
        setTimeout(() => { e.target.textContent = 'Copy'; }, 1200);
      });
      row.querySelector('.speak-btn').addEventListener('click', () => {
        speakText(m.text, m.lang || state.lastLang || 'en', char);
      });
      const regen = row.querySelector('.regen-btn');
      if (regen) regen.addEventListener('click', regenerateLast);
    }
    listEl.appendChild(row);
  });

  const scroller = document.getElementById('chatScroll');
  scroller.scrollTop = scroller.scrollHeight;
}

// ── Send & Stream AI Response ──
async function sendMessage(text) {
  const trimmed = text.trim();
  const char = getChar(state.activeCharId);
  if (!trimmed || !char) return;
  unlockSpeech();

  if (!state.histories[char.id]) state.histories[char.id] = [];
  const history = state.histories[char.id];
  history.push({ role: 'user', text: trimmed, time: formatTime() });
  renderMessages();

  const inputEl = document.getElementById('chatInput');
  renderSidebarList();
  inputEl.value = '';
  inputEl.style.height = 'auto';

  const typingEl = document.getElementById('typingIndicator');
  document.getElementById('typingText').textContent = `${char.name} is thinking...`;
  typingEl.hidden = false;

  const aiMsg = { role: 'model', text: '', time: formatTime(), lang: 'en' };
  history.push(aiMsg);

  try {
    const res = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        character: char,
        message: trimmed,
        language: state.language,
        spoilerMode: state.spoilerMode,
        history: history.slice(0, -2)
      })
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = JSON.parse(line.slice(6));
        if (payload.chunk) {
          aiMsg.text += payload.chunk;
          aiMsg.lang = payload.detectedLang || 'en';
          renderMessages();
        }
        if (payload.done) {
          aiMsg.lang = payload.detectedLang || 'en';
        }
      }
    }

    typingEl.hidden = true;
    state.lastSpoken = aiMsg.text;
    state.lastLang = aiMsg.lang;
    saveStore();
    renderMessages();
    speakText(aiMsg.text, aiMsg.lang, char);
  } catch (err) {
    typingEl.hidden = true;
    aiMsg.text = `Error: ${err.message}`;
    renderMessages();
  }
}

function regenerateLast() {
  const history = state.histories[state.activeCharId] || [];
  if (history.length < 2) return;
  if (history[history.length - 1].role === 'model') history.pop();
  const lastUser = history.pop();
  if (lastUser?.role === 'user') sendMessage(lastUser.text);
}

// ── Gallery (Search, Anime, Role, Popular, Favorites, Recently Added) ──
function renderGallery() {
  const q = document.getElementById('gallerySearch').value.trim().toLowerCase();
  const anime = document.getElementById('galleryAnimeFilter').value;
  const role = document.getElementById('galleryRoleFilter').value;
  const cat = state.galleryCategory || 'all';
  const grid = document.getElementById('galleryGrid');
  grid.innerHTML = '';

  const filtered = allCharacters().filter(c => {
    const mCat =
      cat === 'all' ||
      (cat === 'popular' && c.popular) ||
      (cat === 'favorites' && state.favorites.includes(c.id)) ||
      (cat === 'recent' && String(c.id).startsWith('custom-'));
    const mAnime = anime === 'all' || c.anime === anime;
    const mRole = role === 'all' || c.role === role;
    const mQ = !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q);
    return mCat && mAnime && mRole && mQ;
  });

  const metaEl = document.getElementById('galleryCountMeta');
  if (metaEl) metaEl.textContent = `Showing ${filtered.length} of ${allCharacters().length} characters across ${ANIME_SERIES.length}+ anime series`;

  filtered.forEach(c => {
    ensureAvatar(c);
    const tuning = getCharVoiceTuning(c);
    const dbVoice = state.voiceDb?.[c.id];
    const authText = dbVoice?.voiceAuthorizationStatus === 'official-authorized' ? 'Official Authorized' : 'Original AI Voice';
    const charLang = loadCharLangs()[c.id] || 'ja';
    const card = document.createElement('article');
    card.className = 'profile-card';
    card.innerHTML = `
      <div class="profile-card__top">
        <div class="profile-card__pic">${avatarHtml(c, 64)}</div>
        <div>
          <strong>${escapeHtml(c.name)}</strong>
          <div class="muted small">${escapeHtml(c.anime)}</div>
          <span class="pill pill--role" data-role="${escapeHtml(c.role)}">${escapeHtml(c.role)}</span>
        </div>
      </div>
      <p class="profile-card__bio"><strong>Voice:</strong> ${escapeHtml(tuning.style)} · <span class="muted">${escapeHtml(authText)}</span></p>
      <p class="profile-card__bio"><strong>Personality:</strong> ${escapeHtml(c.personality)}</p>
      <p class="profile-card__bio">${escapeHtml(c.bio)}</p>
      <div class="inline-form" style="margin-top:4px; gap:6px; flex-wrap:wrap;">
        <select class="compact-select gallery-lang-select" aria-label="Voice Language for ${escapeHtml(c.name)}">
          <option value="ja" ${charLang === 'ja' ? 'selected' : ''}>🇯🇵 JA</option>
          <option value="en" ${charLang === 'en' ? 'selected' : ''}>🇺🇸 EN</option>
        </select>
        <button class="btn btn--ghost btn--sm check-voice-btn" type="button">🔊 Preview</button>
        <button class="btn btn--primary btn--sm talk-char-btn" type="button" style="flex:1;">Talk →</button>
      </div>
    `;
    const langSel = card.querySelector('.gallery-lang-select');
    langSel.addEventListener('change', () => {
      saveCharLang(c.id, langSel.value);
      if (state.activeCharId === c.id) {
        state.language = langSel.value;
        const chatLangEl = document.getElementById('chatLangSelect');
        const settingsLangEl = document.getElementById('settingsLangSelect');
        if (chatLangEl) chatLangEl.value = langSel.value;
        if (settingsLangEl) settingsLangEl.value = langSel.value;
      }
    });
    const voiceBtn = card.querySelector('.check-voice-btn');
    voiceBtn.addEventListener('click', () => {
      unlockSpeech();
      document.querySelectorAll('.check-voice-btn').forEach(b => { b.textContent = '🔊 Preview'; });
      voiceBtn.textContent = '🔊 Speaking...';
      const g = getCharacterJapaneseGreeting(c);
      const lang = langSel.value === 'en' ? 'en' : 'ja';
      const sample = lang === 'en' ? g.en : g.jp;
      speakText(sample, lang, c).finally(() => {
        setTimeout(() => { voiceBtn.textContent = '🔊 Preview'; }, 2200);
      });
    });
    card.querySelector('.talk-char-btn').addEventListener('click', () => {
      unlockSpeech();
      switchPanel('chat');
      selectCharacter(c.id, true);
    });
    grid.appendChild(card);
  });
}

// ── Voice Input (Speech-to-Text) ──
function setupMic() {
  const micBtn = document.getElementById('micBtn');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) { micBtn.style.opacity = '0.45'; return; }

  let rec = null;
  let active = false;
  micBtn.addEventListener('click', () => {
    if (active && rec) { rec.stop(); return; }
    rec = new SpeechRec();
    const langObj = LANGUAGES.find(l => l.code === state.language) || LANGUAGES[1];
    rec.lang = langObj.bcp47;
    rec.onstart = () => { active = true; micBtn.classList.add('listening'); };
    rec.onresult = e => {
      const t = e.results?.[0]?.[0]?.transcript || '';
      if (t) sendMessage(t);
    };
    rec.onend = rec.onerror = () => { active = false; micBtn.classList.remove('listening'); };
    rec.start();
  });
}

// ── Init ──
async function init() {
  const langHtml = LANGUAGES.map(l => `<option value="${l.code}">${l.label}</option>`).join('');
  document.getElementById('chatLangSelect').innerHTML = langHtml;
  document.getElementById('settingsLangSelect').innerHTML = langHtml;

  const animeOpts = '<option value="all">All Anime Series</option>' +
    ANIME_SERIES.map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join('');
  document.getElementById('sideAnimeFilter').innerHTML = animeOpts;
  document.getElementById('galleryAnimeFilter').innerHTML = animeOpts;

  const archSel = document.getElementById('voiceArchetypeSelect');
  if (archSel) {
    const maleOpts = Object.entries(VOICE_ARCHETYPES).filter(([, v]) => v.gender === 'male')
      .map(([k, v]) => `<option value="${k}">${escapeHtml(v.label)}</option>`).join('');
    const femaleOpts = Object.entries(VOICE_ARCHETYPES).filter(([, v]) => v.gender === 'female')
      .map(([k, v]) => `<option value="${k}">${escapeHtml(v.label)}</option>`).join('');
    archSel.innerHTML = `<optgroup label="Male Voices">${maleOpts}</optgroup><optgroup label="Female Voices">${femaleOpts}</optgroup>`;
  }

  populateVoices();
  if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = populateVoices;

  await syncServer();
  Object.assign(state.avatarCache, loadAvatarCache());
  renderSidebarList();
  await initWelcome();
  preloadAllAvatars();
  setupMic();

  // Sidebar & Nav events
  document.querySelectorAll('.side-tab').forEach(b => b.addEventListener('click', () => switchPanel(b.dataset.panel)));
  document.getElementById('sideSearch').addEventListener('input', renderSidebarList);
  document.getElementById('sideAnimeFilter').addEventListener('change', renderSidebarList);
  document.getElementById('sideFavToggle').addEventListener('click', e => {
    state.favOnly = !state.favOnly;
    e.target.classList.toggle('active', state.favOnly);
    renderSidebarList();
  });
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Chat events
  document.getElementById('chatForm').addEventListener('submit', e => {
    e.preventDefault();
    sendMessage(document.getElementById('chatInput').value);
  });
  document.getElementById('chatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(e.target.value);
    }
  });
  document.getElementById('newChatBtn').addEventListener('click', () => {
    state.histories[state.activeCharId] = [];
    saveStore();
    switchPanel('chat');
    renderMessages();
  });
  document.getElementById('clearChatBtn').addEventListener('click', () => {
    state.histories[state.activeCharId] = [];
    saveStore();
    renderMessages();
  });
  document.getElementById('headerFavBtn').addEventListener('click', () => {
    const idx = state.favorites.indexOf(state.activeCharId);
    if (idx === -1) state.favorites.push(state.activeCharId);
    else state.favorites.splice(idx, 1);
    saveStore();
    renderChatHeader();
    renderSidebarList();
  });

  // Language & Voice controls
  document.getElementById('chatLangSelect').value = state.language;
  document.getElementById('settingsLangSelect').value = state.language;
  document.getElementById('chatLangSelect').addEventListener('change', e => {
    state.language = e.target.value;
    localStorage.setItem('anime_ai_lang', state.language);
    saveCharLang(state.activeCharId, state.language);
    document.getElementById('settingsLangSelect').value = e.target.value;
  });
  document.getElementById('settingsLangSelect').addEventListener('change', e => {
    state.language = e.target.value;
    localStorage.setItem('anime_ai_lang', state.language);
    saveCharLang(state.activeCharId, state.language);
    document.getElementById('chatLangSelect').value = e.target.value;
  });
  document.getElementById('spoilerSelect').addEventListener('change', e => {
    state.spoilerMode = e.target.value;
    document.getElementById('settingsSpoilerSelect').value = e.target.value;
  });
  document.getElementById('settingsSpoilerSelect').addEventListener('change', e => {
    state.spoilerMode = e.target.value;
    document.getElementById('spoilerSelect').value = e.target.value;
  });
  document.getElementById('voiceSelect').addEventListener('change', e => {
    state.selectedVoiceURI = e.target.value;
    const prefs = loadVoicePrefs();
    prefs[state.activeCharId] = { ...getEffectiveVoiceConfig(getChar(state.activeCharId)), voiceURI: e.target.value };
    saveVoicePrefs(prefs);
  });

  const saveCharVoiceField = (patch) => {
    const ch = getChar(state.activeCharId);
    if (!ch) return;
    const prefs = loadVoicePrefs();
    prefs[ch.id] = { ...getEffectiveVoiceConfig(ch), ...patch };
    saveVoicePrefs(prefs);
    renderChatHeader();
  };

  document.getElementById('voiceArchetypeSelect')?.addEventListener('change', e => {
    const arch = VOICE_ARCHETYPES[e.target.value];
    if (!arch) return;
    document.getElementById('pitchSlider').value = arch.pitch;
    document.getElementById('pitchVal').textContent = arch.pitch.toFixed(2);
    document.getElementById('rateSlider').value = arch.rate;
    document.getElementById('rateVal').textContent = arch.rate.toFixed(2);
    document.getElementById('volSlider').value = arch.volume;
    document.getElementById('volVal').textContent = `${Math.round(arch.volume * 100)}%`;
    saveCharVoiceField({ archetype: e.target.value, pitch: arch.pitch, rate: arch.rate, volume: arch.volume });
  });
  document.getElementById('pitchSlider')?.addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    document.getElementById('pitchVal').textContent = val.toFixed(2);
    saveCharVoiceField({ pitch: val });
  });
  document.getElementById('rateSlider')?.addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    document.getElementById('rateVal').textContent = val.toFixed(2);
    saveCharVoiceField({ rate: val });
  });
  document.getElementById('volSlider')?.addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    document.getElementById('volVal').textContent = `${Math.round(val * 100)}%`;
    saveCharVoiceField({ volume: val });
  });
  document.getElementById('previewVoiceBtn')?.addEventListener('click', () => {
    unlockSpeech();
    const ch = getChar(state.activeCharId);
    const g = getCharacterJapaneseGreeting(ch);
    const lang = state.language === 'auto' ? 'ja' : state.language;
    const sample = lang === 'ja' ? g.jp : `${ch.name}: ${g.en}`;
    speakText(sample, lang, ch);
  });
  document.getElementById('previewJaBtn')?.addEventListener('click', () => {
    unlockSpeech();
    const ch = getChar(state.activeCharId);
    const g = getCharacterJapaneseGreeting(ch);
    speakText(g.jp, 'ja', ch);
  });
  document.getElementById('previewEnBtn')?.addEventListener('click', () => {
    unlockSpeech();
    const ch = getChar(state.activeCharId);
    const g = getCharacterJapaneseGreeting(ch);
    speakText(`${ch.name}: ${g.en}`, 'en', ch);
  });
  document.getElementById('resetVoiceBtn')?.addEventListener('click', () => {
    const prefs = loadVoicePrefs();
    delete prefs[state.activeCharId];
    saveVoicePrefs(prefs);
    renderChatHeader();
  });
  document.getElementById('autoSpeakToggle').addEventListener('change', e => { state.autoSpeak = e.target.checked; });
  document.getElementById('subtitlesToggle').addEventListener('change', e => { state.subtitles = e.target.checked; });

  document.getElementById('globalMuteToggle')?.addEventListener('change', e => {
    state.muted = e.target.checked;
    document.getElementById('voiceMuteBtn').textContent = state.muted ? '🔇' : '🔊';
    if (state.muted) stopAllSpeech();
  });

  document.getElementById('voiceMuteBtn').addEventListener('click', e => {
    state.muted = !state.muted;
    e.target.textContent = state.muted ? '🔇' : '🔊';
    const gm = document.getElementById('globalMuteToggle');
    if (gm) gm.checked = state.muted;
    if (state.muted) stopAllSpeech();
  });
  document.getElementById('voicePauseBtn').addEventListener('click', e => {
    if (activeAudio) {
      if (state.paused) { activeAudio.play(); state.paused = false; e.target.textContent = '⏸'; }
      else { activeAudio.pause(); state.paused = true; e.target.textContent = '▶'; }
      return;
    }
    if (!('speechSynthesis' in window)) return;
    if (state.paused) { window.speechSynthesis.resume(); state.paused = false; e.target.textContent = '⏸'; }
    else { window.speechSynthesis.pause(); state.paused = true; e.target.textContent = '▶'; }
  });
  document.getElementById('voiceRepeatBtn').addEventListener('click', () => {
    if (state.lastSpoken) speakText(state.lastSpoken, state.lastLang, getChar(state.activeCharId));
  });

  // Gallery filters & category tabs
  document.getElementById('galleryCats')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.galleryCategory = btn.dataset.cat;
    document.querySelectorAll('#galleryCats [data-cat]').forEach(b => b.classList.toggle('active', b === btn));
    renderGallery();
  });
  document.getElementById('gallerySearch').addEventListener('input', renderGallery);
  document.getElementById('galleryAnimeFilter').addEventListener('change', renderGallery);
  document.getElementById('galleryRoleFilter').addEventListener('change', renderGallery);

  // Settings API Key
  document.getElementById('apiConfigForm').addEventListener('submit', async e => {
    e.preventDefault();
    const provider = document.getElementById('apiProvider').value;
    const apiKey = document.getElementById('apiKeyInput').value;
    const statusEl = document.getElementById('apiSaveStatus');
    statusEl.textContent = 'Saving...';
    const r = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, apiKey })
    });
    if (r.ok) {
      statusEl.textContent = `Connected ${provider.toUpperCase()} API key securely in .env!`;
      document.getElementById('apiKeyInput').value = '';
      await syncServer();
    } else {
      statusEl.textContent = 'Failed to save API key.';
    }
  });

  function renderCustomManageList() {
    const box = document.getElementById('customManageList');
    if (!box) return;
    box.innerHTML = '';
    if (!state.customCharacters.length) return;
    const title = document.createElement('p');
    title.className = 'muted small';
    title.textContent = 'Custom / Managed Characters:';
    box.appendChild(title);
    state.customCharacters.forEach(ch => {
      const row = document.createElement('div');
      row.className = 'jikan-row';
      row.innerHTML = `<span style="flex:1"><strong>${escapeHtml(ch.name)}</strong> (${escapeHtml(ch.anime)})</span><button class="btn btn--ghost btn--sm edit-c" type="button">Edit</button><button class="btn btn--ghost btn--sm del-c" type="button">Delete</button>`;
      row.querySelector('.edit-c').addEventListener('click', () => {
        document.getElementById('manualEditId').value = ch.id;
        document.getElementById('manualName').value = ch.name;
        document.getElementById('manualAnime').value = ch.anime;
        document.getElementById('manualRole').value = ch.role;
        document.getElementById('manualGender').value = ch.gender || 'male';
        document.getElementById('manualImage').value = ch.image || '';
        document.getElementById('manualPersonality').value = ch.personality || '';
        document.getElementById('manualBio').value = ch.bio || '';
        document.getElementById('manualAbilities').value = ch.abilities || '';
        document.getElementById('manualRelationships').value = ch.relationships || '';
        document.getElementById('manualInstructions').value = ch.systemInstructions || '';
      });
      row.querySelector('.del-c').addEventListener('click', async () => {
        state.customCharacters = state.customCharacters.filter(x => x.id !== ch.id);
        await fetch(`/api/characters/${encodeURIComponent(ch.id)}`, { method: 'DELETE' }).catch(() => {});
        renderCustomManageList();
        renderSidebarList();
        if (state.panel === 'gallery') renderGallery();
      });
      box.appendChild(row);
    });
  }

  // Add / Manage Character Modal
  document.getElementById('openAddCharBtn').addEventListener('click', () => {
    renderCustomManageList();
    document.getElementById('addModal').hidden = false;
  });
  document.getElementById('closeAddModal').addEventListener('click', () => { document.getElementById('addModal').hidden = true; });
  document.getElementById('jikanForm').addEventListener('submit', async e => {
    e.preventDefault();
    const q = document.getElementById('jikanInput').value.trim();
    const resEl = document.getElementById('jikanResults');
    resEl.innerHTML = '<p class="muted small">Searching...</p>';
    try {
      const r = await fetch(`/api/jikan?q=${encodeURIComponent(q)}`);
      const j = await r.json();
      resEl.innerHTML = '';
      (j.data || []).forEach(item => {
        const img = item.images?.jpg?.image_url || '';
        const row = document.createElement('div');
        row.className = 'jikan-row';
        row.innerHTML = `<img src="${escapeHtml(img)}" alt="${escapeHtml(item.name)}" /><span style="flex:1">${escapeHtml(item.name)}</span><button class="btn btn--primary btn--sm" type="button">Add</button>`;
        row.querySelector('button').addEventListener('click', async () => {
          const newChar = c(`custom-${Date.now()}`, item.name, q, 'Supporting', false, item.name[0], '#38bdf8', '#1e293b', '#38bdf8', '#0284c7', 1.0, 1.0,
            'Expressive, intelligent anime character.', item.about ? item.about.slice(0, 180) : `From ${q}.`, `Konnichiwa! I’m ${item.name}.`, { image: img });
          state.customCharacters.unshift(newChar);
          await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newChar) }).catch(() => {});
          document.getElementById('addModal').hidden = true;
          switchPanel('chat');
          selectCharacter(newChar.id, true);
        });
        resEl.appendChild(row);
      });
    } catch {
      resEl.innerHTML = '<p class="muted small">Search unavailable offline.</p>';
    }
  });
  document.getElementById('manualForm').addEventListener('submit', async e => {
    e.preventDefault();
    const editId = document.getElementById('manualEditId').value;
    const name = document.getElementById('manualName').value.trim();
    const anime = document.getElementById('manualAnime').value.trim();
    const role = document.getElementById('manualRole').value;
    const gender = document.getElementById('manualGender').value;
    const image = document.getElementById('manualImage').value.trim();
    const personality = document.getElementById('manualPersonality').value.trim();
    const bio = document.getElementById('manualBio').value.trim() || `${name} from ${anime}.`;
    const abilities = document.getElementById('manualAbilities').value.trim();
    const relationships = document.getElementById('manualRelationships').value.trim();
    const systemInstructions = document.getElementById('manualInstructions').value.trim();

    const charObj = c(editId || `custom-${Date.now()}`, name, anime, role, false, name[0], '#06b6d4', '#1e293b', '#06b6d4', '#0e7490', 1.0, 1.0,
      personality, bio, `Konnichiwa! I’m ${name} from ${anime}.`, { gender, image, abilities, relationships, systemInstructions });

    const existingIdx = state.customCharacters.findIndex(x => x.id === charObj.id);
    if (existingIdx >= 0) state.customCharacters[existingIdx] = charObj;
    else state.customCharacters.unshift(charObj);

    try {
      const r = await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(charObj) });
      if (r.ok) {
        const d = await r.json();
        if (d.voiceProfile) state.voiceDb[charObj.id] = d.voiceProfile;
      }
    } catch (_) {}
    e.target.reset();
    document.getElementById('manualEditId').value = '';
    document.getElementById('addModal').hidden = true;
    switchPanel('chat');
    selectCharacter(charObj.id, true);
  });
}

init();
