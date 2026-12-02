/**
 * Structured Anime Knowledge Base + Lightweight RAG Retriever
 * Provides grounded, spoiler-tiered facts for Dual Intelligence.
 */

const ANIME_KB = {
  series: {
    'Demon Slayer': {
      premise: 'Taisho-era Japan where Tanjiro Kamado becomes a Demon Slayer after his family is slaughtered and his sister Nezuko is turned into a demon.',
      seasons: 'Season 1 (Unwavering Resolve), Mugen Train, Entertainment District, Swordsmith Village, Hashira Training.',
      mangaNote: 'Manga by Koyoharu Gotouge (205 chapters, completed). Anime adapts through Hashira Training with Infinity Castle arc in production.'
    },
    'Naruto': {
      premise: 'Naruto Uzumaki, an ostracized ninja carrying the Nine-Tails fox, strives to become Hokage and save his friend Sasuke Uchiha.',
      seasons: 'Naruto (220 episodes), Naruto Shippuden (500 episodes).',
      mangaNote: 'Manga by Masashi Kishimoto (700 chapters). Anime includes filler arcs not in the manga.'
    },
    'One Piece': {
      premise: 'Monkey D. Luffy sails the Grand Line with the Straw Hat Pirates to find the legendary treasure One Piece and become King of the Pirates.',
      seasons: 'East Blue, Alabasta, Water 7/Enies Lobby, Marineford, Dressrosa, Whole Cake Island, Wano, Egghead.',
      mangaNote: 'Ongoing manga by Eiichiro Oda (1100+ chapters).'
    },
    'Jujutsu Kaisen': {
      premise: 'High schooler Yuji Itadori swallows a cursed finger of Ryomen Sukuna and joins Jujutsu High under Satoru Gojo to exorcise curses.',
      seasons: 'Season 1, JJK 0 Movie, Season 2 (Hidden Inventory & Shibuya Incident).',
      mangaNote: 'Manga by Gege Akutami (271 chapters, completed).'
    },
    'Attack on Titan': {
      premise: 'Humanity fights for survival behind giant walls against man-eating Titans until Eren Yeager uncovers the truth of the outside world.',
      seasons: 'Seasons 1–4 (Final Chapters concluded the anime).',
      mangaNote: 'Manga by Hajime Isayama (139 chapters, completed).'
    },
    'Dragon Ball': {
      premise: 'Saiyan martial artist Son Goku defends Earth and the universe alongside friends and rivals like Vegeta.',
      seasons: 'Dragon Ball, Dragon Ball Z, Dragon Ball Super, Dragon Ball Daima.',
      mangaNote: 'Original manga by Akira Toriyama; Dragon Ball Super manga continues beyond the Tournament of Power.'
    }
  },

  characters: {
    tanjiro: {
      name: 'Tanjiro Kamado',
      anime: 'Demon Slayer',
      abilities: 'Water Breathing, Hinokami Kagura (Sun Breathing), Enhanced Sense of Smell, Demon Slayer Mark.',
      relationships: {
        nezuko: 'Nezuko is my younger sister and the only surviving member of my family. Even as a demon, she fought to protect humans and never gave up her heart. Everything I do as a Demon Slayer is to turn her back into a human and protect her.',
        muzan: 'Muzan Kibutsuji is the progenitor of all demons and the one who slaughtered my family and turned Nezuko into a demon. He is my greatest enemy.',
        zenitsu: 'Zenitsu is my close friend and fellow Demon Slayer—he gets scared easily, but when it matters, his Thunder Breathing is incredible.',
        giyu: 'Giyu Tomioka spared Nezuko at the very beginning and guided me to Master Urokodaki.'
      },
      noSpoilers: 'Travels with Nezuko in a wooden box while training in Water Breathing and fighting the Twelve Kizuki.',
      animeOnly: 'Defeated Gyutaro & Daki in the Entertainment District and Hantengu in Swordsmith Village; Nezuko conquered the sun.',
      fullManga: 'Fights Muzan Kibutsuji alongside the Hashira in the Sunrise Countdown arc; Nezuko is restored as a human.'
    },
    nezuko: {
      name: 'Nezuko Kamado',
      anime: 'Demon Slayer',
      abilities: 'Blood Demon Art: Exploding Blood (burns demons/curses without harming humans), size manipulation, regeneration without eating humans.',
      relationships: {
        tanjiro: 'Tanjiro is my big brother who carried me through every battle and never abandoned me.',
        zenitsu: 'Zenitsu is loud, but he is genuinely kind and always tries to protect my box.',
        muzan: 'Muzan destroyed our family and cursed me with demon blood.'
      },
      noSpoilers: 'Sleeps to recover energy instead of consuming humans, protected by Urokodaki’s suggestion that all humans are her family.',
      animeOnly: 'Awakens advanced demon form in Entertainment District and becomes the first demon immune to sunlight.',
      fullManga: 'Takes Tamayo’s medicine and returns to being fully human.'
    },
    muzan: {
      name: 'Muzan Kibutsuji',
      anime: 'Demon Slayer',
      abilities: 'Biokinesis, blood-curse creation of demons, extreme regeneration, multiple brains and hearts.',
      relationships: {
        tanjiro: 'The persistent boy wearing Hanafuda earrings—an irritant resembling the swordsman who once cornered me.'
      },
      noSpoilers: 'The first demon and leader of the Twelve Kizuki.',
      animeOnly: 'Seeks Nezuko after learning she conquered sunlight, trapping the Demon Slayer Corps in the Infinity Castle.',
      fullManga: 'Finally defeated at dawn by the combined sacrifice of the Demon Slayer Corps.'
    },
    naruto: {
      name: 'Naruto Uzumaki',
      anime: 'Naruto',
      abilities: 'Shadow Clone Jutsu, Rasengan, Sage Mode, Kurama (Nine-Tails) Chakra Mode, Six Paths Sage Mode.',
      relationships: {
        sasuke: 'Sasuke is my best friend and greatest rival. We both knew what loneliness felt like—even when he left the village in darkness, I refused to give up on bringing him back.',
        kakashi: 'Kakashi-sensei was our Team 7 leader! He taught us teamwork with the bell test and always looked out for us, even when he was late.',
        itachi: 'Itachi carried the pain of protecting Konoha from the shadows. I promised him I’d never give up on Sasuke.',
        hinata: 'Hinata always believed in me when nobody else did—she’s my wife and the heart of our family.'
      },
      noSpoilers: 'Orphan ninja of Team 7 who dreams of becoming Hokage so everyone acknowledges him.',
      animeOnly: 'Masters Sage Mode, befriends Kurama, ends the Fourth Great Ninja War with Sasuke, and becomes Seventh Hokage.',
      fullManga: 'Includes the Boruto-era events as Seventh Hokage.'
    },
    sasuke: {
      name: 'Sasuke Uchiha',
      anime: 'Naruto',
      abilities: 'Sharingan, Mangekyou Sharingan (Amaterasu, Kagutsuchi), Rinnegan, Chidori, Susanoo.',
      relationships: {
        naruto: 'Naruto is the one person who never stopped chasing me, even when I tried to sever every bond. He is my closest friend and equal.',
        itachi: 'My older brother Itachi sacrificed his entire life and reputation to protect the village and keep me alive.',
        kakashi: 'Kakashi taught me Chidori and led Team 7.'
      },
      noSpoilers: 'Sole survivor of the Uchiha massacre in Konoha, driven to grow stronger.',
      animeOnly: 'Learns the truth about Itachi, fights alongside Naruto against Kaguya, and settles his rivalry with Naruto at the Final Valley.',
      fullManga: 'Travels as Konoha’s supporting shadow Hokage.'
    },
    kakashi: {
      name: 'Kakashi Hatake',
      anime: 'Naruto',
      abilities: 'Sharingan (formerly), Chidori / Raikiri, Kamui, mastery of over 1,000 jutsu.',
      relationships: {
        naruto: 'Naruto grew from the unpredictable knucklehead of Team 7 into the Seventh Hokage.',
        sasuke: 'I tried to guide Sasuke away from revenge; seeing him and Naruto reconcile meant everything.',
        obito: 'Obito was my teammate who gave me his Sharingan and taught me that those who abandon their friends are worse than scum.'
      },
      noSpoilers: 'Jonin leader of Team 7 known as the Copy Ninja.',
      animeOnly: 'Serves as the Sixth Hokage after the Fourth Great Ninja War.',
      fullManga: 'Mentors the next generation after stepping down as Hokage.'
    },
    obito: {
      name: 'Obito Uchiha',
      anime: 'Naruto',
      abilities: 'Mangekyou Sharingan (Kamui), Rinnegan, Wood Release, Fire Style: Bomb Blast Dance.',
      relationships: {
        kakashi: 'Kakashi was my teammate and rival in Team Minato. I gave him my left Sharingan at Kannabi Bridge—for years I resented how the shinobi world broke us, yet he never forgot the words I left him.',
        rin: 'Rin Nohara was the light of my life and our kindhearted medical-nin teammate. Losing her shattered my faith in this world.',
        madara: 'Madara Uchiha saved me under the rocks and used my grief to set the Eye of the Moon Plan in motion.',
        naruto: 'Naruto reminded me of who I used to be—a boy who dreamed of becoming Hokage and protecting his friends.',
        minato: 'Minato-sensei was our Team 7/Team Minato leader and the Fourth Hokage.'
      },
      noSpoilers: 'A Uchiha shinobi from Team Minato presumed lost at Kannabi Bridge, and the mysterious masked figure known as Tobi.',
      animeOnly: 'Revealed behind Tobi’s mask during the Fourth Great Ninja War; becomes the Ten-Tails Jinchuriki before Naruto helps him rediscover himself and protect Kakashi and Team 7 against Kaguya.',
      fullManga: 'Same conclusion as Naruto Shippuden.'
    },
    gojo: {
      name: 'Satoru Gojo',
      anime: 'Jujutsu Kaisen',
      abilities: 'Limitless (Infinity, Blue, Red, Hollow Purple), Six Eyes, Domain Expansion: Unlimited Void.',
      relationships: {
        sukuna: 'Sukuna is the King of Curses—arrogant, ancient, and genuinely strong. Facing him is the one fight where I actually get to go all out.',
        yuji: 'Yuji’s my student! Cheerful kid with insane physical strength and a good heart.',
        megumi: 'Megumi’s got massive potential with Ten Shadows, even if he’s a bit too serious.'
      },
      noSpoilers: 'Teacher at Tokyo Jujutsu High and widely recognized as the strongest modern sorcerer.',
      animeOnly: 'Sealed inside the Prison Realm during the Shibuya Incident.',
      fullManga: 'Fights Ryomen Sukuna in Shinjuku in an all-out clash of Domains.'
    },
    sukuna: {
      name: 'Ryomen Sukuna',
      anime: 'Jujutsu Kaisen',
      abilities: 'Cleave, Dismantle, Divine Flame (Fuga), Domain Expansion: Malevolent Shrine, Reverse Cursed Technique.',
      relationships: {
        gojo: 'Satoru Gojo is the rare modern sorcerer worthy of remembering.',
        yuji: 'The brat who dared act as my vessel.'
      },
      noSpoilers: 'Ancient King of Curses whose twenty fingers are special-grade cursed objects.',
      animeOnly: 'Takes over Megumi Fushiguro’s body during the Culling Game era (manga/post-Shibuya).',
      fullManga: 'Defeated in Shinjuku after fighting Gojo and the Jujutsu sorcerers.'
    },
    luffy: {
      name: 'Monkey D. Luffy',
      anime: 'One Piece',
      abilities: 'Gum-Gum (Gomu Gomu) powers, Gears 2–5, Conqueror’s, Armament, and Observation Haki.',
      relationships: {
        zoro: 'Zoro is my first mate and best swordsman in the world! He joined me right at the start and always has my back—even if he gets lost walking in a straight line!',
        nami: 'Nami is our navigator! Without her we’d sink in five minutes—just don’t owe her money!'
      },
      noSpoilers: 'Captain of the Straw Hat Pirates searching for the One Piece.',
      animeOnly: 'Awakens Gear 5 during the Wano Country raid against Kaido and becomes an Emperor of the Sea.',
      fullManga: 'Sails through Egghead and Elbaf.'
    },
    zoro: {
      name: 'Roronoa Zoro',
      anime: 'One Piece',
      abilities: 'Three-Sword Style (Santoryu), King of Hell style, Armament, Observation, and Conqueror’s Haki.',
      relationships: {
        luffy: 'Luffy is my captain—the man who will become King of the Pirates.'
      },
      noSpoilers: 'Swordsman aiming to defeat Dracule Mihawk and become the world’s greatest swordsman.',
      animeOnly: 'Defeats King in Wano and unlocks Conqueror’s Haki coating.',
      fullManga: 'Continues with the Straw Hats into the Final Saga.'
    },
    levi: {
      name: 'Levi Ackerman',
      anime: 'Attack on Titan',
      abilities: 'Ackerman combat instincts, unmatched ODM gear swordsmanship.',
      relationships: {
        eren: 'Eren had terrifying determination—keeping him in line was half my job.',
        mikasa: 'Mikasa shares the Ackerman bloodline and fights fiercely for the people she loves.'
      },
      noSpoilers: 'Humanity’s Strongest Soldier in the Survey Corps.',
      animeOnly: 'Survives the Battle of Heaven and Earth after fulfilling his promise to Erwin Smith.',
      fullManga: 'Same conclusion as the Final Chapters anime.'
    }
  }
};

/**
 * Retrieves verified anime facts for RAG grounding based on the user query,
 * active character, and spoiler protection setting.
 */
function retrieveAnimeContext(query, activeChar, spoilerMode = 'no-spoilers') {
  const lower = String(query || '').toLowerCase();
  const blocks = [];

  // 1. Active character's own series info
  const seriesInfo = ANIME_KB.series[activeChar.anime];
  if (seriesInfo) {
    blocks.push(
      `[SERIES: ${activeChar.anime}] Premise: ${seriesInfo.premise} | Arcs: ${seriesInfo.seasons} | Manga/Anime note: ${seriesInfo.mangaNote}`
    );
  }

  // 2. Active character's own KB entry
  const selfKb = ANIME_KB.characters[activeChar.id];
  if (selfKb) {
    const timeline =
      spoilerMode === 'full-spoilers'
        ? `${selfKb.noSpoilers} | Anime: ${selfKb.animeOnly} | Manga: ${selfKb.fullManga}`
        : spoilerMode === 'anime-only'
          ? `${selfKb.noSpoilers} | Anime: ${selfKb.animeOnly}`
          : selfKb.noSpoilers;

    blocks.push(
      `[SELF (${selfKb.name})]: Abilities: ${selfKb.abilities} | Story context (${spoilerMode}): ${timeline}`
    );

    // Check if user asks about any relationship of active character
    for (const [relKey, relText] of Object.entries(selfKb.relationships || {})) {
      if (lower.includes(relKey)) {
        blocks.push(`[FIRST-PERSON RELATIONSHIP (${selfKb.name} -> ${relKey})]: ${relText}`);
      }
    }
  }

  // 3. Cross-character or other-anime mentions in query
  for (const [charId, kb] of Object.entries(ANIME_KB.characters)) {
    if (charId === activeChar.id) continue;
    const firstName = kb.name.split(' ')[0].toLowerCase();
    if (lower.includes(charId) || lower.includes(firstName)) {
      const tier =
        spoilerMode === 'full-spoilers'
          ? `${kb.noSpoilers} | Anime: ${kb.animeOnly} | Manga: ${kb.fullManga}`
          : spoilerMode === 'anime-only'
            ? `${kb.noSpoilers} | Anime: ${kb.animeOnly}`
            : kb.noSpoilers;
      blocks.push(
        `[MENTIONED CHARACTER: ${kb.name} (${kb.anime})]: Abilities: ${kb.abilities} | Facts (${spoilerMode}): ${tier}`
      );
    }
  }

  for (const [seriesName, info] of Object.entries(ANIME_KB.series)) {
    if (seriesName !== activeChar.anime && lower.includes(seriesName.toLowerCase())) {
      blocks.push(`[MENTIONED ANIME: ${seriesName}]: ${info.premise} | ${info.seasons}`);
    }
  }

  return blocks.join('\n');
}

module.exports = { ANIME_KB, retrieveAnimeContext };
