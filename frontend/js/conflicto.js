// Un problema reportado en una carga: lo que dijo cada parte y dónde contestar. Lo usan los tres paneles.
window.TracPremiumConflicto = (base) => {
  const { el, button, api, avisar, conBoton, ventana, cerrarVentana, marcarVentana, verArchivo } = base;
  const NOMBRE = { cargador: "El dueño de la carga", transportista: "El transportista", tracpremium: "TracPremium" };
  const momento = (iso) => new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));

  // `yo` es quien mira: cargador, transportista o tracpremium.
  const hilo = (conflicto, yo, mostrarError) => {
    const globo = ({ autor, texto, creado_en: cuando, archivo }) => {
      const ver = archivo && button("Ver " + (/^image\//.test(archivo.mimetype) ? "la foto" : "el archivo"),
        () => { mostrarError(""); conBoton(ver, "Abriendo…", () => verArchivo(archivo, mostrarError)); });
      return el("div", { class: "chat-bubble" + (autor === yo ? " is-mine" : "") },
        el("span", { class: "muted" }, (autor === yo ? "Vos" : NOMBRE[autor]) + ", " + momento(cuando)),
        el("span", {}, texto), ver);
    };
    return el("div", { class: "chat", tabindex: "0", role: "log", "aria-label": "Lo que dijo cada parte" },
      globo({ autor: conflicto.abierto_por, texto: conflicto.descripcion || "No escribió ningún detalle.", creado_en: conflicto.creada_en }),
      ...conflicto.mensajes.map(globo));
  };

  const abrir = async (cargaId) => {
    const { conflicto } = await api("GET", "/conflictos/" + cargaId);
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };
    const lista = hilo(conflicto, conflicto.parte, mostrarError);
    const texto = el("textarea", { id: "respuesta", rows: 3, maxlength: 2000 });
    const archivo = el("input", { type: "file", id: "prueba", accept: "application/pdf,image/jpeg,image/png" });
    const enviar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Enviar");
    const form = conflicto.abierto && el("form", {
      novalidate: true,
      oninput: () => { marcarVentana(Boolean(texto.value.trim() || archivo.files[0])); mostrarError(""); },
      onsubmit: (evento) => {
        evento.preventDefault();
        if (enviar.disabled) return;
        if (!texto.value.trim()) {
          mostrarError("Escribí tu mensaje.");
          texto.focus();
          return;
        }
        const datos = new FormData();
        datos.append("texto", texto.value.trim());
        if (archivo.files[0]) datos.append("documento", archivo.files[0]);
        conBoton(enviar, "Enviando…", async () => {
          await api("POST", "/conflictos/" + cargaId + "/mensajes", datos);
          marcarVentana(false);
          cerrarVentana();
          avisar("Mensaje enviado. Lo ven TracPremium y la otra parte.");
        }).catch((fallo) => mostrarError(fallo.message));
      },
    },
      el("div", { class: "form-field" }, el("label", { for: "respuesta" }, conflicto.abierto_por === conflicto.parte ? "Agregar algo más" : "Tu versión"), texto),
      el("div", { class: "form-field" }, el("label", { for: "prueba" }, "Foto o documento (opcional)"), archivo, el("span", { class: "muted" }, "JPG, PNG o PDF.")),
      el("p", { class: "muted" }, "Lo que escribas lo leen TracPremium y la otra parte."),
      error, el("div", { class: "dialog-actions" }, enviar));
    ventana(conflicto.motivo, "Carga " + cargaId + ". " + (conflicto.abierto ? "TracPremium decide con lo que cuenten los dos." : "TracPremium ya lo resolvió."),
      lista, form || error);
    lista.scrollTop = lista.scrollHeight;
    if (form) texto.focus();
  };

  // El botón que abre la ventana desde la ficha de la carga o del viaje.
  const boton = (cargaId, texto, clase) => {
    const nodo = button(texto, () => conBoton(nodo, "Abriendo…", () => abrir(cargaId)).catch((fallo) => avisar(fallo.message)), clase);
    return nodo;
  };

  return { boton, hilo };
};
