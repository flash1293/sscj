const SSCJ = require('./index.js');
const cborX = require('cbor-x');
const { generateElasticsearchData } = require('./elasticsearch-benchmark.js');

function analyzeESQLPerformance() {
  console.log('=== ESQL Performance Analysis ===\n');
  
  const esData = generateElasticsearchData();
  const esqlData = esData.esql;
  
  console.log('📊 ESQL Data Structure:');
  console.log(`- Columns: ${esqlData.columns.length}`);
  console.log(`- Rows: ${esqlData.values.length}`);
  console.log(`- Total data points: ${esqlData.columns.length * esqlData.values.length}`);
  
  // Analyze string repetition patterns
  console.log('\n🔍 String Repetition Analysis:');
  const stringCounts = new Map();
  
  // Count strings in the data
  function countStrings(obj, path = '') {
    if (typeof obj === 'string') {
      stringCounts.set(obj, (stringCounts.get(obj) || 0) + 1);
    } else if (Array.isArray(obj)) {
      obj.forEach((item, i) => countStrings(item, `${path}[${i}]`));
    } else if (obj && typeof obj === 'object') {
      Object.entries(obj).forEach(([key, value]) => {
        countStrings(key, path); // Count field names
        countStrings(value, `${path}.${key}`);
      });
    }
  }
  
  countStrings(esqlData);
  
  // Sort by frequency
  const sortedStrings = Array.from(stringCounts.entries())
    .sort(([,a], [,b]) => b - a)
    .slice(0, 20); // Top 20 most frequent strings
  
  console.log('Top 20 most frequent strings:');
  sortedStrings.forEach(([str, count]) => {
    const threshold = count >= 4 ? '✅' : '❌';
    console.log(`  ${threshold} "${str}" appears ${count} times`);
  });
  
  // Count strings that benefit from backreferences
  const backrefStrings = Array.from(stringCounts.entries()).filter(([,count]) => count >= 4);
  console.log(`\n📈 Strings benefiting from backreferences: ${backrefStrings.length}/${stringCounts.size} (${Math.round(backrefStrings.length/stringCounts.size*100)}%)`);
  
  // Analyze encoding sizes
  console.log('\n📏 Encoding Size Analysis:');
  const jsonEncoded = Buffer.from(JSON.stringify(esqlData));
  const cborEncoded = cborX.encode(esqlData);
  const sscjEncoded = new SSCJ().encode(esqlData);
  
  console.log(`JSON: ${jsonEncoded.length} bytes`);
  console.log(`CBOR: ${cborEncoded.length} bytes (${Math.round(cborEncoded.length/jsonEncoded.length*100)}% of JSON)`);
  console.log(`SSCJ: ${sscjEncoded.length} bytes (${Math.round(sscjEncoded.length/jsonEncoded.length*100)}% of JSON)`);
  
  // Analyze SSCJ internal structure
  console.log('\n🔧 SSCJ Internal Analysis:');
  const sscj = new SSCJ();
  const encoded = sscj.encode(esqlData);
  
  console.log(`String table size: ${sscj.stringTable.size}`);
  console.log(`Schema count: ${sscj.schemas.size}`);
  console.log(`Tuple schemas: ${sscj.knownTuples.size}`);
  
  if (sscj.stringTable.size > 0) {
    console.log('String table contents:');
    for (const [str, id] of sscj.stringTable.entries()) {
      console.log(`  ${id}: "${str}"`);
    }
  }
  
  // Analyze array structures in ESQL
  console.log('\n📋 Array Structure Analysis:');
  const mainArray = esqlData.values;
  console.log(`Main array length: ${mainArray.length}`);
  console.log(`Array element example: ${JSON.stringify(mainArray[0])}`);
  console.log(`Array element types: [${mainArray[0].map(v => typeof v).join(', ')}]`);
  
  // Check if arrays are homogeneous
  const firstRow = mainArray[0];
  let isHomogeneous = true;
  let typeBreakdown = {};
  
  for (let i = 0; i < mainArray.length && i < 100; i++) { // Check first 100 rows
    const row = mainArray[i];
    if (row.length !== firstRow.length) {
      isHomogeneous = false;
      break;
    }
    for (let j = 0; j < row.length; j++) {
      const type = typeof row[j];
      const expectedType = typeof firstRow[j];
      if (type !== expectedType) {
        isHomogeneous = false;
      }
      typeBreakdown[`col${j}`] = type;
    }
  }
  
  console.log(`Array is homogeneous: ${isHomogeneous}`);
  console.log(`Column types: ${JSON.stringify(typeBreakdown)}`);
  
  // Performance comparison
  console.log('\n⚡ Performance Deep Dive:');
  
  const iterations = 50;
  
  // CBOR performance
  console.log('Testing CBOR performance...');
  const cborStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    const decoded = cborX.decode(cborEncoded);
  }
  const cborEnd = process.hrtime.bigint();
  const cborTime = Number(cborEnd - cborStart) / 1000000; // Convert to ms
  
  // SSCJ performance
  console.log('Testing SSCJ performance...');
  const sscjStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    const decoded = new SSCJ().decode(sscjEncoded);
  }
  const sscjEnd = process.hrtime.bigint();
  const sscjTime = Number(sscjEnd - sscjStart) / 1000000; // Convert to ms
  
  console.log(`\nCBOR: ${cborTime.toFixed(2)}ms total, ${(cborTime/iterations).toFixed(2)}ms avg, ${Math.round(iterations/(cborTime/1000))} ops/sec`);
  console.log(`SSCJ: ${sscjTime.toFixed(2)}ms total, ${(sscjTime/iterations).toFixed(2)}ms avg, ${Math.round(iterations/(sscjTime/1000))} ops/sec`);
  console.log(`CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster than SSCJ`);
}

if (require.main === module) {
  analyzeESQLPerformance();
}

module.exports = { analyzeESQLPerformance };