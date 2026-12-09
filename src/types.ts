export type Tipo = 'gasto' | 'ingreso'
/** Quién lo apunta o a quién corresponde: persona 1, persona 2 o los dos */
export type Quien = 'a' | 'b' | 'ab'

export interface Movimiento {
  /** Identificador único (para poder sincronizar entre dos móviles) */
  id: string
  tipo: Tipo
  importe: number
  categoria: string
  /** AAAA-MM-DD */
  fecha: string
  nota?: string
  quien: Quien
  /** Si salió de un gasto o ingreso fijo: su id y el mes (AAAA-MM), para no repetirlo */
  fijo?: string
  /** Última modificación (ms); al sincronizar gana la más reciente */
  mod: number
  borrado?: boolean
}

export interface Fijo {
  id: string
  nombre: string
  tipo: Tipo
  importe: number
  categoria: string
  /** Día del mes en que se carga (1–28) */
  dia: number
  quien: Quien
  activo: boolean
  mod: number
  borrado?: boolean
}

export interface Ajustes {
  nombres: { a: string; b: string }
  /** Lo que ya había ahorrado al empezar a usar la app */
  ahorroInicial: number
  /** Cuánto se quiere ahorrar cada mes */
  objetivoMes: number
  /** Meta de ahorro total (un colchón, una entrada…) */
  meta?: { nombre: string; importe: number }
}

export interface Categoria {
  id: string
  nombre: string
  icono: string
  tipo: Tipo
  /** Gasto del que cuesta prescindir (casa, luz, comida…); el resto es recortable */
  necesario?: boolean
}
