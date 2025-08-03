const SSCJ = require('./index');
const cbor = require('cbor');
const smile = require('smile-js');

// Test data sets of varying complexity and size
const TEST_DATASETS = {
  simple: {
    id: 1,
    name: "Alice",
    active: true
  },
  
  medium: {
    id: 12345,
    name: "John Doe",
    email: "john.doe@example.com",
    isActive: true,
    balance: 1234.56,
    lastLogin: "2023-01-01T00:00:00.000Z",
    address: {
      street: "123 Main St",
      city: "Anytown",
      zip: "12345"
    },
    roles: ["admin", "editor"],
    preferences: {
      theme: "dark",
      notifications: true
    }
  },
  
  complex: {
    users: Array.from({length: 50}, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `user${i + 1}@example.com`,
      profile: {
        age: 20 + (i % 50),
        location: {
          city: `City ${i % 10}`,
          country: "US",
          coords: {lat: 40.7128 + (i * 0.01), lng: -74.0060 + (i * 0.01)}
        }
      },
      posts: Array.from({length: i % 5 + 1}, (_, j) => ({
        id: j + 1,
        title: `Post ${j + 1} by User ${i + 1}`,
        content: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
        tags: [`tag${j}`, `user${i}`],
        stats: {likes: j * 10, shares: j * 2, views: j * 100}
      }))
    }))
  }
};

// Function to measure decoding performance
function measureDecoding(format, data, iterations = 10000) {
  const times = [];
  
  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    format.decode(data);
    const end = process.hrtime.bigint();
    times.push(Number(end - start));
  }
  
  return {
    min: Math.min(...times) / 1_000_000, // Convert to ms
    max: Math.max(...times) / 1_000_000,
    avg: times.reduce((a, b) => a + b, 0) / times.length / 1_000_000,
    median: times.sort((a, b) => a - b)[Math.floor(times.length / 2)] / 1_000_000,
    opsPerSec: 1_000_000_000 / (times.reduce((a, b) => a + b, 0) / times.length)
  };
}

// Format implementations
const formats = {
  json: {
    encode: (obj) => Buffer.from(JSON.stringify(obj)),
    decode: (buf) => JSON.parse(buf.toString())
  },
  
  cbor: {
    encode: (obj) => cbor.encode(obj),
    decode: (buf) => cbor.decodeFirstSync(buf)
  },
  
  smile: {
    encode: (obj) => smile.encode(obj),
    decode: (buf) => smile.decode(buf)
  },
  
  sscj: {
    encode: (obj) => {
      const sscj = new SSCJ();
      return sscj.encode(obj);
    },
    decode: (buf) => {
      const sscj = new SSCJ();
      return sscj.decode(buf);
    }
  },
  
  // SSCJ with schema reuse (more realistic scenario)
  sscjReuse: {
    sscj: new SSCJ(),
    encode: function(obj) {
      return this.sscj.encode(obj);
    },
    decode: function(buf) {
      return this.sscj.decode(buf);
    }
  }
};

// Prepare encoded data for each format and dataset
function prepareEncodedData() {
  const encodedData = {};
  
  for (const [datasetName, dataset] of Object.entries(TEST_DATASETS)) {
    encodedData[datasetName] = {};
    
    for (const [formatName, format] of Object.entries(formats)) {
      try {
        encodedData[datasetName][formatName] = format.encode(dataset);
      } catch (error) {
        console.warn(`Failed to encode ${datasetName} with ${formatName}:`, error.message);
        encodedData[datasetName][formatName] = null;
      }
    }
  }
  
  return encodedData;
}

// Run benchmarks
function runBenchmarks() {
  console.log('🚀 SSCJ Decoding Performance Benchmark\n');
  console.log('Preparing encoded data...');
  
  const encodedData = prepareEncodedData();
  
  // Show payload sizes
  console.log('\n📊 Payload Sizes (bytes):');
  console.log('Format'.padEnd(12) + 'Simple'.padEnd(10) + 'Medium'.padEnd(10) + 'Complex'.padEnd(10));
  console.log('-'.repeat(42));
  
  for (const formatName of Object.keys(formats)) {
    const sizes = Object.keys(TEST_DATASETS).map(datasetName => {
      const data = encodedData[datasetName][formatName];
      return data ? data.length.toString() : 'N/A';
    });
    console.log(formatName.padEnd(12) + sizes.map(s => s.padEnd(10)).join(''));
  }
  
  // Run decoding benchmarks
  console.log('\n⚡ Decoding Performance (operations per second):');
  console.log('Format'.padEnd(12) + 'Simple'.padEnd(12) + 'Medium'.padEnd(12) + 'Complex'.padEnd(12));
  console.log('-'.repeat(48));
  
  const results = {};
  
  for (const [formatName, format] of Object.entries(formats)) {
    results[formatName] = {};
    const opsPerSec = [];
    
    for (const [datasetName, dataset] of Object.entries(TEST_DATASETS)) {
      const encodedBuffer = encodedData[datasetName][formatName];
      
      if (!encodedBuffer) {
        opsPerSec.push('N/A');
        results[formatName][datasetName] = null;
        continue;
      }
      
      // Fewer iterations for complex dataset to keep benchmark reasonable
      const iterations = datasetName === 'complex' ? 1000 : 10000;
      
      try {
        const perf = measureDecoding(format, encodedBuffer, iterations);
        results[formatName][datasetName] = perf;
        opsPerSec.push(Math.round(perf.opsPerSec).toLocaleString());
      } catch (error) {
        console.warn(`\nError benchmarking ${formatName} with ${datasetName}:`, error.message);
        opsPerSec.push('ERROR');
        results[formatName][datasetName] = null;
      }
    }
    
    console.log(formatName.padEnd(12) + opsPerSec.map(s => s.toString().padEnd(12)).join(''));
  }
  
  // Detailed results
  console.log('\n📋 Detailed Performance Metrics (ms):');
  for (const [datasetName, dataset] of Object.entries(TEST_DATASETS)) {
    console.log(`\n--- ${datasetName.toUpperCase()} Dataset ---`);
    console.log('Format'.padEnd(12) + 'Min'.padEnd(8) + 'Avg'.padEnd(8) + 'Max'.padEnd(8) + 'Median'.padEnd(10) + 'Ops/sec'.padEnd(12));
    console.log('-'.repeat(58));
    
    for (const [formatName, format] of Object.entries(formats)) {
      const result = results[formatName][datasetName];
      
      if (!result) {
        console.log(formatName.padEnd(12) + 'N/A');
        continue;
      }
      
      console.log(
        formatName.padEnd(12) +
        result.min.toFixed(3).padEnd(8) +
        result.avg.toFixed(3).padEnd(8) +
        result.max.toFixed(3).padEnd(8) +
        result.median.toFixed(3).padEnd(10) +
        Math.round(result.opsPerSec).toLocaleString().padEnd(12)
      );
    }
  }
  
  return results;
}

// Run the benchmarks
if (require.main === module) {
  try {
    const results = runBenchmarks();
    
    // Save results to file for analysis
    const fs = require('fs');
    fs.writeFileSync('benchmark-results.json', JSON.stringify(results, null, 2));
    console.log('\n✅ Results saved to benchmark-results.json');
    
  } catch (error) {
    console.error('❌ Benchmark failed:', error);
    process.exit(1);
  }
}

module.exports = { runBenchmarks, TEST_DATASETS, formats };