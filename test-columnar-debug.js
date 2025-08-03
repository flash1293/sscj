const SSCJ = require('./index');

// Simplified test case
function testColumnarIssue() {
  console.log('=== Testing Columnar Issue ===\n');
  
  const sscj = new SSCJ();
  
  // Simplified version of the failing case
  const testData = {
    values: [
      [1, 2, 3],  // Small array that should trigger known tuples
      [4, 5, 6],  // Another small array
    ]
  };
  
  console.log('Input:', JSON.stringify(testData));
  
  try {
    const encoded = sscj.encode(testData);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('Known tuples count:', sscj.knownTuples.size);
    
    for (const [id, schema] of sscj.knownTuples.entries()) {
      console.log(`  Tuple ${id}:`, schema);
    }
    
    const decoded = sscj.decode(encoded);
    console.log('Decoded:', JSON.stringify(decoded));
    console.log('Success!');
    
  } catch (error) {
    console.log('Error:', error.message);
    console.log('Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
  }
}

// Test with larger arrays that shouldn't use known tuples
function testLargeArrays() {
  console.log('\n=== Testing Large Arrays ===\n');
  
  const sscj = new SSCJ();
  
  const testData = {
    values: Array.from({ length: 15 }, (_, i) => i) // 15 elements > 10
  };
  
  console.log('Input length:', testData.values.length);
  
  try {
    const encoded = sscj.encode(testData);
    console.log('Encoded hex:', encoded.toString('hex'));
    console.log('Known tuples count:', sscj.knownTuples.size);
    
    const decoded = sscj.decode(encoded);
    console.log('Decoded length:', decoded.values.length);
    console.log('Success!');
    
  } catch (error) {
    console.log('Error:', error.message);
  }
}

if (require.main === module) {
  testColumnarIssue();
  testLargeArrays();
}