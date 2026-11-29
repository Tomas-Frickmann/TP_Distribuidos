const fs = require('fs');
const path = require('path');
const vectorsPath = process.argv[2] || path.join(__dirname, 'ble-test-vectors.json');
const vectors = JSON.parse(fs.readFileSync(vectorsPath, 'utf8'));

console.log('Testing cases from ble-test-vectors.json:\n');
let allPassed = true;

for (const tc of vectors.cases) {
  let buf;
  if (tc.characteristic === 'LOCATION') {
    buf = Buffer.alloc(16);
    const lat_e7 = Math.round(tc.fields.lat * 1e7);
    const lon_e7 = Math.round(tc.fields.lon * 1e7);
    const hdop_x100 = tc.fields.hdop === null ? 0xffff : Math.round(tc.fields.hdop * 100);
    const fix = tc.fields.fix;
    const reserved = 0;
    const ts = tc.fields.ts;

    buf.writeInt32LE(lat_e7, 0);
    buf.writeInt32LE(lon_e7, 4);
    buf.writeUInt16LE(hdop_x100, 8);
    buf.writeUInt8(fix, 10);
    buf.writeUInt8(reserved, 11);
    buf.writeUInt32LE(ts, 12);
  } else if (tc.characteristic === 'STATUS') {
    buf = Buffer.alloc(8);
    const bat = tc.fields.battery_pct === null ? 255 : tc.fields.battery_pct;
    const rssi = tc.fields.link_rssi_dbm;
    const snr = tc.fields.link_snr_db;
    const flags = tc.fields.collar_online ? 1 : 0;
    const seq = tc.fields.seq;
    const age = tc.fields.age_s;

    buf.writeUInt8(bat, 0);
    buf.writeInt8(rssi, 1);
    buf.writeInt8(snr, 2);
    buf.writeUInt8(flags, 3);
    buf.writeUInt16LE(seq, 4);
    buf.writeUInt16LE(age, 6);
  } else if (tc.characteristic === 'COMMAND') {
    buf = Buffer.alloc(5);
    buf.writeUInt16LE(tc.fields.cmd_id, 0);
    buf.writeUInt8(tc.fields.opcode, 2);
    buf.writeUInt16LE(tc.fields.arg, 3);
  } else if (tc.characteristic === 'COMMAND_ACK') {
    buf = Buffer.alloc(3);
    buf.writeUInt16LE(tc.fields.cmd_id, 0);
    buf.writeUInt8(tc.fields.result, 2);
  }

  const generatedHex = buf.toString('hex');
  const expectedHex = tc.hex.replace(/\s+/g, '');
  const pass = generatedHex.toLowerCase() === expectedHex.toLowerCase();
  if (!pass) allPassed = false;
  console.log(`Case ${tc.id} (${tc.characteristic}): ${pass ? 'PASS ✅' : 'FAIL ❌'}`);
  if (!pass) {
    console.log('  Expected:', expectedHex);
    console.log('  Got:     ', generatedHex);
  }
}
console.log('\nFinal Verdict:', allPassed ? 'ALL TEST VECTORS PASSED 100%!' : 'SOME FAILED');
