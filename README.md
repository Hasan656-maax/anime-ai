# AI Anime Character Universe (KIZUNA)

An interactive, full-screen, multilingual AI Anime Character Universe web application with a Node.js backend, expandable 22-anime character database, voice input/output, and original anime-inspired animated character portraits.

## Features
- **Immersive Welcome Screen**: Features Tanjiro Kamado greeting with `"Konnichiwa!"` (Japanese TTS + English subtitles `"Welcome to the Anime Universe!"`), entrance animation, and autoplay-aware controls.
- **22+ Anime Series Database**: Includes Hero, Heroine, Main, Supporting, Villain, and Side characters across Demon Slayer, Naruto, One Piece, Dragon Ball, Attack on Titan, Jujutsu Kaisen, My Hero Academia, Death Note, Bleach, Tokyo Revengers, Solo Leveling, Black Clover, Hunter x Hunter, Chainsaw Man, Spy x Family, Fullmetal Alchemist, Haikyuu!!, One Punch Man, Sword Art Online, Pokémon, Fairy Tail, and Blue Lock — plus Jikan search & manual expansion.
- **Full-Screen Character Stage**: Animated original anime-inspired character portrait (breathing, blinking, speaking mouth animation), live subtitles, typing indicator, and instant character switching.
- **11 Languages**: English, Japanese, Hindi, Tamil, Telugu, Malayalam, Kannada, Korean, Spanish, French, and Arabic.
- **Voice Conversation**: Browser Speech-to-Text (`SpeechRecognition`) and Text-to-Speech (`speechSynthesis`) with mute/unmute and repeat controls.
- **6-Tab Navigation**: Home, Explore Anime, Characters, Favorites, Chat History, and Settings.

## Quick Start

1. **Configure an LLM API Key (Recommended)**
   Copy `.env.example` to `.env` and set either `GEMINI_API_KEY` or `OPENAI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
   Or configure your key securely from the in-app **Settings** tab (saved server-side in `.env`, never exposed to the browser).

2. **Start the Server**
   ```bash
   node server.js
   ```
   Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge (recommended for Speech Recognition & Web Speech voices).

> **Note on Assets & Licensing**: Character portraits are original anime-inspired SVG illustrations generated locally to respect copyright and licensing. When no LLM API key is configured, the server uses a Wikipedia/local fallback mode and prompts you to add a key for full multilingual AI responses.
