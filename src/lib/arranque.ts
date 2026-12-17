/** El ejemplo es temporal. La vista de cuentas siempre requiere almacenamiento real. */
export async function modoInicial(
  parametros: URLSearchParams,
  paseo: boolean,
  hayCuentas: () => Promise<boolean>,
  espera = 2500,
): Promise<'demo' | 'cuentas'> {
  if (parametros.has('demo')) return 'demo'
  if (parametros.has('cuentas') || !paseo) return 'cuentas'
  let reloj: ReturnType<typeof setTimeout> | undefined
  try {
    const limite = new Promise<boolean>(resolve => { reloj = setTimeout(() => resolve(false), espera) })
    return await Promise.race([hayCuentas(), limite]) ? 'cuentas' : 'demo'
  } catch {
    // Si este visor bloquea el almacenamiento, solo se puede explorar el ejemplo.
    return 'demo'
  } finally { clearTimeout(reloj) }
}
