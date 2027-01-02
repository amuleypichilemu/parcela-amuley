import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Crosshair,
  ImagePlus,
  Layers,
  MapPin,
  Maximize2,
  MoveRight,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoMapa360,
  Tour360Collection,
  Tour360Hotspot,
  Tour360Scene,
} from '../../types/parcela';
import {
  TOUR_360_CATEGORIES,
  buildParcelasLabelPoints,
  computeParcelasBounds,
  createTourId,
  formatBytesCompact,
  normalizePuntosMapa360,
  normalizeRecorridos360,
  optimize360ImageFile,
  sortTourScenes,
  upload360Queue,
  type Optimized360Result,
  type Tour360QueueProgress,
} from '../../utils/tour360';
import {
  detect360ImageGps,
  parseManualCoordsInput,
} from '../../utils/gps360';
import { Tour360Viewer } from '../Tour360Viewer';

interface Tour360AdminTabProps {
  config: ProjectConfig;
  geojson?: ParcelaFeatureCollection | null;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
  onUpload360Media: (optimized: Optimized360Result) => Promise<{ url: string; r2_key?: string }>;
}

const DEFAULT_CENTER: [number, number] = [-72.011, -34.392];
const EMPTY_FC: ParcelaFeatureCollection = { type: 'FeatureCollection', features: [] };

function createAdminLotLabelImage(text: string): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const ratio = 2;
  const fontSize = 10 * ratio;
  const padX = 5 * ratio;
  const padY = 2.5 * ratio;
  const radius = 4 * ratio;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width: 2, height: 2, data: new Uint8Array(16) };
  }

  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const width = Math.max(20 * ratio, Math.ceil(ctx.measureText(text).width) + padX * 2);
  const height = fontSize + padY * 2;
  canvas.width = width;
  canvas.height = height;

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

  ctx.fillStyle = 'rgba(24, 24, 27, 0.78)';
  ctx.fill();
  ctx.lineWidth = 1.2 * ratio;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.stroke();

  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, width / 2, height / 2 + 0.5);

  const img = ctx.getImageData(0, 0, width, height);
  return { width, height, data: new Uint8Array(img.data.buffer) };
}

export function Tour360AdminTab({
  config,
  geojson = null,
  onSaveConfig,
  onUpload360Media,
}: Tour360AdminTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<'recorridos' | 'mapa'>('recorridos');
  const [recorridos, setRecorridos] = useState<Tour360Collection[]>(() =>
    normalizeRecorridos360(config.contenido_web?.recorridos_360 ?? [])
  );
  const [puntosMapa, setPuntosMapa] = useState<PuntoMapa360[]>(() =>
    normalizePuntosMapa360(config.contenido_web?.puntos_mapa_360 ?? [])
  );

  useEffect(() => {
    setRecorridos(normalizeRecorridos360(config.contenido_web?.recorridos_360 ?? []));
  }, [config.contenido_web?.recorridos_360]);

  useEffect(() => {
    setPuntosMapa(normalizePuntosMapa360(config.contenido_web?.puntos_mapa_360 ?? []));
  }, [config.contenido_web?.puntos_mapa_360]);

  const [selectedTourId, setSelectedTourId] = useState<string>(
    () => recorridos[0]?.id || ''
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => recorridos[0]?.escenas[0]?.id || ''
  );
  const [selectedPinId, setSelectedPinId] = useState<string>(
    () => puntosMapa[0]?.id || ''
  );

  // Hotspot placement state
  const [placementActive, setPlacementActive] = useState(false);
  const [newHotspotTargetId, setNewHotspotTargetId] = useState('');
  const [newHotspotLabel, setNewHotspotLabel] = useState('');

  // New collection form state
  const [newTourTitle, setNewTourTitle] = useState('');
  const [newTourCategory, setNewTourCategory] = useState<string>('Entorno');
  const [newTourDesc, setNewTourDesc] = useState('');

  // Upload queue & save status
  const [uploadProgress, setUploadProgress] = useState<Tour360QueueProgress | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pinUploading, setPinUploading] = useState(false);
  const [pinDragOver, setPinDragOver] = useState(false);
  const [manualCoordsInput, setManualCoordsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  const selectedTour = useMemo(
    () => recorridos.find((t) => t.id === selectedTourId) || recorridos[0] || null,
    [recorridos, selectedTourId]
  );

  const selectedScenes = useMemo(
    () => (selectedTour ? sortTourScenes(selectedTour.escenas) : []),
    [selectedTour]
  );

  const selectedScene = useMemo(
    () => selectedScenes.find((s) => s.id === selectedSceneId) || selectedScenes[0] || null,
    [selectedScenes, selectedSceneId]
  );

  const otherScenesInTour = useMemo(
    () => selectedScenes.filter((s) => s.id !== selectedScene?.id),
    [selectedScenes, selectedScene?.id]
  );

  useEffect(() => {
    if (selectedTour && selectedTour.id !== selectedTourId) {
      setSelectedTourId(selectedTour.id);
    }
  }, [selectedTour, selectedTourId]);

  useEffect(() => {
    if (selectedScene && selectedScene.id !== selectedSceneId) {
      setSelectedSceneId(selectedScene.id);
    }
  }, [selectedScene, selectedSceneId]);

  useEffect(() => {
    if (otherScenesInTour.length > 0 && !otherScenesInTour.some((s) => s.id === newHotspotTargetId)) {
      setNewHotspotTargetId(otherScenesInTour[0].id);
    }
    if (otherScenesInTour.length === 0) {
      setNewHotspotTargetId('');
      setPlacementActive(false);
    }
  }, [otherScenesInTour, newHotspotTargetId]);

  // Keep selectedPinId valid when switching projects or updating pins
  useEffect(() => {
    if (puntosMapa.length === 0) {
      if (selectedPinId) setSelectedPinId('');
      return;
    }
    if (!selectedPinId || !puntosMapa.some((p) => p.id === selectedPinId)) {
      setSelectedPinId(puntosMapa[0].id);
    }
  }, [puntosMapa, selectedPinId]);

  // Admin MapLibre pin picker (mounts only inside the "mapa" sub-tab)
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const addedLabelIconsRef = useRef<Set<string>>(new Set());
  const selectedPinIdRef = useRef(selectedPinId);
  selectedPinIdRef.current = selectedPinId;

  const projectCenter: [number, number] = useMemo(() => {
    const lat = Number(config.centro_lat);
    const lng = Number(config.centro_lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.1 && Math.abs(lng) > 0.1) {
      return [lng, lat];
    }
    return DEFAULT_CENTER;
  }, [config.centro_lat, config.centro_lng]);

  const activeBounds = useMemo(() => computeParcelasBounds(geojson), [geojson]);
  const labelPoints = useMemo(() => buildParcelasLabelPoints(geojson), [geojson]);
  const polygonCount = geojson?.features?.length ?? 0;

  const projectCenterRef = useRef(projectCenter);
  projectCenterRef.current = projectCenter;
  const geojsonRef = useRef<ParcelaFeatureCollection | null>(geojson);
  geojsonRef.current = geojson;
  const labelPointsRef = useRef(labelPoints);
  labelPointsRef.current = labelPoints;
  const activeBoundsRef = useRef(activeBounds);
  activeBoundsRef.current = activeBounds;

  const syncMapParcelasAndFrame = (map: maplibregl.Map, animate = true) => {
    const fc = geojsonRef.current ?? EMPTY_FC;
    const labels = labelPointsRef.current;

    const parcelasSrc = map.getSource('admin-parcelas-src') as maplibregl.GeoJSONSource | undefined;
    if (parcelasSrc) {
      parcelasSrc.setData(fc as unknown as GeoJSON.FeatureCollection);
    }

    for (const feat of labels.features) {
      const iconId = feat.properties.labelIcon;
      if (!addedLabelIconsRef.current.has(iconId) && !map.hasImage(iconId)) {
        const img = createAdminLotLabelImage(feat.properties.numero_lote);
        map.addImage(iconId, img, { pixelRatio: 2 });
        addedLabelIconsRef.current.add(iconId);
      }
    }

    const labelsSrc = map.getSource('admin-parcelas-labels-src') as maplibregl.GeoJSONSource | undefined;
    if (labelsSrc) {
      labelsSrc.setData(labels as unknown as GeoJSON.FeatureCollection);
    }

    const bounds = activeBoundsRef.current;
    if (bounds) {
      map.fitBounds(bounds, {
        padding: 36,
        maxZoom: 17.5,
        duration: animate ? 450 : 0,
      });
    } else if (animate) {
      map.flyTo({
        center: projectCenterRef.current,
        zoom: 14.5,
        duration: 450,
      });
    } else {
      map.jumpTo({
        center: projectCenterRef.current,
        zoom: 14.5,
      });
    }
  };

  useEffect(() => {
    if (activeSubTab !== 'mapa') return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const addedIcons = addedLabelIconsRef.current;
    addedIcons.clear();
    mapLoadedRef.current = false;

    const map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {
          esri: {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            attribution: 'Esri Satellite',
          },
          'admin-parcelas-src': {
            type: 'geojson',
            data: (geojsonRef.current ?? EMPTY_FC) as unknown as GeoJSON.FeatureCollection,
          },
          'admin-parcelas-labels-src': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          { id: 'esri-sat', type: 'raster', source: 'esri' },
          {
            id: 'admin-parcelas-fill',
            type: 'fill',
            source: 'admin-parcelas-src',
            paint: {
              'fill-color': '#FFFFFF',
              'fill-opacity': 0.08,
            },
          },
          {
            id: 'admin-parcelas-line',
            type: 'line',
            source: 'admin-parcelas-src',
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': 'rgba(255, 255, 255, 0.85)',
              'line-width': 1.8,
              'line-opacity': 0.88,
            },
          },
          {
            id: 'admin-parcelas-labels',
            type: 'symbol',
            source: 'admin-parcelas-labels-src',
            layout: {
              'icon-image': ['get', 'labelIcon'],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'icon-size': 1,
            },
          },
        ],
      },
      center: projectCenterRef.current,
      zoom: 14.5,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    map.on('load', () => {
      mapLoadedRef.current = true;
      syncMapParcelasAndFrame(map, false);
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const activeId = selectedPinIdRef.current;
      const lat = Number(e.lngLat.lat.toFixed(6));
      const lng = Number(e.lngLat.lng.toFixed(6));
      if (activeId) {
        setPuntosMapa((prev) =>
          prev.map((p) => (p.id === activeId ? { ...p, lat, lng, geo_source: 'manual' } : p))
        );
      } else {
        const newPin: PuntoMapa360 = {
          id: createTourId('pin360'),
          titulo: `Punto 360°`,
          lat,
          lng,
          url_360: '',
          north_offset: 0,
          geo_source: 'manual',
        };
        setPuntosMapa((prev) => [...prev, newPin]);
        setSelectedPinId(newPin.id);
      }
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      addedIcons.clear();
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [activeSubTab]);

  // Update polygons, lot labels, and auto-fit bounds whenever the active project or its GeoJSON changes
  useEffect(() => {
    if (activeSubTab !== 'mapa') return;
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    syncMapParcelasAndFrame(map, true);
  }, [activeSubTab, geojson, labelPoints, activeBounds, projectCenter, config.id, config.slug]);

  useEffect(() => {
    if (activeSubTab !== 'mapa') return;
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    puntosMapa.forEach((pin, idx) => {
      const el = document.createElement('button');
      el.type = 'button';
      const isSelected = pin.id === selectedPinId;
      el.className = `flex h-8 w-8 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-lg transition-transform cursor-pointer ${
        isSelected
          ? 'scale-110 border-white bg-emerald-600 text-white'
          : 'border-white/90 bg-stone-900/90 text-white hover:scale-105'
      }`;
      el.textContent = String(idx + 1);
      el.title = pin.titulo;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedPinId(pin.id);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });
  }, [activeSubTab, puntosMapa, selectedPinId]);

  const notify = (msg: string, isError = false) => {
    setStatusMsg(msg);
    setStatusIsError(isError);
  };

  const handleCreateTour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTourTitle.trim()) {
      notify('Ingresa un título para el nuevo recorrido 360°.', true);
      return;
    }
    const created: Tour360Collection = {
      id: createTourId('recorrido'),
      titulo: newTourTitle.trim(),
      categoria: newTourCategory,
      descripcion: newTourDesc.trim(),
      portada_url: '',
      escenas: [],
    };
    setRecorridos((prev) => [...prev, created]);
    setSelectedTourId(created.id);
    setSelectedSceneId('');
    setNewTourTitle('');
    setNewTourDesc('');
    notify(`Colección "${created.titulo}" creada. Sube sus escenas y guarda los cambios.`);
  };

  const updateSelectedTour = (patch: Partial<Tour360Collection>) => {
    if (!selectedTour) return;
    setRecorridos((prev) =>
      prev.map((t) => (t.id === selectedTour.id ? { ...t, ...patch } : t))
    );
  };

  const handleDeleteTour = (tourId: string) => {
    setRecorridos((prev) => prev.filter((t) => t.id !== tourId));
    setPuntosMapa((prev) =>
      prev.map((p) =>
        p.recorrido_id === tourId ? { ...p, recorrido_id: undefined, escena_id: undefined } : p
      )
    );
    if (selectedTourId === tourId) {
      setSelectedTourId('');
      setSelectedSceneId('');
    }
    notify('Colección eliminada. Presiona "Guardar Recorridos" para confirmar.');
  };

  const handleUploadScenes = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0 || !selectedTour) return;
    const files = Array.from(filesList).filter((f) =>
      /\.(jpe?g|webp|png)$/i.test(f.name) || f.type.startsWith('image/')
    );
    if (files.length === 0) {
      notify('Selecciona fotografías equirectangulares (.jpg, .webp o .png).', true);
      return;
    }

    setUploading(true);
    setStatusMsg(null);
    const { uploaded, errors } = await upload360Queue(files, onUpload360Media, (progress) => {
      setUploadProgress(progress);
    });

    if (uploaded.length > 0) {
      const startOrder = selectedTour.escenas.length;
      const newScenes: Tour360Scene[] = uploaded.map((item, idx) => ({
        id: createTourId('escena'),
        orden: startOrder + idx + 1,
        titulo: item.titulo || `Escena ${startOrder + idx + 1}`,
        descripcion_escena: '',
        url_360: item.url,
        north_offset: 0,
        hotspots: [],
      }));

      setRecorridos((prev) =>
        prev.map((t) => {
          if (t.id !== selectedTour.id) return t;
          const merged = sortTourScenes([...t.escenas, ...newScenes]);
          return {
            ...t,
            portada_url: t.portada_url || merged[0]?.url_360 || '',
            escenas: merged,
          };
        })
      );
      setSelectedSceneId(newScenes[0].id);
    }

    setUploading(false);
    if (errors.length > 0) {
      notify(
        `Se subieron ${uploaded.length} escenas, pero ${errors.length} fallaron: ${errors[0].message}`,
        true
      );
    } else {
      notify(
        `${uploaded.length} escena(s) optimizadas (máx. 4096×2048) y subidas a R2. Presiona "Guardar Recorridos".`
      );
    }
  };

  const updateScene = (sceneId: string, patch: Partial<Tour360Scene>) => {
    if (!selectedTour) return;
    setRecorridos((prev) =>
      prev.map((t) => {
        if (t.id !== selectedTour.id) return t;
        return {
          ...t,
          escenas: t.escenas.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
        };
      })
    );
  };

  const moveScene = (index: number, direction: 'up' | 'down') => {
    if (!selectedTour) return;
    const list = sortTourScenes(selectedTour.escenas);
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(targetIdx, 0, moved);
    updateSelectedTour({ escenas: sortTourScenes(list) });
  };

  const deleteScene = (sceneId: string) => {
    if (!selectedTour) return;
    const remaining = sortTourScenes(selectedTour.escenas.filter((s) => s.id !== sceneId)).map(
      (s) => ({
        ...s,
        hotspots: s.hotspots.filter((h) => h.target_scene_id !== sceneId),
      })
    );
    updateSelectedTour({
      escenas: remaining,
      portada_url:
        selectedTour.portada_url &&
        selectedTour.escenas.find((s) => s.id === sceneId)?.url_360 === selectedTour.portada_url
          ? remaining[0]?.url_360 || ''
          : selectedTour.portada_url,
    });
    if (selectedSceneId === sceneId) {
      setSelectedSceneId(remaining[0]?.id || '');
    }
  };

  const handlePlaceHotspot = (coords: { yaw: number; pitch: number }) => {
    if (!selectedTour || !selectedScene || !newHotspotTargetId) return;
    const targetScene = selectedScenes.find((s) => s.id === newHotspotTargetId);
    if (!targetScene || targetScene.id === selectedScene.id) return;

    const hotspot: Tour360Hotspot = {
      id: createTourId('hs'),
      yaw: coords.yaw,
      pitch: coords.pitch,
      target_scene_id: targetScene.id,
      label: newHotspotLabel.trim() || `Ir a ${targetScene.titulo}`,
    };
    updateScene(selectedScene.id, {
      hotspots: [...selectedScene.hotspots, hotspot],
    });
    setPlacementActive(false);
    setNewHotspotLabel('');
    notify(`Flecha conectada hacia "${targetScene.titulo}" (yaw ${coords.yaw}°, pitch ${coords.pitch}°).`);
  };

  const removeHotspot = (hotspotId: string) => {
    if (!selectedScene) return;
    updateScene(selectedScene.id, {
      hotspots: selectedScene.hotspots.filter((h) => h.id !== hotspotId),
    });
  };

  const handleAddPinAtCenter = () => {
    const center = mapRef.current?.getCenter();
    const lng = center ? Number(center.lng.toFixed(6)) : projectCenter[0];
    const lat = center ? Number(center.lat.toFixed(6)) : projectCenter[1];
    const pin: PuntoMapa360 = {
      id: createTourId('pin360'),
      titulo: `Punto 360° #${puntosMapa.length + 1}`,
      lat,
      lng,
      url_360: selectedScene?.url_360 || '',
      north_offset: selectedScene?.north_offset || 0,
      recorrido_id: selectedTour?.id || undefined,
      escena_id: selectedScene?.id || undefined,
    };
    setPuntosMapa((prev) => [...prev, pin]);
    setSelectedPinId(pin.id);
  };

  const selectedPin = useMemo(
    () => puntosMapa.find((p) => p.id === selectedPinId) || null,
    [puntosMapa, selectedPinId]
  );

  const isGenericPinTitle = (titulo: string) =>
    /^punto\s*360°?(\s*#\d+)?$/i.test(String(titulo || '').trim());

  const handleBatchUploadPinPhotos = async (filesList: FileList | File[] | null) => {
    const files = Array.from(filesList || []).filter(
      (f) => /\.(jpe?g|webp|png)$/i.test(f.name) || f.type.startsWith('image/')
    );
    if (files.length === 0) {
      notify('Selecciona una o varias fotografías 360° (.jpg, .webp o .png).', true);
      return;
    }

    setUploading(true);
    setPinUploading(true);
    setStatusMsg(null);

    const createdPins: PuntoMapa360[] = [];
    const errors: string[] = [];
    let exifCount = 0;
    let filenameCount = 0;
    const baseCount = puntosMapa.length;
    const mapCenter = mapRef.current?.getCenter();
    const fallbackLat = mapCenter ? Number(mapCenter.lat.toFixed(6)) : projectCenter[1];
    const fallbackLng = mapCenter ? Number(mapCenter.lng.toFixed(6)) : projectCenter[0];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        setUploadProgress({
          total: files.length,
          completed: i,
          currentIndex: i,
          currentFilename: file.name,
          stage: 'optimizing',
          percent: Math.round((i / files.length) * 100),
        });

        // 1) Detect GPS on the ORIGINAL file BEFORE <canvas> resizing
        const detected = await detect360ImageGps(file);
        const optimized = await optimize360ImageFile(file);

        setUploadProgress({
          total: files.length,
          completed: i,
          currentIndex: i,
          currentFilename: file.name,
          stage: 'uploading',
          percent: Math.round(((i + 0.5) / files.length) * 100),
          originalSize: optimized.originalSize,
          optimizedSize: optimized.optimizedSize,
          dimensions: `${optimized.width}×${optimized.height}`,
        });

        const uploaded = await onUpload360Media(optimized);
        const hasDetected = detected.lat !== null && detected.lng !== null && detected.source !== null;
        if (detected.source === 'exif') exifCount++;
        if (detected.source === 'filename') filenameCount++;

        const pin: PuntoMapa360 = {
          id: createTourId('pin360'),
          titulo: detected.suggestedTitle || `Punto 360° #${baseCount + createdPins.length + 1}`,
          lat: hasDetected ? detected.lat! : fallbackLat,
          lng: hasDetected ? detected.lng! : fallbackLng,
          url_360: uploaded.url,
          north_offset: 0,
          geo_source: hasDetected ? detected.source! : 'manual',
        };
        createdPins.push(pin);

        setUploadProgress({
          total: files.length,
          completed: i + 1,
          currentIndex: i,
          currentFilename: file.name,
          stage: 'done',
          percent: Math.round(((i + 1) / files.length) * 100),
          originalSize: optimized.originalSize,
          optimizedSize: optimized.optimizedSize,
          dimensions: `${optimized.width}×${optimized.height}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al subir la foto 360°.';
        errors.push(`${file.name}: ${msg}`);
        setUploadProgress({
          total: files.length,
          completed: i + 1,
          currentIndex: i,
          currentFilename: file.name,
          stage: 'error',
          percent: Math.round(((i + 1) / files.length) * 100),
          error: msg,
        });
      }
    }

    if (createdPins.length > 0) {
      setPuntosMapa((prev) => [...prev, ...createdPins]);
      const last = createdPins[createdPins.length - 1];
      setSelectedPinId(last.id);
      if (mapRef.current) {
        if (createdPins.length === 1) {
          mapRef.current.flyTo({ center: [last.lng, last.lat], zoom: 16.5, duration: 500 });
        } else {
          const positioned = createdPins.filter(
            (p) => p.geo_source === 'exif' || p.geo_source === 'filename'
          );
          if (positioned.length > 0) {
            const bounds = new maplibregl.LngLatBounds();
            positioned.forEach((p) => bounds.extend([p.lng, p.lat]));
            mapRef.current.fitBounds(bounds, { padding: 48, maxZoom: 17, duration: 500 });
          }
        }
      }
    }

    setUploading(false);
    setPinUploading(false);

    if (errors.length > 0) {
      notify(`Se agregaron ${createdPins.length} pin(es), pero ${errors.length} fallaron: ${errors[0]}`, true);
    } else if (exifCount > 0 || filenameCount > 0) {
      const parts: string[] = [];
      if (exifCount > 0) parts.push(`${exifCount} vía GPS EXIF`);
      if (filenameCount > 0) parts.push(`${filenameCount} vía nombre de archivo`);
      notify(`${createdPins.length} pin(es) creados (${parts.join(', ')}). Presiona "Guardar Recorridos".`);
    } else {
      notify(`${createdPins.length} pin(es) creados en el centro del mapa (sin GPS detectado). Puedes ubicarlos con clic o pegando "lat, lng".`);
    }
  };

  const handleUploadPinPhoto = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0 || !selectedPin) return;
    const file = filesList[0];
    setPinUploading(true);

    // 1) Detect GPS on the ORIGINAL file BEFORE <canvas> resizing
    const detected = await detect360ImageGps(file);
    const { uploaded, errors } = await upload360Queue([file], onUpload360Media);
    setPinUploading(false);

    if (uploaded[0]) {
      const hasDetected = detected.lat !== null && detected.lng !== null && detected.source !== null;
      setPuntosMapa((prev) =>
        prev.map((p) => {
          if (p.id !== selectedPin.id) return p;
          return {
            ...p,
            url_360: uploaded[0].url,
            ...(hasDetected
              ? {
                  lat: detected.lat!,
                  lng: detected.lng!,
                  geo_source: detected.source!,
                }
              : {}),
            ...(detected.suggestedTitle && isGenericPinTitle(p.titulo)
              ? { titulo: detected.suggestedTitle }
              : {}),
          };
        })
      );

      if (hasDetected && mapRef.current) {
        mapRef.current.flyTo({ center: [detected.lng!, detected.lat!], zoom: 16.5, duration: 500 });
        notify(
          detected.source === 'exif'
            ? `📍 Pin posicionado automáticamente vía GPS EXIF (${detected.lat!.toFixed(5)}, ${detected.lng!.toFixed(5)}).`
            : `📍 Pin posicionado automáticamente vía nombre de archivo (${detected.lat!.toFixed(5)}, ${detected.lng!.toFixed(5)}).`
        );
      } else {
        notify('Foto 360° subida. No se detectó GPS automático; ajusta la posición con clic en el mapa o pegando "lat, lng".');
      }
    } else if (errors[0]) {
      notify(errors[0].message, true);
    }
  };

  const handleApplyManualCoords = () => {
    if (!selectedPin) return;
    const parsed = parseManualCoordsInput(manualCoordsInput);
    if (!parsed) {
      notify('Formato inválido. Pega coordenadas como "-34.48037, -71.95926".', true);
      return;
    }
    setPuntosMapa((prev) =>
      prev.map((p) =>
        p.id === selectedPin.id
          ? { ...p, lat: parsed.lat, lng: parsed.lng, geo_source: 'manual' }
          : p
      )
    );
    mapRef.current?.flyTo({ center: [parsed.lng, parsed.lat], zoom: 16.5, duration: 450 });
    setManualCoordsInput('');
    notify(`Pin actualizado manualmente en ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}.`);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const cleanRecorridos = normalizeRecorridos360(recorridos);
      const cleanPins = normalizePuntosMapa360(puntosMapa);
      await onSaveConfig({
        contenido_web: {
          ...(config.contenido_web || {}),
          recorridos_360: cleanRecorridos,
          puntos_mapa_360: cleanPins,
        },
      });
      notify('Recorridos Virtuales 360° y puntos del mapa guardados correctamente.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error al guardar los recorridos 360°.', true);
    } finally {
      setSaving(false);
    }
  };

  const totalScenes = recorridos.reduce((acc, r) => acc + r.escenas.length, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Sistema Unificado 360° · Cloudflare R2 + D1</span>
          </div>
          <h2 className="font-display text-xl font-bold text-stone-900">
            Recorridos Virtuales 360° por Colecciones
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed">
            Crea colecciones independientes (Entorno, Predio, Accesos). Cada fotografía equirectangular se redimensiona automáticamente en el navegador a máximo 4096×2048 px (calidad 0.86) y se sube en cola a R2.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-stone-100 border border-stone-200 text-xs">
            <span className="font-bold text-stone-900 font-mono-nums">{recorridos.length}</span> colecciones
            <span className="mx-1.5 text-stone-400">·</span>
            <span className="font-bold text-stone-900 font-mono-nums">{totalScenes}</span> escenas
            <span className="mx-1.5 text-stone-400">·</span>
            <span className="font-bold text-stone-900 font-mono-nums">{puntosMapa.length}</span> pines mapa
          </div>
          <button
            type="button"
            onClick={() => void handleSaveAll()}
            disabled={saving}
            data-testid="tour360-save-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
            <span>{saving ? 'Guardando…' : 'Guardar Recorridos'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusIsError
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Upload Queue Progress Bar */}
      {uploadProgress && (uploading || uploadProgress.stage === 'error') && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-950">
            <span className="truncate">
              {uploadProgress.stage === 'optimizing' && `Optimizando ${uploadProgress.currentFilename}…`}
              {uploadProgress.stage === 'uploading' &&
                `Subiendo ${uploadProgress.currentFilename} (${uploadProgress.dimensions || ''}${
                  uploadProgress.optimizedSize
                    ? ` · ${formatBytesCompact(uploadProgress.originalSize || 0)} → ${formatBytesCompact(uploadProgress.optimizedSize)}`
                    : ''
                })`}
              {uploadProgress.stage === 'error' && `Error en ${uploadProgress.currentFilename}: ${uploadProgress.error}`}
            </span>
            <span className="font-mono-nums tabular-nums shrink-0 ml-2">
              {uploadProgress.completed}/{uploadProgress.total} ({uploadProgress.percent}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
            <div
              className={`h-full transition-all duration-300 ${
                uploadProgress.stage === 'error' ? 'bg-rose-500' : 'bg-[#2D6A4F]'
              }`}
              style={{ width: `${uploadProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Sub-tabs switcher: Recorridos / Colecciones vs Puntos 360° en el Mapa */}
      <div
        role="tablist"
        aria-label="Secciones de Recorridos Virtuales 360°"
        className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'recorridos'}
          data-testid="tour360-subtab-recorridos"
          onClick={() => setActiveSubTab('recorridos')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'recorridos'
              ? 'bg-[#2D6A4F] text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Recorridos / Colecciones</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-nums ${
              activeSubTab === 'recorridos' ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
            }`}
          >
            {recorridos.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'mapa'}
          data-testid="tour360-subtab-mapa"
          onClick={() => setActiveSubTab('mapa')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'mapa'
              ? 'bg-[#2D6A4F] text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Puntos 360° en el Mapa</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-nums ${
              activeSubTab === 'mapa' ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
            }`}
          >
            {puntosMapa.length}
          </span>
        </button>
      </div>

      {/* Main Split: Collections list + Active collection editor */}
      {activeSubTab === 'recorridos' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Collections CRUD */}
        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleCreateTour} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3 shadow-xs">
            <h3 className="font-display text-sm font-bold text-stone-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
              <span>Nueva Colección 360°</span>
            </h3>
            <input
              type="text"
              value={newTourTitle}
              onChange={(e) => setNewTourTitle(e.target.value)}
              placeholder="Ej. Recorrido Parroquia de Ciruelos"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs focus:border-[#2D6A4F] outline-hidden"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <select
                value={newTourCategory}
                onChange={(e) => setNewTourCategory(e.target.value)}
                aria-label="Categoría del recorrido"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs bg-white focus:border-[#2D6A4F] outline-hidden"
              >
                {TOUR_360_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newTourDesc}
                onChange={(e) => setNewTourDesc(e.target.value)}
                placeholder="Descripción breve (opcional)"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs focus:border-[#2D6A4F] outline-hidden"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Crear Colección</span>
            </button>
          </form>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 px-1">
              Colecciones ({recorridos.length})
            </p>
            {recorridos.length === 0 ? (
              <p className="text-xs text-stone-500 px-1 py-4 text-center">
                Aún no hay recorridos. Crea el primero arriba.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recorridos.map((tour) => {
                  const isActive = selectedTour?.id === tour.id;
                  return (
                    <button
                      key={tour.id}
                      type="button"
                      onClick={() => {
                        setSelectedTourId(tour.id);
                        setSelectedSceneId(tour.escenas[0]?.id || '');
                        setPlacementActive(false);
                      }}
                      className={`w-full rounded-xl border p-2.5 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                        isActive
                          ? 'border-[#2D6A4F] bg-emerald-50/70'
                          : 'border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <div className="h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-stone-200">
                        {tour.portada_url || tour.escenas[0]?.url_360 ? (
                          <img
                            src={tour.portada_url || tour.escenas[0]?.url_360}
                            alt={tour.titulo}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-stone-400">
                            <Compass className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-stone-900 truncate">{tour.titulo}</p>
                        <p className="text-[11px] text-stone-500">
                          {tour.categoria} · <span className="font-mono-nums">{tour.escenas.length}</span> escenas
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Collection Scenes & Hotspot Editor */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedTour ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-10 text-center text-xs text-stone-500">
              Selecciona o crea una colección 360° para subir escenas y conectar flechas entre ellas.
            </div>
          ) : (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-5 shadow-xs">
              {/* Collection metadata */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-stone-200 pb-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Título de la Colección
                    </label>
                    <input
                      type="text"
                      value={selectedTour.titulo}
                      onChange={(e) => updateSelectedTour({ titulo: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Categoría
                    </label>
                    <select
                      value={selectedTour.categoria}
                      onChange={(e) => updateSelectedTour({ categoria: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs bg-white"
                    >
                      {TOUR_360_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Descripción
                    </label>
                    <input
                      type="text"
                      value={selectedTour.descripcion}
                      onChange={(e) => updateSelectedTour({ descripcion: e.target.value })}
                      placeholder="Breve reseña visible en la galería pública"
                      className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteTour(selectedTour.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3 py-1.5 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Eliminar</span>
                </button>
              </div>

              {/* Batch Scene Uploader */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-200 p-4">
                <div>
                  <p className="text-xs font-bold text-stone-900">
                    Subir Escenas 360° en Lote (Cola Automática)
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Optimización automática en navegador a máx. 4096×2048 px (2:1, calidad 0.86) hacia Cloudflare R2.
                  </p>
                </div>
                <label className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white px-4 py-2 text-xs font-bold cursor-pointer shrink-0">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{uploading ? 'Subiendo…' : 'Elegir Fotos 360°'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    multiple
                    disabled={uploading}
                    onChange={(e) => {
                      void handleUploadScenes(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Interactive Scene Preview & Hotspot Placement */}
              {selectedScene && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-stone-900">
                      Vista Previa Interactiva · {selectedScene.titulo}
                    </p>
                    <span className="text-[11px] text-stone-500">
                      Norte calibrado: <span className="font-mono-nums font-bold">{Math.round(selectedScene.north_offset)}°</span>
                    </span>
                  </div>

                  <div className="relative h-72 sm:h-80 w-full overflow-hidden rounded-xl border border-stone-300 bg-stone-950">
                    <Tour360Viewer
                      key={selectedScene.id}
                      imageUrl={selectedScene.url_360}
                      alt={selectedScene.titulo}
                      northOffset={selectedScene.north_offset}
                      hotspots={selectedScene.hotspots}
                      placementMode={placementActive}
                      onPickCoords={handlePlaceHotspot}
                      onHotspotClick={(hs) => {
                        const target = selectedScenes.find((s) => s.id === hs.target_scene_id);
                        if (target) setSelectedSceneId(target.id);
                      }}
                      compact
                      testId="admin-tour360-preview"
                    />
                  </div>

                  {/* Scene fields & North offset */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        Nombre de la escena
                      </label>
                      <input
                        type="text"
                        value={selectedScene.titulo}
                        onChange={(e) => updateScene(selectedScene.id, { titulo: e.target.value })}
                        className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        Nota breve (visible abajo)
                      </label>
                      <input
                        type="text"
                        value={selectedScene.descripcion_escena}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { descripcion_escena: e.target.value })
                        }
                        placeholder="Ej. Vista hacia la costa desde el acceso"
                        className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">
                        Calibración Norte ({Math.round(selectedScene.north_offset)}°)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        value={Math.round(selectedScene.north_offset)}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { north_offset: Number(e.target.value) })
                        }
                        className="w-full accent-[#2D6A4F] mt-1.5"
                      />
                    </div>
                  </div>

                  {/* Hotspots panel (restricted strictly to SAME tour) */}
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <MoveRight className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                        <span>Flechas / Hotspots (solo escenas de esta colección)</span>
                      </p>
                      <span className="text-[11px] text-stone-500 font-mono-nums">
                        {selectedScene.hotspots.length} configuradas
                      </span>
                    </div>

                    {otherScenesInTour.length === 0 ? (
                      <p className="text-[11px] text-stone-500">
                        Sube al menos 2 escenas en esta colección para conectarlas con flechas direccionales.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          value={newHotspotTargetId}
                          onChange={(e) => setNewHotspotTargetId(e.target.value)}
                          aria-label="Escena destino"
                          className="sm:col-span-4 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {otherScenesInTour.map((s) => (
                            <option key={s.id} value={s.id}>
                              #{s.orden} · {s.titulo}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={newHotspotLabel}
                          onChange={(e) => setNewHotspotLabel(e.target.value)}
                          placeholder="Texto de la flecha (opcional)"
                          className="sm:col-span-4 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setPlacementActive((v) => !v)}
                          className={`sm:col-span-4 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                            placementActive
                              ? 'bg-amber-500 text-stone-950'
                              : 'bg-stone-900 text-white hover:bg-stone-800'
                          }`}
                        >
                          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{placementActive ? 'Cancelar ubicación' : 'Ubicar en panorama'}</span>
                        </button>
                      </div>
                    )}

                    {selectedScene.hotspots.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {selectedScene.hotspots.map((hs) => {
                          const target = selectedScenes.find((s) => s.id === hs.target_scene_id);
                          return (
                            <div
                              key={hs.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-stone-900">
                                  {hs.label || 'Flecha'}
                                </span>
                                <span className="mx-1.5 text-stone-400">→</span>
                                <span className="text-stone-600">{target?.titulo || 'Escena'}</span>
                                <span className="ml-2 text-[10px] text-stone-400 font-mono-nums">
                                  yaw {Math.round(hs.yaw)}° · pitch {Math.round(hs.pitch)}°
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeHotspot(hs.id)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                aria-label="Quitar flecha"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Scene List */}
              {selectedScenes.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Escenas en esta Colección ({selectedScenes.length})
                  </p>
                  <div className="space-y-2">
                    {selectedScenes.map((scene, idx) => {
                      const isActive = selectedScene?.id === scene.id;
                      const isCover = selectedTour.portada_url === scene.url_360;
                      return (
                        <div
                          key={scene.id}
                          className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                            isActive
                              ? 'border-[#2D6A4F] bg-emerald-50/50'
                              : 'border-stone-200 bg-white hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex flex-col gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveScene(idx, 'up')}
                              disabled={idx === 0}
                              aria-label="Subir escena"
                              className="p-0.5 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveScene(idx, 'down')}
                              disabled={idx === selectedScenes.length - 1}
                              aria-label="Bajar escena"
                              className="p-0.5 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedSceneId(scene.id)}
                            className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer"
                          >
                            <img
                              src={scene.url_360}
                              alt={scene.titulo}
                              className="h-12 w-20 shrink-0 rounded-lg object-cover bg-stone-200"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-stone-900 truncate">
                                #{scene.orden} · {scene.titulo}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {scene.hotspots.length} flechas · Norte {Math.round(scene.north_offset)}°
                                {isCover ? ' · Portada' : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateSelectedTour({ portada_url: scene.url_360 })}
                              title="Usar como portada de la colección"
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                isCover
                                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                              }`}
                            >
                              Portada
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteScene(scene.id)}
                              aria-label="Eliminar escena"
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Satellite Map 360° Pins Manager */}
      {activeSubTab === 'mapa' && (
      <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
              <span>Puntos 360° en el Mapa</span>
            </h3>
            <p className="text-xs text-stone-500">
              Proyecto activo: <strong className="text-stone-800">{config.brand_name || 'Sin nombre'}</strong> ·{' '}
              {polygonCount > 0 ? (
                <span>
                  <span className="font-mono-nums font-semibold text-stone-700">{polygonCount}</span> polígonos del plano GeoJSON cargados.
                </span>
              ) : (
                <span>Sin GeoJSON cargado aún (centrado en coordenadas del proyecto).</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (mapRef.current) syncMapParcelasAndFrame(mapRef.current, true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
              <span>Encuadrar plano</span>
            </button>
            <button
              type="button"
              onClick={handleAddPinAtCenter}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Agregar Pin al Centro</span>
            </button>
          </div>
        </div>

        {/* Batch Smart GPS Dropzone */}
        <label
          data-testid="tour360-pin-dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            if (!pinDragOver) setPinDragOver(true);
          }}
          onDragLeave={() => setPinDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setPinDragOver(false);
            if (!pinUploading) void handleBatchUploadPinPhotos(e.dataTransfer.files);
          }}
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-dashed p-4 transition-colors cursor-pointer ${
            pinDragOver
              ? 'border-[#2D6A4F] bg-emerald-50/80'
              : 'border-stone-300 bg-stone-50/80 hover:border-[#2D6A4F]/60 hover:bg-emerald-50/30'
          }`}
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Upload className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
              <span>Subir o arrastrar fotos 360° con detección GPS automática</span>
            </p>
            <p className="text-[11px] text-stone-500">
              Lee primero metadatos GPS EXIF (JPEG/WebP) y, si no existen, detecta coordenadas en el nombre del archivo (ej. <span className="font-mono-nums">Mirador_-34.48037,-71.95926.jpg</span>).
            </p>
          </div>
          <span className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white px-3.5 py-2 text-xs font-bold shrink-0">
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{pinUploading ? 'Procesando…' : 'Elegir Fotos 360°'}</span>
          </span>
          <input
            type="file"
            accept="image/jpeg,image/webp,image/png"
            multiple
            disabled={pinUploading}
            onChange={(e) => {
              void handleBatchUploadPinPhotos(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <div
              ref={mapContainerRef}
              data-testid="tour360-admin-minimap"
              className="h-96 w-full overflow-hidden rounded-xl border border-stone-300 bg-stone-200"
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            {puntosMapa.length === 0 ? (
              <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-500">
                Arrastra fotos 360° arriba, haz clic en el mapa satelital o presiona "Agregar Pin al Centro" para ubicar tu primer punto 360°.
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {puntosMapa.map((pin, idx) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => {
                      setSelectedPinId(pin.id);
                      mapRef.current?.flyTo({ center: [pin.lng, pin.lat], zoom: 16 });
                    }}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      pin.id === selectedPinId
                        ? 'border-[#2D6A4F] bg-emerald-50/70 font-bold text-stone-900'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="truncate">
                      #{idx + 1} · {pin.titulo}
                    </span>
                    <span className="text-[10px] font-mono-nums text-stone-400 shrink-0">
                      {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {selectedPin && (
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Editar Pin 360°</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPuntosMapa((prev) => prev.filter((p) => p.id !== selectedPin.id));
                      setSelectedPinId('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Quitar</span>
                  </button>
                </div>

                {selectedPin.geo_source === 'exif' && (
                  <div
                    data-testid="pin-geo-source-badge"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900"
                  >
                    📍 Posicionado vía GPS EXIF
                  </div>
                )}
                {selectedPin.geo_source === 'filename' && (
                  <div
                    data-testid="pin-geo-source-badge"
                    className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900"
                  >
                    📍 Posicionado vía nombre de archivo
                  </div>
                )}

                <input
                  type="text"
                  value={selectedPin.titulo}
                  onChange={(e) =>
                    setPuntosMapa((prev) =>
                      prev.map((p) => (p.id === selectedPin.id ? { ...p, titulo: e.target.value } : p))
                    )
                  }
                  placeholder="Título del punto"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                />

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Coordenadas rápidas (pegar "lat, lng" o clic en mapa)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={manualCoordsInput}
                      onChange={(e) => setManualCoordsInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyManualCoords();
                        }
                      }}
                      placeholder={`${selectedPin.lat.toFixed(5)}, ${selectedPin.lng.toFixed(5)}`}
                      data-testid="pin-manual-coords-input"
                      className="flex-1 min-w-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono-nums"
                    />
                    <button
                      type="button"
                      onClick={handleApplyManualCoords}
                      className="rounded-lg bg-stone-900 hover:bg-stone-800 text-white px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Vincular a colección existente (opcional)
                  </label>
                  <select
                    value={selectedPin.recorrido_id || ''}
                    onChange={(e) => {
                      const tourId = e.target.value || undefined;
                      const foundTour = recorridos.find((t) => t.id === tourId);
                      setPuntosMapa((prev) =>
                        prev.map((p) =>
                          p.id === selectedPin.id
                            ? {
                                ...p,
                                recorrido_id: tourId,
                                escena_id: foundTour?.escenas[0]?.id,
                                url_360: p.url_360 || foundTour?.escenas[0]?.url_360 || '',
                              }
                            : p
                        )
                      );
                    }}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Solo panorama independiente</option>
                    {recorridos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.titulo}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-800 cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
                    <span>{pinUploading ? 'Subiendo…' : 'Subir foto 360°'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/webp,image/png"
                      disabled={pinUploading}
                      onChange={(e) => {
                        void handleUploadPinPhoto(e.target.files);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                  <div className="text-[11px] text-stone-500 font-mono-nums">
                    Norte {Math.round(selectedPin.north_offset)}°
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={359}
                  value={Math.round(selectedPin.north_offset)}
                  onChange={(e) =>
                    setPuntosMapa((prev) =>
                      prev.map((p) =>
                        p.id === selectedPin.id ? { ...p, north_offset: Number(e.target.value) } : p
                      )
                    )
                  }
                  className="w-full accent-[#2D6A4F]"
                />
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
