// Inicializar iconos
lucide.createIcons();

// Centro del casco urbano de Santo Tomás Chichicastenango
const CHICHI_CENTER = [14.9426, -91.1116];
const DEFAULT_ZOOM = 16;

// 1. Inicializar mapa en modo exploración libre
const map = L.map('map', {
  center: CHICHI_CENTER,
  zoom: DEFAULT_ZOOM,
  minZoom: 13,
  maxZoom: 18,
  zoomControl: false
});

// Capa 1: CARTO Voyager con soporte nativo Retina ({r} = @2x en móvil, 1x en PC)
const streetLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
  subdomains: 'abcd',
  minZoom: 13,
  maxZoom: 20
}).addTo(map);

// Capa 2: Vista Satelital
const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri',
  minZoom: 13,
  maxZoom: 18
});

let isSatellite = false;
let lugaresData = [];
let currentFilteredPlaces = [];
let markersMap = {};
let activeMarkerId = null;
let currentCategory = 'todos';

// Variables para GPS opcional
let gpsWatchId = null;
let userMarker = null;
let userCoords = null;

// Elementos del DOM
const drawer = document.getElementById('place-drawer');
const closeDrawerBtn = document.getElementById('close-drawer');
const listPanel = document.getElementById('places-list-panel');
const btnList = document.getElementById('btn-list');
const closeListBtn = document.getElementById('close-list');
const listItemsContainer = document.getElementById('places-list-items');
const btnLayer = document.getElementById('btn-layer');
const btnCenter = document.getElementById('btn-center');
const btnGps = document.getElementById('btn-gps');
const gpsLabel = document.getElementById('gps-label');
const toastEl = document.getElementById('toast');
const btnPrevPlace = document.getElementById('btn-prev-place');
const btnNextPlace = document.getElementById('btn-next-place');

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 3200);
}

// Calcular distancia en metros o km entre dos coordenadas (Fórmula de Haversine)
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // metros
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(dp / 2) * Math.sin(dp / 2) +
            Math.cos(p1) * Math.cos(p2) *
            Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const meters = Math.round(R * c);

  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

// 2. Cargar datos desde lugares.json
async function loadPlaces() {
  try {
    const response = await fetch('lugares.json?v=' + Date.now());
    lugaresData = await response.json();
    applyFilter('todos');
  } catch (error) {
    console.error('Error cargando lugares.json:', error);
    showToast('No se pudieron cargar los puntos turísticos.');
  }
}

// 3. Filtrar y actualizar tanto marcadores como la lista desplegable
function applyFilter(categoryFilter) {
  currentCategory = categoryFilter;
  currentFilteredPlaces = categoryFilter === 'todos'
    ? lugaresData
    : lugaresData.filter(lugar => lugar.categoria === categoryFilter);

  renderMarkers(currentFilteredPlaces);
  renderPlacesList(currentFilteredPlaces);
}

function renderMarkers(places) {
  Object.values(markersMap).forEach(marker => map.removeLayer(marker));
  markersMap = {};

  places.forEach(lugar => {
    if (typeof lugar.lat !== 'number' || typeof lugar.lng !== 'number') return;

    const icon = L.divIcon({
      className: 'custom-div-icon',
      html: `<div class="custom-pin ${activeMarkerId === lugar.id ? 'selected' : ''}" id="pin-${lugar.id}">
               <span>${lugar.numero}</span>
             </div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 38]
    });

    const marker = L.marker([lugar.lat, lugar.lng], { icon }).addTo(map);
    marker.on('click', () => openPlaceDrawer(lugar));
    markersMap[lugar.id] = marker;
  });
}

// Renderizar tarjetas dentro del panel "Lugares"
function renderPlacesList(places) {
  listItemsContainer.innerHTML = '';

  places.forEach(lugar => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `list-card ${activeMarkerId === lugar.id ? 'active' : ''}`;

    const distanceHtml = userCoords
      ? `<span class="distance-badge">${calculateDistance(userCoords[0], userCoords[1], lugar.lat, lugar.lng)}</span>`
      : '';

    card.innerHTML = `
      <div class="list-card-num">${lugar.numero}</div>
      <div class="list-card-info">
        <h3>${lugar.nombre}</h3>
        <p>${lugar.subtitulo}</p>
      </div>
      <div class="list-card-meta">
        ${distanceHtml}
        <i data-lucide="chevron-right" style="width:16px;height:16px;color:#9aa5b8;"></i>
      </div>
    `;

    card.addEventListener('click', () => {
      toggleListPanel(false);
      openPlaceDrawer(lugar);
    });

    listItemsContainer.appendChild(card);
  });

  lucide.createIcons();
}

// Abrir / cerrar panel de lista
function toggleListPanel(forceState) {
  const isHidden = listPanel.classList.contains('hidden');
  const shouldOpen = typeof forceState === 'boolean' ? forceState : isHidden;

  if (shouldOpen) {
    // Si la ficha de detalle estaba abierta en móvil, la cerramos para no encimar paneles
    drawer.classList.add('hidden');
    listPanel.classList.remove('hidden');
    listPanel.setAttribute('aria-hidden', 'false');
    btnList.classList.add('active');
    btnList.setAttribute('aria-expanded', 'true');
  } else {
    listPanel.classList.add('hidden');
    listPanel.setAttribute('aria-hidden', 'true');
    btnList.classList.remove('active');
    btnList.setAttribute('aria-expanded', 'false');
  }
}

btnList.addEventListener('click', () => toggleListPanel());
closeListBtn.addEventListener('click', () => toggleListPanel(false));

// 4. Abrir ficha con fotos e información del lugar
function openPlaceDrawer(lugar) {
  if (activeMarkerId) {
    const prevPin = document.getElementById(`pin-${activeMarkerId}`);
    if (prevPin) prevPin.classList.remove('selected');
  }
  activeMarkerId = lugar.id;
  const currentPin = document.getElementById(`pin-${lugar.id}`);
  if (currentPin) currentPin.classList.add('selected');

  renderPlacesList(currentFilteredPlaces);

  map.flyTo([lugar.lat, lugar.lng], 17, { duration: 0.7 });

  document.getElementById('drawer-category').textContent = lugar.categoriaNombre;
  document.getElementById('drawer-title').textContent = `${lugar.numero}. ${lugar.nombre}`;
  document.getElementById('drawer-subtitle').textContent = lugar.subtitulo;
  document.getElementById('drawer-hours').textContent = lugar.horario;
  document.getElementById('drawer-highlight').textContent = lugar.imperdible;
  document.getElementById('drawer-description').textContent = lugar.descripcion;
  document.getElementById('drawer-tip').textContent = lugar.consejo;

  const gallery = document.getElementById('drawer-gallery');
  gallery.innerHTML = '';
  lugar.fotos.forEach(fotoUrl => {
    const img = document.createElement('img');
    img.src = fotoUrl;
    img.alt = lugar.nombre;
    img.loading = 'lazy';
    gallery.appendChild(img);
  });

  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lugar.lat},${lugar.lng}&travelmode=walking`;
  document.getElementById('btn-directions').href = mapsUrl;

  drawer.classList.remove('hidden');
  drawer.setAttribute('aria-hidden', 'false');
}

// Navegar al lugar anterior o siguiente
function navigateSequential(direction) {
  if (!currentFilteredPlaces.length) return;
  const currentIndex = currentFilteredPlaces.findIndex(p => p.id === activeMarkerId);
  const nextIndex = (currentIndex + direction + currentFilteredPlaces.length) % currentFilteredPlaces.length;
  openPlaceDrawer(currentFilteredPlaces[nextIndex]);
}

btnPrevPlace.addEventListener('click', () => navigateSequential(-1));
btnNextPlace.addEventListener('click', () => navigateSequential(1));

closeDrawerBtn.addEventListener('click', () => {
  drawer.classList.add('hidden');
  drawer.setAttribute('aria-hidden', 'true');
  if (activeMarkerId) {
    const prevPin = document.getElementById(`pin-${activeMarkerId}`);
    if (prevPin) prevPin.classList.remove('selected');
    activeMarkerId = null;
    renderPlacesList(currentFilteredPlaces);
  }
});

// 5. Filtros por categoría
document.querySelectorAll('.filter-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyFilter(btn.dataset.category);
  });
});

// 6. Alternar mapa callejero / satélite
btnLayer.addEventListener('click', () => {
  isSatellite = !isSatellite;
  if (isSatellite) {
    map.removeLayer(streetLayer);
    satelliteLayer.addTo(map);
    btnLayer.querySelector('span').textContent = 'Calles';
  } else {
    map.removeLayer(satelliteLayer);
    streetLayer.addTo(map);
    btnLayer.querySelector('span').textContent = 'Satélite';
  }
});

// 7. Centrar en casco urbano
btnCenter.addEventListener('click', () => {
  map.flyTo(CHICHI_CENTER, DEFAULT_ZOOM, { duration: 0.8 });
});

// 8. Radar GPS Opcional
btnGps.addEventListener('click', () => {
  if (gpsWatchId !== null) {
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
    userCoords = null;
    if (userMarker) {
      map.removeLayer(userMarker);
      userMarker = null;
    }
    btnGps.classList.remove('active');
    gpsLabel.textContent = 'Mi ubicación';
    renderPlacesList(currentFilteredPlaces);
    showToast('Ubicación GPS desactivada (modo exploración)');
    return;
  }

  if (!('geolocation' in navigator)) {
    showToast('Tu navegador no soporta geolocalización.');
    return;
  }

  showToast('Buscando tu señal GPS...');
  btnGps.classList.add('active');
  gpsLabel.textContent = 'Ubicando...';

  let firstFix = true;

  gpsWatchId = navigator.geolocation.watchPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      userCoords = [latitude, longitude];

      if (!userMarker) {
        const userIcon = L.divIcon({
          className: 'user-loc-wrapper',
          html: '<div class="user-location-dot"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        });
        userMarker = L.marker(userCoords, { icon: userIcon }).addTo(map);
        userMarker.bindPopup('Estás aquí');
      } else {
        userMarker.setLatLng(userCoords);
      }

      gpsLabel.textContent = 'GPS Activo';
      renderPlacesList(currentFilteredPlaces);

      if (firstFix) {
        map.flyTo(userCoords, 17);
        showToast('Ubicación encontrada');
        firstFix = false;
      }
    },
    () => {
      btnGps.classList.remove('active');
      gpsLabel.textContent = 'Mi ubicación';
      gpsWatchId = null;
      showToast('No se pudo obtener ubicación. Revisa los permisos.');
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
  );
});

loadPlaces();
