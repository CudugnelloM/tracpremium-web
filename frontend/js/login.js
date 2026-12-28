(function () {
  if (TracPremiumSession.get()) {
    window.location.replace(TracPremiumSession.homeUrl());
    return;
  }

  var form = document.getElementById("loginForm");
  var codeForm = document.getElementById("codeForm");
  var banner = document.getElementById("loginBanner");
  var resendButton = document.getElementById("resendCodeBtn");
  var challengeToken = null;

  function showError(id, message) {
    var box = document.getElementById(id);
    box.textContent = message;
    box.classList.add("is-visible");
  }

  function clearMessages() {
    document.getElementById("loginError").classList.remove("is-visible");
    document.getElementById("codeError").classList.remove("is-visible");
    banner.classList.remove("is-visible");
  }

  function showBanner(response) {
    banner.textContent =
      response.message + (response.maskedPhone ? " Teléfono: " + response.maskedPhone : "");
    banner.classList.add("is-visible");
  }

  function enter(response) {
    TracPremiumSession.save(response);
    window.location.assign(TracPremiumSession.homeUrl());
  }

  // Deshabilita el botón mientras dura la petición y muestra el error si falla.
  function run(button, loadingText, errorId, request) {
    var defaultText = button.textContent;
    clearMessages();
    button.disabled = true;
    button.textContent = loadingText;
    request()
      .catch(function (error) {
        showError(errorId, error.message);
      })
      .finally(function () {
        button.disabled = false;
        button.textContent = defaultText;
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = form.email.value.trim().toLowerCase();
    var password = form.password.value;
    clearMessages();
    if (!email || !password) {
      showError("loginError", "Ingresá tu correo y tu contraseña.");
      return;
    }

    run(form.querySelector("button[type=submit]"), "Ingresando…", "loginError", function () {
      return TracPremiumAuthAPI.login(email, password).then(function (response) {
        if (!response.requiresTwoFactor) {
          enter(response);
          return;
        }
        challengeToken = response.challengeToken;
        form.hidden = true;
        codeForm.hidden = false;
        showBanner(response);
        codeForm.code.focus();
      });
    });
  });

  codeForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var code = codeForm.code.value.trim();
    clearMessages();
    if (!code) {
      showError("codeError", "Ingresá el código que te enviamos por SMS.");
      return;
    }

    run(codeForm.querySelector("button[type=submit]"), "Confirmando…", "codeError", function () {
      return TracPremiumAuthAPI.verifyLoginCode(challengeToken, code).then(enter);
    });
  });

  resendButton.addEventListener("click", function () {
    run(resendButton, "Enviando…", "codeError", function () {
      return TracPremiumAuthAPI.resendLoginCode(challengeToken).then(function (response) {
        challengeToken = response.challengeToken;
        showBanner(response);
      });
    });
  });
})();
