import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  type GestureResponderEvent,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';
import { TILE_SIZE, MIN_ZOOM, clampZoom, rasterTile } from '../../services/navigation/mapTiles';
import { puneMapCenter, type InteractiveMapModel, type MapCoordinate } from '../../services/navigation/mapModel';
import { triggerSelectionHaptic } from '../../utils/hapticUtils';

export interface ZoomDeltaSignal {
  nonce: number;
  delta: 1 | -1;
}

interface ExpoGoOsmMapFallbackProps {
  model: InteractiveMapModel;
  followUser?: boolean;
  onMapGesture?: () => void;
  recenterSignal?: number;
  fitRouteSignal?: number;
  zoomDeltaSignal?: ZoomDeltaSignal;
  onSelectCandidate?: (index: number) => void;
  onSelectRoute?: (routeId: string) => void;
  onSelectFacility?: (facilityId: string) => void;
}

const TILE_HEADERS = {
  'User-Agent': 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR)',
  'X-Requested-With': 'com.anonymous.navidoor',
};

function StreetTile({ x, y, zoom }: { x: number; y: number; zoom: number }) {
  const [retry, setRetry] = useState(0);
  const tile = rasterTile(x, y, zoom, retry);
  if (retry > 2) {
    return <Text style={styles.tileError}>Map unavailable</Text>;
  }
  return (
    <Image
      key={tile.uri}
      source={{ uri: tile.uri, headers: TILE_HEADERS, cache: 'force-cache' }}
      onError={() => setRetry(retry + 1)}
      fadeDuration={0}
      style={{ position: 'absolute', left: tile.left, top: tile.top, width: tile.size, height: tile.size }}
    />
  );
}

const FACILITY_BADGES: Record<string, { code: string; color: string }> = {
  hospital: { code: 'H', color: '#DC2626' },
  medical: { code: 'M', color: '#E11D48' },
  restroom: { code: 'WC', color: '#0284C7' },
  parking: { code: 'P', color: '#4F46E5' },
  restaurant: { code: 'D', color: '#EA580C' },
  cafe: { code: 'C', color: '#92400E' },
  atm: { code: '$', color: '#059669' },
  bus_stop: { code: 'B', color: '#2563EB' },
  railway_station: { code: 'T', color: '#7C3AED' },
  public_building: { code: 'G', color: '#0F766E' },
};

function clampLat(lat: number): number {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

function lonToWorldX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * Math.pow(2, zoom) * TILE_SIZE;
}

function latToWorldY(lat: number, zoom: number): number {
  const clamped = clampLat(lat);
  const rad = (clamped * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
    Math.pow(2, zoom) *
    TILE_SIZE
  );
}

function worldXToLon(worldX: number, zoom: number): number {
  return (worldX / (Math.pow(2, zoom) * TILE_SIZE)) * 360 - 180;
}

function worldYToLat(worldY: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * worldY) / (Math.pow(2, zoom) * TILE_SIZE);
  return clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
}

function formatCompactDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function formatCompactDistance(meters?: number): string {
  if (!meters || !Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function computeScaleBar(lat: number, zoom: number): { widthPx: number; label: string } {
  const metersPerPixel = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const candidates = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 25000];
  let chosen = 100;
  for (const dist of candidates) {
    const px = dist / metersPerPixel;
    if (px >= 42 && px <= 105) {
      chosen = dist;
      break;
    }
    if (px < 42) {
      chosen = dist;
    }
  }
  const widthPx = Math.max(36, Math.min(110, Math.round(chosen / metersPerPixel)));
  const label = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} m`;
  return { widthPx, label };
}

function buildHeadingBeamPath(cx: number, cy: number, headingDeg: number, radius = 44): string {
  const spreadDeg = 32;
  const startRad = ((headingDeg - spreadDeg - 90) * Math.PI) / 180;
  const endRad = ((headingDeg + spreadDeg - 90) * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy + radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy + radius * Math.sin(endRad);
  return `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

function chooseZoomAndCenter(
  model: InteractiveMapModel,
  width: number,
  height: number,
  fitRoute: boolean,
): { center: MapCoordinate; zoom: number } {
  const pts: MapCoordinate[] = [];
  for (const r of model.alternateRoutes) pts.push(...r.coordinates);
  if (pts.length === 0) pts.push(...model.routeCoordinates);
  if (model.customOriginCoordinate) pts.push(model.customOriginCoordinate);
  if (model.currentPosition) pts.push(model.currentPosition);
  if (model.destinationCoordinate) pts.push(model.destinationCoordinate);
  for (const p of model.candidatePins) pts.push(p.coordinate);
  for (const f of model.facilities || []) {
    if (f.selected || model.routeCoordinates.length === 0) pts.push(f.coordinate);
  }

  if (pts.length === 0) {
    return { center: puneMapCenter, zoom: 12 };
  }

  if (pts.length === 1 || (!fitRoute && model.navigationStatus === 'NAVIGATING')) {
    const focus = model.currentPosition || model.customOriginCoordinate || pts[0];
    return { center: focus, zoom: model.navigationStatus === 'NAVIGATING' ? 16 : 15 };
  }

  let minLon = pts[0][0];
  let maxLon = pts[0][0];
  let minLat = pts[0][1];
  let maxLat = pts[0][1];
  for (const [lon, lat] of pts) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const center: MapCoordinate = [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
  const usableW = Math.max(120, width - 80);
  const usableH = Math.max(60, height - 120);

  for (let z = 17; z >= MIN_ZOOM; z--) {
    const dx = Math.abs(lonToWorldX(maxLon, z) - lonToWorldX(minLon, z));
    const dy = Math.abs(latToWorldY(minLat, z) - latToWorldY(maxLat, z));
    if (dx <= usableW && dy <= usableH) {
      return { center, zoom: z };
    }
  }

  return { center, zoom: 12 };
}

export const ExpoGoOsmMapFallback: React.FC<ExpoGoOsmMapFallbackProps> = ({
  model,
  followUser = true,
  onMapGesture,
  recenterSignal = 0,
  fitRouteSignal = 0,
  zoomDeltaSignal,
  onSelectCandidate,
  onSelectRoute,
  onSelectFacility,
}) => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [manualCenter, setManualCenter] = useState<MapCoordinate | null>(null);
  const [manualZoom, setManualZoom] = useState<number | null>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
      setSize({ width, height });
    }
  };

  const autoView = useMemo(
    () => chooseZoomAndCenter(model, size.width, size.height, !followUser && fitRouteSignal > 0),
    [model, size.width, size.height, followUser, fitRouteSignal]
  );

  useEffect(() => {
    setManualCenter(null);
    setManualZoom(null);
  }, [recenterSignal, fitRouteSignal, model.navigationStatus]);

  useEffect(() => {
    if (followUser && model.navigationStatus === 'NAVIGATING' && model.currentPosition) {
      setManualCenter(null);
    }
  }, [followUser, model.navigationStatus, model.currentPosition?.[0], model.currentPosition?.[1]]);

  const zoom = clampZoom(manualZoom ?? autoView.zoom);
  const center = manualCenter ?? autoView.center;

  useEffect(() => {
    if (!zoomDeltaSignal || zoomDeltaSignal.nonce <= 0) return;
    setManualZoom((prev) => clampZoom((prev ?? autoView.zoom) + zoomDeltaSignal.delta));
  }, [zoomDeltaSignal?.nonce]);

  const dragStartRef = useRef<{ center: MapCoordinate; zoom: number } | null>(null);
  const pinchBaseDistRef = useRef<number | null>(null);
  const pinchBaseZoomRef = useRef<number>(zoom);
  const didMoveRef = useRef<boolean>(false);
  const lastTapAtRef = useRef<number>(0);
  const viewStateRef = useRef({ center, zoom });
  viewStateRef.current = { center, zoom };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (evt, g) =>
        evt.nativeEvent.touches.length >= 2 || Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: (evt) => {
        onMapGesture?.();
        dragStartRef.current = { ...viewStateRef.current };
        pinchBaseDistRef.current = null;
        didMoveRef.current = evt.nativeEvent.touches.length >= 2;
        if (evt.nativeEvent.touches.length >= 2) {
          const [t1, t2] = evt.nativeEvent.touches;
          pinchBaseDistRef.current = Math.hypot(t2.pageX - t1.pageX, t2.pageY - t1.pageY);
          pinchBaseZoomRef.current = viewStateRef.current.zoom;
        }
      },
      onPanResponderMove: (evt, g) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          didMoveRef.current = true;
          const [t1, t2] = touches;
          const dist = Math.hypot(t2.pageX - t1.pageX, t2.pageY - t1.pageY);
          if (!pinchBaseDistRef.current || pinchBaseDistRef.current < 10) {
            pinchBaseDistRef.current = dist;
            pinchBaseZoomRef.current = viewStateRef.current.zoom;
            return;
          }
          const deltaZoom = Math.round(Math.log2(Math.max(0.25, dist / pinchBaseDistRef.current)));
          const nextZ = clampZoom(pinchBaseZoomRef.current + deltaZoom);
          if (nextZ !== viewStateRef.current.zoom) setManualZoom(nextZ);
          return;
        }
        if (!dragStartRef.current) return;
        if (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4) {
          didMoveRef.current = true;
        }
        const { center: startC, zoom: startZ } = dragStartRef.current;
        const wx = lonToWorldX(startC[0], startZ) - g.dx;
        const wy = latToWorldY(startC[1], startZ) - g.dy;
        setManualCenter([worldXToLon(wx, startZ), worldYToLat(wy, startZ)]);
      },
      onPanResponderRelease: () => {
        dragStartRef.current = null;
        pinchBaseDistRef.current = null;
      },
      onPanResponderTerminate: () => {
        dragStartRef.current = null;
        pinchBaseDistRef.current = null;
      },
    })
  ).current;

  const handleTouchStart = (event: GestureResponderEvent) => {
    didMoveRef.current = event.nativeEvent.touches.length > 1;
  };

  const handleEmptyMapDoubleTap = () => {
    if (didMoveRef.current) {
      lastTapAtRef.current = 0;
      return;
    }
    const now = Date.now();
    if (now - lastTapAtRef.current < 280) {
      lastTapAtRef.current = 0;
      onMapGesture?.();
      setManualZoom((prev) => clampZoom((prev ?? viewStateRef.current.zoom) + 1));
    } else {
      lastTapAtRef.current = now;
    }
  };

  if (!size.width || !size.height) {
    return <View style={styles.container} onLayout={handleLayout} />;
  }

  const centerWorldX = lonToWorldX(center[0], zoom);
  const centerWorldY = latToWorldY(center[1], zoom);
  const topLeftWorldX = centerWorldX - size.width / 2;
  const topLeftWorldY = centerWorldY - size.height / 2;

  const project = ([lon, lat]: MapCoordinate): { x: number; y: number } => ({
    x: lonToWorldX(lon, zoom) - topLeftWorldX,
    y: latToWorldY(lat, zoom) - topLeftWorldY,
  });

  const maxTileIdx = Math.pow(2, zoom) - 1;
  const startTileX = Math.floor(topLeftWorldX / TILE_SIZE);
  const endTileX = Math.ceil((topLeftWorldX + size.width) / TILE_SIZE) - 1;
  const startTileY = Math.max(0, Math.floor(topLeftWorldY / TILE_SIZE));
  const endTileY = Math.min(maxTileIdx, Math.ceil((topLeftWorldY + size.height) / TILE_SIZE) - 1);

  const tiles: React.ReactNode[] = [];
  const tileCount = Math.pow(2, zoom);
  for (let ty = startTileY; ty <= endTileY; ty++) {
    for (let tx = startTileX; tx <= endTileX; tx++) {
      const wrappedTx = ((tx % tileCount) + tileCount) % tileCount;
      tiles.push(
        <View
          key={`${zoom}-${tx}-${ty}`}
          style={[styles.tile, { left: tx * TILE_SIZE - topLeftWorldX, top: ty * TILE_SIZE - topLeftWorldY }]}
        >
          <StreetTile x={wrappedTx} y={ty} zoom={zoom} />
        </View>,
      );
    }
  }

  const routesToDraw =
    model.alternateRoutes.length > 0
      ? model.alternateRoutes
      : model.routeCoordinates.length >= 2
        ? [{ id: 'primary', selected: true, coordinates: model.routeCoordinates }]
        : [];

  const altRoutes = routesToDraw.filter((r) => !r.selected && r.coordinates.length >= 2);
  const selectedRoutes = routesToDraw.filter((r) => r.selected && r.coordinates.length >= 2);

  const userPt = model.currentPosition ? project(model.currentPosition) : null;
  const originPt = model.customOriginCoordinate ? project(model.customOriginCoordinate) : null;
  const destPt = model.destinationCoordinate ? project(model.destinationCoordinate) : null;
  const scaleInfo = computeScaleBar(center[1], zoom);

  const selectedFacility = (model.facilities || []).find((f) => f.selected) || null;
  const selectedFacilityPt = selectedFacility ? project(selectedFacility.coordinate) : null;

  return (
    <View
      style={styles.container}
      onLayout={handleLayout}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleEmptyMapDoubleTap}
      {...panResponder.panHandlers}
    >
      {/* Street tiles and markers use the same viewport projection. */}
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {tiles}
      </View>

      {/* Road-Following Route Polylines, Heading Beam & Live Markers */}
      <Svg
        width={size.width}
        height={size.height}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        {altRoutes.map((route) => {
          const pts = route.coordinates
            .map(project)
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ');
          return (
            <React.Fragment key={`alt-${route.id}`}>
              <Polyline
                points={pts}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={7.5}
                strokeOpacity={0.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Polyline
                points={pts}
                fill="none"
                stroke="#64748B"
                strokeWidth={4.5}
                strokeDasharray="6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </React.Fragment>
          );
        })}

        {selectedRoutes.map((route) => {
          const pts = route.coordinates
            .map(project)
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ');
          return (
            <React.Fragment key={`sel-${route.id}`}>
              <Polyline
                points={pts}
                fill="none"
                stroke="#1D4ED8"
                strokeWidth={11}
                strokeOpacity={0.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Polyline
                points={pts}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={9}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Polyline
                points={pts}
                fill="none"
                stroke="#2563EB"
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </React.Fragment>
          );
        })}

        {(model.landmarks || []).map((lm) => {
          const pt = project(lm.coordinate);
          return (
            <Circle
              key={`lm-${lm.id}`}
              cx={pt.x}
              cy={pt.y}
              r={6.5}
              fill="#7C3AED"
              stroke="#FFFFFF"
              strokeWidth={2}
            />
          );
        })}

        {userPt && (
          <>
            {model.userHeading !== null && (
              <Path
                d={buildHeadingBeamPath(userPt.x, userPt.y, model.userHeading, 48)}
                fill="rgba(37, 99, 235, 0.28)"
              />
            )}
            <Circle cx={userPt.x} cy={userPt.y} r={22} fill="rgba(37, 99, 235, 0.16)" />
            <Circle
              cx={userPt.x}
              cy={userPt.y}
              r={9.5}
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth={3}
            />
          </>
        )}

        {originPt && (
          <>
            <Circle cx={originPt.x} cy={originPt.y} r={16} fill="rgba(22, 163, 74, 0.18)" />
            <Circle
              cx={originPt.x}
              cy={originPt.y}
              r={8.5}
              fill="#16A34A"
              stroke="#FFFFFF"
              strokeWidth={3}
            />
          </>
        )}

        {destPt && (
          <>
            <Circle cx={destPt.x} cy={destPt.y} r={18} fill="rgba(220, 38, 38, 0.2)" />
            <Circle
              cx={destPt.x}
              cy={destPt.y}
              r={9.5}
              fill="#DC2626"
              stroke="#FFFFFF"
              strokeWidth={3.5}
            />
          </>
        )}
      </Svg>

      {/* Interactive ETA Callout Bubbles on Route Preview (Tap to switch routes) */}
      {model.navigationStatus !== 'NAVIGATING' &&
        routesToDraw.map((route, routeIdx) => {
          if (route.coordinates.length < 2 || !route.durationSeconds) return null;
          const frac = route.selected ? 0.5 : routeIdx % 2 === 1 ? 0.35 : 0.65;
          const midIdx = Math.max(0, Math.min(route.coordinates.length - 1, Math.floor(route.coordinates.length * frac)));
          const pt = project(route.coordinates[midIdx]);
          const durText = formatCompactDuration(route.durationSeconds);
          if (!durText) return null;
          return (
            <TouchableOpacity
              key={`eta-${route.id}`}
              style={[
                styles.routeEtaBubble,
                route.selected ? styles.routeEtaBubbleSelected : styles.routeEtaBubbleAlt,
                { left: pt.x - 28, top: pt.y - 14 },
              ]}
              onPress={() => {
                triggerSelectionHaptic();
                onSelectRoute?.(route.id);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: route.selected }}
              accessibilityLabel={`Route option, ${durText}${route.distanceMeters ? `, ${formatCompactDistance(route.distanceMeters)}` : ''}`}
              accessibilityHint="Selects this walking route"
            >
              <Text style={[styles.routeEtaText, route.selected && styles.routeEtaTextSelected]}>
                {durText}
              </Text>
            </TouchableOpacity>
          );
        })}

      {/* Landmark Name Chips when Zoomed In */}
      {zoom >= 15 &&
        (model.landmarks || []).slice(0, 5).map((lm) => {
          const pt = project(lm.coordinate);
          return (
            <View
              key={`lm-lbl-${lm.id}`}
              pointerEvents="none"
              style={[styles.landmarkPill, { left: pt.x + 10, top: pt.y - 10 }]}
            >
              <Text style={styles.landmarkPillText} numberOfLines={1}>
                {lm.name}
              </Text>
            </View>
          );
        })}

      {/* Origin & Destination Labels */}
      {originPt && model.customOriginName && (
        <View
          pointerEvents="none"
          style={[styles.endpointPill, styles.originPill, { left: originPt.x - 52, top: originPt.y - 34 }]}
        >
          <Text style={styles.endpointPillText} numberOfLines={1}>
            Start: {model.customOriginName}
          </Text>
        </View>
      )}

      {destPt && model.destinationName && (
        <View
          pointerEvents="none"
          style={[styles.endpointPill, styles.destPill, { left: destPt.x - 62, top: destPt.y + 14 }]}
        >
          <Text style={styles.endpointPillText} numberOfLines={1}>
            {model.destinationName}
          </Text>
        </View>
      )}

      {/* Tappable Category-Coded Nearby Facility Markers */}
      {(model.facilities || []).map((fac) => {
        const pt = project(fac.coordinate);
        const badge = FACILITY_BADGES[fac.category] || { code: '•', color: '#0F766E' };
        return (
          <TouchableOpacity
            key={`fac-${fac.id}`}
            style={[
              styles.facilityBadge,
              { backgroundColor: badge.color, left: pt.x - 13, top: pt.y - 13 },
              fac.selected && styles.facilityBadgeSelected,
            ]}
            onPress={() => {
              triggerSelectionHaptic();
              onSelectFacility?.(fac.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: fac.selected }}
            accessibilityLabel={`${fac.name}, ${formatCompactDistance(fac.distanceMeters)} away`}
            accessibilityHint="Selects this nearby facility and shows details"
          >
            <Text style={styles.facilityCodeText}>{badge.code}</Text>
          </TouchableOpacity>
        );
      })}

      {/* Floating Callout for Selected Nearby Facility */}
      {selectedFacility && selectedFacilityPt && (
        <View
          pointerEvents="none"
          style={[
            styles.selectedFacilityCallout,
            { left: Math.max(12, Math.min(size.width - 172, selectedFacilityPt.x - 80)), top: Math.max(12, selectedFacilityPt.y - 48) },
          ]}
        >
          <Text style={styles.selectedFacilityTitle} numberOfLines={1}>
            {selectedFacility.name}
          </Text>
          <Text style={styles.selectedFacilitySub}>
            {formatCompactDistance(selectedFacility.distanceMeters)} away
          </Text>
        </View>
      )}

      {/* Tappable Candidate Place Markers + Names */}
      {model.candidatePins.map((pin) => {
        const pt = project(pin.coordinate);
        return (
          <React.Fragment key={`cand-${pin.id}`}>
            <TouchableOpacity
              style={[styles.candidateBadge, { left: pt.x - 15, top: pt.y - 15 }]}
              onPress={() => {
                triggerSelectionHaptic();
                onSelectCandidate?.(pin.index);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Search result ${pin.index}: ${pin.name}`}
              accessibilityHint="Selects this destination and shows route options"
            >
              <Text style={styles.candidateText}>{pin.index}</Text>
            </TouchableOpacity>
            <View pointerEvents="none" style={[styles.candidateLabelPill, { left: pt.x + 17, top: pt.y - 11 }]}>
              <Text style={styles.candidateLabelText} numberOfLines={1}>
                {pin.name}
              </Text>
            </View>
          </React.Fragment>
        );
      })}

      {/* Bottom Scale Bar + Attribution */}
      <View pointerEvents="none" style={styles.bottomMetaRow}>
        <View style={styles.scaleWrap}>
          <Text style={styles.scaleLabel}>{scaleInfo.label}</Text>
          <View style={[styles.scaleBar, { width: scaleInfo.widthPx }]} />
        </View>
        <View style={styles.attribution}>
          <Text style={styles.attributionText}>
            © OpenStreetMap contributors
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  routeEtaBubble: {
    position: 'absolute',
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 5,
  },
  routeEtaBubbleSelected: {
    backgroundColor: '#2563EB',
    borderColor: '#FFFFFF',
  },
  routeEtaBubbleAlt: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderColor: '#64748B',
  },
  routeEtaText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '900',
  },
  routeEtaTextSelected: {
    color: '#FFFFFF',
  },
  landmarkPill: {
    position: 'absolute',
    maxWidth: 130,
    backgroundColor: 'rgba(91, 33, 182, 0.9)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  landmarkPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  endpointPill: {
    position: 'absolute',
    maxWidth: 145,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 4,
  },
  originPill: {
    backgroundColor: '#15803D',
  },
  destPill: {
    backgroundColor: '#B91C1C',
  },
  endpointPillText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  facilityBadge: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  facilityBadgeSelected: {
    borderColor: '#FACC15',
    borderWidth: 3,
    transform: [{ scale: 1.24 }],
  },
  facilityCodeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  selectedFacilityCallout: {
    position: 'absolute',
    width: 160,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 6,
  },
  selectedFacilityTitle: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  selectedFacilitySub: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '700',
  },
  candidateBadge: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F59E0B',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  candidateText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
  },
  candidateLabelPill: {
    position: 'absolute',
    maxWidth: 140,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  candidateLabelText: {
    color: '#0F172A',
    fontSize: 10.5,
    fontWeight: '800',
  },
  tile: { position: 'absolute', width: TILE_SIZE, height: TILE_SIZE, overflow: 'hidden' },
  tileError: { alignSelf: 'center', marginTop: 32, color: '#475569', fontWeight: '600' },
  bottomMetaRow: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scaleWrap: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    alignItems: 'flex-start',
  },
  scaleLabel: {
    color: '#0F172A',
    fontSize: 9.5,
    fontWeight: '800',
    marginBottom: 1,
  },
  scaleBar: {
    height: 3,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#0F172A',
  },
  attribution: {
    flexShrink: 1,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
  },
  attributionText: {
    color: '#334155',
    fontSize: 9.5,
    fontWeight: '600',
  },
});

export default ExpoGoOsmMapFallback;
