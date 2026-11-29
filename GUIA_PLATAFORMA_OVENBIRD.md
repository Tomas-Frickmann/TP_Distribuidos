# Guía de Herramientas de la Plataforma Ovenbird (`iotplatform.ovenbirdconsulting.com.ar`)

Documento técnico de referencia sobre el funcionamiento completo de las herramientas provistas por la cátedra en **https://iotplatform.ovenbirdconsulting.com.ar/** y cómo se integran con el TP del **Grupo 7 (Variante `lost-pet`)**.

---

## 1. Visión general del ecosistema Ovenbird

**Ovenbird IoT Cloud** actúa como la **capa intermedia gestionada (IoT Cloud + BLE Bridge)** entre el hardware del alumno y la aplicación web full-stack:

```text
[ Collar: Arduino Nano v3 ]
        │  LoRa 433.175 MHz (o RadioSim UART)
        ▼
[ Unidad del Usuario: ESP32 ]
        │  BLE GATT — Perfil Ovenbird v1 (ob.lora.unit)
        ▼
[ App Móvil "Ovenbird Smart" ]  ◄─── (1) Herramienta móvil (puente BLE ↔ Cloud)
        │  HTTPS / WebSockets
        ▼
[ Ovenbird IoT Cloud ]          ◄─── (2) Portal Web: https://iotplatform.ovenbirdconsulting.com.ar/
   ▲               ▲
   │ @ovenbird/node│ @ovenbird/react (Embed Token efímero + SSE)
   ▼               ▼
[ Backend NestJS ] ──► [ Frontend Next.js ]
  (3) SDK Backend        (4) SDK Frontend
```

La plataforma se compone de **4 herramientas principales** + el **contrato BLE v1**:

1. **Portal Web de Ovenbird Cloud** (`https://iotplatform.ovenbirdconsulting.com.ar/`): consola de administración de proyectos, credenciales, orígenes permitidos (CORS) y dispositivos.
2. **App Móvil *Ovenbird Smart***: escanea la Unidad ESP32 por Bluetooth Low Energy (BLE), la vincula con un código de emparejamiento, sube telemetría (`LOCATION` / `STATUS`) a la nube y baja comandos (`COMMAND` → `ACK`).
3. **SDK Backend `@ovenbird/node`**: cliente oficial para Node.js 20+ y NestJS. Es el único componente autorizado a usar `clientSecret`.
4. **SDK Frontend `@ovenbird/react`**: componentes y hooks React 18 (mapas Leaflet/OSM, badges online, batería, SSE en vivo) autenticados mediante **Embed Tokens efímeros**.

---

## 2. Portal Web (`https://iotplatform.ovenbirdconsulting.com.ar/`)

Es la consola administrativa de la cátedra donde cada grupo configura su proyecto integrador:

- **Credenciales de integrador (`OVENBIRD_CLIENT_ID` y `OVENBIRD_CLIENT_SECRET`):** identifican al backend del grupo contra la API de Ovenbird. El `clientSecret` **nunca** debe ir al frontend ni subirse a Git.
- **`allowedOrigins` (CORS para Embed Tokens):** lista de orígenes web autorizados a consumir la API de embebido desde el navegador (ej.: `http://localhost:3000` en desarrollo y la URL de Vercel en producción). Si el origen del frontend no figura acá, `<DeviceMap />` y el stream SSE serán bloqueados por CORS.
- **Catálogo de producto (`ob.lora.unit`):** define el esquema de *Data Points (DPs)* válidos que acepta la nube para la Unidad LoRa:
  - **Telemetría (dispositivo → nube):** `location` (`{ lat, lon, hdop, fix }`), `battery_pct`, `link_rssi_dbm`, `link_snr_db`, `collar_online`, `seq`, `age_s`.
  - **Comandos (nube → dispositivo):** `report_interval_s` (intervalo de reporte en segundos) y `find_me` (duración en segundos del aviso sonoro/luminoso).
- **Panel de dispositivos:** muestra los dispositivos emparejados al proyecto (`deviceId`, `uid`, tipo de conexión `'ble-bridge'` o `'mqtt'`, estado `online`/`offline`, `lastSeenAt` y últimos DPs reportados).

---

## 3. App Móvil *Ovenbird Smart* y Perfil BLE v1 (`ob.lora.unit`)

La app del celular cumple el rol de **puente (`ble-bridge`)** porque el ESP32 del usuario no requiere Wi-Fi ni credenciales TLS embebidas:

### 3.1. Flujo de emparejamiento
1. El usuario pide en la web un **código de emparejamiento** (el backend llama a `ovenbird.pairing.createCode()` y recibe un código válido por ~10 minutos).
2. En la app *Ovenbird Smart*, el usuario toca **Agregar accesorio / Vincular**, ingresa el código y busca dispositivos BLE.
3. La app filtra anuncios BLE que publiciten el **UUID de Servicio Ovenbird** (`6f76656e-6269-7264-0001-000000000000`) y nombre `OB-XXXX` (últimos 4 dígitos hex de la MAC Bluetooth del ESP32).
4. Al conectarse, la app lee la identidad del dispositivo (`PRODUCT_ID`, `DEVICE_UID`, `PROTO_VERSION`, `FW_VERSION`), lo registra en Ovenbird Cloud bajo el proyecto del código y queda suscripta a notificaciones (`LOCATION`, `STATUS`, `ACK`) mientras escribe comandos en `COMMAND`.

> **Nota sobre dispositivo virtual (`OB-EE10`) vs ESP32 físico (`OB-XXXX`):** algunas compilaciones de prueba de *Ovenbird Smart* incluyen un dispositivo simulado interno (como `OB-EE10`) para testear la integración Cloud/Backend/Frontend sin necesidad de tener hardware físico cerca. Con un ESP32 real ejecutando `ACTIVAR_BLE 1`, el dispositivo publicita como `OB-XXXX` (verificable con **nRF Connect**) exponiendo el servicio y las 8 características GATT exactas.

### 3.2. Mapa GATT del Perfil BLE v1 (`firmware/unidad_esp32/ble_profile.h`)

| Característica | UUID | Dirección / Uso | Contenido |
| --- | --- | --- | --- |
| **Service** | `6f76656e-6269-7264-0001-000000000000` | Servicio primario | Contenedor GATT (mínimo 30 handles en ESP32) |
| `PRODUCT_ID` | `6f76656e-6269-7264-0002-000000000000` | Read | `"ob.lora.unit"` |
| `DEVICE_UID` | `6f76656e-6269-7264-0003-000000000000` | Read | Identificador único derivado de la MAC del ESP32 |
| `PROTO_VERSION` | `6f76656e-6269-7264-0004-000000000000` | Read | `"1"` (Perfil BLE v1) |
| `FW_VERSION` | `6f76656e-6269-7264-0005-000000000000` | Read | Versión de firmware de la unidad |
| `LOCATION` | `6f76656e-6269-7264-0010-000000000000` | Read / Notify | Struct `ob_location_t` (16 bytes packed): `lat_e7`, `lon_e7`, `hdop_x100`, `fix` (`0/2/3`), `reserved`, `ts` |
| `STATUS` | `6f76656e-6269-7264-0011-000000000000` | Read / Notify | Struct `ob_status_t` (8 bytes packed): `battery_pct`, `link_rssi_dbm`, `link_snr_db`, `flags` (bit 0 = `collar_online`), `seq`, `age_s` |
| `COMMAND` | `6f76656e-6269-7264-0020-000000000000` | Write | Struct `ob_command_t` (5 bytes packed): `cmd_id`, `opcode` (`1 = FIND_ME`, `2 = SET_INTERVAL`), `arg` (segundos) |
| `ACK` | `6f76656e-6269-7264-0021-000000000000` | Notify | Struct `ob_ack_t` (3 bytes packed): `cmd_id`, `result` (`0=ok`, `1=ocupado`, `2=no soportado`, `3=sin respuesta`) |

---

## 4. SDK Backend: `@ovenbird/node`

Paquete oficial distribuido como tarball local (`backend/vendor/ovenbird-node-1.0.0.tgz`), compatible con Node 20+ (ESM y CJS, basado en `fetch` nativo).

### 4.1. Configuración en NestJS
Se integra mediante `OvenbirdModule.forRootAsync` (en `backend/src/ovenbird/ovenbird.module.ts`) y se inyecta en cualquier servicio como `OvenbirdService`:

```ts
OvenbirdModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    baseUrl: config.get<string>('OVENBIRD_URL') ?? 'https://iotplatform.ovenbirdconsulting.com.ar',
    clientId: config.get<string>('OVENBIRD_CLIENT_ID') ?? '',
    clientSecret: config.get<string>('OVENBIRD_CLIENT_SECRET') ?? '',
  }),
});
```

### 4.2. Recursos y métodos disponibles en `OvenbirdService`

| Recurso | Métodos principales | Para qué sirve |
| --- | --- | --- |
| `pairing` | `createCode({ label? })` | Genera un código temporal (`{ code, expiresAt }`) para vincular un ESP32 desde la app *Ovenbird Smart*. |
| `devices` | `list({ limit?, cursor? })`, `get(id)`, `update(id, patch)`, `remove(id)`, `status(id)`, `history(id, query)` | Consulta dispositivos vinculados al proyecto, su estado en vivo (`online`, `lastSeenAt`, `dps`) y el historial temporal de cada DP. |
| `commands` | `send(deviceId, { dps, ttlS? })`, `get(commandId)`, `waitForAck(commandId, { timeoutMs?, pollMs? })` | Envía comandos al collar (ej.: `{ report_interval_s: 5, find_me: 5 }`) y permite esperar confirmación (`pending → sent → acked / failed / expired`). |
| `events` | `subscribe({ types?, deviceId?, onEvent, onError })` | Abre una suscripción **SSE (Server-Sent Events)** persistente con reconexión automática y `Last-Event-ID`. Emite `device.report`, `device.online`, `device.offline` y `command.updated`. |
| `embed` | `createToken({ deviceIds, ttlS? })` | Emite un **Embed Token efímero** de solo lectura, restringido exclusivamente a los `deviceIds` indicados, para que el navegador del usuario se conecte directo a Ovenbird sin conocer el `clientSecret`. |

### 4.3. Resiliencia y jerarquía de errores del SDK
El SDK maneja internamente la autenticación OAuth/token del integrador y reintentos automáticos:
- **`401` (`OvenbirdAuthError`):** renueva el access token una vez y reintenta automáticamente.
- **`429` (`OvenbirdRateLimitError`):** respeta el header `Retry-After` (`retryAfterMs`) y reintenta con backoff + jitter (por defecto `retries: 2`).
- **`5xx` y errores de red:** reintenta con espera y jitter.
- **`404` (`OvenbirdNotFoundError`) y `422` (`OvenbirdValidationError`):** no se reintentan (error de recurso inexistente o DP inválido para el producto).
- En nuestro backend, `backend/src/ovenbird/ovenbird-error.mapper.ts` traduce estas excepciones a errores HTTP RFC 9457 limpios (`502`, `503`, `429`, `404`, `422`).

---

## 5. SDK Frontend: `@ovenbird/react`

Paquete oficial para React 18 / Next.js (`frontend/vendor/ovenbird-react-1.0.0.tgz`) con hoja de estilos propia (`@ovenbird/react/style.css`, clases con prefijo `ob-` y variables CSS).

### 5.1. Modelo de seguridad (`OvenbirdProvider`)
El frontend **nunca** guarda secretos de Ovenbird. En su lugar, `<OvenbirdProvider baseUrl={...} getToken={...}>` solicita un **Embed Token** al backend del grupo cuando lo necesita y lo renueva automáticamente si vence o recibe un `401`:

```tsx
<OvenbirdProvider
  baseUrl={process.env.NEXT_PUBLIC_OVENBIRD_URL!}
  getToken={async () => {
    const res = await devicesApi.createEmbedToken({ petId, deviceId, deviceIds: [deviceId], ttlS: 900 });
    return res.token;
  }}
>
  <DeviceMap deviceIds={[deviceId]} followDeviceId={deviceId} height={340} />
</OvenbirdProvider>
```

### 5.2. Componentes y Hooks disponibles

| Tipo | Nombre | Función |
| --- | --- | --- |
| **Provider** | `OvenbirdProvider` | Provee el `EmbedClient` y maneja el ciclo de vida del embed token. |
| **Mapa** | `DeviceMap` | Mapa interactivo basado en **Leaflet + OpenStreetMap** (importado dinámicamente en cliente). Acepta `deviceIds`, `followDeviceId`, `showTrail`, `trailMinutes`, `height`, `zones`, `onMarkerClick` y `renderPopup`. Omite posiciones sin fix (`fix = none`). |
| **UI** | `OnlineBadge` | Muestra indicador visual de conectividad (`online` / `offline` y `lastSeenAt`). |
| **UI** | `BatteryIndicator` | Muestra el porcentaje de batería (`pct`) del collar. |
| **UI** | `ProximityGauge` | Indicador visual de zona/distancia (`zone`, `distanceM`). |
| **UI** | `DeviceCard` | Tarjeta resumen lista para usar de un dispositivo y su estado. |
| **Hook** | `useDeviceStatus(deviceId)` | Abre un stream **SSE** contra `/v1/embed/stream` y devuelve `{ status, online, loading, error }` en tiempo real. |
| **Hook** | `useDevices()` | Devuelve los dispositivos autorizados en el embed token actual. |
| **Hook** | `useDeviceHistory(deviceId, query)` | Consulta la serie histórica de un DP (`dp`, `from`, `to`, `everyS`). |

### 5.3. Consideraciones clave en Next.js 15
- **Sin SSR para Leaflet:** `OvenbirdPetMap` y `OvenbirdPetsOverviewMap` se cargan con `next/dynamic(..., { ssr: false })` para evitar referencias a `window` en el servidor.
- **Transpilación:** `frontend/next.config.ts` incluye `transpilePackages: ['@ovenbird/react']` y `reactStrictMode: false` para prevenir el doble montaje de contenedores Leaflet en desarrollo.

---

## 6. Cómo interactúan todas las herramientas en los flujos del TP (Grupo 7)

### Flujo A — Emparejamiento de un collar
1. El usuario abre **Vincular collar** en el frontend (`DevicePairingModal.tsx`).
2. El frontend llama a `POST /api/v1/devices/pairing-code` → el backend pide `ovenbird.pairing.createCode()` y guarda la ventana de 10 minutos en SQLite.
3. El usuario ingresa ese código en la app **Ovenbird Smart** y selecciona su ESP32 (`OB-XXXX` o virtual `OB-EE10`).
4. El frontend consulta `GET /api/v1/devices` → el backend llama a `ovenbird.devices.list()`, filtra los dispositivos disponibles para ese usuario y permite vincularlo a la mascota (`PUT /api/v1/pets/:petId/device`).

### Flujo B — Mapa y telemetría en tiempo real
1. Al abrir el dashboard o `/pets/[petId]`, `OvenbirdProvider` ejecuta `getToken()`.
2. Nuestro backend verifica que la mascota pertenezca al usuario autenticado y llama a `ovenbird.embed.createToken({ deviceIds: [pet.deviceId], ttlS: 900 })`.
3. El navegador abre el stream SSE directo contra `https://iotplatform.ovenbirdconsulting.com.ar/v1/embed/stream` usando ese token efímero; `<DeviceMap />`, `<OnlineBadge />` y `<BatteryIndicator />` se actualizan solos cuando el collar reporta.

### Flujo C — Variante *Mascota Perdida* (`lost-pet`)
1. **Declarar pérdida (`POST /api/v1/pets/:petId/lost`):**
   - El backend genera un `publicToken`, marca la mascota como perdida y envía `ovenbird.commands.send(deviceId, { dps: { report_interval_s: 5, find_me: 5 } })`.
   - Ovenbird Cloud baja el comando por la app móvil → BLE `COMMAND` → ESP32 → LoRa/RadioSim → Collar Nano (acelera reportes a 5 s y activa buzzer/LED 5 s).
2. **Reconexión automática (fuera de rango):**
   - `LostPetReconnectListener` mantiene abierto `ovenbird.events.subscribe({ types: ['device.online'] })`.
   - Si el collar estaba offline al declarar la pérdida y luego vuelve a rango, el backend detecta `device.online` por SSE y reenvía automáticamente `{ report_interval_s: 5, find_me: 5 }`.
3. **Vista pública sin cuenta (`/lost/[token]`):**
   - El backend consulta `ovenbird.devices.status(deviceId)` y genera un embed token efímero de 300 s (`ovenbird.embed.createToken`) para mostrar el mapa en vivo a cualquier rescatista sin exponer el `clientSecret` ni pedir login.
4. **Mascota encontrada (`DELETE /api/v1/pets/:petId/lost`):**
   - Revoca el enlace público (pasa a devolver `404`) y envía `{ report_interval_s: 60 }` para volver al consumo normal del collar.

---

## 7. Referencia rápida en este repositorio

| Pieza de Ovenbird | Archivos donde está integrada en el TP |
| --- | --- |
| Configuración `@ovenbird/node` | `backend/src/ovenbird/ovenbird.module.ts`, `backend/src/ovenbird/ovenbird-error.mapper.ts` |
| Pairing, listado y Embed Tokens | `backend/src/devices/devices.service.ts`, `backend/src/devices/devices.controller.ts` |
| Comandos (`5s` / `60s` / `find_me`) y Embed público | `backend/src/lost-pet/lost-pet.service.ts` |
| Suscripción SSE (`device.online`) | `backend/src/lost-pet/lost-pet-reconnect.listener.ts` |
| Mapas y telemetría `@ovenbird/react` | `frontend/src/components/OvenbirdPetMap.tsx`, `frontend/src/components/OvenbirdPetsOverviewMap.tsx` |
| Perfil BLE v1 (`ob.lora.unit`) | `firmware/unidad_esp32/ble_profile.h`, `firmware/unidad_esp32/unidad_esp32.ino` |
