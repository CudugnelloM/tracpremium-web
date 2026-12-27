// Dibujo de una nave: planta en m² o volumen en m³, con lo que está ocupado.
// Las cuentas son las mismas que hace el backend en utils/naveEspacio.js.
window.TracPremiumPlano = ({ numero }) => {
  const LETRAS = "ABCDEFGHIJK";
  const PALE_M2 = 0.96; // palé europeo, 1,20 × 0,80 m
  const COS30 = 0.866;
  const LINEA = "#b9b09b";
  const TINTA = "#1b1810";

  // [frente, costado, lado, borde, texto]
  const TIPOS = {
    en_nave: { nombre: "En la nave", colores: ["#3a3326", "#57503f", "#1b1810", "#1b1810", "#fff"] },
    reservado: { nombre: "Reservado", colores: ["#e3b740", "#c79a28", "#a87f1c", "#6b4f10", "#0a0908"] },
    pedido: { nombre: "Pedido sin contestar", colores: ["#fff", "#f7f1df", "#ece2c6", "#8a5a00", "#6b4f10"], punteado: true },
    propio: { nombre: "Mercadería propia", colores: ["#b8ad97", "#a0957e", "#857a64", "#5f574a", "#0a0908"] },
  };

  // ---------- Cuentas ----------

  // Sectores para guardar, en metros. Los muelles van abajo: los pasillos verticales salen de ahí hacia el fondo.
  const sectores = (nave) => {
    const vertical = nave.sentido === "vertical";
    const pasillos = nave.sentido === "ninguno" ? 0 : nave.pasillos;
    const util = nave.ancho - nave.fondo;
    const fondo = ((vertical ? nave.largo : util) - pasillos * nave.pasillo_ancho) / (pasillos + 1);
    return Array.from({ length: pasillos + 1 }, (_, indice) => {
      const inicio = indice * (fondo + nave.pasillo_ancho);
      return vertical
        ? { x: inicio, y: 0, ancho: fondo, alto: util, largo: util, fondo, vertical }
        : { x: 0, y: inicio, ancho: nave.largo, alto: fondo, largo: nave.largo, fondo, vertical };
    });
  };

  const entra = (nave) => sectores(nave)[0].fondo >= 1 && nave.ancho - nave.fondo >= 1;
  const util = (nave) => sectores(nave).reduce((total, sector) => total + sector.largo * sector.fondo, 0);
  const largoQueOcupa = (sector, m2) => Math.ceil((m2 / sector.fondo) * 2 - 1e-6) / 2;

  const rectangulo = (sector, desde, largo) => (sector.vertical
    ? { x: sector.x, y: desde, ancho: sector.ancho, alto: largo }
    : { x: desde, y: sector.y, ancho: largo, alto: sector.alto });

  // Una reserva hecha desde la app no trae metros: ocupa la nave entera.
  const lugares = (nave, ocupacion) => {
    const todos = sectores(nave);
    if (ocupacion.m2 === null) return todos.map((sector) => rectangulo(sector, 0, sector.largo));
    const sector = todos[ocupacion.sector];
    return sector ? [rectangulo(sector, ocupacion.posicion, largoQueOcupa(sector, ocupacion.m2))] : [];
  };

  const textoLugar = (nave, ocupacion) => {
    if (ocupacion.m2 === null) return "Toda la nave";
    const sector = sectores(nave)[ocupacion.sector];
    if (!sector) return "Sin lugar asignado";
    return "Sector " + LETRAS[ocupacion.sector] + ", de " + numero(ocupacion.posicion) + " a "
      + numero(ocupacion.posicion + largoQueOcupa(sector, ocupacion.m2)) + " m" + (sector.vertical ? " desde el fondo" : "");
  };

  // ---------- Dibujo ----------

  const svg = (tag, atributos, ...hijos) => {
    const nodo = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [clave, valor] of Object.entries(atributos)) nodo.setAttribute(clave, valor);
    nodo.append(...hijos);
    return nodo;
  };

  // `ocupaciones`: { id, tipo (de TIPOS), m2, alto, sector, posicion }
  // `volumen`: en vez de la planta. `destacada` y `palabra`: una sola lleva texto y las demás no llevan número.
  const dibujar = (nave, ocupaciones, { volumen = false, destacada = null, palabra = "", alElegir = null } = {}) => {
    const { largo: L, ancho: A, alto: H } = nave;
    const formas = [];
    const textos = [];
    const letra = volumen ? ((L + A) * COS30) / 27 : Math.max(L, A * 1.2) / 27;
    const proyectar = volumen ? ([x, y, z = 0]) => [(x - y) * COS30, (x + y) * 0.5 - z] : ([x, y]) => [x, y];

    const forma = (puntos, relleno, borde, { grosor = 1, trazo = "none", ocupacion = null } = {}) => {
      const nodo = svg("polygon", {
        points: puntos.map((punto) => proyectar(punto).map((n) => n.toFixed(2)).join(",")).join(" "),
        fill: relleno, stroke: borde, "stroke-width": grosor, "stroke-dasharray": trazo, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke",
      });
      // Atajo para el mouse: la lista de al lado tiene los mismos accesos como botones.
      if (ocupacion && alElegir) {
        nodo.style.cursor = "pointer";
        nodo.addEventListener("click", () => alElegir(ocupacion));
      }
      formas.push(nodo);
    };
    const escribir = (punto, contenido, { color = "#5f574a", peso = 600, escala = 1, girado = false } = {}) => {
      const [x, y] = proyectar(punto);
      textos.push(svg("text", {
        x: x.toFixed(2), y: (y + letra * 0.35).toFixed(2), fill: color, "font-weight": peso, "font-size": (letra * escala).toFixed(2), "text-anchor": "middle",
        ...(girado && { transform: `rotate(-90 ${x.toFixed(2)} ${y.toFixed(2)})` }),
      }, String(contenido)));
    };
    const plano = (x, y, ancho, alto, z = 0) => [[x, y, z], [x + ancho, y, z], [x + ancho, y + alto, z], [x, y + alto, z]];

    if (volumen) {
      forma([[0, 0, 0], [L, 0, 0], [L, 0, H], [0, 0, H]], "#f7f1df", LINEA);
      forma([[0, 0, 0], [0, A, 0], [0, A, H], [0, 0, H]], "#efe8d5", LINEA);
    }
    forma(plano(0, 0, L, A), "#fff", TINTA, { grosor: 2 });

    const todos = sectores(nave);
    todos.forEach((sector, indice) => {
      forma(plano(sector.x, sector.y, sector.ancho, sector.alto), "#f3efe4", LINEA, { trazo: "4 4" });
      const punto = sector.vertical
        ? [sector.x + sector.ancho / 2, volumen ? sector.alto + letra : -letra]
        : [volumen ? L + letra : -letra, sector.y + sector.alto / 2];
      escribir(punto, LETRAS[indice], { color: TINTA, peso: 800 });
    });
    if (!volumen) {
      todos.slice(1).forEach((sector, indice) => {
        const previo = todos[indice];
        const desde = sector.vertical ? previo.x + previo.ancho : previo.y + previo.alto;
        const hasta = sector.vertical ? sector.x : sector.y;
        if (hasta - desde <= letra * 1.1) return;
        if (!sector.vertical) escribir([L / 2, (desde + hasta) / 2], "Pasillo");
        else if (sector.alto > letra * 5) escribir([(desde + hasta) / 2, sector.alto / 2], "Pasillo", { girado: true });
      });
      if (nave.fondo > letra * 1.1) escribir([L / 2, A - nave.fondo / 2], "Carga y descarga");
    }

    const anchoMuelle = Math.min(3.5, (L / Math.max(1, nave.muelles)) * 0.7);
    for (let indice = 0; indice < nave.muelles; indice += 1) {
      const centro = (L * (indice + 0.5)) / nave.muelles;
      forma(plano(centro - anchoMuelle / 2, A - (volumen ? 0.9 : 0.3), anchoMuelle, 0.9), TINTA, TINTA);
      if (!volumen && nave.muelles <= 20) escribir([centro, A + letra * 1.5], (nave.muelles > 8 ? "" : "M") + (indice + 1), { color: TINTA, peso: 700, escala: 0.9 });
    }

    ocupaciones
      .flatMap((ocupacion, indice) => lugares(nave, ocupacion).map((lugar) => ({ ocupacion, lugar, orden: indice + 1 })))
      // De atrás para adelante, para que en volumen lo de adelante tape a lo de atrás.
      .sort((a, b) => a.ocupacion.sector - b.ocupacion.sector || a.ocupacion.posicion - b.ocupacion.posicion)
      .forEach(({ ocupacion, lugar, orden }) => {
        const { colores: [tapa, frente, lado, borde, tinta], punteado } = TIPOS[ocupacion.tipo];
        const esta = destacada !== null && ocupacion.id === destacada;
        const estilo = { grosor: esta && Math.min(lugar.ancho, lugar.alto) > letra * 1.5 ? 4 : 1.5, trazo: punteado ? "6 4" : "none", ocupacion };
        const [x, y, ancho, alto] = [lugar.x + 0.15, lugar.y + 0.15, lugar.ancho - 0.3, lugar.alto - 0.3];
        const z = volumen ? Math.min(ocupacion.alto || H, H) : 0;
        if (volumen) {
          forma([[x, y + alto, 0], [x + ancho, y + alto, 0], [x + ancho, y + alto, z], [x, y + alto, z]], frente, borde, estilo);
          forma([[x + ancho, y, 0], [x + ancho, y + alto, 0], [x + ancho, y + alto, z], [x + ancho, y, z]], lado, borde, estilo);
        }
        forma(plano(x, y, ancho, alto, z), tapa, borde, estilo);
        const contenido = !palabra ? orden : esta && lugar.ancho > palabra.length * letra * 0.75 && lugar.alto > letra * 1.5 ? palabra : "";
        if (contenido) escribir([x + ancho / 2, y + alto / 2, z], contenido, { color: tinta, peso: 800, escala: 1.15 });
      });

    const caja = volumen
      ? [-A * COS30 - letra, -H - letra, (L + A) * COS30 + 3 * letra, (L + A) / 2 + H + 2.5 * letra]
      : todos[0].vertical ? [-letra * 0.6, -2 * letra, L + 1.2 * letra, A + 4.6 * letra] : [-2 * letra, -letra * 0.4, L + 2.6 * letra, A + 3 * letra];
    return svg("svg", {
      viewBox: caja.map((n) => n.toFixed(2)).join(" "), class: "plan", role: "img",
      "aria-label": "Dibujo de " + (nave.nombre || "la nave") + " con " + ocupaciones.length + (ocupaciones.length === 1 ? " lugar ocupado" : " lugares ocupados"),
    }, ...formas, ...textos);
  };

  return { PALE_M2, TIPOS, dibujar, entra, textoLugar, util };
};
