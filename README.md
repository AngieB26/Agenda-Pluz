# Agenda Pluz 

La demostración está disponible en [Pluz Demo](https://pluz-demo.vercel.app/).

**Ejecución local:** El comando `npm start` y los cuatro puertos indicados en esta sección se utilizan exclusivamente para ejecutar la aplicación en un entorno local.

**Despliegue en Vercel:** La aplicación utiliza funciones *serverless* ubicadas en el directorio `api/`, respaldadas por Redis.

Cuatro servicios independientes que se comunican entre sí vía HTTP (sin dependencias externas, Node 18+):

| Servicio | Carpeta | Puerto | Responsabilidad |
|---|---|---|---|
| **Chatbot** | `chatbot/` | `3001` | Simulador y webhook de WhatsApp, máquina de estados y envío de avisos al cliente (`chats.json`). |
| **Sistema del contratista** | `contratista/` | `3002` | Base maestra de órdenes y técnicos (`data.json`), matchmaking, asignación y coordinación. |
| **Técnico** | `tecnico/` | `3003` | App móvil de ruta, simulador/envío de GPS y cierre de inspección. |
| **Seguimiento** | `seguimiento/` | `3004` | Mapa en vivo, recepción de coordenadas GPS (`pos.json`), cálculo de ETA y alertas automáticas al chatbot. |

## Correr todo junto (1 comando)
    npm start        # o: node start.js
Abre el portal en http://localhost:3000 o entra directo a cada servicio (`:3001`, `:3002`, `:3003`, `:3004`).

## Correr cada servicio por separado (4 terminales)
    npm run contratista   # http://localhost:3002
    npm run chatbot       # http://localhost:3001
    npm run tecnico       # http://localhost:3003
    npm run seguimiento   # http://localhost:3004

Variables de entorno opcionales para conectar servicios en otros hosts/puertos:
`CHATBOT_URL`, `CONTRATISTA_URL`, `TECNICO_URL`, `SEGUIMIENTO_URL` y `CHATBOT_PORT`, `CONTRATISTA_PORT`, `TECNICO_PORT`, `SEGUIMIENTO_PORT`.

## Recorrido de la demo
1. **Chatbot** (`http://localhost:3001`): el cliente escribe "hola", elige franja, comparte ubicación, cuenta su problema y confirma.
2. **Contratista** (`http://localhost:3002`): la orden pasa a "Por revisar". "Asignar técnico" corre el matchmaking y avisa al servicio Chatbot por HTTP.
3. **Técnico** (`http://localhost:3003`): elige "Iniciar ruta (simulada)". Envía coordenadas GPS a Seguimiento (`:3004`), que calcula el ETA y dispara alertas al Chatbot (`:3001`) cuando está a 5 min y al llegar.
4. **Seguimiento** (`http://localhost:3004/seguimiento/FAC-2026-0184`): mapa en vivo con tiempo de llegada y botón para llamar.
5. En el Chatbot el cliente pulsa "Estoy aquí"; en Técnico se guarda la inspección; el cliente califica de 1 a 5 y el rating del técnico se actualiza en el sistema del Contratista.

## Despliegue en Vercel

La versión desplegable vive en `api/` (funciones serverless Node, una por servicio: `api/chatbot`, `api/contratista`, `api/tecnico`, `api/seguimiento`) y `public/` (las mismas 4 pantallas + portal). Las llamadas HTTP entre servicios se reemplazaron por llamadas de función directas en el mismo proceso, y los 3 almacenes en archivo (`chats.json`, `data.json`, `pos.json`) se reemplazaron por Redis (vía `@upstash/redis`, con fallback en memoria si no hay credenciales).

`vercel.json` reescribe las rutas API con varios segmentos a la función del servicio y conserva el sufijo en `__rest`; cada handler lo reconstruye para que funcionen rutas como `/api/chatbot/sim/in` y `/api/contratista/orders/:id`.

**1. Conectar un Redis (una vez por proyecto Vercel):**
En el dashboard del proyecto → *Storage* → *Create Database* → elige una integración Redis (Upstash) del Marketplace y conéctala al proyecto. Esto inyecta automáticamente `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.

**2. Variables de entorno (Project Settings → Environment Variables):**
- `WA_TOKEN`, `WA_PHONE_ID` — WhatsApp Cloud API (opcional; sin ellas, los mensajes solo se registran en el historial y se imprimen en los logs).
- `VERIFY_TOKEN` — token de verificación del webhook de WhatsApp (por defecto `pluz-demo`).
- `GEMINI_API_KEY`, `GEMINI_MODEL` — clasificación por IA en el panel del contratista (opcional).
- `DEMO_WA` — número de WhatsApp de la orden de ejemplo `FAC-2026-0184` (opcional).
- `CRON_SECRET` — secreto aleatorio para proteger el endpoint de recordatorios automáticos.

**Recordatorios automáticos de visitas:** un programador externo debe invocar `GET /api/contratista/cron/visitas` cada minuto con el encabezado `Authorization: Bearer <CRON_SECRET>`. El sistema envía un aviso 5 horas antes del inicio de la franja y otro 15 minutos antes; guarda cada envío asociado a la franja para no duplicarlo. El endpoint rechaza llamadas sin el secreto. WhatsApp también requiere `WA_TOKEN` y `WA_PHONE_ID`; si el cliente está fuera de la ventana de atención de WhatsApp, el proveedor exige usar una plantilla aprobada.

En la demo del **Chatbot**, cuando el cliente pulsa **Entendido** después de asignar técnico y franja, el aviso de 5 horas aparece en esa misma conversación tras 10 segundos y el de 15 minutos, 10 segundos después. Las marcas de hora de las burbujas corresponden a los momentos programados: cinco horas y quince minutos antes del inicio de la franja. Ambos mensajes son simulados y no se envían a WhatsApp real.

**3. Desplegar:** `vercel login` (una vez, abre el navegador) → `vercel link` → `vercel deploy --prod`.

**Limitación conocida — simulación de GPS:** la ruta simulada del técnico (`/tecnico` → "Iniciar ruta simulada") ya no usa temporizadores de servidor (`setInterval`/`setTimeout`), porque no sobreviven entre invocaciones serverless. En su lugar, `/api/tecnico/simular/:id` guarda el origen/destino/inicio en Redis, y cada vez que `/api/seguimiento/seg/:id` es consultado (la página de seguimiento hace polling cada 2s) se calcula la posición interpolada según el tiempo transcurrido y se disparan ahí mismo las alertas de "5 minutos" y "llegó". Esto significa que los hitos automáticos solo avanzan mientras alguien tiene abierta la página de seguimiento — suficiente para la demo, pero distinto al comportamiento 100% en segundo plano de la versión local de 4 servidores.
