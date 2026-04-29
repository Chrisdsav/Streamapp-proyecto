// ============================================
// APP.JS — Mugiwarapp
// ============================================

let currentPage = 'home';
let currentItem = null;
let heroItems = [];
let heroIndex = 0;
let heroInterval = null;
let resultsState = { items: [], page: 1, query: '', filters: {} };
let catalogState = { type: 'movie', page: 1, genreId: '' };
let previousPage = 'home';
let currentSeriesData = null;
let currentSeasonIndex = 0;

// ===== INICIALIZACIÓN =====
document.addEventListener('DOMContentLoaded', () => {
  loadHomePage();
  setupBackButton();
});

// ===== BOTÓN ATRÁS =====
function setupBackButton() {
  window.addEventListener('popstate', () => { handleBack(); });
  history.pushState({ page: 'home' }, '', '');
}

function handleBack() {
  if (document.getElementById('detailPage').style.display === 'block') {
    closeDetail(); history.pushState({}, '', ''); return;
  }
  if (document.getElementById('episodesSheet').style.display === 'flex') {
    closeEpisodes(); history.pushState({}, '', ''); return;
  }
  if (document.getElementById('searchOverlay').classList.contains('open')) {
    closeSearch(); history.pushState({}, '', ''); return;
  }
  if (document.getElementById('sideMenuOverlay').classList.contains('open')) {
    closeSideMenuDirect(); history.pushState({}, '', ''); return;
  }
  if (currentPage !== 'home') {
    showPage('home'); history.pushState({}, '', ''); return;
  }
}

// ===== MENÚ LATERAL =====
function openSideMenu() {
  document.getElementById('sideMenuOverlay').classList.add('open');
  history.pushState({ menu: true }, '', '');
}
function closeSideMenu(event) {
  if (event.target === document.getElementById('sideMenuOverlay')) closeSideMenuDirect();
}
function closeSideMenuDirect() {
  document.getElementById('sideMenuOverlay').classList.remove('open');
}

// ===== NAVEGACIÓN =====
function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  const target = document.getElementById(`page-${page}`);
  if (target) target.style.display = 'block';

  // Nav inferior — activar ícono correcto
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const navMap = { home:'home', movies:'movies', series:'series', anime:'anime', tv:'tv' };
  const navId = navMap[page];
  if (navId) {
    const navEl = document.getElementById(`nav-${navId}`);
    if (navEl) navEl.classList.add('active');
  }

  previousPage = currentPage;
  currentPage = page;

  if (page === 'movies') loadMoviesPage();
  if (page === 'series') loadSeriesPage();
  if (page === 'anime') loadAnimePage();
  if (page === 'tv') loadTVPage();
  if (page === 'mylist') loadMyList();

  window.scrollTo(0, 0);
}

// ===== BÚSQUEDA =====
function openSearch() {
  document.getElementById('searchOverlay').classList.add('open');
  history.pushState({ search: true }, '', '');
  setTimeout(() => document.getElementById('searchMainInput').focus(), 300);
}
function closeSearch() {
  document.getElementById('searchOverlay').classList.remove('open');
  document.getElementById('searchMainInput').value = '';
  document.getElementById('searchResultsOverlay').innerHTML = '';
}

let searchTimeout = null;
function liveSearch(query) {
  clearTimeout(searchTimeout);
  if (query.length < 2) { document.getElementById('searchResultsOverlay').innerHTML = ''; return; }
  searchTimeout = setTimeout(async () => {
    document.getElementById('searchResultsOverlay').innerHTML =
      '<div class="spinner"><div class="spinner-circle"></div></div>';
    const results = await smartSearch(query, {}, 1);
    const preview = results.slice(0, 5);
    let html = preview.map(item => {
      const title = item.title || item.name || 'Sin título';
      const year = (item.release_date || item.first_air_date || '').substring(0,4);
      const type = item.media_type === 'tv' ? 'Serie' : 'Película';
      const rating = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
      const poster = imgUrl(item.poster_path, 'w92');
      return `
        <div class="search-result-item" onclick="openDetail(${item.id},'${item.media_type || 'movie'}')">
          <img class="search-result-poster" src="${poster}" alt="${title}" loading="lazy">
          <div class="search-result-info">
            <div class="search-result-title">${title}</div>
            <div class="search-result-meta">${type} · ${year}</div>
          </div>
          <span class="search-result-rating">★ ${rating}</span>
        </div>`;
    }).join('');
    if (results.length > 5) {
      html += `<button onclick="openResultsPage('${query.replace(/'/g,"\\'")}',{})" style="
        width:100%;margin-top:10px;background:var(--purple-main);color:white;
        border:none;padding:10px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;">
        Ver todos los resultados (${results.length}+)</button>`;
    }
    document.getElementById('searchResultsOverlay').innerHTML =
      html || '<p style="color:var(--text-muted);text-align:center;padding:20px;">Sin resultados</p>';
  }, 400);
}

async function advancedSearch() {
  const query = document.getElementById('searchMainInput').value.trim();
  const year = document.getElementById('filterYear').value;
  const genre = document.getElementById('filterGenre').value;
  const lang = document.getElementById('filterLang').value;
  const country = document.getElementById('filterCountry').value;
  closeSearch();
  openResultsPage(query, { year, genre, lang, country });
}

// ===== RESULTADOS =====
async function openResultsPage(query, filters = {}) {
  previousPage = currentPage;
  resultsState = { items: [], page: 1, query, filters };
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.getElementById('page-results').style.display = 'block';
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const titleParts = [];
  if (query) titleParts.push(`"${query}"`);
  if (filters.year) titleParts.push(filters.year);
  document.getElementById('resultsTitle').textContent = titleParts.length ? titleParts.join(' · ') : 'Resultados';
  document.getElementById('resultsGrid').innerHTML =
    '<div class="spinner" style="grid-column:1/-1"><div class="spinner-circle"></div></div>';
  document.getElementById('resultsLoadMore').style.display = 'none';
  await fetchAndRenderResults(false);
  window.scrollTo(0, 0);
}

async function fetchAndRenderResults(append = false) {
  const { query, filters, page } = resultsState;
  const pagesToFetch = [page, page+1, page+2];
  const fetches = pagesToFetch.map(p => smartSearch(query || ' ', filters, p));
  const responses = await Promise.all(fetches);
  const seenIds = new Set(resultsState.items.map(i => i.id));
  const allItems = [];
  for (const items of responses) {
    for (const item of (items || [])) {
      if (!seenIds.has(item.id)) { seenIds.add(item.id); allItems.push(item); }
    }
  }
  resultsState.items = append ? [...resultsState.items, ...allItems] : allItems;
  resultsState.page = page + 3;
  renderGrid(resultsState.items, 'resultsGrid', append);
  document.getElementById('resultsLoadMore').style.display =
    resultsState.items.length >= 20 ? 'block' : 'none';
}

async function loadMoreResults() { await fetchAndRenderResults(true); }
function closeResults() { showPage(previousPage || 'home'); }

// ===== CATÁLOGO =====
const catalogGenres = {
  movie: [
    {id:'',name:'Todos'},{id:28,name:'Acción'},{id:35,name:'Comedia'},
    {id:18,name:'Drama'},{id:27,name:'Terror'},{id:878,name:'Sci-Fi'},
    {id:10749,name:'Romance'},{id:16,name:'Animación'},{id:80,name:'Crimen'},
    {id:99,name:'Documental'},{id:14,name:'Fantasía'},{id:53,name:'Suspenso'},
    {id:12,name:'Aventura'},{id:10751,name:'Familia'},
  ],
  tv: [
    {id:'',name:'Todos'},{id:10759,name:'Acción'},{id:35,name:'Comedia'},
    {id:18,name:'Drama'},{id:9648,name:'Misterio'},{id:10765,name:'Sci-Fi'},
    {id:10762,name:'Infantil'},{id:10764,name:'Reality'},{id:10766,name:'Telenovela'},
  ],
  trending: [],
  anime: [
    {id:'',name:'Todos'},{id:'action',name:'Acción'},{id:'adventure',name:'Aventura'},
    {id:'comedy',name:'Comedia'},{id:'drama',name:'Drama'},{id:'fantasy',name:'Fantasía'},
  ],
};

async function openCatalog(type) {
  previousPage = currentPage;
  catalogState = { type, page: 1, genreId: '' };
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.getElementById('page-catalog').style.display = 'block';
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const titles = { movie:'Todas las Películas', tv:'Todas las Series', trending:'Tendencias', anime:'Todo el Anime' };
  document.getElementById('catalogTitle').textContent = titles[type] || 'Catálogo';
  const genres = catalogGenres[type] || [];
  document.getElementById('catalogGenreFilters').innerHTML = genres.map(g => `
    <div class="genre-chip ${g.id === '' ? 'active' : ''}"
      onclick="setCatalogGenre(${JSON.stringify(g.id)}, this)">${g.name}</div>
  `).join('');
  document.getElementById('catalogGrid').innerHTML =
    '<div class="spinner" style="grid-column:1/-1"><div class="spinner-circle"></div></div>';
  await fetchAndRenderCatalog(false);
  window.scrollTo(0, 0);
}

async function setCatalogGenre(genreId, el) {
  document.querySelectorAll('#catalogGenreFilters .genre-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  catalogState.genreId = genreId;
  catalogState.page = 1;
  document.getElementById('catalogGrid').innerHTML =
    '<div class="spinner" style="grid-column:1/-1"><div class="spinner-circle"></div></div>';
  await fetchAndRenderCatalog(false);
}

async function fetchAndRenderCatalog(append = false) {
  const { type, page, genreId } = catalogState;
  let items = [];
  const pagesToFetch = [page, page+1, page+2];

  if (type === 'trending') {
    const data = await getTrending('all', 'week');
    items = (data?.results || []).map(i => ({ ...i, media_type: i.media_type || 'movie' }));
  } else if (type === 'anime') {
    const fetches = pagesToFetch.map(p => loadAnimePage_catalog(genreId, p));
    const responses = await Promise.all(fetches);
    const seen = new Set();
    for (const res of responses) {
      for (const item of (res || [])) {
        if (!seen.has(item.id)) { seen.add(item.id); items.push(item); }
      }
    }
  } else {
    const fetches = pagesToFetch.map(p =>
      type === 'movie' ? getPopularMovies(p, genreId) : getPopularSeries(p, genreId)
    );
    const responses = await Promise.all(fetches);
    const seen = new Set();
    for (const res of responses) {
      for (const item of (res?.results || [])) {
        if (!seen.has(item.id)) { seen.add(item.id); items.push({ ...item, media_type: type }); }
      }
    }
  }

  catalogState.page = page + 3;
  renderGrid(items, 'catalogGrid', append);
}

async function loadAnimePage_catalog(genre, page) {
  try {
    const url = `https://api.jikan.moe/v4/anime?page=${page}&limit=25${genre ? '&genres='+genre : ''}&order_by=popularity`;
    const res = await fetch(url);
    const data = await res.json();
    return (data.data || []).map(a => ({
      id: a.mal_id,
      title: a.title_spanish || a.title,
      poster_path: null,
      vote_average: a.score || 0,
      media_type: 'anime',
      _poster_url: a.images?.jpg?.image_url || ''
    }));
  } catch { return []; }
}

async function loadMoreCatalog() { await fetchAndRenderCatalog(true); }
function closeCatalog() { showPage(previousPage || 'home'); }

// ===== RENDER GRID =====
function renderGrid(items, containerId, append = false) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!items || !items.length) {
    if (!append) container.innerHTML = '<p style="color:var(--text-muted);padding:20px;grid-column:1/-1;text-align:center;">Sin resultados</p>';
    return;
  }
  const myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const likedIds = new Set(myList.map(i => i.id));

  const html = items.map(item => {
    const title = item.title || item.name || '';
    const poster = item._poster_url || imgUrl(item.poster_path);
    const rating = item.vote_average ? item.vote_average.toFixed(1) : '?';
    const type = item.media_type || 'movie';
    const isLiked = likedIds.has(item.id);
    const safeTitle = title.replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const safePoster = poster.replace(/'/g, "\\'");
    return `
      <div style="position:relative;">
        <div class="catalog-card" onclick="openDetail(${item.id},'${type}')">
          <img class="catalog-poster" src="${poster}" alt="${title}" loading="lazy"
            onerror="this.style.visibility='hidden'">
          <div class="catalog-rating">${rating}</div>
          <div class="catalog-title">${title}</div>
        </div>
        <div class="catalog-heart ${isLiked ? 'liked' : ''}"
          onclick="event.stopPropagation();toggleHeart(event,${item.id},'${type}','${safeTitle}','${safePoster}')">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
        </div>
      </div>`;
  }).join('');

  if (append) container.insertAdjacentHTML('beforeend', html);
  else container.innerHTML = html;
}

// ===== HERO MINIMALISTA =====
async function loadHeroBanner() {
  const data = await getTrending('all', 'week');
  if (!data?.results) return;
  heroItems = data.results.filter(i => i.backdrop_path).slice(0, 8);
  heroIndex = 0;
  renderHeroFeatured(0);
  renderHeroThumbs();
  startHeroRotation();
}

function renderHeroFeatured(index) {
  const item = heroItems[index];
  if (!item) return;
  const title = (item.title || item.name || '').replace(/'/g, '&#39;');
  const year = (item.release_date || item.first_air_date || '').substring(0, 4);
  const rating = item.vote_average ? item.vote_average.toFixed(1) : '';
  const type = item.media_type || 'movie';
  const bg = imgUrl(item.backdrop_path, 'w780');
  document.getElementById('heroFeatured').innerHTML = `
    <img class="hero-featured-img" src="${bg}" alt="${title}" loading="eager">
    <div class="hero-featured-gradient"></div>
    <div class="hero-featured-content">
      <div class="hero-featured-badge">${type === 'tv' ? 'SERIE' : 'PELÍCULA'}</div>
      <div class="hero-featured-title">${title}</div>
      <div class="hero-featured-meta">
        <span class="hero-featured-rating">★ ${rating}</span>
        <span class="hero-featured-year">${year}</span>
      </div>
      <div class="hero-featured-btns">
        <button class="hero-btn-play" onclick="openDetail(${item.id},'${type}')">▶ Ver ahora</button>
        <button class="hero-btn-info" onclick="openDetail(${item.id},'${type}')">Más info</button>
      </div>
    </div>`;
}

function renderHeroThumbs() {
  document.getElementById('heroThumbs').innerHTML = heroItems.map((item, i) => {
    const bg = imgUrl(item.backdrop_path, 'w300');
    return `
      <div class="hero-thumb ${i === 0 ? 'active' : ''}" id="heroThumb${i}" onclick="selectHero(${i})">
        <img src="${bg}" alt="" loading="lazy">
        <div class="hero-thumb-gradient"></div>
      </div>`;
  }).join('');
}

function selectHero(index) {
  document.querySelectorAll('.hero-thumb').forEach((t, i) => t.classList.toggle('active', i === index));
  heroIndex = index;
  renderHeroFeatured(index);
}

function startHeroRotation() {
  if (heroInterval) clearInterval(heroInterval);
  heroInterval = setInterval(() => { selectHero((heroIndex + 1) % heroItems.length); }, 6000);
}

// ===== HOME =====
async function loadHomePage() {
  loadHeroBanner();
  loadTrendingRow();
  loadPopularMoviesRow();
  loadPopularSeriesRow();
}

async function loadTrendingRow() {
  const data = await getTrending('all', 'week');
  renderCardsRow(data?.results, 'trendingRow');
}
async function loadPopularMoviesRow() {
  const data = await getPopularMovies(1, '');
  renderCardsRow(data?.results, 'popularRow', 'movie');
}
async function loadPopularSeriesRow() {
  const data = await getPopularSeries(1, '');
  renderCardsRow(data?.results, 'seriesRow', 'tv');
}

function renderCardsRow(items, containerId, defaultType = null) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!items?.length) {
    container.innerHTML = '<p style="color:var(--text-muted);padding:20px;">Sin contenido</p>';
    return;
  }
  const myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const likedIds = new Set(myList.map(i => i.id));
  container.innerHTML = items.slice(0, 15).map(item => {
    const title = item.title || item.name || '';
    const poster = imgUrl(item.poster_path);
    const rating = item.vote_average ? item.vote_average.toFixed(1) : '?';
    const type = item.media_type || defaultType || 'movie';
    const isLiked = likedIds.has(item.id);
    const safeTitle = title.replace(/'/g, "\\'");
    const safePoster = imgUrl(item.poster_path, 'w342').replace(/'/g, "\\'");
    return `
      <div class="card" onclick="openDetail(${item.id},'${type}')">
        <img class="card-poster" src="${poster}" alt="${title}" loading="lazy"
          onerror="this.style.visibility='hidden'">
        <div class="card-rating">${rating}</div>
        <div class="card-heart ${isLiked ? 'liked' : ''}"
          onclick="event.stopPropagation();toggleHeart(event,${item.id},'${type}','${safeTitle}','${safePoster}')">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
        </div>
        <div class="card-title">${title}</div>
      </div>`;
  }).join('');
}

// ===== FILTROS =====
async function filterMovies(genreId, el) {
  document.querySelectorAll('#movieGenreFilters .genre-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  ['moviesTrendingRow','moviesPopularRow','moviesTopRow'].forEach(id => {
    document.getElementById(id).innerHTML = skeletons(4);
  });
  if (genreId === 0) { loadMoviesPage(); return; }
  const [t,p,top] = await Promise.all([
    discoverContent('movie',{genre:genreId,page:1}),
    discoverContent('movie',{genre:genreId,page:2}),
    discoverContent('movie',{genre:genreId,page:3}),
  ]);
  renderCardsRow(t?.results,'moviesTrendingRow','movie');
  renderCardsRow(p?.results,'moviesPopularRow','movie');
  renderCardsRow(top?.results,'moviesTopRow','movie');
}

async function filterSeries(genreId, el) {
  document.querySelectorAll('#seriesGenreFilters .genre-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  ['seriesTrendingRow','seriesPopularRow','seriesTopRow'].forEach(id => {
    document.getElementById(id).innerHTML = skeletons(4);
  });
  if (genreId === 0) { loadSeriesPage(); return; }
  const [t,p,top] = await Promise.all([
    discoverContent('tv',{genre:genreId,page:1}),
    discoverContent('tv',{genre:genreId,page:2}),
    discoverContent('tv',{genre:genreId,page:3}),
  ]);
  renderCardsRow(t?.results,'seriesTrendingRow','tv');
  renderCardsRow(p?.results,'seriesPopularRow','tv');
  renderCardsRow(top?.results,'seriesTopRow','tv');
}

async function filterAnime(genre, el) {
  document.querySelectorAll('#page-anime .genre-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  ['animeAiringRow','animePopularRow','animeTopRow'].forEach(id => {
    document.getElementById(id).innerHTML = skeletons(4);
  });
  loadAnimePage(genre);
}

function skeletons(n) {
  return Array(n).fill(`
    <div class="skeleton-card">
      <div class="skeleton skeleton-poster"></div>
      <div class="skeleton skeleton-text"></div>
    </div>`).join('');
}

// ===== PÁGINAS =====
async function loadMoviesPage() {
  ['moviesTrendingRow','moviesPopularRow','moviesTopRow'].forEach(id => {
    document.getElementById(id).innerHTML = skeletons(4);
  });
  const [t,p,top] = await Promise.all([getTrending('movie','week'), getPopularMovies(), getTopRatedMovies()]);
  renderCardsRow(t?.results,'moviesTrendingRow','movie');
  renderCardsRow(p?.results,'moviesPopularRow','movie');
  renderCardsRow(top?.results,'moviesTopRow','movie');
}

async function loadSeriesPage() {
  ['seriesTrendingRow','seriesPopularRow','seriesTopRow'].forEach(id => {
    document.getElementById(id).innerHTML = skeletons(4);
  });
  const [t,p,top] = await Promise.all([getTrendingSeries(), getPopularSeries(), getTopRatedSeries()]);
  renderCardsRow(t?.results,'seriesTrendingRow','tv');
  renderCardsRow(p?.results,'seriesPopularRow','tv');
  renderCardsRow(top?.results,'seriesTopRow','tv');
}

async function loadAnimePage(genre = '') {
  try {
    const base = 'https://api.jikan.moe/v4/anime';
    const g = genre ? `&genres=${genre}` : '';
    const [airing, popular, top] = await Promise.all([
      fetch(`${base}?status=airing&limit=15${g}`).then(r=>r.json()),
      fetch(`${base}?order_by=popularity&limit=15${g}`).then(r=>r.json()),
      fetch(`${base}?order_by=score&limit=15${g}`).then(r=>r.json()),
    ]);
    renderAnimeRow(airing?.data, 'animeAiringRow');
    renderAnimeRow(popular?.data, 'animePopularRow');
    renderAnimeRow(top?.data, 'animeTopRow');
  } catch {
    ['animeAiringRow','animePopularRow','animeTopRow'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '<p style="color:var(--text-muted);padding:20px;">Error cargando</p>';
    });
  }
}

function renderAnimeRow(items, containerId) {
  const container = document.getElementById(containerId);
  if (!container || !items?.length) return;
  const myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const likedIds = new Set(myList.map(i => i.id));
  container.innerHTML = items.slice(0,15).map(a => {
    const title = a.title_spanish || a.title || '';
    const poster = a.images?.jpg?.image_url || '';
    const rating = a.score ? a.score.toFixed(1) : '?';
    const isLiked = likedIds.has(a.mal_id);
    const safeTitle = title.replace(/'/g, "\\'");
    const safePoster = (a.images?.jpg?.large_image_url || poster).replace(/'/g, "\\'");
    return `
      <div class="card" onclick="openAnimeDetail(${a.mal_id})">
        <img class="card-poster" src="${poster}" alt="${title}" loading="lazy">
        <div class="card-rating">${rating}</div>
        <div class="card-heart ${isLiked ? 'liked' : ''}"
          onclick="event.stopPropagation();toggleHeart(event,${a.mal_id},'anime','${safeTitle}','${safePoster}')">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
        </div>
        <div class="card-title">${title}</div>
      </div>`;
  }).join('');
}

// ===== DETALLE =====
async function openDetail(id, type) {
  if (type === 'anime') { openAnimeDetail(id); return; }
  closeSearch();
  const detailPage = document.getElementById('detailPage');
  detailPage.style.display = 'block';
  detailPage.scrollTop = 0;
  history.pushState({ detail: true }, '', '');

  document.getElementById('detailTitle').textContent = 'Cargando...';
  document.getElementById('detailPoster').src = '';
  document.getElementById('detailBackdrop').src = '';
  document.getElementById('detailDescription').textContent = '';
  document.getElementById('detailCast').innerHTML = '<div class="spinner"><div class="spinner-circle"></div></div>';
  document.getElementById('detailSimilar').innerHTML = '';
  document.getElementById('detailGenres').innerHTML = '';

  const data = await getFullDetails(id, type);
  if (!data) return;
  currentItem = { ...data, media_type: type };

  const title = data.title || data.name;
  const year = (data.release_date || data.first_air_date || '').substring(0, 4);
  const rating = data.vote_average ? data.vote_average.toFixed(1) : 'N/A';
  const duration = data.runtime
    ? `${data.runtime} min`
    : data.number_of_seasons ? `${data.number_of_seasons} temp.` : 'N/A';
  const posterUrl = imgUrl(data.poster_path, 'w342');

  document.getElementById('detailBackdrop').src = imgUrl(data.backdrop_path || data.poster_path, 'w780');
  document.getElementById('detailPoster').src = posterUrl;
  document.getElementById('detailTitle').textContent = title;
  document.getElementById('detailYear').textContent = year;
  document.getElementById('detailRatingVal').textContent = rating;
  document.getElementById('detailDescription').textContent = data.overview || 'Sin descripción disponible.';
  document.getElementById('detailGenres').innerHTML = (data.genres || []).map(g =>
    `<span class="detail-genre-chip">${g.name}</span>`).join('');
  document.getElementById('metaScore').textContent = rating;
  document.getElementById('metaYear').textContent = year;
  document.getElementById('metaType').textContent = type === 'tv' ? 'Serie' : 'Película';
  document.getElementById('metaDuration').textContent = duration;
  document.getElementById('metaVotes').textContent = (data.vote_count || 0).toLocaleString();
  document.getElementById('metaStatus').textContent = data.status || 'N/A';

  if (type === 'tv') {
    document.getElementById('detailPlayBtn').textContent = '▶ Ver episodios';
    document.getElementById('detailPlayBtn').onclick = () => openEpisodes(data);
  } else {
    document.getElementById('detailPlayBtn').textContent = '▶ Ver ahora';
    document.getElementById('detailPlayBtn').onclick = () => playContent();
  }

  const myList = JSON.parse(localStorage.getItem('myList') || '[]');
  document.getElementById('detailHeartBtn').classList.toggle('liked', !!myList.find(i => i.id === id));

  // Solo actores CON imagen
  const cast = (data.credits?.cast || []).filter(a => a.profile_path).slice(0, 10);
  document.getElementById('detailCast').innerHTML = cast.length
    ? cast.map(actor => `
        <div class="cast-card">
          <img class="cast-photo" src="${imgUrl(actor.profile_path, 'w185')}" alt="${actor.name}" loading="lazy">
          <div class="cast-name">${actor.name}</div>
          <div class="cast-role">${actor.character || ''}</div>
        </div>`).join('')
    : '<p style="color:var(--text-muted);font-size:13px;">Sin información de reparto</p>';

  renderCardsRow((data.similar?.results || data.recommendations?.results || []).slice(0,10), 'detailSimilar', type);

  // Guardar poster para Mi Lista
  currentItem._posterUrl = posterUrl;
}

async function openAnimeDetail(malId) {
  closeSearch();
  const detailPage = document.getElementById('detailPage');
  detailPage.style.display = 'block';
  detailPage.scrollTop = 0;
  history.pushState({ detail: true }, '', '');
  document.getElementById('detailTitle').textContent = 'Cargando...';
  document.getElementById('detailCast').innerHTML = '';
  document.getElementById('detailSimilar').innerHTML = '';
  document.getElementById('detailCastSection').style.display = 'none';

  try {
    const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}/full`);
    const { data } = await res.json();
    const posterUrl = data.images?.jpg?.large_image_url || '';
    currentItem = { id: malId, media_type: 'anime', _jikan: data, _posterUrl: posterUrl };

    const title = data.title_spanish || data.title;
    document.getElementById('detailBackdrop').src = posterUrl;
    document.getElementById('detailPoster').src = posterUrl;
    document.getElementById('detailTitle').textContent = title;
    document.getElementById('detailYear').textContent = data.year || '';
    document.getElementById('detailRatingVal').textContent = data.score ? data.score.toFixed(1) : 'N/A';
    document.getElementById('detailDescription').textContent = data.synopsis || 'Sin descripción.';
    document.getElementById('detailGenres').innerHTML = (data.genres || []).map(g =>
      `<span class="detail-genre-chip">${g.name}</span>`).join('');
    document.getElementById('metaScore').textContent = data.score ? data.score.toFixed(1) : 'N/A';
    document.getElementById('metaYear').textContent = data.year || '';
    document.getElementById('metaType').textContent = 'Anime';
    document.getElementById('metaDuration').textContent = data.episodes ? `${data.episodes} eps.` : 'N/A';
    document.getElementById('metaVotes').textContent = (data.scored_by || 0).toLocaleString();
    document.getElementById('metaStatus').textContent = data.status || 'N/A';
    document.getElementById('detailPlayBtn').textContent = '▶ Ver episodios';
    document.getElementById('detailPlayBtn').onclick = () => openAnimeEpisodes(malId, title, data.episodes || 0);

    const myList = JSON.parse(localStorage.getItem('myList') || '[]');
    document.getElementById('detailHeartBtn').classList.toggle('liked', !!myList.find(i => i.id === malId));
  } catch {
    document.getElementById('detailTitle').textContent = 'Error cargando';
  }
}

function closeDetail() {
  document.getElementById('detailPage').style.display = 'none';
  document.getElementById('detailCastSection').style.display = 'block';
  currentItem = null;
}

// ===== EPISODIOS SERIES =====
async function openEpisodes(seriesData) {
  currentSeriesData = seriesData;
  currentSeasonIndex = 0;
  const seasons = seriesData.seasons?.filter(s => s.season_number > 0) || [];
  document.getElementById('episodesSubtitle').textContent =
    `${seasons.length} temporada${seasons.length !== 1 ? 's' : ''} disponible${seasons.length !== 1 ? 's' : ''}`;
  document.getElementById('seasonsTabs').innerHTML = seasons.map((s, i) => `
    <div class="season-tab ${i === 0 ? 'active' : ''}" onclick="selectSeason(${i})" id="seasonTab${i}">
      <div class="season-tab-icon">📁</div>
      <div class="season-tab-info">
        <div class="season-tab-name">Temporada ${s.season_number}</div>
        <div class="season-tab-count">${s.episode_count} episodios</div>
      </div>
    </div>`).join('');
  document.getElementById('episodesSheet').style.display = 'flex';
  history.pushState({ episodes: true }, '', '');
  if (seasons.length > 0) await loadSeasonEpisodes(seriesData.id, seasons[0].season_number);
}

async function selectSeason(index) {
  document.querySelectorAll('.season-tab').forEach((t, i) => t.classList.toggle('active', i === index));
  currentSeasonIndex = index;
  const seasons = currentSeriesData.seasons?.filter(s => s.season_number > 0) || [];
  if (seasons[index]) await loadSeasonEpisodes(currentSeriesData.id, seasons[index].season_number);
}

async function loadSeasonEpisodes(seriesId, seasonNumber) {
  document.getElementById('episodesList').innerHTML =
    '<div class="spinner"><div class="spinner-circle"></div></div>';
  const data = await getSeriesEpisodes(seriesId, seasonNumber);
  const episodes = data?.episodes || [];
  document.getElementById('episodesList').innerHTML = episodes.map(ep => `
    <div class="episode-item" onclick="playEpisode(${seriesId},${seasonNumber},${ep.episode_number})">
      <div class="episode-number">${ep.episode_number}</div>
      <div class="episode-info">
        <div class="episode-name">${ep.name || `Episodio ${ep.episode_number}`}</div>
        <div class="episode-meta">1 servidor</div>
      </div>
      <div class="episode-play">
        <svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      </div>
    </div>`).join('');
}

function playEpisode(seriesId, season, episode) {
  closeEpisodes();
  startPlayer(currentSeriesData?.name || "Serie", seriesId, "tv", season, episode);
}

// ===== EPISODIOS ANIME =====
async function openAnimeEpisodes(malId, title, totalEps) {
  document.getElementById('episodesSubtitle').textContent = '1 temporada disponible';
  document.getElementById('seasonsTabs').innerHTML = `
    <div class="season-tab active">
      <div class="season-tab-icon">📁</div>
      <div class="season-tab-info">
        <div class="season-tab-name">Temporada 1</div>
        <div class="season-tab-count">${totalEps} episodios</div>
      </div>
    </div>`;
  document.getElementById('episodesSheet').style.display = 'flex';
  history.pushState({ episodes: true }, '', '');
  document.getElementById('episodesList').innerHTML =
    '<div class="spinner"><div class="spinner-circle"></div></div>';
  try {
    const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}/episodes?page=1`);
    const data = await res.json();
    const episodes = data.data || [];
    document.getElementById('episodesList').innerHTML = episodes.map(ep => `
      <div class="episode-item" onclick="playAnimeEpisode(${malId},${ep.mal_id})">
        <div class="episode-number">${ep.mal_id}</div>
        <div class="episode-info">
          <div class="episode-name">${ep.title_romanji || ep.title || `Episodio ${ep.mal_id}`}</div>
          <div class="episode-meta">1 servidor</div>
        </div>
        <div class="episode-play">
          <svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </div>
      </div>`).join('');
  } catch {
    document.getElementById('episodesList').innerHTML =
      '<p style="color:var(--text-muted);padding:20px;text-align:center;">Error cargando episodios</p>';
  }
}

function playAnimeEpisode(malId, episode) {
  closeEpisodes();
  startPlayer(title, malId, "anime", 1, episode);
}

function closeEpisodes() {
  document.getElementById('episodesSheet').style.display = 'none';
}

// ===== MI LISTA — CORREGIDA =====
function loadMyList() {
  const myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const grid = document.getElementById('mylistGrid');
  if (!myList.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:60px 20px;">
        <div style="font-size:48px;margin-bottom:16px;">🤍</div>
        <p style="color:var(--text-muted);font-size:14px;">Tu lista está vacía.<br>Toca el corazón en cualquier título.</p>
      </div>`;
    return;
  }

  const myListItems = myList.map(i => ({
    id: i.id,
    title: i.title,
    name: i.title,
    media_type: i.type,
    poster_path: null,
    vote_average: 0,
    _poster_url: i._posterUrl || ''
  }));

  renderGrid(myListItems, 'mylistGrid', false);
}

// ===== CORAZÓN — CORREGIDO (guarda posterUrl) =====
function toggleHeart(event, id, type, title, posterUrl) {
  if (event) event.stopPropagation();
  let myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const exists = myList.findIndex(i => i.id === id);
  const heartEl = event?.currentTarget;

  if (exists >= 0) {
    myList.splice(exists, 1);
    if (heartEl) heartEl.classList.remove('liked');
    showToast('Eliminado de Mi Lista');
  } else {
    myList.push({ id, type, title, _posterUrl: posterUrl || '' });
    if (heartEl) heartEl.classList.add('liked');
    showToast('Añadido a Mi Lista ❤️');
  }
  localStorage.setItem('myList', JSON.stringify(myList));
}

function toggleDetailHeart() {
  if (!currentItem) return;
  const id = currentItem.id;
  const type = currentItem.media_type;
  const title = currentItem.title || currentItem.name || currentItem._jikan?.title || '';
  const posterUrl = currentItem._posterUrl || '';
  let myList = JSON.parse(localStorage.getItem('myList') || '[]');
  const exists = myList.findIndex(i => i.id === id);
  const heartBtn = document.getElementById('detailHeartBtn');

  if (exists >= 0) {
    myList.splice(exists, 1);
    heartBtn.classList.remove('liked');
    showToast('Eliminado de Mi Lista');
  } else {
    myList.push({ id, type, title, _posterUrl: posterUrl });
    heartBtn.classList.add('liked');
    showToast('Añadido a Mi Lista ❤️');
  }
  localStorage.setItem('myList', JSON.stringify(myList));
}

// ===== TOAST =====
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.style.opacity = '1';
  setTimeout(() => { toast.style.opacity = '0'; }, 2500);
}

// ===== OTROS =====
function toggleMenu() { openSideMenu(); }
function playContent() {
  if (!currentItem) return;
  startPlayer(currentItem.title || currentItem.name || "", currentItem.id, currentItem.media_type, 1, 1);
}