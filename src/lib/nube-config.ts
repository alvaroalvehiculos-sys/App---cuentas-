// Dónde se guardan los datos compartidos (ya cifrados) para que los dos móviles vean lo mismo.
// Estos dos valores no son secretos: lo que protege los datos es la clave de la casa,
// que solo se escribe en los móviles y nunca sale de ellos.
import { ES_DEMO } from './demo'

const e = import.meta.env
export const NUBE = {
  apiKey: (e.VITE_NUBE_KEY as string | undefined) ?? 'AIzaSyCRBGXhJwU8xbOSc5UugWc2a6Jw-eUXsvw',
  db: ((e.VITE_NUBE_DB as string | undefined) ?? 'https://control-casa-f5b6f-default-rtdb.europe-west1.firebasedatabase.app').replace(/\/$/, ''),
  auth: (e.VITE_NUBE_AUTH as string | undefined) ?? 'https://identitytoolkit.googleapis.com/v1',
  token: (e.VITE_NUBE_TOKEN as string | undefined) ?? 'https://securetoken.googleapis.com/v1',
}
export const hayNube = () => !ES_DEMO && !!NUBE.apiKey && !!NUBE.db
