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
import { Navigation, Route as RouteIcon } from 'lucide-react';
import { Order } from '../types';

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

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteOverlayProps {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  onRouteSummary: (summary: { distanceKm: string; durationMin: number } | null) => void;
}

function ShipmentRouteOverlay({ originLat, originLng, destLat, destLng, onRouteSummary }: RouteOverlayProps) {
  const map = useMap('panensilo-shipment-map');
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = React.useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = React.useRef<string | null>(null);
  const inFlightRef = React.useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onSummaryRef = React.useRef(onRouteSummary);
  onSummaryRef.current = onRouteSummary;

  React.useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat.toFixed(4)},${originLng.toFixed(4)}->${destLat.toFixed(4)},${destLng.toFixed(4)}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          onSummaryRef.current(null);
          return;
        }

        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#1785B0',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport) {
          map.fitBounds(route.viewport);
        }

        const meters = route.distanceMeters ?? 0;
        const millis = route.durationMillis ?? 0;
        if (meters > 0) {
          onSummaryRef.current({
            distanceKm: (meters / 1000).toFixed(1),
            durationMin: Math.max(1, Math.round(millis / 60000)),
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummaryRef.current(null);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  React.useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function resolveOriginCoords(order: Order): { lat: number; lng: number } {
  const loc = (order.origin_location || '').toLowerCase();
  if (loc.includes('lembang') || loc.includes('bandung')) {
    return { lat: -6.8091, lng: 107.6305 };
  }
  if (loc.includes('brebes')) {
    return { lat: -6.8725, lng: 109.0422 };
  }
  // Default Pelabuhan Muara Baru, Jakarta Utara
  return { lat: -6.1011, lng: 106.7985 };
}

export function ShipmentTrackingMap({ order }: { order: Order }) {
  const apiStatus = useApiLoadingStatus();
  const [routeSummary, setRouteSummary] = React.useState<{ distanceKm: string; durationMin: number } | null>(null);
  const [activePin, setActivePin] = React.useState<'origin' | 'fleet' | 'dest' | null>(null);

  const [originRef, originMarker] = useAdvancedMarkerRef();
  const [fleetRef, fleetMarker] = useAdvancedMarkerRef();
  const [destRef, destMarker] = useAdvancedMarkerRef();

  const origin = React.useMemo(() => resolveOriginCoords(order), [order]);
  const fleet = {
    lat: Number.isFinite(order.current_lat) && order.current_lat !== 0 ? order.current_lat : origin.lat,
    lng: Number.isFinite(order.current_lng) && order.current_lng !== 0 ? order.current_lng : origin.lng,
  };
  const dest = {
    lat: Number.isFinite(order.dest_lat) && order.dest_lat !== 0 ? order.dest_lat : -6.2088,
    lng: Number.isFinite(order.dest_lng) && order.dest_lng !== 0 ? order.dest_lng : 106.8956,
  };

  const center = {
    lat: (origin.lat + dest.lat) / 2,
    lng: (origin.lng + dest.lng) / 2,
  };

  const failed = apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED;

  return (
    <div className="border border-[#263B32]/12 rounded-md overflow-hidden bg-[#EEF7F5]/60">
      <div className="px-4 py-2.5 bg-white border-b border-[#263B32]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5738]">
          <Navigation className="w-3.5 h-3.5 text-[#1785B0]" /> Peta Rute Pengiriman Rantai Dingin (Google Maps)
        </span>
        <div className="flex items-center gap-3 font-mono tabular-nums text-[#263B32]/75">
          {routeSummary && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#1785B0]">
              <RouteIcon className="w-3.5 h-3.5" /> {routeSummary.distanceKm} km · ±{routeSummary.durationMin} mnt
            </span>
          )}
          <span>
            Armada: {fleet.lat.toFixed(4)}, {fleet.lng.toFixed(4)}
          </span>
        </div>
      </div>

      {failed ? (
        <div className="h-[260px] flex items-center justify-center p-4 text-xs text-[#263B32]/70">
          Peta Google Maps tidak dapat dimuat saat ini.
        </div>
      ) : (
        <div className="w-full h-[260px]">
          <GoogleMap
            id="panensilo-shipment-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={center}
            defaultZoom={11}
            gestureHandling="greedy"
            internalUsageAttributionIds={GMAP_ATTRIBUTION_IDS}
            style={{ width: '100%', height: '100%' }}
          >
            <ShipmentRouteOverlay
              originLat={origin.lat}
              originLng={origin.lng}
              destLat={dest.lat}
              destLng={dest.lng}
              onRouteSummary={setRouteSummary}
            />

            <AdvancedMarker
              ref={originRef}
              position={origin}
              title={`Gudang Asal: ${order.origin_location}`}
              onClick={() => setActivePin('origin')}
            >
              <Pin background="#1B5738" borderColor="#0E3420" glyphColor="#FFFFFF" glyphText="A" />
            </AdvancedMarker>

            <AdvancedMarker
              ref={fleetRef}
              position={fleet}
              title={`Armada (${order.status})`}
              zIndex={500}
              onClick={() => setActivePin('fleet')}
            >
              <Pin background="#1785B0" borderColor="#0C4A6E" glyphColor="#FFFFFF" glyphText="T" scale={1.15} />
            </AdvancedMarker>

            <AdvancedMarker
              ref={destRef}
              position={dest}
              title={`Tujuan: ${order.destination_address}`}
              onClick={() => setActivePin('dest')}
            >
              <Pin background="#189056" borderColor="#115E38" glyphColor="#FFFFFF" glyphText="B" />
            </AdvancedMarker>

            {activePin === 'origin' && originMarker && (
              <InfoWindow anchor={originMarker} onCloseClick={() => setActivePin(null)}>
                <div className="text-xs space-y-0.5 text-[#263B32]">
                  <div className="font-bold text-[#1B5738]">Titik Asal Pengiriman</div>
                  <div>{order.origin_location}</div>
                </div>
              </InfoWindow>
            )}
            {activePin === 'fleet' && fleetMarker && (
              <InfoWindow anchor={fleetMarker} onCloseClick={() => setActivePin(null)}>
                <div className="text-xs space-y-0.5 text-[#263B32]">
                  <div className="font-bold text-[#1785B0]">{order.carrier_name}</div>
                  <div>Status: {order.status}</div>
                </div>
              </InfoWindow>
            )}
            {activePin === 'dest' && destMarker && (
              <InfoWindow anchor={destMarker} onCloseClick={() => setActivePin(null)}>
                <div className="text-xs space-y-0.5 text-[#263B32]">
                  <div className="font-bold text-[#189056]">Tujuan Pembeli</div>
                  <div>{order.destination_address}</div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      )}
    </div>
  );
}
