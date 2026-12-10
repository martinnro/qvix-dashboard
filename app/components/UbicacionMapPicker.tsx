"use client";
import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Centro por defecto (Catamarca) cuando todavía no se marcó ningún punto — mismo fallback que MapaLeaflet.
const DEFAULT_CENTER: [number, number] = [-28.5, -65.8];

// Punto violeta con borde celeste, como en el diseño del sitio (solicitud.html de ultranet-web)
const PIN_ICON = L.divIcon({
  className: "",
  html: '<div style="width:22px;height:22px;border-radius:50%;background:#2E1252;border:4px solid #3FE0F5;box-shadow:0 4px 12px rgba(46,18,82,.4)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function FlyTo({ pos, token }: { pos: [number, number] | null; token: number }) {
  const map = useMap();
  useEffect(() => {
    if (pos) map.flyTo(pos, Math.max(map.getZoom(), 16), { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  return null;
}

// Cuando cambia la sucursal (y todavía no hay un pin marcado a mano), centra el mapa en esa
// localidad en vez de dejar la vista genérica de toda la provincia.
function FlyToCentro({ centro, activo }: { centro: [number, number] | null; activo: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (activo && centro) map.flyTo(centro, 13, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centro?.[0], centro?.[1], activo]);
  return null;
}

export default function UbicacionMapPicker({
  lat,
  lng,
  onChange,
  centro = null,
  error,
}: {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  /** Centro por defecto (ej. la localidad de la sucursal elegida) cuando todavía no hay un pin marcado. */
  centro?: [number, number] | null;
  /** Mensaje de validación del formulario (ej. falta marcar la ubicación). */
  error?: string;
}) {
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [flyToken, setFlyToken] = useState(0);

  const pos: [number, number] | null = lat !== null && lng !== null ? [lat, lng] : null;

  const usarMiUbicacion = () => {
    if (!navigator.geolocation) {
      setGeoError("Tu navegador no permite usar la ubicación.");
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        onChange(p.coords.latitude, p.coords.longitude);
        setFlyToken((t) => t + 1);
        setGeoLoading(false);
      },
      (err) => {
        setGeoError(err.code === err.PERMISSION_DENIED
          ? "No diste permiso para usar tu ubicación. Marcá el domicilio tocando el mapa."
          : "No pudimos obtener tu ubicación. Marcá el domicilio tocando el mapa.");
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Un solo mensaje debajo del mapa: error, búsqueda en curso, punto marcado o la indicación inicial
  const [mensaje, clase] = error ? [error, "bad"]
    : geoError ? [geoError, "bad"]
    : geoLoading ? ["Buscando tu ubicación…", ""]
    : pos ? ["Domicilio marcado. Podés arrastrar el punto para ajustarlo; completá la calle y el número para ubicarte mejor.", "ok"]
    : ["Tocá el mapa para marcar el domicilio de instalación, o usá tu ubicación actual.", ""];

  // Las clases so- tienen los estilos de SolicitudPublicaForm, el único lugar donde se usa
  return (
    <div>
      <div className="so-map">
        <MapContainer center={pos ?? centro ?? DEFAULT_CENTER} zoom={pos ? 16 : centro ? 13 : 12} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
          <ClickHandler onPick={onChange} />
          <FlyTo pos={pos} token={flyToken} />
          <FlyToCentro centro={centro} activo={!pos} />
          {pos && (
            <Marker
              position={pos}
              icon={PIN_ICON}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const m = e.target.getLatLng();
                  onChange(m.lat, m.lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <div className="so-map-tools">
        <p className={clase}>{mensaje}</p>
        <button type="button" onClick={usarMiUbicacion} disabled={geoLoading} className="so-btn so-btn-line so-geo">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>
          Usar mi ubicación
        </button>
      </div>
    </div>
  );
}
