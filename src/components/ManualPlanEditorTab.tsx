import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  Combine,
  Crosshair,
  Layers,
  MousePointerClick,
  PenTool,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { LoteRecord, ParcelaFeature, ParcelaFeatureCollection } from '../types/parcela';
import {
  formatDecimalForInput,
  formatSquareMeters,
  parseSurfaceDecimal,
  roundTo2Decimals,
} from '../utils/formatters';
import {
  createNewParcelFeature,
  getPrimaryRingOpenCoords,
  measureFeatureMetrics,
  mergeTwoParcelFeatures,
  suggestNextLotNumber,
  unifyFeaturesByLotNumber,
  withPrimaryRingCoords,
} from '../utils/geometryEditor';

type EditorToolMode = 'edit' | 'merge' | 'draw';
type BaseLayerMode = 'satellite' | 'street';

interface ManualPlanEditorTabProps {
  geojson: ParcelaFeatureCollection | null;
  lotes: LoteRecord[];
  onPublishGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
  ) => Promise<number>;
}

function cloneFeatures(
  fc: ParcelaFeatureCollection | null,
  lotesMap?: Map<string, LoteRecord>
): ParcelaFeature[] {
  if (!fc || !Array.isArray(fc.features)) return [];
  const result: ParcelaFeature[] = [];
  const seenLotServ = new Set<string>();

  const validFeatures = fc.features.filter(
    (f) =>
      f &&
      f.type === 'Feature' &&
      f.geometry &&
      (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')
  );

  validFeatures.forEach((f, idx) => {
    const cloned: ParcelaFeature = JSON.parse(JSON.stringify(f)) as ParcelaFeature;
    const rawNum = String(cloned.properties?.numero_lote ?? '').trim() || String(idx + 1);
    const key = rawNum.toLowerCase();
    const matchingLot = lotesMap?.get(rawNum);
    const alreadyAssignedServ = seenLotServ.has(key);
    seenLotServ.add(key);

    const parsedServ = alreadyAssignedServ
      ? 0
      : parseSurfaceDecimal(
          cloned.properties?.superficie_servidumbre_m2 ??
            matchingLot?.superficie_servidumbre_m2 ??
            0
        );
    const baseServ =
      Number.isFinite(parsedServ) && parsedServ >= 0 ? roundTo2Decimals(parsedServ) : 0;

    if (cloned.geometry.type === 'MultiPolygon') {
      const polyList = cloned.geometry.coordinates as number[][][][];
      polyList.forEach((polyCoords, partIdx) => {
        const partFeat: ParcelaFeature = {
          type: 'Feature',
          properties: {
            ...cloned.properties,
            numero_lote: rawNum,
          },
          geometry: {
            type: 'Polygon',
            coordinates: polyCoords,
          },
        };
        const metrics = measureFeatureMetrics(partFeat);
        const partServ = partIdx === 0 ? baseServ : 0;
        const partUtil = Math.max(0, roundTo2Decimals(metrics.superficie_m2 - partServ));
        result.push({
          ...partFeat,
          properties: {
            ...partFeat.properties,
            numero_lote: rawNum,
            superficie_m2: metrics.superficie_m2,
            superficie_servidumbre_m2: partServ,
            superficie_util_m2: partUtil,
            perimetro_metros: metrics.perimetro_metros,
          },
        });
      });
    } else {
      const metrics = measureFeatureMetrics(cloned);
      const util = Math.max(0, roundTo2Decimals(metrics.superficie_m2 - baseServ));
      result.push({
        ...cloned,
        properties: {
          ...cloned.properties,
          numero_lote: rawNum,
          superficie_m2: metrics.superficie_m2,
          superficie_servidumbre_m2: baseServ,
          superficie_util_m2: util,
          perimetro_metros: metrics.perimetro_metros,
        },
      });
    }
  });

  return result;
}

function makeVertexDivIcon(highlighted = false): L.DivIcon {
  return L.divIcon({
    className: 'amuley-editor-vertex-icon',
    html: `<div class="w-3.5 h-3.5 rounded-full ${
      highlighted
        ? 'bg-amber-400 border-2 border-zinc-900 scale-110'
        : 'bg-white border-2 border-[#1B4332]'
    } shadow-md cursor-grab"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function makeMidpointDivIcon(): L.DivIcon {
  return L.divIcon({
    className: 'amuley-editor-midpoint-icon',
    html: '<div class="w-3 h-3 rounded-full bg-emerald-100/95 border border-[#2D6A4F] text-[#1B4332] text-[9px] font-bold leading-none flex items-center justify-center shadow-xs cursor-pointer">+</div>',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

function makeDrawPointDivIcon(isFirst: boolean, canClose: boolean): L.DivIcon {
  return L.divIcon({
    className: 'amuley-editor-draw-icon',
    html: `<div class="w-3.5 h-3.5 rounded-full ${
      isFirst && canClose
        ? 'bg-emerald-400 border-2 border-zinc-900 ring-4 ring-emerald-300/60 cursor-pointer'
        : 'bg-white border-2 border-blue-700'
    } shadow-md"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

export function ManualPlanEditorTab({
  geojson,
  lotes,
  onPublishGeoJson,
}: ManualPlanEditorTabProps) {
  const lotesMap = useMemo(
    () => new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l])),
    [lotes]
  );

  const [features, setFeatures] = useState<ParcelaFeature[]>(() =>
    cloneFeatures(geojson, lotesMap)
  );
  const [undoStack, setUndoStack] = useState<ParcelaFeature[][]>([]);
  const [dirty, setDirty] = useState(false);

  const [toolMode, setToolMode] = useState<EditorToolMode>('edit');
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('satellite');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(() =>
    geojson && geojson.features.length > 0 ? 0 : null
  );
  const [mergePair, setMergePair] = useState<number[]>([]);
  const [mergeTargetLote, setMergeTargetLote] = useState('');
  const [drawPoints, setDrawPoints] = useState<Array<[number, number]>>([]);
  const [drawLotNumber, setDrawLotNumber] = useState(() =>
    suggestNextLotNumber(cloneFeatures(geojson, lotesMap))
  );

  const [renameDraft, setRenameDraft] = useState('');
  const [servidumbreDraft, setServidumbreDraft] = useState('0');
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);

  // Sync from incoming geojson only when the user does not have unsaved local edits
  useEffect(() => {
    if (dirty) return;
    const next = cloneFeatures(geojson, lotesMap);
    setFeatures(next);
    setSelectedIndex(next.length > 0 ? 0 : null);
    setDrawLotNumber(suggestNextLotNumber(next));
  }, [geojson, lotesMap, dirty]);

  const selectedFeature =
    selectedIndex !== null && features[selectedIndex] ? features[selectedIndex] : null;

  useEffect(() => {
    if (selectedFeature) {
      setRenameDraft(String(selectedFeature.properties?.numero_lote ?? '').trim());
      const parsedServ = parseSurfaceDecimal(
        selectedFeature.properties?.superficie_servidumbre_m2 ?? 0
      );
      setServidumbreDraft(
        formatDecimalForInput(Number.isFinite(parsedServ) && parsedServ >= 0 ? parsedServ : 0)
      );
    } else {
      setRenameDraft('');
      setServidumbreDraft('0');
    }
    setConfirmDeleteIdx(null);
  }, [selectedIndex]);

  // Suggest target lot name when 2 polygons are selected in merge mode
  useEffect(() => {
    if (mergePair.length > 0 && features[mergePair[0]]) {
      setMergeTargetLote(String(features[mergePair[0]].properties?.numero_lote ?? '').trim());
    } else {
      setMergeTargetLote('');
    }
  }, [mergePair, features]);

  // Refs for Leaflet map & mutable state access inside Leaflet handlers
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polygonsLayerRef = useRef<L.LayerGroup | null>(null);
  const verticesLayerRef = useRef<L.LayerGroup | null>(null);
  const drawLayerRef = useRef<L.LayerGroup | null>(null);
  const polygonLayerByIdxRef = useRef<Map<number, L.Polygon>>(new Map());
  const hasFittedRef = useRef(false);

  const featuresRef = useRef(features);
  featuresRef.current = features;
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const drawPointsRef = useRef(drawPoints);
  drawPointsRef.current = drawPoints;

  const pushUndoSnapshot = (snapshot: ParcelaFeature[]) => {
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
    setDirty(true);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setFeatures(previous);
    setSelectedIndex((idx) =>
      idx !== null && idx < previous.length ? idx : previous.length > 0 ? 0 : null
    );
    setMergePair([]);
    setActionError(null);
    setActionSuccess('Última edición deshecha.');
    if (undoStack.length === 1) {
      // Keep dirty true if user wants to compare, or check against original
      setDirty(true);
    }
  };

  const handleResetToSaved = () => {
    const initial = cloneFeatures(geojson, lotesMap);
    setFeatures(initial);
    setUndoStack([]);
    setDirty(false);
    setSelectedIndex(initial.length > 0 ? 0 : null);
    setMergePair([]);
    setDrawPoints([]);
    setDrawLotNumber(suggestNextLotNumber(initial));
    setActionError(null);
    setActionSuccess('Cambios descartados. Se restauró el plano guardado actual.');
  };

  const finishDrawingPolygon = (ptsToClose?: Array<[number, number]>) => {
    const pts = ptsToClose ?? drawPointsRef.current;
    if (pts.length < 3) {
      setActionError('Necesitas marcar al menos 3 puntos en el mapa para crear un polígono.');
      return;
    }
    const finalNum = drawLotNumber.trim() || suggestNextLotNumber(featuresRef.current);

    try {
      const created = createNewParcelFeature(pts, finalNum);
      const next = [...featuresRef.current, created];
      pushUndoSnapshot(featuresRef.current);
      setFeatures(next);
      setDrawPoints([]);
      setToolMode('edit');
      setSelectedIndex(next.length - 1);
      setDrawLotNumber(suggestNextLotNumber(next));
      setActionError(null);
      setActionSuccess(
        `Parcela #${finalNum} creada (${formatSquareMeters(Number(created.properties.superficie_m2))}).`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'No se pudo crear el polígono.');
    }
  };

  const finishDrawingRef = useRef(finishDrawingPolygon);
  finishDrawingRef.current = finishDrawingPolygon;

  // Initialize Leaflet editor map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-34.415, -71.9857],
      zoom: 17,
      zoomControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: false,
    });

    mapRef.current = map;
    polygonsLayerRef.current = L.layerGroup().addTo(map);
    verticesLayerRef.current = L.layerGroup().addTo(map);
    drawLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (toolModeRef.current !== 'draw') return;
      const lat = Number(e.latlng.lat.toFixed(7));
      const lng = Number(e.latlng.lng.toFixed(7));
      setDrawPoints((prev) => [...prev, [lat, lng]]);
      setActionError(null);
    });

    // Ensure proper map sizing when tab renders
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      polygonsLayerRef.current = null;
      verticesLayerRef.current = null;
      drawLayerRef.current = null;
    };
  }, []);

  // Switch tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const url =
      baseLayer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const tileLayer = L.tileLayer(url, {
      maxZoom: 19,
      attribution: baseLayer === 'satellite' ? 'Imágenes © Esri' : '© OpenStreetMap',
    });
    tileLayer.addTo(map);
    tileLayerRef.current = tileLayer;
  }, [baseLayer]);

  // Cursor style based on active mode
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    container.style.cursor = toolMode === 'draw' ? 'crosshair' : '';
  }, [toolMode]);

  // Render all editable parcel polygons
  useEffect(() => {
    const map = mapRef.current;
    const polyGroup = polygonsLayerRef.current;
    if (!map || !polyGroup) return;

    polyGroup.clearLayers();
    polygonLayerByIdxRef.current.clear();

    const bounds = L.latLngBounds([]);

    features.forEach((feat, idx) => {
      const num = String(feat.properties?.numero_lote ?? '').trim();
      const openCoords = getPrimaryRingOpenCoords(feat.geometry);
      if (openCoords.length < 3) return;

      const latLngs = openCoords.map(([lng, lat]) => [lat, lng] as L.LatLngTuple);
      latLngs.forEach((pt) => bounds.extend(pt));

      const selectedNum =
        selectedIndex !== null && features[selectedIndex]
          ? String(features[selectedIndex].properties?.numero_lote ?? '').trim().toLowerCase()
          : null;
      const isEditSelected = toolMode === 'edit' && selectedIndex === idx;
      const isSiblingSelected =
        toolMode === 'edit' &&
        !isEditSelected &&
        selectedNum !== null &&
        num.toLowerCase() === selectedNum;
      const isMergeSelected = toolMode === 'merge' && mergePair.includes(idx);

      const strokeColor = isMergeSelected
        ? '#2563EB'
        : isEditSelected
        ? '#F59E0B'
        : isSiblingSelected
        ? '#D97706'
        : '#22C55E';
      const fillColor = isMergeSelected
        ? '#3B82F6'
        : isEditSelected || isSiblingSelected
        ? '#FBBF24'
        : '#22C55E';

      const poly = L.polygon(latLngs, {
        color: strokeColor,
        weight: isEditSelected || isMergeSelected ? 3.5 : isSiblingSelected ? 2.5 : 2,
        opacity: 1,
        dashArray: isSiblingSelected ? '6 4' : undefined,
        fillColor,
        fillOpacity: isEditSelected || isMergeSelected ? 0.42 : isSiblingSelected ? 0.3 : 0.24,
      });

      const metrics = measureFeatureMetrics(feat);
      poly.bindTooltip(`#${num} · ${formatSquareMeters(metrics.superficie_m2)}`, {
        permanent: true,
        direction: 'center',
        className: 'amuley-lote-permanent-label',
      });

      poly.on('click', (e: L.LeafletMouseEvent) => {
        if (toolModeRef.current === 'draw') {
          // Let click fall through to map so user can draw points inside/on edges if needed
          return;
        }
        L.DomEvent.stopPropagation(e);
        setActionError(null);

        if (toolModeRef.current === 'merge') {
          setMergePair((prev) => {
            if (prev.includes(idx)) return prev.filter((item) => item !== idx);
            if (prev.length >= 2) return [prev[1], idx];
            return [...prev, idx];
          });
          return;
        }

        setSelectedIndex(idx);
      });

      poly.addTo(polyGroup);
      polygonLayerByIdxRef.current.set(idx, poly);
    });

    if (!hasFittedRef.current && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 18 });
      hasFittedRef.current = true;
    }
  }, [features, toolMode, selectedIndex, mergePair]);

  // Render draggable vertices + midpoint (+) handles for selected polygon in 'edit' mode
  useEffect(() => {
    const vertexGroup = verticesLayerRef.current;
    if (!vertexGroup) return;
    vertexGroup.clearLayers();

    if (toolMode !== 'edit' || selectedIndex === null || !features[selectedIndex]) {
      return;
    }

    const activeIdx = selectedIndex;
    const activeFeature = features[activeIdx];
    const openCoords = getPrimaryRingOpenCoords(activeFeature.geometry);
    if (openCoords.length < 3) return;

    // 1. Midpoint "+" handles to insert new vertices along any edge
    for (let i = 0; i < openCoords.length; i++) {
      const nextIdx = (i + 1) % openCoords.length;
      const [lngA, latA] = openCoords[i];
      const [lngB, latB] = openCoords[nextIdx];
      const midLat = (latA + latB) / 2;
      const midLng = (lngA + lngB) / 2;

      const midMarker = L.marker([midLat, midLng], {
        icon: makeMidpointDivIcon(),
        zIndexOffset: 400,
      });

      midMarker.bindTooltip('Clic para insertar vértice', {
        direction: 'top',
        className: 'amuley-lote-tooltip',
      });

      midMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const currFeat = featuresRef.current[activeIdx];
        if (!currFeat) return;
        const currRing = getPrimaryRingOpenCoords(currFeat.geometry);
        const updatedRing = [
          ...currRing.slice(0, i + 1),
          [Number(midLng.toFixed(7)), Number(midLat.toFixed(7))],
          ...currRing.slice(i + 1),
        ];
        const nextFeat = withPrimaryRingCoords(currFeat, updatedRing);
        pushUndoSnapshot(featuresRef.current);
        setFeatures((prev) => prev.map((f, index) => (index === activeIdx ? nextFeat : f)));
        setActionSuccess(
          `Vértice agregado a Parcela #${nextFeat.properties.numero_lote} (${formatSquareMeters(
            Number(nextFeat.properties.superficie_m2)
          )}).`
        );
      });

      midMarker.addTo(vertexGroup);
    }

    // 2. Draggable vertex markers
    openCoords.forEach(([lng, lat], vIdx) => {
      const marker = L.marker([lat, lng], {
        draggable: true,
        icon: makeVertexDivIcon(vIdx === 0),
        zIndexOffset: 600,
      });

      marker.on('drag', () => {
        const pos = marker.getLatLng();
        const poly = polygonLayerByIdxRef.current.get(activeIdx);
        if (!poly) return;
        const liveLatLngs = openCoords.map(([oLng, oLat], k) =>
          k === vIdx
            ? ([pos.lat, pos.lng] as L.LatLngTuple)
            : ([oLat, oLng] as L.LatLngTuple)
        );
        poly.setLatLngs(liveLatLngs);
      });

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        const currFeat = featuresRef.current[activeIdx];
        if (!currFeat) return;
        const currRing = getPrimaryRingOpenCoords(currFeat.geometry);
        const updatedRing = currRing.map((pt, k) =>
          k === vIdx ? [Number(pos.lng.toFixed(7)), Number(pos.lat.toFixed(7))] : pt
        );
        const nextFeat = withPrimaryRingCoords(currFeat, updatedRing);
        pushUndoSnapshot(featuresRef.current);
        setFeatures((prev) => prev.map((f, index) => (index === activeIdx ? nextFeat : f)));
        setActionError(null);
        setActionSuccess(
          `Vértice ajustado · Parcela #${nextFeat.properties.numero_lote}: ${formatSquareMeters(
            Number(nextFeat.properties.superficie_m2)
          )} · ${nextFeat.properties.perimetro_metros} m.`
        );
      });

      marker.on('contextmenu', (e) => {
        L.DomEvent.stopPropagation(e);
        const currFeat = featuresRef.current[activeIdx];
        if (!currFeat) return;
        const currRing = getPrimaryRingOpenCoords(currFeat.geometry);
        if (currRing.length <= 3) {
          setActionError('Un polígono debe conservar al menos 3 vértices.');
          return;
        }
        const updatedRing = currRing.filter((_, k) => k !== vIdx);
        const nextFeat = withPrimaryRingCoords(currFeat, updatedRing);
        pushUndoSnapshot(featuresRef.current);
        setFeatures((prev) => prev.map((f, index) => (index === activeIdx ? nextFeat : f)));
        setActionError(null);
        setActionSuccess('Vértice eliminado.');
      });

      marker.addTo(vertexGroup);
    });
  }, [features, selectedIndex, toolMode]);

  // Render in-progress polygon in 'draw' mode
  useEffect(() => {
    const drawGroup = drawLayerRef.current;
    if (!drawGroup) return;
    drawGroup.clearLayers();

    if (toolMode !== 'draw' || drawPoints.length === 0) return;

    if (drawPoints.length >= 3) {
      L.polygon(drawPoints, {
        color: '#2563EB',
        weight: 2.5,
        dashArray: '6 4',
        fillColor: '#3B82F6',
        fillOpacity: 0.25,
      }).addTo(drawGroup);
    } else if (drawPoints.length === 2) {
      L.polyline(drawPoints, {
        color: '#2563EB',
        weight: 2.5,
        dashArray: '6 4',
      }).addTo(drawGroup);
    }

    drawPoints.forEach(([lat, lng], idx) => {
      const isFirst = idx === 0;
      const canClose = drawPoints.length >= 3;
      const m = L.marker([lat, lng], {
        icon: makeDrawPointDivIcon(isFirst, canClose),
        zIndexOffset: 700,
      });

      if (isFirst && canClose) {
        m.bindTooltip('Clic para cerrar y crear polígono', {
          direction: 'top',
          className: 'amuley-lote-tooltip',
        });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          finishDrawingRef.current(drawPointsRef.current);
        });
      }
      m.addTo(drawGroup);
    });
  }, [toolMode, drawPoints]);

  // Refit bounds on fitTrigger
  useEffect(() => {
    if (fitTrigger === 0) return;
    const map = mapRef.current;
    if (!map) return;
    const bounds = L.latLngBounds([]);
    polygonLayerByIdxRef.current.forEach((poly) => {
      const b = poly.getBounds();
      if (b.isValid()) bounds.extend(b);
    });
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 18, animate: true });
    }
  }, [fitTrigger]);

  const drawPreviewMetrics = useMemo(() => {
    if (drawPoints.length < 3) return null;
    try {
      const draft = createNewParcelFeature(drawPoints, drawLotNumber || 'Nuevo');
      return measureFeatureMetrics(draft);
    } catch {
      return null;
    }
  }, [drawPoints, drawLotNumber]);

  const handleRenameSelected = () => {
    if (selectedIndex === null || !features[selectedIndex]) return;
    const nextNum = renameDraft.trim();
    if (!nextNum) {
      setActionError('El número de lote no puede estar vacío.');
      return;
    }

    const matchingCount = features.filter(
      (f, idx) =>
        idx !== selectedIndex &&
        String(f.properties?.numero_lote ?? '').trim().toLowerCase() ===
          nextNum.toLowerCase()
    ).length;

    pushUndoSnapshot(features);
    setFeatures((prev) =>
      prev.map((f, idx) =>
        idx === selectedIndex
          ? { ...f, properties: { ...f.properties, numero_lote: nextNum } }
          : f
      )
    );
    setActionError(null);
    if (matchingCount > 0) {
      setActionSuccess(
        `Polígono reasignado a Lote #${nextNum}. Al guardar el plano, sus ${matchingCount + 1} partes se unificarán como MultiPolygon en una única ficha de Parcela #${nextNum}.`
      );
    } else {
      setActionSuccess(`Número de lote actualizado a #${nextNum}.`);
    }
  };

  const handleDeleteSelected = (idxToDelete: number) => {
    const removedNum = String(features[idxToDelete]?.properties?.numero_lote ?? '');
    const next = features.filter((_, idx) => idx !== idxToDelete);
    pushUndoSnapshot(features);
    setFeatures(next);
    setConfirmDeleteIdx(null);
    setSelectedIndex(next.length > 0 ? Math.min(idxToDelete, next.length - 1) : null);
    setActionError(null);
    setActionSuccess(`Polígono #${removedNum} eliminado del plano.`);
  };

  const handleMergeSelectedPair = () => {
    if (mergePair.length !== 2) {
      setActionError('Selecciona exactamente 2 polígonos en el mapa para fusionarlos.');
      return;
    }
    const [idxA, idxB] = mergePair;
    const featA = features[idxA];
    const featB = features[idxB];
    if (!featA || !featB) return;

    const targetNum =
      mergeTargetLote.trim() || String(featA.properties?.numero_lote ?? '').trim();
    if (!targetNum) {
      setActionError('Indica un número de lote para el polígono resultante.');
      return;
    }

    try {
      const merged = mergeTwoParcelFeatures(featA, featB, targetNum);
      const removedNums = [idxA, idxB];
      const next = features.filter((_, idx) => !removedNums.includes(idx));
      const insertAt = Math.min(idxA, idxB);
      next.splice(insertAt, 0, merged);

      pushUndoSnapshot(features);
      setFeatures(next);
      setMergePair([]);
      setToolMode('edit');
      setSelectedIndex(insertAt);
      setActionError(null);
      setActionSuccess(
        `Polígonos fusionados en Parcela #${targetNum} (${formatSquareMeters(
          Number(merged.properties.superficie_m2)
        )}).`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudieron unir los polígonos.'
      );
    }
  };

  const handleSaveEditedPlan = async () => {
    if (features.length === 0) {
      setActionError('El plano debe contener al menos una parcela antes de guardar.');
      return;
    }

    setSaving(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const unifiedFeatures = unifyFeaturesByLotNumber(features);
      const multiCount = unifiedFeatures.filter(
        (f) => f.geometry.type === 'MultiPolygon'
      ).length;

      const payload: ParcelaFeatureCollection = {
        type: 'FeatureCollection',
        features: unifiedFeatures,
      };

      const count = await onPublishGeoJson(payload, {
        syncSuperficie: true,
        pruneMissing: true,
      });
      setDirty(false);
      setUndoStack([]);
      const multiNote =
        multiCount > 0
          ? ` (incluye ${multiCount} parcela(s) unificadas como MultiPolygon)`
          : '';
      setActionSuccess(
        `Plano editado guardado en Cloudflare R2 y D1 (${count} parcelas sincronizadas con sus nuevas superficies${multiNote}).`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Error al guardar el plano editado en D1 y R2.'
      );
    } finally {
      setSaving(false);
    }
  };

  const lotGroupStats = useMemo(() => {
    const map = new Map<string, { count: number; totalArea: number; indices: number[] }>();
    features.forEach((feat, idx) => {
      const num = String(feat.properties?.numero_lote ?? '').trim();
      const key = num.toLowerCase();
      const areaM2 = measureFeatureMetrics(feat).superficie_m2;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { count: 1, totalArea: areaM2, indices: [idx] });
      } else {
        existing.count += 1;
        existing.totalArea = roundTo2Decimals(existing.totalArea + areaM2);
        existing.indices.push(idx);
      }
    });
    return map;
  }, [features]);

  const selectedMetrics = selectedFeature ? measureFeatureMetrics(selectedFeature) : null;
  const selectedLotNum = selectedFeature
    ? String(selectedFeature.properties?.numero_lote ?? '').trim()
    : '';
  const selectedGroupInfo = selectedLotNum
    ? lotGroupStats.get(selectedLotNum.toLowerCase())
    : undefined;
  const selectedLotRecord = selectedFeature
    ? lotesMap.get(selectedLotNum)
    : undefined;

  return (
    <div className="space-y-4">
      {/* Top Action & Tool Bar */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setToolMode('edit');
              setDrawPoints([]);
              setMergePair([]);
              setActionError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              toolMode === 'edit'
                ? 'bg-[#2D6A4F] text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Editar Vértices</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setToolMode('merge');
              setDrawPoints([]);
              setMergePair([]);
              setActionError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              toolMode === 'merge'
                ? 'bg-blue-700 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <Combine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unir 2 Polígonos</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setToolMode('draw');
              setMergePair([]);
              setDrawPoints([]);
              setDrawLotNumber(suggestNextLotNumber(features));
              setActionError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              toolMode === 'draw'
                ? 'bg-blue-700 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Dibujar Nuevo Polígono</span>
          </button>

          <div className="h-5 w-px bg-zinc-200 mx-1 hidden sm:block" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:bg-zinc-50 disabled:opacity-45 rounded-lg cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Deshacer ({undoStack.length})</span>
          </button>

          {dirty && (
            <button
              type="button"
              onClick={handleResetToSaved}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restaurar</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty && (
            <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
              Cambios sin guardar
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveEditedPlan}
            disabled={saving || features.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Guardando en D1 y R2...' : 'Guardar Plano Editado'}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {actionSuccess}
        </div>
      )}

      {/* Main Split Workspace: Interactive Map + Precision Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="relative h-[560px] w-full bg-zinc-200">
            <div ref={mapContainerRef} className="w-full h-full z-10" />

            {/* Map Overlay Controls */}
            <div className="absolute top-3 right-3 z-[800] flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setBaseLayer((prev) => (prev === 'satellite' ? 'street' : 'satellite'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/95 hover:bg-white text-zinc-800 border border-zinc-200 rounded-lg shadow-sm cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>{baseLayer === 'satellite' ? 'Satélite' : 'Mapa Vial'}</span>
              </button>
              <button
                type="button"
                onClick={() => setFitTrigger((c) => c + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/95 hover:bg-white text-zinc-800 border border-zinc-200 rounded-lg shadow-sm cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Centrar</span>
              </button>
            </div>

            {/* Bottom contextual helper bar */}
            <div className="absolute bottom-3 left-3 right-3 z-[800] pointer-events-none">
              <div className="inline-block bg-zinc-900/85 backdrop-blur-xs text-white text-[11px] px-3 py-1.5 rounded-lg shadow-sm pointer-events-auto">
                {toolMode === 'edit' && (
                  <span>
                    Haz clic en una parcela · Arrastra los puntos blancos para mover deslindes ·
                    Clic en <strong className="text-emerald-300">(+)</strong> para insertar vértice ·
                    Clic derecho sobre un vértice para quitarlo.
                  </span>
                )}
                {toolMode === 'merge' && (
                  <span>
                    Haz clic en <strong>2 parcelas adyacentes</strong> para fusionarlas con{' '}
                    <code className="text-sky-300">turf.union()</code>.
                  </span>
                )}
                {toolMode === 'draw' && (
                  <span>
                    Haz clic punto por punto sobre el mapa satelital para trazar la nueva parcela ·
                    Haz clic en el primer vértice verde o pulsa <strong>Cerrar y Crear</strong>.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Side Inspector */}
        <div className="lg:col-span-4 space-y-4">
          {toolMode === 'merge' && (
            <div className="rounded-xl border border-blue-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-zinc-900">
                  Unir / Fusionar Polígonos
                </h3>
                <p className="text-xs text-zinc-600 mt-1">
                  Selecciona 2 polígonos colindantes que quedaron divididos para combinarlos en una
                  sola parcela.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg border border-zinc-200 bg-zinc-50">
                  <span className="block text-[11px] text-zinc-500">Polígono A</span>
                  <span className="font-semibold text-zinc-900 font-mono-nums">
                    {mergePair[0] !== undefined && features[mergePair[0]]
                      ? `Parcela #${features[mergePair[0]].properties.numero_lote}`
                      : 'Sin seleccionar'}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg border border-zinc-200 bg-zinc-50">
                  <span className="block text-[11px] text-zinc-500">Polígono B</span>
                  <span className="font-semibold text-zinc-900 font-mono-nums">
                    {mergePair[1] !== undefined && features[mergePair[1]]
                      ? `Parcela #${features[mergePair[1]].properties.numero_lote}`
                      : 'Sin seleccionar'}
                  </span>
                </div>
              </div>

              {mergePair.length === 2 && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    N° de Lote resultante
                  </label>
                  <input
                    type="text"
                    value={mergeTargetLote}
                    onChange={(e) => setMergeTargetLote(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMergeSelectedPair}
                  disabled={mergePair.length !== 2}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Combine className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unir Polígonos</span>
                </button>
                {mergePair.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMergePair([])}
                    className="px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          )}

          {toolMode === 'draw' && (
            <div className="rounded-xl border border-blue-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-zinc-900">
                  Crear Nueva Parcela
                </h3>
                <p className="text-xs text-zinc-600 mt-1">
                  Marca los vértices en el mapa en sentido horario o antihorario.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  N° de Lote asignado
                </label>
                <input
                  type="text"
                  value={drawLotNumber}
                  onChange={(e) => setDrawLotNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200">
                  <span className="block text-[11px] text-zinc-500">Vértices marcados</span>
                  <span className="font-mono-nums font-semibold text-zinc-900">
                    {drawPoints.length}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200">
                  <span className="block text-[11px] text-zinc-500">Área estimada</span>
                  <span className="font-mono-nums font-semibold text-zinc-900">
                    {drawPreviewMetrics
                      ? formatSquareMeters(drawPreviewMetrics.superficie_m2)
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => finishDrawingPolygon()}
                  disabled={drawPoints.length < 3}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cerrar y Crear Polígono</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawPoints((prev) => prev.slice(0, -1))}
                    disabled={drawPoints.length === 0}
                    className="px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 hover:bg-zinc-50 disabled:opacity-45 rounded-lg cursor-pointer"
                  >
                    Quitar último punto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawPoints([]);
                      setToolMode('edit');
                    }}
                    className="px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                  >
                    Cancelar trazo
                  </button>
                </div>
              </div>
            </div>
          )}

          {toolMode === 'edit' && (
            <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
              {selectedFeature && selectedMetrics ? (
                <>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#2D6A4F]">
                        Parcela Seleccionada
                      </span>
                      <h3 className="font-display text-base font-bold text-zinc-900">
                        Lote #{String(selectedFeature.properties?.numero_lote ?? '')}
                      </h3>
                    </div>
                    {selectedLotRecord && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700">
                        {selectedLotRecord.estado}
                      </span>
                    )}
                  </div>

                  {selectedGroupInfo && selectedGroupInfo.count > 1 && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-950">
                      <strong>Parcela dividida ({selectedGroupInfo.count} partes):</strong>{' '}
                      Total unificado Lote #{selectedLotNum}:{' '}
                      <span className="font-mono-nums font-bold">
                        {formatSquareMeters(selectedGroupInfo.totalArea)}
                      </span>
                      . Al guardar se agruparán como <code className="font-mono-nums">MultiPolygon</code> en una sola ficha.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <span className="block text-[11px] text-zinc-500">Sup. Total</span>
                      <span className="font-mono-nums font-bold text-zinc-900">
                        {formatSquareMeters(selectedMetrics.superficie_m2)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
                      <span className="block text-[11px] text-zinc-600">Sup. Útil</span>
                      <span className="font-mono-nums font-bold text-[#2D6A4F]">
                        {formatSquareMeters(
                          Math.max(
                            0,
                            roundTo2Decimals(
                              selectedMetrics.superficie_m2 -
                                Math.max(
                                  0,
                                  Number.isFinite(
                                    parseSurfaceDecimal(
                                      selectedFeature.properties?.superficie_servidumbre_m2 ?? 0
                                    )
                                  )
                                    ? parseSurfaceDecimal(
                                        selectedFeature.properties?.superficie_servidumbre_m2 ?? 0
                                      )
                                    : 0
                                )
                            )
                          )
                        )}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <span className="block text-[11px] text-zinc-500">Perímetro</span>
                      <span className="font-mono-nums font-bold text-zinc-900">
                        {selectedMetrics.perimetro_metros.toLocaleString('es-CL', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        m
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <span className="block text-[11px] text-zinc-500">Vértices</span>
                      <span className="font-mono-nums font-bold text-zinc-900">
                        {selectedMetrics.vertexCount}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie de Servidumbre (m²)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 0 o 642,2"
                      value={servidumbreDraft}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        setServidumbreDraft(rawVal);
                        if (selectedIndex === null) return;
                        const parsed = parseSurfaceDecimal(rawVal);
                        const serv =
                          Number.isFinite(parsed) && parsed >= 0 ? roundTo2Decimals(parsed) : 0;
                        const util = Math.max(
                          0,
                          roundTo2Decimals(selectedMetrics.superficie_m2 - serv)
                        );
                        setDirty(true);
                        setFeatures((prev) =>
                          prev.map((f, idx) =>
                            idx === selectedIndex
                              ? {
                                  ...f,
                                  properties: {
                                    ...f.properties,
                                    superficie_m2: selectedMetrics.superficie_m2,
                                    superficie_servidumbre_m2: serv,
                                    superficie_util_m2: util,
                                  },
                                }
                              : f
                          )
                        );
                      }}
                      className="w-full px-3 py-1.5 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Editar N° de Lote
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="flex-1 px-3 py-1.5 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={handleRenameSelected}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-200">
                    {confirmDeleteIdx === selectedIndex ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteSelected(selectedIndex!)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Confirmar eliminación</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdx(null)}
                          className="px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdx(selectedIndex)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Eliminar Polígono</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-zinc-600">
                  Haz clic sobre cualquier parcela en el mapa para mover sus vértices, cambiar su
                  número de lote o eliminarla.
                </p>
              )}
            </div>
          )}

          {/* Quick Parcel Selector List */}
          <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between text-xs font-semibold text-zinc-700">
              <span>Polígonos en el plano ({features.length})</span>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-zinc-200">
              {features.map((feat, idx) => {
                const num = String(feat.properties?.numero_lote ?? '').trim();
                const areaM2 = Number(feat.properties?.superficie_m2) || 0;
                const group = lotGroupStats.get(num.toLowerCase());
                const partIndex = group ? group.indices.indexOf(idx) + 1 : 1;
                const isMulti = Boolean(group && group.count > 1);
                const isSelected =
                  (toolMode === 'edit' && selectedIndex === idx) ||
                  (toolMode === 'merge' && mergePair.includes(idx));
                return (
                  <button
                    key={`${num}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (toolMode === 'merge') {
                        setMergePair((prev) => {
                          if (prev.includes(idx)) return prev.filter((x) => x !== idx);
                          if (prev.length >= 2) return [prev[1], idx];
                          return [...prev, idx];
                        });
                      } else {
                        setToolMode('edit');
                        setSelectedIndex(idx);
                      }
                    }}
                    className={`w-full px-4 py-2 text-left flex items-center justify-between text-xs transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50 font-semibold' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <span className="font-mono-nums text-zinc-900">
                      Lote #{num}
                      {isMulti && group && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#2D6A4F]">
                          (parte {partIndex}/{group.count})
                        </span>
                      )}
                    </span>
                    <span className="font-mono-nums text-zinc-500">
                      {formatSquareMeters(areaM2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
