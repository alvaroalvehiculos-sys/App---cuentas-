import { CalendarCheck, ChevronRight, Pencil, PiggyBank, CloudAlert, CloudCheck, Save, SlidersHorizontal, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { FilaMov, Pildora, TituloTarjeta } from '../components/filas'
import { avisar, Barra, Hoja, HojaForm, IconoCat, Vacio } from '../components/ui'
import HojaTraspaso from '../components/HojaTraspaso'
import type { Props } from '../ctx'
import { cambiarConfig } from '../db'
import { useNube } from '../lib/nube'
import { haySaldo, planDeudas, delMes, estadoDeudas, estadoFijos, estadoIngresos, debeCredito, gastoDeHoy, esConj, gastoCredito, ordenDesc, planMes, presupuestos, saldoConjunta, saldoCuenta, tono } from '../lib/calc'
import { aTexto, cap, eur, eurR, eurS, fechaCorta, fechaLarga, mesCorto, mesNombre, moverMes, num2, parseImporte } from '../lib/fmt'
import { cierreMes, cuandoToca, loQueViene, ritmoAhorro } from '../lib/vista'
import { ES_DEMO } from '../lib/demo'
import { catDe } from '../lib/config'
import type { Cuenta, Mov } from '../types'

export default function Inicio({ d, ui }: Props) {
  const { cfg, movs } = d
  const hoy = ui.hoy
  const plan = planMes(cfg, movs, hoy)
  const gHoy = gastoDeHoy(cfg, movs, hoy, plan)
  const [detalle, setDetalle] = useState(false)
  const nube = useNube()
  const hora = new Date().getHours()
  const mes = plan.mes
  const nombreMes = mesNombre(mes)
  const empiezaAqui = !!cfg.fechaInicial && cfg.fechaInicial.startsWith(mes) && !cfg.fechaInicial.endsWith('-01')

  // Al tocar una cuenta se abre su información; el lápiz lleva a cambiar la cifra
  const abrirCuenta = (c: Cuenta) => {
    const sinPoner = c.tipo !== 'credito' && saldoCuenta(cfg, movs, c.id) == null
    if (sinPoner) return editarCuenta(c)
    ui.hoja(<HojaCuenta d={d} ui={ui} cuenta={c} mes={mes} onEditar={() => editarCuenta(c)} />)
  }
  const editarConjunta = () =>
    ui.hoja(
      <HojaForm
        titulo="Saldo de la conjunta"
        intro="Pon lo que marca el banco ahora mismo. A partir de aquí la app suma lo que entra y resta lo que sale. Lo ya apuntado hasta este momento no se vuelve a restar."
        campos={[{ k: 's', etiqueta: 'Saldo en la cuenta conjunta (€)', tipo: 'importe' }, { k: 'f', etiqueta: 'A fecha de', tipo: 'fecha' }]}
        inicial={{ s: aTexto(conSaldo ? plan.saldo : undefined), f: hoy }}
        onGuardar={async (v) => {
          const s = parseImporte(v.s)
          if (!isFinite(s)) return 'Escribe el saldo en euros, por ejemplo 693,50.'
          const f = String(v.f) || hoy
          await cambiarConfig({ saldoInicial: s, fechaInicial: f, saldoMomento: f === hoy ? new Date().toISOString() : undefined })
          avisar('Saldo guardado')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  const editarCuenta = (c: Cuenta) => {
    if (c.tipo === 'credito') {
      const g = debeCredito(cfg, movs, c.id, mes)
      return ui.hoja(
        <HojaForm
          titulo={c.nombre}
          intro={<>Este mes lleváis <b className="text-tinta">{eur(g)}</b> con esta tarjeta. Si el banco dice otra cifra, cámbiala aquí: lo que apuntéis después con la tarjeta se suma solo. Se cobra el mes que viene; no resta del saldo de la conjunta.</>}
          campos={[{ k: 'saldo', etiqueta: 'Gastado con la tarjeta este mes (€)', tipo: 'importe' }]}
          inicial={{ saldo: aTexto(g) }}
          onGuardar={async (v) => {
            const s = parseImporte(v.saldo)
            if (!isFinite(s) || s < 0) return 'Escribe lo gastado en euros.'
            await cambiarConfig((k) => ({ saldos: { ...k.saldos, [c.id]: { saldo: s, fecha: hoy, momento: new Date().toISOString() } } }))
            avisar('Tarjeta actualizada')
          }}
          onCerrar={ui.cerrar}
        />,
      )
    }
    ui.hoja(
      <HojaForm
        titulo={c.nombre}
        intro={c.tipo === 'ahorro'
          ? 'Pon lo que hay hoy en la cuenta de ahorro. Cada vez que apartéis dinero (categoría Ahorro), la app lo suma aquí.'
          : `Pon lo que hay hoy en esta cuenta. Cuando apuntes un gasto o un ingreso con «${c.nombre}», la app lo suma o lo resta aquí y no toca la conjunta.`}
        campos={[{ k: 'saldo', etiqueta: 'Saldo hoy (€)', tipo: 'importe' }]}
        inicial={{ saldo: aTexto(saldoCuenta(cfg, movs, c.id) ?? undefined) }}
        onGuardar={async (v) => {
          const s = parseImporte(v.saldo)
          if (!isFinite(s)) return 'Escribe el saldo en euros.'
          // Lo apuntado hoy hasta este momento ya está dentro de la cifra que pones
          await cambiarConfig((k) => ({ saldos: { ...k.saldos, [c.id]: { saldo: s, fecha: hoy, momento: new Date().toISOString() } } }))
          avisar('Saldo guardado')
        }}
        secundario={{ texto: 'Mover dinero de aquí a otra cuenta', accion: () => ui.hoja(<HojaTraspaso d={d} ui={ui} previo={{ de: c.id }} />) }}
        onCerrar={ui.cerrar}
      />,
    )
  }

  const partes = num2(Math.abs(plan.saldo)).split(',')
  const conSaldo = haySaldo(cfg)
  const pres = presupuestos(cfg, movs, mes).filter((x) => x.b > 0)
  const ds = estadoDeudas(d.deudas, movs, hoy)
  const sig = ds.siguiente
  const pd = planDeudas(cfg, d.deudas, movs, hoy)
  const despues = ds.lista.filter((x) => x.queda > 0 && !x.auto && x.id !== sig?.id).slice(0, 2).map((x) => x.nombre)
  const np = sig?.inicial ? Math.min(1, sig.pagado / sig.inicial) : 0
  const ing = estadoIngresos(cfg, movs, mes)
  const ultimos = [...movs].sort(ordenDesc).slice(0, 3)
  const colorPlan = plan.estado === 'mal' ? '#e0533d' : plan.estado === 'ojo' ? '#d98a12' : '#0f9f77'
  const frac = plan.libre > 0 ? Math.min(1, plan.diasQuedan / plan.diasMes) : 1
  const viene = loQueViene(cfg, d.deudas, movs, hoy)
  // Primero lo que tiene día puesto, por orden; luego lo demás
  const pasos = [...viene.cobros.map((x) => ({ ...x, entra: true })), ...viene.recibos.map((x) => ({ ...x, entra: false }))].sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99))
  const mesAnt = moverMes(mes, -1)
  const aho = ritmoAhorro(cfg, movs, hoy)
  const cierre = Number(hoy.slice(8)) <= 7 ? cierreMes(cfg, d.deudas, movs, mesAnt) : null
  // Recordatorio de copia: solo si no está compartida en la nube y hay algo que perder
  const [posponer, setPosponer] = useState(() => localStorage.getItem('copiaLuego') ?? '')
  const ultimaCopia = localStorage.getItem('copia') ?? ''
  const haceDias = (f: string) => (f ? Math.round((Date.parse(hoy) - Date.parse(f)) / 864e5) : 999)
  const pideCopia = !ES_DEMO && !nube.conectada && movs.length >= 15 && haceDias(ultimaCopia) > 30 && haceDias(posponer) > 14
  const [todoViene, setTodoViene] = useState(false)
  const [verViene, setVerViene] = useState(false)
  const irPresu = () => { ui.setMesVista(mes); ui.ir('presupuesto') }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="-mx-[18px] -mt-[calc(env(safe-area-inset-top)+30px)] flex flex-col gap-3.5 rounded-b-[30px] bg-tinta px-[22px] pb-[22px] pt-[calc(env(safe-area-inset-top)+36px)] text-white">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13px] font-medium text-[#b9d3dc]">{hora < 14 ? 'Buenos días' : hora < 21 ? 'Buenas tardes' : 'Buenas noches'} · {fechaLarga(hoy)}</div>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">Nuestras cuentas</h1>
            {nube.conectada && (
              <div className={`mt-1 flex items-center gap-1.5 text-[12px] font-semibold ${nube.error ? 'text-[#ffb4a6]' : 'text-[#8fd9c2]'}`} data-nube-inicio>
                {nube.error ? <CloudAlert size={14} /> : <CloudCheck size={14} />}{nube.error ? 'Sin poner al día: se hará al volver la conexión' : 'Compartido y al día'}
              </div>
            )}
          </div>
          <button className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-hero" onClick={() => ui.ir('ajustes')} aria-label="Ajustes"><SlidersHorizontal size={20} /></button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[15px] font-semibold text-[#b9d3dc]">{cap(nombreMes)}</span>
          <span className="whitespace-nowrap rounded-full bg-hero px-3 py-1.5 text-[13px] font-bold text-[#ddf0f5]">{plan.diasQuedan === 1 ? 'Último día del mes' : `${plan.diasQuedan} días para fin de mes`}</span>
        </div>
        <button className="py-1 text-center" onClick={() => (conSaldo ? ui.hoja(<HojaCuenta d={d} ui={ui} cuenta={null} mes={mes} onEditar={editarConjunta} />) : editarConjunta())} data-conjunta>
          <div className="text-sm font-medium text-[#b9d3dc]">Saldo en la conjunta</div>
          <div className="num mt-0.5 text-[52px] font-extrabold leading-[1.05] tracking-tight" data-saldo>
            <span className={plan.saldo < 0 ? 'text-[#ffb4a6]' : ''}>{plan.saldo < 0 ? '−' : ''}{partes[0]}<small className="text-[26px] font-bold opacity-80">,{partes[1]} €</small></span>
          </div>
          {conSaldo
            ? <div className="mt-1 text-xs text-[#9fc0c9]">Partiendo de {eur(cfg.saldoInicial!)} el {fechaCorta(cfg.fechaInicial!)}</div>
            : <>
                <div className="mt-1 text-xs text-[#9fc0c9]">De momento solo cuenta lo apuntado, partiendo de cero.</div>
                <div className="mt-2 inline-block rounded-full bg-sube px-4 py-2 text-[13px] font-bold text-white">Poner el saldo real del banco</div>
              </>}
        </button>
        {cfg.cuentas.length > 0 && (() => {
          const ficha = (c: Cuenta, grande = false) => {
            const cred = c.tipo === 'credito'
            const s = cred ? debeCredito(cfg, movs, c.id, mes) : saldoCuenta(cfg, movs, c.id)
            return (
              <button key={c.id} className={`min-w-0 rounded-[14px] border-l-4 bg-hero text-left ${grande ? 'flex items-center justify-between gap-3 px-3.5 py-3' : 'px-2.5 pb-2 pt-2.5'}`} style={{ borderLeftColor: c.color }} onClick={() => abrirCuenta(c)} data-cuenta>
                <div className="min-w-0">
                  <div className={`flex items-center gap-1.5 truncate text-[#b9d3dc] ${grande ? 'text-[13px] font-semibold' : 'text-[11px]'}`}><i className="h-[9px] w-[9px] flex-none rounded-full" style={{ background: c.color }} />{c.nombre}</div>
                  {grande && <div className="mt-px truncate text-[11px] text-[#9fc0c9]">{s == null ? 'Toca y ponlo' : 'Colchón'}</div>}
                </div>
                <div className={`num whitespace-nowrap font-bold ${grande ? 'text-[24px] font-extrabold tracking-tight' : 'mt-1 text-[15px]'}`}>{s == null ? '—' : eurS(s)}</div>
                {!grande && <div className="mt-px truncate text-[10.5px] text-[#9fc0c9]">{cred ? `Se cobra en ${mesCorto(moverMes(mes, 1))}` : s == null ? 'Toca y ponlo' : c.tipo === 'ahorro' ? 'Colchón' : 'Cuenta personal'}</div>}
              </button>
            )
          }
          // Ordenado: el ahorro a lo ancho y, debajo, una columna por persona con las cuentas que llevan su nombre
          const sin = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
          const ahorros = cfg.cuentas.filter((c) => c.tipo === 'ahorro'), resto = cfg.cuentas.filter((c) => c.tipo !== 'ahorro')
          const de = (p: string) => resto.filter((c) => sin(c.nombre).split(/\s+/).includes(sin(p)))
          const [p1, p2] = cfg.personas
          const cols = cfg.personas.length === 2 ? [de(p2), de(p1)] : []
          const porPersona = cols.length === 2 && cols[0].length > 0 && cols[1].length > 0
          const sueltas = porPersona ? resto.filter((c) => !cols[0].includes(c) && !cols[1].includes(c)) : resto
          return (
            <div className="flex flex-col gap-2" data-cuentas>
              {ahorros.map((c) => ficha(c, true))}
              {porPersona && (
                <div className="grid grid-cols-2 gap-2">
                  {cols.map((col, n) => <div key={n} className="flex min-w-0 flex-col gap-2" data-columna={n ? p1 : p2}>{col.map((c) => ficha(c))}</div>)}
                </div>
              )}
              {sueltas.length > 0 && <div className="grid grid-cols-2 gap-2">{sueltas.map((c) => ficha(c))}</div>}
            </div>
          )
        })()}
      </div>

      {gHoy && (() => {
        const t = tono(gHoy.p)
        const R = 54, C = 2 * Math.PI * R, lleno = Math.min(gHoy.p, 1)
        return (
          <div className="tarjeta" data-hoy>
            <TituloTarjeta derecha={<span className="pildora !text-[13px] !font-bold" style={{ background: t.track, color: t.text }}>{gHoy.aviso}</span>}>Hoy llevas gastado</TituloTarjeta>
            <div className="mt-3.5 flex items-center gap-[18px]">
              <div className="relative h-32 w-32 flex-none">
                <svg width="128" height="128" viewBox="0 0 128 128" className="-rotate-90">
                  <circle cx="64" cy="64" r={R} fill="none" stroke={t.track} strokeWidth="13" />
                  <circle cx="64" cy="64" r={R} fill="none" stroke={t.fill} strokeWidth="13" strokeLinecap="round" strokeOpacity={lleno > 0 ? 1 : 0} strokeDasharray={`${(C * lleno).toFixed(1)} ${C.toFixed(1)}`} />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="num text-[29px] font-extrabold leading-none tracking-tight" style={gHoy.p >= 0.85 ? { color: t.text } : undefined}>{eurR(gHoy.g)}</div>
                  <div className="mt-1 text-[12.5px] font-medium text-apagado">de {eurR(gHoy.limite)} hoy</div>
                </div>
              </div>
              <div>
                <div className="text-[13px] font-semibold text-apagado">{gHoy.queda >= 0 ? 'Te quedan para hoy' : 'Te has pasado'}</div>
                <div className="num mb-2 mt-0.5 text-[26px] font-extrabold tracking-tight" style={{ color: t.text }}>{eurR(Math.abs(gHoy.queda))}</div>
                <p className="text-[14.5px] leading-snug text-tinta2">
                  {gHoy.queda < 0 ? `Mañana tendréis un poco menos para llegar al ${plan.diasMes}.` : gHoy.p < 0.6 ? 'Vas bien. Lo que no gastes hoy se suma a mañana.' : 'Estás cerca del límite de hoy. Mejor parar aquí.'}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-linea pt-3 text-[13.5px] text-tinta2">
              <span>Hasta el {plan.diasMes}: <b className="num text-tinta">{eurR(gHoy.disp)}</b> · {plan.diasQuedan} {plan.diasQuedan === 1 ? 'día' : 'días'}</span>
              <button className="whitespace-nowrap font-bold text-[#2b5d6b]" onClick={() => setDetalle(!detalle)}>{detalle ? 'Ocultar detalle ▴' : 'Ver detalle ▾'}</button>
            </div>
          </div>
        )
      })()}

      {(!gHoy || detalle) && (
        <div className="tarjeta" data-plan>
          <TituloTarjeta derecha={<Pildora tono={plan.estado}>{plan.libre < 0 ? 'No llega' : plan.estado === 'ojo' ? 'Cuidado' : plan.conPlan ? 'Según el plan' : 'Vas bien'}</Pildora>}>
            Para gastar hasta el {plan.diasMes}
          </TituloTarjeta>
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 flex-none">
              <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#eef3f4" strokeWidth="11" />
                <circle cx="50" cy="50" r="42" fill="none" stroke={colorPlan} strokeWidth="11" strokeLinecap="round" strokeOpacity={frac > 0 ? 1 : 0} strokeDasharray={`${(frac * 263.9).toFixed(1)} 264`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <b className="num block text-xl font-extrabold leading-none tracking-tight">{eurR(plan.alDia)}</b>
                  <span className="text-[10px] font-semibold text-apagado">al día</span>
                </div>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="num text-[26px] font-extrabold leading-tight tracking-tight" data-libre>
                {plan.libre >= 0 ? eurR(plan.libre) : <span className="text-baja">−{eurR(-plan.libre)}</span>}{' '}
                <small className="text-sm font-semibold text-tinta2">{plan.libre >= 0 ? 'puedes gastar' : plan.conPlan ? 'por debajo de la meta' : 'faltan'}</small>
              </div>
              <p className="mt-1.5 text-[13px] leading-snug text-tinta2">
                {plan.libre > 0
                  ? <>Es lo que hay en la cuenta después de pagar los recibos que faltan{plan.conPlan ? <> y de guardar los <b>{eurR(plan.meta!)}</b> del plan</> : ''}. Unos <b>{eurR(plan.alDia)} al día</b> durante {plan.diasQuedan} {plan.diasQuedan === 1 ? 'día' : 'días'}.</>
                  : plan.conPlan
                    ? <>Con lo que hay en la cuenta y los recibos que faltan, no se llega al {plan.diasMes} con los {eurR(plan.meta!)} del plan.</>
                    : <>Con lo que hay ahora en la cuenta no llega para los recibos que faltan por pagar.{ing.pend > 0 ? <> Aún tienen que entrar unos <b>{eurR(ing.pend)}</b>.</> : ''}</>}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-1.5 rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13px] text-tinta2" data-cuentas>
            <Linea a="Saldo en la conjunta" b={E(plan.saldo)} />
            <Linea a={`Recibos de ${nombreMes} que faltan por pagar`} b={plan.fijos.pend > 0 ? '−' + E(plan.fijos.pend) : 'todo pagado ✓'} />
            {plan.adelantados > 0 && <Linea a={`Recibos de ${mesNombre(moverMes(mes, 1))} ya cobrados`} b={'+' + E(plan.adelantados)} />}
            <div className="flex justify-between gap-2.5 border-t border-linea pt-1.5"><span>Quedará después de los recibos</span><b className={`num whitespace-nowrap ${plan.trasRecibos < 0 ? 'text-baja' : 'text-tinta'}`}>{E(plan.trasRecibos)}</b></div>
            {plan.conPlan && <>
              {plan.nominas > 0 && <Linea a="Nómina cobrada a final de mes (es para el mes que viene)" b={'−' + E(plan.nominas)} />}
              {plan.reservar > 0 && <Linea a="Variables y ayudas para deudas o ahorro" b={'−' + E(plan.reservar)} />}
              <Linea a={`Meta del plan: tener el día ${plan.diasMes}`} b={'−' + E(plan.meta!)} />
              <div className="flex justify-between gap-2.5 border-t border-linea pt-1.5 text-sm"><span>Para gastar hasta el {plan.diasMes}</span><b className={`num whitespace-nowrap text-base ${plan.libre < 0 ? 'text-baja' : 'text-tinta'}`}>{E(plan.libre)}</b></div>
            </>}
            {ing.pend > 0 && <div className="text-[11.5px] leading-snug">Faltan por entrar unos {eurR(ing.pend)} este mes (nóminas, variables, ayudas).{plan.conPlan ? ' Según el plan, los sueldos pagan el mes siguiente y los variables y ayudas van a deudas y ahorro: no cuentan para gastar.' : ''}</div>}
{plan.presu > 0 && <div className="border-t border-linea pt-1.5 text-[11.5px] leading-snug">Aparte, del presupuesto del día a día (compra, gasolina, ocio…) lleváis {eurR(plan.gastado)} de {eurR(plan.presu)}: {plan.presuQueda >= 0 ? `quedan ${eurR(plan.presuQueda)}` : `os habéis pasado ${eurR(-plan.presuQueda)}`}.</div>}
          </div>
          {empiezaAqui && (
            <p className="nota mt-3 border-t border-linea pt-3">Empezasteis a apuntar el {fechaCorta(cfg.fechaInicial!)}. Lo gastado antes ya está descontado del saldo. Si queréis ver en qué se fue, apuntadlo con su fecha (botón +, «Otro día»): no se resta otra vez.</p>
          )}
        </div>
      )}

      <button className="rounded-[22px] bg-white p-4 text-left" onClick={() => ui.ir('ahorro')} data-ahorro-inicio>
        <span className="flex items-center gap-3">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-sube/10 text-sube"><PiggyBank size={24} /></span>
          <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-apagado">Ahorro</span><b className="num block text-[22px] font-extrabold leading-tight tracking-tight">{eur(aho.total)}</b></span>
          <ChevronRight size={20} className="flex-none text-apagado" />
        </span>
        <span className="mt-3 flex flex-col gap-2.5" data-ahorro-objetivos>
          {aho.objetivos.map((x) => (
            <span key={x.o} className="block">
              <span className="flex items-baseline justify-between gap-2 text-[13.5px]">
                <b className="num">{eurR(x.o)}</b>
                <span className={`num font-bold ${x.p >= 1 ? 'text-sube' : 'text-tinta2'}`}>{x.p >= 1 ? 'Conseguido ✓' : (x.p > 0 && x.p < 0.01 ? '<1' : Math.floor(x.p * 100)) + '%'}</span>
              </span>
              <span className="mt-1 block"><Barra p={x.p} color="#0f9f77" fondo="#e2efe9" alto={9} minimo /></span>
              {x.p < 1 && <span className="mt-1 block text-xs text-apagado">Faltan {eurR(x.falta)}{x.llega ? <> · llegáis en <b className="text-tinta2">{mesNombre(x.llega)} de {x.llega.slice(0, 4)}</b></> : ''}</span>}
            </span>
          ))}
        </span>
        {aho.media > 0 ? <span className="mt-2.5 block border-t border-linea pt-2.5 text-[12.5px] text-tinta2">Fechas calculadas con lo que apartáis ahora: unos <b className="text-tinta">{eurR(aho.media)} al mes</b>. Si apartáis más, llegáis antes.</span> : aho.objetivos.some((x) => x.p < 1) && <span className="mt-2.5 block border-t border-linea pt-2.5 text-[12.5px] text-tinta2">Cuando llevéis un mes entero apartando dinero, aquí saldrá en qué fecha llegáis a cada objetivo.</span>}
      </button>
      {cierre && (
        <button className="flex items-center gap-3 rounded-[22px] bg-white p-4 text-left" onClick={() => { ui.setMesVista(mesAnt); ui.ir('resumen') }} data-cierre-aviso>
          <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-sube/10 text-sube"><CalendarCheck size={22} /></span>
          <span className="min-w-0 flex-1"><b className="block text-[15px]">Así fue {mesNombre(mesAnt)}</b><span className="block text-[13px] text-tinta2">Entraron {eurR(cierre.ingresos)} y salieron {eurR(cierre.gastos)}. Toca para ver el cierre.</span></span>
          <ChevronRight size={20} className="flex-none text-apagado" />
        </button>
      )}
      {pideCopia && (
        <div className="flex items-center gap-3 rounded-[22px] bg-white p-4" data-copia-aviso>
          <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-aviso/10 text-aviso"><Save size={21} /></span>
          <button className="min-w-0 flex-1 text-left" onClick={() => ui.ir('ajustes')}><b className="block text-[15px]">Guardad una copia</b><span className="block text-[13px] text-tinta2">{ultimaCopia ? 'Hace más de un mes de la última.' : 'Aún no habéis guardado ninguna.'} Si se pierde el móvil, se pierde todo. Toca para ir.</span></button>
          <button className="grid h-9 w-9 flex-none place-items-center rounded-full bg-fondo text-apagado" aria-label="Ahora no" onClick={() => { localStorage.setItem('copiaLuego', hoy); setPosponer(hoy) }}><X size={18} /></button>
        </div>
      )}
      {(viene.hay || viene.avisos.length > 0) && (
        <div className="tarjeta" data-viene>
          <TituloTarjeta derecha={viene.finMes < 0 ? <Pildora tono="mal">No llega</Pildora> : viene.meta != null ? <Pildora tono={viene.finMes >= viene.meta ? 'bien' : 'ojo'}>{viene.finMes >= viene.meta ? 'Llegáis a la meta' : 'Por debajo de la meta'}</Pildora> : undefined}>Lo que viene</TituloTarjeta>
          {viene.hay && <>
            <div className="text-[13px] font-semibold text-apagado">El día {viene.diasMes} quedarán en la conjunta</div>
            <div className={`num mt-0.5 text-[30px] font-extrabold leading-tight tracking-tight ${viene.finMes < 0 ? 'text-baja' : ''}`} data-finmes>{E(Math.round(viene.finMes)).replace(',00', '')}</div>
          </>}
          {viene.avisos.length > 0 && (
            <div className={`flex flex-col gap-2 ${viene.hay ? 'mt-3' : ''}`} data-avisos>
              {viene.avisos.map((a) => (
                <button key={a.cat} className={`flex items-start gap-2 rounded-[14px] px-3 py-2.5 text-left text-[13.5px] leading-snug ${a.tipo === 'pasada' ? 'bg-baja/10 text-baja' : 'bg-aviso/10 text-aviso'}`} onClick={irPresu}>
                  <TriangleAlert size={17} className="mt-px flex-none" />
                  <span><b>{a.cat}</b>: {a.tipo === 'pasada' ? `os habéis pasado ${eurR(a.por)}.` : `a este ritmo se pasará unos ${eurR(a.por)}.`}</span>
                </button>
              ))}
            </div>
          )}
          {(viene.semana.sale > 0 || viene.semana.entra > 0) && (
            <div className="mt-3 rounded-[14px] bg-[#dff1f6] px-3 py-2.5 text-[13.5px] leading-snug text-petroleo" data-semana>
              <b>De aquí a 7 días:</b>{viene.semana.sale > 0 ? <> salen {eurR(viene.semana.sale)}</> : ''}{viene.semana.sale > 0 && viene.semana.entra > 0 ? ' y' : ''}{viene.semana.entra > 0 ? <> entran {eurR(viene.semana.entra)}</> : ''}.
            </div>
          )}
          {viene.hay && <button className="mt-3 w-full border-t border-linea pt-3 text-left text-[13.5px] font-bold text-[#2b5d6b]" onClick={() => setVerViene(!verViene)} aria-expanded={verViene} data-verviene>{verViene ? 'Ocultar el detalle ▴' : pasos.length ? `Ver las cuentas y los ${pasos.length} pagos y cobros que faltan ▾` : 'Ver las cuentas ▾'}</button>}
          {verViene && viene.hay && <>
            <div className="mt-3 flex flex-col gap-1.5 rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13px] text-tinta2">
              <Linea a="Saldo de hoy" b={E(viene.saldo)} />
              {viene.entra > 0 && <Linea a="Falta por entrar" b={'+' + E(viene.entra)} />}
              {viene.sale > 0 && <Linea a="Recibos que faltan" b={'−' + E(viene.sale)} />}
              {viene.aDeudas > 0 && <Linea a="Pagos a deudas según el plan" b={'−' + E(viene.aDeudas)} />}
              {viene.diario > 0 && <Linea a="Lo que queda del día a día" b={'−' + E(viene.diario)} />}
              {viene.meta != null && <div className="border-t border-linea pt-1.5 text-[12.5px] leading-snug">La meta del plan es tener {eurR(viene.meta)}: {viene.finMes >= viene.meta ? <b className="text-sube">sobran {eurR(viene.finMes - viene.meta)}</b> : <b className="text-aviso">faltan {eurR(viene.meta - viene.finMes)}</b>}.</div>}
            </div>
          </>}
          {verViene && pasos.length > 0 && (
            <div className="mt-3 border-t border-linea pt-1">
              {(todoViene ? pasos : pasos.slice(0, 4)).map((x) => (
                <button key={(x.entra ? 'i' : 'f') + x.id} className="flex w-full items-center gap-2.5 border-linea py-2 text-left [&+&]:border-t" onClick={irPresu}>
                  <IconoCat cfg={cfg} cat={x.cat} t={32} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14.5px] font-semibold">{x.n}</span><span className="block text-xs text-apagado">{x.entra ? 'Por cobrar' : 'Por pagar'}{(() => { const c = cuandoToca(x.dia, viene.hoyDia); return c ? <> · <b className={c.tarde ? 'text-aviso' : 'text-tinta2'}>{c.texto}</b></> : null })()}</span></span>
                  <b className={`num whitespace-nowrap text-[14.5px] ${x.entra ? 'text-sube' : ''}`}>{x.entra ? '+' : '−'}{eurR(x.a)}</b>
                </button>
              ))}
              {pasos.length > 4 && <button className="enlace mt-1.5" onClick={() => setTodoViene(!todoViene)}>{todoViene ? 'Ver menos' : `Ver los ${pasos.length}`}</button>}
            </div>
          )}
          {verViene && viene.hay && <p className="nota mt-2.5">Es una previsión: cuenta con que entra y sale todo lo previsto{viene.diario > 0 ? ' y con que gastáis lo que queda del presupuesto' : ''}.</p>}
        </div>
      )}

      <Seccion titulo="¿Cuánto me queda por gastar?" enlace="Ver todo" onEnlace={() => { ui.setMesVista(mes); ui.ir('presupuesto') }} />
      <div className="tarjeta !px-4 !py-1.5">
        {pres.map((x) => {
          const pasado = x.sp - x.b, t = tono(x.p)
          return (
            <button key={x.c.n} className="flex w-full flex-col gap-[7px] border-linea py-3 text-left [&+&]:border-t" onClick={() => ui.hoja(<HojaGrupo d={d} ui={ui} cat={x.c.n} mes={mes} />)} data-grupo>
              <div className="flex items-center gap-2.5">
                <IconoCat cfg={cfg} cat={x.c.n} t={36} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{x.c.n}</span>
                <span className="num whitespace-nowrap text-sm font-bold" style={{ color: t.text }}>{pasado > 0.005 ? 'te has pasado ' + eurR(pasado) : 'quedan ' + eurR(x.b - x.sp)}</span>
              </div>
              <Barra p={x.p} color={t.fill} fondo={t.track} alto={10} minimo />
              <div className="num text-xs text-tinta2">Gastado {eurR(x.sp)} de {eurR(x.b)}</div>
            </button>
          )
        })}
        <button className="flex w-full flex-col gap-[7px] border-linea py-3 text-left [&+&]:border-t" onClick={() => ui.hoja(<HojaGrupo d={d} ui={ui} cat={null} mes={mes} />)} data-grupo-fijos>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-tinta/10"><CalendarCheck size={18} /></span>
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold">Gastos fijos</span>
            <span className="num whitespace-nowrap text-sm font-bold" style={{ color: tono(0).text }}>{!plan.fijos.filas.length ? 'sin apuntar' : plan.fijos.pend > 0 ? 'faltan ' + eurR(plan.fijos.pend) : 'todo pagado'}</span>
          </div>
          <Barra p={plan.fijos.total ? (plan.fijos.total - plan.fijos.pend) / plan.fijos.total : 0} color={tono(0).fill} fondo={tono(0).track} alto={10} />
          <div className="num text-xs text-tinta2">{plan.fijos.filas.length ? `${plan.fijos.pagados} de ${plan.fijos.filas.length} pagados · ${eurR(plan.fijos.total)} al mes` : 'Añadidlos en Presupuesto'}</div>
        </button>
      </div>

      <Seccion titulo="Camino a cero deudas" enlace="Ver deudas" onEnlace={() => ui.ir('deudas')} />
      <button className="tarjeta text-left" onClick={() => ui.ir('deudas')} data-camino>
        {!d.deudas.length ? (
          <div className="text-[13px] text-tinta2">Sin deudas apuntadas. Si debéis algo, añadidlo aquí y veréis cómo baja.</div>
        ) : sig ? (
          <>
            <div className="flex items-center justify-between gap-2"><b className="text-base">{sig.nombre}</b><span className="whitespace-nowrap rounded-full bg-[#dff1f6] px-2.5 py-1 text-xs font-extrabold text-petroleo">Prioridad 1</span></div>
            <div className="mb-2.5 mt-3 flex gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="relative h-3.5 flex-1 overflow-hidden rounded bg-[#d5dee3]"><i className="absolute inset-y-0 left-0 bg-petroleo" style={{ width: `${Math.max(0, Math.min(1, np * 5 - i)) * 100}%` }} /></div>
              ))}
            </div>
            <div className="text-[13px] leading-snug text-tinta2">Pagado <b className="text-tinta">{eurR(sig.pagado)}</b> de {eurR(sig.inicial)}{despues.length ? ' · siguiente: ' + despues.join(' y ') : ''}</div>
            <div className="mt-3 border-t border-linea pt-3">
              <div className="flex items-baseline justify-between gap-2 text-[13px] text-tinta2"><span>Todas las deudas</span><b className="num text-tinta">{Math.round((ds.ini ? ds.pagado / ds.ini : 0) * 100)}% pagado</b></div>
              <div className="mt-1.5"><Barra p={ds.ini ? ds.pagado / ds.ini : 0} color="#0d5c73" fondo="#d5dee3" alto={8} /></div>
              <div className="mt-1.5 text-[13px] text-tinta2">Quedan <b className="text-tinta">{eurR(ds.queda)}</b> de {eurR(ds.ini)}{cfg.planTitulo ? <> · meta: {cfg.planTitulo.charAt(0).toLowerCase() + cfg.planTitulo.slice(1)}</> : ''}</div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2"><b className="text-base">{ds.queda > 0 ? '¡Deudas personales saldadas!' : '¡Sin deudas!'}</b><span className="rounded-full bg-[#dff1f6] px-2.5 py-1 text-xs font-extrabold text-petroleo">Hecho</span></div>
            {ds.queda > 0 && <div className="mt-2 text-[13px] text-tinta2">Quedan {eurR(ds.queda)} de préstamos, que bajan solos con sus cuotas.</div>}
          </>
        )}
        {pd && pd.toca.length > 0 && (
          <div className="mt-2.5 border-t border-linea pt-2.5 text-[13px] leading-snug text-tinta2" data-toca>
            {pd.faltaTotal > 0
              ? <>Según el plan, este mes {pd.toca.filter((x) => x.falta > 0).map((x) => <span key={x.id}><b className="text-tinta">{x.nombre} {eurR(x.falta)}</b></span>).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ' y ', x] : [x]), [])}.</>
              : <b className="text-sube">Los pagos de este mes según el plan ya están hechos ✓</b>}
          </div>
        )}
      </button>

      <div className="tarjeta">
        <TituloTarjeta derecha={<button className="enlace" onClick={() => { ui.buscar(''); ui.ir('movimientos') }}>Ver todos</button>}>Últimos movimientos</TituloTarjeta>
        {ultimos.length ? ultimos.map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />) : <Vacio>Aún no habéis apuntado nada.<br />Toca el botón <b>+</b> para añadir el primer gasto.</Vacio>}
      </div>
    </div>
  )
}

/** Con céntimos y con el signo menos de verdad, para que las cuentas se puedan repasar */
const E = (n: number) => eur(n).replace('-', '−')
const Linea = (p: { a: string; b: string }) => <div className="flex justify-between gap-2.5"><span>{p.a}</span><b className="whitespace-nowrap text-tinta">{p.b}</b></div>
function Seccion(p: { titulo: string; enlace: string; onEnlace: () => void }) {
  return (
    <div className="-mb-1 mx-0.5 mt-1.5 flex items-center justify-between">
      <h2 className="text-[17px] font-extrabold tracking-tight">{p.titulo}</h2>
      <button className="enlace" onClick={p.onEnlace}>{p.enlace}</button>
    </div>
  )
}

/** Al tocar un grupo de «¿Cuánto me queda por gastar?»: sus gastos del mes, el último primero. Con `cat` nulo, los gastos fijos */
function HojaGrupo({ d, ui, cat, mes }: Props & { cat: string | null; mes: string }) {
  const x = cat ? presupuestos(d.cfg, d.movs, mes).find((y) => y.c.n === cat) : null
  const fijos = cat ? null : estadoFijos(d.cfg, d.movs, mes)
  // En los fijos cuentan los pagos enlazados y los que la app reconoce por su categoría
  const ids = new Set(fijos?.filas.flatMap((r) => (r.m ? [r.m.id] : [])))
  const lista = delMes(d.movs, mes).filter((m) => m.tipo === 'gasto' && (cat ? m.categoria === cat : !!m.fijo || ids.has(m.id))).sort(ordenDesc)
  const total = lista.reduce((a, m) => a + m.importe, 0)
  // El lápiz sube o baja el presupuesto de este grupo
  const cambiarPresu = () => {
    if (!cat) return
    ui.hoja(
      <HojaForm
        titulo={'Presupuesto de ' + cat}
        intro={<>¿Cuánto queréis gastar como máximo al mes? Este mes lleváis <b className="text-tinta">{eur(total)}</b>. Pon 0 si no queréis límite.</>}
        campos={[{ k: 'b', etiqueta: 'Presupuesto (€)', tipo: 'importe' }, { k: 'solo', etiqueta: `Solo para ${mesNombre(mes)} (los demás meses siguen como estaban)`, tipo: 'check' }]}
        inicial={{ b: aTexto(x?.b), solo: x?.c.bm?.[mes] != null }}
        onGuardar={async (v) => {
          const b = parseImporte(v.b)
          if (!(b >= 0)) return 'Escribe una cantidad en euros.'
          await cambiarConfig((k2) => ({
            categorias: k2.categorias.map((y) => {
              if (y.n !== cat || y.tipo !== 'gasto') return y
              const bm = { ...(y.bm ?? {}) }
              delete bm[mes]
              if (v.solo) bm[mes] = b
              return { ...y, b: v.solo ? y.b : b, bm: Object.keys(bm).length ? bm : undefined }
            }),
          }))
          avisar(`Presupuesto de ${cat.toLowerCase()}: ${eur(b)}`)
        }}
        onCerrar={ui.cerrar}
      />,
    )
  }
  return (
    <Hoja titulo={cat ?? 'Gastos fijos'} onCerrar={ui.cerrar} alta accion={cat ? <button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={cambiarPresu} aria-label="Cambiar el presupuesto" data-editar><Pencil size={18} /></button> : undefined}>
      <div className="flex flex-col gap-3" data-hoja-grupo>
        <div className="rounded-[18px] bg-white px-4 py-3">
          <div className="text-xs font-semibold text-apagado">Gastado en {mesNombre(mes)}</div>
          <div className="num mt-0.5 text-[26px] font-extrabold tracking-tight">{eur(total)}</div>
          <div className="num mt-0.5 text-[13px] text-tinta2">
            {x && x.b > 0 ? (x.sp > x.b ? `Os habéis pasado ${eur(x.sp - x.b)} del presupuesto de ${eur(x.b)}` : `Quedan ${eur(x.b - x.sp)} de ${eur(x.b)}`) : fijos ? (fijos.pend > 0 ? `Faltan por pagar ${eur(fijos.pend)} · ${fijos.pagados} de ${fijos.filas.length} pagados` : 'Todo pagado') : 'Sin presupuesto puesto'}
            {lista.length > 0 && ` · ${lista.length === 1 ? '1 gasto' : lista.length + ' gastos'}`}
          </div>
        </div>
        {lista.length ? (
          <div className="rounded-[18px] bg-white px-4 py-1">{lista.map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />)}</div>
        ) : (
          <p className="nota px-1 text-center">Este mes aún no hay gastos aquí.</p>
        )}
        {cat ? <button className="btn-verde" onClick={() => ui.mov(null, { tipo: 'gasto', cat })}>Apuntar un gasto de {cat}</button> : <button className="btn-verde" onClick={() => { ui.setMesVista(mes); ui.ir('presupuesto') }}>Ver y marcar los gastos fijos</button>}
        {cat && <button className="btn-claro" onClick={() => { ui.cerrar(); ui.buscar(cat); ui.setMesVista(mes); ui.ir('movimientos') }}>Verlo en Movimientos (otros meses)</button>}
      </div>
    </Hoja>
  )
}

/** Al tocar una cuenta de la portada (o el saldo de la conjunta, con `cuenta` nula): lo que hay, el desglose del mes y sus movimientos */
function HojaCuenta({ d, ui, cuenta, mes, onEditar }: Props & { cuenta: Cuenta | null; mes: string; onEditar: () => void }) {
  const { cfg, movs } = d
  const id = cuenta?.id ?? 'conjunta'
  const cred = cuenta?.tipo === 'credito', aho = cuenta?.tipo === 'ahorro'
  const catsAhorro = new Set(cfg.categorias.filter((c) => c.rol === 'ahorro').map((c) => c.n))
  const suyo = (m: Mov) => (cuenta ? (aho ? m.tipo === 'gasto' && catsAhorro.has(m.categoria) : m.pago === id) : esConj(m.pago))
  const delMesSuyo = delMes(movs, mes).filter(suyo)
  const tras = delMes(d.traspasos, mes).filter((t) => t.pago === id || t.a === id)
  const lista = [...delMesSuyo, ...tras].sort(ordenDesc)
  const cifra = cuenta ? (cred ? debeCredito(cfg, movs, id, mes) : saldoCuenta(cfg, movs, id) ?? 0) : saldoConjunta(cfg, movs)
  const entra = aho ? delMesSuyo.reduce((a, m) => a + m.importe, 0) : delMesSuyo.reduce((a, m) => a + (m.tipo === 'ingreso' ? m.importe : 0), 0)
  const sale = aho ? 0 : delMesSuyo.reduce((a, m) => a + (m.tipo === 'gasto' ? m.importe : 0), 0)
  const llega = tras.reduce((a, t) => a + (t.a === id ? t.importe : 0), 0), seVa = tras.reduce((a, t) => a + (t.pago === id ? t.importe : 0), 0)
  // Desglose por categoría de lo gastado con ella este mes
  const por = new Map<string, number>()
  if (!aho) for (const m of delMesSuyo) if (m.tipo === 'gasto') por.set(m.categoria, (por.get(m.categoria) ?? 0) + m.importe)
  const cats = [...por.entries()].sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...cats.map((x) => x[1]))
  const s = cuenta ? cfg.saldos[id] : null
  const antes = cred ? gastoCredito(movs, id, moverMes(mes, -1)) : 0
  const Dato = (p: { k: string; v: string; c?: string }) => <div className="min-w-0 flex-1 rounded-2xl bg-fondo px-3 py-2"><div className="text-[11px] font-semibold text-apagado">{p.k}</div><div className={`num mt-0.5 truncate text-[15px] font-bold ${p.c ?? ''}`}>{p.v}</div></div>
  return (
    <Hoja titulo={cuenta?.nombre ?? 'Cuenta conjunta'} onCerrar={ui.cerrar} alta accion={<button className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-white" onClick={onEditar} aria-label="Cambiar la cifra" data-editar><Pencil size={18} /></button>}>
      <div className="flex flex-col gap-3" data-hoja-cuenta>
        <div className="rounded-[18px] bg-white px-4 py-3.5">
          <div className="text-xs font-semibold text-apagado">{cred ? `Gastado con la tarjeta en ${mesNombre(mes)}` : aho ? 'Ahorrado' : 'Saldo ahora'}</div>
          <div className={`num mt-0.5 text-[30px] font-extrabold tracking-tight ${cifra < 0 ? 'text-baja' : ''}`} data-cifra>{eur(cifra)}</div>
          <div className="mt-0.5 text-[13px] text-tinta2">
            {cred ? `Se cobra en ${mesNombre(moverMes(mes, 1))}. No resta de la conjunta hasta entonces.`
              : cuenta ? (s ? `Puesto a mano el ${fechaCorta(s.fecha)} (${eur(s.saldo)}); desde entonces la app suma y resta sola.` : 'Calculado con lo apuntado.')
              : haySaldo(cfg) ? `Partiendo de ${eur(cfg.saldoInicial!)} el ${fechaCorta(cfg.fechaInicial!)}; desde entonces la app suma y resta sola.` : 'Calculado con lo apuntado, partiendo de cero.'}
          </div>
          {cred && s && s.fecha.startsWith(mes) && <div className="mt-1 text-[13px] text-tinta2">De esa cifra, <b className="text-tinta">{eur(s.saldo)}</b> se pusieron a mano el {fechaCorta(s.fecha)}; el resto son gastos apuntados después.</div>}
          {cred && antes > 0 && <div className="mt-1 text-[13px] text-tinta2">El mes pasado fueron <b className="text-tinta">{eur(antes)}</b> (se cobran en {mesNombre(mes)}).</div>}
          <div className="mt-3 flex gap-2">
            {!cred && <Dato k={aho ? 'Apartado este mes' : 'Entra este mes'} v={'+' + eurR(entra)} c="text-sube" />}
            {!aho && <Dato k={cred ? 'Gastos apuntados' : 'Sale este mes'} v={(cred ? '' : '−') + eurR(sale)} c={cred ? '' : 'text-baja'} />}
            {!cred && (llega > 0 || seVa > 0) && <Dato k="Movido entre cuentas" v={(llega - seVa > 0 ? '+' : llega - seVa < 0 ? '−' : '') + eurR(Math.abs(llega - seVa))} />}
          </div>
        </div>

        {cats.length > 0 && (
          <div className="rounded-[18px] bg-white px-4 py-3.5" data-desglose>
            <div className="text-xs font-semibold text-apagado">En qué se ha ido en {mesNombre(mes)}</div>
            <div className="mt-2 flex flex-col gap-2">
              {cats.map(([c, v]) => (
                <div key={c} className="flex items-center gap-2 text-[13px]">
                  <span className="w-[112px] flex-none truncate text-tinta2">{c}</span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-fondo"><i className="block h-full rounded-full" style={{ width: (v / max) * 100 + '%', background: catDe(cfg, c).c }} /></span>
                  <span className="num w-[70px] flex-none text-right font-semibold">{eurR(v)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {lista.length ? (
          <div className="rounded-[18px] bg-white px-4 py-1" data-cuenta-lista>
            <div className="pt-2.5 text-xs font-semibold text-apagado">Movimientos de {mesNombre(mes)}, el último primero</div>
            {lista.slice(0, 60).map((m) => <FilaMov key={m.id} d={d} ui={ui} m={m} conFecha />)}
          </div>
        ) : <p className="nota px-1 text-center">Este mes aún no hay movimientos aquí.</p>}

        {cred
          ? <button className="btn-oscuro" onClick={() => ui.hoja(<HojaTraspaso d={d} ui={ui} previo={{ de: 'conjunta', a: id }} />)}>Ya la han cobrado: pagarla desde la conjunta</button>
          : <button className="btn-oscuro" onClick={() => ui.hoja(<HojaTraspaso d={d} ui={ui} previo={cuenta ? { de: id } : { a: 'conjunta' }} />)}>Mover dinero</button>}
        {aho && <button className="btn-claro" onClick={() => ui.ir('ahorro')}>Ver el ahorro y los objetivos</button>}
        {!aho && <button className="btn-claro" onClick={() => { ui.cerrar(); ui.buscar(cuenta ? cuenta.nombre : ''); ui.setMesVista(mes); ui.ir('movimientos') }}>Verlo en Movimientos (otros meses)</button>}
      </div>
    </Hoja>
  )
}
