// Costos de cada viaje y sección Métricas del panel. Importes en euros, sin IVA.
window.TracPremiumCostos = (panel) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton } = panel;
  const PATH = "/transportista/viajes";

  const enteros = (valor) => euros(valor, 0);
  const cuantos = (cantidad, uno, varios) => numero(cantidad) + " " + (cantidad === 1 ? uno : varios);

  // ---------- Costo de un viaje ----------

  const CAMPOS = [
    { name: "cobrado", label: "Lo que cobrás (€)", step: "0.01", min: 0, max: 1000000 },
    { name: "km", label: "Kilómetros", step: "1", min: 1, max: 20000 },
    { name: "km_vacio", label: "Kilómetros en vacío", step: "1", min: 0, max: 20000, optional: true },
    { name: "consumo", label: "Consumo (litros cada 100 km)", step: "0.1", min: 1, max: 99.9 },
    { name: "precio_gasoil", label: "Gasoil (€ por litro)", step: "0.001", min: 0.1, max: 9.999 },
    { name: "peajes", label: "Peajes (€)", step: "0.01", min: 0, max: 100000, optional: true },
    { name: "otros", label: "Otros gastos (€)", step: "0.01", min: 0, max: 100000, optional: true },
  ];

  const resultado = (valor, terminado) => {
    const texto = valor < 0
      ? (terminado ? "Perdiste " : "Perdés ")
      : (terminado ? "Te quedaron " : "Te quedan ");
    return texto + euros(Math.abs(valor));
  };

  const kilos = (kg) => (kg >= 1000 ? (kg / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " t" : numero(Math.round(kg)) + " kg") + " de CO₂";
  const NOTA_HUELLA = "La huella es una estimación: litros de gasóleo por 3,31 kg de CO₂ equivalente, el valor por defecto de GLEC para la Unión Europea. Cuenta la producción y el uso del combustible, y también los kilómetros en vacío que cargues. No es un certificado.";
  const CO2_POR_LITRO = 3.31; // igual que en el servidor, utils/viajeCostos.js

  const centimos = (valor) => Math.round((valor + Number.EPSILON) * 100) / 100;

  const calcular = (datos) => {
    const km = datos.km + datos.km_vacio;
    const combustible = centimos((km * datos.consumo * datos.precio_gasoil) / 100);
    const gastado = centimos(combustible + datos.peajes + datos.otros);
    return { combustible, gastado, resultado: centimos(datos.cobrado - gastado), co2_kg: (km * datos.consumo * CO2_POR_LITRO) / 100 };
  };

  // De dónde salió lo que ya viene escrito, para que se revise.
  const notas = (viaje, propuesta) => {
    if (!propuesta) return [];
    return [
      propuesta.cobrado !== null && "Lo que cobrás es lo pactado en TracPremium" + (propuesta.gasto_cobro > 0 ? ", menos " + euros(propuesta.gasto_cobro) + " de la comisión de TracPremium y de Stripe" : "") + ". Si incluye IVA, corregilo.",
      propuesta.recorrido_repetido && "Los kilómetros, con carga y en vacío, y los peajes son los de la última vez que hiciste este recorrido.",
      propuesta.consumo === null && viaje.vehiculo && "El consumo queda guardado en la ficha del " + viaje.vehiculo.nombre + " para los próximos viajes.",
    ].filter(Boolean);
  };

  const abrir = async (viaje, titulo) => {
    const { costos, propuesta } = await api("GET", PATH + "/" + viaje.ref + "/costos");
    const inicial = costos || propuesta;
    const terminado = viaje.estado === "terminado";
    const error = el("p", { class: "form-error", role: "alert" });
    const detalle = el("span");
    const queda = el("strong");
    const huella = el("span");
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Guardar costos");

    const campo = ({ name, label, optional, ...limites }) => {
      const id = "k-" + name;
      const control = el("input", { id, name, type: "number", inputmode: limites.step === "1" ? "numeric" : "decimal", autocomplete: "off", required: !optional, ...limites });
      control.value = inicial[name] ?? "";
      return el("div", { class: "form-field" }, el("label", { for: id }, label + (optional ? " (opcional)" : "")), control);
    };

    const medido = el("input", { type: "checkbox", id: "k-medido", checked: Boolean(costos && costos.consumo_medido) });

    const form = el("form", { novalidate: true },
      ...notas(viaje, propuesta).map((nota) => el("p", { class: "muted cost-note" }, nota)),
      el("div", { class: "dialog-grid" }, ...CAMPOS.map(campo)),
      el("p", { class: "muted" }, "En vacío: lo que hizo sin carga para ir a buscarla o para volver. Suma al combustible y a la huella."),
      el("label", { class: "check", for: "k-medido" }, medido, "El consumo es medido (repostajes o telemetría), no estimado"),
      el("div", { class: "cost-result", "aria-live": "polite" }, detalle, queda, huella),
      el("p", { class: "muted" }, "Importes sin IVA. No descuenta sueldos, seguros ni cuotas del camión."),
      el("p", { class: "muted" }, NOTA_HUELLA),
      error,
      el("div", { class: "dialog-actions" }, guardar));

    const leer = () => Object.fromEntries(CAMPOS.map(({ name }) => [name, Number(form.elements[name].value) || 0]));

    const pintar = () => {
      const completo = CAMPOS.every(({ name, optional }) => optional || form.elements[name].value !== "");
      const cuenta = calcular(leer());
      detalle.textContent = "Combustible " + euros(cuenta.combustible) + ", gasto total " + euros(cuenta.gastado);
      queda.textContent = completo ? resultado(cuenta.resultado, terminado) : "Completá los datos para ver cuánto te queda";
      huella.textContent = cuenta.co2_kg > 0 ? "Huella de carbono: " + kilos(cuenta.co2_kg) : "";
      queda.className = completo && cuenta.resultado < 0 ? "is-bad" : "";
    };

    form.addEventListener("input", (event) => {
      event.target.removeAttribute("aria-invalid");
      error.classList.remove("is-visible");
      panel.marcarVentana(true);
      pintar();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (guardar.disabled) return;
      const mostrarError = (texto) => {
        error.textContent = texto;
        error.classList.toggle("is-visible", Boolean(texto));
      };
      mostrarError("");
      const malo = CAMPOS.find(({ name }) => !form.elements[name].checkValidity());
      if (malo) {
        const control = form.elements[malo.name];
        control.setAttribute("aria-invalid", "true");
        control.focus();
        mostrarError(malo.label + ": " + (control.validity.valueMissing
          ? "falta completarlo."
          : "tiene que ser un número entre " + malo.min.toLocaleString("es-ES") + " y " + malo.max.toLocaleString("es-ES") + (malo.step === "1" ? ", sin decimales." : ".")));
        return;
      }
      conBoton(guardar, "Guardando…", async () => {
        await api("PUT", PATH + "/" + viaje.ref + "/costos", { ...leer(), consumo_medido: medido.checked });
        panel.marcarVentana(false);
        panel.cerrarVentana();
        avisar("Costos guardados.");
        await panel.recargar();
      }).catch((fallo) => mostrarError(fallo.message));
    });

    pintar();
    panel.ventana("Costo del viaje", titulo, form);
    (CAMPOS.map(({ name }) => form.elements[name]).find((control) => !control.value) || guardar).focus();
  };

  // Línea con lo que deja el viaje, para la lista de Viajes.
  const linea = (viaje, titulo) => {
    const { costos } = viaje;
    const terminado = viaje.estado === "terminado";
    const boton = button(costos ? "Ver costos" : "Cargar costos", () => conBoton(boton, "Abriendo…", () => abrir(viaje, titulo))
      .catch((fallo) => avisar(fallo.message)));
    boton.setAttribute("aria-label", boton.textContent + ", " + titulo);
    return el("div", { class: "trip-cost" },
      el("div", {},
        el("strong", { class: costos && costos.resultado < 0 ? "is-bad" : "" }, costos ? resultado(costos.resultado, terminado) : "Costo sin cargar"),
        el("span", { class: "muted" }, costos
          ? (terminado ? "Cobraste " : "Cobrás ") + euros(costos.cobrado) + (terminado ? " y gastaste " : " y gastás ") + euros(costos.gastado) + " en " + numero(costos.km_total) + " km. Huella: " + kilos(costos.co2_kg)
          : "Cargá lo que cobrás y lo que gastás para saber cuánto te queda.")),
      boton);
  };

  // ---------- Métricas ----------

  const nombreMes = (mes, month) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month, ...(month === "long" && { year: "numeric" }) })
    .format(new Date(mes + "-15T00:00:00Z"));

  const tarjeta = (titulo, valor, detalle, clase = "") => el("section", { class: "panel-card metric" },
    el("h2", {}, titulo), el("strong", { class: clase }, valor), el("p", { class: "muted" }, detalle));

  // Un mes puede dar pérdida: las barras salen de la línea del cero, para arriba o para abajo.
  const ALTO = 170;
  const barras = (meses) => {
    const maximo = Math.max(0, ...meses.map((mes) => mes.resultado));
    const minimo = Math.min(0, ...meses.map((mes) => mes.resultado));
    const escala = ALTO / (maximo - minimo || 1);
    return el("ul", { class: "bars" }, ...meses.map(({ mes, con_costos: conCostos, resultado: valor }) => {
      const barra = el("span", { class: "bar" + (valor < 0 ? " is-loss" : ""), "aria-hidden": "true" });
      barra.style.height = Math.max(conCostos ? 2 : 0, Math.abs(valor) * escala) + "px";
      const texto = el("span", { class: "bar-value", "aria-hidden": "true" }, conCostos ? numero(Math.round(valor)) : "–");
      const arriba = el("div", { class: "bar-up" });
      const abajo = el("div", { class: "bar-down" });
      arriba.style.height = maximo * escala + 24 + "px";
      abajo.style.height = -minimo * escala + (minimo < 0 ? 24 : 0) + "px";
      (valor < 0 ? abajo : arriba).append(...(valor < 0 ? [barra, texto] : [texto, barra]));
      const lectura = nombreMes(mes, "long") + ": " + (conCostos ? resultado(valor, true).toLowerCase() + " en " + cuantos(conCostos, "viaje", "viajes") : "sin costos cargados");
      return el("li", { title: lectura },
        el("span", { class: "sr-only" }, lectura), arriba, abajo,
        el("span", { class: "bar-month", "aria-hidden": "true" }, nombreMes(mes, "short")));
    }));
  };

  const ranking = (titulo, bajada, filas, detalle, campo = "resultado", mostrar = enteros, accion = null) => {
    const maximo = Math.max(...filas.map((fila) => fila[campo]), 0);
    return el("section", { class: "panel-card metric" },
      el("h2", {}, titulo),
      el("p", { class: "muted" }, bajada),
      el("ul", { class: "ranking" }, ...filas.map((fila) => {
        const barra = el("span", { class: "ranking-bar", "aria-hidden": "true" }, el("span"));
        barra.firstChild.style.width = (maximo > 0 && fila[campo] > 0 ? (fila[campo] / maximo) * 100 : 0) + "%";
        return el("li", {},
          el("div", {}, el("strong", {}, fila.nombre), el("strong", { class: fila[campo] < 0 ? "is-bad" : "" }, mostrar(fila[campo]))),
          barra,
          el("span", { class: "muted" }, detalle(fila)),
          accion && accion(fila));
      })));
  };

  const porcentaje = (parte, total) => Math.round((parte / total) * 100);

  const resumen = (datos, esteMes) => {
    const { cobrado, gastado, resultado: queda, entregas } = datos;
    const cargados = datos.con_costos > 0;
    return [
      datos.sin_costos > 0 && el("p", { class: "metric-missing" },
        (datos.sin_costos === 1 ? "Falta cargar los costos de 1 viaje terminado" : "Falta cargar los costos de " + numero(datos.sin_costos) + " viajes terminados")
          + ", así que no entra" + (datos.sin_costos === 1 ? "" : "n") + " en los importes. ",
        el("a", { href: "#viajes/sin-costos" }, "Cargarlos")),
      el("div", { class: "metric-tiles" },
        tarjeta("Cobrado", cargados ? enteros(cobrado) : "Sin datos", cuantos(datos.con_costos, "viaje con costos", "viajes con costos")),
        tarjeta("Gastado", cargados ? enteros(gastado) : "Sin datos", "Combustible, peajes y otros"),
        tarjeta(queda < 0 ? "Perdiste" : "Te quedó", cargados ? enteros(Math.abs(queda)) : "Sin datos",
          cobrado > 0 && queda >= 0 ? porcentaje(queda, cobrado) + " de cada 100 € cobrados" : "Lo cobrado menos lo gastado", queda < 0 ? "is-bad" : ""),
        tarjeta("Entregas a tiempo", entregas.total ? porcentaje(entregas.a_tiempo, entregas.total) + " %" : "Sin datos",
          entregas.total ? numero(entregas.a_tiempo) + " de " + numero(entregas.total) + ", el día previsto o antes" : esteMes ? "Todavía no terminó ningún viaje este mes" : "Todavía no terminó ningún viaje")),
    ].filter(Boolean);
  };

  // El informe para el cliente: se elige el período y se abre el PDF.
  const pedirInforme = ({ clave, nombre }) => {
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date()).slice(0, 7);
    const mesAntes = (cantidad) => new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5)) - 1 - cantidad, 1)).toISOString().slice(0, 7);
    const anio = Number(hoy.slice(0, 4));
    const periodos = [
      ["Este mes", hoy, hoy],
      ["El mes pasado", mesAntes(1), mesAntes(1)],
      ["Los últimos 6 meses", mesAntes(5), hoy],
      ["Este año", anio + "-01", hoy],
      ["El año pasado", anio - 1 + "-01", anio - 1 + "-12"],
    ];
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };
    const elegido = el("select", { id: "h-periodo" }, ...periodos.map(([texto], indice) => el("option", { value: indice }, texto)));
    elegido.value = "2";
    const abrirInforme = button("Ver informe", () => {
      const [, desde, hasta] = periodos[elegido.value];
      mostrarError("");
      conBoton(abrirInforme, "Preparando…", () => panel.verArchivo({
        url: "/api" + PATH + "/huella/pdf?" + new URLSearchParams({ cliente: clave, desde, hasta }),
        nombre: "huella-" + desde + "-" + hasta + ".pdf",
      }, mostrarError));
    }, "btn-primary is-last");
    panel.ventana("Informe de huella", nombre, el("div", {},
      el("div", { class: "form-field" }, el("label", { for: "h-periodo" }, "Período"), elegido),
      el("p", { class: "muted" }, "Trae cada envío con su peso, distancia y emisiones, y explica cómo se calculó. Aclara que no es un certificado."),
      error,
      el("div", { class: "dialog-actions" }, abrirInforme)));
    elegido.focus();
  };

  const huella = (datos) => {
    const porCo2 = (filas) => [...filas].sort((a, b) => b.co2_kg - a.co2_kg);
    const detalle = (fila) => numero(fila.litros) + " litros en " + numero(fila.km) + " km";
    return el("section", { class: "metrics-body", "aria-label": "Huella de carbono" },
      el("div", { class: "metric-tiles" },
        tarjeta("Huella de carbono", kilos(datos.co2_kg), numero(datos.litros) + " litros de gasóleo en " + cuantos(datos.con_costos, "viaje", "viajes")),
        tarjeta("Por cada 100 km", datos.km > 0 ? kilos((datos.co2_kg / datos.km) * 100) : "Sin datos", numero(datos.km) + " km recorridos")),
      el("div", { class: "metric-pair" },
        ranking("Huella por cliente", "Para pasarle a cada uno la de sus cargas", porCo2(datos.clientes), (fila) => numero(fila.litros) + " litros de gasóleo", "co2_kg", kilos,
          (fila) => {
            const boton = button("Informe en PDF", () => pedirInforme(fila));
            boton.setAttribute("aria-label", "Informe en PDF de " + fila.nombre);
            return boton;
          }),
        ranking("Huella por camión", "Lo que emitió cada uno", porCo2(datos.camiones), detalle, "co2_kg", kilos)),
      el("p", { class: "muted" }, NOTA_HUELLA));
  };

  const vista = (metricas) => {
    if (!metricas.semestre.terminados) {
      return el("div", { class: "panel-card" }, el("div", { class: "panel-empty" },
        el("p", {}, "Las métricas aparecen cuando termines el primer viaje. Podés ir cargando los costos desde Viajes."),
        el("a", { class: "btn btn-outline", href: "#viajes" }, "Ver viajes")));
    }
    const cuerpo = el("div", { class: "metrics-body", "aria-live": "polite" });
    const PERIODOS = [["mes", "Este mes"], ["semestre", "Últimos 6 meses"]];
    const elegir = (clave) => {
      const datos = metricas[clave];
      botones.forEach((boton, indice) => boton.setAttribute("aria-pressed", String(PERIODOS[indice][0] === clave)));
      cuerpo.replaceChildren(
        ...resumen(datos, clave === "mes"),
        el("section", { class: "panel-card metric" }, el("h2", {}, "Lo que te quedó por mes, en euros"), barras(metricas.por_mes)),
        ...(datos.con_costos ? [el("div", { class: "metric-pair" },
          ranking("Por cliente", "Lo que te quedó de cada uno", datos.clientes, (fila) =>
            "Cobraste " + enteros(fila.cobrado) + (fila.cobrado > 0 && fila.resultado >= 0 ? ", te quedó el " + porcentaje(fila.resultado, fila.cobrado) + " %" : "")),
          ranking("Por camión", "Lo que dejó cada uno", datos.camiones, (fila) =>
            unir(numero(fila.km) + " km", fila.por_km !== null && euros(fila.por_km) + " por km"))),
        huella(datos)] : []));
    };
    const botones = PERIODOS.map(([clave, nombre]) => button(nombre, () => elegir(clave)));
    elegir(metricas.mes.terminados ? "mes" : "semestre");
    return el("div", { class: "metrics" },
      el("div", { class: "panel-filters", role: "group", "aria-label": "Período" }, ...botones),
      cuerpo,
      el("p", { class: "muted" }, "Cuenta los viajes terminados, en euros y sin IVA. No descuenta sueldos, seguros ni cuotas de los camiones. Si un viaje lleva cargas de varios clientes, los importes se reparten según el peso de cada una, y la huella según las toneladas y los kilómetros."));
  };

  return {
    linea,
    resultado,
    seccion: {
      titulo: "Métricas",
      suelta: true,
      vista: async () => vista((await api("GET", PATH + "/metricas")).metricas),
    },
  };
};
