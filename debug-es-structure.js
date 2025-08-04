const SSCJ = require('./index');

function debugElasticsearchStructure() {
  console.log('=== Elasticsearch Structure Debug ===\n');
  
  // Test a simplified version of what's failing
  console.log('Test: Simplified Elasticsearch-like structure');
  try {
    const sscj = new SSCJ();
    const testData = {
      took: 45,
      hits: {
        total: { value: 100 },
        hits: [
          {
            _index: "logs-2023.12",
            _source: {
              "@timestamp": "2023-12-01T10:00:00.000Z",
              message: "Test message",
              level: "INFO"
            }
          }
        ]
      }
    };
    
    console.log('Input:', JSON.stringify(testData, null, 2));
    
    const encoded = sscj.encode(testData);
    console.log('Encoded successfully, size:', encoded.length);
    console.log('String table size:', sscj.stringTable.size);
    
    // Show string table
    console.log('String table contents:');
    for (const [str, id] of sscj.stringTable.entries()) {
      console.log(`  ${id}: "${str}"`);
    }
    
    console.log('\nDecoding...');
    const decoded = sscj.decode(encoded);
    console.log('Decoded successfully');
    console.log('Success:', JSON.stringify(decoded) === JSON.stringify(testData));
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 8).join('\n'));
  }
}

function debugStringMarkerIssue() {
  console.log('\n=== String Marker Issue Debug ===\n');
  
  // Let's manually inspect what happens with array of strings
  console.log('Test: Array of strings');
  try {
    const sscj = new SSCJ();
    const testData = {
      items: ["first", "second", "first"] // Repeated string
    };
    
    console.log('Input:', JSON.stringify(testData));
    
    const encoded = sscj.encode(testData);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('String table:', Array.from(sscj.stringTable.entries()));
    
    console.log('\nManual hex analysis:');
    let offset = 0;
    console.log(`Header: 0x${encoded[offset].toString(16).padStart(2, '0')}`);
    offset++;
    
    // Try to decode manually to see where it fails
    const decoded = sscj.decode(encoded);
    console.log('Decoded:', JSON.stringify(decoded));
    
  } catch (error) {
    console.log('Error in array test:', error.message);
    console.log('Failed at buffer position, remaining bytes:', error.stack);
  }
}

function debugSpecificByte() {
  console.log('\n=== Specific Byte Debug ===\n');
  
  // Let's see what actual byte values we're getting
  const sscj = new SSCJ();
  
  // Create some strings to see their encoding
  const strings = ["test", "hello", "test"]; // "test" should be reused
  
  console.log('Encoding strings individually:');
  strings.forEach((str, i) => {
    const encoded = sscj._encodeString(str);
    console.log(`"${str}" -> hex: ${encoded.toString('hex')}, bytes: [${Array.from(encoded).map(b => '0x' + b.toString(16)).join(', ')}]`);
  });
  
  console.log('\nString table after encoding:');
  for (const [str, id] of sscj.stringTable.entries()) {
    console.log(`  ${id}: "${str}"`);
  }
}

if (require.main === module) {
  debugElasticsearchStructure();
  debugStringMarkerIssue();
  debugSpecificByte();
}