const fs = require('node:fs');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '..', 'characters.js'), 'utf8') + '\nmodule.exports = { BASE_CHARACTERS };';
const tmp = path.join(__dirname, '.tmp_chars.cjs');
fs.writeFileSync(tmp, code, 'utf8');
const { BASE_CHARACTERS } = require(tmp);
fs.unlinkSync(tmp);

// Actual supported ElevenLabs & OpenAI voice IDs grouped strictly by gender & archetype
const ARCHETYPE_DEFAULTS = {
  'male-young': { gender: 'male', pitch: 1.20, rate: 1.08, tone: 'Youthful male Japanese voice, expressive & energetic', elevenId: 'TX3LPaxmHKxFdv7VOQHJ', openaiId: 'fable' },
  'male-hero-calm': { gender: 'male', pitch: 0.96, rate: 0.98, tone: 'Natural male Japanese voice, clear & confident', elevenId: 'TX3LPaxmHKxFdv7VOQHJ', openaiId: 'fable' },
  'male-hero-funny': { gender: 'male', pitch: 1.12, rate: 1.09, tone: 'Lively male Japanese voice, playful & energetic', elevenId: 'yoZ06aMxZJJ28mfd3POQ', openaiId: 'echo' },
  'male-calm': { gender: 'male', pitch: 0.86, rate: 0.93, tone: 'Mature male Japanese voice, controlled & thoughtful', elevenId: 'onwK4e9ZLuTAKqWW03F9', openaiId: 'sage' },
  'male-deep': { gender: 'male', pitch: 0.76, rate: 0.90, tone: 'Deep male Japanese voice, strong & authoritative', elevenId: 'N2lVS1w4EtoT3dr4eOWO', openaiId: 'onyx' },
  'male-villain': { gender: 'male', pitch: 0.68, rate: 0.84, tone: 'Dark male Japanese voice, intimidating & powerful', elevenId: 'VR6AewLTigWG4xSOukaG', openaiId: 'onyx' },
  'male-villain-calm': { gender: 'male', pitch: 0.76, rate: 0.86, tone: 'Cold male Japanese voice, composed & frightening', elevenId: 'onwK4e9ZLuTAKqWW03F9', openaiId: 'onyx' },
  'female-calm': { gender: 'female', pitch: 1.08, rate: 0.94, tone: 'Soft female Japanese voice, gentle & natural', elevenId: 'EXAVITQu4vr4xnSDxMaL', openaiId: 'nova' },
  'female-soft': { gender: 'female', pitch: 1.24, rate: 0.91, tone: 'Youthful female Japanese voice, cute & sweet', elevenId: 'EXAVITQu4vr4xnSDxMaL', openaiId: 'shimmer' },
  'female-warrior': { gender: 'female', pitch: 0.96, rate: 0.96, tone: 'Strong female Japanese voice, confident & powerful', elevenId: 'AZnzlk1XvdvUeBnXmlld', openaiId: 'coral' },
  'female-heroine': { gender: 'female', pitch: 1.20, rate: 1.06, tone: 'Bright female Japanese voice, funny & cheerful', elevenId: 'MF3mGyEYCl7XYWbV9V6O', openaiId: 'nova' },
  'female-young': { gender: 'female', pitch: 1.38, rate: 1.06, tone: 'Young anime girl voice, cheerful & lively', elevenId: 'jBpfuIE2acCO8z3wKNLl', openaiId: 'shimmer' },
  'female-villain-dark': { gender: 'female', pitch: 0.88, rate: 0.88, tone: 'Dark female Japanese voice, mysterious & intimidating', elevenId: 'AZnzlk1XvdvUeBnXmlld', openaiId: 'coral' },
  'female-villain-cold': { gender: 'female', pitch: 0.94, rate: 0.84, tone: 'Cold female Japanese voice, calm & frightening', elevenId: 'XB0fDUnXU5powFXDhCwa', openaiId: 'coral' }
};

// Exact master voice assignments from specification
const MASTER_ASSIGNMENTS = {
  // Demon Slayer
  zenitsu: 'male-young',
  inosuke: 'male-hero-calm',
  genya: 'male-hero-calm',
  giyu: 'male-hero-calm',
  mitsuri: 'female-calm',
  muichiro: 'male-hero-calm',
  obanai: 'male-hero-calm',
  gyomei: 'male-hero-calm',
  kagaya: 'male-hero-calm',
  akaza: 'male-villain',
  rui: 'male-villain',
  daki: 'female-villain-dark',
  // Naruto
  sasuke: 'male-calm',
  sakura: 'female-calm',
  kakashi: 'male-hero-calm',
  itachi: 'male-villain-calm',
  madara: 'male-villain',
  hinata: 'female-soft',
  'rock-lee': 'male-hero-calm',
  neji: 'male-hero-calm',
  gaara: 'male-hero-calm',
  minato: 'male-hero-calm',
  kushina: 'female-calm',
  pain: 'male-villain',
  konan: 'female-villain-dark',
  deidara: 'male-villain',
  kisame: 'male-villain',
  // Jujutsu Kaisen
  megumi: 'male-hero-calm',
  nobara: 'female-warrior',
  toji: 'male-villain',
  nanami: 'male-hero-calm',
  panda: 'male-hero-calm',
  choso: 'male-hero-calm',
  // Attack on Titan
  eren: 'male-hero-calm',
  levi: 'male-deep',
  hange: 'female-calm',
  annie: 'female-villain-dark',
  jean: 'male-hero-calm',
  historia: 'female-calm',
  // Dragon Ball
  goku: 'male-hero-funny',
  vegeta: 'male-deep',
  bulma: 'female-heroine',
  cell: 'male-villain',
  broly: 'male-hero-calm',
  beerus: 'male-hero-calm',
  'android-18': 'female-calm',
  // Death Note
  l: 'male-calm',
  light: 'male-villain-calm',
  // Solo Leveling
  jinwoo: 'male-deep',
  haein: 'female-calm'
};

function hashId(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

const DEFAULT_EMOTIONS = {
  tanjiro: 'happy', nezuko: 'happy', zenitsu: 'scared', inosuke: 'confident',
  rengoku: 'excited', giyu: 'serious', shinobu: 'happy', mitsuri: 'happy',
  muichiro: 'calm', akaza: 'angry', doma: 'funny', muzan: 'serious',
  naruto: 'excited', sasuke: 'serious', sakura: 'happy', kakashi: 'confident',
  itachi: 'serious', obito: 'sad', madara: 'angry', pain: 'serious',
  hinata: 'romantic', jiraiya: 'funny',
  luffy: 'excited', zoro: 'serious', sanji: 'romantic', nami: 'confident',
  robin: 'mysterious', shanks: 'happy', ace: 'confident', law: 'serious',
  gojo: 'confident', yuji: 'happy', megumi: 'serious', nobara: 'confident',
  sukuna: 'angry', yuta: 'serious', toji: 'angry',
  levi: 'serious', eren: 'confident', mikasa: 'serious', goku: 'excited',
  vegeta: 'serious', makima: 'mysterious', anya: 'excited', senku: 'excited',
  jinwoo: 'serious', haein: 'happy', light: 'mysterious', l: 'serious'
};

const CHARACTER_VOICE_PERSONALITIES = {
  tanjiro: 'Gentle, kind, emotional and caring',
  nezuko: 'Soft, cute and expressive',
  naruto: 'Energetic, enthusiastic and determined',
  sasuke: 'Serious, calm and deep',
  kakashi: 'Relaxed, mature and mysterious',
  itachi: 'Quiet, deep and composed',
  pain: 'Cold, serious and authoritative',
  obito: 'Mysterious, emotional and intense',
  luffy: 'Cheerful, energetic and adventurous',
  zoro: 'Rough, confident and serious',
  gojo: 'Playful, confident and humorous',
  sukuna: 'Intimidating, arrogant and powerful',
  daki: 'Confident, elegant and threatening'
};

const ARCHETYPE_ELEVEN_SETTINGS = {
  'male-young': { stability: 0.40, similarity_boost: 0.78, style: 0.35, use_speaker_boost: true },
  'male-hero-calm': { stability: 0.52, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true },
  'male-hero-funny': { stability: 0.36, similarity_boost: 0.76, style: 0.45, use_speaker_boost: true },
  'male-calm': { stability: 0.65, similarity_boost: 0.80, style: 0.15, use_speaker_boost: true },
  'male-deep': { stability: 0.68, similarity_boost: 0.82, style: 0.22, use_speaker_boost: true },
  'male-villain': { stability: 0.62, similarity_boost: 0.84, style: 0.32, use_speaker_boost: true },
  'male-villain-calm': { stability: 0.72, similarity_boost: 0.82, style: 0.18, use_speaker_boost: true },
  'female-calm': { stability: 0.60, similarity_boost: 0.78, style: 0.20, use_speaker_boost: true },
  'female-soft': { stability: 0.48, similarity_boost: 0.80, style: 0.30, use_speaker_boost: true },
  'female-warrior': { stability: 0.54, similarity_boost: 0.80, style: 0.32, use_speaker_boost: true },
  'female-heroine': { stability: 0.40, similarity_boost: 0.78, style: 0.40, use_speaker_boost: true },
  'female-young': { stability: 0.38, similarity_boost: 0.80, style: 0.42, use_speaker_boost: true },
  'female-villain-dark': { stability: 0.58, similarity_boost: 0.82, style: 0.34, use_speaker_boost: true },
  'female-villain-cold': { stability: 0.70, similarity_boost: 0.82, style: 0.18, use_speaker_boost: true }
};

const MALE_ELEVEN_POOL = ['TX3LPaxmHKxFdv7VOQHJ', 'yoZ06aMxZJJ28mfd3POQ', 'pNInz6obpgDQGcFmaJgB', 'ErXwobaYiN019PkySvjV', 'onwK4e9ZLuTAKqWW03F9', 'N2lVS1w4EtoT3dr4eOWO', 'VR6AewLTigWG4xSOukaG'];
const FEMALE_ELEVEN_POOL = ['EXAVITQu4vr4xnSDxMaL', 'jBpfuIE2acCO8z3wKNLl', 'XB0fDUnXU5powFXDhCwa', 'AZnzlk1XvdvUeBnXmlld', 'MF3mGyEYCl7XYWbV9V6O'];
const MALE_OPENAI_POOL = ['fable', 'echo', 'ash', 'alloy', 'sage', 'onyx'];
const FEMALE_OPENAI_POOL = ['shimmer', 'nova', 'coral'];

const db = BASE_CHARACTERS.map(ch => {
  const gender = ch.gender === 'female' || ch.role === 'Heroine' ? 'female' : 'male';
  let archetype = MASTER_ASSIGNMENTS[ch.id];
  const h = hashId(ch.id);
  if (!archetype) {
    if (gender === 'female') {
      const femaleSidePool = ['female-calm', 'female-soft', 'female-warrior', 'female-heroine', 'female-mature'];
      archetype = ch.role === 'Villain'
        ? (h % 2 === 0 ? 'female-villain-dark' : 'female-villain-cold')
        : (ch.id === 'anya' || ch.id === 'nezuko' || ch.id === 'misa')
          ? 'female-young'
          : femaleSidePool[h % femaleSidePool.length];
    } else {
      const maleSidePool = ['male-hero-calm', 'male-calm', 'male-deep', 'male-soft', 'male-young'];
      archetype = ch.role === 'Villain'
        ? (h % 3 === 0 ? 'male-villain-calm' : 'male-villain')
        : (ch.id === 'naruto' || ch.id === 'luffy' || ch.id === 'natsu' || ch.id === 'asta')
          ? 'male-hero-funny'
          : maleSidePool[h % maleSidePool.length];
    }
  }
  const arch = ARCHETYPE_DEFAULTS[archetype] || ARCHETYPE_DEFAULTS['male-hero-calm'];
  const elevenPool = gender === 'female' ? FEMALE_ELEVEN_POOL : MALE_ELEVEN_POOL;
  const openAIPool = gender === 'female' ? FEMALE_OPENAI_POOL : MALE_OPENAI_POOL;

  const japaneseVoiceId = MASTER_ASSIGNMENTS[ch.id] ? arch.elevenId : elevenPool[h % elevenPool.length];
  const englishVoiceId = elevenPool[(elevenPool.indexOf(japaneseVoiceId) + 1 + (h % 2)) % elevenPool.length];
  const openAIVoiceId = MASTER_ASSIGNMENTS[ch.id] ? arch.openaiId : openAIPool[h % openAIPool.length];
  const englishOpenAIVoiceId = openAIPool[(openAIPool.indexOf(openAIVoiceId) + 1) % openAIPool.length];

  const microPitch = ((h % 7) - 3) * 0.015;
  const microRate = (((h >> 2) % 7) - 3) * 0.01;

  const voicePersonality = CHARACTER_VOICE_PERSONALITIES[ch.id] || `${ch.personality} (${arch.tone})`;
  const voiceSettings = ARCHETYPE_ELEVEN_SETTINGS[archetype] || ARCHETYPE_ELEVEN_SETTINGS['male-hero-calm'];

  return {
    id: ch.id,
    name: ch.name,
    anime: ch.anime,
    role: ch.role,
    gender,
    archetype,
    elevenLabsVoiceId: japaneseVoiceId,
    japaneseVoiceId,
    englishVoiceId,
    assignedVoiceId: japaneseVoiceId,
    openAIVoiceId,
    englishOpenAIVoiceId,
    voiceLanguage: 'ja-JP',
    voicePersonality,
    personalityStyle: `${voicePersonality} · ${arch.tone}`,
    voiceSettings,
    voiceAuthorizationStatus: 'original-ai-voice',
    voiceAuthorizationLabel: 'Original AI Voice (Synthetic)',
    originalVoiceRef: `${ch.name} (${ch.anime}) — ${archetype} (${gender} original AI voice)`,
    voiceAsset: 'licensed-synthetic-tts',
    pitch: Number((arch.pitch + microPitch).toFixed(2)),
    rate: Number((arch.rate + microRate).toFixed(2)),
    volume: 1.0,
    tone: arch.tone,
    defaultEmotion: DEFAULT_EMOTIONS[ch.id] || (ch.role === 'Villain' ? 'serious' : gender === 'female' ? 'happy' : 'confident'),
    supportedLanguages: ['ja', 'en', 'ta', 'hi', 'te', 'ml', 'kn', 'ar', 'ko', 'es', 'fr', 'de', 'zh'],
    status: 'original-ai-voice'
  };
});

const outPath = path.join(__dirname, '..', 'data', 'character_voices.json');
fs.writeFileSync(outPath, JSON.stringify(db, null, 2), 'utf8');
console.log(`MASTER_VOICE_DB: ${db.length} | MASTER_MATCHED: ${Object.keys(MASTER_ASSIGNMENTS).length}`);
