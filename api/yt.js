import dns from 'node:dns/promises';
import net from 'node:net';

const INSTANCES = [
  { type: 'piped', url: 'https://pipedapi.kavin.rocks' },
  { type: 'piped', url: 'https://pipedapi.adminforge.de' },
  { type: 'invidious', url: 'https://inv.nadeko.net' },
  { type: 'invidious', url: 'https://yewtu.be' },
  { type: 'piped', url: 'https://pipedapi.tokhmi.xyz' },
  { type: 'invidious', url: 'https://invidious.nerdvpn.de' },
  { type: 'piped', url: 'https://pipedapi.moomoo.me' },
  { type: 'invidious', url: 'https://yt.artemislena.eu' },
  { type: 'piped', url: 'https://api-piped.mha.fi' },
  { type: 'invidious', url: 'https://invidious.jing.rocks' },
  { type: 'invidious', url: 'https://invidious.privacyredirect.com' },
  { type: 'invidious', url: 'https://invidious.protokolla.fi' }
];

// Feeds XML/RSS públicos oficiales de YouTube (sin API Key) agrupados por categoría
const RSS_CHANNELS_BY_CATEGORY = {
  Default: [
    'UCHnyfMqiRRG1u-2MsSQLbXA', // Veritasium
    'UCsXVk37bltHxD1rDPwtNM8Q', // Kurzgesagt
    'UCBJycsmduvYEL83R_U4JriQ', // MKBHD
    'UCYO_jab_esuFRV4b17AJtAw'  // 3Blue1Brown
  ],
  Music: [
    'UCSJ4gkVC6NrvII8umztf0Ow', // Lofi Girl
    'UC-9-kyTW8ZkZNDHQJ6FgpwQ'  // Music topic / fallback
  ],
  Gaming: [
    'UCKy1dAqELo0zrOtPkf0eTMw', // IGN
    'UCSMOQeBJ2RAnuFungnQOxLg'  // Blender Foundation
  ],
  News: [
    'UC16niRr50-MSBwiO3YDb3RA', // BBC News
    'UCLA_DiR1FfKNvjuUpBHmylQ'  // NASA
  ],
  Movies: [
    'UCSMOQeBJ2RAnuFungnQOxLg', // Blender Foundation
    'UCz97F7dMxBNOfGYu3rx8aCw'  // Sony Pictures
  ]
};

const CATEGORY_FALLBACK_QUERIES = {
  Music: 'música éxitos oficiales',
  Gaming: 'videojuegos gameplay',
  News: 'noticias actualidad hoy',
  Movies: 'tráiler oficial película'
};

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_CATEGORIES = new Set(['Default', 'Music', 'Gaming', 'News', 'Movies']);

function sendJson(res, status, payload, cacheSeconds = 120) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheSeconds > 0) {
    res.setHeader('Cache-Control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=300`);
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.end(JSON.stringify(payload));
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateIp(norm.slice(7));
    }
    return false;
  }
  return true;
}

async function isSafePublicHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  if (net.isIP(host) !== 0) return null;

  const allowlisted = INSTANCES.find((i) => i.url === parsed.origin);
  if (allowlisted) return parsed.origin;

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateIp(rec.address)) return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function extractVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (VIDEO_ID_REGEX.test(trimmed)) return trimmed;
  try {
    if (trimmed.startsWith('/watch')) {
      const u = new URL(trimmed, 'https://youtube.com');
      const v = u.searchParams.get('v');
      return v && VIDEO_ID_REGEX.test(v) ? v : null;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      const u = new URL(trimmed);
      const host = u.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') {
        const seg = u.pathname.split('/').filter(Boolean)[0];
        return seg && VIDEO_ID_REGEX.test(seg) ? seg : null;
      }
      if (
        host.endsWith('youtube.com') ||
        host.endsWith('youtube-nocookie.com') ||
        host.endsWith('yewtu.be')
      ) {
        const v = u.searchParams.get('v');
        if (v && VIDEO_ID_REGEX.test(v)) return v;
        const parts = u.pathname.split('/').filter(Boolean);
        if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
          return VIDEO_ID_REGEX.test(parts[1]) ? parts[1] : null;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function decodeXmlEntities(text) {
  if (!text) return '';
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function stripTags(html) {
  return decodeXmlEntities(String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function normalizePipedList(items) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || (item.type && item.type !== 'stream')) continue;
    const id = extractVideoId(item.url);
    if (!id) continue;
    out.push({
      id,
      title: item.title || 'Sin título',
      channel: item.uploaderName || 'Canal desconocido',
      thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: typeof item.duration === 'number' ? item.duration : 0,
      views: typeof item.views === 'number' ? item.views : -1,
      publishedMs: typeof item.uploaded === 'number' && item.uploaded > 0 ? item.uploaded : 0,
      dateText: item.uploadedDate || ''
    });
  }
  return out;
}

function pickInvidiousThumbnail(thumbnails, id) {
  if (Array.isArray(thumbnails) && thumbnails.length > 0) {
    const preferred =
      thumbnails.find((t) => t.quality === 'medium') ||
      thumbnails.find((t) => t.quality === 'hqdefault') ||
      thumbnails.find((t) => t.quality === 'high') ||
      thumbnails[0];
    if (preferred && preferred.url && !preferred.url.startsWith('/')) {
      return preferred.url;
    }
  }
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

function normalizeInvidiousList(items) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || (item.type && item.type !== 'video')) continue;
    const id = item.videoId;
    if (!id || !VIDEO_ID_REGEX.test(id)) continue;
    out.push({
      id,
      title: item.title || 'Sin título',
      channel: item.author || 'Canal desconocido',
      thumbnail: pickInvidiousThumbnail(item.videoThumbnails, id),
      duration: item.liveNow ? -1 : typeof item.lengthSeconds === 'number' ? item.lengthSeconds : 0,
      views: typeof item.viewCount === 'number' ? item.viewCount : -1,
      publishedMs: typeof item.published === 'number' && item.published > 0 ? item.published * 1000 : 0,
      dateText: item.publishedText || ''
    });
  }
  return out;
}

function normalizePipedVideo(data, videoId) {
  const related = Array.isArray(data.relatedStreams)
    ? data.relatedStreams
        .filter((r) => r && (!r.type || r.type === 'stream'))
        .map((r) => {
          const id = extractVideoId(r.url);
          if (!id || id === videoId) return null;
          return {
            id,
            title: r.title || 'Sin título',
            channel: r.uploaderName || 'Canal desconocido',
            thumbnail: r.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            duration: typeof r.duration === 'number' ? r.duration : 0,
            views: typeof r.views === 'number' ? r.views : -1,
            publishedMs: typeof r.uploaded === 'number' && r.uploaded > 0 ? r.uploaded : 0,
            dateText: r.uploadedDate || ''
          };
        })
        .filter(Boolean)
    : [];

  return {
    id: videoId,
    title: data.title || 'Video de YouTube',
    channel: data.uploader || 'Canal desconocido',
    channelAvatar: data.uploaderAvatar || '',
    subscriberCount: typeof data.uploaderSubscriberCount === 'number' ? data.uploaderSubscriberCount : -1,
    subCountText: '',
    duration: typeof data.duration === 'number' ? data.duration : 0,
    views: typeof data.views === 'number' ? data.views : -1,
    publishedDate: data.uploadDate || '',
    description: data.description || '',
    suggested: related
  };
}

function normalizeInvidiousVideo(data, videoId) {
  const related = Array.isArray(data.recommendedVideos)
    ? data.recommendedVideos
        .map((r) => {
          const id = r && r.videoId;
          if (!id || !VIDEO_ID_REGEX.test(id) || id === videoId) return null;
          return {
            id,
            title: r.title || 'Sin título',
            channel: r.author || 'Canal desconocido',
            thumbnail: pickInvidiousThumbnail(r.videoThumbnails, id),
            duration: typeof r.lengthSeconds === 'number' ? r.lengthSeconds : 0,
            views: typeof r.viewCount === 'number' ? r.viewCount : -1,
            publishedMs: 0,
            dateText: ''
          };
        })
        .filter(Boolean)
    : [];

  let avatar = '';
  if (Array.isArray(data.authorThumbnails) && data.authorThumbnails.length > 0) {
    const picked = data.authorThumbnails[data.authorThumbnails.length - 1];
    if (picked && picked.url && /^https?:\/\//i.test(picked.url)) {
      avatar = picked.url;
    }
  }

  return {
    id: videoId,
    title: data.title || 'Video de YouTube',
    channel: data.author || 'Canal desconocido',
    channelAvatar: avatar,
    subscriberCount: -1,
    subCountText: data.subCountText || '',
    duration: typeof data.lengthSeconds === 'number' ? data.lengthSeconds : 0,
    views: typeof data.viewCount === 'number' ? data.viewCount : -1,
    publishedDate:
      typeof data.published === 'number' && data.published > 0
        ? new Date(data.published * 1000).toISOString()
        : data.publishedText || '',
    description: data.description || '',
    suggested: related
  };
}

function raceSuccess(tasks) {
  return new Promise((resolve, reject) => {
    if (tasks.length === 0) {
      reject(new Error('No tasks'));
      return;
    }
    let rejections = 0;
    tasks.forEach((task) => {
      task.then(resolve).catch(() => {
        rejections += 1;
        if (rejections === tasks.length) {
          reject(new Error('Batch failed'));
        }
      });
    });
  });
}

async function fetchJsonWithTimeout(targetUrl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'LiteTube-Proxy/1.0 (+https://vercel.com)'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function queryInstances(action, params, customInstance) {
  let pool = [...INSTANCES];
  if (action === 'trending' && params.category && params.category !== 'Default') {
    pool.sort((a, b) => (a.type === 'invidious' ? -1 : 1) - (b.type === 'invidious' ? -1 : 1));
  }
  if (customInstance) {
    pool = pool.filter((i) => i.url !== customInstance.url);
    pool.unshift(customInstance);
  }

  const BATCH_SIZE = 4;
  for (let i = 0; i < pool.length; i += BATCH_SIZE) {
    const batch = pool.slice(i, i + BATCH_SIZE);
    try {
      const winner = await raceSuccess(
        batch.map(async (inst) => {
          let endpoint = '';
          if (inst.type === 'piped') {
            if (action === 'video') {
              endpoint = `${inst.url}/streams/${encodeURIComponent(params.v)}`;
            } else if (action === 'search') {
              endpoint = `${inst.url}/search?q=${encodeURIComponent(params.q)}&filter=videos`;
            } else if (params.category !== 'Default') {
              const q = CATEGORY_FALLBACK_QUERIES[params.category] || params.category;
              endpoint = `${inst.url}/search?q=${encodeURIComponent(q)}&filter=videos`;
            } else {
              endpoint = `${inst.url}/trending?region=${encodeURIComponent(params.region)}`;
            }
          } else {
            if (action === 'video') {
              endpoint = `${inst.url}/api/v1/videos/${encodeURIComponent(params.v)}`;
            } else if (action === 'search') {
              endpoint = `${inst.url}/api/v1/search?q=${encodeURIComponent(params.q)}&type=video`;
            } else {
              const typeParam =
                params.category !== 'Default' ? `&type=${encodeURIComponent(params.category)}` : '';
              endpoint = `${inst.url}/api/v1/trending?region=${encodeURIComponent(params.region)}${typeParam}`;
            }
          }

          const data = await fetchJsonWithTimeout(endpoint, 2600);
          if (action === 'video') {
            if (!data || !data.title) throw new Error('Invalid video');
            return {
              instance: inst,
              video:
                inst.type === 'piped'
                  ? normalizePipedVideo(data, params.v)
                  : normalizeInvidiousVideo(data, params.v)
            };
          }

          const items =
            inst.type === 'piped'
              ? normalizePipedList(Array.isArray(data) ? data : data && data.items)
              : normalizeInvidiousList(data);

          if (!items || items.length === 0) throw new Error('Empty items');
          return { instance: inst, items };
        })
      );
      return winner;
    } catch {
      // try next batch
    }
  }
  return null;
}

function parseYouTubeRssXml(xml) {
  if (!xml || typeof xml !== 'string') return [];
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1];
    const idMatch = block.match(/<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/);
    if (!idMatch) continue;
    const id = idMatch[1];

    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const authorMatch = block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/);
    const publishedMatch = block.match(/<published>([\s\S]*?)<\/published>/);
    const viewsMatch = block.match(/<media:statistics\s+views="(\d+)"/);
    const thumbMatch = block.match(/<media:thumbnail\s+url="([^"]+)"/);

    const publishedStr = publishedMatch ? publishedMatch[1].trim() : '';
    const publishedMs = publishedStr ? Date.parse(publishedStr) || 0 : 0;

    entries.push({
      id,
      title: titleMatch ? stripTags(titleMatch[1]) : 'Video de YouTube',
      channel: authorMatch ? stripTags(authorMatch[1]) : 'YouTube',
      thumbnail: thumbMatch ? decodeXmlEntities(thumbMatch[1]) : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: 0,
      views: viewsMatch ? parseInt(viewsMatch[1], 10) : -1,
      publishedMs,
      dateText: ''
    });
  }
  return entries;
}

async function fetchYouTubeRssFeeds(category = 'Default') {
  const channels = RSS_CHANNELS_BY_CATEGORY[category] || RSS_CHANNELS_BY_CATEGORY.Default;
  const results = await Promise.allSettled(
    channels.map(async (channelId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': 'LiteTube-Proxy/1.0' }
          }
        );
        if (!res.ok) return [];
        const xml = await res.text();
        return parseYouTubeRssXml(xml);
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const seen = new Set();
  const merged = [];
  for (const r of results) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      for (const item of r.value) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
  }

  merged.sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
  return merged;
}

async function fetchYouTubeOEmbed(videoId) {
  const target = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`
  )}&format=json`;
  const data = await fetchJsonWithTimeout(target, 3000);
  if (!data || !data.title) return null;
  return {
    id: videoId,
    title: data.title,
    channel: data.author_name || 'YouTube',
    thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Método no permitido' }, 0);
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const action = parsedUrl.searchParams.get('action') || 'trending';
  const rawRegion = (parsedUrl.searchParams.get('region') || 'ES').toUpperCase();
  const region = /^[A-Z]{2}$/.test(rawRegion) ? rawRegion : 'ES';
  const rawCategory = parsedUrl.searchParams.get('category') || 'Default';
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Default';
  const q = (parsedUrl.searchParams.get('q') || '').trim().slice(0, 200);
  const rawV = parsedUrl.searchParams.get('v') || '';
  const v = extractVideoId(rawV);

  let customInstance = null;
  const rawInstanceUrl = parsedUrl.searchParams.get('instance');
  const rawInstanceType = parsedUrl.searchParams.get('instanceType');
  if (rawInstanceUrl && (rawInstanceType === 'piped' || rawInstanceType === 'invidious')) {
    const safeOrigin = await isSafePublicHttpsUrl(rawInstanceUrl);
    if (safeOrigin) {
      customInstance = { type: rawInstanceType, url: safeOrigin };
    }
  }

  try {
    if (action === 'video') {
      if (!v) {
        sendJson(res, 400, { error: 'Parámetro v inválido' }, 0);
        return;
      }

      const live = await queryInstances('video', { v }, customInstance);
      if (live && live.video) {
        sendJson(res, 200, {
          source: 'proxy',
          provider: live.instance.url.replace(/^https?:\/\//, ''),
          video: live.video
        });
        return;
      }

      // Respaldo ultrarrápido vía YouTube oEmbed + feeds XML/RSS públicos
      const [oembed, rssItems] = await Promise.all([
        fetchYouTubeOEmbed(v).catch(() => null),
        fetchYouTubeRssFeeds('Default').catch(() => [])
      ]);

      const suggested = rssItems.filter((item) => item.id !== v).slice(0, 16);
      if (oembed) {
        sendJson(res, 200, {
          source: 'oembed',
          provider: 'youtube-oembed',
          video: {
            id: v,
            title: oembed.title,
            channel: oembed.channel,
            channelAvatar: '',
            subscriberCount: -1,
            subCountText: '',
            duration: 0,
            views: -1,
            publishedDate: '',
            description:
              'Información obtenida mediante el servicio público oEmbed de YouTube. Reproducción privada activa vía youtube-nocookie.com.',
            suggested
          }
        });
        return;
      }

      sendJson(res, 502, { error: 'No se pudieron obtener metadatos del video', suggested }, 0);
      return;
    }

    if (action === 'search') {
      if (!q) {
        sendJson(res, 400, { error: 'Parámetro q requerido' }, 0);
        return;
      }

      const live = await queryInstances('search', { q }, customInstance);
      if (live && live.items) {
        sendJson(res, 200, {
          source: 'proxy',
          provider: live.instance.url.replace(/^https?:\/\//, ''),
          items: live.items
        });
        return;
      }

      const directId = extractVideoId(q);
      if (directId) {
        const oembed = await fetchYouTubeOEmbed(directId).catch(() => null);
        if (oembed) {
          sendJson(res, 200, {
            source: 'oembed',
            provider: 'youtube-oembed',
            items: [
              {
                ...oembed,
                duration: 0,
                views: -1,
                publishedMs: 0,
                dateText: 'Enlace directo'
              }
            ]
          });
          return;
        }
      }

      // Respaldo con feeds RSS públicos filtrados por consulta
      const rssItems = await fetchYouTubeRssFeeds('Default').catch(() => []);
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const matched = rssItems.filter((item) => {
        const hay = `${item.title} ${item.channel}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      });

      if (matched.length > 0 || rssItems.length > 0) {
        sendJson(res, 200, {
          source: 'rss',
          provider: 'youtube-rss',
          filtered: matched.length > 0,
          items: (matched.length > 0 ? matched : rssItems).slice(0, 20)
        });
        return;
      }

      sendJson(res, 502, { error: 'Sin resultados disponibles en el servidor' }, 0);
      return;
    }

    // action === 'trending'
    const live = await queryInstances('trending', { region, category }, customInstance);
    if (live && live.items) {
      sendJson(res, 200, {
        source: 'proxy',
        provider: live.instance.url.replace(/^https?:\/\//, ''),
        items: live.items
      });
      return;
    }

    const rssItems = await fetchYouTubeRssFeeds(category).catch(() => []);
    if (rssItems.length > 0) {
      sendJson(res, 200, {
        source: 'rss',
        provider: 'youtube-rss',
        items: rssItems.slice(0, 24)
      });
      return;
    }

    sendJson(res, 502, { error: 'No se pudo obtener el catálogo remoto' }, 0);
  } catch {
    sendJson(res, 500, { error: 'Error interno en el proxy de LiteTube' }, 0);
  }
}
