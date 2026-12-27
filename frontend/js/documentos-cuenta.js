// Documentos de la cuenta: los sube el usuario y los revisa TracPremium. Los usan los tres paneles.
window.TracPremiumDocumentosCuenta = (panel) => {
  const { el, button, api, avisar, conBoton, hoyEnEspana } = panel;

  const ESTADOS = {
    APROBADO: ["Aprobado", "is-good"],
    RECHAZADO: ["Rechazado. Subilo de nuevo", "is-bad"],
    REQUIERE_ACTUALIZACION: ["Hay que actualizarlo", "is-bad"],
    VENCIDO: ["Vencido", "is-bad"],
  };
  const hayQueCorregir = (doc) => ["RECHAZADO", "REQUIERE_ACTUALIZACION", "VENCIDO"].includes(doc.estado);

  // `advertencia`: qué deja de poder hacer la cuenta mientras se revisa. Vacía si todavía no está habilitada.
  const tarjeta = (titulo, lista, nota, advertencia) => {
    const error = el("p", { class: "form-error", role: "alert" });
    const mostrarError = (texto) => {
      error.textContent = texto;
      error.classList.toggle("is-visible", Boolean(texto));
      if (texto) error.scrollIntoView({ block: "nearest" });
    };

    const fila = (doc) => {
      const [texto, clase] = !doc.cargado ? [doc.obligatorio ? "Falta" : "Sin cargar", doc.obligatorio ? "is-bad" : "muted"]
        : ESTADOS[doc.estado] || ["TracPremium lo está revisando", "is-warn"];
      const archivo = el("input", { type: "file", accept: "application/pdf,image/jpeg,image/png", hidden: true });
      const vence = "vence_en" in doc && el("input", { type: "date", id: "v-" + doc.tipo, min: hoyEnEspana() });
      if (vence) vence.value = doc.vence_en || "";
      const subir = button(doc.cargado ? "Reemplazar" : "Subir", () => {
        if (vence && !(vence.value >= hoyEnEspana())) {
          mostrarError(doc.nombre + (vence.value ? ": esa fecha ya pasó." : ": primero poné la fecha de vencimiento."));
          vence.focus();
          return;
        }
        // El backend deja en revisión toda la cuenta con cualquier archivo nuevo.
        if (!advertencia || window.confirm("TracPremium revisa cada archivo nuevo. " + advertencia + " ¿Seguir?")) archivo.click();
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
      const ver = doc.url && button("Ver", () => panel.verArchivo(doc, mostrarError));
      if (ver) ver.setAttribute("aria-label", "Ver " + doc.nombre);
      return el("div", { class: "panel-row" },
        el("div", { class: "panel-row-main" }, el("strong", {}, doc.nombre), el("span", { class: clase }, texto),
          doc.motivo && el("span", { class: "signal" }, "Motivo: " + doc.motivo)),
        vence && el("div", { class: "form-field doc-date" }, el("label", { for: vence.id }, "Vence el"), vence),
        el("div", { class: "panel-row-actions" }, ver, subir, archivo));
    };
    return el("section", { class: "panel-card nave-card" }, el("h2", {}, titulo), el("p", { class: "muted" }, nota), error, el("div", {}, ...lista.map(fila)));
  };

  // ---------- Sección "Mis datos" del transportista y del dueño de nave ----------

  const ROLES = {
    transportista: {
      nota: "PDF, JPG o PNG. Son los de tu cuenta: los de cada camión y cada chofer van en Vehículos y en Choferes.",
      opcionales: "Subí solo los que tengas. No hacen falta para habilitar la cuenta.",
      advertencia: "Hasta que apruebe tu cuenta de nuevo no vas a poder cargar viajes, tomar cargas ni marcar salidas y entregas.",
      despues: "Cuando TracPremium la apruebe vas a poder cargar viajes y tomar cargas.",
    },
    nave: {
      nota: "PDF, JPG o PNG. Son los de tu cuenta: los de cada nave van en Mis naves.",
      advertencia: "Hasta que apruebe tu cuenta y tus naves de nuevo no vas a poder contestar pedidos y tus naves no reciben reservas nuevas. Las que ya tenés siguen.",
      despues: "Cuando TracPremium la apruebe vas a poder registrar naves y recibir reservas.",
    },
  };

  const deRol = (rol) => {
    const textos = ROLES[rol];
    const traer = async () => (await api("GET", "/documentos/cuenta")).cuenta;

    const situacion = ({ habilitada, suspendida, documentos }) => {
      if (suspendida) return ["Tu cuenta está bloqueada", "Escribinos a admin@tracpremium.com para resolverlo."];
      const faltan = documentos.filter((doc) => doc.obligatorio && !doc.cargado);
      const corregir = documentos.filter((doc) => hayQueCorregir(doc) && (doc.obligatorio || doc.estado !== "VENCIDO"));
      const nombres = (lista) => lista.map((doc) => doc.nombre).join("; ") + ".";
      if (faltan.length || corregir.length) {
        return [habilitada ? "Hay documentos para actualizar" : "Completá tus documentos para poder operar",
          faltan.length && "Falta subir: " + nombres(faltan), corregir.length && "Hay que subir de nuevo: " + nombres(corregir)];
      }
      return habilitada ? null : ["Estamos revisando tu cuenta", textos.despues];
    };

    // Para Inicio: si falla, lo demás de la página sirve igual.
    const aviso = async () => {
      const que = await traer().then(situacion).catch(() => null);
      if (!que) return null;
      const [titulo, ...renglones] = que;
      return el("section", { class: "nave-truck" },
        el("div", {}, el("h2", {}, titulo), ...renglones.filter(Boolean).map((texto) => el("p", {}, texto))),
        el("a", { class: "btn btn-primary", href: "#datos" }, "Ir a Mis datos"));
    };

    const seccion = {
      titulo: "Mis datos",
      suelta: true,
      vista: async () => {
        const cuenta = await traer();
        const [titulo] = situacion(cuenta) || ["Tu cuenta está habilitada."];
        if (window.location.hash === "#datos") panel.encabezar({ bajada: titulo.replace(/\.?$/, ".") });
        const advertencia = cuenta.habilitada && textos.advertencia;
        const opcionales = cuenta.documentos.filter((doc) => !doc.obligatorio);
        return el("div", { class: "home" },
          tarjeta("Documentos de tu cuenta", cuenta.documentos.filter((doc) => doc.obligatorio), textos.nota, advertencia),
          opcionales.length > 0 && tarjeta("Si los tenés", opcionales, textos.opcionales, advertencia));
      },
    };
    return { aviso, seccion };
  };

  return { tarjeta, deRol };
};
