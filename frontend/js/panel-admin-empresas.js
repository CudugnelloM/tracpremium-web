// Empresas y Conflictos del panel de administración.
window.TracPremiumAdminEmpresas = (admin) => {
  const { el, button, api, euros, numero, avisar, conBoton, fecha, cuantos, ROL, dia, momento, espera, tarjeta, vacio, enlace, datos, cajaError, elegir, pedirTexto, encabezar, verArchivo } = admin;

  const SITUACION = { aprobada: ["is-good", "Aprobada"], en_revision: ["is-warn", "En revisión"], bloqueada: ["is-bad", "Bloqueada"], rechazada: ["is-bad", "Rechazada"] };
  const situacion = (empresa, clase = "") => el("span", { class: clase + " " + SITUACION[empresa.situacion][0] }, SITUACION[empresa.situacion][1]);

  // ---------- La ficha de una empresa ----------

  const PEDIBLES = {
    transportista: [["SEGURO", "Seguro del vehículo"], ["SEGURO_RC", "Seguro de responsabilidad civil"], ["TARJETA_TRANSPORTE", "Tarjeta de transporte"], ["PERMISO_CIRCULACION", "Permiso de circulación"], ["FICHA_TECNICA_ITV", "Ficha técnica o ITV"], ["LICENCIA_FRENTE", "Licencia de conducir"]],
    generador: [["NIF_EMPRESA", "NIF de la empresa"], ["DOMICILIO_FISCAL", "Domicilio fiscal"]],
    dueno_nave: [],
  };
  // Los documentos aprobados se reabren desde acá: la empresa ya no está en Validaciones.
  const ESTADO_DOC = {
    APROBADO: ["is-good", "Aprobado"], RECHAZADO: ["is-bad", "Rechazado"], REQUIERE_ACTUALIZACION: ["is-bad", "Se pidió corregirlo"],
    VENCIDO: ["is-bad", "Vencido"], NO_APLICA: ["muted", "No hace falta"],
  };
  const SITUACION_NAVE = {
    aprobada: ["is-good", "Aprobada"], en_revision: ["is-warn", "En revisión"], a_corregir: ["is-warn", "Se pidió corregirla"],
    rechazada: ["is-bad", "Rechazada"], pausada: ["is-warn", "Pausada"],
  };
  const tarjetaDocumentos = (empresa) => {
    const enCurso = (empresa.actividad.find(({ nombre }) => nombre === "Cargas asignadas") || {}).cantidad || 0;
    const avisoCuenta = empresa.situacion === "aprobada" && "La cuenta vuelve a Validaciones y no puede operar hasta que la apruebes otra vez."
      + (enCurso ? " Tiene " + cuantos(enCurso, "carga asignada", "cargas asignadas") + " y mientras tanto no va a poder marcar la carga ni la entrega." : "")
      + (empresa.naves.length ? " Sus naves también vuelven a revisión." : "");
    const avisoNave = (nave) => nave.situacion === "aprobada" && "La nave vuelve a Validaciones y no recibe reservas nuevas hasta que la apruebes otra vez. Las que ya tiene siguen.";
    const fila = (doc, nave) => {
      const [clase, texto] = ESTADO_DOC[doc.estado] || ["is-warn", "En revisión"];
      const reabrir = doc.estado === "APROBADO" && ["aprobada", "en_revision"].includes(empresa.situacion) && button("Volver a revisar", () => admin.reabrir({
        id: doc.id, nave: Boolean(nave), nombre: doc.nombre, de: nave ? nave.nombre : empresa.nombre, aviso: nave ? avisoNave(nave) : avisoCuenta,
        hecho: () => irAValidar(nave ? "nave_registrada-" + nave.id : CASO[empresa.rol] + "-" + empresa.id, doc.nombre + ": otra vez en revisión."),
      }));
      if (reabrir) reabrir.setAttribute("aria-label", "Volver a revisar: " + doc.nombre);
      return el("div", { class: "panel-row" },
        el("div", { class: "panel-row-main" },
          el("strong", {}, doc.nombre),
          el("span", { class: "signal " + clase }, texto + (doc.motivo && clase === "is-bad" ? ": " + doc.motivo : "")),
          el("span", { class: "signal muted" }, [!doc.obligatorio && "Opcional", doc.vence_en && "Vence el " + fecha(doc.vence_en)].filter(Boolean).join(". "))),
        el("div", { class: "panel-row-actions" }, reabrir));
    };
    return [
      tarjeta("Documentos de la cuenta", empresa.documentos.length ? el("div", {}, ...empresa.documentos.map((doc) => fila(doc))) : el("p", { class: "muted" }, "No cargó ninguno.")),
      ...empresa.naves.map((nave) => {
        const [clase, texto] = SITUACION_NAVE[nave.situacion];
        const corregir = nave.situacion !== "rechazada" && button("Pedir corrección", () => admin.pedirCorreccion({
          id: nave.id, nombre: nave.nombre, aviso: nave.situacion === "aprobada" && "La nave deja de recibir reservas nuevas hasta que la corrija y la apruebes otra vez. Las que ya tiene siguen.",
          hecho: async () => { await admin.recargar(); avisar("Le pedimos al dueño que corrija " + nave.nombre + "."); admin.actualizarCuentas(); },
        }));
        if (corregir) corregir.setAttribute("aria-label", "Pedir corrección de " + nave.nombre);
        return el("section", { class: "panel-card nave-card" },
          el("div", { class: "nave-card-head" }, el("h2", {}, nave.nombre), el("span", { class: clase }, texto)),
          nave.motivo && nave.situacion !== "aprobada" && el("p", {}, nave.motivo),
          nave.documentos.length ? el("div", {}, ...nave.documentos.map((doc) => fila(doc, nave))) : el("p", { class: "muted" }, "No cargó ningún documento."),
          corregir && el("div", { class: "panel-row-actions" }, corregir));
      }),
    ];
  };
  const CASO = { transportista: "transportista", generador: "generador", dueno_nave: "nave" };
  const irAValidar = async (clave, texto) => {
    const cambio = new Promise((listo) => window.addEventListener("hashchange", listo, { once: true }));
    window.location.hash = "validaciones/" + clave;
    await cambio;
    avisar(texto);
    admin.actualizarCuentas();
  };
  const DE_TODOS = [["DNI_FRENTE", "Documento de identidad"], ["SELFIE", "Foto de la persona"]];

  const fichaEmpresa = async (id) => {
    const { empresa } = await api("GET", "/admin/panel/empresas/" + id);
    encabezar({ titulo: empresa.nombre, bajada: [ROL[empresa.rol], empresa.nif].filter(Boolean).join(", ") });
    const pedir = button("Pedir documentación", () => pedirTexto({
      titulo: "Pedir documentación", bajada: empresa.nombre, etiqueta: "Motivo, lo recibe la empresa", boton: "Pedir documentación",
      opciones: [...PEDIBLES[empresa.rol], ...DE_TODOS],
      enviar: (motivo, documento) => api("POST", "/admin/users/" + empresa.id + "/solicitar-documentacion", { tipo_documento: documento, motivo }),
      hecho: async () => { await admin.recargar(); avisar("Le pedimos el documento a " + empresa.nombre + "."); },
    }));
    const bloquear = button("Bloquear cuenta", () => pedirTexto({
      titulo: "Bloquear cuenta", bajada: empresa.nombre + " no va a poder entrar ni operar.", etiqueta: "Motivo", boton: "Bloquear cuenta", peligro: true,
      enviar: (motivo) => api("POST", "/admin/security/bloquear", { id: empresa.id, motivo }),
      hecho: async () => { await admin.recargar(); avisar(empresa.nombre + " quedó bloqueada."); },
    }), "btn-danger");
    const desbloquear = button("Desbloquear cuenta", () => pedirTexto({
      titulo: "Desbloquear cuenta", bajada: empresa.nombre + " va a poder entrar de nuevo.", etiqueta: "Motivo, queda en el registro", boton: "Desbloquear cuenta",
      enviar: (motivo) => api("POST", "/admin/panel/empresas/" + empresa.id + "/desbloquear", { motivo }),
      hecho: async ({ situacion: queda, naves }) => {
        await admin.recargar();
        avisar(empresa.nombre + (queda === "aprobada" ? " ya puede entrar." : " volvió a revisión.") + (naves ? " Sus naves (" + naves + ") vuelven a Validaciones." : ""));
        admin.actualizarCuentas();
      },
    }), "btn-primary");
    return el("div", { class: "home" },
      el("div", {}, enlace("Volver a la lista", "empresas")),
      el("section", { class: "panel-card nave-card" },
        el("div", { class: "nave-card-head" }, el("h2", {}, "Cuenta"), situacion(empresa)),
        datos([
          ["Correo", empresa.email + (empresa.email_verificado ? "" : " (sin confirmar)")],
          ["Teléfono", empresa.telefono],
          ["Dirección", empresa.direccion],
          ["Se registró", dia(empresa.creado_en)],
          ["Suscripción", empresa.suscripcion_hasta ? "Activa hasta el " + fecha(empresa.suscripcion_hasta) : "Sin suscripción activa"],
          ["Valoración", empresa.valoracion === null ? "Sin valoraciones" : numero(empresa.valoracion) + " de 5, " + cuantos(empresa.valoraciones, "valoración", "valoraciones")],
        ]),
        el("div", { class: "panel-row-actions" },
          empresa.situacion !== "bloqueada" && pedir,
          empresa.situacion === "bloqueada" ? desbloquear : bloquear)),
      ...tarjetaDocumentos(empresa),
      el("div", { class: "nave-pair" },
        tarjeta("Actividad", datos(empresa.actividad.map(({ nombre, cantidad }) => [nombre, numero(cantidad)]))),
        tarjeta("Decisiones sobre esta cuenta", empresa.decisiones.length ? admin.listaDecisiones(empresa.decisiones, true) : el("p", { class: "muted" }, "Todavía no hay ninguna."))));
  };

  // ---------- El buscador ----------

  // Lo buscado se conserva al volver de una ficha.
  const busqueda = { q: "", rol: "", situacion: "", pagina: 1 };
  const ROLES = [["", "Todas"], ["transportista", "Transportistas"], ["generador", "Dueños de carga"], ["dueno_nave", "Dueños de nave"]];

  const buscador = async () => {
    const caja = el("div", { class: "home", "aria-busy": "false" });
    const filtros = el("div");
    let turno = 0;

    const pintar = ({ total, pagina, paginas, empresas }) => {
      const mover = (texto, a) => button(texto, () => { busqueda.pagina = a; buscar(true); });
      caja.replaceChildren(
        el("p", { class: "muted", role: "status" }, cuantos(total, "empresa", "empresas")),
        empresas.length ? el("div", { class: "panel-card" }, ...empresas.map((empresa) => {
          const ver = enlace("Ver", "empresas/" + empresa.id);
          ver.setAttribute("aria-label", "Ver " + empresa.nombre);
          return el("div", { class: "panel-row" },
            el("div", { class: "panel-row-main" },
              el("strong", {}, empresa.nombre),
              el("span", { class: "signal muted" }, [ROL[empresa.rol], empresa.nif].filter(Boolean).join(", ")),
              el("span", { class: "signal muted" }, empresa.email)),
            situacion(empresa, "admin-wait"),
            el("span", { class: "admin-wait muted" }, empresa.suscripcion_hasta ? "Hasta el " + fecha(empresa.suscripcion_hasta) : "Sin suscripción"),
            el("div", { class: "panel-row-actions" }, ver));
        })) : vacio("No encontramos ninguna empresa."),
        ...(paginas > 1 ? [el("div", { class: "admin-tools" },
          pagina > 1 && mover("Anterior", pagina - 1),
          el("span", { class: "muted" }, "Página " + pagina + " de " + paginas),
          pagina < paginas && mover("Siguiente", pagina + 1))] : []));
    };
    const buscar = async (subir) => {
      const propio = ++turno;
      const parametros = new URLSearchParams(Object.entries(busqueda).filter(([, valor]) => valor));
      const respuesta = await api("GET", "/admin/panel/empresas?" + parametros).catch((error) => ({ error }));
      if (propio !== turno) return; // ya se pidió otra cosa
      if (respuesta.error) caja.replaceChildren(el("p", { class: "is-bad", role: "alert" }, respuesta.error.message), button("Reintentar", () => buscar()));
      else pintar(respuesta);
      if (subir) window.scrollTo({ top: 0 });
    };
    const pintarFiltros = () => filtros.replaceChildren(elegir(ROLES, busqueda.rol, (rol) => {
      Object.assign(busqueda, { rol, pagina: 1 });
      pintarFiltros();
      filtros.querySelector('[aria-pressed="true"]').focus();
      buscar();
    }, "Filtrar por tipo"));

    let demora;
    const campo = el("input", {
      id: "buscarEmpresa", type: "search", autocomplete: "off", placeholder: "Nombre, NIF, correo o ciudad", maxlength: 80,
      oninput: () => {
        Object.assign(busqueda, { q: campo.value.trim(), pagina: 1 });
        clearTimeout(demora);
        demora = setTimeout(buscar, 350);
      },
    });
    campo.value = busqueda.q;
    const estado = el("select", { id: "situacionEmpresa", onchange: () => { Object.assign(busqueda, { situacion: estado.value, pagina: 1 }); buscar(); } },
      ...[["", "Todas"], ...Object.entries(SITUACION).map(([clave, [, nombre]]) => [clave, nombre])].map(([clave, nombre]) => el("option", { value: clave, selected: clave === busqueda.situacion }, nombre)));
    pintarFiltros();
    await buscar();
    return el("div", { class: "home" },
      el("div", { class: "nave-search admin-search" },
        el("div", { class: "form-field" }, el("label", { for: "buscarEmpresa" }, "Buscar"), campo),
        el("div", { class: "form-field" }, el("label", { for: "situacionEmpresa" }, "Situación"), estado)),
      filtros, caja);
  };

  const empresas = { titulo: "Empresas", suelta: true, vista: (id) => (id ? fichaEmpresa(encodeURIComponent(id)) : buscador()) };

  // ---------- Conflictos ----------

  const DECIDIDO = { liberacion: "Liberar al transportista", reembolso: "Devolver al dueño de carga", reparto: "Repartir" };
  const METODOS = { talon: "talón o pagaré", talon_pagare: "talón o pagaré", efectivo: "efectivo", transferencia: "transferencia", transferencia_bancaria: "transferencia" };

  const decidir = (conflicto) => {
    const { pago, cargador, transportista, decision_a_medias: previa } = conflicto;
    const error = cajaError();
    const ways = [
      ["liberacion", pago.con_stripe
        ? transportista.nombre + " cobra " + euros(pago.transportista) + "."
        : "El pago queda como hecho y la carga, como entregada."],
      ["reembolso", pago.con_stripe
        ? cargador.nombre + " recibe lo que pagó, menos lo que Stripe no reintegra."
        : "El pago y la carga quedan cancelados."],
      pago.con_stripe && ["reparto", "Decidís cuánto cobra el transportista. El resto vuelve al dueño de carga, menos lo que cobra Stripe."],
    ].filter(Boolean);
    const importe = el("input", { id: "importeReparto", type: "number", min: "0.01", max: pago.transportista - 0.01, step: "0.01", inputmode: "decimal" });
    const cajaImporte = el("div", { class: "form-field admin-amount", hidden: true }, el("label", { for: "importeReparto" }, "Cuánto cobra el transportista (€)"), importe, el("span", { class: "muted" }, "Menos de " + euros(pago.transportista)));
    const motivo = el("textarea", { id: "motivoConflicto", rows: 4, maxlength: 1000 });
    const elegido = () => (formulario.querySelector('[name="decision"]:checked') || {}).value;
    const enviar = el("button", { type: "submit", class: "btn btn-primary" }, "Resolver el conflicto");
    const formulario = el("form", {
      class: "home", novalidate: true,
      onchange: () => { cajaImporte.hidden = elegido() !== "reparto"; },
      onsubmit: (event) => {
        event.preventDefault();
        const decision = elegido();
        const parte = Number(importe.value);
        if (!decision) return error.mostrar("Elegí qué hacer con el pago.");
        if (decision === "reparto" && !(parte > 0 && parte < pago.transportista)) {
          error.mostrar("Escribí cuánto cobra el transportista: más de 0 y menos de " + euros(pago.transportista) + ".");
          return importe.focus();
        }
        if (!motivo.value.trim()) {
          error.mostrar("Escribí el motivo de la decisión.");
          return motivo.focus();
        }
        error.mostrar("");
        if (!window.confirm(DECIDIDO[decision] + (decision === "reparto" ? " (" + euros(parte) + " para el transportista)" : "") + ". " + (pago.con_stripe ? "Mueve el dinero en Stripe y no se puede deshacer." : "No se puede deshacer.") + " ¿Seguir?")) return undefined;
        return conBoton(enviar, "Resolviendo…", async () => {
          const hecho = await api("POST", "/disputas/" + conflicto.id + "/resolver", {
            decision, comentario_admin: motivo.value.trim(), ...(decision === "reparto" && { importe_transportista: parte }),
          });
          const importes = hecho.importe_transportista === undefined ? ""
            : " Transportista: " + euros(hecho.importe_transportista) + ". Dueño de carga: " + euros(hecho.importe_devuelto || 0) + ".";
          const cambio = new Promise((listo) => window.addEventListener("hashchange", listo, { once: true }));
          if (window.location.hash === "#conflictos") await admin.recargar();
          else { window.location.replace("#conflictos"); await cambio; }
          avisar("Conflicto de la carga " + conflicto.carga.id + " resuelto." + importes);
          admin.actualizarCuentas();
        }).catch((fallo) => error.mostrar(fallo.message));
      },
    },
      previa && el("p", { class: "metric-missing" }, "Quedó una decisión a medias: " + DECIDIDO[previa.decision].toLowerCase() + (previa.importe_transportista ? ", " + euros(previa.importe_transportista) + " para el transportista" : "") + ". Repetila para terminarla."),
      el("fieldset", { class: "admin-ways" }, el("legend", {}, "Qué hacer con el pago"),
        ...ways.map(([clave, nota]) => el("label", { class: "pick-option" },
          el("input", { type: "radio", name: "decision", value: clave, checked: Boolean(previa) && previa.decision === clave }),
          el("span", {}, el("strong", {}, DECIDIDO[clave]), el("span", { class: "muted" }, nota))))),
      cajaImporte,
      el("div", { class: "form-field" }, el("label", { for: "motivoConflicto" }, "Motivo, queda en el registro"), motivo),
      el("p", { class: "muted" }, pago.con_stripe ? "Mueve el dinero en Stripe y no se puede deshacer." : "Este pago no pasó por Stripe: TracPremium no mueve dinero, solo deja asentada la decisión."),
      error.nodo,
      el("div", {}, enviar));
    if (previa && previa.decision === "reparto") {
      importe.value = previa.importe_transportista;
      cajaImporte.hidden = false;
    }
    return tarjeta("Decisión", formulario);
  };

  const escribirles = (conflicto) => {
    const error = cajaError();
    const texto = el("textarea", { id: "preguntaConflicto", rows: 2, maxlength: 2000 });
    const enviar = el("button", { type: "submit", class: "btn btn-outline" }, "Enviar a los dos");
    return el("form", {
      class: "home", novalidate: true,
      onsubmit: (event) => {
        event.preventDefault();
        if (!texto.value.trim()) {
          error.mostrar("Escribí la pregunta.");
          return texto.focus();
        }
        error.mostrar("");
        return conBoton(enviar, "Enviando…", async () => {
          await api("POST", "/admin/panel/conflictos/" + conflicto.id + "/mensajes", { texto: texto.value.trim() });
          await admin.recargar();
          avisar("Mensaje enviado a las dos partes.");
        }).catch((fallo) => error.mostrar(fallo.message));
      },
    },
      el("div", { class: "form-field" }, el("label", { for: "preguntaConflicto" }, "Preguntarles algo"), texto),
      el("p", { class: "muted" }, "Lo leen los dos, igual que sus respuestas."),
      error.nodo, el("div", {}, enviar));
  };

  const detalleConflicto = async (id) => {
    const { conflicto } = await api("GET", "/admin/panel/conflictos/" + id);
    const { carga, pago, archivos } = conflicto;
    const laOtra = conflicto.abierto_por === "cargador" ? "transportista" : "cargador";
    const otra = conflicto[laOtra];
    const contesto = conflicto.mensajes.some(({ autor }) => autor === laOtra);
    const [error, errorHilo] = [cajaError(), cajaError()];
    const asunto = "Conflicto de la carga " + carga.id + ", " + carga.origen + " a " + carga.destino;
    const abierto = ["abierta", "en_revision"].includes(conflicto.estado);
    const retenido = !pago.con_stripe
      ? "Se acordó pagar por " + (METODOS[pago.metodo] || "fuera de Stripe") + ": TracPremium no tiene el dinero."
      : pago.retenido ? "Lo retiene Stripe hasta que decidas." : "El pago ya no está retenido en Stripe.";
    const parte = (rol, persona) => [rol, persona.nombre || persona.email];
    return el("div", { class: "admin-detail" },
      el("a", { class: "btn btn-outline admin-back", href: "#conflictos" }, "Volver a la lista"),
      el("section", { class: "panel-card nave-card" },
        el("div", {}, el("h2", {}, "Carga " + carga.id + ": " + conflicto.motivo), el("p", { class: "muted" }, carga.origen + " a " + carga.destino + (carga.urgente ? ", urgente" : "") + ". " + espera(conflicto.creada_en) + ".")),
        datos([
          parte("Dueño de carga", conflicto.cargador), parte("Transportista", conflicto.transportista),
          ["Pagado por la carga", euros(pago.cobrado)],
          ["Comisión de TracPremium", pago.comision > 0 && euros(pago.comision)],
          ["Para el transportista", pago.con_stripe && euros(pago.transportista)],
          ["Pagado el", pago.pagada_en && dia(pago.pagada_en)],
        ]),
        el("p", { class: pago.con_stripe && !pago.retenido ? "is-warn" : "" }, retenido)),
      tarjeta("Lo que dijo cada parte",
        window.TracPremiumConflicto(admin).hilo(conflicto, "tracpremium", errorHilo.mostrar), errorHilo.nodo,
        !contesto && abierto && el("p", { class: "is-warn" }, (otra.nombre || otra.email) + " todavía no contestó."),
        abierto && escribirles(conflicto),
        el("div", { class: "panel-row-actions" },
          otra.email && el("a", { class: "btn btn-outline", href: "mailto:" + encodeURIComponent(otra.email) + "?subject=" + encodeURIComponent(asunto) }, "Escribirle a " + (otra.nombre || otra.email)),
          otra.telefono && el("a", { class: "btn btn-outline", href: "tel:" + otra.telefono.replace(/[^\d+]/g, "") }, "Llamar al " + otra.telefono))),
      tarjeta("Albarán y fotos",
        archivos.length ? el("div", {}, ...archivos.map((archivo) => el("div", { class: "panel-row" },
          el("div", { class: "panel-row-main" }, el("strong", {}, /albaran|pod/.test(archivo.tipo) ? "Albarán" : "Archivo del viaje"), el("span", { class: "muted" }, "Cargado el " + momento(archivo.subido_en))),
          el("div", { class: "panel-row-actions" }, button("Ver", () => { error.mostrar(""); verArchivo(archivo, error.mostrar); }))))) : el("p", {}, "No hay ningún archivo cargado."),
        error.nodo),
      abierto ? decidir(conflicto) : tarjeta("Decisión", el("p", {}, "Este conflicto ya está resuelto.")));
  };

  const conflictos = {
    titulo: "Conflictos",
    bajada: "Viajes con un problema sin resolver. El pago espera tu decisión.",
    suelta: true,
    vista: async (subpagina) => {
      const { conflictos: lista } = await admin.traerResumen();
      if (!lista) throw new Error("No pudimos leer los conflictos. Intentá nuevamente.");
      const id = subpagina || (lista[0] && lista[0].id);
      if (!id) return vacio("No hay conflictos abiertos.");
      return el("div", { class: "admin-split" + (subpagina ? " is-open" : "") },
        el("nav", { class: "admin-cases", "aria-label": "Conflictos" }, ...lista.map((uno) => el("a", { class: "pick-option", href: "#conflictos/" + uno.id, "aria-current": String(uno.id) === String(id) && "true" },
          el("strong", {}, "Carga " + uno.id_carga), el("span", { class: "muted" }, uno.motivo), el("span", { class: "muted" }, espera(uno.desde))))),
        await detalleConflicto(encodeURIComponent(id)));
    },
  };

  return { empresas, conflictos };
};
