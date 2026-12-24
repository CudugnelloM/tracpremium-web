// Mis naves: lista, ficha con el dibujo, documentos y fotos.
window.TracPremiumNaveFicha = (panel) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton, enlace, plano, PATH } = panel;
  const DIAS_AVISO = 30;
  const FOTOS = 3;
  const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
  const MAX_FOTO = 5 * 1024 * 1024;
  const ESPANA = { center: [-3.7, 40.2], zoom: 4.6 };

  const cobros = (nave) => nave.formas_cobro.map((forma) => (forma === "efectivo" ? "en efectivo" : "por transferencia")).join(" o ");

  // ---------- Documentos ----------

  const vencido = (doc) => doc.estado === "VENCIDO" || Boolean(doc.vence_en && doc.vence_en < panel.datos().hoy);
  const venceEn = (doc) => (Date.parse(doc.vence_en) - Date.parse(panel.datos().hoy)) / 86400000;

  const estadoDocumento = (doc) => {
    if (!doc.estado) return doc.obligatorio ? ["is-bad", "Falta"] : ["muted", "Opcional, sin cargar"];
    if (vencido(doc)) return ["is-bad", "Vencido" + (doc.vence_en ? " el " + panel.fecha(doc.vence_en) : "")];
    if (["RECHAZADO", "REQUIERE_ACTUALIZACION"].includes(doc.estado)) return ["is-bad", "Rechazado" + (doc.motivo ? ": " + doc.motivo : "")];
    if (doc.estado === "APROBADO") return venceEn(doc) <= DIAS_AVISO ? ["is-warn", "Vence pronto"] : ["is-good", "Aprobado"];
    return ["is-warn", "En revisión"];
  };

  const faltan = (nave) => [
    nave.fotos.length < FOTOS && "las fotos",
    !nave.comprobante && "el comprobante de domicilio",
    ...nave.documentos.filter((doc) => doc.obligatorio && estadoDocumento(doc)[0] === "is-bad").map((doc) => doc.nombre),
  ].filter(Boolean);

  const situacion = (nave) => {
    const pendientes = faltan(nave);
    if (nave.situacion === "rechazada") return ["is-bad", "Rechazada" + (nave.motivo_rechazo ? ": " + nave.motivo_rechazo : "")];
    if (nave.situacion === "pausada") return ["is-warn", "Pausada"];
    if (pendientes.length) return ["is-bad", pendientes.length === 1 ? "Falta 1 documento" : "Faltan " + pendientes.length + " documentos"];
    if (nave.situacion === "borrador") return ["is-warn", "Falta enviarla a revisión"];
    if (nave.situacion === "en_revision") return ["is-warn", "En revisión de TracPremium"];
    const porVencer = nave.documentos.find((doc) => doc.vence_en && venceEn(doc) <= DIAS_AVISO);
    return porVencer ? ["is-warn", porVencer.nombre + ": vence el " + panel.dia(porVencer.vence_en)] : ["is-good", "Aprobada"];
  };

  // PUT /naves/:id es el de la app y reemplaza la ficha: se reenvía entera junto con las fotos.
  const subirFotos = (nave, campo, archivos) => {
    const cuerpo = new FormData();
    const ficha = {
      ...nave.ficha, nombre: nave.nombre, direccion: nave.direccion, ciudad: nave.ciudad, lat: nave.lat, lng: nave.lng,
      ubicacion_confirmada: 1, tipo_carga: nave.mercaderia,
    };
    for (const [clave, valor] of Object.entries(ficha)) if (valor !== null && valor !== undefined) cuerpo.append(clave, valor);
    archivos.forEach((archivo) => cuerpo.append(campo, archivo));
    return api("PUT", "/naves/" + nave.id, cuerpo);
  };

  const abrirDocumentos = (nave) => {
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };
    const reabrir = async () => {
      await panel.recargar();
      const nueva = panel.datos().naves.find((otra) => otra.id === nave.id);
      if (nueva) abrirDocumentos(nueva);
    };
    const guardar = (boton, tarea) => {
      mostrarError("");
      conBoton(boton, "Subiendo…", async () => { await tarea(); await reabrir(); }).catch((fallo) => mostrarError(fallo.message));
    };
    const fila = (nombre, [clase, texto], ...controles) => el("div", { class: "doc-row" },
      el("div", { class: "panel-row-main" }, el("strong", {}, nombre), el("span", { class: "signal " + clase }, texto)), ...controles);

    const filaImagenes = ({ nombre, campo, cantidad, hay, estado, ver }) => {
      const archivo = el("input", { type: "file", accept: TIPOS_FOTO.join(","), multiple: cantidad > 1, hidden: true });
      const subir = button(hay ? "Reemplazar" : "Subir", () => {
        if (nave.situacion === "aprobada" && !window.confirm("TracPremium vuelve a revisar la nave y mientras tanto no recibe reservas. ¿Cambiar igual?")) return;
        archivo.click();
      });
      subir.setAttribute("aria-label", subir.textContent + " " + nombre);
      archivo.addEventListener("change", () => {
        const archivos = [...archivo.files];
        archivo.value = "";
        if (!archivos.length) return;
        if (archivos.length !== cantidad) mostrarError("Elegí las " + cantidad + " fotos juntas.");
        else if (archivos.some((otro) => !TIPOS_FOTO.includes(otro.type))) mostrarError(nombre + ": tiene que ser JPG, PNG o WEBP.");
        else if (archivos.some((otro) => otro.size > MAX_FOTO)) mostrarError(nombre + ": hasta 5 MB cada archivo.");
        else guardar(subir, () => subirFotos(nave, campo, archivos));
      });
      return fila(nombre, estado, ver, el("div", { class: "panel-row-actions" }, subir, archivo));
    };

    const filaDocumento = (doc) => {
      const id = "n-" + doc.tipo;
      const { hoy } = panel.datos();
      const vence = doc.lleva_vencimiento && el("input", { type: "date", id, min: hoy });
      if (vence) vence.value = doc.vence_en || "";
      const archivo = el("input", { type: "file", accept: "application/pdf,image/jpeg,image/png", hidden: true });
      const subir = button(doc.url ? "Reemplazar" : "Subir", () => {
        if (vence && !(vence.value >= hoy)) {
          mostrarError(doc.nombre + (vence.value ? ": esa fecha ya pasó." : ": primero poné la fecha de vencimiento."));
          vence.focus();
          return;
        }
        archivo.click();
      });
      subir.setAttribute("aria-label", subir.textContent + " " + doc.nombre);
      archivo.addEventListener("change", () => {
        const [elegido] = archivo.files;
        archivo.value = "";
        if (!elegido) return;
        const cuerpo = new FormData();
        cuerpo.append("tipo_documento", doc.tipo);
        if (vence) cuerpo.append("fecha_vencimiento", vence.value);
        cuerpo.append("documento", elegido);
        guardar(subir, () => api("POST", "/naves/" + nave.id + "/documentos", cuerpo));
      });
      return fila(doc.nombre, estadoDocumento(doc),
        vence && el("div", { class: "form-field" }, el("label", { for: id }, "Vence"), vence),
        el("div", { class: "panel-row-actions" }, doc.url && button("Ver", () => panel.verArchivo({ url: doc.url, nombre: doc.nombre }, mostrarError)), subir, archivo));
    };

    const pendientes = faltan(nave);
    // Las naves cargadas como borrador en la app se envían a mano, con los documentos ya aprobados.
    const enviar = nave.situacion === "borrador" && button("Enviar a revisión", () => {
      mostrarError("");
      conBoton(enviar, "Enviando…", async () => {
        await api("POST", "/naves/" + nave.id + "/publicar");
        panel.cerrarVentana();
        await panel.recargar();
        avisar("Enviamos " + nave.nombre + " a revisión. Cuando TracPremium la apruebe, empieza a recibir reservas.");
      }).catch((fallo) => mostrarError(fallo.message));
    }, "btn-primary");
    const aprobados = nave.documentos.every((doc) => !doc.obligatorio || estadoDocumento(doc)[1] === "Aprobado" || estadoDocumento(doc)[1] === "Vence pronto");
    if (enviar) enviar.disabled = pendientes.length > 0 || !aprobados;

    panel.ventana("Documentos de " + nave.nombre, "TracPremium los revisa a medida que los subís. Hasta que estén aprobados, la nave no recibe reservas.", error,
      nave.situacion === "rechazada" && el("p", { class: "is-bad" }, "TracPremium la rechazó" + (nave.motivo_rechazo ? ": " + nave.motivo_rechazo : "") + ". Corregí lo que falte y guardá la ficha desde Editar para que la vuelva a revisar."),
      filaImagenes({
        nombre: "Fotos de la nave", campo: "foto_naves", cantidad: FOTOS, hay: nave.fotos.length > 0,
        estado: nave.fotos.length >= FOTOS ? ["muted", nave.fotos.length + " fotos cargadas"] : ["is-bad", "Faltan " + FOTOS + " fotos: interior, exterior y muelles"],
        ver: nave.fotos.length > 0 && el("div", { class: "nave-photos" }, ...nave.fotos.map((url, indice) => el("img", { src: TracPremiumAuthAPI.assetUrl(url), alt: "Foto " + (indice + 1), loading: "lazy" }))),
      }),
      filaImagenes({
        nombre: "Comprobante de domicilio", campo: "comprobante_domicilio", cantidad: 1, hay: nave.comprobante,
        estado: nave.comprobante ? ["muted", "Cargado"] : ["is-bad", "Falta"],
      }),
      ...nave.documentos.map(filaDocumento),
      el("p", { class: "muted" }, "Documentos en PDF, JPG o PNG. Las fotos y el comprobante, solo como imagen de hasta 5 MB."),
      enviar && el("div", { class: "dialog-actions" }, enviar.disabled && el("p", { class: "muted" }, "Se envía cuando los obligatorios estén aprobados."), el("span", { class: "is-last" }, enviar)));
  };

  // ---------- Ficha ----------

  const leerCoordenadas = (texto) => {
    const partes = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(texto);
    if (!partes) return null;
    const [lat, lng] = [Number(partes[1]), Number(partes[2])];
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  };

  const ubicador = (inicial) => {
    const lienzo = el("div", { class: "map-canvas nave-map" });
    const aviso = el("p", { class: "muted", role: "status" }, "Cargando el mapa…");
    const control = el("input", { id: "v-coordenadas", name: "coordenadas", autocomplete: "off", placeholder: "40.3083, -3.7327", required: true });
    if (inicial) control.value = inicial.lat + ", " + inicial.lng;
    let mapa = null;
    let marca = null;

    const marcar = (punto, mover) => {
      if (!mapa) return;
      if (!marca) {
        marca = new window.maplibregl.Marker({ color: "#b08424", draggable: true }).setLngLat([punto.lng, punto.lat]).addTo(mapa);
        marca.on("dragend", () => escribir(marca.getLngLat()));
      } else marca.setLngLat([punto.lng, punto.lat]);
      if (mover) mapa.jumpTo({ center: [punto.lng, punto.lat], zoom: Math.max(15, mapa.getZoom()) });
    };
    const escribir = ({ lat, lng }) => {
      control.value = lat.toFixed(6) + ", " + lng.toFixed(6);
      control.dispatchEvent(new Event("input", { bubbles: true }));
    };
    control.addEventListener("change", () => {
      const punto = leerCoordenadas(control.value);
      if (punto) marcar(punto, true);
    });

    const nodo = el("div", {},
      el("div", { class: "form-field" }, el("label", { for: "v-coordenadas" }, "Ubicación"), control,
        el("span", { class: "muted" }, "Marcala tocando el mapa, o pegá las coordenadas de Google Maps (clic derecho sobre la nave).")),
      aviso, lienzo);

    TracPremiumMapa.cargar().then((maplibregl) => {
      if (!lienzo.isConnected) return;
      mapa = TracPremiumMapa.crear(maplibregl, { container: lienzo, ...(inicial ? { center: [inicial.lng, inicial.lat], zoom: 15 } : ESPANA) });
      mapa.once("load", () => { aviso.hidden = true; });
      mapa.on("click", ({ lngLat }) => { marcar(lngLat); escribir(lngLat); });
      const punto = leerCoordenadas(control.value);
      if (punto) marcar(punto, !inicial);
    }).catch(() => {
      aviso.textContent = "No pudimos cargar el mapa. Pegá las coordenadas a mano.";
      lienzo.hidden = true;
    });
    return nodo;
  };

  // Cambiar de sección esconde el aviso que hubiera: el nuevo se muestra después.
  const volver = (mensaje) => {
    window.addEventListener("hashchange", () => avisar(mensaje), { once: true });
    window.location.hash = "naves";
  };

  const NUEVA = {
    nombre: "", direccion: "", ciudad: "", largo: 30, ancho: 20, alto: 7, muelles: 2, sentido: "horizontal", pasillos: 1, pasillo_ancho: 3.5, fondo: 6,
    precio: "", minimo: "", abre: "07:00", cierra: "20:00", formas_cobro: ["transferencia"], mercaderia: "",
  };
  const ESPECIALES = [["alimentos", "Alimentos", /aliment/i], ["frio", "Refrigerada", /refriger|fr[ií]o/i], ["adr", "Peligrosa (ADR)", /peligros|adr/i]];
  const DIBUJO = ["largo", "ancho", "alto", "muelles", "pasillos", "pasillo_ancho", "fondo"];

  const pagina = (nave) => {
    const inicial = nave ? {
      ...nave,
      // Una nave cargada desde la app no tiene medidas: se proponen y las corrige.
      ...(!panel.conMedidas(nave) && { largo: "", ancho: "", alto: nave.alto || "", sentido: "horizontal", pasillos: 1, pasillo_ancho: 3.5, fondo: 6 }),
      ...(nave.sentido === "ninguno" && panel.conMedidas(nave) && { pasillos: 1, pasillo_ancho: 3.5 }),
      minimo: nave.minimo ?? "", precio: nave.precio ?? "",
    } : NUEVA;
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };

    const campo = (name, label, props = {}, clase = "") => {
      const id = "v-" + name;
      const control = el("input", { id, name, autocomplete: "off", required: true, ...(props.type === "number" && { inputmode: props.step === "1" ? "numeric" : "decimal" }), ...props });
      control.value = inicial[name] ?? "";
      return el("div", { class: "form-field " + clase }, el("label", { for: id }, label), control);
    };
    const medida = (name, label, min, max, step = "0.1") => campo(name, label, { type: "number", min, max, step }, "is-half");
    const opcion = (type, name, value, label, checked) => el("label", { class: "check" }, el("input", { type, name, value, checked }), label);
    const grupo = (titulo, nota, ...opciones) => el("fieldset", { class: "nave-group" }, el("legend", {}, titulo), el("div", { class: "checks" }, ...opciones), nota && el("p", { class: "muted" }, nota));

    const notaPrecio = el("p", { class: "muted", "aria-live": "polite" });
    const dibujo = el("div");
    const cuenta = el("div", { "aria-live": "polite" });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, nave ? "Guardar cambios" : "Guardar y cargar documentos");
    const baja = nave && button("Dar de baja", () => {
      if (!window.confirm("¿Dar de baja " + nave.nombre + "? Deja de recibir reservas.")) return;
      mostrarError("");
      conBoton(baja, "Dando de baja…", async () => {
        await api("DELETE", "/naves/" + nave.id);
        panel.marcarCambios(false);
        volver(nave.nombre + " dada de baja.");
      }).catch((fallo) => mostrarError(fallo.message));
    }, "btn-danger");

    const form = el("form", { class: "nave-form", novalidate: true },
      el("div", { class: "panel-card nave-card" },
        el("div", { class: "nave-grid" },
          campo("nombre", "Nombre", { maxlength: 100, placeholder: "Nave Norte" }),
          campo("ciudad", "Ciudad", { maxlength: 120 }),
          campo("direccion", "Dirección", { maxlength: 200 }, "is-wide")),
        ubicador(nave && Number.isFinite(nave.lat) && nave.lat !== 0 ? nave : null)),
      el("div", { class: "panel-card nave-card" },
        el("div", { class: "nave-grid" },
          medida("largo", "Largo (m)", 6, 300), medida("ancho", "Ancho (m)", 6, 200), medida("alto", "Alto para guardar (m)", 2, 30), medida("muelles", "Muelles", 0, 50, "1")),
        grupo("Pasillos", "Con los muelles abajo del dibujo: los verticales salen de los muelles hacia el fondo.",
          ...[["horizontal", "Horizontales"], ["vertical", "Verticales"], ["ninguno", "Sin pasillos"]].map(([valor, nombre]) => opcion("radio", "sentido", valor, nombre, inicial.sentido === valor))),
        el("div", { class: "nave-grid" },
          medida("pasillos", "Cantidad de pasillos", 1, 10, "1"), medida("pasillo_ancho", "Ancho de cada pasillo (m)", 0.5, 20), medida("fondo", "Metros para carga y descarga", 0, 100))),
      el("section", { class: "panel-card nave-card nave-preview", "aria-label": "Así queda la nave" }, dibujo, cuenta),
      el("div", { class: "panel-card nave-card" },
        grupo("Qué mercadería aceptás", "La carga general siempre está incluida. Alimentos, refrigerada y peligrosa piden su propio certificado.",
          ...ESPECIALES.map(([clave, nombre, patron]) => opcion("checkbox", clave, "si", nombre, patron.test(inicial.mercaderia || "")))),
        el("div", { class: "nave-grid" },
          medida("precio", "Precio por m² y día (€)", 0.01, 1000, "0.01"), medida("minimo", "Mínimo por reserva (€)", 0, 100000, "0.01"),
          campo("abre", "Abre a las", { type: "time" }, "is-half"), campo("cierra", "Cierra a las", { type: "time" }, "is-half")),
        notaPrecio,
        grupo("Cómo querés cobrar", "Los cobros los marcás vos. El efectivo solo se ofrece en reservas de menos de 1.000 € con IVA, que es el límite legal.",
          opcion("checkbox", "transferencia", "si", "Transferencia", inicial.formas_cobro.includes("transferencia") || !inicial.formas_cobro.length),
          opcion("checkbox", "efectivo", "si", "Efectivo", inicial.formas_cobro.includes("efectivo"))),
        error,
        el("div", { class: "dialog-actions" }, baja, guardar)));

    const leer = () => {
      const valores = Object.fromEntries(DIBUJO.map((name) => [name, Number(form.elements[name].value) || 0]));
      return { ...valores, nombre: form.elements.nombre.value, sentido: form.elements.sentido.value };
    };

    const pintar = () => {
      const datos = leer();
      const conPasillos = datos.sentido !== "ninguno";
      ["pasillos", "pasillo_ancho"].forEach((name) => { form.elements[name].closest(".form-field").hidden = !conPasillos; });
      const precio = Number(form.elements.precio.value);
      notaPrecio.textContent = (precio > 0 ? "Son unos " + euros(precio * plano.PALE_M2) + " por palé europeo y día, y la mitad si se apilan de a dos. " : "") + "Importes sin IVA. Si no querés un mínimo, poné 0.";
      const valida = DIBUJO.every((name) => form.elements[name].closest(".form-field").hidden || form.elements[name].checkValidity());
      if (!valida) {
        dibujo.replaceChildren();
        cuenta.replaceChildren(el("p", { class: "muted" }, "Completá las medidas para ver el dibujo."));
        return;
      }
      if (!plano.entra(datos)) {
        dibujo.replaceChildren(plano.dibujar({ ...datos, sentido: "ninguno", fondo: 0 }, []));
        cuenta.replaceChildren(el("p", { class: "is-bad" }, "Con esos pasillos y esa zona de carga no queda lugar para guardar. Achicá alguna medida."));
        return;
      }
      const util = plano.util(datos);
      const total = datos.largo * datos.ancho;
      dibujo.replaceChildren(plano.dibujar(datos, []));
      cuenta.replaceChildren(
        el("p", {}, el("strong", { class: "nave-big" }, numero(Math.round(util)) + " m²"), " para guardar"),
        el("p", { class: "muted" }, numero(Math.round(total)) + " m² en total. Se descuentan " + numero(Math.round(total) - Math.round(util)) + " m² de pasillos, carga y descarga. Con " + numero(datos.alto) + " m de alto son " + numero(Math.round(util * datos.alto)) + " m³."));
    };

    const problema = () => {
      for (const control of form.elements) {
        if (!control.name || !control.labels || !control.labels.length || control.closest(".form-field")?.hidden) continue;
        const nombre = control.labels[0].textContent;
        if (control.validity.valueMissing) return [control, "Falta completar: " + nombre + "."];
        if (control.type === "number" && !control.checkValidity()) {
          return [control, nombre + ": tiene que ser un número entre " + numero(control.min) + " y " + numero(control.max) + (control.step === "1" ? ", sin decimales." : ".")];
        }
        if (control.name === "coordenadas" && !leerCoordenadas(control.value)) return [control, "Ubicación: tocá el mapa, o pegá algo como 40.3083, -3.7327."];
      }
      if (!plano.entra(leer())) return [form.elements.fondo, "Con esos pasillos y esa zona de carga no queda lugar para guardar."];
      if (!form.elements.transferencia.checked && !form.elements.efectivo.checked) return [form.elements.transferencia, "Elegí al menos una forma de cobro."];
      if (form.elements.cierra.value <= form.elements.abre.value) return [form.elements.cierra, "La hora de cierre tiene que ser posterior a la de apertura."];
      return null;
    };

    form.addEventListener("input", (evento) => {
      panel.marcarCambios(true);
      evento.target.removeAttribute("aria-invalid");
      mostrarError("");
      pintar();
    });
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const malo = problema();
      mostrarError(malo ? malo[1] : "");
      if (malo) {
        malo[0].setAttribute("aria-invalid", "true");
        malo[0].focus();
        return;
      }
      const valor = (name) => form.elements[name].value.trim();
      const cuerpo = {
        ...Object.fromEntries(["nombre", "direccion", "ciudad", "precio", "minimo", "abre", "cierra", "sentido", ...DIBUJO].map((name) => [name, valor(name)])),
        ...leerCoordenadas(valor("coordenadas")),
        ...Object.fromEntries(ESPECIALES.map(([clave]) => [clave, form.elements[clave].checked])),
        formas_cobro: ["transferencia", "efectivo"].filter((forma) => form.elements[forma].checked),
      };
      const revisar = nave && nave.situacion === "aprobada" && (
        ["nombre", "direccion", "ciudad"].some((name) => cuerpo[name] !== nave[name]) || cuerpo.lat !== nave.lat || cuerpo.lng !== nave.lng
        || ESPECIALES.some(([clave, , patron]) => cuerpo[clave] !== patron.test(nave.mercaderia || "")));
      if (revisar && !window.confirm("Cambiaste el nombre, el lugar o la mercadería: TracPremium vuelve a revisar la nave y mientras tanto no recibe reservas. ¿Guardar igual?")) return;
      conBoton(guardar, "Guardando…", async () => {
        const respuesta = await api(nave ? "PUT" : "POST", PATH + "/naves" + (nave ? "/" + nave.id : ""), cuerpo);
        panel.marcarCambios(false);
        abrirAlVolver = nave ? null : respuesta.id;
        volver(!nave ? cuerpo.nombre + " guardada. Ahora cargá las fotos y los documentos."
          : "Guardamos los cambios de " + cuerpo.nombre + "." + (respuesta.a_revision ? " TracPremium la vuelve a revisar." : ""));
      }).catch((fallo) => mostrarError(fallo.message));
    });

    pintar();
    return form;
  };

  // ---------- Lista ----------

  let abrirAlVolver = null; // nave recién registrada: se le piden los documentos

  const tarjeta = (nave) => {
    const [clase, texto] = situacion(nave);
    const papeles = button("Documentos", () => abrirDocumentos(nave));
    papeles.setAttribute("aria-label", "Documentos de " + nave.nombre);
    const editar = enlace("Editar", "naves/" + nave.id);
    editar.setAttribute("aria-label", "Editar " + nave.nombre);
    return el("article", { class: "panel-card panel-row nave-booking" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, nave.nombre),
        el("span", {}, unir(nave.direccion, nave.ciudad)),
        el("span", { class: "signal muted" }, panel.conMedidas(nave)
          ? numero(nave.largo) + " × " + numero(nave.ancho) + " m, " + numero(nave.alto) + " m de alto. " + panel.cuantos(nave.muelles, "muelle", "muelles") + ". " + (nave.mercaderia || "Carga general") + "."
          : "Faltan las medidas: cargalas para alquilarla por metros."),
        nave.precio && el("span", { class: "signal muted" }, euros(nave.precio) + " por m² y día, " + (nave.minimo ? "mínimo " + euros(nave.minimo) + " por reserva" : "sin mínimo") + ". Cobrás " + cobros(nave) + ".")),
      el("strong", { class: "nave-note " + clase }, texto),
      el("div", { class: "panel-row-actions" }, papeles, editar));
  };

  const seccion = {
    titulo: "Mis naves",
    agregar: "Registrar nave",
    accion: () => { window.location.hash = "naves/nueva"; },
    suelta: true,
    vista: async (cual) => {
      const { naves } = await panel.traer();
      if (cual) {
        const nave = cual === "nueva" ? null : naves.find((otra) => String(otra.id) === cual);
        if (nave === undefined) throw new Error("No encontramos esa nave.");
        panel.encabezar({ titulo: nave ? "Editar " + nave.nombre : "Registrar nave", bajada: "El dibujo cambia con las medidas que pongas." + (nave ? "" : " Después cargás los documentos.") });
        return pagina(nave);
      }
      const nueva = naves.find((nave) => nave.id === abrirAlVolver);
      abrirAlVolver = null;
      if (nueva) setTimeout(() => abrirDocumentos(nueva), 0);
      if (!naves.length) {
        return el("div", { class: "panel-card" }, el("div", { class: "panel-empty" },
          el("p", {}, "Todavía no registraste ninguna nave."), enlace("Registrar nave", "naves/nueva", "btn-primary")));
      }
      return el("div", { class: "home" }, ...naves.map(tarjeta));
    },
  };

  return { abrirDocumentos, seccion, situacion };
};
