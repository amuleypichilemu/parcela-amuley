import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  EstadoLote,
  LoteRecord,
  ParcelaFeatureCollection,
  TipoParcelaFilter,
} from '../types/parcela';
import { computeFeatureCentroid, formatCLP, getEstadoColors } from '../utils/formatters';
import { matchesTipoParcela } from '../utils/parcelFilters';

export type BaseLayerMode = 'satellite' | 'street';

export interface UserGpsPosition {
  lat: number;
  lng: number;
  accuracy: number;
  simulated?: boolean;
}

interface LeafletMapProps {
  geojson: ParcelaFeatureCollection | null;
  lotesMap: Map<string, LoteRecord>;
  selectedLoteNumber: string | null;
  statusFilter: 'Todos' | EstadoLote;
  tipoFilter: TipoParcelaFilter;
  baseLayer: BaseLayerMode;
  fitTrigger: number;
  userPosition: UserGpsPosition | null;
  guidedLoteNumber: string | null;
  onSelectLote: (numeroLote: string) => void;
}

export function LeafletMap({
  geojson,
  lotesMap,
  selectedLoteNumber,
  statusFilter,
  tipoFilter,
  baseLayer,
  fitTrigger,
  userPosition,
  guidedLoteNumber,
  onSelectLote,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const gpsLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedInitialRef = useRef(false);
  const onSelectRef = useRef(onSelectLote);
  onSelectRef.current = onSelectLote;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-34.415, -71.9857],
      zoom: 17,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    mapRef.current = map;
    gpsLayerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      geoLayerRef.current = null;
      gpsLayerGroupRef.current = null;
    };
  }, []);

  // Switch tile base layer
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

    const attribution =
      baseLayer === 'satellite'
        ? 'Imágenes © Esri, Maxar'
        : '© OpenStreetMap contributors';

    const tileLayer = L.tileLayer(url, {
      maxZoom: 19,
      attribution,
    });

    tileLayer.addTo(map);
    tileLayerRef.current = tileLayer;
  }, [baseLayer]);

  // Render & update GeoJSON polygons cross-referenced with live D1 lot records
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geoLayerRef.current) {
      map.removeLayer(geoLayerRef.current);
      geoLayerRef.current = null;
    }

    if (!geojson || geojson.features.length === 0) return;

    const filteredFeatures = geojson.features.filter((feature) => {
      const num = String(feature.properties?.numero_lote ?? '').trim();
      const lote = lotesMap.get(num);
      const matchesStatus =
        statusFilter === 'Todos' || (lote?.estado ?? 'Disponible') === statusFilter;
      const matchesTipo = matchesTipoParcela(lote, tipoFilter);
      return matchesStatus && matchesTipo;
    });

    const filteredCollection: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: filteredFeatures as unknown as GeoJSON.Feature[],
    };

    const layersByLot = new Map<string, L.Path[]>();

    const geoLayer = L.geoJSON(filteredCollection, {
      style: (feature) => {
        const num = String(feature?.properties?.numero_lote ?? '').trim();
        const lote = lotesMap.get(num);
        const estado: EstadoLote = lote?.estado ?? 'Disponible';
        const colors = getEstadoColors(estado);
        const isSelected = num === selectedLoteNumber;

        return {
          color: isSelected ? '#18181B' : colors.stroke,
          weight: isSelected ? 3.5 : 2,
          opacity: 1,
          fillColor: colors.fill,
          fillOpacity: isSelected ? 0.56 : 0.36,
          dashArray: estado === 'Vendido' && !isSelected ? '4 4' : undefined,
        };
      },
      onEachFeature: (feature, layer) => {
        const num = String(feature.properties?.numero_lote ?? '').trim();
        const lote = lotesMap.get(num);
        const estado: EstadoLote = lote?.estado ?? 'Disponible';
        const priceLabel =
          estado === 'Vendido' ? '' : lote ? formatCLP(lote.precio_clp) : 'Consultar';

        const pathLayer = layer as L.Path;
        const list = layersByLot.get(num) ?? [];
        list.push(pathLayer);
        layersByLot.set(num, list);

        layer.bindTooltip(`#${num}`, {
          permanent: true,
          direction: 'center',
          className: 'amuley-lote-permanent-label',
        });

        layer.on({
          mouseover: () => {
            const siblings = layersByLot.get(num) ?? [pathLayer];
            for (const sib of siblings) {
              sib.setStyle({
                weight: 3.5,
                fillOpacity: 0.58,
              });
              sib.bringToFront();
            }
            layer.unbindTooltip();
            layer.bindTooltip(
              estado === 'Vendido' || !priceLabel
                ? `Parcela #${num} · ${estado}`
                : `Parcela #${num} · ${estado} · ${priceLabel}`,
              {
                sticky: true,
                direction: 'top',
                className: 'amuley-lote-tooltip',
              }
            );
            layer.openTooltip();
          },
          mouseout: () => {
            const siblings = layersByLot.get(num) ?? [pathLayer];
            for (const sib of siblings) {
              geoLayer.resetStyle(sib);
            }
            layer.unbindTooltip();
            layer.bindTooltip(`#${num}`, {
              permanent: true,
              direction: 'center',
              className: 'amuley-lote-permanent-label',
            });
          },
          click: () => {
            onSelectRef.current(num);
          },
        });
      },
    });

    geoLayer.addTo(map);
    geoLayerRef.current = geoLayer;

    if (!hasFittedInitialRef.current && filteredFeatures.length > 0) {
      const bounds = geoLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 18 });
        hasFittedInitialRef.current = true;
      }
    }
  }, [geojson, lotesMap, selectedLoteNumber, statusFilter, tipoFilter]);

  // Render live GPS position marker and guidance line to selected parcel
  useEffect(() => {
    const map = mapRef.current;
    const group = gpsLayerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (!userPosition) return;

    const { lat, lng, accuracy } = userPosition;

    L.circle([lat, lng], {
      radius: Math.min(accuracy, 80),
      color: '#2563EB',
      weight: 1,
      fillColor: '#3B82F6',
      fillOpacity: 0.14,
    }).addTo(group);

    L.circleMarker([lat, lng], {
      radius: 7,
      color: '#FFFFFF',
      weight: 2.5,
      fillColor: '#2563EB',
      fillOpacity: 1,
    })
      .bindTooltip(
        userPosition.simulated ? 'Posición simulada en terreno' : 'Tu ubicación GPS',
        { direction: 'top', className: 'amuley-lote-tooltip' }
      )
      .addTo(group);

    if (guidedLoteNumber && geojson) {
      const targetFeature = geojson.features.find(
        (f) => String(f.properties?.numero_lote ?? '').trim() === guidedLoteNumber
      );
      const targetCentroid = computeFeatureCentroid(targetFeature);
      if (targetCentroid) {
        L.polyline(
          [
            [lat, lng],
            [targetCentroid[0], targetCentroid[1]],
          ],
          {
            color: '#2563EB',
            weight: 3,
            dashArray: '8 6',
            opacity: 0.9,
          }
        ).addTo(group);
      }
    }
  }, [userPosition, guidedLoteNumber, geojson]);

  // Refit bounds when user clicks "Centrar Polígonos"
  useEffect(() => {
    if (fitTrigger === 0) return;
    const map = mapRef.current;
    const layer = geoLayerRef.current;
    if (!map || !layer) return;
    const bounds = layer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 18, animate: true });
    }
  }, [fitTrigger]);

  return (
    <div className="amuley-map-container relative w-full h-full">
      <div ref={containerRef} className="w-full h-full z-10" />
    </div>
  );
}
