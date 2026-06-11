import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(__dirname, 'public');
const port = Number(process.env.PORT || 3000);
const pollIntervalMs = Number(process.env.POLL_INTERVAL_MS || 60_000);
const requestTimeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || 8_000);
const enableDemoFallback = process.env.DEMO_FALLBACK !== 'false';

const jsonHeaders = { 'content-type': 'application/json; charset=utf-8' };
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8'
};

const sourceDefinitions = [
  {
    id: 'weibo',
    name: '微博热搜',
    category: '社交媒体',
    url: 'https://api-v2.cenguigui.cn/api/juhe/hotlist.php?type=weibo',
    homepage: 'https://s.weibo.com/top/summary',
    parser: parseGenericHotList
  },
  {
    id: 'baidu',
    name: '百度热搜',
    category: '搜索引擎',
    url: 'https://api-v2.cenguigui.cn/api/juhe/hotlist.php?type=baidu',
    homepage: 'https://top.baidu.com/board?tab=realtime',
    parser: parseGenericHotList
  },
  {
    id: 'zhihu',
    name: '知乎热榜',
    category: '社区问答',
    url: 'https://api-v2.cenguigui.cn/api/juhe/hotlist.php?type=zhihu',
    homepage: 'https://www.zhihu.com/hot',
    parser: parseGenericHotList
  },
  {
    id: 'bilibili',
    name: 'B站热门',
    category: '视频内容',
    url: 'https://api-v2.cenguigui.cn/api/juhe/hotlist.php?type=bilihot',
    homepage: 'https://www.bilibili.com/v/popular/all',
    parser: parseGenericHotList
  },
  {
    id: 'douyin',
    name: '抖音热榜',
    category: '短视频',
    url: 'https://api-v2.cenguigui.cn/api/juhe/hotlist.php?type=douyin',
    homepage: 'https://www.douyin.com/hot',
    parser: parseGenericHotList
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    category: '科技资讯',
    url: 'https://hn.algolia.com/api/v1/search?tags=front_page',
    homepage: 'https://news.ycombinator.com/',
    parser: parseHackerNews
  }
];

const demoFallbackItems = [
  ['weibo', '微博热搜', '社交媒体', '公共接口暂不可用：关注订阅源健康状态', 78],
  ['baidu', '百度热搜', '搜索引擎', '可在 .env 中替换为自有热榜 API', 72],
  ['zhihu', '知乎热榜', '社区问答', '关键词命中后会在浏览器弹出提醒', 68],
  ['bilibili', 'B站热门', '视频内容', '支持按平台、类别、热度和时间筛选', 64],
  ['douyin', '抖音热榜', '短视频', 'SSE 实时推送，无需手动刷新页面', 61],
  ['hackernews', 'Hacker News', '科技资讯', '前端断线后会自动重连最新快照', 59]
];

let snapshot = {
  generatedAt: new Date().toISOString(),
  intervalMs: pollIntervalMs,
  items: enableDemoFallback ? buildDemoItems([]).map((item, index) => ({ ...item, globalRank: index + 1 })) : [],
  sources: sourceDefinitions.map(toPublicSource),
  errors: []
};

const clients = new Set();

function parseGenericHotList(payload, source) {
  const list = findList(payload);
  return list.map((entry, index) => normalizeItem(entry, index, source));
}

function parseHackerNews(payload, source) {
  const list = Array.isArray(payload?.hits) ? payload.hits : [];
  return list.map((entry, index) => normalizeItem({
    title: entry.title || entry.story_title,
    hot: entry.points,
    url: entry.url || `https://news.ycombinator.com/item?id=${entry.objectID}`,
    desc: entry.author ? `by ${entry.author}` : ''
  }, index, source));
}

function findList(payload) {
  if (Array.isArray(payload)) return payload;
  const candidates = [payload?.data, payload?.list, payload?.result, payload?.newslist, payload?.data?.list, payload?.data?.data];
  const match = candidates.find(Array.isArray);
  return match || [];
}

function normalizeItem(entry, index, source) {
  const title = String(entry.title || entry.name || entry.word || entry.keyword || entry.query || entry.hotword || '').trim();
  const url = String(entry.url || entry.link || entry.href || entry.mobileUrl || source.homepage || '').trim();
  const heatValue = entry.hot || entry.heat || entry.score || entry.index || entry.num || entry.view || entry.views || entry.value || '';
  const heat = parseHeat(heatValue, index);
  return {
    id: `${source.id}-${slug(title || index)}-${index + 1}`,
    sourceId: source.id,
    sourceName: source.name,
    category: source.category,
    rank: Number(entry.rank || entry.index || entry.sequence || index + 1),
    title: title || `未命名热点 ${index + 1}`,
    summary: String(entry.desc || entry.description || entry.excerpt || '').trim(),
    url: url || source.homepage,
    heat,
    heatLabel: heatValue ? String(heatValue) : `${heat}`,
    capturedAt: new Date().toISOString()
  };
}

function parseHeat(value, index) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  const raw = String(value || '').replace(/,/g, '').trim();
  const numeric = Number(raw.replace(/[万亿kK+\s]/g, ''));
  if (Number.isFinite(numeric) && raw) {
    if (raw.includes('亿')) return Math.round(numeric * 100_000_000);
    if (raw.includes('万')) return Math.round(numeric * 10_000);
    if (/[kK]/.test(raw)) return Math.round(numeric * 1_000);
    return Math.round(numeric);
  }
  return Math.max(1, 100 - index);
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'item';
}

async function fetchSource(source) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  const response = await fetch(source.url, {
    signal: controller.signal,
    headers: { 'user-agent': 'TrendWatch/1.0 (+https://localhost)' }
  }).finally(() => clearTimeout(timeout));
  if (!response.ok) {
    throw new Error(`${source.name} 返回 HTTP ${response.status}`);
  }
  const payload = await response.json();
  return source.parser(payload, source).filter(item => item.title).slice(0, 30);
}

async function refreshSnapshot() {
  const settled = await Promise.allSettled(sourceDefinitions.map(fetchSource));
  const errors = [];
  const items = [];

  settled.forEach((result, index) => {
    const source = sourceDefinitions[index];
    if (result.status === 'fulfilled') {
      items.push(...result.value);
      return;
    }
    errors.push({ sourceId: source.id, sourceName: source.name, message: result.reason?.message || '未知错误' });
  });

  const nextItems = items.length || !enableDemoFallback ? items : buildDemoItems(errors);
  snapshot = {
    generatedAt: new Date().toISOString(),
    intervalMs: pollIntervalMs,
    items: nextItems.sort((a, b) => b.heat - a.heat).map((item, index) => ({ ...item, globalRank: index + 1 })),
    sources: sourceDefinitions.map(toPublicSource),
    errors
  };
  broadcast('snapshot', snapshot);
}

function buildDemoItems(errors) {
  return demoFallbackItems.map(([sourceId, sourceName, category, title, heat], index) => ({
    id: `demo-${sourceId}-${index + 1}`,
    sourceId,
    sourceName,
    category,
    rank: index + 1,
    title,
    summary: errors.length ? `演示数据：${errors[0].message}` : '演示数据',
    url: sourceDefinitions.find(source => source.id === sourceId)?.homepage || '#',
    heat,
    heatLabel: `${heat}`,
    capturedAt: new Date().toISOString(),
    demo: true
  }));
}

function toPublicSource(source) {
  return {
    id: source.id,
    name: source.name,
    category: source.category,
    homepage: source.homepage
  };
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    client.write(payload);
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestedPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const safePath = normalize(requestedPath).replace(/^([.][.][\/\\])+/, '');
  const filePath = join(publicDir, safePath);
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403, jsonHeaders).end(JSON.stringify({ error: 'Forbidden' }));
    return;
  }
  const content = await readFile(filePath);
  res.writeHead(200, { 'content-type': mimeTypes[extname(filePath)] || 'application/octet-stream' });
  res.end(content);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/trends') {
    res.writeHead(200, jsonHeaders);
    res.end(JSON.stringify(snapshot));
    return;
  }
  if (url.pathname === '/api/refresh' && req.method === 'POST') {
    await refreshSnapshot();
    res.writeHead(202, jsonHeaders);
    res.end(JSON.stringify(snapshot));
    return;
  }
  if (url.pathname === '/api/sources') {
    res.writeHead(200, jsonHeaders);
    res.end(JSON.stringify(snapshot.sources));
    return;
  }
  if (url.pathname === '/events') {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no'
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  await serveStatic(req, res);
});

server.on('error', error => {
  console.error('Server error:', error);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  refreshSnapshot().catch(error => console.error('Initial refresh failed:', error));
  setInterval(refreshSnapshot, pollIntervalMs).unref();
  server.listen(port, () => {
    console.log(`TrendWatch is running at http://localhost:${port}`);
  });
}

export { findList, normalizeItem, parseHeat, refreshSnapshot, server, slug };
