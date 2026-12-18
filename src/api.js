import axios from 'axios'
import { supabase } from './supabaseClient'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
})

api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Si el servidor no contestó (sin conexión, o Railway devolvió 502/503/504),
// las lecturas se reintentan solas. Las escrituras no: podrían duplicarse.
const REINTENTOS = [1000, 2500, 5000]
const SEGUROS = ['get', 'head', 'options']
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

api.interceptors.response.use(undefined, async (error) => {
  const config = error.config
  const status = error.response?.status
  const sinRespuesta = !error.response && error.code !== 'ERR_CANCELED'
  const caido = sinRespuesta || status === 502 || status === 503 || status === 504
  if (!config || !caido || !SEGUROS.includes((config.method || 'get').toLowerCase())) throw error
  const intento = config._intento || 0
  if (intento >= REINTENTOS.length) throw error
  config._intento = intento + 1
  await esperar(REINTENTOS[intento])
  return api(config)
})

export default api
