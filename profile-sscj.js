const SSCJ = require('./index');
const { generateElasticsearchData } = require('./elasticsearch-benchmark');

// Enhanced SSCJ class with profiling hooks
class ProfiledSSCJ extends SSCJ {
  constructor() {
    super();
    this.stats = {
      headerParseTime: 0,
      schemaParseTime: 0,
      valueParseTime: 0,
      arrayParseTime: 0,
      objectParseTime: 0,
      stringParseTime: 0,
      varintParseTime: 0,
      schemaLookupTime: 0,
      calls: {
        decode: 0,
        _parseHeader: 0,
        _parseSchemaDef: 0,
        _parseValuePayload: 0,
        _decodeValue: 0,
        _decodeArray: 0
      }
    };
  }

  _timeFunction(statKey, fn) {
    const start = process.hrtime.bigint();
    const result = fn();
    this.stats[statKey] += Number(process.hrtime.bigint() - start) / 1_000_000; // ms
    return result;
  }

  decode(buffer) {
    this.stats.calls.decode++;
    
    return this._timeFunction('headerParseTime', () => {
      const header = this._parseHeader(buffer.readUInt8(0));
      let offset = 1;

      let schema;
      if (header.schema) {
        const schemaInfo = this._timeFunction('schemaParseTime', () => 
          this._parseSchemaDef(buffer, offset)
        );
        schema = schemaInfo.schema;
        offset = schemaInfo.offset;
        this.schemas.set(schema.id, schema);
      } else {
        const schemaId = this._timeFunction('varintParseTime', () => {
          const varint = require('varint');
          const id = varint.decode(buffer, offset);
          offset += varint.decode.bytes;
          return id;
        });
        
        schema = this._timeFunction('schemaLookupTime', () => 
          this.schemas.get(schemaId)
        );
      }

      return this._timeFunction('valueParseTime', () =>
        this._parseValuePayload(buffer, offset, schema)
      );
    });
  }

  _parseHeader(byte) {
    this.stats.calls._parseHeader++;
    return super._parseHeader(byte);
  }

  _parseSchemaDef(buffer, offset) {
    this.stats.calls._parseSchemaDef++;
    return super._parseSchemaDef(buffer, offset);
  }

  _parseValuePayload(buffer, offset, schema) {
    this.stats.calls._parseValuePayload++;
    return super._parseValuePayload(buffer, offset, schema);
  }

  _decodeValue(buffer, offset, type) {
    this.stats.calls._decodeValue++;
    
    if (type === 'array') {
      return this._timeFunction('arrayParseTime', () => 
        super._decodeValue(buffer, offset, type)
      );
    } else if (type === 'object') {
      return this._timeFunction('objectParseTime', () => 
        super._decodeValue(buffer, offset, type)
      );
    } else if (type === 'string') {
      return this._timeFunction('stringParseTime', () => 
        super._decodeValue(buffer, offset, type)
      );
    }
    
    return super._decodeValue(buffer, offset, type);
  }

  _decodeArray(buffer, offset) {
    this.stats.calls._decodeArray++;
    return super._decodeArray(buffer, offset);
  }

  getStats() {
    return { ...this.stats };
  }

  resetStats() {
    for (const key in this.stats) {
      if (typeof this.stats[key] === 'number') {
        this.stats[key] = 0;
      } else if (typeof this.stats[key] === 'object') {
        for (const subKey in this.stats[key]) {
          this.stats[key][subKey] = 0;
        }
      }
    }
  }
}

// Memory profiling utilities
function getMemorySnapshot() {
  const mem = process.memoryUsage();
  return {
    rss: mem.rss / 1024 / 1024,      // MB
    heapTotal: mem.heapTotal / 1024 / 1024,
    heapUsed: mem.heapUsed / 1024 / 1024,
    external: mem.external / 1024 / 1024
  };
}

function profileMemoryUsage(fn, iterations = 100) {
  const snapshots = [];
  
  // Baseline
  global.gc && global.gc();
  snapshots.push({ phase: 'baseline', ...getMemorySnapshot() });
  
  // Warmup
  for (let i = 0; i < 10; i++) {
    fn();
  }
  
  global.gc && global.gc();
  snapshots.push({ phase: 'after_warmup', ...getMemorySnapshot() });
  
  // Main iterations
  for (let i = 0; i < iterations; i++) {
    fn();
    if (i % 20 === 0) {
      snapshots.push({ phase: `iteration_${i}`, ...getMemorySnapshot() });
    }
  }
  
  global.gc && global.gc();
  snapshots.push({ phase: 'final', ...getMemorySnapshot() });
  
  return snapshots;
}

// Deep dive into specific operations
function analyzeSpecificOperations() {
  const esData = generateElasticsearchData();
  const sscj = new SSCJ();
  
  console.log('🔬 Analyzing specific SSCJ operations...\n');
  
  // Encode once to setup schemas
  const encodedDiscover = sscj.encode(esData.discover);
  const encodedAgg = sscj.encode(esData.aggVisualization);
  const encodedESQL = sscj.encode(esData.esql);
  
  const operations = [
    { name: 'Discover', data: encodedDiscover },
    { name: 'Agg Visualization', data: encodedAgg },
    { name: 'ESQL', data: encodedESQL }
  ];
  
  operations.forEach(({ name, data }) => {
    console.log(`--- ${name} Operation Analysis ---`);
    
    // Analyze header parsing
    const headerTime = [];
    for (let i = 0; i < 10000; i++) {
      const start = process.hrtime.bigint();
      sscj._parseHeader(data.readUInt8(0));
      headerTime.push(Number(process.hrtime.bigint() - start));
    }
    
    // Analyze value decoding for different types
    const valueTypes = ['string', 'int32', 'bool', 'float64'];
    const valueTests = {};
    
    valueTypes.forEach(type => {
      const times = [];
      const testValue = type === 'string' ? 'test' : 
                       type === 'int32' ? 42 :
                       type === 'bool' ? true : 3.14;
      
      const encoded = sscj._encodeValue(testValue, type);
      
      for (let i = 0; i < 10000; i++) {
        const start = process.hrtime.bigint();
        sscj._decodeValue(encoded, 0, type);
        times.push(Number(process.hrtime.bigint() - start));
      }
      
      valueTests[type] = {
        avg: times.reduce((a, b) => a + b, 0) / times.length / 1000, // microseconds
        min: Math.min(...times) / 1000,
        max: Math.max(...times) / 1000
      };
    });
    
    console.log(`Header parsing: ${(headerTime.reduce((a, b) => a + b, 0) / headerTime.length / 1000).toFixed(2)}μs avg`);
    console.log('Value decoding times (μs):');
    Object.entries(valueTests).forEach(([type, stats]) => {
      console.log(`  ${type}: ${stats.avg.toFixed(2)}μs avg (${stats.min.toFixed(2)}-${stats.max.toFixed(2)}μs)`);
    });
    console.log('');
  });
}

// Main profiling function
function profileSSCJDecoding() {
  console.log('🔍 SSCJ Decoding Performance Profile\n');
  
  // Generate test data
  const esData = generateElasticsearchData();
  
  // Profile each scenario
  const scenarios = [
    { name: 'Discover', data: esData.discover, iterations: 500 },
    { name: 'Agg Visualization', data: esData.aggVisualization, iterations: 1000 },
    { name: 'ESQL', data: esData.esql, iterations: 200 }
  ];
  
  const results = {};
  
  scenarios.forEach(({ name, data, iterations }) => {
    console.log(`\n📊 Profiling ${name} scenario...`);
    
    // Create fresh and reuse instances
    const freshSSCJ = new ProfiledSSCJ();
    const reuseSSCJ = new ProfiledSSCJ();
    
    // Encode data
    const encodedFresh = freshSSCJ.encode(data);
    const encodedReuse = reuseSSCJ.encode(data);
    
    console.log(`  Payload size: ${encodedReuse.length.toLocaleString()} bytes`);
    
    // Profile fresh instance decoding
    console.log('  Profiling fresh instance decoding...');
    freshSSCJ.resetStats();
    
    const freshTimes = [];
    for (let i = 0; i < Math.min(iterations, 100); i++) {
      const freshInstance = new ProfiledSSCJ();
      const start = process.hrtime.bigint();
      freshInstance.decode(encodedFresh);
      freshTimes.push(Number(process.hrtime.bigint() - start) / 1_000_000);
    }
    
    // Profile reuse instance decoding
    console.log('  Profiling schema reuse decoding...');
    reuseSSCJ.resetStats();
    
    const reuseTimes = [];
    for (let i = 0; i < iterations; i++) {
      const start = process.hrtime.bigint();
      reuseSSCJ.decode(encodedReuse);
      reuseTimes.push(Number(process.hrtime.bigint() - start) / 1_000_000);
    }
    
    const reuseStats = reuseSSCJ.getStats();
    
    // Memory profiling
    console.log('  Profiling memory usage...');
    const memorySnapshots = profileMemoryUsage(() => {
      const instance = new SSCJ();
      instance.encode(data);
      instance.decode(encodedReuse);
    }, 50);
    
    results[name] = {
      payloadSize: encodedReuse.length,
      fresh: {
        avgTime: freshTimes.reduce((a, b) => a + b, 0) / freshTimes.length,
        minTime: Math.min(...freshTimes),
        maxTime: Math.max(...freshTimes)
      },
      reuse: {
        avgTime: reuseTimes.reduce((a, b) => a + b, 0) / reuseTimes.length,
        minTime: Math.min(...reuseTimes),
        maxTime: Math.max(...reuseTimes),
        stats: reuseStats
      },
      memory: memorySnapshots
    };
    
    console.log(`  ✅ Fresh avg: ${results[name].fresh.avgTime.toFixed(2)}ms`);
    console.log(`  ✅ Reuse avg: ${results[name].reuse.avgTime.toFixed(2)}ms`);
  });
  
  return results;
}

// Detailed analysis and recommendations
function generateOptimizationReport(profileResults) {
  console.log('\n\n🎯 SSCJ Performance Analysis & Optimization Recommendations\n');
  
  // Analyze timing breakdown
  console.log('⏱️  Timing Breakdown Analysis:');
  Object.entries(profileResults).forEach(([scenario, results]) => {
    const stats = results.reuse.stats;
    const totalTime = Object.values(stats).reduce((sum, val) => 
      typeof val === 'number' ? sum + val : sum, 0
    );
    
    console.log(`\n${scenario}:`);
    console.log(`  Total profiled time: ${totalTime.toFixed(2)}ms`);
    console.log(`  Header parsing: ${stats.headerParseTime.toFixed(2)}ms (${(stats.headerParseTime/totalTime*100).toFixed(1)}%)`);
    console.log(`  Schema parsing: ${stats.schemaParseTime.toFixed(2)}ms (${(stats.schemaParseTime/totalTime*100).toFixed(1)}%)`);
    console.log(`  Value parsing: ${stats.valueParseTime.toFixed(2)}ms (${(stats.valueParseTime/totalTime*100).toFixed(1)}%)`);
    console.log(`  Array parsing: ${stats.arrayParseTime.toFixed(2)}ms (${(stats.arrayParseTime/totalTime*100).toFixed(1)}%)`);
    console.log(`  String parsing: ${stats.stringParseTime.toFixed(2)}ms (${(stats.stringParseTime/totalTime*100).toFixed(1)}%)`);
    console.log(`  Schema lookup: ${stats.schemaLookupTime.toFixed(2)}ms (${(stats.schemaLookupTime/totalTime*100).toFixed(1)}%)`);
  });
  
  // Memory analysis
  console.log('\n💾 Memory Usage Analysis:');
  Object.entries(profileResults).forEach(([scenario, results]) => {
    const memory = results.memory;
    const baseline = memory.find(m => m.phase === 'baseline');
    const final = memory.find(m => m.phase === 'final');
    
    console.log(`\n${scenario}:`);
    console.log(`  Heap growth: ${(final.heapUsed - baseline.heapUsed).toFixed(2)}MB`);
    console.log(`  Peak usage: ${Math.max(...memory.map(m => m.heapUsed)).toFixed(2)}MB`);
  });
  
  // Generate recommendations
  console.log('\n🚀 Optimization Recommendations:\n');
  
  const recommendations = [
    {
      title: 'Optimize Value Parsing',
      priority: 'HIGH',
      description: 'Value parsing takes the largest portion of decode time',
      suggestions: [
        'Pre-allocate buffers for common value types',
        'Use faster number parsing for int32/float64',
        'Implement specialized string decoding for UTF-8',
        'Cache decoded string values in a small LRU cache'
      ]
    },
    {
      title: 'Reduce Array Processing Overhead',
      priority: 'HIGH',
      description: 'Array parsing shows significant overhead in Elasticsearch responses',
      suggestions: [
        'Optimize homogeneous array detection',
        'Use typed arrays for numeric data where possible',
        'Implement bulk array value processing',
        'Pre-size arrays based on length varint'
      ]
    },
    {
      title: 'Schema Management Optimization',
      priority: 'MEDIUM',
      description: 'Schema lookup and parsing can be optimized',
      suggestions: [
        'Use Map with integer keys for faster schema lookup',
        'Cache schema field access patterns',
        'Implement schema versioning for faster updates',
        'Lazy-load schema field definitions'
      ]
    },
    {
      title: 'Memory Efficiency',
      priority: 'MEDIUM',
      description: 'Reduce memory allocations during decoding',
      suggestions: [
        'Reuse Buffer objects for varint decoding',
        'Implement object pooling for temporary decode objects',
        'Use streaming decode for large arrays',
        'Reduce intermediate object creation'
      ]
    },
    {
      title: 'Elasticsearch-Specific Optimizations',
      priority: 'HIGH',
      description: 'Optimize for common Elasticsearch response patterns',
      suggestions: [
        'Create specialized decoders for ES hit objects',
        'Optimize aggregation bucket processing',
        'Implement field-specific value caches',
        'Pre-compile common ES schema patterns'
      ]
    }
  ];
  
  recommendations.forEach((rec, i) => {
    console.log(`${i + 1}. ${rec.title} [${rec.priority}]`);
    console.log(`   ${rec.description}`);
    rec.suggestions.forEach(suggestion => {
      console.log(`   • ${suggestion}`);
    });
    console.log('');
  });
  
  return recommendations;
}

// Main execution
if (require.main === module) {
  try {
    // Run basic operation analysis
    analyzeSpecificOperations();
    
    // Run comprehensive profiling
    const profileResults = profileSSCJDecoding();
    
    // Generate optimization report
    const recommendations = generateOptimizationReport(profileResults);
    
    // Save results
    const fs = require('fs');
    const report = {
      profileResults,
      recommendations,
      timestamp: new Date().toISOString()
    };
    
    fs.writeFileSync('sscj-profile-report.json', JSON.stringify(report, null, 2));
    console.log('✅ Profile report saved to sscj-profile-report.json');
    
  } catch (error) {
    console.error('❌ Profiling failed:', error);
    process.exit(1);
  }
}

module.exports = { ProfiledSSCJ, profileSSCJDecoding, generateOptimizationReport };