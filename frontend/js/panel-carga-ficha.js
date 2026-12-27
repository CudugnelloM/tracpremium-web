// Una carga: ofertas, recorrido, documentos, pago y todo lo que se puede hacer con ella.
window.TracPremiumCargaFicha = (panel) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton, momento, dia, cuantos, tarjeta, fichero, cajaError, PATH, IVA } = panel;
  const PASOS = ["Publicada", "Asignada", "En camino", "Entregada", "Confirmada"];
  const PASO = { publicada: 0, asignada: 1, en_camino: 2, por_confirmar: 3, conflicto: 3, entregada: 4 };
  const CAMIONES = { trailer: "Tráiler", remolque: "Remolque", rigido: "Camión rígido", furgoneta: "Furgoneta", furgon: "Furgón" };
  const PALES = { europeo: "europeos", americano: "americanos", display: "display" };
  const REQUISITOS = { frio: "frío", lona: "lona", plataforma: "plataforma", sanitario: "sanitario", residuos: "residuos", farmacia: "farmacia", animales: "animales" };

  const pago = window.TracPremiumPago(panel);
  const conflicto = window.TracPremiumConflicto(panel);

  const estrellas = ({ puntaje, opiniones }) => (opiniones
    ? puntaje.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " de 5, " + cuantos(opiniones, "opinión", "opiniones") : "Sin opiniones todavía");
  const direccion = (lugar) => unir(lugar.ciudad, TracPremiumTextoLugar.detalle(lugar));

  const terminar = async (mensaje) => {
    panel.marcarVentana(false);
    panel.cerrarVentana();
    await panel.recargar();
    avisar(mensaje);
  };

  // Ventana con un formulario corto. `enviar` recibe los valores y devuelve el mensaje final.
  const preguntar = (titulo, bajada, campos, { boton, enCurso = "Guardando…", clase = "btn-primary", enviar }) => {
    const [error, mostrarError] = cajaError();
    const guardar = el("button", { type: "submit", class: "btn is-last " + clase }, boton);
    const form = el("form", { novalidate: true, oninput: () => { panel.marcarVentana(true); mostrarError(""); } },
      ...campos, error, el("div", { class: "dialog-actions" }, guardar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const malo = [...form.elements].find((control) => control.name && !control.checkValidity());
      if (malo) {
        mostrarError(malo.dataset.falta || "Falta completar un dato.");
        malo.focus();
        return;
      }
      conBoton(guardar, enCurso, async () => terminar(await enviar(Object.fromEntries(new FormData(form)))))
        .catch((fallo) => mostrarError(fallo.message));
    });
    panel.ventana(titulo, bajada, form);
    (form.querySelector("input, textarea, select") || guardar).focus();
  };
  const texto = (name, label, falta, props = {}) => el("div", { class: "form-field" }, el("label", { for: "q-" + name }, label),
    el("textarea", { id: "q-" + name, name, rows: 3, maxlength: 500, required: Boolean(falta), "data-falta": falta, ...props }));

  // ---------- Mensajes ----------

  const chatDe = async (carga) => (await api("POST", "/chats/get-or-create", { contextoTipo: "carga", contextoId: carga.id, otherUserId: carga.transportista.id })).chat.chat_id;

  const abrirMensajes = async (carga, borrador = "") => {
    const chatId = await chatDe(carga);
    const { mensajes } = await api("GET", "/chats/" + chatId + "/mensajes");
    const [error, mostrarError] = cajaError();
    const lista = el("div", { class: "chat", tabindex: "0", role: "log", "aria-label": "Mensajes" });
    const hora = (iso) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(iso));
    const globo = (mensaje) => {
      const propio = Number(mensaje.remitente_id) !== Number(carga.transportista.id);
      return el("div", { class: "chat-bubble" + (propio ? " is-mine" : "") },
        el("span", { class: "muted" }, (propio ? "Vos" : carga.transportista.nombre) + ", " + hora(mensaje.enviado_en)),
        el("span", {}, mensaje.contenido || "Mandó un archivo. Se ve en la app."));
    };
    lista.append(...mensajes.map(globo));
    if (!mensajes.length) lista.append(el("p", { class: "muted" }, "Todavía no hay mensajes."));
    const campo = el("textarea", { id: "mensaje", rows: 2, maxlength: 1000, required: true });
    campo.value = borrador;
    const enviar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Enviar");
    const form = el("form", { novalidate: true, oninput: () => mostrarError("") },
      el("div", { class: "form-field" }, el("label", { for: "mensaje" }, "Escribí un mensaje"), campo), error, el("div", { class: "dialog-actions" }, enviar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      const contenido = campo.value.trim();
      if (!contenido || enviar.disabled) return;
      conBoton(enviar, "Enviando…", async () => {
        await api("POST", "/chats/enviar", { chatId, contenido });
        campo.value = "";
        const { mensajes: nuevos } = await api("GET", "/chats/" + chatId + "/mensajes");
        lista.replaceChildren(...nuevos.map(globo));
        lista.scrollTop = lista.scrollHeight;
        panel.recargar();
      }).catch((fallo) => mostrarError(fallo.message)).finally(() => campo.focus());
    });
    panel.ventana("Mensajes con " + carga.transportista.nombre, "Carga " + carga.id + ", " + panel.ruta(carga), lista, form);
    lista.scrollTop = lista.scrollHeight;
    campo.focus();
  };

  const botonMensajes = (carga, nombre = "Mensajes", borrador, clase) => {
    const boton = button(nombre, () => conBoton(boton, "Abriendo…", () => abrirMensajes(carga, borrador)).catch((fallo) => avisar(fallo.message)), clase);
    return boton;
  };

  // ---------- Ofertas ----------

  let orden = "precio";

  const tarjetaOferta = (carga, oferta) => {
    const diferencia = oferta.precio - carga.precio_publicado;
    const faltan = oferta.faltan.map(({ documento, vencido }) => documento + (vencido ? " (vencido)" : "")).join(", ");
    const [error, mostrarError] = cajaError();
    const responder = (accion, enCurso, mensaje) => (evento) => {
      mostrarError("");
      conBoton(evento.currentTarget, enCurso, async () => {
        // El precio acordado es el de la oferta, no el que se publicó.
        await api("PUT", "/pujas/" + accion + "/" + oferta.id, accion === "aceptar" ? { acordar_precio: true } : {});
        await panel.recargar();
        avisar(mensaje);
      }).catch((fallo) => mostrarError(fallo.message));
    };
    const aceptar = button("Aceptar", (evento) => {
      if (window.confirm("¿Aceptar a " + oferta.nombre + " por " + euros(oferta.precio) + " más IVA? Las demás ofertas quedan rechazadas.")) {
        responder("aceptar", "Aceptando…", "Aceptaste a " + oferta.nombre + ". Le avisamos.")(evento);
      }
    }, "btn-primary");
    aceptar.disabled = Boolean(faltan);
    aceptar.setAttribute("aria-label", "Aceptar oferta de " + oferta.nombre);
    const rechazar = button("Rechazar", responder("rechazar", "Rechazando…", "Rechazaste la oferta de " + oferta.nombre + "."));
    rechazar.setAttribute("aria-label", "Rechazar oferta de " + oferta.nombre);
    return el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, oferta.nombre),
        el("span", { class: "signal" }, estrellas(oferta)),
        oferta.vehiculo && el("span", { class: "signal muted" }, oferta.vehiculo),
        el("span", { class: "signal " + (faltan ? "is-bad" : "is-good") }, faltan ? "No se puede aceptar. Le falta: " + faltan : "Documentos al día"),
        oferta.comentario && el("span", { class: "signal" }, "“" + oferta.comentario + "”"),
        error),
      el("div", { class: "offer-price" },
        el("strong", {}, euros(oferta.precio)),
        el("span", { class: "muted" }, Math.abs(diferencia) < 0.005 ? "Lo que ofrecés" : euros(Math.abs(diferencia)) + (diferencia < 0 ? " menos" : " más") + " de lo que ofrecés")),
      el("div", { class: "panel-row-actions" }, rechazar, aceptar));
  };

  const ofertas = (carga) => {
    const caja = el("section", { class: "panel-card nave-card" });
    const pintar = () => {
      const lista = [...carga.ofertas].sort((a, b) => Boolean(a.faltan.length) - Boolean(b.faltan.length)
        || (orden === "precio" ? a.precio - b.precio : b.puntaje - a.puntaje));
      caja.replaceChildren(
        el("div", { class: "nave-card-head" }, el("h2", {}, lista.length ? cuantos(lista.length, "oferta", "ofertas") : "Sin ofertas todavía"),
          lista.length > 1 ? panel.elegir("Ordenar ofertas", [["precio", "Más barata"], ["puntaje", "Mejor puntuada"]], orden, (valor) => { orden = valor; pintar(); }) : ""),
        lista.length ? el("div", {}, ...lista.map((oferta) => tarjetaOferta(carga, oferta))) : el("p", { class: "muted" }, "Los transportistas ya ven la carga. Te avisamos cuando alguno haga una oferta."));
    };
    pintar();
    return caja;
  };

  // ---------- Lo que falta hacer ----------

  const confirmarEntrega = (carga) => {
    const faltan = carga.entregas.filter((entrega) => entrega.id && !entrega.entregada_en);
    preguntar("Confirmar la entrega", "Carga " + carga.id + ", " + panel.ruta(carga), [
      faltan.length > 0 && el("p", { class: "is-warn" }, "El transportista no marcó " + (faltan.length === 1 ? "la entrega a " : "las entregas a ") + faltan.map((entrega) => entrega.destinatario).join(", ") + ". Asegurate de que hayan llegado."),
      el("p", {}, panel.seguro(carga) ? "Se le libera el pago a " + carga.transportista.nombre + ". No se puede deshacer." : "Confirmás que llegó todo bien. No se puede deshacer."),
    ].filter(Boolean), {
      boton: "Confirmar entrega", enCurso: "Confirmando…",
      enviar: async () => {
        await api("POST", "/cargas/" + carga.id + "/confirmar-entrega", {});
        return "Entrega confirmada." + (panel.seguro(carga) ? " El pago ya se liberó." : "") + " Podés valorar a " + carga.transportista.nombre + ".";
      },
    });
  };

  const pagar = (carga) => pago.abrir({
    titulo: "Dejar el pago retenido",
    detalle: "Carga " + carga.id + ", " + carga.transportista.nombre + ".",
    boton: "Pagar " + euros(carga.precio + carga.comision),
    ruta: PATH + "/cargas/" + carga.id + "/pago",
    notas: [
      "Son " + euros(carga.precio) + " del flete" + (carga.comision > 0 ? " y " + euros(carga.comision) + " de la comisión de TracPremium" : "") + ". El IVA lo pagás aparte, con la factura del transportista.",
      "Si se cancela, se te devuelve todo menos lo que cobró Stripe.",
    ],
    yaFigura: async () => {
      await panel.traer();
      return panel.datos().cargas.some((otra) => otra.id === carga.id && otra.pago_estado === "retenido");
    },
  });

  const reportar = (carga) => preguntar("Reportar un problema", "Lo revisa TracPremium y le avisamos al transportista. Mientras tanto, la entrega no se confirma.", [
    el("div", { class: "form-field" }, el("label", { for: "q-motivo" }, "Qué pasó"),
      el("select", { id: "q-motivo", name: "motivo" }, ...["Falta mercancía", "Llegó dañada", "No llegó", "Llegó tarde", "Otro problema"].map((motivo) => el("option", {}, motivo)))),
    texto("descripcion", "Contanos los detalles", "Contanos qué pasó."),
  ], {
    boton: "Reportar problema", enviar: async (valores) => {
      await api("POST", "/cargas/" + carga.id + "/conflicto", valores);
      return "Problema reportado. Te vamos a escribir a tu correo.";
    },
  });

  const cancelar = (carga) => preguntar("Cancelar la carga " + carga.id, carga.estado === "espera_comision" ? "Todavía no se publicó. Si ya depositaste la comisión, escribinos para que te la devolvamos."
    : carga.ofertas.length ? "Las ofertas que recibiste quedan rechazadas." : "Deja de verse en la app.", [
    texto("motivo", "Motivo", "Escribí el motivo."),
  ], {
    boton: "Cancelar carga", enCurso: "Cancelando…", clase: "btn-danger", enviar: async (valores) => {
      await api("PUT", "/cargas/" + carga.id + "/cancelar", valores);
      return "Carga " + carga.id + " cancelada.";
    },
  });

  const noVino = (carga) => preguntar(carga.transportista.nombre + " no se presentó", "La carga queda libre y la ausencia le queda anotada. Para volver a publicarla, cambiale la fecha.", [
    texto("motivo", "Qué pasó", "Escribí qué pasó."),
  ], {
    boton: "Marcar que no vino", enviar: async (valores) => {
      await api("POST", "/cargas/" + carga.id + "/no-show", valores);
      return "Anotado. Cambiá la fecha de carga para volver a publicarla.";
    },
  });

  const valorar = (carga) => preguntar("Valorar a " + carga.transportista.nombre, "Lo ven otros dueños de carga.", [
    el("fieldset", { class: "nave-group" }, el("legend", {}, "Cómo fue"),
      el("div", { class: "checks" }, ...[["5", "Muy bien"], ["4", "Bien"], ["3", "Regular"], ["2", "Mal"], ["1", "Muy mal"]].map(([valor, nombre]) =>
        el("label", { class: "check" }, el("input", { type: "radio", name: "puntuacion", value: valor, checked: valor === "5" }), nombre + " (" + valor + ")")))),
    texto("comentario", "Comentario (opcional)"),
  ], {
    boton: "Guardar valoración", enviar: async (valores) => {
      await api("POST", "/valoraciones", { ...valores, evaluado_id: carga.transportista.id, operacion_tipo: "carga", operacion_id: carga.id, carga_id: carga.id });
      return "Gracias. Tu valoración ya está guardada.";
    },
  });

  const aviso = (titulo, bajada, ...acciones) => el("section", { class: "nave-truck" },
    el("div", {}, el("h2", {}, titulo), el("p", {}, bajada)), el("div", { class: "panel-row-actions" }, ...acciones));

  const depositar = (carga) => {
    const cuenta = panel.datos().cuenta_comision;
    const copiar = button("Copiar IBAN", () => navigator.clipboard.writeText(cuenta.iban)
      .then(() => avisar("IBAN copiado."), () => avisar("No se pudo copiar. Seleccioná el IBAN y copialo a mano.")));
    return tarjeta("Depositá la comisión para publicarla",
      el("p", {}, "Los transportistas todavía no ven esta carga. Se publica cuando TracPremium confirma que recibió el depósito, y te avisamos."),
      cuenta ? fichero([["Importe", euros(carga.comision)], ["IBAN", cuenta.iban], ["Titular", cuenta.titular], ["Concepto", "Carga " + carga.id]])
        : el("p", {}, "Escribinos para que te pasemos los datos de la cuenta."),
      cuenta && el("p", { class: "muted" }, "Poné el concepto tal cual: así sabemos de qué carga es. El flete se lo pagás aparte al transportista."),
      cuenta && el("div", { class: "panel-row-actions" }, copiar));
  };

  const avisos = (carga) => {
    const doc = panel.documento(carga);
    const cuando = carga.carga_en && carga.carga_en.slice(0, 10) <= panel.datos().ahora.slice(0, 10) ? "hoy" : "mañana";
    return [
      panel.vencida(carga) && aviso("La fecha de carga ya pasó", "Los transportistas no la ven. Poné una fecha nueva y vuelve a publicarse.",
        panel.enlace("Cambiar la fecha", "cargas/" + carga.id + "/editar", "btn-primary")),
      carga.estado === "por_confirmar" && aviso(carga.entregas.length > 1 ? "El transportista terminó el reparto" : "La mercancía llegó",
        "Revisá " + (carga.entregas.length > 1 ? "los albaranes" : "el albarán") + " y confirmá si está todo bien.",
        button("Reportar un problema", () => reportar(carga)), button("Confirmar entrega", () => confirmarEntrega(carga), "btn-primary")),
      panel.faltaDocumento(carga) && aviso("Todavía no hay " + doc,
        "El camión carga " + cuando + " a las " + carga.carga_en.slice(11, 16) + ". Sin ese documento no puede salir, y la multa puede ser para los dos.",
        botonMensajes(carga, "Pedírselo a " + carga.transportista.nombre, "Hola, falta emitir el " + doc + " de la carga " + carga.id + ". ¿Lo podés hacer antes de cargar?", "btn-primary")),
      panel.faltaRetener(carga) && aviso("Falta dejar el pago retenido",
        "El dinero se libera cuando confirmes la entrega, y sin ese paso no la vas a poder confirmar.",
        button("Pagar con tarjeta", (evento) => conBoton(evento.currentTarget, "Abriendo…", () => pagar(carga)).catch((fallo) => avisar(fallo.message)), "btn-primary")),
      carga.estado === "conflicto" && aviso("Hay un problema reportado", "TracPremium lo está revisando. Contá tu versión y mirá qué dijo " + carga.transportista.nombre + ".",
        botonMensajes(carga), conflicto.boton(carga.id, "Ver el problema y responder", "btn-primary")),
    ];
  };

  // ---------- Partes de la ficha ----------

  const pasos = (carga) => {
    const actual = PASO[carga.estado];
    if (actual === undefined) return null;
    return el("ol", { class: "steps", "aria-label": "Cómo va la carga" }, ...PASOS.map((nombre, indice) =>
      el("li", { class: indice <= actual ? "is-done" : "", "aria-current": indice === actual && "step" }, nombre)));
  };

  const recorrido = (carga) => {
    const puntos = panel.paradas(carga);
    const medida = el("p", { class: "muted" });
    const vista = puntos.length > 0 && window.TracPremiumRecorrido.mapa(panel, {
      trazar: panel.trazar,
      alMedir: (camino) => {
        const km = puntos.slice(1).reduce((suma, parada, indice) => suma + window.TracPremiumRecorrido.km(puntos[indice].punto, parada.punto), 0);
        medida.textContent = camino ? numero(camino.distancia_km) + " km por carretera." : "Unos " + numero(km) + " km.";
      },
    });
    if (vista) vista.mostrar(puntos, carga.estado === "en_camino" && carga.posicion ? { nombre: carga.transportista.vehiculo || "Camión", punto: carga.posicion } : null);
    const varias = carga.entregas.length > 1;
    const proxima = carga.estado === "en_camino" && carga.entregas.find((entrega) => entrega.id && !entrega.entregada_en);
    return tarjeta(varias ? "Recorrido" : "Origen y destino",
      vista && vista.nodo, vista && medida,
      el("ol", { class: "route-list is-stops" },
        el("li", {}, el("strong", {}, "Carga en " + carga.origen.ciudad), el("span", { class: "signal muted" }, unir(direccion(carga.origen), momento(carga.carga_en)))),
        ...carga.entregas.map((entrega) => el("li", {},
          el("strong", {}, entrega.destinatario ? entrega.destinatario + ", " + entrega.ciudad : "Entrega en " + entrega.ciudad),
          el("span", { class: "signal muted" }, unir(direccion(entrega), momento(entrega.entrega_en))),
          varias && el("span", { class: "signal muted" }, unir(entrega.pallets && cuantos(entrega.pallets, "palé", "palés"), numero(entrega.peso_kg) + " kg")),
          unir(entrega.contacto, entrega.telefono) && el("span", { class: "signal muted" }, "Contacto: " + unir(entrega.contacto, entrega.telefono)),
          entrega.entregada_en ? el("span", { class: "signal is-good" }, "Entregada el " + momento(entrega.entregada_en))
            : proxima === entrega && el("span", { class: "signal is-warn" }, "Es la próxima")))),
      varias && el("p", {}, "Para descargar en ese orden, sube primero lo de " + [...carga.entregas].reverse().map((entrega) => entrega.destinatario).join(", después lo de ") + "."));
  };

  const datosCarga = (carga) => tarjeta("La carga", fichero([
    ["Mercancía", carga.mercancia],
    ["Peso", numero(carga.peso_kg) + " kg"],
    carga.pallets && ["Palés", unir(numero(carga.pallets), PALES[carga.tipo_pallet])],
    ["Camión", unir(CAMIONES[carga.camion] || carga.camion || "Cualquiera", carga.requisitos.map((nombre) => REQUISITOS[nombre]).join(", "))],
    carga.adr && ["Mercancía peligrosa (ADR)", carga.adr.un ? "UN " + carga.adr.un + ", " + carga.adr.nombre + ", clase " + carga.adr.clase + (carga.adr.grupo ? ", grupo " + carga.adr.grupo : "") : "Sí"],
    carga.temperatura && ["Temperatura", carga.temperatura],
    carga.valor_declarado && ["Valor declarado", euros(carga.valor_declarado)],
    carga.notas && ["Notas", carga.notas],
  ]));

  const quienLleva = (carga) => {
    const { transportista } = carga;
    return tarjeta("Quién la lleva", fichero([
      ["Transportista", transportista.nombre],
      ["Puntuación", estrellas(transportista)],
      ["Chofer", transportista.chofer || "Todavía no lo asignó"],
      ["Matrícula", unir(transportista.vehiculo, transportista.remolque) || "Todavía no la asignó"],
    ]), el("div", { class: "panel-row-actions" }, botonMensajes(carga),
      transportista.telefono && el("a", { class: "btn btn-outline", href: "tel:" + transportista.telefono }, "Llamar"),
      carga.estado === "entregada" && !carga.valorada && button("Valorar", () => valorar(carga))));
  };

  const textoPago = (carga) => {
    if (["cancelada", "caducada"].includes(carga.estado)) return "No se paga nada.";
    if (panel.seguro(carga)) {
      return { retenido: "Retenido. Se libera cuando confirmás la entrega.", liberado: "Pagada." }[carga.pago_estado] || panel.PAGOS.transferencia_stripe[1];
    }
    if (carga.pagada_en) return "Pagada el " + dia(carga.pagada_en) + ".";
    if (carga.estado === "entregada") return "Vence el " + dia(panel.vence(carga)) + ".";
    return (panel.PAGOS[carga.metodo_pago] || ["", ""])[1];
  };

  const dinero = (carga) => {
    const [error, mostrarError] = cajaError();
    const marcar = (pagada) => (evento) => conBoton(evento.currentTarget, "Guardando…", async () => {
      await api("PUT", PATH + "/cargas/" + carga.id + "/pagada", { pagada });
      await panel.recargar();
      avisar(pagada ? "Pago anotado." : "La carga volvió a figurar sin pagar.");
    }).catch((fallo) => mostrarError(fallo.message));
    return tarjeta("Lo que pagás", fichero([
      ["Flete", euros(carga.precio)],
      ["IVA (21 %)", euros(carga.precio * IVA)],
      carga.comision > 0 && [panel.nombreDeComision(carga), euros(carga.comision)],
      ["Total", euros(panel.total(carga))],
      ["Cómo", (panel.PAGOS[carga.metodo_pago] || [carga.metodo_pago])[0]],
    ]), el("p", {}, textoPago(carga)), error,
    panel.seDebe(carga) && button("Marcar como pagada", marcar(true), "btn-primary"),
    carga.pagada_en && button("Marcar como sin pagar", marcar(false)));
  };

  const documentos = (carga) => {
    const [error, mostrarError] = cajaError();
    const fila = (nombre, nota, archivo) => {
      const ver = archivo && button("Ver", () => conBoton(ver, "Abriendo…", () => panel.verArchivo(archivo, mostrarError)));
      if (ver) ver.setAttribute("aria-label", "Ver " + nombre);
      return el("div", { class: "panel-row" }, el("div", { class: "panel-row-main" }, el("strong", {}, nombre), el("span", { class: "muted" }, nota)), ver);
    };
    const doc = panel.documento(carga);
    const { transportista } = carga;
    const conDatoMal = transportista && carga.documentos.length > 0;
    return tarjeta("Documentos", error, el("div", {},
      ...carga.documentos.map(({ id, tipo, numero: nro, con_pdf: conPdf }) => fila(
        (tipo === "ECMR" ? "eCMR " : "DeCA ") + nro, conPdf ? "Emitido por " + transportista.nombre : "Preparado por " + transportista.nombre + ". Falta que lo firmen en TracDeCA",
        conPdf && { url: "/api" + PATH + "/cargas/" + carga.id + "/documentos/" + id + "/pdf", nombre: nro + ".pdf" })),
      !carga.documentos.length && fila(doc === "eCMR" ? "Carta de porte internacional (eCMR)" : "Documento de control (DeCA)",
        transportista ? "Lo emite " + transportista.nombre + " antes de salir" : "Lo emite el transportista cuando asignes la carga"),
      ...carga.entregas.filter((entrega) => entrega.albaran).map((entrega) => fila(entrega.albaran.nombre, "Lo subió el transportista", entrega.albaran)),
      carga.albaran && fila("Albarán firmado", "Lo subió el transportista al terminar", carga.albaran),
      !carga.albaran && !carga.entregas.some((entrega) => entrega.albaran) && fila("Albarán firmado", "Llega cuando se entrega")),
    conDatoMal && el("div", {}, botonMensajes(carga, "Avisar que hay un dato mal", "Hola, en el " + doc + " de la carga " + carga.id + " hay un dato para corregir: ")));
  };

  const vista = (carga) => {
    const [estado, clase] = panel.ESTADOS[carga.estado];
    panel.encabezar({ titulo: "Carga " + carga.id + ", " + panel.ruta(carga), bajada: unir(carga.mercancia, panel.tamano(carga), carga.publicada_en && (carga.estado === "espera_comision" ? "guardada el " : "publicada el ") + dia(carga.publicada_en)) });
    const vencida = carga.carga_en && carga.carga_en < panel.datos().ahora;
    return el("div", { class: "home" },
      el("div", { class: "nave-card-head" },
        el("div", { class: "panel-row-actions" }, panel.enlace("Volver a Cargas", "cargas")),
        el("div", { class: "panel-row-actions" }, carga.urgente && el("span", { class: "badge is-on" }, "Urgente"), el("span", { class: "badge " + clase }, estado))),
      pasos(carga),
      carga.estado === "espera_comision" && depositar(carga),
      ...avisos(carga),
      carga.estado === "publicada" && !panel.vencida(carga) && ofertas(carga),
      el("div", { class: "nave-space" },
        el("div", { class: "home" }, recorrido(carga), documentos(carga)),
        el("div", { class: "home" }, carga.transportista && quienLleva(carga), dinero(carga), datosCarga(carga))),
      el("div", { class: "panel-row-actions" },
        panel.editable(carga) && panel.enlace("Editar carga", "cargas/" + carga.id + "/editar"),
        carga.del_panel && panel.enlace("Publicar otra igual", "cargas/nueva/" + carga.id),
        carga.estado === "en_camino" && button("Reportar un problema", () => reportar(carga), "btn-danger"),
        carga.estado === "asignada" && vencida && !carga.en_origen && button("El camión no vino", () => noVino(carga), "btn-danger"),
        ["publicada", "espera_comision"].includes(carga.estado) && button("Cancelar carga", () => cancelar(carga), "btn-danger")));
  };

  return { vista };
};
