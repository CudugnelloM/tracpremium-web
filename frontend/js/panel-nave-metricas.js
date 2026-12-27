// Métricas del dueño de nave: ingresos, costos y ocupación de los últimos meses. Importes sin IVA.
window.TracPremiumNaveMetricas = (panel) => {
  const { el, button, api, euros, avisar, conBoton, PATH } = panel;
  const ALTO = 150;
  const enteros = (valor) => euros(valor, 0);
  const nombreMes = (mes, month = "long") => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month }).format(new Date(mes + "-15T00:00:00Z"));

  let elegida = 0; // 0: todas las naves
  let mes = null;

  const sumar = (naves, cual) => naves.map((nave) => nave.por_mes.find((otro) => otro.mes === cual)).reduce((total, uno) => {
    ["ingresos", "costos", "transferencia", "efectivo", "stripe"].forEach((campo) => { total[campo] += uno[campo]; });
    return total;
  }, { mes: cual, ingresos: 0, costos: 0, transferencia: 0, efectivo: 0, stripe: 0 });
  // Se resta lo que se ve en pantalla, ya redondeado, para que la cuenta cierre.
  const ganancia = ({ ingresos, costos }) => Math.round(ingresos) - Math.round(costos);
  const color = (valor) => (valor < 0 ? "is-bad" : "");

  const barra = (parte, clase = "ranking-bar") => {
    const nodo = el("div", { class: clase, "aria-hidden": "true" }, el("span"));
    nodo.firstChild.style.width = Math.min(100, Math.round(parte * 100)) + "%";
    return nodo;
  };

  const abrirCosto = (naves) => {
    const error = el("p", { class: "form-error", role: "alert" });
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Agregar costo");
    const campo = (id, label, control) => el("div", { class: "form-field" }, el("label", { for: id }, label), control);
    const form = el("form", { novalidate: true, oninput: () => panel.marcarVentana(true) },
      el("div", { class: "dialog-grid" },
        campo("c-nombre", "Concepto", el("input", { id: "c-nombre", name: "nombre", maxlength: 80, required: true, placeholder: "Alquiler", autocomplete: "off" })),
        campo("c-importe", "Importe (€)", el("input", { id: "c-importe", name: "importe", type: "number", min: 0.01, max: 1000000, step: "0.01", inputmode: "decimal", required: true })),
        campo("c-nave", "Nave", el("select", { id: "c-nave", name: "nave" }, ...naves.map((nave) => el("option", { value: nave.id }, nave.nombre)))),
        campo("c-repite", "Se repite", el("select", { id: "c-repite", name: "repite" }, el("option", { value: "si" }, "Todos los meses"), el("option", { value: "no" }, "Solo este mes")))),
      error, el("div", { class: "dialog-actions" }, guardar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const mostrarError = (texto) => {
        error.textContent = texto;
        error.classList.toggle("is-visible", Boolean(texto));
      };
      const { nombre, importe, nave, repite } = form.elements;
      const malo = nombre.value.trim().length < 2 ? nombre : importe.checkValidity() ? null : importe;
      mostrarError(malo ? (malo === nombre ? "Falta completar: Concepto." : "Importe: tiene que ser un número mayor que 0.") : "");
      if (malo) {
        malo.focus();
        return;
      }
      conBoton(guardar, "Guardando…", async () => {
        await api("POST", PATH + "/naves/" + nave.value + "/costos", { nombre: nombre.value.trim(), importe: importe.value, mes, todos_los_meses: repite.value === "si" });
        panel.marcarVentana(false);
        panel.cerrarVentana();
        await panel.recargar();
        avisar("Costo agregado.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    panel.ventana("Agregar costo", "Sin IVA. Se resta de lo que ganás desde " + nombreMes(mes) + ".", form);
    form.elements.nombre.focus();
  };

  const filaCosto = (nave, costo) => {
    const unico = costo.desde === costo.hasta;
    const quitar = button("Quitar", () => {
      if (!window.confirm(unico ? "¿Quitar " + costo.nombre + "?" : "¿Quitar " + costo.nombre + " desde " + nombreMes(mes) + "? Los meses anteriores no cambian.")) return;
      conBoton(quitar, "Quitando…", async () => {
        await api("DELETE", PATH + "/costos/" + costo.id + "?mes=" + mes);
        await panel.recargar();
        avisar(costo.nombre + (unico ? " quitado." : " ya no cuenta desde " + nombreMes(mes) + "."));
      }).catch((fallo) => avisar(fallo.message));
    });
    quitar.setAttribute("aria-label", "Quitar " + costo.nombre + " de " + nave.nombre);
    return el("div", { class: "nave-cost" },
      el("div", {}, el("strong", {}, costo.nombre), el("span", { class: "signal muted" }, (elegida ? "" : nave.nombre + ", ") + (unico ? "solo este mes" : "todos los meses"))),
      el("span", {}, euros(costo.importe)), quitar);
  };

  const porNave = (nave) => {
    const cuenta = nave.por_mes.find((otro) => otro.mes === mes);
    const gana = ganancia(cuenta);
    const medidor = cuenta.ocupacion !== null && barra(cuenta.ocupacion / 100, "nave-goal");
    if (medidor && cuenta.equilibrio) {
      const marca = el("i");
      marca.style.left = Math.min(100, cuenta.equilibrio) + "%";
      medidor.append(marca);
    }
    const nota = cuenta.ocupacion === null ? "Cargá sus medidas para ver cuánto se ocupa."
      : "Ocupada al " + cuenta.ocupacion + " %. " + (!cuenta.costos ? "Todavía no cargaste costos."
        : cuenta.equilibrio > 100 ? "Ni llena cubre los costos con este precio." : cuenta.equilibrio ? "Con " + cuenta.equilibrio + " % cubre los costos." : "");
    return el("div", { class: "nave-line" },
      el("div", { class: "nave-card-head" }, el("strong", {}, nave.nombre), el("strong", { class: color(gana) }, enteros(gana))),
      el("p", { class: "muted" }, enteros(cuenta.ingresos) + " de ingresos y " + enteros(cuenta.costos) + " de costos"),
      medidor, el("p", {}, nota));
  };

  const vista = (datos) => {
    const caja = el("div", { class: "home" });
    const pintar = (foco) => {
      const naves = datos.naves.filter((nave) => !elegida || nave.id === elegida);
      const historia = datos.meses.map((otro) => sumar(naves, otro));
      const cuenta = historia.find((otro) => otro.mes === mes);
      const gana = ganancia(cuenta);
      const maximo = Math.max(1, ...historia.flatMap((otro) => [otro.ingresos, otro.costos]));
      const deben = panel.datos().reservas.filter((reserva) => panel.seDebe(reserva) && naves.some((nave) => nave.id === reserva.id_nave));

      const columnas = historia.map((otro) => {
        const lectura = nombreMes(otro.mes) + ": ingresos " + enteros(otro.ingresos) + ", costos " + enteros(otro.costos) + ", ganancia " + enteros(ganancia(otro));
        const par = el("span", { class: "month-bars", "aria-hidden": "true" }, el("i"), el("i"));
        par.children[0].style.height = (otro.ingresos / maximo) * ALTO + "px";
        par.children[1].style.height = (otro.costos / maximo) * ALTO + "px";
        return el("button", { type: "button", class: "month", title: lectura, "aria-label": lectura, "aria-pressed": String(otro.mes === mes), "data-foco": "mes-" + otro.mes, onclick: () => { mes = otro.mes; pintar("mes-" + otro.mes); } },
          par, el("strong", {}, nombreMes(otro.mes, "short")), el("span", { class: color(ganancia(otro)) }, enteros(ganancia(otro)).replace(/\s?€/, "")));
      });
      const filtros = [[0, "Todas las naves"], ...datos.naves.map((nave) => [nave.id, nave.nombre])].map(([id, nombre]) => {
        const boton = button(nombre, () => { elegida = id; pintar("nave-" + id); });
        boton.setAttribute("aria-pressed", String(id === elegida));
        boton.dataset.foco = "nave-" + id;
        return boton;
      });
      const formas = [["transferencia", "Transferencia"], ["efectivo", "Efectivo"], ["stripe", "Con tarjeta, por TracPremium"]];
      const costos = naves.flatMap((nave) => nave.costos.filter((costo) => costo.desde <= mes && (!costo.hasta || costo.hasta >= mes)).map((costo) => filaCosto(nave, costo)));

      caja.replaceChildren(...[
        datos.naves.length > 1 && el("div", { class: "panel-filters", role: "group", "aria-label": "Elegir nave" }, ...filtros),
        el("section", { class: "panel-card nave-card" },
          el("div", { "aria-live": "polite" },
            el("h2", { class: "nave-gain " + color(gana) }, (gana < 0 ? "Perdiste " : "Ganaste ") + enteros(Math.abs(gana)) + " en " + nombreMes(mes)),
            el("p", {}, "Entraron ", el("strong", {}, enteros(cuenta.ingresos)), " y los costos fueron ", el("strong", {}, enteros(cuenta.costos)), "."),
            mes === datos.meses[datos.meses.length - 1] && el("p", { class: "muted" }, "El mes no terminó. Cuenta lo ya reservado y los costos del mes entero.")),
          el("ul", { class: "legend" }, el("li", {}, el("span", { class: "is-income" }), "Ingresos"), el("li", {}, el("span", { class: "is-cost" }), "Costos"), el("li", { class: "muted" }, "Abajo, la ganancia en euros. Tocá un mes para verlo.")),
          el("div", { class: "months", role: "group", "aria-label": "Elegir mes" }, ...columnas)),
        el("div", { class: "nave-pair" },
          el("section", { class: "panel-card nave-card" },
            el("div", { class: "nave-card-head" }, el("h2", {}, "Costos"), button("Agregar costo", () => abrirCosto(naves), "btn-primary")),
            el("div", {}, ...costos),
            !costos.length && el("p", { class: "muted" }, "Cargá el alquiler, la luz, el personal o el seguro para saber cuánto te queda.")),
          el("div", { class: "home" },
            el("section", { class: "panel-card nave-card" }, el("h2", {}, "Por nave"), ...naves.map(porNave)),
            el("section", { class: "panel-card nave-card" }, el("h2", {}, "Cómo te pagan"),
              ...formas.map(([forma, nombre]) => {
                const parte = cuenta.ingresos ? cuenta[forma] / cuenta.ingresos : 0;
                return el("div", {}, el("div", { class: "nave-card-head" }, el("span", {}, nombre), el("span", {}, el("strong", {}, enteros(cuenta[forma])), " (" + Math.round(parte * 100) + " %)")), barra(parte));
              })),
            el("section", { class: "panel-card nave-card" }, el("h2", {}, "Falta cobrar " + euros(deben.reduce((suma, reserva) => suma + reserva.precio, 0))),
              ...deben.map((reserva) => el("div", { class: "nave-line nave-card-head" },
                el("div", {}, el("strong", {}, panel.quien(reserva)), el("p", { class: "muted" }, panel.cobro(reserva))),
                button("Ver reserva", () => panel.abrirReserva(reserva)))),
              !deben.length && el("p", { class: "muted" }, "No te deben nada.")))),
      ].filter(Boolean));
      if (foco) caja.querySelector('[data-foco="' + foco + '"]')?.focus();
    };
    pintar();
    return caja;
  };

  return {
    titulo: "Métricas",
    bajada: "Importes sin IVA. Cada reserva cuenta en el mes en que entra la mercadería.",
    suelta: true,
    vista: async () => {
      const [datos] = await Promise.all([api("GET", PATH + "/metricas"), panel.traer()]);
      if (!datos.naves.length) {
        return el("div", { class: "panel-card" }, el("div", { class: "panel-empty" }, el("p", {}, "Las métricas aparecen cuando registres tu primera nave."), panel.enlace("Registrar nave", "naves/nueva", "btn-primary")));
      }
      if (!datos.meses.includes(mes)) mes = datos.meses[datos.meses.length - 1];
      if (!datos.naves.some((nave) => nave.id === elegida)) elegida = 0;
      return vista(datos);
    },
  };
};
