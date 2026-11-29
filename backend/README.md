# Backend NestJS — Grupo 7 (Mascota Perdida)

API REST en NestJS para el sistema de seguimiento de mascotas con **Ovenbird Cloud** y compatibilidad **Front ↔ Back** entre grupos.

## Requisitos

- Node.js 22.22+ (probado en Node 24)
- npm 10+

## Configuración inicial

1. Instalar dependencias (incluye el SDK local `@ovenbird/node` en `vendor/ovenbird-node-1.0.0.tgz`):

   ```bash
   cd backend
   npm install --legacy-peer-deps
   ```

2. Crear el archivo `.env` a partir de `.env.example` y completar las credenciales de Ovenbird:

   ```bash
   cp .env.example .env
   ```

   Variables principales:
   - `PORT`: puerto HTTP (por defecto `3001`)
   - `DB_PATH`: ruta al archivo SQLite local (por defecto `./data/dev.sqlite`, se crea automáticamente)
   - `JWT_SECRET`: secreto HS256 de al menos 32 caracteres
   - `OVENBIRD_URL`, `OVENBIRD_CLIENT_ID`, `OVENBIRD_CLIENT_SECRET`: credenciales del grupo en Ovenbird Cloud

## Ejecución

```bash
# Desarrollo (watch)
npm run start:dev

# Producción
npm run build
npm run start:prod
```

- API base: `http://localhost:3001/api/v1`
- Documentación Swagger / OpenAPI: `http://localhost:3001/api/docs`

## Pruebas unitarias (Jest)

```bash
npm test
```

Incluye suites unitarias con dobles (stubs y mocks) del SDK de Ovenbird y repositorios para:
- `AuthService` (registro, hash `scrypt`, login, rechazo 401/409, rotación de refresh token)
- `PetsService` (paginación `{ data, meta }`, aislamiento por usuario, vinculación de dispositivo)
- `DevicesService` (códigos de emparejamiento, filtrado por ventana activa, emisión de `embed-token`)
- `LostPetService` (declarar perdida con `report_interval_s: 5` y `find_me: 5`, link público temporal, revocación y vuelta a `60s`)
