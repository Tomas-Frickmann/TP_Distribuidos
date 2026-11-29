param(
  [string]$Port = "",
  [int]$BaudRate = 115200,
  [int]$DevId = 0x0701,
  [int]$IntervalSec = 5
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Get-Crc16CcittFalse {
  param([byte[]]$Bytes, [int]$Offset, [int]$Length)
  [uint16]$crc = 0xFFFF
  for ($i = $Offset; $i -lt ($Offset + $Length); $i++) {
    $crc = $crc -bxor ([uint16]$Bytes[$i] -shl 8)
    for ($b = 0; $b -lt 8; $b++) {
      if (($crc -band 0x8000) -ne 0) {
        $crc = (($crc -shl 1) -band 0xFFFF) -bxor 0x1021
      } else {
        $crc = ($crc -shl 1) -band 0xFFFF
      }
    }
  }
  return $crc
}

function New-TelemetryFrame {
  param([uint16]$Id, [uint16]$Seq, [int32]$LatE6, [int32]$LonE6, [byte]$BatPct)
  $pkt = New-Object byte[] 23
  $pkt[0] = 0xAA
  $pkt[1] = 0x55
  $pkt[2] = 0x01
  $pkt[3] = 0x01
  $pkt[4] = 23
  $pkt[5] = [byte](($Id -shr 8) -band 0xFF)
  $pkt[6] = [byte]($Id -band 0xFF)
  $pkt[7] = [byte](($Seq -shr 8) -band 0xFF)
  $pkt[8] = [byte]($Seq -band 0xFF)
  $pkt[9] = 0x02 # Fix 3D
  $pkt[10] = [byte](($LatE6 -shr 24) -band 0xFF)
  $pkt[11] = [byte](($LatE6 -shr 16) -band 0xFF)
  $pkt[12] = [byte](($LatE6 -shr 8) -band 0xFF)
  $pkt[13] = [byte]($LatE6 -band 0xFF)
  $pkt[14] = [byte](($LonE6 -shr 24) -band 0xFF)
  $pkt[15] = [byte](($LonE6 -shr 16) -band 0xFF)
  $pkt[16] = [byte](($LonE6 -shr 8) -band 0xFF)
  $pkt[17] = [byte]($LonE6 -band 0xFF)
  $pkt[18] = $BatPct
  $pkt[19] = 0x00
  $pkt[20] = 0x01 # fix_age = 1s
  $crc = Get-Crc16CcittFalse -Bytes $pkt -Offset 2 -Length 19
  $pkt[21] = [byte](($crc -shr 8) -band 0xFF)
  $pkt[22] = [byte]($crc -band 0xFF)
  return $pkt
}

function New-AckFrame {
  param([uint16]$Id, [byte]$CmdId, [byte]$CmdCode, [byte]$Result)
  $ack = New-Object byte[] 12
  $ack[0] = 0xAA
  $ack[1] = 0x55
  $ack[2] = 0x01
  $ack[3] = 0x03
  $ack[4] = 12
  $ack[5] = [byte](($Id -shr 8) -band 0xFF)
  $ack[6] = [byte]($Id -band 0xFF)
  $ack[7] = $CmdId
  $ack[8] = $CmdCode
  $ack[9] = $Result
  $crc = Get-Crc16CcittFalse -Bytes $ack -Offset 2 -Length 8
  $ack[10] = [byte](($crc -shr 8) -band 0xFF)
  $ack[11] = [byte]($crc -band 0xFF)
  return $ack
}

$ports = [System.IO.Ports.SerialPort]::GetPortNames()
if ([string]::IsNullOrWhiteSpace($Port)) {
  if ($ports.Count -eq 0) {
    Write-Host "No se detectaron puertos COM. Conectá el ESP32 por USB y cerrá el Monitor Serie de Arduino IDE." -ForegroundColor Red
    exit 1
  }
  Write-Host "Puertos COM disponibles: $($ports -join ', ')" -ForegroundColor Cyan
  $Port = $ports[0]
  Write-Host "Usando automáticamente: $Port (podés elegir otro con -Port COMx)" -ForegroundColor Yellow
}

$sp = New-Object System.IO.Ports.SerialPort $Port, $BaudRate, ([System.IO.Ports.Parity]::None), 8, ([System.IO.Ports.StopBits]::One)
$sp.ReadTimeout = 50
$sp.DtrEnable = $false
$sp.RtsEnable = $false

# Ruta de ejemplo en Buenos Aires (Obelisco, Av. Corrientes, Teatro Colón, Plaza de Mayo)
$route = @(
  @{ Lat = -34603722; Lon = -58381592; Name = "Obelisco" },
  @{ Lat = -34604850; Lon = -58382900; Name = "Av. Corrientes" },
  @{ Lat = -34601080; Lon = -58383100; Name = "Teatro Colon" },
  @{ Lat = -34608300; Lon = -58371500; Name = "Plaza de Mayo" }
)

$seq = 0
$idx = 0
$bat = 95
$lastTx = [DateTime]::MinValue
$rxBuffer = New-Object System.Collections.Generic.List[byte]

try {
  $sp.Open()
  Write-Host "============================================================" -ForegroundColor Green
  Write-Host " Simulador Collar -> ESP32 conectado en $Port ($BaudRate bps)" -ForegroundColor Green
  Write-Host " DEV_ID: 0x$($DevId.ToString('X4')) | Intervalo inicial: $IntervalSec s" -ForegroundColor Green
  Write-Host " Presioná Ctrl+C para detener. (Cerrá Arduino Monitor Serie)" -ForegroundColor Green
  Write-Host "============================================================" -ForegroundColor Green

  while ($true) {
    $now = [DateTime]::UtcNow
    if (($now - $lastTx).TotalSeconds -ge $IntervalSec) {
      $lastTx = $now
      $pt = $route[$idx]
      $idx = ($idx + 1) % $route.Count
      $frame = New-TelemetryFrame -Id $DevId -Seq $seq -LatE6 $pt.Lat -LonE6 $pt.Lon -BatPct ([byte]$bat)
      $sp.Write($frame, 0, $frame.Length)
      $hex = ($frame | ForEach-Object { $_.ToString("X2") }) -join " "
      Write-Host "[TX COLLAR -> ESP32] seq=$seq ($($pt.Name)) bat=$bat% | $hex" -ForegroundColor Cyan
      $seq = ($seq + 1) % 65536
      if ($bat -gt 20) { $bat-- } else { $bat = 95 }
    }

    while ($sp.BytesToRead -gt 0) {
      $b = $sp.ReadByte()
      if ($b -ge 0) { $rxBuffer.Add([byte]$b) }
    }

    # Procesar buffer buscando tramas binarias AA 55 o líneas de texto del ESP32
    while ($rxBuffer.Count -gt 0) {
      if ($rxBuffer.Count -ge 2 -and $rxBuffer[0] -eq 0xAA -and $rxBuffer[1] -eq 0x55) {
        if ($rxBuffer.Count -lt 12) { break }
        $frameLen = [int]$rxBuffer[4]
        if ($frameLen -lt 12 -or $frameLen -gt 64) {
          $rxBuffer.RemoveAt(0)
          continue
        }
        if ($rxBuffer.Count -lt $frameLen) { break }

        $raw = $rxBuffer.GetRange(0, $frameLen).ToArray()
        $crcCalc = Get-Crc16CcittFalse -Bytes $raw -Offset 2 -Length ($frameLen - 4)
        $crcRecv = ([uint16]$raw[$frameLen - 2] -shl 8) -bor $raw[$frameLen - 1]
        if ($crcCalc -eq $crcRecv -and $raw[2] -eq 0x01 -and $raw[3] -eq 0x02) {
          $rxBuffer.RemoveRange(0, $frameLen)
          $cmdId = $raw[7]
          $cmdCode = $raw[8]
          $plen = $raw[9]
          $desc = "CMD=0x$($cmdCode.ToString('X2'))"
          if ($cmdCode -eq 0x01 -and $plen -ge 2) {
            $newInt = ([int]$raw[10] -shl 8) -bor $raw[11]
            $IntervalSec = [Math]::Max(2, $newInt)
            $desc = "SET_INTERVAL(${newInt}s)"
          } elseif ($cmdCode -eq 0x02 -and $plen -ge 1) {
            $dur = [int]$raw[10]
            $desc = "FIND_ME(${dur}s)"
          } elseif ($cmdCode -eq 0x03) {
            $desc = "REQUEST_TELEMETRY"
          }
          Write-Host "[RX CMD DEL ESP32] id=$cmdId $desc -> Enviando ACK OK..." -ForegroundColor Magenta
          $ack = New-AckFrame -Id $DevId -CmdId $cmdId -CmdCode $cmdCode -Result 0x00
          $sp.Write($ack, 0, $ack.Length)
          continue
        } else {
          $rxBuffer.RemoveAt(0)
          continue
        }
      }

      $nlIdx = $rxBuffer.IndexOf([byte]10)
      if ($nlIdx -ge 0) {
        $lineBytes = $rxBuffer.GetRange(0, $nlIdx + 1).ToArray()
        $rxBuffer.RemoveRange(0, $nlIdx + 1)
        $text = [System.Text.Encoding]::UTF8.GetString($lineBytes).Trim()
        if ($text.Length -gt 0) {
          Write-Host "[ESP32 LOG] $text" -ForegroundColor Gray
        }
      } else {
        if ($rxBuffer[0] -eq 0xAA) { break }
        # Esperar fin de línea si aún no llegó
        if ($rxBuffer.Count -gt 200) { $rxBuffer.Clear() }
        break
      }
    }

    Start-Sleep -Milliseconds 100
  }
} finally {
  if ($sp.IsOpen) { $sp.Close() }
}
