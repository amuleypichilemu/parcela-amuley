import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerCode from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw';
import 'maplibre-gl/dist/maplibre-gl.css';
import { bbox as turfBbox, circle as turfCircle } from '@turf/turf';
import type {
  EstadoLote,
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  PuntoMapa360,
  TipoParcelaFilter,
} from '../types/parcela';
import { buildVisionConeGeoJson } from '../utils/tour360';
import {
  computeFeatureCentroid,
  DEFAULT_UF_RATE,
  formatCLP,
  getEstadoColors,
  normalizeEstadoLote,
  normalizeNumeroLote,
} from '../utils/formatters';
import { matchesTipoParcela } from '../utils/parcelFilters';
import {
  computeSelectedLoteCameraTarget,
  getPolygonSelectionStyle,
  MAPLIBRE_3D_CAMERA_CONFIG,
  MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS,
  MAPLIBRE_SATELLITE_SOURCE_CONFIG,
} from '../utils/fullscreenLotRail';

if (
  typeof window !== 'undefined' &&
  typeof Blob !== 'undefined' &&
  typeof URL !== 'undefined' &&
  typeof URL.createObjectURL === 'function' &&
  maplibreWorkerCode
) {
  const sanitizedWorkerCode = maplibreWorkerCode.replace(/\n?\/\/# sourceMappingURL=.*$/m, '');
  const workerBlob = new Blob([sanitizedWorkerCode], { type: 'text/javascript' });
  maplibregl.setWorkerUrl(URL.createObjectURL(workerBlob));
}

export type BaseLayerMode = 'satellite' | 'street';

export interface UserGpsPosition {
  lat: number;
  lng: number;
  accuracy: number;
  simulated?: boolean;
}

interface MapLibreMapProps {
  geojson: ParcelaFeatureCollection | null;
  lotesMap: Map<string, LoteRecord>;
  selectedLoteNumber: string | null;
  statusFilter: 'Todos' | EstadoLote;
  tipoFilter: TipoParcelaFilter;
  baseLayer: BaseLayerMode;
  viewMode3D: boolean;
  fitTrigger: number;
  focusLoteTrigger?: number;
  userPosition: UserGpsPosition | null;
  guidedLoteNumber: string | null;
  centroLat?: number;
  centroLng?: number;
  isFullscreen?: boolean;
  ufRate?: number;
  puntosMapa360?: PuntoMapa360[];
  showTour360Layer?: boolean;
  activeTourPinId?: string | null;
  viewerHeadingDeg?: number;
  viewerFovDeg?: number;
  onSelectTourPin?: (pin: PuntoMapa360) => void;
  onSelectLote: (numeroLote: string) => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

const TERRARIUM_DEM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

function computeBboxTuple(
  features: ParcelaFeature[]
): [[number, number], [number, number]] | null {
  if (!features || features.length === 0) return null;
  try {
    const [minLng, minLat, maxLng, maxLat] = turfBbox({
      type: 'FeatureCollection',
      features: features as unknown as GeoJSON.Feature[],
    });
    if (
      Number.isFinite(minLng) &&
      Number.isFinite(minLat) &&
      Number.isFinite(maxLng) &&
      Number.isFinite(maxLat) &&
      minLng <= maxLng &&
      minLat <= maxLat
    ) {
      return [
        [minLng, minLat],
        [maxLng, maxLat],
      ];
    }
  } catch {
    // Fallback abajo si GeoJSON tiene coordenadas inválidas
  }
  return null;
}

function createLotLabelImage(
  text: string,
  selected: boolean
): { width: number; height: number; data: Uint8Array } {
  const pixelRatio = 2;
  const fontSize = 11 * pixelRatio;
  const padX = 6 * pixelRatio;
  const padY = 3 * pixelRatio;
  const radius = 4 * pixelRatio;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width: 2, height: 2, data: new Uint8Array(16) };
  }

  ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
  const metrics = ctx.measureText(text);
  const textWidth = Math.ceil(metrics.width);
  const width = Math.max(24 * pixelRatio, textWidth + padX * 2);
  const height = fontSize + padY * 2;

  canvas.width = width;
  canvas.height = height;

  // Rounded badge background
  const bg = selected ? '#18181B' : 'rgba(255, 255, 255, 0.94)';
  const border = selected ? '#FFFFFF' : '#374151';
  const fg = selected ? '#FFFFFF' : '#111827';

  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(width - radius, 0);
  ctx.quadraticCurveTo(width, 0, width, radius);
  ctx.lineTo(width, height - radius);
  ctx.quadraticCurveTo(width, height, width - radius, height);
  ctx.lineTo(radius, height);
  ctx.quadraticCurveTo(0, height, 0, height - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();

  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.25 * pixelRatio;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 0.5);

  const img = ctx.getImageData(0, 0, width, height);
  return {
    width,
    height,
    data: new Uint8Array(img.data.buffer),
  };
}

export function MapLibreMap({
  geojson,
  lotesMap,
  selectedLoteNumber,
  statusFilter,
  tipoFilter,
  baseLayer,
  viewMode3D,
  fitTrigger,
  focusLoteTrigger = 0,
  userPosition,
  guidedLoteNumber,
  centroLat,
  centroLng,
  isFullscreen,
  ufRate,
  puntosMapa360 = [],
  showTour360Layer = false,
  activeTourPinId = null,
  viewerHeadingDeg = 0,
  viewerFovDeg = 75,
  onSelectTourPin,
  onSelectLote,
}: MapLibreMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleLoadedRef = useRef(false);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const registeredIconsRef = useRef<Set<string>>(new Set());
  const lastBoundsSignatureRef = useRef<string>('');
  const currentFilteredFeaturesRef = useRef<ParcelaFeature[]>([]);

  const onSelectRef = useRef(onSelectLote);
  onSelectRef.current = onSelectLote;

  const latestPropsRef = useRef({
    geojson,
    lotesMap,
    selectedLoteNumber,
    statusFilter,
    tipoFilter,
    baseLayer,
    viewMode3D,
    userPosition,
    guidedLoteNumber,
    ufRate,
  });
  latestPropsRef.current = {
    geojson,
    lotesMap,
    selectedLoteNumber,
    statusFilter,
    tipoFilter,
    baseLayer,
    viewMode3D,
    userPosition,
    guidedLoteNumber,
    ufRate,
  };

  const applyBaseLayer = (map: maplibregl.Map, mode: BaseLayerMode) => {
    if (!styleLoadedRef.current) return;
    if (map.getLayer('esri-satellite-layer')) {
      map.setLayoutProperty(
        'esri-satellite-layer',
        'visibility',
        mode === 'satellite' ? 'visible' : 'none'
      );
    }
    if (map.getLayer('osm-street-layer')) {
      map.setLayoutProperty(
        'osm-street-layer',
        'visibility',
        mode === 'street' ? 'visible' : 'none'
      );
    }
  };

  const applyViewMode3D = (map: maplibregl.Map, is3D: boolean, animate = true) => {
    if (!styleLoadedRef.current) return;
    if (is3D) {
      map.setTerrain({
        source: 'terrain-dem',
        exaggeration: 1.4,
      });
      map.setSky({
        'sky-color': '#78B6E8',
        'horizon-color': '#E6F2FA',
        'fog-color': '#DCE9F2',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.8,
        'fog-ground-blend': 0.45,
        'atmosphere-blend': 0.85,
      });
      map.dragRotate.enable();
      map.touchPitch.enable();
      if (animate) {
        map.easeTo({
          pitch: MAPLIBRE_3D_CAMERA_CONFIG.pitch,
          bearing: MAPLIBRE_3D_CAMERA_CONFIG.bearing,
          duration: 900,
        });
      } else {
        map.jumpTo({
          pitch: MAPLIBRE_3D_CAMERA_CONFIG.pitch,
          bearing: MAPLIBRE_3D_CAMERA_CONFIG.bearing,
        });
      }
    } else {
      map.setTerrain(null);
      map.setSky({ 'atmosphere-blend': 0 });
      map.dragRotate.disable();
      map.touchPitch.disable();
      if (animate) {
        map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      } else {
        map.jumpTo({ pitch: 0, bearing: 0 });
      }
    }
  };

  const syncParcelsData = (map: maplibregl.Map) => {
    if (!styleLoadedRef.current) return;
    const {
      geojson: currentGeo,
      lotesMap: currentLotes,
      selectedLoteNumber: currentSelected,
      statusFilter: currentStatus,
      tipoFilter: currentTipo,
      ufRate: currentUfRate,
    } = latestPropsRef.current;

    const parcelasSrc = map.getSource('parcelas-src') as maplibregl.GeoJSONSource | undefined;
    const labelsSrc = map.getSource('parcelas-labels-src') as maplibregl.GeoJSONSource | undefined;
    if (!parcelasSrc || !labelsSrc) return;

    if (!currentGeo || currentGeo.features.length === 0) {
      currentFilteredFeaturesRef.current = [];
      parcelasSrc.setData(EMPTY_FC);
      labelsSrc.setData(EMPTY_FC);
      return;
    }

    const filteredFeatures = currentGeo.features.filter((feature) => {
      const rawNum = String(feature.properties?.numero_lote ?? '').trim();
      const num = normalizeNumeroLote(rawNum) || rawNum;
      const lote = currentLotes.get(num) ?? currentLotes.get(rawNum);
      const estado = normalizeEstadoLote(lote?.estado ?? feature.properties?.estado);
      const matchesStatus = currentStatus === 'Todos' || estado === currentStatus;
      const matchesTipo = matchesTipoParcela(lote, currentTipo);
      return matchesStatus && matchesTipo;
    });

    currentFilteredFeaturesRef.current = filteredFeatures;

    const styledFeatures: GeoJSON.Feature[] = [];
    const labelFeatures: GeoJSON.Feature[] = [];
    const normalizedSelected = currentSelected
      ? normalizeNumeroLote(currentSelected) || currentSelected
      : null;
    const hasSelection = Boolean(normalizedSelected);

    for (const feature of filteredFeatures) {
      const rawNum = String(feature.properties?.numero_lote ?? '').trim();
      const num = normalizeNumeroLote(rawNum) || rawNum;
      const lote = currentLotes.get(num) ?? currentLotes.get(rawNum);
      const estado: EstadoLote = normalizeEstadoLote(lote?.estado ?? feature.properties?.estado);
      const colors = getEstadoColors(estado);
      const isSelected = Boolean(normalizedSelected && num === normalizedSelected);
      const selectionStyle = getPolygonSelectionStyle(isSelected, hasSelection, colors.stroke);
      const effectiveClp = lote
        ? lote.precio_modo_master === 'clp'
          ? lote.precio_clp
          : Math.round(lote.precio_uf * (currentUfRate || DEFAULT_UF_RATE))
        : 0;
      const priceLabel =
        estado === 'Vendido' ? '' : lote ? formatCLP(effectiveClp) : 'Consultar';

      const iconId = `lot-label-${num}-${isSelected ? 'sel' : 'std'}`;
      if (!registeredIconsRef.current.has(iconId) && !map.hasImage(iconId)) {
        const img = createLotLabelImage(`#${num}`, isSelected);
        map.addImage(
          iconId,
          { width: img.width, height: img.height, data: img.data },
          { pixelRatio: 2 }
        );
        registeredIconsRef.current.add(iconId);
      }

      styledFeatures.push({
        type: 'Feature',
        geometry: feature.geometry as GeoJSON.Geometry,
        properties: {
          numero_lote: num,
          estado,
          priceLabel,
          isSelected: selectionStyle.isSelected,
          isDimmed: selectionStyle.isDimmed,
          fillColor: colors.fill,
          strokeColor: selectionStyle.strokeColor,
          fillOpacity: selectionStyle.fillOpacity,
          lineWidth: selectionStyle.lineWidth,
          lineOpacity: selectionStyle.lineOpacity,
        },
      });

      const centroid = computeFeatureCentroid(feature);
      if (centroid) {
        labelFeatures.push({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [centroid[1], centroid[0]],
          },
          properties: {
            numero_lote: num,
            labelIcon: iconId,
          },
        });
      }
    }

    parcelasSrc.setData({
      type: 'FeatureCollection',
      features: styledFeatures,
    });

    labelsSrc.setData({
      type: 'FeatureCollection',
      features: labelFeatures,
    });

    // Auto-encuadre automático con turf.bbox apenas carga o cambia el GeoJSON
    const allBbox = computeBboxTuple(currentGeo.features);
    if (allBbox) {
      const signature = `${currentGeo.features.length}:${allBbox[0][0].toFixed(5)},${allBbox[0][1].toFixed(5)},${allBbox[1][0].toFixed(5)},${allBbox[1][1].toFixed(5)}`;
      if (signature !== lastBoundsSignatureRef.current) {
        lastBoundsSignatureRef.current = signature;
        const targetBbox = computeBboxTuple(filteredFeatures) ?? allBbox;
        map.fitBounds(targetBbox, {
          padding: 45,
          maxZoom: 17.2,
          duration: 800,
        });
      }
    }
  };

  const syncGpsData = (map: maplibregl.Map) => {
    if (!styleLoadedRef.current) return;
    const {
      userPosition: pos,
      guidedLoteNumber: guided,
      geojson: currentGeo,
    } = latestPropsRef.current;

    const accSrc = map.getSource('gps-accuracy-src') as maplibregl.GeoJSONSource | undefined;
    const pointSrc = map.getSource('gps-point-src') as maplibregl.GeoJSONSource | undefined;
    const guideSrc = map.getSource('gps-guide-src') as maplibregl.GeoJSONSource | undefined;
    if (!accSrc || !pointSrc || !guideSrc) return;

    if (!pos) {
      accSrc.setData(EMPTY_FC);
      pointSrc.setData(EMPTY_FC);
      guideSrc.setData(EMPTY_FC);
      return;
    }

    const radiusKm = Math.max(0.003, Math.min(pos.accuracy || 10, 80) / 1000);
    const accCircle = turfCircle([pos.lng, pos.lat], radiusKm, {
      steps: 48,
      units: 'kilometers',
    });

    accSrc.setData({
      type: 'FeatureCollection',
      features: [accCircle as GeoJSON.Feature],
    });

    pointSrc.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [pos.lng, pos.lat],
          },
          properties: {
            label: pos.simulated ? 'Posición simulada en terreno' : 'Tu ubicación GPS',
          },
        },
      ],
    });

    if (guided && currentGeo) {
      const normalizedGuided = normalizeNumeroLote(guided) || guided;
      const targetFeature = currentGeo.features.find((f) => {
        const raw = String(f.properties?.numero_lote ?? '').trim();
        return (normalizeNumeroLote(raw) || raw) === normalizedGuided;
      });
      const targetCentroid = computeFeatureCentroid(targetFeature);
      if (targetCentroid) {
        guideSrc.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [pos.lng, pos.lat],
                  [targetCentroid[1], targetCentroid[0]],
                ],
              },
              properties: {},
            },
          ],
        });
        return;
      }
    }

    guideSrc.setData(EMPTY_FC);
  };

  // Initialize MapLibre GL JS once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialBase = latestPropsRef.current.baseLayer;
    const initLng =
      typeof centroLng === 'number' && Number.isFinite(centroLng) ? centroLng : -71.9857;
    const initLat =
      typeof centroLat === 'number' && Number.isFinite(centroLat) ? centroLat : -34.415;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: [initLng, initLat],
      zoom: 16.5,
      pitch: 0,
      bearing: 0,
      maxPitch: MAPLIBRE_3D_CAMERA_CONFIG.maxPitch,
      maxZoom: 17.2,
      dragRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          'esri-satellite': {
            ...MAPLIBRE_SATELLITE_SOURCE_CONFIG,
            tiles: [...MAPLIBRE_SATELLITE_SOURCE_CONFIG.tiles],
          },
          'osm-street': {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            maxzoom: 19,
            attribution: '© OpenStreetMap contributors',
          },
          'terrain-dem': {
            type: 'raster-dem',
            tiles: [TERRARIUM_DEM_URL],
            tileSize: 256,
            encoding: 'terrarium',
            maxzoom: 15,
          },
          'parcelas-src': {
            type: 'geojson',
            data: EMPTY_FC,
          },
          'parcelas-labels-src': {
            type: 'geojson',
            data: EMPTY_FC,
          },
          'gps-accuracy-src': {
            type: 'geojson',
            data: EMPTY_FC,
          },
          'gps-point-src': {
            type: 'geojson',
            data: EMPTY_FC,
          },
          'gps-guide-src': {
            type: 'geojson',
            data: EMPTY_FC,
          },
        },
        layers: [
          {
            id: 'esri-satellite-layer',
            type: 'raster',
            source: 'esri-satellite',
            layout: {
              visibility: initialBase === 'satellite' ? 'visible' : 'none',
            },
          },
          {
            id: 'osm-street-layer',
            type: 'raster',
            source: 'osm-street',
            layout: {
              visibility: initialBase === 'street' ? 'visible' : 'none',
            },
          },
          {
            id: 'gps-accuracy-fill',
            type: 'fill',
            source: 'gps-accuracy-src',
            paint: {
              'fill-color': '#3B82F6',
              'fill-opacity': 0.14,
            },
          },
          {
            id: 'gps-accuracy-line',
            type: 'line',
            source: 'gps-accuracy-src',
            paint: {
              'line-color': '#2563EB',
              'line-width': 1.5,
            },
          },
          {
            id: 'parcelas-fill',
            type: 'fill',
            source: 'parcelas-src',
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': ['get', 'fillOpacity'],
            },
          },
          {
            id: 'parcelas-line',
            type: 'line',
            source: 'parcelas-src',
            paint: {
              'line-color': ['get', 'strokeColor'],
              'line-width': ['get', 'lineWidth'],
              'line-opacity': ['get', 'lineOpacity'],
            },
          },
          {
            id: 'parcelas-selected-glow-line',
            type: 'line',
            source: 'parcelas-src',
            filter: ['==', ['get', 'isSelected'], true],
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': 8,
              'line-opacity': 0.92,
              'line-blur': 1.5,
            },
          },
          {
            id: 'parcelas-selected-emerald-line',
            type: 'line',
            source: 'parcelas-src',
            filter: ['==', ['get', 'isSelected'], true],
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': '#34D399',
              'line-width': 4,
              'line-opacity': 1,
            },
          },
          {
            id: 'parcelas-hover-fill',
            type: 'fill',
            source: 'parcelas-src',
            filter: ['==', ['get', 'numero_lote'], ''],
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': 0.58,
            },
          },
          {
            id: 'parcelas-hover-line',
            type: 'line',
            source: 'parcelas-src',
            filter: ['==', ['get', 'numero_lote'], ''],
            paint: {
              'line-color': '#18181B',
              'line-width': 3.5,
            },
          },
          {
            id: 'gps-guide-line',
            type: 'line',
            source: 'gps-guide-src',
            paint: {
              'line-color': '#2563EB',
              'line-width': 3,
              'line-dasharray': [2, 1.5],
              'line-opacity': 0.9,
            },
          },
          {
            id: 'gps-point-circle',
            type: 'circle',
            source: 'gps-point-src',
            paint: {
              'circle-radius': 7,
              'circle-color': '#2563EB',
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 2.5,
            },
          },
          {
            id: 'parcelas-labels',
            type: 'symbol',
            source: 'parcelas-labels-src',
            layout: {
              'icon-image': ['get', 'labelIcon'],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'icon-size': 1,
            },
          },
        ],
      },
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      'bottom-right'
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'amuley-maplibre-popup',
      offset: 12,
    });
    popupRef.current = popup;
    mapRef.current = map;

    map.on('load', () => {
      styleLoadedRef.current = true;
      applyBaseLayer(map, latestPropsRef.current.baseLayer);
      syncParcelsData(map);
      syncGpsData(map);
      applyViewMode3D(map, latestPropsRef.current.viewMode3D, false);
    });

    map.on('mousemove', 'parcelas-fill', (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const props = feature.properties ?? {};
      const num = String(props.numero_lote ?? '').trim();
      const estado = String(props.estado ?? 'Disponible');
      const priceLabel = String(props.priceLabel ?? 'Consultar');

      map.getCanvas().style.cursor = 'pointer';
      map.setFilter('parcelas-hover-fill', ['==', ['get', 'numero_lote'], num]);
      map.setFilter('parcelas-hover-line', ['==', ['get', 'numero_lote'], num]);

      popup
        .setLngLat(e.lngLat)
        .setText(
          estado === 'Vendido' || !priceLabel
            ? `Parcela #${num} · ${estado}`
            : `Parcela #${num} · ${estado} · ${priceLabel}`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'parcelas-fill', () => {
      map.getCanvas().style.cursor = '';
      map.setFilter('parcelas-hover-fill', ['==', ['get', 'numero_lote'], '']);
      map.setFilter('parcelas-hover-line', ['==', ['get', 'numero_lote'], '']);
      popup.remove();
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (!styleLoadedRef.current) return;
      const hits = map.queryRenderedFeatures(e.point, {
        layers: ['parcelas-labels', 'parcelas-fill'],
      });
      const feature = hits[0];
      const num = String(feature?.properties?.numero_lote ?? '').trim();
      if (num) {
        onSelectRef.current(num);
      }
    });

    map.on('mousemove', 'gps-point-circle', (e: maplibregl.MapLayerMouseEvent) => {
      const label = String(e.features?.[0]?.properties?.label ?? 'Tu ubicación GPS');
      map.getCanvas().style.cursor = 'pointer';
      popup.setLngLat(e.lngLat).setText(label).addTo(map);
    });

    map.on('mouseleave', 'gps-point-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.resize();
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      popup.remove();
      popupRef.current = null;
      registeredIconsRef.current.clear();
      styleLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Toggle base map visibility ('satellite' vs 'street')
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyBaseLayer(map, baseLayer);
  }, [baseLayer]);

  // Toggle 2D Plano vs 3D Relieve Real
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyViewMode3D(map, viewMode3D, true);
  }, [viewMode3D]);

  // Resize MapLibre GL canvas whenever fullscreen toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const rafId = requestAnimationFrame(() => {
      map.resize();
    });
    const timerId = window.setTimeout(() => {
      map.resize();
    }, 80);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [isFullscreen]);

  // Update dynamic GeoJSON polygons & labels whenever parcels/filters/selection change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    syncParcelsData(map);
  }, [geojson, lotesMap, selectedLoteNumber, statusFilter, tipoFilter, ufRate]);

  // Update live GPS accuracy, marker, and guide line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    syncGpsData(map);
  }, [userPosition, guidedLoteNumber, geojson]);

  // Refit bounds when user clicks "Centrar" or changes environment filter
  useEffect(() => {
    if (fitTrigger === 0) return;
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const targetFeatures =
      currentFilteredFeaturesRef.current.length > 0
        ? currentFilteredFeaturesRef.current
        : geojson?.features ?? [];
    const bbox = computeBboxTuple(targetFeatures);
    if (bbox) {
      map.fitBounds(bbox, {
        padding: 45,
        maxZoom: 17.2,
        duration: 800,
      });
    }
  }, [fitTrigger, geojson]);

  // Smoothly focus camera on selected parcel polygon when triggered from fullscreen rail or table
  useEffect(() => {
    if (focusLoteTrigger === 0) return;
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const { selectedLoteNumber: targetNum, geojson: currentGeo } = latestPropsRef.current;
    if (!targetNum) return;

    const target = computeSelectedLoteCameraTarget(currentGeo, targetNum);
    if (target) {
      map.fitBounds(target.bounds, MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS);
      return;
    }

    if (typeof centroLng === 'number' && typeof centroLat === 'number') {
      map.flyTo({
        center: [centroLng, centroLat],
        zoom: MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS.maxZoom,
        duration: MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS.duration,
      });
    }
  }, [focusLoteTrigger, centroLat, centroLng]);

  // 360° Map Pins + Live Vision Cone overlay
  const tourMarkersRef = useRef<maplibregl.Marker[]>([]);
  const tourPins = puntosMapa360;
  const onSelectTourPinRef = useRef(onSelectTourPin);
  onSelectTourPinRef.current = onSelectTourPin;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    tourMarkersRef.current.forEach((m) => m.remove());
    tourMarkersRef.current = [];

    if (!showTour360Layer || !tourPins || tourPins.length === 0) return;

    tourPins.forEach((pin) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-testid', `map-pin-360-${pin.id}`);
      btn.setAttribute('aria-label', `Ver panorama 360° ${pin.titulo}`);
      const isActive = pin.id === activeTourPinId;
      btn.className = `flex items-center justify-center rounded-full border-2 shadow-lg transition-transform duration-150 cursor-pointer ${
        isActive
          ? 'h-10 w-10 scale-110 border-white bg-emerald-600 text-white'
          : 'h-9 w-9 border-white bg-stone-900/90 text-white hover:scale-110 hover:bg-emerald-700'
      }`;
      btn.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>';
      btn.title = `${pin.titulo} · 360°`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectTourPinRef.current?.(pin);
      });

      const marker = new maplibregl.Marker({ element: btn })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      tourMarkersRef.current.push(marker);
    });

    return () => {
      tourMarkersRef.current.forEach((m) => m.remove());
      tourMarkersRef.current = [];
    };
  }, [showTour360Layer, tourPins, activeTourPinId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const coneSourceId = 'tour360-cone-src';
    const coneFillId = 'tour360-cone-fill';
    const coneLineId = 'tour360-cone-line';

    const activePin =
      showTour360Layer && activeTourPinId
        ? tourPins.find((p) => p.id === activeTourPinId) || null
        : null;

    const fc: GeoJSON.FeatureCollection = activePin
      ? {
          type: 'FeatureCollection',
          features: [
            buildVisionConeGeoJson(
              activePin.lng,
              activePin.lat,
              viewerHeadingDeg,
              viewerFovDeg,
              140
            ),
          ],
        }
      : EMPTY_FC;

    const existing = map.getSource(coneSourceId) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(fc);
    } else if (activePin) {
      map.addSource(coneSourceId, { type: 'geojson', data: fc });
      map.addLayer({
        id: coneFillId,
        type: 'fill',
        source: coneSourceId,
        paint: {
          'fill-color': '#10b981',
          'fill-opacity': 0.28,
        },
      });
      map.addLayer({
        id: coneLineId,
        type: 'line',
        source: coneSourceId,
        paint: {
          'line-color': '#059669',
          'line-width': 2,
        },
      });
    }
  }, [showTour360Layer, activeTourPinId, viewerHeadingDeg, viewerFovDeg, tourPins]);

  return (
    <div className="amuley-map-container relative w-full h-full">
      <div ref={containerRef} className="w-full h-full z-10" />
    </div>
  );
}
