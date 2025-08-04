const SSCJ = require('./index.js');
const cborX = require('cbor-x');

function benchmarkASCIIPerformance() {
  console.log('=== ASCII String Performance Benchmark ===\n');
  
  // Test different string patterns that should benefit from ASCII optimization
  const testCases = [
    {
      name: 'Short ASCII strings (1-15 chars)',
      data: Array.from({length: 1000}, (_, i) => `str${i}`),
    },
    {
      name: 'Medium ASCII strings (16-31 chars)', 
      data: Array.from({length: 1000}, (_, i) => `medium_length_string_${i}`),
    },
    {
      name: 'Long ASCII strings (65+ chars)',
      data: Array.from({length: 1000}, (_, i) => 
        `this_is_a_very_long_ascii_string_that_should_use_textdecoder_${i}_with_extra_padding`
      ),
    },
    {
      name: 'Mixed ASCII/Unicode strings',
      data: Array.from({length: 1000}, (_, i) => 
        i % 4 === 0 ? `unicode_${i}_你好` : `ascii_${i}`
      ),
    },
    {
      name: 'ESQL-like field names',
      data: Array.from({length: 1000}, (_, i) => [
        'timestamp', 'user_id', 'action', 'duration_ms', 'success', 'response_time', 'cpu_usage'
      ][i % 7]),
    }
  ];
  
  for (const testCase of testCases) {
    console.log(`\n📊 Testing: ${testCase.name}`);
    console.log(`Sample data: [${testCase.data.slice(0, 3).join(', ')}...]`);
    console.log(`Array length: ${testCase.data.length}`);
    
    // Encode with both formats
    const cborEncoded = cborX.encode(testCase.data);
    const sscjEncoded = new SSCJ().encode(testCase.data);
    
    console.log(`CBOR size: ${cborEncoded.length} bytes`);
    console.log(`SSCJ size: ${sscjEncoded.length} bytes`);
    console.log(`SSCJ compression: ${(sscjEncoded.length / cborEncoded.length).toFixed(2)}x of CBOR`);
    
    // Performance test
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
    const cborTime = Number(cborEnd - cborStart) / 1000000;
    
    // SSCJ timing  
    const sscjStart = process.hrtime.bigint();
    for (let i = 0; i < iterations; i++) {
      new SSCJ().decode(sscjEncoded);
    }
    const sscjEnd = process.hrtime.bigint();
    const sscjTime = Number(sscjEnd - sscjStart) / 1000000;
    
    console.log(`CBOR: ${(cborTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(cborTime/1000))} ops/sec`);
    console.log(`SSCJ: ${(sscjTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(sscjTime/1000))} ops/sec`);
    console.log(`Performance: CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  }
  
  // Test ESQL scenario specifically
  console.log('\n🎯 ESQL Scenario Re-test:');
  const { generateElasticsearchData } = require('./elasticsearch-benchmark.js');
  const esData = generateElasticsearchData();
  const esqlData = esData.esql;
  
  const cborESQLEncoded = cborX.encode(esqlData);
  const sscjESQLEncoded = new SSCJ().encode(esqlData);
  
  console.log(`CBOR size: ${cborESQLEncoded.length} bytes`);
  console.log(`SSCJ size: ${sscjESQLEncoded.length} bytes`);
  console.log(`SSCJ compression: ${(sscjESQLEncoded.length / cborESQLEncoded.length).toFixed(2)}x of CBOR`);
  
  const esqlIterations = 100;
  
  // Warm up
  for (let i = 0; i < 5; i++) {
    cborX.decode(cborESQLEncoded);
    new SSCJ().decode(sscjESQLEncoded);
  }
  
  const cborESQLStart = process.hrtime.bigint();
  for (let i = 0; i < esqlIterations; i++) {
    cborX.decode(cborESQLEncoded);
  }
  const cborESQLEnd = process.hrtime.bigint();
  const cborESQLTime = Number(cborESQLEnd - cborESQLStart) / 1000000;
  
  const sscjESQLStart = process.hrtime.bigint();
  for (let i = 0; i < esqlIterations; i++) {
    new SSCJ().decode(sscjESQLEncoded);
  }
  const sscjESQLEnd = process.hrtime.bigint();
  const sscjESQLTime = Number(sscjESQLEnd - sscjESQLStart) / 1000000;
  
  console.log(`CBOR: ${(cborESQLTime/esqlIterations).toFixed(3)}ms avg, ${Math.round(esqlIterations/(cborESQLTime/1000))} ops/sec`);
  console.log(`SSCJ: ${(sscjESQLTime/esqlIterations).toFixed(3)}ms avg, ${Math.round(esqlIterations/(sscjESQLTime/1000))} ops/sec`);
  console.log(`ESQL Performance Gap: CBOR is ${(sscjESQLTime/cborESQLTime).toFixed(2)}x faster (was 1.18x)`);
}

if (require.main === module) {
  benchmarkASCIIPerformance();
}

module.exports = { benchmarkASCIIPerformance };