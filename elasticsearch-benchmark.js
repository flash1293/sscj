const SSCJ = require('./index.js'); // Import SSCJ for encoding/decoding
const cborX = require('cbor-x'); // Import cbor-x for CBOR encoding/decoding
const smileJS = require('smile-js'); // Import smile-js for Smile encoding/decoding


const cbor = {
  encode: cborX.encode,
  decode: cborX.decode
};
const smile = {
  encode: smileJS.encode,
  decode: smileJS.decode
};

// Generate realistic Elasticsearch response data
function generateElasticsearchData() {
  // Helper to generate random data
  const randomString = (len) => Math.random().toString(36).substring(2, len + 2);
  const randomEmail = () => `${randomString(8)}@${randomString(6)}.com`;
  const randomDate = () => new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000).toISOString();
  const randomIP = () => `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;

  const datasets = {};

  // 1. Discover: 500 documents with _source and fields
  datasets.discover = {
    took: 45,
    timed_out: false,
    _shards: { total: 5, successful: 5, skipped: 0, failed: 0 },
    hits: {
      total: { value: 10000, relation: "gte" },
      max_score: 1.0,
      hits: Array.from({ length: 500 }, (_, i) => ({
        _index: "logs-2023.12",
        _type: "_doc",
        _id: `doc_${i + 1}`,
        _score: 1.0 - (i * 0.001),
        _source: {
          "@timestamp": randomDate(),
          message: `This is log message ${i + 1} with some detailed content that represents a typical log entry`,
          level: ["INFO", "WARN", "ERROR", "DEBUG"][i % 4],
          service: {
            name: ["web-server", "auth-service", "database", "cache"][i % 4],
            version: "1.2.3",
            environment: ["production", "staging", "development"][i % 3]
          },
          user: {
            id: `user_${Math.floor(i / 10) + 1}`,
            email: randomEmail(),
            ip: randomIP()
          },
          request: {
            method: ["GET", "POST", "PUT", "DELETE"][i % 4],
            url: `/api/v1/endpoint_${i % 20}`,
            duration: Math.random() * 1000,
            status_code: [200, 201, 400, 404, 500][i % 5]
          },
          metadata: {
            trace_id: randomString(32),
            span_id: randomString(16),
            tags: [`tag_${i % 10}`, `category_${i % 5}`],
            custom_field_1: randomString(20),
            custom_field_2: Math.random() * 1000,
            custom_field_3: Math.random() > 0.5
          }
        },
        fields: {
          "@timestamp": [randomDate()],
          "service.name": [["web-server", "auth-service", "database", "cache"][i % 4]],
          "user.id": [`user_${Math.floor(i / 10) + 1}`],
          "request.status_code": [[200, 201, 400, 404, 500][i % 5]]
        }
      }))
    }
  };

  // 2. Agg Visualization: 100 time buckets × 20 terms buckets
  datasets.aggVisualization = {
    took: 123,
    timed_out: false,
    _shards: { total: 5, successful: 5, skipped: 0, failed: 0 },
    hits: { total: { value: 50000, relation: "eq" }, max_score: null, hits: [] },
    aggregations: {
      time_buckets: {
        buckets: Array.from({ length: 100 }, (_, i) => {
          const timestamp = new Date(Date.now() - (99 - i) * 60 * 60 * 1000).toISOString();
          return {
            key_as_string: timestamp,
            key: Date.parse(timestamp),
            doc_count: Math.floor(Math.random() * 1000) + 100,
            terms_agg: {
              doc_count_error_upper_bound: 0,
              sum_other_doc_count: 45,
              buckets: Array.from({ length: 20 }, (_, j) => ({
                key: `term_${j + 1}_bucket_${i}`,
                doc_count: Math.floor(Math.random() * 100) + 10,
                avg_metric: {
                  value: Math.random() * 1000
                },
                max_metric: {
                  value: Math.random() * 2000
                },
                percentiles: {
                  values: {
                    "50.0": Math.random() * 500,
                    "95.0": Math.random() * 1500,
                    "99.0": Math.random() * 1800
                  }
                }
              }))
            }
          };
        })
      }
    }
  };

  // 3. ESQL: 3000-row table with 7 columns (including floating point columns)
  datasets.esql = {
    columns: [
      { name: "timestamp", type: "datetime" },
      { name: "user_id", type: "keyword" },
      { name: "action", type: "keyword" },
      { name: "duration_ms", type: "long" },
      { name: "success", type: "boolean" },
      { name: "response_time", type: "double" },
      { name: "cpu_usage", type: "double" }
    ],
    values: Array.from({ length: 3000 }, (_, i) => [
      randomDate(),
      `user_${Math.floor(i / 20) + 1}`,
      ["login", "logout", "view", "edit", "delete", "create"][i % 6],
      Math.floor(Math.random() * 5000) + 10,
      Math.random() > 0.1, // 90% success rate
      Math.random() * 1000.0, // response_time floating point
      Math.random() * 100.0   // cpu_usage floating point
    ]),
    response_time_ms: 234,
    took: 234
  };

  datasets.esql_columnar = {
    columns: [
      { name: "timestamp", type: "datetime" },
      { name: "user_id", type: "keyword" },
      { name: "action", type: "keyword" },
      { name: "duration_ms", type: "long" },
      { name: "success", type: "boolean" },
      { name: "response_time", type: "double" },
      { name: "cpu_usage", type: "double" }
    ],
    values: [
      Array.from({ length: 3000 }, (_, i) => randomDate()),
      Array.from({ length: 3000 }, (_, i) => `user_${Math.floor(i / 20) + 1}`),
      Array.from({ length: 3000 }, (_, i) => ["login", "logout", "view", "edit", "delete", "create"][i % 6]),
      Array.from({ length: 3000 }, (_, i) => Math.floor(Math.random() * 5000) + 10),
      Array.from({ length: 3000 }, () => Math.random() > 0.1), // 90% success rate
      Array.from({ length: 3000 }, () => Math.random() * 1000.0), // response_time floating point
      Array.from({ length: 3000 }, () => Math.random() * 100.0)   // cpu_usage floating point
    ],
    response_time_ms: 234,
    took: 234
  };

  datasets.discover;
  datasets.aggVisualization;

  return datasets;
}

// Format implementations (same as before but optimized for ES data)
const formats = {
  json: {
    encode: (obj) => Buffer.from(JSON.stringify(obj)),
    decode: (buf) => JSON.parse(buf.toString())
  },
  
  cbor: {
    encode: (obj) => cbor.encode(obj),
    decode: (buf) => cbor.decode(buf)
  },
  
  // smile: {
  //   encode: (obj) => smile.encode(obj),
  //   decode: (buf) => smile.decode(buf)
  // },
  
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
  // sscjReuse: {
  //   sscj: new SSCJ(),
  //   encode: function(obj) {
  //     return this.sscj.encode(obj);
  //   },
  //   decode: function(buf) {
  //     return this.sscj.decode(buf);
  //   }
  // }
};

// Validate that decoded data matches original data
function validateDecodedData(original, decoded) {
  try {
    // Use deep equality comparison that handles key reordering
    return deepEqual(original, decoded);
  } catch (error) {
    console.error('Validation error:', error);
    return false;
  }
}

// Deep equality function that handles objects with different key ordering
function deepEqual(obj1, obj2) {
  if (obj1 === obj2) {
    return true;
  }
  
  if (typeof obj1 !== typeof obj2) {
    return false;
  }
  
  if (obj1 === null || obj2 === null) {
    return obj1 === obj2;
  }
  
  if (Array.isArray(obj1)) {
    if (!Array.isArray(obj2) || obj1.length !== obj2.length) {
      return false;
    }
    for (let i = 0; i < obj1.length; i++) {
      if (!deepEqual(obj1[i], obj2[i])) {
        return false;
      }
    }
    return true;
  }
  
  if (typeof obj1 === 'object') {
    const keys1 = Object.keys(obj1).sort();
    const keys2 = Object.keys(obj2).sort();
    
    if (keys1.length !== keys2.length) {
      return false;
    }
    
    for (let i = 0; i < keys1.length; i++) {
      if (keys1[i] !== keys2[i]) {
        return false;
      }
      if (!deepEqual(obj1[keys1[i]], obj2[keys1[i]])) {
        return false;
      }
    }
    return true;
  }
  
  return obj1 === obj2;
}

// Enhanced measurement function with more detailed metrics
function measureDecoding(format, data, originalData, iterations = 1000) {
  const times = [];
  let totalMemoryUsed = 0;
  
  // Warm up
  for (let i = 0; i < 10; i++) {
    format.decode(data);
  }
  
  for (let i = 0; i < iterations; i++) {
    const memBefore = process.memoryUsage().heapUsed;
    const start = process.hrtime.bigint();
    const result = format.decode(data);
    const end = process.hrtime.bigint();
    const memAfter = process.memoryUsage().heapUsed;
    
    // Validate that decoded data matches original (first iteration only)
    if (i === 0) {
      if (!validateDecodedData(originalData, result)) {
        throw new Error(`Decoded data doesn't match original for format ${format.name || 'unknown'}`);
      }
    }
    
    times.push(Number(end - start));
    totalMemoryUsed += Math.max(0, memAfter - memBefore);
  }
  
  return {
    min: Math.min(...times) / 1_000_000,
    max: Math.max(...times) / 1_000_000,
    avg: times.reduce((a, b) => a + b, 0) / times.length / 1_000_000,
    median: times.sort((a, b) => a - b)[Math.floor(times.length / 2)] / 1_000_000,
    p95: times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)] / 1_000_000,
    p99: times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)] / 1_000_000,
    opsPerSec: 1_000_000_000 / (times.reduce((a, b) => a + b, 0) / times.length),
    avgMemoryPerOp: totalMemoryUsed / iterations / 1024 // KB
  };
}

// Prepare encoded data
function prepareEncodedData() {
  console.log('Generating Elasticsearch test data...');
  const esData = generateElasticsearchData();
  const encodedData = {};
  
  for (const [scenarioName, scenario] of Object.entries(esData)) {
    encodedData[scenarioName] = {};
    
    for (const [formatName, format] of Object.entries(formats)) {
      try {
        console.log(`Encoding ${scenarioName} with ${formatName}...`);
        encodedData[scenarioName][formatName] = format.encode(scenario);
      } catch (error) {
        console.warn(`Failed to encode ${scenarioName} with ${formatName}:`, error.message);
        encodedData[scenarioName][formatName] = null;
      }
    }
  }
  
  return { esData, encodedData };
}

// Run Elasticsearch-specific benchmarks
function runElasticsearchBenchmarks() {
  console.log('🔍 Elasticsearch Response Decoding Benchmark\n');
  
  const { esData, encodedData } = prepareEncodedData();
  
  // Show payload sizes
  console.log('\n📊 Elasticsearch Payload Sizes (bytes):');
  console.log('Format'.padEnd(12) + 'Discover'.padEnd(12) + 'Agg Viz'.padEnd(12) + 'ESQL'.padEnd(12));
  console.log('-'.repeat(48));
  
  for (const formatName of Object.keys(formats)) {
    const sizes = Object.keys(esData).map(scenarioName => {
      const data = encodedData[scenarioName][formatName];
      return data ? data.length.toLocaleString() : 'N/A';
    });
    console.log(formatName.padEnd(12) + sizes.map(s => s.padEnd(12)).join(''));
  }
  
  // Show compression ratios
  console.log('\n📈 Compression Ratios (vs JSON):');
  console.log('Format'.padEnd(12) + 'Discover'.padEnd(12) + 'Agg Viz'.padEnd(12) + 'ESQL'.padEnd(12));
  console.log('-'.repeat(48));
  
  for (const formatName of Object.keys(formats)) {
    if (formatName === 'json') {
      console.log(formatName.padEnd(12) + '100%'.padEnd(12) + '100%'.padEnd(12) + '100%'.padEnd(12));
      continue;
    }
    
    const ratios = Object.keys(esData).map(scenarioName => {
      const jsonSize = encodedData[scenarioName]['json']?.length;
      const formatSize = encodedData[scenarioName][formatName]?.length;
      if (!jsonSize || !formatSize) return 'N/A';
      return `${Math.round((formatSize / jsonSize) * 100)}%`;
    });
    console.log(formatName.padEnd(12) + ratios.map(r => r.padEnd(12)).join(''));
  }
  
  // Run decoding benchmarks
  console.log('\n⚡ Decoding Performance (operations per second):');
  console.log('Format'.padEnd(12) + 'Discover'.padEnd(12) + 'Agg Viz'.padEnd(12) + 'ESQL'.padEnd(12));
  console.log('-'.repeat(48));
  
  const results = {};
  
  for (const [formatName, format] of Object.entries(formats)) {
    results[formatName] = {};
    const opsPerSec = [];
    
    for (const [scenarioName, scenario] of Object.entries(esData)) {
      const encodedBuffer = encodedData[scenarioName][formatName];
      
      if (!encodedBuffer) {
        opsPerSec.push('N/A');
        results[formatName][scenarioName] = null;
        continue;
      }
      
      // Adjust iterations based on data size
      const iterations = scenarioName === 'esql' ? 100 : scenarioName === 'discover' ? 200 : 500;
      
      try {
        console.log(`\nBenchmarking ${formatName} ${scenarioName}...`);
        const perf = measureDecoding(format, encodedBuffer, scenario, iterations);
        results[formatName][scenarioName] = perf;
        opsPerSec.push(Math.round(perf.opsPerSec).toLocaleString());
      } catch (error) {
        console.warn(`\nError benchmarking ${formatName} with ${scenarioName}:`, error.message);
        opsPerSec.push('ERROR');
        results[formatName][scenarioName] = null;
      }
    }
    
    console.log(formatName.padEnd(12) + opsPerSec.map(s => s.toString().padEnd(12)).join(''));
  }
  
  // Detailed results
  console.log('\n📋 Detailed Performance Metrics:');
  for (const [scenarioName, scenario] of Object.entries(esData)) {
    console.log(`\n--- ${scenarioName.toUpperCase()} Scenario ---`);
    console.log('Format'.padEnd(12) + 'Avg(ms)'.padEnd(10) + 'P95(ms)'.padEnd(10) + 'P99(ms)'.padEnd(10) + 'Ops/sec'.padEnd(12) + 'Mem(KB)'.padEnd(10));
    console.log('-'.repeat(64));
    
    for (const [formatName, format] of Object.entries(formats)) {
      const result = results[formatName][scenarioName];
      
      if (!result) {
        console.log(formatName.padEnd(12) + 'N/A');
        continue;
      }
      
      console.log(
        formatName.padEnd(12) +
        result.avg.toFixed(2).padEnd(10) +
        result.p95.toFixed(2).padEnd(10) +
        result.p99.toFixed(2).padEnd(10) +
        Math.round(result.opsPerSec).toLocaleString().padEnd(12) +
        result.avgMemoryPerOp.toFixed(1).padEnd(10)
      );
    }
  }
  
  return results;
}

// Main execution
if (require.main === module) {
  console.log('Starting Elasticsearch benchmark...');
  try {
    const results = runElasticsearchBenchmarks();
    
    // Save results
    // fs.writeFileSync('elasticsearch-benchmark-results.json', JSON.stringify(results, null, 2));
    // console.log('\n✅ Results saved to elasticsearch-benchmark-results.json');
    
  } catch (error) {
    console.error('❌ Elasticsearch benchmark failed:', error);
    process.exit(1);
  }
}
module.exports = { runElasticsearchBenchmarks, generateElasticsearchData, formats };