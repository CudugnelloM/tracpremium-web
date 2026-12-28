(function () {
  var emailInput = document.getElementById("email");
  var params = new URLSearchParams(window.location.search);
  var emailFromUrl = (params.get("email") || "").trim();
  if (emailFromUrl) {
    emailInput.value = emailFromUrl;
    emailInput.readOnly = true;
  }

  var codeInput = document.getElementById("code");
  codeInput.addEventListener("input", function () {
    codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
  });

  var form = document.getElementById("verifyForm");
  var errorBox = document.getElementById("verifyError");
  var banner = document.getElementById("verifyBanner");
  var submitButton = form.querySelector("button[type=submit]");
  var submitButtonDefaultText = submitButton.textContent;

  function showError(message) {
    banner.classList.remove("is-visible");
    banner.innerHTML = "";
    errorBox.textContent = message;
    errorBox.classList.add("is-visible");
  }

  function showSuccess(message) {
    errorBox.classList.remove("is-visible");
    banner.innerHTML = "";
    banner.appendChild(document.createTextNode(message));
    var loginLink = document.createElement("a");
    loginLink.href = "./login.html";
    loginLink.textContent = "Ir a iniciar sesión";
    banner.appendChild(loginLink);
    banner.classList.add("is-visible");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errorBox.classList.remove("is-visible");
    banner.classList.remove("is-visible");

    var email = emailInput.value.trim();
    var code = codeInput.value.trim();

    if (!email) {
      showError("Ingresá el correo electrónico asociado a tu cuenta.");
      return;
    }
    if (code.length !== 6) {
      showError("El código debe tener 6 dígitos.");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Verificando…";
    TracPremiumAuthAPI.verifyEmail(email, code)
      .then(function (response) {
        showSuccess(response.message || "Email verificado correctamente.");
      })
      .catch(function (error) {
        showError(error.message);
      })
      .finally(function () {
        submitButton.disabled = false;
        submitButton.textContent = submitButtonDefaultText;
      });
  });

  var resendBtn = document.getElementById("resendBtn");
  var timer = 0;
  var interval = null;
  var resendBtnDefaultText = resendBtn.textContent;

  function tick() {
    timer -= 1;
    if (timer <= 0) {
      clearInterval(interval);
      interval = null;
      resendBtn.disabled = false;
      resendBtn.textContent = resendBtnDefaultText;
    } else {
      resendBtn.textContent = "Reenviar en " + timer + "s";
    }
  }

  resendBtn.addEventListener("click", function () {
    if (interval) return;

    var email = emailInput.value.trim();
    if (!email) {
      showError("Ingresá el correo electrónico asociado a tu cuenta.");
      return;
    }

    errorBox.classList.remove("is-visible");
    banner.classList.remove("is-visible");
    resendBtn.disabled = true;
    resendBtn.textContent = "Enviando…";

    TracPremiumAuthAPI.resendCode(email)
      .then(function (response) {
        banner.innerHTML = "";
        banner.appendChild(document.createTextNode(response.message || "Código reenviado."));
        banner.classList.add("is-visible");

        timer = 60;
        resendBtn.textContent = "Reenviar en " + timer + "s";
        interval = setInterval(tick, 1000);
      })
      .catch(function (error) {
        showError(error.message);
        resendBtn.disabled = false;
        resendBtn.textContent = resendBtnDefaultText;
      });
  });
})();
