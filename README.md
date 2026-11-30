# TP Final — Sistema IoT de Seguimiento de Mascotas

**Grupo 7** — Frickmann  
**Variante asignada (`variants`):** `lost-pet` (Mascota perdida)  
**Hardware:** Arduino Nano v3 (`collar_nano`) + ESP32 / Wemos D1 R32 (`unidad_esp32`) + LoRa SX1278 433.175 MHz / `RadioSim`  
**Plataforma Cloud:** Ovenbird IoT Cloud (`ob.lora.unit`) con Perfil BLE v1, `@ovenbird/node` y `@ovenbird/react`

---

## 1. De qué trata nuestra variante (`lost-pet`)

Sobre el flujo base obligatorio (cuentas de usuario, CRUD de mascotas, emparejamiento con código de 10 minutos, vínculo mascota-collar y mapa en vivo con estado de conexión y batería), implementamos el modo **Mascota Perdida** pensando también en qué pasa si el collar queda fuera del alcance LoRa del dueño:

1. **Declarar mascota perdida (`POST /api/v1/pets/:petId/lost`):**
   - Pasa la mascota a `isLost = true` y genera un enlace público (`/lost/{token}`) con un token aleatorio de 192 bits (`randomBytes(24).toString('hex')`, 48 caracteres hex). Este enlace **no tiene vencimiento automático por reloj**: permanece activo mientras dure la búsqueda hasta que el dueño marca la mascota como encontrada.
   - Acepta `{ shareContactPhone?: boolean }` (por defecto `true`) para que el dueño elija si desea mostrar o no su teléfono en la vista pública.
   - Manda a Ovenbird `{ report_interval_s: 5, find_me: 5 }` (que baja por la app y BLE a la Unidad ESP32 y de ahí por LoRa al Collar) para pasar el reporte de 60 s a 5 s y activar el buzzer/LED del collar.
2. **Vista pública sin cuenta (`/lost/{token}` y `GET /api/v1/public/lost-pet/:token`):**
   - Cualquiera que reciba el link (vecinos, redes sociales, etc.) puede ver la foto, los datos básicos de la mascota, el teléfono del dueño (solo si `shareContactPhone` está habilitado) y el mapa en vivo sin loguearse.
   - Hay que distinguir dos ciclos de vida: el **enlace público (`publicToken`)** dura lo que dure el incidente (hasta `markFound()`), mientras que el **`embedToken` de Ovenbird** emitido en cada consulta tiene un **TTL automático de 300 s** (5 minutos, solo lectura y acotado a ese `deviceId`).
3. **Avistamientos colaborativos y reconexión fuera de rango:**
   - Si el collar está sin señal o lejos de la Unidad del dueño, cualquier persona desde el enlace público puede cargar un avistamiento con su GPS del celular (`POST /api/v1/public/lost-pet/:token/sightings`). El teléfono de quien avisa se guarda pero solo se le muestra al dueño autenticado, nunca en la página pública.
   - El endpoint público de avistamientos está protegido con rate limit por IP (máx. 5 envíos cada 10 minutos), bloqueo de duplicados en la misma ubicación dentro de 60 s y un tope de 100 avistamientos por reporte activo.
   - Además, el backend escucha eventos `device.online` de Ovenbird por SSE (`LostPetReconnectListener`). Si el collar estaba desconectado al declarar la pérdida y vuelve a entrar en rango, se le reenvía automáticamente el comando de `5 s + find_me` (y también hay un botón manual para reenviarlo).
4. **Mascota encontrada (`DELETE /api/v1/pets/:petId/lost`):**
   - Revoca el enlace público en el acto (`revokedAt != null`, por lo que `GET`/`POST` públicos pasan a responder `404` y no se emiten nuevos `embedToken`) y manda `{ report_interval_s: 60 }` para volver al intervalo normal y cuidar la batería del collar.

---

## 2. Arquitectura del sistema

```text
[ Collar: Arduino Nano v3 + TinyGPS++ + Buzzer/LED ]
             │  LoRa 433.175 MHz (SF7, BW 125 kHz, CR 4/5, SyncWord 0x12, 14 dBm)
             │  o RadioSim por Serial 115200 8N1 (trama AA 55 + CRC-16/CCITT-FALSE)
             ▼
[ Unidad del Usuario: ESP32 + Buzzer/LED ]
             │  BLE GATT — Perfil Ovenbird v1 (ob.lora.unit, nombre OB-XXXX)
             ▼
[ App Móvil Ovenbird Smart ]
             │  HTTPS / WebSockets
             ▼
[ Ovenbird IoT Cloud ]
      ▲                 ▲
      │ @ovenbird/node  │ @ovenbird/react (Embed Token efímero + SSE)
      ▼                 ▼
[ Backend NestJS ] ◄──► [ Frontend Next.js ]
      │
      ▼
[ SQLite (TypeORM) ]
```

---

## 3. Enlaces de Wokwi (simulación pública sin credenciales)

- **Collar (Arduino Nano v3):** [`firmware/collar_nano/collar_nano.ino`](./firmware/collar_nano/collar_nano.ino) — https://wokwi.com/projects/481957436477746177
- **Unidad del Usuario (ESP32 + `ble_profile.h`):** [`firmware/unidad_esp32/unidad_esp32.ino`](./firmware/unidad_esp32/unidad_esp32.ino) — https://wokwi.com/projects/481958105691637761

Los proyectos públicos de Wokwi corren con valores de prueba (`DEV_ID = 0x0701`, `MODO_SIMULACION = 1`, `ACTIVAR_BLE = 0`) y no tienen ninguna clave ni credencial real. Como Wokwi no emula Bluetooth, la parte de BLE se validó directamente en un ESP32 físico con **nRF Connect** y con el simulador de collar por puerto serie (`firmware/simular_collar_esp32.cmd`).

---

## 4. Cómo levantar y probar cada componente

### A. Firmware (`firmware/collar_nano` y `firmware/unidad_esp32`)

Estructura del firmware (sketches autocontenidos para Arduino IDE y Wokwi):

```text
firmware/
├── collar_nano/               # Arduino Nano v3 (Collar de la Mascota)
│   ├── collar_nano.ino        # Protocolo AA 55/CRC-16, capa Radio, NMEA + TinyGPS++, Watchdog
│   ├── libraries.txt          # Dependencias para Wokwi (TinyGPSPlus, LoRa)
│   └── diagram.json           # Buzzer en D8, LED en D7
├── unidad_esp32/              # ESP32 (Unidad del Usuario / Gateway BLE)
│   ├── unidad_esp32.ino       # Protocolo AA 55/CRC-16, capa Radio, cola >= 4, BLE v1, Watchdog
│   ├── ble_profile.h          # Perfil GATT oficial Ovenbird v1 (ob.lora.unit)
│   ├── ble-test-vectors.json  # Vectores oficiales de prueba BLE
│   ├── test_vectors_runner.js # Verificador Node.js de los vectores BLE
│   ├── libraries.txt          # Dependencias para Wokwi (LoRa)
│   └── diagram.json           # LED en D2, Buzzer en D25
└── SIMULACION_GUIA.md         # Guía de compilación, pruebas en Wokwi y vectores CRC-16
```

Ambos sketches encapsulan el transporte detrás de la interfaz `Radio`, seleccionable con `#define MODO_SIMULACION` al inicio de cada `.ino`:
- **`MODO_SIMULACION = 1` (`RadioSim`):** envía y recibe **bytes crudos** de la trama binaria a `115200 bps, 8N1` (sin encabezados texto ni JSON) con re-sincronización `AA 55` / `CRC-16/CCITT-FALSE`.
- **`MODO_SIMULACION = 0` (`RadioLoRa`):** configura el módulo SX1278 en `433.175 MHz`, `BW 125 kHz`, `SF7`, `CR 4/5`, `SyncWord 0x12`, `14 dBm`, preámbulo `8` y `LoRa.enableCrc()`. En la Unidad ESP32, activar `#define ACTIVAR_BLE 1` para levantar el servidor GATT `ob.lora.unit` hacia **Ovenbird Smart**.

1. **En Wokwi (simulación):**
   - Collar: cargar `collar_nano.ino`, `diagram.json` y `libraries.txt`.
   - Unidad: cargar `unidad_esp32.ino`, `ble_profile.h`, `diagram.json` y `libraries.txt`.
   - Dejar `#define MODO_SIMULACION 1` en ambos y `#define ACTIVAR_BLE 0` en la Unidad.
2. **En ESP32 físico (validación BLE):**
   - Abrir `firmware/unidad_esp32/unidad_esp32.ino` en Arduino IDE (manteniendo `ble_profile.h` en la misma carpeta).
   - Cambiar `#define ACTIVAR_BLE 1` (y seleccionar *Partition Scheme: Huge APP* o *Minimal SPIFFS* porque la librería BLE excede el esquema por defecto).
   - Si no tenés el Nano + LoRa físico conectado todavía, podés dejar `MODO_SIMULACION 1` y correr `firmware/simular_collar_esp32.cmd` desde la PC para inyectar tramas binarias reales por USB mientras ves el ESP32 publicitar como `OB-XXXX` en BLE.
   - Con ambos módulos SX1278 conectados, poner `#define MODO_SIMULACION 0` en los dos `.ino`.
3. **Vectores de prueba del Perfil BLE v1:**
   ```bash
   node firmware/unidad_esp32/test_vectors_runner.js
   ```
   *(Verifica los 6 casos oficiales de `firmware/unidad_esp32/ble-test-vectors.json`).*

### B. Backend (`backend/`)

Requiere **Node.js 20+** (probado en Node 22/24) y **npm 10+**. La base SQLite se crea sola en `DB_PATH` al iniciar.

1. Crear el archivo `.env` a partir de la plantilla:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Completar `OVENBIRD_CLIENT_ID`, `OVENBIRD_CLIENT_SECRET` y un `JWT_SECRET` de al menos 32 caracteres.
2. Instalar dependencias (incluye el SDK local `@ovenbird/node` en `backend/vendor/ovenbird-node-1.0.0.tgz`) y levantar en desarrollo o producción:
   ```bash
   cd backend
   npm install --legacy-peer-deps

   # Desarrollo (watch)
   npm run start:dev

   # Producción
   npm run build
   npm run start:prod
   ```
   *(El flag `--legacy-peer-deps` o el archivo `backend/.npmrc` es solo porque el proyecto usa NestJS 12 y el tarball `@ovenbird/node` declara `peerOptional` para Nest 10).*
3. Endpoints disponibles:
   - API REST: `http://localhost:3001/api/v1`
   - Swagger UI: `http://localhost:3001/api/docs` (JSON en `/api/docs-json`)
4. Correr tests automatizados (con dobles —stubs y mocks— del SDK de Ovenbird y repositorios, y SQLite `:memory:` para E2E):
   ```bash
   npm test          # 6 suites unitarias (43 tests)
   npm run test:e2e  # flujo completo HTTP con Supertest
   ```
   Cobertura de las suites unitarias:
   - `AuthService` y `SqliteRefreshTokenStore` (registro, hash `scrypt`, login, rechazo 401/409, rotación y detección de reuso de refresh tokens).
   - `PetsService` (paginación `{ data, meta }`, aislamiento por usuario, vinculación de dispositivo y revocación de reportes al eliminar).
   - `DevicesService` (códigos de emparejamiento, filtrado estricto por ventana activa, emisión de `embed-token`).
   - `LostPetService` (declarar pérdida con `report_interval_s: 5` y `find_me: 5`, enlace público, privacidad `shareContactPhone`, tope y anti-duplicados de avistamientos, revocación y vuelta a `60s`).
   - `RateLimitGuard` (ventana deslizante por IP / `X-Forwarded-For` y header `Retry-After`).

### C. Frontend (`frontend/`)

1. Crear el archivo `.env.local` a partir de la plantilla:
   ```bash
   cp frontend/.env.example frontend/.env.local
   ```
2. Instalar y ejecutar:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Abrir `http://localhost:3000`. Para que el mapa embebido de Ovenbird cargue sin errores de CORS, `http://localhost:3000` (o la URL desplegada en Vercel) tiene que estar cargado en `allowedOrigins` dentro del proyecto en Ovenbird Cloud.

---

## 5. Variables de entorno

Las credenciales reales se entregan al docente por separado y nunca se suben al repositorio.

- **Backend ([`backend/.env.example`](./backend/.env.example)):**
  - `PORT`: puerto HTTP (por defecto `3001`).
  - `DB_PATH`: ruta del archivo SQLite (por defecto `./data/dev.sqlite`).
  - `DB_SYNCHRONIZE`: sincronización automática de entidades TypeORM (`true` en dev).
  - `JWT_SECRET`: clave para firmar access tokens HS256 (obligatoria y mínimo 32 caracteres en `NODE_ENV=production`).
  - `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`: configuración de sesión JWT.
  - `OVENBIRD_URL`, `OVENBIRD_CLIENT_ID`, `OVENBIRD_CLIENT_SECRET`: conexión al tenant del grupo en Ovenbird Cloud.
  - `PUBLIC_APP_URL`: URL base del frontend para armar el enlace de mascota perdida.
- **Frontend ([`frontend/.env.example`](./frontend/.env.example)):**
  - `NEXT_PUBLIC_API_URL`: URL base del backend (`/api/v1`). Se puede cambiar directamente a la URL del backend de otro grupo para probar interoperabilidad.
  - `NEXT_PUBLIC_OVENBIRD_URL`: URL pública de Ovenbird Cloud (`https://iotplatform.ovenbirdconsulting.com.ar`). No lleva ningún secreto.

---

## 6. Decisiones de diseño y trade-offs principales

- **SQLite con TypeORM:** elegimos SQLite en lugar de levantar PostgreSQL aparte porque permite reproducir todo el backend en segundos con cero configuración extra y usar `:memory:` en los tests E2E. Como accedemos por repositorios TypeORM, migrar a Postgres solo cambia el driver en `AppModule`.
- **JWT en `localStorage` + `Authorization: Bearer` (sin `middleware.ts` con cookies):** evaluamos proteger rutas con cookies HttpOnly y `middleware.ts` de Next.js, pero el contrato acordado entre grupos trabaja con `Authorization: Bearer` y frontends/backends en distintos dominios. Priorizamos que la interoperabilidad cross-group funcione sin fricción y mitigamos riesgo manteniendo access tokens cortos (`15m`), rotación de refresh tokens con detección de reuso persistida en SQLite y cero secretos de Ovenbird en el cliente.
- **Avistamientos públicos en la web en vez de HTTPS desde el ESP32:** en lugar de sumar Wi-Fi + TLS dentro del ESP32 para retransmitir tramas ajenas (que dispararía el consumo de RAM, Flash y batería, además de salirse del Perfil BLE v1 cerrado), resolvimos la ayuda comunitaria cuando el collar está fuera de rango con el formulario GPS en `/lost/[token]` y el listener SSE `device.online` en el backend.
- **Temporalidad del enlace público vs. `embedToken` de Ovenbird:** el término "enlace temporal" en nuestra variante refiere al **ciclo de vida del incidente de pérdida**, no a un vencimiento automático por reloj. Una búsqueda real puede extenderse horas o días, por lo que `publicToken` (`randomBytes(24).toString('hex')`) no caduca solo en medio de la búsqueda y se revoca explícitamente al ejecutar `markFound()` (`DELETE /api/v1/pets/:petId/lost`). En contraste, la credencial que da acceso al mapa en vivo de Ovenbird (`embedToken`) sí vence automáticamente a los **300 s**, acotando la ventana de exposición ante cada consulta pública.
- **Arquitectura de 3 capas en el frontend:** separamos las llamadas HTTP en `src/lib/` (`api-client.ts` y `endpoints.ts`), el estado servidor/caché en `src/hooks/` usando **TanStack Query** (`useQuery`/`useMutation`), y la UI en `src/app/` y `src/components/`, con los formularios validados con **Formik + Zod** (`src/lib/schemas.ts`) y los Contexts (`Auth`, `Capabilities`, `Toast`) memoizados con `useMemo`/`useCallback`.

---

## 7. Cómo cumplimos los Requisitos No Funcionales

### Robustez y disponibilidad
- **Recuperación:** ambos microcontroladores tienen Watchdog hardware activo (`<avr/wdt.h>` con `WDTO_8S` y `wdt_disable()` al arrancar en el Nano; `esp_task_wdt` de 8 s en el ESP32). La Unidad reintenta comandos hasta 3 veces con el mismo `CMD_ID`, el SDK `@ovenbird/node` reintenta ante errores 5xx/429/red y reconecta el SSE con `Last-Event-ID`, y los refresh tokens persisten en SQLite ante reinicios del backend.
- **Estado seguro:** pines de LED y buzzer inicializados en `LOW` desde el arranque; en `FIND_ME`, el collar apaga localmente el aviso al cumplirse los `N` segundos sin depender de recibir otra orden; parámetros fuera de rango se rechazan con `ACK INVALID_PARAM`; al marcar encontrada la mascota el link público se revoca de inmediato.
- **Estabilidad:** en el firmware no usamos `String` dinámico ni `delay()` dentro de `loop()`. Todo corre con buffers estáticos (`uint8_t[]`/`char[]`) y temporización no bloqueante por `millis()`. En el Nano armamos las sentencias NMEA simuladas con enteros sin `snprintf` para cuidar los 2 KB de RAM.

### Confiabilidad de los datos
- **Integridad:** cada trama binaria entre Collar y Unidad pasa por una validación estricta de 7 pasos (`SYNC 0xAA 0x55`, `VER = 0x01`, `LEN` entre 12 y 64, `DEV_ID`, tipo válido y verificación `CRC-16/CCITT-FALSE`), descartando cualquier paquete corrupto o ajeno sin afectar el estado.
- **Trazabilidad:** las tramas llevan un `SEQ` de 16 bits. La Unidad mantiene un historial circular de los últimos 4 `SEQ` válidos para descartar duplicados (reiniciándolo solo si llega `REINICIO=1`) y reporta `seq` y `age_s` hacia Ovenbird.
- **Tolerancia a fallas de enlace:** usamos el criterio acordado `T_offline = max(2 × I + 30 s, 60 s)`. Si el collar deja de reportar, la Unidad dispara aviso local y actualiza `collar_online = 0`; en la web se muestra siempre con `<OnlineBadge />` y última vez visto. Los comandos en `LostPetService` son *best-effort* (informan `collarCommandSent` y se reenvían solos cuando vuelve `device.online`).

### Seguridad
- **Secretos:** `OVENBIRD_CLIENT_SECRET` vive únicamente en el backend; el frontend solo recibe embed tokens efímeros emitidos por nuestro servidor. En `NODE_ENV=production`, el backend exige `JWT_SECRET` (mínimo 32 caracteres) y corta el arranque si falta. Ningún `.env` real está trackeado en git.
- **Entradas no confiables:** en el backend todos los bodies y queries pasan por `ValidationPipe` con `class-validator` (`whitelist: true`, `transform: true`); los endpoints públicos de mascota perdida cuentan además con rate limiting por IP (`RateLimitGuard`), bloqueo de avistamientos duplicados en 60 s y tope de 100 registros por reporte; en el frontend los formularios validan con esquemas Zod; en el firmware toda entrada LoRa/UART y BLE se valida por longitud, rango y CRC.
- **Acceso:** guard global de `@nestjs/authentication` con rutas públicas marcadas explícitamente (`@Public()`). Cada operación sobre mascotas verifica `ownerId` en el servidor (una mascota ajena devuelve `404 PET_NOT_FOUND` para no filtrar existencia) y los embed tokens solo incluyen dispositivos que pertenecen al usuario autenticado.
- **Identidad de los dispositivos:** cada ESP32 deriva su `DEVICE_UID` y nombre BLE `OB-XXXX` de su propia dirección MAC Bluetooth, cada collar tiene su `DEV_ID = (grupo << 8) | collar`, y cada grupo opera en su tenant aislado de Ovenbird.
- **Protección de la información:** las contraseñas se almacenan hasheadas con `scrypt` y salt aleatorio (`PasswordHasher`), los refresh tokens rotan en cada uso con detección de reuso en `SqliteRefreshTokenStore`, el dueño puede elegir si publica o no su teléfono (`shareContactPhone`, `true` por defecto), el contacto de vecinos que reportan avistamientos se oculta en la vista pública, y en despliegue productivo el tráfico va sobre HTTPS.

### Mantenibilidad y calidad
- **Modularidad:** el backend está dividido por dominio (`auth`, `users`, `pets`, `devices`, `lost-pet`, `ovenbird`, `capabilities`) siguiendo `Controller → Service → Repository → DB`. El frontend separa `lib/`, `hooks/`, `context/`, `components/` y `app/`.
- **Independencia:** en firmware, el transporte está encapsulado detrás de la interfaz `Radio` (`RadioLoRa` / `RadioSim`) y el GPS detrás de `TinyGPS++`. En backend, Ovenbird se inyecta mediante `OvenbirdService`, lo que permite reemplazarlo por mocks en los tests sin depender de red.
- **Configurabilidad:** todos los parámetros de red, puertos, base de datos, JWT y Ovenbird salen de variables de entorno documentadas en `.env.example`; en el firmware los modos y pines están concentrados al inicio de cada `.ino`.
- **Verificabilidad:** el backend cuenta con 43 tests unitarios Jest en 6 suites (`auth`, `sqlite-refresh-token.store`, `pets`, `devices`, `lost-pet`, `rate-limit.guard`) y una suite E2E con Supertest (`backend/test/app.e2e-spec.ts`) que prueba el flujo completo desde registro hasta avistamiento, rate limit, privacidad y revocación. El perfil BLE se verifica con `test_vectors_runner.js` (6/6 PASS).
- **Manejo de errores:** filtro global `ProblemDetailsExceptionFilter` (RFC 9457) que nunca expone stack traces internos y traductor dedicado `ovenbird-error.mapper.ts` para convertir errores del SDK en respuestas HTTP coherentes (`404`, `422`, `429`, `502`/`503`). En el frontend se muestran estados de carga, banners de error y notificaciones toast claras.

### Interoperabilidad entre grupos
- **Intercambiabilidad y contratos acordados:** respetamos el contrato común de trama LoRa, el Perfil BLE v1 y la API `/api/v1` documentados en [`ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md`](./MD's%20usados/ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md) y en Swagger (`/api/docs`).
- **Compatibilidad de variantes:** nuestro backend expone `GET /api/v1/capabilities` con `variants: ["lost-pet"]` y usa `forbidNonWhitelisted: false` para no romperse si otro frontend manda campos extra. Del lado frontend, `CapabilitiesContext` oculta o degrada las acciones de `lost-pet` si se conecta a un backend que no tiene esa variante. En el firmware, los TLVs desconocidos se saltan usando su campo de longitud y los comandos no reconocidos devuelven `ACK UNSUPPORTED`.
- **Comprobación:** validamos nuestro backend en vivo contra la suite de interoperabilidad y el frontend del **Grupo 5 (*Huella*)** + Ovenbird Cloud real (**24/24 checks PASS, 0 WARN, 0 FAIL**), y dejamos una guía paso a paso en [`GUIA_CONEXION_OTROS_GRUPOS.md`](./MD's%20usados/GUIA_CONEXION_OTROS_GRUPOS.md) para cruzar componentes cambiando solo `NEXT_PUBLIC_API_URL`.

### Eficiencia, observabilidad y documentación
- **Eficiencia:** la trama de telemetría ocupa ~23 bytes en aire; en operación normal el collar reporta cada `60 s` (bajando a `5 s` únicamente mientras la mascota está declarada perdida) y abre una ventana RX corta tras cada transmisión en vez de mantener el receptor escuchando todo el tiempo.
- **Diagnóstico:** el backend incluye `LoggerMiddleware` para registrar método, ruta, código de estado y latencia sin imprimir tokens ni contraseñas; en hardware físico los logs por consola serie informan estados y errores sin datos sensibles (y en `MODO_SIMULACION 1` se silencian los prints de texto para no ensuciar el canal binario `RadioSim`).
- **Reproducibilidad:** cualquier integrante o evaluador puede clonar el repo, copiar los `.env.example`, instalar y levantar todo siguiendo la sección 4 de este README.

---

## 8. Documentación adicional del repositorio

- [`ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md`](./MD's%20usados/ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md): contrato maestro de las 3 interfaces (Collar ↔ Unidad, BLE v1 y API `/api/v1`).
- [`GUIA_CONEXION_OTROS_GRUPOS.md`](./MD's%20usados/GUIA_CONEXION_OTROS_GRUPOS.md): pasos para cruzar front/back con otros grupos y desplegar en Render + Vercel.
- [`MEJORAS_MASCOTA_PERDIDA.md`](./MD's%20usados/MEJORAS_MASCOTA_PERDIDA.md): detalle técnico de los avistamientos públicos y la reconexión SSE.
- [`GUIA_PLATAFORMA_OVENBIRD.md`](./MD's%20usados/GUIA_PLATAFORMA_OVENBIRD.md): funcionamiento de Ovenbird Cloud, app móvil y SDKs `@ovenbird/node` / `@ovenbird/react`.
- [`ANALISIS_RIESGOS_BUGS_Y_TRADEOFFS.md`](./MD's%20usados/ANALISIS_RIESGOS_BUGS_Y_TRADEOFFS.md): riesgos detectados, bugs resueltos y trade-offs asumidos.
- [`firmware/SIMULACION_GUIA.md`](./firmware/SIMULACION_GUIA.md): guía de simulación y pruebas de firmware.
