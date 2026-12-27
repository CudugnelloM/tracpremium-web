// Panel del dueño de nave: Inicio, Espacio, Reservas y Llegadas. panel.js pone la página y las ventanas.
window.TracPremiumNave = (base) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton } = base;
  const plano = TracPremiumPlano(base);
  const PATH = "/dueno-nave";
  const CADA_MS = 60000;
  const DIAS_VISIBLES = 10;
  const DISTANCIAS = [5, 10, 30, 50, 100];

  const VIVAS = ["pendiente", "aceptada", "en_camino", "en_estadia"];
  const COBRABLES = ["aceptada", "en_camino", "en_estadia", "finalizada"];
  const ESTADOS = {
    pendiente: ["Falta contestar", "is-on"],
    aceptada: ["Aceptada", "is-ok"],
    en_camino: ["En camino", "is-dark"],
    en_estadia: ["En la nave", "is-stored"],
    finalizada: ["Terminada", ""],
    rechazada: ["Rechazada", "is-alert"],
    cancelada: ["Cancelada", ""],
    no_show: ["No vino", "is-alert"],
  };

  let datos = { hoy: base.hoyEnEspana(), naves: [], reservas: [], avisos: [] };

  // ---------- Textos y cuentas ----------

  const comoFecha = (iso, opciones) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opciones }).format(new Date(iso + "T00:00:00Z"));
  // El año solo se dice cuando no es el de ahora.
  const dia = (iso) => comoFecha(iso, { day: "numeric", month: "short", ...(iso.slice(0, 4) !== datos.hoy.slice(0, 4) && { year: "numeric" }) });
  const sumarDias = (iso, dias) => new Date(Date.parse(iso) + dias * 86400000).toISOString().slice(0, 10);
  const metros = (valor) => numero(Math.round(valor)) + " m²";
  const cuantos = (cantidad, uno, varios) => cantidad + " " + (cantidad === 1 ? uno : varios);
  const enlace = (texto, hash, clase = "btn-outline") => el("a", { class: "btn " + clase, href: "#" + hash }, texto);

  const laNave = (reserva) => datos.naves.find((nave) => nave.id === reserva.id_nave);
  const conMedidas = (nave) => Boolean(nave.largo && nave.ancho && nave.alto);
  const quien = (reserva) => (reserva.propia ? "Mercadería propia" : reserva.quien || "Transportista");
  const deReserva = (reserva) => (reserva.m2 === null ? "la nave entera" : metros(reserva.m2));
  const trae = (reserva) => unir(reserva.mercancia, deReserva(reserva));
  const fechas = (reserva) => (reserva.desde === reserva.hasta_pactado ? "el " + dia(reserva.desde) : "del " + dia(reserva.desde) + " al " + dia(reserva.hasta_pactado));
  const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
  const seDebe = (reserva) => !reserva.propia && !reserva.cobrada && COBRABLES.includes(reserva.estado);
  const cobro = (reserva) => euros(reserva.precio) + " más IVA, " + { efectivo: "en efectivo", transferencia: "por transferencia", stripe: "por TracPremium" }[reserva.metodo_pago]
    + (COBRABLES.includes(reserva.estado) ? (reserva.cobrada ? ", cobrada" : reserva.pago && reserva.pago.situacion === "retenido" ? ", pago retenido" : ", sin cobrar") : "");

  const textoPago = ({ situacion, comision, minimo, comun, recibe }, estado) => {
    if (situacion === "liberado") return "Cobraste " + euros(recibe) + ", IVA incluido y ya sin la comisión de TracPremium ni el costo de Stripe.";
    const queda = "Recibís al menos " + euros(minimo) + " con IVA, y unos " + euros(comun) + " si paga con una tarjeta europea común. Se descuentan " + euros(comision) + " de comisión de TracPremium (3 %) y lo que cobra Stripe.";
    if (estado === "pendiente") return queda;
    return (situacion === "retenido" ? "Ya pagó y el dinero está retenido: lo cobrás cuando confirme que retiró todo. " : "Todavía no pagó. Conviene esperar el pago antes de recibir la mercadería. ") + queda;
  };

  const tipoDe = (reserva) => {
    if (reserva.propia) return "propio";
    return reserva.estado === "pendiente" ? "pedido" : reserva.estado === "en_estadia" ? "en_nave" : "reservado";
  };
  const enPlano = (reserva) => ({ ...reserva, tipo: tipoDe(reserva) });
  const ocupan = (nave, desde, hasta = desde) => datos.reservas.filter((reserva) =>
    reserva.id_nave === nave.id && VIVAS.includes(reserva.estado) && reserva.desde <= hasta && reserva.hasta >= desde);

  const ocupacion = (nave, fecha) => {
    const lista = ocupan(nave, fecha);
    const total = plano.util(nave);
    const m2 = Math.min(total, lista.reduce((suma, reserva) => suma + (reserva.m2 ?? total), 0));
    const m3 = Math.min(total * nave.alto, lista.reduce((suma, reserva) => suma + (reserva.m2 ?? total) * (reserva.alto || nave.alto), 0));
    return { lista, total, m2, m3, porcentaje: Math.round((m2 / total) * 100) };
  };

  const distancia = ({ camion }) => {
    if (!camion) return "sin señal desde que salió";
    return camion.km < 0.5 ? "en la puerta" : "a " + numero(Math.max(1, Math.round(camion.km))) + " km";
  };
  const senal = ({ camion }) => {
    if (!camion) return "El chofer tiene que tener la app abierta y la ubicación permitida.";
    const minutos = Math.max(0, Math.round((Date.now() - Date.parse(camion.recibida_en)) / 60000));
    return minutos < 2 ? "Señal de recién, en línea recta." : "Última señal hace " + (minutos < 60 ? minutos + " min" : Math.round(minutos / 60) + " h") + ", en línea recta.";
  };
  const enCamino = () => datos.reservas.filter((reserva) => reserva.estado === "en_camino")
    .sort((a, b) => (a.camion ? a.camion.km : Infinity) - (b.camion ? b.camion.km : Infinity));

  // ---------- Datos ----------

  // Los pedidos y los camiones en camino se cuentan en las pestañas.
  const contar = (seccion, nombre, cantidad) => {
    document.querySelector('.panel-tabs a[href="#' + seccion + '"]').textContent = nombre + (cantidad ? " (" + cantidad + ")" : "");
  };

  const traer = async () => {
    const respuesta = await api("GET", PATH);
    datos = respuesta;
    contar("reservas", "Reservas", datos.reservas.filter((reserva) => reserva.estado === "pendiente").length);
    contar("llegadas", "Llegadas", enCamino().length);
    return datos;
  };

  const panel = { ...base, PATH, plano, traer, datos: () => datos, dia, cuantos, enlace, conMedidas, seDebe, cobro, quien, fechas, abrirReserva: (reserva) => abrirReserva(reserva) };
  const ficha = TracPremiumNaveFicha(panel);
  const metricas = TracPremiumNaveMetricas(panel);
  const cuenta = TracPremiumDocumentosCuenta(base).deRol("nave");

  const vacio = (texto, ...acciones) => el("div", { class: "panel-card" }, el("div", { class: "panel-empty" }, el("p", {}, texto), ...acciones));
  const sinNaves = () => vacio("Todavía no registraste ninguna nave. Cargá sus medidas y sus documentos para empezar a recibir reservas.",
    enlace("Registrar nave", "naves/nueva", "btn-primary"));

  // Botones para elegir una entre varias: nave, filtro o forma de ver.
  const elegir = (etiqueta, opciones, actual, alElegir) => el("div", { class: "panel-filters", role: "group", "aria-label": etiqueta },
    ...opciones.map(([valor, nombre]) => {
      const boton = button(nombre, () => alElegir(valor));
      boton.setAttribute("aria-pressed", String(valor === actual));
      boton.dataset.valor = valor;
      return boton;
    }));

  // Vuelve a dibujar una parte sin perder el foco del botón que se tocó.
  const redibujar = (caja, contenido) => {
    const previo = caja.contains(document.activeElement) ? document.activeElement : null;
    const grupo = previo && previo.closest("[role=group]");
    caja.replaceChildren(...[contenido()].flat().filter(Boolean));
    if (!previo) return;
    const mismo = grupo && [...caja.querySelectorAll("[role=group]")].find((otro) => otro.getAttribute("aria-label") === grupo.getAttribute("aria-label"));
    const boton = mismo && [...mismo.children].find((otro) => otro.dataset.valor === previo.dataset.valor);
    if (boton) boton.focus();
  };

  // ---------- Detalle de una reserva ----------

  const cajaError = () => {
    const nodo = el("p", { class: "form-error", role: "alert" });
    return [nodo, (texto) => {
      nodo.textContent = texto;
      nodo.classList.toggle("is-visible", Boolean(texto));
    }];
  };

  // `sigue`: la ventana queda abierta con la reserva ya cambiada.
  const hacer = (reserva, mostrarError, accion, enCurso, { cuerpo = {}, sigue = false, mensaje, pedir } = {}) => (evento) => {
    const boton = evento.currentTarget;
    mostrarError("");
    conBoton(boton, enCurso, async () => {
      await (pedir ? pedir() : api("PATCH", PATH + "/reservas/" + reserva.id, { accion, ...cuerpo }));
      base.marcarVentana(false);
      if (!sigue) base.cerrarVentana();
      await base.recargar();
      if (mensaje) avisar(mensaje);
      const nueva = sigue && datos.reservas.find((otra) => otra.id === reserva.id);
      if (nueva) abrirReserva(nueva);
    }).catch((fallo) => mostrarError(fallo.message));
  };

  // Pide un motivo antes de rechazar o de marcar que no vino.
  const pedirMotivo = (reserva, { titulo, bajada, boton, enCurso, mensaje, enviar }) => {
    const [error, mostrarError] = cajaError();
    const motivo = el("input", { id: "motivo", maxlength: 200, autocomplete: "off", required: true });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, boton);
    const form = el("form", { novalidate: true, oninput: () => base.marcarVentana(true) },
      el("div", { class: "form-field" }, el("label", { for: "motivo" }, "Motivo, lo ve el transportista"), motivo),
      error, el("div", { class: "dialog-actions" }, button("Volver", () => { base.marcarVentana(false); abrirReserva(reserva); }), guardar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      if (motivo.value.trim().length < 3) {
        mostrarError("Escribí el motivo.");
        motivo.focus();
        return;
      }
      hacer(reserva, mostrarError, null, enCurso, { mensaje, pedir: () => enviar(motivo.value.trim()) })({ currentTarget: guardar });
    });
    base.ventana(titulo, bajada, form);
    motivo.focus();
  };

  const abrirReserva = (reserva) => {
    const nave = laNave(reserva);
    const [error, mostrarError] = cajaError();
    const { estado } = reserva;
    const viva = VIVAS.includes(estado);
    const persona = quien(reserva);
    const con = (accion, enCurso, opciones) => hacer(reserva, mostrarError, accion, enCurso, opciones);
    const { hoy } = datos;

    const ficheros = [
      ["Mercadería", reserva.mercancia || "Sin detallar"],
      ["Ocupa", reserva.m2 === null ? "La nave entera" : metros(reserva.m2) + (reserva.alto ? " y " + numero(reserva.alto) + " m de alto" : "")],
      viva && conMedidas(nave) && ["Lugar", plano.textoLugar(nave, reserva)],
      ["Fechas", mayuscula(fechas(reserva))],
      reserva.chofer && ["Chofer", reserva.chofer],
      reserva.matricula && ["Camión", reserva.matricula],
      !reserva.propia && ["Cobro", cobro(reserva)],
      estado === "en_camino" && ["Dónde está", mayuscula(distancia(reserva))],
      reserva.motivo_rechazo && ["Motivo", reserva.motivo_rechazo],
    ].filter(Boolean);

    const muelle = !reserva.propia && nave.muelles > 0 && ["aceptada", "en_camino", "en_estadia"].includes(estado)
      && el("select", { id: "muelle" }, el("option", { value: "" }, "Sin elegir"),
        ...Array.from({ length: nave.muelles }, (_, indice) => el("option", { value: indice + 1, selected: reserva.muelle === indice + 1 }, "Muelle " + (indice + 1))));
    if (muelle) {
      muelle.addEventListener("change", async () => {
        mostrarError("");
        muelle.disabled = true;
        try {
          await api("PATCH", PATH + "/reservas/" + reserva.id, { accion: "muelle", muelle: muelle.value });
          reserva.muelle = Number(muelle.value) || null;
        } catch (fallo) {
          mostrarError(fallo.message);
          muelle.value = reserva.muelle || "";
        }
        muelle.disabled = false;
        muelle.focus();
      });
    }

    const acciones = [
      estado === "pendiente" && button("Aceptar reserva", con("aceptar", "Aceptando…", { mensaje: "Reserva aceptada. Le avisamos a " + persona + "." }), "btn-primary"),
      (estado === "aceptada" || estado === "en_camino") && button("El camión llegó, ocupar el espacio", con("llego", "Guardando…", { mensaje: "Espacio ocupado por " + persona + "." }), "btn-primary"),
      estado === "en_estadia" && button(reserva.propia ? "Liberar el espacio" : "Retiró la mercadería, liberar el espacio",
        con("liberar", "Liberando…", { mensaje: "Quedó libre el lugar de " + persona + " en " + nave.nombre + "." }), "btn-primary"),
      ["pendiente", "aceptada", "en_camino"].includes(estado) && reserva.m2 !== null && button("Probar otro lugar", con("mover", "Buscando…", { sigue: true })),
      estado === "pendiente" && button("Rechazar", () => pedirMotivo(reserva, {
        titulo: "Rechazar la reserva de " + persona, boton: "Rechazar reserva", enCurso: "Rechazando…",
        mensaje: "Reserva rechazada. Le avisamos a " + persona + ".",
        enviar: (motivo) => api("PATCH", PATH + "/reservas/" + reserva.id, { accion: "rechazar", motivo }),
      }), "btn-danger"),
      estado === "aceptada" && reserva.desde < hoy && button("No vino", () => pedirMotivo(reserva, {
        titulo: persona + " no vino", bajada: "Se libera el lugar y queda anotado en su puntaje.", boton: "Marcar que no vino", enCurso: "Guardando…",
        mensaje: "Anotado. El lugar quedó libre.",
        enviar: (motivo) => api("PATCH", "/naves/" + nave.id + "/reservas/" + reserva.id, { accion: "no_show", motivo }),
      }), "btn-danger"),
    ].filter(Boolean);

    base.ventana(persona, ESTADOS[estado][0] + " en " + nave.nombre,
      viva && conMedidas(nave) && plano.dibujar(nave, ocupan(nave, reserva.desde, reserva.hasta).map(enPlano), { destacada: reserva.id, palabra: "Acá" }),
      el("dl", { class: "facts" }, ...ficheros.map(([nombre, valor]) => el("div", {}, el("dt", {}, nombre), el("dd", {}, valor)))),
      reserva.telefono && el("p", {}, "Teléfono: ", el("a", { href: "tel:" + reserva.telefono }, reserva.telefono)),
      muelle && el("div", { class: "form-field nave-dock" }, el("label", { for: "muelle" }, "Muelle para descargar"), muelle),
      reserva.pago && !["devuelto"].includes(reserva.pago.situacion) && !["rechazada", "cancelada", "no_show"].includes(estado) && el("p", {}, textoPago(reserva.pago, estado)),
      !reserva.pago && seDebe(reserva) && el("div", { class: "nave-due" },
        el("strong", {}, reserva.metodo_pago === "efectivo" ? "Falta cobrarla en efectivo." : "Falta que llegue la transferencia."),
        button("Marcar como cobrada", con("cobrar", "Guardando…", { mensaje: "Cobro anotado: " + persona + ", " + euros(reserva.precio) + " más IVA." }))),
      !reserva.pago && reserva.cobrada && el("p", { class: "nave-paid" }, "Ya la cobraste. ", button("Marcar como sin cobrar", con("sin_cobrar", "Guardando…", { sigue: true }))),
      error,
      acciones.length > 0 && el("div", { class: "dialog-actions" }, ...acciones));
  };

  // ---------- Inicio ----------

  const camionCerca = (reserva) => el("section", { class: "nave-truck" },
    el("div", {},
      el("h2", {}, quien(reserva) + " está " + distancia(reserva)),
      el("p", {}, "Va a " + laNave(reserva).nombre + ". Trae " + trae(reserva) + ".")),
    button("Ver lugar y muelle", () => abrirReserva(reserva), "btn-primary"));

  const tarjetaNave = (nave) => {
    const [clase, texto] = ficha.situacion(nave);
    const hoy = conMedidas(nave) && ocupacion(nave, datos.hoy);
    return el("section", { class: "panel-card nave-card" },
      el("div", { class: "nave-card-head" },
        el("div", {}, el("h2", {}, nave.nombre), el("p", { class: "muted" }, unir(nave.direccion, nave.ciudad))),
        el("strong", { class: "nave-note " + clase }, texto)),
      hoy ? plano.dibujar(nave, hoy.lista.map(enPlano), { alElegir: abrirReserva }) : el("p", {}, "Faltan las medidas para dibujarla y alquilarla por metros."),
      hoy && el("p", {}, el("strong", { class: "nave-big" }, metros(hoy.total - hoy.m2)), " libres hoy",
        el("span", { class: "signal muted" }, metros(hoy.m2) + " ocupados de " + metros(hoy.total))),
      hoy && nave.situacion === "aprobada"
        ? el("a", { class: "btn btn-outline", href: "#espacio", onclick: () => { espacio.nave = nave.id; espacio.dia = datos.hoy; } }, "Ver espacio")
        : hoy ? button("Ver documentos", () => ficha.abrirDocumentos(nave)) : enlace("Cargar medidas", "naves/" + nave.id, "btn-primary"));
  };

  const filaPedido = (reserva) => el("div", { class: "panel-row" },
    el("div", { class: "panel-row-main" },
      el("strong", {}, quien(reserva)),
      el("span", { class: "muted" }, mayuscula(unir(trae(reserva), laNave(reserva).nombre, fechas(reserva))))),
    el("div", { class: "panel-row-actions" }, conNombre(button("Revisar", () => abrirReserva(reserva), "btn-primary"), quien(reserva))));

  const conNombre = (control, nombre) => {
    control.setAttribute("aria-label", control.textContent + ", " + nombre);
    return control;
  };

  const inicio = {
    titulo: "Tus naves hoy",
    agregar: "Registrar nave",
    accion: () => { window.location.hash = "naves/nueva"; },
    suelta: true,
    vista: async () => {
      const [, avisoCuenta] = await Promise.all([traer(), cuenta.aviso()]);
      if (!datos.naves.length) return el("div", { class: "home" }, avisoCuenta, sinNaves());
      const pedidos = datos.reservas.filter((reserva) => reserva.estado === "pendiente");
      const camiones = enCamino();
      const libres = datos.naves.filter(conMedidas).reduce((suma, nave) => {
        const { total, m2 } = ocupacion(nave, datos.hoy);
        return suma + total - m2;
      }, 0);
      if (window.location.hash === "" || window.location.hash === "#inicio") {
        base.encabezar({ bajada: metros(libres) + " libres en " + cuantos(datos.naves.length, "nave", "naves") + ", "
          + cuantos(camiones.length, "camión en camino", "camiones en camino") + " y " + cuantos(pedidos.length, "pedido para contestar", "pedidos para contestar") + "." });
      }
      reloj();
      return el("div", { class: "home" },
        avisoCuenta,
        ...camiones.filter((reserva) => reserva.camion && reserva.camion.km <= laNave(reserva).aviso_km).map(camionCerca),
        el("div", { class: "nave-cards" }, ...datos.naves.map(tarjetaNave)),
        el("section", { class: "panel-card nave-card" },
          el("div", { class: "nave-card-head" }, el("h2", {}, "Reservas para contestar"), enlace("Ver todas las reservas", "reservas")),
          el("div", {}, ...pedidos.map(filaPedido)),
          !pedidos.length && el("p", { class: "muted" }, "No tenés pedidos pendientes.")));
    },
  };

  // ---------- Espacio ----------

  const espacio = { nave: null, dia: null, volumen: false };

  const botonDia = (nave, fecha) => {
    const { porcentaje } = ocupacion(nave, fecha);
    const barra = el("span", { class: "day-bar", "aria-hidden": "true" }, el("span"));
    barra.firstChild.style.height = Math.min(100, porcentaje) + "%";
    const boton = el("button", {
      type: "button", class: "day", "aria-pressed": String(fecha === espacio.dia), "data-valor": fecha,
      "aria-label": dia(fecha) + ", " + porcentaje + " por ciento ocupado",
      onclick: () => { espacio.dia = fecha; pintarEspacio(); },
    }, barra, el("strong", {}, fecha === datos.hoy ? "Hoy" : mayuscula(comoFecha(fecha, { weekday: "short" }).replace(".", "")) + " " + Number(fecha.slice(8))), porcentaje + " %");
    return boton;
  };

  const filaOcupacion = (nave) => (reserva, indice) => {
    const { colores: [fondo, , , borde, tinta], punteado } = plano.TIPOS[tipoDe(reserva)];
    const numeroPlano = el("span", { class: "stock-number", "aria-hidden": "true" }, String(indice + 1));
    Object.assign(numeroPlano.style, { background: fondo, color: tinta, border: "2px " + (punteado ? "dashed " : "solid ") + borde });
    const cuanto = !espacio.volumen ? deReserva(reserva)
      : numero(Math.round((reserva.m2 ?? plano.util(nave)) * (reserva.alto || nave.alto))) + " m³";
    return el("button", { type: "button", class: "stock", onclick: () => abrirReserva(reserva) }, numeroPlano,
      el("span", {}, el("strong", {}, quien(reserva)), el("span", { class: "muted" }, [reserva.mercancia, cuanto, "hasta el " + dia(reserva.hasta)].filter(Boolean).join(", "))));
  };

  let cajaEspacio = null;
  const pintarEspacio = () => redibujar(cajaEspacio, () => {
    const conPlano = datos.naves.filter(conMedidas);
    const nave = conPlano.find((otra) => otra.id === espacio.nave) || conPlano[0];
    espacio.nave = nave.id;
    if (!espacio.dia || espacio.dia < datos.hoy) espacio.dia = datos.hoy;
    const { lista, total, m2, m3 } = ocupacion(nave, espacio.dia);
    const [usado, capacidad, unidad] = espacio.volumen ? [m3, total * nave.alto, " m³"] : [m2, total, " m²"];
    const barra = el("div", { class: "nave-meter", "aria-hidden": "true" }, el("div"));
    barra.firstChild.style.width = Math.min(100, (usado / capacidad) * 100) + "%";
    return [
      conPlano.length > 1 && elegir("Elegir nave", conPlano.map((otra) => [otra.id, otra.nombre]), nave.id, (id) => { espacio.nave = id; pintarEspacio(); }),
      el("section", { class: "panel-card nave-card" },
        el("div", { class: "nave-card-head" }, el("h2", {}, "Ocupación el " + dia(espacio.dia)), el("p", { class: "muted" }, "Tocá un día para ver cómo queda la nave.")),
        el("div", { class: "days", role: "group", "aria-label": "Elegir día" }, ...Array.from({ length: DIAS_VISIBLES }, (_, indice) => botonDia(nave, sumarDias(datos.hoy, indice))))),
      el("div", { class: "nave-space" },
        el("section", { class: "panel-card nave-card" },
          el("div", { class: "nave-card-head" },
            elegir("Forma de ver la nave", [["m2", "Superficie (m²)"], ["m3", "Volumen (m³)"]], espacio.volumen ? "m3" : "m2", (valor) => { espacio.volumen = valor === "m3"; pintarEspacio(); }),
            el("span", { class: "muted" }, numero(nave.largo) + " × " + numero(nave.ancho) + " m, " + numero(nave.alto) + " m de alto")),
          plano.dibujar(nave, lista.map(enPlano), { volumen: espacio.volumen, alElegir: abrirReserva }),
          el("ul", { class: "legend" }, ...Object.values(plano.TIPOS).map(({ nombre, colores, punteado }) => {
            const muestra = el("span", { "aria-hidden": "true" });
            Object.assign(muestra.style, { background: colores[0], border: "2px " + (punteado ? "dashed " : "solid ") + colores[3] });
            return el("li", {}, muestra, nombre);
          }))),
        el("section", { class: "panel-card nave-card", "aria-label": "Qué hay ese día" },
          el("p", {}, el("strong", { class: "nave-big" }, numero(Math.round(capacidad - usado)) + unidad), " libres",
            el("span", { class: "signal muted" }, numero(Math.round(usado)) + " de " + numero(Math.round(capacidad)) + unidad + " ocupados. "
              + (espacio.volumen ? "Cuenta la altura de cada carga." : "No cuenta pasillos ni la zona de carga y descarga."))),
          barra,
          el("div", {}, ...lista.map(filaOcupacion(nave))),
          !lista.length && el("p", { class: "muted" }, "Ese día la nave está vacía."))),
    ];
  });

  const abrirOcupar = () => {
    const nave = datos.naves.find((otra) => otra.id === espacio.nave);
    if (!nave) return;
    const [error, mostrarError] = cajaError();
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Ocupar el espacio");
    const campo = (name, label, props, valor = "") => {
      const control = el("input", { id: "o-" + name, name, required: true, autocomplete: "off", ...props });
      control.value = valor;
      return el("div", { class: "form-field" + (name === "mercancia" ? " is-full" : "") }, el("label", { for: "o-" + name }, label), control);
    };
    const form = el("form", { novalidate: true, oninput: () => base.marcarVentana(true) },
      el("div", { class: "dialog-grid" },
        campo("mercancia", "Mercadería", { maxlength: 150 }),
        campo("m2", "Superficie (m²)", { type: "number", min: 1, step: "0.1", inputmode: "decimal" }),
        campo("alto", "Alto (m)", { type: "number", min: 0.1, max: nave.alto, step: "0.01", inputmode: "decimal" }),
        campo("desde", "Desde", { type: "date" }, espacio.dia),
        campo("hasta", "Hasta", { type: "date", min: datos.hoy }, espacio.dia)),
      error, el("div", { class: "dialog-actions" }, guardar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const malo = [...form.elements].find((control) => control.name && !control.checkValidity());
      if (malo) {
        mostrarError(malo.labels[0].textContent + ": " + (malo.validity.valueMissing ? "falta completarlo." : malo.name === "alto" ? "la nave tiene " + numero(nave.alto) + " m de alto." : "el dato no es válido."));
        malo.focus();
        return;
      }
      mostrarError("");
      conBoton(guardar, "Guardando…", async () => {
        await api("POST", PATH + "/naves/" + nave.id + "/ocupar", Object.fromEntries(new FormData(form)));
        base.marcarVentana(false);
        base.cerrarVentana();
        if (form.elements.desde.value >= datos.hoy) espacio.dia = form.elements.desde.value;
        await base.recargar();
        avisar("Espacio ocupado con mercadería propia.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    base.ventana("Ocupar espacio en " + nave.nombre, "Te buscamos el primer hueco libre.", form);
    form.elements.mercancia.focus();
  };

  const seccionEspacio = {
    titulo: "Espacio",
    agregar: "Ocupar con mercadería propia",
    accion: abrirOcupar,
    accionPosible: () => datos.naves.some(conMedidas),
    suelta: true,
    vista: async () => {
      await traer();
      if (!datos.naves.length) return sinNaves();
      if (!datos.naves.some(conMedidas)) return vacio("Cargá las medidas de tu nave para ver el dibujo.", enlace("Mis naves", "naves", "btn-primary"));
      cajaEspacio = el("div", { class: "home" });
      pintarEspacio();
      return cajaEspacio;
    },
  };

  // ---------- Reservas ----------

  const FILTROS = [
    ["todas", "Todas", () => true],
    ["pendiente", "Falta contestar", (reserva) => reserva.estado === "pendiente"],
    ["aceptada", "Aceptadas", (reserva) => reserva.estado === "aceptada"],
    ["en_camino", "En camino", (reserva) => reserva.estado === "en_camino"],
    ["en_estadia", "En la nave", (reserva) => reserva.estado === "en_estadia"],
    ["sin_cobrar", "Sin cobrar", seDebe],
  ];
  let filtro = "todas";

  const tarjetaReserva = (reserva) => {
    const [texto, clase] = ESTADOS[reserva.estado];
    return el("article", { class: "panel-card panel-row nave-booking" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, quien(reserva)),
        el("span", {}, mayuscula(trae(reserva)) + (reserva.alto ? ", " + numero(reserva.alto) + " m de alto" : "")),
        el("span", { class: "signal muted" }, laNave(reserva).nombre + ", " + fechas(reserva) + ". " + cobro(reserva))),
      el("span", { class: "badge " + clase }, texto),
      conNombre(button(reserva.estado === "pendiente" ? "Revisar" : "Ver detalle", () => abrirReserva(reserva), reserva.estado === "pendiente" ? "btn-primary" : "btn-outline"), quien(reserva) + ", " + fechas(reserva)));
  };

  const reservas = {
    titulo: "Reservas",
    suelta: true,
    vista: async (pedido) => {
      await traer();
      if (!datos.naves.length) return sinNaves();
      const ajenas = datos.reservas.filter((reserva) => !reserva.propia).sort((a, b) => (b.estado === "pendiente") - (a.estado === "pendiente"));
      if (!ajenas.length) return vacio("Todavía no recibiste reservas. Aparecen acá cuando un transportista pide lugar en una nave aprobada.");
      if (FILTROS.some(([clave]) => clave === pedido)) filtro = pedido;
      const caja = el("div", { class: "home" });
      const pintar = () => redibujar(caja, () => {
        const visibles = ajenas.filter(FILTROS.find(([clave]) => clave === filtro)[2]);
        return [
          elegir("Filtrar reservas", FILTROS, filtro, (clave) => { filtro = clave; pintar(); }),
          ...visibles.map(tarjetaReserva),
          !visibles.length && el("p", {}, "No hay reservas con ese filtro."),
        ];
      });
      pintar();
      return caja;
    },
  };

  // ---------- Llegadas ----------

  const TEXTOS_AVISO = {
    pidio: (aviso) => aviso.quien + " pidió lugar en " + aviso.nave,
    cerca: (aviso) => aviso.quien + " se acerca a " + aviso.nave,
    en_la_puerta: (aviso) => aviso.quien + " llegó a la puerta de " + aviso.nave,
    entro: (aviso) => aviso.quien + " dejó su mercadería en " + aviso.nave,
    retiro: (aviso) => aviso.quien + " retiró su mercadería de " + aviso.nave,
    cancelo: (aviso) => aviso.quien + " canceló su reserva en " + aviso.nave,
  };
  const momento = (iso) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

  const camion = (reserva) => el("section", { class: "nave-truck" },
    el("div", {},
      el("h2", {}, quien(reserva) + ", " + distancia(reserva)),
      el("p", {}, unir(reserva.chofer, reserva.matricula && "camión " + reserva.matricula, trae(reserva))),
      el("p", {}, unir(laNave(reserva).nombre, conMedidas(laNave(reserva)) && plano.textoLugar(laNave(reserva), reserva), reserva.muelle && "muelle " + reserva.muelle)),
      el("p", {}, senal(reserva))),
    button("Ver lugar y muelle", () => abrirReserva(reserva), "btn-primary"));

  const distanciaAviso = (nave) => {
    const id = "aviso-" + nave.id;
    const estado = el("span", { class: "muted", role: "status" });
    const opciones = [...new Set([...DISTANCIAS, nave.aviso_km])].sort((a, b) => a - b);
    const control = el("select", { id }, ...opciones.map((km) => el("option", { value: km, selected: km === nave.aviso_km }, km + " km")));
    control.addEventListener("change", async () => {
      estado.textContent = "Guardando…";
      try {
        await api("PATCH", PATH + "/naves/" + nave.id + "/aviso", { aviso_km: control.value });
        nave.aviso_km = Number(control.value);
        estado.textContent = "Guardado.";
      } catch (fallo) {
        control.value = nave.aviso_km;
        estado.textContent = fallo.message;
      }
    });
    return el("div", { class: "form-field" }, el("label", { for: id }, datos.naves.length > 1 ? nave.nombre + ": avisarme a" : "Avisarme cuando esté a"), control, estado);
  };

  const llegadas = {
    titulo: "Llegadas",
    bajada: "Ves dónde está el camión solo si tiene una reserva aceptada y ya salió hacia tu nave.",
    suelta: true,
    vista: async () => {
      await traer();
      if (!datos.naves.length) return sinNaves();
      reloj();
      const camiones = enCamino();
      return el("div", { class: "home" },
        ...camiones.map(camion),
        !camiones.length && vacio("No hay camiones en camino."),
        el("section", { class: "panel-card nave-card" },
          el("h2", {}, "Cuándo avisarte"),
          el("div", { class: "nave-alerts" }, ...datos.naves.map(distanciaAviso)),
          el("p", { class: "muted" }, "El aviso llega al celular y se ve en Inicio. Te mandamos otro cuando el camión está en la puerta.")),
        el("section", { class: "panel-card nave-card" },
          el("h2", {}, "Movimientos"),
          datos.avisos.length
            ? el("ul", { class: "nave-log" }, ...datos.avisos.map((aviso) => el("li", {}, el("span", {}, TEXTOS_AVISO[aviso.tipo](aviso)), el("span", { class: "muted" }, momento(aviso.en)))))
            : el("p", { class: "muted" }, "Todavía no hay movimientos.")));
    },
  };

  // Mientras se mira Inicio o Llegadas, los camiones se actualizan solos.
  let intervalo = null;
  const reloj = () => {
    if (intervalo) return;
    intervalo = setInterval(() => {
      if (!["", "#inicio", "#llegadas"].includes(window.location.hash)) {
        clearInterval(intervalo);
        intervalo = null;
      } else if (!document.hidden) base.refrescar();
    }, CADA_MS);
  };

  return { inicio, espacio: seccionEspacio, reservas, llegadas, metricas, naves: ficha.seccion, datos: cuenta.seccion };
};
