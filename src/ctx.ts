import { ES_DEMO } from './lib/demo'
import type { ReactNode } from 'react'
import type { Datos, Mov, Tipo } from './types'

export type Vista = 'inicio' | 'movimientos' | 'presupuesto' | 'resumen' | 'plan' | 'deudas' | 'ahorro' | 'ajustes' | 'info'

export interface Ui {
  hoy: string
  ir: (v: Vista) => void
  /** Abre o cierra (null) una hoja */
  hoja: (n: ReactNode | null) => void
  cerrar: () => void
  /** Alta o edición de un movimiento */
  mov: (m?: Mov | null, previo?: { tipo?: Tipo; cat?: string; pago?: string; quien?: string; importe?: number }) => void
  mesVista: string
  setMesVista: (k: string) => void
  buscar: (q: string) => void
}
export interface Props {
  d: Datos
  ui: Ui
}
export const quienUltimo = (d: Datos) => {
  const q = ES_DEMO ? null : localStorage.getItem('quien')
  return q && d.cfg.personas.includes(q) ? q : d.cfg.personas[0] ?? ''
}
