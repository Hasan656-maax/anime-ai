const fs = require('node:fs');
const path = require('node:path');
require('node:dns').setDefaultResultOrder('ipv4first');

const TARGETS = [
  // Demon Slayer (19)
  { id: 'inosuke', name: 'Inosuke Hashibira', anime: 'Demon Slayer', queries: ['Inosuke Hashibira'] },
  { id: 'kanao', name: 'Kanao Tsuyuri', anime: 'Demon Slayer', queries: ['Kanao Tsuyuri'] },
  { id: 'genya', name: 'Genya Shinazugawa', anime: 'Demon Slayer', queries: ['Genya Shinazugawa'] },
  { id: 'giyu', name: 'Giyu Tomioka', anime: 'Demon Slayer', queries: ['Giyuu Tomioka', 'Giyu Tomioka'] },
  { id: 'shinobu', name: 'Shinobu Kocho', anime: 'Demon Slayer', queries: ['Shinobu Kochou', 'Shinobu Kocho'] },
  { id: 'rengoku', name: 'Kyojuro Rengoku', anime: 'Demon Slayer', queries: ['Kyoujurou Rengoku', 'Kyojuro Rengoku'] },
  { id: 'tengen', name: 'Tengen Uzui', anime: 'Demon Slayer', queries: ['Tengen Uzui'] },
  { id: 'mitsuri', name: 'Mitsuri Kanroji', anime: 'Demon Slayer', queries: ['Mitsuri Kanroji'] },
  { id: 'muichiro', name: 'Muichiro Tokito', anime: 'Demon Slayer', queries: ['Muichirou Tokitou', 'Muichiro Tokito'] },
  { id: 'sanemi', name: 'Sanemi Shinazugawa', anime: 'Demon Slayer', queries: ['Sanemi Shinazugawa'] },
  { id: 'obanai', name: 'Obanai Iguro', anime: 'Demon Slayer', queries: ['Obanai Iguro'] },
  { id: 'gyomei', name: 'Gyomei Himejima', anime: 'Demon Slayer', queries: ['Gyoumei Himejima', 'Gyomei Himejima'] },
  { id: 'kagaya', name: 'Kagaya Ubuyashiki', anime: 'Demon Slayer', queries: ['Kagaya Ubuyashiki'] },
  { id: 'akaza', name: 'Akaza', anime: 'Demon Slayer', queries: ['Akaza'] },
  { id: 'doma', name: 'Doma', anime: 'Demon Slayer', queries: ['Douma', 'Doma'] },
  { id: 'kokushibo', name: 'Kokushibo', anime: 'Demon Slayer', queries: ['Kokushibou', 'Kokushibo'] },
  { id: 'rui', name: 'Rui', anime: 'Demon Slayer', queries: ['Rui'] },
  { id: 'daki', name: 'Daki', anime: 'Demon Slayer', queries: ['Daki'] },
  { id: 'gyutaro', name: 'Gyutaro', anime: 'Demon Slayer', queries: ['Gyuutarou', 'Gyutaro'] },

  // Naruto (20)
  { id: 'sakura', name: 'Sakura Haruno', anime: 'Naruto', queries: ['Sakura Haruno'] },
  { id: 'kakashi', name: 'Kakashi Hatake', anime: 'Naruto', queries: ['Kakashi Hatake'] },
  { id: 'obito', name: 'Obito Uchiha', anime: 'Naruto', queries: ['Obito Uchiha'] },
  { id: 'shikamaru', name: 'Shikamaru Nara', anime: 'Naruto', queries: ['Shikamaru Nara'] },
  { id: 'rock-lee', name: 'Rock Lee', anime: 'Naruto', queries: ['Rock Lee'] },
  { id: 'neji', name: 'Neji Hyuga', anime: 'Naruto', queries: ['Neji Hyuuga', 'Neji Hyuga'] },
  { id: 'gaara', name: 'Gaara', anime: 'Naruto', queries: ['Gaara'] },
  { id: 'jiraiya', name: 'Jiraiya', anime: 'Naruto', queries: ['Jiraiya'] },
  { id: 'tsunade', name: 'Tsunade', anime: 'Naruto', queries: ['Tsunade'] },
  { id: 'orochimaru', name: 'Orochimaru', anime: 'Naruto', queries: ['Orochimaru'] },
  { id: 'minato', name: 'Minato Namikaze', anime: 'Naruto', queries: ['Minato Namikaze'] },
  { id: 'kushina', name: 'Kushina Uzumaki', anime: 'Naruto', queries: ['Kushina Uzumaki'] },
  { id: 'pain', name: 'Pain', anime: 'Naruto', queries: ['Nagato', 'Pain'] },
  { id: 'konan', name: 'Konan', anime: 'Naruto', queries: ['Konan'] },
  { id: 'might-guy', name: 'Might Guy', anime: 'Naruto', queries: ['Might Guy', 'Maito Gai'] },
  { id: 'sai', name: 'Sai', anime: 'Naruto', queries: ['Sai'] },
  { id: 'temari', name: 'Temari', anime: 'Naruto', queries: ['Temari'] },
  { id: 'kiba', name: 'Kiba Inuzuka', anime: 'Naruto', queries: ['Kiba Inuzuka'] },
  { id: 'deidara', name: 'Deidara', anime: 'Naruto', queries: ['Deidara'] },
  { id: 'kisame', name: 'Kisame Hoshigaki', anime: 'Naruto', queries: ['Kisame Hoshigaki'] },

  // One Piece (15)
  { id: 'sanji', name: 'Sanji', anime: 'One Piece', queries: ['Sanji'] },
  { id: 'usopp', name: 'Usopp', anime: 'One Piece', queries: ['Usopp'] },
  { id: 'robin', name: 'Nico Robin', anime: 'One Piece', queries: ['Nico Robin'] },
  { id: 'chopper', name: 'Tony Tony Chopper', anime: 'One Piece', queries: ['Tony Tony Chopper'] },
  { id: 'franky', name: 'Franky', anime: 'One Piece', queries: ['Franky'] },
  { id: 'brook', name: 'Brook', anime: 'One Piece', queries: ['Brook'] },
  { id: 'jinbe', name: 'Jinbe', anime: 'One Piece', queries: ['Jinbe', 'Jinbei'] },
  { id: 'shanks', name: 'Shanks', anime: 'One Piece', queries: ['Shanks'] },
  { id: 'ace', name: 'Portgas D. Ace', anime: 'One Piece', queries: ['Portgas D. Ace'] },
  { id: 'sabo', name: 'Sabo', anime: 'One Piece', queries: ['Sabo'] },
  { id: 'law', name: 'Trafalgar Law', anime: 'One Piece', queries: ['Trafalgar Law'] },
  { id: 'hancock', name: 'Boa Hancock', anime: 'One Piece', queries: ['Boa Hancock'] },
  { id: 'mihawk', name: 'Dracule Mihawk', anime: 'One Piece', queries: ['Dracule Mihawk'] },
  { id: 'blackbeard', name: 'Blackbeard', anime: 'One Piece', queries: ['Marshall D. Teach', 'Blackbeard'] },
  { id: 'kaido', name: 'Kaido', anime: 'One Piece', queries: ['Kaidou', 'Kaido'] },

  // Jujutsu Kaisen (9)
  { id: 'megumi', name: 'Megumi Fushiguro', anime: 'Jujutsu Kaisen', queries: ['Megumi Fushiguro'] },
  { id: 'yuta', name: 'Yuta Okkotsu', anime: 'Jujutsu Kaisen', queries: ['Yuuta Okkotsu', 'Yuta Okkotsu'] },
  { id: 'geto', name: 'Suguru Geto', anime: 'Jujutsu Kaisen', queries: ['Suguru Getou', 'Suguru Geto'] },
  { id: 'toji', name: 'Toji Fushiguro', anime: 'Jujutsu Kaisen', queries: ['Touji Fushiguro', 'Toji Fushiguro'] },
  { id: 'nanami', name: 'Kento Nanami', anime: 'Jujutsu Kaisen', queries: ['Kento Nanami'] },
  { id: 'maki', name: 'Maki Zenin', anime: 'Jujutsu Kaisen', queries: ['Maki Zenin'] },
  { id: 'toge', name: 'Toge Inumaki', anime: 'Jujutsu Kaisen', queries: ['Toge Inumaki'] },
  { id: 'panda', name: 'Panda', anime: 'Jujutsu Kaisen', queries: ['Panda'] },
  { id: 'choso', name: 'Choso', anime: 'Jujutsu Kaisen', queries: ['Chousou', 'Choso'] },

  // Attack on Titan (4)
  { id: 'armin', name: 'Armin Arlert', anime: 'Attack on Titan', queries: ['Armin Arlert'] },
  { id: 'erwin', name: 'Erwin Smith', anime: 'Attack on Titan', queries: ['Erwin Smith'] },
  { id: 'hange', name: 'Hange Zoe', anime: 'Attack on Titan', queries: ['Hange Zoe'] },
  { id: 'historia', name: 'Historia Reiss', anime: 'Attack on Titan', queries: ['Historia Reiss'] }
];

const GQL = `query ($s: String) {
  Page(perPage: 6) {
    characters(search: $s) {
      id
      name { full }
      image { large }
      media(perPage: 4) { nodes { title { romaji english } } }
    }
  }
}`;

function matchesAnime(cand, anime) {
  const target = anime.toLowerCase();
  const nodes = cand.media?.nodes || [];
  return nodes.some(m => {
    const r = (m.title?.romaji || '').toLowerCase();
    const e = (m.title?.english || '').toLowerCase();
    return (r && (r.includes(target) || target.includes(r))) ||
           (e && (e.includes(target) || target.includes(e))) ||
           (target === 'demon slayer' && r.includes('kimetsu')) ||
           (target === 'attack on titan' && r.includes('shingeki'));
  });
}

async function resolveOne(item) {
  for (const q of item.queries) {
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: GQL, variables: { s: q } })
      });
      if (res.status === 429) {
        await new Promise(resolve => setTimeout(resolve, 12000));
        continue;
      }
      if (!res.ok) continue;
      const json = await res.json();
      const list = json?.data?.Page?.characters || [];
      const exact = list.find(cand => matchesAnime(cand, item.anime));
      if (exact?.image?.large) {
        return {
          id: item.id,
          name: item.name,
          anime: item.anime,
          image: exact.image.large,
          image_source: `AniList Character DB (ID: ${exact.id}, "${exact.name.full}")`,
          license: 'Public AniList API reference URL (promotional character portrait)',
          verified: true
        };
      }
    } catch (_) {}
  }
  return {
    id: item.id,
    name: item.name,
    anime: item.anime,
    image: '',
    image_source: 'unavailable',
    license: 'none',
    verified: false
  };
}

(async () => {
  const dbPath = path.join(__dirname, '..', 'data', 'character_images.json');
  const existing = fs.existsSync(dbPath) ? JSON.parse(fs.readFileSync(dbPath, 'utf8')) : [];
  const existingMap = new Map(existing.filter(x => x.verified && x.image).map(x => [x.id, x]));

  const results = [];
  for (const item of TARGETS) {
    if (existingMap.has(item.id)) {
      results.push(existingMap.get(item.id));
      continue;
    }
    const r = await resolveOne(item);
    results.push(r);
    await new Promise(resolve => setTimeout(resolve, 1400));
  }

  // Deduplicate: ensure no two characters share the same URL
  const seen = new Set();
  for (const r of results) {
    if (r.verified && r.image) {
      if (seen.has(r.image)) {
        r.image = '';
        r.verified = false;
        r.image_source = 'duplicate_removed';
      } else {
        seen.add(r.image);
      }
    }
  }

  fs.writeFileSync(dbPath, JSON.stringify(results, null, 2), 'utf8');

  // Merge verified URLs into data/avatars.json
  const avPath = path.join(__dirname, '..', 'data', 'avatars.json');
  const av = fs.existsSync(avPath) ? JSON.parse(fs.readFileSync(avPath, 'utf8')) : {};
  for (const r of results) {
    if (r.verified && r.image) av[r.id] = r.image;
  }
  fs.writeFileSync(avPath, JSON.stringify(av, null, 2), 'utf8');

  const okCount = results.filter(r => r.verified).length;
  const miss = results.filter(r => !r.verified).map(r => `${r.name} (${r.anime})`);
  console.log(`TOTAL: ${results.length} | VERIFIED: ${okCount} | UNAVAILABLE: ${miss.length}`);
  if (miss.length) console.log('MISSING:', miss.join('; '));
})();
