// Lugares de carga y descarga: cómo se escriben y la ventana para elegirlos o guardarlos.
// Un lugar es { ciudad, direccion, codigo_postal, pais }; la carga lo lleva en origen_* y destino_*.
const TracPremiumTextoLugar = (() => {
  const nombres = new Intl.DisplayNames(["es"], { type: "region" });
  const pais = (codigo) => (codigo ? nombres.of(codigo) : "");
  const deCarga = (carga, campo) => (carga[campo] ? {
    ciudad: carga[campo], direccion: carga[campo + "_direccion"], codigo_postal: carga[campo + "_cp"], pais: carga[campo + "_pais"],
  } : null);
  return {
    pais,
    deCarga,
    // Para títulos y listas: el país solo si no es España.
    ciudad: (carga, campo) => carga[campo] + (carga[campo + "_pais"] && carga[campo + "_pais"] !== "ES" ? " (" + pais(carga[campo + "_pais"]) + ")" : ""),
    enCarga: (lugar, campo) => ({
      [campo]: lugar.ciudad, [campo + "_direccion"]: lugar.direccion || "", [campo + "_cp"]: lugar.codigo_postal || "", [campo + "_pais"]: lugar.pais || "",
    }),
    detalle: (lugar) => [lugar.direccion, lugar.codigo_postal, pais(lugar.pais)].filter(Boolean).join(", "),
    clave: (lugar) => (lugar
      ? [lugar.pais, lugar.ciudad, lugar.direccion, lugar.codigo_postal].map((dato) => (dato || "").trim().toLowerCase().replace(/\s+/g, " ")).join("|") : ""),
  };
})();

window.TracPremiumLugares = (panel, elegir, { lugares, paises }) => {
  const { button, unir } = panel;
  const { clave, detalle } = TracPremiumTextoLugar;

  const ficha = {
    path: "/transportista/lugares",
    agregar: "Agregar lugar",
    editar: "Editar lugar",
    nota: "Queda guardado para los próximos viajes.",
    baja: "Quitar de la lista",
    confirmar: (lugar) => "¿Quitar " + lugar.ciudad + " de tus lugares? Los viajes que ya lo usan no cambian.",
    campos: [
      { name: "pais", label: "País", options: paises.map(({ codigo, nombre }) => [codigo, nombre]), inicial: "ES" },
      { name: "ciudad", label: "Ciudad", max: 100 },
      { name: "direccion", label: "Dirección", max: 150, optional: true, full: true, placeholder: "Calle y número, polígono o nave" },
      { name: "codigo_postal", label: "Código postal", max: 12, optional: true },
      { name: "nombre", label: "Cómo lo llamás", max: 100, optional: true, placeholder: "Depósito norte" },
    ],
  };

  const abrir = ({ titulo, actual, cliente, alElegir }) => {
    const volver = () => abrir({ titulo, actual, cliente, alElegir });
    const opcion = (lugar, resto) => ({
      ...lugar,
      nombre: lugar.nombre || lugar.ciudad,
      detalle: unir(lugar.nombre && lugar.ciudad, detalle(lugar)),
      elegido: Boolean(actual) && clave(lugar) === clave(actual),
      lugar,
      ...resto,
    });
    const editar = (lugar) => () => panel.abrirFicha(lugar, ficha, (respuesta) => {
      lugares.splice(lugares.indexOf(lugar), 1, ...(respuesta.lugar ? [respuesta.lugar] : []));
      volver();
    });
    const opciones = lugares.map((lugar) => opcion(lugar, { editar: editar(lugar) }));
    if (cliente && cliente.municipio) {
      const suyo = { ciudad: cliente.municipio, direccion: cliente.direccion, codigo_postal: cliente.codigo_postal, pais: "ES" };
      if (!lugares.some((lugar) => clave(lugar) === clave(suyo))) {
        opciones.unshift(opcion(suyo, { nota: "Dirección de " + cliente.razon_social }));
      }
    }
    elegir({
      titulo,
      opciones,
      vacio: "Todavía no guardaste ningún lugar.",
      extra: button("Agregar lugar nuevo", () => panel.abrirFicha(null, ficha, ({ lugar }) => {
        // Si ya estaba guardado, la API devuelve el mismo.
        const previo = lugares.findIndex((otro) => otro.id === lugar.id);
        if (previo < 0) lugares.push(lugar);
        else lugares[previo] = lugar;
        alElegir(lugar);
      })),
      alElegir: async ({ lugar }) => {
        panel.cerrarVentana();
        alElegir(lugar);
      },
    });
  };

  return { abrir, otraHora: (codigo) => paises.some((pais) => pais.codigo === codigo && pais.otra_hora) };
};
