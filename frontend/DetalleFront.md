# Informe Técnico del Frontend (`frontend/src`)

Este documento detalla la arquitectura de `frontend/src` (Next.js App Router + React 18 + TypeScript + Tailwind CSS), enfocándose en la organización de `context/`, `components/` y `app/`, el uso de hooks, las decisiones técnicas y el funcionamiento/acceso de cada componente.

---

## 1. Carpeta `frontend/src/context/` (Estado Global con React Context)

Se eligió **React Context** (`createContext` + `useContext`) en lugar de librerías externas de estado global para mantener el frontend ligero y reducir dependencias. Todos los archivos llevan `'use client'` porque utilizan hooks de estado y ciclo de vida en el navegador.

### `AuthContext.tsx` (`AuthProvider`, hook `useAuth`)
* **Ubicación:** `frontend/src/context/AuthContext.tsx`
* **Hooks utilizados:**
  * `useState`: gestiona `user` (`User | null`) e `isLoading` (`boolean`, inicia en `true` para evitar redirecciones a `/login` antes de verificar el token guardado).
  * `useEffect`: al montar la app define e invoca internamente `async function loadInitialUser()` (con flag `active` en el cleanup para evitar actualizar estado tras desmontar), leyendo el `accessToken` desde `localStorage` (`tokenStorage`) y consultando `GET /api/v1/auth/me`. Si falla, limpia los tokens y deja `user = null`.
* **Decisiones:**
  * No utiliza `useCallback`: la carga inicial corre dentro de `useEffect` (`[]`), y `refreshUser`, `login`, `register` y `logout` son funciones `async` simples.
  * Si `POST /auth/login` o `POST /auth/register` de otro backend interoperable no devuelve `user`, el contexto consulta `GET /api/v1/auth/me` automáticamente antes de guardar la sesión.
  * `logout` envuelve `POST /api/v1/auth/logout` en `try/catch/finally` para garantizar que la sesión local se limpie siempre, incluso si falla la petición al servidor.

### `CapabilitiesContext.tsx` (`CapabilitiesProvider`, hook `useCapabilities`)
* **Ubicación:** `frontend/src/context/CapabilitiesContext.tsx`
* **Hooks utilizados:**
  * `useState`: almacena `apiVersion`, `variants: string[]` e `isLoaded`.
  * `useEffect`: consulta `GET /api/v1/capabilities` una vez al montar, usando un flag local `active` en la función de limpieza (`return () => { active = false; }`) para evitar actualizar estado si el componente se desmonta antes de recibir respuesta.
* **Decisiones:** Si el backend conectado no expone `/capabilities`, el `.catch()` degrada de forma segura dejando `variants = []` y ocultando controles específicos de variantes (`hasVariant('lost-pet')`) sin romper la aplicación.

### `ToastContext.tsx` (`ToastProvider`, hook `useToast`)
* **Ubicación:** `frontend/src/context/ToastContext.tsx`
* **Hooks utilizados:**
  * `useState`: administra la lista de notificaciones activas (`toasts`). La función `showToast(message, variant)` es una función común (sin `useCallback`) que programa el cierre automático a los 4.5 segundos con `setTimeout`.
* **Decisiones:** Centraliza mensajes de error RFC 9457 (`error`), confirmaciones (`success`) y avisos informativos ante respuestas `HTTP 404` / `HTTP 501` (`info`).

---

## 2. Carpeta `frontend/src/components/` (Componentes Reutilizables)

Todos los componentes son Client Components (`'use client'`) porque manejan formularios controlados, estados asíncronos o el SDK de mapa en el navegador.

* **Decisiones en modales (`PetFormModal` y `DevicePairingModal`):**
  * Se controlan desde el componente padre mediante la prop `open: boolean`. Si `open === false`, retornan `null`.
  * Sincronizan/resetean su estado interno mediante `useEffect` cada vez que `open` pasa a `true` (o cambia `initialPet`).
* **Decisión de SSR con `@ovenbird/react` (`OvenbirdPetMap`):**
  * `@ovenbird/react` utiliza `leaflet`, que requiere el objeto global `window` del navegador. Para evitar errores durante el prerenderizado en servidor (SSR) de Next.js, el componente se importa de forma dinámica con `next/dynamic(..., { ssr: false })` desde la vista de detalle.

---

## 3. Carpeta `frontend/src/app/` (Rutas App Router y Layout)

Next.js App Router mapea cada carpeta con `page.tsx` a una ruta HTTP:

* **`layout.tsx` (`RootLayout`):** Único **Server Component** de la interfaz. Importa `@ovenbird/react/style.css` y `globals.css`, y anida los proveedores globales en orden `ToastProvider` → `CapabilitiesProvider` → `AuthProvider`, permitiendo que la autenticación y las páginas puedan disparar notificaciones y leer variantes activas.
* **Navegación simplificada (sin componente `Navbar` global):**
  * En `/` (`page.tsx`), el encabezado propio del panel muestra el nombre del usuario (`user.name`), el botón **Salir** y **+ Agregar mascota**.
  * En `/pets/[petId]`, un enlace `Volver a Mis Mascotas` (`<Link href="/">`) devuelve al panel principal.
  * `/login` y `/register` enlazan directamente entre sí, y `/lost/[token]` permanece limpia sin controles de sesión (incluyendo un botón **Ir al inicio** si el enlace fue revocado o da `404`).
* **Patrón de carga asíncrona sin `useCallback`:** Todas las cargas de datos en `useEffect` definen la función `async` dentro del propio efecto con flag de cancelación `active = true` en su `cleanup`. Para recargar manualmente tras mutaciones (crear, editar, eliminar o vincular en `/`), se incrementa un contador `reloadKey` incluido en las dependencias del `useEffect`.
* **Protección de rutas en cliente:** Dado que los JWT se almacenan en `localStorage` (para interoperar con backends en distintos puertos/IPs vía CORS sin depender de cookies compartidas), cada página privada comprueba `!authLoading && !user` dentro de `useEffect` y redirige con `router.replace('/login')` (evitando regresar con el botón atrás del navegador).
* **Hooks de navegación utilizados (`next/navigation`):**
  * `useRouter()`: redirecciones programáticas tras login, registro, logout o error 404 de mascota.
  * `useParams()`: lectura de parámetros dinámicos de URL (`petId` en `/pets/[petId]` y `token` en `/lost/[token]`).

---

## 4. Detalle de Componentes y Páginas Creadas

| Componente / Página | Archivo | Acceso (URL o Padre) | Hooks y Funcionamiento |
| :--- | :--- | :--- | :--- |
| **`DashboardPage`** | `src/app/page.tsx` | URL **`/`** *(requiere sesión)* | `useAuth`, `useCapabilities`, `useToast`, `useRouter`, `useState`, `useEffect`. Define `loadPets()` dentro de `useEffect` (dependiendo de `page` y `reloadKey`) para listar mascotas paginadas (`GET /pets?page=1&limit=20`), abre `PetFormModal` y `DevicePairingModal`, elimina mascotas y ejecuta el cierre de sesión desde el encabezado. |
| **`LoginPage`** | `src/app/login/page.tsx` | URL **`/login`** *(pública)* | `useAuth`, `useRouter`, `useState`, `useEffect`. Si detecta sesión activa redirige a `/`. Envía credenciales a `login()`, renderiza errores RFC 9457 (`ApiError.detail`) y ofrece enlace a `/register`. |
| **`RegisterPage`** | `src/app/register/page.tsx` | URL **`/register`** *(pública)* | `useAuth`, `useRouter`, `useState`, `useEffect`. Exige contraseña de al menos 8 caracteres (`RegisterDto`), teléfono opcional, invoca `register()`, muestra `errors[]` por campo y ofrece enlace de vuelta a `/login`. |
| **`PetDetailPage`** | `src/app/pets/[petId]/page.tsx` | URL **`/pets/:petId`** *(requiere sesión)* | `useParams`, `useRouter`, `useAuth`, `useCapabilities`, `useToast`, `useState`, `useEffect`. Define `loadPet()` dentro de `useEffect` (`GET /pets/:petId`), monta `OvenbirdPetMap` con `next/dynamic({ ssr: false })`, permite editar/vincular/desvincular collar (soportando `204 No Content`) y muestra los botones **Declarar Mascota Perdida / ¡La encontré!** solo si `hasVariant('lost-pet')` (capturando `404`/`501` con toast informativo). |
| **`PublicLostPetPage`** | `src/app/lost/[token]/page.tsx` | URL **`/lost/:token`** *(pública, sin login)* | `useParams`, `useState`, `useEffect`. Define `loadPublicData()` dentro de `useEffect` (`GET /public/lost-pet/:token`) y hace *polling* cada **5 segundos** (`setInterval` + `clearInterval` en cleanup). Muestra foto con fallback, estado online, batería y coordenadas GPS de `status.dps` con enlace directo a Google Maps. Si responde `404`, informa que el enlace fue revocado con un enlace a `/`. |
| **`PetFormModal`** | `src/components/PetFormModal.tsx` | Invocado desde `/` y `/pets/:petId` | `useState`, `useEffect`. Modal reutilizable para alta (`POST /pets`) y edición (`PATCH /pets/:petId`). Solo `name` y `species` son obligatorios; `breed`, `birthDate` y `photoUrl` se omiten si están vacíos para cumplir con `CreatePetDto`. |
| **`DevicePairingModal`** | `src/components/DevicePairingModal.tsx` | Invocado desde `/` y `/pets/:petId` | `useState`, `useEffect`. Ejecuta el flujo de vinculación de 3 pasos: solicita código de 6 dígitos (`POST /pairing-codes`), lista dispositivos de la ventana de 10 minutos (`GET /devices`) y asigna el seleccionado a la mascota (`PUT /pets/:petId/device`). |
| **`OvenbirdPetMap`** | `src/components/OvenbirdPetMap.tsx` | Invocado desde `/pets/:petId` | `useDeviceStatus` (`@ovenbird/react`). Define `getToken` como función `async` simple (`POST /embed-token` con `{ petId, deviceId, deviceIds: [deviceId], ttlS: 900 }`) para `<OvenbirdProvider>` y renderiza `<OnlineBadge />`, `<BatteryIndicator />` y `<DeviceMap deviceIds={[deviceId]} followDeviceId={deviceId} />`. |
