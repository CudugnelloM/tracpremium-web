// Sección Inicio del panel: lo que está pasando y lo que falta resolver, con datos de las demás secciones.
window.TracPremiumInicio = (panel) => {
  const { el, button, api, unir, avisar, conBoton, viajes, costos, ubicacion } = panel;
  const VISIBLES = 5;
  const RANURAS = ["chofer", "vehiculo", "remolque"];

  const enlace = (texto, hash, clase = "btn-outline") => el("a", { class: "btn " + clase, href: "#" + hash }, texto);
  const cuantos = (cantidad, uno, varios) => cantidad + " " + (cantidad === 1 ? uno : varios);

  // Primero lo que está en la ruta; después, lo que sale antes. Sin fecha, al final.
  const ordenar = (lista) => lista
    .filter((viaje) => viaje.estado !== "terminado")
    .sort((a, b) => (b.estado === "en_curso") - (a.estado === "en_curso")
      || (a.inicio || "9").localeCompare(b.inicio || "9"));

  const bajada = (activos) => {
    const enCurso = activos.filter((viaje) => viaje.estado === "en_curso").length;
    const sinAsignar = activos.filter((viaje) => viaje.estado === "planificado" && viaje.falta.length).length;
    const partes = [
      enCurso && cuantos(enCurso, "viaje en curso", "viajes en curso"),
      sinAsignar && cuantos(sinAsignar, "viaje sin asignar", "viajes sin asignar"),
    ].filter(Boolean);
    if (partes.length) return partes.join(" y ") + ".";
    return activos.length ? "Todos los viajes están asignados." : "No hay viajes activos.";
  };

  const accion = (viaje, posicion) => {
    const nombre = viajes.nombre(viaje);
    const falta = viaje.estado === "planificado" && RANURAS.find((ranura) => viaje.falta.includes(ranura));
    let control;
    if (falta) {
      control = button("Elegir " + viajes.ranura(viaje, falta).toLowerCase(), () => conBoton(control, "Abriendo…", () => viajes.asignar(viaje, falta))
        .catch((error) => avisar(error.message)), "btn-primary");
    } else {
      control = posicion ? enlace("Ver ubicación", "ubicacion") : enlace("Ver viaje", "viajes");
    }
    control.setAttribute("aria-label", control.textContent + ", " + nombre);
    return control;
  };

  const fila = (viaje, ubicado) => {
    const [estado, claseEstado] = viajes.estado(viaje);
    const [documentos, claseDocumentos] = viajes.documentos(viaje);
    const [claseSenal, senal] = ubicado ? ubicacion.senal(ubicado) : ["muted", viajes.periodo(viaje)];
    const quienes = RANURAS.map((ranura) => viaje[ranura] && viaje[ranura].nombre);
    return el("div", { class: "panel-row home-trip" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, viajes.nombre(viaje)),
        el("span", { class: "muted" }, unir(...quienes) || "Sin chofer ni vehículo")),
      el("div", { class: "home-status" },
        el("span", { class: "badge " + claseEstado }, estado),
        el("span", { class: "signal " + claseSenal }, senal),
        documentos && el("span", { class: "signal " + claseDocumentos }, documentos),
        viaje.costos && el("span", { class: "signal " + (viaje.costos.resultado < 0 ? "is-bad" : "muted") }, costos.resultado(viaje.costos.resultado))),
      el("div", { class: "panel-row-actions" }, accion(viaje, ubicado && ubicado.posicion)));
  };

  // La primera línea dice cuántos tienen algo pendiente y la segunda, el más grave.
  const GRAVEDAD = ["is-bad", "is-warn"];
  const ficha = ({ titulo, lista, unidad, nombre, clave, vacio }) => {
    const avisos = lista
      .map((registro) => ({ registro, resumen: panel.resumenDocumentos(registro.resumen_documentos) }))
      .filter(({ resumen: [clase] }) => clase)
      .sort((a, b) => GRAVEDAD.indexOf(a.resumen[0]) - GRAVEDAD.indexOf(b.resumen[0]));
    const [peor] = avisos;
    return el("section", { class: "panel-card home-card" },
      el("h2", {}, titulo),
      el("p", {}, el("strong", { class: "home-count" }, String(lista.length)), " " + unidad),
      !lista.length && el("p", { class: "muted" }, vacio),
      lista.length > 0 && !peor && el("p", { class: "muted" }, "Todos los documentos están al día."),
      peor && el("p", {}, cuantos(avisos.length, "tiene", "tienen") + " documentos para revisar.",
        el("span", { class: "signal " + peor.resumen[0] }, nombre(peor.registro).trim() + ". " + peor.resumen[1])),
      enlace("Ver " + titulo.toLowerCase(), clave));
  };

  return {
    titulo: "Tu flota hoy",
    agregar: "Cargar viaje",
    accion: () => { window.location.hash = "viajes/nuevo"; },
    suelta: true,
    vista: async () => {
      const [{ viajes: todos }, { vehiculos }, { choferes }, ubicados, avisoCuenta] = await Promise.all([
        api("GET", viajes.path),
        api("GET", "/transportista/vehiculos"),
        api("GET", "/flota/choferes"),
        api("GET", ubicacion.path).then((data) => data.ubicacion).catch(() => []), // sin señal, el resto sirve igual
        panel.avisoCuenta(),
      ]);
      const activos = ordenar(todos);
      panel.bajada(bajada(activos));
      const filas = activos.slice(0, VISIBLES).map((viaje) => fila(viaje, ubicados.find((otro) => otro.ref === viaje.ref)));
      return el("div", { class: "home" },
        avisoCuenta,
        el("section", { class: "panel-card", "aria-label": "Viajes en curso y próximos" },
          ...filas,
          !filas.length && el("p", { class: "panel-empty" }, "Cargá un viaje de un cliente tuyo, o van a aparecer acá los que te asignen en TracPremium."),
          activos.length > VISIBLES && el("p", { class: "home-more" }, enlace("Ver los " + activos.length + " viajes activos", "viajes"))),
        el("div", { class: "home-cards" },
          ficha({
            titulo: "Vehículos", lista: vehiculos, unidad: "en la flota", clave: "vehiculos",
            nombre: (vehiculo) => vehiculo.matricula, vacio: "Agregá el primero para poder asignarle viajes.",
          }),
          ficha({
            titulo: "Choferes", lista: choferes, unidad: "en el equipo", clave: "choferes",
            nombre: (chofer) => chofer.nombre + " " + (chofer.apellido || ""), vacio: "Agregá el primero, o sumate si también conducís.",
          }),
          el("section", { class: "home-card home-coop" },
            el("h2", {}, "TracCooperativo"),
            el("p", {}, "Talleres, paradas y avisos de la ruta, cargados por otros transportistas."),
            enlace("Entrar", "cooperativo", "btn-primary"))));
    },
  };
};
