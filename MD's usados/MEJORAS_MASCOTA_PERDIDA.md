# Mejoras Variante Grupo 7 — Mascota Perdida (Fuera de Rango LoRa)

Documentación de las mejoras implementadas para responder al escenario en que el dueño declara perdida a su mascota estando lejos o fuera del alcance LoRa del collar.

---

## 1. Avistamientos geolocalizados por terceros (estilo colaborativo AirTag sin peso en el firmware)

* **Backend:**
  * [`backend/src/lost-pet/entities/lost-pet-sighting.entity.ts`](./backend/src/lost-pet/entities/lost-pet-sighting.entity.ts) y [`backend/src/lost-pet/dto/create-sighting.dto.ts`](./backend/src/lost-pet/dto/create-sighting.dto.ts): tabla `lost_pet_sightings` en SQLite y DTO validado (`lat`, `lon`, `note`, `reporterName`, `reporterContact`).
  * [`backend/src/lost-pet/lost-pet.controller.ts`](./backend/src/lost-pet/lost-pet.controller.ts) y [`backend/src/lost-pet/lost-pet.service.ts`](./backend/src/lost-pet/lost-pet.service.ts): endpoint público `POST /api/v1/public/lost-pet/:token/sightings` (solo acepta reportes mientras el token siga activo y la mascota figure como perdida).
  * **Privacidad:** el campo `reporterContact` **solo** se devuelve al dueño autenticado en `GET /api/v1/pets/:petId/lost` y se omite en la vista pública `GET /api/v1/public/lost-pet/:token`.
* **Frontend:**
  * [`frontend/src/app/lost/[token]/page.tsx`](./frontend/src/app/lost/%5Btoken%5D/page.tsx): cualquier persona con el enlace público puede tocar **"Usar mi ubicación GPS actual"** (o cargar coordenadas manualmente) y enviar un avistamiento con nota y contacto opcional, además de ver los avistamientos recientes.
  * [`frontend/src/app/pets/[petId]/page.tsx`](./frontend/src/app/pets/%5BpetId%5D/page.tsx): el dueño visualiza la lista de avistamientos reportados (incluido el teléfono de contacto si el vecino lo dejó y un enlace directo a Google Maps) + botón **Actualizar**.

---

## 2. Reenvío automático al volver a entrar en rango (SSE) + botón manual

* [`backend/src/lost-pet/lost-pet-reconnect.listener.ts`](./backend/src/lost-pet/lost-pet-reconnect.listener.ts) y `LostPetService.handleDeviceOnline()` en [`backend/src/lost-pet/lost-pet.service.ts`](./backend/src/lost-pet/lost-pet.service.ts): mantiene una suscripción SSE (`ovenbird.events.subscribe` sobre eventos `device.online`, sin polling HTTP). Si el collar estaba desconectado al declarar la pérdida y luego vuelve a entrar en rango de la Unidad ESP32, reenvía automáticamente `{ report_interval_s: 5, find_me: 5 }` (con cooldown de 15 s).
* [`backend/src/lost-pet/lost-pet.controller.ts`](./backend/src/lost-pet/lost-pet.controller.ts) y [`frontend/src/app/pets/[petId]/page.tsx`](./frontend/src/app/pets/%5BpetId%5D/page.tsx): endpoint `POST /api/v1/pets/:petId/lost/resend-alert` y botón **"Reenviar alerta al collar"** para dispararlo manualmente.

---

## 3. Por qué no se usó HTTPS directo desde el ESP32

Se evaluó hacer un relay directo por HTTPS desde la Unidad ESP32 al recibir tramas de otros collares, pero se descartó sumar **Wi-Fi + TLS sobre BLE** en el microcontrolador debido al consumo de RAM, Flash y batería (sumado a que el perfil BLE v1 de Ovenbird es cerrado por diseño). Por eso se trasladó la colaboración estilo AirTag al celular de terceros mediante el enlace público `/lost/[token]` (costo cero en el firmware) y se utilizó **SSE (`events.subscribe`)** en el backend para reenviar la alerta al collar apenas vuelve a estar en línea.

---

## 4. Temporalidad del enlace público, privacidad y protección contra abuso

* **Qué significa que el enlace sea "temporal":**
  * **Enlace público (`publicToken`):** se genera con `randomBytes(24).toString('hex')` (192 bits de entropía). **No tiene vencimiento automático por reloj**; permanece activo durante todo el episodio de búsqueda para no romper enlaces difundidos en redes o mensajería, y se invalida inmediatamente al ejecutar `markFound()` (`DELETE /api/v1/pets/:petId/lost`, marcando `revokedAt`), tras lo cual las rutas públicas devuelven `404`.
  * **Embed token de Ovenbird (`embedToken`):** se emite en `GET /api/v1/public/lost-pet/:token` con un **TTL fijo de 300 segundos** (5 minutos), de solo lectura y restringido exclusivamente al `deviceId` de esa mascota. Una vez revocado el reporte, no vuelven a emitirse nuevos `embedToken`.
* **Privacidad opcional del dueño (`shareContactPhone`):** al declarar la pérdida (`POST /api/v1/pets/:petId/lost`), el dueño puede decidir mediante `shareContactPhone` (por defecto `true`) si muestra o no su teléfono en la página pública.
* **Protección contra spam y abuso:** `RateLimitGuard` limita por IP (`5` reportes cada `10 min` en `POST /sightings` y `30` lecturas cada `1 min` en `GET /public/lost-pet/:token`), `LostPetService` impone un tope de `100` avistamientos por reporte activo (`429 SIGHTINGS_LIMIT_REACHED`) y bloquea envíos duplicados en la misma ubicación dentro de `60 s` (`409 DUPLICATE_SIGHTING`).

