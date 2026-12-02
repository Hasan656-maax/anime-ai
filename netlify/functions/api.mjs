import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ANIME_KB, retrieveAnimeContext } = require('../../anime_kb.js');
const { GoogleGenAI } = require('@google/genai');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CHAR_VOICES_PATH = path.join(DATA_DIR, 'character_voices.json');
const CHAR_IMAGES_PATH = path.join(DATA_DIR, 'character_images.json');
const AVATARS_PATH = path.join(DATA_DIR, 'avatars.json');

const MALE_ELEVEN_POOL = ['TX3LPaxmHKxFdv7VOQHJ', 'yoZ06aMxZJJ28mfd3POQ', 'pNInz6obpgDQGcFmaJgB', 'ErXwobaYiN019PkySvjV', 'onwK4e9ZLuTAKqWW03F9', 'N2lVS1w4EtoT3dr4eOWO', 'VR6AewLTigWG4xSOukaG'];
const FEMALE_ELEVEN_POOL = ['EXAVITQu4vr4xnSDxMaL', 'jBpfuIE2acCO8z3wKNLl', 'XB0fDUnXU5powFXDhCwa', 'AZnzlk1XvdvUeBnXmlld', 'MF3mGyEYCl7XYWbV9V6O'];
const MALE_OPENAI_POOL = ['fable', 'echo', 'ash', 'alloy', 'sage', 'onyx'];
const FEMALE_OPENAI_POOL = ['shimmer', 'nova', 'coral'];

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

const SPOILER_RULES = {
  'no-spoilers': 'SPOILER PROTECTION (NO SPOILERS): Do NOT reveal major plot twists, character deaths, late-series transformations, or endings. If the user asks for a major spoiler, briefly warn them and ask if they want to switch to Anime-Only or Full Spoilers mode.',
  'anime-only': 'SPOILER PROTECTION (ANIME-ONLY): You may discuss events adapted in the aired anime, but do NOT reveal unadapted manga-only events or endings.',
  'full-spoilers': 'SPOILER PROTECTION (FULL ANIME & MANGA): You may discuss all official anime and manga events openly.'
};

const FALLBACK_GREETINGS = {
  en: 'Hello!',
  ta: 'வணக்கம்!',
  hi: 'नमस्ते!',
  ja: 'こんにちは！',
  te: 'నమస్కారం!',
  ml: 'നമസ്കാരം!',
  kn: 'ನಮಸ್ಕಾರ!',
  ar: 'مرحباً!',
  ko: '안녕하세요!',
  es: '¡Hola!',
  fr: 'Salut !',
  de: 'Hallo!',
  zh: '你好！'
};

function getEnv(key, fallback = '') {
  if (typeof Netlify !== 'undefined' && Netlify?.env?.get) {
    return Netlify.env.get(key) ?? process.env[key] ?? fallback;
  }
  return process.env[key] ?? fallback;
}

function isConfiguredKey(val) {
  const s = String(val || '').trim();
  return Boolean(s && !s.startsWith('your_'));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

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
    `4. MULTILINGUAL RULE: Respond in ${langInstruction}. Preserve technical terms clearly when explaining in regional languages.`,
    ragContext ? `\nVERIFIED ANIME KNOWLEDGE (RAG CONTEXT):\n${ragContext}` : ''
  ].filter(Boolean).join('\n');
}

async function callGemini({ systemPrompt, history, message, apiKey }) {
  const primary = getEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite') || 'gemini-3.5-flash-lite';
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
  const baseUrl = (getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1')).replace(/\/$/, '');
  const model = getEnv('OPENAI_MODEL', 'gpt-4o-mini');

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

async function buildFallbackReply(character, message, detectedLang, spoilerMode = 'no-spoilers', ragContext = '') {
  const greet = FALLBACK_GREETINGS[detectedLang] || 'Hello!';
  const lower = message.toLowerCase();
  const selfKb = ANIME_KB.characters[character.id];
  if (selfKb) {
    for (const [relKey, relText] of Object.entries(selfKb.relationships || {})) {
      if (lower.includes(relKey)) {
        return { reply: `${greet} ${relText}`, mode: 'anime-rag-fallback', detectedLang };
      }
    }
  }
  if (ragContext) {
    const cleanRag = ragContext.replace(/\[[^\]]+\]:\s*/g, '').split('\n').slice(0, 2).join('\n');
    return { reply: `${greet} (${character.name}): ${cleanRag}`, mode: 'anime-rag-fallback', detectedLang };
  }
  return {
    reply: `${greet} I’m ${character.name} from ${character.anime}.`,
    mode: 'local-fallback',
    detectedLang
  };
}

function getOrAssignVoiceProfile(char) {
  const list = readJson(CHAR_VOICES_PATH, []);
  const existing = list.find(v => v.id === char.id);
  const explicitGender = char.gender || (char.role === 'Heroine' ? 'female' : null);
  const gender = explicitGender || existing?.gender || 'male';

  if (existing && existing.gender === gender && existing.assignedVoiceId) {
    return existing;
  }

  const h = hashStr(String(char.id || char.name || 'char'));
  return {
    id: char.id,
    name: char.name,
    anime: char.anime,
    gender,
    assignedVoiceId: gender === 'female' ? FEMALE_ELEVEN_POOL[h % FEMALE_ELEVEN_POOL.length] : MALE_ELEVEN_POOL[h % MALE_ELEVEN_POOL.length],
    openAIVoiceId: gender === 'female' ? FEMALE_OPENAI_POOL[h % FEMALE_OPENAI_POOL.length] : MALE_OPENAI_POOL[h % MALE_OPENAI_POOL.length],
    voiceLanguage: 'ja-JP',
    pitch: gender === 'female' ? 1.16 : 0.92,
    rate: 1.0,
    volume: 1.0
  };
}

export default async (req) => {
  const url = new URL(req.url);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      const hasGemini = isConfiguredKey(getEnv('GEMINI_API_KEY'));
      const hasOpenAI = isConfiguredKey(getEnv('OPENAI_API_KEY'));
      return jsonResponse({ ok: true, llmConfigured: hasGemini || hasOpenAI, provider: hasGemini ? 'gemini' : hasOpenAI ? 'openai' : 'none' });
    }

    if ((pathname === '/api/chat' || pathname === '/api/chat/stream') && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const { character, message, language = 'ja', spoilerMode = 'no-spoilers', history = [] } = body;
      if (!character || !message) return jsonResponse({ error: 'Missing character or message' }, 400);

      const detectedLang = detectLanguageCode(message, language);
      const ragContext = retrieveAnimeContext(message, character, spoilerMode);
      const systemPrompt = buildSystemPrompt(character, language === 'auto' ? 'auto' : detectedLang, spoilerMode, ragContext);
      const geminiKey = isConfiguredKey(getEnv('GEMINI_API_KEY')) ? getEnv('GEMINI_API_KEY').trim() : '';
      const openaiKey = isConfiguredKey(getEnv('OPENAI_API_KEY')) ? getEnv('OPENAI_API_KEY').trim() : '';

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
        result = {
          reply: `Sorry, there was an error calling the AI API (${aiErr.message}).`,
          mode: 'ai-error',
          detectedLang
        };
      }

      if (pathname === '/api/chat/stream') {
        const words = result.reply.split(/(\s+)/);
        const lines = [];
        for (let i = 0; i < words.length; i += 3) {
          const chunk = words.slice(i, i + 3).join('');
          lines.push(`data: ${JSON.stringify({ chunk, mode: result.mode, detectedLang: result.detectedLang })}\n\n`);
        }
        lines.push(`data: ${JSON.stringify({ done: true, mode: result.mode, detectedLang: result.detectedLang })}\n\n`);
        return new Response(lines.join(''), {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' }
        });
      }

      return jsonResponse(result);
    }

    if (pathname === '/api/tts' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const text = String(body.text || '').trim();
      const char = body.character || {};
      if (!text) return jsonResponse({ error: 'Missing text' }, 400);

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

      let fallbackReason = 'no-cloud-tts-key';
      const elevenKey = isConfiguredKey(getEnv('ELEVENLABS_API_KEY')) ? getEnv('ELEVENLABS_API_KEY').trim() : '';
      if (elevenKey) {
        const allowedPool = isFemale ? FEMALE_ELEVEN_POOL : MALE_ELEVEN_POOL;
        const voiceId = allowedPool.includes(targetElevenId) ? targetElevenId : allowedPool[0];
        try {
          const elRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?optimize_streaming_latency=3`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg', 'xi-api-key': elevenKey },
            body: JSON.stringify({
              text: text.slice(0, 1200),
              model_id: 'eleven_multilingual_v2',
              language_code: langCode,
              voice_settings: voiceSettings
            })
          });
          if (elRes.ok) {
            return new Response(await elRes.arrayBuffer(), {
              status: 200,
              headers: {
                'Content-Type': 'audio/mpeg',
                'X-Assigned-Voice-Gender': profile.gender,
                'X-Assigned-Voice-Id': voiceId,
                'X-Voice-Authorization': authStatus
              }
            });
          }
          fallbackReason = `elevenlabs-http-${elRes.status}`;
        } catch (err) {
          fallbackReason = `elevenlabs-error-${err.message || 'network'}`;
        }
      }

      const openaiKey = isConfiguredKey(getEnv('OPENAI_API_KEY')) ? getEnv('OPENAI_API_KEY').trim() : '';
      if (!openaiKey) {
        return jsonResponse({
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
      const voice = allowedOpenAI.includes(targetOpenAIId) ? targetOpenAIId : allowedOpenAI[0];
      const baseUrl = getEnv('OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/$/, '');
      const ttsRes = await fetch(`${baseUrl}/audio/speech`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({ model: 'tts-1', input: text.slice(0, 1200), voice })
      });
      if (!ttsRes.ok) {
        return jsonResponse({ fallback: 'browser-tts', language: isEnglish ? 'en-US' : 'ja-JP', gender: profile.gender, voiceAuthorizationStatus: authStatus });
      }
      return new Response(await ttsRes.arrayBuffer(), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'X-Assigned-Voice-Gender': profile.gender, 'X-Assigned-Voice-Id': voice, 'X-Voice-Authorization': authStatus }
      });
    }

    if (pathname === '/api/character-voices' && req.method === 'GET') {
      return jsonResponse({ voices: readJson(CHAR_VOICES_PATH, []) });
    }

    if (pathname === '/api/character-images' && req.method === 'GET') {
      return jsonResponse({ images: readJson(CHAR_IMAGES_PATH, []) });
    }

    if (pathname === '/api/avatars/batch' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const chars = Array.isArray(body.characters) ? body.characters : [];
      const cache = readJson(AVATARS_PATH, {});
      const avatars = {};
      for (const c of chars) {
        if (c?.id && cache[c.id]) avatars[c.id] = cache[c.id];
      }
      return jsonResponse({ avatars });
    }

    if (pathname === '/api/avatar' && req.method === 'GET') {
      const id = url.searchParams.get('id') || '';
      const name = url.searchParams.get('name') || '';
      const cache = readJson(AVATARS_PATH, {});
      if (id && cache[id]) return jsonResponse({ url: cache[id] });
      if (!name) return jsonResponse({ url: '' });
      try {
        const jRes = await fetch(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(name)}&limit=1`);
        const json = await jRes.json();
        return jsonResponse({ url: json?.data?.[0]?.images?.jpg?.image_url || '' });
      } catch {
        return jsonResponse({ url: '' });
      }
    }

    if (pathname === '/api/characters' && req.method === 'GET') {
      return jsonResponse({ characters: [] });
    }
    if (pathname === '/api/characters' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      return jsonResponse({ ok: true, character: body });
    }

    if (pathname === '/api/store' && req.method === 'GET') {
      return jsonResponse({ activeCharId: null, histories: {} });
    }
    if (pathname === '/api/store' && req.method === 'POST') {
      return jsonResponse({ ok: true });
    }

    if (pathname === '/api/jikan' && req.method === 'GET') {
      const q = url.searchParams.get('q') || '';
      if (!q.trim()) return jsonResponse({ error: 'Missing query' }, 400);
      const jRes = await fetch(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(q)}&limit=10`);
      const json = await jRes.json();
      return jsonResponse({ data: json.data || [] });
    }

    return jsonResponse({ error: 'Not Found' }, 404);
  } catch (err) {
    return jsonResponse({ error: err.message || 'Internal Server Error' }, 500);
  }
};

export const config = {
  path: '/api/*'
};
