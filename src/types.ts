export type Tipo = 'gasto' | 'ingreso'

export interface Mov {
  id: string
  fecha: string
  /** 'traspaso' mueve dinero entre vuestras cuentas: ni gasto ni ingreso */
  tipo: Tipo | 'traspaso'
  importe: number
  categoria: string
  concepto: string
  /** En un traspaso, a dónde va el dinero ('conjunta' o el id de una cuenta); de dónde sale va en `pago` */
  a?: string
  /** Nombre de quien lo apunta */
  quien: string
  /** 'conjunta', 'efectivo' o el id de una cuenta */
  pago: string
  /** id del gasto fijo que paga */
  fijo?: string
  /** id del ingreso previsto que cobra */
  prev?: string
  /** id de la deuda que baja */
  deuda?: string
  /** Ya estaba pagado/cobrado al empezar: no cambia el saldo */
  noSaldo?: boolean
  /** Fecha real cuando el cierre de mes lo ha pasado al mes siguiente */
  fechaReal?: string
  creado: string
  mod: number
  borrado?: boolean
}

export interface Deuda {
  id: string
  nombre: string
  inicial: number
  nota?: string
  orden: number
  /** ids de gastos fijos cuyas cuotas bajan esta deuda */
  cuotas?: string[]
  saldaEl?: string
  desde?: string
  mod: number
  borrado?: boolean
}

export interface Categoria {
  n: string
  tipo: Tipo
  ic: string
  c: string
  /** presupuesto mensual */
  b?: number
  /** presupuesto distinto en meses concretos (clave: 2026-12) */
  bm?: Record<string, number>
  /** día a día */
  d?: boolean
  /** categoría de gastos fijos */
  fx?: boolean
  rol?: 'ahorro' | 'deudas' | 'nomina'
  /** del día de cierre en adelante cuenta para el mes siguiente */
  sig?: boolean
}

export interface Fijo {
  id: string
  n: string
  a: number
  cat: string
  sub?: string
  desde?: string
  hasta?: string
  sig?: boolean
  /** se paga en varios pagos a lo largo del mes (cada semana, por ejemplo) */
  multi?: boolean
  /** importe de cada uno de esos pagos */
  parte?: number
  /** día del mes en que suele cobrarse */
  dia?: number
}

export interface IngresoPrevisto {
  id: string
  n: string
  cat: string
  quien?: string
  a: number
  sub?: string
  desde?: string
  hasta?: string
  /** entra en varios pagos sueltos */
  multi?: boolean
  /** importes distintos en meses concretos */
  porMes?: Record<string, { a: number; sub?: string }>
  /** meses en los que no entra (quitado solo de ese mes) */
  sinMes?: string[]
  /** solo entra en los meses de porMes */
  soloPorMes?: boolean
  /** día del mes en que suele entrar */
  dia?: number
}

export interface Cuenta {
  id: string
  nombre: string
  tipo: 'personal' | 'ahorro' | 'credito'
  color: string
}

export interface Hito {
  m: string
  t: string
  x?: string
  /** id de deuda: el hito se cumple cuando queda saldada */
  d?: string
}

/** Un mes del plan: lo que debería sobrar y a qué deuda va */
export interface MesPlan {
  m: string
  sobra?: number
  pagos: { d: string; a: number }[]
  /** ahorro acumulado previsto a fin de mes */
  ahorro?: number
  nota?: string
}

export interface Config {
  personas: string[]
  categorias: Categoria[]
  fijos: Fijo[]
  ingresos: IngresoPrevisto[]
  cuentas: Cuenta[]
  hitos: Hito[]
  reglas: string[]
  calendario?: MesPlan[]
  planTitulo?: string
  planSub?: string
  /** 0 = sin cierre */
  diaCierre: number
  saldoInicial?: number
  fechaInicial?: string
  /** Momento exacto en que se escribió el saldo: lo apuntado ese día antes de ese momento ya está dentro de la cifra */
  saldoMomento?: string
  metas: Record<string, number>
  /** Objetivos de ahorro, en euros (por ejemplo 1000, 5000, 10000) */
  objetivosAhorro?: number[]
  /** Lo aprendido al leer extractos del banco: «gasto|texto del comercio» → qué hacer con él */
  reglasBanco?: Record<string, string>
  saldos: Record<string, { saldo: number; fecha: string; momento?: string }>
  /** Cada vez que se pone a mano lo que hay en una cuenta de ahorro (para ver cómo ha crecido con el tiempo) */
  historialAhorro?: { c: string; saldo: number; fecha: string; momento?: string }[]
  /** Solo en memoria (no se guarda): los traspasos, para que los saldos los tengan en cuenta */
  traspasos?: Mov[]
  mod: number
}

export interface Datos {
  cfg: Config
  /** Gastos e ingresos (sin traspasos) */
  movs: Mov[]
  /** Dinero movido entre cuentas */
  traspasos: Mov[]
  deudas: Deuda[]
}
