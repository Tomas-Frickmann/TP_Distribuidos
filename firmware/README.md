# Firmware del Sistema IoT de Seguimiento de Mascotas
**Grupo 7:** Frickmann  
**Variante:** Mascota perdida (`lost-pet`)  
**Hardware:** Arduino Nano v3 (Collar) y ESP32 (Unidad del Usuario)  
**Especificación de referencia:** [ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md](../ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md)

---

## 📁 Estructura del Firmware

El firmware del proyecto se compone de dos sketches autocontenidos para Arduino IDE y Wokwi:

```text
firmware/
├── collar_nano/             # Código para Arduino Nano v3 (Collar de la Mascota)
│   ├── collar_nano.ino      # Sketch único: protocolo AA 55/CRC-16, capa Radio, NMEA + TinyGPS++, Watchdog
│   ├── libraries.txt        # Dependencias para Wokwi (TinyGPSPlus, LoRa)
│   └── diagram.json         # Buzzer en D8, LED en D7
│
├── unidad_esp32/            # Código para ESP32 (Unidad del Usuario / Gateway BLE)
│   ├── unidad_esp32.ino     # Sketch único: protocolo AA 55/CRC-16, capa Radio, cola >=4, BLE v1, Watchdog
│   ├── ble_profile.h        # Perfil GATT oficial Ovenbird v1 (ob.lora.unit)
│   ├── ble-test-vectors.json# Vectores oficiales de prueba BLE
│   ├── test_vectors_runner.js # Verificador Node.js de los vectores BLE
│   ├── libraries.txt        # Dependencias para Wokwi (LoRa)
│   └── diagram.json         # LED en D2, Buzzer en D25
│
└── SIMULACION_GUIA.md       # Guía de compilación, pruebas en Wokwi y vectores CRC-16
```

---

## 🔌 Simulación (`RadioSim`) vs Hardware Real (`RadioLoRa`)

Ambos sketches encapsulan el transporte detrás de la interfaz `Radio` dentro del propio `.ino`, seleccionable mediante las directivas al inicio de cada archivo:

```cpp
#define MODO_SIMULACION 1 // 1 = RadioSim UART 115200 8N1 bytes crudos | 0 = LoRa SX1278 real
```

- **En simulación (`MODO_SIMULACION = 1`):** `RadioSim` envía y recibe **bytes crudos** de la trama binaria a `115200 bps, 8N1` (sin encabezados texto ni JSON) con re-sincronización `AA 55` / `CRC-16/CCITT-FALSE`.
- **En placas físicas (`MODO_SIMULACION = 0`):** `RadioLoRa` configura el SX1278 en `433.175 MHz`, `BW 125 kHz`, `SF7`, `CR 4/5`, `SyncWord 0x12`, `14 dBm`, preámbulo `8` y `LoRa.enableCrc()`. En la Unidad ESP32, activar también `#define ACTIVAR_BLE 1` para levantar el servidor GATT `ob.lora.unit` hacia **Ovenbird Smart**.
- **Vectores BLE:** ejecutar `node firmware/unidad_esp32/test_vectors_runner.js` para verificar los 6 casos oficiales de `ble-test-vectors.json`.
