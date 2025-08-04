const SSCJ = require('./index.js');

function debugTypeInference() {
  console.log('=== Type Inference Debug ===\n');
  
  const sscj = new SSCJ();
  
  // Test individual values
  const testValues = [0, 1, 42, 999, -5, 3.14, true, false, null, "hello", [], {}];
  
  console.log('Individual value type inference:');
  testValues.forEach(val => {
    const type = sscj._inferType(val);
    console.log(`${JSON.stringify(val)} (${typeof val}) -> ${type}`);
  });
  
  // Test array type inference
  const numbers = [0, 1, 2, 3, 4];
  console.log(`\nArray type inference for [${numbers.join(', ')}]:`);
  
  // Check first element type
  const firstType = sscj._inferType(numbers[0]);
  console.log(`First element type: ${firstType}`);
  
  // Check homogeneous detection
  let isHomogeneous = true;
  for (let i = 1; i < numbers.length; i++) {
    const itemType = sscj._inferType(numbers[i]);
    if (itemType !== firstType) {
      isHomogeneous = false;
      console.log(`Element ${i} (${numbers[i]}) has type ${itemType}, expected ${firstType}`);
    }
  }
  console.log(`Array is homogeneous: ${isHomogeneous}`);
  
  // Test array encoding directly
  console.log(`\nDirect array encoding:`);
  const encodedArray = sscj._encodeArray(numbers);
  console.log(`Encoded: ${encodedArray.toString('hex')}`);
  
  // Decode to verify
  const decoded = sscj._decodeArray(encodedArray, 0);
  console.log(`Decoded: ${JSON.stringify(decoded.value)}`);
  
  // Test with larger array
  const bigNumbers = Array.from({length: 50}, (_, i) => i);
  console.log(`\nLarge array (50 elements) encoding:`);
  const encodedBig = sscj._encodeArray(bigNumbers);
  console.log(`Encoded size: ${encodedBig.length} bytes`);
  console.log(`First 20 bytes: ${encodedBig.slice(0, 20).toString('hex')}`);
  
  // Check if it's using bulk encoding
  const arrayTypeCode = encodedBig[0];
  console.log(`Array type code: 0x${arrayTypeCode.toString(16)}`);
  
  const ARRAY_TYPE_CODES = {
    homogeneous: 0xA0,
    known_tuple: 0xB0,
    object: 0xA7,
    mixed: 0xAF,
  };
  
  if (arrayTypeCode >= ARRAY_TYPE_CODES.homogeneous && arrayTypeCode < ARRAY_TYPE_CODES.mixed) {
    console.log('✅ Using homogeneous array encoding');
    const elementTypeCode = arrayTypeCode - ARRAY_TYPE_CODES.homogeneous;
    console.log(`Element type code: 0x${elementTypeCode.toString(16)}`);
  } else {
    console.log('❌ Not using homogeneous array encoding');
  }
}

if (require.main === module) {
  debugTypeInference();
}

module.exports = { debugTypeInference };