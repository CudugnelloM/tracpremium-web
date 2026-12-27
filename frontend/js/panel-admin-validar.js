// Validaciones del panel de administración: cuentas, naves, choferes y vehículos con sus documentos.
window.TracPremiumAdminValidar = (admin) => {
  const { el, button, api, avisar, conBoton, cuantos, ROL, dia, espera, tarjeta, vacio, enlace, datos, cajaError, pedirTexto, archivo } = admin;

  const ESTADOS = {
    pendiente_revision: ["is-warn", "Sin revisar"], aprobado: ["is-good", "Aprobado"], rechazado: ["is-bad", "Rechazado"],
    vencido: ["is-bad", "Vencido"], faltante: ["is-bad", "No lo cargó"], no_aplica: ["muted", "No hace falta"],
  };
  const COSA = { nave_registrada: "la nave", chofer_flota: "al chofer", vehiculo: "el vehículo" };
  const deNave = (doc) => doc.tabla_origen === "documentos_nave";
  const cosa = (caso) => COSA[caso.tipo] || "la cuenta";
  // Lo que traba la aprobación y no se arregla revisando documentos.
  const TRABAS = {
    EMAIL_NOT_VERIFIED: "Todavía no confirmó su correo.",
    GENERATOR_TYPE_MISSING: "Le falta indicar qué tipo de dueño de carga es.",
  };

  // Al salir de un documento se libera el archivo que estaba en memoria.
  let archivoAbierto = null;
  const soltar = () => {
    if (archivoAbierto) URL.revokeObjectURL(archivoAbierto);
    archivoAbierto = null;
  };

  const visor = (doc) => {
    const marco = el("div", { class: "admin-viewer", tabindex: 0, role: "region", "aria-label": doc.label }, el("p", { class: "muted" }, "Abriendo…"));
    const barra = el("div", { class: "admin-tools" });
    const propio = {}; // si mientras baja se elige otro documento, este ya no se muestra
    visor.actual = propio;
    soltar();

    const mostrar = (url, tipo) => {
      const pestana = el("a", { class: "btn btn-outline", href: url, target: "_blank", rel: "noopener" }, "Abrir en otra pestaña");
      if (tipo === "application/pdf") {
        marco.replaceChildren(el("iframe", { src: url, title: doc.label }));
        barra.replaceChildren(pestana);
        return;
      }
      if (!/^image\//.test(tipo)) {
        marco.replaceChildren(el("p", {}, "Este archivo no se puede ver acá."));
        barra.replaceChildren(pestana);
        return;
      }
      const imagen = el("img", { src: url, alt: doc.label, onerror: () => marco.replaceChildren(el("p", {}, "No pudimos mostrar la imagen.")) });
      let tamano = 1;
      let giro = 0;
      const aplicar = () => {
        imagen.style.transform = "scale(" + tamano + ") rotate(" + giro + "deg)";
        imagen.style.transformOrigin = tamano > 1 && giro % 360 === 0 ? "0 0" : "center"; // ampliada, se recorre desde la esquina
        medida.textContent = Math.round(tamano * 100) + " %";
      };
      const medida = el("span", { class: "muted", role: "status" }, "100 %");
      const cambiar = (paso) => { tamano = Math.min(Math.max(tamano + paso, 0.5), 4); aplicar(); };
      const con = (boton, nombre) => { boton.setAttribute("aria-label", nombre); return boton; };
      marco.replaceChildren(imagen);
      barra.replaceChildren(
        con(button("−", () => cambiar(-0.5)), "Achicar"), medida, con(button("+", () => cambiar(0.5)), "Ampliar"),
        button("Girar", () => { giro += 90; aplicar(); }), pestana);
    };

    if (/^https?:/.test(doc.url_preview)) {
      mostrar(doc.url_preview, doc.is_pdf ? "application/pdf" : "image/*");
    } else {
      archivo(doc.url_preview).then((blob) => {
        if (visor.actual !== propio || !marco.isConnected) return;
        archivoAbierto = URL.createObjectURL(blob);
        mostrar(archivoAbierto, blob.type);
      }).catch((error) => marco.replaceChildren(el("p", { role: "alert" }, error.message)));
    }
    return el("div", { class: "home" }, marco, barra);
  };

  // ---------- Un caso ----------

  const detalle = (caso) => {
    const caja = el("div", { class: "admin-detail" });
    const obligatorios = caso.documentos.filter((doc) => doc.required);
    const siguiente = () => caso.documentos.findIndex((doc) => doc.present && doc.estado === "pendiente_revision");
    let elegido = Math.max(siguiente(), 0);

    const terminar = async (texto) => {
      if (window.location.hash === "#validaciones") await admin.recargar();
      else {
        // Cambiar de pantalla borra el aviso: se pone después.
        const cambio = new Promise((listo) => window.addEventListener("hashchange", listo, { once: true }));
        window.location.replace("#validaciones");
        await cambio;
      }
      avisar(texto);
      admin.actualizarCuentas();
    };

    const revisar = (doc) => {
      const error = cajaError();
      const ruta = (deNave(doc) ? "/admin/naves/" + caso.id : "/admin") + "/documentos/" + doc.id;
      const anotar = (estado, comentario) => {
        doc.estado = estado;
        doc.comentario_rechazo = comentario;
        const otro = siguiente();
        if (otro >= 0) elegido = otro;
        pintar();
        caja.querySelector("[data-documento]").focus();
        admin.actualizarCuentas();
      };
      const pedir = (opciones, enviar, hecho) => () => pedirTexto({
        ...opciones,
        bajada: caso.nombre + ", " + doc.label,
        etiqueta: "Motivo, lo recibe la empresa",
        enviar: (motivo) => enviar(motivo).then(() => motivo),
        hecho: (motivo) => { anotar("rechazado", motivo); avisar(doc.label + ": " + hecho); },
      });
      const aprobar = button("Aprobar documento", () => {
        error.mostrar("");
        conBoton(aprobar, "Aprobando…", async () => {
          await api("PATCH", ruta + "/aprobar");
          anotar("aprobado", null);
        }).catch((fallo) => error.mostrar(fallo.message));
      }, "btn-primary");
      const corregir = button("Pedir corrección", pedir({ titulo: "Pedir corrección", boton: "Pedir corrección" }, (motivo) => (deNave(doc)
        ? api("POST", "/admin/panel/documentos-nave/" + doc.id + "/correccion", { motivo })
        : api("PATCH", ruta + "/solicitar-correccion", { motivo })), "corrección pedida."));
      const rechazar = button("Rechazar", pedir({ titulo: "Rechazar documento", boton: "Rechazar documento", peligro: true }, (motivo) => api("PATCH", ruta + "/rechazar", { motivo }), "documento rechazado."), "btn-danger");
      return el("div", { class: "home" }, error.nodo, el("div", { class: "panel-row-actions" }, aprobar, corregir, rechazar));
    };

    // El caso sigue abierto: alcanza con devolver el documento a la lista de este caso.
    const reabrir = (doc) => button("Volver a revisar", () => admin.reabrir({
      id: doc.id, nave: deNave(doc), nombre: doc.label, de: caso.nombre,
      hecho: () => {
        doc.estado = "pendiente_revision";
        pintar();
        caja.querySelector("[data-documento]").focus();
        avisar(doc.label + ": otra vez en revisión.");
        admin.actualizarCuentas();
      },
    }));

    const panelDocumento = (doc) => {
      const [clase, estado] = ESTADOS[doc.estado] || ["muted", doc.estado];
      const conArchivo = doc.present && doc.url_preview;
      return el("section", { class: "panel-card nave-card" },
        el("div", { class: "nave-card-head" },
          el("h2", { tabindex: -1, "data-documento": true }, doc.label),
          doc.id && el("span", { class: clase }, estado)),
        datos([
          ["Cargado", doc.fecha_subida && dia(doc.fecha_subida)],
          ["Vence", doc.fecha_vencimiento && dia(doc.fecha_vencimiento)],
          ["Motivo del rechazo", doc.comentario_rechazo],
        ]),
        conArchivo && doc.id && doc.estado === "aprobado" && !deNave(doc) ? el("p", { class: "muted" }, "Al aprobarlo se cierra, para cuidar los datos de la persona. Si lo aprobaste por error, volvé a revisarlo.")
          : conArchivo ? visor(doc) : el("p", {}, doc.required ? "La empresa todavía no cargó este documento." : "No lo cargó. Es opcional."),
        conArchivo && !doc.id && el("p", { class: "muted" }, "Este archivo no se aprueba por separado: vale con aprobar " + cosa(caso) + "."),
        doc.id && doc.present && doc.estado === "pendiente_revision" && revisar(doc),
        doc.id && doc.present && doc.estado === "aprobado" && el("div", { class: "panel-row-actions" }, reabrir(doc)));
    };

    const decision = () => {
      const error = cajaError();
      const pendientes = obligatorios.filter((doc) => doc.estado !== "aprobado" && doc.estado !== "no_aplica").length;
      const trabas = (caso.razones_revision || []).map((razon) => TRABAS[razon]).filter(Boolean);
      const sinArchivos = !caso.documentos.some((doc) => doc.present);
      const aprobar = button("Aprobar " + cosa(caso), () => {
        if (sinArchivos && !window.confirm(caso.nombre + " no tiene ningún documento cargado. ¿Aprobar igual?")) return;
        error.mostrar("");
        conBoton(aprobar, "Aprobando…", async () => {
          await api("POST", "/admin/aprobar", { id: caso.id, tipo: caso.tipo });
          await terminar(caso.nombre + ": aprobaste " + cosa(caso) + ".");
        }).catch((fallo) => error.mostrar(fallo.message));
      }, "btn-primary");
      aprobar.disabled = pendientes > 0 || trabas.length > 0;
      const rechazar = button("Rechazar " + cosa(caso), () => pedirTexto({
        titulo: "Rechazar " + cosa(caso), bajada: caso.nombre, etiqueta: "Motivo, lo recibe la empresa", boton: "Rechazar " + cosa(caso), peligro: true,
        enviar: (motivo) => api("POST", "/admin/rechazar", { id: caso.id, tipo: caso.tipo, motivo }),
        hecho: () => terminar(caso.nombre + ": rechazaste " + cosa(caso) + "."),
      }), "btn-danger");
      const corregir = caso.tipo === "nave_registrada" && button("Pedir corrección", () => admin.pedirCorreccion({
        id: caso.id, nombre: caso.nombre, hecho: () => terminar("Le pedimos al dueño que corrija " + caso.nombre + "."),
      }));
      return tarjeta("Decisión",
        caso.corregir && el("p", { class: "is-warn" }, "Le pediste una corrección: " + caso.corregir + ". Vuelve a la lista cuando el dueño guarde la ficha."),
        el("p", {}, pendientes ? "Falta aprobar " + cuantos(pendientes, "documento obligatorio", "documentos obligatorios") + "."
          : sinArchivos ? "No hay documentos cargados." : "No quedan documentos obligatorios por aprobar."),
        ...trabas.map((texto) => el("p", { class: "is-warn" }, texto)),
        error.nodo,
        el("div", { class: "panel-row-actions" }, aprobar, corregir, rechazar));
    };

    const pintar = () => {
      const lugar = [caso.direccion, caso.ciudad].filter(Boolean).join(", ");
      const cabecera = el("section", { class: "panel-card nave-card" },
        el("div", {}, el("h2", {}, caso.nombre), el("p", { class: "muted" }, [caso.que, espera(caso.creado_en)].filter(Boolean).join(". "))),
        datos([
          ["NIF o documento", caso.dni],
          ["Dueño", caso.propietario_nombre],
          // En los vehículos la API manda el nombre del dueño en el campo del correo.
          [caso.tipo === "vehiculo" ? "Dueño" : "Correo", caso.tipo === "vehiculo" ? String(caso.email || "").replace(/^[^:]*:\s*/, "") : caso.email],
          ["Teléfono", caso.telefono],
          ["Persona", { fisica: "Física", juridica: "Jurídica" }[caso.tipo_persona]],
          ["Dirección", lugar],
        ]),
        el("div", { class: "panel-row-actions" },
          caso.lat && caso.lng && el("a", { class: "btn btn-outline", target: "_blank", rel: "noopener noreferrer", href: "https://www.openstreetmap.org/?mlat=" + Number(caso.lat) + "&mlon=" + Number(caso.lng) + "#map=17/" + Number(caso.lat) + "/" + Number(caso.lng) }, "Ver en el mapa"),
          (caso.propietario_id || (ROL[caso.rol] && caso.tipo !== "nave_registrada")) && enlace("Ver la empresa", "empresas/" + (caso.propietario_id || caso.id))));
      const botones = caso.documentos.map((doc, indice) => {
        const [clase, estado] = doc.id || !doc.present ? ESTADOS[doc.estado] || ["muted", doc.estado] : ["muted", "Se aprueba junto con la ficha"];
        return el("button", {
          type: "button", class: "pick-option", "aria-pressed": String(indice === elegido),
          onclick: () => { elegido = indice; pintar(); caja.querySelector("[data-documento]").focus(); },
        }, el("strong", {}, doc.label), el("span", { class: clase }, estado), !doc.required && doc.id && el("span", { class: "muted" }, "Opcional"));
      });
      caja.replaceChildren(
        el("a", { class: "btn btn-outline admin-back", href: "#validaciones" }, "Volver a la lista"),
        cabecera,
        ...(caso.documentos.length ? [el("div", { class: "admin-docs", role: "group", "aria-label": "Documentos" }, ...botones), panelDocumento(caso.documentos[elegido])] : []),
        decision());
    };
    pintar();
    return caja;
  };

  // ---------- La lista ----------

  const validaciones = {
    titulo: "Validaciones",
    bajada: "Cuentas, naves, choferes y vehículos que esperan tu aprobación.",
    suelta: true,
    vista: async (subpagina) => {
      const casos = await admin.traerCasos();
      if (!casos.length) return vacio("No hay nada para validar.");
      const listos = casos.filter((caso) => caso.atender);
      const esperan = casos.filter((caso) => !caso.atender);
      const caso = casos.find((uno) => uno.clave === subpagina) || (subpagina ? null : listos[0] || esperan[0]);
      const opcion = (uno) => el("a", { class: "pick-option", href: "#validaciones/" + uno.clave, "aria-current": caso === uno && "true" },
        el("strong", {}, uno.nombre),
        el("span", { class: "muted" }, uno.que),
        el("span", { class: "muted" }, [uno.sinRevisar && cuantos(uno.sinRevisar, "documento sin revisar", "documentos sin revisar"), espera(uno.creado_en)].filter(Boolean).join(". ")));
      const grupo = (titulo, nota, lista) => lista.length > 0 && el("div", { class: "admin-cases" }, el("h2", {}, titulo + " (" + lista.length + ")"), nota && el("p", { class: "muted" }, nota), ...lista.map(opcion));
      return el("div", { class: "admin-split" + (subpagina ? " is-open" : "") },
        el("nav", { class: "admin-cases", "aria-label": "Casos" },
          grupo("Para revisar", "", listos),
          grupo("Esperan a la empresa", "Les faltan documentos o correcciones.", esperan)),
        caso ? detalle(caso) : el("div", { class: "admin-detail" }, el("a", { class: "btn btn-outline admin-back", href: "#validaciones" }, "Volver a la lista"), vacio("Este caso ya está resuelto.")));
    },
  };

  return { validaciones };
};
