const SSCJ = require('./index.js');
const cborX = require('cbor-x');

// Quick test to isolate the remaining performance gap
function simplePerformanceTest() {
  console.log('=== Simple Performance Test ===\n');
  
  // Create ESQL-like data structure but smaller for precise measurement
  const esqlLike = {
    columns: [
      { name: "timestamp", type: "datetime" },
      { name: "user_id", type: "keyword" },
      { name: "action", type: "keyword" },
      { name: "value", type: "long" }
    ],
    values: Array.from({ length: 1000 }, (_, i) => [
      `2024-01-01T00:${String(i % 60).padStart(2, '0')}:00.000Z`,
      `user_${Math.floor(i / 10) + 1}`,
      ["login", "logout", "view"][i % 3],
      Math.floor(Math.random() * 1000)
    ])
  };
  
  // Encode both
  const cborEncoded = cborX.encode(esqlLike);
  const sscjEncoded = new SSCJ().encode(esqlLike);
  
  console.log(`CBOR size: ${cborEncoded.length} bytes`);
  console.log(`SSCJ size: ${sscjEncoded.length} bytes`);
  console.log(`SSCJ/CBOR ratio: ${(sscjEncoded.length / cborEncoded.length).toFixed(2)}x\n`);
  
  // Precise decode timing
  const iterations = 200;
  
  // Warm up
  for (let i = 0; i < 10; i++) {
    cborX.decode(cborEncoded);
    new SSCJ().decode(sscjEncoded);
  }
  
  // CBOR timing
  const cborStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborEncoded);
  }
  const cborEnd = process.hrtime.bigint();
  const cborTime = Number(cborEnd - cborStart) / 1000000; // ms
  
  // SSCJ timing
  const sscjStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjEncoded);
  }
  const sscjEnd = process.hrtime.bigint();
  const sscjTime = Number(sscjEnd - sscjStart) / 1000000; // ms
  
  console.log(`CBOR: ${cborTime.toFixed(2)}ms total, ${(cborTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(cborTime/1000))} ops/sec`);
  console.log(`SSCJ: ${sscjTime.toFixed(2)}ms total, ${(sscjTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(sscjTime/1000))} ops/sec`);
  console.log(`Performance gap: CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster\n`);
  
  // Try with just the values array (most performance-critical part)
  const valuesOnly = esqlLike.values;
  
  const cborValues = cborX.encode(valuesOnly);
  const sscjValues = new SSCJ().encode(valuesOnly);
  
  console.log('Values array only:');
  console.log(`CBOR size: ${cborValues.length} bytes`);
  console.log(`SSCJ size: ${sscjValues.length} bytes`);
  
  // Time values-only decoding
  const cborValuesStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborValues);
  }
  const cborValuesEnd = process.hrtime.bigint();
  const cborValuesTime = Number(cborValuesEnd - cborValuesStart) / 1000000;
  
  const sscjValuesStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjValues);
  }
  const sscjValuesEnd = process.hrtime.bigint();
  const sscjValuesTime = Number(sscjValuesEnd - sscjValuesStart) / 1000000;
  
  console.log(`CBOR values: ${(cborValuesTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(cborValuesTime/1000))} ops/sec`);
  console.log(`SSCJ values: ${(sscjValuesTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(sscjValuesTime/1000))} ops/sec`);
  console.log(`Values performance gap: CBOR is ${(sscjValuesTime/cborValuesTime).toFixed(2)}x faster`);
}

if (require.main === module) {
  simplePerformanceTest();
}

module.exports = { simplePerformanceTest };