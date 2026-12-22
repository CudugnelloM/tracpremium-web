(function (global) {
  // sessionStorage: la sesión se borra al cerrar la pestaña.
  var KEY = "tracpremium.session";

  global.TracPremiumSession = {
    // TODO: confirmar contra el backend los nombres de los campos de /auth/login.
    save: function (response, email) {
      var data = (response && response.data) || response || {};
      var user = data.user || data.usuario || {};
      var token = data.token || data.accessToken;
      if (!token) {
        throw new Error("No pudimos iniciar sesión. Intentá nuevamente más tarde.");
      }
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          token: token,
          email: user.email || email,
          nombre: user.nombre || "",
          rol: user.rol || user.role || "",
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
    clear: function () {
      sessionStorage.removeItem(KEY);
    },
  };
})(window);
