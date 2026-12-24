// Sección Naves del transportista: busca lugar por palés y fechas, reserva y sigue sus reservas.
window.TracPremiumReservaNave = ({ el, button, api, unir, numero, euros, avisar, conBoton, hoyEnEspana, ventana, cerrarVentana, marcarVentana, recargar }) => {
  const PATH = "/transportista/naves";
  const plano = TracPremiumPlano({ numero });
  const FORMAS = { transferencia: "Transferencia", efectivo: "Efectivo" };
  const ESTADOS = {
    pendiente: ["Falta que contesten", "is-on"],
    aceptada: ["Aceptada", "is-ok"],
    en_camino: ["En camino", "is-dark"],
    en_estadia: ["En la nave", "is-stored"],
    finalizada: ["Terminada", ""],
    rechazada: ["Rechazada", "is-alert"],
    cancelada: ["Cancelada", ""],
    no_show: ["No fuiste", "is-alert"],
  };

  const dia = (iso) => new Intl.DateTimeFormat("es-ES", {
    timeZone: "UTC", day: "numeric", month: "short", ...(iso.slice(0, 4) !== hoyEnEspana().slice(0, 4) && { year: "numeric" }),
  }).format(new Date(iso + "T00:00:00Z"));
  const sumarDias = (iso, dias) => new Date(Date.parse(iso) + dias * 86400000).toISOString().slice(0, 10);
  const VIVAS = ["pendiente", "aceptada", "en_camino", "en_estadia"];
  const fechas = (desde, hasta) => (desde === hasta ? "el " + dia(desde) : "del " + dia(desde) + " al " + dia(hasta));
  const metros = (m2) => (m2 === null ? "la nave entera" : numero(Math.round(m2)) + " m²");

  // Lo último que buscó, para no perderlo al reservar o al cambiar de pestaña.
  let busqueda = null;

  const conError = () => {
    const nodo = el("p", { class: "form-error", role: "alert" });
    return [nodo, (texto) => {
      nodo.textContent = texto;
      nodo.classList.toggle("is-visible", Boolean(texto));
    }];
  };

  // ---------- Pedir ----------

  const abrirPedido = async (nave, pedido, consulta) => {
    const [{ choferes }, { vehiculos }] = await Promise.all([api("GET", "/flota/choferes"), api("GET", "/transportista/vehiculos")]);
    const [error, mostrarError] = conError();
    const lista = (id, label, opciones) => el("div", { class: "form-field" }, el("label", { for: id }, label), el("select", { id, name: id }, ...opciones));
    const enviar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Pedir reserva");
    const mercancia = el("input", { id: "mercancia", name: "mercancia", maxlength: 150, required: true, autocomplete: "off", placeholder: "Azulejos" });
    const sinElegir = () => el("option", { value: "" }, "Lo elijo después");
    const form = el("form", { novalidate: true, oninput: () => marcarVentana(true) },
      el("div", { class: "dialog-grid" },
        el("div", { class: "form-field" }, el("label", { for: "mercancia" }, "Mercadería"), mercancia),
        lista("metodo_pago", "Forma de pago", nave.formas_cobro.map((forma) => el("option", { value: forma }, FORMAS[forma]))),
        lista("id_chofer", "Chofer (opcional)", [sinElegir(), ...choferes.map((chofer) => el("option", { value: chofer.id }, [chofer.nombre, chofer.apellido].filter(Boolean).join(" ")))]),
        lista("id_vehiculo", "Vehículo (opcional)", [sinElegir(), ...vehiculos.map((vehiculo) => el("option", { value: vehiculo.id }, vehiculo.matricula + ", " + vehiculo.tipo_vehiculo))])),
      el("p", { class: "muted" }, "Le pagás directo al dueño de la nave. Mientras vas en camino, él ve por dónde viene el camión."),
      error, el("div", { class: "dialog-actions" }, enviar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (enviar.disabled) return;
      const falta = mercancia.value.trim().length < 2;
      mostrarError(falta ? "Falta completar: Mercadería." : "");
      if (falta) {
        mercancia.focus();
        return;
      }
      conBoton(enviar, "Pidiendo…", async () => {
        await api("POST", PATH + "/" + nave.id + "/reservas", { ...consulta, ...Object.fromEntries(new FormData(form)), precio: nave.precio_total });
        marcarVentana(false);
        cerrarVentana();
        await recargar();
        avisar("Le pedimos el lugar a " + nave.nombre + ". Te avisamos cuando conteste.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    ventana("Reservar en " + nave.nombre,
      metros(pedido.m2) + " " + fechas(consulta.desde, consulta.hasta) + ", " + euros(nave.precio_total) + " más IVA.", form);
    mercancia.focus();
  };

  // ---------- Resultados ----------

  const tarjeta = (oferta, pedido, consulta) => {
    // En la respuesta `precio` es el total de este pedido.
    const nave = { ...oferta, precio_total: oferta.precio };
    const ocupado = nave.ocupado.map((otra, indice) => ({ ...otra, id: indice, tipo: "en_nave" }));
    const tuya = nave.lugar && { ...nave.lugar, id: "tuya", tipo: "reservado", m2: pedido.m2, alto: pedido.alto };
    const pedir = nave.lugar && button("Pedir reserva", () => {
      mostrarError("");
      conBoton(pedir, "Abriendo…", () => abrirPedido(nave, pedido, consulta)).catch((fallo) => mostrarError(fallo.message));
    }, "btn-primary");
    if (pedir) pedir.setAttribute("aria-label", "Pedir reserva en " + nave.nombre);
    const [error, mostrarError] = conError();
    return el("section", { class: "panel-card nave-card" },
      el("div", {}, el("h2", {}, nave.nombre), el("p", { class: "muted" }, unir(nave.direccion, nave.ciudad)),
        el("p", { class: "muted" }, unir(nave.abre && nave.cierra && "Abre de " + nave.abre + " a " + nave.cierra, nave.mercaderia))),
      plano.dibujar(nave, tuya ? [...ocupado, tuya] : ocupado, { destacada: "tuya", palabra: "Tu carga" }),
      nave.lugar
        ? el("p", { class: "is-good" }, el("strong", {}, "Entra: " + plano.textoLugar(nave, tuya).replace(/^S/, "s") + "."))
        : el("p", { class: "is-bad" }, pedido.alto > nave.alto ? "No entra: tiene " + numero(nave.alto) + " m de alto." : "No tiene lugar en esas fechas."),
      nave.lugar && el("div", { class: "nave-card-head nave-price" },
        el("div", {}, el("strong", { class: "nave-big" }, euros(nave.precio_total)),
          el("span", { class: "signal muted" }, nave.es_minimo ? "Es el mínimo por reserva, más IVA"
            : "Unos " + euros(nave.precio_total / consulta.pales / pedido.dias) + " por palé y día, más IVA")),
        pedir),
      error);
  };

  const buscador = () => {
    const hoy = hoyEnEspana();
    if (!busqueda || busqueda.desde < hoy) busqueda = { desde: sumarDias(hoy, 1), hasta: sumarDias(hoy, 4), pales: 20, niveles: 1, alto: 1.5, donde: "", ...(busqueda && { pales: busqueda.pales, niveles: busqueda.niveles, alto: busqueda.alto, donde: busqueda.donde }) };
    const [error, mostrarError] = conError();
    const campo = (name, label, props) => {
      const control = el("input", { id: "b-" + name, name, autocomplete: "off", ...props });
      control.value = busqueda[name];
      return el("div", { class: "form-field" }, el("label", { for: "b-" + name }, label), control);
    };
    const enviar = el("button", { type: "submit", class: "btn btn-primary" }, "Buscar naves");
    const resultados = el("div", { class: "home", "aria-live": "polite" });
    const form = el("form", { class: "panel-card nave-card", novalidate: true },
      el("div", { class: "nave-search" },
        campo("desde", "Entra", { type: "date", min: hoy, required: true }),
        campo("hasta", "Sale", { type: "date", min: hoy, required: true }),
        campo("pales", "Palés europeos", { type: "number", min: 1, max: 5000, step: 1, inputmode: "numeric", required: true }),
        el("div", { class: "form-field" }, el("label", { for: "b-niveles" }, "Se pueden apilar"),
          el("select", { id: "b-niveles", name: "niveles" }, ...[[1, "No"], [2, "De a 2"], [3, "De a 3"]].map(([valor, nombre]) => el("option", { value: valor, selected: Number(busqueda.niveles) === valor }, nombre)))),
        campo("alto", "Alto de cada palé (m)", { type: "number", min: 0.1, max: 5, step: 0.01, inputmode: "decimal", required: true }),
        campo("donde", "Ciudad o nombre (opcional)", { maxlength: 80, placeholder: "Getafe" })),
      error, el("div", {}, enviar));

    let ultima = 0;
    const buscar = async () => {
      const turno = ++ultima;
      const consulta = Object.fromEntries([...new FormData(form)].map(([clave, valor]) => [clave, valor.trim()]));
      const { pedido, naves, total } = await api("GET", PATH + "?" + new URLSearchParams(consulta));
      if (turno !== ultima) return;
      busqueda = consulta;
      resultados.replaceChildren(
        el("p", { class: "nave-need" }, "Necesitás " + metros(pedido.m2) + " de piso y " + numero(pedido.alto) + " m de altura, por " + (pedido.dias === 1 ? "1 día" : pedido.dias + " días") + "."),
        naves.length
          ? el("div", { class: "nave-cards" }, ...naves.map((nave) => tarjeta(nave, pedido, consulta)))
          : el("p", {}, consulta.donde ? "No hay naves en “" + consulta.donde + "”. Probá con otra ciudad." : "Todavía no hay naves que se alquilen por metros."),
        ...(total > naves.length ? [el("p", { class: "muted" }, "Se ven " + naves.length + " de " + total + ". Poné una ciudad para achicar la lista.")] : []));
    };
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (enviar.disabled) return;
      const malo = [...form.elements].find((control) => control.name && !control.checkValidity());
      const antes = !malo && form.elements.hasta.value < form.elements.desde.value;
      mostrarError(malo ? malo.labels[0].textContent + ": revisá el dato." : antes ? "La salida no puede ser antes que la entrada." : "");
      if (malo || antes) {
        (malo || form.elements.hasta).focus();
        return;
      }
      conBoton(enviar, "Buscando…", buscar).catch((fallo) => mostrarError(fallo.message));
    });
    return { form, resultados, buscar };
  };

  // ---------- Mis reservas ----------

  const filaReserva = (reserva) => {
    const [texto, clase] = ESTADOS[reserva.estado];
    const { nave } = reserva;
    const cambiar = (accion, enCurso, mensaje, pregunta) => (evento) => {
      if (pregunta && !window.confirm(pregunta)) return;
      conBoton(evento.currentTarget, enCurso, async () => {
        await api("PATCH", "/naves/reservas/" + reserva.id + "/estado", { accion });
        await recargar();
        avisar(mensaje);
      }).catch((fallo) => avisar(fallo.message));
    };
    const cancelable = VIVAS.includes(reserva.estado) && reserva.estado !== "en_estadia";
    const cancelar = cancelable && button("Cancelar", cambiar("cancelar", "Cancelando…", "Reserva cancelada. Le avisamos a " + nave.nombre + ".", "¿Cancelar la reserva en " + nave.nombre + "?"));
    if (cancelar) cancelar.setAttribute("aria-label", "Cancelar reserva en " + nave.nombre);
    return el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, nave.nombre),
        el("span", {}, unir(reserva.mercancia, reserva.mercancia || reserva.m2 !== null ? metros(reserva.m2) : "La nave entera", fechas(reserva.desde, reserva.hasta))),
        el("span", { class: "signal muted" }, euros(reserva.precio) + " más IVA, " + (reserva.metodo_pago === "efectivo" ? "en efectivo" : "por transferencia") + (reserva.cobrada ? ", pagada" : "") + "."),
        el("span", { class: "signal muted" }, unir(nave.direccion, nave.ciudad, reserva.muelle && "muelle " + reserva.muelle, reserva.chofer, reserva.matricula)),
        reserva.motivo_rechazo && el("span", { class: "signal is-bad" }, "Motivo: " + reserva.motivo_rechazo)),
      el("span", { class: "badge " + clase }, texto),
      el("div", { class: "panel-row-actions" },
        reserva.estado === "aceptada" && button("Salir hacia la nave", cambiar("iniciar_camino", "Avisando…", "Listo. " + nave.nombre + " ve por dónde viene el camión."), "btn-primary"),
        ["aceptada", "en_camino"].includes(reserva.estado) && nave.lat && el("a", {
          class: "btn btn-outline", target: "_blank", rel: "noopener", href: "https://www.google.com/maps/search/?api=1&query=" + nave.lat + "," + nave.lng, "aria-label": "Cómo llegar a " + nave.nombre,
        }, "Cómo llegar"),
        cancelar));
  };

  return {
    titulo: "Reservar espacio en una nave",
    bajada: "Buscá lugar para guardar mercadería y pedile la reserva al dueño.",
    suelta: true,
    vista: async () => {
      const { form, resultados, buscar } = buscador();
      const [{ naves: reservas }] = await Promise.all([
        api("GET", PATH + "/reservas"),
        buscar().catch((fallo) => resultados.replaceChildren(el("p", {}, fallo.message))),
      ]);
      const grupo = (titulo, lista) => lista.length > 0
        && el("section", { class: "panel-card nave-card" }, el("h2", {}, titulo), el("div", {}, ...lista.map(filaReserva)));
      return el("div", { class: "home" },
        grupo("Tus reservas", reservas.filter(({ estado }) => VIVAS.includes(estado))),
        form, resultados,
        grupo("Reservas anteriores", reservas.filter(({ estado }) => !VIVAS.includes(estado))));
    },
  };
};
