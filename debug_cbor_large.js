const cbor = require('cbor');

// Test CBOR with a smaller dataset first
function testCborWithDifferentSizes() {
  console.log('Testing CBOR with different dataset sizes...');
  
  const sizes = [100, 1000, 10000, 50000];
  
  for (const size of sizes) {
    console.log(`\nTesting ${size} rows...`);
    
    // Generate test data
    const testData = {
      columns: [
        { name: "col1", type: "double" },
        { name: "col2", type: "double" }
      ],
      values: []
    };
    
    for (let i = 0; i < size; i++) {
      testData.values.push([Math.random() * 1000, Math.random() * 1000]);
    }
    
    try {
      console.log(`  Encoding ${size} rows...`);
      const encoded = cbor.encode(testData);
      console.log(`  Encoded size: ${(encoded.length / 1024).toFixed(1)}KB`);
      
      console.log(`  Decoding ${size} rows...`);
      const decoded = cbor.decode(encoded);
      console.log(`  ✅ Success! Decoded ${decoded.values.length} rows`);
      
      // Quick validation
      if (decoded.values.length !== testData.values.length) {
        console.log(`  ❌ Row count mismatch: ${decoded.values.length} vs ${testData.values.length}`);
      } else {
        console.log(`  ✅ Row count matches`);
      }
      
    } catch (error) {
      console.log(`  ❌ Failed at ${size} rows: ${error.message}`);
      break;
    }
  }
}

// Test with actual large dataset structure
function testCborWithLargeStructure() {
  console.log('\n\nTesting CBOR with large structure (20 columns, 10k rows)...');
  
  const testData = {
    columns: [],
    values: [],
    response_time_ms: 15000,
    took: 15000
  };
  
  // Create 20 columns
  for (let i = 0; i < 20; i++) {
    testData.columns.push({ name: `col_${i}`, type: "double" });
  }
  
  // Create 10k rows with 20 columns each
  for (let row = 0; row < 10000; row++) {
    const rowData = [];
    for (let col = 0; col < 20; col++) {
      rowData.push(Math.random() * 1000);
    }
    testData.values.push(rowData);
  }
  
  try {
    console.log('Encoding...');
    const start = Date.now();
    const encoded = cbor.encode(testData);
    const encodeTime = Date.now() - start;
    console.log(`Encoded in ${encodeTime}ms, size: ${(encoded.length / 1024 / 1024).toFixed(1)}MB`);
    
    console.log('Decoding...');
    const decodeStart = Date.now();
    const decoded = cbor.decode(encoded);
    const decodeTime = Date.now() - decodeStart;
    console.log(`Decoded in ${decodeTime}ms`);
    
    console.log(`✅ Success! ${decoded.values.length} rows, ${decoded.columns.length} columns`);
    
  } catch (error) {
    console.log(`❌ Failed: ${error.message}`);
    console.log(`Stack: ${error.stack}`);
  }
}

testCborWithDifferentSizes();
testCborWithLargeStructure();