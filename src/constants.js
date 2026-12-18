// Valores del enum metodo_pago en Postgres. Cualquier valor fuera de esta lista
// es rechazado por la base, así que no agregar opciones aquí sin migrar antes.
export const METODOS_PAGO = [
  ['transferencia',   'Transferencia'],
  ['efectivo',        'Efectivo'],
  ['tarjeta_debito',  'Tarjeta de débito'],
  ['tarjeta_credito', 'Tarjeta de crédito'],
  ['credito',         'Crédito del proveedor'],
]

export const etiquetaMetodo = (valor) =>
  METODOS_PAGO.find(([k]) => k === valor)?.[1] || '—'

// Formas en que contabilidad entrega dinero o tarjeta a quien hará la compra.
export const METODOS_CON_ENTREGA = ['efectivo', 'tarjeta_debito', 'tarjeta_credito']

// Quién opera las compras (almacén y compras conviven) y quién maneja el dinero.
// Contabilidad (pagos) tiene los permisos de admin salvo gestionar usuarios.
// El backend aplica las mismas reglas; aquí solo deciden qué botones se muestran.
export const esAdmin = (rol) => ['admin', 'pagos'].includes(rol)
export const esOperacion = (rol) => ['admin', 'pagos', 'compras', 'almacen'].includes(rol)
export const esContabilidad = (rol) => ['admin', 'pagos'].includes(rol)
// Borrar por completo órdenes, requerimientos o pagos: solo el administrador.
export const puedeBorrarTodo = (rol) => rol === 'admin'
// Si el proveedor nos da crédito, sus órdenes nacen a crédito. Antes de la
// fase 7 de la base no existía la marca y se deducía de los días de crédito.
export const daCredito = (proveedor) =>
  !!proveedor && ('da_credito' in proveedor ? !!proveedor.da_credito : Number(proveedor.dias_credito) > 0)
export const ROLES = {
  admin: 'Administrador',
  pagos: 'Contabilidad',
  compras: 'Compras',
  almacen: 'Almacén',
}
export const etiquetaRol = (rol) => ROLES[rol] || rol

export const veFacturas = (rol) => ['admin', 'compras', 'pagos'].includes(rol)

export const TIPOS_ADJUNTO = [
  ['cotizacion',       'Cotización'],
  ['comprobante_pago', 'Comprobante de pago'],
  ['ticket',           'Ticket'],
  ['factura',          'Factura (PDF o XML)'],
  ['otro',             'Otro documento'],
]

export const etiquetaAdjunto = (valor) =>
  (TIPOS_ADJUNTO.find(([k]) => k === valor)?.[1] || 'Documento').replace(' (PDF o XML)', '')

// Los colores de estado son variables CSS: en modo claro valen los tonos de marca
// (borrador #8A8577, autorización #B4791F, ...) y en oscuro sus variantes aclaradas.
const estado = (label, clave) => ({
  label, color: `var(--pc-e-${clave})`, bg: `var(--pc-e-${clave}-bg)`,
})

export const ESTADOS = {
  borrador:     estado('Borrador',        'borrador'),
  autorizacion: estado('En autorización', 'autorizacion'),
  autorizada:   estado('Autorizada',      'autorizada'),
  pagada:       estado('Pagada',          'pagada'),
  recoleccion:  estado('Por recolectar',  'recoleccion'),
  comprobacion: estado('Por comprobar',   'comprobacion'),
  cerrada:      estado('Cerrada',         'cerrada'),
  rechazada:    estado('Cancelada',       'rechazada'),
}

export const etiquetaEstado = (valor) => ESTADOS[valor]?.label || valor || '—'

// FastAPI devuelve `detail` como texto en los HTTPException y como arreglo de
// objetos en los errores de validación de Pydantic: hay que aplanar los dos.
export const mensajeError = (e) => {
  const detalle = e?.response?.data?.detail
  if (typeof detalle === 'string') return detalle
  if (Array.isArray(detalle)) {
    const partes = detalle
      .map((d) => {
        const campo = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null
        return campo ? `${campo}: ${d.msg}` : d.msg
      })
      .filter(Boolean)
    if (partes.length) return partes.join(' · ')
  }
  if (e && e.isAxiosError && !e.response) {
    return 'No hubo conexión con el servidor. Revisa tu internet o intenta de nuevo en un momento.'
  }
  if ([502, 503, 504].includes(e?.response?.status)) {
    return 'El servidor no respondió. Intenta de nuevo en un momento.'
  }
  return e?.message || 'Error desconocido'
}

// Precio unitario: hasta 4 decimales cuando hacen falta (tornillos, centímetros).
export const precioUnitario = (n) =>
  (Number(n) || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) < 10 ? 4 : 2 })

export const porcentaje = (d) => {
  if (d === null || d === undefined) return ''
  const n = Math.round(d * 100)
  return n > 0 ? `+${n}%` : `${n}%`.replace('-', '−')
}

export const fechaMes = (valor) =>
  valor ? new Date(`${String(valor).slice(0, 7)}-15T12:00:00`).toLocaleDateString('es-MX', { month: 'short', year: 'numeric' }) : '—'

export const money = (n) =>
  (n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })

export const fechaCorta = (valor) =>
  valor
    ? new Date(String(valor).length > 10 ? valor : `${valor}T00:00:00`).toLocaleDateString('es-MX', {
        day: '2-digit', month: 'short', year: 'numeric',
      })
    : '—'

export const PROVEEDOR_VACIO = {
  nombre: '', rfc: '', correo: '', telefono: '', direccion: '', cuenta_bancaria: '', dias_credito: '',
}

export const hoy = () => isoLocal(new Date())

export const tamanoArchivo = (bytes) => {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// Fecha local en ISO (YYYY-MM-DD). toISOString() usa UTC y después de las
// 6 p. m. en México ya devuelve el día siguiente.
export const isoLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const UNIDADES = ['PZA', 'CAJA', 'LITRO', 'KILO', 'CUBETA', 'BOTE', 'CORTE', 'GALON', 'MTR', 'ROLLO', 'SERVICIO', 'PAQUETE']

// Mismo cálculo que el backend (app/utils/ajustes.py): el descuento (importe o
// porcentaje) se resta del subtotal y el IVA 16 % va sobre lo que queda, salvo
// que la orden sea sin IVA. Con iva_incluido los precios ya traen IVA: el total
// es la suma menos el descuento y de ahí se separa el IVA (subtotal y descuento
// quedan sin IVA). `orden` aporta descuento_tipo, descuento_valor, con_iva e iva_incluido.
const centavos = (n) => Math.round((n + Number.EPSILON) * 100) / 100

export const MODOS_IVA = [
  ['mas_iva', 'Más IVA 16 %'],
  ['incluido', 'IVA incluido'],
  ['sin_iva', 'Sin IVA'],
]
export const modoIva = (orden = {}) =>
  orden.con_iva === false ? 'sin_iva' : orden.iva_incluido ? 'incluido' : 'mas_iva'

export const totalesOrden = (partidas, orden = {}) => {
  const suma = centavos(partidas.reduce((s, p) => s + (Number(p.cantidad) || 0) * (Number(p.precio_unitario) || 0), 0))
  const valor = Number(orden.descuento_valor) || 0
  const descuento = orden.descuento_tipo === 'porcentaje' ? centavos(suma * Math.min(valor, 100) / 100)
    : orden.descuento_tipo === 'importe' ? Math.min(centavos(valor), suma) : 0
  if (modoIva(orden) === 'incluido') {
    const total = centavos(suma - descuento)
    const base = centavos(total / 1.16)
    const subtotal = centavos(suma / 1.16)
    return { suma, subtotal, descuento: centavos(subtotal - base), iva: centavos(total - base), total }
  }
  const base = centavos(suma - descuento)
  const iva = orden.con_iva === false ? 0 : centavos(base * 0.16)
  return { suma, subtotal: suma, descuento, iva, total: centavos(base + iva) }
}

export const totalConIva = (partidas, orden) => totalesOrden(partidas, orden).total
