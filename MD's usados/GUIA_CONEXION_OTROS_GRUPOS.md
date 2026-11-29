# Guía Práctica: Cómo Conectarnos con Otros Grupos (Todos los Puntos de Interoperabilidad)

Esta guía explica **paso a paso** qué archivo tocar y qué comando ejecutar en cada punto de cruce para probar nuestro proyecto con el **Frontend**, **Backend**, **Collar** o **Unidad** de cualquier otro grupo.

---

## Punto 1: Usar NUESTRO Frontend con el Backend de OTRO grupo

El Frontend lee la URL del Backend desde una sola variable de entorno en `frontend/.env.local`.

### Pasos
1. Abrí [frontend/.env.local](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/frontend/.env.local).
2. Cambiá `NEXT_PUBLIC_API_URL` por la dirección del Backend del otro grupo (puede ser en la misma PC, en la red local o desplegada):
   ```env
   # Ejemplo en red local (IP de la compu del otro grupo):
   NEXT_PUBLIC_API_URL=http://192.168.1.50:3001/api/v1

   # Ejemplo si ambos corren en la misma PC (otro puerto):
   # NEXT_PUBLIC_API_URL=http://localhost:3002/api/v1

   # Ejemplo si está desplegado en internet:
   # NEXT_PUBLIC_API_URL=https://backend-grupo4.onrender.com/api/v1

   NEXT_PUBLIC_OVENBIRD_URL=https://iotplatform.ovenbirdconsulting.com.ar
   ```
3. **Reiniciá el Frontend** (`Ctrl + C` en la terminal de `frontend/` y volvé a correr):
   ```powershell
   cd frontend
   npm run dev
   ```
4. Abrí `http://localhost:3000` y registrate con un usuario nuevo en ese backend (las cuentas no se comparten entre backends distintos).

### Qué deberías observar
- **Botones de variantes:** nuestro Frontend consulta `GET /api/v1/capabilities`. Como el backend del otro grupo no tiene `"lost-pet"`, el bloque de **Mascota Perdida** se oculta automáticamente y la app funciona en modo base limpio.
- **Requisito del otro grupo para que cargue el mapa:** el dueño del otro Backend tiene que tener tu origen (`http://localhost:3000`) cargado en **Orígenes autorizados (`allowedOrigins`)** de su proyecto en Ovenbird. Si no lo agregó, el login y las mascotas van a andar, pero el mapa de Ovenbird va a fallar por CORS.

### Cómo volver a nuestro Backend
Dejá `NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1` en [frontend/.env.local](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/frontend/.env.local) y reiniciá `npm run dev`.

---

## Punto 2: Conectar el Frontend de OTRO grupo a NUESTRO Backend

Nuestro Backend ya está preparado para aceptar cualquier frontend externo:
- Tiene `app.enableCors()` habilitado en [main.ts](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/backend/src/main.ts).
- Tiene `ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true })` para ignorar campos extra que mande otro frontend sin tirar `400`.
- Anuncia `GET /api/v1/capabilities` → `{ apiVersion: "1", variants: ["lost-pet"] }`.

### Pasos
1. Levantá nuestro Backend:
   ```powershell
   cd backend
   npm run start:dev
   ```
2. **Si el otro grupo corre en otra compu de la misma red (Wi-Fi):**
   - Averiguá tu IP local en PowerShell:
     ```powershell
     ipconfig
     ```
     *(Buscá `Dirección IPv4`, ej. `192.168.1.42`).*
   - Pasale al otro grupo esta URL para que la ponga en su `.env.local`:
     ```text
     http://192.168.1.42:3001/api/v1
     ```
   - *(Si Windows Firewall bloquea el puerto `3001`, permití Node.js en red privada o usá un túnel como `cloudflared` / `ngrok` pasando la URL HTTPS).*
3. **Autorizar el origen del otro Frontend en TU Ovenbird (obligatorio para el mapa):**
   - Entrá a `https://iotplatform.ovenbirdconsulting.com.ar`, abrí tu proyecto y en **Orígenes autorizados (`allowedOrigins`)** agregá la URL exacta donde corre el Frontend del otro grupo (por ejemplo `http://localhost:3000`, `http://localhost:3002` o `https://su-app.vercel.app`).
4. **Si el otro Frontend intenta llamar a su propia variante (y no la ocultó):**
   - Nuestro Backend responde automáticamente `404 Not Found` en formato RFC 9457 (`application/problem+json`) sin romperse.

---

## Punto 3: Conectar NUESTRA Unidad con el Collar de OTRO grupo (y viceversa)

Este cruce aplica al **firmware** (carpeta `firmware/`) tanto por radio **LoRa 433 MHz** como por cable serie **`RadioSim`**.

### A. Parámetros físicos obligatorios (no se tocan entre grupos)
- **LoRa:** `433.175 MHz`, `BW 125 kHz`, `SF7`, `CR 4/5`, `Sync Word 0x12`, `14 dBm`, preámbulo `8`, CRC físico activado.
- **`RadioSim` (cable USB / UART):** `115200 bps`, `8N1`, bytes crudos de la trama `AA 55 ... CRC-16`.

### B. Qué hay que cambiar para cruzar dispositivos (`DEV_ID`)
Cada grupo tiene su `DEV_ID` en formato `(numero_grupo << 8) | numero_collar` (por ejemplo, Grupo 7 collar 1 = `0x0701`, Grupo 4 collar 1 = `0x0401`, Grupo 1 collar 1 = `0x0101`).

1. **Nuestra Unidad escuchando al Collar de otro grupo:**
   - En la configuración de nuestra **Unidad**, cambiá el `DEV_ID` esperado por el `DEV_ID` del collar del otro grupo (ej. `0x0401`).
   - Nuestra Unidad va a validar `AA 55`, `VER = 0x01`, `CRC-16/CCITT-FALSE` y `DEV_ID`, va a saltar cualquier TLV desconocido (como `0x20` del Grupo 2) y va a enviar comandos comunes (`SET_INTERVAL`, `FIND_ME`, `REQUEST_TELEMETRY`) respetando la ventana RX de `500 ms` si el otro collar tiene `ESCUCHA_CONTINUA = 0`.
2. **Nuestro Collar hablando con la Unidad de otro grupo:**
   - Pasale al otro grupo nuestro `DEV_ID` (ej. `0x0701`) para que lo configure en su Unidad.
   - Si su Unidad manda algún comando propietario que nuestro Collar no conoce, nuestro Collar responde automáticamente `ACK UNSUPPORTED (0x01)` sin colgarse.

---

## Punto 4: Conectar la Unidad física con Ovenbird Cloud (App del teléfono)

Cuando ya no uses el **Dispositivo virtual** y conectes la **Unidad física por Bluetooth (BLE)**:

1. En nuestra web (`http://localhost:3000`), abrí una mascota ➔ **Vincular collar** ➔ **Generar código de emparejamiento** (dura 10 minutos).
2. En la **app móvil de Ovenbird**, conectate por Bluetooth a la Unidad física e ingresá ese código.
3. Volvé a nuestra web, actualizá la lista de dispositivos y vinculá el dispositivo aparecido a la mascota.

---

## Punto 5: Cómo desplegar nuestro Backend y Frontend en internet

### A. Desplegar el Backend (NestJS) en Render.com
1. Subí el repositorio a GitHub (asegurándote de que `backend/.env` NO se suba).
2. En `render.com` creá un **New Web Service** conectado al repo:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install --legacy-peer-deps && npm run build`
   - **Start Command:** `npm run start:prod`
3. Cargá estas **Environment Variables** en Render:
   - `PORT=3001` *(o el puerto que asigne Render; `main.ts` ya lee `process.env.PORT`)*
   - `DB_PATH=./data/dev.sqlite`
   - `DB_SYNCHRONIZE=true`
   - `JWT_SECRET=<tu_secreto_de_al_menos_32_caracteres>`
   - `JWT_ISSUER=https://tu-backend.onrender.com`
   - `JWT_AUDIENCE=collar-iot-web`
   - `OVENBIRD_URL=https://iotplatform.ovenbirdconsulting.com.ar`
   - `OVENBIRD_CLIENT_ID=<tu_client_id>`
   - `OVENBIRD_CLIENT_SECRET=<tu_client_secret>`
   - `PUBLIC_APP_URL=https://tu-frontend.vercel.app` *(para armar el link público de mascota perdida)*
4. Cuando termine, tu API queda en `https://tu-backend.onrender.com/api/v1` (y Swagger en `/api/docs`).
   *(Nota: en el plan gratuito de Render el disco es efímero y la base SQLite se reinicia si el servicio se duerme por inactividad).*

### B. Desplegar el Frontend (Next.js) en Vercel
1. En `vercel.com` hacé **Add New Project** e importá el mismo repositorio.
2. Configurá **Root Directory:** `frontend`.
3. En **Environment Variables** cargá:
   - `NEXT_PUBLIC_API_URL=https://tu-backend.onrender.com/api/v1`
   - `NEXT_PUBLIC_OVENBIRD_URL=https://iotplatform.ovenbirdconsulting.com.ar`
4. Hacé clic en **Deploy**. Vercel te va a dar una URL pública (ej. `https://tu-frontend.vercel.app`).
5. **Paso obligatorio para el mapa:** entrá a `https://iotplatform.ovenbirdconsulting.com.ar`, abrí tu proyecto y agregá `https://tu-frontend.vercel.app` en **Orígenes autorizados (`allowedOrigins`)**.

---

## Punto 6: Cómo conectarnos con otros grupos cuando los proyectos están desplegados

### Escenario A: Nuestro Frontend (local o en Vercel) ➔ Backend desplegado de otro grupo
- **Si usás nuestro Frontend en tu PC:**
  1. Editá [frontend/.env.local](file:///c:/Users/tomas/Desktop/tp%20secreto%20shhhh/frontend/.env.local) poniendo `NEXT_PUBLIC_API_URL=https://backend-otro-grupo.onrender.com/api/v1`.
  2. Reiniciá `npm run dev`.
  3. Pedile al otro grupo que agregue `http://localhost:3000` en el `allowedOrigins` de **su** proyecto en Ovenbird.
- **Si usás nuestro Frontend desplegado en Vercel:**
  1. En el panel de **Vercel** ➔ **Settings** ➔ **Environment Variables**, cambiá `NEXT_PUBLIC_API_URL` por la URL HTTPS del backend del otro grupo.
  2. Hacé **Redeploy** en Vercel (Next.js incrusta las variables `NEXT_PUBLIC_*` al momento del build, por eso requiere redeploy).
  3. Pedile al otro grupo que agregue `https://tu-frontend.vercel.app` en el `allowedOrigins` de **su** proyecto en Ovenbird.

### Escenario B: Frontend desplegado de otro grupo ➔ Nuestro Backend (desplegado o túnel)
1. Pasales la URL de tu API (`https://tu-backend.onrender.com/api/v1` o la URL HTTPS de tu túnel `cloudflared`/`ngrok`).
2. **Paso obligatorio:** entrá a tu proyecto en Ovenbird (`https://iotplatform.ovenbirdconsulting.com.ar`) y agregá la URL del Frontend del otro grupo (ej. `https://app-grupo4.vercel.app`) en **Orígenes autorizados (`allowedOrigins`)**.
3. Con eso ya pueden registrarse, crear mascotas, vincular collares y ver el mapa en vivo contra tu backend.

---

## Checklist rápida si algo falla en una prueba cruzada

| Síntoma | Causa más probable | Solución |
| --- | --- | --- |
| El login/mascotas andan pero **el mapa no carga** | Falta la URL del frontend en Ovenbird | El dueño del Backend debe agregar esa URL en **Orígenes autorizados** de su proyecto en Ovenbird. |
| Error de red / `Failed to fetch` al cambiar `NEXT_PUBLIC_API_URL` | No se reinició Next.js o bloquea el firewall | Reiniciá `npm run dev` en `frontend/` después de editar `.env.local` y verificá IP/puerto `3001`. |
| Desaparecen botones de *Mascota Perdida* | El Backend conectado es de otro grupo | Es el comportamiento esperado según `GET /api/v1/capabilities`. |
| La Unidad no muestra tramas del Collar del otro grupo | `DEV_ID` o parámetros LoRa distintos | Confirmá que ambos tengan el mismo `DEV_ID`, `433.175 MHz`, `SF7`, `0x12` y `CRC("123456789") = 0x29B1`. |
