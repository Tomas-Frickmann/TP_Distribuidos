// =========================================================================================
// TP Final IoT — Unidad del Usuario (ESP32)
// Grupo 7 (Frickmann) — Cumple TP FINAL CONSIGNA v1.4 +
// ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md
// =========================================================================================

// MODO_SIMULACION: 1 = RadioSim UART 115200 8N1 bytes crudos; 0 = LoRa SX1278
// 433.175 MHz ACTIVAR_BLE:     0 = Wokwi (sin radio BLE); 1 = ESP32 físico con
// App Ovenbird Smart
#define MODO_SIMULACION 1
#define ACTIVAR_BLE 0 //dejar 0

// DEV_ID del collar vinculado desde configuración: (numero_grupo << 8) |
// numero_collar
#define CONFIG_LINKED_DEV_ID 0x0701

#include "ble_profile.h"
#include <Arduino.h>
#include <esp_idf_version.h>
#include <esp_task_wdt.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>


#if !MODO_SIMULACION
#include <LoRa.h>
#include <SPI.h>
// Pines SX1278 en ESP32 / Wemos D1 R32 (VSPI: SCK=18, MISO=19, MOSI=23)
static const uint8_t PIN_LORA_SS = 5;
static const uint8_t PIN_LORA_RST = 14;
static const uint8_t PIN_LORA_DIO0 = 26;
#endif

#if ACTIVAR_BLE
#include <BLE2902.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <esp_mac.h>
#include <BLEUtils.h>

#endif

// Forward declarations para compatibilidad con el preprocesador de
// Arduino/Wokwi
struct ParsedTelemetry;
struct ParsedAck;

// Pines de hardware en el ESP32 (coinciden con
// firmware/unidad_esp32/diagram.json)
static const uint8_t PIN_LED = 2;
static const uint8_t PIN_BUZZER = 25;

static const uint16_t LINKED_DEV_ID = CONFIG_LINKED_DEV_ID;
static const uint8_t CMD_QUEUE_CAP =
    6; // >= 4 comandos pendientes según especificación
static const uint8_t MAX_CMD_RETRIES = 3;
static const unsigned long RX_WINDOW_TX_DEADLINE_MS = 100UL;
static const unsigned long RX_WINDOW_ACK_WAIT_MS = 550UL;
static const unsigned long CONT_LISTEN_RETRY_MS = 1000UL;
static const unsigned long OFFLINE_BEEP_MS = 200UL;

// -----------------------------------------------------------------------------------------
// Constantes y utilidades del protocolo común (AA 55, VER=0x01,
// CRC-16/CCITT-FALSE)
// -----------------------------------------------------------------------------------------
static const uint8_t PROTO_SYNC_0 = 0xAA;
static const uint8_t PROTO_SYNC_1 = 0x55;
static const uint8_t PROTO_VER = 0x01;

static const uint8_t FRAME_MIN_LEN = 12;
static const uint8_t FRAME_MAX_LEN = 64;
static const uint8_t TELEM_BASE_LEN = 23;
static const uint8_t CMD_HEADER_LEN = 12;
static const uint8_t ACK_FIXED_LEN = 12;

static const uint8_t TYPE_TELEMETRY = 0x01;
static const uint8_t TYPE_COMMAND = 0x02;
static const uint8_t TYPE_ACK = 0x03;

static const uint8_t FLAG_FIX_NONE = 0x00;
static const uint8_t FLAG_FIX_2D = 0x01;
static const uint8_t FLAG_FIX_3D = 0x02;
static const uint8_t FLAG_ESCUCHA_CONT = 0x04;
static const uint8_t FLAG_MODO_AHORRO = 0x08;
static const uint8_t FLAG_REINICIO = 0x10;

static const uint8_t TLV_FW_VERSION = 0x01;  // L=3: major, minor, patch
static const uint8_t TLV_GPS_QUALITY = 0x20; // L=3: sats(u8), hdop_x100(u16)

static const uint8_t CMD_SET_INTERVAL = 0x01;      // PLEN=2, u16 (5..3600 s)
static const uint8_t CMD_FIND_ME = 0x02;           // PLEN=1, u8 (0..60 s)
static const uint8_t CMD_REQUEST_TELEMETRY = 0x03; // PLEN=0

static const uint8_t ACK_OK = 0x00;
static const uint8_t ACK_UNSUPPORTED = 0x01;
static const uint8_t ACK_INVALID_PARAM = 0x02;
static const uint8_t ACK_FAILED = 0x03;

struct ParsedTelemetry {
  uint16_t devId;
  uint16_t seq;
  uint8_t flags;
  uint8_t fixRaw;
  bool escuchaContinua;
  bool modoAhorro;
  bool reinicio;
  int32_t latE6;
  int32_t lonE6;
  uint8_t batteryPct;
  uint16_t fixAgeS;
  bool hasFwVersion;
  uint8_t fwMajor;
  uint8_t fwMinor;
  uint8_t fwPatch;
  bool hasGpsQuality;
  uint8_t sats;
  uint16_t hdopX100;
};

struct ParsedAck {
  uint16_t devId;
  uint8_t cmdId;
  uint8_t cmdCode;
  uint8_t result;
};

static inline uint16_t crc16CcittFalse(const uint8_t *data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= ((uint16_t)data[i] << 8);
    for (uint8_t b = 0; b < 8; b++) {
      if (crc & 0x8000)
        crc = (crc << 1) ^ 0x1021;
      else
        crc <<= 1;
    }
  }
  return crc;
}

static inline uint16_t readU16BE(const uint8_t *p) {
  return ((uint16_t)p[0] << 8) | (uint16_t)p[1];
}

static inline int32_t readI32BE(const uint8_t *p) {
  uint32_t v = ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) |
               ((uint32_t)p[2] << 8) | (uint32_t)p[3];
  return (int32_t)v;
}

static inline void writeU16BE(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)(v & 0xFF);
}

// Validación estricta de 7 pasos: SYNC -> VER -> LEN -> CRC-16 -> TYPE ->
// DEV_ID -> TLVs
bool validateAndParseUnitFrame(const uint8_t *buf, size_t len,
                               uint16_t linkedDevId, uint8_t &outType,
                               ParsedTelemetry &outTelem, ParsedAck &outAck) {
  if (!buf || len < FRAME_MIN_LEN || len > FRAME_MAX_LEN)
    return false;
  if (buf[0] != PROTO_SYNC_0 || buf[1] != PROTO_SYNC_1)
    return false;
  if (buf[2] != PROTO_VER)
    return false;
  if (buf[4] != (uint8_t)len)
    return false;
  uint16_t crcCalc = crc16CcittFalse(buf + 2, len - 4);
  uint16_t crcRecv = readU16BE(buf + len - 2);
  if (crcCalc != crcRecv)
    return false;
  uint8_t type = buf[3];
  if (type != TYPE_TELEMETRY && type != TYPE_ACK)
    return false;
  uint16_t devId = readU16BE(buf + 5);
  if (devId != linkedDevId)
    return false;

  outType = type;

  if (type == TYPE_ACK) {
    if (len != ACK_FIXED_LEN)
      return false;
    outAck.devId = devId;
    outAck.cmdId = buf[7];
    outAck.cmdCode = buf[8];
    outAck.result = buf[9];
    return true;
  }

  if (len < TELEM_BASE_LEN)
    return false;

  memset(&outTelem, 0, sizeof(outTelem));
  outTelem.devId = devId;
  outTelem.seq = readU16BE(buf + 7);
  outTelem.flags = buf[9];
  outTelem.fixRaw = (uint8_t)(buf[9] & 0x03);
  outTelem.escuchaContinua = (buf[9] & FLAG_ESCUCHA_CONT) != 0;
  outTelem.modoAhorro = (buf[9] & FLAG_MODO_AHORRO) != 0;
  outTelem.reinicio = (buf[9] & FLAG_REINICIO) != 0;
  outTelem.latE6 = readI32BE(buf + 10);
  outTelem.lonE6 = readI32BE(buf + 14);
  outTelem.batteryPct = buf[18];
  outTelem.fixAgeS = readU16BE(buf + 19);
  outTelem.hdopX100 = 0xFFFF;

  size_t idx = 21;
  size_t tlvEnd = len - 2;
  while (idx < tlvEnd) {
    if (idx + 2 > tlvEnd)
      return false;
    uint8_t t = buf[idx];
    uint8_t l = buf[idx + 1];
    if (idx + 2 + (size_t)l > tlvEnd)
      return false;

    if (t == TLV_FW_VERSION && l == 3) {
      outTelem.hasFwVersion = true;
      outTelem.fwMajor = buf[idx + 2];
      outTelem.fwMinor = buf[idx + 3];
      outTelem.fwPatch = buf[idx + 4];
    } else if (t == TLV_GPS_QUALITY && l == 3) {
      outTelem.hasGpsQuality = true;
      outTelem.sats = buf[idx + 2];
      outTelem.hdopX100 = readU16BE(buf + idx + 3);
    }
    idx += 2 + (size_t)l;
  }

  return true;
}

uint8_t buildCommandFrame(uint8_t *out, uint16_t devId, uint8_t cmdId,
                          uint8_t cmdCode, uint8_t plen,
                          const uint8_t *params) {
  uint8_t totalLen = (uint8_t)(CMD_HEADER_LEN + plen);
  if (totalLen > FRAME_MAX_LEN)
    return 0;

  out[0] = PROTO_SYNC_0;
  out[1] = PROTO_SYNC_1;
  out[2] = PROTO_VER;
  out[3] = TYPE_COMMAND;
  out[4] = totalLen;
  writeU16BE(out + 5, devId);
  out[7] = cmdId;
  out[8] = cmdCode;
  out[9] = plen;
  for (uint8_t i = 0; i < plen; i++) {
    out[10 + i] = params[i];
  }
  uint16_t crc = crc16CcittFalse(out + 2, totalLen - 4);
  writeU16BE(out + totalLen - 2, crc);
  return totalLen;
}

class SeqHistory {
public:
  SeqHistory() : count_(0), head_(0) {}
  void reset() {
    count_ = 0;
    head_ = 0;
  }
  bool isDuplicate(uint16_t seq) const {
    for (uint8_t i = 0; i < count_; i++) {
      if (entries_[i] == seq)
        return true;
    }
    return false;
  }
  void record(uint16_t seq) {
    entries_[head_] = seq;
    head_ = (uint8_t)((head_ + 1) % 4);
    if (count_ < 4)
      count_++;
  }

private:
  uint16_t entries_[4];
  uint8_t count_;
  uint8_t head_;
};

uint32_t computeOfflineTimeoutMs(bool hasKnownInterval, uint16_t intervalS,
                                 bool modoAhorro) {
  if (!hasKnownInterval) {
    return modoAhorro ? 360000UL : 60000UL;
  }
  uint32_t tSec = (uint32_t)intervalS * 2UL + 30UL;
  if (tSec < 60UL)
    tSec = 60UL;
  return tSec * 1000UL;
}

uint8_t mapProtoFixToBleFix(uint8_t fixRaw) {
  switch (fixRaw) {
  case FLAG_FIX_2D:
    return 2;
  case FLAG_FIX_3D:
    return 3;
  default:
    return 0;
  }
}

uint8_t mapLoraAckToBleResult(uint8_t loraResult) {
  switch (loraResult) {
  case ACK_OK:
    return 0;
  case ACK_UNSUPPORTED:
    return 2;
  case ACK_INVALID_PARAM:
    return 2;
  case ACK_FAILED:
    return 1;
  default:
    return 1;
  }
}

// -----------------------------------------------------------------------------------------
// Capa de abstracción Radio (RadioLoRa / RadioSim)
// -----------------------------------------------------------------------------------------
class Radio {
public:
  virtual ~Radio() {}
  virtual bool begin() = 0;
  virtual bool send(const uint8_t *data, uint8_t len) = 0;
  virtual uint8_t receive(uint8_t *outBuf, uint8_t maxLen) = 0;
  virtual int8_t lastRssi() const = 0;
  virtual int8_t lastSnr() const = 0;
};

#if !MODO_SIMULACION
class RadioLoRa : public Radio {
public:
  RadioLoRa() : lastRssi_(-120), lastSnr_(-10) {}

  bool begin() override {
    LoRa.setPins(PIN_LORA_SS, PIN_LORA_RST, PIN_LORA_DIO0);
    if (!LoRa.begin(433175000L))
      return false;
    LoRa.setSpreadingFactor(7);
    LoRa.setSignalBandwidth(125E3);
    LoRa.setCodingRate4(5);
    LoRa.setSyncWord(0x12);
    LoRa.setTxPower(14);
    LoRa.setPreambleLength(8);
    LoRa.enableCrc();
    return true;
  }

  bool send(const uint8_t *data, uint8_t len) override {
    if (!data || len == 0 || len > FRAME_MAX_LEN)
      return false;
    LoRa.beginPacket();
    LoRa.write(data, len);
    return LoRa.endPacket() == 1;
  }

  uint8_t receive(uint8_t *outBuf, uint8_t maxLen) override {
    int packetSize = LoRa.parsePacket();
    if (packetSize <= 0)
      return 0;
    if (packetSize > maxLen) {
      while (LoRa.available())
        (void)LoRa.read();
      return 0;
    }
    uint8_t count = 0;
    while (LoRa.available() && count < maxLen) {
      outBuf[count++] = (uint8_t)LoRa.read();
    }
    int rssi = LoRa.packetRssi();
    float snr = LoRa.packetSnr();
    if (rssi < -128)
      rssi = -128;
    if (rssi > 127)
      rssi = 127;
    if (snr < -128.0f)
      snr = -128.0f;
    if (snr > 127.0f)
      snr = 127.0f;
    lastRssi_ = (int8_t)rssi;
    lastSnr_ = (int8_t)snr;
    return count;
  }

  int8_t lastRssi() const override { return lastRssi_; }
  int8_t lastSnr() const override { return lastSnr_; }

private:
  int8_t lastRssi_;
  int8_t lastSnr_;
};
#endif

class RadioSim : public Radio {
public:
  RadioSim() : rxLen_(0), lastByteMs_(0) {}

  bool begin() override {
    rxLen_ = 0;
    lastByteMs_ = 0;
    return true;
  }

  bool send(const uint8_t *data, uint8_t len) override {
    if (!data || len == 0 || len > FRAME_MAX_LEN)
      return false;
    Serial.write(data, len);
    Serial.flush();
    return true;
  }

  // Re-sincronización AA 55 sobre flujo serie (115200 8N1 bytes crudos)
  uint8_t receive(uint8_t *outBuf, uint8_t maxLen) override {
    unsigned long now = millis();
    if (rxLen_ > 0 && !Serial.available() && (now - lastByteMs_ > 1000UL)) {
      rxLen_ = 0;
    }

    while (Serial.available() && rxLen_ < FRAME_MAX_LEN) {
      rxBuf_[rxLen_++] = (uint8_t)Serial.read();
      lastByteMs_ = now;
    }

    while (rxLen_ > 0) {
      if (rxBuf_[0] != PROTO_SYNC_0) {
        consume(1);
        continue;
      }
      if (rxLen_ < 2)
        return 0;
      if (rxBuf_[1] != PROTO_SYNC_1) {
        consume(1);
        continue;
      }
      if (rxLen_ < 5)
        return 0;

      uint8_t frameLen = rxBuf_[4];
      if (frameLen < FRAME_MIN_LEN || frameLen > FRAME_MAX_LEN) {
        consume(1);
        continue;
      }
      if (rxLen_ < frameLen) {
        while (Serial.available() && rxLen_ < FRAME_MAX_LEN) {
          rxBuf_[rxLen_++] = (uint8_t)Serial.read();
          lastByteMs_ = millis();
        }
        if (rxLen_ < frameLen)
          return 0;
      }

      uint16_t crcCalc = crc16CcittFalse(rxBuf_ + 2, frameLen - 4);
      uint16_t crcRecv = readU16BE(rxBuf_ + frameLen - 2);
      if (crcCalc != crcRecv) {
        consume(1);
        continue;
      }

      if (frameLen > maxLen) {
        consume(1);
        continue;
      }

      memcpy(outBuf, rxBuf_, frameLen);
      consume(frameLen);
      return frameLen;
    }
    return 0;
  }

  int8_t lastRssi() const override { return -65; }
  int8_t lastSnr() const override { return 9; }

private:
  uint8_t rxBuf_[FRAME_MAX_LEN];
  uint8_t rxLen_;
  unsigned long lastByteMs_;

  void consume(uint8_t count) {
    if (count >= rxLen_) {
      rxLen_ = 0;
      return;
    }
    memmove(rxBuf_, rxBuf_ + count, rxLen_ - count);
    rxLen_ = (uint8_t)(rxLen_ - count);
  }
};

#if MODO_SIMULACION
RadioSim radioImpl;
#else
RadioLoRa radioImpl;
#endif
Radio *radio = &radioImpl;

// -----------------------------------------------------------------------------------------
// Estado de la Unidad y Puente BLE v1
// -----------------------------------------------------------------------------------------
bool collarOnline = false;
bool tieneTelemetria = false;
bool escuchaContinua = false;
bool modoAhorro = false;
bool tieneIntervaloConocido = false;
uint16_t intervaloConocidoS = 60;
bool tieneFwVersion = false;
uint8_t fwVersion[3] = {0, 0, 0};
bool fwSolicitadoAlInicio = false;

int32_t ultimaLatE6 = 0;
int32_t ultimaLonE6 = 0;
uint8_t ultimoFixBle = 0;
uint16_t ultimoHdopX100 = 0xFFFF;
uint8_t ultimaBateria = 255;
uint16_t ultimaFixAgeS = 0;
int8_t ultimoRssi = -120;
int8_t ultimoSnr = -10;
unsigned long ultimaRecepcionMs = 0;

SeqHistory seqHistory;
uint16_t bleStatusSeq = 0;

bool ledPulsoActivo = false;
unsigned long ledPulsoFinMs = 0;
bool alertaOfflineActiva = false;
unsigned long alertaOfflineFinMs = 0;

struct QueuedCommand {
  uint8_t cmdId;
  uint8_t cmdCode;
  uint8_t plen;
  uint8_t params[4];
  bool fromBle;
  uint16_t bleCmdId;
  uint8_t retries;
  bool inFlight;
  unsigned long lastTxMs;
};

QueuedCommand cmdQueue[CMD_QUEUE_CAP];
uint8_t cmdQueueHead = 0;
uint8_t cmdQueueCount = 0;
uint8_t nextLoraCmdId = 1;

bool enVentanaRxCollar = false;
unsigned long inicioVentanaRxMs = 0;
unsigned long finVentanaRxMs = 0;

static const uint8_t BLE_RX_CAP = 4;
portMUX_TYPE bleMux = portMUX_INITIALIZER_UNLOCKED;
ob_command_t bleRxRing[BLE_RX_CAP];
volatile uint8_t bleRxHead = 0;
volatile uint8_t bleRxCount = 0;
volatile bool bleClienteConectado = false;

#if ACTIVAR_BLE
BLECharacteristic *pCharLocation = NULL;
BLECharacteristic *pCharStatus = NULL;
BLECharacteristic *pCharCommand = NULL;
BLECharacteristic *pCharAck = NULL;

class ServidorCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *pServer) override {
    (void)pServer;
    bleClienteConectado = true;
#if !MODO_SIMULACION
    Serial.println("[BLE] Cliente conectado");
#endif
  }
  void onDisconnect(BLEServer *pServer) override {
    (void)pServer;
    bleClienteConectado = false;
    BLEDevice::startAdvertising();
#if !MODO_SIMULACION
    Serial.println("[BLE] Cliente desconectado");
#endif
  }
};

class ComandoCallback : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pCharacteristic) override {
    uint8_t *data = pCharacteristic->getData();
    size_t len = pCharacteristic->getLength();
    if (len >= sizeof(ob_command_t)) {
      ob_command_t incoming;
      memcpy(&incoming, data, sizeof(ob_command_t));
      portENTER_CRITICAL(&bleMux);
      if (bleRxCount < BLE_RX_CAP) {
        uint8_t idx = (uint8_t)((bleRxHead + bleRxCount) % BLE_RX_CAP);
        bleRxRing[idx] = incoming;
        bleRxCount++;
      }
      portEXIT_CRITICAL(&bleMux);
    }
  }
};
#endif

void notifyBleLocation(unsigned long ahora) {
#if ACTIVAR_BLE
  if (!bleClienteConectado || !pCharLocation)
    return;
  ob_location_t loc;
  if (ultimoFixBle == 0) {
    loc.lat_e7 = 0;
    loc.lon_e7 = 0;
    loc.hdop_x100 = 0xFFFF;
    loc.fix = 0;
    loc.reserved = 0;
    loc.ts = 0;
  } else {
    loc.lat_e7 = ultimaLatE6 * 10;
    loc.lon_e7 = ultimaLonE6 * 10;
    loc.hdop_x100 = ultimoHdopX100;
    loc.fix = ultimoFixBle;
    loc.reserved = 0;
    loc.ts = (uint32_t)(ahora / 1000UL);
  }
  pCharLocation->setValue((uint8_t *)&loc, sizeof(ob_location_t));
  pCharLocation->notify();
#else
  (void)ahora;
#endif
}

void notifyBleStatus(bool online, uint16_t ageS) {
#if ACTIVAR_BLE
  if (!bleClienteConectado || !pCharStatus)
    return;
  ob_status_t sta;
  sta.battery_pct = ultimaBateria;
  sta.link_rssi_dbm = online ? ultimoRssi : -120;
  sta.link_snr_db = online ? ultimoSnr : -10;
  sta.flags = online ? 0x01 : 0x00;
  sta.seq = bleStatusSeq++;
  sta.age_s = ageS;
  pCharStatus->setValue((uint8_t *)&sta, sizeof(ob_status_t));
  pCharStatus->notify();
#else
  (void)online;
  (void)ageS;
#endif
}

void notifyBleAck(uint16_t bleCmdId, uint8_t bleResult) {
#if ACTIVAR_BLE
  if (!bleClienteConectado || !pCharAck)
    return;
  ob_ack_t ackPkt;
  ackPkt.cmd_id = bleCmdId;
  ackPkt.result = bleResult;
  pCharAck->setValue((uint8_t *)&ackPkt, sizeof(ob_ack_t));
  pCharAck->notify();
#else
  (void)bleCmdId;
  (void)bleResult;
#endif
}

uint8_t allocateLoraCmdId() {
  uint8_t id = nextLoraCmdId++;
  if (nextLoraCmdId == 0)
    nextLoraCmdId = 1;
  return id;
}

bool enqueueCommand(uint8_t cmdCode, uint8_t plen, const uint8_t *params,
                    bool fromBle, uint16_t bleCmdId) {
  if (cmdQueueCount >= CMD_QUEUE_CAP || plen > 4)
    return false;
  uint8_t idx = (uint8_t)((cmdQueueHead + cmdQueueCount) % CMD_QUEUE_CAP);
  QueuedCommand &item = cmdQueue[idx];
  item.cmdId = allocateLoraCmdId();
  item.cmdCode = cmdCode;
  item.plen = plen;
  for (uint8_t i = 0; i < plen; i++)
    item.params[i] = params[i];
  item.fromBle = fromBle;
  item.bleCmdId = bleCmdId;
  item.retries = 0;
  item.inFlight = false;
  item.lastTxMs = 0;
  cmdQueueCount++;
  return true;
}

void popFrontCommand() {
  if (cmdQueueCount == 0)
    return;
  cmdQueueHead = (uint8_t)((cmdQueueHead + 1) % CMD_QUEUE_CAP);
  cmdQueueCount--;
}

void transmitFrontCommand(unsigned long ahora) {
  if (cmdQueueCount == 0)
    return;
  QueuedCommand &item = cmdQueue[cmdQueueHead];
  uint8_t frame[FRAME_MAX_LEN];
  uint8_t len = buildCommandFrame(frame, LINKED_DEV_ID, item.cmdId,
                                  item.cmdCode, item.plen, item.params);
  if (len > 0) {
    radio->send(frame, len);
    item.inFlight = true;
    item.lastTxMs = ahora;
    item.retries++;
#if !MODO_SIMULACION
    Serial.printf("[UNIDAD] CMD TX id=%u code=0x%02X intento=%u\n", item.cmdId,
                  item.cmdCode, item.retries);
#endif
  }
}

void procesarComandosBlePendientes() {
  while (true) {
    ob_command_t cmd;
    bool hasCmd = false;

    portENTER_CRITICAL(&bleMux);
    if (bleRxCount > 0) {
      cmd = bleRxRing[bleRxHead];
      bleRxHead = (uint8_t)((bleRxHead + 1) % BLE_RX_CAP);
      bleRxCount--;
      hasCmd = true;
    }
    portEXIT_CRITICAL(&bleMux);

    if (!hasCmd)
      break;

    if (cmd.opcode == OB_OPCODE_FIND_ME) {
      if (cmd.arg > 60) {
        notifyBleAck(cmd.cmd_id, 2);
      } else {
        uint8_t p = (uint8_t)cmd.arg;
        if (!enqueueCommand(CMD_FIND_ME, 1, &p, true, cmd.cmd_id)) {
          notifyBleAck(cmd.cmd_id, 1);
        }
      }
    } else if (cmd.opcode == OB_OPCODE_SET_INTERVAL) {
      if (cmd.arg < 5 || cmd.arg > 3600) {
        notifyBleAck(cmd.cmd_id, 2);
      } else {
        uint8_t p[2];
        writeU16BE(p, cmd.arg);
        if (!enqueueCommand(CMD_SET_INTERVAL, 2, p, true, cmd.cmd_id)) {
          notifyBleAck(cmd.cmd_id, 1);
        }
      }
    } else {
      notifyBleAck(cmd.cmd_id, 2);
    }
  }
}

void gestionarColaComandos(unsigned long ahora) {
  if (cmdQueueCount == 0)
    return;

  QueuedCommand &front = cmdQueue[cmdQueueHead];

  if (escuchaContinua) {
    if (!front.inFlight) {
      transmitFrontCommand(ahora);
    } else if ((unsigned long)(ahora - front.lastTxMs) >=
               CONT_LISTEN_RETRY_MS) {
      if (front.retries >= MAX_CMD_RETRIES) {
        if (front.fromBle)
          notifyBleAck(front.bleCmdId, 3);
        popFrontCommand();
      } else {
        transmitFrontCommand(ahora);
      }
    }
  } else {
    if (enVentanaRxCollar) {
      if (!front.inFlight && (unsigned long)(ahora - inicioVentanaRxMs) <=
                                 RX_WINDOW_TX_DEADLINE_MS) {
        transmitFrontCommand(ahora);
      } else if (front.inFlight && (unsigned long)(ahora - front.lastTxMs) >=
                                       RX_WINDOW_ACK_WAIT_MS) {
        enVentanaRxCollar = false;
        if (front.retries >= MAX_CMD_RETRIES) {
          if (front.fromBle)
            notifyBleAck(front.bleCmdId, 3);
          popFrontCommand();
        } else {
          front.inFlight = false;
        }
      }
    }
  }
}

void manejarTelemetria(const ParsedTelemetry &t, unsigned long ahora) {
  if (t.reinicio) {
    seqHistory.reset();
  } else if (tieneTelemetria && seqHistory.isDuplicate(t.seq)) {
    return;
  }

  seqHistory.record(t.seq);
  tieneTelemetria = true;
  collarOnline = true;
  ultimaRecepcionMs = ahora;

  if (alertaOfflineActiva) {
    alertaOfflineActiva = false;
    digitalWrite(PIN_BUZZER, LOW);
  }

  escuchaContinua = t.escuchaContinua;
  modoAhorro = t.modoAhorro;
  ultimaLatE6 = t.latE6;
  ultimaLonE6 = t.lonE6;
  ultimoFixBle = mapProtoFixToBleFix(t.fixRaw);
  ultimoHdopX100 = t.hasGpsQuality ? t.hdopX100 : 0xFFFF;
  ultimaBateria = t.batteryPct;
  ultimaFixAgeS = t.fixAgeS;
  ultimoRssi = radio->lastRssi();
  ultimoSnr = radio->lastSnr();

  if (t.hasFwVersion) {
    tieneFwVersion = true;
    fwVersion[0] = t.fwMajor;
    fwVersion[1] = t.fwMinor;
    fwVersion[2] = t.fwPatch;
  } else if (!fwSolicitadoAlInicio) {
    fwSolicitadoAlInicio = true;
    enqueueCommand(CMD_REQUEST_TELEMETRY, 0, NULL, false, 0);
  }

  ledPulsoActivo = true;
  ledPulsoFinMs = ahora + 30UL;
  digitalWrite(PIN_LED, HIGH);

#if !MODO_SIMULACION
  Serial.printf("[UNIDAD] RX seq=%u fix=%u bat=%u rssi=%d snr=%d\n", t.seq,
                t.fixRaw, t.batteryPct, ultimoRssi, ultimoSnr);
#endif

  notifyBleLocation(ahora);
  notifyBleStatus(true, (t.fixAgeS == 0xFFFF) ? 0 : t.fixAgeS);

  if (!escuchaContinua) {
    enVentanaRxCollar = true;
    inicioVentanaRxMs = ahora;
    finVentanaRxMs = ahora + 500UL;
    if (cmdQueueCount > 0 && !cmdQueue[cmdQueueHead].inFlight) {
      transmitFrontCommand(ahora);
    }
  }
}

void manejarAck(const ParsedAck &ack, unsigned long ahora) {
  collarOnline = true;
  ultimaRecepcionMs = ahora;
  ultimoRssi = radio->lastRssi();
  ultimoSnr = radio->lastSnr();

  if (alertaOfflineActiva) {
    alertaOfflineActiva = false;
    digitalWrite(PIN_BUZZER, LOW);
  }

  if (cmdQueueCount == 0)
    return;
  QueuedCommand &front = cmdQueue[cmdQueueHead];
  if (!front.inFlight || front.cmdId != ack.cmdId ||
      front.cmdCode != ack.cmdCode) {
    return;
  }

  if (ack.cmdCode == CMD_SET_INTERVAL && ack.result == ACK_OK &&
      front.plen == 2) {
    intervaloConocidoS = readU16BE(front.params);
    tieneIntervaloConocido = true;
  }

#if !MODO_SIMULACION
  Serial.printf("[UNIDAD] ACK id=%u code=0x%02X res=0x%02X\n", ack.cmdId,
                ack.cmdCode, ack.result);
#endif

  if (front.fromBle) {
    notifyBleAck(front.bleCmdId, mapLoraAckToBleResult(ack.result));
  }

  popFrontCommand();

  if (!escuchaContinua && enVentanaRxCollar && cmdQueueCount > 0) {
    inicioVentanaRxMs = ahora;
    finVentanaRxMs = ahora + 500UL;
    transmitFrontCommand(ahora);
  }
}

void setup() {
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_LED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  Serial.begin(115200);
  bool radioOk = radio->begin();
#if !MODO_SIMULACION
  Serial.println(radioOk ? "[UNIDAD] LoRa OK" : "[UNIDAD] LoRa ERROR");
#else
  (void)radioOk;
#endif

#if ACTIVAR_BLE
  uint8_t devMac[6] = {0};
  esp_read_mac(devMac, ESP_MAC_BT);
  char bleName[16];
  snprintf(bleName, sizeof(bleName), "OB-%02X%02X", devMac[4], devMac[5]);

  BLEDevice::init(bleName);
  BLEServer *pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServidorCallbacks());

  // 30 handles para alojar las 8 características + descriptores CCCD (BLE2902)
  BLEService *pService = pServer->createService(BLEUUID(OB_UUID_STR_SERVICE), 30);

  // 4 características fijas obligatorias del Perfil BLE v1
  BLECharacteristic *pCharProductId = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_PRODUCT_ID), BLECharacteristic::PROPERTY_READ);
  pCharProductId->setValue("ob.lora.unit");

  BLECharacteristic *pCharDeviceUid = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_DEVICE_UID), BLECharacteristic::PROPERTY_READ);
  pCharDeviceUid->setValue(devMac, 6);

  BLECharacteristic *pCharProtoVer = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_PROTO_VERSION), BLECharacteristic::PROPERTY_READ);
  uint8_t protoVer = 1;
  pCharProtoVer->setValue(&protoVer, 1);

  BLECharacteristic *pCharFwVer = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_FW_VERSION), BLECharacteristic::PROPERTY_READ);
  pCharFwVer->setValue("1.0.0");

  // 4 características dinámicas de telemetría y comandos
  pCharLocation = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_LOCATION),
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pCharLocation->addDescriptor(new BLE2902());

  pCharStatus = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_STATUS),
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pCharStatus->addDescriptor(new BLE2902());

  pCharCommand = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_COMMAND), BLECharacteristic::PROPERTY_WRITE);
  pCharCommand->setCallbacks(new ComandoCallback());

  pCharAck = pService->createCharacteristic(
      BLEUUID(OB_UUID_STR_ACK),
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pCharAck->addDescriptor(new BLE2902());

  pService->start();

  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  BLEAdvertisementData advData;
  advData.setFlags(0x06);
  advData.setCompleteServices(BLEUUID(OB_UUID_STR_SERVICE));
  pAdvertising->setAdvertisementData(advData);

  BLEAdvertisementData scanRespData;
  scanRespData.setName(bleName);
  pAdvertising->setScanResponseData(scanRespData);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinInterval(160); // 100 ms (0.625 ms * 160)
  pAdvertising->setMaxInterval(400); // 250 ms
  BLEDevice::startAdvertising();
  #if !MODO_SIMULACION
    Serial.printf("[BLE] Publicitando como %s\n", bleName);
  #endif
#endif

#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
  if (esp_task_wdt_status(NULL) == ESP_ERR_NOT_FOUND) {
    esp_task_wdt_add(NULL);
  }
#else
  esp_task_wdt_init(8, true);
  esp_task_wdt_add(NULL);
#endif
}

void loop() {
  unsigned long ahora = millis();

  if (ledPulsoActivo && (long)(ahora - ledPulsoFinMs) >= 0L) {
    ledPulsoActivo = false;
    digitalWrite(PIN_LED, LOW);
  }

  if (alertaOfflineActiva && (long)(ahora - alertaOfflineFinMs) >= 0L) {
    alertaOfflineActiva = false;
    digitalWrite(PIN_BUZZER, LOW);
  }

  procesarComandosBlePendientes();

  uint8_t rxFrame[FRAME_MAX_LEN];
  uint8_t rxLen = radio->receive(rxFrame, sizeof(rxFrame));
  if (rxLen > 0) {
    uint8_t frameType = 0;
    ParsedTelemetry telem;
    ParsedAck ack;
    if (validateAndParseUnitFrame(rxFrame, rxLen, LINKED_DEV_ID, frameType,
                                  telem, ack)) {
      if (frameType == TYPE_TELEMETRY) {
        manejarTelemetria(telem, ahora);
      } else if (frameType == TYPE_ACK) {
        manejarAck(ack, ahora);
      }
    }
  }

  gestionarColaComandos(ahora);

  if (!escuchaContinua && enVentanaRxCollar &&
      (cmdQueueCount == 0 || !cmdQueue[cmdQueueHead].inFlight) &&
      (long)(ahora - finVentanaRxMs) >= 0L) {
    enVentanaRxCollar = false;
  }

  if (collarOnline) {
    uint32_t tOfflineMs = computeOfflineTimeoutMs(
        tieneIntervaloConocido, intervaloConocidoS, modoAhorro);
    if ((unsigned long)(ahora - ultimaRecepcionMs) > tOfflineMs) {
      collarOnline = false;
      alertaOfflineActiva = true;
      alertaOfflineFinMs = ahora + OFFLINE_BEEP_MS;
      digitalWrite(PIN_BUZZER, HIGH);
      unsigned long elapsedS = (ahora - ultimaRecepcionMs) / 1000UL;
      uint16_t ageS = (elapsedS > 65535UL) ? 65535 : (uint16_t)elapsedS;
#if !MODO_SIMULACION
      Serial.printf("[UNIDAD] Collar OFFLINE (%lus sin tramas)\n", elapsedS);
#endif
      notifyBleStatus(false, ageS);
    }
  }

  esp_task_wdt_reset();
}
