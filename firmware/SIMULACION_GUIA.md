# Guía de Simulación y Pruebas del Firmware (Wokwi y Hardware Real)

Esta guía resume cómo cargar y probar **Collar (`collar_nano`)** y **Unidad (`unidad_esp32`)** conforme a [ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md](../MD's%20usados/ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md).

---

## 🛠️ Paso 1: Cargar el Collar (`collar_nano`) en Wokwi

1. Abrí [https://wokwi.com/projects/new/arduino-nano](https://wokwi.com/projects/new/arduino-nano).
2. Cargá los archivos de `firmware/collar_nano/` en sus respectivas pestañas:
   - `sketch.ino` ← [`collar_nano.ino`](./collar_nano/collar_nano.ino)
   - `diagram.json` ← [`diagram.json`](./collar_nano/diagram.json) *(Buzzer en `D8`, LED rojo en `D7`)*
   - `libraries.txt` ← [`libraries.txt`](./collar_nano/libraries.txt) *(instala `TinyGPSPlus` y `LoRa`)*
3. Verificá `CONFIG_DEV_ID` (por defecto `0x0701` = Grupo 7, Collar 1) y `#define MODO_SIMULACION 1`.

---

## 📱 Paso 2: Cargar la Unidad (`unidad_esp32`) en Wokwi

1. Abrí [https://wokwi.com/projects/new/esp32](https://wokwi.com/projects/new/esp32).
2. Cargá los archivos de `firmware/unidad_esp32/` en sus respectivas pestañas:
   - `sketch.ino` ← [`unidad_esp32.ino`](./unidad_esp32/unidad_esp32.ino)
   - `ble_profile.h` ← [`ble_profile.h`](./unidad_esp32/ble_profile.h) *(header oficial de la cátedra, obligatorio para compilar)*
   - `diagram.json` ← [`diagram.json`](./unidad_esp32/diagram.json) *(LED en `D2`, Buzzer en `D25`)*
   - `libraries.txt` ← [`libraries.txt`](./unidad_esp32/libraries.txt)
3. Verificá `CONFIG_LINKED_DEV_ID` (por defecto `0x0701`), `#define MODO_SIMULACION 1` y `#define ACTIVAR_BLE 0` (Wokwi web no emula radio BLE).

---

## 🔄 Paso 3: Transporte `RadioSim` (115200 bps, 8N1, bytes crudos)

Según la especificación común de los 8 grupos:
- `RadioSim` transmite y recibe **únicamente los bytes binarios crudos** de cada trama (`AA 55 ... CRC-16`) a `115200 bps, 8N1`, sin encabezados de texto ni JSON.
- Para enlazar dos instancias de Wokwi o dos placas por puerto serie (por ejemplo con el puente serie de Wokwi / RFC2217 o un script Python que conecte ambos UART TX↔RX), los bytes crudos fluyen directo entre `Collar` y `Unidad`.
- El receptor realiza re-sincronización automática: busca `AA 55`, valida `12 <= LEN <= 64` y verifica `CRC-16/CCITT-FALSE`; si falla, descarta únicamente el primer `0xAA` y vuelve a buscar `AA 55`.

### Vectores de referencia (`DEV_ID = 0x0401`, `CRC-16/CCITT-FALSE`)

| Caso | Trama hexadecimal |
| --- | --- |
| Telemetría base (`SEQ 1`, 3D + escucha `0x06`, bat `85%`, `FIX_AGE 2 s`) | `AA 55 01 01 17 04 01 00 01 06 FD EF FD 36 FC 85 2A E8 55 00 02 CD 69` |
| Telemetría reinicio + `FW_VERSION 1.0.0` (`SEQ 0`, `FLAGS 0x16`) | `AA 55 01 01 1C 04 01 00 00 16 FD EF FD 36 FC 85 2A E8 64 00 00 01 03 01 00 00 32 6E` |
| `SET_INTERVAL 15 s` (`CMD_ID 1`) | `AA 55 01 02 0E 04 01 01 01 02 00 0F 11 06` |
| `FIND_ME 10 s` (`CMD_ID 2`) | `AA 55 01 02 0D 04 01 02 02 01 0A 2B 7E` |
| `REQUEST_TELEMETRY` (`CMD_ID 4`) | `AA 55 01 02 0C 04 01 04 03 00 6B CC` |
| `ACK OK` de `FIND_ME` (`CMD_ID 2`) | `AA 55 01 03 0C 04 01 02 02 00 52 3C` |

---

## 🧪 Paso 4: Validar Perfil BLE v1 (ESP32 físico)

1. Corré los vectores oficiales del perfil GATT:
   ```bash
   node firmware/unidad_esp32/test_vectors_runner.js
   ```
2. Para probar con la app móvil **Ovenbird Smart** en el ESP32 físico:
   - Cambiá `#define MODO_SIMULACION 0` y `#define ACTIVAR_BLE 1` en `unidad_esp32.ino`.
   - En `collar_nano.ino`, cambiá `#define MODO_SIMULACION 0`.
   - Nunca cargues credenciales reales (`OVENBIRD_CLIENT_SECRET`, contraseñas Wi-Fi, etc.) en los proyectos públicos de Wokwi.
