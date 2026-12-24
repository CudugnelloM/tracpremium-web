// Sección Ubicación: los camiones con un viaje en curso, en una lista y en un mapa.
// El mapa es MapLibre con los mosaicos de OpenFreeMap (uso comercial permitido, sin clave).
window.TracPremiumUbicacion = (panel) => {
  const { el, unir, ventana } = panel;
  const PATH = "/transportista/viajes/ubicacion";
  const ESTILO = "https://tiles.openfreemap.org/styles/liberty";
  const VENDOR = "../vendor/maplibre/maplibre-gl";
  const CADA_MS = 60000;
  const SENAL_VIEJA_MIN = 30;

  const TEXTOS_MAPA = {
    "NavigationControl.ZoomIn": "Acercar",
    "NavigationControl.ZoomOut": "Alejar",
    "AttributionControl.ToggleAttribution": "Ver los créditos del mapa",
    "Map.Title": "Mapa",
    "Marker.Title": "Camión",
  };

  let mapa = null; // { pintar } mientras la ventana está abierta

  // ---------- Textos ----------

  const camion = (viaje) => viaje.vehiculo || (viaje.chofer && viaje.chofer.nombre) || "Tu camión";
  const recorrido = (viaje) => viaje.origen + " a " + viaje.destino;
  const conSenal = (viajes) => viajes.filter((viaje) => viaje.posicion);

  const minutosDesde = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const duracion = (minutos) => {
    if (minutos < 60) return minutos + " min";
    const horas = Math.floor(minutos / 60);
    if (horas >= 48) return Math.floor(horas / 24) + " días";
    return horas + " h" + (minutos % 60 ? " " + (minutos % 60) + " min" : "");
  };

  const senal = ({ posicion }) => {
    if (!posicion) return ["muted", "Sin señal desde que salió"];
    const minutos = minutosDesde(posicion.recibida_en);
    const texto = minutos < 1 ? "Señal de recién" : "Última señal hace " + duracion(minutos);
    return [minutos >= SENAL_VIEJA_MIN ? "is-warn" : "muted", unir(texto, posicion.precision_m > 1000 && "ubicación aproximada")];
  };

  const enlaceGoogle = (viaje, clase = "btn btn-outline") => el("a", {
    class: clase,
    href: "https://www.google.com/maps/search/?api=1&query=" + viaje.posicion.lat + "%2C" + viaje.posicion.lng,
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": "Abrir " + camion(viaje) + " en Google Maps",
  }, "Abrir en Google Maps");

  const datos = (viaje) => {
    const [clase, texto] = senal(viaje);
    return el("div", { class: "panel-row-main" },
      el("strong", {}, unir(camion(viaje), viaje.vehiculo && viaje.chofer && viaje.chofer.nombre)),
      el("span", { class: "muted" }, recorrido(viaje)),
      el("span", { class: "signal " + clase }, texto));
  };

  const fila = (viaje) => el("div", { class: "panel-row" },
    datos(viaje),
    viaje.posicion
      ? el("div", { class: "panel-row-actions" }, enlaceGoogle(viaje))
      : el("p", { class: "panel-row-note muted" }, "Revisá que el chofer tenga la app abierta y la ubicación permitida siempre."));

  // ---------- Mapa ----------

  let libreria = null;
  // Pesa casi 300 KB: se baja recién cuando alguien abre el mapa.
  const cargarLibreria = () => {
    if (!libreria) {
      libreria = new Promise((resolve, reject) => {
        document.head.append(
          el("link", { rel: "stylesheet", href: VENDOR + ".css" }),
          el("script", { src: VENDOR + ".js", onload: () => resolve(window.maplibregl), onerror: reject }));
      }).catch((error) => {
        libreria = null;
        throw error;
      });
    }
    return libreria;
  };

  const abrirMapa = (viajesIniciales) => {
    let viajes = conSenal(viajesIniciales);
    let elegido = null;
    let objeto = null;
    const marcadores = new Map();
    const aviso = el("p", { class: "map-note", role: "status" }, "Cargando el mapa…");
    const lienzo = el("div", { class: "map-canvas" });
    const lista = el("div", { class: "map-list" });

    const destacar = (ref, mover) => {
      elegido = ref;
      const viaje = viajes.find((otro) => otro.ref === ref);
      for (const [otro, { boton }] of marcadores) {
        boton.setAttribute("aria-pressed", String(otro === ref));
        boton.parentElement.style.zIndex = otro === ref ? 1 : "";
      }
      lista.querySelectorAll("[data-ref]").forEach((nodo) => {
        nodo.classList.toggle("is-on", nodo.dataset.ref === ref);
        if (nodo.dataset.ref === ref && !mover) nodo.scrollIntoView({ block: "nearest" });
      });
      if (mover && objeto && viaje) {
        const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        objeto.easeTo({ center: [viaje.posicion.lng, viaje.posicion.lat], zoom: Math.max(objeto.getZoom(), 9), duration: quieto ? 0 : 600 });
        lienzo.scrollIntoView({ block: "nearest" });
      }
    };

    const pintarLista = () => {
      if (lista.contains(document.activeElement)) return; // no sacarle el foco a quien está usando la lista
      lista.replaceChildren(...viajes.map((viaje) => el("div", { class: "panel-row" + (viaje.ref === elegido ? " is-on" : ""), "data-ref": viaje.ref },
        datos(viaje),
        el("div", { class: "panel-row-actions" },
          panel.button("Ver en el mapa", () => destacar(viaje.ref, true), "btn-outline only-map"),
          enlaceGoogle(viaje)))));
    };

    const pintarMarcadores = () => {
      if (!objeto) return;
      for (const [ref, { marcador }] of marcadores) {
        if (viajes.some((viaje) => viaje.ref === ref)) continue;
        marcador.remove();
        marcadores.delete(ref);
      }
      for (const viaje of viajes) {
        const punto = [viaje.posicion.lng, viaje.posicion.lat];
        const previo = marcadores.get(viaje.ref);
        if (previo) {
          previo.marcador.setLngLat(punto);
          continue;
        }
        const boton = el("button", { type: "button", class: "map-truck", "aria-pressed": "false", onclick: () => destacar(viaje.ref, false) }, camion(viaje));
        // MapLibre le pone su propio rol al elemento: el botón va adentro.
        const marcador = new window.maplibregl.Marker({ element: el("div", {}, boton), anchor: "bottom" }).setLngLat(punto).addTo(objeto);
        marcador.getElement().removeAttribute("aria-label");
        marcador.getElement().removeAttribute("role");
        marcadores.set(viaje.ref, { marcador, boton });
      }
    };

    const fallar = () => {
      aviso.textContent = "No pudimos cargar el mapa. Podés abrir cada camión en Google Maps desde la lista.";
      aviso.hidden = false;
      lienzo.hidden = true;
      lista.classList.add("is-alone");
    };

    const contenido = el("div", {}, aviso, lienzo, lista);
    pintarLista();
    ventana("Dónde están tus camiones", viajes.length > 1 ? "Tocá un camión para destacarlo." : "", contenido);
    const dialogo = contenido.closest("dialog");
    dialogo.classList.add("is-wide");

    mapa = {
      pintar: (nuevos) => {
        viajes = conSenal(nuevos);
        pintarMarcadores();
        pintarLista();
      },
    };
    let cerrado = false;
    dialogo.addEventListener("close", () => {
      cerrado = true;
      mapa = null;
      dialogo.classList.remove("is-wide");
      if (objeto) objeto.remove();
    }, { once: true });

    cargarLibreria().then((maplibregl) => {
      if (cerrado) return;
      const limites = new maplibregl.LngLatBounds();
      viajes.forEach((viaje) => limites.extend([viaje.posicion.lng, viaje.posicion.lat]));
      objeto = new maplibregl.Map({
        container: lienzo,
        style: ESTILO,
        bounds: limites,
        fitBoundsOptions: { padding: { top: 70, bottom: 40, left: 60, right: 100 }, maxZoom: 11 },
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
        locale: TEXTOS_MAPA,
      });
      objeto.touchZoomRotate.disableRotation();
      objeto.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      objeto.once("style.load", () => {
        // El estilo trae los nombres en inglés.
        for (const { id, layout } of objeto.getStyle().layers) {
          if (layout && JSON.stringify(layout["text-field"] || "").includes("name")) {
            objeto.setLayoutProperty(id, "text-field", ["coalesce", ["get", "name:es"], ["get", "name"]]);
          }
        }
      });
      objeto.once("load", () => { aviso.hidden = true; });
      // Un mosaico suelto que falla no importa; sin el estilo no hay mapa.
      objeto.on("error", () => { if (!objeto.isStyleLoaded() && !aviso.hidden) fallar(); });
      pintarMarcadores();
    }).catch(() => { if (!cerrado) fallar(); });
  };

  // ---------- Actualización ----------

  let reloj = null;
  const refrescar = async () => {
    if (window.location.hash !== "#ubicacion") {
      clearInterval(reloj);
      reloj = null;
      return;
    }
    if (document.hidden) return;
    try {
      const { ubicacion } = await panel.api("GET", PATH);
      if (window.location.hash !== "#ubicacion") return;
      panel.reemplazar(ubicacion);
      if (mapa) mapa.pintar(ubicacion);
    } catch {
      // Se reintenta en la próxima vuelta; la lista ya dice de cuándo es cada señal.
    }
  };
  document.addEventListener("visibilitychange", () => { if (reloj && !document.hidden) refrescar(); });

  return {
    titulo: "Ubicación",
    bajada: "Solo tus choferes, mientras tienen un viaje en curso.",
    agregar: "Abrir mapa",
    accion: abrirMapa,
    accionPosible: (viajes) => conSenal(viajes).length > 0,
    buscar: "Matrícula, chofer o lugar",
    vacio: "No hay camiones en viaje. Cuando marques la salida de un viaje, vas a ver acá dónde está.",
    path: PATH,
    nombre: camion,
    detalle: (viaje) => unir(viaje.chofer && viaje.chofer.nombre, viaje.remolque, recorrido(viaje)),
    fila,
    alMostrar: () => { if (!reloj) reloj = setInterval(refrescar, CADA_MS); },
  };
};
