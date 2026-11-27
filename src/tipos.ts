export interface Concepto {
  id: string
  nombre: string
  costo: string
}

export interface Categoria {
  id: string
  nombre: string
  conceptos: Concepto[]
}

export interface Presupuesto {
  id: string
  nombre: string
  categorias: Categoria[]
}

export interface DatosPresupuestos {
  presupuestos: Presupuesto[]
  idActivo: string | null
}
