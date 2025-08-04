const SSCJ = require('./index.js');
const cborX = require('cbor-x');

function debugIntegerPerformance() {
  console.log('=== Integer Performance Debug ===\n');
  
  // Test 1: Simple array of 1000 integers
  const numbers = Array.from({length: 1000}, (_, i) => i);
  
  console.log('1. Array of 1000 consecutive integers (0-999)');
  console.log(`Sample: [${numbers.slice(0, 10).join(', ')}, ...]`);
  
  const sscj = new SSCJ();
  const sscjEncoded = sscj.encode(numbers);
  const cborEncoded = cborX.encode(numbers);
  
  console.log(`CBOR size: ${cborEncoded.length} bytes`);
  console.log(`SSCJ size: ${sscjEncoded.length} bytes`);
  console.log(`SSCJ/CBOR ratio: ${(sscjEncoded.length / cborEncoded.length).toFixed(2)}x`);
  
  // Check if SSCJ is using bulk encoding
  console.log(`\nSSCJ encoded structure (first 50 bytes): ${sscjEncoded.slice(0, 50).toString('hex')}`);
  console.log(`CBOR encoded structure (first 50 bytes): ${cborEncoded.slice(0, 50).toString('hex')}`);
  
  // Test decoding performance
  const iterations = 100;
  
  console.log(`\nDecoding performance (${iterations} iterations):`);
  
  let start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborEncoded);
  }
  let cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjEncoded);
  }
  let sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`CBOR: ${(cborTime/iterations).toFixed(3)}ms avg`);
  console.log(`SSCJ: ${(sscjTime/iterations).toFixed(3)}ms avg`);
  console.log(`CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Test 2: Array with smaller numbers (should be better for varint)
  const smallNumbers = Array.from({length: 1000}, (_, i) => i % 128);
  
  console.log(`\n2. Array of 1000 small integers (0-127)`);
  console.log(`Sample: [${smallNumbers.slice(0, 10).join(', ')}, ...]`);
  
  const sscjSmall = new SSCJ().encode(smallNumbers);
  const cborSmall = cborX.encode(smallNumbers);
  
  console.log(`CBOR size: ${cborSmall.length} bytes`);
  console.log(`SSCJ size: ${sscjSmall.length} bytes`);
  console.log(`SSCJ/CBOR ratio: ${(sscjSmall.length / cborSmall.length).toFixed(2)}x`);
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborSmall);
  }
  cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjSmall);
  }
  sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`CBOR: ${(cborTime/iterations).toFixed(3)}ms avg`);
  console.log(`SSCJ: ${(sscjTime/iterations).toFixed(3)}ms avg`);
  console.log(`CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
  
  // Test 3: What happens if we wrap in an object (like ESQL)
  const objectWithArray = { data: numbers };
  
  console.log(`\n3. Object containing array of 1000 integers`);
  
  const sscjObj = new SSCJ().encode(objectWithArray);
  const cborObj = cborX.encode(objectWithArray);
  
  console.log(`CBOR size: ${cborObj.length} bytes`);
  console.log(`SSCJ size: ${sscjObj.length} bytes`);
  console.log(`SSCJ/CBOR ratio: ${(sscjObj.length / cborObj.length).toFixed(2)}x`);
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    cborX.decode(cborObj);
  }
  cborTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    new SSCJ().decode(sscjObj);
  }
  sscjTime = Number(process.hrtime.bigint() - start) / 1000000;
  
  console.log(`CBOR: ${(cborTime/iterations).toFixed(3)}ms avg`);
  console.log(`SSCJ: ${(sscjTime/iterations).toFixed(3)}ms avg`);
  console.log(`CBOR is ${(sscjTime/cborTime).toFixed(2)}x faster`);
}

if (require.main === module) {
  debugIntegerPerformance();
}

module.exports = { debugIntegerPerformance };