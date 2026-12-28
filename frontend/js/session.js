(function (global) {
  // sessionStorage: la sesión se borra al cerrar la pestaña.
  var KEY = "tracpremium.session";
  var ROLE_LABELS = {
    dueno_nave: "Dueño de nave",
    nave: "Dueño de nave",
    generador: "Cargador",
    transportista: "Transportista",
    admin: "Administrador",
    superadmin: "Administrador",
  };

  global.TracPremiumSession = {
    save: function (response) {
      var user = response.user;
      if (!response.token || !user) {
        throw new Error("No pudimos iniciar sesión. Intentá nuevamente más tarde.");
      }
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          token: response.token,
          email: user.email,
          nombre: user.nombre,
          rol: ROLE_LABELS[user.rol] || user.rol,
          emailVerificado: !response.verification || response.verification.email_verificado === 1,
        })
      );
    },
    get: function () {
      try {
        var session = JSON.parse(sessionStorage.getItem(KEY));
        return session && session.token ? session : null;
      } catch (parseError) {
        return null;
      }
    },
    // Página de entrada según el rol: cada uno va a su panel.
    homeUrl: function () {
      var session = this.get();
      if (session && session.rol === ROLE_LABELS.transportista) return "./panel.html";
      if (session && session.rol === ROLE_LABELS.dueno_nave) return "./panel-nave.html";
      if (session && session.rol === ROLE_LABELS.generador) return "./panel-carga.html";
      if (session && session.rol === ROLE_LABELS.admin) return "./panel-admin.html";
      return "./cuenta.html";
    },
    clear: function () {
      sessionStorage.removeItem(KEY);
    },
    // "Cerrar sesión". La del administrador se anula también en el servidor. Las demás no: el servidor
    // cierra todas las sesiones de la cuenta, y dejaría la app del transportista sin enviar su ubicación.
    logout: function () {
      var session = this.get();
      this.clear();
      var irAlLogin = function () {
        window.location.replace("./login.html");
      };
      if (!session || session.rol !== ROLE_LABELS.admin) {
        irAlLogin();
        return;
      }
      // Si el servidor no contesta, se sale igual.
      var espera = new Promise(function (seguir) {
        setTimeout(seguir, 3000);
      });
      Promise.race([global.TracPremiumAuthAPI.logout(session.token), espera]).then(irAlLogin, irAlLogin);
    },
  };
})(window);
