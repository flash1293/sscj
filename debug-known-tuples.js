const SSCJ = require('./index');

// Test cases for debugging known tuples
function debugKnownTuples() {
  console.log('=== Known Tuples Debug Session ===\n');
  
  // Test Case 1: Simple tuple
  console.log('Test 1: Simple tuple [1, "test"]');
  try {
    const sscj = new SSCJ();
    const testData = { tuple: [1, "test"] };
    
    console.log('Input:', JSON.stringify(testData));
    
    // Enable known tuples temporarily
    const originalEncodeArray = sscj._encodeArray;
    sscj._encodeArray = function(arr) {
      console.log(`  Encoding array of length ${arr.length}:`, arr);
      if (arr.length === 0) {
        return Buffer.from([0xAF, 0]);
      }
      if (arr.length < 10) {
        console.log(`  Using known tuple optimization`);
        return this._encodeKnownTuple(arr);
      }
      return originalEncodeArray.call(this, arr);
    };
    
    const encoded = sscj.encode(testData);
    console.log('Encoded buffer:', encoded);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('Known tuples count:', sscj.knownTuples.size);
    
    // Show tuple schema details
    for (const [id, schema] of sscj.knownTuples.entries()) {
      console.log(`  Tuple ${id}:`, schema);
    }
    
    const decoded = sscj.decode(encoded);
    console.log('Decoded:', JSON.stringify(decoded));
    console.log('Success!', JSON.stringify(decoded.tuple) === JSON.stringify(testData.tuple));
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 3).join('\n'));
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test Case 2: Schema reuse
  console.log('Test 2: Schema reuse with [1, "first"] and [2, "second"]');
  try {
    const sscj = new SSCJ();
    
    // Enable known tuples
    const originalEncodeArray = sscj._encodeArray;
    sscj._encodeArray = function(arr) {
      if (arr.length === 0) {
        return Buffer.from([0xAF, 0]);
      }
      if (arr.length < 10) {
        console.log(`  Encoding tuple:`, arr);
        return this._encodeKnownTuple(arr);
      }
      return originalEncodeArray.call(this, arr);
    };
    
    // First encoding
    const data1 = { tuple: [1, "first"] };
    console.log('Encoding first:', JSON.stringify(data1));
    const encoded1 = sscj.encode(data1);
    console.log('First encoded hex:', encoded1.toString('hex'));
    console.log('Tuples sent after first:', Array.from(sscj.tuplesSent));
    
    // Second encoding (should reuse schema)
    const data2 = { tuple: [2, "second"] };
    console.log('Encoding second:', JSON.stringify(data2));
    const encoded2 = sscj.encode(data2);
    console.log('Second encoded hex:', encoded2.toString('hex'));
    console.log('Tuples sent after second:', Array.from(sscj.tuplesSent));
    
    // Decode both
    console.log('Decoding first...');
    const decoded1 = sscj.decode(encoded1);
    console.log('First decoded:', JSON.stringify(decoded1));
    
    console.log('Decoding second...');
    const decoded2 = sscj.decode(encoded2);
    console.log('Second decoded:', JSON.stringify(decoded2));
    
    console.log('Both successful!');
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Debug the second encoding in detail
  console.log('Debug: Analyzing second encoding');
  try {
    const sscj = new SSCJ();
    
    // First tuple to establish schema
    const originalEncodeArray = sscj._encodeArray;
    sscj._encodeArray = function(arr) {
      if (arr.length < 10) {
        return this._encodeKnownTuple(arr);
      }
      return originalEncodeArray.call(this, arr);
    };
    
    const data1 = { tuple: [1, "first"] };
    const encoded1 = sscj.encode(data1);
    console.log('First encoding established schema');
    
    const data2 = { tuple: [2, "second"] };
    const encoded2 = sscj.encode(data2);
    console.log('Second encoded hex:', encoded2.toString('hex'));
    
    // Manually decode the second encoding
    let offset = 0;
    
    // Skip object header and schema
    console.log('Analyzing second encoding buffer:');
    console.log('Byte 0:', encoded2[0].toString(16), '(object header)');
    
    // Find the array part
    let arrayStart = -1;
    for (let i = 0; i < encoded2.length; i++) {
      if (encoded2[i] === 0xA4 || encoded2[i] === 0xAC) { // 0xA4 or 0xA4|0x08
        arrayStart = i;
        break;
      }
    }
    
    if (arrayStart >= 0) {
      console.log(`Array starts at byte ${arrayStart}: 0x${encoded2[arrayStart].toString(16)}`);
      console.log('Next bytes:', encoded2.slice(arrayStart + 1, arrayStart + 5).map(b => '0x' + b.toString(16)).join(', '));
      
      const hasSchema = (encoded2[arrayStart] & 0x08) !== 0;
      console.log('Has schema flag:', hasSchema);
      
      if (!hasSchema) {
        console.log('Should read tuple ID from offset', arrayStart + 1);
        console.log('Tuple ID byte:', '0x' + encoded2[arrayStart + 1].toString(16), 'decimal:', encoded2[arrayStart + 1]);
      }
    }
    
  } catch (error) {
    console.log('Debug error:', error.message);
  }
}

// Test Case 3: Step by step encoding/decoding
function debugStepByStep() {
  console.log('Test 3: Step-by-step debug');
  
  const sscj = new SSCJ();
  const testArray = [42, "hello"];
  
  console.log('Step 1: Get tuple schema ID');
  const tupleId = sscj._getTupleSchemaId(testArray);
  console.log('  Tuple ID:', tupleId);
  console.log('  Schema:', sscj.knownTuples.get(tupleId));
  
  console.log('Step 2: Build schema definition');
  const tupleSchema = sscj.knownTuples.get(tupleId);
  const schemaDef = sscj._buildTupleSchemaDef(tupleSchema);
  console.log('  Schema def buffer:', schemaDef);
  console.log('  Schema def hex:', schemaDef.toString('hex'));
  
  console.log('Step 3: Encode known tuple');
  const encoded = sscj._encodeKnownTuple(testArray);
  console.log('  Encoded buffer:', encoded);
  console.log('  Encoded hex:', encoded.toString('hex'));
  
  console.log('Step 4: Parse schema from buffer');
  try {
    // Test parsing the schema def we just created
    const parseResult = sscj._parseTupleSchemaDef(schemaDef, 0);
    console.log('  Parsed schema:', parseResult.schema);
    console.log('  Bytes consumed:', parseResult.offset);
  } catch (error) {
    console.log('  Parse error:', error.message);
  }
}

if (require.main === module) {
  debugKnownTuples();
  debugStepByStep();
}