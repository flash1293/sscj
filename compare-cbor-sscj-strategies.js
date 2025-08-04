const SSCJ = require('./index.js');
const cborX = require('cbor-x');
const { generateElasticsearchData } = require('./elasticsearch-benchmark.js');

function compareCBORSSCJStrategies() {
  console.log('=== CBOR vs SSCJ Strategy Comparison ===\n');
  
  const esData = generateElasticsearchData();
  const esqlData = esData.esql;
  
  // Create a smaller test case to analyze encoding details
  const smallTest = {
    columns: esqlData.columns,
    values: esqlData.values.slice(0, 5), // Just 5 rows for detailed analysis
    response_time_ms: esqlData.response_time_ms,
    took: esqlData.took
  };
  
  console.log('📊 Small Test Data (5 rows):');
  console.log(JSON.stringify(smallTest, null, 2));
  
  // Encode with both formats
  const cborEncoded = cborX.encode(smallTest);
  const sscjEncoded = new SSCJ().encode(smallTest);
  
  console.log(`\n📏 Encoding Sizes:`);
  console.log(`CBOR: ${cborEncoded.length} bytes`);
  console.log(`SSCJ: ${sscjEncoded.length} bytes`);
  
  console.log(`\n🔧 CBOR Encoded (hex):`);
  console.log(cborEncoded.toString('hex'));
  
  console.log(`\n🔧 SSCJ Encoded (hex):`);
  console.log(sscjEncoded.toString('hex'));
  
  // Analyze CBOR structure (CBOR uses major types)
  console.log(`\n🔍 CBOR Structure Analysis:`);
  const cborBytes = Array.from(cborEncoded);
  let offset = 0;
  
  function analyzeCBORByte(byte) {
    const majorType = (byte >> 5) & 0x07;
    const additionalInfo = byte & 0x1f;
    
    const majorTypes = {
      0: 'unsigned integer',
      1: 'negative integer', 
      2: 'byte string',
      3: 'text string',
      4: 'array',
      5: 'map',
      6: 'tag',
      7: 'float/simple/break'
    };
    
    return {
      majorType: majorTypes[majorType] || 'unknown',
      additionalInfo,
      byte: `0x${byte.toString(16).padStart(2, '0')}`
    };
  }
  
  console.log('First 20 CBOR bytes:');
  for (let i = 0; i < Math.min(20, cborBytes.length); i++) {
    const analysis = analyzeCBORByte(cborBytes[i]);
    console.log(`  ${i}: ${analysis.byte} -> ${analysis.majorType} (${analysis.additionalInfo})`);
  }
  
  // Test performance with different data patterns
  console.log(`\n⚡ Performance Comparison on Different Patterns:`);
  
  // Test 1: Simple array of numbers
  const numbers = Array.from({length: 1000}, (_, i) => i);
  console.log('\n1. Array of 1000 integers:');
  
  const cborNumbers = cborX.encode(numbers);
  const sscjNumbers = new SSCJ().encode(numbers);
  
  console.log(`   CBOR: ${cborNumbers.length} bytes`);
  console.log(`   SSCJ: ${sscjNumbers.length} bytes`);
  
  // Decode performance
  const iterations = 100;
  
  let start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborNumbers);
  }
  let cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjNumbers);
  }
  let sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`   CBOR decode: ${(cborTime/iterations).toFixed(3)}ms avg`);
  console.log(`   SSCJ decode: ${(sscjTime/iterations).toFixed(3)}ms avg`);
  console.log(`   CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Test 2: Mixed array (like ESQL rows)
  const mixedRow = ["2025-07-03T06:51:01.514Z", "user_1", "login", 3005, true, 155.47, 13.22];
  const mixedArray = Array.from({length: 500}, () => [...mixedRow]);
  
  console.log('\n2. Array of 500 mixed-type rows:');
  
  const cborMixed = cborX.encode(mixedArray);
  const sscjMixed = new SSCJ().encode(mixedArray);
  
  console.log(`   CBOR: ${cborMixed.length} bytes`);
  console.log(`   SSCJ: ${sscjMixed.length} bytes`);
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborMixed);
  }
  cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjMixed);
  }
  sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`   CBOR decode: ${(cborTime/iterations).toFixed(3)}ms avg`);
  console.log(`   SSCJ decode: ${(sscjTime/iterations).toFixed(3)}ms avg`);
  console.log(`   CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Test 3: Object with arrays (ESQL structure)
  console.log('\n3. ESQL-like structure (full test):');
  
  start = process.hrtime.bigint();
  for (let i = 0; i < 50; i++) {
    cborX.decode(cborX.encode(esqlData));
  }
  cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < 50; i++) {
    new SSCJ().decode(new SSCJ().encode(esqlData));
  }
  sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`   CBOR decode: ${(cborTime/50).toFixed(3)}ms avg`);
  console.log(`   SSCJ decode: ${(sscjTime/50).toFixed(3)}ms avg`);
  console.log(`   CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Analyze where SSCJ might be slower
  console.log(`\n🚀 Potential SSCJ Optimizations:`);
  console.log('1. Schema lookup overhead - caching or faster lookup');
  console.log('2. Varint encoding/decoding for small numbers');
  console.log('3. String table lookups - consider faster data structure');
  console.log('4. Array type detection overhead');  
  console.log('5. Object field iteration vs direct array access');
}

if (require.main === module) {
  compareCBORSSCJStrategies();
}

module.exports = { compareCBORSSCJStrategies };