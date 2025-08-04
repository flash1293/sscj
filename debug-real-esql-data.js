const SSCJ = require('./index.js');
const cborX = require('cbor-x');
const { generateElasticsearchData } = require('./elasticsearch-benchmark.js');

function debugRealESQLData() {
  console.log('=== Debug Real ESQL Data ===\n');
  
  const esData = generateElasticsearchData();
  const realESQL = esData.esql;
  
  console.log('Real ESQL structure:');
  console.log(`- Top-level keys: ${Object.keys(realESQL)}`);
  console.log(`- Values array length: ${realESQL.values.length}`);
  console.log(`- Columns: ${realESQL.columns.length}`);
  console.log(`- Sample row: ${JSON.stringify(realESQL.values[0])}`);
  console.log(`- Row types: [${realESQL.values[0].map(v => typeof v).join(', ')}]`);
  
  // Check for any unusual data patterns
  const firstRow = realESQL.values[0];
  const dataTypeStats = {};
  
  for (let i = 0; i < realESQL.values.length; i++) {
    const row = realESQL.values[i];
    for (let j = 0; j < row.length; j++) {
      const type = typeof row[j];
      const key = `col${j}_${type}`;
      dataTypeStats[key] = (dataTypeStats[key] || 0) + 1;
    }
  }
  
  console.log('\nData type distribution:');
  Object.entries(dataTypeStats).forEach(([key, count]) => {
    console.log(`  ${key}: ${count}`);
  });
  
  // Check for floating point precision issues
  console.log('\nFloating point analysis:');
  const floatValues = [];
  for (let i = 0; i < Math.min(100, realESQL.values.length); i++) {
    const row = realESQL.values[i];
    floatValues.push(row[5], row[6]); // response_time and cpu_usage
  }
  
  console.log(`Sample float values: ${floatValues.slice(0, 10).map(v => v.toFixed(4)).join(', ')}`);
  console.log(`Float range: ${Math.min(...floatValues).toFixed(4)} to ${Math.max(...floatValues).toFixed(4)}`);
  
  // Detailed performance comparison
  console.log('\n=== Precise Performance Measurement ===');
  
  // Encode both formats
  const cborEncoded = cborX.encode(realESQL);
  const sscjEncoded = new SSCJ().encode(realESQL);
  
  console.log(`CBOR size: ${cborEncoded.length} bytes`);
  console.log(`SSCJ size: ${sscjEncoded.length} bytes`);
  console.log(`SSCJ compression: ${(sscjEncoded.length / cborEncoded.length).toFixed(2)}x of CBOR size`);
  
  // Warm up JIT
  for (let i = 0; i < 10; i++) {
    cborX.decode(cborEncoded);
    new SSCJ().decode(sscjEncoded);
  }
  
  // Precise timing with larger sample
  const iterations = 100;
  
  console.log(`\nDecoding performance (${iterations} iterations):`);
  
  const cborStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborEncoded);
  }
  const cborEnd = process.hrtime.bigint();
  const cborTime = Number(cborEnd - cborStart) / 1000000;
  
  const sscjStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjEncoded);
  }
  const sscjEnd = process.hrtime.bigint();
  const sscjTime = Number(sscjEnd - sscjStart) / 1000000;
  
  console.log(`CBOR: ${(cborTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(cborTime/1000))} ops/sec`);
  console.log(`SSCJ: ${(sscjTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(sscjTime/1000))} ops/sec`);
  console.log(`Gap: CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Check if it's the object structure causing issues
  const valuesOnly = realESQL.values;
  
  console.log('\n=== Values Array Only ===');
  const cborValues = cborX.encode(valuesOnly);
  const sscjValues = new SSCJ().encode(valuesOnly);
  
  console.log(`CBOR size: ${cborValues.length} bytes`);
  console.log(`SSCJ size: ${sscjValues.length} bytes`);
  
  const cborValStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborValues);
  }
  const cborValEnd = process.hrtime.bigint();
  const cborValTime = Number(cborValEnd - cborValStart) / 1000000;
  
  const sscjValStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjValues);
  }
  const sscjValEnd = process.hrtime.bigint();
  const sscjValTime = Number(sscjValEnd - sscjValStart) / 1000000;
  
  console.log(`CBOR values: ${(cborValTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(cborValTime/1000))} ops/sec`);
  console.log(`SSCJ values: ${(sscjValTime/iterations).toFixed(3)}ms avg, ${Math.round(iterations/(sscjValTime/1000))} ops/sec`);
  console.log(`Values gap: CBOR is ${(sscjValTime/cborValTime).toFixed(2)}x faster`);
}

if (require.main === module) {
  debugRealESQLData();
}

module.exports = { debugRealESQLData };