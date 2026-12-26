// Modo claro u oscuro. Va en el <head> para que la página no aparezca primero en blanco.
// Sin elegir, sigue al dispositivo; lo elegido queda guardado en el navegador.
(() => {
  const CLAVE = "tracpremium.tema";
  const raiz = document.documentElement;
  const sistema = window.matchMedia("(prefers-color-scheme: dark)");

  // El navegador puede tener bloqueado el almacenamiento: ahí vale hasta salir de la página.
  let elegido = null;
  try { elegido = localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }

  const oscuro = () => (elegido ? elegido === "oscuro" : sistema.matches);
  const aplicar = () => {
    raiz.dataset.tema = oscuro() ? "oscuro" : "claro";
    const boton = document.getElementById("temaBtn");
    if (boton) boton.textContent = oscuro() ? "Modo claro" : "Modo oscuro";
  };

  aplicar();
  sistema.addEventListener("change", aplicar);
  document.addEventListener("DOMContentLoaded", () => {
    aplicar();
    document.getElementById("temaBtn")?.addEventListener("click", () => {
      elegido = oscuro() ? "claro" : "oscuro";
      try { localStorage.setItem(CLAVE, elegido); } catch { /* sin almacenamiento */ }
      aplicar();
    });
  });
})();
