/* Donde se guarda el libro en este teléfono (IndexedDB). Cada cambio se escribe junto con su envío pendiente,
   en un solo paso: o quedan los dos o ninguno. El código "op" evita duplicados si se envía dos veces (9.13) */
import { aplicar, libroVacio } from "../logica/libro.ts";
import type { Cambio, Libro } from "../logica/libro.ts";

export type Envio = Cambio & { id: string; op: string; cuando: number };
export type Deposito = {
  leer(): Promise<{ libro: Libro; faltan: number }>;
  escribir(e: Envio[]): Promise<number>;
  cola(): Promise<Envio[]>;
  enviados(e: Envio[]): Promise<number>;
  vaciar(): Promise<void>;
};

const esperar = <T>(r: IDBRequest<T>) => new Promise<T>((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
const terminar = (t: IDBTransaction) => new Promise<void>((ok, mal) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => mal(t.error); });

export function depositoLocal(nombre: string): Deposito {
  let base: Promise<IDBDatabase> | null = null;
  const abrir = () => (base ??= new Promise<IDBDatabase>((ok, mal) => {
    const r = indexedDB.open(nombre, 1);
    r.onupgradeneeded = () => { for (const s of ["filas", "cola"]) r.result.createObjectStore(s, { keyPath: ["t", "id"] }); };
    r.onsuccess = () => { const b = r.result; b.onversionchange = b.onclose = () => { b.close(); base = null; }; ok(b); };
    r.onerror = () => mal(r.error);
  }).catch(e => { base = null; throw e; }));
  async function transaccion<T>(modo: IDBTransactionMode, f: (filas: IDBObjectStore, cola: IDBObjectStore) => Promise<T> | T): Promise<T> {
    const t = (await abrir()).transaction(["filas", "cola"], modo), fin = terminar(t);
    fin.catch(() => {});
    const r = await f(t.objectStore("filas"), t.objectStore("cola"));
    await fin;
    return r;
  }
  return {
    leer: () => transaccion("readonly", async (filas, cola) => {
      const [todas, faltan] = await Promise.all([esperar(filas.getAll() as IDBRequest<Cambio[]>), esperar(cola.count())]);
      return { libro: aplicar(libroVacio(), todas), faltan };
    }),
    escribir: envios => transaccion("readwrite", (filas, cola) => {
      for (const e of envios) { filas.put({ t: e.t, id: e.id, v: e.v }); cola.put(e); }
      return esperar(cola.count());
    }),
    cola: () => transaccion("readonly", (_, cola) => esperar(cola.getAll() as IDBRequest<Envio[]>)),
    /* Solo quita lo que de verdad se envió: si lo cambiaste mientras tanto, sigue pendiente */
    enviados: envios => transaccion("readwrite", async (_, cola) => {
      for (const e of envios) { const x = await esperar(cola.get([e.t, e.id]) as IDBRequest<Envio | undefined>); if (x?.op === e.op) cola.delete([e.t, e.id]); }
      return esperar(cola.count());
    }),
    vaciar: () => transaccion("readwrite", (filas, cola) => { filas.clear(); cola.clear(); }),
  };
}

/* El mismo depósito en la memoria, para las pruebas */
export function depositoMemoria(): Deposito {
  let libro = libroVacio(), cola: Envio[] = [];
  return {
    leer: async () => ({ libro, faltan: cola.length }),
    escribir: async e => { libro = aplicar(libro, e); cola = [...cola.filter(x => !e.some(y => y.t === x.t && y.id === x.id)), ...e]; return cola.length; },
    cola: async () => cola,
    enviados: async e => { cola = cola.filter(x => !e.some(y => y.op === x.op)); return cola.length; },
    vaciar: async () => { libro = libroVacio(); cola = []; },
  };
}
