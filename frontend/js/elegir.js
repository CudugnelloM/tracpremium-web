// Ventana para elegir de una lista: chofer, vehículo, cliente o lugar.
window.TracPremiumElegir = ({ el, button, unir, conBoton, paraBuscar, ventana }) => ({ titulo, bajada, opciones, alElegir, vacio, extra }) => {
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
  ventana(titulo, bajada,
    el("div", { class: "form-field" }, el("label", { for: "pickSearch" }, "Buscar"), buscar), error, lista, extra);
  buscar.focus();
};
