import React from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, ExternalLink, MapPin, Navigation, RefreshCw, Search, Snowflake, Star, Warehouse as WarehouseIcon } from 'lucide-react';
import { formatNumberID, formatRupiah } from '../lib/api';
import { Warehouse } from '../types';

export interface RealColdStoragePlace {
  id: string;
  displayName: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  rating: number | null;
  userRatingCount: number | null;
  businessStatus: string | null;
  googleMapsURI: string | null;
  photoUri: string | null;
  photoAttribution: string | null;
  photoAttributionUri: string | null;
}

interface RegionPreset {
  id: string;
  label: string;
  query: string;
  lat: number;
  lng: number;
  zoom: number;
}

const REGION_PRESETS: RegionPreset[] = [
  { id: 'jakarta', label: 'Jakarta & Muara Baru', query: 'cold storage gudang pendingin Jakarta Utara', lat: -6.1214, lng: 106.8058, zoom: 11 },
  { id: 'bandung', label: 'Bandung & Lembang', query: 'cold storage gudang pendingin Bandung', lat: -6.885, lng: 107.619, zoom: 11 },
  { id: 'surabaya', label: 'Surabaya & Tanjung Perak', query: 'cold storage gudang pendingin Surabaya', lat: -7.235, lng: 112.737, zoom: 11 },
  { id: 'semarang', label: 'Semarang & Pantura', query: 'cold storage gudang pendingin Semarang', lat: -6.9667, lng: 110.4167, zoom: 11 },
  { id: 'makassar', label: 'Makassar & Pelabuhan', query: 'cold storage gudang pendingin Makassar', lat: -5.135, lng: 119.423, zoom: 11 },
];

const GMAP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();
  return (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA')
  );
}

interface PartnerMarkerProps {
  warehouse: Warehouse;
  selected: boolean;
  onSelect: (wh: Warehouse, marker: google.maps.marker.AdvancedMarkerElement) => void;
}

function PartnerWarehouseMarker({ warehouse, selected, onSelect }: PartnerMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isMarine = warehouse.sector === 'Perikanan';
  const bg = isMarine ? '#1785B0' : '#1B5738';
  const border = isMarine ? '#0F5A78' : '#113A24';

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: warehouse.latitude, lng: warehouse.longitude }}
      title={`${warehouse.name} (Mitra PanenSilo)`}
      zIndex={selected ? 1000 : 200}
      onClick={() => {
        if (marker) onSelect(warehouse, marker);
      }}
    >
      <Pin
        background={bg}
        borderColor={border}
        glyphColor="#FFFFFF"
        glyphText="PS"
        scale={selected ? 1.25 : 1.05}
      />
    </AdvancedMarker>
  );
}

interface RealPlaceMarkerProps {
  place: RealColdStoragePlace;
  selected: boolean;
  onSelect: (place: RealColdStoragePlace, marker: google.maps.marker.AdvancedMarkerElement) => void;
}

function RealPlaceMarker({ place, selected, onSelect }: RealPlaceMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: place.lat, lng: place.lng }}
      title={place.displayName}
      zIndex={selected ? 1000 : 100}
      onClick={() => {
        if (marker) onSelect(place, marker);
      }}
    >
      <Pin
        background={selected ? '#D97706' : '#F59E0B'}
        borderColor="#92400E"
        glyphColor="#FFFFFF"
        glyphText="CS"
        scale={selected ? 1.2 : 0.95}
      />
    </AdvancedMarker>
  );
}

interface ColdStorageMapProps {
  warehouses: Warehouse[];
  isProducer: boolean;
  lockedSector?: 'Pertanian' | 'Perikanan' | null;
  onBookWarehouse: (wh: Warehouse) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

type SearchTrigger = {
  queryText: string;
  lat: number;
  lng: number;
  radius: number;
  zoom: number;
  seq: number;
};

type SelectedItem =
  | { kind: 'partner'; data: Warehouse; marker: google.maps.marker.AdvancedMarkerElement }
  | { kind: 'real'; data: RealColdStoragePlace; marker: google.maps.marker.AdvancedMarkerElement }
  | null;

export function ColdStorageMap({ warehouses, isProducer, lockedSector = null, onBookWarehouse, onToast }: ColdStorageMapProps) {
  const map = useMap('panensilo-warehouse-map');
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const initialPreset = lockedSector === 'Pertanian' ? REGION_PRESETS[1] : REGION_PRESETS[0];
  const [activeRegionId, setActiveRegionId] = React.useState<string>(initialPreset.id);
  const [queryInput, setQueryInput] = React.useState<string>(initialPreset.query);
  const [trigger, setTrigger] = React.useState<SearchTrigger>({
    queryText: initialPreset.query,
    lat: initialPreset.lat,
    lng: initialPreset.lng,
    radius: 50000,
    zoom: initialPreset.zoom,
    seq: 1,
  });

  const [realPlaces, setRealPlaces] = React.useState<RealColdStoragePlace[]>([]);
  const [searchingPlaces, setSearchingPlaces] = React.useState(false);
  const [placesError, setPlacesError] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<SelectedItem>(null);
  const [locating, setLocating] = React.useState(false);
  const [brokenPhotoIds, setBrokenPhotoIds] = React.useState<Record<string, boolean>>({});

  const lastFetchedKeyRef = React.useRef<string | null>(null);
  const inFlightRef = React.useRef<{
    key: string;
    promise: Promise<{ places: google.maps.places.Place[] }>;
  } | null>(null);

  const triggerQuery = trigger.queryText;
  const triggerLat = trigger.lat;
  const triggerLng = trigger.lng;
  const triggerRadius = trigger.radius;
  const triggerZoom = trigger.zoom;
  const triggerSeq = trigger.seq;

  // Center map smoothly when user explicitly changes region or search trigger
  React.useEffect(() => {
    if (!map) return;
    map.panTo({ lat: triggerLat, lng: triggerLng });
    map.setZoom(triggerZoom);
  }, [map, triggerLat, triggerLng, triggerZoom, triggerSeq]);

  // Execute Places API (New) Text Search strictly on explicit trigger key changes
  React.useEffect(() => {
    if (!placesLib || !triggerQuery.trim()) return;

    const requestKey = `${triggerQuery.trim().toLowerCase()}|${triggerLat.toFixed(3)},${triggerLng.toFixed(3)}|${triggerRadius}|${triggerSeq}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    setSearchingPlaces(true);
    setPlacesError(null);

    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: Promise<{ places: google.maps.places.Place[] }>;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      const request: google.maps.places.SearchByTextRequest = {
        textQuery: triggerQuery.trim(),
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'businessStatus',
          'googleMapsURI',
          'photos',
        ],
        locationBias: {
          center: { lat: triggerLat, lng: triggerLng },
          radius: triggerRadius,
        },
        language: 'id',
        region: 'ID',
        maxResultCount: 10,
        internalUsageAttributionIds: GMAP_ATTRIBUTION_IDS,
      };
      activePromise = placesLib.Place.searchByText(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ places }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const mapped: RealColdStoragePlace[] = (places ?? [])
          .filter((p) => p.location != null)
          .map((p) => {
            let photoUri: string | null = null;
            let photoAttribution: string | null = null;
            let photoAttributionUri: string | null = null;
            try {
              const firstPhoto = p.photos?.[0];
              if (firstPhoto) {
                photoUri = firstPhoto.getURI({ maxWidth: 480, maxHeight: 320 });
                const firstAttr = firstPhoto.authorAttributions?.[0];
                if (firstAttr) {
                  photoAttribution = firstAttr.displayName || null;
                  photoAttributionUri = firstAttr.uri || null;
                }
              }
            } catch {
              photoUri = null;
            }
            return {
              id: p.id,
              displayName: p.displayName || 'Fasilitas Cold Storage',
              formattedAddress: p.formattedAddress || 'Alamat tersedia di Google Maps',
              lat: p.location!.lat(),
              lng: p.location!.lng(),
              rating: typeof p.rating === 'number' ? p.rating : null,
              userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
              businessStatus: p.businessStatus ? String(p.businessStatus) : null,
              googleMapsURI: p.googleMapsURI || null,
              photoUri,
              photoAttribution,
              photoAttributionUri,
            };
          });

        setRealPlaces(mapped);
        setSelected(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Latch on error so we never auto-retry inside useEffect
        lastFetchedKeyRef.current = requestKey;

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setPlacesError('Batas kuota Google Maps Platform tercapai untuk sementara.');
        } else {
          setPlacesError('Gagal memuat lokasi cold storage nyata dari Google Maps.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSearchingPlaces(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, triggerQuery, triggerLat, triggerLng, triggerRadius, triggerSeq]);

  const handleSelectRegion = (preset: RegionPreset) => {
    setActiveRegionId(preset.id);
    setQueryInput(preset.query);
    setTrigger((prev) => ({
      queryText: preset.query,
      lat: preset.lat,
      lng: preset.lng,
      radius: 50000,
      zoom: preset.zoom,
      seq: prev.seq + 1,
    }));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryInput.trim();
    if (!cleaned) return;
    setActiveRegionId('custom');
    const center = map?.getCenter();
    setTrigger((prev) => ({
      queryText: cleaned.toLowerCase().includes('cold') || cleaned.toLowerCase().includes('pendingin')
        ? cleaned
        : `cold storage gudang pendingin ${cleaned}`,
      lat: center ? center.lat() : prev.lat,
      lng: center ? center.lng() : prev.lng,
      radius: 50000,
      zoom: 11,
      seq: prev.seq + 1,
    }));
  };

  const handleSearchCurrentArea = () => {
    if (!map) return;
    const center = map.getCenter();
    if (!center) return;
    setActiveRegionId('viewport');
    setTrigger((prev) => ({
      queryText: 'cold storage gudang pendingin',
      lat: center.lat(),
      lng: center.lng(),
      radius: 35000,
      zoom: map.getZoom() ?? 11,
      seq: prev.seq + 1,
    }));
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      onToast('error', 'Browser Anda tidak mendukung geolokasi.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        setActiveRegionId('gps');
        setQueryInput('cold storage gudang pendingin terdekat');
        setTrigger((prev) => ({
          queryText: 'cold storage gudang pendingin',
          lat: latitude,
          lng: longitude,
          radius: 35000,
          zoom: 12,
          seq: prev.seq + 1,
        }));
      },
      () => {
        setLocating(false);
        onToast('error', 'Izin lokasi ditolak atau gagal mendapatkan koordinat GPS Anda.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleRetryPlaces = () => {
    lastFetchedKeyRef.current = null;
    setTrigger((prev) => ({ ...prev, seq: prev.seq + 1 }));
  };

  const focusPartnerOnMap = (w: Warehouse) => {
    if (map) {
      map.panTo({ lat: w.latitude, lng: w.longitude });
      map.setZoom(13);
    }
  };

  const focusRealPlaceOnMap = (place: RealColdStoragePlace) => {
    if (map) {
      map.panTo({ lat: place.lat, lng: place.lng });
      map.setZoom(14);
    }
  };

  const mapsAuthFailed = apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED;

  return (
    <div className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden">
      {/* Header & Controls */}
      <div className="p-4 sm:p-5 border-b border-[#263B32]/10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#189056]" />
              <h2 className="text-base font-bold text-[#263B32]">
                Peta Lokasi Cold Storage Nyata &amp; Mitra PanenSilo
              </h2>
            </div>
            <p className="text-xs text-[#263B32]/70 mt-0.5">
              Jelajahi fasilitas gudang pendingin nyata dari Google Maps sekaligus pilih Mitra PanenSilo untuk booking kapasitas secara langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {lockedSector !== 'Perikanan' && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1B5738]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1B5738] inline-block" /> Mitra Pertanian (PS)
              </span>
            )}
            {lockedSector !== 'Pertanian' && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1785B0]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1785B0] inline-block" /> Mitra Perikanan (PS)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Cold Storage Nyata Google Maps (CS)
            </span>
          </div>
        </div>

        {/* Search + Region Presets */}
        <div className="flex flex-col md:flex-row gap-2.5">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Cari cold storage nyata berdasarkan kota/pelabuhan (mis. Cilacap, Makassar, Medan)..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={searchingPlaces || mapsAuthFailed}
              className="px-4 py-2 text-xs font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {searchingPlaces ? 'Mencari...' : 'Cari di Google Maps'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSearchCurrentArea}
              disabled={searchingPlaces || !map || mapsAuthFailed}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#263B32]/20 text-[#263B32] rounded hover:bg-[#EEF7F5] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5 text-[#1785B0]" /> Cari di Area Peta
            </button>
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating || searchingPlaces || mapsAuthFailed}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#1785B0]/40 text-[#1785B0] rounded hover:bg-[#EEF7F5] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" /> {locating ? 'Mengambil GPS...' : 'Lokasi Saya'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#263B32]/60 mr-1">Wilayah Sentra Cepat:</span>
          {REGION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectRegion(preset)}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                activeRegionId === preset.id
                  ? 'bg-[#DDF0E2] border-[#189056]/40 text-[#1B5738] font-semibold'
                  : 'bg-[#EEF7F5]/60 border-[#263B32]/12 text-[#263B32]/80 hover:bg-[#EEF7F5]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Map + Real Cold Storage Results Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 relative bg-[#EEF7F5]">
          {mapsAuthFailed ? (
            <div className="h-[430px] w-full flex flex-col items-center justify-center p-6 text-center bg-[#EEF7F5]">
              <WarehouseIcon className="w-8 h-8 text-[#1B5738]/40 mb-2" />
              <div className="text-sm font-bold text-[#263B32]">Peta Google Maps tidak dapat dimuat</div>
              <p className="text-xs text-[#263B32]/70 mt-1 max-w-md">
                Pastikan kunci API Google Maps aktif dan kuota tersedia. Anda tetap dapat melihat katalog Mitra Gudang PanenSilo di bawah.
              </p>
            </div>
          ) : (
            <div className="w-full h-[430px]">
              <GoogleMap
                id="panensilo-warehouse-map"
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: initialPreset.lat, lng: initialPreset.lng }}
                defaultZoom={initialPreset.zoom}
                gestureHandling="greedy"
                internalUsageAttributionIds={GMAP_ATTRIBUTION_IDS}
                style={{ width: '100%', height: '100%' }}
              >
                {/* Partner Warehouses */}
                {warehouses.map((wh) => (
                  <PartnerWarehouseMarker
                    key={`partner-${wh.id}`}
                    warehouse={wh}
                    selected={selected?.kind === 'partner' && selected.data.id === wh.id}
                    onSelect={(data, marker) => setSelected({ kind: 'partner', data, marker })}
                  />
                ))}

                {/* Real Cold Storage Facilities from Places API (New) */}
                {realPlaces.map((place) => (
                  <RealPlaceMarker
                    key={`real-${place.id}`}
                    place={place}
                    selected={selected?.kind === 'real' && selected.data.id === place.id}
                    onSelect={(data, marker) => setSelected({ kind: 'real', data, marker })}
                  />
                ))}

                {/* InfoWindow for Selected Marker */}
                {selected && (
                  <InfoWindow
                    anchor={selected.marker}
                    maxWidth={300}
                    onCloseClick={() => setSelected(null)}
                  >
                    {selected.kind === 'partner' ? (
                      <div className="p-1 space-y-2 text-[#263B32]">
                        {selected.data.photo_url && !brokenPhotoIds[`partner-${selected.data.id}`] && (
                          <div className="w-full h-28 rounded overflow-hidden bg-[#EEF7F5]">
                            <img
                              src={selected.data.photo_url}
                              alt={selected.data.name}
                              onError={() =>
                                setBrokenPhotoIds((prev) => ({ ...prev, [`partner-${selected.data.id}`]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#189056]">
                          Mitra PanenSilo · {selected.data.sector}
                        </div>
                        <div className="text-sm font-bold leading-snug">{selected.data.name}</div>
                        <div className="text-xs text-[#263B32]/75">
                          {selected.data.address}, {selected.data.city}
                        </div>
                        <div className="text-xs font-mono tabular-nums pt-1 border-t border-[#263B32]/10">
                          Suhu {selected.data.target_temp_min}°C s/d {selected.data.target_temp_max}°C ·{' '}
                          <strong>{formatRupiah(selected.data.rate_per_kg_day)}/kg/hr</strong>
                        </div>
                        <div className="text-xs font-mono">
                          Tersedia: <strong>{formatNumberID(selected.data.available_capacity_kg)} kg</strong>
                        </div>
                        {isProducer && (
                          <button
                            type="button"
                            onClick={() => {
                              const wh = selected.data;
                              setSelected(null);
                              onBookWarehouse(wh);
                            }}
                            className="mt-1.5 w-full py-1.5 px-3 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                          >
                            Ajukan Sewa Satuan
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="p-1 space-y-2 text-[#263B32]">
                        {selected.data.photoUri && !brokenPhotoIds[selected.data.id] && (
                          <div className="relative w-full h-32 rounded overflow-hidden bg-[#EEF7F5]">
                            <img
                              src={selected.data.photoUri}
                              alt={selected.data.displayName}
                              onError={() =>
                                setBrokenPhotoIds((prev) => ({ ...prev, [selected.data.id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                            {selected.data.photoAttribution && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[10px] bg-black/65 text-white rounded">
                                {selected.data.photoAttributionUri ? (
                                  <a
                                    href={selected.data.photoAttributionUri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:underline"
                                  >
                                    Foto: {selected.data.photoAttribution}
                                  </a>
                                ) : (
                                  `Foto: ${selected.data.photoAttribution}`
                                )}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                          Cold Storage Nyata · Google Maps
                        </div>
                        <div className="text-sm font-bold leading-snug">{selected.data.displayName}</div>
                        <div className="text-xs text-[#263B32]/75">{selected.data.formattedAddress}</div>
                        {selected.data.rating !== null && (
                          <div className="flex items-center gap-1 text-xs font-mono">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <span className="font-semibold">{selected.data.rating}</span>
                            {selected.data.userRatingCount !== null && (
                              <span className="text-[#263B32]/60">
                                ({formatNumberID(selected.data.userRatingCount)} ulasan)
                              </span>
                            )}
                          </div>
                        )}
                        {selected.data.googleMapsURI && (
                          <a
                            href={selected.data.googleMapsURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1785B0] hover:underline"
                          >
                            Lihat Rute &amp; Detail di Google Maps <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </InfoWindow>
                )}
              </GoogleMap>
            </div>
          )}
        </div>

        {/* Right Side Panel: Real Places List + Quick Partner Jump */}
        <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#263B32]/10 flex flex-col h-[430px]">
          <div className="px-4 py-3 bg-[#EEF7F5] border-b border-[#263B32]/10 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#263B32]">
                Lokasi Cold Storage Nyata ({realPlaces.length})
              </div>
              <div className="text-[11px] text-[#263B32]/65">
                Sumber langsung Google Maps Places API
              </div>
            </div>
            {placesError && (
              <button
                type="button"
                onClick={handleRetryPlaces}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B5738] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Coba Lagi
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#263B32]/10">
            {searchingPlaces ? (
              <div className="p-6 text-center text-xs text-[#263B32]/70">
                Mencari lokasi cold storage nyata di sekitar area pilihan...
              </div>
            ) : placesError ? (
              <div className="p-5 text-xs text-amber-800 bg-amber-50/70 m-3 rounded border border-amber-200">
                {placesError}
              </div>
            ) : realPlaces.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#263B32]/70">
                Tidak ada lokasi cold storage ditemukan untuk pencarian ini. Coba kota pelabuhan atau sentra agritech lain.
              </div>
            ) : (
              realPlaces.map((place) => {
                const hasPhoto = Boolean(place.photoUri) && !brokenPhotoIds[place.id];
                return (
                  <div
                    key={place.id}
                    onClick={() => focusRealPlaceOnMap(place)}
                    className="p-3.5 hover:bg-[#EEF7F5]/65 transition-colors cursor-pointer flex items-start gap-3"
                  >
                    <div className="w-20 h-20 rounded overflow-hidden bg-[#EEF7F5] border border-[#263B32]/12 shrink-0 flex items-center justify-center">
                      {hasPhoto ? (
                        <img
                          src={place.photoUri!}
                          alt={place.displayName}
                          onError={() => setBrokenPhotoIds((prev) => ({ ...prev, [place.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Snowflake className="w-5 h-5 text-amber-600/80" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-[#263B32] leading-snug line-clamp-2">
                          {place.displayName}
                        </div>
                        {place.rating !== null && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-mono font-semibold shrink-0">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {place.rating}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#263B32]/70 line-clamp-2">{place.formattedAddress}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                        <span className="text-[#263B32]/60 font-mono">
                          {place.businessStatus === 'OPERATIONAL' ? 'Beroperasi' : place.businessStatus || 'Terdaftar'}
                          {place.photoAttribution ? ` · Foto: ${place.photoAttribution}` : ''}
                        </span>
                        {place.googleMapsURI && (
                          <a
                            href={place.googleMapsURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-semibold text-[#1785B0] hover:underline shrink-0"
                          >
                            Buka Google Maps <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Partner Warehouses quick strip */}
          {warehouses.length > 0 && (
            <div className="px-4 py-2.5 bg-[#DDF0E2]/60 border-t border-[#1B5738]/15 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#1B5738]">Mitra PanenSilo ({warehouses.length}):</span>
              <div className="flex flex-wrap gap-1.5 justify-end">
                {warehouses.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => focusPartnerOnMap(w)}
                    className="px-2 py-0.5 bg-white border border-[#1B5738]/20 rounded text-[#1B5738] font-medium hover:bg-[#EEF7F5] cursor-pointer"
                  >
                    {w.city}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
