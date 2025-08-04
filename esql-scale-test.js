const SSCJ = require('./index');
const cborX = require('cbor-x');

function performanceTest(size, description) {
  console.log(`\n=== ${description} (${size} rows) ===`);
  
  // Generate ESQL-like data matching the benchmark
  const esqlData = {
    values: Array.from({ length: size }, (_, i) => [
      `2023-12-01T${String(i % 24).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00.000Z`,
      `user_${Math.floor(i / 20) + 1}`,
      ["login", "logout", "view", "edit", "delete", "create"][i % 6],
      Math.floor(Math.random() * 5000) + 10,
      Math.random() > 0.1,
      Math.random() * 1000.0,
      Math.random() * 100.0
    ])
  };
  
  // SSCJ Test
  const sscj = new SSCJ();
  
  const sscjStart = process.hrtime.bigint();
  const encoded = sscj.encode(esqlData);
  const encodeEnd = process.hrtime.bigint();
  const decoded = sscj.decode(encoded);
  const decodeEnd = process.hrtime.bigint();
  
  const encodeTimeMs = Number(encodeEnd - sscjStart) / 1_000_000;
  const decodeTimeMs = Number(decodeEnd - encodeEnd) / 1_000_000;
  const totalTimeMs = Number(decodeEnd - sscjStart) / 1_000_000;
  
  // CBOR Test  
  const cborStart = process.hrtime.bigint();
  const cborEncoded = cborX.encode(esqlData);
  const cborEncodeEnd = process.hrtime.bigint();
  const cborDecoded = cborX.decode(cborEncoded);
  const cborDecodeEnd = process.hrtime.bigint();
  
  const cborEncodeTimeMs = Number(cborEncodeEnd - cborStart) / 1_000_000;
  const cborDecodeTimeMs = Number(cborDecodeEnd - cborEncodeEnd) / 1_000_000;
  const cborTotalTimeMs = Number(cborDecodeEnd - cborStart) / 1_000_000;
  
  console.log('SSCJ Results:');
  console.log(`  Encode: ${encodeTimeMs.toFixed(2)}ms`);
  console.log(`  Decode: ${decodeTimeMs.toFixed(2)}ms`);
  console.log(`  Total:  ${totalTimeMs.toFixed(2)}ms`);
  console.log(`  Size:   ${encoded.length} bytes`);
  console.log(`  Tuples: ${sscj.knownTuples.size}`);
  
  console.log('CBOR Results:');
  console.log(`  Encode: ${cborEncodeTimeMs.toFixed(2)}ms`);
  console.log(`  Decode: ${cborDecodeTimeMs.toFixed(2)}ms`);
  console.log(`  Total:  ${cborTotalTimeMs.toFixed(2)}ms`);
  console.log(`  Size:   ${cborEncoded.length} bytes`);
  
  console.log('Performance Ratios (SSCJ/CBOR):');
  console.log(`  Decode: ${(decodeTimeMs / cborDecodeTimeMs).toFixed(2)}x ${decodeTimeMs > cborDecodeTimeMs ? '(slower)' : '(faster)'}`);
  console.log(`  Total:  ${(totalTimeMs / cborTotalTimeMs).toFixed(2)}x ${totalTimeMs > cborTotalTimeMs ? '(slower)' : '(faster)'}`);
  console.log(`  Size:   ${(encoded.length / cborEncoded.length).toFixed(2)}x ${encoded.length > cborEncoded.length ? '(larger)' : '(smaller)'}`);
  
  return {
    sscj: { decode: decodeTimeMs, total: totalTimeMs, size: encoded.length },
    cbor: { decode: cborDecodeTimeMs, total: cborTotalTimeMs, size: cborEncoded.length }
  };
}

// Test SSCJ without known tuples
function testWithoutKnownTuples(size) {
  console.log(`\n=== Without Known Tuples (${size} rows) ===`);
  
  // Monkey patch to disable known tuples
  const originalEncodeArray = SSCJ.prototype._encodeArray;
  SSCJ.prototype._encodeArray = function(arr) {
    // Skip known tuples optimization
    if (arr.length === 0) {
      return Buffer.from([0xAF, 0]);
    }
    
    // Call the original logic but skip the known tuples check
    const firstType = this._inferType(arr[0]);
    let isHomogeneous = true;
    if (firstType === 'int32' || firstType === 'float64') {
      if (firstType === 'int32') {
        for (let i = 1; i < arr.length; i++) {
          if (typeof arr[i] !== 'number' || !Number.isInteger(arr[i]) || 
              arr[i] < -2147483648 || arr[i] > 2147483647) {
            isHomogeneous = false;
            break;
          }
        }
      } else {
        for (let i = 1; i < arr.length; i++) {
          if (typeof arr[i] !== 'number') {
            isHomogeneous = false;
            break;
          }
        }
      }
    } else {
      isHomogeneous = arr.every(item => this._inferType(item) === firstType);
    }
    
    if (isHomogeneous) {
      // Use homogeneous encoding
      const typeCode = {int32: 0x00, float32: 0x02, float64: 0x03, string: 0x04, bool: 0x05, null: 0x06, object: 0x07, array: 0x08}[firstType];
      const header = Buffer.from([0xA0 + typeCode]);
      const length = Buffer.from(require('varint').encode(arr.length));
      const values = arr.map(item => this._encodeValue(item, firstType));
      return Buffer.concat([header, length, ...values]);
    } else {
      // Use mixed encoding  
      const header = Buffer.from([0xAF]);
      const length = Buffer.from(require('varint').encode(arr.length));
      const values = arr.map(item => {
        const type = this._inferType(item);
        const typeCode = Buffer.from([{int32: 0x00, float32: 0x02, float64: 0x03, string: 0x04, bool: 0x05, null: 0x06, object: 0x07, array: 0x08}[type]]);
        const value = this._encodeValue(item, type);
        return Buffer.concat([typeCode, value]);
      });
      return Buffer.concat([header, length, ...values]);
    }
  };
  
  const esqlData = {
    values: Array.from({ length: size }, (_, i) => [
      `2023-12-01T${String(i % 24).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00.000Z`,
      `user_${Math.floor(i / 20) + 1}`,
      ["login", "logout", "view", "edit", "delete", "create"][i % 6],
      Math.floor(Math.random() * 5000) + 10,
      Math.random() > 0.1,
      Math.random() * 1000.0,
      Math.random() * 100.0
    ])
  };
  
  const sscj = new SSCJ();
  
  const start = process.hrtime.bigint();
  const encoded = sscj.encode(esqlData);
  const encodeEnd = process.hrtime.bigint();
  const decoded = sscj.decode(encoded);
  const decodeEnd = process.hrtime.bigint();
  
  const decodeTimeMs = Number(decodeEnd - encodeEnd) / 1_000_000;
  const totalTimeMs = Number(decodeEnd - start) / 1_000_000;
  
  console.log(`Decode time: ${decodeTimeMs.toFixed(2)}ms`);
  console.log(`Total time: ${totalTimeMs.toFixed(2)}ms`);
  console.log(`Size: ${encoded.length} bytes`);
  console.log(`Tuples: ${sscj.knownTuples.size}`);
  
  // Restore original method
  SSCJ.prototype._encodeArray = originalEncodeArray;
  
  return { decode: decodeTimeMs, total: totalTimeMs, size: encoded.length };
}

if (require.main === module) {
  // Test at different scales
  performanceTest(100, "Small Scale");
  performanceTest(1000, "Medium Scale");  
  performanceTest(10000, "Benchmark Scale");
  
  // Test without known tuples
  const withoutTuples = testWithoutKnownTuples(10000);
  console.log(`\nKnown tuples overhead analysis:`);
  console.log(`Without tuples decode: ${withoutTuples.decode.toFixed(2)}ms`);
}