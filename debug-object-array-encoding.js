const SSCJ = require('./index.js');

function debugObjectArrayEncoding() {
  console.log('=== Object Array Encoding Debug ===\n');
  
  // Test 1: Direct array encoding vs object containing array
  const numbers = Array.from({length: 20}, (_, i) => i);
  
  console.log('1. Direct array encoding:');
  const sscj1 = new SSCJ();
  const directArray = sscj1._encodeArray(numbers);
  console.log(`Size: ${directArray.length} bytes`);
  console.log(`Hex: ${directArray.toString('hex')}`);
  
  console.log('\n2. Object containing array:');
  const sscj2 = new SSCJ();
  const objectWithArray = { data: numbers };
  const encodedObject = sscj2.encode(objectWithArray);
  console.log(`Size: ${encodedObject.length} bytes`);
  console.log(`Hex: ${encodedObject.slice(0, 50).toString('hex')}...`);
  
  console.log(`\nSchemas created: ${sscj2.schemas.size}`);
  for (const [id, schema] of sscj2.schemas.entries()) {
    console.log(`Schema ${id}:`, schema.fields.map(f => `${f.key}:${f.type}`));
  }
  
  // Test 3: What the comparison test is actually doing
  console.log('\n3. Replicating comparison test structure:');
  const testNumbers = Array.from({length: 1000}, (_, i) => i);
  
  // This is what our comparison does - encode array directly  
  const sscj3 = new SSCJ();
  const encoded = sscj3.encode(testNumbers);
  console.log(`Direct encode of 1000-element array: ${encoded.length} bytes`);
  console.log(`First 50 bytes: ${encoded.slice(0, 50).toString('hex')}`);
  
  // Decode and check
  const decoded = sscj3.decode(encoded);
  console.log(`Decoded type: ${typeof decoded}, is array: ${Array.isArray(decoded)}`);
  console.log(`First few elements: ${JSON.stringify(decoded.slice(0, 5))}`);
  
  console.log(`\nSchemas created: ${sscj3.schemas.size}`);
  for (const [id, schema] of sscj3.schemas.entries()) {
    console.log(`Schema ${id}:`, schema.fields.map(f => `${f.key}:${f.type}`));
  }
  
  // Check what type inference gives us
  console.log(`\nType inference for array: ${sscj3._inferType(testNumbers)}`);
  
  // The issue might be that we can only encode objects at the root level!
  console.log('\n4. Checking root-level encoding limitation:');
  
  try {
    const sscj4 = new SSCJ();
    const result = sscj4.encode("just a string");
    console.log('✅ Can encode string at root');
  } catch (e) {
    console.log('❌ Cannot encode string at root:', e.message);
  }
  
  try {
    const sscj5 = new SSCJ();
    const result = sscj5.encode([1, 2, 3]);
    console.log('✅ Can encode array at root');
  } catch (e) {
    console.log('❌ Cannot encode array at root:', e.message);
  }
  
  try {
    const sscj6 = new SSCJ();
    const result = sscj6.encode(42);
    console.log('✅ Can encode number at root');
  } catch (e) {
    console.log('❌ Cannot encode number at root:', e.message);
  }
}

if (require.main === module) {
  debugObjectArrayEncoding();
}

module.exports = { debugObjectArrayEncoding };