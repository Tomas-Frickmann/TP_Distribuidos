// =========================================================================================
// TP Final IoT — Collar (Arduino Nano v3)
// Grupo 7 (Frickmann) — Cumple TP FINAL CONSIGNA v1.4 + ESPECIFICACION_INTEROPERABILIDAD_COMPLETA.md
// =========================================================================================

// 1 = Simulación por puerto serie (115200 8N1 bytes crudos); 0 = LoRa SX1278 + GPS u-blox
#define MODO_SIMULACION 1

// Firmware version (TLV 0x01)
#define FW_MAJOR 1
#define FW_MINOR 0
#define FW_PATCH 0

// DEV_ID configurable: (numero_grupo << 8) | numero_collar
#define CONFIG_DEV_ID 0x0701

#include <Arduino.h>
#include <avr/wdt.h>
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <TinyGPS++.h>

#if !MODO_SIMULACION
#include <SPI.h>
#include <LoRa.h>
#include <SoftwareSerial.h>
static const uint8_t PIN_GPS_RX    = 4;
static const uint8_t PIN_GPS_TX    = 3;
static const uint8_t PIN_LORA_SS   = 10;
static const uint8_t PIN_LORA_RST  = 9;
static const uint8_t PIN_LORA_DIO0 = 2;
SoftwareSerial gpsSerial(PIN_GPS_RX, PIN_GPS_TX);
#endif

// Forward declarations para compatibilidad con el preprocesador de Arduino/Wokwi
struct ParsedCommand;

// Pines (coinciden con firmware/collar_nano/diagram.json)
static const uint8_t PIN_LED    = 7;
static const uint8_t PIN_BUZZER = 8;

static const uint16_t DEV_ID = CONFIG_DEV_ID;
static const unsigned long RX_WINDOW_MS = 500UL;

// -----------------------------------------------------------------------------------------
// Constantes y utilidades del protocolo común (AA 55, VER=0x01, CRC-16/CCITT-FALSE)
// -----------------------------------------------------------------------------------------
static const uint8_t  PROTO_SYNC_0        = 0xAA;
static const uint8_t  PROTO_SYNC_1        = 0x55;
static const uint8_t  PROTO_VER           = 0x01;

static const uint8_t  FRAME_MIN_LEN       = 12;
static const uint8_t  FRAME_MAX_LEN       = 64;
static const uint8_t  CMD_HEADER_LEN      = 12;
static const uint8_t  ACK_FIXED_LEN       = 12;

static const uint8_t  TYPE_TELEMETRY      = 0x01;
static const uint8_t  TYPE_COMMAND        = 0x02;
static const uint8_t  TYPE_ACK            = 0x03;

static const uint8_t  FLAG_FIX_NONE       = 0x00;
static const uint8_t  FLAG_FIX_2D         = 0x01;
static const uint8_t  FLAG_FIX_3D         = 0x02;
static const uint8_t  FLAG_REINICIO       = 0x10;

static const uint8_t  TLV_FW_VERSION      = 0x01; // L=3: major, minor, patch

static const uint8_t  CMD_SET_INTERVAL      = 0x01; // PLEN=2, u16 (5..3600 s)
static const uint8_t  CMD_FIND_ME           = 0x02; // PLEN=1, u8 (0..60 s)
static const uint8_t  CMD_REQUEST_TELEMETRY = 0x03; // PLEN=0

static const uint8_t  ACK_OK              = 0x00;
static const uint8_t  ACK_UNSUPPORTED     = 0x01;
static const uint8_t  ACK_INVALID_PARAM   = 0x02;

struct ParsedCommand {
  uint16_t devId;
  uint8_t  cmdId;
  uint8_t  cmdCode;
  uint8_t  plen;
  const uint8_t* params;
};

static inline uint16_t crc16CcittFalse(const uint8_t* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= ((uint16_t)data[i] << 8);
    for (uint8_t b = 0; b < 8; b++) {
      if (crc & 0x8000) crc = (crc << 1) ^ 0x1021;
      else crc <<= 1;
    }
  }
  return crc;
}

static inline uint16_t readU16BE(const uint8_t* p) {
  return ((uint16_t)p[0] << 8) | (uint16_t)p[1];
}

static inline void writeU16BE(uint8_t* p, uint16_t v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)(v & 0xFF);
}

static inline void writeI32BE(uint8_t* p, int32_t v) {
  uint32_t u = (uint32_t)v;
  p[0] = (uint8_t)(u >> 24);
  p[1] = (uint8_t)(u >> 16);
  p[2] = (uint8_t)(u >> 8);
  p[3] = (uint8_t)(u & 0xFF);
}

// Validación estricta de 7 pasos: SYNC -> VER -> LEN -> CRC-16 -> TYPE -> DEV_ID -> PLEN
bool validateAndParseCommand(const uint8_t* buf, size_t len, uint16_t ownDevId, ParsedCommand& out) {
  if (!buf || len < FRAME_MIN_LEN || len > FRAME_MAX_LEN) return false;
  if (buf[0] != PROTO_SYNC_0 || buf[1] != PROTO_SYNC_1) return false;
  if (buf[2] != PROTO_VER) return false;
  if (buf[4] != (uint8_t)len) return false;
  uint16_t crcCalc = crc16CcittFalse(buf + 2, len - 4);
  uint16_t crcRecv = readU16BE(buf + len - 2);
  if (crcCalc != crcRecv) return false;
  if (buf[3] != TYPE_COMMAND) return false;
  uint16_t devId = readU16BE(buf + 5);
  if (devId != ownDevId) return false;
  uint8_t plen = buf[9];
  if ((size_t)(CMD_HEADER_LEN + plen) != len) return false;

  out.devId   = devId;
  out.cmdId   = buf[7];
  out.cmdCode = buf[8];
  out.plen    = plen;
  out.params  = (plen > 0) ? (buf + 10) : NULL;
  return true;
}

uint8_t buildAckFrame(uint8_t* out, uint16_t devId, uint8_t cmdId, uint8_t cmdCode, uint8_t result) {
  out[0] = PROTO_SYNC_0;
  out[1] = PROTO_SYNC_1;
  out[2] = PROTO_VER;
  out[3] = TYPE_ACK;
  out[4] = ACK_FIXED_LEN;
  writeU16BE(out + 5, devId);
  out[7] = cmdId;
  out[8] = cmdCode;
  out[9] = result;
  uint16_t crc = crc16CcittFalse(out + 2, ACK_FIXED_LEN - 4);
  writeU16BE(out + 10, crc);
  return ACK_FIXED_LEN;
}

uint8_t buildTelemetryFrame(
    uint8_t* out,
    uint16_t devId,
    uint16_t seq,
    uint8_t flags,
    int32_t latE6,
    int32_t lonE6,
    uint8_t batteryPct,
    uint16_t fixAgeS,
    bool includeFwVersion,
    uint8_t fwMajor,
    uint8_t fwMinor,
    uint8_t fwPatch) {
  uint8_t idx = 21;

  if (includeFwVersion && (idx + 5 + 2 <= FRAME_MAX_LEN)) {
    out[idx++] = TLV_FW_VERSION;
    out[idx++] = 3;
    out[idx++] = fwMajor;
    out[idx++] = fwMinor;
    out[idx++] = fwPatch;
  }

  uint8_t totalLen = (uint8_t)(idx + 2);
  out[0] = PROTO_SYNC_0;
  out[1] = PROTO_SYNC_1;
  out[2] = PROTO_VER;
  out[3] = TYPE_TELEMETRY;
  out[4] = totalLen;
  writeU16BE(out + 5, devId);
  writeU16BE(out + 7, seq);
  out[9] = flags;
  writeI32BE(out + 10, (flags & 0x03) == FLAG_FIX_NONE ? 0 : latE6);
  writeI32BE(out + 14, (flags & 0x03) == FLAG_FIX_NONE ? 0 : lonE6);
  out[18] = batteryPct;
  writeU16BE(out + 19, fixAgeS);

  uint16_t crc = crc16CcittFalse(out + 2, totalLen - 4);
  writeU16BE(out + idx, crc);
  return totalLen;
}

// -----------------------------------------------------------------------------------------
// Capa de abstracción Radio (RadioLoRa / RadioSim)
// -----------------------------------------------------------------------------------------
class Radio {
 public:
  virtual ~Radio() {}
  virtual bool begin() = 0;
  virtual bool send(const uint8_t* data, uint8_t len) = 0;
  virtual uint8_t receive(uint8_t* outBuf, uint8_t maxLen) = 0;
};

#if !MODO_SIMULACION
class RadioLoRa : public Radio {
 public:
  bool begin() override {
    LoRa.setPins(PIN_LORA_SS, PIN_LORA_RST, PIN_LORA_DIO0);
    if (!LoRa.begin(433175000L)) return false;
    LoRa.setSpreadingFactor(7);
    LoRa.setSignalBandwidth(125E3);
    LoRa.setCodingRate4(5);
    LoRa.setSyncWord(0x12);
    LoRa.setTxPower(14);
    LoRa.setPreambleLength(8);
    LoRa.enableCrc();
    return true;
  }

  bool send(const uint8_t* data, uint8_t len) override {
    if (!data || len == 0 || len > FRAME_MAX_LEN) return false;
    LoRa.beginPacket();
    LoRa.write(data, len);
    return LoRa.endPacket() == 1;
  }

  uint8_t receive(uint8_t* outBuf, uint8_t maxLen) override {
    int packetSize = LoRa.parsePacket();
    if (packetSize <= 0) return 0;
    if (packetSize > maxLen) {
      while (LoRa.available()) (void)LoRa.read();
      return 0;
    }
    uint8_t count = 0;
    while (LoRa.available() && count < maxLen) {
      outBuf[count++] = (uint8_t)LoRa.read();
    }
    return count;
  }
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

  bool send(const uint8_t* data, uint8_t len) override {
    if (!data || len == 0 || len > FRAME_MAX_LEN) return false;
    Serial.write(data, len);
    Serial.flush();
    return true;
  }

  // Re-sincronización AA 55 sobre flujo serie (115200 8N1 bytes crudos)
  uint8_t receive(uint8_t* outBuf, uint8_t maxLen) override {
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
      if (rxLen_ < 2) return 0;
      if (rxBuf_[1] != PROTO_SYNC_1) {
        consume(1);
        continue;
      }
      if (rxLen_ < 5) return 0;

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
        if (rxLen_ < frameLen) return 0;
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
Radio* radio = &radioImpl;

// -----------------------------------------------------------------------------------------
// Estado del Collar y GPS (TinyGPS++)
// -----------------------------------------------------------------------------------------
TinyGPSPlus gps;

uint16_t intervaloSegundos          = 60;
uint16_t numeroSecuencia            = 0;
uint8_t  tramasReinicioRestantes    = 3;
uint8_t  porcentajeBateria          = 92;

unsigned long ultimoEnvioMs               = 0;
bool          primeraTransmisionPendiente = true;
unsigned long finVentanaRxMs              = 0;
bool          ventanaRxAbierta            = false;

bool          findMeActivo = false;
unsigned long finFindMeMs  = 0;

// Idempotencia por CMD_ID
bool    tieneUltimoCmd  = false;
uint8_t ultimoCmdId     = 0;
uint8_t ultimoCmdCode   = 0;
uint8_t ultimoCmdResult = ACK_OK;

#if MODO_SIMULACION
static const int32_t RUTA_LAT_E6[] = { -34603722L, -34604850L, -34607500L, -34608300L };
static const int32_t RUTA_LON_E6[] = { -58381592L, -58382900L, -58385600L, -58371500L };
static const uint8_t RUTA_LEN = 4;
uint8_t puntoRutaIdx = 0;
unsigned long ultimoNmeaMs = 0;

void nmeaPutStr(char* buf, uint8_t& pos, uint8_t maxLen, const char* s) {
  while (*s && pos + 1 < maxLen) buf[pos++] = *s++;
}

void nmeaPutUInt(char* buf, uint8_t& pos, uint8_t maxLen, uint32_t val, uint8_t width) {
  char tmp[10];
  for (int8_t i = (int8_t)width - 1; i >= 0; i--) {
    tmp[i] = (char)('0' + (val % 10UL));
    val /= 10UL;
  }
  for (uint8_t i = 0; i < width && pos + 1 < maxLen; i++) buf[pos++] = tmp[i];
}

void nmeaFeedSentence(const char* body) {
  uint8_t cs = 0;
  gps.encode('$');
  for (uint8_t i = 0; body[i] != '\0'; i++) {
    cs ^= (uint8_t)body[i];
    gps.encode(body[i]);
  }
  const char hex[] = "0123456789ABCDEF";
  gps.encode('*');
  gps.encode(hex[(cs >> 4) & 0x0F]);
  gps.encode(hex[cs & 0x0F]);
  gps.encode('\r');
  gps.encode('\n');
}

void alimentarNmeaSimulado(int32_t latE6, int32_t lonE6) {
  char body[84];

  char ns = (latE6 < 0) ? 'S' : 'N';
  char ew = (lonE6 < 0) ? 'W' : 'E';
  uint32_t absLat = (uint32_t)(latE6 < 0 ? -latE6 : latE6);
  uint32_t absLon = (uint32_t)(lonE6 < 0 ? -lonE6 : lonE6);

  uint16_t latDeg   = (uint16_t)(absLat / 1000000UL);
  uint32_t latMinE5 = ((absLat % 1000000UL) * 60UL + 5UL) / 10UL;
  uint16_t latMinI  = (uint16_t)(latMinE5 / 100000UL);
  uint32_t latMinF  = latMinE5 % 100000UL;

  uint16_t lonDeg   = (uint16_t)(absLon / 1000000UL);
  uint32_t lonMinE5 = ((absLon % 1000000UL) * 60UL + 5UL) / 10UL;
  uint16_t lonMinI  = (uint16_t)(lonMinE5 / 100000UL);
  uint32_t lonMinF  = lonMinE5 % 100000UL;

  // Sentencia $GPRMC
  uint8_t pos = 0;
  nmeaPutStr(body, pos, sizeof(body), "GPRMC,120000.00,A,");
  nmeaPutUInt(body, pos, sizeof(body), latDeg, 2);
  nmeaPutUInt(body, pos, sizeof(body), latMinI, 2);
  nmeaPutStr(body, pos, sizeof(body), ".");
  nmeaPutUInt(body, pos, sizeof(body), latMinF, 5);
  nmeaPutStr(body, pos, sizeof(body), ",");
  body[pos++] = ns;
  nmeaPutStr(body, pos, sizeof(body), ",");
  nmeaPutUInt(body, pos, sizeof(body), lonDeg, 3);
  nmeaPutUInt(body, pos, sizeof(body), lonMinI, 2);
  nmeaPutStr(body, pos, sizeof(body), ".");
  nmeaPutUInt(body, pos, sizeof(body), lonMinF, 5);
  nmeaPutStr(body, pos, sizeof(body), ",");
  body[pos++] = ew;
  nmeaPutStr(body, pos, sizeof(body), ",0.0,0.0,271126,,,A");
  body[pos] = '\0';
  nmeaFeedSentence(body);

  // Sentencia $GPGGA (aporta fix quality y satélites)
  pos = 0;
  nmeaPutStr(body, pos, sizeof(body), "GPGGA,120000.00,");
  nmeaPutUInt(body, pos, sizeof(body), latDeg, 2);
  nmeaPutUInt(body, pos, sizeof(body), latMinI, 2);
  nmeaPutStr(body, pos, sizeof(body), ".");
  nmeaPutUInt(body, pos, sizeof(body), latMinF, 5);
  nmeaPutStr(body, pos, sizeof(body), ",");
  body[pos++] = ns;
  nmeaPutStr(body, pos, sizeof(body), ",");
  nmeaPutUInt(body, pos, sizeof(body), lonDeg, 3);
  nmeaPutUInt(body, pos, sizeof(body), lonMinI, 2);
  nmeaPutStr(body, pos, sizeof(body), ".");
  nmeaPutUInt(body, pos, sizeof(body), lonMinF, 5);
  nmeaPutStr(body, pos, sizeof(body), ",");
  body[pos++] = ew;
  nmeaPutStr(body, pos, sizeof(body), ",1,08,1.2,25.0,M,0.0,M,,");
  body[pos] = '\0';
  nmeaFeedSentence(body);
}
#endif

void actualizarGps(unsigned long ahora) {
#if !MODO_SIMULACION
  (void)ahora;
  while (gpsSerial.available() > 0) {
    gps.encode((char)gpsSerial.read());
  }
#else
  if ((unsigned long)(ahora - ultimoNmeaMs) >= 1000UL) {
    ultimoNmeaMs = ahora;
    alimentarNmeaSimulado(RUTA_LAT_E6[puntoRutaIdx], RUTA_LON_E6[puntoRutaIdx]);
  }
#endif
}

void avanzarRutaSiSimulado() {
#if MODO_SIMULACION
  puntoRutaIdx = (uint8_t)((puntoRutaIdx + 1) % RUTA_LEN);
  alimentarNmeaSimulado(RUTA_LAT_E6[puntoRutaIdx], RUTA_LON_E6[puntoRutaIdx]);
#endif
}

void actualizarSalidasLocales() {
  digitalWrite(PIN_LED, (ventanaRxAbierta || findMeActivo) ? HIGH : LOW);
  digitalWrite(PIN_BUZZER, findMeActivo ? HIGH : LOW);
}

void abrirOExtenderVentanaRx(unsigned long ahora) {
  ventanaRxAbierta = true;
  finVentanaRxMs = ahora + RX_WINDOW_MS;
  actualizarSalidasLocales();
}

void enviarTelemetria(bool incluirFwPorSolicitud) {
  uint8_t fixTipo = FLAG_FIX_NONE;
  int32_t latE6 = 0;
  int32_t lonE6 = 0;
  uint16_t fixAgeS = 0xFFFF;

  if (gps.location.isValid()) {
    fixTipo = (gps.satellites.isValid() && gps.satellites.value() >= 4) ? FLAG_FIX_3D : FLAG_FIX_2D;
    double lat = gps.location.lat();
    double lon = gps.location.lng();
    latE6 = (int32_t)(lat >= 0.0 ? (lat * 1000000.0 + 0.5) : (lat * 1000000.0 - 0.5));
    lonE6 = (int32_t)(lon >= 0.0 ? (lon * 1000000.0 + 0.5) : (lon * 1000000.0 - 0.5));
    unsigned long ageS = gps.location.age() / 1000UL;
    fixAgeS = (ageS >= 65535UL) ? 0xFFFE : (uint16_t)ageS;
  }

  bool reinicio = (tramasReinicioRestantes > 0);
  if (reinicio) tramasReinicioRestantes--;

  uint8_t flags = (fixTipo & 0x03);
  if (reinicio) flags |= FLAG_REINICIO;

  bool incluirFw = reinicio || incluirFwPorSolicitud;

  uint8_t frame[FRAME_MAX_LEN];
  uint8_t frameLen = buildTelemetryFrame(
      frame, DEV_ID, numeroSecuencia++, flags,
      latE6, lonE6, porcentajeBateria, fixAgeS,
      incluirFw, FW_MAJOR, FW_MINOR, FW_PATCH);

  radio->send(frame, frameLen);
#if !MODO_SIMULACION
  Serial.print(F("[COLLAR] TX seq="));
  Serial.print(numeroSecuencia - 1);
  Serial.print(F(" fix="));
  Serial.println(fixTipo);
#endif
  abrirOExtenderVentanaRx(millis());
}

void enviarAck(uint8_t cmdId, uint8_t cmdCode, uint8_t result) {
  uint8_t ack[ACK_FIXED_LEN];
  buildAckFrame(ack, DEV_ID, cmdId, cmdCode, result);
  radio->send(ack, ACK_FIXED_LEN);
}

void procesarComando(const ParsedCommand& cmd, unsigned long ahora) {
  abrirOExtenderVentanaRx(ahora);

  if (tieneUltimoCmd && cmd.cmdId == ultimoCmdId) {
    enviarAck(ultimoCmdId, ultimoCmdCode, ultimoCmdResult);
    return;
  }

  uint8_t result = ACK_OK;
  bool enviarTelemetriaInmediata = false;

  switch (cmd.cmdCode) {
    case CMD_SET_INTERVAL: {
      if (cmd.plen != 2) {
        result = ACK_INVALID_PARAM;
      } else {
        uint16_t nuevoIntervalo = readU16BE(cmd.params);
        if (nuevoIntervalo < 5 || nuevoIntervalo > 3600) {
          result = ACK_INVALID_PARAM;
        } else {
          intervaloSegundos = nuevoIntervalo;
          result = ACK_OK;
        }
      }
      break;
    }

    case CMD_FIND_ME: {
      if (cmd.plen != 1) {
        result = ACK_INVALID_PARAM;
      } else {
        uint8_t seg = cmd.params[0];
        if (seg > 60) {
          result = ACK_INVALID_PARAM;
        } else if (seg == 0) {
          findMeActivo = false;
          actualizarSalidasLocales();
          result = ACK_OK;
        } else {
          findMeActivo = true;
          finFindMeMs = ahora + ((unsigned long)seg * 1000UL);
          actualizarSalidasLocales();
          result = ACK_OK;
        }
      }
      break;
    }

    case CMD_REQUEST_TELEMETRY: {
      if (cmd.plen != 0) {
        result = ACK_INVALID_PARAM;
      } else {
        result = ACK_OK;
        enviarTelemetriaInmediata = true;
      }
      break;
    }

    default:
      result = ACK_UNSUPPORTED;
      break;
  }

  tieneUltimoCmd  = true;
  ultimoCmdId     = cmd.cmdId;
  ultimoCmdCode   = cmd.cmdCode;
  ultimoCmdResult = result;

#if !MODO_SIMULACION
  Serial.print(F("[COLLAR] CMD id="));
  Serial.print(cmd.cmdId);
  Serial.print(F(" code=0x"));
  Serial.print(cmd.cmdCode, HEX);
  Serial.print(F(" res=0x"));
  Serial.println(result, HEX);
#endif

  enviarAck(cmd.cmdId, cmd.cmdCode, result);

  if (enviarTelemetriaInmediata) {
    enviarTelemetria(true);
    ultimoEnvioMs = millis();
  }
}

void setup() {
  wdt_disable();

  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_LED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  Serial.begin(115200);

#if !MODO_SIMULACION
  gpsSerial.begin(9600);
#else
  alimentarNmeaSimulado(RUTA_LAT_E6[0], RUTA_LON_E6[0]);
  ultimoNmeaMs = millis();
#endif

  bool radioOk = radio->begin();
#if !MODO_SIMULACION
  Serial.println(radioOk ? F("[COLLAR] LoRa OK") : F("[COLLAR] LoRa ERROR"));
#else
  (void)radioOk;
#endif
  wdt_enable(WDTO_8S);
}

void loop() {
  unsigned long ahora = millis();

  actualizarGps(ahora);

  unsigned long intervaloMs = (unsigned long)intervaloSegundos * 1000UL;
  if (primeraTransmisionPendiente || (unsigned long)(ahora - ultimoEnvioMs) >= intervaloMs) {
    primeraTransmisionPendiente = false;
    ultimoEnvioMs = ahora;
    enviarTelemetria(false);
    avanzarRutaSiSimulado();
  }

  if (ventanaRxAbierta && (long)(ahora - finVentanaRxMs) >= 0L) {
    ventanaRxAbierta = false;
    actualizarSalidasLocales();
  }

  if (ventanaRxAbierta) {
    uint8_t rxFrame[FRAME_MAX_LEN];
    uint8_t rxLen = radio->receive(rxFrame, sizeof(rxFrame));
    if (rxLen > 0) {
      ParsedCommand cmd;
      if (validateAndParseCommand(rxFrame, rxLen, DEV_ID, cmd)) {
        procesarComando(cmd, millis());
      }
    }
  }

  if (findMeActivo && (long)(ahora - finFindMeMs) >= 0L) {
    findMeActivo = false;
    actualizarSalidasLocales();
  }

  wdt_reset();
}
