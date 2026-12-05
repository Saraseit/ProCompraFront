import { useState, useEffect, useMemo } from 'react'
import { Search, X, Paperclip, ShoppingCart, SearchX, Filter, Link2, Trash2, Download, FileArchive, FileText,
         LayoutGrid, Rows3, SlidersHorizontal, ChevronDown, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react'
import api from '../api'
import { ESTADOS, METODOS_PAGO, money, fechaCorta, mensajeError, puedeBorrarTodo, etiquetaMetodo } from '../constants'
import { useToast, useConfirm } from '../ui/feedback-context'
import { CargaTarjetas } from '../ui/Carga'
import Vacio from '../ui/Vacio'
import { C } from '../ui/tema'
import ModalOrden, { Badge } from './orden/ModalOrden'
import { descargarPdfOrden, descargarPdfsOrdenes } from './orden/archivos'
import {
  FILTROS_VACIOS, PERIODOS, EXTRAS, ORDENES, AGRUPACIONES,
  filtrar, ordenar, agrupar, opciones, cuantosFiltros, contratosDe,
} from './orden/filtrosOrdenes'

// Vista, orden y agrupación se recuerdan en este navegador.
const CLAVE_VISTA = 'procompra-vista-ordenes'
const PREF_INICIAL = { vista: 'tarjetas', orden: 'recientes', agrupar: '' }
const leerPref = () => {
  try { return { ...PREF_INICIAL, ...JSON.parse(localStorage.getItem(CLAVE_VISTA) || '{}') } } catch { return PREF_INICIAL }
}

export default function Ordenes({ usuario, filtroInicial = '', onCambio, abrirOrdenId, onAbierta }) {
  const [ordenes, setOrdenes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState(filtroInicial)
  const [busqueda, setBusqueda] = useState('')
  const [buscadorActivo, setBuscadorActivo] = useState(false)
  const [ordenAbierta, setOrdenAbierta] = useState(null)
  const [pref, setPref] = useState(leerPref)
  const [f, setF] = useState(FILTROS_VACIOS)
  const [panel, setPanel] = useState(false)
  const [cerrados, setCerrados] = useState({})
  // Modo de selección: las tarjetas se marcan en vez de abrirse, para borrarlas
  // (solo admin) o para descargar sus PDF de una vez.
  const [marcadas, setMarcadas] = useState(null)
  const [modo, setModo] = useState(null)
  const [borrando, setBorrando] = useState(false)
  const [descargando, setDescargando] = useState(null)
  const toast = useToast()
  const confirmar = useConfirm()

  const cambiarPref = (campo, valor) => setPref((p) => {
    const nueva = { ...p, [campo]: valor }
    try { localStorage.setItem(CLAVE_VISTA, JSON.stringify(nueva)) } catch { /* sin almacenamiento */ }
    return nueva
  })
  const setFiltroCampo = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }))

  async function cargarOrdenes() {
    setCargando(true)
    setError('')
    try {
      const url = filtro ? `/ordenes?estado=${filtro}` : '/ordenes'
      const res = await api.get(url)
      setOrdenes(res.data)
    } catch (e) {
      setError('Error al cargar órdenes: ' + mensajeError(e))
    }
    setCargando(false)
  }

  // El cambio de filtro se aplica con un respiro para no encadenar peticiones.
  useEffect(() => {
    const timer = setTimeout(() => { cargarOrdenes() }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro])

  async function abrirOrden(orden) {
    try {
      const res = await api.get(`/ordenes/${orden.id}`)
      setOrdenAbierta(res.data)
    } catch (e) {
      toast('Error al abrir orden: ' + mensajeError(e), 'error')
    }
  }

  // Una orden pedida desde fuera (un aviso de la campana) se abre al llegar.
  useEffect(() => {
    if (!abrirOrdenId) return
    const timer = setTimeout(() => {
      abrirOrden({ id: abrirOrdenId })
      if (onAbierta) onAbierta()
    }, 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirOrdenId])

  async function refrescarOrden(ordenId) {
    const res = await api.get(`/ordenes/${ordenId}`)
    setOrdenAbierta(res.data)
    cargarOrdenes()
    if (onCambio) onCambio()
  }

  async function descargarPdf(orden) {
    try {
      await descargarPdfOrden(orden)
    } catch (e) {
      toast('No se pudo generar el PDF: ' + mensajeError(e), 'error')
    }
  }

  const nMarcadas = marcadas ? Object.values(marcadas).filter(Boolean).length : 0
  const marcar = (id) => setMarcadas((m) => ({ ...m, [id]: !m[id] }))
  const entrar = (m) => { setModo(m); setMarcadas({}) }
  const salir = () => { setModo(null); setMarcadas(null) }

  async function descargarMarcadas(formato) {
    const ids = Object.keys(marcadas).filter((id) => marcadas[id])
    setDescargando(formato)
    try {
      await descargarPdfsOrdenes(ids, formato)
      toast(formato === 'zip' ? `Se descargó un ZIP con ${ids.length} PDF` : `Se descargó un PDF con ${ids.length} orden${ids.length === 1 ? '' : 'es'}`)
      salir()
    } catch (e) {
      toast('No se pudieron descargar los PDF: ' + mensajeError(e), 'error')
    } finally {
      setDescargando(null)
    }
  }

  async function borrarMarcadas() {
    const ids = Object.keys(marcadas).filter((id) => marcadas[id])
    const r = await confirmar({
      titulo: `Borrar ${ids.length} orden${ids.length === 1 ? '' : 'es'} por completo`,
      mensaje: 'Se eliminan sus partidas, pagos, logística, documentos e historial, y no se puede recuperar. '
        + 'Las facturas vinculadas quedan sin vincular.',
      textoBoton: 'Borrar definitivamente', peligro: true,
      casilla: 'Borrar también sus requerimientos (si no, vuelven a pendientes)',
    })
    if (!r) return
    setBorrando(true)
    try {
      const { data } = await api.post('/ordenes/borrar', { ids, con_requerimientos: r.casilla })
      toast(`Se borraron ${data.borradas} orden(es)`
        + (data.requerimientos_borrados ? ` y ${data.requerimientos_borrados} requerimiento(s)` : '')
        + (data.requerimientos_liberados ? `; ${data.requerimientos_liberados} requerimiento(s) volvieron a pendientes` : ''))
      salir()
      await cargarOrdenes()
      if (onCambio) onCambio()
    } catch (e) {
      toast('No se pudieron borrar: ' + mensajeError(e), 'error')
    } finally {
      setBorrando(false)
    }
  }

  const folioDe = (id) => ordenes.find((x) => x.id === id)?.folio
  const termino = busqueda.trim().toLowerCase()
  const ops = useMemo(() => opciones(ordenes), [ordenes])
  const visibles = useMemo(() => ordenar(filtrar(ordenes, f, termino), pref.orden), [ordenes, f, termino, pref.orden])
  const grupos = useMemo(() => agrupar(visibles, pref.agrupar), [visibles, pref.agrupar])
  const totalVisible = visibles.reduce((t, o) => t + Number(o.total || 0), 0)
  const nFiltros = cuantosFiltros(f)
  const filtrando = !!termino || nFiltros > 0

  const limpiarTodo = () => { setF(FILTROS_VACIOS); setBusqueda('') }
  const ordenarPor = (asc, desc) => cambiarPref('orden', pref.orden === desc ? asc : desc)

  // Fichas de los filtros activos, cada una con su ×.
  const nombreProv = ops.proveedores.find(([id]) => id === f.proveedor)?.[1]
  const fichas = [
    f.proveedor && [`Proveedor: ${nombreProv || '—'}`, () => setFiltroCampo('proveedor', '')],
    f.pago && [`Pago: ${etiquetaMetodo(f.pago)}`, () => setFiltroCampo('pago', '')],
    f.creador && [`Creó: ${f.creador}`, () => setFiltroCampo('creador', '')],
    f.contrato && [`Contrato: ${f.contrato}`, () => setFiltroCampo('contrato', '')],
    f.periodo && [f.periodo === 'rango'
      ? `Fecha: ${f.desde ? fechaCorta(f.desde) : '…'} a ${f.hasta ? fechaCorta(f.hasta) : '…'}`
      : PERIODOS.find(([k]) => k === f.periodo)?.[1], () => setF((x) => ({ ...x, periodo: '', desde: '', hasta: '' }))],
    (f.min !== '' || f.max !== '') && [
      f.min !== '' && f.max !== '' ? `Monto: ${money(Number(f.min))} a ${money(Number(f.max))}`
        : f.min !== '' ? `Monto desde ${money(Number(f.min))}` : `Monto hasta ${money(Number(f.max))}`,
      () => setF((x) => ({ ...x, min: '', max: '' }))],
    f.extra && [EXTRAS.find(([k]) => k === f.extra)?.[1], () => setFiltroCampo('extra', '')],
  ].filter(Boolean)

  if (error) return <div style={s.error}>{error}</div>

  const tarjeta = (o, clave) => (
    <button key={clave || o.id} className="pc-elevable" aria-pressed={marcadas ? !!marcadas[o.id] : undefined}
      style={{ ...s.card, borderLeft: `4px solid ${(ESTADOS[o.estado] || ESTADOS.borrador).color}`,
               ...(marcadas?.[o.id] ? (modo === 'pdf' ? s.cardElegida : s.cardMarcada) : {}) }}
      onClick={() => (marcadas ? marcar(o.id) : abrirOrden(o))}>
      <div style={s.cardTop}>
        <span style={s.folioTag}>
          {marcadas && <input type="checkbox" readOnly checked={!!marcadas[o.id]} tabIndex={-1} style={{ marginRight:6 }} />}
          Folio #{o.folio}
        </span>
        <Badge estado={o.estado} />
      </div>
      <div style={s.prov}>{o.proveedor?.nombre || 'Sin proveedor'}</div>
      <div style={s.meta}>{fechaCorta(o.fecha)} · {etiquetaMetodo(o.tipo_pago)}</div>
      <div style={s.total}>{money(o.total)}</div>
      <div style={s.meta}>
        Creó: {o.creador?.nombre || '—'}
        {o.adjuntos?.[0]?.count > 0 && (
          <span title="Documentos adjuntos" style={s.clip}><Paperclip size={12} />{o.adjuntos[0].count}</span>
        )}
      </div>
      {contratosDe(o).length > 0 && (
        <div style={s.contratos} title={contratosDe(o).join(', ')}>
          {contratosDe(o).slice(0, 3).map((c) => <span key={c} style={s.contrato}>{c}</span>)}
          {contratosDe(o).length > 3 && <span style={s.contratoMas}>+{contratosDe(o).length - 3}</span>}
        </div>
      )}
      {o.orden_origen_id && (
        <span style={s.complemento}>
          <Link2 size={12} /> Complemento{folioDe(o.orden_origen_id) ? ` de #${folioDe(o.orden_origen_id)}` : ''}
        </span>
      )}
      {o.estado === 'borrador' && o.motivo_devolucion && (
        <span style={s.devuelta}>Devuelta por contabilidad</span>
      )}
    </button>
  )

  const fila = (o, clave) => {
    const cs = contratosDe(o)
    return (
      <tr key={clave || o.id} tabIndex={0}
        style={{ ...s.tr, ...(marcadas?.[o.id] ? (modo === 'pdf' ? s.filaElegida : s.filaMarcada) : {}) }}
        onClick={() => (marcadas ? marcar(o.id) : abrirOrden(o))}
        onKeyDown={(e) => { if (e.key === 'Enter') (marcadas ? marcar(o.id) : abrirOrden(o)) }}>
        {marcadas && <td style={s.td}><input type="checkbox" readOnly checked={!!marcadas[o.id]} tabIndex={-1} /></td>}
        <td style={{ ...s.td, fontWeight:700, whiteSpace:'nowrap', borderLeft:`3px solid ${(ESTADOS[o.estado] || ESTADOS.borrador).color}` }}>
          #{o.folio}
          {o.orden_origen_id && <Link2 size={12} style={{ marginLeft:5, color:C.aqua, verticalAlign:'-1px' }} aria-label="Complementaria" />}
        </td>
        <td style={{ ...s.td, whiteSpace:'nowrap' }}>{fechaCorta(o.fecha)}</td>
        <td style={{ ...s.td, fontWeight:600, minWidth:160 }}>{o.proveedor?.nombre || 'Sin proveedor'}</td>
        <td style={s.td}><Badge estado={o.estado} /></td>
        <td style={{ ...s.td, whiteSpace:'nowrap' }}>{etiquetaMetodo(o.tipo_pago)}</td>
        <td style={{ ...s.td, fontFamily:'var(--pc-mono)', fontSize:12 }} title={cs.join(', ')}>
          {cs.length ? cs.slice(0, 2).join(', ') + (cs.length > 2 ? ` +${cs.length - 2}` : '') : '—'}
        </td>
        <td style={{ ...s.td, whiteSpace:'nowrap' }}>{o.creador?.nombre || '—'}</td>
        <td style={{ ...s.td, textAlign:'center', color:'var(--pc-gris-2)' }}>
          {o.adjuntos?.[0]?.count > 0 ? <span style={s.clip}><Paperclip size={12} />{o.adjuntos[0].count}</span> : '—'}
        </td>
        <td style={{ ...s.td, textAlign:'right', fontWeight:700, whiteSpace:'nowrap' }}>{money(o.total)}</td>
      </tr>
    )
  }

  const flecha = (asc, desc) => pref.orden === asc ? <ArrowUp size={12} /> : pref.orden === desc ? <ArrowDown size={12} /> : null
  const thOrden = (texto, asc, desc, extra = {}) => (
    <th style={{ ...s.th, ...extra }}>
      <button style={s.thBtn} onClick={() => ordenarPor(asc, desc)} title="Ordenar">
        {texto} {flecha(asc, desc)}
      </button>
    </th>
  )

  const cabeceraGrupo = (g) => (
    <button style={s.grupoCab} onClick={() => setCerrados((c) => ({ ...c, [g.clave]: !c[g.clave] }))}
      aria-expanded={!cerrados[g.clave]}>
      {cerrados[g.clave] ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
      {pref.agrupar === 'estado' && <span style={{ ...s.punto, background: ESTADOS[g.clave]?.color }} />}
      <span style={s.grupoTitulo}>{g.titulo}</span>
      <span style={s.grupoConteo}>{g.ordenes.length}</span>
      <span style={s.grupoTotal}>{money(g.total)}</span>
    </button>
  )

  const columnas = 9 + (marcadas ? 1 : 0)
  const tabla = (
    <div style={s.tablaCaja}>
      <table style={s.tabla}>
        <thead>
          <tr>
            {marcadas && <th style={{ ...s.th, width:30 }} />}
            {thOrden('Folio', 'folio_asc', 'folio_desc')}
            {thOrden('Fecha', 'antiguas', 'recientes')}
            {thOrden('Proveedor', 'proveedor', 'proveedor')}
            <th style={s.th}>Estado</th>
            <th style={s.th}>Pago</th>
            <th style={s.th}>Contratos</th>
            <th style={s.th}>Creó</th>
            <th style={{ ...s.th, textAlign:'center' }}>Docs</th>
            {thOrden('Total', 'total_asc', 'total_desc', { textAlign:'right' })}
          </tr>
        </thead>
        <tbody>
          {grupos ? grupos.map((g) => [
            <tr key={`g-${g.clave}`}><td colSpan={columnas} style={s.tdGrupo}>{cabeceraGrupo(g)}</td></tr>,
            ...(cerrados[g.clave] ? [] : g.ordenes.map((o) => fila(o, `${g.clave}-${o.id}`))),
          ]) : visibles.map((o) => fila(o))}
        </tbody>
      </table>
    </div>
  )

  const tarjetas = grupos ? (
    <div style={{ display:'flex', flexDirection:'column', gap:18 }}>
      {grupos.map((g) => (
        <section key={g.clave}>
          {cabeceraGrupo(g)}
          {!cerrados[g.clave] && <div style={{ ...s.grid, marginTop:10 }}>{g.ordenes.map((o) => tarjeta(o, `${g.clave}-${o.id}`))}</div>}
        </section>
      ))}
    </div>
  ) : <div style={s.grid}>{visibles.map((o) => tarjeta(o))}</div>

  return (
    <div>
      <div style={s.header}>
        <div>
          <h2 style={s.h2}>Órdenes de compra</h2>
          <p style={s.help}>
            El folio es el número consecutivo que identifica cada orden ante el proveedor.
          </p>
        </div>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
        {!marcadas && (
          <button style={s.btnDescarga} onClick={() => entrar('pdf')}
            title="Marcar varias órdenes y descargar sus PDF de una vez">
            <Download size={14} /> Descargar PDFs
          </button>
        )}
        {puedeBorrarTodo(usuario.rol) && !marcadas && (
          <button style={s.btnBorrar} onClick={() => entrar('borrar')}
            title="Marcar órdenes para borrarlas por completo (solo admin)">
            <Trash2 size={14} /> Borrar órdenes
          </button>
        )}
        <select style={s.select} value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Estado">
          <option value="">Todas las activas</option>
          {Object.entries(ESTADOS).map(([k, v]) => (
            <option key={k} value={k}>
              {k === 'rechazada' ? 'Canceladas' : v.label}
            </option>
          ))}
          <option value="todas">Todas, incluso canceladas</option>
        </select>
        </div>
      </div>

      {marcadas && modo === 'pdf' && (
        <div style={s.barraDescarga}>
          <span style={{ flex:1, minWidth:200 }}>
            <b>Descarga de PDFs.</b> Marca las órdenes · {nMarcadas} marcada{nMarcadas === 1 ? '' : 's'}
          </span>
          {visibles.length > 0 && (
            <button style={s.btnGhost} onClick={() => setMarcadas(
              nMarcadas === visibles.length && visibles.every((o) => marcadas[o.id])
                ? {} : Object.fromEntries(visibles.map((o) => [o.id, true])))}>
              {nMarcadas === visibles.length && visibles.every((o) => marcadas[o.id]) ? 'Desmarcar todas' : `Marcar las ${visibles.length} visibles`}
            </button>
          )}
          <button style={s.btnGhost} onClick={salir}>Cancelar</button>
          <button style={{ ...s.btnGhost, opacity: nMarcadas && !descargando ? 1 : 0.45 }}
            disabled={!nMarcadas || !!descargando} onClick={() => descargarMarcadas('unido')}
            title="Todas las órdenes en un solo PDF, una por hoja (para imprimir)">
            <FileText size={14} style={{ verticalAlign:'-2px', marginRight:5 }} />
            {descargando === 'unido' ? 'Generando...' : 'Un solo PDF'}
          </button>
          <button style={{ ...s.btnDescargar, opacity: nMarcadas && !descargando ? 1 : 0.45 }}
            disabled={!nMarcadas || !!descargando} onClick={() => descargarMarcadas('zip')}
            title="Un ZIP con un PDF por orden">
            <FileArchive size={14} style={{ verticalAlign:'-2px', marginRight:5 }} />
            {descargando === 'zip' ? 'Generando...' : `Descargar ${nMarcadas || ''} en ZIP`}
          </button>
        </div>
      )}

      {marcadas && modo === 'borrar' && (
        <div style={s.barraBorrar}>
          <span style={{ flex:1, minWidth:200 }}>
            <b>Borrado definitivo.</b> Marca las órdenes de prueba o con error ·{' '}
            {nMarcadas} marcada{nMarcadas === 1 ? '' : 's'}
          </span>
          <button style={s.btnGhost} onClick={salir}>Cancelar</button>
          <button style={{ ...s.btnPeligro, opacity: nMarcadas && !borrando ? 1 : 0.45 }}
            disabled={!nMarcadas || borrando} onClick={borrarMarcadas}>
            {borrando ? 'Borrando...' : `Borrar ${nMarcadas || ''} definitivamente`}
          </button>
        </div>
      )}

      <div style={s.barra}>
        <div style={{ ...s.buscador, ...(buscadorActivo ? s.buscadorActivo : {}) }}>
          <Search size={17} style={s.lupa} aria-hidden />
          <input
            style={s.buscadorInput}
            placeholder="Buscar por folio, proveedor, concepto o contrato..."
            value={busqueda}
            onFocus={() => setBuscadorActivo(true)}
            onBlur={() => setBuscadorActivo(false)}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          {termino && (
            <button style={s.btnLimpiar} onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X size={13} />
            </button>
          )}
        </div>
        <button style={{ ...s.btnFiltros, ...(panel || nFiltros ? s.btnFiltrosActivo : {}) }}
          onClick={() => setPanel((p) => !p)} aria-expanded={panel}>
          <SlidersHorizontal size={14} /> Filtros
          {nFiltros > 0 && <span style={s.nFiltros}>{nFiltros}</span>}
        </button>
        <label style={s.control}>
          <span style={s.controlEtiqueta}>Ordenar</span>
          <select style={s.selectChico} value={pref.orden} onChange={(e) => cambiarPref('orden', e.target.value)}>
            {ORDENES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        <label style={s.control}>
          <span style={s.controlEtiqueta}>Agrupar</span>
          <select style={s.selectChico} value={pref.agrupar} onChange={(e) => { cambiarPref('agrupar', e.target.value); setCerrados({}) }}>
            {AGRUPACIONES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        <div style={s.segmento} role="group" aria-label="Vista">
          {[['tarjetas', 'Tarjetas', LayoutGrid], ['tabla', 'Tabla', Rows3]].map(([k, t, Icono]) => (
            <button key={k} aria-pressed={pref.vista === k} title={`Vista de ${t.toLowerCase()}`}
              style={{ ...s.segBtn, ...(pref.vista === k ? s.segActivo : {}) }}
              onClick={() => cambiarPref('vista', k)}>
              <Icono size={14} /> {t}
            </button>
          ))}
        </div>
      </div>

      {panel && (
        <div style={s.panel}>
          <label style={s.campo}>
            <span style={s.etiqueta}>Proveedor</span>
            <select style={s.input} value={f.proveedor} onChange={(e) => setFiltroCampo('proveedor', e.target.value)}>
              <option value="">Todos</option>
              {ops.proveedores.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </label>
          <label style={s.campo}>
            <span style={s.etiqueta}>Forma de pago</span>
            <select style={s.input} value={f.pago} onChange={(e) => setFiltroCampo('pago', e.target.value)}>
              <option value="">Todas</option>
              {METODOS_PAGO.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
          <label style={s.campo}>
            <span style={s.etiqueta}>Contrato</span>
            <input style={s.input} list="contratos-ordenes" placeholder="Ej. EV-2026-114" value={f.contrato}
              onChange={(e) => setFiltroCampo('contrato', e.target.value)} />
            <datalist id="contratos-ordenes">
              {ops.contratos.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label style={s.campo}>
            <span style={s.etiqueta}>Quién la creó</span>
            <select style={s.input} value={f.creador} onChange={(e) => setFiltroCampo('creador', e.target.value)}>
              <option value="">Cualquiera</option>
              {ops.creadores.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label style={s.campo}>
            <span style={s.etiqueta}>Fecha de la orden</span>
            <select style={s.input} value={f.periodo} onChange={(e) => setFiltroCampo('periodo', e.target.value)}>
              {PERIODOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
          {f.periodo === 'rango' && (
            <div style={s.campo}>
              <span style={s.etiqueta}>Desde · hasta</span>
              <div style={s.par}>
                <input type="date" style={s.input} value={f.desde} aria-label="Desde" onChange={(e) => setFiltroCampo('desde', e.target.value)} />
                <input type="date" style={s.input} value={f.hasta} aria-label="Hasta" onChange={(e) => setFiltroCampo('hasta', e.target.value)} />
              </div>
            </div>
          )}
          <div style={s.campo}>
            <span style={s.etiqueta}>Monto total</span>
            <div style={s.par}>
              <input type="number" min="0" step="any" style={s.input} placeholder="Mínimo" value={f.min} aria-label="Monto mínimo"
                onChange={(e) => setFiltroCampo('min', e.target.value)} />
              <input type="number" min="0" step="any" style={s.input} placeholder="Máximo" value={f.max} aria-label="Monto máximo"
                onChange={(e) => setFiltroCampo('max', e.target.value)} />
            </div>
          </div>
          <label style={s.campo}>
            <span style={s.etiqueta}>Mostrar solo</span>
            <select style={s.input} value={f.extra} onChange={(e) => setFiltroCampo('extra', e.target.value)}>
              {EXTRAS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
        </div>
      )}

      <div style={s.resumen}>
        <span>
          <b>{visibles.length}</b> {visibles.length === 1 ? 'orden' : 'órdenes'}
          {filtrando && <> de {ordenes.length}</>} · <b>{money(totalVisible)}</b>
        </span>
        {fichas.map(([texto, quitar]) => (
          <span key={texto} style={s.ficha}>
            {texto}
            <button style={s.fichaX} onClick={quitar} aria-label={`Quitar ${texto}`}><X size={11} /></button>
          </span>
        ))}
        {filtrando && <button style={s.linkLimpiar} onClick={limpiarTodo}>Limpiar filtros</button>}
      </div>

      {cargando && ordenes.length === 0 && <CargaTarjetas n={8} />}

      {visibles.length > 0 && (pref.vista === 'tabla' ? tabla : tarjetas)}

      {!cargando && visibles.length === 0 && (
        <div style={s.empty}>
          {filtrando ? (
            <Vacio icono={SearchX} titulo={termino && !nFiltros ? `Ninguna orden coincide con “${busqueda.trim()}”` : 'Ninguna orden coincide con los filtros'}
              accion={<button style={s.btnGhost} onClick={limpiarTodo}>Limpiar filtros</button>} />
          ) : filtro ? (
            <Vacio icono={Filter} titulo="No hay órdenes en este estado"
              accion={<button style={s.btnGhost} onClick={() => setFiltro('')}>Ver todas las activas</button>} />
          ) : (
            <Vacio icono={ShoppingCart} titulo="No hay órdenes activas">
              Genera una desde Requerimientos seleccionando los artículos a comprar.
            </Vacio>
          )}
        </div>
      )}

      {ordenAbierta && (
        <ModalOrden
          key={ordenAbierta.id}
          orden={ordenAbierta}
          usuario={usuario}
          onClose={() => setOrdenAbierta(null)}
          onCambio={() => refrescarOrden(ordenAbierta.id)}
          onDescargarPdf={descargarPdf}
          onAbrirOrden={(id) => abrirOrden({ id })}
          onBorrada={() => { setOrdenAbierta(null); cargarOrdenes(); if (onCambio) onCambio() }}
        />
      )}
    </div>
  )
}

const s = {
  header: { display:'flex', justifyContent:'space-between', alignItems:'flex-end',
            marginBottom:14, gap:16, flexWrap:'wrap' },
  h2: { fontSize:24, fontWeight:700, margin:0, color:'var(--pc-tinta)', letterSpacing:'-0.022em' },
  help: { fontSize:13, color:'var(--pc-gris)', marginTop:4, maxWidth:420 },
  error: { padding:20, background:'var(--pc-rojo-bg)', color:'var(--pc-rojo)', borderRadius:8 },
  empty: { padding:'40px 20px', textAlign:'center', color:'var(--pc-gris)', fontSize:14,
           background:'var(--pc-superficie)', border:'1px dashed var(--pc-borde)', borderRadius:12 },
  select: { border:'1px solid var(--pc-borde)', borderRadius:8, padding:'9px 11px', fontSize:14, background:'var(--pc-superficie)', color:'var(--pc-tinta)' },

  barra: { display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:12 },
  buscador: { display:'flex', alignItems:'center', gap:10, background:'var(--pc-superficie)', flex:'1 1 260px', minWidth:0,
              borderWidth:1, borderStyle:'solid', borderColor:'var(--pc-borde)',
              borderRadius:10, padding:'0 12px', transition:'border-color 0.15s, box-shadow 0.15s' },
  buscadorActivo: { borderColor:C.aqua, boxShadow:`0 0 0 3px ${C.aquaBg}` },
  lupa: { color:'var(--pc-gris-3)', flex:'none' },
  buscadorInput: { flex:1, minWidth:0, border:'none', outline:'none', padding:'11px 0', fontSize:14,
                   background:'transparent', font:'inherit', color:'var(--pc-tinta)' },
  btnLimpiar: { border:'none', background:'var(--pc-superficie-3)', width:26, height:26, borderRadius:7,
                cursor:'pointer', color:'var(--pc-gris-2)', display:'inline-grid', placeItems:'center' },
  btnFiltros: { display:'inline-flex', alignItems:'center', gap:6, background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)',
                padding:'10px 13px', borderRadius:9, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--pc-tinta)', fontFamily:'inherit' },
  btnFiltrosActivo: { borderColor:'var(--pc-aqua)', color:'var(--pc-aqua)', background:'var(--pc-aqua-bg)' },
  nFiltros: { background:'var(--pc-aqua-solido)', color:'#fff', borderRadius:20, fontSize:11, padding:'1px 7px', fontWeight:700 },
  control: { display:'inline-flex', flex:'1 1 auto', minWidth:0, alignItems:'center', gap:6, background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)',
             borderRadius:9, padding:'0 4px 0 11px' },
  controlEtiqueta: { fontSize:12, color:'var(--pc-gris)', whiteSpace:'nowrap' },
  selectChico: { border:'none', background:'transparent', padding:'9px 4px', fontSize:13, fontWeight:600, color:'var(--pc-tinta)',
                 fontFamily:'inherit', cursor:'pointer', outline:'none', maxWidth:180 },
  segmento: { display:'inline-flex', background:'var(--pc-superficie-3)', borderRadius:9, padding:3, gap:2 },
  segBtn: { display:'inline-flex', alignItems:'center', gap:5, border:'none', background:'none', color:'var(--pc-gris-2)',
            padding:'7px 11px', borderRadius:7, fontFamily:'inherit', fontSize:12.5, fontWeight:500, cursor:'pointer' },
  segActivo: { background:'var(--pc-superficie)', color:'var(--pc-tinta)', boxShadow:'var(--pc-sombra-1)' },

  panel: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap:12, padding:14, marginBottom:12,
           background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)', borderRadius:12 },
  campo: { display:'flex', flexDirection:'column', gap:5, minWidth:0 },
  etiqueta: { fontSize:11.5, fontWeight:600, color:'var(--pc-gris-2)', textTransform:'uppercase', letterSpacing:'0.04em' },
  input: { border:'1px solid var(--pc-borde)', borderRadius:8, padding:'8px 10px', fontSize:13.5, background:'var(--pc-superficie)',
           color:'var(--pc-tinta)', fontFamily:'inherit', width:'100%', minWidth:0, boxSizing:'border-box' },
  par: { display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:6 },

  resumen: { display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', fontSize:13, color:'var(--pc-gris)', marginBottom:14 },
  ficha: { display:'inline-flex', alignItems:'center', gap:5, background:C.aquaBg, color:'var(--pc-tinta)', fontSize:12,
           fontWeight:500, padding:'3px 4px 3px 10px', borderRadius:20, border:'1px solid var(--pc-aqua)' },
  fichaX: { border:'none', background:'none', cursor:'pointer', color:'var(--pc-gris-2)', display:'inline-grid', placeItems:'center',
            width:18, height:18, borderRadius:9, padding:0 },
  linkLimpiar: { border:'none', background:'none', color:C.aqua, fontWeight:600, fontSize:13, cursor:'pointer', fontFamily:'inherit', padding:'3px 4px' },

  grid: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px,1fr))', gap:14 },
  card: { textAlign:'left', background:'var(--pc-superficie)', borderRadius:12,
          borderTop:'1px solid var(--pc-borde)', borderRight:'1px solid var(--pc-borde)', borderBottom:'1px solid var(--pc-borde)',
          padding:16, cursor:'pointer', font:'inherit', color:'inherit',
          display:'flex', flexDirection:'column', gap:6 },
  cardTop: { display:'flex', justifyContent:'space-between', alignItems:'center' },
  folioTag: { fontSize:12, fontWeight:600, color:'var(--pc-gris-2)', letterSpacing:'0.02em' },
  prov: { fontWeight:600, fontSize:15, lineHeight:1.3 },
  meta: { fontSize:12, color:'var(--pc-gris)', display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' },
  clip: { display:'inline-flex', alignItems:'center', gap:3, color:'var(--pc-gris-2)' },
  total: { fontSize:18, fontWeight:700, marginTop:4 },
  contratos: { display:'flex', gap:4, flexWrap:'wrap' },
  contrato: { fontFamily:'var(--pc-mono)', fontSize:10.5, color:'var(--pc-gris-2)', background:'var(--pc-superficie-3)',
              padding:'2px 6px', borderRadius:5 },
  contratoMas: { fontSize:11, color:'var(--pc-gris)', padding:'2px 2px' },

  grupoCab: { display:'flex', alignItems:'center', gap:8, width:'100%', border:'none', background:'none', padding:'4px 0',
              cursor:'pointer', fontFamily:'inherit', color:'var(--pc-tinta)', textAlign:'left' },
  grupoTitulo: { fontSize:15, fontWeight:700 },
  grupoConteo: { fontSize:12, fontWeight:600, color:'var(--pc-gris-2)', background:'var(--pc-superficie-3)', padding:'1px 8px', borderRadius:20 },
  grupoTotal: { marginLeft:'auto', fontSize:13.5, fontWeight:700, color:'var(--pc-gris-2)' },
  punto: { width:9, height:9, borderRadius:5, flex:'none' },

  tablaCaja: { overflowX:'auto', background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)', borderRadius:12 },
  tabla: { width:'100%', borderCollapse:'collapse', fontSize:13.5, minWidth:880 },
  th: { textAlign:'left', padding:'10px 12px', fontSize:11.5, fontWeight:600, color:'var(--pc-gris-2)', textTransform:'uppercase',
        letterSpacing:'0.04em', borderBottom:'1px solid var(--pc-borde)', background:'var(--pc-superficie-2)', whiteSpace:'nowrap' },
  thBtn: { border:'none', background:'none', padding:0, font:'inherit', color:'inherit', textTransform:'inherit', letterSpacing:'inherit',
           cursor:'pointer', display:'inline-flex', alignItems:'center', gap:4 },
  tr: { cursor:'pointer' },
  td: { padding:'10px 12px', borderBottom:'1px solid var(--pc-linea)', verticalAlign:'middle' },
  tdGrupo: { padding:'12px 12px 6px', background:'var(--pc-superficie-2)', borderBottom:'1px solid var(--pc-borde)' },
  filaMarcada: { background:'var(--pc-rojo-bg)' },
  filaElegida: { background:'var(--pc-aqua-bg)' },

  btnBorrar: { background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)', padding:'9px 12px', borderRadius:8,
               fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--pc-rojo)', display:'inline-flex', alignItems:'center', gap:6 },
  barraBorrar: { display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', padding:'11px 14px', marginBottom:14,
                 borderRadius:10, background:'var(--pc-rojo-bg)', border:'1px solid var(--pc-rojo)', color:'var(--pc-tinta)', fontSize:13 },
  btnPeligro: { background:'var(--pc-rojo-solido)', color:'#fff', border:'none', padding:'10px 16px', borderRadius:9,
                fontSize:13, fontWeight:600, cursor:'pointer' },
  cardMarcada: { outline:'2px solid var(--pc-rojo)', outlineOffset:-1, background:'var(--pc-rojo-bg)' },
  cardElegida: { outline:'2px solid var(--pc-aqua)', outlineOffset:-1, background:'var(--pc-aqua-bg)' },
  btnDescarga: { background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)', padding:'9px 12px', borderRadius:8,
                 fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--pc-tinta)', display:'inline-flex', alignItems:'center', gap:6 },
  barraDescarga: { display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', padding:'11px 14px', marginBottom:14,
                   borderRadius:10, background:'var(--pc-aqua-bg)', border:'1px solid var(--pc-aqua)', color:'var(--pc-tinta)', fontSize:13 },
  btnDescargar: { background:'var(--pc-aqua-solido)', color:'#fff', border:'none', padding:'10px 16px', borderRadius:9,
                  fontSize:13, fontWeight:600, cursor:'pointer' },
  btnGhost: { background:'var(--pc-superficie)', border:'1px solid var(--pc-borde)', padding:'10px 16px', borderRadius:9, fontSize:13, fontWeight:600, cursor:'pointer', color:'var(--pc-tinta)' },
  complemento: { alignSelf:'flex-start', display:'inline-flex', alignItems:'center', gap:4, fontSize:11, fontWeight:600,
                 color:C.aqua, background:C.aquaBg, padding:'2px 8px', borderRadius:20 },
  devuelta: { alignSelf:'flex-start', fontSize:11, fontWeight:600, color:'var(--pc-ambar-texto)',
              background:'var(--pc-ambar-bg)', padding:'2px 8px', borderRadius:20 },
}
