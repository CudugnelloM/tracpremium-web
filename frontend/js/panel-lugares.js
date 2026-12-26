// Lugares de carga y descarga: cómo se escriben, la ventana para elegirlos y la confirmación en el mapa.
// Un lugar es { ciudad, direccion, codigo_postal, pais, lat, lng }; la carga lo lleva en origen_* y destino_*.
const TracPremiumTextoLugar = (() => {
  const nombres = new Intl.DisplayNames(["es"], { type: "region" });
  const pais = (codigo) => (codigo ? nombres.of(codigo) : "");
  const deCarga = (carga, campo) => (carga[campo] ? {
    ciudad: carga[campo], direccion: carga[campo + "_direccion"], codigo_postal: carga[campo + "_cp"], pais: carga[campo + "_pais"],
    lat: carga[campo + "_lat"] ?? null, lng: carga[campo + "_lng"] ?? null,
  } : null);
  return {
    pais,
    deCarga,
    // Para títulos y listas: el país solo si no es España.
    ciudad: (carga, campo) => carga[campo] + (carga[campo + "_pais"] && carga[campo + "_pais"] !== "ES" ? " (" + pais(carga[campo + "_pais"]) + ")" : ""),
    enCarga: (lugar, campo) => ({
      [campo]: lugar.ciudad, [campo + "_direccion"]: lugar.direccion || "", [campo + "_cp"]: lugar.codigo_postal || "", [campo + "_pais"]: lugar.pais || "",
      [campo + "_lat"]: lugar.lat ?? null, [campo + "_lng"]: lugar.lng ?? null,
    }),
    detalle: (lugar) => [lugar.direccion, lugar.codigo_postal, pais(lugar.pais)].filter(Boolean).join(", "),
    enMapa: (lugar) => Boolean(lugar) && Number.isFinite(lugar.lat) && Number.isFinite(lugar.lng),
    clave: (lugar) => (lugar
      ? [lugar.pais, lugar.ciudad, lugar.direccion, lugar.codigo_postal].map((dato) => (dato || "").trim().toLowerCase().replace(/\s+/g, " ")).join("|") : ""),
  };
})();

// `path`: los lugares de cada panel. `agenda`: con contacto y horario, como los usa el dueño de carga.
window.TracPremiumLugares = (panel, elegir, { lugares, paises, path, agenda }) => {
  const { el, button, api, unir, conBoton } = panel;
  const { clave, detalle, enMapa } = TracPremiumTextoLugar;

  const ficha = {
    path,
    agregar: "Agregar lugar",
    editar: "Editar lugar",
    nota: "Queda guardado para la próxima vez. Después lo confirmás en el mapa.",
    baja: "Quitar de la lista",
    confirmar: (lugar) => "¿Quitar " + (lugar.nombre || lugar.ciudad) + " de tus lugares? " + (agenda ? "Las cargas" : "Los viajes") + " que ya lo usan no cambian.",
    // Con otra dirección, el punto de antes ya no vale: se vuelve a confirmar.
    conservar: (lugar, datos) => ({
      ...(clave(lugar) === clave(datos) && { lat: lugar.lat, lng: lugar.lng }),
      ...(!agenda && { contacto: lugar.contacto, telefono: lugar.telefono, horario: lugar.horario }),
    }),
    campos: [
      ...(agenda ? [{ name: "nombre", label: "Nombre del lugar o del destinatario", max: 100, full: true, placeholder: "Mercado Levante" }] : []),
      { name: "pais", label: "País", options: paises.map(({ codigo, nombre }) => [codigo, nombre]), inicial: "ES" },
      { name: "ciudad", label: "Ciudad", max: 100 },
      { name: "direccion", label: "Dirección", max: 150, optional: true, full: true, placeholder: "Calle y número, polígono o nave" },
      { name: "codigo_postal", label: "Código postal", max: 12, optional: true },
      ...(agenda ? [
        { name: "contacto", label: "Persona de contacto", max: 100, optional: true },
        { name: "telefono", label: "Teléfono", max: 30, type: "tel", optional: true },
        { name: "horario", label: "Horario", max: 100, optional: true, placeholder: "8 a 14" },
      ] : [{ name: "nombre", label: "Cómo lo llamás", max: 100, optional: true, placeholder: "Depósito norte" }]),
    ],
  };

  // Lo que devuelve la API reemplaza al que había en la lista.
  const anotar = (lugar) => {
    const previo = lugares.findIndex((otro) => otro.id === lugar.id);
    if (previo < 0) lugares.push(lugar);
    else lugares[previo] = lugar;
    return lugar;
  };

  const confirmar = (lugar, alConfirmar) => {
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };
    const ubicador = window.TracPremiumUbicador(panel, {
      id: "lugar-coordenadas",
      ayuda: "Tocá el mapa en la entrada para camiones, o pegá las coordenadas de Google Maps.",
      inicial: enMapa(lugar) ? lugar : null,
    });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Confirmar este punto");
    const form = el("form", { novalidate: true, oninput: () => mostrarError("") }, ubicador.nodo, error, el("div", { class: "dialog-actions" }, guardar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const punto = ubicador.punto();
      if (!punto) {
        mostrarError("Marcá el lugar en el mapa, o pegá algo como 40.3083, -3.7327.");
        form.elements.coordenadas.focus();
        return;
      }
      conBoton(guardar, "Guardando…", async () => {
        // El de un viaje viejo o la dirección de un cliente todavía no están en la lista.
        const suyo = lugar.id ? lugar : lugares.find((otro) => clave(otro) === clave(lugar));
        const datos = { ...lugar, ...suyo, ...punto };
        const respuesta = await api(suyo ? "PUT" : "POST", path + (suyo ? "/" + suyo.id : ""), datos);
        panel.cerrarVentana();
        alConfirmar(anotar(respuesta.lugar));
      }).catch((fallo) => mostrarError(fallo.message));
    });
    panel.ventana("Confirmar " + (lugar.nombre || lugar.ciudad) + " en el mapa", unir(lugar.nombre && lugar.ciudad, detalle(lugar)), form);
    if (enMapa(lugar)) return;
    api("POST", path + "/ubicar", lugar).then(({ punto }) => {
      if (punto && form.isConnected && !ubicador.punto()) ubicador.poner(punto);
    }).catch(() => {}); // se marca a mano
  };

  const agregar = (alGuardar) => panel.abrirFicha(null, ficha, ({ lugar }) => {
    anotar(lugar);
    // Si ya estaba guardado, la API devuelve el mismo, con su punto.
    if (enMapa(lugar)) alGuardar(lugar);
    else confirmar(lugar, alGuardar);
  });

  const editar = (lugar, alTerminar) => panel.abrirFicha(lugar, ficha, (respuesta) => {
    if (!respuesta.lugar) {
      lugares.splice(lugares.indexOf(lugar), 1);
      alTerminar();
      return;
    }
    anotar(respuesta.lugar);
    if (enMapa(respuesta.lugar)) alTerminar();
    else confirmar(respuesta.lugar, alTerminar);
  });

  const abrir = ({ titulo, actual, cliente, alElegir }) => {
    const volver = () => abrir({ titulo, actual, cliente, alElegir });
    const opcion = (lugar, resto) => ({
      ...lugar,
      nombre: lugar.nombre || lugar.ciudad,
      detalle: unir(lugar.nombre && lugar.ciudad, detalle(lugar)),
      elegido: Boolean(actual) && clave(lugar) === clave(actual),
      aviso: enMapa(lugar) ? "" : "Falta confirmarlo en el mapa",
      lugar,
      ...resto,
    });
    const opciones = lugares.map((lugar) => opcion(lugar, { editar: () => editar(lugar, volver) }));
    if (cliente && cliente.municipio) {
      const suyo = { ciudad: cliente.municipio, direccion: cliente.direccion, codigo_postal: cliente.codigo_postal, pais: "ES" };
      if (!lugares.some((lugar) => clave(lugar) === clave(suyo))) {
        opciones.unshift(opcion(suyo, { aviso: "Dirección de " + cliente.razon_social + ". Falta confirmarla en el mapa" }));
      }
    }
    elegir({
      titulo,
      opciones,
      vacio: "Todavía no guardaste ningún lugar.",
      extra: button("Agregar lugar nuevo", () => agregar(alElegir)),
      alElegir: async ({ lugar }) => {
        panel.cerrarVentana();
        if (enMapa(lugar)) alElegir(lugar);
        else confirmar(lugar, alElegir);
      },
    });
  };

  // El recuadro de un lugar en un formulario: qué se eligió y si está confirmado en el mapa.
  const ranura = ({ campo, titulo, lugar, cliente = () => null, alCambiar }) => {
    const nombre = el("strong");
    const donde = el("span", { class: "muted" });
    const estado = el("span", { class: "signal" });
    const cual = titulo.toLowerCase();
    let actual = null;
    const poner = (nuevo) => {
      actual = nuevo;
      nombre.textContent = nuevo ? nuevo.nombre || nuevo.ciudad : "Sin elegir";
      donde.textContent = nuevo ? unir(nuevo.nombre && nuevo.ciudad, detalle(nuevo)) : "";
      estado.hidden = !nuevo;
      estado.className = "signal " + (enMapa(nuevo) ? "is-good" : "is-bad");
      estado.textContent = enMapa(nuevo) ? "Confirmado en el mapa" : "Falta confirmarlo en el mapa";
      boton.textContent = nuevo ? "Cambiar" : "Elegir";
      boton.setAttribute("aria-label", boton.textContent + " " + cual);
      ver.hidden = !nuevo;
      ver.textContent = enMapa(nuevo) ? "Ver en el mapa" : "Confirmar en el mapa";
      ver.setAttribute("aria-label", ver.textContent + ", " + cual);
    };
    const elegido = (foco) => (nuevo) => {
      poner(nuevo);
      alCambiar(nuevo);
      foco.focus();
    };
    const boton = button("Elegir", () => abrir({ titulo: "Elegir " + cual, actual, cliente: cliente(), alElegir: elegido(boton) }));
    const ver = button("", () => confirmar(actual, elegido(ver)));
    boton.dataset.lugar = campo;
    poner(lugar);
    return {
      lugar: () => actual,
      poner,
      nodo: el("div", { class: "trip-slot is-place" },
        el("div", {}, el("span", { class: "muted" }, titulo), nombre, donde, estado),
        el("div", { class: "panel-row-actions" }, ver, boton)),
    };
  };

  return { agregar, confirmar, editar, ranura, otraHora: (codigo) => paises.some((pais) => pais.codigo === codigo && pais.otra_hora) };
};
