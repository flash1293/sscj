const SSCJ = require('./index.js');
const { generateElasticsearchData } = require('./elasticsearch-benchmark.js');

function profileSchemaPerformance() {
  console.log('=== Schema Performance Profiling ===\n');
  
  const esData = generateElasticsearchData();
  const esqlData = esData.esql;
  
  // Profile encoding
  console.log('1. Encoding Performance Analysis:');
  
  const sscj = new SSCJ();
  
  console.time('Full ESQL encoding');
  const encoded = sscj.encode(esqlData);
  console.timeEnd('Full ESQL encoding');
  
  console.log(`Schemas created: ${sscj.schemas.size}`);
  console.log(`Tuple schemas: ${sscj.knownTuples.size}`);
  console.log(`String table size: ${sscj.stringTable.size}`);
  
  for (const [id, schema] of sscj.schemas.entries()) {
    console.log(`Schema ${id}: ${schema.fields.length} fields`);
  }
  
  // Profile decoding step by step
  console.log('\n2. Decoding Performance Analysis:');
  
  const decodeSscj = new SSCJ();
  
  console.time('Full ESQL decoding');
  const decoded = decodeSscj.decode(encoded);
  console.timeEnd('Full ESQL decoding');
  
  // Test individual components
  console.log('\n3. Component-level Performance:');
  
  // Test schema lookup performance
  const testSchema = sscj.schemas.get(1);
  if (testSchema) {
    console.time('1000 schema field lookups');
    for (let i = 0; i < 1000; i++) {
      for (const field of testSchema.fields) {
        const key = field.key;
        const type = field.type;
      }
    }
    console.timeEnd('1000 schema field lookups');
  }
  
  // Test string table lookups
  console.time('1000 string table lookups');
  for (let i = 0; i < 1000; i++) {
    for (const [str, id] of sscj.stringTable.entries()) {
      const lookup = sscj.stringTable.get(str);
    }
  }
  console.timeEnd('1000 string table lookups');
  
  // Test varint decoding performance
  const varints = [1, 10, 100, 1000, 10000, 100000];
  const varint = require('varint');
  
  console.time('10000 varint encode/decode cycles');
  for (let i = 0; i < 10000; i++) {
    for (const num of varints) {
      const encoded = varint.encode(num);
      const decoded = varint.decode(encoded);
    }
  }
  console.timeEnd('10000 varint encode/decode cycles');
  
  // Test type inference performance
  const testValues = [1, "string", true, 3.14, [], {}];
  
  console.time('10000 type inference calls');
  for (let i = 0; i < 10000; i++) {
    for (const val of testValues) {
      const type = sscj._inferType(val);
    }
  }
  console.timeEnd('10000 type inference calls');
  
  // Test specific ESQL row decoding
  console.log('\n4. ESQL Row Processing:');
  
  const sampleRow = esqlData.values[0];
  console.log(`Sample row: ${JSON.stringify(sampleRow)}`);
  
  // Encode/decode just one row many times
  const rowArray = Array.from({length: 100}, () => [...sampleRow]);
  
  console.time('Encode 100 mixed rows');
  const encodedRows = new SSCJ().encode(rowArray);
  console.timeEnd('Encode 100 mixed rows');
  
  console.time('Decode 100 mixed rows');
  const decodedRows = new SSCJ().decode(encodedRows);
  console.timeEnd('Decode 100 mixed rows');
  
  // Test homogeneous vs mixed array performance
  const homogeneousInts = Array.from({length: 10000}, (_, i) => i);
  const mixedRows = esqlData.values;
  
  console.log('\n5. Array Type Performance Comparison:');
  
  console.time('Encode 10000 homogeneous integers');
  new SSCJ().encode(homogeneousInts);
  console.timeEnd('Encode 10000 homogeneous integers');
  
  console.time('Decode 10000 homogeneous integers');
  new SSCJ().decode(new SSCJ().encode(homogeneousInts));
  console.timeEnd('Decode 10000 homogeneous integers');
  
  console.time('Encode 10000 mixed rows');
  new SSCJ().encode(mixedRows);
  console.timeEnd('Encode 10000 mixed rows');
  
  console.time('Decode 10000 mixed rows');
  new SSCJ().decode(new SSCJ().encode(mixedRows));
  console.timeEnd('Decode 10000 mixed rows');
}

if (require.main === module) {
  profileSchemaPerformance();
}

module.exports = { profileSchemaPerformance };