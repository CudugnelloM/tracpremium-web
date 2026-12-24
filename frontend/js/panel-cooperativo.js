// Sección TracCooperativo: los lugares y avisos que cargan los transportistas, para consultar.
// Aportar y votar se hace en la app.
window.TracPremiumCooperativo = (panel) => {
  const { el, button, api, unir, conBoton, ventana } = panel;
  const PATH = "/tiendas";
  const POR_PAGINA = 40;
  const RADIO_KM = 80;

  const DOCUMENTOS = { DNI_FRENTE: "DNI o pasaporte (frente)", DNI_DORSO: "DNI o pasaporte (dorso)", SELFIE: "selfie" };
  const PESTANAS = [
    { nombre: "Tiendas", tipo: "tiendas" },
    { nombre: "Clientes", tipo: "clientes" },
    { nombre: "Áreas", tipo: "areas" },
    { nombre: "Rutas", tipo: "rutas" },
    { nombre: "Avisos en ruta" },
  ];
  const SERVICIOS = {
    tiene_muelle: "Muelle", descarga_calle: "Descarga en calle", tiene_gasolinera: "Gasolinera", tiene_comida: "Restaurante",
    tiene_ducha: "Duchas", tiene_wifi: "Wi-Fi", seguridad_24h: "Seguridad 24 h",
  };
  const AVISOS = {
    trafico: "Tráfico", control_policial: "Control", peligro_vial: "Peligro",
    servicios: "Servicios", seguridad: "Seguridad", otro: "Otro",
  };

  const caja = (...contenido) => el("div", { class: "panel-empty" }, ...contenido);
  const enlaceGoogle = (lat, lng, nombre) => el("a", {
    class: "btn btn-outline",
    href: "https://www.google.com/maps/search/?api=1&query=" + Number(lat) + "%2C" + Number(lng),
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": "Abrir " + nombre + " en Google Maps",
  }, "Abrir en Google Maps");

  // ---------- Acceso ----------

  const MENSAJES = {
    INVALID_ACCESS_CODE: "Ese código no es correcto.",
    COOP_ACCESS_UNAVAILABLE: "El acceso a TracCooperativo no está habilitado por ahora.",
    EMAIL_NOT_VERIFIED: "Primero tenés que verificar tu correo desde la app.",
    ACCOUNT_NOT_ALLOWED: "Tu cuenta no está habilitada para entrar a TracCooperativo.",
  };

  const bloqueo = (error) => {
    const data = error.data || {};
    if (data.paywall) return caja(el("p", {}, "TracCooperativo necesita una suscripción activa. La podés contratar desde la app de TracPremium."));
    if (!data.eligibility) return null;
    return pedirAcceso({ ...data, accessCodeGranted: data.code !== "COOP_ACCESS_REQUIRED" });
  };

  const pedirAcceso = (estado) => {
    const faltan = (estado.eligibility && estado.eligibility.missingDocuments) || [];
    if (estado.accessCodeGranted) {
      return caja(el("p", {}, faltan.length
        ? "Tu código ya está validado. Falta que TracPremium apruebe: " + faltan.map((tipo) => DOCUMENTOS[tipo] || tipo).join(", ") + ". Se cargan desde la app."
        : MENSAJES[estado.code] || estado.message));
    }
    const error = el("p", { class: "form-error", role: "alert" });
    const codigo = el("input", { id: "coopCode", name: "code", maxlength: 64, autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
    const entrar = el("button", { type: "submit", class: "btn btn-primary" }, "Entrar");
    const form = el("form", { class: "coop-access", novalidate: true },
      el("p", {}, "Ingresá tu código de acceso. Es el mismo que usás en la app."),
      el("div", { class: "form-field" }, el("label", { for: "coopCode" }, "Código de acceso"), codigo),
      error, entrar,
      el("p", { class: "muted" }, "También hace falta tener la suscripción activa y la identidad aprobada."));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (entrar.disabled) return;
      const fallar = (texto) => {
        error.textContent = texto;
        error.classList.add("is-visible");
        codigo.setAttribute("aria-invalid", "true");
        codigo.focus();
      };
      if (!codigo.value.trim()) return fallar("Falta el código de acceso.");
      conBoton(entrar, "Entrando…", async () => {
        await api("POST", PATH + "/access/verify", { code: codigo.value.trim() });
        await panel.recargar();
      }).catch((fallo) => fallar(MENSAJES[fallo.data && fallo.data.code] || fallo.message));
    });
    return form;
  };

  // ---------- Lugares ----------

  const direccion = (lugar) => [lugar.direccion, lugar.provincia_estado, lugar.pais].filter(Boolean).join(", ");
  const servicios = (lugar) => Object.keys(SERVICIOS).filter((campo) => Number(lugar[campo]) === 1).map((campo) => SERVICIOS[campo]).join(" · ");
  const opinion = (lugar) => (Number(lugar.total_resenas) > 0
    ? Number(lugar.calificacion_promedio).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " de 5 (" + lugar.total_resenas + (Number(lugar.total_resenas) === 1 ? " reseña)" : " reseñas)")
    : Number(lugar.likes_count) > 0 && "Útil para " + lugar.likes_count);

  const verLugar = (lugar) => ventana(lugar.nombre, direccion(lugar), el("div", { class: "coop-detail" },
    ...lugar.fotos.length ? [el("div", { class: "coop-photos" }, ...lugar.fotos.map((url, indice) =>
      el("img", { src: TracPremiumAuthAPI.assetUrl(url), alt: "Foto " + (indice + 1) + " de " + lugar.nombre, loading: "lazy" })))] : [],
    lugar.descripcion && el("p", {}, lugar.descripcion),
    servicios(lugar) && el("p", {}, servicios(lugar)),
    Number(lugar.tiempo_espera_minutos) > 0 && el("p", {}, "Espera habitual: " + lugar.tiempo_espera_minutos + " min"),
    opinion(lugar) && el("p", { class: "muted" }, opinion(lugar)),
    lugar.creado_por && lugar.creado_por.nombre && el("p", { class: "muted" }, "Lo cargó " + lugar.creado_por.nombre),
    el("div", { class: "dialog-actions" }, enlaceGoogle(lugar.lat, lugar.lng, lugar.nombre))));

  const filaLugar = (lugar) => {
    const ver = button("Ver", () => verLugar(lugar));
    ver.setAttribute("aria-label", "Ver " + lugar.nombre);
    return el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, unir(lugar.nombre, lugar.numero_tienda && "n.º " + lugar.numero_tienda)),
        el("span", { class: "muted" }, direccion(lugar))),
      el("span", { class: "panel-row-note" }, unir(servicios(lugar), opinion(lugar))),
      el("div", { class: "panel-row-actions" }, ver, enlaceGoogle(lugar.lat, lugar.lng, lugar.nombre)));
  };

  // ---------- Vista ----------

  const principal = () => {
    let pestana = PESTANAS[0];
    let pedido = 0; // descarta las respuestas de una búsqueda anterior
    let espera = null;
    const resultados = el("div", { class: "coop-results", "aria-live": "polite" });
    const buscador = el("input", { id: "coopSearch", type: "search", autocomplete: "off", placeholder: "Nombre, número o dirección" });
    const cajaBuscador = el("div", { class: "form-field panel-search" }, el("label", { for: "coopSearch" }, "Buscar"), buscador);
    const cerca = el("select", { id: "coopNear" });
    const cajaCerca = el("div", { class: "form-field panel-search", hidden: true }, el("label", { for: "coopNear" }, "Avisos cerca de"), cerca);

    const mostrarFallo = (numero, error, reintentar) => {
      if (numero !== pedido || error.status === 401) return;
      resultados.replaceChildren(bloqueo(error) || caja(el("p", {}, error.message), button("Reintentar", reintentar)));
    };

    const buscarLugares = async (desde = 0) => {
      const numero = ++pedido;
      const { tipo } = pestana;
      const texto = buscador.value.trim();
      if (!desde) resultados.replaceChildren(caja(el("p", { class: "muted" }, "Cargando…")));
      try {
        const { data } = await api("GET", PATH + "?" + new URLSearchParams({ tipo, q: texto, limit: POR_PAGINA, offset: desde }));
        if (numero !== pedido) return;
        if (!desde) resultados.replaceChildren();
        if (!desde && !data.length) {
          resultados.append(caja(el("p", {}, texto ? "No hay resultados." : "Todavía no hay lugares cargados acá.")));
          return;
        }
        resultados.append(...data.map(filaLugar));
        if (data.length === POR_PAGINA) {
          const mas = button("Cargar más", () => conBoton(mas, "Cargando…", async () => {
            await buscarLugares(desde + POR_PAGINA);
            mas.parentElement.remove();
          }));
          resultados.append(caja(mas));
        }
      } catch (error) {
        mostrarFallo(numero, error, () => buscarLugares());
      }
    };

    const miUbicacion = () => new Promise((resolve, reject) => {
      const fallar = () => reject(new Error("No pudimos leer tu ubicación. Revisá el permiso del navegador."));
      if (!navigator.geolocation) return fallar();
      navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }), fallar, { timeout: 15000, maximumAge: 300000 });
    });

    const filaAviso = (aviso) => el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, AVISOS[aviso.category] || AVISOS.otro),
        el("span", {}, aviso.description),
        el("span", { class: "muted signal" }, unir(
          "A " + Math.max(1, Math.round(aviso.distanceKmApprox)) + " km",
          "vence en " + (aviso.minutesUntilExpiry < 60 ? aviso.minutesUntilExpiry + " min" : Math.round(aviso.minutesUntilExpiry / 60) + " h"),
          aviso.usefulVotes > 0 && "útil para " + aviso.usefulVotes))),
      el("div", { class: "panel-row-actions" }, enlaceGoogle(aviso.coordinates.lat, aviso.coordinates.lng, "el aviso")));

    const buscarAvisos = async () => {
      const numero = ++pedido;
      if (!cerca.value) {
        resultados.replaceChildren(caja(el("p", {}, "Elegí un lugar para ver los avisos a menos de " + RADIO_KM + " km.")));
        return;
      }
      resultados.replaceChildren(caja(el("p", { class: "muted" }, "Cargando…")));
      try {
        const [lat, lng] = cerca.value.split(",");
        const punto = cerca.value === "yo" ? await miUbicacion() : { lat, lng };
        if (numero !== pedido) return;
        const { data } = await api("GET", PATH + "/reportes?" + new URLSearchParams({ ...punto, radiusKm: RADIO_KM }));
        if (numero !== pedido) return;
        resultados.replaceChildren(...(data.items.length
          ? data.items.map(filaAviso)
          : [caja(el("p", {}, "No hay avisos a menos de " + RADIO_KM + " km."))]));
      } catch (error) {
        mostrarFallo(numero, error, buscarAvisos);
      }
    };

    const prepararAvisos = async () => {
      const numero = ++pedido;
      resultados.replaceChildren(caja(el("p", { class: "muted" }, "Cargando…")));
      const { ubicacion } = await api("GET", "/transportista/viajes/ubicacion").catch(() => ({ ubicacion: [] }));
      if (numero !== pedido) return;
      const camiones = ubicacion.filter((viaje) => viaje.posicion);
      cerca.replaceChildren(
        ...(camiones.length ? [] : [el("option", { value: "" }, "Elegí una opción")]),
        ...camiones.map((viaje) => el("option", { value: viaje.posicion.lat + "," + viaje.posicion.lng },
          unir(viaje.vehiculo || "Tu camión", viaje.chofer && viaje.chofer.nombre))),
        el("option", { value: "yo" }, "Mi ubicación"));
      await buscarAvisos();
    };

    const elegir = (opcion) => {
      pestana = opcion;
      clearTimeout(espera);
      botones.forEach((boton, indice) => boton.setAttribute("aria-pressed", String(PESTANAS[indice] === opcion)));
      cajaBuscador.hidden = !opcion.tipo;
      cajaCerca.hidden = Boolean(opcion.tipo);
      return opcion.tipo ? buscarLugares() : prepararAvisos();
    };
    const botones = PESTANAS.map((opcion) => button(opcion.nombre, () => elegir(opcion)));
    buscador.addEventListener("input", () => {
      clearTimeout(espera);
      espera = setTimeout(buscarLugares, 300);
    });
    cerca.addEventListener("change", buscarAvisos);
    elegir(pestana);

    return el("div", { class: "coop" },
      el("div", { class: "panel-filters", role: "group", "aria-label": "Qué ver" }, ...botones),
      cajaBuscador, cajaCerca, resultados);
  };

  return {
    titulo: "TracCooperativo",
    bajada: "Lugares y avisos que cargan otros transportistas. Para aportar o votar, usá la app.",
    vista: async () => {
      const estado = await api("GET", PATH + "/access/status");
      return estado.granted ? principal() : pedirAcceso(estado);
    },
  };
};
