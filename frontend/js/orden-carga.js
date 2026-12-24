// En qué orden subir las cargas de un viaje: lo que baja primero sube último, junto a la puerta.
// Las horas son texto 'AAAA-MM-DDTHH:mm', así que se comparan como texto.
window.TracPremiumOrdenCarga = (cargas) => {
  if (cargas.length < 2 || cargas.some((carga) => !carga.carga_en || !carga.descarga_en || carga.descarga_en <= carga.carga_en)) return null;

  const bajada = [...cargas].sort((a, b) => a.descarga_en.localeCompare(b.descarga_en));
  // Manda la hora de carga; si es la misma, primero lo que baja último.
  const subida = [...cargas].sort((a, b) => a.carga_en.localeCompare(b.carga_en) || b.descarga_en.localeCompare(a.descarga_en));

  const empates = [];
  subida.forEach((antes, indice) => subida.slice(indice + 1).forEach((despues) => {
    if (despues.carga_en >= antes.descarga_en) return; // ya bajó cuando sube la otra
    if (antes.descarga_en === despues.descarga_en && antes.destino !== despues.destino) empates.push([antes, despues]);
  }));

  // Las que suben después de otra que baja antes.
  const tapan = subida.map((encima, indice) => ({
    encima,
    tapadas: subida.slice(0, indice).filter((antes) => encima.carga_en < antes.descarga_en && antes.descarga_en < encima.descarga_en),
  })).filter(({ tapadas }) => tapadas.length > 0);

  return {
    pasos: subida.map((carga) => ({ carga, baja: bajada.indexOf(carga) + 1 })),
    // "Al fondo" y "junto a la puerta" solo valen si en algún momento van todas juntas.
    juntas: subida[subida.length - 1].carga_en < bajada[0].descarga_en,
    tapan,
    empates,
  };
};
