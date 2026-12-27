// Panel de administración: Inicio y lo que comparten las demás secciones.
window.TracPremiumAdmin = (utiles) => {
  const { el, button, api, unir, euros, avisar, conBoton, ventana, cerrarVentana, marcarVentana, encabezar, recargar } = utiles;

  const cuantos = (cantidad, uno, muchos) => cantidad + " " + (cantidad === 1 ? uno : muchos);
  const ROL = { transportista: "Transportista", generador: "Dueño de carga", dueno_nave: "Dueño de nave" };
  const enEspana = (iso, opciones) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", ...opciones }).format(new Date(iso));
  const dia = (iso) => enEspana(iso, { day: "numeric", month: "short", year: "numeric" });
  const momento = (iso) => enEspana(iso, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const diasDesde = (iso) => {
    const fecha = (valor) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(valor));
    return Math.max(Math.round((fecha(new Date()) - fecha(new Date(iso))) / 86400000), 0);
  };
  const espera = (iso) => {
    if (!iso) return "";
    const dias = diasDesde(iso);
    if (dias === 0) return "Llegó hoy";
    return dias === 1 ? "Espera desde ayer" : "Espera hace " + dias + " días";
  };

  const tarjeta = (titulo, ...contenido) => el("section", { class: "panel-card nave-card" }, titulo && el("h2", {}, titulo), ...contenido);
  const vacio = (texto) => el("div", { class: "panel-card" }, el("div", { class: "panel-empty" }, el("p", {}, texto)));
  const enlace = (texto, ir, clase = "btn-outline") => el("a", { class: "btn " + clase, href: "#" + ir }, texto);
  const datos = (filas) => el("dl", { class: "facts" }, ...filas.filter(([, valor]) => valor).map(([nombre, valor]) => el("div", {}, el("dt", {}, nombre), el("dd", {}, valor))));
  const cajaError = () => {
    const nodo = el("p", { class: "form-error", role: "alert" });
    const mostrar = (texto) => {
      nodo.textContent = texto;
      nodo.classList.toggle("is-visible", Boolean(texto));
    };
    return { nodo, mostrar };
  };

  // Filtros que se eligen dentro de la misma pantalla.
  const elegir = (opciones, actual, alElegir, etiqueta) => el("div", { class: "panel-filters", role: "group", "aria-label": etiqueta },
    ...opciones.map(([clave, nombre]) => {
      const boton = button(nombre, () => alElegir(clave));
      boton.setAttribute("aria-pressed", String(clave === actual));
      return boton;
    }));

  // Una ventana con un solo texto obligatorio: motivos, pedidos y números de transferencia.
  const pedirTexto = ({ titulo, bajada, aviso, etiqueta, corto, largo = 500, opciones, boton, peligro, enviar, hecho }) => {
    const error = cajaError();
    const campo = corto
      ? el("input", { id: "adminTexto", maxlength: 100, autocomplete: "off" })
      : el("textarea", { id: "adminTexto", rows: 4, maxlength: largo });
    const elegido = opciones && el("select", { id: "adminOpcion" }, ...opciones.map(([clave, nombre]) => el("option", { value: clave }, nombre)));
    const mandar = el("button", { type: "submit", class: "btn is-last " + (peligro ? "btn-danger" : "btn-primary") }, boton);
    const formulario = el("form", {
      novalidate: true,
      oninput: () => marcarVentana(Boolean(campo.value.trim())),
      onsubmit: (event) => {
        event.preventDefault();
        const valor = campo.value.trim();
        if (!valor) {
          error.mostrar(corto ? "Completá este dato." : "Escribí el motivo.");
          campo.focus();
          return;
        }
        error.mostrar("");
        conBoton(mandar, "Enviando…", async () => {
          const respuesta = await enviar(valor, elegido && elegido.value);
          marcarVentana(false);
          cerrarVentana();
          await hecho(respuesta);
        }).catch((fallo) => error.mostrar(fallo.message));
      },
    },
      aviso && el("p", {}, aviso),
      elegido && el("div", { class: "form-field" }, el("label", { for: "adminOpcion" }, "Documento"), elegido),
      el("div", { class: "form-field" }, el("label", { for: "adminTexto" }, etiqueta), campo),
      error.nodo,
      el("div", { class: "dialog-actions" }, mandar));
    ventana(titulo, bajada, formulario);
    (elegido || campo).focus();
  };

  // Un documento ya aprobado, por si se aprobó por error.
  const reabrir = ({ id, nave, nombre, de, aviso, hecho }) => pedirTexto({
    titulo: "Volver a revisar", bajada: de + ", " + nombre, aviso, etiqueta: "Motivo, queda en el registro", boton: "Volver a revisar",
    enviar: (motivo) => api("POST", "/admin/panel/documentos" + (nave ? "-nave" : "") + "/" + id + "/reabrir", { motivo }),
    hecho,
  });
  const pedirCorreccion = ({ id, nombre, aviso, hecho }) => pedirTexto({
    titulo: "Pedir corrección", bajada: nombre, aviso, largo: 250, etiqueta: "Qué hay que corregir, lo recibe el dueño", boton: "Pedir corrección",
    enviar: (motivo) => api("POST", "/admin/panel/naves/" + id + "/correccion", { motivo }),
    hecho,
  });

  // ---------- Lo pendiente ----------

  // Un caso se puede atender si hay algo cargado sin revisar o si ya no falta nada para aprobarlo.
  const armarCasos = (pendientes) => {
    const NOMBRES = {
      generador: "Cuenta de dueño de carga", transportista: "Cuenta de transportista", nave: "Cuenta de dueño de nave",
      nave_registrada: "Nave", chofer_flota: "Chofer", vehiculo: "Vehículo",
    };
    const FOTOS = {
      chofer_flota: [["foto_perfil_url", "Foto del chofer"], ["foto_licencia_frente_url", "Licencia, frente"], ["foto_licencia_dorso_url", "Licencia, dorso"]],
      vehiculo: [["foto_seguro_url", "Seguro"], ["foto_tarjeta_transporte_url", "Tarjeta de transporte"], ["foto_autorizacion_chofer_url", "Autorización del chofer"]],
    };
    const TIPOS = { generadores: "generador", transportistas: "transportista", naves: "nave", naves_registradas: "nave_registrada", choferes: "chofer_flota", vehiculos: "vehiculo" };
    return Object.entries(TIPOS).flatMap(([lista, porDefecto]) => (pendientes[lista] || []).map((caso) => {
      const tipo = caso.tipo || porDefecto;
      // Choferes y vehículos llegan con sus fotos sueltas: se miran, pero se aprueban con la ficha entera.
      const documentos = caso.documentos && caso.documentos.length
        ? caso.documentos
        : (FOTOS[tipo] || []).filter(([campo]) => caso[campo]).map(([campo, label]) => ({ id: null, label, present: true, estado: "aprobado", url_preview: caso[campo] }));
      const obligatorios = documentos.filter((doc) => doc.required);
      const sinRevisar = documentos.filter((doc) => doc.present && doc.estado === "pendiente_revision").length;
      const faltan = obligatorios.filter((doc) => !doc.present || ["rechazado", "vencido", "faltante"].includes(doc.estado)).length;
      const nada = !documentos.some((doc) => doc.present);
      const corregir = tipo === "nave_registrada" && caso.comentario_validacion; // ya se le pidió: le toca al dueño
      return { ...caso, tipo, clave: tipo + "-" + caso.id, que: NOMBRES[tipo] || "Cuenta", documentos, sinRevisar, faltan, corregir, atender: !nada && !corregir && (sinRevisar > 0 || faltan === 0) };
    })).sort((a, b) => (a.creado_en || "9").localeCompare(b.creado_en || "9"));
  };

  const contar = (seccion, cantidad) => {
    const nodo = document.querySelector('[data-cuenta="' + seccion + '"]');
    nodo.hidden = !cantidad;
    nodo.replaceChildren(String(cantidad || ""), el("span", { class: "sr-only" }, " por resolver"));
    const abierta = document.querySelector('.panel-tabs [aria-current="page"]');
    if (abierta) abierta.scrollIntoView({ block: "nearest", inline: "nearest" }); // el número corre las pestañas en el celular
  };

  const traerCasos = async () => {
    const casos = armarCasos(await api("GET", "/admin/pendientes"));
    contar("validaciones", casos.filter((caso) => caso.atender).length);
    return casos;
  };

  const traerResumen = async () => {
    const resumen = await api("GET", "/admin/panel/resumen");
    const largo = (lista) => (lista ? lista.length : 0);
    contar("conflictos", largo(resumen.conflictos));
    contar("finanzas", largo(resumen.retiros) + largo(resumen.depositos));
    contar("seguridad", (resumen.denuncias || 0) + (resumen.aportes || 0) + (resumen.errores_lugares || 0));
    return resumen;
  };
  // Después de resolver algo solo cambian los números: si no se pueden leer, quedan los de antes.
  const actualizarCuentas = () => Promise.all([traerResumen(), traerCasos()]).catch(() => {});

  // ---------- Depósitos de cargas urgentes ----------

  const filaDeposito = (deposito) => {
    const confirmar = button("Ya llegó", () => {
      const aviso = "¿Ya viste en el banco " + euros(deposito.comision) + " con el concepto «" + deposito.concepto + "»? La carga se publica y se avisa a los transportistas.";
      if (!window.confirm(aviso)) return;
      conBoton(confirmar, "Publicando…", async () => {
        await api("POST", "/admin/comisiones/" + deposito.id + "/recibida");
        avisar(deposito.concepto + " publicada. Le avisamos a " + deposito.dueno.empresa + ".");
        await recargar();
        actualizarCuentas();
      }).catch((error) => avisar(error.message));
    }, "btn-primary");
    confirmar.setAttribute("aria-label", "Ya llegó el depósito de " + deposito.concepto);
    return el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, deposito.dueno.empresa || deposito.dueno.email),
        el("span", { class: "signal muted" }, "Concepto: " + deposito.concepto + ", " + deposito.origen + " a " + deposito.destino),
        deposito.fecha_retiro && el("span", { class: "signal muted" }, "Se carga el " + momento(deposito.fecha_retiro))),
      el("strong", { class: "admin-money" }, euros(deposito.comision)),
      el("span", { class: "admin-wait muted" }, espera(deposito.creada_en)),
      el("div", { class: "panel-row-actions" }, confirmar));
  };
  const tarjetaDepositos = (depositos) => tarjeta("Depósitos de cargas urgentes",
    el("p", { class: "muted" }, "La carga queda oculta hasta que confirmes que la comisión llegó a la cuenta de TracPremium."),
    depositos.length
      ? el("div", {}, ...depositos.map(filaDeposito))
      : el("p", {}, "Ninguna carga está esperando su depósito."));

  // ---------- Registro ----------

  const ACCIONES = {
    BLOQUEAR: "Bloqueó la cuenta", DESBLOQUEAR: "Desbloqueó la cuenta", SOLICITAR_DOCUMENTACION: "Pidió documentación",
    VER_CUENTA_BANCARIA: "Vio la cuenta bancaria de un retiro",
    CONFIG_FINANCE: "Cambió los precios", confirmar_comision_urgente: "Confirmó un depósito",
    APROBAR_RETIRO: "Aprobó un retiro", RECHAZAR_RETIRO: "Rechazó un retiro", PAGAR_RETIRO: "Pagó un retiro",
    APROBAR_APORTE: "Publicó un aporte", RECHAZAR_APORTE: "Rechazó un aporte", CAMBIAR_ESTADO_REPORTE_COOP: "Revisó un aviso de TracCooperativo",
    REMOTE_CONFIG_UPDATE: "Cambió la configuración de la app", DOCUMENTO_FECHAS_ACTUALIZADAS: "Cambió las fechas de un documento",
    RESOLVER_REPORTE_CONTENIDO: "Resolvió una denuncia", IGNORAR_REPORTE_CONTENIDO: "Descartó una denuncia",
    DOCUMENTO_ACCESO_DISPUTA_OTORGADO: "Abrió un documento de un conflicto",
  };
  const contarDecision = ({ accion, target_id: id, detalle, cuenta }) => {
    const que = detalle.tipo === "nave_registrada" ? "la nave" : /veh[ií]culo/i.test(detalle.texto || "") ? "el vehículo" : "la cuenta";
    if (accion === "APROBAR") return "Aprobó " + que;
    if (accion === "RECHAZAR") return "Rechazó " + que;
    if (accion === "DOCUMENTO_REVISADO" || accion === "DOCUMENTO_NAVE_REVISADO") {
      const hecho = {
        APROBADO: "Aprobó un documento", RECHAZADO: "Rechazó un documento", REQUIERE_ACTUALIZACION: "Pidió corregir un documento", EN_REVISION: "Volvió a revisar un documento",
      }[String(detalle.nextState).toUpperCase()] || "Revisó un documento";
      return hecho + (accion === "DOCUMENTO_NAVE_REVISADO" ? " de una nave" : "");
    }
    if (accion === "RESOLVER_CONFLICTO") {
      const hecho = { liberacion: "Liberó el pago", reembolso: "Devolvió el pago", reparto: "Repartió el pago" }[detalle.decision] || "Resolvió el conflicto";
      return hecho + " de la carga " + detalle.cargaId;
    }
    if (accion === "PEDIR_CORRECCION_NAVE") return "Pidió corregir la nave " + detalle.nombre;
    if (accion === "QUITAR_PUBLICACION") return "Quitó la publicación: " + detalle.titulo;
    if (accion === "confirmar_comision_urgente") return ACCIONES[accion] + " de la carga " + id;
    return ACCIONES[accion] || accion.toLowerCase().replaceAll("_", " ");
  };
  const filaDecision = (decision, conAdmin) => {
    const { detalle } = decision;
    const motivo = detalle.motivo || detalle.observacion || detalle.comentarioRechazo || (decision.accion === "BLOQUEAR" && detalle.texto);
    return el("li", {},
      el("span", {}, el("strong", {}, contarDecision(decision)), decision.cuenta && ": " + decision.cuenta, motivo && el("span", { class: "signal muted" }, motivo)),
      el("span", { class: "muted" }, unir(conAdmin && decision.admin, momento(decision.fecha))));
  };
  const listaDecisiones = (decisiones, conAdmin = false) => el("ul", { class: "nave-log" }, ...decisiones.map((decision) => filaDecision(decision, conAdmin)));

  // ---------- Inicio ----------

  const PARTES = {
    conflictos: "los conflictos", retiros: "los retiros", depositos: "los depósitos", denuncias: "las denuncias",
    aportes: "los aportes de TracCooperativo", errores_lugares: "los avisos de TracCooperativo", decisiones: "las últimas decisiones",
  };
  const ESTADO_RETIRO = { pendiente: "pedido", revision: "en revisión", aprobado: "aprobado, falta pagarlo" };

  const inicio = {
    titulo: "Inicio",
    suelta: true,
    vista: async () => {
      const [resumen, todos] = await Promise.all([traerResumen(), traerCasos()]);
      const casos = todos.filter((caso) => caso.atender);
      const conflictos = resumen.conflictos || [];
      const retiros = resumen.retiros || [];
      const depositos = resumen.depositos || [];
      const coop = (resumen.aportes || 0) + (resumen.errores_lugares || 0);
      const total = casos.length + conflictos.length + retiros.length + depositos.length + (resumen.denuncias || 0) + coop;
      const ilegibles = resumen.sin_leer.map((parte) => PARTES[parte] || parte);
      encabezar({
        titulo: total ? "Hay " + cuantos(total, "cosa", "cosas") + " para resolver" : ilegibles.length ? "Inicio" : "No queda nada pendiente",
        bajada: "",
      });

      const cola = [
        ...casos.map((caso) => ({ desde: caso.creado_en, titulo: caso.nombre, nota: caso.que, accion: "Revisar", ir: "validaciones/" + caso.clave })),
        ...conflictos.map((uno) => ({ desde: uno.desde, titulo: "Conflicto de la carga " + uno.id_carga, nota: unir(uno.motivo, [uno.cargador, uno.transportista].filter(Boolean).join(" y ")), accion: "Resolver", ir: "conflictos/" + uno.id })),
        ...retiros.map((uno) => ({ desde: uno.desde, titulo: "Retiro de " + (uno.quien || "una cuenta sin nombre"), nota: unir(euros(uno.monto), ESTADO_RETIRO[uno.estado]), accion: "Ver retiro", ir: "finanzas" })),
      ].sort((a, b) => (a.desde || "9").localeCompare(b.desde || "9"));

      const contador = (nombre, cantidad, ir) => el("a", { class: "admin-sum", href: "#" + ir }, el("strong", {}, cantidad === null ? "?" : String(cantidad)), el("span", { class: "muted" }, nombre));
      const VISIBLES = 12;
      return el("div", { class: "home" },
        ilegibles.length > 0 && el("p", { class: "metric-missing", role: "alert" }, "No pudimos leer " + ilegibles.join(", ") + ". Puede haber algo pendiente que acá no se ve."),
        el("div", { class: "admin-sums" },
          contador("Validaciones", casos.length, "validaciones"),
          contador("Conflictos", resumen.conflictos && conflictos.length, "conflictos"),
          contador("Depósitos", resumen.depositos && depositos.length, "finanzas"),
          contador("Retiros", resumen.retiros && retiros.length, "finanzas"),
          contador("Denuncias", resumen.denuncias, "seguridad"),
          contador("TracCooperativo", resumen.aportes === null && resumen.errores_lugares === null ? null : coop, "seguridad/cooperativo")),
        depositos.length > 0 && tarjetaDepositos(depositos),
        tarjeta("Lo más antiguo primero", cola.length
          ? el("div", { class: "admin-queue" }, ...cola.slice(0, VISIBLES).map((fila) => {
            const ir = enlace(fila.accion, fila.ir, fila.accion === "Ver retiro" ? "btn-outline" : "btn-primary");
            ir.setAttribute("aria-label", fila.accion + ": " + fila.titulo);
            return el("div", { class: "panel-row" },
              el("div", { class: "panel-row-main" }, el("strong", {}, fila.titulo), el("span", { class: "muted" }, fila.nota)),
              el("span", { class: "admin-wait muted" }, espera(fila.desde)),
              el("div", { class: "panel-row-actions" }, ir));
          }), cola.length > VISIBLES && el("p", { class: "muted" }, "Y " + (cola.length - VISIBLES) + " más en sus secciones."))
          : el("p", {}, "No hay cuentas, conflictos ni retiros esperando.")),
        resumen.decisiones && tarjeta("Últimas decisiones", resumen.decisiones.length
          ? listaDecisiones(resumen.decisiones)
          : el("p", { class: "muted" }, "Todavía no hay decisiones anotadas."),
        resumen.decisiones.length > 0 && enlace("Ver el registro", "seguridad/registro")));
    },
  };

  const comun = {
    ...utiles, cuantos, ROL, dia, momento, espera, tarjeta, vacio, enlace, datos, cajaError, elegir, pedirTexto, reabrir, pedirCorreccion,
    traerCasos, traerResumen, actualizarCuentas, tarjetaDepositos, listaDecisiones, ESTADO_RETIRO,
  };
  // Los números de las pestañas se ven aunque se entre directo a otra sección.
  if (!["", "#inicio"].includes(window.location.hash)) actualizarCuentas();
  return { inicio, ...TracPremiumAdminValidar(comun), ...TracPremiumAdminEmpresas(comun), ...TracPremiumAdminFinanzas(comun) };
};
