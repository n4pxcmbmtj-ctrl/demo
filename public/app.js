const state = {
  items: [],
  sources: [],
  selectedSources: new Set(),
  query: '',
  watchWords: new Set(JSON.parse(localStorage.getItem('watchWords') || '[]')),
  notifiedIds: new Set()
};

const elements = {
  connection: document.querySelector('#connection'),
  refreshBtn: document.querySelector('#refreshBtn'),
  notifyBtn: document.querySelector('#notifyBtn'),
  searchInput: document.querySelector('#searchInput'),
  watchInput: document.querySelector('#watchInput'),
  sourceFilters: document.querySelector('#sourceFilters'),
  totalCount: document.querySelector('#totalCount'),
  sourceCount: document.querySelector('#sourceCount'),
  lastUpdated: document.querySelector('#lastUpdated'),
  errorBanner: document.querySelector('#errorBanner'),
  topTitle: document.querySelector('#topTitle'),
  topMeta: document.querySelector('#topMeta'),
  topLink: document.querySelector('#topLink'),
  trendList: document.querySelector('#trendList'),
  template: document.querySelector('#trendCardTemplate')
};

elements.watchInput.value = [...state.watchWords].join(', ');
elements.searchInput.addEventListener('input', event => {
  state.query = event.target.value.trim().toLowerCase();
  render();
});
elements.watchInput.addEventListener('change', event => {
  state.watchWords = new Set(event.target.value.split(/[,，]/).map(word => word.trim()).filter(Boolean));
  localStorage.setItem('watchWords', JSON.stringify([...state.watchWords]));
  notifyMatches(getVisibleItems());
});
elements.refreshBtn.addEventListener('click', async () => {
  elements.refreshBtn.disabled = true;
  await fetch('/api/refresh', { method: 'POST' });
  elements.refreshBtn.disabled = false;
});
elements.notifyBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  await Notification.requestPermission();
  notifyMatches(getVisibleItems());
});

connectEvents();
loadInitialSnapshot();

async function loadInitialSnapshot() {
  const response = await fetch('/api/trends');
  const data = await response.json();
  applySnapshot(data);
}

function connectEvents() {
  const eventSource = new EventSource('/events');
  eventSource.addEventListener('open', () => setConnection(true));
  eventSource.addEventListener('error', () => setConnection(false));
  eventSource.addEventListener('snapshot', event => applySnapshot(JSON.parse(event.data)));
}

function applySnapshot(snapshot) {
  state.items = snapshot.items || [];
  state.sources = snapshot.sources || [];
  if (!state.selectedSources.size) {
    state.sources.forEach(source => state.selectedSources.add(source.id));
  }
  renderSourceFilters();
  render(snapshot);
  notifyMatches(state.items);
}

function renderSourceFilters() {
  elements.sourceFilters.replaceChildren(...state.sources.map(source => {
    const chip = document.createElement('button');
    chip.className = `chip ${state.selectedSources.has(source.id) ? 'active' : ''}`;
    chip.type = 'button';
    chip.textContent = source.name;
    chip.addEventListener('click', () => {
      if (state.selectedSources.has(source.id)) state.selectedSources.delete(source.id);
      else state.selectedSources.add(source.id);
      renderSourceFilters();
      render();
    });
    return chip;
  }));
}

function render(snapshot = {}) {
  const visible = getVisibleItems();
  elements.totalCount.textContent = visible.length;
  elements.sourceCount.textContent = new Set(visible.map(item => item.sourceId)).size;
  elements.lastUpdated.textContent = snapshot.generatedAt ? formatTime(snapshot.generatedAt) : elements.lastUpdated.textContent;
  renderErrors(snapshot.errors || []);
  renderSpotlight(visible[0]);
  renderList(visible);
}

function getVisibleItems() {
  return state.items.filter(item => {
    const inSource = state.selectedSources.has(item.sourceId);
    const haystack = `${item.title} ${item.sourceName} ${item.category} ${item.summary}`.toLowerCase();
    return inSource && (!state.query || haystack.includes(state.query));
  });
}

function renderErrors(errors) {
  elements.errorBanner.hidden = !errors.length;
  elements.errorBanner.textContent = errors.length ? `部分源获取失败：${errors.map(error => `${error.sourceName}(${error.message})`).join('；')}` : '';
}

function renderSpotlight(item) {
  if (!item) {
    elements.topTitle.textContent = '没有匹配的热点';
    elements.topMeta.textContent = '请调整搜索词或平台筛选。';
    elements.topLink.href = '#';
    return;
  }
  elements.topTitle.textContent = item.title;
  elements.topMeta.textContent = `${item.sourceName} · 热度 ${item.heatLabel} · ${formatTime(item.capturedAt)}`;
  elements.topLink.href = item.url;
}

function renderList(items) {
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'panel empty';
    empty.textContent = '暂无热点数据。';
    elements.trendList.replaceChildren(empty);
    return;
  }
  elements.trendList.replaceChildren(...items.map(item => {
    const card = elements.template.content.firstElementChild.cloneNode(true);
    card.querySelector('.rank').textContent = `#${item.globalRank || item.rank}`;
    card.querySelector('.source').textContent = item.sourceName;
    card.querySelector('.category').textContent = item.category;
    card.querySelector('.heat').textContent = `热度 ${item.heatLabel}`;
    const link = card.querySelector('a');
    link.href = item.url;
    link.textContent = item.title;
    card.querySelector('.summary').textContent = item.summary || `平台排名 #${item.rank} · ${formatTime(item.capturedAt)}`;
    return card;
  }));
}

function notifyMatches(items) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !state.watchWords.size) return;
  for (const item of items) {
    const text = `${item.title} ${item.summary}`.toLowerCase();
    const matched = [...state.watchWords].find(word => text.includes(word.toLowerCase()));
    if (matched && !state.notifiedIds.has(item.id)) {
      state.notifiedIds.add(item.id);
      new Notification(`关键词命中：${matched}`, { body: `${item.sourceName} #${item.rank} ${item.title}` });
    }
  }
}

function setConnection(online) {
  elements.connection.textContent = online ? '实时连接' : '自动重连中';
  elements.connection.className = `pill ${online ? 'online' : 'offline'}`;
}

function formatTime(value) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}
