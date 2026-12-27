// Plan de la flota, arriba de la lista de Vehículos: qué tramo le toca a la empresa por sus camiones.
window.TracPremiumPlan = ({ el, button, api, euros, fecha, ventana }) => {
  const camiones = (cantidad) => cantidad + " " + (cantidad === 1 ? "camión" : "camiones");
  const rango = ({ desde, hasta }) => {
    if (!hasta) return "Más de " + camiones(desde - 1);
    return desde === hasta ? camiones(hasta) : "De " + desde + " a " + camiones(hasta);
  };
  const precio = (tramo) => (tramo.precio === null ? "A convenir" : euros(tramo.precio) + " al mes");
  const planDe = (tramo) => (tramo.precio === null ? "un plan a convenir" : "el plan de " + precio(tramo));

  const lineas = (plan) => {
    const { corresponde, contratado } = plan;
    const tengo = "Tenés " + camiones(plan.camiones);
    if (!plan.se_cobra) {
      return [tengo + ". Por ahora no se cobra suscripción.",
        "Cuando empiece a cobrarse, te corresponde " + planDe(corresponde) + "."];
    }
    if (!plan.activa) return [tengo + ". Te corresponde " + planDe(corresponde) + ".", "Todavía no tenés una suscripción activa. Se contrata desde la app.", "is-warn"];
    const cubre = contratado && "tu plan cubre " + (contratado.hasta === 1 ? "uno" : "hasta " + contratado.hasta);
    if (plan.estado === "cambia_al_renovar") {
      return [tengo + " y " + cubre + ".",
        "No se corta nada. Desde la renovación" + (plan.vence ? " del " + fecha(plan.vence.slice(0, 10)) : "") + " te corresponde " + planDe(corresponde) + ".", "is-warn"];
    }
    if (plan.estado === "sin_actualizar") {
      return [tengo + " y " + cubre + ".",
        "Tus viajes y documentos siguen igual. Para agregar otro camión, te corresponde " + planDe(corresponde) + ".", "is-bad"];
    }
    if (contratado && contratado.desde > corresponde.desde) {
      return [tengo + " y " + cubre + ".", "Con esta cantidad te alcanza " + planDe(corresponde) + "."];
    }
    return [tengo + " y " + (cubre || "tu plan está a convenir") + ".", contratado && "Pagás " + precio(contratado) + "."];
  };

  const verPlanes = (plan) => ventana("Planes por cantidad de camiones", "Paga solo la empresa. Los choferes y los remolques no suman.",
    el("div", {}, ...plan.tramos.map((tramo) => el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, rango(tramo)),
        tramo.codigo === plan.corresponde.codigo && el("span", { class: "muted" }, "El que te corresponde hoy"),
        plan.contratado && tramo.codigo === plan.contratado.codigo && el("span", { class: "muted" }, "El que tenés contratado")),
      el("span", {}, precio(tramo))))),
    el("p", { class: "muted" }, "Para más de 40 camiones, escribinos a ",
      el("a", { href: "mailto:admin@tracpremium.com" }, "admin@tracpremium.com"), "."));

  // Si no se puede cargar, la lista de vehículos sirve igual.
  return async (caja, vigente) => {
    const plan = await api("GET", "/subscriptions/flota").then((data) => data.plan).catch(() => null);
    if (!plan || !vigente()) return;
    const [titulo, detalle, tono] = lineas(plan);
    caja.replaceChildren(el("div", { class: "panel-row" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, titulo),
        detalle && el("span", { class: tono || "muted" }, detalle)),
      el("div", { class: "panel-row-actions" }, button("Ver planes", () => verPlanes(plan)))));
    caja.hidden = false;
  };
};
