// DeCA y eCMR de un viaje: emitir, ver, descargar, imprimir y mandárselo al chofer.
// Los emite TracDeCA con la cuenta del transportista; acá se piden y se muestran.
window.TracPremiumDocumentos = (panel) => {
  const { el, button, api, unir, conBoton } = panel;
  const PATH = "/transportista/viajes";
  const NOMBRES = { DECA: "DeCA", ECMR: "eCMR" };
  const PENDIENTES = ["sin_emitir", "desactualizado", "anulado"];

  const ESTADOS = {
    sin_emitir: ["Sin emitir", "is-alert"],
    desactualizado: ["El viaje cambió", "is-alert"],
    sobrante: ["Ya no va", "is-alert"],
    anulado: ["Anulado", "is-alert"],
    borrador: ["Falta firmar", "is-on"],
    en_transito: ["En tránsito", "is-on"],
    entregado: ["Entregado", ""],
    rechazado: ["Rechazado", "is-alert"],
    cerrado: ["Cerrado", ""],
    finalizado: ["Finalizado", ""],
  };

  const dia = (iso) => iso.split("-").reverse().join("/");
  const plural = (n, tipo) => (n === 1 ? "el " + NOMBRES[tipo] : "los " + n + " " + NOMBRES[tipo]);
  const pendientes = (viaje) => viaje.documentos.filter((doc) => PENDIENTES.includes(doc.estado));
  // Lo que falta para poder salir: también un eCMR sin firmar.
  const sinListo = (viaje) => viaje.documentos.filter((doc) => PENDIENTES.concat("borrador").includes(doc.estado));

  const resumen = (viaje) => {
    const tipo = NOMBRES[viaje.tipo_documento];
    const faltan = pendientes(viaje);
    if (viaje.documentos.some((doc) => doc.estado === "desactualizado")) return [tipo + ": el viaje cambió, hay que actualizarlo", "is-bad"];
    if (viaje.documentos.some((doc) => doc.estado === "sobrante")) return ["Hay un documento que ya no corresponde", "is-bad"];
    if (faltan.length) return [tipo + (viaje.estado === "terminado" ? " no emitido" : " sin emitir"), viaje.estado === "en_curso" ? "is-bad" : "muted"];
    if (viaje.documentos.some((doc) => doc.estado === "borrador")) return [tipo + ": falta completarlo y firmarlo", "is-warn"];
    return [viaje.documentos.map((doc) => doc.numero).filter(Boolean).join(", "), "muted"];
  };

  // ---------- Archivo ----------

  const bajar = async (viaje, doc) => URL.createObjectURL(
    await panel.archivo("/api" + PATH + "/" + viaje.ref + "/documentos/" + doc.id + "/pdf"));

  const descargar = async (viaje, doc) => {
    const url = await bajar(viaje, doc);
    el("a", { href: url, download: doc.numero + ".pdf" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const imprimir = async (viaje, doc) => {
    const url = await bajar(viaje, doc);
    const marco = el("iframe", { class: "print-frame", title: "Impresión de " + doc.numero, src: url });
    await new Promise((listo, fallo) => {
      const sinImprimir = () => fallo(new Error("Tu navegador no deja imprimir desde acá. Abrilo con Ver e imprimilo desde ahí."));
      // Hay navegadores que en vez de mostrar el PDF lo bajan, y entonces nunca carga.
      setTimeout(sinImprimir, 15000);
      marco.addEventListener("load", () => {
        try {
          marco.contentWindow.focus();
          marco.contentWindow.print();
          listo();
        } catch {
          sinImprimir();
        }
      });
      // Dentro de la ventana: con una abierta, lo que queda afuera no recibe el foco.
      document.getElementById("dialog").append(marco);
    });
    setTimeout(() => { marco.remove(); URL.revokeObjectURL(url); }, 5 * 60000);
  };

  const enlaceWhatsApp = (viaje, doc) => {
    const texto = "DeCA " + doc.numero + " del viaje a " + doc.destinos.join(", ") + ". Abrilo antes de salir y guardalo en el celular: " + doc.url_conductor;
    const telefono = ((viaje.chofer && viaje.chofer.telefono) || "").replace(/\D/g, "").replace(/^00/, "");
    // Un número español guardado sin prefijo.
    const destino = /^[67]\d{8}$/.test(telefono) ? "34" + telefono : telefono;
    return "https://wa.me/" + destino + "?text=" + encodeURIComponent(texto);
  };

  // ---------- Ventana ----------

  const abrir = async (viaje, aviso = "") => {
    const { conexion } = await api("GET", PATH + "/tracdeca");
    if (conexion.conectada && viaje.documentos.some((doc) => doc.tipo === "ECMR" && doc.id)) {
      viaje.documentos = (await api("GET", PATH + "/" + viaje.ref + "/documentos")).documentos;
    }

    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (text) => {
      error.textContent = text;
      error.classList.toggle("is-visible", Boolean(text));
      if (text) error.scrollIntoView({ block: "nearest" });
    };
    const accion = (texto, enCurso, tarea, clase) => {
      const boton = button(texto, () => {
        mostrarError("");
        conBoton(boton, enCurso, tarea).catch((fallo) => mostrarError(fallo.message));
      }, clase);
      return boton;
    };
    const reabrir = async (mensaje) => {
      const viajes = await panel.recargar();
      const actual = (viajes || []).find((otro) => otro.ref === viaje.ref);
      if (actual) await abrir(actual, mensaje);
      else panel.cerrarVentana();
    };

    const fila = (doc) => {
      const [texto, clase] = ESTADOS[doc.estado] || ["Emitido", "is-on"];
      const nombre = unir(doc.numero || NOMBRES[doc.tipo], doc.titulo);
      const acciones = el("div", { class: "panel-row-actions" });
      const agregar = (control, que) => {
        control.setAttribute("aria-label", que + " " + nombre);
        acciones.append(control);
      };
      if (doc.con_pdf) {
        agregar(button("Ver", () => { mostrarError(""); panel.verArchivo({ url: "/api" + PATH + "/" + viaje.ref + "/documentos/" + doc.id + "/pdf", nombre: doc.numero + ".pdf" }, mostrarError); }), "Ver");
        agregar(accion("Descargar", "Descargando…", () => descargar(viaje, doc)), "Descargar");
        const boton = accion("Imprimir", "Preparando…", () => imprimir(viaje, doc));
        boton.classList.add("only-desktop");
        agregar(boton, "Imprimir");
      }
      if (doc.url_conductor && !["sobrante", "desactualizado"].includes(doc.estado) && viaje.estado !== "terminado") {
        agregar(el("a", { class: "btn btn-outline", href: enlaceWhatsApp(viaje, doc), target: "_blank", rel: "noopener" }, "Enviar al chofer"), "Enviar al chofer por WhatsApp");
      }
      if (doc.url_panel) {
        agregar(el("a", { class: "btn " + (doc.estado === "borrador" ? "btn-primary" : "btn-outline"), href: doc.url_panel, target: "_blank", rel: "noopener" },
          doc.estado === "borrador" ? "Completar y firmar" : "Abrir en TracDeCA"), "Abrir en TracDeCA");
      }
      const nota = {
        sin_emitir: doc.falta,
        desactualizado: doc.falta || "Tiene datos anteriores del viaje. Actualizalo y pasale el nuevo al chofer.",
        sobrante: "El viaje ya no lleva esta carga. No se lo des al chofer; sigue guardado en TracDeCA.",
        borrador: "En TracDeCA, completá el domicilio del destinatario y hacé firmar al remitente. Recién ahí es un documento.",
      }[doc.estado];
      return el("div", { class: "panel-row" },
        el("div", { class: "panel-row-main" },
          el("strong", {}, nombre),
          el("span", { class: "muted" }, unir(doc.dia && "Carga " + dia(doc.dia), doc.destinos.length && "a " + doc.destinos.join(", "))),
          nota && el("p", { class: doc.estado === "borrador" ? "is-warn" : "is-bad" }, nota)),
        el("span", { class: "badge " + clase }, texto),
        acciones.children.length > 0 && acciones);
    };

    const conectar = () => {
      if (!conexion.disponible) return el("p", { class: "muted" }, "La emisión de DeCA y eCMR desde acá todavía no está activada.");
      const clave = el("input", { id: "tdcKey", type: "password", autocomplete: "off", spellcheck: "false", placeholder: "tdc_…" });
      const guardar = el("button", { type: "submit", class: "btn btn-primary" }, "Conectar");
      return el("form", {
        class: "connect",
        novalidate: true,
        onsubmit: (event) => {
          event.preventDefault();
          if (guardar.disabled) return;
          mostrarError("");
          conBoton(guardar, "Conectando…", async () => {
            const respuesta = await api("PUT", PATH + "/tracdeca", { clave: clave.value.trim() });
            await reabrir("Conectado con " + respuesta.conexion.razon_social + ".");
          }).catch((fallo) => mostrarError(fallo.message));
        },
      },
      el("strong", {}, "Conectá tu cuenta de TracDeCA"),
      el("p", { class: "muted" }, "En TracDeCA, entrá en Mi cuenta, creá una clave en \"Conectar con TracPremium\" y pegala acá. Se hace una sola vez."),
      el("div", { class: "form-field" }, el("label", { for: "tdcKey" }, "Clave"), clave), guardar);
    };

    const faltan = pendientes(viaje);
    const nuevos = faltan.every((doc) => doc.estado !== "desactualizado");
    const emitir = conexion.conectada && faltan.length > 0 && viaje.estado !== "terminado"
      && accion((viaje.tipo_documento === "ECMR" ? "Preparar " : nuevos ? "Emitir " : "Actualizar ") + plural(faltan.length, viaje.tipo_documento),
        "Emitiendo…", async () => {
          await api("POST", PATH + "/" + viaje.ref + "/documentos");
          await reabrir(viaje.tipo_documento === "ECMR" ? "Listo para completar y firmar en TracDeCA." : "Listo. Ya se puede descargar.");
        }, "btn-primary");
    if (emitir && faltan.some((doc) => doc.falta)) emitir.disabled = true;

    const desconectar = conexion.conectada && accion("Desconectar", "Desconectando…", async () => {
      if (!window.confirm("¿Desconectar TracDeCA? Los documentos emitidos siguen ahí, pero desde acá no los vas a poder ver.")) return;
      await api("DELETE", PATH + "/tracdeca");
      await reabrir("TracDeCA desconectado.");
    });

    panel.ventana("Documentos del viaje", panel.recorrido(viaje),
      aviso && el("p", { class: "dialog-ok", role: "status" }, aviso),
      viaje.estado === "en_curso" && viaje.tipo_documento === "DECA" && faltan.length > 0
        && el("p", { class: "is-bad" }, "El camión ya salió sin su DeCA. Tiene que llevarlo desde el inicio del transporte: emitilo y mandáselo al chofer ahora."),
      error,
      ...viaje.documentos.map(fila),
      conexion.conectada ? el("div", { class: "dialog-actions" }, emitir) : conectar(),
      conexion.conectada && el("p", { class: "connect-note muted" },
        "Se emiten con " + conexion.razon_social + " (" + conexion.nif + ") en TracDeCA.", desconectar));
  };

  return { abrir, resumen, sinListo };
};
