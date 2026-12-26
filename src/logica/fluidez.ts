/* Decide si el vidrio frena a este celular. Mira cuánto tarda cada cuadro mientras viaja el anillo.
   Un tirón suelto no cuenta: hacen falta varios viajes lentos */
const VENTANA = 5, LENTOS = 3;

/* null: la medida no sirve (la app quedó detrás de otra o hubo muy poco que medir) */
export function fueLento(cuadros: number[]): boolean | null {
  if (cuadros.length < 4 || cuadros.some(x => x > 1000)) return null;
  const orden = [...cuadros].sort((a, b) => a - b);
  /* El ritmo propio del teléfono: con ahorro de batería el iPhone va a 30 cuadros, y eso no es trabarse */
  const ritmo = Math.min(34, Math.max(16.7, orden[Math.floor(orden.length / 4)]!));
  const sinElPeor = orden.slice(0, -1); // el cuadro en que nace la pantalla siempre es el más largo
  const tarde = sinElPeor.filter(x => x > ritmo * 1.7).length, media = sinElPeor.reduce((a, b) => a + b, 0) / sinElPeor.length;
  return orden[Math.floor(orden.length / 4)]! > 40 || tarde >= 3 || media > ritmo * 1.35;
}

export function crearVigia(alTrabarse: () => void) {
  let ultimos: boolean[] = [];
  return {
    viaje(cuadros: number[]) {
      const l = fueLento(cuadros);
      if (l === null) return;
      ultimos = [...ultimos, l].slice(-VENTANA);
      if (ultimos.filter(Boolean).length >= LENTOS) { ultimos = []; alTrabarse(); }
    },
  };
}
