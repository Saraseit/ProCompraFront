import { useState, useEffect } from 'react'
import { Search, X, Paperclip, ShoppingCart, SearchX, Filter, Link2, Trash2, Download, FileArchive, FileText } from 'lucide-react'
import api from '../api'
import { ESTADOS, money, fechaCorta, mensajeError, puedeBorrarTodo } from '../constants'
import { useToast, useConfirm } from '../ui/feedback-context'
import { CargaTarjetas } from '../ui/Carga'
import Vacio from '../ui/Vacio'
import { C } from '../ui/tema'
import ModalOrden, { Badge } from './orden/ModalOrden'
import { descargarPdfOrden, descargarPdfsOrdenes } from './orden/archivos'

export default function Ordenes({ usuario, filtroInicial = '', onCambio, abrirOrdenId, onAbierta }) {
  const [ordenes, setOrdenes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState(filtroInicial)
  const [busqueda, setBusqueda] = useState('')
  const [buscadorActivo, setBuscadorActivo] = useState(false)
  const [ordenAbierta, setOrdenAbierta] = useState(null)
  // Modo de selección: las tarjetas se marcan en vez de abrirse, para borrarlas
  // (solo admin) o para descargar sus PDF de una vez.
  const [marcadas, setMarcadas] = useState(null)
  const [modo, setModo] = useState(null)
  const [borrando, setBorrando] = useState(false)
  const [descargando, setDescargando] = useState(null)
  const toast = useToast()
  const confirmar = useConfirm()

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
  const visibles = termino
    ? ordenes.filter((o) =>
        String(o.folio).includes(termino) ||
        (o.proveedor?.nombre || '').toLowerCase().includes(termino) ||
        (o.partidas || []).some((p) => (p.concepto || '').toLowerCase().includes(termino))
      )
    : ordenes

  if (error) return <div style={s.error}>{error}</div>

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
        <select style={s.select} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todas las activas</option>
          {Object.entries(ESTADOS).map(([k, v]) => (
            <option key={k} value={k}>
              {k === 'rechazada' ? 'Canceladas' : v.label}
            </option>
          ))}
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

      <div style={{ ...s.buscador, ...(buscadorActivo ? s.buscadorActivo : {}) }}>
        <Search size={17} style={s.lupa} aria-hidden />
        <input
          style={s.buscadorInput}
          placeholder="Buscar por folio, proveedor o concepto..."
          value={busqueda}
          onFocus={() => setBuscadorActivo(true)}
          onBlur={() => setBuscadorActivo(false)}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        {termino && (
          <>
            <span style={s.conteo}>
              {visibles.length} de {ordenes.length}
            </span>
            <button style={s.btnLimpiar} onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X size={13} />
            </button>
          </>
        )}
      </div>

      {cargando && ordenes.length === 0 && <CargaTarjetas n={8} />}

      <div style={s.grid}>
        {visibles.map((o) => (
          <button key={o.id} className="pc-elevable" aria-pressed={marcadas ? !!marcadas[o.id] : undefined}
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
            <div style={s.meta}>{fechaCorta(o.fecha)}</div>
            <div style={s.total}>{money(o.total)}</div>
            <div style={s.meta}>
              Creó: {o.creador?.nombre || '—'}
              {o.adjuntos?.[0]?.count > 0 && (
                <span title="Documentos adjuntos" style={s.clip}><Paperclip size={12} />{o.adjuntos[0].count}</span>
              )}
            </div>
            {o.orden_origen_id && (
              <span style={s.complemento}>
                <Link2 size={12} /> Complemento{folioDe(o.orden_origen_id) ? ` de #${folioDe(o.orden_origen_id)}` : ''}
              </span>
            )}
            {o.estado === 'borrador' && o.motivo_devolucion && (
              <span style={s.devuelta}>Devuelta por contabilidad</span>
            )}
          </button>
        ))}
        {!cargando && visibles.length === 0 && (
          <div style={s.empty}>
            {termino ? (
              <Vacio icono={SearchX} titulo={`Ninguna orden coincide con “${busqueda.trim()}”`}
                accion={<button style={s.btnGhost} onClick={() => setBusqueda('')}>Limpiar búsqueda</button>} />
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
      </div>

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
  msg: { padding:'0 0 12px', color:'var(--pc-gris)', fontSize:13 },
  error: { padding:20, background:'var(--pc-rojo-bg)', color:'var(--pc-rojo)', borderRadius:8 },
  empty: { gridColumn:'1 / -1', padding:'40px 20px', textAlign:'center', color:'var(--pc-gris)', fontSize:14,
           background:'var(--pc-superficie)', border:'1px dashed var(--pc-borde)', borderRadius:12 },
  emptyTitulo: { fontSize:16, fontWeight:600, color:'var(--pc-tinta)', marginBottom:10 },
  select: { border:'1px solid var(--pc-borde)', borderRadius:8, padding:'9px 11px', fontSize:14, background:'var(--pc-superficie)' },
  buscador: { display:'flex', alignItems:'center', gap:10, background:'var(--pc-superficie)',
              borderWidth:1, borderStyle:'solid', borderColor:'var(--pc-borde)',
              borderRadius:10, padding:'0 12px', marginBottom:16, transition:'border-color 0.15s, box-shadow 0.15s' },
  buscadorActivo: { borderColor:C.aqua, boxShadow:`0 0 0 3px ${C.aquaBg}` },
  lupa: { color:'var(--pc-gris-3)', flex:'none' },
  buscadorInput: { flex:1, border:'none', outline:'none', padding:'11px 0', fontSize:14,
                   background:'transparent', font:'inherit', color:'var(--pc-tinta)' },
  conteo: { fontSize:12, fontWeight:600, color:C.aqua, background:C.aquaBg, padding:'3px 9px',
            borderRadius:20, whiteSpace:'nowrap' },
  btnLimpiar: { border:'none', background:'var(--pc-superficie-3)', width:26, height:26, borderRadius:7,
                cursor:'pointer', color:'var(--pc-gris-2)', display:'inline-grid', placeItems:'center' },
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
