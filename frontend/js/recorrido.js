// Recorrido de un reparto: en qué orden parar, a qué hora se llega y el mapa con las paradas.
// Una parada es { carga, tipo: "carga" | "descarga", nombre, punto: { lat, lng }, hora }. `carga` une cada
// descarga con lo que hay que haber subido antes; `hora` es la que escribió la persona, o vacía.
window.TracPremiumRecorrido = (() => {
  const HORA = 3600000;
  const CUARTO = HORA / 4;
  const DIA = 24 * HORA;
  const CERCA_KM = 2; // el mismo muelle, con el punto apenas corrido
  const KM_POR_HORA = 70;
  const ABRE = 6;
  const CIERRA = 19;
  const RUMBO_AL_DIA_SIGUIENTE = 8;
  const MAX_CAMINOS = 20000;

  // Hora de España escrita como UTC, igual que en el resto del panel.
  const leer = (texto) => Date.parse(texto + ":00Z");
  const escribir = (ms) => new Date(ms).toISOString().slice(0, 16);

  // En línea recta con un 25 % más por las curvas: alcanza para ordenar, no para cobrar.
  const km = (a, b) => {
    const rad = Math.PI / 180;
    const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
      + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(h)) * 1.25);
  };

  // Una hora para cargar o descargar y seguir, más el camino. Subir varias cosas en el mismo lugar no suma.
  const demora = (antes, parada) => {
    const distancia = km(antes.punto, parada.punto);
    if (distancia < CERCA_KM && antes.tipo === parada.tipo) return 0;
    return HORA + (distancia / KM_POR_HORA) * HORA;
  };

  // Sin hora escrita, se propone la primera posible entre las 6 y las 19.
  const llegar = (antes, parada, sale) => {
    const real = sale + demora(antes, parada);
    const posible = Math.ceil(real / CUARTO) * CUARTO;
    if (parada.hora) {
      const pedida = leer(parada.hora);
      const tarde = pedida < real - CUARTO;
      return { en: pedida, posible, tarde, sigue: tarde ? real : pedida, espera: Math.max(0, pedida - real) / HORA };
    }
    const hora = new Date(posible).getUTCHours();
    const fuera = demora(antes, parada) > 0 && (hora >= CIERRA || hora < ABRE);
    const en = fuera ? Math.floor((posible + (hora >= CIERRA ? DIA : 0)) / DIA) * DIA + RUMBO_AL_DIA_SIGUIENTE * HORA : posible;
    return { en, posible, tarde: false, sigue: en, espera: 0 };
  };

  // El camino más corto que cumple las horas escritas. Cada descarga va después de su carga.
  const ordenar = (paradas, salida) => {
    let mejor = null;
    let intentos = 0;
    const caminar = (camino, quedan, sale, costo) => {
      if (mejor && costo >= mejor.costo) return;
      if (!quedan.length) {
        mejor = { camino, costo };
        return;
      }
      intentos += 1;
      if (intentos > MAX_CAMINOS && mejor) return;
      const ultima = camino[camino.length - 1];
      quedan
        .filter((parada) => parada.tipo === "carga" || !quedan.some((otra) => otra.tipo === "carga" && otra.carga === parada.carga))
        .map((parada) => {
          if (!ultima) return { parada, sigue: leer(parada.hora || salida), costo: 0 };
          const { sigue, tarde, espera } = llegar(ultima, parada, sale);
          return { parada, sigue, costo: km(ultima.punto, parada.punto) + (tarde ? 100000 : 0) + espera * 10 };
        })
        .sort((a, b) => a.costo - b.costo)
        .forEach((paso) => caminar([...camino, paso.parada], quedan.filter((otra) => otra !== paso.parada), paso.sigue, costo + paso.costo));
    };
    caminar([], paradas, 0, 0);
    return mejor.camino;
  };

  // `salida`: cuándo arranca si la primera parada no tiene hora.
  const armar = (paradas, salida) => {
    let sale = 0;
    let anterior = null;
    const lista = ordenar(paradas, salida).map((parada) => {
      const paso = anterior
        ? llegar(anterior, parada, sale)
        : { en: leer(parada.hora || salida), posible: 0, tarde: false, sigue: leer(parada.hora || salida) };
      const nueva = {
        ...parada,
        en: escribir(paso.en), tarde: paso.tarde, posible: paso.tarde ? escribir(paso.posible) : "",
        km: anterior ? km(anterior.punto, parada.punto) : 0, desde: anterior && anterior.nombre,
      };
      sale = paso.sigue;
      anterior = parada;
      return nueva;
    });
    return { lista, km: lista.reduce((suma, parada) => suma + parada.km, 0) };
  };

  // ---------- Mapa ----------

  const ENCUADRE = { padding: { top: 55, bottom: 45, left: 45, right: 60 }, maxZoom: 13 };
  const abiertos = new Set();

  // `trazar(puntos)` pide el camino por carretera; sin él las paradas se unen con rectas.
  const mapa = ({ el }, { trazar, alMedir }) => {
    const aviso = el("p", { class: "map-note muted", role: "status" }, "Cargando el mapa…");
    const lienzo = el("div", { class: "map-canvas route-map", role: "group", "aria-label": "Mapa del recorrido" });
    const nodo = el("div", {}, aviso, lienzo);
    let objeto = null;
    let listo = false;
    let paradas = [];
    let camion = null;
    let marcas = [];
    let pedido = "";
    let encuadrado = "";
    let linea = null;

    const pintar = () => {
      if (!listo || !paradas.length) return;
      const recta = paradas.map(({ punto }) => [punto.lng, punto.lat]);
      objeto.getSource("recorrido").setData({
        type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: linea || recta },
      });
      objeto.setPaintProperty("recorrido", "line-dasharray", linea ? [1, 0] : [2, 1.5]);
      marcas.forEach((marca) => marca.remove());
      const lugares = [];
      paradas.forEach((parada, indice) => {
        const mismo = lugares.find(({ punto }) => km(punto, parada.punto) < CERCA_KM);
        if (mismo) mismo.numeros.push(indice + 1);
        else lugares.push({ ...parada, numeros: [indice + 1] });
      });
      marcas = lugares.map(({ punto, nombre, numeros }) => marcar(
        el("div", { class: "map-number" }, numeros.length > 2 ? numeros[0] + " a " + numeros[numeros.length - 1] : numeros.join(" y "), el("span", {}, nombre)), punto));
      if (camion) marcas.push(marcar(el("div", {}, el("span", { class: "map-truck" }, camion.nombre)), camion.punto, "bottom"));
      if (encuadrado === pedido) return; // mientras las paradas sean las mismas, no se mueve lo que está mirando
      encuadrado = pedido;
      const limites = new window.maplibregl.LngLatBounds();
      [...recta, ...(camion ? [[camion.punto.lng, camion.punto.lat]] : [])].forEach((punto) => limites.extend(punto));
      objeto.fitBounds(limites, { ...ENCUADRE, duration: 0 });
    };

    const marcar = (element, punto, anchor = "center") => {
      const marca = new window.maplibregl.Marker({ element, anchor }).setLngLat([punto.lng, punto.lat]).addTo(objeto);
      ["aria-label", "role"].forEach((atributo) => element.removeAttribute(atributo));
      return marca;
    };

    const iniciar = async () => {
      try {
        const maplibregl = await TracPremiumMapa.cargar();
        await new Promise((resolve) => { setTimeout(resolve, 0); }); // la vista entra a la página después de armarse
        if (!lienzo.isConnected) return;
        const [{ punto }] = paradas;
        objeto = TracPremiumMapa.crear(maplibregl, { container: lienzo, center: [punto.lng, punto.lat], zoom: 6 });
        abiertos.add({ lienzo, objeto });
        objeto.once("style.load", () => {
          const rotulos = objeto.getStyle().layers.find((capa) => capa.type === "symbol");
          objeto.addSource("recorrido", {
            type: "geojson", data: { type: "FeatureCollection", features: [] },
            attribution: '<a href="https://www.geoapify.com/" target="_blank" rel="noopener">Recorridos: Geoapify</a>',
          });
          objeto.addLayer({
            id: "recorrido", type: "line", source: "recorrido",
            layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#1f4fa3", "line-width": 4 },
          }, rotulos && rotulos.id);
          listo = true;
          aviso.hidden = true;
          pintar();
        });
        objeto.on("error", () => { if (!listo) fallar(); });
      } catch {
        fallar();
      }
    };
    const fallar = () => {
      aviso.textContent = "No pudimos cargar el mapa. El orden y las horas siguen siendo válidos.";
      aviso.hidden = false;
      lienzo.hidden = true;
    };

    const mostrar = (nuevas, unCamion = null) => {
      for (const abierto of abiertos) {
        if (abierto.lienzo.isConnected || abierto.lienzo === lienzo) continue;
        abierto.objeto.remove();
        abiertos.delete(abierto);
      }
      const primera = !paradas.length;
      paradas = nuevas;
      camion = unCamion;
      if (primera) iniciar();
      nodo.hidden = false;
      const puntos = paradas.map(({ punto }) => punto);
      const clave = JSON.stringify(puntos);
      if (clave !== pedido) {
        pedido = clave;
        linea = null;
        alMedir(null);
        trazar(puntos).then((camino) => {
          if (clave !== pedido || !camino) return;
          linea = camino.linea;
          alMedir(camino);
          pintar();
        }).catch(() => {}); // quedan las rectas y los km estimados
      }
      pintar();
    };

    return { nodo, mostrar };
  };

  // ---------- Recorrido de un formulario ----------

  const cuando = (iso) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    .format(new Date(iso + ":00Z"));
  const tiempo = (minutos) => (minutos < 60 ? minutos + " min" : Math.floor(minutos / 60) + " h" + (minutos % 60 ? " " + (minutos % 60) + " min" : ""));

  // El camino real solo si el servidor tiene con qué calcularlo.
  const pedirCamino = (api, path) => async (puntos) => (puntos.length < 2 ? null : (await api("POST", path + "/recorrido", { puntos })).recorrido);

  // Cada parada trae además `control` (el campo de fecha y hora) y `nota` (el renglón de abajo).
  // Donde nadie escribió la hora se pone la propuesta, y se corrige sola si cambia el recorrido.
  const guia = (panel, { path, falta }) => {
    const { el, button, numero } = panel;
    const total = el("strong", { class: "route-total" });
    const lista = el("ol", { class: "route-list" });
    const vista = mapa(panel, {
      trazar: pedirCamino(panel.api, path),
      alMedir: (camino) => {
        medido = camino;
        pintarTotal();
      },
    });
    const pendiente = el("p", { class: "muted" }, falta);
    const cuerpo = el("div", { class: "route", hidden: true }, vista.nodo, el("div", {}, total, lista,
      el("p", { class: "muted" }, "Las horas son aproximadas: cuentan una hora para cargar o descargar en cada parada, y no los descansos del chofer.")));
    let plan = null;
    let medido = null;

    const pintarTotal = () => {
      if (!plan) return;
      total.textContent = medido
        ? numero(medido.distancia_km) + " km por carretera, " + tiempo(medido.duracion_min) + " de manejo"
        : "Unos " + numero(plan.km) + " km en total";
    };
    const propuesta = ({ control }) => control.dataset.propuesta || "";
    const escrita = (parada) => (parada.control.value && parada.control.value !== propuesta(parada) ? parada.control.value : "");
    const proponer = ({ control }, hora) => {
      if (!control.value || control.value === (control.dataset.propuesta || "")) control.value = hora;
      control.dataset.propuesta = hora;
    };

    const actualizar = (paradas) => {
      const conHora = paradas.map((parada) => ({ ...parada, hora: escrita(parada) }));
      const salida = conHora.filter(({ tipo, hora }) => tipo === "carga" && hora).map(({ hora }) => hora).sort()[0];
      const completo = salida && conHora.every(({ punto }) => punto);
      plan = completo ? armar(conHora, salida) : null;
      cuerpo.hidden = !completo;
      pendiente.hidden = Boolean(completo);
      if (!completo) {
        paradas.forEach((parada) => {
          proponer(parada, "");
          parada.nota.replaceChildren();
        });
        return null;
      }
      plan.lista.forEach((parada, indice) => {
        const { control, nota, tarde, posible, hora } = parada;
        if (hora) control.dataset.propuesta = "";
        else proponer(parada, parada.en);
        control.toggleAttribute("aria-invalid", false);
        if (tarde) control.setAttribute("aria-invalid", "true");
        nota.className = "hour-note " + (tarde ? "is-bad" : "muted");
        // Al tocar el botón, el campo pierde el foco y se vuelve a pasar por acá: si el aviso es el mismo, se deja.
        const igual = tarde && nota.dataset.posible === posible && nota.firstChild;
        nota.dataset.posible = tarde ? posible : "";
        if (igual) return;
        nota.replaceChildren(...(tarde
          ? ["No llega a esa hora. Lo más temprano es el " + cuando(posible) + ". ", button("Usar la hora propuesta", () => {
            control.value = "";
            control.focus();
            control.dispatchEvent(new Event("input", { bubbles: true }));
            control.dispatchEvent(new Event("focusout", { bubbles: true }));
          })]
          : hora ? [indice > 0 ? "Hora puesta por vos. Si la borrás, vuelve la propuesta." : ""] : ["Hora propuesta por el recorrido. Podés cambiarla."]));
      });
      lista.replaceChildren(...plan.lista.map((parada) => el("li", {},
        el("strong", {}, (parada.tipo === "carga" ? "Carga en " : "Entrega en ") + parada.nombre),
        el("span", { class: parada.tarde ? "is-bad" : "muted" }, cuando(parada.en) + (parada.tarde ? ", no llega a tiempo" : "") + (parada.km ? ". " + numero(parada.km) + " km desde " + parada.desde : "")))));
      vista.mostrar(plan.lista);
      pintarTotal();
      return plan;
    };

    return {
      nodo: el("section", { class: "load-order is-route", "aria-label": "Recorrido" }, el("h3", {}, "Recorrido"), pendiente, cuerpo),
      actualizar,
      tarde: () => plan && plan.lista.find((parada) => parada.tarde),
      cuando,
    };
  };

  return { armar, km, mapa, guia, pedirCamino, cuando, tiempo };
})();
