'use strict';
/**
 * MOG Desktop - Yerel dosya analiz motoru.
 * Hiçbir veri dışarı gönderilmez; tüm analiz bu süreçte, yerel disk üzerinde yapılır.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const EXT = {
  image: 'jpg jpeg png gif bmp webp svg ico tif tiff heic avif psd ai raw cr2 nef'.split(' '),
  video: 'mp4 mkv avi mov wmv flv webm m4v mpg mpeg 3gp'.split(' '),
  audio: 'mp3 wav flac aac ogg m4a wma opus mid'.split(' '),
  doc: 'doc docx pdf txt rtf odt xls xlsx csv ppt pptx md epub odp ods pages numbers one vsdx'.split(' '),
  archive: 'zip rar 7z tar gz tgz bz2 xz iso cab wpress'.split(' '),
  code: 'js jsx ts tsx php html htm css scss json py java cs cpp c h hpp sql sh bat cmd ps1 xml yml yaml vue go rs rb kt swift lua'.split(' '),
  installer: ['msi', 'msix', 'appx'],
  shortcut: ['lnk', 'url', 'appref-ms'],
};
const TEXT_EXT = new Set(['txt', 'md', 'json', 'html', 'htm', 'php', 'js', 'ts', 'jsx', 'tsx', 'css', 'csv', 'xml', 'yml', 'yaml', 'ini', 'cfg', 'log', 'sql', 'py', 'bat', 'cmd', 'ps1', 'sh', 'url', 'vue', 'rtf']);
const SKIP_NAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);

const BUILTIN_CATEGORIES = [
  { id: 'wordpress', name: 'WordPress', color: '#3b82f6', icon: 'globe' },
  { id: 'web', name: 'Web Projeleri', color: '#06b6d4', icon: 'layout' },
  { id: 'mogstats', name: 'MOG STATS', color: '#f59e0b', icon: 'chart' },
  { id: 'code', name: 'Yazılım & Kod', color: '#8b5cf6', icon: 'code' },
  { id: 'games', name: 'Oyunlar', color: '#ef4444', icon: 'gamepad' },
  { id: 'documents', name: 'Belgeler', color: '#38bdf8', icon: 'file' },
  { id: 'images', name: 'Görseller', color: '#22c55e', icon: 'image' },
  { id: 'videos', name: 'Videolar', color: '#ec4899', icon: 'video' },
  { id: 'audio', name: 'Müzik & Ses', color: '#a855f7', icon: 'music' },
  { id: 'archives', name: 'Arşivler', color: '#eab308', icon: 'archive' },
  { id: 'installers', name: 'Kurulum Dosyaları', color: '#14b8a6', icon: 'download' },
  { id: 'apps', name: 'Uygulamalar & Kısayollar', color: '#60a5fa', icon: 'app' },
  { id: 'folders', name: 'Klasörler', color: '#f97316', icon: 'folder' },
  { id: 'other', name: 'Diğer', color: '#94a3b8', icon: 'more' },
];

const RX = {
  wordpress: /wordpress|\bwp[-_ ]?(content|admin|includes|theme|plugin|config|site)\b|\bwp[-_ ]|elementor|woocommerce|\.wpress$|wp-?engine|duplicator|updraft/i,
  mog: /mog[\s_\-.]*stats?|mogstat/i,
  web: /\b(site|web|website|landing|portfolio|frontend|html|css|template|tema|theme|vite|react|nextjs|next\.js|vue|svelte|tailwind|bootstrap)\b/i,
  game: /\b(steam|epic ?games|minecraft|valorant|fortnite|gta|cs2|csgo|counter[- ]?strike|roblox|riot|battle\.?net|ubisoft|uplay|origin|gog|fifa|ea ?sports|fc ?2\d|league of legends|pubg|apex|cyberpunk|witcher|skyrim|elden|oyun|game|knight online|metin2|mount ?& ?blade|rust|dota|warzone|call of duty|cod)\b/i,
  gamePath: /steamapps|epic games|riot games|\\games\\|\/games\/|ubisoft|battle\.net|gog galaxy|xboxgames|origin games|ea games/i,
  installer: /(setup|install|installer|kurulum|update)[-_. ]|[-_. ](setup|installer|x64|x86|win64)\b/i,
  wpContent: /wp-config\.php|wp-content|wp-includes|wp-admin|wp-load\.php/i,
  wpText: /Theme Name:|Plugin Name:|add_action\s*\(|wp_enqueue|\$wpdb|WordPress/,
  mogText: /mog[\s_\-.]*stats?/i,
  gameText: /steam:\/\/|com\.epicgames|riotclient|launcher|rungameid/i,
};

const WEB_DEPS = /^(react|react-dom|vue|svelte|next|nuxt|vite|@angular\/core|astro|tailwindcss|bootstrap|jquery|gatsby|remix|solid-js|webpack)$/;

/* ---------------------------- yardımcılar ---------------------------- */
const extOf = (n) => {
  const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1).toLowerCase() : '';
};
const baseOf = (n, isDir) => (isDir ? n : n.replace(/\.[^.]+$/, ''));
const typeOfExt = (e) => {
  for (const k of Object.keys(EXT)) if (EXT[k].includes(e)) return k;
  return null;
};

async function safeReaddir(dir, limit = 400) {
  try {
    const list = await fsp.readdir(dir, { withFileTypes: true });
    return list.slice(0, limit);
  } catch {
    return [];
  }
}

async function readHead(file, bytes = 8192) {
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await fh.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } catch {
    return null;
  } finally {
    if (fh) await fh.close().catch(() => {});
  }
}

/** ZIP dosyasının içindeki dosya adlarını (merkezi dizin) okur - içeriği açmaz. */
async function zipEntries(file, size) {
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const tail = Math.min(size, 70000);
    const buf = Buffer.alloc(tail);
    await fh.read(buf, 0, tail, size - tail);
    let eocd = -1;
    for (let i = tail - 22; i >= 0; i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) return [];
    const total = buf.readUInt16LE(eocd + 10);
    const cdSize = buf.readUInt32LE(eocd + 12);
    const cdOff = buf.readUInt32LE(eocd + 16);
    if (cdSize > 8 * 1024 * 1024 || cdOff + cdSize > size) return [];
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOff);
    const names = [];
    let p = 0;
    for (let n = 0; n < Math.min(total, 3000) && p + 46 <= cdSize; n++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break;
      const nl = cd.readUInt16LE(p + 28);
      const el = cd.readUInt16LE(p + 30);
      const cl = cd.readUInt16LE(p + 32);
      names.push(cd.toString('utf8', p + 46, p + 46 + nl));
      p += 46 + nl + el + cl;
    }
    return names;
  } catch {
    return [];
  } finally {
    if (fh) await fh.close().catch(() => {});
  }
}

/* ------------------------- sürüm / proje ailesi ------------------------- */
const NOISE = new Set(['final', 'last', 'son', 'yeni', 'new', 'old', 'eski', 'backup', 'yedek', 'copy', 'kopya', 'kopyası', 'bak', 'release', 'beta', 'alpha', 'stable', 'dev', 'prod', 'draft', 'taslak', 'v', 'ver', 'version', 'sürüm', 'surum', 'rev', 'build', 'x64', 'x86', 'win64', 'portable', 'fixed', 'düzeltilmiş', 'edit', 'edited', 'export']);
const VERSION_RX = /(v(?:er(?:sion)?)?[\s._-]?\d+(?:\.\d+)*[a-z]?|(?<![\d.])\d+\.\d+(?:\.\d+)*|(?<!\d)(?:19|20)\d{2}[-_.]?\d{2}[-_.]?\d{2}(?!\d)|\((\d+)\)|(?<![a-z0-9])(?:final|son|yedek|backup|beta|kopya|copy)(?![a-z0-9])|[-_ ]\d{1,3}$)/i;

function familyKey(base) {
  const toks = base
    .toLowerCase()
    .split(/[\s_\-.()[\]]+/u)
    .filter(Boolean);
  const kept = toks.filter((t) => !(/^v?\d+[a-z]?$/.test(t) || /^(v|ver|version|sürüm|rev|build)\d+$/.test(t) || NOISE.has(t) || /^rc\d*$/.test(t)));
  return (kept.length ? kept : toks).join(' ').trim();
}
function versionLabel(base, mtime) {
  const m = base.match(VERSION_RX);
  if (m) {
    const s = m[0].replace(/[()\s_-]+/g, ' ').trim();
    return s.length > 14 ? s.slice(0, 14) : s;
  }
  return new Date(mtime).toLocaleDateString('tr-TR');
}

/* ----------------------------- klasör analizi ----------------------------- */
async function peekDir(dir, depth = 2, acc) {
  acc = acc || { files: 0, dirs: 0, exts: {}, names: new Set(), pkg: null, text: '', truncated: false };
  const list = await safeReaddir(dir, depth === 2 ? 300 : 120);
  for (const e of list) {
    const lower = e.name.toLowerCase();
    acc.names.add(lower);
    if (e.isDirectory()) {
      acc.dirs++;
      if (depth > 1 && !['node_modules', '.git', 'vendor', 'dist', 'build', '__pycache__'].includes(lower) && acc.dirs < 40) {
        await peekDir(path.join(dir, e.name), depth - 1, acc);
      }
    } else {
      acc.files++;
      const x = extOf(lower);
      if (x) acc.exts[x] = (acc.exts[x] || 0) + 1;
      if (lower === 'package.json' && !acc.pkg) {
        try {
          const raw = await fsp.readFile(path.join(dir, e.name), 'utf8');
          if (raw.length < 200000) acc.pkg = JSON.parse(raw);
        } catch {}
      }
      if ((lower === 'readme.md' || lower === 'readme.txt' || lower === 'style.css') && acc.text.length < 4000) {
        const h = await readHead(path.join(dir, e.name), 2048);
        if (h) acc.text += '\n' + h.toString('utf8');
      }
    }
  }
  return acc;
}

/* ------------------------------ sınıflandırma ------------------------------ */
function makeScorer() {
  const s = {};
  const reasons = {};
  const raw = {};
  const tags = new Set();
  return {
    add(cat, score, why, tag) {
      s[cat] = (s[cat] || 0) + score;
      const r = (raw[cat] = raw[cat] || { score: 0, why: '' });
      r.score += score;
      if (why) {
        (reasons[cat] = reasons[cat] || []).push(why);
        if (!r.why) r.why = why;
      }
      if (tag) tags.add(tag);
    },
    dump: () => raw,
    tagList: () => [...tags],
    result(fallback) {
      let best = fallback,
        bs = 0;
      for (const k of Object.keys(s)) if (s[k] > bs) (best = k), (bs = s[k]);
      return { category: best, score: bs, reasons: reasons[best] || [], tags: [...tags] };
    },
  };
}

function finish(out, sc) {
  out.tags = [...new Set([...(out.tags || []), ...sc.tagList()])];
  return { ...out, scores: sc.dump() };
}

function classifyText(sc, text, source) {
  if (!text) return;
  if (RX.mogText.test(text)) sc.add('mogstats', 7, `${source}: "MOG STATS" ifadesi bulundu`, 'mog-stats');
  if (RX.wpText.test(text)) sc.add('wordpress', 6, `${source}: WordPress kodu/başlığı bulundu`, 'wordpress');
  if (RX.gameText.test(text)) sc.add('games', 4, `${source}: oyun başlatıcı bağlantısı`, 'oyun');
}

function applyCustomRules(sc, entry, rules, text) {
  for (const r of rules || []) {
    if (!r || !r.value || r.enabled === false) continue;
    const v = String(r.value).toLowerCase();
    let hit = false;
    if (r.kind === 'ext') hit = !entry.isDir && v.replace('.', '') === entry.ext;
    else if (r.kind === 'name') hit = entry.name.toLowerCase().includes(v);
    else if (r.kind === 'content') hit = !!text && text.toLowerCase().includes(v);
    if (hit) sc.add(r.categoryId, 12, `Özel kural: ${r.kind === 'ext' ? 'uzantı' : r.kind === 'name' ? 'ad' : 'içerik'} "${r.value}"`);
  }
}

function createAnalyzer({ readLink } = {}) {
  const cache = new Map(); // path -> {sig, data}

  async function analyzeEntry(dirent, base, settings) {
    const full = path.join(base.dir, dirent.name);
    let st;
    try {
      st = await fsp.stat(full);
    } catch {
      return null;
    }
    const isDir = st.isDirectory();
    const ext = isDir ? '' : extOf(dirent.name);
    const sig = `${st.mtimeMs}|${st.size}|${settings.contentAnalysis !== false}`;
    let deep = cache.get(full);
    if (!deep || deep.sig !== sig) {
      deep = { sig, data: await deepAnalyze(full, dirent.name, isDir, ext, st, settings) };
      cache.set(full, deep);
    }
    const d = deep.data;
    const entry = {
      id: full,
      path: full,
      name: dirent.name,
      base: baseOf(dirent.name, isDir),
      ext,
      isDir,
      size: isDir ? 0 : st.size,
      mtime: st.mtimeMs,
      target: d.target,
      public: !!base.public,
      snippet: d.snippet,
      kind: d.kind,
      tags: d.tags,
    };
    // Özel kurallar her taramada yeniden uygulanır (önbelleğe bağlı değil)
    const sc = makeScorer();
    for (const k of Object.keys(d.scores)) sc.add(k, d.scores[k].score, d.scores[k].why);
    applyCustomRules(sc, entry, settings.rules, d.text);
    const res = sc.result(d.fallback);
    entry.autoCategory = res.category;
    entry.score = res.score;
    entry.reasons = res.reasons.length ? res.reasons : [d.fallbackReason];
    entry.tags = [...new Set([...(d.tags || []), ...res.tags])];
    return entry;
  }

  async function deepAnalyze(full, name, isDir, ext, st, settings) {
    const sc = makeScorer();
    const content = settings.contentAnalysis !== false;
    const out = { tags: [], text: '', snippet: '', kind: 'file', target: undefined, fallback: 'other', fallbackReason: 'Tanınan bir desen bulunamadı' };
    const lname = name.toLowerCase();

    // --- Ad tabanlı sinyaller
    if (RX.wordpress.test(name)) sc.add('wordpress', 5, 'Dosya adı WordPress ile ilgili', 'wordpress');
    if (RX.mog.test(name)) sc.add('mogstats', 9, 'Ad "MOG STATS" içeriyor', 'mog-stats');
    if (RX.game.test(name)) sc.add('games', 4, 'Ad oyun/oyun platformu ile eşleşti', 'oyun');
    if (RX.web.test(name) && !isDir) sc.add('web', 2, 'Ad web projesi sözcükleri içeriyor');

    if (isDir) {
      out.kind = 'folder';
      out.fallback = 'folders';
      out.fallbackReason = 'Genel klasör';
      if (RX.web.test(name)) sc.add('web', 3, 'Klasör adı web projesi sözcükleri içeriyor');
      if (content) {
        const p = await peekDir(full, 2);
        const names = [...p.names].join('\n');
        if (RX.wpContent.test(names)) sc.add('wordpress', 12, 'wp-config / wp-content yapısı bulundu', 'wordpress');
        if (p.names.has('style.css') && /Theme Name:/.test(p.text)) sc.add('wordpress', 8, 'WordPress tema başlığı bulundu', 'wp-tema');
        if (p.pkg) {
          const deps = Object.keys({ ...(p.pkg.dependencies || {}), ...(p.pkg.devDependencies || {}) });
          const pname = String(p.pkg.name || '');
          if (RX.mog.test(pname) || RX.mog.test(p.pkg.description || '')) sc.add('mogstats', 10, 'package.json adı MOG STATS', 'mog-stats');
          if (deps.some((d) => WEB_DEPS.test(d))) sc.add('web', 9, `package.json: web paketleri (${deps.filter((d) => WEB_DEPS.test(d)).slice(0, 3).join(', ')})`, 'node');
          else sc.add('code', 6, 'package.json bulundu', 'node');
          if (pname) out.snippet = `${pname}${p.pkg.version ? ' v' + p.pkg.version : ''}${p.pkg.description ? ' — ' + String(p.pkg.description).slice(0, 80) : ''}`;
        }
        if (p.names.has('index.html') || p.names.has('vite.config.ts') || p.names.has('vite.config.js') || p.names.has('next.config.js')) sc.add('web', 6, 'index.html / vite yapılandırması bulundu', 'html');
        if (p.names.has('.git') || [...p.names].some((n) => /\.(sln|csproj)$/.test(n)) || ['pom.xml', 'cargo.toml', 'go.mod', 'requirements.txt', 'composer.json', 'pyproject.toml'].some((n) => p.names.has(n))) sc.add('code', 4, 'Yazılım proje dosyaları (.git/.sln/…) bulundu');
        if (p.names.has('unityplayer.dll') || p.names.has('steam_api.dll') || p.names.has('steam_api64.dll') || [...p.names].some((n) => /_data$/.test(n) && p.names.has('unityplayer.dll')) || p.names.has('engine') && p.names.has('binaries')) sc.add('games', 10, 'Oyun motoru/Steam dosyaları bulundu', 'oyun');
        if (RX.mogText.test(p.text)) sc.add('mogstats', 6, 'README içinde MOG STATS geçiyor', 'mog-stats');
        // Baskın içerik türü
        const total = p.files || 1;
        const counts = {};
        for (const [x, n] of Object.entries(p.exts)) {
          const t = typeOfExt(x);
          if (t) counts[t] = (counts[t] || 0) + n;
        }
        const map = { image: 'images', video: 'videos', audio: 'audio', doc: 'documents', archive: 'archives' };
        for (const [t, n] of Object.entries(counts)) {
          if (map[t] && n / total >= 0.6 && n >= 3) sc.add(map[t], 4, `İçeriğin %${Math.round((n / total) * 100)}'i ${map[t] === 'images' ? 'görsel' : map[t] === 'videos' ? 'video' : map[t] === 'audio' ? 'ses' : map[t] === 'documents' ? 'belge' : 'arşiv'}`);
        }
        const webish = (p.exts.html || 0) + (p.exts.css || 0) + (p.exts.js || 0);
        if (webish >= 3 && webish / total > 0.3) sc.add('web', 3, 'Çoğunlukla HTML/CSS/JS dosyaları');
        if ((p.exts.php || 0) >= 3 && !RX.wpContent.test(names)) sc.add('web', 3, 'PHP projesi');
        out.tags.push(`${p.files}+ dosya`);
      }
      return finish(out, sc);
    }

    // --- Dosyalar
    const type = typeOfExt(ext);
    if (ext === 'lnk' || ext === 'url' || ext === 'appref-ms') {
      out.kind = 'shortcut';
      let target = '';
      try {
        if (ext === 'lnk' && readLink) target = (readLink(full) || {}).target || '';
        else if (ext === 'url') {
          const h = await readHead(full, 2048);
          const m = h && h.toString('utf8').match(/^URL=(.+)$/m);
          target = m ? m[1].trim() : '';
        }
      } catch {}
      out.target = target;
      out.fallback = 'apps';
      out.fallbackReason = 'Kısayol / uygulama';
      if (target) {
        out.snippet = target;
        if (RX.gamePath.test(target) || /^steam:|epicgames|riotclient/i.test(target)) sc.add('games', 9, 'Kısayol hedefi bir oyun kütüphanesinde', 'oyun');
        if (RX.mog.test(target)) sc.add('mogstats', 8, 'Kısayol hedefi MOG STATS', 'mog-stats');
        if (/^https?:\/\//i.test(target)) {
          sc.add('web', 3, 'Web bağlantısı', 'bağlantı');
          if (/wp-admin|wordpress/i.test(target)) sc.add('wordpress', 6, 'WordPress yönetim bağlantısı', 'wordpress');
        }
      }
      return finish(out, sc);
    }
    if (ext === 'exe') {
      out.kind = 'app';
      out.fallback = 'apps';
      out.fallbackReason = 'Çalıştırılabilir uygulama';
      if (RX.installer.test(name) || /^(setup|install)/i.test(name)) sc.add('installers', 8, 'Kurulum dosyası adı (setup/install)', 'kurulum');
      return finish(out, sc);
    }
    if (type === 'installer') sc.add('installers', 9, 'Windows kurulum paketi', 'kurulum');
    if (type === 'image') sc.add('images', 6, `.${ext} görsel dosyası`);
    else if (type === 'video') sc.add('videos', 6, `.${ext} video dosyası`);
    else if (type === 'audio') sc.add('audio', 6, `.${ext} ses dosyası`);
    else if (type === 'doc') sc.add('documents', 5, `.${ext} belge dosyası`);
    else if (type === 'code') sc.add('code', 3, `.${ext} kod dosyası`);
    if (['html', 'htm', 'css', 'scss', 'vue'].includes(ext)) sc.add('web', 5, `.${ext} web dosyası`, 'html');
    if (ext === 'php') sc.add('web', 3, 'PHP dosyası');
    if (ext === 'wpress') sc.add('wordpress', 12, 'All-in-One WP Migration yedeği', 'wordpress');
    if (ext === 'sql' && /wp[-_]|wordpress/i.test(name)) sc.add('wordpress', 5, 'WordPress veritabanı dökümü');
    if (type === 'archive') {
      out.kind = 'archive';
      sc.add('archives', 4, `.${ext} arşivi`);
      if (RX.installer.test(name)) sc.add('installers', 2, 'Kurulum arşivi adı');
      if (content && ext === 'zip' && st.size > 22) {
        const entries = await zipEntries(full, st.size);
        if (entries.length) {
          const joined = entries.join('\n');
          out.tags.push(`${entries.length} dosya`);
          if (RX.wpContent.test(joined)) sc.add('wordpress', 10, 'Arşiv içinde wp-content / wp-config bulundu', 'wordpress');
          if (/(^|\/)package\.json$/m.test(joined) && /vite\.config|src\/|index\.html/.test(joined)) sc.add('web', 7, 'Arşiv içinde web projesi (package.json, src/)', 'node');
          else if (/(^|\/)index\.html$/m.test(joined)) sc.add('web', 6, 'Arşiv içinde index.html bulundu', 'html');
          if (RX.mog.test(joined)) sc.add('mogstats', 8, 'Arşiv içinde MOG STATS dosyaları', 'mog-stats');
          if (/UnityPlayer\.dll|steam_api|\.pak$/m.test(joined)) sc.add('games', 7, 'Arşiv içinde oyun dosyaları', 'oyun');
        }
      }
      out.fallback = 'archives';
    }
    out.fallback = out.fallback !== 'other' ? out.fallback : type === 'code' ? 'code' : 'other';

    // --- Okunabilir içerik analizi (yalnızca yerel, küçük metin dosyaları)
    if (content && TEXT_EXT.has(ext) && st.size > 0 && st.size < 600 * 1024) {
      const h = await readHead(full, 8192);
      if (h) {
        const t = h.toString('utf8').replace(/\u0000/g, '');
        out.text = t;
        classifyText(sc, t, 'İçerik');
        if (ext === 'json' && /"name"\s*:\s*"[^"]*mog[\s_-]*stats/i.test(t)) sc.add('mogstats', 6, 'JSON içinde proje adı MOG STATS', 'mog-stats');
        if (['txt', 'md', 'rtf', 'html', 'htm', 'csv'].includes(ext)) {
          out.snippet = t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        }
      }
    }
    if (type === 'doc' || type === 'code') out.fallbackReason = `.${ext} dosyası`;
    return finish(out, sc);
  }

  /* --------------------------------- tarama --------------------------------- */
  async function scan({ dirs, settings }) {
    const seen = new Set();
    const bases = [];
    for (const d of dirs) bases.push({ dir: d.dir, public: d.public });
    const jobs = [];
    const ignore = (settings.ignoredPatterns || []).map((p) => String(p).toLowerCase()).filter(Boolean);
    for (const b of bases) {
      const list = await safeReaddir(b.dir, 3000);
      for (const e of list) {
        const ln = e.name.toLowerCase();
        if (SKIP_NAMES.has(ln) || seen.has(ln)) continue;
        if (ignore.some((p) => ln.includes(p))) continue;
        seen.add(ln);
        jobs.push([e, b]);
      }
    }
    const items = [];
    let idx = 0;
    const worker = async () => {
      while (idx < jobs.length) {
        const [e, b] = jobs[idx++];
        const it = await analyzeEntry(e, b, settings).catch(() => null);
        if (it) items.push(it);
        // CPU'yu rahat bırak
        if (idx % 20 === 0) await new Promise((r) => setImmediate(r));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    // Bellek: artık olmayan yolları önbellekten at
    const alive = new Set(items.map((i) => i.path));
    for (const k of cache.keys()) if (!alive.has(k)) cache.delete(k);

    items.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    const families = buildFamilies(items);
    const duplicates = await findDuplicates(items);
    return { items, families, duplicates };
  }

  return { scan };
}

/* ---------------------- aile (sürüm) ve çift dosya tespiti ---------------------- */
const WEAK = new Set(['archives', 'other', 'folders', 'apps', 'code', 'installers']);

function buildFamilies(items) {
  const groups = new Map();
  for (const it of items) {
    if (it.kind === 'shortcut' && !it.isDir) continue;
    const key = familyKey(it.base);
    if (key.length < 3) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const families = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    // kısayolları aileye kat (aynı ad)
    const strongest = list.slice().sort((a, b) => b.score - a.score)[0];
    const id = 'fam:' + key;
    const withShortcuts = list;
    for (const it of withShortcuts) {
      it.familyId = id;
      it.version = versionLabel(it.base, it.mtime);
      if (strongest.score >= 6 && it.score < 6 && WEAK.has(it.autoCategory) && !WEAK.has(strongest.autoCategory)) {
        it.autoCategory = strongest.autoCategory;
        it.reasons = [`Aynı proje ailesi: "${strongest.name}" ile ilişkili`, ...it.reasons.slice(0, 1)];
        it.tags = [...new Set([...it.tags, 'aile'])];
      }
    }
    families.push({
      id,
      name: strongest.base.replace(/[\s_-]*(v?\d+(\.\d+)*|final|son|yedek|backup|copy|kopya)[\s_-]*$/i, '') || strongest.base,
      key,
      categoryId: strongest.autoCategory,
      members: withShortcuts.sort((a, b) => b.mtime - a.mtime).map((m) => m.id),
    });
  }
  return families.sort((a, b) => b.members.length - a.members.length);
}

async function quickHash(file, size) {
  let fh;
  try {
    fh = await fsp.open(file, 'r');
    const h = crypto.createHash('sha1');
    const chunk = Buffer.alloc(Math.min(size, 131072));
    let r = await fh.read(chunk, 0, chunk.length, 0);
    h.update(chunk.subarray(0, r.bytesRead));
    if (size > 262144) {
      r = await fh.read(chunk, 0, chunk.length, size - chunk.length);
      h.update(chunk.subarray(0, r.bytesRead));
    }
    return h.digest('hex');
  } catch {
    return null;
  } finally {
    if (fh) await fh.close().catch(() => {});
  }
}

async function findDuplicates(items) {
  const bySize = new Map();
  for (const it of items) {
    if (it.isDir || it.size < 1 || it.kind === 'shortcut') continue;
    const k = it.size + ':' + it.ext;
    if (!bySize.has(k)) bySize.set(k, []);
    bySize.get(k).push(it);
  }
  const out = [];
  for (const [k, list] of bySize) {
    if (list.length < 2) continue;
    const byHash = new Map();
    for (const it of list) {
      const h = await quickHash(it.path, it.size);
      if (!h) continue;
      if (!byHash.has(h)) byHash.set(h, []);
      byHash.get(h).push(it);
    }
    for (const [h, g] of byHash) {
      if (g.length > 1) out.push({ id: 'dup:' + h.slice(0, 10) + k, size: g[0].size, items: g.map((x) => x.id) });
    }
  }
  return out;
}

module.exports = { createAnalyzer, BUILTIN_CATEGORIES, familyKey, versionLabel };
