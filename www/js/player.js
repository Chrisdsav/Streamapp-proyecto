let currentTitle = '';
let currentId = '';
let currentType = '';
let currentSeason = 1;
let currentEpisode = 1;
let currentServers = [];

async function startPlayer(title, id, type, season = 1, episode = 1) {
    currentTitle = title;
    currentId = id;
    currentType = type;
    currentSeason = season;
    currentEpisode = episode;
    
    showLoading(`Buscando ${title}...`);
    
    try {
        // 1. Buscar en la API
        const searchUrl = `/api/search?q=${encodeURIComponent(title)}&type=${type}`;
        const searchResp = await fetch(searchUrl);
        const searchData = await searchResp.json();
        
        if (searchData.results && searchData.results.length > 0) {
            // Mostrar resultados de búsqueda
            showSearchResults(searchData.results);
        } else {
            showToast('No se encontraron resultados');
            closePlayer();
        }
    } catch (error) {
        console.error(error);
        showToast('Error al buscar');
        closePlayer();
    }
}

function showSearchResults(results) {
    let overlay = document.getElementById('playerOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'playerOverlay';
        document.body.appendChild(overlay);
    }
    
    const buttonsHtml = results.slice(0, 10).map((item, idx) => `
        <button onclick="fetchServers('${item.id}', '${item.provider}', '${item.type}')" style="background:#222; color:white; border:1px solid #9B30FF; padding:12px; margin:6px; border-radius:10px; cursor:pointer; width:90%; text-align:left;">
            <div><strong>${item.title}</strong></div>
            <div style="font-size:11px; color:#aaa;">${item.provider} - ${item.type === 'movie' ? 'Película' : 'Serie'}</div>
        </button>
    `).join('');
    
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.95); z-index:10000; display:flex; align-items:center; justify-content:center;';
    overlay.innerHTML = `
        <div style="background:#111; padding:20px; border-radius:20px; max-width:90%; max-height:80%; overflow:auto; width:350px;">
            <h3 style="color:white;">Resultados para: ${currentTitle}</h3>
            <div style="margin-top:15px;">${buttonsHtml}</div>
            <button onclick="closePlayer()" style="background:#ff4444; color:white; border:none; padding:10px; margin-top:15px; border-radius:8px; width:100%;">✖ Cerrar</button>
        </div>
    `;
}

async function fetchServers(id, provider, type) {
    showLoading('Obteniendo servidores...');
    closePlayer();
    
    try {
        const videoType = { type: type };
        const url = `/api/servers?id=${encodeURIComponent(id)}&provider=${encodeURIComponent(provider)}&type=${type}`;
        const resp = await fetch(url);
        const data = await resp.json();
        
        if (data.servers && data.servers.length > 0) {
            currentServers = data.servers;
            showServerSelector(currentServers);
        } else {
            showToast('No hay servidores disponibles');
            closePlayer();
        }
    } catch (error) {
        console.error(error);
        showToast('Error al obtener servidores');
        closePlayer();
    }
}

function showServerSelector(servers) {
    let overlay = document.getElementById('playerOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'playerOverlay';
        document.body.appendChild(overlay);
    }
    
    const buttonsHtml = servers.map((server, idx) => `
        <button onclick="playVideo('${server.url}', '${server.name}')" style="background:#222; color:white; border:1px solid #9B30FF; padding:12px; margin:6px; border-radius:10px; cursor:pointer; width:90%;">
            🎬 ${server.name}
        </button>
    `).join('');
    
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.95); z-index:10000; display:flex; align-items:center; justify-content:center;';
    overlay.innerHTML = `
        <div style="background:#111; padding:20px; border-radius:20px; max-width:90%; max-height:80%; overflow:auto; width:350px;">
            <h3 style="color:white;">Servidores disponibles</h3>
            <div style="margin-top:15px;">${buttonsHtml}</div>
            <button onclick="closePlayer()" style="background:#ff4444; color:white; border:none; padding:10px; margin-top:15px; border-radius:8px; width:100%;">✖ Cerrar</button>
        </div>
    `;
}

async function playVideo(url, name) {
    showLoading(`Cargando ${name}...`);
    closePlayer();
    
    let overlay = document.getElementById('playerOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'playerOverlay';
        document.body.appendChild(overlay);
    }
    
    overlay.style.cssText = 'position:fixed; inset:0; background:#000; z-index:10000; display:flex; flex-direction:column;';
    overlay.innerHTML = `
        <div style="padding:12px; background:#111; display:flex; justify-content:space-between;">
            <button onclick="closePlayer()" style="background:#ff4444; color:white; border:none; padding:8px 16px; border-radius:8px;">✖</button>
            <span>${name}</span>
        </div>
        <iframe src="${url}" style="width:100%; flex:1; border:none;" allowfullscreen></iframe>
    `;
}

function showLoading(msg) {
    let overlay = document.getElementById('playerOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'playerOverlay';
        document.body.appendChild(overlay);
    }
    overlay.style.cssText = 'position:fixed; inset:0; background:#000; z-index:10000; display:flex; align-items:center; justify-content:center;';
    overlay.innerHTML = `<div style="text-align:center;"><div style="width:40px; height:40px; border:3px solid #333; border-top:3px solid #9B30FF; border-radius:50%; animation:spin 0.8s linear infinite; margin:0 auto;"></div><p style="color:white; margin-top:15px;">${msg}</p><style>@keyframes spin{to{transform:rotate(360deg);}}</style></div>`;
}

function closePlayer() {
    const overlay = document.getElementById('playerOverlay');
    if (overlay) overlay.remove();
}

function showToast(msg) {
    let toast = document.getElementById('toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast';
        document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.cssText = 'position:fixed; bottom:80px; left:50%; transform:translateX(-50%); background:rgba(0,0,0,0.8); color:white; padding:10px 20px; border-radius:30px; z-index:10001; font-size:14px;';
    toast.style.display = 'block';
    setTimeout(() => { toast.style.display = 'none'; }, 2000);
}
