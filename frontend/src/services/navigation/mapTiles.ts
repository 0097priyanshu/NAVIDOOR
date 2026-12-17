// Keep the vector style as the primary map on MapLibre. Expo Go and both
// MapLibre fallbacks share the same XYZ source and native detail limit.
export const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || 'https://tiles.openfreemap.org/styles/liberty';
export const TILE_SIZE = 256;
export const MIN_ZOOM = 4;
export const MAX_ZOOM = 19;
export const TILE_MAX_ZOOM = 18;
const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const OSM_RASTER_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: [tileUrl],
      tileSize: TILE_SIZE,
      maxzoom: TILE_MAX_ZOOM,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  // Limit the source, not the layer, so MapLibre can scale the last available tiles.
  layers: [{ id: 'osm-tiles', type: 'raster' as const, source: 'osm' }],
};

export function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z)));
}

// Crop the matching quadrant of a parent tile when zoomed past native detail
// or when a request fails. Marker positions stay in the original viewport.
export function rasterTile(x: number, y: number, zoom: number, retry = 0) {
  const z = Math.max(0, Math.min(zoom, TILE_MAX_ZOOM) - retry);
  const scale = 2 ** (zoom - z);
  const column = Math.floor(x / scale);
  const row = Math.floor(y / scale);
  return {
    uri: tileUrl.replace('{z}', String(z)).replace('{x}', String(column)).replace('{y}', String(row)),
    size: TILE_SIZE * scale,
    left: -(x % scale) * TILE_SIZE,
    top: -(y % scale) * TILE_SIZE,
  };
}
