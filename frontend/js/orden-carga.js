// En qué orden subir las cargas de un viaje: lo que baja primero sube último, junto a la puerta.
// Las horas son texto 'AAAA-MM-DDTHH:mm', así que se comparan como texto.
window.TracPremiumOrdenCarga = (cargas) => {
  if (cargas.length < 2 || cargas.some((carga) => !carga.carga_en || !carga.descarga_en || carga.descarga_en <= carga.carga_en)) return null;

  const bajada = [...cargas].sort((a, b) => a.descarga_en.localeCompare(b.descarga_en));
  // Lo que se recoge seguido en el mismo lugar y el mismo día espera junto en el muelle:
  // ahí el orden lo decide la descarga, no la hora anotada. Entre paradas distintas manda la hora de carga.
  const lugar = (carga, campo = "origen") => TracPremiumTextoLugar.clave(TracPremiumTextoLugar.deCarga(carga, campo));
  const paradas = [];
  [...cargas].sort((a, b) => a.carga_en.localeCompare(b.carga_en)).forEach((carga) => {
    const ultima = paradas[paradas.length - 1];
    const junta = ultima
      && (ultima[0].carga_en === carga.carga_en
        || (lugar(carga) && lugar(carga) === lugar(ultima[0]) && carga.carga_en.slice(0, 10) === ultima[0].carga_en.slice(0, 10)))
      && ultima.every((otra) => carga.carga_en < otra.descarga_en);
    if (junta) ultima.push(carga);
    else paradas.push([carga]);
  });
  paradas.forEach((parada) => parada.sort((a, b) => b.descarga_en.localeCompare(a.descarga_en)));
  const subida = paradas.flat();
  const parada = (carga) => paradas.findIndex((lista) => lista.includes(carga));

  const empates = [];
  subida.forEach((antes, indice) => subida.slice(indice + 1).forEach((despues) => {
    if (parada(antes) !== parada(despues) && despues.carga_en >= antes.descarga_en) return; // ya bajó cuando sube la otra
    if (antes.descarga_en === despues.descarga_en && lugar(antes, "destino") !== lugar(despues, "destino")) empates.push([antes, despues]);
  }));

  // Las que suben después de otra que baja antes.
  const tapan = subida.map((encima, indice) => ({
    encima,
    tapadas: subida.slice(0, indice).filter((antes) => encima.carga_en < antes.descarga_en && antes.descarga_en < encima.descarga_en),
  })).filter(({ tapadas }) => tapadas.length > 0);

  return {
    pasos: subida.map((carga) => ({ carga, baja: bajada.indexOf(carga) + 1 })),
    // "Al fondo" y "junto a la puerta" solo valen si en algún momento van todas juntas.
    juntas: cargas.every((carga) => carga.carga_en < bajada[0].descarga_en),
    // Alguna hora de carga dice otro orden: se avisa que manda la descarga.
    reordena: subida.some((carga, indice) => indice > 0 && carga.carga_en < subida[indice - 1].carga_en),
    tapan,
    empates,
  };
};
