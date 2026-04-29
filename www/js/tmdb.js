// ============================================
// TMDB.JS — Mugiwarapp
// ============================================

const TMDB_KEY = 'eb80e5597a00f3e25bfe5aecd2a40989';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';
const LANG_ES = 'es-MX';
const LANG_EN = 'en-US';

const GENRE_TRANSLATE = {
  'accion':28,'acción':28,'action':28,
  'comedia':35,'comedy':35,
  'drama':18,
  'terror':27,'horror':27,'miedo':27,
  'scifi':878,'sci-fi':878,'ciencia ficcion':878,'ciencia ficción':878,
  'romance':10749,'romantica':10749,'romántica':10749,
  'animacion':16,'animación':16,'animation':16,
  'crimen':80,'crime':80,
  'documental':99,'documentary':99,
  'fantasia':14,'fantasía':14,'fantasy':14,
  'historia':36,'history':36,
  'musica':10402,'música':10402,'music':10402,
  'misterio':9648,'mystery':9648,
  'suspenso':53,'thriller':53,
  'belico':10752,'bélico':10752,'guerra':10752,'war':10752,
  'aventura':12,'adventure':12,
  'familia':10751,'family':10751,
};

async function tmdbFetch(endpoint, params = {}) {
  const query = new URLSearchParams({
    api_key: TMDB_KEY,
    language: LANG_ES,
    ...params
  });
  try {
    const res = await fetch(`${TMDB_BASE}${endpoint}?${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('TMDB Error:', err);
    return null;
  }
}

function imgUrl(path, size = 'w342') {
  if (!path) return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="110" height="165" viewBox="0 0 110 165"><rect width="110" height="165" fill="%232a2a2a"/><text x="55" y="85" text-anchor="middle" fill="%23666" font-size="11">Sin imagen</text></svg>`;
  return `${TMDB_IMG}/${size}${path}`;
}

// ===== PELÍCULAS =====
async function getTrending(type = 'all', time = 'week') {
  return await tmdbFetch(`/trending/${type}/${time}`);
}

async function getPopularMovies(page = 1, genreId = '') {
  const params = { page, region: 'MX' };
  if (genreId) params.with_genres = genreId;
  return await tmdbFetch('/movie/popular', params);
}

async function getTopRatedMovies(page = 1) {
  return await tmdbFetch('/movie/top_rated', { page });
}

async function getMovieDetails(id) {
  return await tmdbFetch(`/movie/${id}`, {
    append_to_response: 'credits,videos,similar,recommendations'
  });
}

// ===== SERIES =====
async function getPopularSeries(page = 1, genreId = '') {
  const params = { page };
  if (genreId) params.with_genres = genreId;
  return await tmdbFetch('/tv/popular', params);
}

async function getTrendingSeries() {
  return await tmdbFetch('/trending/tv/week');
}

async function getTopRatedSeries(page = 1) {
  return await tmdbFetch('/tv/top_rated', { page });
}

async function getSeriesDetails(id) {
  return await tmdbFetch(`/tv/${id}`, {
    append_to_response: 'credits,videos,similar,recommendations'
  });
}

async function getSeriesEpisodes(seriesId, season) {
  return await tmdbFetch(`/tv/${seriesId}/season/${season}`);
}

// ===== DESCUBRIR =====
async function discoverContent(type = 'movie', filters = {}) {
  const params = { sort_by: 'popularity.desc', page: filters.page || 1 };
  if (filters.genre) params.with_genres = filters.genre;
  if (filters.year && type === 'movie') params.primary_release_year = filters.year;
  if (filters.year && type === 'tv') params.first_air_date_year = filters.year;
  if (filters.lang) params.with_original_language = filters.lang;
  if (filters.country) params.region = filters.country;
  return await tmdbFetch(`/discover/${type}`, params);
}

// ===== BÚSQUEDA INTELIGENTE =====
async function smartSearch(query, filters = {}, page = 1) {
  const normalizedQuery = (query || '').toLowerCase().trim();
  let detectedGenre = filters.genre || '';

  if (!detectedGenre) {
    for (const [word, id] of Object.entries(GENRE_TRANSLATE)) {
      if (normalizedQuery.includes(word)) {
        detectedGenre = id;
        break;
      }
    }
  }

  const promises = [];
  const hasQuery = query && query.trim().length > 0 && query.trim() !== ' ';
  const hasFilters = detectedGenre || filters.year || filters.lang || filters.country;

  if (hasQuery) {
    promises.push(tmdbFetch('/search/multi', {
      query: query.trim(),
      language: LANG_ES,
      page,
      include_adult: false,
    }));
    promises.push(tmdbFetch('/search/multi', {
      query: query.trim(),
      language: LANG_EN,
      page,
      include_adult: false,
    }));
  }

  if (hasFilters) {
    const discoverMovieParams = { sort_by: 'popularity.desc', page };
    const discoverTvParams = { sort_by: 'popularity.desc', page };
    if (detectedGenre) {
      discoverMovieParams.with_genres = detectedGenre;
      discoverTvParams.with_genres = detectedGenre;
    }
    if (filters.year) {
      discoverMovieParams.primary_release_year = filters.year;
      discoverTvParams.first_air_date_year = filters.year;
    }
    if (filters.lang) {
      discoverMovieParams.with_original_language = filters.lang;
      discoverTvParams.with_original_language = filters.lang;
    }
    if (filters.country) {
      discoverMovieParams.region = filters.country;
    }
    promises.push(tmdbFetch('/discover/movie', discoverMovieParams));
    promises.push(tmdbFetch('/discover/tv', discoverTvParams));
  }

  if (!promises.length) {
    promises.push(tmdbFetch('/trending/all/week', { page }));
  }

  const responses = await Promise.all(promises);
  const seenIds = new Set();
  const allResults = [];

  for (const res of responses) {
    if (!res?.results) continue;
    for (const item of res.results) {
      if (item.media_type === 'person') continue;
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      if (!item.media_type) {
        item.media_type = item.title ? 'movie' : 'tv';
      }
      allResults.push(item);
    }
  }

  return allResults;
}

// ===== DETALLES =====
async function getFullDetails(id, type) {
  if (type === 'movie') return await getMovieDetails(id);
  if (type === 'tv') return await getSeriesDetails(id);
  return null;
}