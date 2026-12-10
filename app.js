// Inicializar iconos
lucide.createIcons();

// Centro oficial del casco urbano de Santo Tomás Chichicastenango
const CHICHI_CENTER = [14.9432, -91.1128];
const DEFAULT_ZOOM = 16;

// 1. Inicializar mapa en modo exploración libre (sin pedir GPS al inicio)
const map = L.map('map', {
  center: CHICHI_CENTER,
  zoom: DEFAULT_ZOOM,
  zoomControl: false
});

// Capa 1: Mapa callejero oficial OpenStreetMap (100% gratuito, sin API Key)
const streetLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19
}).addTo(map);

// Capa 2: Vista Satelital Real (Esri World Imagery)
const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  attribution: 'Tiles &copy; Esri',
  maxZoom: 19
});

let isSatellite = false;
let lugaresData = [];
let markersMap = {};
let activeMarkerId = null;

// Variables para GPS opcional
let gpsWatchId = null;
let userMarker = null;

// Elementos del DOM
const drawer = document.getElementById('place-drawer');
const closeDrawerBtn = document.getElementById('close-drawer');
const btnLayer = document.getElementById('btn-layer');
const btnCenter = document.getElementById('btn-center');
const btnGps = document.getElementById('btn-gps');
const gpsLabel = document.getElementById('gps-label');
const toastEl = document.getElementById('toast');

// Función auxiliar para notificaciones breves
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 3200);
}

// 2. Cargar datos desde lugares.json
async function loadPlaces() {
  try {
    const response = await fetch('lugares.json');
    lugaresData = await response.json();
    renderMarkers('todos');
  } catch (error) {
    console.error('Error cargando lugares.json:', error);
    showToast('No se pudieron cargar los puntos turísticos.');
  }
}

// 3. Renderizar marcadores en el mapa
function renderMarkers(categoryFilter) {
  // Limpiar marcadores actuales
  Object.values(markersMap).forEach(marker => map.removeLayer(marker));
  markersMap = {};

  const filtered = categoryFilter === 'todos'
    ? lugaresData
    : lugaresData.filter(lugar => lugar.categoria === categoryFilter);

  filtered.forEach(lugar => {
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

// 4. Abrir ficha con fotos e información del lugar
function openPlaceDrawer(lugar) {
  // Resaltar pin seleccionado
  if (activeMarkerId) {
    const prevPin = document.getElementById(`pin-${activeMarkerId}`);
    if (prevPin) prevPin.classList.remove('selected');
  }
  activeMarkerId = lugar.id;
  const currentPin = document.getElementById(`pin-${lugar.id}`);
  if (currentPin) currentPin.classList.add('selected');

  // Centrar suavemente el mapa en el punto
  map.flyTo([lugar.lat, lugar.lng], 17, { duration: 0.7 });

  // Llenar información
  document.getElementById('drawer-category').textContent = lugar.categoriaNombre;
  document.getElementById('drawer-title').textContent = `${lugar.numero}. ${lugar.nombre}`;
  document.getElementById('drawer-subtitle').textContent = lugar.subtitulo;
  document.getElementById('drawer-hours').textContent = lugar.horario;
  document.getElementById('drawer-highlight').textContent = lugar.imperdible;
  document.getElementById('drawer-description').textContent = lugar.descripcion;
  document.getElementById('drawer-tip').textContent = lugar.consejo;

  // Galería de fotos
  const gallery = document.getElementById('drawer-gallery');
  gallery.innerHTML = '';
  lugar.fotos.forEach(fotoUrl => {
    const img = document.createElement('img');
    img.src = fotoUrl;
    img.alt = lugar.nombre;
    img.loading = 'lazy';
    gallery.appendChild(img);
  });

  // Enlace directo a ruta en Google Maps
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lugar.lat},${lugar.lng}&travelmode=walking`;
  document.getElementById('btn-directions').href = mapsUrl;

  drawer.classList.remove('hidden');
  drawer.setAttribute('aria-hidden', 'false');
}

// Cerrar ficha
closeDrawerBtn.addEventListener('click', () => {
  drawer.classList.add('hidden');
  drawer.setAttribute('aria-hidden', 'true');
  if (activeMarkerId) {
    const prevPin = document.getElementById(`pin-${activeMarkerId}`);
    if (prevPin) prevPin.classList.remove('selected');
    activeMarkerId = null;
  }
});

// 5. Filtros por categoría
document.querySelectorAll('.filter-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderMarkers(btn.dataset.category);
  });
});

// 6. Alternar entre mapa callejero y vista satélite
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

// 7. Volver al centro de Chichicastenango
btnCenter.addEventListener('click', () => {
  map.flyTo(CHICHI_CENTER, DEFAULT_ZOOM, { duration: 0.8 });
});

// 8. Radar GPS Opcional (activar / desactivar a voluntad)
btnGps.addEventListener('click', () => {
  if (gpsWatchId !== null) {
    // Apagar seguimiento GPS
    navigator.geolocation.clearWatch(gpsWatchId);
    gpsWatchId = null;
    if (userMarker) {
      map.removeLayer(userMarker);
      userMarker = null;
    }
    btnGps.classList.remove('active');
    gpsLabel.textContent = 'Mi ubicación';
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
      const userLatLng = [latitude, longitude];

      if (!userMarker) {
        const userIcon = L.divIcon({
          className: 'user-loc-wrapper',
          html: '<div class="user-location-dot"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        });
        userMarker = L.marker(userLatLng, { icon: userIcon }).addTo(map);
        userMarker.bindPopup('Estás aquí');
      } else {
        userMarker.setLatLng(userLatLng);
      }

      gpsLabel.textContent = 'GPS Activo';

      if (firstFix) {
        map.flyTo(userLatLng, 17);
        showToast('Ubicación encontrada');
        firstFix = false;
      }
    },
    (err) => {
      btnGps.classList.remove('active');
      gpsLabel.textContent = 'Mi ubicación';
      gpsWatchId = null;
      showToast('No se pudo obtener ubicación. Revisa los permisos.');
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
  );
});

// Iniciar aplicación
loadPlaces();
