import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Cpu, Fan, HardDrive, Keyboard, Moon, Package, Pencil, Plus, Sparkles, Sun, Trash2, CircuitBoard } from 'lucide-react'
import type { Categoria, Concepto, DatosPresupuestos, Presupuesto } from './tipos'
import './Aplicacion.scss'

const clave = 'presupuesto-pc.datos.v1'
const limite = 7
const grupos = [
  { nombre: 'Componentes principales', icono: Cpu, iniciales: ['Tarjeta madre', 'CPU (procesador)', 'Memoria RAM', 'Disipación', 'Fuente de poder', 'Pasta térmica de la PC'] },
  { nombre: 'Gabinete y ventilación', icono: Fan, iniciales: ['Gabinete', 'Ventilador', 'Hub RGB'] },
  { nombre: 'Almacenamiento', icono: HardDrive, iniciales: ['SSD NVMe', 'SSD SATA', 'HDD'] },
  { nombre: 'Tarjeta gráfica', icono: CircuitBoard, iniciales: ['Tarjeta gráfica', 'Thermal pads', 'Pasta térmica de GPU'] },
  { nombre: 'Periféricos', icono: Keyboard, iniciales: ['Monitor', 'Teclado', 'Mouse', 'USB Bluetooth', 'USB Wi-Fi', 'Cámara web'] },
]

function id() {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
}

function nuevoConcepto(nombre: string): Concepto {
  return { id: id(), nombre, costo: '' }
}

function nuevoPresupuesto(nombre: string): Presupuesto {
  return {
    id: id(),
    nombre,
    categorias: grupos.map(grupo => ({ id: id(), nombre: grupo.nombre, conceptos: grupo.iniciales.map(nuevoConcepto) })),
  }
}

function leer(clave: string) {
  try { return JSON.parse(localStorage.getItem(clave) ?? 'null') }
  catch { return null }
}

function quitarExtras(presupuesto: Presupuesto): Presupuesto {
  const extras = presupuesto.categorias.filter(c => c.nombre === 'Extras')
  if (!extras.length) return presupuesto
  const conceptos = extras.flatMap(c => c.conceptos)
  const categorias = presupuesto.categorias.filter(c => c.nombre !== 'Extras')
  const principal = categorias.find(c => c.nombre === grupos[0].nombre)
  return {
    ...presupuesto,
    categorias: principal
      ? categorias.map(c => c === principal ? { ...c, conceptos: [...c.conceptos, ...conceptos] } : c)
      : [{ id: id(), nombre: grupos[0].nombre, conceptos }, ...categorias],
  }
}

function cargar(): DatosPresupuestos {
  const guardado = leer(clave)
  if (Array.isArray(guardado?.presupuestos) && guardado.presupuestos.length &&
    guardado.presupuestos.every((p: Presupuesto) => typeof p?.id === 'string' && typeof p.nombre === 'string' &&
      Array.isArray(p.categorias) && p.categorias.every(c => typeof c?.id === 'string' && typeof c.nombre === 'string' &&
        Array.isArray(c.conceptos) && c.conceptos.every(item => typeof item?.id === 'string' && typeof item.nombre === 'string' && typeof item.costo === 'string')))) {
    return { ...guardado, presupuestos: guardado.presupuestos.map(quitarExtras) }
  }
  for (const version of ['budgets.v5', 'budgets.v4', 'budgets.v3', 'budgets.v2', 'budgets.v1', 'costs.v1']) {
    const datos = leer('pc-builder.' + version)
    if (!Array.isArray(datos) || !datos.length) continue
    const presupuestos: Presupuesto[] = []
    for (const anterior of version === 'costs.v1' ? [datos] : datos) {
      const piezas = Array.isArray(anterior) ? anterior : anterior?.parts
      if (!Array.isArray(piezas) || !piezas.every(p => typeof p?.name === 'string' && typeof p.price === 'string')) break
      const presupuesto = nuevoPresupuesto(anterior?.name || 'Presupuesto ' + (presupuestos.length + 1))
      presupuesto.categorias.forEach(c => { c.conceptos = [] })
      for (const pieza of piezas) {
        let indice = grupos.findIndex(grupo => grupo.iniciales.includes(pieza.name))
        if (indice < 0) {
          if (pieza.category === 'storage' || pieza.id === '4') indice = 2
          else if (pieza.category === 'gpu' || ['1', 'gpu-1', 'gpu-2'].includes(pieza.id)) indice = 3
          else if (['case', 'fans', 'led-hub'].includes(pieza.category) || pieza.id === '6') indice = 1
          else if (pieza.category === 'peripherals') indice = 4
          else indice = 0
        }
        presupuesto.categorias[indice].conceptos.push({ ...nuevoConcepto(pieza.name), costo: pieza.price })
      }
      presupuestos.push(presupuesto)
    }
    if (presupuestos.length === (version === 'costs.v1' ? 1 : datos.length)) {
      return { presupuestos, idActivo: presupuestos[0].id }
    }
  }
  const primero = nuevoPresupuesto('Presupuesto 1')
  return { presupuestos: [primero], idActivo: primero.id }
}

function centavos(costo: string) {
  if (!costo.trim()) return 0
  const importe = costo.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(importe)) return null
  const [pesos, decimales = ''] = importe.split('.')
  const valor = Number(pesos) * 100 + Number(decimales.padEnd(2, '0'))
  return Number.isSafeInteger(valor) ? valor : null
}

function sumar(valores: (number | null)[]) {
  let total = 0
  for (const valor of valores) {
    if (valor === null) return null
    total += valor
  }
  return Number.isSafeInteger(total) ? total : null
}

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
function dinero(valor: number | null) {
  if (valor === null) return '—'
  const decimales = valor % 100
  const pesos = (valor - decimales) / 100
  return moneda.formatToParts(pesos).map(parte =>
    parte.type === 'fraction' ? String(decimales).padStart(2, '0') : parte.value,
  ).join('')
}

export default function App() {
  const [datos, guardar] = useState(cargar)
  const [tema, cambiarTema] = useState(() => leer('presupuesto-pc.tema') === 'claro' ? 'claro' : 'oscuro')
  const [rgb, cambiarRgb] = useState(() => leer('presupuesto-pc.rgb.v2') !== false)
  const [error, mostrarError] = useState(false)
  const activo = datos.presupuestos.find(p => p.id === datos.idActivo) ?? datos.presupuestos[0]
  const conceptos = activo.categorias.flatMap(c => c.conceptos)
  const subtotales = activo.categorias.map(c => sumar(c.conceptos.map(item => centavos(item.costo))))
  const total = sumar(subtotales)
  const conPrecio = conceptos.filter(item => (centavos(item.costo) ?? 0) > 0).length

  useEffect(() => {
    let fallo = false
    try {
      localStorage.setItem(clave, JSON.stringify(datos))
      localStorage.setItem('presupuesto-pc.tema', JSON.stringify(tema))
      localStorage.setItem('presupuesto-pc.rgb.v2', JSON.stringify(rgb))
    } catch {
      fallo = true
    }
    queueMicrotask(() => mostrarError(fallo))
  }, [datos, tema, rgb])

  function editar(transformar: (p: Presupuesto) => Presupuesto) {
    guardar(actual => ({
      ...actual,
      presupuestos: actual.presupuestos.map(p => p.id === activo.id ? transformar(p) : p),
    }))
  }

  function agregar() {
    guardar(actual => {
      if (actual.presupuestos.length >= limite) return actual
      let numero = 1
      while (actual.presupuestos.some(p => p.nombre === 'Presupuesto ' + numero)) numero++
      const presupuesto = nuevoPresupuesto('Presupuesto ' + numero)
      return { presupuestos: [...actual.presupuestos, presupuesto], idActivo: presupuesto.id }
    })
  }

  function borrar() {
    if (!window.confirm('¿Borrar el presupuesto «' + (activo.nombre.trim() || 'Sin nombre') + '» y todos sus conceptos?')) return
    const restantes = datos.presupuestos.filter(p => p.id !== activo.id)
    if (!restantes.length) restantes.push(nuevoPresupuesto('Presupuesto 1'))
    guardar({ presupuestos: restantes, idActivo: restantes[0].id })
  }

  function tarjeta(c: Categoria) {
    function actualizar(cambiar: (items: Concepto[]) => Concepto[]) {
      editar(p => ({ ...p, categorias: p.categorias.map(cat => cat.id === c.id ? { ...cat, conceptos: cambiar(cat.conceptos) } : cat) }))
    }
    return <Tarjeta key={c.id} categoria={c} subtotal={subtotales[activo.categorias.indexOf(c)]} actualizar={actualizar} />
  }

  const primeraColumna = ['Componentes principales', 'Tarjeta gráfica']
  const segundaColumna = ['Almacenamiento', 'Gabinete y ventilación', 'Periféricos']
  const ordenadas = [...activo.categorias].sort((a, b) => segundaColumna.indexOf(a.nombre) - segundaColumna.indexOf(b.nombre))

  return (
    <div className="app" data-tema={tema} data-rgb={rgb}>
      <div className="marco">
        <header>
          <div className="barra">
            <h1><span className="marca"><Cpu aria-hidden="true" /></span> Presupuesto PC</h1>
            <div className="tema" role="group" aria-label="Tema">
              <button aria-pressed={tema === 'claro'} onClick={() => cambiarTema('claro')}><Sun aria-hidden="true" /> Claro</button>
              <button aria-pressed={tema === 'oscuro'} onClick={() => cambiarTema('oscuro')}><Moon aria-hidden="true" /> Oscuro</button>
              <button className="modo-rgb" aria-pressed={rgb} title="Activar o desactivar acentos RGB" onClick={() => cambiarRgb(actual => !actual)}><Sparkles aria-hidden="true" /> RGB</button>
            </div>
          </div>
          <div className="cabecera">
            <div className="activo">
              <label htmlFor="nombre-presupuesto">Presupuesto activo</label>
              <div className="titulo-editable">
                <input id="nombre-presupuesto" value={activo.nombre} placeholder="Sin nombre" onChange={e => editar(p => ({ ...p, nombre: e.target.value }))} />
                <label htmlFor="nombre-presupuesto" title="Editar nombre" aria-hidden="true"><Pencil aria-hidden="true" /></label>
              </div>
            </div>
            <div className="navegacion">
              <div className="selector">
                <select aria-label="Elegir presupuesto" value={activo.id} onChange={e => guardar({ ...datos, idActivo: e.target.value })}>
                  {datos.presupuestos.map(p => <option key={p.id} value={p.id}>{p.nombre.trim() || 'Sin nombre'}</option>)}
                </select>
                <ChevronDown aria-hidden="true" />
              </div>
              <button className="primario" onClick={agregar} disabled={datos.presupuestos.length >= limite}><Plus aria-hidden="true" /> Nuevo presupuesto</button>
            </div>
          </div>
        </header>
        <a className="salto-resumen" href="#resumen">Ver resumen · {dinero(total)} MXN</a>
        <main className="tablero" aria-label="Presupuesto activo">
          <div className="columna">{primeraColumna.flatMap(nombre => activo.categorias.filter(c => c.nombre === nombre).map(tarjeta))}</div>
          <div className="columna">{ordenadas.filter(c => !primeraColumna.includes(c.nombre)).map(tarjeta)}</div>
          <aside id="resumen" className="resumen" aria-labelledby="etiqueta-total" tabIndex={-1}>
            <h2 id="etiqueta-total">Costo total</h2>
            <div className="total"><output aria-label="Costo total en MXN">{dinero(total)}</output><span>MXN</span></div>
            <p className="conteo">{conPrecio} de {conceptos.length} conceptos con precio</p>
            {total === null && <p className="validacion" role="status">Revisa los precios. Escribe importes desde cero con hasta dos decimales.</p>}
            <div className="distribucion">
              <h3>Desglose por categoría</h3>
              <div className="segmentos" aria-hidden="true">
                {total !== null && total > 0 && subtotales.map((valor, i) => valor ? <span key={activo.categorias[i].id} data-tono={i % 5} style={{ flexBasis: (valor / total) * 100 + '%' }} /> : null)}
              </div>
              <div className="subtotales" key={activo.id}>
                {activo.categorias.map((c, i) => (
                  <details key={c.id}>
                    <summary>
                      <ChevronDown aria-hidden="true" />
                      <span className="tono-categoria" data-tono={i % 5} aria-hidden="true" />
                      <span>{c.nombre}</span>
                      <span className="importe-desglose">{dinero(subtotales[i])}</span>
                    </summary>
                    {c.conceptos.length ? (
                      <ul className="detalle-categoria">
                        {c.conceptos.map(item => (
                          <li key={item.id}>
                            <span>{item.nombre.trim() || 'Concepto sin nombre'}</span>
                            <span className="importe-desglose">{item.costo.trim() ? dinero(centavos(item.costo)) : 'Sin precio'}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="detalle-vacio">Sin componentes</p>}
                  </details>
                ))}
              </div>
            </div>
            <div className="eliminar-presupuesto"><button className="borrar" onClick={borrar}><Trash2 aria-hidden="true" /> Borrar presupuesto</button></div>
          </aside>
        </main>
        <footer><span>{datos.presupuestos.length} de {limite} presupuestos</span><span role="status">{error ? 'El navegador no pudo guardar los cambios.' : 'Guardado automático en este navegador'}</span></footer>
      </div>
    </div>
  )
}

function Tarjeta({ categoria, subtotal, actualizar }: {
  categoria: Categoria
  subtotal: number | null
  actualizar: (cambiar: (items: Concepto[]) => Concepto[]) => void
}) {
  const grupo = grupos.find(g => g.nombre === categoria.nombre)
  const Icono = grupo?.icono ?? Package
  const menu = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const enfocar = useRef<{ id: string; campo: 'nombre' | 'costo' } | null>(null)

  function agregarConcepto(nombre: string) {
    const item = nuevoConcepto(nombre)
    enfocar.current = { id: item.id, campo: nombre ? 'costo' : 'nombre' }
    menu.current?.hidePopover()
    actualizar(items => [...items, item])
  }

  return (
    <section className="categoria" aria-labelledby={'titulo-' + categoria.id}>
      <div className="categoria-titulo">
        <span className="icono-categoria"><Icono aria-hidden="true" /></span>
        <h2 id={'titulo-' + categoria.id}>{categoria.nombre}</h2>
        <span className="subtotal" aria-label={'Subtotal ' + dinero(subtotal)}>{dinero(subtotal)}</span>
      </div>
      {categoria.conceptos.length > 0 && <ul className="conceptos">
        {categoria.conceptos.map(item => {
          const nombre = item.nombre.trim() || 'concepto sin nombre'
          function cambiar(campo: 'nombre' | 'costo', valor: string) {
            actualizar(items => items.map(pieza => pieza.id === item.id ? { ...pieza, [campo]: valor } : pieza))
          }
          function enfocarCampo(campo: 'nombre' | 'costo', nodo: HTMLInputElement | HTMLTextAreaElement | null) {
            if (nodo && enfocar.current?.id === item.id && enfocar.current.campo === campo) {
              enfocar.current = null
              nodo.focus()
            }
          }
          return <li key={item.id}>
            <textarea rows={1} ref={nodo => enfocarCampo('nombre', nodo)} aria-label={'Nombre de ' + nombre} placeholder="Nombre del concepto" value={item.nombre}
              onChange={e => cambiar('nombre', e.target.value.replace(/\r?\n/g, ' '))}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault() }} />
            <label className="precio"><span aria-hidden="true">$</span><input ref={nodo => enfocarCampo('costo', nodo)} aria-label={'Precio de ' + nombre + ' en MXN'} title={item.costo} inputMode="decimal" placeholder="0.00" value={item.costo} aria-invalid={centavos(item.costo) === null} onChange={e => cambiar('costo', e.target.value)} /></label>
            <button className="quitar" title={'Eliminar ' + nombre} aria-label={'Eliminar ' + nombre} onClick={() => actualizar(items => items.filter(pieza => pieza.id !== item.id))}><Trash2 aria-hidden="true" /></button>
          </li>
        })}
      </ul>}
      <button ref={boton} className="agregar" popoverTarget={'menu-' + categoria.id}><Plus aria-hidden="true" /> Agregar componente <ChevronDown aria-hidden="true" /></button>
      <div className="menu" id={'menu-' + categoria.id} popover="auto" ref={menu} role="group" aria-label={'Tipos de ' + categoria.nombre}
        onToggle={e => {
          if ((e.nativeEvent as ToggleEvent).newState === 'open') e.currentTarget.querySelector('button')?.focus()
        }}
        onKeyDown={e => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
          const opciones = Array.from(e.currentTarget.querySelectorAll('button'))
          const actual = opciones.indexOf(e.target as HTMLButtonElement)
          let siguiente = 0
          if (e.key === 'End') siguiente = opciones.length - 1
          else if (e.key === 'ArrowDown') siguiente = (actual + 1) % opciones.length
          else if (e.key === 'ArrowUp') siguiente = (actual + opciones.length - 1) % opciones.length
          e.preventDefault()
          opciones[siguiente]?.focus()
        }}
        onBeforeToggle={e => {
          if ((e.nativeEvent as ToggleEvent).newState !== 'open' || !boton.current) return
          const rect = boton.current.getBoundingClientRect()
          const alto = Math.min(320, ((grupo?.iniciales.length ?? 0) + 1) * 40 + 10)
          const espacioAbajo = window.innerHeight - rect.bottom - 12
          const espacioArriba = rect.top - 12
          const arriba = espacioAbajo < alto && espacioArriba > espacioAbajo
          e.currentTarget.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 248)) + 'px'
          e.currentTarget.style.top = arriba ? 'auto' : rect.bottom + 4 + 'px'
          e.currentTarget.style.bottom = arriba ? window.innerHeight - rect.top + 4 + 'px' : 'auto'
          e.currentTarget.style.maxHeight = Math.max(40, arriba ? espacioArriba : espacioAbajo) + 'px'
        }}>
        {(grupo?.iniciales ?? []).map(nombre => <button key={nombre} onClick={() => agregarConcepto(nombre)}>{nombre}</button>)}
        <button onClick={() => agregarConcepto('')}>Concepto personalizado</button>
      </div>
    </section>
  )
}
