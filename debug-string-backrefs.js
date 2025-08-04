const SSCJ = require('./index');

function debugStringBackrefs() {
  console.log('=== String Backreferences Debug ===\n');
  
  // Test 1: Simple string encoding/decoding
  console.log('Test 1: Simple string');
  try {
    const sscj = new SSCJ();
    const testData = { message: "hello world" };
    
    console.log('Input:', JSON.stringify(testData));
    
    const encoded = sscj.encode(testData);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('String table size:', sscj.stringTable.size);
    
    const decoded = sscj.decode(encoded);
    console.log('Decoded:', JSON.stringify(decoded));
    console.log('Success:', JSON.stringify(decoded) === JSON.stringify(testData));
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 2: Repeated strings
  console.log('Test 2: Repeated strings');
  try {
    const sscj = new SSCJ();
    const testData = { 
      msg1: "hello world",
      msg2: "hello world", // Same string - should use backref
      msg3: "different message"
    };
    
    console.log('Input:', JSON.stringify(testData));
    
    const encoded = sscj.encode(testData);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('String table size:', sscj.stringTable.size);
    
    // Show string table contents
    for (const [str, id] of sscj.stringTable.entries()) {
      console.log(`  String ${id}: "${str}"`);
    }
    
    const decoded = sscj.decode(encoded);
    console.log('Decoded:', JSON.stringify(decoded));
    console.log('Success:', JSON.stringify(decoded) === JSON.stringify(testData));
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
  }
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 3: Manual buffer inspection
  console.log('Test 3: Manual string encoding inspection');
  try {
    const sscj = new SSCJ();
    
    // Test just string encoding
    console.log('Testing _encodeString directly...');
    const str1 = sscj._encodeString("test");
    console.log('First "test" encoded:', str1.toString('hex'));
    
    const str2 = sscj._encodeString("test");
    console.log('Second "test" encoded:', str2.toString('hex'));
    
    const str3 = sscj._encodeString("different");
    console.log('"different" encoded:', str3.toString('hex'));
    
  } catch (error) {
    console.log('Error in manual test:', error.message);
  }
}

if (require.main === module) {
  debugStringBackrefs();
}