import { CalendarCheck, CloudAlert, CloudCheck, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { FilaMov, Pildora, TituloTarjeta } from '../components/filas'
import { avisar, Barra, HojaForm, IconoCat, Vacio } from '../components/ui'
import type { Props } from '../ctx'
import { cambiarConfig } from '../db'
import { useNube } from '../lib/nube'
import { planDeudas, estadoDeudas, estadoIngresos, gastoCredito, gastoDeHoy, ordenDesc, planMes, presupuestos, saldoCuenta, tono } from '../lib/calc'
import { aTexto, cap, eur, eurR, eurS, fechaCorta, fechaLarga, mesCorto, mesNombre, moverMes, num2, parseImporte } from '../lib/fmt'
import type { Cuenta } from '../types'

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

  const abrirCuenta = (c: Cuenta) => {
    if (c.tipo === 'credito') {
      const g = gastoCredito(movs, c.id, mes)
      return ui.hoja(
        <HojaForm
          titulo={c.nombre}
          intro={<>Este mes lleváis <b className="text-tinta">{eur(g)}</b> con esta tarjeta. Se cobra el mes que viene; no resta del saldo de la conjunta.</>}
          campos={[]}
          inicial={{}}
          textoGuardar="Ver sus gastos"
          onGuardar={() => { ui.buscar(c.nombre); ui.setMesVista(mes); ui.ir('movimientos') }}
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
          // Desde mañana: lo apuntado hoy ya está dentro de la cifra que pones
          await cambiarConfig((k) => ({ saldos: { ...k.saldos, [c.id]: { saldo: s, fecha: hoy } } }))
          avisar('Saldo guardado')
        }}
        onCerrar={ui.cerrar}
      />,
    )
  }

  const partes = plan.saldo == null ? null : num2(plan.saldo).split(',')
  const pres = presupuestos(cfg, movs, mes).filter((x) => x.b > 0)
  const ds = estadoDeudas(d.deudas, movs, hoy)
  const sig = ds.siguiente
  const pd = planDeudas(cfg, d.deudas, movs, hoy)
  const despues = ds.lista.filter((x) => x.queda > 0 && !x.auto && x.id !== sig?.id).slice(0, 2).map((x) => x.nombre)
  const np = sig?.inicial ? Math.min(1, sig.pagado / sig.inicial) : 0
  const ing = estadoIngresos(cfg, movs, mes)
  const ultimos = [...movs].sort(ordenDesc).slice(0, 5)
  const colorPlan = plan.estado === 'mal' ? '#e0533d' : plan.estado === 'ojo' ? '#d98a12' : '#0f9f77'
  const frac = plan.conPlan ? Math.min(1, plan.diasQuedan / plan.diasMes) : Math.min(plan.pct, 1)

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
        <button className="text-left" onClick={() => ui.ir('ajustes')}>
          <div className="text-sm font-medium text-[#b9d3dc]">Saldo en la conjunta</div>
          <div className="num mt-0.5 text-[46px] font-extrabold leading-[1.05] tracking-tight" data-saldo>
            {partes ? <>{partes[0]}<small className="text-[26px] font-bold opacity-80">,{partes[1]} €</small></> : '—'}
          </div>
          {partes
            ? <div className="mt-1 text-xs text-[#9fc0c9]">Partiendo de {eur(cfg.saldoInicial!)} el {fechaCorta(cfg.fechaInicial!)}</div>
            : <div className="mt-2 inline-block rounded-full bg-sube px-4 py-2 text-[13px] font-bold text-white">Poner el saldo de hoy</div>}
        </button>
        {cfg.cuentas.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {cfg.cuentas.map((c) => {
              const cred = c.tipo === 'credito'
              const s = cred ? gastoCredito(movs, c.id, mes) : saldoCuenta(cfg, movs, c.id)
              return (
                <button key={c.id} className="min-w-0 rounded-[14px] bg-hero px-2.5 pb-2 pt-2.5 text-left" onClick={() => abrirCuenta(c)}>
                  <div className="flex items-center gap-1.5 truncate text-[11px] text-[#b9d3dc]"><i className="h-[7px] w-[7px] flex-none rounded-full" style={{ background: c.color }} />{c.nombre}</div>
                  <div className="num mt-1 whitespace-nowrap text-[15px] font-bold">{s == null ? '—' : eurS(s)}</div>
                  <div className="mt-px truncate text-[10.5px] text-[#9fc0c9]">{cred ? `Se cobra en ${mesCorto(moverMes(mes, 1))}` : s == null ? 'Toca y ponlo' : c.tipo === 'ahorro' ? 'Colchón' : 'Cuenta personal'}</div>
                </button>
              )
            })}
          </div>
        )}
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
                  {gHoy.queda < 0 ? `Mañana tendréis un poco menos para llegar al ${plan.diasMes} según el plan.` : gHoy.p < 0.6 ? 'Vas bien. Lo que no gastes hoy se suma a mañana.' : 'Estás cerca del límite de hoy. Mejor parar aquí.'}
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
          <TituloTarjeta derecha={<Pildora tono={plan.estado}>{plan.libre <= 0 ? 'Sin margen' : plan.conPlan ? 'Según el plan' : plan.ajustado ? 'Ajustado' : plan.estado === 'ojo' ? 'Cuidado' : 'Vas bien'}</Pildora>}>
            {plan.conPlan ? `Para gastar hasta el ${plan.diasMes}` : 'Día a día'}
          </TituloTarjeta>
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 flex-none">
              <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#eef3f4" strokeWidth="11" />
                <circle cx="50" cy="50" r="42" fill="none" stroke={colorPlan} strokeWidth="11" strokeLinecap="round" strokeOpacity={frac > 0 ? 1 : 0} strokeDasharray={`${(frac * 263.9).toFixed(1)} 264`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <b className="num block text-xl font-extrabold leading-none tracking-tight">{plan.conPlan ? eurR(plan.alDia) : Math.round(plan.pct * 100) + '%'}</b>
                  <span className="text-[10px] font-semibold text-apagado">{plan.conPlan ? 'al día' : 'gastado'}</span>
                </div>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="num text-[26px] font-extrabold leading-tight tracking-tight">
                {plan.libre > 0 ? eurR(plan.libre) : plan.conPlan ? <span className="text-baja">{eurR(-plan.libre)}</span> : <span className="text-baja">0 €</span>}{' '}
                <small className="text-sm font-semibold text-tinta2">{plan.libre > 0 ? (plan.conPlan || plan.ajustado ? 'puedes gastar' : 'te quedan') : plan.conPlan ? 'por debajo' : 'de margen'}</small>
              </div>
              <p className="mt-1.5 text-[13px] leading-snug text-tinta2">
                {plan.conPlan
                  ? plan.libre > 0
                    ? <>Unos <b>{eurR(plan.alDia)} al día</b> durante {plan.diasQuedan} {plan.diasQuedan === 1 ? 'día' : 'días'} para compra, gasolina y todo lo demás, y llegáis al {plan.diasMes} con los <b>{eurR(plan.meta!)}</b> del plan.</>
                    : <>Ahora mismo estáis {eurR(-plan.libre)} por debajo de la meta del plan (llegar al {plan.diasMes} con {eurR(plan.meta!)}). Cada euro que no gastéis acerca la meta.</>
                  : plan.saldo == null
                    ? 'Pon vuestro saldo de partida (botón de arriba) para ver cuánto podéis gastar.'
                    : plan.libre > 0 && !plan.ajustado
                      ? <>Unos <b>{eurR(plan.alDia)} al día</b> hasta fin de mes. Presupuesto del día a día: {eurR(plan.presu)}; apuntado: {eurR(plan.gastado)}. Pon la meta del plan para {nombreMes} en Ajustes.</>
                      : plan.libre > 0
                        ? <>Por presupuesto os quedarían {eurR(plan.presu - plan.gastado)}, pero en la cuenta solo hay {eurR(plan.libre)} libres después de los fijos que faltan. Unos <b>{eurR(plan.alDia)} al día</b>. Pon la meta del plan para {nombreMes} en Ajustes.</>
                        : plan.presu - plan.gastado < 0 && plan.presu > 0
                          ? `Lleváis ${eurR(plan.gastado)} de ${eurR(plan.presu)}: os habéis pasado del presupuesto de ${nombreMes}.`
                          : plan.presu === 0 && !plan.ajustado
                            ? `Pon la meta del plan para ${nombreMes} en Ajustes, o un presupuesto a las categorías del día a día.`
                            : 'Después de pagar los fijos que faltan no queda dinero libre en la cuenta hasta que entre el siguiente ingreso.'}
              </p>
            </div>
          </div>
          {plan.saldo != null && (
            <details className="mt-3 border-t border-linea pt-2.5" open={detalle || undefined}>
              <summary className="cursor-pointer list-none py-1 text-[13px] font-bold text-petroleo [&::-webkit-details-marker]:hidden">¿Cómo se calcula? ▾</summary>
              <div className="mt-2 flex flex-col gap-1.5 rounded-[14px] bg-[#f2f5f6] px-3 py-2.5 text-[13px] text-tinta2">
                <Linea a={`Fijos de ${nombreMes}`} b={plan.fijos.pend > 0 ? `−${eurR(plan.fijos.pend)} por pagar` : 'todo pagado ✓'} />
                {plan.adelantados > 0 && <Linea a={`Recibos de ${mesNombre(moverMes(mes, 1))} ya cobrados (no cuentan para la meta)`} b={'+' + eurR(plan.adelantados)} />}
                {plan.nominas > 0 && <Linea a="Nómina ya cobrada (es para el mes que viene)" b={'−' + eurR(plan.nominas)} />}
                {plan.reservar > 0 && <Linea a="Variables y ayudas para deudas o ahorro" b={'−' + eurR(plan.reservar)} />}
                {plan.conPlan && <>
                  <Linea a={`Meta del plan: tener el día ${plan.diasMes}`} b={eurR(plan.meta!)} />
                  <div className="flex justify-between gap-2.5 border-t border-linea pt-1.5 text-sm"><span>Puedes gastar hasta el {plan.diasMes}</span><b className="whitespace-nowrap text-base text-tinta">{eurR(Math.max(0, plan.libre))} · {eurR(plan.alDia)}/día</b></div>
                </>}
                <div className="text-[11.5px] leading-snug">{ing.pend > 0 ? `Faltan por entrar unos ${eurR(ing.pend)} (nóminas, variables, ayudas). ` : ''}Según el plan, los sueldos pagan el mes siguiente y los variables y ayudas van a deudas y ahorro: no cuentan para gastar.</div>
              </div>
            </details>
          )}
          {empiezaAqui && (
            <p className="nota mt-3 border-t border-linea pt-3">Empezasteis a apuntar el {fechaCorta(cfg.fechaInicial!)}. Lo gastado antes ya está descontado del saldo. Si queréis ver en qué se fue, apuntadlo con su fecha (botón +, «Otro día»): no se resta otra vez.</p>
          )}
        </div>
      )}

      <Seccion titulo="¿Cuánto me queda por gastar?" enlace="Ver todo" onEnlace={() => { ui.setMesVista(mes); ui.ir('presupuesto') }} />
      <div className="tarjeta !px-4 !py-1.5">
        {pres.map((x) => {
          const pasado = x.sp - x.b, t = tono(x.p)
          return (
            <button key={x.c.n} className="flex w-full flex-col gap-[7px] border-linea py-3 text-left [&+&]:border-t" onClick={() => { ui.setMesVista(mes); ui.ir('presupuesto') }}>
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
        <button className="flex w-full flex-col gap-[7px] border-linea py-3 text-left [&+&]:border-t" onClick={() => { ui.setMesVista(mes); ui.ir('presupuesto') }}>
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

const Linea = (p: { a: string; b: string }) => <div className="flex justify-between gap-2.5"><span>{p.a}</span><b className="whitespace-nowrap text-tinta">{p.b}</b></div>
function Seccion(p: { titulo: string; enlace: string; onEnlace: () => void }) {
  return (
    <div className="-mb-1 mx-0.5 mt-1.5 flex items-center justify-between">
      <h2 className="text-[17px] font-extrabold tracking-tight">{p.titulo}</h2>
      <button className="enlace" onClick={p.onEnlace}>{p.enlace}</button>
    </div>
  )
}
