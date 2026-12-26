// Marcar un punto en el mapa: tocándolo, arrastrando la marca o pegando las coordenadas.
// Lo usan la ficha de una nave y los lugares de carga y descarga.
window.TracPremiumUbicador = ({ el }, { id, ayuda, inicial }) => {
  const ESPANA = { center: [-3.7, 40.2], zoom: 4.6 };
  const CERCA = 15;

  const leer = (texto) => {
    const partes = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(texto);
    if (!partes) return null;
    const [lat, lng] = [Number(partes[1]), Number(partes[2])];
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  };

  const lienzo = el("div", { class: "map-canvas nave-map" });
  const aviso = el("p", { class: "muted", role: "status" }, "Cargando el mapa…");
  const control = el("input", { id, name: "coordenadas", autocomplete: "off", placeholder: "40.3083, -3.7327", required: true });
  let mapa = null;
  let marca = null;

  const marcar = (punto, mover) => {
    if (!mapa) return;
    if (!marca) {
      marca = new window.maplibregl.Marker({ color: "#b08424", draggable: true }).setLngLat([punto.lng, punto.lat]).addTo(mapa);
      marca.on("dragend", () => escribir(marca.getLngLat()));
    } else marca.setLngLat([punto.lng, punto.lat]);
    if (mover) mapa.jumpTo({ center: [punto.lng, punto.lat], zoom: Math.max(CERCA, mapa.getZoom()) });
  };
  const escribir = ({ lat, lng }) => {
    control.value = lat.toFixed(6) + ", " + lng.toFixed(6);
    control.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const poner = (punto) => {
    control.value = punto.lat + ", " + punto.lng;
    marcar(punto, true);
  };
  if (inicial) poner(inicial);
  control.addEventListener("change", () => {
    const punto = leer(control.value);
    if (punto) marcar(punto, true);
  });

  const nodo = el("div", {},
    el("div", { class: "form-field" }, el("label", { for: id }, "Ubicación"), control, el("span", { class: "muted" }, ayuda)),
    aviso, lienzo);

  TracPremiumMapa.cargar().then((maplibregl) => {
    if (!lienzo.isConnected) return;
    mapa = TracPremiumMapa.crear(maplibregl, { container: lienzo, ...ESPANA });
    mapa.once("load", () => { aviso.hidden = true; });
    mapa.on("click", ({ lngLat }) => { marcar(lngLat); escribir(lngLat); });
    const punto = leer(control.value);
    if (punto) marcar(punto, true);
  }).catch(() => {
    aviso.textContent = "No pudimos cargar el mapa. Pegá las coordenadas a mano.";
    lienzo.hidden = true;
  });

  return { nodo, poner, punto: () => leer(control.value) };
};
