const SSCJ = require('./index.js');
const cbor = require('cbor');

// Generate medium-scale ESQL dataset that CBOR can handle: 5k rows × 20 floating point columns
function generateMediumESQLData() {
  console.log('Generating medium-scale ESQL dataset: 5,000 rows × 20 floating point columns...');
  
  const columns = [];
  const columnNames = [
    'response_time_ms', 'cpu_usage_pct', 'memory_usage_mb', 'disk_io_rate',
    'network_in_bytes', 'network_out_bytes', 'cache_hit_ratio', 'query_duration',
    'thread_pool_usage', 'gc_time_ms', 'heap_usage_mb', 'request_rate',
    'error_rate_pct', 'latency_p95', 'latency_p99', 'throughput_rps',
    'connection_count', 'queue_depth', 'batch_size', 'processing_time'
  ];
  
  // Create column definitions
  for (let i = 0; i < 20; i++) {
    columns.push({
      name: columnNames[i],
      type: 'double'
    });
  }
  
  console.log('Generating 5,000 rows of floating point data...');
  const values = [];
  
  // Generate 5k rows of 20 floating point columns each
  for (let row = 0; row < 5000; row++) {
    const rowData = [];
    
    // Generate 20 floating point values with realistic ranges
    for (let col = 0; col < 20; col++) {
      rowData.push(Math.random() * 1000);
    }
    
    values.push(rowData);
    
    // Progress indicator
    if (row % 1000 === 0) {
      console.log(`Generated ${row.toLocaleString()} rows...`);
    }
  }
  
  console.log('✅ Generated 5,000 rows complete!');
  
  return {
    columns: columns,
    values: values,
    response_time_ms: 5000,
    took: 5000
  };
}

// Simple validation for medium dataset
function validateMediumData(original, decoded) {
  try {
    if (!decoded.columns || !decoded.values) {
      return false;
    }
    
    if (decoded.columns.length !== original.columns.length) {
      return false;
    }
    
    if (decoded.values.length !== original.values.length) {
      return false;
    }
    
    // Check first row
    const origRow = original.values[0];
    const decodedRow = decoded.values[0];
    
    if (origRow.length !== decodedRow.length) {
      return false;
    }
    
    return true;
  } catch (error) {
    return false;
  }
}

// Measure decoding performance
function measureMediumDecoding(format, data, originalData, iterations = 50) {
  const times = [];
  
  console.log(`\nBenchmarking ${format.name} with ${iterations} iterations...`);
  
  // Warm up
  for (let i = 0; i < 5; i++) {
    format.decode(data);
  }
  
  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    const result = format.decode(data);
    const end = process.hrtime.bigint();
    
    // Validate on first iteration only
    if (i === 0) {
      if (!validateMediumData(originalData, result)) {
        throw new Error(`Medium dataset validation failed for format ${format.name}`);
      }
    }
    
    times.push(Number(end - start));
  }
  
  return {
    avg: times.reduce((a, b) => a + b, 0) / times.length / 1_000_000,
    opsPerSec: 1_000_000_000 / (times.reduce((a, b) => a + b, 0) / times.length),
  };
}

// Format bytes
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

// Run medium-scale benchmark
function runMediumScaleBenchmark() {
  console.log('🔬 Medium-Scale ESQL Benchmark: 5k rows × 20 floating point columns');
  console.log('====================================================================');
  console.log('Testing JSON vs CBOR vs SSCJ at a scale CBOR can handle\n');
  
  // Generate dataset
  const esqlData = generateMediumESQLData();
  
  console.log(`\n📊 Dataset Statistics:`);
  console.log(`Rows: ${esqlData.values.length.toLocaleString()}`);
  console.log(`Columns: ${esqlData.columns.length} (all floating point)`);
  console.log(`Total Data Points: ${(esqlData.values.length * esqlData.columns.length).toLocaleString()}`);
  
  // Prepare formats
  const formats = {
    json: {
      name: 'JSON',
      encode: (obj) => Buffer.from(JSON.stringify(obj)),
      decode: (buf) => JSON.parse(buf.toString())
    },
    cbor: {
      name: 'CBOR',
      encode: (obj) => cbor.encode(obj),
      decode: (buf) => cbor.decode(buf)
    },
    sscj: {
      name: 'SSCJ',
      encode: (obj) => {
        const sscj = new SSCJ();
        return sscj.encode(obj);
      },
      decode: (buf) => {
        const sscj = new SSCJ();
        return sscj.decode(buf);
      }
    }
  };
  
  console.log('\n🔄 Encoding datasets...');
  const encodedData = {};
  const payloadSizes = {};
  
  for (const [formatName, format] of Object.entries(formats)) {
    console.log(`Encoding with ${format.name}...`);
    
    try {
      const encoded = format.encode(esqlData);
      encodedData[formatName] = encoded;
      payloadSizes[formatName] = encoded.length;
      console.log(`✅ ${format.name}: ${formatBytes(payloadSizes[formatName])}`);
    } catch (error) {
      console.log(`❌ ${format.name} encoding failed: ${error.message}`);
      return;
    }
  }
  
  // Compare payload sizes
  console.log('\n📦 Payload Size Comparison:');
  const jsonSize = payloadSizes.json;
  for (const [formatName, format] of Object.entries(formats)) {
    const size = payloadSizes[formatName];
    const ratio = ((size / jsonSize) * 100).toFixed(1);
    const reduction = (100 - parseFloat(ratio)).toFixed(1);
    console.log(`${format.name}: ${formatBytes(size)} (${ratio}% of JSON, ${reduction}% reduction)`);
  }
  
  // Run decoding benchmarks
  console.log('\n⚡ Decoding Performance Test:');
  
  const results = {};
  
  for (const [formatName, format] of Object.entries(formats)) {
    try {
      const result = measureMediumDecoding(format, encodedData[formatName], esqlData, 50);
      results[formatName] = result;
      console.log(`${format.name}: ${result.avg.toFixed(1)}ms avg, ${result.opsPerSec.toFixed(1)} ops/sec`);
    } catch (error) {
      console.log(`❌ ${format.name} benchmark failed: ${error.message}`);
      results[formatName] = null;
    }
  }
  
  // Performance comparison
  console.log('\n🎯 Medium-Scale Results Summary:');
  console.log('================================');
  
  if (results.json) {
    const jsonOps = results.json.opsPerSec;
    
    for (const [formatName, format] of Object.entries(formats)) {
      if (formatName !== 'json' && results[formatName]) {
        const formatOps = results[formatName].opsPerSec;
        const ratio = formatOps / jsonOps;
        
        if (ratio > 1.0) {
          console.log(`🚀 ${format.name} is ${((ratio - 1) * 100).toFixed(1)}% FASTER than JSON`);
        } else {
          console.log(`📊 ${format.name} is ${(ratio * 100).toFixed(1)}% of JSON performance`);
        }
      }
    }
  }
  
  console.log('\n✅ Medium-scale benchmark complete!');
}

// Run the benchmark
if (require.main === module) {
  try {
    runMediumScaleBenchmark();
  } catch (error) {
    console.error('Benchmark failed:', error);
    process.exit(1);
  }
}

module.exports = { runMediumScaleBenchmark };