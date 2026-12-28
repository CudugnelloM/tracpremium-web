(function () {
  var session = TracPremiumSession.get();
  if (!session) {
    window.location.replace("./login.html");
    return;
  }

  document.getElementById("accountEmail").textContent = session.email;
  if (session.nombre) {
    document.getElementById("accountTitle").textContent = "Hola, " + session.nombre;
  }
  if (session.rol) {
    document.getElementById("accountRole").textContent = session.rol;
    document.getElementById("accountRoleRow").hidden = false;
  }
  document.getElementById("panelLink").href = TracPremiumSession.homeUrl();
  document.getElementById("panelLink").hidden = TracPremiumSession.homeUrl() === "./cuenta.html";
  if (!session.emailVerificado) {
    document.getElementById("verifyLink").href =
      "./verificar.html?email=" + encodeURIComponent(session.email);
    document.getElementById("verifyBanner").classList.add("is-visible");
  }
  document.getElementById("logoutBtn").addEventListener("click", function () {
    TracPremiumSession.logout();
  });
})();
