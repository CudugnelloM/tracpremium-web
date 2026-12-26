// Agenda, Gastos y Mis datos del dueño de carga.
window.TracPremiumCargaCuenta = (panel) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton, cuantos, tarjeta, cajaError, dia } = panel;
  const { clave, detalle, enMapa } = TracPremiumTextoLugar;
  const enteros = (valor) => euros(valor, 0);

  // ---------- Agenda ----------

  const agenda = {
    titulo: "Agenda",
    bajada: "Tus lugares de carga y destinatarios, para no escribirlos de nuevo.",
    agregar: "Agregar lugar",
    accion: () => panel.lugares().agregar(() => panel.recargar()),
    suelta: true,
    vista: async () => {
      const { cargas, lugares: lista } = await panel.traer();
      if (!lista.length) return panel.vacio("Todavía no guardaste ningún lugar.", button("Agregar lugar", agenda.accion, "btn-primary"));
      const lugares = panel.lugares();
      const volver = () => panel.recargar();
      const usos = (lugar) => cargas.reduce((suma, carga) => suma + [carga.origen, ...carga.entregas].filter((otro) => clave(otro) === clave(lugar)).length, 0);
      return el("div", { class: "panel-card" }, ...lista.map((lugar) => {
        const nombre = lugar.nombre || lugar.ciudad;
        const confirmado = enMapa(lugar);
        const con = (control) => {
          control.setAttribute("aria-label", control.textContent + ", " + nombre);
          return control;
        };
        return el("div", { class: "panel-row" },
          el("div", { class: "panel-row-main" },
            el("strong", {}, nombre),
            el("span", { class: "signal muted" }, unir(lugar.nombre && lugar.ciudad, detalle(lugar))),
            unir(lugar.contacto, lugar.telefono, lugar.horario) && el("span", { class: "signal muted" }, unir(lugar.contacto, lugar.telefono, lugar.horario && "horario: " + lugar.horario)),
            el("span", { class: "signal " + (confirmado ? "is-good" : "is-bad") }, confirmado ? "Confirmado en el mapa" : "Falta confirmarlo en el mapa"),
            usos(lugar) > 0 && el("span", { class: "signal muted" }, "Usado en " + cuantos(usos(lugar), "carga", "cargas"))),
          el("div", { class: "panel-row-actions" },
            con(button(confirmado ? "Ver en el mapa" : "Confirmar en el mapa", () => lugares.confirmar(lugar, volver), confirmado ? "btn-outline" : "btn-primary")),
            con(button("Editar", () => lugares.editar(lugar, volver))),
            con(panel.enlace("Cargar acá", "cargas/nueva/origen/" + lugar.id)),
            con(panel.enlace("Entregar acá", "cargas/nueva/destino/" + lugar.id))));
      }));
    },
  };

  // ---------- Gastos ----------

  const nombreMes = (mes, month) => panel.comoFecha(mes + "-15", { month, ...(month === "long" && { year: "numeric" }) });
  let mesElegido = null;

  const gastos = {
    titulo: "Gastos",
    suelta: true,
    vista: async () => {
      const { ahora, cargas } = await panel.traer();
      const cerradas = cargas.filter((carga) => carga.estado === "entregada");
      if (!cerradas.length) return panel.vacio("Los gastos aparecen cuando confirmes la primera entrega.");
      const mesDe = (carga) => (carga.confirmada_en || panel.ultima(carga).entrega_en || carga.carga_en).slice(0, 7);
      const meses = Array.from({ length: 6 }, (_, indice) => {
        const fecha = new Date(ahora.slice(0, 7) + "-15T00:00:00Z");
        fecha.setUTCMonth(fecha.getUTCMonth() - 5 + indice);
        return fecha.toISOString().slice(0, 7);
      });
      const deMes = (mes) => cerradas.filter((carga) => mesDe(carga) === mes);
      const suma = (lista) => lista.reduce((total, carga) => total + carga.precio + carga.comision, 0);
      if (!meses.includes(mesElegido)) mesElegido = [...meses].reverse().find((mes) => deMes(mes).length) || meses[5];
      const maximo = Math.max(...meses.map((mes) => suma(deMes(mes))), 1);
      const caja = el("div", { class: "home" });
      const dato = (titulo, valor, nota) => el("section", { class: "panel-card metric" }, el("h2", {}, titulo), el("strong", {}, valor), el("p", { class: "muted" }, nota));

      const pintar = () => {
        const lista = deMes(mesElegido);
        const gastado = suma(lista);
        const conPales = lista.filter((carga) => carga.pallets);
        const pales = conPales.reduce((total, carga) => total + carga.pallets, 0);
        const porTransportista = new Map();
        lista.forEach((carga) => porTransportista.set(carga.transportista.nombre, [...(porTransportista.get(carga.transportista.nombre) || []), carga]));
        const filas = [...porTransportista].map(([nombre, suyas]) => ({ nombre, suyas, total: suma(suyas) })).sort((a, b) => b.total - a.total);
        const deben = cerradas.filter(panel.seDebe).sort((a, b) => panel.vence(a).localeCompare(panel.vence(b)));
        const retenidas = cargas.filter((carga) => panel.seguro(carga) && carga.pago_estado === "retenido");
        caja.replaceChildren(
          tarjeta("Lo que gastaste por mes", el("p", { class: "muted" }, "En euros y sin IVA. Tocá un mes para ver el detalle."),
            el("div", { class: "months", role: "group", "aria-label": "Elegir mes" }, ...meses.map((mes) => {
              const valor = suma(deMes(mes));
              const barra = el("i");
              barra.style.height = (valor / maximo) * 100 + "%";
              return el("button", {
                type: "button", class: "month", "aria-pressed": String(mes === mesElegido), "aria-label": nombreMes(mes, "long") + ": " + enteros(valor),
                onclick: () => {
                  mesElegido = mes;
                  pintar();
                  caja.querySelector('.month[aria-pressed="true"]').focus();
                },
              }, el("strong", {}, valor ? numero(Math.round(valor)) : "–"), el("span", { class: "month-bars", "aria-hidden": "true" }, barra), nombreMes(mes, "short"));
            }))),
          el("div", { class: "metric-tiles" },
            dato("Gastado", enteros(gastado), "En " + nombreMes(mesElegido, "long")),
            dato("Cargas entregadas", numero(lista.length), "Con la entrega confirmada"),
            dato("Por carga", lista.length ? enteros(gastado / lista.length) : "Sin datos", "En promedio"),
            dato("Por palé", pales ? euros(suma(conPales) / pales) : "Sin datos", pales ? "Sobre " + cuantos(pales, "palé", "palés") : "Ese mes no hubo cargas con palés")),
          el("div", { class: "nave-pair" },
            tarjeta("Por transportista", filas.length ? el("ul", { class: "ranking" }, ...filas.map(({ nombre, suyas, total }) => {
              const barra = el("span", { class: "ranking-bar", "aria-hidden": "true" }, el("span"));
              barra.firstChild.style.width = (total / filas[0].total) * 100 + "%";
              return el("li", {}, el("div", {}, el("strong", {}, nombre), el("strong", {}, enteros(total))), barra, el("span", { class: "muted" }, cuantos(suyas.length, "carga", "cargas")));
            })) : el("p", { class: "muted" }, "Ese mes no hubo entregas.")),
            tarjeta("Por pagar", deben.length ? el("div", {}, ...deben.map((carga) => el("div", { class: "panel-row" },
              el("div", { class: "panel-row-main" }, el("strong", {}, euros(carga.precio * (1 + panel.IVA))),
                el("span", { class: "signal muted" }, unir(carga.transportista.nombre, "carga " + carga.id)),
                el("span", { class: "signal " + (panel.vence(carga) < ahora.slice(0, 10) ? "is-bad" : "muted") }, (panel.vence(carga) < ahora.slice(0, 10) ? "Venció el " : "Vence el ") + dia(panel.vence(carga)))),
              panel.enlace("Ver carga", "cargas/" + carga.id)))) : el("p", { class: "muted" }, "No debés nada."),
            retenidas.length > 0 && el("p", { class: "muted" }, "Además hay " + euros(retenidas.reduce((total, carga) => total + panel.total(carga), 0)) + " retenidos en " + cuantos(retenidas.length, "carga", "cargas") + " sin confirmar."))));
      };
      pintar();
      return caja;
    },
  };

  // ---------- Mis datos ----------

  const TIPOS = [["empresa", "Empresa"], ["autonomo", "Autónomo"], ["persona_fisica", "Persona física"]];
  const ESTADOS_DOC = {
    APROBADO: ["Aprobado", "is-good"],
    RECHAZADO: ["Rechazado. Subilo de nuevo", "is-bad"],
    REQUIERE_ACTUALIZACION: ["Hay que actualizarlo", "is-bad"],
    VENCIDO: ["Vencido", "is-bad"],
  };

  const datosFiscales = (perfil) => {
    const [error, mostrarError] = cajaError();
    const previo = perfil || {};
    const campo = (name, label, props = {}, clase = "") => {
      const control = el("input", { id: "m-" + name, name, type: "text", autocomplete: "off", ...props });
      control.value = previo[name] || "";
      return el("div", { class: "form-field " + clase }, el("label", { for: "m-" + name }, label), control);
    };
    const tipo = el("select", { id: "m-tipo_generador", name: "tipo_generador" }, ...TIPOS.map(([codigo, nombre]) => el("option", { value: codigo, selected: codigo === previo.tipo_generador }, nombre)));
    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, "Guardar datos");
    const terminos = !previo.terminos && el("input", { type: "checkbox", id: "m-terminos" });
    const form = el("form", { novalidate: true },
      el("div", { class: "dialog-grid" },
        el("div", { class: "form-field" }, el("label", { for: "m-tipo_generador" }, "Tipo"), tipo),
        campo("nif_cif_vat", "NIF", { maxlength: 50 }),
        campo("razon_social", "Razón social", { maxlength: 200 }, "is-full"),
        campo("nombre_representante", "Representante", { maxlength: 200 }),
        campo("email_facturacion", "Correo para facturas", { type: "email", maxlength: 150 }),
        campo("domicilio_fiscal", "Domicilio fiscal", { maxlength: 400 }, "is-full")),
      terminos && el("div", { class: "checks" }, el("div", { class: "check" }, terminos,
        el("label", { for: "m-terminos" }, "Acepto los ", el("a", { href: "./TerminosYCondiciones.html", target: "_blank", rel: "noopener" }, "términos"), " y declaro que los datos son reales"))),
      error, el("div", { class: "dialog-actions" }, guardar));
    form.addEventListener("input", () => { mostrarError(""); panel.marcarCambios(true); });
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      const valores = Object.fromEntries([...new FormData(form)].map(([nombre, valor]) => [nombre, valor.trim()]));
      const exige = { empresa: ["nif_cif_vat", "razon_social", "nombre_representante"], autonomo: ["nif_cif_vat"], persona_fisica: [] }[valores.tipo_generador];
      const falta = [...exige, "domicilio_fiscal"].find((nombre) => !valores[nombre]);
      const malo = falta ? form.elements[falta] : !form.elements.email_facturacion.checkValidity() ? form.elements.email_facturacion : terminos && !terminos.checked ? terminos : null;
      if (malo) {
        mostrarError(falta ? "Falta completar: " + malo.labels[0].textContent + "." : malo === terminos ? "Tenés que aceptar los términos." : "El correo no es válido.");
        malo.focus();
        return;
      }
      conBoton(guardar, "Guardando…", async () => {
        await api("PUT", "/generadores/perfil-fiscal", valores);
        if (terminos) await api("POST", "/generadores/aceptar-terminos", { terminos: true, declaracion_datos_reales: true });
        panel.marcarCambios(false);
        await panel.recargar();
        avisar("Datos guardados.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    return tarjeta("Datos de facturación", form);
  };

  const documentos = (titulo, lista, subidos, nota) => {
    const [error, mostrarError] = cajaError();
    const fila = (doc) => {
      const subido = subidos.find((otro) => otro.tipo_documento === doc.tipo);
      const [texto, clase] = !doc.cargado ? [doc.obligatorio ? "Falta" : "Sin cargar", doc.obligatorio ? "is-bad" : "muted"] : ESTADOS_DOC[doc.estado] || ["TracPremium lo está revisando", "is-warn"];
      const archivo = el("input", { type: "file", accept: "application/pdf,image/jpeg,image/png", hidden: true });
      // Los certificados llevan vencimiento; los documentos de la cuenta, no.
      const vence = "vence_en" in doc && el("input", { type: "date", id: "v-" + doc.tipo, min: panel.hoyEnEspana() });
      if (vence) vence.value = doc.vence_en || "";
      const subir = button(doc.cargado ? "Reemplazar" : "Subir", () => {
        if (vence && !(vence.value >= panel.hoyEnEspana())) {
          mostrarError(doc.nombre + (vence.value ? ": esa fecha ya pasó." : ": primero poné la fecha de vencimiento."));
          vence.focus();
          return;
        }
        // El backend deja en revisión toda la cuenta con cualquier archivo nuevo.
        if (!panel.datos().cuenta.habilitada || window.confirm("TracPremium revisa cada archivo nuevo. Hasta que lo apruebe no vas a poder publicar cargas ni aceptar ofertas. ¿Seguir?")) archivo.click();
      });
      subir.setAttribute("aria-label", subir.textContent + " " + doc.nombre);
      archivo.addEventListener("change", () => {
        if (!archivo.files[0]) return;
        const datos = new FormData();
        datos.append("tipo_documento", doc.tipo);
        if (vence) datos.append("fecha_vencimiento", vence.value);
        datos.append("documento", archivo.files[0]);
        archivo.value = "";
        mostrarError("");
        conBoton(subir, "Subiendo…", async () => {
          await api("POST", "/documentos/subir", datos);
          await panel.recargar();
          avisar(doc.nombre + ": lo recibimos. TracPremium lo va a revisar.");
        }).catch((fallo) => mostrarError(fallo.message));
      });
      const url = subido && subido.url_segura;
      const ver = url && button("Ver", () => panel.verArchivo({ url, nombre: doc.nombre }, mostrarError));
      if (ver) ver.setAttribute("aria-label", "Ver " + doc.nombre);
      return el("div", { class: "panel-row" },
        el("div", { class: "panel-row-main" }, el("strong", {}, doc.nombre), el("span", { class: clase }, texto),
          subido && subido.comentario_rechazo && doc.estado !== "APROBADO" && el("span", { class: "signal" }, "Motivo: " + subido.comentario_rechazo)),
        vence && el("div", { class: "form-field doc-date" }, el("label", { for: vence.id }, "Vence el"), vence),
        el("div", { class: "panel-row-actions" }, ver, subir, archivo));
    };
    return tarjeta(titulo, el("p", { class: "muted" }, nota), error, el("div", {}, ...lista.map(fila)));
  };

  const datos = {
    titulo: "Mis datos",
    suelta: true,
    vista: async () => {
      const [{ perfil, cuenta }, { documentos: subidos }] = await Promise.all([panel.traer(), api("GET", "/documentos/mis-documentos")]);
      return el("div", { class: "home" }, datosFiscales(perfil), cuenta.documentos.length > 0 && documentos("Documentos", cuenta.documentos, subidos, "PDF, JPG o PNG. Los revisa TracPremium antes de habilitarte a publicar."),
        documentos("Certificados para mercancía especial", cuenta.certificados, subidos, "Subí solo los que necesites. Con frío o mercancía peligrosa hace falta tenerlo aprobado para publicar."));
    },
  };

  return { agenda, gastos, datos };
};
