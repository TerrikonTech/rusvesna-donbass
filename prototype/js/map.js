// Настоящая карта событий: MapLibre + векторная подложка OpenFreeMap + рельеф (terrarium DEM).
// Государственные границы подложки не рисуем — только собственные контуры регионов из assets/regions.json.

const RED = '#ff2a2f', BONE = '#ece6da', INK = '#0b0a09';
const FONT = ['Noto Sans Regular'], FONT_B = ['Noto Sans Bold'];
const NAME = lang => ['coalesce', ['get', `name:${lang}`], ['get', 'name:ru'], ['get', 'name']];

const LABELS = { dnr: [37.75, 48.15], lnr: [39.3, 48.75], crimea: [34.2, 45.25], sev: [33.62, 44.52], kharkiv: [36.4, 49.6], odesa: [30.1, 46.9], zap: [35.6, 47.35], kherson: [33.4, 46.7] };

function style(lang) {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap' },
      dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 12 },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#100e0c' } },
      { id: 'hill', type: 'hillshade', source: 'dem', paint: { 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#3a332b', 'hillshade-accent-color': '#000', 'hillshade-exaggeration': .55 } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', 'class', 'residential', 'industrial', 'commercial'], paint: { 'fill-color': '#221e1a', 'fill-opacity': .7 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#0a1116' } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': '#24323b', 'line-width': .8 } },
      { id: 'river', type: 'line', source: 'omt', 'source-layer': 'waterway', filter: ['==', 'class', 'river'], paint: { 'line-color': '#1d2a33', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, .4, 10, 1.6] } },
      { id: 'roads-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 9, filter: ['in', 'class', 'primary', 'secondary', 'tertiary'], paint: { 'line-color': '#2b2620', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, .4, 14, 2] } },
      { id: 'roads', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', 'class', 'motorway', 'trunk'], paint: { 'line-color': '#3a332b', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, .5, 12, 2.5] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8, filter: ['==', 'class', 'rail'], paint: { 'line-color': '#2a2520', 'line-width': .8, 'line-dasharray': [3, 3] } },
      { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13, paint: { 'fill-extrusion-color': '#2a2520', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-opacity': .85 } },
      { id: 'place-town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 7.5, filter: ['in', 'class', 'town', 'village'],
        layout: { 'text-field': NAME(lang), 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 10, 12, 13] },
        paint: { 'text-color': '#7d766c', 'text-halo-color': INK, 'text-halo-width': 1.2 } },
      { id: 'place-city', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, filter: ['==', 'class', 'city'],
        layout: { 'text-field': NAME(lang), 'text-font': FONT_B, 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 10, 15], 'text-transform': 'uppercase', 'text-letter-spacing': .12 },
        paint: { 'text-color': '#bdb5a7', 'text-halo-color': INK, 'text-halo-width': 1.4 } },
    ],
  };
}

export function createMap({ el, events, stands, lang, onEvent, onList }) {
  const map = new maplibregl.Map({
    container: el, style: style(lang), center: [36.6, 47.6], zoom: 5.3, pitch: 0, bearing: 0,
    attributionControl: false, maxPitch: 75, minZoom: 4.5, maxZoom: 15, fadeDuration: 0,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

  // разносим события с одинаковыми координатами по маленькой спирали, чтобы они не сливались
  const seen = {};
  const feats = events.map(e => {
    const k = `${e.lat.toFixed(2)},${e.lon.toFixed(2)}`; const n = seen[k] = (seen[k] || 0) + 1;
    const a = n * 2.4, r = n > 1 ? .012 * Math.sqrt(n) : 0;
    return { type: 'Feature', id: e.id, properties: { id: e.id, t: e.t, year: e.date.slice(0, 4) }, geometry: { type: 'Point', coordinates: [e.lon + Math.cos(a) * r, e.lat + Math.sin(a) * r * .7] } };
  });
  const fc = list => ({ type: 'FeatureCollection', features: list });
  let regionsFC = null, ready = false, pending = null;

  map.on('load', async () => {
    map.setTerrain({ source: 'dem', exaggeration: 1.6 });
    map.setSky?.({ 'sky-color': INK, 'horizon-color': '#2a0d0d', 'fog-color': INK, 'sky-horizon-blend': .6, 'horizon-fog-blend': .4, 'fog-ground-blend': .3 });
    regionsFC = await (await fetch('assets/regions.json')).json();
    map.addSource('regions', { type: 'geojson', data: regionsFC, promoteId: 'key' });
    const before = 'place-town';
    map.addLayer({ id: 'reg-fill', type: 'fill', source: 'regions', paint: {
      'fill-color': ['match', ['get', 'key'], ['dnr', 'lnr'], RED, '#b38a55'],
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, ['case', ['boolean', ['feature-state', 'hover'], false], .22, ['match', ['get', 'key'], ['dnr', 'lnr'], .12, .06]], 10, .02] } }, before);
    map.addLayer({ id: 'reg-glow', type: 'line', source: 'regions', paint: { 'line-color': RED, 'line-width': 8, 'line-blur': 8, 'line-opacity': ['match', ['get', 'key'], ['dnr', 'lnr'], .55, .2] } }, before);
    const core = ['in', ['get', 'key'], ['literal', ['dnr', 'lnr']]];
    map.addLayer({ id: 'reg-line', type: 'line', source: 'regions', filter: core, paint: { 'line-color': '#ff5a5e', 'line-width': 1.6 } }, before);
    map.addLayer({ id: 'reg-line2', type: 'line', source: 'regions', filter: ['!', core], paint: { 'line-color': BONE, 'line-width': 1, 'line-opacity': .6, 'line-dasharray': [3, 2] } }, before);
    map.addSource('reg-labels', { type: 'geojson', data: fc(regionsFC.features.map(f => ({ type: 'Feature', properties: f.properties, geometry: { type: 'Point', coordinates: LABELS[f.properties.key] } }))) });
    map.addLayer({ id: 'reg-label', type: 'symbol', source: 'reg-labels', maxzoom: 8.5, layout: { 'text-field': ['get', lang], 'text-font': FONT_B, 'text-size': ['match', ['get', 'key'], ['dnr', 'lnr'], 22, 13], 'text-transform': 'uppercase', 'text-letter-spacing': .25, 'text-allow-overlap': true },
      paint: { 'text-color': ['match', ['get', 'key'], ['dnr', 'lnr'], '#ffffff', '#bdb5a7'], 'text-opacity': .55, 'text-halo-color': INK, 'text-halo-width': 1 } });

    map.addSource('ev', { type: 'geojson', data: fc(feats), cluster: true, clusterRadius: 46, clusterMaxZoom: 10 });
    map.addLayer({ id: 'cl-halo', type: 'circle', source: 'ev', filter: ['has', 'point_count'], paint: { 'circle-color': RED, 'circle-opacity': .18, 'circle-radius': ['interpolate', ['linear'], ['get', 'point_count'], 2, 26, 20, 46], 'circle-pitch-alignment': 'map' } });
    map.addLayer({ id: 'cl', type: 'circle', source: 'ev', filter: ['has', 'point_count'], paint: { 'circle-color': RED, 'circle-radius': ['interpolate', ['linear'], ['get', 'point_count'], 2, 15, 20, 26], 'circle-stroke-color': BONE, 'circle-stroke-width': 1.5 } });
    map.addLayer({ id: 'cl-n', type: 'symbol', source: 'ev', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT_B, 'text-size': 14, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'pt-glow', type: 'circle', source: 'ev', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': RED, 'circle-radius': 14, 'circle-blur': 1, 'circle-opacity': .6 } });
    map.addLayer({ id: 'pt', type: 'circle', source: 'ev', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#fff', RED], 'circle-radius': ['case', ['boolean', ['feature-state', 'sel'], false], 9, 6],
      'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], RED, BONE], 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'pt-label', type: 'symbol', source: 'ev', minzoom: 8.5, filter: ['!', ['has', 'point_count']], layout: {
      'text-field': ['get', 't'], 'text-font': FONT_B, 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 12, 'text-optional': true },
      paint: { 'text-color': BONE, 'text-halo-color': INK, 'text-halo-width': 1.5 } });

    // интерактив
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'rv-tip', offset: 14 });
    map.on('mouseenter', 'pt', e => { map.getCanvas().style.cursor = 'pointer'; const f = e.features[0]; tip.setLngLat(f.geometry.coordinates).setHTML(`<b>${f.properties.year}</b> ${f.properties.t}`).addTo(map); });
    map.on('mouseleave', 'pt', () => { map.getCanvas().style.cursor = ''; tip.remove(); });
    map.on('mouseenter', 'cl', () => map.getCanvas().style.cursor = 'pointer');
    map.on('mouseleave', 'cl', () => map.getCanvas().style.cursor = '');
    map.on('click', 'pt', e => onEvent(events[e.features[0].properties.id]));
    map.on('click', 'cl', async e => {
      const f = e.features[0], src = map.getSource('ev');
      const z = await src.getClusterExpansionZoom(f.properties.cluster_id);
      if (z > 10.5) { const leaves = await src.getClusterLeaves(f.properties.cluster_id, 50); onList(leaves.map(l => events[l.properties.id])); }
      map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + .3, 12), pitch: 55, duration: 1100 });
    });
    let hov = null;
    map.on('mousemove', 'reg-fill', e => { if (hov !== null) map.setFeatureState({ source: 'regions', id: hov }, { hover: false }); hov = e.features[0].id; map.setFeatureState({ source: 'regions', id: hov }, { hover: true }); });
    map.on('mouseleave', 'reg-fill', () => { if (hov !== null) map.setFeatureState({ source: 'regions', id: hov }, { hover: false }); hov = null; });

    // пульс точек
    const pulse = t => { if (!map.getLayer('pt-glow')) return; const k = (Math.sin(t / 420) + 1) / 2; map.setPaintProperty('pt-glow', 'circle-radius', 10 + k * 10); map.setPaintProperty('pt-glow', 'circle-opacity', .25 + (1 - k) * .45); raf = requestAnimationFrame(pulse); };
    let raf = requestAnimationFrame(pulse); map.once('remove', () => cancelAnimationFrame(raf));

    // кинематографичный влёт
    map.flyTo({ center: [37.9, 47.75], zoom: 7, pitch: 58, bearing: -18, duration: 3200, essential: true, curve: 1.6 });
    ready = true; if (pending) { api.filter(pending); pending = null; }
  });

  let selId = null;
  const api = {
    map,
    filter(fn) {
      if (!ready) { pending = fn; return; }
      map.getSource('ev').setData(fc(feats.filter(f => fn(events[f.properties.id]))));
    },
    focus(ev) {
      if (selId !== null) map.setFeatureState({ source: 'ev', id: selId }, { sel: false });
      selId = ev.id; map.setFeatureState({ source: 'ev', id: ev.id }, { sel: true });
      const f = feats[ev.id];
      map.flyTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 11), pitch: 62, bearing: map.getBearing() + 20, duration: 1800, offset: [innerWidth > 760 ? -180 : 0, innerWidth > 760 ? 0 : -120] });
    },
    region(key) {
      if (!regionsFC) return;
      const fs = key ? regionsFC.features.filter(f => f.properties.key === key || (key === 'crimea' && f.properties.key === 'sev')) : regionsFC.features;
      let b = new maplibregl.LngLatBounds();
      const walk = c => typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk);
      fs.forEach(f => walk(f.geometry.coordinates));
      map.fitBounds(b, { padding: { top: 140, bottom: 160, left: innerWidth > 760 ? 460 : 30, right: 60 }, pitch: 50, duration: 1600 });
    },
    reset() { if (selId !== null) map.setFeatureState({ source: 'ev', id: selId }, { sel: false }); selId = null; },
    destroy() { map.remove(); },
  };
  return api;
}
