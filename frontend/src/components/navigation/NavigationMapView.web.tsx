import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, MapLayerMouseEvent, StyleSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { puneMapCenter, type InteractiveMapModel, type MapCoordinate } from '../../services/navigation/mapModel';
import type { NavigationStatus } from '../../services/navigation/navMachine';

interface MapFeatureProperties {
  kind: 'route-alt' | 'route-selected' | 'destination' | 'candidate' | 'origin-custom' | 'landmark' | 'facility' | 'facility-selected';
  label: string;
  routeId?: string;
  candidateIndex?: number;
  facilityId?: string;
}

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const CONFIGURED_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || OPENFREEMAP_STYLE_URL;

const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: '© Esri, OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const SOURCE_ID = 'navigation-map-data';

function ensureMapLibreWebCss(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('navidoor-maplibre-css')) return;
  const style = document.createElement('style');
  style.id = 'navidoor-maplibre-css';
  style.textContent = `
    .maplibregl-map { position: relative; overflow: hidden; font: 12px/20px sans-serif; width: 100%; height: 100%; touch-action: none; }
    .maplibregl-canvas { position: absolute; left: 0; top: 0; touch-action: none; }
    .maplibregl-canvas-container { position: relative; width: 100%; height: 100%; touch-action: none; }
    .maplibregl-marker { position: absolute; top: 0; left: 0; will-change: transform; pointer-events: none; }
    .maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-top-right, .maplibregl-ctrl-top-left {
      position: absolute; pointer-events: none; z-index: 2;
    }
    .maplibregl-ctrl-bottom-left { bottom: 84px; left: 6px; }
    .maplibregl-ctrl-bottom-right { bottom: 84px; right: 6px; }
    .maplibregl-ctrl-top-right { top: 0; right: 0; }
    .maplibregl-ctrl { clear: both; pointer-events: auto; transform: translate(0); }
    .maplibregl-ctrl-attrib { background: rgba(255,255,255,0.85); padding: 0 5px; border-radius: 4px; font-size: 9px; color: #334155; }
    .maplibregl-ctrl-attrib a { color: #0369A1; text-decoration: none; }
    .maplibregl-ctrl-attrib-button { display: none; }
    @keyframes navidoorPulse {
      0% { transform: scale(0.7); opacity: 0.75; }
      70% { transform: scale(1.75); opacity: 0; }
      100% { transform: scale(1.75); opacity: 0; }
    }
    .navidoor-user-marker {
      position: relative;
      width: 44px;
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .navidoor-user-pulse {
      position: absolute;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: rgba(37, 99, 235, 0.38);
      border: 1.5px solid rgba(37, 99, 235, 0.5);
      animation: navidoorPulse 2s ease-out infinite;
    }
    .navidoor-user-heading {
      position: absolute;
      top: -6px;
      width: 0;
      height: 0;
      border-left: 7px solid transparent;
      border-right: 7px solid transparent;
      border-bottom: 12px solid #2563EB;
      filter: drop-shadow(0 1px 2px rgba(0,0,0,0.3));
      transform-origin: 50% 28px;
      display: none;
    }
    .navidoor-user-dot {
      position: relative;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #2563EB;
      border: 3.5px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.6), 0 0 0 1px rgba(15, 23, 42, 0.15);
    }
  `;
  document.head.appendChild(style);
}

function createUserLocationElement(): { root: HTMLDivElement; headingEl: HTMLDivElement } {
  const root = document.createElement('div');
  root.className = 'navidoor-user-marker';
  const pulse = document.createElement('div');
  pulse.className = 'navidoor-user-pulse';
  const headingEl = document.createElement('div');
  headingEl.className = 'navidoor-user-heading';
  const dot = document.createElement('div');
  dot.className = 'navidoor-user-dot';
  root.appendChild(pulse);
  root.appendChild(headingEl);
  root.appendChild(dot);
  return { root, headingEl };
}

export interface ZoomDeltaSignal {
  nonce: number;
  delta: 1 | -1;
}

export interface NavigationMapViewProps {
  model: InteractiveMapModel;
  followUser?: boolean;
  recenterSignal?: number;
  fitRouteSignal?: number;
  zoomDeltaSignal?: ZoomDeltaSignal;
  onSelectCandidate?: (index: number) => void;
  onSelectRoute?: (routeId: string) => void;
  onSelectFacility?: (facilityId: string) => void;
}

function buildFeatureCollection(model: InteractiveMapModel): FeatureCollection<LineString | Point, MapFeatureProperties> {
  const features: Feature<LineString | Point, MapFeatureProperties>[] = [];

  for (const alt of model.alternateRoutes) {
    if (alt.coordinates.length < 2) continue;
    features.push({
      type: 'Feature',
      id: `route-${alt.id}`,
      properties: {
        kind: alt.selected ? 'route-selected' : 'route-alt',
        label: alt.selected ? 'SELECTED ROUTE' : 'ALT ROUTE',
        routeId: alt.id,
      },
      geometry: { type: 'LineString', coordinates: alt.coordinates },
    });
  }

  for (const pin of model.candidatePins) {
    features.push({
      type: 'Feature',
      id: `candidate-${pin.id}`,
      properties: {
        kind: 'candidate',
        label: `${pin.index}. ${pin.name}`,
        candidateIndex: pin.index,
      },
      geometry: { type: 'Point', coordinates: pin.coordinate },
    });
  }

  for (const fac of model.facilities || []) {
    features.push({
      type: 'Feature',
      id: `facility-${fac.id}`,
      properties: {
        kind: fac.selected ? 'facility-selected' : 'facility',
        label: fac.name,
        facilityId: fac.id,
      },
      geometry: { type: 'Point', coordinates: fac.coordinate },
    });
  }

  for (const lm of model.landmarks || []) {
    features.push({
      type: 'Feature',
      id: `landmark-${lm.id}`,
      properties: {
        kind: 'landmark',
        label: lm.name,
      },
      geometry: { type: 'Point', coordinates: lm.coordinate },
    });
  }

  if (model.customOriginCoordinate && model.customOriginName) {
    features.push({
      type: 'Feature',
      id: 'origin-custom',
      properties: { kind: 'origin-custom', label: `Start: ${model.customOriginName}` },
      geometry: { type: 'Point', coordinates: model.customOriginCoordinate },
    });
  }

  if (model.destinationCoordinate && model.destinationName) {
    features.push({
      type: 'Feature',
      id: 'destination',
      properties: { kind: 'destination', label: model.destinationName },
      geometry: { type: 'Point', coordinates: model.destinationCoordinate },
    });
  }

  return { type: 'FeatureCollection', features };
}

function applyDynamicStyleDecluttering(map: maplibregl.Map, status: NavigationStatus): void {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;
  const isNavigatingOrPreview = status === 'NAVIGATING' || status === 'CONFIRMING' || status === 'ROUTING';

  for (const layer of style.layers) {
    if (
      layer.id.startsWith('navigation-') ||
      layer.id === 'candidate-markers' ||
      layer.id === 'destination-marker' ||
      layer.id === 'origin-custom-marker' ||
      layer.id === 'facility-markers' ||
      layer.id === 'facility-selected-marker' ||
      layer.id === 'landmark-markers'
    ) {
      continue;
    }
    const id = layer.id.toLowerCase();
    const currentVis = map.getLayoutProperty(layer.id, 'visibility');
    if (id.includes('housenumber') || id.includes('3d')) {
      if (currentVis !== 'none') {
        try { map.setLayoutProperty(layer.id, 'visibility', 'none'); } catch {}
      }
      continue;
    }
    if (id.includes('poi')) {
      const keepOnlyMajor = !isNavigatingOrPreview && (id.includes('transit') || id.includes('r1') || id.includes('major'));
      const targetVis = keepOnlyMajor ? 'visible' : 'none';
      if (currentVis !== targetVis) {
        try { map.setLayoutProperty(layer.id, 'visibility', targetVis); } catch {}
      }
    }
  }
}

function addNavigationLayers(map: maplibregl.Map, data: FeatureCollection<LineString | Point, MapFeatureProperties>): void {
  const existingSource = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
  if (!existingSource) {
    map.addSource(SOURCE_ID, { type: 'geojson', data });
  } else {
    existingSource.setData(data);
  }
  if (!map.getLayer('navigation-alt-route-casing')) {
    map.addLayer({
      id: 'navigation-alt-route-casing',
      type: 'line',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'route-alt'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#FFFFFF', 'line-width': 7.5, 'line-opacity': 0.8 },
    });
  }
  if (!map.getLayer('navigation-alt-route-line')) {
    map.addLayer({
      id: 'navigation-alt-route-line',
      type: 'line',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'route-alt'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#64748B', 'line-width': 5, 'line-opacity': 0.85 },
    });
  }
  if (!map.getLayer('navigation-route-casing')) {
    map.addLayer({
      id: 'navigation-route-casing',
      type: 'line',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'route-selected'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#FFFFFF', 'line-width': 10, 'line-opacity': 0.98 },
    });
  }
  if (!map.getLayer('navigation-route-line')) {
    map.addLayer({
      id: 'navigation-route-line',
      type: 'line',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'route-selected'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#2563EB', 'line-width': 6.5, 'line-opacity': 0.98 },
    });
  }
  if (!map.getLayer('facility-markers')) {
    map.addLayer({
      id: 'facility-markers',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'facility'],
      paint: {
        'circle-color': '#0F766E',
        'circle-radius': 8,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 2.5,
      },
    });
  }
  if (!map.getLayer('facility-selected-marker')) {
    map.addLayer({
      id: 'facility-selected-marker',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'facility-selected'],
      paint: {
        'circle-color': '#153E35',
        'circle-radius': 11,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 3.5,
      },
    });
  }
  if (!map.getLayer('landmark-markers')) {
    map.addLayer({
      id: 'landmark-markers',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'landmark'],
      paint: {
        'circle-color': '#7C3AED',
        'circle-radius': 7,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 2.5,
      },
    });
  }
  if (!map.getLayer('candidate-markers')) {
    map.addLayer({
      id: 'candidate-markers',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'candidate'],
      paint: {
        'circle-color': '#F59E0B',
        'circle-radius': 9,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 3,
      },
    });
  }
  if (!map.getLayer('origin-custom-marker')) {
    map.addLayer({
      id: 'origin-custom-marker',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'origin-custom'],
      paint: {
        'circle-color': '#16A34A',
        'circle-radius': 9.5,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 3,
      },
    });
  }
  if (!map.getLayer('destination-marker')) {
    map.addLayer({
      id: 'destination-marker',
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'kind'], 'destination'],
      paint: {
        'circle-color': '#DC2626',
        'circle-radius': 10,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 3.5,
      },
    });
  }
  const hasGlyphs = Boolean(map.getStyle()?.glyphs);
  if (hasGlyphs && !map.getLayer('navigation-marker-labels')) {
    map.addLayer({
      id: 'navigation-marker-labels',
      type: 'symbol',
      source: SOURCE_ID,
      filter: [
        'in',
        ['get', 'kind'],
        ['literal', ['destination', 'candidate', 'origin-custom', 'landmark', 'facility-selected']],
      ],
      layout: {
        'text-field': ['get', 'label'],
        'text-size': 11.5,
        'text-offset': [0, 1.4],
        'text-anchor': 'top',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#0F172A',
        'text-halo-color': '#FFFFFF',
        'text-halo-width': 2.5,
      },
    });
  }
}

export default function NavigationMapView({
  model,
  followUser = true,
  recenterSignal = 0,
  fitRouteSignal = 0,
  zoomDeltaSignal,
  onSelectCandidate,
  onSelectRoute,
  onSelectFacility,
}: NavigationMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userHeadingElRef = useRef<HTMLDivElement | null>(null);
  const mapLoadedRef = useRef(false);
  const fallbackAttemptedRef = useRef(false);
  const onSelectCandidateRef = useRef(onSelectCandidate);
  onSelectCandidateRef.current = onSelectCandidate;
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;
  const onSelectFacilityRef = useRef(onSelectFacility);
  onSelectFacilityRef.current = onSelectFacility;

  const [mapFailed, setMapFailed] = useState(false);
  const [styleReadyTick, setStyleReadyTick] = useState(0);

  const data = useMemo(() => buildFeatureCollection(model), [model]);
  const latestDataRef = useRef(data);
  latestDataRef.current = data;
  const latestModelRef = useRef(model);
  latestModelRef.current = model;

  const fallbackCenter: MapCoordinate = puneMapCenter;
  const initialCenter =
    model.customOriginCoordinate ||
    model.currentPosition ||
    model.routeCoordinates[0] ||
    model.destinationCoordinate ||
    model.candidatePins[0]?.coordinate ||
    fallbackCenter;
  const hasRealCenter = Boolean(
    model.customOriginCoordinate ||
    model.currentPosition ||
    model.routeCoordinates.length > 0 ||
    model.destinationCoordinate ||
    model.candidatePins.length > 0,
  );

  const fitBoundsToModel = (map: maplibregl.Map, currentModel: InteractiveMapModel) => {
    const pts: MapCoordinate[] = [];
    for (const r of currentModel.alternateRoutes) pts.push(...r.coordinates);
    if (pts.length === 0) pts.push(...currentModel.routeCoordinates);
    if (currentModel.customOriginCoordinate) pts.push(currentModel.customOriginCoordinate);
    if (currentModel.currentPosition) pts.push(currentModel.currentPosition);
    if (currentModel.destinationCoordinate) pts.push(currentModel.destinationCoordinate);
    for (const pin of currentModel.candidatePins) pts.push(pin.coordinate);
    for (const fac of currentModel.facilities || []) {
      if (fac.selected || currentModel.routeCoordinates.length === 0) {
        pts.push(fac.coordinate);
      }
    }
    if (pts.length < 2) return;
    const bounds = new maplibregl.LngLatBounds(pts[0], pts[0]);
    for (const pt of pts) bounds.extend(pt);
    map.fitBounds(bounds, {
      padding: { top: 145, right: 44, bottom: 260, left: 44 },
      duration: 380,
      maxZoom: 17,
    });
    map.easeTo({ pitch: 0, bearing: 0, duration: 200 });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let initRafId: number | null = null;
    let styleTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let resizeTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let observer: ResizeObserver | null = null;

    const triggerMapResize = () => {
      const m = mapRef.current;
      if (!m) return;
      try {
        m.resize();
      } catch {}
      if (resizeTimeoutId) clearTimeout(resizeTimeoutId);
      resizeTimeoutId = setTimeout(() => {
        try { mapRef.current?.resize(); } catch {}
      }, 160);
    };

    const initializeMap = () => {
      if (disposed || mapRef.current || !container) return;
      // Wait until container has valid non-zero dimensions on mobile viewports
      if (container.clientWidth === 0 || container.clientHeight === 0) {
        initRafId = requestAnimationFrame(initializeMap);
        return;
      }

      ensureMapLibreWebCss();
      const map = new maplibregl.Map({
        container,
        style: CONFIGURED_STYLE_URL,
        center: initialCenter,
        zoom: hasRealCenter ? 16 : 12,
        attributionControl: { compact: true },
        touchZoomRotate: true,
        dragPan: true,
        cooperativeGestures: false,
      });
      mapRef.current = map;

      // Fallback quickly to OSM raster tiles if vector style stalls on mobile cellular networks
      styleTimeoutId = setTimeout(() => {
        if (!disposed && !mapLoadedRef.current && !fallbackAttemptedRef.current) {
          fallbackAttemptedRef.current = true;
          try { map.setStyle(OSM_RASTER_STYLE); } catch {}
        }
      }, 6500);

      const { root, headingEl } = createUserLocationElement();
      userHeadingElRef.current = headingEl;
      const userMarker = new maplibregl.Marker({ element: root, anchor: 'center' });
      userMarkerRef.current = userMarker;
      if (latestModelRef.current.currentPosition) {
        userMarker.setLngLat(latestModelRef.current.currentPosition).addTo(map);
      }

      const handleReady = () => {
        if (styleTimeoutId) {
          clearTimeout(styleTimeoutId);
          styleTimeoutId = null;
        }
        mapLoadedRef.current = true;
        setMapFailed(false);
        map.resize();
        const currentModel = latestModelRef.current;
        applyDynamicStyleDecluttering(map, currentModel.navigationStatus);
        addNavigationLayers(map, latestDataRef.current);
        setStyleReadyTick((t) => t + 1);
        if (currentModel.alternateRoutes.length > 0 && currentModel.navigationStatus !== 'NAVIGATING') {
          fitBoundsToModel(map, currentModel);
        } else if (currentModel.candidatePins.length > 0 || (currentModel.facilities?.length || 0) > 0) {
          fitBoundsToModel(map, currentModel);
        } else if (currentModel.currentPosition) {
          map.easeTo({ center: currentModel.currentPosition, zoom: 16, duration: 280 });
        }
      };

      map.on('load', handleReady);
      map.on('style.load', handleReady);

      map.on('click', 'candidate-markers', (event: MapLayerMouseEvent) => {
        const idx = event.features?.[0]?.properties?.candidateIndex;
        if (typeof idx === 'number') {
          onSelectCandidateRef.current?.(idx);
        }
      });
      map.on('click', 'facility-markers', (event: MapLayerMouseEvent) => {
        const facId = event.features?.[0]?.properties?.facilityId;
        if (typeof facId === 'string') {
          onSelectFacilityRef.current?.(facId);
        }
      });
      map.on('click', 'facility-selected-marker', (event: MapLayerMouseEvent) => {
        const facId = event.features?.[0]?.properties?.facilityId;
        if (typeof facId === 'string') {
          onSelectFacilityRef.current?.(facId);
        }
      });
      map.on('click', 'navigation-alt-route-line', (event: MapLayerMouseEvent) => {
        const routeId = event.features?.[0]?.properties?.routeId;
        if (typeof routeId === 'string') {
          onSelectRouteRef.current?.(routeId);
        }
      });
      for (const layerId of ['candidate-markers', 'facility-markers', 'facility-selected-marker', 'navigation-alt-route-line']) {
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
      }

      map.on('error', () => {
        if (!fallbackAttemptedRef.current && !mapLoadedRef.current) {
          fallbackAttemptedRef.current = true;
          map.setStyle(OSM_RASTER_STYLE);
        } else if (!mapLoadedRef.current) {
          setMapFailed(true);
        }
      });
    };

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (!mapRef.current) {
          initializeMap();
        } else {
          triggerMapResize();
        }
      });
      observer.observe(container);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', triggerMapResize);
      window.addEventListener('orientationchange', triggerMapResize);
    }

    initializeMap();

    return () => {
      disposed = true;
      if (initRafId !== null) cancelAnimationFrame(initRafId);
      if (styleTimeoutId) clearTimeout(styleTimeoutId);
      if (resizeTimeoutId) clearTimeout(resizeTimeoutId);
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', triggerMapResize);
        window.removeEventListener('orientationchange', triggerMapResize);
      }
      observer?.disconnect();
      mapLoadedRef.current = false;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = userMarkerRef.current;
    const headingEl = userHeadingElRef.current;
    if (!map || !marker) return;

    if (model.currentPosition) {
      marker.setLngLat(model.currentPosition).addTo(map);
    } else {
      marker.remove();
    }
    if (headingEl) {
      if (model.userHeading !== null) {
        headingEl.style.display = 'block';
        headingEl.style.transform = `rotate(${model.userHeading}deg)`;
      } else {
        headingEl.style.display = 'none';
      }
    }
  }, [model.currentPosition?.[0], model.currentPosition?.[1], model.userHeading]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    applyDynamicStyleDecluttering(map, model.navigationStatus);
    addNavigationLayers(map, data);

    const isNavigating = model.navigationStatus === 'NAVIGATING';
    if ((model.candidatePins.length > 0 && model.routeCoordinates.length === 0) ||
        (!isNavigating && model.alternateRoutes.length > 0)) {
      fitBoundsToModel(map, model);
    } else if (!isNavigating && (model.facilities?.length || 0) > 0 && model.routeCoordinates.length === 0) {
      fitBoundsToModel(map, model);
    } else if (followUser && model.currentPosition) {
      map.easeTo({
        center: model.currentPosition,
        zoom: isNavigating ? 17 : Math.max(map.getZoom(), 15.8),
        pitch: isNavigating ? 35 : 0,
        bearing: isNavigating && model.userHeading !== null ? model.userHeading : 0,
        duration: 300,
      });
    } else if (model.routeCoordinates.length >= 2) {
      fitBoundsToModel(map, model);
    }
  }, [
    data,
    styleReadyTick,
    followUser,
    model.navigationStatus,
    model.currentPosition?.[0],
    model.currentPosition?.[1],
    model.userHeading,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || recenterSignal <= 0) return;
    const target = model.currentPosition || model.customOriginCoordinate || model.destinationCoordinate;
    const isNavigating = model.navigationStatus === 'NAVIGATING';
    if (target) {
      map.easeTo({
        center: target,
        zoom: isNavigating ? 17 : 16.2,
        pitch: isNavigating ? 35 : 0,
        bearing: isNavigating && model.userHeading !== null ? model.userHeading : 0,
        duration: 320,
      });
    }
  }, [recenterSignal]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || fitRouteSignal <= 0) return;
    fitBoundsToModel(map, model);
  }, [fitRouteSignal]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || !zoomDeltaSignal || zoomDeltaSignal.nonce <= 0) return;
    if (zoomDeltaSignal.delta > 0) {
      map.zoomIn({ duration: 220 });
    } else {
      map.zoomOut({ duration: 220 });
    }
  }, [zoomDeltaSignal?.nonce]);

  return (
    <View style={styles.container} accessibilityLabel="Interactive OpenStreetMap navigation map">
      <div
        ref={containerRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: '100%',
          height: '100%',
          touchAction: 'none',
        }}
      />
      {mapFailed && (
        <View style={styles.failure}>
          <Text style={styles.failureText}>Map tiles unavailable. Voice guidance continues.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  failure: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(248,250,252,0.94)',
  },
  failureText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
