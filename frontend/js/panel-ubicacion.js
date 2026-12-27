// Sección Ubicación: los camiones con un viaje en curso, en una lista y en un mapa.
window.TracPremiumUbicacion = (panel) => {
  const { el, unir, ventana } = panel;
  const PATH = "/transportista/viajes/ubicacion";
  const CADA_MS = 60000;
  const SENAL_VIEJA_MIN = 30;

  const ENCUADRE = { padding: { top: 70, bottom: 45, left: 50, right: 75 }, maxZoom: 11 };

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

  // El camino no cambia mientras el viaje está en curso: se pide una vez por viaje.
  const recorridos = new Map();
  const pedirRecorrido = (ref) => {
    if (!recorridos.has(ref)) {
      recorridos.set(ref, panel.api("GET", "/transportista/viajes/" + ref + "/recorrido")
        .then((data) => data.recorrido)
        .catch(() => { recorridos.delete(ref); return null; })); // sin recorrido, el mapa igual sirve
    }
    return recorridos.get(ref);
  };

  const textoRecorrido = (recorrido) => {
    if (!recorrido) return "";
    if (recorrido.sin_encontrar.length) return "No encontramos en el mapa: " + recorrido.sin_encontrar.join(", ") + ".";
    return recorrido.linea
      ? "Recorrido orientativo: " + recorrido.distancia_km.toLocaleString("es-ES", { useGrouping: "always" }) + " km, unas " + duracion(recorrido.duracion_min) + " de manejo"
      : "";
  };

  const hora = (texto) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    .format(new Date(texto + ":00Z"));

  // Lo que le falta al camión, con el tráfico de ahora. Se vuelve a pedir en cada vuelta: el servidor recalcula cada 5 minutos.
  const textoLlegada = (llegada) => llegada && el("div", {},
    ...llegada.paradas.filter((parada) => parada.llega_en).map((parada) => el("span", { class: "signal " + (parada.tarde ? "is-warn" : "") },
      "Llega a " + parada.nombre + " el " + hora(parada.llega_en) + (parada.tarde ? ", después de lo previsto (" + hora(parada.prevista) + ")" : ""))),
    el("span", { class: "signal muted" }, "Faltan " + llegada.distancia_km.toLocaleString("es-ES", { useGrouping: "always" }) + " km"
      + (llegada.trafico_min >= 5 ? ", con " + duracion(llegada.trafico_min) + " de demora por el tráfico" : "")
      + ". Cuenta una hora por parada y no los descansos del chofer."));

  // ---------- Mapa ----------

  const abrirMapa = (viajesIniciales) => {
    let viajes = conSenal(viajesIniciales);
    let elegido = null;
    let objeto = null;
    let cerrado = false;
    let listo = false; // el estilo ya admite capas
    let movido = false; // no correrle el mapa a quien ya lo está mirando
    let paradas = [];
    const marcadores = new Map();
    const caminos = new Map(); // ref: recorrido ya recibido
    const llegadas = new Map(); // ref: última llegada calculada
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
      pintarElegido();
      if (mover && objeto && viaje) {
        encuadrar([viaje], true);
        lienzo.scrollIntoView({ block: "nearest" });
      }
    };

    // Los camiones y, si ya están, sus recorridos completos.
    const encuadrar = (cuales, animar) => {
      const limites = new window.maplibregl.LngLatBounds();
      for (const viaje of cuales) {
        limites.extend([viaje.posicion.lng, viaje.posicion.lat]);
        const camino = caminos.get(viaje.ref);
        if (camino) camino.paradas.forEach((parada) => limites.extend([parada.lng, parada.lat]));
        if (camino && camino.linea) camino.linea.forEach((punto) => limites.extend(punto));
      }
      const quieto = !animar || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      objeto.fitBounds(limites, { ...ENCUADRE, duration: quieto ? 0 : 600 });
    };

    // Todos los recorridos se ven finos; el del camión elegido, grueso y con sus paradas.
    const pintarElegido = () => {
      if (!listo) return;
      const esElegido = ["==", ["get", "ref"], elegido || ""];
      objeto.setPaintProperty("recorridos", "line-width", ["case", esElegido, 5, 3]);
      objeto.setPaintProperty("recorridos", "line-opacity", ["case", esElegido, 1, elegido ? 0.35 : 0.75]);
      paradas.forEach((marcador) => marcador.remove());
      const camino = caminos.get(elegido);
      paradas = (camino ? camino.paradas : []).map((parada, indice, todas) => {
        const punta = indice === 0 ? "Origen: " : indice === todas.length - 1 ? "Destino: " : "";
        const marcador = new window.maplibregl.Marker({
          element: el("div", { class: "map-stop" + (punta ? "" : " is-middle") }, el("span", {}, punta + parada.nombre)),
        }).setLngLat([parada.lng, parada.lat]).addTo(objeto);
        marcador.getElement().removeAttribute("aria-label");
        marcador.getElement().removeAttribute("role");
        return marcador;
      });
    };

    const pintarCaminos = () => {
      if (!listo) return;
      const conLinea = viajes.filter((viaje) => caminos.get(viaje.ref) && caminos.get(viaje.ref).linea);
      if (conLinea.length) objeto.getSource("recorridos").attribution = TracPremiumMapa.CREDITO_RUTAS;
      objeto.getSource("recorridos").setData({
        type: "FeatureCollection",
        features: conLinea.map((viaje) => ({
          type: "Feature",
          properties: { ref: viaje.ref },
          geometry: { type: "LineString", coordinates: caminos.get(viaje.ref).linea },
        })),
      });
      pintarElegido();
    };

    const traerCaminos = async () => {
      const nuevos = viajes.filter((viaje) => !caminos.has(viaje.ref));
      const recibidos = await Promise.all(nuevos.map((viaje) => pedirRecorrido(viaje.ref)));
      if (cerrado) return;
      nuevos.forEach((viaje, indice) => { if (recibidos[indice]) caminos.set(viaje.ref, recibidos[indice]); });
      if (!recibidos.some(Boolean)) return;
      pintarLista();
      pintarCaminos();
      if (viajes.length === 1 && !elegido) destacar(viajes[0].ref, false);
      if (objeto && !movido) encuadrar(viajes, false);
    };

    const traerLlegadas = async () => {
      await Promise.all(viajes.map(async ({ ref }) => {
        const { llegada } = await panel.api("GET", "/transportista/viajes/" + ref + "/llegada").catch(() => ({ llegada: null }));
        llegadas.set(ref, llegada);
      }));
      if (!cerrado) pintarLista();
    };

    const pintarLista = () => {
      if (lista.contains(document.activeElement)) return; // no sacarle el foco a quien está usando la lista
      lista.replaceChildren(...viajes.map((viaje) => el("div", { class: "panel-row" + (viaje.ref === elegido ? " is-on" : ""), "data-ref": viaje.ref },
        el("div", { class: "panel-row-main" },
          ...datos(viaje).childNodes,
          textoRecorrido(caminos.get(viaje.ref)) && el("span", { class: "signal muted" }, textoRecorrido(caminos.get(viaje.ref))),
          textoLlegada(llegadas.get(viaje.ref))),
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
    traerLlegadas();

    mapa = {
      pintar: (nuevos) => {
        viajes = conSenal(nuevos);
        pintarMarcadores();
        pintarLista();
        pintarCaminos();
        traerCaminos();
        traerLlegadas();
      },
    };
    dialogo.addEventListener("close", () => {
      cerrado = true;
      mapa = null;
      dialogo.classList.remove("is-wide");
      if (objeto) objeto.remove();
    }, { once: true });

    TracPremiumMapa.cargar().then((maplibregl) => {
      if (cerrado) return;
      const limites = new maplibregl.LngLatBounds();
      viajes.forEach((viaje) => limites.extend([viaje.posicion.lng, viaje.posicion.lat]));
      objeto = TracPremiumMapa.crear(maplibregl, { container: lienzo, bounds: limites, fitBoundsOptions: ENCUADRE });
      objeto.once("style.load", () => {
        const rotulos = objeto.getStyle().layers.find((capa) => capa.type === "symbol");
        objeto.addSource("recorridos", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        objeto.addLayer({
          id: "recorridos",
          type: "line",
          source: "recorridos",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#1f4fa3", "line-width": 3 },
        }, rotulos && rotulos.id);
        listo = true;
        pintarCaminos();
      });
      objeto.once("load", () => { aviso.hidden = true; });
      objeto.on("movestart", (evento) => { if (evento.originalEvent) movido = true; });
      // Un mosaico suelto que falla no importa; sin el estilo no hay mapa.
      objeto.on("error", () => { if (!objeto.isStyleLoaded() && !aviso.hidden) fallar(); });
      pintarMarcadores();
      traerCaminos();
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
    senal,
    nombre: camion,
    detalle: (viaje) => unir(viaje.chofer && viaje.chofer.nombre, viaje.remolque, recorrido(viaje)),
    fila,
    alMostrar: () => { if (!reloj) reloj = setInterval(refrescar, CADA_MS); },
  };
};
