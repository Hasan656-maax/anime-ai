/**
 * Anime AI - Chat With Your Favorite Anime Characters (Backend)
 * - Static file serving
 * - Secure .env API key management (Gemini / OpenAI)
 * - /api/chat & /api/chat/stream (ChatGPT-like shared intelligence + 13 languages + auto-detect)
 * - /api/avatar (Cached Jikan anime character profile pictures)
 * - /api/jikan (Live character search)
 * - /api/store (Persistent favorites, custom characters, chat histories)
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const dns = require('node:dns');
const { URL } = require('node:url');
const { ANIME_KB, retrieveAnimeContext } = require('./anime_kb');

dns.setDefaultResultOrder('ipv4first');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const AVATAR_CACHE_PATH = path.join(DATA_DIR, 'avatars.json');
const ENV_PATH = path.join(ROOT, '.env');

require('dotenv').config({ path: ENV_PATH });
const { GoogleGenAI } = require('@google/genai');

function isConfiguredKey(val) {
  const s = String(val || '').trim();
  return Boolean(s && !s.startsWith('your_'));
}

const PORT = Number(process.env.PORT || 3000);

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(STORE_PATH)) {
  fs.writeFileSync(STORE_PATH, JSON.stringify({ favorites: [], customCharacters: [], histories: {} }, null, 2));
}
if (!fs.existsSync(AVATAR_CACHE_PATH)) {
  fs.writeFileSync(AVATAR_CACHE_PATH, JSON.stringify({}, null, 2));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const LANGUAGE_NAMES = {
  ja: 'natural, fluent, expressive anime-style Japanese (日本語のみ). Use authentic character speech patterns (e.g., polite, energetic, stoic, or gentle depending on the character). Do NOT append English translations unless the user explicitly asks for translation',
  auto: 'the exact same language as the user’s latest message (automatically detect it)',
  en: 'English',
  ta: 'Tamil (தமிழ்)',
  hi: 'Hindi (हिन्दी)',
  te: 'Telugu (తెలుగు)',
  ml: 'Malayalam (മലയാളം)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ar: 'Arabic (العربية)',
  ko: 'Korean (한국어)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  de: 'German (Deutsch)',
  zh: 'Chinese (中文)'
};

function detectLanguageCode(text, preferred = 'auto') {
  if (preferred && preferred !== 'auto') return preferred;
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  const low = text.toLowerCase();
  if (/\b(hola|gracias|qué|cómo|español)\b/.test(low)) return 'es';
  if (/\b(bonjour|salut|merci|comment|français)\b/.test(low)) return 'fr';
  if (/\b(hallo|danke|wie|warum|deutsch)\b/.test(low)) return 'de';
  return 'en';
}

const SPOILER_RULES = {
  'no-spoilers': 'SPOILER PROTECTION (NO SPOILERS): Do NOT reveal major plot twists, character deaths, late-series transformations, or endings. If the user asks for a major spoiler, briefly warn them and ask if they want to switch to Anime-Only or Full Spoilers mode.',
  'anime-only': 'SPOILER PROTECTION (ANIME-ONLY): You may discuss events adapted in the aired anime, but do NOT reveal unadapted manga-only events or endings.',
  'full-spoilers': 'SPOILER PROTECTION (FULL ANIME & MANGA): You may discuss all official anime and manga events openly.'
};

function buildSystemPrompt(character, languageCode, spoilerMode = 'no-spoilers', ragContext = '') {
  const langInstruction = LANGUAGE_NAMES[languageCode] || LANGUAGE_NAMES.auto;
  const spoilerRule = SPOILER_RULES[spoilerMode] || SPOILER_RULES['no-spoilers'];

  return [
    `You are ${character.name} from "${character.anime}" (Role: ${character.role}).`,
    `Personality & speaking style: ${character.personality}`,
    `Biography: ${character.bio}`,
    character.abilities ? `Powers & abilities: ${character.abilities}` : '',
    character.relationships ? `Key relationships: ${character.relationships}` : '',
    character.animeKnowledge ? `Anime knowledge: ${character.animeKnowledge}` : '',
    character.systemInstructions ? `Character-specific instructions: ${character.systemInstructions}` : '',
    ``,
    `DUAL INTELLIGENCE ARCHITECTURE:`,
    `1. GENERAL AI INTELLIGENCE (ChatGPT-Level):`,
    `   - You can answer ANY general topic: science, technology, programming (Python, Java, C, C++, JS, AI/ML), math (step-by-step), history, health & general wellness info, daily life, relationships, career advice, and creative writing.`,
    `   - NEVER restrict yourself to anime topics. Personality shapes your tone ONLY—never sacrifice factual accuracy or completeness.`,
    `2. ANIME UNIVERSE INTELLIGENCE (Grounded RAG):`,
    `   - When asked about your own anime ("${character.anime}"), respond in FIRST PERSON from ${character.name}'s genuine perspective, relationships, battles, and memories.`,
    `   - When asked about another anime universe (cross-anime), answer accurately based on official canon and clearly distinguish official anime facts from playful crossover speculation.`,
    `   - NEVER invent anime events, episodes, abilities, or relationships as official facts. If uncertain, say so honestly.`,
    `3. ${spoilerRule}`,
    `4. MULTILINGUAL RULE: Respond in ${langInstruction}. Preserve technical terms clearly when explaining in regional languages (e.g., Tamil, Hindi, Telugu, Malayalam, Kannada, Japanese, Arabic, etc.).`,
    ragContext ? `\nVERIFIED ANIME KNOWLEDGE (RAG CONTEXT):\n${ragContext}` : ''
  ].filter(Boolean).join('\n');
}

async function callGemini({ systemPrompt, history, message, apiKey }) {
  const primary = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const candidates = [primary, 'gemini-3.5-flash-lite', 'gemini-3.7-flash', 'gemini-3.8-flash'].filter((v, i, a) => a.indexOf(v) === i);
  const ai = new GoogleGenAI({ apiKey });

  const contents = [];
  for (const turn of (history || []).slice(-14)) {
    contents.push({
      role: turn.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(turn.text || '') }]
    });
  }
  contents.push({ role: 'user', parts: [{ text: message }] });

  let lastErr = null;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.75,
          maxOutputTokens: 1200
        }
      });
      const reply = response?.text;
      if (reply) return reply.trim();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Empty response from Gemini API');
}

async function callOpenAI({ systemPrompt, history, message, apiKey }) {
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const messages = [{ role: 'system', content: systemPrompt }];
  for (const turn of (history || []).slice(-14)) {
    messages.push({
      role: turn.role === 'user' ? 'user' : 'assistant',
      content: String(turn.text || '')
    });
  }
  messages.push({ role: 'user', content: message });

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, temperature: 0.75, max_tokens: 1200 })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) throw new Error('Empty response from OpenAI API');
  return reply.trim();
}

async function fetchWikiSummary(query) {
  try {
    const cleaned = query
      .replace(/^(what is|who is|explain|tell me about|define|why is|how does)\s+/i, '')
      .replace(/[?!.]+$/, '')
      .trim();
    if (!cleaned || cleaned.length < 2) return null;
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleaned.replace(/\s+/g, '_'))}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'AnimeAI/1.0' } });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.extract && json.type !== 'disambiguation') {
      return json.extract.split('. ').slice(0, 3).join('. ') + '.';
    }
  } catch {
    return null;
  }
  return null;
}

const FALLBACK_GREETINGS = {
  en: 'Hello!',
  ta: 'வணக்கம்!',
  hi: 'नमस्ते!',
  ja: 'こんにちは！',
  te: 'నమస్కారం!',
  ml: 'നമസ്കാരം!',
  kn: 'ನమಸ್ಕಾರ!',
  ar: 'مرحباً!',
  ko: '안녕하세요!',
  es: '¡Hola!',
  fr: 'Salut !',
  de: 'Hallo!',
  zh: '你好！'
};

async function buildFallbackReply(character, message, detectedLang, spoilerMode = 'no-spoilers', ragContext = '') {
  const greet = FALLBACK_GREETINGS[detectedLang] || 'Hello!';
  const lower = message.toLowerCase();

  // Check if RAG retrieved a first-person relationship or character fact
  const selfKb = ANIME_KB.characters[character.id];
  if (selfKb) {
    for (const [relKey, relText] of Object.entries(selfKb.relationships || {})) {
      if (lower.includes(relKey)) {
        return {
          reply: `${greet} ${relText}\n\n[RAG Anime Knowledge · ${spoilerMode}. Add GEMINI_API_KEY or OPENAI_API_KEY in Settings for full multilingual ChatGPT-level AI.]`,
          mode: 'anime-rag-fallback',
          detectedLang
        };
      }
    }
  }

  if (ragContext && /(anime|power|ability|abilities|story|season|episode|manga|who is|what do you think)/i.test(lower)) {
    const cleanRag = ragContext.replace(/\[[^\]]+\]:\s*/g, '').split('\n').slice(0, 2).join('\n');
    return {
      reply: `${greet} (${character.name}): ${cleanRag}\n\n[RAG Anime Knowledge · ${spoilerMode}. Add GEMINI_API_KEY or OPENAI_API_KEY in Settings for full multilingual ChatGPT-level AI.]`,
      mode: 'anime-rag-fallback',
      detectedLang
    };
  }

  const wiki = await fetchWikiSummary(message);
  if (wiki) {
    return {
      reply: `${greet} (${character.name}): ${wiki}\n\n[Running in Wikipedia Fallback Mode — add GEMINI_API_KEY or OPENAI_API_KEY in Settings or .env for full ChatGPT-level multilingual AI.]`,
      mode: 'wikipedia-fallback',
      detectedLang
    };
  }
  return {
    reply: `${greet} I’m ${character.name} from ${character.anime}. To unlock full ChatGPT-like answers across coding, science, math, and all 13 languages, please add your GEMINI_API_KEY or OPENAI_API_KEY in Settings or .env.`,
    mode: 'local-fallback',
    detectedLang
  };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      const hasGemini = isConfiguredKey(process.env.GEMINI_API_KEY);
      const hasOpenAI = isConfiguredKey(process.env.OPENAI_API_KEY);
      return sendJson(res, 200, {
        ok: true,
        llmConfigured: hasGemini || hasOpenAI,
        provider: hasGemini ? 'gemini' : hasOpenAI ? 'openai' : 'none'
      });
    }

    if (pathname === '/api/config' && req.method === 'POST') {
      const body = await readBody(req);
      const provider = body.provider === 'openai' ? 'openai' : 'gemini';
      const apiKey = String(body.apiKey || '').trim();
      if (!apiKey) return sendJson(res, 400, { error: 'API key is required' });

      if (provider === 'gemini') process.env.GEMINI_API_KEY = apiKey;
      else process.env.OPENAI_API_KEY = apiKey;

      const lines = [
        `PORT=${PORT}`,
        `GEMINI_API_KEY=${process.env.GEMINI_API_KEY || ''}`,
        `GEMINI_MODEL=${process.env.GEMINI_MODEL || 'gemini-3.8-flash'}`,
        `OPENAI_API_KEY=${process.env.OPENAI_API_KEY || ''}`,
        `OPENAI_MODEL=${process.env.OPENAI_MODEL || 'gpt-4o-mini'}`,
        `OPENAI_BASE_URL=${process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'}`
      ];
      fs.writeFileSync(ENV_PATH, lines.join('\n') + '\n', 'utf8');
      return sendJson(res, 200, { ok: true, provider });
    }

    // ── Chat Endpoint (JSON + SSE Streaming support) ──
    if ((pathname === '/api/chat' || pathname === '/api/chat/stream') && req.method === 'POST') {
      const body = await readBody(req);
      const { character, message, language = 'ja', spoilerMode = 'no-spoilers', history = [] } = body;
      if (!character || !message) return sendJson(res, 400, { error: 'Missing character or message' });

      const detectedLang = detectLanguageCode(message, language);
      const ragContext = retrieveAnimeContext(message, character, spoilerMode);
      const systemPrompt = buildSystemPrompt(
        character,
        language === 'auto' ? 'auto' : detectedLang,
        spoilerMode,
        ragContext
      );
      const geminiKey = isConfiguredKey(process.env.GEMINI_API_KEY) ? process.env.GEMINI_API_KEY.trim() : '';
      const openaiKey = isConfiguredKey(process.env.OPENAI_API_KEY) ? process.env.OPENAI_API_KEY.trim() : '';

      let result;
      try {
        if (geminiKey) {
          const reply = await callGemini({ systemPrompt, history, message, apiKey: geminiKey });
          result = { reply, mode: 'gemini', detectedLang };
        } else if (openaiKey) {
          const reply = await callOpenAI({ systemPrompt, history, message, apiKey: openaiKey });
          result = { reply, mode: 'openai', detectedLang };
        } else {
          result = await buildFallbackReply(character, message, detectedLang, spoilerMode, ragContext);
        }
      } catch (aiErr) {
        console.error('[AI Error]', aiErr.message);
        result = {
          reply: `Sorry, there was an error calling the AI API (${aiErr.message}). Please check your API key in .env or Settings and try again.`,
          mode: 'ai-error',
          detectedLang
        };
      }

      if (pathname === '/api/chat/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive'
        });
        const words = result.reply.split(/(\s+)/);
        for (let i = 0; i < words.length; i += 3) {
          const chunk = words.slice(i, i + 3).join('');
          res.write(`data: ${JSON.stringify({ chunk, mode: result.mode, detectedLang: result.detectedLang })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ done: true, mode: result.mode, detectedLang: result.detectedLang })}\n\n`);
        return res.end();
      }

      return sendJson(res, 200, result);
    }

const MALE_ELEVEN_POOL = ['TX3LPaxmHKxFdv7VOQHJ', 'yoZ06aMxZJJ28mfd3POQ', 'pNInz6obpgDQGcFmaJgB', 'ErXwobaYiN019PkySvjV', 'onwK4e9ZLuTAKqWW03F9', 'N2lVS1w4EtoT3dr4eOWO', 'VR6AewLTigWG4xSOukaG'];
const FEMALE_ELEVEN_POOL = ['EXAVITQu4vr4xnSDxMaL', 'jBpfuIE2acCO8z3wKNLl', 'XB0fDUnXU5powFXDhCwa', 'AZnzlk1XvdvUeBnXmlld', 'MF3mGyEYCl7XYWbV9V6O'];
const MALE_OPENAI_POOL = ['fable', 'echo', 'ash', 'alloy', 'sage', 'onyx'];
const FEMALE_OPENAI_POOL = ['shimmer', 'nova', 'coral'];

const ttsAudioCache = new Map();
const MAX_TTS_CACHE = 60;
function setTtsCache(key, buf) {
  if (!buf || buf.length > 512 * 1024) return;
  if (ttsAudioCache.size >= MAX_TTS_CACHE) {
    const oldest = ttsAudioCache.keys().next().value;
    if (oldest) ttsAudioCache.delete(oldest);
  }
  ttsAudioCache.set(key, buf);
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function getOrAssignVoiceProfile(char) {
  const voicesPath = path.join(DATA_DIR, 'character_voices.json');
  const list = readJson(voicesPath, []);
  const existing = list.find(v => v.id === char.id);
  const explicitGender = char.gender || (char.role === 'Heroine' ? 'female' : null);
  const gender = explicitGender || existing?.gender || 'male';

  if (existing && existing.gender === gender && existing.assignedVoiceId) {
    return existing;
  }

  const h = hashStr(String(char.id || char.name || 'char'));
  const assignedVoiceId = gender === 'female'
    ? FEMALE_ELEVEN_POOL[h % FEMALE_ELEVEN_POOL.length]
    : MALE_ELEVEN_POOL[h % MALE_ELEVEN_POOL.length];
  const openAIVoiceId = gender === 'female'
    ? FEMALE_OPENAI_POOL[h % FEMALE_OPENAI_POOL.length]
    : MALE_OPENAI_POOL[h % MALE_OPENAI_POOL.length];

  const profile = {
    id: char.id,
    name: char.name,
    anime: char.anime,
    gender,
    assignedVoiceId,
    openAIVoiceId,
    voiceLanguage: 'ja-JP',
    originalVoiceRef: `Permanent ${gender} synthetic profile for ${char.name}`,
    voiceAsset: 'licensed-synthetic-tts',
    pitch: gender === 'female' ? 1.16 : 0.92,
    rate: 1.0,
    volume: 1.0,
    defaultEmotion: char.role === 'Villain' ? 'serious' : gender === 'female' ? 'happy' : 'confident',
    supportedLanguages: ['ja', 'en', 'ta', 'hi', 'te', 'ml', 'kn', 'ar', 'ko', 'es', 'fr'],
    status: 'synthetic-alternative'
  };

  const idx = list.findIndex(v => v.id === char.id);
  if (idx >= 0) list[idx] = profile;
  else list.push(profile);
  writeJson(voicesPath, list);
  return profile;
}

    // ── Neural Multilingual TTS (Gender-Locked per Character Profile) ──
    if (pathname === '/api/tts' && req.method === 'POST') {
      const body = await readBody(req);
      const text = String(body.text || '').trim();
      const char = body.character || {};
      if (!text) return sendJson(res, 400, { error: 'Missing text' });

      const profile = getOrAssignVoiceProfile(char);
      const isFemale = profile.gender === 'female';
      const reqLang = String(body.language || 'ja').toLowerCase();
      const isEnglish = reqLang.startsWith('en');
      const targetElevenId = isEnglish ? (profile.englishVoiceId || profile.assignedVoiceId) : (profile.japaneseVoiceId || profile.assignedVoiceId);
      const targetOpenAIId = isEnglish ? (profile.englishOpenAIVoiceId || profile.openAIVoiceId) : profile.openAIVoiceId;
      const authStatus = profile.voiceAuthorizationStatus || 'original-ai-voice';
      const authLabel = profile.voiceAuthorizationLabel || 'Original AI Voice (Synthetic)';
      const langCode = isEnglish ? 'en' : (body.language && body.language !== 'auto' ? String(body.language).split('-')[0].toLowerCase() : 'ja');
      const voiceSettings = profile.voiceSettings || { stability: 0.5, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true };
      const cacheKey = `${targetElevenId}|${langCode}|${text.slice(0, 600)}`;

      if (ttsAudioCache.has(cacheKey)) {
        const cached = ttsAudioCache.get(cacheKey);
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg',
          'X-Assigned-Voice-Gender': profile.gender,
          'X-Assigned-Voice-Id': targetElevenId,
          'X-Voice-Authorization': authStatus,
          'X-TTS-Cache': 'HIT'
        });
        return res.end(cached);
      }

      let fallbackReason = 'no-cloud-tts-key';
      const elevenKey = isConfiguredKey(process.env.ELEVENLABS_API_KEY) ? process.env.ELEVENLABS_API_KEY.trim() : '';
      if (elevenKey) {
        const allowedPool = isFemale ? FEMALE_ELEVEN_POOL : MALE_ELEVEN_POOL;
        const voiceId = allowedPool.includes(targetElevenId)
          ? targetElevenId
          : allowedPool[0];

        try {
          const elRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?optimize_streaming_latency=3`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'audio/mpeg',
              'xi-api-key': elevenKey
            },
            body: JSON.stringify({
              text: text.slice(0, 1200),
              model_id: 'eleven_multilingual_v2',
              language_code: langCode,
              voice_settings: voiceSettings
            })
          });
          if (elRes.ok) {
            const buf = Buffer.from(await elRes.arrayBuffer());
            setTtsCache(`${voiceId}|${langCode}|${text.slice(0, 600)}`, buf);
            res.writeHead(200, {
              'Content-Type': 'audio/mpeg',
              'X-Assigned-Voice-Gender': profile.gender,
              'X-Assigned-Voice-Id': voiceId,
              'X-Voice-Authorization': authStatus,
              'X-TTS-Cache': 'MISS'
            });
            return res.end(buf);
          }
          fallbackReason = `elevenlabs-http-${elRes.status}`;
        } catch (err) {
          fallbackReason = `elevenlabs-error-${err.message || 'network'}`;
        }
      }

      const openaiKey = isConfiguredKey(process.env.OPENAI_API_KEY) ? process.env.OPENAI_API_KEY.trim() : '';
      if (!openaiKey) {
        return sendJson(res, 200, {
          fallback: 'browser-tts',
          fallbackReason,
          language: isEnglish ? 'en-US' : `${langCode}`,
          gender: profile.gender,
          selectedVoiceId: targetElevenId,
          japaneseVoiceId: profile.japaneseVoiceId || profile.assignedVoiceId,
          englishVoiceId: profile.englishVoiceId || profile.assignedVoiceId,
          assignedVoiceId: targetElevenId,
          openAIVoiceId: targetOpenAIId,
          voiceSettings,
          voicePersonality: profile.voicePersonality || profile.tone || '',
          voiceAuthorizationStatus: authStatus,
          voiceAuthorizationLabel: authLabel
        });
      }

      const allowedOpenAI = isFemale ? FEMALE_OPENAI_POOL : MALE_OPENAI_POOL;
      const voice = allowedOpenAI.includes(targetOpenAIId)
        ? targetOpenAIId
        : allowedOpenAI[0];

      const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const ttsRes = await fetch(`${baseUrl}/audio/speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({ model: 'tts-1', input: text.slice(0, 1200), voice })
      });

      if (!ttsRes.ok) {
        return sendJson(res, 200, {
          fallback: 'browser-tts',
          language: isEnglish ? 'en-US' : 'ja-JP',
          gender: profile.gender,
          selectedVoiceId: targetElevenId,
          voiceAuthorizationStatus: authStatus
        });
      }
      const buf = Buffer.from(await ttsRes.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'X-Assigned-Voice-Gender': profile.gender,
        'X-Assigned-Voice-Id': voice,
        'X-Voice-Authorization': authStatus
      });
      return res.end(buf);
    }

    // ── AniList + Jikan Batch Avatar Resolver (Anime-Verified) ──
    async function fetchSingleAvatar(c) {
      const queries = [c.name, c.name.split(' ')[0]];
      const targetAnime = String(c.anime || '').toLowerCase();

      for (const q of queries) {
        try {
          const gql = `query ($s: String) { Page(perPage: 5) { characters(search: $s) { name { full } image { large medium } media(perPage: 4) { nodes { title { romaji english } } } } } }`;
          const aRes = await fetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ query: gql, variables: { s: q } })
          });
          if (aRes.ok) {
            const json = await aRes.json();
            const list = json?.data?.Page?.characters || [];
            const matched = list.find(cand =>
              (cand.media?.nodes || []).some(m => {
                const r = (m.title?.romaji || '').toLowerCase();
                const e = (m.title?.english || '').toLowerCase();
                return (r && (r.includes(targetAnime) || targetAnime.includes(r))) ||
                       (e && (e.includes(targetAnime) || targetAnime.includes(e)));
              })
            ) || (q === c.name ? list[0] : null);
            const img = matched?.image?.large || matched?.image?.medium || '';
            if (img) return img;
          }
        } catch (_) {}
      }

      // Secondary fallback: Jikan (MyAnimeList)
      try {
        const jRes = await fetch(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(c.name)}&limit=1`);
        if (jRes.ok) {
          const jJson = await jRes.json();
          const img = jJson?.data?.[0]?.images?.jpg?.image_url || '';
          if (img) return img;
        }
      } catch (_) {}
      return '';
    }

    async function resolveBatchAvatars(chars) {
      const cache = readJson(AVATAR_CACHE_PATH, {});
      const missing = chars.filter(c => c.id && c.name && !cache[c.id]);

      for (let i = 0; i < missing.length; i += 6) {
        const chunk = missing.slice(i, i + 6);
        await Promise.all(chunk.map(async c => {
          const url = await fetchSingleAvatar(c);
          if (url) cache[c.id] = url;
        }));
      }
      if (missing.length > 0) writeJson(AVATAR_CACHE_PATH, cache);

      const result = {};
      for (const c of chars) {
        result[c.id] = cache[c.id] || '';
      }
      return result;
    }

    const CHAR_IMAGES_PATH = path.join(DATA_DIR, 'character_images.json');
    if (pathname === '/api/character-images' && req.method === 'GET') {
      const db = readJson(CHAR_IMAGES_PATH, []);
      return sendJson(res, 200, { images: db });
    }

    const CHAR_VOICES_PATH = path.join(DATA_DIR, 'character_voices.json');
    if (pathname === '/api/character-voices' && req.method === 'GET') {
      const voices = readJson(CHAR_VOICES_PATH, []);
      return sendJson(res, 200, { voices });
    }

    if (pathname === '/api/avatars/batch' && req.method === 'POST') {
      const body = await readBody(req);
      const chars = Array.isArray(body.characters) ? body.characters : [];
      const avatars = await resolveBatchAvatars(chars);
      return sendJson(res, 200, { avatars });
    }

    // ── Cached Anime Profile Picture Lookup (AniList + Jikan fallback) ──
    if (pathname === '/api/avatar' && req.method === 'GET') {
      const id = parsedUrl.searchParams.get('id') || '';
      const name = parsedUrl.searchParams.get('name') || '';
      if (!id || !name) return sendJson(res, 400, { error: 'Missing id or name' });

      const batch = await resolveBatchAvatars([{ id, name }]);
      if (batch[id]) return sendJson(res, 200, { url: batch[id] });

      try {
        const jRes = await fetch(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(name)}&limit=1`);
        const json = await jRes.json();
        const url = json?.data?.[0]?.images?.jpg?.image_url || '';
        if (url) {
          const cache = readJson(AVATAR_CACHE_PATH, {});
          cache[id] = url;
          writeJson(AVATAR_CACHE_PATH, cache);
        }
        return sendJson(res, 200, { url });
      } catch {
        return sendJson(res, 200, { url: '' });
      }
    }

    // ── Character Management CRUD (/api/characters) ──
    if (pathname === '/api/characters' && req.method === 'GET') {
      const store = readJson(STORE_PATH, { favorites: [], customCharacters: [], histories: {} });
      return sendJson(res, 200, { characters: store.customCharacters || [] });
    }
    if (pathname === '/api/characters' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.name || !body.anime) return sendJson(res, 400, { error: 'Name and anime are required' });
      const store = readJson(STORE_PATH, { favorites: [], customCharacters: [], histories: {} });
      const list = store.customCharacters || [];
      const id = body.id || `custom-${Date.now()}`;
      const record = { ...body, id };
      const idx = list.findIndex(x => x.id === id);
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
      store.customCharacters = list;
      writeJson(STORE_PATH, store);
      const voiceProfile = getOrAssignVoiceProfile(record);
      return sendJson(res, 200, { ok: true, character: record, voiceProfile });
    }
    if (pathname.startsWith('/api/characters/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/characters/'.length));
      const store = readJson(STORE_PATH, { favorites: [], customCharacters: [], histories: {} });
      store.customCharacters = (store.customCharacters || []).filter(x => x.id !== id);
      writeJson(STORE_PATH, store);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/store' && req.method === 'GET') {
      return sendJson(res, 200, readJson(STORE_PATH, { favorites: [], customCharacters: [], histories: {} }));
    }
    if (pathname === '/api/store' && req.method === 'POST') {
      const body = await readBody(req);
      const current = readJson(STORE_PATH, { favorites: [], customCharacters: [], histories: {} });
      const updated = {
        favorites: Array.isArray(body.favorites) ? body.favorites : current.favorites,
        customCharacters: Array.isArray(body.customCharacters) ? body.customCharacters : current.customCharacters,
        histories: body.histories && typeof body.histories === 'object' ? body.histories : current.histories
      };
      writeJson(STORE_PATH, updated);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/jikan' && req.method === 'GET') {
      const q = parsedUrl.searchParams.get('q') || '';
      if (!q.trim()) return sendJson(res, 400, { error: 'Missing query' });
      const jRes = await fetch(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(q)}&limit=10`);
      const json = await jRes.json();
      return sendJson(res, 200, { data: json.data || [] });
    }

    let filePath = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
    if (!filePath.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
    if (!fs.existsSync(filePath)) { res.writeHead(404); return res.end('Not Found'); }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  console.log(`Anime AI running at http://localhost:${PORT}`);
});
