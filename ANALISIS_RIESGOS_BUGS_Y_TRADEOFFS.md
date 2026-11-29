# Análisis de Riesgos, Posibles Problemas, Bugs y Trade-offs del TP

Este documento resume los **problemas reales o potenciales** detectados en los componentes físicos, en las herramientas de la cátedra y en nuestro propio código, junto con los **trade-offs (compromisos de diseño)** que asumimos para priorizar y llegar bien al TP.

---

## 1. Posibles problemas con los componentes físicos (Hardware y Firmware)

| Componente / Área | Problema o riesgo | Impacto y qué tener en cuenta |
| --- | --- | --- |
| **Arduino Nano (`ATmega328P`, 2 KB RAM)** | Tiene muy poca memoria RAM. En [collar_nano.ino](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/firmware/collar_nano/collar_nano.ino) se usa `String` dinámico dentro del `loop()`. | Con el tiempo puede fragmentar el heap y colgar el microcontrolador (anti-patrón marcado en el PDF de IoT). Conviene pasarlo a buffers `char[]` fijos. |
| **Pin del LED en el Collar** | **Bug actual:** `collar_nano.ino` usa `PIN_LED = 13` (LED interno), mientras [collar_nano/diagram.json](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/firmware/collar_nano/diagram.json) conecta el LED rojo externo al pin `7`. | En la simulación de Wokwi el LED rojo externo no se enciende hasta alinear ambos al pin `7`. |
| **Falta de Watchdog** | Ni el Nano (`avr/wdt.h`) ni el ESP32 (`esp_task_wdt`) tienen Watchdog habilitado hoy. | Si el módulo LoRa (SPI) o el GPS traban el microcontrolador, el equipo no se reinicia solo. |
| **Capa `Radio` y GPS NMEA** | Hoy usa `#if MODO_SIMULACION` imprimiendo texto `[RADIO TX] ...` y lee coordenadas de un array fijo. | Para cumplir la consigna estricta e interoperar por `RadioSim` (`115200 8N1` bytes crudos) con otros grupos hay que separarlo en `RadioLoRa` / `RadioSim` y parsear sentencias NMEA (`TinyGPS++`). |
| **Faltantes de protocolo común en el Collar** | Aún no implementa `REQUEST_TELEMETRY (0x03)`, `ACK UNSUPPORTED (0x01)`, idempotencia por `CMD_ID` y acepta `0xFFFF` (broadcast no acordado). | Si se cruza con la Unidad de otro grupo que mande `0x03` o reintente comandos, podría ignorarlos o re-ejecutarlos. |
| **GPS u-blox NEO-6M en interiores** | En aulas o interiores tarda en obtener fix satelital (`fix: none`). | Ovenbird `DeviceMap` omite intencionalmente posiciones con `fix: none`, por lo que en el mapa no se verá el pin hasta tener señal (o usar ruta NMEA simulada). |
| **Módulo LoRa SX1278 (433 MHz) sin cifrado** | Por acuerdo KISS entre grupos, la trama binaria `AA 55` no lleva cifrado AES ni firma MIC. | Cualquiera en la misma frecuencia y `SyncWord 0x12` podría inyectar o leer tramas falsas si conociera el `DEV_ID` (mitigado parcialmente en la Unidad↔Nube por `bridgeToken`). |

---

## 2. Posibles problemas con las herramientas del profesor

| Herramienta | Limitación / Riesgo | Cómo afecta al TP |
| --- | --- | --- |
| **Wokwi (plan gratuito)** | 1) Los proyectos son **públicos**. 2) **No simula radio BLE ni LoRa RF**, ni consumo eléctrico real. | Nunca cargar claves reales en Wokwi. Además, el puente BLE con la app móvil *Ovenbird Smart* y la radio LoRa solo se pueden validar en **placas físicas reales**. |
| **Ovenbird `allowedOrigins` (máx. 10)** | `@ovenbird/react` valida el `Origin` del navegador contra la lista de orígenes del proyecto en Ovenbird. | Si otro grupo prueba su frontend contra nuestro backend desde un puerto/URL no cargado en nuestro Ovenbird, el login y CRUD andan pero **el mapa falla por CORS**. |
| **Dispositivo virtual de Ovenbird** | Límite de **1 por proyecto** y arranca con estado inicial fijo (sin movimiento GPS continuo ni simulación de cortes de enlace). | Sirve muy bien para validar API, tokens y mapa, pero no prueba tracking en movimiento ni reconexiones LoRa/BLE. |
| **Conflictos de peer dependencies de `@ovenbird/node`** | `@ovenbird/node` declara `peerOptional @nestjs/common@^10.0.0`, mientras `@nestjs/authentication` exige `@nestjs/common@^12.0.0`. | Obliga a instalar con `npm install --legacy-peer-deps` en el backend (en tiempo de ejecución funciona normal). |

---

## 3. Bugs o aspectos mejorables detectados en nuestra app (Backend y Frontend)

1. **Tokens en `localStorage` (`frontend/src/lib/api-client.ts`) — Riesgo XSS:**
   - Guardamos `accessToken` y `refreshToken` en `window.localStorage`.
   - **Problema:** si existiera cualquier vulnerabilidad XSS (inyección de script), un atacante podría leer ambos tokens (a diferencia de una cookie `HttpOnly`).
2. **`allowInMemoryStorage: true` en `@nestjs/authentication` (`backend/src/app.module.ts`):**
   - Los refresh tokens viven solo en memoria RAM del proceso Node.
   - **Problema:** cada vez que se reinicia el backend (`npm run start:dev`), todos los refresh tokens dejan de existir y los usuarios tienen que volver a iniciar sesión al vencer el `accessToken`. Tampoco escala a más de una instancia.
3. **`reactStrictMode: false` en `frontend/next.config.ts` por bug de Leaflet:**
   - **Bug observado:** con `StrictMode` activado, `@ovenbird/react` (`DeviceMap`) lanzaba `Cannot read properties of undefined (reading '_leaflet_pos')` al montar/desmontar dos veces en desarrollo.
   - **Contracara:** desactivar `reactStrictMode` resuelve el crash del mapa, pero oculta otros posibles errores de ciclo de vida en desarrollo.
4. **SQLite + `synchronize: true` (`backend/src/app.module.ts`):**
   - Ideal para desarrollo local sin Docker, pero `synchronize: true` en TypeORM modifica tablas automáticamente y **no es seguro en producción** (puede perder datos si cambia una columna; requiere migraciones).
5. **Ventana de 300 s en `embedToken` del link público (`/lost/[token]`):**
   - Cuando un tercero abre el enlace público, recibe un `embedToken` válido por 5 minutos para ver el mapa en vivo de Ovenbird.
   - **Detalle:** si el dueño marca la mascota como encontrada (`DELETE /pets/:petId/lost`), el endpoint `/public/lost-pet/:token` pasa a dar `404` en el acto, pero quien ya tenía la pestaña abierta con ese `embedToken` podría seguir viendo el mapa de solo lectura hasta que venzan esos 300 s restantes.
6. **Envío de comandos *best-effort* al collar (`LostPetService`):**
   - Si Ovenbird falla al enviar `report_interval_s: 5` y `find_me: 5`, [lost-pet.service.ts](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/backend/src/lost-pet/lost-pet.service.ts) loguea un warning pero igual marca la mascota como perdida y entrega el link público. Es útil para no bloquear al usuario, pero si el collar estaba caído la UI no advierte si la aceleración a 5 s falló.
7. **Swagger + `tsconfig.build.tsbuildinfo`:**
   - Si se ejecuta `npm run build` en `frontend/` mientras `npm run dev` está corriendo, se pisa `.next/` y rompe los chunks en caliente (hay que borrar `.next/` y reiniciar `dev`).

---

## 4. Trade-offs asumidos para el TP (Priorización en 2 semanas)

| Decisión tomada | Qué ganamos | Qué resignamos |
| --- | --- | --- |
| **SQLite + TypeORM (`synchronize: true`) en lugar de PostgreSQL + Docker + Migraciones** | Cero setup para cualquier compañero o grupo (`npm install` y `npm run start:dev`); fácil de migrar luego cambiando el driver de TypeORM. | Baja concurrencia de escritura y sin migraciones versionadas automáticas para producción. |
| **Tokens en `localStorage` + `Authorization: Bearer` en lugar de cookies `HttpOnly`** | Interoperabilidad inmediata entre frontends y backends en distintos puertos/dominios (`localhost:3000` ↔ `localhost:3001` o IP de otro grupo) sin trabas de `SameSite` / cookies cross-site. | Mayor exposición frente a XSS que una cookie `HttpOnly`. |
| **Refresh tokens en memoria (`allowInMemoryStorage: true`)** | Implementación directa de rotación y revocación de `@nestjs/authentication` (Clase 8) sin mantener tabla/Redis aparte. | Las sesiones de refresco se pierden al reiniciar el backend. |
| **`ValidationPipe({ whitelist: true, forbidNonWhitelisted: false })`** | Tolerancia total con frontends de otros grupos que envíen campos extra en el JSON sin devolver `400`. | No detecta errores de tipeo en campos opcionales desconocidos (simplemente los descarta). |
| **Alcance núcleo + `lost-pet` + tests unitarios Jest (sin extra AirTag ni E2E Supertest aún)** | Llegar sólidos con todas las funciones obligatorias, Swagger, RFC 9457, 19 tests unitarios y compatibilidad Front↔Back probada. | Falta cobertura E2E automática (levantar Nest + SQLite en tests) y funcionalidades extra opcionales. |
| **Trama LoRa binaria compacta sin cifrado ni MIC** | Interoperabilidad sencilla bit-a-bit entre 8 grupos y bajo consumo de RAM/aire en Arduino Nano. | Autenticidad criptográfica en el tramo LoRa (aceptado por alcance académico). |
