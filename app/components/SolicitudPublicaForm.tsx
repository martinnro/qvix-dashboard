"use client";
import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Loader2, ArrowLeft } from "lucide-react";

// Diseño de Igna (repo ultranet-web, solicitud.html), portado tal cual: mismas clases con el
// prefijo so- (como el- en app/enlaces/page.tsx) para no chocar con los estilos del panel.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });

const UbicacionMapPicker = dynamic(() => import("./UbicacionMapPicker"), { ssr: false });

const SUCURSALES: Record<number, string> = {
  1: "Chumbicha",
  4: "Valle Viejo",
  5: "Tinogasta",
  6: "El Rodeo",
  7: "La Puerta",
  8: "Fiambalá",
};
const SUCURSALES_VALIDAS = Object.keys(SUCURSALES).map(Number);

// Centro aproximado de cada localidad (geocodificado con OpenStreetMap/Nominatim), para que el
// mapa arranque centrado ahí en vez de en la vista genérica de toda la provincia.
const SUCURSAL_COORDS: Record<number, [number, number]> = {
  1: [-28.8532078, -66.2376266], // Chumbicha
  4: [-28.458230, -65.716835], // Valle Viejo
  5: [-28.0655005, -67.5644496], // Tinogasta
  6: [-28.2124867, -65.8773962], // Rodeo
  7: [-28.1703819, -65.7914755], // La Puerta
  8: [-27.6921754, -67.6189241], // Fiambalá
};

// El logo y el botón "Volver al sitio" llevan al sitio institucional. Si la persona llegó desde
// una versión del sitio que no es la oficial (la demo o una prueba local), vuelve a esa.
const SITIO_ULTRANET = "https://www.ultranet.com.ar";
const ORIGENES_SITIO = [
  "https://www.ultranet.com.ar",
  "https://ultranet.com.ar",
  "https://ultranet-demo.vercel.app",
  "http://localhost:8000",
];

function sitioDeOrigen(): string | null {
  try {
    const origen = new URL(document.referrer).origin;
    return ORIGENES_SITIO.includes(origen) ? origen + "/" : null;
  } catch {
    return null;
  }
}

// Píldora de arriba a la izquierda del encabezado: un enlace (href) o una acción (onClick).
// En celular se ve solo la flecha.
function BotonVolver({ texto, etiqueta, href, onClick }: { texto: string; etiqueta: string; href?: string; onClick?: () => void }) {
  const className = "absolute top-5 left-5 z-10 inline-flex items-center justify-center gap-1.5 h-9 min-w-9 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors sm:pl-3 sm:pr-4";
  const contenido = (<><ArrowLeft size={17} /><span className="hidden sm:inline">{texto}</span></>);
  return href
    ? <a href={href} aria-label={etiqueta} className={className}>{contenido}</a>
    : <button type="button" onClick={onClick} aria-label={etiqueta} className={className}>{contenido}</button>;
}

function BotonVolverSitio({ href }: { href: string }) {
  return <BotonVolver href={href} texto="Volver al sitio" etiqueta="Volver al sitio de Ultranet" />;
}

const TIPOS_DOCUMENTO = ["DNI", "LC", "LE"] as const;

type IconoItem = "film" | "box" | "monitor" | "instalacion";

interface PlanItem {
  icono: IconoItem;
  titulo: string;
  texto: string;
}

interface PlanConexion {
  id: number;
  nombre: string;
  precio: number;
  precio_lista: number | null;
  orden: number;
  tipo: "internet" | "doble_play" | "tv";
  incluye: PlanItem[];
  condiciones: string | null;
}

// Plan preelegido desde la web institucional (ultranet-web): ?plan=int300 (sólo internet) o
// ?plan=dp500 (internet + TV), los mismos códigos que usa su página de legales. Se compara por
// los Mb del nombre del plan, porque en la base los nombres varían ("800Mb", "800MB").
function parsePlanWeb(codigo: string | null): { tipo: "internet" | "doble_play"; mb: number } | null {
  const m = codigo?.match(/^(int|dp)(\d+)$/);
  return m ? { tipo: m[1] === "int" ? "internet" : "doble_play", mb: Number(m[2]) } : null;
}

function pesos(n: number): string {
  return "$ " + Math.round(n).toLocaleString("es-AR");
}

// Rótulos de la cabecera de cada tarjeta, como en el diseño
function etiquetaPlan(plan: PlanConexion): string {
  return plan.tipo === "internet" ? "SÓLO INTERNET" : "DOBLE PLAY";
}

function subtituloPlan(plan: PlanConexion): string {
  if (plan.tipo === "doble_play") return "Fibra + TV";
  if (plan.tipo === "tv") return "para clientes de ULTRANET";
  return plan.incluye.some((it) => /gotv/i.test(it.titulo)) ? "Fibra óptica + GOtv" : "Fibra óptica";
}

function nombrePlan(plan: PlanConexion): string {
  const mb = parseInt(plan.nombre, 10);
  return plan.tipo === "tv" || isNaN(mb) ? plan.nombre : `${mb} Mb · ${subtituloPlan(plan)}`;
}

interface FormState {
  cod_sucursal: number | null;
  velocidad: string;
  velocidadOtra: string;
  go_tv: boolean;
  inm_lat: number | null;
  inm_lng: number | null;
  referencia: string;
  titular_apellido_nombre: string;
  titular_tipo_documento: string;
  titular_numero_documento: string;
  titular_barrio: string; titular_localidad: string; titular_provincia: string;
  titular_calle: string; titular_numero: string; titular_piso: string; titular_dpto: string;
  titular_telefono: string;
  titular_email: string;
}

const initialState: FormState = {
  cod_sucursal: null,
  velocidad: "",
  velocidadOtra: "",
  go_tv: true,
  inm_lat: null,
  inm_lng: null,
  referencia: "",
  titular_apellido_nombre: "",
  titular_tipo_documento: "DNI",
  titular_numero_documento: "",
  titular_barrio: "", titular_localidad: "", titular_provincia: "",
  titular_calle: "", titular_numero: "", titular_piso: "", titular_dpto: "",
  titular_telefono: "",
  titular_email: "",
};

// Estado inicial con la localidad ya cargada en el domicilio (como en el diseño)
function estadoInicial(cod: number | null): FormState {
  return { ...initialState, cod_sucursal: cod, titular_localidad: cod ? SUCURSALES[cod] ?? "" : "" };
}

type CampoError = "plan" | "nombre" | "documento" | "telefono" | "email" | "mapa";
// Orden en pantalla, para llevar el scroll al primer error
const ORDEN_ERRORES: CampoError[] = ["plan", "nombre", "documento", "telefono", "email", "mapa"];

const PIN = (
  <svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);

// Campo con la etiqueta que sube al escribir (input + label + mensaje de error)
function Campo({ id, label, value, onChange, error, placeholder = " ", ...resto }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; placeholder?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange" | "placeholder">) {
  return (
    <div className={`so-field${error ? " err" : ""}`}>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} {...resto} />
      <label htmlFor={id}>{label}</label>
      {error && <span className="so-msg">{error}</span>}
    </div>
  );
}

// Pestañas con la píldora que se desliza hasta la opción elegida
function Pestanas<T extends string>({ opciones, valor, onCambio, chica }: {
  opciones: { valor: T; texto: string }[]; valor: T; onCambio: (v: T) => void; chica?: boolean;
}) {
  const caja = useRef<HTMLDivElement>(null);
  // Hasta medir la opción elegida, la píldora no se ve y esa opción lleva su propio fondo
  const [pill, setPill] = useState<React.CSSProperties | null>(null);

  useEffect(() => {
    const ubicar = () => {
      const b = caja.current?.querySelector<HTMLButtonElement>("button.on");
      if (!b || !b.offsetWidth) return;
      setPill({ width: b.offsetWidth, height: b.offsetHeight, transform: `translate(${b.offsetLeft}px, ${b.offsetTop}px)` });
    };
    ubicar();
    document.fonts?.ready.then(ubicar);
    addEventListener("resize", ubicar);
    return () => removeEventListener("resize", ubicar);
  }, [valor]);

  return (
    <div ref={caja} className={`so-tabs${chica ? " small" : ""}${pill ? " listo" : ""}`}>
      {pill && <span className="so-pill" style={pill} />}
      {opciones.map((o) => (
        <button key={o.valor} type="button" className={o.valor === valor ? "on" : ""} onClick={() => onCambio(o.valor)}>{o.texto}</button>
      ))}
    </div>
  );
}

export default function SolicitudPublicaForm({
  sucursalInicial = null,
  planInicial = null,
  sucursalesDisponibles = SUCURSALES_VALIDAS,
  onSubmitted,
}: {
  sucursalInicial?: number | null;
  /** Código de plan que manda la web institucional (ej. "int300", "dp500"). */
  planInicial?: string | null;
  /** Restringe qué sucursales puede elegir (ej. las permitidas para un vendedor logueado). Por defecto, todas. */
  sucursalesDisponibles?: number[];
  onSubmitted?: () => void;
}) {
  const planWebInicial = parsePlanWeb(planInicial);
  const [form, setForm] = useState<FormState>({
    ...estadoInicial(sucursalInicial),
    go_tv: planWebInicial ? planWebInicial.tipo === "doble_play" : initialState.go_tv,
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<Partial<Record<CampoError, string>>>({});
  const [enviado, setEnviado] = useState(false);

  const [planes, setPlanes] = useState<PlanConexion[]>([]);
  const [planesLoading, setPlanesLoading] = useState(true);
  const [condicionesAbiertas, setCondicionesAbiertas] = useState<number[]>([]);
  const [soloTv, setSoloTv] = useState(false);
  // Localidad recién tocada: se marca un instante antes de pasar al formulario
  const [sucursalTocada, setSucursalTocada] = useState<number | null>(null);
  // null = no vino desde el sitio web (por ejemplo, desde el QR o desde /enlaces)
  const [sitioPrevio, setSitioPrevio] = useState<string | null>(null);
  const sitioWeb = sitioPrevio ?? SITIO_ULTRANET;

  useEffect(() => { setSitioPrevio(sitioDeOrigen()); }, []);

  useEffect(() => {
    fetch("/api/planes-conexion")
      .then((r) => r.json())
      .then((json) => setPlanes(json.planes ?? []))
      .catch(() => setPlanes([]))
      .finally(() => setPlanesLoading(false));
  }, []);

  // Con un plan preelegido desde la web, se marca su tarjeta apenas llegan los planes
  // (sin pisar una elección que el usuario ya haya hecho).
  useEffect(() => {
    const planWeb = parsePlanWeb(planInicial);
    if (!planWeb) return;
    const plan = planes.find((p) => p.tipo === planWeb.tipo && parseInt(p.nombre, 10) === planWeb.mb);
    if (plan) setForm((f) => (f.velocidad ? f : { ...f, velocidad: plan.nombre }));
  }, [planes, planInicial]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Al escribir en un campo con error, el error se va
  const setCampo = <K extends keyof FormState>(key: K, value: FormState[K], campoError?: CampoError) => {
    set(key, value);
    if (campoError && errores[campoError]) setErrores((e) => ({ ...e, [campoError]: undefined }));
  };

  const elegirSucursal = (cod: number | null) => {
    setForm((f) => ({
      ...f,
      cod_sucursal: cod,
      // La localidad del domicilio sigue a la sucursal mientras no la hayan escrito a mano
      titular_localidad: !f.titular_localidad || f.titular_localidad === SUCURSALES[f.cod_sucursal ?? 0]
        ? (cod ? SUCURSALES[cod] ?? "" : "") : f.titular_localidad,
    }));
    scrollTo(0, 0);
  };

  const tocarSucursal = (cod: number) => {
    setSucursalTocada(cod);
    setTimeout(() => { setSucursalTocada(null); elegirSucursal(cod); }, 320);
  };

  // El toggle Internet+TV / Sólo Internet no es solo un rótulo: son dos catálogos de planes
  // con precios distintos (Doble Play suele costar más que el mismo ancho de banda sin TV).
  const planesFiltrados = planes.filter((p) => p.tipo === (soloTv ? "tv" : form.go_tv ? "doble_play" : "internet"));
  const planSeleccionado = planesFiltrados.find((p) => p.nombre === form.velocidad);
  const tipoActual = soloTv ? "cli" : form.go_tv ? "tv" : "net";

  const cambiarTipo = (t: "tv" | "net" | "cli") => {
    setSoloTv(t === "cli");
    setForm((f) => ({ ...f, go_tv: t !== "net", velocidad: "" }));
    setErrores((e) => ({ ...e, plan: undefined, mapa: undefined, email: undefined }));
  };

  const elegirPlan = (plan: PlanConexion) => {
    set("velocidad", form.velocidad === plan.nombre ? "" : plan.nombre);
    if (errores.plan) setErrores((e) => ({ ...e, plan: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.cod_sucursal) return setError("Elegí tu sucursal más cercana.");
    const velocidadFinal = form.velocidad === "Otra" ? form.velocidadOtra.trim() : form.velocidad;
    const nuevos: Partial<Record<CampoError, string>> = {};
    if (soloTv && !planSeleccionado) nuevos.plan = "Elegí el plan de TV.";
    else if (!velocidadFinal && !form.go_tv) nuevos.plan = "Elegí al menos un servicio: internet o GO TV.";
    if (!form.titular_apellido_nombre.trim()) nuevos.nombre = "Falta tu nombre completo.";
    if (!form.titular_numero_documento.trim()) nuevos.documento = "Falta tu número de documento.";
    if (!form.titular_telefono.trim()) nuevos.telefono = "Falta un teléfono para contactarte.";
    if (!soloTv && form.titular_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.titular_email.trim())) nuevos.email = "Revisá el correo.";
    if (!soloTv && (form.inm_lat === null || form.inm_lng === null)) nuevos.mapa = "Marcá la ubicación de instalación en el mapa.";
    setErrores(nuevos);
    const primero = ORDEN_ERRORES.find((c) => nuevos[c]);
    if (primero) {
      document.getElementById(`so-${primero}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/solicitudes-conexion/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cod_sucursal: form.cod_sucursal,
          doble_play: form.go_tv,
          velocidad: velocidadFinal || null,
          precio: planSeleccionado?.precio ?? null,
          go_tv: form.go_tv,
          cliente_existente: soloTv,
          inm_lat: form.inm_lat,
          inm_lng: form.inm_lng,
          referencia: form.referencia,
          titular_apellido_nombre: form.titular_apellido_nombre,
          titular_tipo_documento: form.titular_tipo_documento,
          titular_numero_documento: form.titular_numero_documento,
          titular_barrio: form.titular_barrio,
          titular_localidad: form.titular_localidad,
          titular_provincia: form.titular_provincia,
          titular_calle: form.titular_calle,
          titular_numero: form.titular_numero,
          titular_piso: form.titular_piso,
          titular_dpto: form.titular_dpto,
          titular_telefono: form.titular_telefono,
          titular_email: form.titular_email,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo enviar la solicitud");
      setEnviado(true);
      scrollTo(0, 0);
      onSubmitted?.();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const logo = (ancho: number) => (
    <a href={sitioWeb} className="block w-fit mx-auto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ultranet-logo-blanco.svg" alt="Ultranet — Internet a Ultra Velocidad" className="mx-auto" style={{ width: ancho }} />
    </a>
  );

  let contenido: React.ReactNode;

  if (enviado) {
    contenido = (
      <section className="so-done so-flow">
        <div className="so-box">
          <div className="so-ok">!</div>
          <h2>¡Recibimos tu <strong>solicitud</strong>!</h2>
          <p>En breve un asesor de <strong>ULTRANET</strong> se va a comunicar con vos para coordinar la instalación.</p>
          <div className="so-sum">
            {planSeleccionado && <div><b>Plan:</b> {nombrePlan(planSeleccionado)} · {pesos(planSeleccionado.precio)}/mes</div>}
            {form.velocidad === "Otra" && form.velocidadOtra.trim() && <div><b>Velocidad:</b> {form.velocidadOtra.trim()}</div>}
            <div><b>Titular:</b> {form.titular_apellido_nombre} · {form.titular_tipo_documento} {form.titular_numero_documento}</div>
            <div><b>Teléfono:</b> {form.titular_telefono}</div>
            <div><b>Localidad:</b> {SUCURSALES[form.cod_sucursal as number]}, Catamarca</div>
          </div>
          <a href={sitioWeb} className="so-btn so-btn-line">Volver al sitio</a>
          <button type="button" className="so-otra-sol"
            onClick={() => { setForm(estadoInicial(sucursalInicial)); setSoloTv(false); setEnviado(false); }}
          >
            Cargar otra solicitud
          </button>
        </div>
      </section>
    );
  } else if (sucursalInicial === null && !form.cod_sucursal) {
    // QR universal (sin ?sucursal=): hasta que no elija localidad no se muestra el resto del
    // formulario — pensado para un QR expuesto en un evento con gente de distintas localidades.
    contenido = (
      <section className="so-intro so-flow so-step">
        {sitioPrevio ? (
          <BotonVolverSitio href={sitioPrevio} />
        ) : (
          <BotonVolver href="/enlaces" texto="Enlaces" etiqueta="Volver a enlaces" />
        )}
        <div>
          {logo(230)}
          <p>Por favor, seleccioná tu localidad para continuar</p>
          <div className="so-locs">
            {sucursalesDisponibles.map((cod, i) => (
              <button key={cod} type="button" onClick={() => tocarSucursal(cod)}
                className={`so-loc${sucursalTocada === cod ? " pick" : ""}`}
                style={{ animation: `so-panelIn .5s ${0.05 * i}s var(--so-ease-out) both` }}
              >
                <span className="so-pin">{PIN}</span>
                <span><b>{SUCURSALES[cod]}</b><small>Catamarca</small></span>
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  } else {
    contenido = (
      <div className="so-step">
        <header className="so-top so-flow">
          {/* Si eligió la localidad acá, "Volver" lo lleva a esa pantalla; si vino con ?sucursal= fija
              (QR de una sucursal), no hay pantalla anterior y vuelve al sitio. */}
          {sucursalInicial === null ? (
            <BotonVolver texto="Volver" etiqueta="Volver a elegir la localidad" onClick={() => elegirSucursal(null)} />
          ) : (
            <BotonVolverSitio href={sitioWeb} />
          )}
          {logo(200)}
          <div className="so-where">
            {PIN}
            <span>{SUCURSALES[form.cod_sucursal as number]}, Catamarca</span>
            {sucursalInicial === null && <button type="button" onClick={() => elegirSucursal(null)}>Cambiar</button>}
          </div>
        </header>

        <form onSubmit={handleSubmit} noValidate>
          {/* Plan */}
          <section className="so-sec">
            <div className="so-wrap">
              <h2 className="so-aparece">{soloTv ? <>Sumá la <strong>TV</strong> a tu internet</> : <>Elegí tu <strong>plan</strong></>}</h2>
              <div className="so-center so-aparece">
                <Pestanas
                  opciones={[{ valor: "tv", texto: "Internet + TV" }, { valor: "net", texto: "Sólo Internet" }, { valor: "cli", texto: "TV (ya soy cliente)" }]}
                  valor={tipoActual}
                  onCambio={cambiarTipo}
                />
              </div>
              {soloTv && <p className="so-cli-note">Si ya tenés internet con nosotros, elegí el plan de TV y te contactamos para sumarlo.</p>}

              <div id="so-plan">
                {planesLoading ? (
                  <p className="so-no-plans"><Loader2 size={16} className="animate-spin inline mr-2" />Cargando planes…</p>
                ) : planesFiltrados.length > 0 && (
                  <div className={`so-plans${planesFiltrados.length === 1 ? " one" : ""}`}>
                    {planesFiltrados.map((plan) => {
                      const activo = form.velocidad === plan.nombre;
                      const mb = plan.tipo === "tv" ? NaN : parseInt(plan.nombre, 10);
                      const itemsGrid = plan.incluye.filter((it) => it.icono !== "instalacion");
                      const instalacion = plan.incluye.find((it) => it.icono === "instalacion");
                      const conDescuento = plan.precio_lista !== null && plan.precio_lista > plan.precio;
                      const condAbiertas = condicionesAbiertas.includes(plan.id);
                      return (
                        <article key={plan.id} tabIndex={0}
                          className={`so-plan${activo ? " sel" : ""}${condAbiertas ? " open-cond" : ""}`}
                          onClick={() => elegirPlan(plan)}
                          onKeyDown={(e) => { if (e.key === "Enter") elegirPlan(plan); }}
                        >
                          <div className="so-plan-head so-flow">
                            <span className="so-tag">{etiquetaPlan(plan)}</span>
                            {isNaN(mb)
                              ? <div className="so-mb"><b style={{ fontSize: 34, letterSpacing: "-.8px" }}>{plan.nombre}</b></div>
                              : <div className="so-mb"><b>{mb}</b><span>Mb</span></div>}
                            <div className="so-name">{subtituloPlan(plan)}</div>
                          </div>
                          <div className="so-plan-body">
                            {!isNaN(mb) && (
                              <div className="so-speeds">
                                <span><svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6" /></svg>{mb} Mb</span>
                                <span><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" /></svg>{Math.round(mb * 0.1)} Mb</span>
                              </div>
                            )}
                            {itemsGrid.length > 0 && (
                              <ul className="so-feat">
                                {itemsGrid.map((item, i) => (
                                  <li key={i}><span><b>{item.titulo}</b> <small>{item.texto}</small></span></li>
                                ))}
                              </ul>
                            )}
                            {instalacion && (
                              <div className="so-inst">{instalacion.titulo}<small>{instalacion.texto || "Te conectamos sin costo adicional"}</small></div>
                            )}
                            {plan.precio > 0 && (
                              <div className="so-price">
                                <div>
                                  {conDescuento && <span className="so-promo">PROMO</span>}
                                  <div className="so-now"><b>{pesos(plan.precio)}</b><span>por mes</span></div>
                                </div>
                                {conDescuento && (
                                  <div className="so-was">
                                    Precio de lista <s>{pesos(plan.precio_lista as number)}</s><br />
                                    <span className="so-save">Ahorrás {pesos((plan.precio_lista as number) - plan.precio)}</span>
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="so-plan-foot">
                              {plan.condiciones ? (
                                <button type="button" className="so-cond-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCondicionesAbiertas((ids) => ids.includes(plan.id) ? ids.filter((id) => id !== plan.id) : [...ids, plan.id]);
                                  }}
                                >
                                  Ver condiciones de la promoción
                                </button>
                              ) : <span />}
                              <span className="so-choose">{activo ? "Plan elegido" : "Elegir"}</span>
                            </div>
                            {plan.condiciones && (
                              <div className="so-cond"><div>
                                {plan.condiciones.split("\n").map((linea, i) => linea.trim() && <p key={i}>{linea.trim()}</p>)}
                              </div></div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {!soloTv && (
                <div className={`so-other so-aparece${form.velocidad === "Otra" ? " open" : ""}`}>
                  <button type="button" onClick={() => set("velocidad", form.velocidad === "Otra" ? "" : "Otra")}>
                    ¿Necesitás otra velocidad? <u>Contanos cuál</u>
                  </button>
                  <div className="so-other-box"><div>
                    {form.velocidad === "Otra" && (
                      <div style={{ marginTop: 6 }}>
                        <Campo id="so-otra" label="¿Qué velocidad necesitás?" placeholder="Ej. 700 Mb" autoFocus
                          value={form.velocidadOtra} onChange={(v) => set("velocidadOtra", v)} />
                      </div>
                    )}
                  </div></div>
                </div>
              )}
            </div>
          </section>

          {/* Datos */}
          <section className="so-sec">
            <div className="so-wrap">
              <h2 className="so-aparece">Tus <strong>datos</strong></h2>
              <div className="so-card so-aparece">
                <div id="so-nombre">
                  <Campo id="so-f-nombre" label="Nombre y apellido*" autoComplete="name" error={errores.nombre}
                    value={form.titular_apellido_nombre} onChange={(v) => setCampo("titular_apellido_nombre", v, "nombre")} />
                </div>
                <div className="so-doc" id="so-documento">
                  <span>Documento*</span>
                  <Pestanas chica
                    opciones={TIPOS_DOCUMENTO.map((t) => ({ valor: t as string, texto: t }))}
                    valor={form.titular_tipo_documento}
                    onCambio={(v) => set("titular_tipo_documento", v)}
                  />
                  <Campo id="so-f-doc" label="N.º de documento*" inputMode="numeric" placeholder="Ej. 30123456" error={errores.documento}
                    value={form.titular_numero_documento} onChange={(v) => setCampo("titular_numero_documento", v, "documento")} />
                </div>
                <div className="so-grid2">
                  <div id="so-telefono">
                    <Campo id="so-f-tel" label="Teléfono*" type="tel" inputMode="tel" placeholder="Ej. 3834123456" autoComplete="tel" error={errores.telefono}
                      value={form.titular_telefono} onChange={(v) => setCampo("titular_telefono", v, "telefono")} />
                  </div>
                  {!soloTv && (
                    <div id="so-email">
                      <Campo id="so-f-mail" label="Correo electrónico" type="email" autoComplete="email" error={errores.email}
                        value={form.titular_email} onChange={(v) => setCampo("titular_email", v, "email")} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Domicilio (los clientes de TV ya tienen domicilio: no se pide) */}
          {!soloTv && (
            <section className="so-sec">
              <div className="so-wrap">
                <h2 className="so-aparece">¿Dónde <strong>instalamos</strong>?</h2>
                <div className="so-card so-aparece" id="so-mapa">
                  <UbicacionMapPicker
                    lat={form.inm_lat}
                    lng={form.inm_lng}
                    onChange={(lat, lng) => {
                      setForm((f) => ({ ...f, inm_lat: lat, inm_lng: lng }));
                      if (errores.mapa) setErrores((e) => ({ ...e, mapa: undefined }));
                    }}
                    centro={form.cod_sucursal ? SUCURSAL_COORDS[form.cod_sucursal] ?? null : null}
                    error={errores.mapa}
                  />
                  <div className="so-grid2">
                    <Campo id="so-f-barrio" label="Barrio" value={form.titular_barrio} onChange={(v) => set("titular_barrio", v)} />
                    <Campo id="so-f-loc" label="Localidad" value={form.titular_localidad} onChange={(v) => set("titular_localidad", v)} />
                  </div>
                  <div className="so-grid4">
                    <Campo id="so-f-calle" label="Calle" value={form.titular_calle} onChange={(v) => set("titular_calle", v)} />
                    <Campo id="so-f-num" label="N.º" value={form.titular_numero} onChange={(v) => set("titular_numero", v)} />
                    <Campo id="so-f-piso" label="Piso" value={form.titular_piso} onChange={(v) => set("titular_piso", v)} />
                    <Campo id="so-f-dpto" label="Dpto" value={form.titular_dpto} onChange={(v) => set("titular_dpto", v)} />
                  </div>
                  <Campo id="so-f-ref" label="Punto de referencia" placeholder="Ej. frente a la plaza, casa con portón verde…"
                    value={form.referencia} onChange={(v) => set("referencia", v)} />
                </div>
              </div>
            </section>
          )}

          {/* Enviar */}
          <section className="so-send">
            <div className="so-wrap">
              <p className="so-resume">
                {errores.plan
                  ? <b style={{ color: "#D64545" }}>{errores.plan}</b>
                  : planSeleccionado
                    ? <>Elegiste <b>{nombrePlan(planSeleccionado)}</b> a <b>{pesos(planSeleccionado.precio)}/mes</b></>
                    : form.velocidad === "Otra"
                      ? <>Elegiste <b>otra velocidad</b>: te contactamos para contarte las opciones</>
                      : "Elegí un plan para continuar"}
              </p>
              {error && <p className="so-error">{error}</p>}
              <button type="submit" disabled={sending} className="so-btn so-btn-dark">
                {sending && <Loader2 size={18} className="animate-spin" />}
                {sending ? "Enviando…" : "Quiero mi conexión"}
              </button>
              <p>
                Esta solicitud no implica el perfeccionamiento del contrato hasta que se realice la instalación del servicio en tu domicilio, sujeto a factibilidad técnica del área.{" "}
                {/* Aviso de la Ley 25.326 de Protección de Datos Personales */}
                Al enviar esta solicitud aceptás que Ultranet use tus datos para gestionarla y contactarte. Podés pedir acceso, corrección o eliminación de tus datos escribiendo a contacto@ultranet.com.ar.{" "}
                <a href="/privacidad">Política de privacidad</a>
              </p>
            </div>
          </section>
        </form>
        <footer className="so-footer">
          ¿Dudas? Llamanos al <a href="tel:08001990008">0800-199-0008 (int. 1)</a> · <a href={`${sitioWeb.replace(/\/$/, "")}/legales.html`}>Legales y tarifas</a>
        </footer>
      </div>
    );
  }

  return (
    <div className={`${jakarta.className} so-root`}>
      <style>{CSS}</style>
      {contenido}
    </div>
  );
}

// Estilos de solicitud.html (ultranet-web), con el prefijo so-
const CSS = `
.so-root {
  --so-purple: #6B3FA0; --so-purple-dark: #2E1252; --so-accent: #3FE0F5; --so-lilac-soft: #EBE1F7;
  --so-gray-bg: #F1F1F1; --so-gray: #8A8798; --so-text: #2E1252;
  --so-ease: cubic-bezier(.28,.42,.59,.86); --so-ease-out: cubic-bezier(.22,.8,.24,1);
  min-height: 100vh; background: #fff; color: var(--so-text); -webkit-font-smoothing: antialiased; overflow-x: hidden;
}
.so-root button, .so-root input { font-family: inherit; }
.so-wrap { max-width: 1100px; margin: 0 auto; padding: 0 24px; }
.so-center { text-align: center; }

/* Luz en movimiento (la misma de los bloques violetas de la web) */
.so-flow { position: relative; isolation: isolate; overflow: hidden; }
.so-flow::before { content: ""; position: absolute; inset: -60%; z-index: -1; pointer-events: none;
  background: radial-gradient(22% 36% at 26% 38%, rgba(63,224,245,.26), transparent 70%),
              radial-gradient(28% 42% at 72% 62%, rgba(139,85,192,.6), transparent 70%);
  animation: so-flow 9s ease-in-out infinite alternate; }
@keyframes so-flow {
  0%   { transform: translate3d(-8%, -6%, 0) rotate(0deg); }
  50%  { transform: translate3d(6%, 4%, 0) rotate(10deg) scale(1.05); }
  100% { transform: translate3d(-3%, 7%, 0) rotate(-6deg); }
}
@keyframes so-panelIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes so-pop { 0% { transform: scale(.96); } 60% { transform: scale(1.02); } 100% { transform: scale(1); } }
@keyframes so-shake { 10%, 90% { transform: translateX(-1px); } 30%, 70% { transform: translateX(-4px); } 50% { transform: translateX(4px); } }
.so-step, .so-aparece { animation: so-panelIn .6s var(--so-ease-out) both; }

/* Botones */
.so-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 22px 10px; border-radius: 100px; border: 1.5px solid transparent; font-size: 15px; font-weight: 600; cursor: pointer; transition: .3s var(--so-ease); }
.so-btn:disabled { opacity: .6; cursor: default; }
.so-btn-dark { background: var(--so-purple-dark); color: var(--so-accent); position: relative; isolation: isolate; overflow: hidden; }
.so-btn-dark::before { content: ""; position: absolute; inset: -80%; z-index: -1; pointer-events: none;
  background: radial-gradient(22% 40% at 28% 40%, rgba(63,224,245,.28), transparent 70%), radial-gradient(28% 45% at 72% 60%, rgba(139,85,192,.6), transparent 70%);
  animation: so-flow 6s ease-in-out infinite alternate; }
.so-btn-dark:hover:not(:disabled) { background: var(--so-purple); color: #fff; }
.so-btn-line { border-color: var(--so-purple-dark); color: var(--so-purple-dark); background: transparent; }
.so-btn-line:hover { background: var(--so-purple-dark); color: #fff; }

/* Paso 1: localidad */
.so-intro { min-height: 100vh; background: var(--so-purple-dark); color: #fff; display: flex; align-items: center; justify-content: center; padding: 50px 20px; text-align: center; }
.so-intro p { margin: 34px 0 20px; font-size: 16px; font-weight: 500; opacity: .9; }
.so-locs { display: grid; grid-template-columns: repeat(3, minmax(0, 210px)); gap: 12px; justify-content: center; }
.so-loc { display: flex; align-items: center; gap: 12px; text-align: left; border: 1.5px solid rgba(255,255,255,.14); background: rgba(255,255,255,.06); color: #fff; border-radius: 18px; padding: 10px 14px 10px 10px; cursor: pointer; transition: transform .35s var(--so-ease-out), background .3s, border-color .3s; }
.so-loc:hover { transform: translateY(-3px); background: rgba(255,255,255,.12); border-color: var(--so-accent); }
.so-pin { flex: none; width: 34px; height: 34px; border-radius: 50%; background: var(--so-accent); color: var(--so-purple-dark); display: grid; place-items: center; }
.so-root svg { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.so-pin svg { width: 17px; height: 17px; }
.so-loc b { display: block; font-size: 14.5px; font-weight: 700; }
.so-loc small { font-size: 12px; opacity: .65; }
.so-loc.pick { animation: so-pop .35s var(--so-ease-out) !important; background: var(--so-accent); color: var(--so-purple-dark); border-color: var(--so-accent); }
.so-loc.pick .so-pin { background: var(--so-purple-dark); color: var(--so-accent); }

/* Paso 2: encabezado */
.so-top { background: var(--so-purple-dark); color: #fff; text-align: center; padding: 34px 20px 30px; }
.so-where { display: inline-flex; align-items: center; gap: 8px; margin-top: 18px; background: rgba(255,255,255,.1); border-radius: 100px; padding: 6px 8px 6px 14px; font-size: 14px; font-weight: 600; }
.so-where svg { width: 15px; height: 15px; stroke: var(--so-accent); }
.so-where button { border: 0; background: rgba(255,255,255,.14); color: var(--so-accent); font-size: 12.5px; font-weight: 700; padding: 4px 10px; border-radius: 100px; cursor: pointer; transition: background .25s; }
.so-where button:hover { background: var(--so-accent); color: var(--so-purple-dark); }

.so-sec { padding: 46px 0 6px; }
.so-sec h2 { font-size: clamp(24px, 3vw, 32px); font-weight: 500; text-align: center; margin-bottom: 20px; }
.so-sec h2 strong { font-weight: 800; }

/* Pestañas con píldora deslizante */
.so-tabs { display: inline-flex; flex-wrap: wrap; justify-content: center; background: var(--so-gray-bg); border-radius: 100px; padding: 5px; position: relative; }
.so-tabs button { position: relative; z-index: 1; border: 0; background: none; cursor: pointer; font-size: 15px; font-weight: 600; padding: 9px 20px; border-radius: 100px; color: var(--so-purple-dark); transition: color .3s; }
.so-tabs button.on { color: var(--so-accent); }
.so-tabs:not(.listo) button.on { background: var(--so-purple-dark); }
.so-pill { position: absolute; left: 0; top: 0; border-radius: 100px; background: var(--so-purple-dark); transition: transform .45s var(--so-ease-out), width .45s var(--so-ease-out), height .45s var(--so-ease-out); pointer-events: none; }
.so-tabs.small { padding: 4px; }
.so-tabs.small button { font-size: 13.5px; padding: 7px 16px; }

/* Tarjetas de plan */
.so-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 18px; margin-top: 26px; align-items: start; }
.so-plans.one { grid-template-columns: minmax(0, 420px); justify-content: center; }
.so-plan { border-radius: 22px; overflow: hidden; background: var(--so-lilac-soft); border: 2px solid transparent; cursor: pointer; display: flex; flex-direction: column;
  transition: transform .4s var(--so-ease-out), box-shadow .4s, border-color .3s; animation: so-panelIn .55s var(--so-ease-out) both; }
.so-plan:nth-child(2) { animation-delay: .07s; } .so-plan:nth-child(3) { animation-delay: .14s; }
.so-plan:hover { transform: translateY(-4px); box-shadow: 0 16px 34px rgba(46,18,82,.12); }
.so-plan:focus-visible { outline: 2px solid var(--so-purple); outline-offset: 3px; }
.so-plan.sel { border-color: var(--so-purple-dark); box-shadow: 0 16px 34px rgba(46,18,82,.16); animation: so-pop .4s var(--so-ease-out); }
.so-plan-head { background: var(--so-purple-dark); color: #fff; padding: 16px 20px 18px; }
.so-plan:nth-child(2) .so-plan-head { background: var(--so-purple); }
.so-plan:nth-child(3) .so-plan-head { background: #0A7F98; }
.so-tag { display: inline-block; background: var(--so-accent); color: var(--so-purple-dark); font-size: 11px; font-weight: 700; letter-spacing: .4px; padding: 2px 10px; border-radius: 100px; }
.so-mb { display: flex; align-items: baseline; gap: 6px; margin-top: 8px; }
.so-mb b { font-size: 52px; font-weight: 800; letter-spacing: -2px; line-height: 1; }
.so-mb span { font-size: 15px; font-weight: 700; color: var(--so-accent); }
.so-name { font-size: 15px; font-weight: 600; margin-top: 4px; opacity: .9; }
.so-plan-body { padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.so-speeds { display: flex; gap: 16px; font-size: 14px; font-weight: 600; }
.so-speeds span { display: inline-flex; align-items: center; gap: 5px; }
.so-speeds svg { width: 14px; height: 14px; stroke: var(--so-purple); stroke-width: 2.4; }
.so-feat { list-style: none; display: grid; gap: 6px; }
.so-feat li { font-size: 14px; line-height: 1.4; display: flex; gap: 8px; }
.so-feat li::before { content: "-"; color: var(--so-purple); font-weight: 800; }
.so-feat li small { color: var(--so-gray); font-weight: 500; font-size: 100%; }
.so-inst { background: #fff; border-radius: 14px; padding: 9px 12px; font-size: 13.5px; font-weight: 700; }
.so-inst small { display: block; font-weight: 500; color: var(--so-gray); font-size: 12.5px; }
.so-price { margin-top: auto; padding-top: 6px; display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.so-promo { font-size: 11px; font-weight: 800; letter-spacing: .5px; background: var(--so-purple-dark); color: var(--so-accent); padding: 2px 9px; border-radius: 100px; }
.so-now { display: flex; align-items: baseline; gap: 4px; margin-top: 4px; }
.so-now b { font-size: 34px; font-weight: 800; letter-spacing: -1px; }
.so-now span { font-size: 13px; font-weight: 600; color: var(--so-gray); }
.so-was { text-align: right; font-size: 12.5px; color: var(--so-gray); }
.so-was s { font-weight: 700; }
.so-save { display: inline-block; margin-top: 4px; background: var(--so-accent); color: var(--so-purple-dark); font-weight: 800; font-size: 12px; padding: 3px 10px; border-radius: 100px; }
.so-plan-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.so-cond-btn { border: 0; background: none; font-size: 12.5px; font-weight: 600; color: var(--so-purple); text-decoration: underline; cursor: pointer; padding: 0; }
.so-choose { font-size: 13px; font-weight: 700; padding: 6px 14px; border-radius: 100px; background: #fff; color: var(--so-purple-dark); transition: .3s var(--so-ease); }
.so-plan.sel .so-choose { background: var(--so-purple-dark); color: var(--so-accent); }
.so-cond { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .45s var(--so-ease-out); }
.so-cond > div { overflow: hidden; }
.so-cond p { font-size: 12.5px; line-height: 1.6; color: #5A5068; padding-top: 4px; }
.so-plan.open-cond .so-cond { grid-template-rows: 1fr; }
.so-cli-note { white-space: nowrap; margin: 22px auto -6px; text-align: center; font-size: 15px; line-height: 1.6; color: var(--so-gray); animation: so-panelIn .5s var(--so-ease-out); }
.so-no-plans { text-align: center; color: var(--so-gray); font-size: 15px; padding: 30px 0 4px; }

/* Otra velocidad */
.so-other { margin-top: 18px; text-align: center; }
.so-other > button { border: 0; background: none; font-size: 14.5px; font-weight: 600; color: var(--so-text); cursor: pointer; }
.so-other > button u { color: var(--so-purple); }
.so-other-box { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .45s var(--so-ease-out); max-width: 420px; margin: 0 auto; text-align: left; }
.so-other-box > div { overflow: hidden; }
.so-other.open .so-other-box { grid-template-rows: 1fr; }

/* Tarjetas de datos y domicilio */
.so-card { background: #fff; border: 1.5px solid #E6E1EC; border-radius: 26px; padding: 28px; }
.so-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; }
.so-grid4 { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 0 22px; }
.so-field { position: relative; margin-bottom: 18px; }
.so-field input { width: 100%; border: 0; border-bottom: 1.5px solid #CFCAD8; padding: 22px 0 8px; font-size: 15px; font-weight: 500; color: var(--so-text); background: transparent; transition: border-color .3s; border-radius: 0; }
.so-field input:focus { outline: none; border-color: var(--so-purple); }
.so-field label { position: absolute; left: 0; top: 20px; font-size: 14.5px; font-weight: 500; color: var(--so-text); pointer-events: none; transition: .25s var(--so-ease-out); }
.so-field input:focus + label, .so-field input:not(:placeholder-shown) + label { top: 0; font-size: 12px; color: var(--so-purple); }
.so-field input::placeholder { color: transparent; }
.so-field input:focus::placeholder { color: #B9B3C6; }
.so-field.err input { border-color: #D64545; animation: so-shake .4s; }
.so-msg { display: block; font-size: 12px; color: #D64545; margin-top: 4px; }
.so-doc { display: flex; align-items: flex-end; gap: 14px; margin-bottom: 18px; flex-wrap: wrap; }
.so-doc > span { font-size: 12px; color: var(--so-purple); font-weight: 500; width: 100%; margin-bottom: -12px; }
.so-doc .so-field { flex: 1; min-width: 160px; margin-bottom: 0; }

/* Mapa (UbicacionMapPicker) */
.so-map { height: 300px; border-radius: 18px; overflow: hidden; position: relative; z-index: 0; background: var(--so-gray-bg); }
.so-map-tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 12px 0 22px; }
.so-map-tools p { font-size: 13px; color: var(--so-gray); max-width: 460px; }
.so-map-tools p.ok { color: #0D5D6E; font-weight: 600; }
.so-map-tools p.bad { color: #D64545; font-weight: 600; }
.so-geo { font-size: 13.5px; padding: 7px 16px; }
.so-geo svg { width: 15px; height: 15px; }

/* Enviar */
.so-send { padding: 30px 0 70px; text-align: center; }
.so-send .so-btn { width: 100%; max-width: 980px; padding: 15px; font-size: 17px; }
.so-send p { margin-top: 14px; font-size: 12.5px; color: var(--so-gray); line-height: 1.6; max-width: 640px; margin-left: auto; margin-right: auto; }
.so-send p a { text-decoration: underline; text-underline-offset: 2px; }
.so-send p.so-resume { margin: 0 auto 16px; font-size: 14px; }
.so-resume b { color: var(--so-text); font-weight: 800; }
.so-send p.so-error { margin: 0 auto 14px; color: #D64545; font-weight: 600; font-size: 14px; }

/* Confirmación */
.so-done { min-height: 100vh; display: flex; align-items: center; justify-content: center; text-align: center; padding: 40px 20px; background: var(--so-purple-dark); color: #fff; }
.so-box { max-width: 480px; animation: so-panelIn .6s var(--so-ease-out); }
.so-ok { width: 70px; height: 70px; border-radius: 50%; background: var(--so-accent); color: var(--so-purple-dark); display: grid; place-items: center; margin: 0 auto 22px; font-size: 34px; font-weight: 800; animation: so-pop .5s var(--so-ease-out); }
.so-done h2 { font-size: 30px; font-weight: 500; }
.so-done h2 strong { font-weight: 800; color: var(--so-accent); }
.so-done p { margin-top: 12px; opacity: .85; line-height: 1.6; }
.so-sum { margin: 22px 0; background: rgba(255,255,255,.08); border-radius: 18px; padding: 16px 18px; text-align: left; font-size: 14px; display: grid; gap: 6px; }
.so-sum b { color: var(--so-accent); font-weight: 700; }
.so-done .so-btn-line { border-color: #fff; color: #fff; }
.so-done .so-btn-line:hover { background: #fff; color: var(--so-purple-dark); }
.so-otra-sol { display: block; margin: 18px auto 0; border: 0; background: none; color: #fff; opacity: .7; font-size: 13px; text-decoration: underline; text-underline-offset: 4px; cursor: pointer; }
.so-otra-sol:hover { opacity: 1; }

.so-footer { text-align: center; font-size: 12.5px; color: var(--so-gray); padding: 0 20px 30px; }
.so-footer a { color: var(--so-text); font-weight: 600; }

@media (max-width: 720px) {
  .so-locs { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 440px; margin: 0 auto; }
  .so-grid2 { grid-template-columns: 1fr; }
  .so-grid4 { grid-template-columns: 1fr 1fr; }
  .so-card { padding: 22px 18px; }
  .so-tabs button { font-size: 12.5px; padding: 8px 9px; }
  .so-tabs.small button { padding: 7px 14px; }
  .so-cli-note { white-space: normal; font-size: 14px; }
  .so-was { text-align: left; }
  .so-mb b { font-size: 44px; }
}
@media (prefers-reduced-motion: reduce) { .so-root *, .so-root *::before { animation: none !important; transition: none !important; } }
`;
