(function () {
  var STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,100}$/;
  var PHONE_REGEX = /^\+?[0-9\s-]{7,20}$/;
  var eyeIcon = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/>';
  var eyeOffIcon = '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a20.3 20.3 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a20.3 20.3 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>';

  document.querySelectorAll(".password-toggle").forEach(function (button) {
    var target = document.getElementById(button.dataset.target);
    var svg = button.querySelector("svg");
    if (!target || !svg) return;
    button.addEventListener("click", function () {
      var show = target.type === "password";
      target.type = show ? "text" : "password";
      svg.innerHTML = show ? eyeOffIcon : eyeIcon;
      button.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    });
  });

  var form = document.getElementById("registerForm");
  var errorBox = document.getElementById("registerError");
  var banner = document.getElementById("registerBanner");
  var bannerText = document.getElementById("registerBannerText");
  var continueLink = document.getElementById("registerContinueLink");
  var submitButton = form.querySelector("button[type=submit]");
  var submitButtonDefaultText = submitButton.textContent;

  function showError(message) {
    banner.classList.remove("is-visible");
    errorBox.textContent = message;
    errorBox.classList.add("is-visible");
  }

  function showSuccess(message, email) {
    errorBox.classList.remove("is-visible");
    bannerText.textContent = message;
    continueLink.href = "./verificar.html?email=" + encodeURIComponent(email);
    banner.classList.add("is-visible");
  }

  function setLoading(isLoading) {
    submitButton.disabled = isLoading;
    submitButton.textContent = isLoading ? "Creando cuenta…" : submitButtonDefaultText;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errorBox.classList.remove("is-visible");
    banner.classList.remove("is-visible");

    var rol = form.rol.value;
    var nombre = form.nombre.value.trim();
    var apellido = form.apellido.value.trim();
    var email = form.email.value.trim().toLowerCase();
    var email2 = form.email2.value.trim().toLowerCase();
    var telefono = form.telefono.value.trim();
    var password = form.password.value;
    var password2 = form.password2.value;

    if (!nombre || !apellido || !email || !email2 || !password || !password2) {
      showError("Completá todos los campos obligatorios.");
      return;
    }
    if (email !== email2) {
      showError("Los correos electrónicos no coinciden.");
      return;
    }
    if (telefono && !PHONE_REGEX.test(telefono)) {
      showError("Ingresá un teléfono válido, incluyendo el código de país.");
      return;
    }
    if (password !== password2) {
      showError("Las contraseñas no coinciden.");
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(password)) {
      showError("La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.");
      return;
    }
    if (!form.terms.checked) {
      showError("Debés aceptar los Términos y condiciones para continuar.");
      return;
    }

    var payload = {
      nombre: nombre,
      apellido: apellido,
      email: email,
      confirmEmail: email2,
      password: password,
      confirmPassword: password2,
    };
    if (telefono) {
      payload.telefono = telefono;
    }

    var request;
    if (rol === "nave") {
      request = TracPremiumAuthAPI.registerNave(payload);
    } else if (rol === "transportista") {
      request = TracPremiumAuthAPI.registerTransportista(payload);
    } else {
      request = TracPremiumAuthAPI.registerClient(payload);
    }

    setLoading(true);
    request
      .then(function (response) {
        showSuccess(response.message || "Cuenta creada. Revisá tu correo para verificarla.", email);
        form.reset();
      })
      .catch(function (error) {
        showError(error.message);
      })
      .finally(function () {
        setLoading(false);
      });
  });
})();
