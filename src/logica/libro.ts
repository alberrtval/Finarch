/* El libro: todo lo que anotas. Aquí solo están las formas de los datos y cómo se cambian.
   Los saldos nunca se guardan: se calculan sumando movimientos (0.4) en calculos.ts */
import type { Centavos } from "./dinero.ts";
import type { Fecha, Mes } from "./fechas.ts";

export type TipoCuenta = "corriente" | "ahorro" | "prepago" | "efectivo" | "credito";
export type TipoGasto = "necesidad" | "deseo" | "compromiso" | "sin";
/* inicial: lo que tenía ese día; en una tarjeta de crédito, lo que ya debías. null: todavía no lo anotas */
export type Cuenta = { id: string; nombre: string; tipo: TipoCuenta; debito?: boolean; inicial: Centavos | null; desde: Fecha; corte?: number; pago?: number; orden: number; cerrada?: Fecha; cuadre?: Cuadre; borrado?: number };
/* La última vez que comparaste con tu saldo real (1.15): qué día, cuánto había y cuándo lo hiciste */
export type Cuadre = { fecha: Fecha; saldo: Centavos; cuando: number };
export type Categoria = { id: string; nombre: string; clase: "gasto" | "ingreso"; tipo?: TipoGasto; oculta?: boolean; orden: number; borrado?: number };
export type Plantilla = { id: string; clase: "sueldo" | "fijo"; nombre: string; monto: Centavos; dia: number; desdeMes: Mes; hastaMes?: Mes; categoria: string; orden: number; borrado?: number };
/* "Este mes no": ese mes de esa plantilla no se paga ni se cobra (2.2 y 2.10) */
export type Salto = { id: string; plantilla: string; mes: Mes; borrado?: number };
export type Parte = { id: string; monto: Centavos };
export type Movimiento = {
  id: string; /* cobro: un amigo te pagó (4.9). abono: pagaste una parte de una deuda (3.1) */
  clase: "gasto" | "ingreso" | "transferencia" | "pago" | "ajuste" | "cobro" | "abono"; // ajuste: sale de cuadrar, no es gasto ni ingreso, y su monto puede ser negativo
  fecha: Fecha; creado: number; monto: Centavos;
  cuenta: string;            // de dónde sale, o a dónde entra si es un ingreso
  destino?: string;          // transferencia: la otra cuenta. Pago: la tarjeta de crédito
  categoria?: string; extra?: boolean; nota?: string; debito?: boolean; comision?: Centavos;
  plantilla?: string; mes?: Mes; cierra?: boolean; // de qué sueldo o gasto fijo viene, y si con eso quedó completo
  tipo?: TipoGasto;          // el que tenía su categoría ese día: si después la cambias, este no cambia (8.2)
  cubre?: Parte[];           // pago: qué compras cubrió y con cuánto, para siempre (1.10)
  reparte?: Parte[];         // gasto compartido: cuánto le toca a cada amigo. Lo demás es "Mi parte" (4.8)
  amigo?: string; sobra?: Centavos; // cobro: quién te pagó. En "cubre" va qué pagó, y "sobra" es lo que te dio de más, un ingreso (4.4)
  deuda?: string;            // abono: a qué deuda. Lleva categoría solo si es gasto (3.2)
  incluido?: boolean;        // ya estaba en el saldo inicial: no mueve la cuenta ni cuenta en el mes, pero deja saldado lo de tu amigo (1.2)
  corrige?: { pago: string; monto: Centavos }[]; // al borrarlo se corrigieron estos pagos (9.6)
  borrado?: number;
};
export type Amigo = { id: string; nombre: string; orden: number; borrado?: number };
/* El origen decide si el abono es gasto (3.2): solo lo es en "plazos" */
export type Origen = "prestado" | "plazos" | "parte";
/* total: lo que faltaba el día "desde". viene: el gasto compartido que borraste, si la deuda nació de ahí (9.6) */
export type Deuda = { id: string; nombre: string; origen: Origen; total: Centavos; desde: Fecha; amigo?: string; categoria?: string; viene?: string; orden: number; borrado?: number };
export type Perfil = { id: "perfil"; inicio: Fecha | null; paso: number; listo: boolean; visto: Fecha | null };

export type Tablas = { perfil: Perfil; cuentas: Cuenta; categorias: Categoria; plantillas: Plantilla; saltos: Salto; movimientos: Movimiento; amigos: Amigo; deudas: Deuda };
export type Tabla = keyof Tablas;
export type Libro = { [T in Tabla]: Record<string, Tablas[T]> };
export type Cambio = { [T in Tabla]: { t: T; v: Tablas[T] } }[Tabla];

export const PERFIL: Perfil = { id: "perfil", inicio: null, paso: 1, listo: false, visto: null };
export const libroVacio = (): Libro => ({ perfil: {}, cuentas: {}, categorias: {}, plantillas: {}, saltos: {}, movimientos: {}, amigos: {}, deudas: {} });
export const perfilDe = (l: Libro): Perfil => l.perfil["perfil"] ?? PERFIL;

export function aplicar(l: Libro, cambios: Cambio[]): Libro {
  const n = { ...l }, tocadas = new Set<Tabla>();
  for (const { t, v } of cambios) {
    if (!tocadas.has(t)) { tocadas.add(t); (n as Record<Tabla, unknown>)[t] = { ...n[t] }; }
    (n[t] as Record<string, unknown>)[v.id] = v;
  }
  return n;
}

const porOrden = <T extends { orden: number; borrado?: number }>(r: Record<string, T>) => Object.values(r).filter(x => !x.borrado).sort((a, b) => a.orden - b.orden);
export const cuentasDe = (l: Libro) => porOrden(l.cuentas);
/* anotadas: todas las que tienen saldo. activas: las que no cerraste (9.11) */
export const anotadas = (l: Libro) => cuentasDe(l).filter(c => c.inicial !== null);
export const activas = (l: Libro) => anotadas(l).filter(c => !c.cerrada);
export const esCredito = (c: Cuenta) => c.tipo === "credito";
export const propias = (l: Libro) => activas(l).filter(c => !esCredito(c));
export const tarjetas = (l: Libro) => activas(l).filter(esCredito);
export const plantillasDe = (l: Libro, clase?: Plantilla["clase"]) => porOrden(l.plantillas).filter(p => !clase || p.clase === clase);
export const amigosDe = (l: Libro) => porOrden(l.amigos);
export const deudasDe = (l: Libro) => porOrden(l.deudas);
export const siguienteOrden = (r: Record<string, { orden: number }>) => Object.values(r).reduce((m, x) => Math.max(m, x.orden), 0) + 1;
export const vivos = (l: Libro) => Object.values(l.movimientos).filter(m => !m.borrado).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.creado - b.creado || (a.id < b.id ? -1 : 1)));

/* ---- Categorías (8.1 con cuáles empieza, 8.2 el tipo, 8.3 las automáticas) ---- */
type Base = [id: string, nombre: string, tipo?: TipoGasto];
export const MARCADAS: Base[] = [["comida", "Comida", "necesidad"], ["casa", "Casa", "necesidad"], ["recibos", "Recibos", "necesidad"], ["transporte", "Transporte", "necesidad"], ["salud", "Salud", "necesidad"], ["entretenimiento", "Entretenimiento", "deseo"], ["ropa", "Ropa", "deseo"], ["regalos", "Regalos y compromisos", "compromiso"], ["otros", "Otros", "sin"]];
export const OPCIONALES: Base[] = [["gasolina", "Gasolina", "necesidad"], ["carro", "Carro", "necesidad"], ["supermercado", "Supermercado", "necesidad"], ["cuidado", "Cuidado personal", "necesidad"], ["tecnologia", "Tecnología", "deseo"], ["suscripciones", "Suscripciones", "deseo"], ["gimnasio", "Gimnasio", "deseo"], ["educacion", "Educación", "necesidad"], ["mascotas", "Mascotas", "necesidad"], ["hijos", "Hijos", "necesidad"]];
const DE_INGRESO: Base[] = [["salario", "Salario"], ["extras", "Trabajos extra"], ["recibidos", "Regalos recibidos"], ["otros-ingresos", "Otros ingresos"]];
/* Las que tú puedes elegir al anotar salen en "Del banco". No se guardan en el libro: vienen con la app */
export const DEL_BANCO: Categoria[] = [
  { id: "comisiones", nombre: "Comisiones bancarias", clase: "gasto", tipo: "sin", orden: 901 },
  { id: "intereses-pagados", nombre: "Intereses pagados", clase: "gasto", tipo: "sin", orden: 902 },
  { id: "intereses-ganados", nombre: "Intereses ganados", clase: "ingreso", orden: 903 },
  { id: "recompensas", nombre: "Recompensas", clase: "ingreso", orden: 904 },
];
/* Solo la usa la app, al cuadrar (8.3 y 1.15). No sale al anotar ni al editar */
export const SIN_IDENTIFICAR: Categoria = { id: "sin-identificar", nombre: "Sin identificar", clase: "gasto", tipo: "sin", orden: 905 };
/* Los nombres que ya usa la app: no puedes crear otra igual (8.4) */
export const DE_LA_APP = [...DEL_BANCO, SIN_IDENTIFICAR].map(c => c.nombre).concat("Préstamos perdonados", "Deudas perdonadas", "Dividendos");
export const NUNCA_SE_BORRAN = ["otros", "otros-ingresos"];
const EXTRA_AL_INICIO = ["recibidos", "intereses-ganados", "recompensas"]; // 2.21, ingreso extraordinario
export const extraAlInicio = (categoria: string) => EXTRA_AL_INICIO.includes(categoria);

export function categoriasElegidas(ids: string[]): Cambio[] {
  const gasto = [...MARCADAS, ...OPCIONALES].filter(b => ids.includes(b[0]) || b[0] === "otros"), otros = gasto.findIndex(b => b[0] === "otros");
  gasto.push(...gasto.splice(otros, 1)); // "Otros" siempre al final
  return [...gasto.map(([id, nombre, tipo], i) => ({ t: "categorias" as const, v: { id, nombre, clase: "gasto" as const, tipo: tipo!, orden: i + 1 } })),
    ...DE_INGRESO.map(([id, nombre], i) => ({ t: "categorias" as const, v: { id, nombre, clase: "ingreso" as const, orden: 101 + i } }))];
}
export const categoriaDe = (l: Libro, id?: string): Categoria | undefined => (id ? l.categorias[id] ?? [...DEL_BANCO, SIN_IDENTIFICAR].find(c => c.id === id) : undefined);
export const nombreCategoria = (l: Libro, id?: string) => categoriaDe(l, id)?.nombre ?? "Sin categoría";
/* Las que salen al anotar: las tuyas visibles y, al final, las del banco */
export const paraAnotar = (l: Libro, clase: Categoria["clase"]) => ({ tuyas: porOrden(l.categorias).filter(c => c.clase === clase && !c.oculta), banco: DEL_BANCO.filter(c => c.clase === clase) });
export const tuyas = (l: Libro, clase: Categoria["clase"]) => porOrden(l.categorias).filter(c => c.clase === clase);
