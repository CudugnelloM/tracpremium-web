// Panel del dueño de carga: Inicio, Cargas y En camino. panel.js pone la página y las ventanas.
window.TracPremiumCarga = (base) => {
  const { el, button, api, unir, numero, euros, avisar, conBoton } = base;
  const PATH = "/cargador";
  const CADA_MS = 60000;
  const IVA = 0.21;

  const ESTADOS = {
    espera_comision: ["Falta la comisión", "is-alert"],
    publicada: ["Publicada", "is-on"],
    asignada: ["Asignada", "is-dark"],
    en_camino: ["En camino", "is-dark"],
    por_confirmar: ["Falta tu confirmación", "is-alert"],
    entregada: ["Entregada", "is-ok"],
    conflicto: ["En conflicto", "is-alert"],
    cancelada: ["Cancelada", ""],
    caducada: ["Vencida", ""],
  };
  const PAGOS = {
    transferencia_stripe: ["Transferencia segura", "El dinero queda retenido hasta que confirmes la entrega. Pagás una comisión del 3 % a TracPremium; el costo de Stripe lo paga el transportista. Si se cancela después de pagar, se te devuelve todo menos lo que cobró Stripe, que no reintegra."],
    cheque_30: ["Talón a 30 días", "Le entregás un talón que se cobra a los 30 días.", 30],
    cheque_60: ["Talón a 60 días", "Le entregás un talón que se cobra a los 60 días.", 60],
    cheque_90: ["Talón a 90 días", "", 90], // solo cargas viejas de la app
    efectivo: ["Efectivo", "Le pagás al transportista cuando entrega.", 0],
  };

  let datos = { ahora: base.hoyEnEspana() + "T00:00", cargas: [], lugares: [], paises: [], perfil: null, cuenta: { habilitada: false, documentos: [] } };

  // ---------- Textos y cuentas ----------

  // Las fechas vienen en hora de España, sin zona: se leen y se escriben como UTC para no correrlas.
  const comoFecha = (iso, opciones) => new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", ...opciones }).format(new Date(iso.slice(0, 10) + "T00:00:00Z"));
  const dia = (iso) => comoFecha(iso, { day: "numeric", month: "short", ...(iso.slice(0, 4) !== datos.ahora.slice(0, 4) && { year: "numeric" }) });
  const momento = (iso) => (iso ? dia(iso) + ", " + iso.slice(11, 16) : "sin fecha");
  const sumarDias = (iso, dias) => new Date(Date.parse(iso.slice(0, 10)) + dias * 86400000).toISOString().slice(0, 10);
  const cuantos = (cantidad, uno, varios) => numero(cantidad) + " " + (cantidad === 1 ? uno : varios);
  const enlace = (texto, hash, clase = "btn-outline") => el("a", { class: "btn " + clase, href: "#" + hash }, texto);
  const paginaDe = (carga) => "cargas/" + carga.id;

  const ultima = (carga) => carga.entregas[carga.entregas.length - 1];
  const ruta = (carga) => carga.origen.ciudad + " a " + ultima(carga).ciudad + (carga.entregas.length > 1 ? ", " + carga.entregas.length + " entregas" : "");
  const tamano = (carga) => unir(carga.pallets && cuantos(carga.pallets, "palé", "palés"), numero(carga.peso_kg) + " kg");
  const fechas = (carga) => "Carga " + momento(carga.carga_en) + ". " + (carga.entregas.length > 1 ? "Última entrega " : "Entrega ") + momento(ultima(carga).entrega_en) + ".";
  const internacional = (carga) => carga.entregas.some((entrega) => entrega.pais && carga.origen.pais && entrega.pais !== carga.origen.pais);
  const documento = (carga) => (internacional(carga) ? "eCMR" : "DeCA");
  // Urgente sin Stripe: la comisión se deposita antes, y no cambia con el precio que se acuerde.
  const nombreDeComision = (carga) => (carga.comision_recibida_en ? "Comisión de TracPremium (ya depositada)" : nombreComision(carga.precio, carga.comision));
  const nombreComision = (precio, comision) => "Comisión de TracPremium (" + Math.round(comision / precio * 100) + " %)";
  const total = (carga) => carga.precio * (1 + IVA) + carga.comision;

  // El camión carga hoy o mañana y el transportista todavía no emitió el documento.
  const faltaDocumento = (carga) => carga.estado === "asignada" && !carga.documentos.length && carga.carga_en
    && carga.carga_en.slice(0, 10) <= sumarDias(datos.ahora, 1);
  // Las de la app se editan en la app: tienen un solo destino y otros datos.
  const editable = (carga) => carga.del_panel && ["publicada", "espera_comision"].includes(carga.estado);
  const vencida = (carga) => editable(carga) && carga.carga_en < datos.ahora;
  const seguro = (carga) => carga.metodo_pago === "transferencia_stripe";
  // Con pago seguro hay que dejar el dinero retenido; si no, no se puede confirmar la entrega.
  const faltaRetener = (carga) => seguro(carga) && ["asignada", "en_camino", "por_confirmar"].includes(carga.estado) && !["retenido", "liberado"].includes(carga.pago_estado);
  const seDebe = (carga) => !seguro(carga) && carga.estado === "entregada" && !carga.pagada_en;
  const vence = (carga) => sumarDias(carga.confirmada_en || ultima(carga).entrega_en || datos.ahora, (PAGOS[carga.metodo_pago] || [])[2] || 0);

  // Lo que espera a esta persona, de lo más urgente a lo menos.
  const pendiente = (carga) => {
    if (carga.estado === "espera_comision") return ["Falta depositar la comisión de " + euros(carga.comision) + " para publicarla", "Ver cómo depositar"];
    if (carga.estado === "por_confirmar") return ["Llegó. Revisá el albarán y confirmá la entrega.", "Revisar y confirmar"];
    if (carga.estado === "publicada" && carga.ofertas.length) return [cuantos(carga.ofertas.length, "oferta", "ofertas") + " para contestar", "Comparar ofertas"];
    if (faltaDocumento(carga)) return ["Carga " + (carga.carga_en.slice(0, 10) <= datos.ahora.slice(0, 10) ? "hoy" : "mañana") + " y no hay " + documento(carga), "Resolver"];
    if (faltaRetener(carga)) return ["Falta dejar el pago retenido", "Ver cómo pagar"];
    if (carga.sin_responder) return [carga.transportista.nombre + " te escribió", "Ver mensajes"];
    return null;
  };

  // ---------- Datos ----------

  const contar = (seccion, nombre, cantidad) => {
    document.querySelector('.panel-tabs a[href="#' + seccion + '"]').textContent = nombre + (cantidad ? " (" + cantidad + ")" : "");
  };

  const traer = async () => {
    datos = await api("GET", PATH);
    contar("cargas", "Cargas", datos.cargas.filter(pendiente).length);
    contar("camino", "En camino", datos.cargas.filter((carga) => carga.estado === "en_camino").length);
    return datos;
  };

  const vacio = (texto, ...acciones) => el("div", { class: "panel-card" }, el("div", { class: "panel-empty" }, el("p", {}, texto), ...acciones));
  const tarjeta = (titulo, ...contenido) => el("section", { class: "panel-card nave-card" }, el("h2", {}, titulo), ...contenido);
  const fichero = (filas) => el("dl", { class: "facts" }, ...filas.filter(Boolean).map(([nombre, valor]) => el("div", {}, el("dt", {}, nombre), el("dd", {}, valor))));

  const elegir = (etiqueta, opciones, actual, alElegir) => el("div", { class: "panel-filters", role: "group", "aria-label": etiqueta },
    ...opciones.map(([valor, nombre]) => {
      const boton = button(nombre, () => {
        alElegir(valor);
        const nuevo = document.querySelector('[role=group][aria-label="' + etiqueta + '"] [aria-pressed="true"]');
        if (nuevo) nuevo.focus();
      });
      boton.setAttribute("aria-pressed", String(valor === actual));
      return boton;
    }));

  const cajaError = () => {
    const nodo = el("p", { class: "form-error", role: "alert" });
    return [nodo, (texto) => {
      nodo.textContent = texto;
      nodo.classList.toggle("is-visible", Boolean(texto));
    }];
  };

  const lugares = () => window.TracPremiumLugares(base, window.TracPremiumElegir(base), { lugares: datos.lugares, paises: datos.paises, path: PATH + "/lugares", agenda: true });
  const paradas = (carga) => {
    const lista = [{ ...carga.origen, nombre: carga.origen.ciudad }, ...carga.entregas.map((entrega) => ({ ...entrega, nombre: entrega.ciudad }))];
    return lista.every(TracPremiumTextoLugar.enMapa) ? lista.map(({ nombre, lat, lng }) => ({ nombre, punto: { lat, lng } })) : [];
  };
  const trazar = window.TracPremiumRecorrido.pedirCamino(api, PATH + "/lugares");

  const panel = {
    ...base, PATH, IVA, ESTADOS, PAGOS, traer, datos: () => datos, dia, momento, sumarDias, cuantos, enlace, ultima, ruta, tamano, internacional,
    documento, nombreComision, nombreDeComision, total, faltaDocumento, editable, vencida, seguro, faltaRetener, seDebe, vence, vacio, tarjeta, fichero, elegir, cajaError, lugares, paradas, trazar, comoFecha,
  };
  const ficha = window.TracPremiumCargaFicha(panel);
  const publicar = window.TracPremiumCargaPublicar(panel);
  const cuenta = window.TracPremiumCargaCuenta(panel);

  // ---------- Inicio ----------

  const conNombre = (control, nombre) => {
    control.setAttribute("aria-label", control.textContent + ", " + nombre);
    return control;
  };

  const fila = (carga, nota, boton, clase) => el("div", { class: "panel-row" },
    el("div", { class: "panel-row-main" },
      el("strong", {}, ruta(carga)),
      el("span", { class: "muted" }, unir("Carga " + carga.id, carga.mercancia, carga.transportista && carga.transportista.nombre))),
    el("span", { class: "panel-row-note" }, nota),
    el("div", { class: "panel-row-actions" }, conNombre(enlace(boton, paginaDe(carga), clase), "carga " + carga.id + ", " + ruta(carga))));

  const avisoCuenta = () => {
    const faltan = datos.cuenta.documentos.filter((doc) => doc.obligatorio && !doc.cargado);
    if (datos.cuenta.habilitada) return null;
    return el("section", { class: "nave-truck" },
      el("div", {},
        el("h2", {}, faltan.length || !datos.perfil ? "Completá tus datos para publicar" : "Estamos revisando tus documentos"),
        el("p", {}, faltan.length ? "Falta cargar: " + faltan.map((doc) => doc.nombre).join(", ") + "."
          : datos.perfil ? "Cuando TracPremium los apruebe vas a poder publicar cargas." : "Faltan los datos de tu empresa.")),
      enlace("Ir a Mis datos", "datos", "btn-primary"));
  };

  const inicio = {
    titulo: "Tus cargas hoy",
    agregar: "Publicar carga",
    accion: () => { window.location.hash = "cargas/nueva"; },
    suelta: true,
    vista: async () => {
      await traer();
      reloj();
      const esperan = datos.cargas.filter(pendiente);
      const camino = datos.cargas.filter((carga) => carga.estado === "en_camino");
      const asignadas = datos.cargas.filter((carga) => carga.estado === "asignada" && !pendiente(carga));
      const deben = datos.cargas.filter(seDebe).sort((a, b) => vence(a).localeCompare(vence(b)));
      if (["", "#inicio"].includes(window.location.hash)) {
        base.encabezar({ bajada: !datos.cargas.length ? "" : esperan.length === 0 ? "No hay nada esperando una respuesta tuya."
          : esperan.length === 1 ? "1 carga espera una respuesta tuya." : numero(esperan.length) + " cargas esperan una respuesta tuya." });
      }
      if (!datos.cargas.length) {
        return el("div", { class: "home" }, avisoCuenta(), vacio("Todavía no publicaste ninguna carga. Los transportistas te hacen ofertas y vos elegís.", enlace("Publicar carga", "cargas/nueva", "btn-primary")));
      }
      return el("div", { class: "home" },
        avisoCuenta(),
        esperan.length > 0 && tarjeta("Esperan tu respuesta", el("div", {}, ...esperan.map((carga) => {
          const [nota, boton] = pendiente(carga);
          return fila(carga, nota, boton, "btn-primary");
        }))),
        tarjeta("En camino", camino.length
          ? el("div", {}, ...camino.map((carga) => fila(carga, "Última entrega " + momento(ultima(carga).entrega_en), "Ver carga")))
          : el("p", { class: "muted" }, "No hay cargas viajando.")),
        asignadas.length > 0 && tarjeta("Por salir", el("div", {}, ...asignadas.map((carga) => fila(carga, "Carga " + momento(carga.carga_en), "Ver carga")))),
        deben.length > 0 && tarjeta("Por pagar", el("div", {}, ...deben.map((carga) => fila(carga, euros(carga.precio * (1 + IVA)) + ", " + textoVence(carga), "Ver carga")))));
    },
  };
  const textoVence = (carga) => (vence(carga) < datos.ahora.slice(0, 10) ? "venció el " : "vence el ") + dia(vence(carga));

  // ---------- Cargas ----------

  const FILTROS = [
    ["todas", "Todas", () => true], ["espera_comision", "Falta la comisión"],
    ["publicada", "Publicadas"], ["asignada", "Asignadas"], ["en_camino", "En camino"], ["por_confirmar", "Por confirmar"],
    ["entregada", "Entregadas"], ["conflicto", "En conflicto"],
    ["cancelada", "Canceladas", (carga) => ["cancelada", "caducada"].includes(carga.estado)],
  ].map(([clave, nombre, incluye]) => [clave, nombre, incluye || ((carga) => carga.estado === clave)]);
  let filtro = "todas";
  let buscado = "";

  const tarjetaCarga = (carga) => {
    const [texto, clase] = ESTADOS[carga.estado];
    const espera = pendiente(carga);
    return el("article", { class: "panel-card panel-row nave-booking" },
      el("div", { class: "panel-row-main" },
        el("strong", {}, ruta(carga)),
        el("span", {}, unir("Carga " + carga.id, carga.mercancia, tamano(carga), euros(carga.precio) + " más IVA")),
        el("span", { class: "signal muted" }, fechas(carga)),
        (espera || carga.transportista) && el("span", { class: "signal " + (espera ? "is-warn" : "muted") }, espera ? espera[0] : carga.transportista.nombre)),
      el("span", { class: "badge " + clase }, texto),
      carga.urgente && el("span", { class: "badge is-on" }, "Urgente"),
      conNombre(enlace(espera ? espera[1] : "Ver carga", paginaDe(carga), espera ? "btn-primary" : "btn-outline"), "carga " + carga.id + ", " + ruta(carga)));
  };

  const listado = () => {
    if (!datos.cargas.length) return vacio("Todavía no publicaste ninguna carga.", enlace("Publicar carga", "cargas/nueva", "btn-primary"));
    const buscar = el("input", { type: "search", id: "buscarCarga", autocomplete: "off", placeholder: "Número, mercancía, ciudad o transportista" });
    buscar.value = buscado;
    const filtros = el("div");
    const lista = el("div", { class: "home" });
    const pintar = () => {
      const opciones = FILTROS.map(([clave, nombre, incluye]) => [clave, nombre, datos.cargas.filter(incluye).length]).filter(([clave, , cantidad]) => cantidad || clave === filtro);
      filtros.replaceChildren(elegir("Filtrar cargas", opciones.map(([clave, nombre, cantidad]) => [clave, nombre + " (" + cantidad + ")"]), filtro, (clave) => {
        filtro = clave;
        pintar();
      }));
      const visibles = datos.cargas.filter(FILTROS.find(([clave]) => clave === filtro)[2]).filter((carga) => base.paraBuscar(
        [carga.id, carga.mercancia, carga.origen.ciudad, carga.transportista && carga.transportista.nombre, ...carga.entregas.flatMap(({ ciudad, destinatario }) => [ciudad, destinatario])].join(" ")
      ).includes(base.paraBuscar(buscado)));
      lista.replaceChildren(...visibles.map(tarjetaCarga));
      if (!visibles.length) lista.append(el("p", {}, "No hay cargas con ese filtro."));
    };
    buscar.addEventListener("input", () => { buscado = buscar.value; pintar(); });
    pintar();
    return el("div", { class: "home" }, el("div", { class: "form-field panel-search" }, el("label", { for: "buscarCarga" }, "Buscar"), buscar), filtros, lista);
  };

  const cargas = {
    titulo: "Cargas",
    agregar: "Publicar carga",
    accion: () => { window.location.hash = "cargas/nueva"; },
    suelta: true,
    vista: async (subpagina) => {
      await traer();
      if (subpagina === "nueva") {
        base.encabezar({ titulo: "Publicar carga", bajada: "Los transportistas ven la carga y te hacen ofertas. Vos elegís." });
        return el("div", { class: "home" }, avisoCuenta(), publicar.formulario());
      }
      if (!subpagina) return listado();
      const carga = datos.cargas.find((otra) => String(otra.id) === subpagina);
      if (!carga) return vacio("Esa carga no existe.", enlace("Ver cargas", "cargas"));
      if (window.location.hash.endsWith("/editar") && editable(carga)) {
        base.encabezar({
          titulo: "Editar carga " + carga.id,
          bajada: carga.ofertas.length ? "Ya tiene " + cuantos(carga.ofertas.length, "oferta", "ofertas") + ". Si cambiás los lugares, las fechas, la mercancía, el camión o la forma de pago, " + (carga.ofertas.length === 1 ? "se anula." : "se anulan.")
            : "Los transportistas ven los cambios apenas los guardás.",
        });
        return el("div", { class: "home" }, avisoCuenta(), publicar.formulario());
      }
      return ficha.vista(carga);
    },
  };

  // ---------- En camino ----------

  const senal = ({ posicion }) => {
    if (!posicion) return "Todavía no hay señal del camión. Aparece cuando el chofer tiene la app abierta y la ubicación permitida.";
    const minutos = Math.max(0, Math.round((Date.now() - Date.parse(posicion.recibida_en)) / 60000));
    return minutos < 2 ? "Señal de recién." : "Última señal hace " + (minutos < 60 ? minutos + " min" : Math.round(minutos / 60) + " h") + ".";
  };
  const camion = (carga) => (carga.posicion ? { nombre: carga.transportista.vehiculo || carga.transportista.nombre, punto: carga.posicion } : null);
  const enCamino = () => datos.cargas.filter((carga) => carga.estado === "en_camino");
  let enMapa = null;

  const camino = {
    titulo: "En camino",
    bajada: "Ves dónde está el camión solo mientras lleva tu carga.",
    suelta: true,
    vista: async () => {
      await traer();
      if (!enCamino().length) return vacio("No hay cargas viajando. Cuando el camión salga, vas a ver acá dónde está.");
      reloj();
      const medida = el("p", { class: "muted" });
      const mapa = window.TracPremiumRecorrido.mapa(base, {
        trazar, alMedir: (recorrido) => { medida.textContent = recorrido ? numero(recorrido.distancia_km) + " km por carretera en total." : ""; },
      });
      const titulo = el("h2");
      const lista = el("div", { class: "home" });
      const caja = el("div", { class: "home" }, el("section", { class: "panel-card nave-card" }, titulo, mapa.nodo, medida), lista);
      const pintar = () => {
        const viajes = enCamino();
        const elegida = viajes.find((carga) => carga.id === enMapa) || viajes.find((carga) => carga.posicion) || viajes[0];
        enMapa = elegida.id;
        titulo.textContent = "Carga " + elegida.id + ", " + ruta(elegida);
        const puntos = paradas(elegida);
        if (puntos.length) mapa.mostrar(puntos, camion(elegida));
        else mapa.nodo.hidden = true;
        lista.replaceChildren(...viajes.map((carga) => {
          const hechas = carga.entregas.filter((entrega) => entrega.entregada_en).length;
          return el("article", { class: "panel-card panel-row nave-booking" },
            el("div", { class: "panel-row-main" },
              el("strong", {}, ruta(carga)),
              el("span", {}, unir("Carga " + carga.id, carga.transportista.nombre, carga.transportista.chofer, carga.transportista.vehiculo)),
              el("span", { class: "signal muted" }, senal(carga) + (carga.entregas.length > 1 ? " " + hechas + " de " + carga.entregas.length + " entregas hechas." : ""))),
            el("div", { class: "panel-row-actions" },
              viajes.length > 1 && conNombre(button("Ver en el mapa", () => {
                enMapa = carga.id;
                pintar();
                caja.scrollIntoView({ block: "start" });
              }), "carga " + carga.id),
              conNombre(enlace("Ver carga", paginaDe(carga)), "carga " + carga.id)));
        }));
      };
      pintar();
      seguir = async () => {
        await traer();
        if (!caja.isConnected) return;
        if (!enCamino().length) base.recargar();
        else if (!lista.contains(document.activeElement)) pintar();
      };
      return caja;
    },
  };

  // Mientras se mira Inicio o En camino, los datos se actualizan solos. El mapa no se vuelve a armar.
  let seguir = null;
  let intervalo = null;
  const reloj = () => {
    if (intervalo) return;
    intervalo = setInterval(() => {
      if (!["", "#inicio", "#camino"].includes(window.location.hash)) {
        clearInterval(intervalo);
        intervalo = null;
      } else if (document.hidden) return;
      else if (window.location.hash === "#camino") seguir().catch(() => {}); // se reintenta en la próxima vuelta
      else base.refrescar();
    }, CADA_MS);
  };

  return { inicio, cargas, camino, agenda: cuenta.agenda, gastos: cuenta.gastos, datos: cuenta.datos };
};
