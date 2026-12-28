(function (global) {
  // TODO: volver a "https://api.tracpremium.com/api" cuando el dominio custom
  // esté resuelto (hoy falla el handshake TLS a nivel de dominio, no de CORS).
  var API_BASE_URL =
    "https://tracpremium-backend-production-970653718991.europe-southwest1.run.app/api";

  function getErrorMessage(data, fallback) {
    return (
      (data && data.errors && data.errors[0] && data.errors[0].msg) ||
      (data && data.message) ||
      (data && typeof data.error === "string" && data.error) ||
      fallback ||
      "Ocurrió un error. Intentá nuevamente."
    );
  }

  // body: objeto (JSON), FormData (archivos) o nada. token: solo en rutas con sesión.
  function send(method, path, body, token) {
    var headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    if (body && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    return fetch(API_BASE_URL + path, { method: method, headers: headers, body: body }).catch(function () {
      var networkError = new Error(
        "No pudimos conectarnos con el servidor. Verificá tu conexión e intentá nuevamente."
      );
      networkError.isNetworkError = true;
      throw networkError;
    });
  }

  function request(method, path, body, token) {
    return send(method, path, body, token).then(function (response) {
      return response.text().then(function (text) {
        var data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch (parseError) {
          data = {};
        }

        if (!response.ok) {
          var error = new Error(getErrorMessage(data));
          error.status = response.status;
          error.data = data;
          throw error;
        }

        return data;
      });
    });
  }

  function postJson(path, body) {
    return request("POST", path, body);
  }

  global.TracPremiumAuthAPI = {
    login: function (email, password) {
      return postJson("/auth/login", { usuario: email, contrasena: password });
    },
    verifyLoginCode: function (challengeToken, code) {
      return postJson("/auth/2fa/login/verify", { challengeToken: challengeToken, code: code });
    },
    resendLoginCode: function (challengeToken) {
      return postJson("/auth/2fa/login/resend", { challengeToken: challengeToken });
    },
    registerNave: function (payload) {
      return postJson("/auth/register-nave", payload);
    },
    registerClient: function (payload) {
      return postJson("/auth/register", payload);
    },
    registerTransportista: function (payload) {
      return postJson("/auth/register-transportista", payload);
    },
    verifyEmail: function (email, code) {
      return postJson("/auth/verify-email", { email: email, code: code });
    },
    resendCode: function (email) {
      return postJson("/auth/resend-code", { email: email });
    },
    // Anula la sesión en el servidor. Cierra todas las de la cuenta, también la app.
    logout: function (token) {
      return request("POST", "/users/logout", {}, token);
    },
    request: request,
    // Los archivos privados piden la sesión: se bajan con el token y se abren desde memoria.
    getFile: function (url, token) {
      return send("GET", url.replace(/^\/api/, ""), undefined, token).then(function (response) {
        if (response.ok) return response.blob();
        return response.json().catch(function () { return null; }).then(function (data) {
          var error = new Error(getErrorMessage(data, "No pudimos abrir el archivo."));
          error.status = response.status;
          throw error;
        });
      });
    },
    // Fotos públicas: la API las da como "/api/…" o ya con el dominio.
    assetUrl: function (url) {
      return /^https?:/.test(url) ? url : API_BASE_URL + url.replace(/^\/api/, "");
    },
    getErrorMessage: getErrorMessage,
  };
})(window);
