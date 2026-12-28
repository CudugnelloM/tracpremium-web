(() => {
  const $ = (id) => document.getElementById(id);
  const session = TracPremiumSession.get();
  if (!session) {
    window.location.replace("./login.html");
    return;
  }
  // Cada rol tiene su página: la de otro lo manda a la suya.
  if (TracPremiumSession.homeUrl() !== document.body.dataset.panel) {
    window.location.replace(TracPremiumSession.homeUrl());
    return;
  }

  // ---------- Utilidades ----------

  // Todo texto entra como nodo de texto: los nombres y direcciones los escribe el usuario.
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key === "class") node.className = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.filter((child) => child || child === 0));
    return node;
  };

  const button = (text, onclick, className = "btn-outline") =>
    el("button", { type: "button", class: "btn " + className, onclick }, text);

  const api = async (method, path, body) => {
    try {
      return await TracPremiumAuthAPI.request(method, path, body, session.token);
    } catch (error) {
      if (error.status === 401) leave();
      // Se puede mirar pero no guardar hasta que TracPremium apruebe la documentación de la cuenta.
      if (error.data && error.data.code === "OPERATIONAL_ACCESS_DENIED") {
        error.message += " Revisá tus documentos en Mis datos.";
      }
      throw error;
    }
  };

  const leave = () => {
    TracPremiumSession.clear();
    window.location.replace("./login.html");
  };

  const fecha = (iso) => iso.split("-").reverse().join("/");
  const hoyEnEspana = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  const numero = (value) => Number(value).toLocaleString("es-ES", { useGrouping: "always" });
  const euros = (value, decimales = 2) => Number(value).toLocaleString("es-ES", {
    style: "currency", currency: "EUR", useGrouping: "always", minimumFractionDigits: decimales, maximumFractionDigits: decimales,
  });
  const unir = (...parts) => parts.filter(Boolean).join(" · ");
  const paraBuscar = (text) => text.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

  const avisar = (text) => {
    $("notice").querySelector("span").textContent = text;
    $("notice").hidden = false;
    window.scrollTo({ top: 0 });
  };

  // Deshabilita el botón mientras dura la operación, para no enviarla dos veces.
  const conBoton = async (btn, texto, tarea) => {
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = texto;
    try {
      return await tarea();
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  };

  // ---------- Secciones ----------

  const TIPOS_VEHICULO = ["Tractora", "Rígido", "Furgón", "Furgoneta", "Semirremolque", "Remolque"];
  const OCULTOS_VEHICULO = [
    "peso_actual_kg", "peso_por_eje_kg", "cantidad_remolques",
    "categoria_tunel", "mercancia_peligrosa", "mercancia_peligrosa_tipo",
  ];
  const esRemolque = (tipo) => tipo === "Semirremolque" || tipo === "Remolque";

  const DE_FLOTA = {
    vehiculos: {
      titulo: "Vehículos",
      agregar: "Agregar vehículo",
      editar: "Editar vehículo",
      buscar: "Matrícula, marca o tipo",
      vacio: "Todavía no cargaste ningún vehículo.",
      path: "/transportista/vehiculos",
      nombre: (v) => v.matricula,
      detalle: (v) => unir([v.marca, v.modelo].filter(Boolean).join(" "), v.tipo_vehiculo, "hasta " + numero(v.capacidad_kg) + " kg"),
      baja: "Dar de baja",
      confirmar: (v) => "¿Dar de baja el vehículo " + v.matricula + "?",
      hecho: "Vehículo dado de baja.",
      nota: "Las medidas y los pesos se usan para calcular rutas aptas para el vehículo.",
      documentos: "Si falta uno obligatorio o está vencido, el vehículo no está en regla para viajar.",
      // La API reemplaza la ficha entera: lo que el formulario no muestra se reenvía como estaba.
      conservar: (v) => Object.fromEntries(OCULTOS_VEHICULO.map((campo) => [campo, v[campo]])),
      campos: [
        { name: "matricula", label: "Matrícula", max: 20 },
        { name: "tipo_vehiculo", label: "Tipo", options: TIPOS_VEHICULO },
        { name: "marca", label: "Marca", max: 60, placeholder: "Volvo" },
        { name: "modelo", label: "Modelo", max: 60, placeholder: "FH 460", optional: true },
        { name: "capacidad_kg", label: "Carga útil (kg)", number: [1, 200000], third: true },
        { name: "peso_bruto_kg", label: "Peso bruto (kg)", number: [500, 200000], third: true },
        { name: "ejes", label: "Ejes", number: [(form) => (esRemolque(form.tipo_vehiculo.value) ? 1 : 2), 12], third: true },
        { name: "altura_m", label: "Alto (m)", number: [1, 10], step: "0.01", third: true },
        { name: "ancho_m", label: "Ancho (m)", number: [1, 5], step: "0.01", third: true },
        { name: "largo_m", label: "Largo (m)", number: [1, 30], step: "0.01", third: true },
        { name: "consumo_l100km", label: "Consumo (litros cada 100 km)", number: [1, 99.9], step: "0.1", optional: true, full: true, oculto: (form) => esRemolque(form.tipo_vehiculo.value) },
      ],
    },
    choferes: {
      titulo: "Choferes",
      agregar: "Agregar chofer",
      editar: "Editar chofer",
      buscar: "Nombre, NIF o correo",
      vacio: "Todavía no agregaste ningún chofer.",
      path: "/flota/choferes",
      nombre: (c) => c.nombre + " " + (c.apellido || "") + (c.es_titular ? " (vos)" : ""),
      detalle: (c) => unir(c.nif, c.telefono, c.email, c.matricula && "vehículo " + c.matricula),
      baja: "Dar de baja",
      confirmar: (c) => "¿Dar de baja a " + c.nombre + " " + (c.apellido || "") + "? Ya no va a poder entrar a la app.",
      hecho: "Chofer dado de baja.",
      nota: "Le mandamos un correo para que elija su contraseña y entre a la app.",
      documentos: "Si falta uno obligatorio o está vencido, el chofer no está en regla para viajar.",
      campos: [
        { name: "nombre", label: "Nombre", max: 100 },
        { name: "apellido", label: "Apellido", max: 100 },
        { name: "nif", label: "NIF", max: 20 },
        { name: "telefono", label: "Teléfono", max: 20, type: "tel" },
        { name: "email", label: "Correo", max: 100, type: "email", full: true, fijo: true },
      ],
    },
    clientes: {
      titulo: "Clientes",
      agregar: "Agregar cliente",
      editar: "Editar cliente",
      buscar: "Nombre, NIF o municipio",
      vacio: "Todavía no cargaste ningún cliente.",
      path: "/transportista/clientes",
      nombre: (c) => c.razon_social,
      detalle: (c) => unir(c.nif, c.telefono, c.email),
      texto: (c) => c.direccion + ", " + c.codigo_postal + " " + c.municipio + " (" + c.provincia + ")",
      baja: "Dar de baja",
      confirmar: (c) => "¿Dar de baja a " + c.razon_social + "?",
      hecho: "Cliente dado de baja.",
      campos: [
        { name: "razon_social", label: "Razón social", max: 150, full: true },
        { name: "nif", label: "NIF", max: 20 },
        { name: "telefono", label: "Teléfono", max: 30, type: "tel", optional: true },
        { name: "direccion", label: "Dirección", max: 200, full: true },
        { name: "codigo_postal", label: "Código postal", max: 12, third: true },
        { name: "municipio", label: "Municipio", max: 100, third: true },
        { name: "provincia", label: "Provincia", max: 100, third: true },
        { name: "email", label: "Correo", max: 150, type: "email", optional: true, full: true },
      ],
    },
  };

  // Lo que panel.js les presta a las demás secciones.
  const utiles = {
    el, button, api, unir, numero, euros, avisar, conBoton, fecha, hoyEnEspana, paraBuscar,
    ventana: (...args) => abrir(...args),
    cerrarVentana: () => cerrar(),
    marcarVentana: (valor) => { sucio = valor; },
    marcarCambios: (valor) => { sucioPagina = valor; },
    recargar: () => cargar(),
    refrescar: () => refrescar(),
    verArchivo: (...args) => verArchivo(...args),
    archivo: (url) => TracPremiumAuthAPI.getFile(url, session.token),
    abrirFicha: (...args) => abrirFicha(...args),
    encabezar: ({ titulo, bajada }) => {
      if (titulo) $("title").textContent = titulo;
      if (bajada === undefined) return;
      $("subtitle").textContent = bajada;
      $("subtitle").hidden = !bajada;
    },
  };

  const armarFlota = () => {
    const mostrarPlan = TracPremiumPlan(utiles);
    const costos = TracPremiumCostos(utiles);
    // Viajes tiene su propia lista y formulario: ver panel-viajes.js.
    const viajes = TracPremiumViajes({
      ...utiles, costos,
      recargar: async () => { await cargar(); return registros; },
      agregarCliente: (alGuardar) => abrirFicha(null, "clientes", alGuardar),
    });
    const ubicacion = TracPremiumUbicacion({
      ...utiles,
      // Actualización sola, cada minuto: no se lee en voz alta ni le saca el foco a nadie.
      reemplazar: (nuevos) => {
        if (!registros) return;
        registros = nuevos;
        $("list").setAttribute("aria-live", "off");
        if (!$("list").contains(document.activeElement)) pintarLista();
        $("addBtn").hidden = !hayAccion();
      },
    });
    const cuenta = TracPremiumDocumentosCuenta(utiles).deRol("transportista");
    const inicio = TracPremiumInicio({
      ...utiles, costos, ubicacion, avisoCuenta: cuenta.aviso,
      viajes: viajes.paraInicio,
      resumenDocumentos: (resumen) => resumenDocumentos(resumen),
      bajada: (texto) => { if (clave === "inicio") utiles.encabezar({ bajada: texto }); }, // pudo cambiar de sección mientras cargaba
    });
    return {
      ...DE_FLOTA,
      vehiculos: { ...DE_FLOTA.vehiculos, alMostrar: () => mostrarPlan($("plan"), () => clave === "vehiculos") },
      inicio, viajes, ubicacion,
      metricas: costos.seccion,
      naves: TracPremiumReservaNave(utiles),
      cooperativo: TracPremiumCooperativo(utiles),
      datos: cuenta.seccion,
    };
  };

  // En las páginas del dueño de nave y del dueño de carga las secciones son otras.
  const deOtroRol = window.TracPremiumNave || window.TracPremiumCarga || window.TracPremiumAdmin;
  const SECCIONES = deOtroRol ? deOtroRol(utiles) : armarFlota();

  let clave;
  let filtro;
  let registros = null;
  let sucioPagina = false; // formulario a página completa con datos sin guardar

  const seccion = () => SECCIONES[clave];
  const hayAccion = () => !seccion().accionPosible || seccion().accionPosible(registros);

  // ---------- Documentos: textos ----------

  const resumenDocumentos = ({ estado, cantidad, documento, vence_en: vence }) => {
    const nombre = documento || "";
    if (estado === "falta") return ["is-bad", cantidad > 1 ? "Faltan " + cantidad + " documentos" : "Falta: " + nombre];
    if (estado === "vencido") return ["is-bad", nombre + ": venció el " + fecha(vence)];
    if (estado === "sin_vencimiento") return ["is-bad", nombre + ": falta la fecha de vencimiento"];
    if (estado === "por_vencer") return ["is-warn", nombre + ": vence el " + fecha(vence)];
    return ["", "Documentos al día"];
  };

  const estadoDocumento = (doc) => ({
    falta: ["is-bad", "Falta"],
    opcional: ["muted", "Opcional, sin cargar"],
    sin_vencimiento: ["is-bad", "Falta la fecha de vencimiento"],
    vencido: ["is-bad", "Venció el " + (doc.vence_en ? fecha(doc.vence_en) : "")],
    por_vencer: ["is-warn", "Vence pronto"],
    al_dia: ["muted", "Cargado"],
  })[doc.estado];

  // ---------- Lista ----------

  const pintarLista = () => {
    const actual = seccion();
    const buscado = paraBuscar($("search").value);
    const visibles = registros.filter((registro) => !filtro || filtro.incluye(registro)).filter((registro) =>
      paraBuscar(actual.nombre(registro) + actual.detalle(registro) + (actual.texto ? actual.texto(registro) : "")).includes(buscado)
    );
    if (actual.filtros) pintarFiltros(actual.filtros);
    $("searchBox").hidden = registros.length === 0;
    $("selfBtn").hidden = clave !== "choferes" || registros.some((registro) => registro.es_titular);

    if (visibles.length === 0) {
      const vacio = el("div", { class: "panel-empty" }, el("p", {}, registros.length ? "No hay resultados." : actual.vacio));
      if (!registros.length && !actual.accion) vacio.append(button(actual.agregar, agregar));
      $("list").replaceChildren(vacio);
      return;
    }

    $("list").replaceChildren(...visibles.map((registro) => {
      if (actual.fila) return actual.fila(registro);
      const [clase, texto] = registro.resumen_documentos
        ? resumenDocumentos(registro.resumen_documentos)
        : ["", actual.texto(registro)];
      const nombre = actual.nombre(registro);
      const acciones = el("div", { class: "panel-row-actions" });
      if (registro.documentos) {
        const ver = button("Documentos", () => abrirDocumentos(registro));
        ver.setAttribute("aria-label", "Documentos de " + nombre);
        acciones.append(ver);
      }
      // Los datos del titular son los de su cuenta: acá solo puede dejar de figurar como chofer.
      const accion = registro.es_titular
        ? button("Quitarme", () => quitarTitular(accion, registro))
        : button("Editar", () => abrirFicha(registro));
      accion.setAttribute("aria-label", accion.textContent + " " + nombre);
      acciones.append(accion);
      return el("div", { class: "panel-row" },
        el("div", { class: "panel-row-main" }, el("strong", {}, nombre), el("span", { class: "muted" }, actual.detalle(registro))),
        el("span", { class: "panel-row-note " + clase }, texto),
        acciones);
    }));
  };

  const pintarFiltros = (filtros) => {
    $("filters").hidden = registros.length === 0;
    $("filters").replaceChildren(...filtros.map((opcion) => {
      const boton = button(opcion.nombre, () => {
        filtro = opcion;
        pintarLista();
        $("filters").querySelector('[aria-pressed="true"]').focus();
      });
      boton.setAttribute("aria-pressed", String(opcion === filtro));
      return boton;
    }));
  };

  const cargar = async () => {
    const pedida = window.location.hash;
    try {
      if (seccion().vista) {
        const subpagina = window.location.hash.split("/")[1];
        const vista = await seccion().vista(subpagina);
        if (pedida !== window.location.hash) return;
        $("addBtn").hidden = !hayAccion() || !seccion().accion || Boolean(subpagina);
        $("list").replaceChildren(vista);
        return;
      }
      const data = await api("GET", seccion().path);
      if (pedida !== window.location.hash) return; // cambió de sección mientras cargaba
      registros = data[clave];
      const subpagina = window.location.hash.split("/")[1];
      const esFiltro = (seccion().filtros || []).some((opcion) => opcion.clave === subpagina);
      if (subpagina && seccion().pagina && !esFiltro) {
        const { titulo, contenido } = await seccion().pagina(subpagina, registros);
        if (pedida !== window.location.hash) return;
        $("title").textContent = titulo;
        $("list").replaceChildren(contenido);
        return;
      }
      $("addBtn").hidden = !hayAccion();
      pintarLista();
      if (seccion().alMostrar) seccion().alMostrar();
    } catch (error) {
      if (pedida !== window.location.hash || error.status === 401) return;
      registros = null;
      $("addBtn").hidden = true;
      $("selfBtn").hidden = true;
      $("searchBox").hidden = true;
      $("filters").hidden = true;
      const caja = el("div", { class: "panel-empty" }, el("p", {}, error.message), button("Reintentar", mostrarSeccion));
      $("list").replaceChildren(caja);
    }
  };

  // Actualización sola de una vista: si algo falla se deja lo que estaba, y no molesta a quien la está usando.
  const refrescar = async () => {
    const pedida = window.location.hash;
    const vista = await seccion().vista().catch(() => null);
    if (!vista || pedida !== window.location.hash || dialog.open || $("list").contains(document.activeElement)) return;
    $("list").setAttribute("aria-live", "off");
    $("list").replaceChildren(vista);
  };

  const mostrarSeccion = () => {
    const pedida = window.location.hash.slice(1).split("/")[0];
    clave = Object.hasOwn(SECCIONES, pedida) ? pedida : "inicio";
    registros = null;
    const subpagina = window.location.hash.split("/")[1];
    const filtros = seccion().filtros;
    filtro = filtros ? filtros.find((opcion) => opcion.clave && opcion.clave === subpagina) || filtros[0] : null;
    $("filters").hidden = true;
    if ($("plan")) $("plan").hidden = true;
    $("title").textContent = seccion().titulo;
    $("subtitle").textContent = seccion().bajada || "";
    $("subtitle").hidden = !seccion().bajada;
    $("addBtn").textContent = seccion().agregar || "";
    $("addBtn").hidden = true;
    $("selfBtn").hidden = true;
    $("search").value = "";
    $("search").placeholder = seccion().buscar || "";
    $("searchBox").hidden = true;
    document.querySelectorAll(".panel-tabs a").forEach((link) => {
      if (link.hash === "#" + clave) {
        link.setAttribute("aria-current", "page");
        link.scrollIntoView({ block: "nearest", inline: "nearest" }); // en el celular no entran todas
      } else link.removeAttribute("aria-current");
    });
    $("list").setAttribute("aria-live", "polite");
    $("list").classList.toggle("panel-card", !seccion().suelta);
    $("list").replaceChildren(el("p", { class: "panel-empty muted" }, "Cargando…"));
    return cargar();
  };

  const agregarTitular = () => conBoton($("selfBtn"), "Agregando…", async () => {
    await api("POST", SECCIONES.choferes.path + "/titular");
    avisar("Ahora figurás como chofer. Cargá tus documentos.");
    await cargar();
  }).catch((error) => avisar(error.message));

  const quitarTitular = (btn, registro) => {
    if (!window.confirm("¿Dejar de figurar como chofer? Tu cuenta y tus documentos no se borran.")) return;
    conBoton(btn, "Quitando…", async () => {
      await api("DELETE", SECCIONES.choferes.path + "/" + registro.id);
      avisar("Ya no figurás como chofer.");
      await cargar();
    }).catch((error) => avisar(error.message));
  };

  // ---------- Ventanas ----------

  const dialog = $("dialog");
  let sucio = false;

  const cerrar = () => {
    if (sucio && !window.confirm("Hay cambios sin guardar. ¿Cerrar igual?")) return;
    sucio = false;
    dialog.close();
  };

  const abrir = (titulo, bajada, ...contenido) => {
    dialog.replaceChildren(
      el("div", { class: "dialog-head" },
        el("div", {}, el("h2", { id: "dialogTitle" }, titulo), bajada && el("p", { class: "muted" }, bajada)),
        button("Cerrar", cerrar)),
      ...contenido.filter(Boolean));
    if (!dialog.open) dialog.showModal();
  };

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cerrar();
  });

  // ---------- Alta y edición ----------

  const crearCampo = (campo, registro) => {
    const valor = registro ? registro[campo.name] ?? "" : campo.inicial || "";
    const id = "f-" + campo.name;
    let control;
    if (campo.options) {
      // La app usa otros nombres de tipo: si el vehículo viene de ahí, se conserva el suyo.
      const opciones = valor && !campo.options.some((opcion) => [opcion].flat()[0] === valor) ? [valor, ...campo.options] : campo.options;
      control = el("select", { id, name: campo.name, required: true },
        el("option", { value: "" }, "Elegí una opción"),
        ...opciones.map((opcion) => (Array.isArray(opcion) ? opcion : [opcion, opcion]))
          .map(([codigo, nombre]) => el("option", { value: codigo, selected: codigo === valor }, nombre)));
    } else {
      control = el("input", {
        id,
        name: campo.name,
        type: campo.number ? "number" : campo.type || "text",
        step: campo.number && (campo.step || "1"),
        inputmode: campo.number && (campo.step ? "decimal" : "numeric"),
        maxlength: campo.max,
        placeholder: campo.placeholder,
        required: !campo.optional,
        readonly: Boolean(registro && campo.fijo),
        autocomplete: "off",
      });
      control.value = campo.number && valor !== "" ? Number(valor) : valor;
    }
    return el("div", { class: "form-field" + (campo.third ? " is-third" : "") + (campo.full ? " is-full" : "") },
      el("label", { for: id }, campo.label + (campo.optional ? " (opcional)" : "")), control);
  };

  const primerError = (campos, form) => {
    for (const campo of campos) {
      const control = form[campo.name];
      if (campo.oculto && campo.oculto(form)) continue;
      const valor = control.value.trim();
      let error = "";
      if (!valor && !control.validity.badInput) {
        if (!campo.optional) error = "Falta completar: " + campo.label + ".";
      } else if (campo.number) {
        const [min, max] = campo.number.map((limite) => (typeof limite === "function" ? limite(form) : limite));
        if (!control.checkValidity() || Number(valor) < min || Number(valor) > max) {
          error = campo.label + ": tiene que ser un número entre " + numero(min) + " y " + numero(max) + ".";
        }
      } else if (!control.checkValidity()) {
        error = campo.label + ": el dato no es válido.";
      }
      if (error) return { control, error };
    }
    return null;
  };

  const agregar = () => {
    if (seccion().accion) seccion().accion(registros);
    else if (seccion().pagina) window.location.hash = clave + "/nuevo";
    else abrirFicha();
  };

  // `cual`: clave de una sección o una ficha suelta. `alGuardar` recibe la respuesta en vez de
  // volver a la lista: alta de un cliente o de un lugar desde un viaje.
  const abrirFicha = (registro, cual = clave, alGuardar = null) => {
    const actual = SECCIONES[cual] || cual;
    const error = el("p", { class: "form-error", role: "alert" });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Guardar");
    const mostrarError = (text) => {
      error.textContent = text;
      error.classList.toggle("is-visible", Boolean(text));
    };

    const devolver = (respuesta) => {
      sucio = false;
      dialog.close();
      alGuardar(respuesta);
    };

    const acciones = el("div", { class: "dialog-actions" });
    if (registro) {
      const baja = button(actual.baja, () => {
        if (!window.confirm(actual.confirmar(registro))) return;
        conBoton(baja, "Dando de baja…", async () => {
          const respuesta = await api("DELETE", actual.path + "/" + registro.id);
          await (alGuardar ? devolver(respuesta) : terminar(actual.hecho));
        }).catch((fallo) => mostrarError(fallo.message));
      }, "btn-danger");
      acciones.append(baja);
      if (cual === "choferes") {
        const invitar = button("Reenviar invitación", () => {
          mostrarError("");
          conBoton(invitar, "Enviando…", async () => {
            await api("POST", actual.path + "/" + registro.id + "/invitacion");
            avisar("Enviamos la invitación a " + registro.email + ".");
            sucio = false;
            dialog.close();
          }).catch((fallo) => mostrarError(fallo.message));
        });
        acciones.append(invitar);
      }
    }
    acciones.append(guardar);

    const ajustarCampos = () => actual.campos.forEach((campo) => {
      if (campo.oculto) form[campo.name].closest(".form-field").hidden = campo.oculto(form);
    });
    const form = el("form", { novalidate: true, oninput: () => { sucio = true; ajustarCampos(); } },
      el("div", { class: "dialog-grid" }, ...actual.campos.map((campo) => crearCampo(campo, registro))),
      error, acciones);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (guardar.disabled) return;
      form.querySelectorAll("[aria-invalid]").forEach((control) => control.removeAttribute("aria-invalid"));
      const problema = primerError(actual.campos, form);
      mostrarError(problema ? problema.error : "");
      if (problema) {
        problema.control.setAttribute("aria-invalid", "true");
        problema.control.focus();
        return;
      }
      const datos = Object.fromEntries(actual.campos.map((campo) => [campo.name, campo.oculto && campo.oculto(form) ? "" : form[campo.name].value.trim()]));
      if (registro && actual.conservar) Object.assign(datos, actual.conservar(registro, datos));

      conBoton(guardar, "Guardando…", async () => {
        const respuesta = await api(registro ? "PUT" : "POST", actual.path + (registro ? "/" + registro.id : ""), datos);
        await (alGuardar ? devolver(respuesta) : terminar(mensajeGuardado(registro, datos, respuesta)));
      }).catch((fallo) => mostrarError(fallo.message));
    });

    ajustarCampos();
    sucio = false;
    abrir(registro ? actual.editar : actual.agregar, registro && cual === "choferes" ? "" : actual.nota, form);
    form.elements[0].focus();
  };

  const mensajeGuardado = (registro, datos, respuesta) => {
    const nombre = seccion().nombre(datos);
    if (registro) return "Guardamos los cambios de " + nombre + ".";
    if (clave !== "choferes") return nombre + " agregado. " + (clave === "vehiculos" ? "Ahora cargá sus documentos." : "");
    return respuesta.invitacion_enviada
      ? nombre + " agregado. Le mandamos la invitación a " + datos.email + "."
      : nombre + " agregado, pero no pudimos enviarle el correo. Probá con “Reenviar invitación” desde Editar.";
  };

  const terminar = async (mensaje) => {
    sucio = false;
    dialog.close();
    avisar(mensaje);
    await cargar();
  };

  // ---------- Documentos ----------

  const TIPOS_VISIBLES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

  const verArchivo = async (doc, mostrarError) => {
    // La pestaña se abre antes de esperar la descarga; si no, el navegador la bloquea.
    const pestana = window.open("", "_blank");
    try {
      const blob = await TracPremiumAuthAPI.getFile(doc.url, session.token);
      const url = URL.createObjectURL(blob);
      if (pestana && TIPOS_VISIBLES.includes(blob.type)) pestana.location.href = url;
      else {
        if (pestana) pestana.close();
        el("a", { href: url, download: doc.nombre }).click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (pestana) pestana.close();
      if (error.status === 401) leave();
      mostrarError(error.message);
    }
  };

  const abrirDocumentos = (registro, mensajeError = "") => {
    const actual = seccion();
    const error = el("p", { class: "form-error" + (mensajeError ? " is-visible" : ""), role: "alert" }, mensajeError);
    const mostrarError = (text) => {
      error.textContent = text;
      error.classList.toggle("is-visible", Boolean(text));
    };

    const fila = (doc) => {
      const id = "d-" + doc.tipo;
      const vence = doc.lleva_vencimiento && el("input", { type: "date", id, min: hoyEnEspana() });
      if (vence) vence.value = doc.vence_en || "";

      const fechaValida = () => {
        if (!vence || (vence.value && vence.value >= hoyEnEspana())) return true;
        mostrarError(vence.value ? doc.nombre + ": esa fecha ya pasó." : doc.nombre + ": primero poné la fecha de vencimiento.");
        vence.focus();
        return false;
      };

      const enviar = (btn, archivo) => {
        const datos = new FormData();
        if (vence) datos.append("vence_en", vence.value);
        if (archivo) datos.append("documento", archivo);
        mostrarError("");
        conBoton(btn, "Guardando…", async () => {
          await api("PUT", actual.path + "/" + registro.id + "/documentos/" + doc.tipo, datos);
          await cargar();
          const actualizado = registros && registros.find((otro) => otro.id === registro.id);
          if (actualizado && dialog.open) abrirDocumentos(actualizado);
        }).catch((fallo) => mostrarError(fallo.message));
      };

      const archivo = el("input", { type: "file", accept: "application/pdf,image/jpeg,image/png", hidden: true });
      const subir = button(doc.url ? "Reemplazar" : "Subir", () => {
        if (fechaValida()) archivo.click();
      });
      subir.setAttribute("aria-label", subir.textContent + " " + doc.nombre);
      archivo.addEventListener("change", () => {
        if (archivo.files[0]) enviar(subir, archivo.files[0]);
        archivo.value = "";
      });

      const guardarFecha = button("Guardar fecha", () => {
        if (fechaValida()) enviar(guardarFecha);
      }, "btn-primary");
      guardarFecha.hidden = true;
      if (vence && doc.url) {
        vence.addEventListener("input", () => { guardarFecha.hidden = !vence.value || vence.value === doc.vence_en; });
      }

      const [clase, texto] = estadoDocumento(doc);
      return el("div", { class: "doc-row" },
        el("div", { class: "panel-row-main" }, el("strong", {}, doc.nombre), el("span", { class: "muted " + clase }, texto)),
        vence && el("div", { class: "form-field" }, el("label", { for: id }, "Vence"), vence),
        el("div", { class: "panel-row-actions" },
          doc.url && button("Ver", () => verArchivo(doc, mostrarError)), guardarFecha, subir, archivo));
    };

    sucio = false;
    abrir("Documentos de " + actual.nombre(registro).trim(), actual.documentos, error,
      ...registro.documentos.map(fila), el("p", { class: "muted" }, "PDF, JPG o PNG."));
  };

  // ---------- Inicio ----------

  if (session.nombre) $("accountLink").textContent = session.nombre;
  $("logoutBtn").addEventListener("click", () => TracPremiumSession.logout());
  $("notice").querySelector("button").addEventListener("click", () => { $("notice").hidden = true; });
  $("addBtn").addEventListener("click", agregar);
  $("selfBtn").addEventListener("click", agregarTitular);
  $("search").addEventListener("input", pintarLista);
  window.addEventListener("beforeunload", (event) => { if (sucioPagina) event.preventDefault(); });
  let hashActual = window.location.hash;
  window.addEventListener("hashchange", () => {
    if (window.location.hash === hashActual) return;
    if (sucioPagina && !window.confirm("Hay cambios sin guardar. ¿Salir igual?")) {
      window.history.pushState(null, "", hashActual || "#inicio");
      return;
    }
    sucioPagina = false;
    hashActual = window.location.hash;
    $("notice").hidden = true;
    // "Atrás" con una ventana abierta: se cierra, porque pertenece a la sección anterior.
    sucio = false;
    if (dialog.open) dialog.close();
    mostrarSeccion();
  });
  mostrarSeccion();
})();
