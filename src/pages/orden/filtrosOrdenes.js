// Filtros, orden y agrupación del listado de órdenes. Todo se calcula en el
// navegador sobre lo que ya devolvió /ordenes (el estado sí lo filtra el backend).
import { ESTADOS, etiquetaMetodo, isoLocal } from '../../constants'

export const FILTROS_VACIOS = {
  proveedor: '', pago: '', creador: '', contrato: '', periodo: '', desde: '', hasta: '', min: '', max: '', extra: '',
}

export const PERIODOS = [
  ['', 'Cualquier fecha'],
  ['hoy', 'Hoy'],
  ['7d', 'Últimos 7 días'],
  ['30d', 'Últimos 30 días'],
  ['mes', 'Este mes'],
  ['mes_pasado', 'Mes pasado'],
  ['anio', 'Este año'],
  ['rango', 'Entre fechas...'],
]

export const EXTRAS = [
  ['', 'Todas'],
  ['con_docs', 'Con documentos'],
  ['sin_docs', 'Sin documentos'],
  ['complementos', 'Complementarias'],
  ['devueltas', 'Devueltas por contabilidad'],
  ['con_descuento', 'Con descuento'],
  ['sin_iva', 'Sin IVA'],
  ['iva_incluido', 'Precios con IVA incluido'],
  ['sin_contrato', 'Con partidas sin contrato'],
]

export const ORDENES = [
  ['recientes', 'Más recientes'],
  ['antiguas', 'Más antiguas'],
  ['folio_desc', 'Folio mayor a menor'],
  ['folio_asc', 'Folio menor a mayor'],
  ['total_desc', 'Monto mayor a menor'],
  ['total_asc', 'Monto menor a mayor'],
  ['proveedor', 'Proveedor A-Z'],
]

export const AGRUPACIONES = [
  ['', 'Sin agrupar'],
  ['estado', 'Estado'],
  ['proveedor', 'Proveedor'],
  ['mes', 'Mes'],
  ['pago', 'Forma de pago'],
  ['creador', 'Quién la creó'],
  ['contrato', 'Contrato'],
]

const SIN_CONTRATO = 'Sin contrato'

export const contratosDe = (o) =>
  [...new Set((o.partidas || []).map((p) => (p.contrato || '').trim()).filter(Boolean))]

const docsDe = (o) => o.adjuntos?.[0]?.count || 0

// [desde, hasta] en ISO local para cada periodo rápido.
export function rangoPeriodo(periodo, desde, hasta, ahora = new Date()) {
  const d = (y, m, dia) => isoLocal(new Date(y, m, dia))
  const y = ahora.getFullYear(), m = ahora.getMonth(), dia = ahora.getDate()
  switch (periodo) {
    case 'hoy': return [d(y, m, dia), d(y, m, dia)]
    case '7d': return [d(y, m, dia - 6), d(y, m, dia)]
    case '30d': return [d(y, m, dia - 29), d(y, m, dia)]
    case 'mes': return [d(y, m, 1), d(y, m + 1, 0)]
    case 'mes_pasado': return [d(y, m - 1, 1), d(y, m, 0)]
    case 'anio': return [d(y, 0, 1), d(y, 11, 31)]
    case 'rango': return [desde || '', hasta || '']
    default: return ['', '']
  }
}

export function filtrar(ordenes, f, termino = '') {
  const [desde, hasta] = rangoPeriodo(f.periodo, f.desde, f.hasta)
  const contrato = f.contrato.trim().toLowerCase()
  const min = f.min === '' ? null : Number(f.min)
  const max = f.max === '' ? null : Number(f.max)
  const t = termino.trim().toLowerCase()
  return ordenes.filter((o) => {
    const fecha = String(o.fecha || '').slice(0, 10)
    if (desde && fecha < desde) return false
    if (hasta && fecha > hasta) return false
    if (f.proveedor && (o.proveedor?.id || o.proveedor_id) !== f.proveedor) return false
    if (f.pago && o.tipo_pago !== f.pago) return false
    if (f.creador && (o.creador?.nombre || '') !== f.creador) return false
    if (min !== null && Number(o.total || 0) < min) return false
    if (max !== null && Number(o.total || 0) > max) return false
    if (contrato && !contratosDe(o).some((c) => c.toLowerCase().includes(contrato))) return false
    switch (f.extra) {
      case 'con_docs': if (!docsDe(o)) return false; break
      case 'sin_docs': if (docsDe(o)) return false; break
      case 'complementos': if (!o.orden_origen_id) return false; break
      case 'devueltas': if (!(o.estado === 'borrador' && o.motivo_devolucion)) return false; break
      case 'con_descuento': if (!(Number(o.descuento) > 0)) return false; break
      case 'sin_iva': if (o.con_iva !== false) return false; break
      case 'iva_incluido': if (!(o.con_iva !== false && o.iva_incluido)) return false; break
      case 'sin_contrato': if (!(o.partidas || []).some((p) => !(p.contrato || '').trim())) return false; break
      default: break
    }
    if (t) {
      const coincide = String(o.folio).includes(t)
        || (o.proveedor?.nombre || '').toLowerCase().includes(t)
        || (o.partidas || []).some((p) => (p.concepto || '').toLowerCase().includes(t)
          || (p.contrato || '').toLowerCase().includes(t))
      if (!coincide) return false
    }
    return true
  })
}

const porTexto = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })

export function ordenar(lista, criterio) {
  const l = [...lista]
  const fecha = (o) => `${String(o.fecha || '').slice(0, 10)}|${String(o.folio).padStart(8, '0')}`
  switch (criterio) {
    case 'antiguas': return l.sort((a, b) => fecha(a).localeCompare(fecha(b)))
    case 'folio_desc': return l.sort((a, b) => Number(b.folio) - Number(a.folio))
    case 'folio_asc': return l.sort((a, b) => Number(a.folio) - Number(b.folio))
    case 'total_desc': return l.sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
    case 'total_asc': return l.sort((a, b) => Number(a.total || 0) - Number(b.total || 0))
    case 'proveedor': return l.sort((a, b) => porTexto(a.proveedor?.nombre || '', b.proveedor?.nombre || '') || Number(b.folio) - Number(a.folio))
    default: return l.sort((a, b) => fecha(b).localeCompare(fecha(a)))
  }
}

const ORDEN_ESTADOS = Object.keys(ESTADOS)
const nombreMes = (clave) => {
  const t = new Date(`${clave}-15T12:00:00`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// Grupos [{ clave, titulo, ordenes, total }] en un orden natural para cada criterio.
// Por contrato una orden puede caer en varios grupos (tiene partidas de varios contratos).
export function agrupar(lista, criterio) {
  if (!criterio) return null
  const mapa = new Map()
  const meter = (clave, titulo, o) => {
    if (!mapa.has(clave)) mapa.set(clave, { clave, titulo, ordenes: [], total: 0 })
    const g = mapa.get(clave)
    g.ordenes.push(o)
    g.total += Number(o.total || 0)
  }
  for (const o of lista) {
    if (criterio === 'estado') meter(o.estado, ESTADOS[o.estado]?.label || o.estado, o)
    else if (criterio === 'proveedor') meter(o.proveedor?.nombre || 'Sin proveedor', o.proveedor?.nombre || 'Sin proveedor', o)
    else if (criterio === 'mes') { const k = String(o.fecha || '').slice(0, 7) || 'sin'; meter(k, k === 'sin' ? 'Sin fecha' : nombreMes(k), o) }
    else if (criterio === 'pago') meter(o.tipo_pago || '', etiquetaMetodo(o.tipo_pago), o)
    else if (criterio === 'creador') meter(o.creador?.nombre || '—', o.creador?.nombre || 'Sin dato', o)
    else if (criterio === 'contrato') {
      const cs = contratosDe(o)
      if (!cs.length) meter(SIN_CONTRATO, SIN_CONTRATO, o)
      cs.forEach((c) => meter(c, c, o))
    }
  }
  const grupos = [...mapa.values()]
  if (criterio === 'estado') return grupos.sort((a, b) => ORDEN_ESTADOS.indexOf(a.clave) - ORDEN_ESTADOS.indexOf(b.clave))
  if (criterio === 'mes') return grupos.sort((a, b) => b.clave.localeCompare(a.clave))
  if (criterio === 'pago') return grupos.sort((a, b) => b.total - a.total)
  return grupos.sort((a, b) => (a.clave === SIN_CONTRATO) - (b.clave === SIN_CONTRATO) || porTexto(a.titulo, b.titulo))
}

// Opciones de los filtros sacadas de las órdenes cargadas.
export function opciones(ordenes) {
  const prov = new Map(), creadores = new Set(), contratos = new Set()
  for (const o of ordenes) {
    const id = o.proveedor?.id || o.proveedor_id
    if (id && !prov.has(id)) prov.set(id, o.proveedor?.nombre || 'Sin nombre')
    if (o.creador?.nombre) creadores.add(o.creador.nombre)
    contratosDe(o).forEach((c) => contratos.add(c))
  }
  return {
    proveedores: [...prov.entries()].sort((a, b) => porTexto(a[1], b[1])),
    creadores: [...creadores].sort(porTexto),
    contratos: [...contratos].sort(porTexto),
  }
}

export const cuantosFiltros = (f) =>
  ['proveedor', 'pago', 'creador', 'contrato', 'periodo', 'extra'].filter((k) => f[k]).length
  + (f.min !== '' || f.max !== '' ? 1 : 0)
