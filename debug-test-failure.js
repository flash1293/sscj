const SSCJ = require('./index.js');

function debugTestFailure() {
  console.log('=== Debug Test Failure ===\n');
  
  // Reproduce the failing test
  const sscj = new SSCJ();
  const obj1 = { name: 'Charlie', age: 25 };
  const obj2 = { age: 25, name: 'Charlie' };
  
  console.log('Test objects:');
  console.log('obj1:', obj1);
  console.log('obj2:', obj2);
  
  try {
    console.log('\nEncoding obj1...');
    const encoded1 = sscj.encode(obj1);
    console.log('Encoded1 length:', encoded1.length);
    console.log('Encoded1 hex:', encoded1.toString('hex'));
    
    console.log('\nDecoding obj1...');
    const decoded1 = sscj.decode(encoded1);
    console.log('Decoded1:', decoded1);
    console.log('obj1 === decoded1:', JSON.stringify(obj1) === JSON.stringify(decoded1));
    
    console.log('\nEncoding obj2...');
    const encoded2 = sscj.encode(obj2);
    console.log('Encoded2 length:', encoded2.length);
    console.log('Encoded2 hex:', encoded2.toString('hex'));
    
    console.log('\nDecoding obj2...');
    const decoded2 = sscj.decode(encoded2);
    console.log('Decoded2:', decoded2);
    console.log('obj2 === decoded2:', JSON.stringify(obj2) === JSON.stringify(decoded2));
    
    console.log('\nSchemas created:', sscj.schemas.size);
    
  } catch (error) {
    console.error('Error occurred:', error.message);
    console.error('Stack:', error.stack);
    
    // Let's examine what the issue might be
    console.log('\nDebugging the decode issue...');
    console.log('TYPE_CODES:', require('./index.js').TYPE_CODES || 'Not exported');
    
    // Look at the problematic decode
    const encoded1 = sscj.encode(obj1);
    console.log('Trying to decode byte by byte:');
    console.log('Header byte:', encoded1[0].toString(16));
    
    const headerInfo = sscj._parseHeader(encoded1[0]);
    console.log('Header info:', headerInfo);
    
    if (!headerInfo.schema && encoded1.length > 1) {
      console.log('Second byte (should be array/primitive marker):', encoded1[1].toString(16));
    }
  }
}

if (require.main === module) {
  debugTestFailure();
}

module.exports = { debugTestFailure };