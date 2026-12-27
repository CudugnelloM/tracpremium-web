// MapLibre con los mosaicos de OpenFreeMap (uso comercial permitido, sin clave).
// Lo usan Ubicación y la ficha de una nave.
window.TracPremiumMapa = (() => {
  const ESTILO = "https://tiles.openfreemap.org/styles/liberty";
  const VENDOR = "../vendor/maplibre/maplibre-gl";
  const TEXTOS = {
    "NavigationControl.ZoomIn": "Acercar",
    "NavigationControl.ZoomOut": "Alejar",
    "AttributionControl.ToggleAttribution": "Ver los créditos del mapa",
    "Map.Title": "Mapa",
    "Marker.Title": "Marca en el mapa",
  };

  let libreria = null;
  // Pesa casi 300 KB: se baja recién cuando alguien abre un mapa.
  const cargar = () => {
    if (!libreria) {
      libreria = new Promise((resolve, reject) => {
        const estilos = document.createElement("link");
        estilos.rel = "stylesheet";
        estilos.href = VENDOR + ".css";
        const script = document.createElement("script");
        script.src = VENDOR + ".js";
        script.onload = () => resolve(window.maplibregl);
        script.onerror = reject;
        document.head.append(estilos, script);
      }).catch((error) => {
        libreria = null;
        throw error;
      });
    }
    return libreria;
  };

  const crear = (maplibregl, opciones) => {
    const mapa = new maplibregl.Map({
      style: ESTILO,
      attributionControl: { compact: false },
      dragRotate: false,
      pitchWithRotate: false,
      locale: TEXTOS,
      ...opciones,
    });
    mapa.touchZoomRotate.disableRotation();
    mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapa.once("style.load", () => {
      // El estilo trae los nombres en inglés.
      for (const { id, layout } of mapa.getStyle().layers) {
        if (layout && JSON.stringify(layout["text-field"] || "").includes("name")) {
          mapa.setLayoutProperty(id, "text-field", ["coalesce", ["get", "name:es"], ["get", "name"]]);
        }
      }
    });
    return mapa;
  };

  // Se le pone a la fuente recién cuando hay un camino calculado.
  const CREDITO_RUTAS = '<a href="https://www.here.com/" target="_blank" rel="noopener">Recorridos: HERE</a>';

  return { cargar, crear, CREDITO_RUTAS };
})();
