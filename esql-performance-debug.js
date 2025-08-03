const SSCJ = require('./index');
const cborX = require('cbor-x');

// Test ESQL-like data performance issues
function testESQLPerformance() {
  console.log('=== ESQL Performance Analysis ===\n');
  
  // Generate ESQL-like data (simplified)
  const esqlData = {
    values: Array.from({ length: 100 }, (_, i) => [
      `2023-12-01T${String(i % 24).padStart(2, '0')}:00:00.000Z`, // timestamp string
      `user_${Math.floor(i / 10) + 1}`, // user_id string  
      ["login", "logout", "view"][i % 3], // action string
      Math.floor(Math.random() * 1000) + 10, // duration int
      Math.random() > 0.1, // success boolean
      Math.random() * 100.0, // response_time float
      Math.random() * 50.0   // cpu_usage float
    ])
  };
  
  console.log('Data structure:');
  console.log('- Array count:', esqlData.values.length);
  console.log('- Elements per array:', esqlData.values[0].length);
  console.log('- Sample row:', esqlData.values[0]);
  console.log('- Types:', esqlData.values[0].map(v => typeof v));
  
  // Test SSCJ
  console.log('\n--- SSCJ Analysis ---');
  const sscj = new SSCJ();
  
  const start1 = Date.now();
  const encoded = sscj.encode(esqlData);
  const encodeTime = Date.now() - start1;
  
  console.log('Encode time:', encodeTime, 'ms');
  console.log('Encoded size:', encoded.length, 'bytes');
  console.log('Known tuples created:', sscj.knownTuples.size);
  
  // Show tuple schemas
  for (const [id, schema] of sscj.knownTuples.entries()) {
    console.log(`  Tuple ${id}:`, schema.types, `(${schema.length} elements)`);
  }
  
  const start2 = Date.now();
  const decoded = sscj.decode(encoded);
  const decodeTime = Date.now() - start2;
  
  console.log('Decode time:', decodeTime, 'ms');
  console.log('Total time:', encodeTime + decodeTime, 'ms');
  
  // Test CBOR
  console.log('\n--- CBOR Analysis ---');
  const start3 = Date.now();
  const cborEncoded = cborX.encode(esqlData);
  const cborEncodeTime = Date.now() - start3;
  
  const start4 = Date.now();
  const cborDecoded = cborX.decode(cborEncoded);
  const cborDecodeTime = Date.now() - start4;
  
  console.log('CBOR encode time:', cborEncodeTime, 'ms');
  console.log('CBOR decode time:', cborDecodeTime, 'ms');
  console.log('CBOR total time:', cborEncodeTime + cborDecodeTime, 'ms');
  console.log('CBOR size:', cborEncoded.length, 'bytes');
  
  // Performance comparison
  console.log('\n--- Performance Comparison ---');
  console.log('SSCJ vs CBOR decode time ratio:', (decodeTime / cborDecodeTime).toFixed(2) + 'x');
  console.log('SSCJ vs CBOR total time ratio:', ((encodeTime + decodeTime) / (cborEncodeTime + cborDecodeTime)).toFixed(2) + 'x');
  console.log('SSCJ vs CBOR size ratio:', (encoded.length / cborEncoded.length).toFixed(2) + 'x');
}

// Test without known tuples
function testWithoutKnownTuples() {
  console.log('\n=== Test Without Known Tuples ===\n');
  
  const esqlData = {
    values: Array.from({ length: 100 }, (_, i) => [
      `2023-12-01T${String(i % 24).padStart(2, '0')}:00:00.000Z`,
      `user_${Math.floor(i / 10) + 1}`,
      ["login", "logout", "view"][i % 3],
      Math.floor(Math.random() * 1000) + 10,
      Math.random() > 0.1,
      Math.random() * 100.0,
      Math.random() * 50.0
    ])
  };
  
  // Temporarily disable known tuples by making arrays larger
  const modifiedData = {
    values: esqlData.values.map(row => [
      ...row,
      null, null, null, null // Make it 11 elements > 10 threshold
    ])
  };
  
  const sscj = new SSCJ();
  
  const start1 = Date.now();
  const encoded = sscj.encode(modifiedData);
  const encodeTime = Date.now() - start1;
  
  const start2 = Date.now();
  const decoded = sscj.decode(encoded);
  const decodeTime = Date.now() - start2;
  
  console.log('Without known tuples:');
  console.log('Encode time:', encodeTime, 'ms');
  console.log('Decode time:', decodeTime, 'ms');
  console.log('Total time:', encodeTime + decodeTime, 'ms');
  console.log('Size:', encoded.length, 'bytes');
  console.log('Known tuples created:', sscj.knownTuples.size);
}

if (require.main === module) {
  testESQLPerformance();
  testWithoutKnownTuples();
}