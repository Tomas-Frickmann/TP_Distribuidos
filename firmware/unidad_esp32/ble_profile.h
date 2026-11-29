#ifndef BLE_PROFILE_H
#define BLE_PROFILE_H

#include <stdint.h>

// UUIDs oficiales del Perfil BLE v1 de Ovenbird (ob.lora.unit)
#define OB_UUID_STR_SERVICE       "6f76656e-6269-7264-0001-000000000000"
#define OB_UUID_STR_PRODUCT_ID    "6f76656e-6269-7264-0002-000000000000"
#define OB_UUID_STR_DEVICE_UID    "6f76656e-6269-7264-0003-000000000000"
#define OB_UUID_STR_PROTO_VERSION "6f76656e-6269-7264-0004-000000000000"
#define OB_UUID_STR_FW_VERSION    "6f76656e-6269-7264-0005-000000000000"
#define OB_UUID_STR_LOCATION      "6f76656e-6269-7264-0010-000000000000"
#define OB_UUID_STR_STATUS        "6f76656e-6269-7264-0011-000000000000"
#define OB_UUID_STR_COMMAND       "6f76656e-6269-7264-0020-000000000000"
#define OB_UUID_STR_ACK           "6f76656e-6269-7264-0021-000000000000"

#define OB_UUID_SERVICE  0x6f,0x76,0x65,0x6e,0x62,0x69,0x72,0x64,0x00,0x01,0x00,0x00,0x00,0x00,0x00,0x00
#define OB_UUID_LOCATION 0x6f,0x76,0x65,0x6e,0x62,0x69,0x72,0x64,0x00,0x10,0x00,0x00,0x00,0x00,0x00,0x00
#define OB_UUID_STATUS   0x6f,0x76,0x65,0x6e,0x62,0x69,0x72,0x64,0x00,0x11,0x00,0x00,0x00,0x00,0x00,0x00
#define OB_UUID_COMMAND  0x6f,0x76,0x65,0x6e,0x62,0x69,0x72,0x64,0x00,0x20,0x00,0x00,0x00,0x00,0x00,0x00
#define OB_UUID_ACK      0x6f,0x76,0x65,0x6e,0x62,0x69,0x72,0x64,0x00,0x21,0x00,0x00,0x00,0x00,0x00,0x00

// Códigos de Operación (Opcodes)
#define OB_OPCODE_FIND_ME 1
#define OB_OPCODE_SET_INTERVAL 2

// 1. Estructura de Ubicación (Location)
typedef struct __attribute__((packed)) {
  int32_t lat_e7;      /* Latitud en grados * 10^7 */
  int32_t lon_e7;      /* Longitud en grados * 10^7 */
  uint16_t hdop_x100;  /* 0xFFFF = desconocido */
  uint8_t fix;         /* 0 = sin fix, 2 = 2D, 3 = 3D */
  uint8_t reserved;
  uint32_t ts;         /* Timestamp Unix o segundos desde boot */
} ob_location_t;

// 2. Estructura de Estado (Status)
typedef struct __attribute__((packed)) {
  uint8_t battery_pct;   /* 0 a 100, 255 = desconocido */
  int8_t link_rssi_dbm;  /* RSSI del enlace LoRa */
  int8_t link_snr_db;    /* SNR del enlace LoRa */
  uint8_t flags;         /* bit 0 = collar_online */
  uint16_t seq;          /* Secuencia del último paquete */
  uint16_t age_s;        /* Segundos desde el último paquete */
} ob_status_t;

// 3. Estructura de Comando recibido desde la App (Command)
typedef struct __attribute__((packed)) {
  uint16_t cmd_id;
  uint8_t opcode;        /* 1 = FIND_ME, 2 = SET_INTERVAL */
  uint16_t arg;          /* Argumento en segundos */
} ob_command_t;

// 4. Estructura de Confirmación devuelta a la App (ACK)
typedef struct __attribute__((packed)) {
  uint16_t cmd_id;
  uint8_t result;        /* 0 ok, 1 ocupado, 2 no soportado, 3 sin respuesta */
} ob_ack_t;

#endif // BLE_PROFILE_H
