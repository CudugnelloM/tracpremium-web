// Publicar o editar una carga: lugares confirmados en el mapa, una o varias entregas, recorrido, mercancía y precio.
window.TracPremiumCargaPublicar = (panel) => {
  const { el, button, api, numero, euros, conBoton, avisar, PATH, IVA, PAGOS, cuantos } = panel;
  const { clave, enMapa } = TracPremiumTextoLugar;
  const COMISION = 0.03; // en lo que se paga por TracPremium, y otro tanto si es urgente
  const MAX_ENTREGAS = 15;
  // Palés que entran en el piso de un tráiler.
  const PALES = { europeo: ["Europeo (120 × 80)", 33], americano: ["Americano (120 × 100)", 26], display: ["Display (80 × 60)", 66] };
  const CAMIONES = [["trailer", "Tráiler"], ["rigido", "Camión rígido"], ["remolque", "Remolque"], ["furgon", "Furgón"], ["furgoneta", "Furgoneta"]];
  const REQUISITOS = [["frio", "Frío"], ["adr", "Mercancía peligrosa (ADR)"], ["lona", "Lona"], ["plataforma", "Plataforma"], ["sanitario", "Sanitario"],
    ["farmacia", "Farmacia"], ["residuos", "Residuos"], ["animales", "Animales"]];
  const CLASES_ADR = ["1", "2.1", "2.2", "2.3", "3", "4.1", "4.2", "4.3", "5.1", "5.2", "6.1", "6.2", "7", "8", "9"];

  const campo = (id, etiqueta, valor, { opciones, opcional, clase = "", ...props } = {}) => {
    const control = opciones
      ? el("select", { id }, ...opciones.map(([codigo, texto]) => el("option", { value: codigo, selected: codigo === valor }, texto)))
      : el(props.rows ? "textarea" : "input", { id, autocomplete: "off", ...(!props.rows && { type: "text" }), ...props });
    if (!opciones) control.value = valor ?? "";
    control.dataset.etiqueta = etiqueta;
    if (opcional) control.dataset.opcional = "si";
    return el("div", { class: "form-field " + clase }, el("label", { for: id }, etiqueta + (opcional ? " (opcional)" : "")), control);
  };
  const control = (nodo) => nodo.querySelector("input, select, textarea");

  // El lugar de una carga anterior puede haberse corregido en la agenda desde entonces.
  const guardado = (lugar) => panel.datos().lugares.find((otro) => clave(otro) === clave(lugar)) || lugar;

  const formulario = () => {
    const [seccion, pagina, tercera] = window.location.hash.slice(1).split("/");
    const editando = seccion === "cargas" && pagina !== "nueva";
    const pedida = editando ? pagina : tercera;
    const modelo = seccion === "cargas" && panel.datos().cargas.find((carga) => String(carga.id) === pedida);
    const previo = modelo || { entregas: [{}], requisitos: [] };
    const desdeAgenda = (tipo) => (pedida === tipo ? panel.datos().lugares.find(({ id }) => String(id) === window.location.hash.split("/")[3]) : null);
    // Al editar se parte del lugar tal cual se publicó: tomarlo de la agenda podría cambiarlo sin querer.
    const lugarDe = editando ? (lugar) => lugar : guardado;
    // Lo ya pagado se calculó con el precio, la urgencia y la forma de pago.
    const pagada = editando && (Boolean(modelo.comision_recibida_en) || ["retenido", "liberado"].includes(modelo.pago_estado));
    const lugares = panel.lugares();
    const { ahora } = panel.datos();
    let contador = 0;

    const [error, ponerError] = panel.cajaError();
    const mostrarError = (texto, donde) => {
      ponerError(texto);
      if (!donde) return;
      if (donde.matches("input, select, textarea")) donde.setAttribute("aria-invalid", "true");
      donde.focus();
    };
    const guia = window.TracPremiumRecorrido.guia(panel, {
      path: PATH + "/lugares", falta: "Con los lugares confirmados en el mapa y la hora de carga, acá se arma el recorrido con las horas de entrega.",
    });

    const conNota = (nodo) => {
      const hora = control(nodo);
      hora.after(el("div", { class: "hour-note", id: hora.id + "-nota", role: "status" }));
      hora.setAttribute("aria-describedby", hora.id + "-nota");
      return nodo;
    };
    const cambio = () => {
      ponerError("");
      armar();
      panel.marcarCambios(true);
    };

    // ---------- Dónde ----------

    const origen = lugares.ranura({ campo: "origen", titulo: "Lugar de carga", lugar: modelo ? lugarDe(modelo.origen) : desdeAgenda("origen"), alCambiar: cambio });
    const cargaEn = conNota(campo("p-carga_en", "Fecha y hora de carga", editando ? modelo.carga_en : "", { type: "datetime-local", min: ahora }));
    const otraHora = el("p", { class: "muted", hidden: true }, "Anotá todas las horas con la hora de España.");
    const entregas = el("div");
    const cajas = () => [...entregas.children];

    const crearEntrega = (entrega = {}, lugar = null) => {
      const n = ++contador;
      const caja = el("fieldset", { class: "load" });
      const destinatario = campo("e" + n + "-destinatario", "Destinatario", entrega.destinatario || (lugar && lugar.nombre), { maxlength: 150, clase: "is-full" });
      const ranura = lugares.ranura({
        campo: "destino", titulo: "Lugar de entrega", lugar,
        alCambiar: (nuevo) => {
          if (nuevo && nuevo.nombre) control(destinatario).value = nuevo.nombre;
          cambio();
        },
      });
      const pallets = campo("e" + n + "-pallets", "Palés", entrega.pallets, { type: "number", inputmode: "numeric", min: 1, max: 200, step: 1, opcional: true });
      const peso = campo("e" + n + "-peso", "Peso (kg)", entrega.peso_kg, { type: "number", inputmode: "numeric", min: 1, max: 200000, step: 1 });
      const hora = conNota(campo("e" + n + "-hora", "Fecha y hora de entrega", editando ? entrega.entrega_en : "", { type: "datetime-local", clase: "is-full" }));
      const quitar = button("Quitar entrega", () => {
        caja.remove();
        numerar();
        cambio();
        agregar.focus();
      }, "btn-danger");
      Object.assign(caja, { ranura, destinatario: control(destinatario), pallets: control(pallets), peso: control(peso), hora: control(hora), quitar });
      caja.append(el("legend"), ranura.nodo, el("div", { class: "dialog-grid" }, destinatario, pallets, peso, hora), quitar);
      entregas.append(caja);
      return caja;
    };
    const numerar = () => cajas().forEach((caja, indice, todas) => {
      caja.querySelector("legend").textContent = todas.length > 1 ? "Entrega " + (indice + 1) : "Entrega";
      caja.quitar.hidden = todas.length === 1;
      agregar.hidden = todas.length >= MAX_ENTREGAS;
    });
    const agregar = button("Agregar otra entrega", () => {
      const nueva = crearEntrega();
      numerar();
      cambio();
      nueva.querySelector("button").focus();
    });

    // ---------- Recorrido ----------

    const nombreDe = (caja, indice) => caja.destinatario.value.trim() || (caja.ranura.lugar() ? caja.ranura.lugar().ciudad : "la entrega " + (indice + 1));
    const orden = el("p", { "aria-live": "polite" });
    const queDocumento = el("p", { class: "muted", role: "status" });
    const armar = () => {
      const desde = origen.lugar();
      const hasta = cajas().map((caja) => caja.ranura.lugar());
      const parada = (lugar, resto) => ({ carga: "unica", punto: enMapa(lugar) ? { lat: lugar.lat, lng: lugar.lng } : null, nota: resto.control.nextElementSibling, ...resto });
      const plan = guia.actualizar([
        parada(desde, { tipo: "carga", nombre: desde ? desde.nombre || desde.ciudad : "", control: control(cargaEn) }),
        ...cajas().map((caja, indice) => parada(hasta[indice], { tipo: "descarga", nombre: nombreDe(caja, indice), control: caja.hora })),
      ]);
      const reparto = plan ? plan.lista.filter(({ tipo }) => tipo === "descarga") : [];
      orden.textContent = reparto.length > 1 ? "Al camión sube primero lo de " + reparto.map(({ nombre }) => nombre).reverse().join(", después lo de ") + "." : "";
      orden.hidden = !orden.textContent;
      const paises = hasta.filter(Boolean).map(({ pais }) => pais);
      otraHora.hidden = ![desde && desde.pais, ...paises].some((pais) => pais && lugares.otraHora(pais));
      const afuera = desde ? paises.filter((pais) => pais !== desde.pais).length : 0;
      queDocumento.className = afuera && afuera < paises.length ? "is-bad" : "muted";
      queDocumento.textContent = !desde || !paises.length ? "Elegí la carga y la entrega para saber qué documento corresponde."
        : afuera && afuera < paises.length ? "Hay entregas nacionales e internacionales: llevan documentos distintos. Publicalas por separado."
          : afuera ? "Es un viaje internacional: corresponde la carta de porte (eCMR)" + (paises.length > 1 ? ", una por destinatario" : "") + ". La prepara el transportista."
            : "Es un viaje dentro del país: corresponde " + (paises.length > 1 ? "un solo documento de control (DeCA) con todas las entregas" : "el documento de control (DeCA)") + ". Lo emite el transportista.";
      ocupar();
    };

    // ---------- Mercancía ----------

    const mercancia = campo("p-mercancia", "Mercancía", modelo && modelo.mercancia, { maxlength: 100, placeholder: "Aceite de oliva en cajas", clase: "is-full" });
    const tipoPale = campo("p-tipo", "Tipo de palé", (modelo && modelo.tipo_pallet) || "europeo", { opciones: Object.entries(PALES).map(([codigo, [nombre]]) => [codigo, nombre]) });
    const camion = campo("p-camion", "Camión", (modelo && modelo.camion) || "trailer", { opciones: CAMIONES });
    const valor = campo("p-valor", "Valor declarado (€)", modelo && modelo.valor_declarado, { type: "number", inputmode: "decimal", min: 0, max: 99999999, step: "0.01", opcional: true });
    const temperatura = campo("p-temperatura", "Temperatura", modelo && modelo.temperatura, { maxlength: 60, placeholder: "2 a 8 °C" });
    const notas = campo("p-notas", "Notas para el transportista", modelo && modelo.notas, { rows: 3, maxlength: 1000, opcional: true, clase: "is-full" });
    const adrPrevio = (modelo && modelo.adr) || {};
    const adr = {
      un: campo("p-un", "Número ONU", adrPrevio.un, { maxlength: 7, placeholder: "UN 1263", clase: "is-third" }),
      clase: campo("p-clase", "Clase", adrPrevio.clase || "", { opciones: [["", "Elegí"], ...CLASES_ADR.map((clase) => [clase, clase])], clase: "is-third" }),
      grupo: campo("p-grupo", "Grupo de embalaje", adrPrevio.grupo || "", { opciones: [["", "No lleva"], ["I", "I"], ["II", "II"], ["III", "III"]], opcional: true, clase: "is-third" }),
      nombre: campo("p-adr", "Nombre oficial de transporte", adrPrevio.nombre, { maxlength: 200, placeholder: "PINTURA", clase: "is-full" }),
    };
    const datosAdr = el("div", { class: "dialog-grid" }, ...Object.values(adr));
    const requisitos = Object.fromEntries(REQUISITOS.map(([codigo]) => [codigo, el("input", {
      type: "checkbox", id: "r-" + codigo, checked: codigo === "adr" ? Boolean(modelo && modelo.adr) : previo.requisitos.includes(codigo), onchange: () => ajustar(),
    })]));
    const certificados = el("p", { class: "is-bad", role: "status" });
    const ajustar = () => {
      temperatura.hidden = !requisitos.frio.checked;
      datosAdr.hidden = !requisitos.adr.checked;
      // Con frío y ADR el servidor siempre lo exige; con el resto depende de cómo se describa la mercancía.
      const faltan = panel.datos().cuenta.certificados.filter((doc) => ["adr", "frio"].includes(doc.requisito) && requisitos[doc.requisito].checked && doc.estado !== "APROBADO");
      certificados.hidden = !faltan.length;
      certificados.replaceChildren(...(faltan.length ? [
        "Para publicar esta mercancía hace falta: " + faltan.map(({ nombre, cargado }) => nombre + (cargado ? " (cargado, todavía sin aprobar)" : "")).join(", ") + ". Se sube en ",
        el("a", { href: "#datos" }, "Mis datos"), "."] : []));
    };

    const pales = () => cajas().reduce((suma, caja) => suma + (Number(caja.pallets.value) || 0), 0);
    const barra = el("div", { class: "nave-meter", "aria-hidden": "true" }, el("div"));
    const ocupacion = el("p", { role: "status" });
    const lugarEnPiso = el("div", { class: "fill" }, barra, ocupacion);
    const ocupar = () => {
      const usados = pales();
      const maximo = PALES[control(tipoPale).value][1];
      const nombre = control(tipoPale).selectedOptions[0].textContent.split(" ")[0].toLowerCase();
      const kilos = cajas().reduce((suma, caja) => suma + (Number(caja.peso.value) || 0), 0);
      tipoPale.hidden = !usados;
      lugarEnPiso.hidden = !usados;
      barra.firstChild.style.width = Math.min(100, (usados / maximo) * 100) + "%";
      ocupacion.className = usados > maximo ? "is-bad" : "muted";
      ocupacion.textContent = (usados > maximo ? "No entra en un tráiler: el máximo es " + maximo + " palés de tipo " + nombre + "."
        : "Ocupa " + cuantos(usados, "palé", "palés") + " de los " + maximo + " de tipo " + nombre + " que entran en el piso de un tráiler.")
        + (kilos ? " En total, " + numero(kilos) + " kg." : "");
    };

    // ---------- Precio ----------

    const precio = campo("p-precio", "Precio que ofrecés, sin IVA (€)", modelo && modelo.precio, { type: "number", inputmode: "decimal", min: 1, max: 1000000, step: "0.01" });
    const metodo = campo("p-metodo", "Cómo vas a pagar", "", { opciones: [] });
    const notaPago = el("p", { class: "muted" });
    const urgente = el("input", { type: "checkbox", id: "p-urgente", checked: Boolean(modelo && modelo.urgente), onchange: () => cobrar() });
    const desglose = el("div", { "aria-live": "polite" });
    let elegido = modelo && ["transferencia_stripe", "cheque_30", "cheque_60", "efectivo"].includes(modelo.metodo_pago) ? modelo.metodo_pago : "transferencia_stripe";
    const cobrar = () => {
      const base = Number(control(precio).value) || 0;
      const efectivo = base * (1 + IVA) < 1000; // el límite legal para pagar en efectivo
      // Urgente sin Stripe: primero se deposita la comisión. Sin una cuenta donde hacerlo, solo Stripe.
      const conDeposito = Boolean(panel.datos().cuenta_comision);
      const opciones = ["transferencia_stripe", ...(urgente.checked && !conDeposito ? [] : ["cheque_30", "cheque_60", ...(efectivo ? ["efectivo"] : [])])];
      if (pagada) opciones.splice(0, opciones.length, elegido);
      if (!opciones.includes(elegido)) elegido = opciones[0];
      control(metodo).replaceChildren(...opciones.map((codigo) => el("option", { value: codigo, selected: codigo === elegido }, PAGOS[codigo][0])));
      notaPago.textContent = pagada ? "Ya pagaste por esta carga, así que el precio, la urgencia y la forma de pago no se cambian." : PAGOS[elegido][1] + (efectivo ? "" : " En efectivo solo se puede si el total con IVA es menor a 1.000 €.")
        + (!urgente.checked ? "" : !conDeposito ? " Las cargas urgentes se pagan solo así."
          : elegido === "transferencia_stripe" ? "" : " Como es urgente, la carga se publica cuando deposites la comisión en la cuenta de TracPremium. Los datos para hacerlo te aparecen al publicar.");
      const comision = pagada ? modelo.comision : base * ((elegido === "transferencia_stripe" ? COMISION : 0) + (urgente.checked ? COMISION : 0));
      desglose.replaceChildren(...(base ? [panel.fichero([
        ["Flete", euros(base)], ["IVA (21 %)", euros(base * IVA)],
        comision > 0 && [panel.nombreComision(base, comision), euros(comision)],
        ["Total", euros(base * (1 + IVA) + comision)],
      ])] : []));
    };
    [control(precio), control(metodo), urgente].forEach((nodo) => { nodo.disabled = pagada; });
    control(metodo).addEventListener("change", (evento) => { elegido = evento.target.value; cobrar(); });

    // ---------- Enviar ----------

    const guardar = el("button", { type: "submit", class: "btn btn-primary is-last" }, editando ? "Guardar cambios" : "Publicar carga");

    const leer = () => {
      const falla = (texto, donde) => { throw Object.assign(new Error(texto), { control: donde }); };
      const dato = (donde, cual = "") => {
        const texto = donde.value.trim();
        const etiqueta = donde.dataset.etiqueta;
        if (!texto && !donde.dataset.opcional && !donde.validity.badInput) falla(cual + "Falta completar: " + etiqueta + ".", donde);
        if (!donde.checkValidity()) falla(cual + etiqueta + ": el dato no es válido.", donde);
        return texto;
      };
      const lugar = (ranura, cual) => {
        const boton = ranura.nodo.querySelector("[data-lugar]");
        const elegida = ranura.lugar();
        if (!elegida) falla("Elegí " + cual + ".", boton);
        if (!enMapa(elegida)) falla("Confirmá en el mapa dónde queda " + (elegida.nombre || elegida.ciudad) + ".", boton);
        const { pais, ciudad, direccion, codigo_postal, lat, lng } = elegida;
        return { pais, ciudad, direccion, codigo_postal, lat, lng };
      };
      const todas = cajas();
      const desde = lugar(origen, "el lugar de carga");
      todas.forEach((caja, indice) => lugar(caja.ranura, todas.length > 1 ? "el lugar de la entrega " + (indice + 1) : "el lugar de entrega"));
      const sale = dato(control(cargaEn));
      if (sale <= ahora) falla("La fecha de carga ya pasó.", control(cargaEn));
      armar(); // se puede publicar con Enter, sin salir del campo de la hora
      const conPales = pales() > 0;
      const lista = todas.map((caja, indice) => {
        const cual = todas.length > 1 ? "Entrega " + (indice + 1) + ". " : "";
        const { contacto, telefono } = caja.ranura.lugar();
        if (conPales && !caja.pallets.value) falla(cual + "Poné los palés de cada entrega, o de ninguna.", caja.pallets);
        return {
          ...lugar(caja.ranura), destinatario: dato(caja.destinatario, cual), contacto, telefono,
          pallets: dato(caja.pallets, cual), peso_kg: dato(caja.peso, cual), entrega_en: dato(caja.hora, cual),
        };
      });
      const tarde = guia.tarde();
      if (tarde) falla("El camión no llega a " + tarde.nombre + " a esa hora. Lo más temprano es el " + guia.cuando(tarde.posible) + ".", tarde.control);
      if (pales() > PALES[control(tipoPale).value][1]) falla("No entran tantos palés en un tráiler. Dividila en dos cargas.", todas[todas.length - 1].pallets);
      return {
        origen: desde, carga_en: sale, entregas: lista,
        mercancia: dato(control(mercancia)), notas: dato(control(notas)), temperatura: requisitos.frio.checked ? dato(control(temperatura)) : "",
        tipo_pallet: control(tipoPale).value, camion_requerido: control(camion).value, valor_declarado: dato(control(valor)),
        requisitos: Object.fromEntries(REQUISITOS.filter(([codigo]) => codigo !== "adr").map(([codigo]) => [codigo, requisitos[codigo].checked])),
        adr: requisitos.adr.checked ? Object.fromEntries(Object.entries(adr).map(([codigo, nodo]) => [codigo, dato(control(nodo))])) : null,
        precio: dato(control(precio)), metodo_pago: elegido, urgente: urgente.checked,
      };
    };

    const publicar = async (datos) => {
      const { cargaId, carga } = await api("POST", PATH + "/cargas", datos);
      return {
        id: cargaId, aviso: carga && carga.estado === "pendiente"
          ? "Carga " + cargaId + " guardada. Se publica cuando recibamos la comisión." : "Carga " + cargaId + " publicada. Los transportistas ya la ven.",
      };
    };
    // Si se anulan ofertas, el servidor lo dice antes de guardar. Sin permiso no se guarda nada.
    const editar = async (datos, anular = false) => {
      try {
        const { data } = await api("PUT", PATH + "/cargas/" + modelo.id, { ...datos, anular_ofertas: anular });
        return {
          id: modelo.id, aviso: "Cambios guardados." + (anular ? " Les avisamos a los transportistas para que vuelvan a ofertar." : "")
            + (data && data.estado === "pendiente" ? " La carga se publica cuando recibamos la comisión." : ""),
        };
      } catch (fallo) {
        if (anular || !fallo.data || fallo.data.code !== "ANULA_OFERTAS") throw fallo;
        return window.confirm(fallo.message + " Les avisamos para que vuelvan a ofertar. ¿Guardar igual?") ? editar(datos, true) : null;
      }
    };

    const bloque = (titulo, ...contenido) => el("fieldset", { class: "load" }, el("legend", {}, titulo), ...contenido);
    const form = el("form", { class: "trip-form", novalidate: true },
      bloque("Lugar y hora de carga", origen.nodo, cargaEn, otraHora),
      entregas, agregar,
      guia.nodo, el("div", { class: "publish-notes" }, orden, queDocumento),
      bloque("La mercancía",
        el("div", { class: "dialog-grid" }, mercancia, camion, valor, tipoPale), lugarEnPiso,
        el("p", { class: "publish-label" }, "Qué necesita el camión"),
        el("div", { class: "checks" }, ...REQUISITOS.map(([codigo, nombre]) => el("label", { class: "check", for: "r-" + codigo }, requisitos[codigo], nombre))),
        certificados,
        temperatura, datosAdr, el("div", { class: "dialog-grid" }, notas)),
      bloque("Precio",
        editando && modelo.estado === "espera_comision" && el("p", {}, "Si ya depositaste la comisión, escribinos antes de cambiar el precio, la urgencia o la forma de pago."),
        el("div", { class: "dialog-grid" }, precio, metodo), notaPago,
        el("div", { class: "checks" }, el("label", { class: "check", for: "p-urgente" }, urgente, "Es urgente. Se muestra primero y suma un 3 % de comisión.")), desglose),
      error,
      el("div", { class: "dialog-actions" }, button("Volver", () => { window.location.hash = editando ? "cargas/" + modelo.id : "cargas"; }), guardar));

    previo.entregas.forEach((entrega) => crearEntrega(entrega, entrega.ciudad ? lugarDe({ ...entrega, nombre: entrega.destinatario }) : desdeAgenda("destino")));
    numerar();
    ajustar();
    cobrar();
    armar();

    form.addEventListener("focusout", (evento) => { if (evento.target.type === "datetime-local") armar(); });
    form.addEventListener("input", (evento) => {
      evento.target.removeAttribute("aria-invalid");
      ponerError("");
      ocupar();
      if (evento.target === control(precio)) cobrar();
      panel.marcarCambios(true);
    });
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (guardar.disabled) return;
      let datos;
      try {
        datos = leer();
      } catch (fallo) {
        if (!fallo.control) throw fallo;
        mostrarError(fallo.message, fallo.control);
        return;
      }
      conBoton(guardar, editando ? "Guardando…" : "Publicando…", async () => {
        const hecho = editando ? await editar(datos) : await publicar(datos);
        if (!hecho) return;
        panel.marcarCambios(false);
        window.location.hash = "cargas/" + hecho.id;
        // El cambio de sección esconde los avisos: este va después.
        window.addEventListener("hashchange", () => avisar(hecho.aviso), { once: true });
      }).catch((fallo) => {
        const faltan = ((fallo.data && fallo.data.documentos_bloqueantes) || []).map(({ label, type }) => label || type).filter(Boolean);
        mostrarError(fallo.message + (faltan.length ? " Falta: " + faltan.join(", ") + "." : ""));
      });
    });
    return el("div", { class: "panel-card" }, form);
  };

  return { formulario };
};
