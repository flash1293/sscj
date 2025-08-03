// const SSCJ = require('./index.js');
import SSCJ from './index.js';
import { encode as cborEncode, decode as cborDecode } from 'cbor-x';

const cbor = {
  encode: cborEncode,
  decode: cborDecode
};


// Generate massive ESQL dataset: 100k rows × 20 floating point columns
function generateMassiveESQLData() {
  console.log('Generating massive ESQL dataset: 100,000 rows × 20 floating point columns...');
  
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
  
  console.log('Generating 100,000 rows of floating point data...');
  const values = [];
  
  // Generate 100k rows of 20 floating point columns each
  for (let row = 0; row < 100000; row++) {
    const rowData = [];
    
    // Generate 20 floating point values with realistic ranges
    rowData.push(Math.random() * 1000);      // response_time_ms: 0-1000
    rowData.push(Math.random() * 100);       // cpu_usage_pct: 0-100
    rowData.push(Math.random() * 8192);      // memory_usage_mb: 0-8192
    rowData.push(Math.random() * 1000000);   // disk_io_rate: 0-1M
    rowData.push(Math.random() * 1000000000); // network_in_bytes: 0-1B
    rowData.push(Math.random() * 1000000000); // network_out_bytes: 0-1B
    rowData.push(Math.random());             // cache_hit_ratio: 0-1
    rowData.push(Math.random() * 5000);      // query_duration: 0-5000
    rowData.push(Math.random() * 100);       // thread_pool_usage: 0-100
    rowData.push(Math.random() * 1000);      // gc_time_ms: 0-1000
    rowData.push(Math.random() * 4096);      // heap_usage_mb: 0-4096
    rowData.push(Math.random() * 10000);     // request_rate: 0-10k
    rowData.push(Math.random() * 5);         // error_rate_pct: 0-5
    rowData.push(Math.random() * 1000);      // latency_p95: 0-1000
    rowData.push(Math.random() * 2000);      // latency_p99: 0-2000
    rowData.push(Math.random() * 50000);     // throughput_rps: 0-50k
    rowData.push(Math.random() * 1000);      // connection_count: 0-1000
    rowData.push(Math.random() * 100);       // queue_depth: 0-100
    rowData.push(Math.random() * 1000);      // batch_size: 0-1000
    rowData.push(Math.random() * 10000);     // processing_time: 0-10k
    
    values.push(rowData);
    
    // Progress indicator
    if (row % 10000 === 0) {
      console.log(`Generated ${row.toLocaleString()} rows...`);
    }
  }
  
  console.log('✅ Generated 100,000 rows complete!');
  
  return {
    columns: columns,
    values: values,
    response_time_ms: 15000, // Simulate longer query time for large dataset
    took: 15000
  };
}

// Validate that decoded data matches original data (optimized for large datasets)
function validateLargeData(original, decoded) {
  try {
    // Quick validation - check structure and sample data points
    if (!decoded.columns || !decoded.values) {
      console.error('Decoded data missing columns or values');
      return false;
    }
    
    if (decoded.columns.length !== original.columns.length) {
      console.error(`Column count mismatch: ${decoded.columns.length} vs ${original.columns.length}`);
      return false;
    }
    
    if (decoded.values.length !== original.values.length) {
      console.error(`Row count mismatch: ${decoded.values.length} vs ${original.values.length}`);
      return false;
    }
    
    // Sample validation - check first, middle, and last rows
    const sampleIndices = [0, Math.floor(original.values.length / 2), original.values.length - 1];
    
    for (const idx of sampleIndices) {
      const origRow = original.values[idx];
      const decodedRow = decoded.values[idx];
      
      if (origRow.length !== decodedRow.length) {
        console.error(`Row ${idx} length mismatch: ${decodedRow.length} vs ${origRow.length}`);
        return false;
      }
      
      // Check a few values in each sample row
      for (let col = 0; col < Math.min(5, origRow.length); col++) {
        if (Math.abs(origRow[col] - decodedRow[col]) > 0.0001) {
          console.error(`Row ${idx}, col ${col} value mismatch: ${decodedRow[col]} vs ${origRow[col]}`);
          return false;
        }
      }
    }
    
    console.log('✅ Large dataset validation passed');
    return true;
  } catch (error) {
    console.error('Validation error:', error);
    return false;
  }
}

// Measure decoding performance for large datasets
function measureLargeDecoding(format, data, originalData, iterations = 10) {
  const times = [];
  let totalMemoryUsed = 0;
  
  console.log(`\nBenchmarking ${format.name || 'unknown'} with ${iterations} iterations...`);
  
  // Warm up (fewer iterations for large data)
  for (let i = 0; i < 3; i++) {
    format.decode(data);
  }
  
  for (let i = 0; i < iterations; i++) {
    const memBefore = process.memoryUsage().heapUsed;
    const start = process.hrtime.bigint();
    const result = format.decode(data);
    const end = process.hrtime.bigint();
    const memAfter = process.memoryUsage().heapUsed;
    
    // Validate on first iteration only
    if (i === 0) {
      if (!validateLargeData(originalData, result)) {
        throw new Error(`Large dataset validation failed for format ${format.name || 'unknown'}`);
      }
    }
    
    times.push(Number(end - start));
    totalMemoryUsed += Math.max(0, memAfter - memBefore);
    
    console.log(`  Iteration ${i + 1}/${iterations}: ${(Number(end - start) / 1_000_000).toFixed(0)}ms`);
  }
  
  return {
    min: Math.min(...times) / 1_000_000,
    max: Math.max(...times) / 1_000_000,
    avg: times.reduce((a, b) => a + b, 0) / times.length / 1_000_000,
    median: times.sort((a, b) => a - b)[Math.floor(times.length / 2)] / 1_000_000,
    p95: times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)] / 1_000_000,
    p99: times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)] / 1_000_000,
    opsPerSec: 1_000_000_000 / (times.reduce((a, b) => a + b, 0) / times.length),
    avgMemoryPerOp: totalMemoryUsed / iterations / 1024 / 1024, // MB
    totalMemoryUsed: totalMemoryUsed / 1024 / 1024 // MB
  };
}

// Format bytes with appropriate unit
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)}GB`;
}

// Format numbers with thousand separators
function formatNumber(num) {
  return num.toLocaleString();
}

// Run large-scale ESQL benchmark
function runLargeESQLBenchmark() {
  console.log('🚀 Large-Scale ESQL Benchmark: 100k rows × 20 floating point columns');
  console.log('========================================================================');
  console.log('Testing SSCJ vs JSON vs CBOR for massive tabular datasets in browsers\n');
  
  // Generate massive dataset
  const esqlData = generateMassiveESQLData();
  
  console.log(`\n📊 Dataset Statistics:`);
  console.log(`Rows: ${formatNumber(esqlData.values.length)}`);
  console.log(`Columns: ${esqlData.columns.length} (all floating point)`);
  console.log(`Total Data Points: ${formatNumber(esqlData.values.length * esqlData.columns.length)}`);
  
  // Prepare formats
  const formats = {
    json: {
      name: 'JSON',
      encode: (obj) => Buffer.from(JSON.stringify(obj)),
      decode: (buf) => JSON.parse(buf.toString())
    },
    cbor: {
      name: 'CBOR',
      encode: (obj) => {
        try {
          return cbor.encode(obj);
        } catch (error) {
          throw new Error(`CBOR encoding failed: ${error.message}`);
        }
      },
      decode: (buf) => {
        try {
          return cbor.decode(buf);
        } catch (error) {
          throw new Error(`CBOR decoding failed: ${error.message}`);
        }
      }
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
    const startTime = Date.now();
    
    try {
      encodedData[formatName] = format.encode(esqlData);
      payloadSizes[formatName] = encodedData[formatName].length;
      
      const encodeTime = Date.now() - startTime;
      console.log(`✅ ${format.name} encoded in ${encodeTime.toLocaleString()}ms: ${formatBytes(payloadSizes[formatName])}`);
    } catch (error) {
      console.error(`❌ ${format.name} encoding failed:`, error.message);
      return;
    }
  }
  
  // Compare payload sizes
  console.log('\n📦 Payload Size Comparison:');
  console.log('Format'.padEnd(10) + 'Size'.padEnd(15) + 'vs JSON'.padEnd(15) + 'Compression');
  console.log('-'.repeat(55));
  
  const jsonSize = payloadSizes.json;
  for (const [formatName, format] of Object.entries(formats)) {
    const size = payloadSizes[formatName];
    const ratio = ((size / jsonSize) * 100).toFixed(1);
    const vs = formatName === 'json' ? '100%' : `${ratio}%`;
    const compression = formatName === 'json' ? 'baseline' : `${(100 - parseFloat(ratio)).toFixed(1)}% reduction`;
    console.log(format.name.padEnd(10) + formatBytes(size).padEnd(15) + vs.padEnd(15) + compression);
  }
  
  // Run decoding benchmarks
  console.log('\n⚡ Decoding Performance Test:');
  console.log('(Using fewer iterations due to large dataset size)');
  
  const results = {};
  
  for (const [formatName, format] of Object.entries(formats)) {
    try {
      const result = measureLargeDecoding(format, encodedData[formatName], esqlData, 10);
      results[formatName] = result;
    } catch (error) {
      console.error(`❌ ${format.name} benchmark failed:`, error.message);
      results[formatName] = null;
    }
  }
  
  // Print results
  console.log('\n📈 LARGE-SCALE ESQL RESULTS');
  console.log('===========================');
  
  console.log('\n⚡ Decoding Performance:');
  console.log('Format'.padEnd(10) + 'Avg Time'.padEnd(12) + 'Ops/sec'.padEnd(12) + 'Memory'.padEnd(12));
  console.log('-'.repeat(46));
  
  for (const [formatName, format] of Object.entries(formats)) {
    const result = results[formatName];
    if (result) {
      console.log(
        format.name.padEnd(10) +
        `${result.avg.toFixed(0)}ms`.padEnd(12) +
        `${result.opsPerSec.toFixed(1)}`.padEnd(12) +
        `${result.avgMemoryPerOp.toFixed(0)}MB`.padEnd(12)
      );
    } else {
      console.log(format.name.padEnd(10) + 'FAILED'.padEnd(36));
    }
  }
  
  // Performance comparison
  if (results.json) {
    const jsonOps = results.json.opsPerSec;
    
    console.log('\n🎯 Performance vs JSON:');
    
    for (const [formatName, format] of Object.entries(formats)) {
      if (formatName !== 'json' && results[formatName]) {
        const formatOps = results[formatName].opsPerSec;
        const ratio = formatOps / jsonOps;
        
        if (ratio > 1.0) {
          console.log(`🚀 ${format.name} is ${((ratio - 1) * 100).toFixed(1)}% FASTER than JSON!`);
          console.log(`   ${formatOps.toFixed(1)} ops/sec vs ${jsonOps.toFixed(1)} ops/sec`);
        } else {
          console.log(`📊 ${format.name} is ${(ratio * 100).toFixed(1)}% of JSON performance`);
          console.log(`   ${formatOps.toFixed(1)} ops/sec vs ${jsonOps.toFixed(1)} ops/sec`);
        }
        
        // Compression benefit
        const compressionRatio = (payloadSizes[formatName] / payloadSizes.json) * 100;
        console.log(`💾 ${format.name} payload is ${compressionRatio.toFixed(1)}% of JSON size`);
        console.log(`   ${formatBytes(payloadSizes[formatName])} vs ${formatBytes(payloadSizes.json)}\n`);
      }
    }
  }
  
  console.log('\n✅ Large-scale ESQL benchmark complete!');
  console.log(`📊 Dataset: ${formatNumber(esqlData.values.length)} rows × ${esqlData.columns.length} columns = ${formatNumber(esqlData.values.length * esqlData.columns.length)} floating point values`);
}

// Run the benchmark
try {
  runLargeESQLBenchmark();
} catch (error) {
  console.error('Benchmark failed:', error);
  process.exit(1);
}