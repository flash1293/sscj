const cborX = require('cbor-x');

console.log('CBOR-X Native Acceleration Status:');
console.log('isNativeAccelerationEnabled:', cborX.isNativeAccelerationEnabled);

// Test string encoding/decoding to verify it's using JS implementation
const testData = {
  strings: Array.from({ length: 1000 }, (_, i) => `test_string_${i}_with_some_content`)
};

console.log('\nTesting string performance with 1000 strings...');

const start = process.hrtime.bigint();
const encoded = cborX.encode(testData);
const encodeEnd = process.hrtime.bigint();
const decoded = cborX.decode(encoded);
const decodeEnd = process.hrtime.bigint();

const encodeTime = Number(encodeEnd - start) / 1_000_000;
const decodeTime = Number(decodeEnd - encodeEnd) / 1_000_000;

console.log(`Encode time: ${encodeTime.toFixed(2)}ms`);
console.log(`Decode time: ${decodeTime.toFixed(2)}ms`);
console.log(`Total time: ${(encodeTime + decodeTime).toFixed(2)}ms`);
console.log(`Encoded size: ${encoded.length} bytes`);

// Verify decoded data
console.log('Data integrity check:', JSON.stringify(decoded) === JSON.stringify(testData));