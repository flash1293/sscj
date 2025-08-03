const SSCJ = require('./index');

// Large array benchmark to test SSCJ vs JSON on extreme array sizes
function createLargeArrayData(arraySize, dataType = 'mixed') {
  console.log(`Creating test data: ${arraySize.toLocaleString()} element array (${dataType})`);
  
  const testCases = {
    // Homogeneous integer array (best case for SSCJ compression)
    integers: {
      description: `${arraySize.toLocaleString()} integers`,
      data: {
        metadata: { type: 'large_array_test', size: arraySize },
        values: Array.from({ length: arraySize }, (_, i) => i % 10000)
      }
    },
    
    // Homogeneous string array 
    strings: {
      description: `${arraySize.toLocaleString()} strings`,
      data: {
        metadata: { type: 'large_array_test', size: arraySize },
        values: Array.from({ length: arraySize }, (_, i) => `item_${i % 1000}`)
      }
    },
    
    // Mixed type array (worst case for compression)
    mixed: {
      description: `${arraySize.toLocaleString()} mixed values`,
      data: {
        metadata: { type: 'large_array_test', size: arraySize },
        values: Array.from({ length: arraySize }, (_, i) => {
          const mod = i % 5;
          switch (mod) {
            case 0: return i;
            case 1: return `string_${i % 100}`;
            case 2: return i % 2 === 0;
            case 3: return null;
            case 4: return i * 0.1;
          }
        })
      }
    }
  };
  
  return testCases[dataType];
}

function measurePerformance(formatName, encodeFn, decodeFn, data, iterations = 5) {
  console.log(`\n🔬 Testing ${formatName}...`);
  
  // Encoding
  const encodeStart = process.hrtime.bigint();
  const encoded = encodeFn(data);
  const encodeTime = Number(process.hrtime.bigint() - encodeStart) / 1_000_000;
  
  console.log(`  Encode time: ${encodeTime.toFixed(2)}ms`);
  console.log(`  Encoded size: ${encoded.length.toLocaleString()} bytes`);
  
  // Decoding
  const decodeTimes = [];
  const memoryUsage = [];
  
  for (let i = 0; i < iterations; i++) {
    // Force garbage collection if available
    if (global.gc) global.gc();
    
    const memBefore = process.memoryUsage().heapUsed;
    const decodeStart = process.hrtime.bigint();
    
    const decoded = decodeFn(encoded);
    
    const decodeEnd = process.hrtime.bigint();
    const memAfter = process.memoryUsage().heapUsed;
    
    const decodeTime = Number(decodeEnd - decodeStart) / 1_000_000;
    decodeTimes.push(decodeTime);
    memoryUsage.push(memAfter - memBefore);
    
    // Verify correctness on first iteration
    if (i === 0) {
      const isEqual = JSON.stringify(decoded) === JSON.stringify(data);
      if (!isEqual) {
        console.warn(`  ⚠️  Decoded data doesn't match original!`);
      }
    }
  }
  
  const avgDecodeTime = decodeTimes.reduce((a, b) => a + b, 0) / decodeTimes.length;
  const minDecodeTime = Math.min(...decodeTimes);
  const maxDecodeTime = Math.max(...decodeTimes);
  const avgMemory = memoryUsage.reduce((a, b) => a + b, 0) / memoryUsage.length;
  
  console.log(`  Decode time (avg): ${avgDecodeTime.toFixed(2)}ms`);
  console.log(`  Decode time (min): ${minDecodeTime.toFixed(2)}ms`);
  console.log(`  Decode time (max): ${maxDecodeTime.toFixed(2)}ms`);
  console.log(`  Memory usage: ${(avgMemory / 1024 / 1024).toFixed(2)}MB`);
  console.log(`  Operations/sec: ${(1000 / avgDecodeTime).toFixed(0)}`);
  
  return {
    formatName,
    encodeTime,
    encodedSize: encoded.length,
    avgDecodeTime,
    minDecodeTime,
    maxDecodeTime,
    avgMemory,
    opsPerSec: 1000 / avgDecodeTime
  };
}

function runLargeArrayBenchmark() {
  console.log('🚀 Large Array Performance Benchmark\n');
  console.log('Testing hypothesis: Can SSCJ win with very large arrays?\n');
  
  // Test different array sizes
  const arraySizes = [
    10_000,    // 10K
    50_000,    // 50K  
    100_000,   // 100K
    500_000,   // 500K
    1_000_000, // 1M
  ];
  
  const dataTypes = ['integers', 'strings', 'mixed'];
  const results = {};
  
  for (const dataType of dataTypes) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`📊 Testing ${dataType.toUpperCase()} arrays`);
    console.log(`${'='.repeat(60)}`);
    
    results[dataType] = {};
    
    for (const arraySize of arraySizes) {
      console.log(`\n--- Array Size: ${arraySize.toLocaleString()} ---`);
      
      const testCase = createLargeArrayData(arraySize, dataType);
      const data = testCase.data;
      
      // JSON format
      const jsonResults = measurePerformance(
        'JSON',
        (data) => Buffer.from(JSON.stringify(data)),
        (buffer) => JSON.parse(buffer.toString()),
        data
      );
      
      // SSCJ format (fresh instance)
      const sscjResults = measurePerformance(
        'SSCJ',
        (data) => {
          const sscj = new SSCJ();
          return sscj.encode(data);
        },
        (buffer) => {
          const sscj = new SSCJ();
          return sscj.decode(buffer);
        },
        data
      );
      
      // SSCJ format (schema reuse)
      const sscjReuseResults = measurePerformance(
        'SSCJ-Reuse',
        (data) => {
          const sscj = new SSCJ();
          return sscj.encode(data);
        },
        (() => {
          const sscj = new SSCJ();
          sscj.encode(data); // Prime with schema
          return (buffer) => sscj.decode(buffer);
        })(),
        data
      );
      
      // Calculate performance ratios
      const sscjVsJson = sscjResults.opsPerSec / jsonResults.opsPerSec;
      const sscjReuseVsJson = sscjReuseResults.opsPerSec / jsonResults.opsPerSec;
      const compressionRatio = sscjResults.encodedSize / jsonResults.encodedSize;
      
      console.log(`\n📈 Performance Summary:`);
      console.log(`  JSON:        ${jsonResults.opsPerSec.toFixed(0)} ops/sec`);
      console.log(`  SSCJ:        ${sscjResults.opsPerSec.toFixed(0)} ops/sec (${(sscjVsJson * 100).toFixed(1)}% of JSON)`);
      console.log(`  SSCJ-Reuse:  ${sscjReuseResults.opsPerSec.toFixed(0)} ops/sec (${(sscjReuseVsJson * 100).toFixed(1)}% of JSON)`);
      console.log(`  Compression: ${(compressionRatio * 100).toFixed(1)}% of JSON size`);
      
      if (sscjReuseVsJson > 1.0) {
        console.log(`  🎉 SSCJ WINS! ${((sscjReuseVsJson - 1) * 100).toFixed(1)}% faster than JSON`);
      } else {
        console.log(`  📊 JSON wins by ${((1 / sscjReuseVsJson - 1) * 100).toFixed(1)}%`);
      }
      
      // Store results
      results[dataType][arraySize] = {
        json: jsonResults,
        sscj: sscjResults,
        sscjReuse: sscjReuseResults,
        ratios: {
          sscjVsJson,
          sscjReuseVsJson,
          compressionRatio
        }
      };
    }
  }
  
  return results;
}

function analyzeResults(results) {
  console.log(`\n\n${'='.repeat(80)}`);
  console.log('🎯 LARGE ARRAY ANALYSIS SUMMARY');
  console.log(`${'='.repeat(80)}`);
  
  // Find where SSCJ wins (if anywhere)
  const wins = [];
  
  for (const [dataType, sizes] of Object.entries(results)) {
    for (const [arraySize, result] of Object.entries(sizes)) {
      if (result.ratios.sscjReuseVsJson > 1.0) {
        wins.push({
          dataType,
          arraySize: parseInt(arraySize),
          ratio: result.ratios.sscjReuseVsJson,
          compressionRatio: result.ratios.compressionRatio
        });
      }
    }
  }
  
  if (wins.length > 0) {
    console.log(`\n🏆 SSCJ VICTORIES FOUND:`);
    wins.forEach(win => {
      console.log(`  ${win.dataType} @ ${win.arraySize.toLocaleString()}: ${((win.ratio - 1) * 100).toFixed(1)}% faster, ${(win.compressionRatio * 100).toFixed(1)}% size`);
    });
  } else {
    console.log(`\n❌ No scenarios where SSCJ outperforms JSON`);
  }
  
  // Analyze trends
  console.log(`\n📊 PERFORMANCE TRENDS:`);
  
  for (const [dataType, sizes] of Object.entries(results)) {
    console.log(`\n${dataType.toUpperCase()}:`);
    console.log('Size'.padEnd(12) + 'JSON ops/s'.padEnd(12) + 'SSCJ %'.padEnd(10) + 'Compression'.padEnd(12) + 'Winner');
    console.log('-'.repeat(56));
    
    for (const [arraySize, result] of Object.entries(sizes)) {
      const winner = result.ratios.sscjReuseVsJson > 1.0 ? 'SSCJ' : 'JSON';
      const ratio = `${(result.ratios.sscjReuseVsJson * 100).toFixed(0)}%`;
      const compression = `${(result.ratios.compressionRatio * 100).toFixed(0)}%`;
      
      console.log(
        arraySize.padEnd(12) + 
        result.json.opsPerSec.toFixed(0).padEnd(12) + 
        ratio.padEnd(10) + 
        compression.padEnd(12) + 
        winner
      );
    }
  }
  
  // Memory efficiency analysis
  console.log(`\n💾 MEMORY EFFICIENCY:`);
  
  for (const [dataType, sizes] of Object.entries(results)) {
    const largest = Object.entries(sizes).pop()[1]; // Get largest array results
    const jsonMem = largest.json.avgMemory / 1024 / 1024;
    const sscjMem = largest.sscjReuse.avgMemory / 1024 / 1024;
    
    console.log(`${dataType}: JSON ${jsonMem.toFixed(1)}MB, SSCJ ${sscjMem.toFixed(1)}MB (${(sscjMem/jsonMem*100).toFixed(0)}%)`);
  }
  
  return wins.length > 0;
}

// Main execution
if (require.main === module) {
  try {
    const results = runLargeArrayBenchmark();
    const sscjWinsAnywhere = analyzeResults(results);
    
    // Save results
    const fs = require('fs');
    fs.writeFileSync('large-array-results.json', JSON.stringify(results, null, 2));
    
    console.log(`\n✅ Results saved to large-array-results.json`);
    console.log(`\n🎯 FINAL ANSWER: ${sscjWinsAnywhere ? 'YES - SSCJ can win with very large arrays!' : 'NO - JSON dominates even with very large arrays'}`);
    
  } catch (error) {
    console.error('❌ Large array benchmark failed:', error);
    process.exit(1);
  }
}

module.exports = { createLargeArrayData, runLargeArrayBenchmark };