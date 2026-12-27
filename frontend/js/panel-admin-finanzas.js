// Finanzas y Seguridad del panel de administración.
window.TracPremiumAdminFinanzas = (admin) => {
  const { el, button, api, euros, numero, avisar, conBoton, fecha, cuantos, ROL, dia, momento, espera, tarjeta, vacio, enlace, datos, cajaError, elegir, pedirTexto, ventana, cerrarVentana, marcarVentana, ESTADO_RETIRO } = admin;

  // ---------- Retiros ----------

  const ESTADOS = {
    pendiente: ["is-warn", "Pedido"], revision: ["is-warn", "En revisión"], aprobado: ["is-warn", "Aprobado, falta pagar"],
    pagado: ["is-good", "Pagado"], completado: ["is-good", "Pagado"], rechazado: ["is-bad", "Rechazado"],
  };
  const sinPagar = (retiro) => Object.hasOwn(ESTADO_RETIRO, retiro.estado);
  let verTodos = false;

  const verCuenta = (retiro) => async () => {
    const { cuenta } = await api("GET", "/admin/panel/retiros/" + retiro.id + "/cuenta");
    ventana("Cuenta para la transferencia", retiro.quien + ", " + euros(retiro.monto), datos([
      ["Titular", cuenta.titular], ["Banco", cuenta.banco], ["IBAN", cuenta.iban], ["BIC", cuenta.bic], ["Concepto", "Retiro " + retiro.id],
    ]), el("p", { class: "muted" }, "Queda anotado en el registro que viste esta cuenta."));
  };

  const filaRetiro = (retiro) => {
    const { quien } = retiro;
    const [clase, estado] = ESTADOS[retiro.estado] || ["muted", retiro.estado];
    const cambiar = (accion, observacion) => api("POST", "/admin/payouts/" + retiro.id + "/" + accion, { observacion });
    const listo = (texto) => async () => { await admin.recargar(); avisar(texto); admin.actualizarCuentas(); };
    const con = (boton) => { boton.setAttribute("aria-label", boton.textContent + ": retiro de " + quien); return boton; };
    const aprobar = button("Aprobar", () => {
      if (!window.confirm("¿Aprobar el retiro de " + quien + " por " + euros(retiro.monto) + "?")) return;
      conBoton(aprobar, "Aprobando…", async () => {
        await cambiar("approve");
        await listo("Retiro de " + quien + " aprobado. Falta hacer la transferencia.")();
      }).catch((error) => avisar(error.message));
    }, "btn-primary");
    const rechazar = button("Rechazar", () => pedirTexto({
      titulo: "Rechazar retiro", bajada: quien + ", " + euros(retiro.monto), etiqueta: "Motivo", boton: "Rechazar retiro", peligro: true,
      enviar: (motivo) => cambiar("reject", motivo), hecho: listo("Retiro de " + quien + " rechazado."),
    }), "btn-danger");
    const cuenta = button("Ver la cuenta", () => conBoton(cuenta, "Abriendo…", verCuenta(retiro)).catch((error) => avisar(error.message)));
    const pagar = button("Marcar pagado", () => pedirTexto({
      titulo: "Marcar como pagado", bajada: quien + ", " + euros(retiro.monto), etiqueta: "Número de la transferencia", corto: true, boton: "Marcar como pagado",
      enviar: (referencia) => cambiar("paid", "Transferencia " + referencia), hecho: listo("Retiro de " + quien + " marcado como pagado."),
    }), "btn-primary");
    return el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, quien),
        el("span", { class: "signal muted" }, [retiro.titular, retiro.banco, retiro.iban_masked].filter(Boolean).join(", ")),
        el("span", { class: "signal muted" }, "Pedido el " + dia(retiro.solicitado_en)),
        retiro.observacion && el("span", { class: "signal muted" }, retiro.observacion)),
      el("strong", { class: "admin-money" }, euros(retiro.monto)),
      el("span", { class: "admin-wait " + clase }, estado),
      el("div", { class: "panel-row-actions" },
        ["pendiente", "revision"].includes(retiro.estado) && con(aprobar),
        retiro.estado === "aprobado" && con(cuenta),
        retiro.estado === "aprobado" && con(pagar),
        sinPagar(retiro) && con(rechazar)));
  };

  const tarjetaRetiros = (retiros) => {
    const caja = tarjeta("Retiros");
    const pintar = () => {
      const visibles = verTodos ? retiros : retiros.filter(sinPagar);
      const opciones = elegir([["", "Por resolver"], ["todos", "Todos"]], verTodos ? "todos" : "", (clave) => {
        verTodos = clave === "todos";
        pintar();
        caja.querySelector('[aria-pressed="true"]').focus();
      }, "Retiros que se ven");
      caja.replaceChildren(el("h2", {}, "Retiros"), opciones,
        visibles.length ? el("div", {}, ...visibles.map(filaRetiro)) : el("p", {}, verTodos ? "Todavía nadie pidió un retiro." : "No hay retiros por resolver."));
    };
    pintar();
    return caja;
  };

  // ---------- Suscripciones ----------

  const PRECIOS = [["transportista", "Transportista"], ["carga", "Dueño de carga"], ["nave", "Dueño de nave"]];

  const cambiarPrecios = (finanzas) => {
    const error = cajaError();
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Guardar precios");
    const formulario = el("form", {
      novalidate: true, oninput: () => marcarVentana(true),
      onsubmit: (event) => {
        event.preventDefault();
        const precios = Object.fromEntries(PRECIOS.map(([clave]) => [clave, Number(formulario.elements[clave].value)]));
        const malo = PRECIOS.find(([clave]) => !(precios[clave] >= 0 && precios[clave] <= 999) || formulario.elements[clave].value === "");
        if (malo) {
          error.mostrar(malo[1] + ": poné un precio entre 0 y 999 €.");
          formulario.elements[malo[0]].focus();
          return;
        }
        error.mostrar("");
        conBoton(guardar, "Guardando…", async () => {
          // Sin este dato el servidor decide solo si empieza a cobrar: se manda como estaba.
          await api("PUT", "/admin/finance/config", { precios, monetizacion_activa: Boolean(finanzas.monetizacion_activa) });
          marcarVentana(false);
          cerrarVentana();
          await admin.recargar();
          avisar("Precios guardados. Cambialos también en Google Play.");
        }).catch((fallo) => error.mostrar(fallo.message));
      },
    },
      el("div", { class: "dialog-grid" }, ...PRECIOS.map(([clave, nombre]) => {
        const campo = el("input", { id: "precio-" + clave, name: clave, type: "number", min: 0, max: 999, step: "0.01", inputmode: "decimal" });
        campo.value = finanzas.precios[clave];
        return el("div", { class: "form-field is-third" }, el("label", { for: "precio-" + clave }, nombre + " (€ al mes)"), campo);
      })),
      el("p", { class: "muted" }, "Es el precio que muestran la web y la app. Lo que se cobra sale de Google Play: hay que cambiarlo también ahí. Los tramos de las flotas no se cambian desde acá."),
      error.nodo, el("div", { class: "dialog-actions" }, guardar));
    ventana("Cambiar precios", "Suscripción de cada mes, con IVA incluido.", formulario);
  };

  const finanzas = {
    titulo: "Finanzas",
    suelta: true,
    vista: async () => {
      const [resumen, estado, suscriptores, retiros, comisiones] = await Promise.all([
        admin.traerResumen(), api("GET", "/admin/finance/stats"), api("GET", "/admin/finance/subscribers"), api("GET", "/admin/payouts"), api("GET", "/admin/panel/comisiones"),
      ]);
      const lista = retiros.data.map((retiro) => ({ ...retiro, quien: [retiro.nombre, retiro.apellido].filter(Boolean).join(" ") || retiro.contacto_usuario }));
      const debe = lista.filter(sinPagar);
      const porRol = (claves) => claves.reduce((suma, clave) => suma + Number(estado.suscriptores_por_rol[clave] || 0), 0);
      const activos = {
        transportista: porRol(["transportista"]), carga: porRol(["generador", "carga", "dueno_carga"]), nave: porRol(["dueno_nave", "nave"]),
      };
      const total = PRECIOS.reduce((suma, [clave]) => suma + activos[clave] * Number(estado.precios[clave]), 0);
      const dato = (titulo, valor, nota) => el("section", { class: "panel-card metric" }, el("h2", {}, titulo), el("strong", {}, valor), el("p", { class: "muted" }, nota));
      const partes = [
        comisiones.stripe.cantidad && euros(comisiones.stripe.total) + " de " + cuantos(comisiones.stripe.cantidad, "pago", "pagos") + " por Stripe",
        comisiones.depositos.cantidad && euros(comisiones.depositos.total) + " de " + cuantos(comisiones.depositos.cantidad, "depósito", "depósitos"),
      ].filter(Boolean);
      return el("div", { class: "home" },
        el("div", { class: "metric-tiles" },
          dato("Suscripciones", euros(total), "Estimado al mes, por la cantidad de suscripciones activas y su precio."),
          dato("Comisiones del mes", euros(comisiones.stripe.total + comisiones.depositos.total), partes.length ? partes.join(" y ") + "." : "Todavía no hubo ninguna este mes."),
          dato("Retiros por pagar", euros(debe.reduce((suma, retiro) => suma + Number(retiro.monto), 0)), debe.length ? "En " + cuantos(debe.length, "retiro", "retiros") + "." : "No hay retiros por resolver.")),
        resumen.depositos ? admin.tarjetaDepositos(resumen.depositos) : el("p", { class: "metric-missing", role: "alert" }, "No pudimos leer los depósitos de las cargas urgentes."),
        tarjetaRetiros(lista),
        el("section", { class: "panel-card nave-card" },
          el("div", { class: "nave-card-head" }, el("h2", {}, "Suscripciones"), button("Cambiar precios", () => cambiarPrecios(estado))),
          el("p", { class: "muted" }, estado.monetizacion_activa
            ? "El cobro está activo."
            : "Todavía no se cobra: empieza al llegar a " + numero(estado.meta_usuarios) + " usuarios. Hoy hay " + numero(estado.usuarios_actuales) + "."),
          el("div", {}, ...PRECIOS.map(([clave, nombre]) => el("div", { class: "panel-row" },
            el("div", { class: "panel-row-main" }, el("strong", {}, nombre), el("span", { class: "muted" }, euros(estado.precios[clave]) + " al mes")),
            el("span", { class: "admin-wait" }, cuantos(activos[clave], "suscripción", "suscripciones"))))),
          suscriptores.count > 0 && el("p", { class: "muted" }, "Para ver hasta cuándo la tiene cada empresa, buscala en Empresas.")));
    },
  };

  // ---------- Seguridad ----------

  const TIPOS = { descripcion_falsa: "Descripción falsa", foto_inapropiada: "Foto inapropiada", fraude: "Fraude", spam: "Publicidad", contenido_ofensivo: "Contenido ofensivo" };
  const legible = (texto) => {
    const limpio = String(texto || "").replaceAll("_", " ").trim();
    return TIPOS[texto] || limpio.charAt(0).toUpperCase() + limpio.slice(1);
  };

  // Una tarjeta con botones que la sacan de la lista.
  const fichaResoluble = ({ tipo, titulo, notas, extra, acciones }) => {
    const error = cajaError();
    const botones = acciones.map(({ texto, clase, confirmar, abrir, enviar, hecho }) => {
      const boton = button(texto, () => {
        if (abrir) {
          abrir();
          return;
        }
        if (confirmar && !window.confirm(confirmar)) return;
        error.mostrar("");
        conBoton(boton, "Guardando…", async () => {
          await enviar();
          await admin.recargar();
          avisar(hecho);
          admin.actualizarCuentas();
        }).catch((fallo) => error.mostrar(fallo.message));
      }, clase);
      boton.setAttribute("aria-label", texto + ": " + titulo);
      return boton;
    });
    return el("section", { class: "panel-card nave-card" },
      el("div", { class: "nave-card-head" }, el("h2", {}, titulo), el("span", { class: "badge is-on" }, tipo)),
      ...notas.filter(Boolean).map((nota, indice) => el("p", { class: indice ? "muted" : "" }, nota)),
      error.nodo, el("div", { class: "panel-row-actions" }, ...botones, extra));
  };
  const enTarjetas = (lista, armar, nada) => (lista.length ? el("div", { class: "nave-cards" }, ...lista.map(armar)) : vacio(nada));

  // Qué se puede hacer depende de cómo está hoy la publicación.
  const SITUACION = {
    publicada: "",
    en_viaje: "Esta carga ya tiene transportista y no se puede quitar. Si hace falta, bloqueá la cuenta.",
    quitada: "La publicación ya no se ve.",
  };
  const denuncias = async () => {
    const { denuncias: lista } = await api("GET", "/admin/panel/denuncias");
    const resolver = (denuncia, accion) => () => api("POST", "/admin/content/resolver", { id: denuncia.id, accion });
    const quitar = (denuncia) => () => pedirTexto({
      titulo: "Quitar la publicación", bajada: denuncia.publicacion.titulo, etiqueta: "Motivo, lo recibe quien la publicó", boton: "Quitar publicación", peligro: true,
      aviso: [
        denuncia.publicacion.tipo === "nave" ? "Deja de verse hasta que el dueño la corrija y la vuelvas a aprobar. Sus reservas siguen en pie." : "La carga se cancela y las ofertas pendientes se rechazan.",
        denuncia.publicacion.comision_recibida && "Ya recibiste " + euros(denuncia.publicacion.comision_recibida) + " de comisión por esta carga: la devolución se hace a mano.",
      ].filter(Boolean).join(" "),
      enviar: (motivo) => api("POST", "/admin/panel/denuncias/" + denuncia.id + "/quitar", { motivo }),
      hecho: async ({ titulo, denuncias: cerradas }) => {
        await admin.recargar();
        avisar(titulo + " ya no se ve." + (cerradas > 1 ? " Quedaron resueltas sus " + cerradas + " denuncias." : ""));
        admin.actualizarCuentas();
      },
    });
    return enTarjetas(lista, (denuncia) => {
      const situacion = denuncia.publicacion && denuncia.publicacion.situacion;
      return fichaResoluble({
        tipo: legible(denuncia.tipo_reporte), titulo: denuncia.titulo_contenido || legible(denuncia.tipo_contenido),
        notas: [denuncia.motivo || "Sin detalle.",
          "Publicó " + (denuncia.autor_nombre || "una cuenta sin nombre") + ". Lo denunció " + (denuncia.reportado_por_nombre || "un usuario") + " el " + dia(denuncia.creado_en) + ".",
          situacion ? SITUACION[situacion] : "No encontramos la publicación."],
        acciones: [
          situacion === "publicada" && { texto: "Quitar publicación", clase: "btn-danger", abrir: quitar(denuncia) },
          situacion !== "publicada" && { texto: "Marcar resuelta", clase: "btn-primary", enviar: resolver(denuncia, "resolver"), hecho: "Denuncia resuelta." },
          { texto: "Descartar", enviar: resolver(denuncia, "ignorar"), hecho: "Denuncia descartada." },
        ].filter(Boolean),
        extra: denuncia.autor_id && enlace("Ver la empresa", "empresas/" + denuncia.autor_id),
      });
    }, "No hay denuncias por revisar.");
  };

  const bloqueadas = async () => {
    const { empresas, total } = await api("GET", "/admin/panel/empresas?situacion=bloqueada");
    if (!total) return vacio("No hay cuentas bloqueadas.");
    return el("div", { class: "home" },
      el("div", { class: "panel-card" }, ...empresas.map((empresa) => {
        const ver = enlace("Ver", "empresas/" + empresa.id);
        ver.setAttribute("aria-label", "Ver " + empresa.nombre);
        return el("div", { class: "panel-row" },
          el("div", { class: "panel-row-main" }, el("strong", {}, empresa.nombre), el("span", { class: "muted" }, [ROL[empresa.rol], empresa.nif].filter(Boolean).join(", "))),
          el("div", { class: "panel-row-actions" }, ver));
      })),
      total > empresas.length && el("p", { class: "muted" }, "Se ven " + empresas.length + " de " + total + ". Buscá las demás en Empresas."));
  };

  const LUGARES = { tiendas: "Tienda", clientes: "Cliente", areas: "Área de servicio", rutas: "Ruta" };
  const cooperativo = async () => {
    const [aportes, avisos] = await Promise.all([api("GET", "/admin/lugares/pendientes"), api("GET", "/admin/lugares/reportes?estado=pendiente")]);
    const mapa = (lugar) => lugar.lat && lugar.lng && el("a", { class: "btn btn-outline", target: "_blank", rel: "noopener noreferrer", href: "https://www.openstreetmap.org/?mlat=" + Number(lugar.lat) + "&mlon=" + Number(lugar.lng) + "#map=16/" + Number(lugar.lat) + "/" + Number(lugar.lng) }, "Ver en el mapa");
    // De los avisos, solo los que son sobre un lugar se cierran desde acá.
    const sobreLugares = avisos.data.filter((aviso) => aviso.ultimo_reporte_id);
    const resolver = (lugar, accion) => () => api("POST", "/admin/lugares/resolver", { id: lugar.id, accion });
    const cerrar = (aviso, estado) => () => api("PATCH", "/admin/lugares/reportes/" + aviso.ultimo_reporte_id + "/estado", { estado });
    return enTarjetas([...aportes.data.map((lugar) => ({ lugar })), ...sobreLugares.map((aviso) => ({ aviso }))], ({ lugar, aviso }) => (lugar
      ? fichaResoluble({
        tipo: LUGARES[lugar.tipo] || "Lugar", titulo: lugar.nombre, extra: mapa(lugar),
        notas: [lugar.descripcion || lugar.direccion || "Sin descripción.", lugar.descripcion && lugar.direccion, "Lo cargó " + ((lugar.autor && lugar.autor.nombre) || "un usuario") + " el " + dia(lugar.creado_en) + "."],
        acciones: [
          { texto: "Publicar", clase: "btn-primary", enviar: resolver(lugar, "aprobar"), hecho: "Aporte publicado en TracCooperativo." },
          { texto: "Rechazar", clase: "btn-danger", confirmar: "¿Rechazar «" + lugar.nombre + "»?", enviar: resolver(lugar, "rechazar"), hecho: "Aporte rechazado." },
        ],
      })
      : fichaResoluble({
        tipo: "Aviso de error", titulo: aviso.nombre, extra: mapa(aviso),
        notas: [aviso.descripcion || legible(aviso.motivo) || "Sin detalle.", "Lo avisó " + ((aviso.autor && aviso.autor.nombre) || "un usuario") + " el " + dia(aviso.creado_en) + (aviso.reportes_count > 1 ? ". Hay " + aviso.reportes_count + " avisos sobre este lugar" : "") + "."],
        acciones: [
          { texto: "Marcar resuelto", clase: "btn-primary", enviar: cerrar(aviso, "resuelto"), hecho: "Aviso resuelto." },
          { texto: "Descartar", enviar: cerrar(aviso, "descartado"), hecho: "Aviso descartado." },
        ],
      })), "No hay aportes ni avisos por revisar.");
  };

  const registro = async () => {
    const traer = (antes) => api("GET", "/admin/panel/decisiones" + (antes ? "?antes=" + antes : ""));
    const { decisiones } = await traer();
    if (!decisiones.length) return vacio("Todavía no hay decisiones anotadas.");
    const lista = admin.listaDecisiones(decisiones, true);
    let ultima = decisiones.at(-1).id;
    const error = cajaError();
    const mas = button("Ver más", () => conBoton(mas, "Cargando…", async () => {
      const { decisiones: otras } = await traer(ultima);
      lista.append(...admin.listaDecisiones(otras, true).children);
      if (otras.length) ultima = otras.at(-1).id;
      mas.hidden = otras.length < 50;
    }).catch((fallo) => error.mostrar(fallo.message)));
    mas.hidden = decisiones.length < 50;
    return tarjeta("Decisiones", lista, error.nodo, mas);
  };

  const APARTADOS = { denuncias: ["Denuncias", denuncias], bloqueadas: ["Cuentas bloqueadas", bloqueadas], cooperativo: ["TracCooperativo", cooperativo], registro: ["Registro", registro] };
  const seguridad = {
    titulo: "Seguridad",
    suelta: true,
    vista: async (subpagina) => {
      const clave = Object.hasOwn(APARTADOS, subpagina || "") ? subpagina : "denuncias";
      return el("div", { class: "home" },
        elegir(Object.entries(APARTADOS).map(([nombre, [titulo]]) => [nombre, titulo]), clave, (otra) => { window.location.hash = "seguridad/" + otra; }, "Apartados"),
        await APARTADOS[clave][1]());
    },
  };

  return { finanzas, seguridad };
};
