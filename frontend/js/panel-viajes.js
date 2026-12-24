// Sección Viajes del panel. panel.js le pasa sus utilidades y recibe la definición de la sección.
window.TracPremiumViajes = (panel) => {
  const { el, button, api, unir, numero, paraBuscar, avisar, conBoton } = panel;
  const PATH = "/transportista/viajes";

  const RANURAS = { chofer: "Chofer", vehiculo: "Vehículo", remolque: "Remolque" };
  const DOCUMENTOS = { DECA: "DeCA", ECMR: "eCMR" };
  const CLASES_ADR = ["1", "2.1", "2.2", "2.3", "3", "4.1", "4.2", "4.3", "5.1", "5.2", "6.1", "6.2", "7", "8", "9"];

  // ---------- Textos ----------

  // Las fechas vienen en hora de España, sin zona: se leen y se escriben como UTC para no correrlas.
  const comoFecha = (iso, opciones) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opciones }).format(new Date(iso + ":00Z"));
  const dia = (iso) => comoFecha(iso, { day: "numeric", month: "short", year: "numeric" });
  const momento = (iso) => (iso ? dia(iso) + ", " + iso.slice(11, 16) : "sin fecha");
  const kilos = (kg) => numero(kg) + " kg";

  const periodo = (viaje) => {
    if (!viaje.inicio) return "Sin fecha";
    return viaje.inicio.slice(0, 10) === viaje.fin.slice(0, 10) ? dia(viaje.inicio) : dia(viaje.inicio) + " al " + dia(viaje.fin);
  };

  const { ciudad: enCiudad, deCarga, detalle: detalleLugar, enCarga } = TracPremiumTextoLugar;
  const recorrido = (viaje) => enCiudad(viaje.cargas[0], "origen") + " a " + enCiudad(viaje.cargas[viaje.cargas.length - 1], "destino");

  const estado = (viaje) => {
    if (viaje.estado === "en_curso") return ["En curso", "is-on"];
    if (viaje.estado === "terminado") return ["Terminado", ""];
    return viaje.falta.length ? ["Sin asignar", "is-alert"] : ["Asignado", ""];
  };

  const nombreRanura = (viaje, para) => (para === "remolque" ? viaje.remolque_posible || "Remolque" : RANURAS[para]);

  const textoAdr = ({ un, nombre, clase, grupo }) =>
    "Mercancía peligrosa" + (un ? ": UN " + un + ", " + nombre + ", clase " + clase + (grupo ? ", grupo " + grupo : "") : "");

  const documentos = window.TracPremiumDocumentos({ ...panel, recorrido });

  // ---------- Elegir de una lista (chofer, vehículo, cliente) ----------

  const elegir = ({ titulo, bajada, opciones, alElegir, vacio, extra }) => {
    const error = el("p", { class: "form-error", role: "alert" });
    const lista = el("div", { class: "pick-list" });
    const buscar = el("input", { type: "search", id: "pickSearch", autocomplete: "off" });
    const pintar = () => {
      const buscado = paraBuscar(buscar.value);
      const visibles = opciones.filter((opcion) => paraBuscar(opcion.nombre + opcion.detalle).includes(buscado));
      lista.replaceChildren(...visibles.map((opcion) => {
        const nota = opcion.motivo || opcion.aviso || opcion.nota || (opcion.elegido ? "Elegido ahora" : "");
        const boton = el("button", {
          type: "button",
          class: "pick-option",
          disabled: Boolean(opcion.motivo),
          onclick: () => conBoton(boton, "Guardando…", () => alElegir(opcion)).catch((fallo) => {
            pintar(); // conBoton dejó solo el texto del botón
            error.textContent = fallo.message;
            error.classList.add("is-visible");
          }),
        },
        el("strong", {}, opcion.nombre),
        opcion.detalle && el("span", { class: "muted" }, opcion.detalle),
        nota && el("span", { class: opcion.motivo ? "is-bad" : opcion.aviso ? "is-warn" : "muted" }, nota));
        if (!opcion.editar) return boton;
        const editar = button("Editar", opcion.editar);
        editar.setAttribute("aria-label", "Editar " + unir(opcion.nombre, opcion.detalle));
        return el("div", { class: "pick-row" }, boton, editar);
      }));
      if (!visibles.length) lista.append(el("p", { class: "muted" }, opciones.length ? "No hay resultados." : vacio));
    };
    buscar.addEventListener("input", pintar);
    pintar();
    panel.ventana(titulo, bajada,
      el("div", { class: "form-field" }, el("label", { for: "pickSearch" }, "Buscar"), buscar), error, lista, extra);
    buscar.focus();
  };

  const abrirAsignacion = async (viaje, para) => {
    const { opciones } = await api("GET", PATH + "/" + viaje.ref + "/opciones/" + para);
    const nombre = nombreRanura(viaje, para).toLowerCase();
    const guardar = async (id) => {
      const respuesta = await api("PUT", PATH + "/" + viaje.ref + "/asignacion", { [para]: id });
      panel.cerrarVentana();
      await panel.recargar();
      return respuesta.viaje;
    };
    const quitar = viaje[para] && button("Dejar sin " + nombre, () =>
      conBoton(quitar, "Guardando…", () => guardar(null)).catch((fallo) => avisar(fallo.message)), "btn-danger");
    elegir({
      titulo: "Elegir " + nombre,
      bajada: unir(recorrido(viaje), periodo(viaje), "hasta " + kilos(viaje.peso_maximo_kg) + " a la vez"),
      opciones: opciones.sort((a, b) => Boolean(a.motivo) - Boolean(b.motivo)),
      vacio: "Todavía no cargaste ninguno. Agregalo desde " + (para === "chofer" ? "Choferes" : "Vehículos") + ".",
      extra: quitar,
      alElegir: async (opcion) => {
        const nuevo = await guardar(opcion.id);
        // Una tractora sin semirremolque no puede salir: se pide a continuación.
        if (para === "vehiculo" && nuevo.falta.includes("remolque")) await abrirAsignacion(nuevo, "remolque");
      },
    });
  };

  // ---------- Lista ----------

  const accion = (texto, enCurso, tarea, clase) => {
    const boton = button(texto, () => conBoton(boton, enCurso, tarea).catch((fallo) => avisar(fallo.message)), clase);
    return boton;
  };

  const cambiarEstado = (viaje, ruta, mensaje) => async () => {
    await api("POST", PATH + "/" + viaje.ref + ruta);
    avisar(mensaje);
    await panel.recargar();
  };

  // Se avisa, pero no se traba: puede llevar el documento hecho por otra vía.
  const marcarSalida = (viaje) => async () => {
    const tipo = DOCUMENTOS[viaje.tipo_documento];
    if (documentos.sinListo(viaje).length && !window.confirm("Falta el " + tipo + " de este viaje y el camión tiene que llevarlo desde que sale. ¿Marcar la salida igual?")) return;
    await cambiarEstado(viaje, "/salida", "Viaje en curso.")();
  };

  const filaCarga = (carga) => el("li", {},
    el("div", {},
      el("strong", {}, carga.cliente.razon_social),
      carga.prioritaria && el("span", { class: "badge is-alert" }, "Prioritaria"),
      carga.adr && el("span", { class: "badge is-on" }, "ADR")),
    el("span", {}, enCiudad(carga, "origen") + " a " + enCiudad(carga, "destino")),
    el("span", { class: "muted" }, "Carga: " + momento(carga.carga_en) + " · Descarga: " + momento(carga.descarga_en)),
    el("span", { class: "muted" }, unir(carga.mercancia, carga.bultos && numero(carga.bultos) + " bultos", kilos(carga.peso_kg), carga.destinatario && "para " + carga.destinatario)),
    carga.adr && el("span", { class: "is-warn" }, textoAdr(carga.adr)));

  // Con varias cargas, cuál sube primero para que cada una quede a mano al llegar.
  const ordenDeCarga = (cargas) => {
    const orden = window.TracPremiumOrdenCarga(cargas);
    if (!orden) return null;
    const nombre = (carga) => carga.cliente.razon_social + (carga.destino ? " (" + carga.destino + ")" : "");
    const ultimo = orden.pasos.length - 1;
    const lugar = (indice) => orden.juntas && (indice === 0 ? "Al fondo" : indice === ultimo && "Junto a la puerta");
    return el("section", { class: "load-order" },
      el("h3", {}, "Orden de carga"),
      el("ol", {}, ...orden.pasos.map(({ carga, baja }, indice) => el("li", {},
        el("strong", {}, nombre(carga)),
        el("span", { class: "muted" }, unir(lugar(indice), "se descarga " + baja + ".ª, " + momento(carga.descarga_en)))))),
      orden.reordena && el("p", { class: "muted" }, "Las que se cargan el mismo día en el mismo lugar se ordenan por la descarga, aunque anotes otra hora de carga."),
      ...orden.tapan.map(({ encima, tapadas }) => el("p", { class: "is-warn" },
        nombre(encima) + " sube después, pero baja más tarde: va a tapar a " + tapadas.map(nombre).join(" y a ")
          + ". Cargala antes, o tené en cuenta que habrá que moverla.")),
      ...orden.empates.map(([una, otra]) => el("p", { class: "is-warn" },
        nombre(una) + " y " + nombre(otra) + " descargan a la misma hora. Poné la hora de cada una para saber cuál sube última.")));
  };

  const ranura = (viaje, para) => {
    const actual = viaje[para];
    const nombre = nombreRanura(viaje, para);
    const cambiar = viaje.estado === "planificado"
      && accion(actual ? "Cambiar" : "Elegir", "Abriendo…", () => abrirAsignacion(viaje, para), actual ? "btn-outline" : "btn-primary");
    if (cambiar) cambiar.setAttribute("aria-label", cambiar.textContent + " " + nombre.toLowerCase() + ", " + recorrido(viaje));
    return el("div", { class: "trip-slot" },
      el("div", {}, el("span", { class: "muted" }, nombre),
        el("strong", { class: viaje.falta.includes(para) ? "is-bad" : "" }, actual ? actual.nombre : "Sin asignar")),
      cambiar);
  };

  // Ejes del conjunto que sale a la ruta: se suman recién cuando está completo.
  const ejes = ({ vehiculo, remolque, falta }) => {
    if (!vehiculo || !vehiculo.ejes || falta.includes("remolque")) return "";
    if (!remolque) return vehiculo.ejes + " ejes";
    return remolque.ejes ? "Conjunto de " + (vehiculo.ejes + remolque.ejes) + " ejes (" + vehiculo.ejes + " + " + remolque.ejes + ")" : "";
  };

  const fila = (viaje) => {
    const [texto, clase] = estado(viaje);
    const propio = viaje.origen === "propio";
    const acciones = el("div", { class: "panel-row-actions" });
    if (propio && viaje.estado === "planificado") {
      if (!viaje.falta.length) {
        acciones.append(accion("Marcar salida", "Guardando…", marcarSalida(viaje), "btn-primary"));
      }
      const editar = button("Editar", () => { window.location.hash = "viajes/" + viaje.ref; });
      editar.setAttribute("aria-label", "Editar viaje " + recorrido(viaje));
      acciones.append(editar);
    }
    if (propio && viaje.estado === "en_curso") {
      acciones.append(accion("Marcar entregado", "Guardando…", cambiarEstado(viaje, "/entrega", "Viaje terminado."), "btn-primary"));
    }
    const [textoDocumentos, claseDocumentos] = documentos.resumen(viaje);
    const verDocumentos = accion("Documentos", "Abriendo…", () => documentos.abrir(viaje));
    verDocumentos.setAttribute("aria-label", "Documentos del viaje " + recorrido(viaje));
    acciones.append(verDocumentos);
    return el("article", { class: "trip" },
      el("div", { class: "trip-head" },
        el("div", { class: "panel-row-main" },
          el("strong", {}, recorrido(viaje)),
          el("span", { class: "muted" }, unir(
            periodo(viaje),
            viaje.cargas.length > 1 && viaje.cargas.length + " cargas",
            kilos(viaje.peso_kg),
            propio ? DOCUMENTOS[viaje.tipo_documento] : "Asignado en TracPremium"))),
        el("span", { class: "badge " + clase }, texto)),
      el("ul", { class: "trip-loads" }, ...viaje.cargas.map(filaCarga)),
      viaje.estado !== "terminado" && ordenDeCarga(viaje.cargas),
      el("div", { class: "trip-slots" }, ranura(viaje, "chofer"), ranura(viaje, "vehiculo"),
        (viaje.remolque_posible || viaje.remolque) && ranura(viaje, "remolque")),
      ejes(viaje) && el("p", { class: "trip-axles muted" }, ejes(viaje)),
      panel.costos.linea(viaje, recorrido(viaje)),
      el("p", { class: "trip-docs " + claseDocumentos }, textoDocumentos),
      acciones);
  };

  // ---------- Formulario ----------

  const formulario = (viaje, clientes, guardados) => {
    const lugares = window.TracPremiumLugares(panel, elegir, guardados);
    let contador = 0;
    const form = el("form", { class: "trip-form", novalidate: true });
    const cargas = el("div");
    const orden = el("div", { "aria-live": "polite" });
    const error = el("p", { class: "form-error", role: "alert" });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Guardar viaje");
    const mostrarError = (text, control) => {
      error.textContent = text;
      error.classList.toggle("is-visible", Boolean(text));
      if (control) {
        if (control.matches("input, select")) control.setAttribute("aria-invalid", "true");
        control.focus();
      }
    };

    const esEcmr = () => form.elements.tipo_documento.value === "ECMR";

    const campo = (n, nombre, etiqueta, valor, props = {}, clase = "") => {
      const { opciones, opcional, ...resto } = props;
      const id = "c" + n + "-" + nombre;
      const control = opciones
        ? el("select", { id }, ...opciones.map(([value, texto]) => el("option", { value, selected: value === (valor || "") }, texto)))
        : el("input", { id, type: "text", autocomplete: "off", ...resto });
      if (!opciones) control.value = valor ?? "";
      control.dataset.campo = nombre;
      control.dataset.etiqueta = etiqueta;
      if (opcional) control.dataset.opcional = "si";
      return el("div", { class: "form-field " + clase }, el("label", { for: id }, etiqueta + (opcional ? " (opcional)" : "")), control);
    };

    const casilla = (id, texto, marcada, onchange) => el("label", { class: "check", for: id },
      el("input", { type: "checkbox", id, checked: marcada, onchange }), texto);

    const crearCarga = (carga = {}) => {
      const n = ++contador;
      const adr = carga.adr || {};
      const caja = el("fieldset", { class: "load" });
      const nombreCliente = el("strong");
      const elegirCliente = button("Elegir cliente", () => abrirClientes());
      const ponerCliente = (cliente) => {
        caja.cliente = cliente;
        nombreCliente.textContent = cliente ? cliente.razon_social : "Sin elegir";
        elegirCliente.textContent = cliente ? "Cambiar cliente" : "Elegir cliente";
        pintarOrden();
      };
      const abrirClientes = () => elegir({
        titulo: "Elegir cliente",
        opciones: clientes.map((cliente) => ({ ...cliente, nombre: cliente.razon_social, detalle: unir(cliente.nif, cliente.municipio) })),
        vacio: "Todavía no cargaste ningún cliente.",
        extra: button("Agregar cliente nuevo", () => panel.agregarCliente(({ cliente }) => {
          clientes.push(cliente);
          ponerCliente(cliente);
          panel.marcarCambios(true);
          elegirCliente.focus();
        })),
        alElegir: async (cliente) => {
          ponerCliente(cliente);
          panel.marcarCambios(true);
          panel.cerrarVentana();
          elegirCliente.focus();
        },
      });
      ponerCliente(carga.cliente || null);

      const ranuraLugar = (campo, titulo) => {
        const ciudad = el("strong");
        const donde = el("span", { class: "muted" });
        const cual = titulo.toLowerCase();
        const poner = (lugar) => {
          caja[campo] = lugar;
          ciudad.textContent = lugar ? lugar.ciudad : "Sin elegir";
          donde.textContent = lugar ? detalleLugar(lugar) : "";
          boton.textContent = lugar ? "Cambiar" : "Elegir";
          boton.setAttribute("aria-label", boton.textContent + " " + cual);
        };
        const boton = button("Elegir", () => lugares.abrir({
          titulo: "Elegir " + cual,
          actual: caja[campo],
          cliente: caja.cliente && clientes.find(({ id }) => id === caja.cliente.id), // el del viaje viene sin dirección
          alElegir: (lugar) => {
            poner(lugar);
            mostrarError("");
            revisarPaises();
            pintarOrden();
            panel.marcarCambios(true);
            boton.focus();
          },
        }));
        boton.dataset.lugar = campo;
        poner(deCarga(carga, campo));
        return el("div", { class: "trip-slot" }, el("div", {}, el("span", { class: "muted" }, titulo), ciudad, donde), boton);
      };

      const datosAdr = el("div", { class: "dialog-grid", hidden: !carga.adr },
        campo(n, "un", "Número ONU", adr.un, { maxlength: 7, placeholder: "UN 1263" }, "is-third"),
        campo(n, "clase", "Clase", adr.clase, {
          opciones: [["", "Elegí"], ...[...new Set([...CLASES_ADR, adr.clase].filter(Boolean))].map((clase) => [clase, clase])],
        }, "is-third"),
        campo(n, "grupo", "Grupo de embalaje", adr.grupo, {
          opciones: [["", "No lleva"], ["I", "I"], ["II", "II"], ["III", "III"]], opcional: true,
        }, "is-third"),
        campo(n, "nombre", "Nombre oficial de transporte", adr.nombre, { maxlength: 200, placeholder: "PINTURA" }, "is-full"));

      const quitar = button("Quitar carga", () => {
        caja.remove();
        numerar();
        pintarOrden();
        panel.marcarCambios(true);
      }, "btn-danger");
      quitar.dataset.quitar = "si";

      caja.append(
        el("legend"),
        el("div", { class: "trip-slot" }, el("div", {}, el("span", { class: "muted" }, "Cliente"), nombreCliente), elegirCliente),
        el("div", { class: "trip-slots" }, ranuraLugar("origen", "Lugar de carga"), ranuraLugar("destino", "Lugar de descarga")),
        el("div", { class: "load-alert", role: "status", "data-cruce": "si" }),
        el("p", { class: "muted", "data-hora": "si", hidden: true }, "Anotá las dos horas con la hora de España."),
        el("div", { class: "dialog-grid" },
          campo(n, "carga_en", "Fecha y hora de carga", carga.carga_en, { type: "datetime-local" }),
          campo(n, "descarga_en", "Fecha y hora de descarga", carga.descarga_en, { type: "datetime-local" }),
          campo(n, "destinatario", "Destinatario", carga.destinatario, { maxlength: 150 }, "is-full"),
          campo(n, "mercancia", "Mercancía", carga.mercancia, { maxlength: 200, placeholder: "Azulejo en palets" }, "is-full"),
          campo(n, "peso_kg", "Peso (kg)", carga.peso_kg, { type: "number", inputmode: "numeric", min: 1, max: 200000, step: 1 }),
          campo(n, "bultos", "Bultos", carga.bultos, { type: "number", inputmode: "numeric", min: 1, step: 1, opcional: true })),
        el("div", { class: "checks" },
          casilla("c" + n + "-prioritaria", "Es prioritaria", carga.prioritaria),
          casilla("c" + n + "-adr", "Es mercancía peligrosa (ADR)", carga.adr, (event) => { datosAdr.hidden = !event.target.checked; })),
        datosAdr, quitar);
      const bajada = caja.querySelector('[data-campo="descarga_en"]');
      bajada.closest(".form-field").after(el("p", { class: "is-bad date-alert", id: bajada.id + "-aviso", role: "status" }));
      bajada.setAttribute("aria-describedby", bajada.id + "-aviso");
      caja.addEventListener("focusout", (event) => {
        if (["carga_en", "descarga_en"].includes(event.target.dataset.campo)) revisarFechas(caja);
      });
      cargas.append(caja);
      return caja;
    };

    const cajas = () => [...cargas.children];

    const pintarOrden = () => {
      const vista = ordenDeCarga(cajas().map((caja, indice) => {
        const valor = (nombre) => caja.querySelector('[data-campo="' + nombre + '"]').value.trim();
        return {
          cliente: caja.cliente || { razon_social: "Carga " + (indice + 1) },
          carga_en: valor("carga_en"), descarga_en: valor("descarga_en"),
          ...(caja.origen && enCarga(caja.origen, "origen")), ...(caja.destino && enCarga(caja.destino, "destino")),
        };
      }));
      orden.replaceChildren(...(vista ? [vista] : []));
    };

    const fechasAlReves = (carga_en, descarga_en) => carga_en && descarga_en && descarga_en <= carga_en
      ? "descarga el " + momento(descarga_en) + ", pero recién se carga el " + momento(carga_en) + ". Corregí una de las dos fechas." : "";

    // Al salir del campo, para no avisar con la fecha a medio escribir.
    const revisarFechas = (caja) => {
      const [sube, baja] = ["carga_en", "descarga_en"].map((nombre) => caja.querySelector('[data-campo="' + nombre + '"]'));
      const texto = fechasAlReves(sube.value, baja.value);
      const aviso = caja.querySelector(".date-alert");
      aviso.textContent = texto && texto[0].toUpperCase() + texto.slice(1);
      if (texto) baja.setAttribute("aria-invalid", "true");
      else baja.removeAttribute("aria-invalid");
    };

    const numerar = () => cajas().forEach((caja, indice, todas) => {
      caja.querySelector("legend").textContent = todas.length > 1 ? "Carga " + (indice + 1) : "Carga";
      caja.querySelector("[data-quitar]").hidden = todas.length === 1;
    });

    // El destinatario firma el eCMR, así que ahí es obligatorio.
    const ajustarDestinatario = () => {
      revisarPaises();
      cajas().forEach((caja) => {
        const control = caja.querySelector('[data-campo="destinatario"]');
        if (esEcmr()) delete control.dataset.opcional;
        else control.dataset.opcional = "si";
        control.closest(".form-field").querySelector("label").textContent = "Destinatario" + (esEcmr() ? "" : " (opcional)");
        ayuda.textContent = esEcmr()
          ? "Transporte internacional. Sale un eCMR por cada carga, porque cada destinatario firma el suyo."
          : "Transporte dentro de España. Sale un DeCA por cada cliente que contrata.";
      });
    };

    // Avisa, no traba: qué documento lleva lo decide la empresa.
    const revisarPaises = () => cajas().forEach((caja) => {
      const [sube, baja] = [caja.origen, caja.destino].map((lugar) => (lugar && lugar.pais) || "");
      const { pais } = TracPremiumTextoLugar;
      caja.querySelector("[data-hora]").hidden = !lugares.otraHora(sube) && !lugares.otraHora(baja);
      const cruza = sube && baja && sube !== baja && !esEcmr();
      caja.querySelector("[data-cruce]").replaceChildren(...(cruza ? [
        el("p", { class: "is-warn" }, "Va de " + pais(sube) + " a " + pais(baja) + ": es un transporte internacional y corresponde un eCMR."),
        button("Cambiar a eCMR", () => {
          form.querySelector('[name="tipo_documento"][value="ECMR"]').checked = true;
          ajustarDestinatario();
          panel.marcarCambios(true);
          caja.querySelector('[data-lugar="destino"]').focus();
        })] : []));
    });

    const leer = (caja, indice, total) => {
      const donde = total > 1 ? "Carga " + (indice + 1) + ": " : "";
      const falla = (texto, control) => { throw Object.assign(new Error(donde + texto), { control }); };
      const lleva = caja.querySelector('[id$="-adr"]').checked;
      if (!caja.cliente) falla("elegí el cliente.", caja.querySelector("button"));
      for (const [campo, nombre] of [["origen", "el lugar de carga"], ["destino", "el lugar de descarga"]]) {
        if (!caja[campo]) falla("elegí " + nombre + ".", caja.querySelector('[data-lugar="' + campo + '"]'));
      }
      const datos = { ...enCarga(caja.origen, "origen"), ...enCarga(caja.destino, "destino"), id_cliente: caja.cliente.id, prioritaria: caja.querySelector('[id$="-prioritaria"]').checked };
      caja.querySelectorAll("[data-campo]").forEach((control) => {
        const { campo: nombre, etiqueta, opcional } = control.dataset;
        const deAdr = ["un", "clase", "grupo", "nombre"].includes(nombre);
        if (deAdr && !lleva) return;
        const valor = control.value.trim();
        if (!valor && !opcional && !control.validity.badInput) falla("falta completar " + etiqueta + ".", control);
        if (!control.checkValidity()) falla(etiqueta + ": el dato no es válido.", control);
        if (deAdr) (datos.adr ||= {})[nombre] = valor;
        else datos[nombre] = valor;
      });
      if (datos.descarga_en <= datos.carga_en) {
        falla(fechasAlReves(datos.carga_en, datos.descarga_en), caja.querySelector('[data-campo="descarga_en"]'));
      }
      return datos;
    };

    const tipo = (valor) => el("label", { class: "check" },
      el("input", { type: "radio", name: "tipo_documento", value: valor, checked: (viaje ? viaje.tipo_documento : "DECA") === valor, onchange: ajustarDestinatario }),
      DOCUMENTOS[valor]);
    const ayuda = el("p", { class: "muted" });

    const agregar = button("Agregar otra carga", () => {
      const ultima = cajas().pop();
      const nueva = crearCarga({ cliente: ultima.cliente });
      numerar();
      ajustarDestinatario();
      pintarOrden();
      panel.marcarCambios(true);
      nueva.querySelector("button").focus();
    });

    const cancelar = viaje && button("Cancelar viaje", () => {
      const emitidos = viaje.documentos.map((doc) => doc.numero).filter(Boolean);
      if (!window.confirm("¿Cancelar este viaje? Se saca de la lista."
        + (emitidos.length ? " Lo ya emitido (" + emitidos.join(", ") + ") sigue en TracDeCA: avisale al chofer que no lo use." : ""))) return;
      conBoton(cancelar, "Cancelando…", async () => {
        await api("DELETE", PATH + "/" + viaje.ref);
        volver("Viaje cancelado.");
      }).catch((fallo) => mostrarError(fallo.message));
    }, "btn-danger");

    form.append(
      el("fieldset", { class: "load" }, el("legend", {}, "Tipo de documento"), el("div", { class: "checks" }, tipo("DECA"), tipo("ECMR")), ayuda),
      cargas, agregar, orden, error,
      el("div", { class: "dialog-actions" }, cancelar, button("Volver", () => { window.location.hash = "viajes"; }), guardar));
    (viaje ? viaje.cargas : [{}]).forEach((carga) => crearCarga(carga));
    numerar();
    ajustarDestinatario();
    pintarOrden();

    form.addEventListener("input", (event) => {
      event.target.removeAttribute("aria-invalid");
      const { campo: nombre } = event.target.dataset;
      // Si ya estaba avisado, el aviso se va en cuanto queda bien.
      if (["carga_en", "descarga_en"].includes(nombre)) {
        const caja = event.target.closest("fieldset");
        if (caja.querySelector(".date-alert").textContent) revisarFechas(caja);
      }
      mostrarError("");
      pintarOrden();
      panel.marcarCambios(true);
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (guardar.disabled) return;
      form.querySelectorAll("[aria-invalid]").forEach((control) => control.removeAttribute("aria-invalid"));
      let datos;
      try {
        datos = { tipo_documento: form.elements.tipo_documento.value, cargas: cajas().map((caja, i, todas) => leer(caja, i, todas.length)) };
      } catch (fallo) {
        if (!fallo.control) throw fallo;
        mostrarError(fallo.message, fallo.control);
        return;
      }
      mostrarError("");
      conBoton(guardar, "Guardando…", async () => {
        const respuesta = await api(viaje ? "PUT" : "POST", PATH + (viaje ? "/" + viaje.ref : ""), datos);
        const quitados = (respuesta.quitados || []).map(({ nombre, motivo }) => nombre + " (" + motivo + ")");
        volver(quitados.length
          ? "Viaje guardado. Hay que volver a asignar, porque ya no sirven: " + quitados.join("; ") + "."
          : viaje ? "Viaje guardado." : "Viaje guardado. Ahora elegí el chofer y el vehículo.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    return form;
  };

  const volver = (mensaje) => {
    panel.marcarCambios(false);
    pendiente = mensaje;
    window.location.hash = "viajes";
  };
  let pendiente = "";

  const buscable = (viaje) => viaje.cargas.map((carga) =>
    unir(carga.cliente.razon_social, enCiudad(carga, "origen"), enCiudad(carga, "destino"), carga.mercancia, carga.destinatario)).join(" ")
    + ["chofer", "vehiculo", "remolque"].map((para) => (viaje[para] ? viaje[para].nombre : "")).join(" ");

  return {
    titulo: "Viajes",
    agregar: "Cargar viaje",
    buscar: "Cliente, lugar, chofer o matrícula",
    vacio: "Todavía no hay viajes. Cargá uno de un cliente tuyo, o van a aparecer acá los que te asignen en TracPremium.",
    path: PATH,
    nombre: recorrido,
    paraInicio: { path: PATH, nombre: recorrido, estado, periodo, documentos: documentos.resumen, ranura: nombreRanura, asignar: abrirAsignacion },
    detalle: buscable,
    filtros: [
      { nombre: "Activos", incluye: (viaje) => viaje.estado !== "terminado" },
      { nombre: "Sin asignar", incluye: (viaje) => viaje.estado === "planificado" && viaje.falta.length > 0 },
      { nombre: "En curso", incluye: (viaje) => viaje.estado === "en_curso" },
      { nombre: "Terminados", incluye: (viaje) => viaje.estado === "terminado" },
      { nombre: "Terminados sin costos", clave: "sin-costos", incluye: (viaje) => viaje.estado === "terminado" && !viaje.costos },
    ],
    alMostrar: () => {
      if (pendiente) avisar(pendiente);
      pendiente = "";
    },
    fila,
    pagina: async (ref, viajes) => {
      const viaje = viajes.find((otro) => otro.ref === ref);
      if (ref !== "nuevo" && !(viaje && viaje.origen === "propio" && viaje.estado === "planificado")) {
        return { titulo: "Viaje", contenido: el("div", { class: "panel-empty" }, el("p", {}, "Ese viaje no existe o ya no se puede editar."), button("Ver viajes", () => { window.location.hash = "viajes"; })) };
      }
      const [{ clientes }, guardados] = await Promise.all([api("GET", "/transportista/clientes"), api("GET", "/transportista/lugares")]);
      return { titulo: viaje ? "Editar viaje" : "Cargar viaje", contenido: formulario(viaje, clientes, guardados) };
    },
  };
};
