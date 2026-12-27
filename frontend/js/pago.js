// Pago con tarjeta por Stripe. Los datos de la tarjeta los escribe en un formulario de Stripe: no pasan por TracPremium.
window.TracPremiumPago = ({ el, api, conBoton, avisar, ventana, cerrarVentana, marcarVentana, recargar }) => {
  const LIBRERIA = "https://js.stripe.com/v3/";
  const ESPERAS_MS = [1000, 2000, 3000, 4000];
  let cargando = null;

  // Solo se carga cuando alguien va a pagar.
  const cargarStripe = () => {
    cargando ||= new Promise((resolver, rechazar) => {
      const script = el("script", { src: LIBRERIA });
      script.onload = () => resolver(window.Stripe);
      script.onerror = () => {
        cargando = null;
        script.remove();
        rechazar(new Error("No pudimos abrir el formulario de pago. Revisá tu conexión y probá de nuevo."));
      };
      document.head.append(script);
    });
    return cargando;
  };

  // `yaFigura` mira si el pago ya quedó anotado: Stripe avisa unos segundos después.
  const abrir = async ({ titulo, detalle, notas, boton, ruta, yaFigura }) => {
    const [{ clave_publica: clave, secreto }, Stripe] = await Promise.all([api("POST", ruta, {}), cargarStripe()]);
    const stripe = Stripe(clave);
    const elementos = stripe.elements({
      clientSecret: secreto, locale: "es", appearance: { theme: document.documentElement.dataset.tema === "oscuro" ? "night" : "stripe" },
    });
    const caja = el("div", { class: "pay-box" });
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
    };
    const enviar = el("button", { type: "submit", class: "btn btn-primary is-last" }, boton);
    const form = el("form", { novalidate: true }, caja, ...notas.filter(Boolean).map((nota) => el("p", { class: "muted" }, nota)),
      error, el("div", { class: "dialog-actions" }, enviar));
    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (enviar.disabled) return;
      mostrarError("");
      conBoton(enviar, "Pagando…", async () => {
        const { error: fallo } = await stripe.confirmPayment({ elements: elementos, redirect: "if_required", confirmParams: { return_url: window.location.href } });
        if (fallo) throw new Error(fallo.message || "No se pudo hacer el pago. Probá con otra tarjeta.");
        for (const espera of ESPERAS_MS) {
          if (await yaFigura().catch(() => false)) break;
          await new Promise((seguir) => setTimeout(seguir, espera));
        }
        const anotado = await yaFigura().catch(() => false);
        marcarVentana(false);
        cerrarVentana();
        await recargar();
        avisar(anotado ? "Pago hecho. El dinero queda retenido." : "Stripe está procesando el pago. Actualizá la página en unos minutos.");
      }).catch((fallo) => mostrarError(fallo.message));
    });
    ventana(titulo, detalle, form);
    elementos.create("payment").mount(caja);
  };

  return { abrir };
};
