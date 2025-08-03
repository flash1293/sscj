const SSCJ = require('./index');
const { generateElasticsearchData } = require('./elasticsearch-benchmark');

// Enhanced SSCJ profiler specifically for ESQL analysis
class ESQLProfiledSSCJ extends SSCJ {
  constructor() {
    super();
    this.esqlStats = {
      totalDecodeTime: 0,
      headerParseTime: 0,
      schemaOperations: 0,
      valueDecoding: {
        totalTime: 0,
        stringTime: 0,
        intTime: 0,
        boolTime: 0,
        arrayTime: 0,
        calls: { string: 0, int: 0, bool: 0, array: 0 }
      },
      arrayOperations: {
        totalTime: 0,
        typeDetectionTime: 0,
        allocationTime: 0,
        populationTime: 0,
        calls: 0,
        elementsProcessed: 0
      },
      varintOperations: {
        totalTime: 0,
        calls: 0
      },
      bufferOperations: {
        totalTime: 0,
        calls: 0
      }
    };
  }

  _timeOperation(statPath, fn) {
    const start = process.hrtime.bigint();
    const result = fn();
    const elapsed = Number(process.hrtime.bigint() - start) / 1_000_000; // ms
    
    // Navigate to nested stat path
    let current = this.esqlStats;
    const parts = statPath.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      current = current[parts[i]];
    }
    current[parts[parts.length - 1]] += elapsed;
    
    return result;
  }

  decode(buffer) {
    const start = process.hrtime.bigint();
    const result = this._timeOperation('headerParseTime', () => {
      const header = this._parseHeader(buffer.readUInt8(0));
      let offset = 1;

      let schema;
      if (header.schema) {
        const schemaInfo = this._timeOperation('schemaOperations', () => 
          this._parseSchemaDef(buffer, offset)
        );
        schema = schemaInfo.schema;
        offset = schemaInfo.offset;
        this.schemas.set(schema.id, schema);
      } else {
        const schemaId = this._timeOperation('varintOperations.totalTime', () => {
          const varint = require('varint');
          this.esqlStats.varintOperations.calls++;
          const id = varint.decode(buffer, offset);
          offset += varint.decode.bytes;
          return id;
        });
        
        schema = this.schemas.get(schemaId);
      }

      return this._timeOperation('valueDecoding.totalTime', () =>
        this._parseValuePayload(buffer, offset, schema)
      );
    });
    
    this.esqlStats.totalDecodeTime += Number(process.hrtime.bigint() - start) / 1_000_000;
    return result;
  }

  _decodeValue(buffer, offset, type) {
    const statKey = type === 'int32' ? 'int' : 
                   type === 'string' ? 'string' :
                   type === 'bool' ? 'bool' :
                   type === 'array' ? 'array' : null;
    
    if (statKey) {
      this.esqlStats.valueDecoding.calls[statKey]++;
      return this._timeOperation(`valueDecoding.${statKey}Time`, () => 
        super._decodeValue(buffer, offset, type)
      );
    }
    
    return super._decodeValue(buffer, offset, type);
  }

  _decodeArray(buffer, offset) {
    this.esqlStats.arrayOperations.calls++;
    
    return this._timeOperation('arrayOperations.totalTime', () => {
      // Use parent implementation and time the components
      const startOffset = offset;
      const result = super._decodeArray(buffer, offset);
      
      // Estimate elements processed (rough approximation)
      if (result.value && Array.isArray(result.value)) {
        this.esqlStats.arrayOperations.elementsProcessed += result.value.length;
      }
      
      return result;
    });
  }

  getESQLStats() {
    return { ...this.esqlStats };
  }

  resetESQLStats() {
    Object.keys(this.esqlStats).forEach(key => {
      if (typeof this.esqlStats[key] === 'number') {
        this.esqlStats[key] = 0;
      } else if (typeof this.esqlStats[key] === 'object') {
        Object.keys(this.esqlStats[key]).forEach(subKey => {
          if (typeof this.esqlStats[key][subKey] === 'number') {
            this.esqlStats[key][subKey] = 0;
          } else if (typeof this.esqlStats[key][subKey] === 'object') {
            Object.keys(this.esqlStats[key][subKey]).forEach(subSubKey => {
              this.esqlStats[key][subKey][subSubKey] = 0;
            });
          }
        });
      }
    });
  }
}

// JSON parsing profiler for comparison
function profileJSONParsing(jsonString, iterations = 1000) {
  const times = [];
  const memoryUsage = [];
  
  for (let i = 0; i < iterations; i++) {
    const memBefore = process.memoryUsage().heapUsed;
    const start = process.hrtime.bigint();
    
    const result = JSON.parse(jsonString);
    
    const end = process.hrtime.bigint();
    const memAfter = process.memoryUsage().heapUsed;
    
    times.push(Number(end - start) / 1_000_000); // ms
    memoryUsage.push(memAfter - memBefore);
  }
  
  return {
    avgTime: times.reduce((a, b) => a + b, 0) / times.length,
    minTime: Math.min(...times),
    maxTime: Math.max(...times),
    p95Time: times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)],
    avgMemory: memoryUsage.reduce((a, b) => a + b, 0) / memoryUsage.length,
    opsPerSec: 1000 / (times.reduce((a, b) => a + b, 0) / times.length)
  };
}

// ESQL-specific performance analysis
function analyzeESQLPerformance() {
  console.log('🔬 Deep ESQL Performance Analysis\n');
  
  // Generate ESQL test data
  const esData = generateElasticsearchData();
  const esqlData = esData.esql;
  
  console.log(`ESQL Dataset: ${esqlData.values.length} rows × ${esqlData.columns.length} columns`);
  console.log(`Data types: ${esqlData.columns.map(c => c.type).join(', ')}\n`);
  
  // Analyze JSON baseline
  console.log('📊 JSON Baseline Analysis');
  const jsonString = JSON.stringify(esqlData);
  const jsonStats = profileJSONParsing(jsonString, 1000);
  
  console.log(`JSON String Length: ${jsonString.length.toLocaleString()} chars`);
  console.log(`JSON Parse Performance: ${jsonStats.opsPerSec.toFixed(0)} ops/sec`);
  console.log(`JSON Avg Time: ${jsonStats.avgTime.toFixed(3)}ms`);
  console.log(`JSON P95 Time: ${jsonStats.p95Time.toFixed(3)}ms\n`);
  
  // Analyze SSCJ performance
  console.log('🔍 SSCJ Detailed Analysis');
  const sscj = new ESQLProfiledSSCJ();
  const encodedData = sscj.encode(esqlData);
  
  console.log(`SSCJ Encoded Size: ${encodedData.length.toLocaleString()} bytes`);
  console.log(`Compression Ratio: ${(encodedData.length / jsonString.length * 100).toFixed(1)}%\n`);
  
  // Run profiled decoding iterations
  const iterations = 1000;
  const decodeTimes = [];
  
  for (let i = 0; i < iterations; i++) {
    const sscjInstance = new ESQLProfiledSSCJ();
    sscjInstance.encode(esqlData); // Prime with schema
    
    const start = process.hrtime.bigint();
    sscjInstance.decode(encodedData);
    const end = process.hrtime.bigint();
    
    decodeTimes.push(Number(end - start) / 1_000_000);
  }
  
  // Get detailed stats from last run
  const profiledSSCJ = new ESQLProfiledSSCJ();
  profiledSSCJ.encode(esqlData);
  profiledSSCJ.resetESQLStats();
  
  for (let i = 0; i < 100; i++) {
    profiledSSCJ.decode(encodedData);
  }
  
  const stats = profiledSSCJ.getESQLStats();
  const avgDecodeTime = decodeTimes.reduce((a, b) => a + b, 0) / decodeTimes.length;
  
  console.log('⚡ SSCJ Performance Breakdown:');
  console.log(`Total Avg Decode Time: ${avgDecodeTime.toFixed(3)}ms`);
  console.log(`SSCJ Operations/sec: ${(1000 / avgDecodeTime).toFixed(0)}`);
  console.log(`Performance vs JSON: ${((1000 / avgDecodeTime) / jsonStats.opsPerSec * 100).toFixed(1)}%\n`);
  
  console.log('🎯 Time Distribution (per 100 operations):');
  const totalProfiledTime = stats.totalDecodeTime;
  console.log(`Header Parsing: ${stats.headerParseTime.toFixed(2)}ms (${(stats.headerParseTime/totalProfiledTime*100).toFixed(1)}%)`);
  console.log(`Schema Operations: ${stats.schemaOperations.toFixed(2)}ms (${(stats.schemaOperations/totalProfiledTime*100).toFixed(1)}%)`);
  console.log(`Value Decoding: ${stats.valueDecoding.totalTime.toFixed(2)}ms (${(stats.valueDecoding.totalTime/totalProfiledTime*100).toFixed(1)}%)`);
  console.log(`  - String: ${stats.valueDecoding.stringTime.toFixed(2)}ms (${stats.valueDecoding.calls.string} calls)`);
  console.log(`  - Integer: ${stats.valueDecoding.intTime.toFixed(2)}ms (${stats.valueDecoding.calls.int} calls)`);
  console.log(`  - Boolean: ${stats.valueDecoding.boolTime.toFixed(2)}ms (${stats.valueDecoding.calls.bool} calls)`);
  console.log(`  - Array: ${stats.valueDecoding.arrayTime.toFixed(2)}ms (${stats.valueDecoding.calls.array} calls)`);
  console.log(`Array Operations: ${stats.arrayOperations.totalTime.toFixed(2)}ms (${(stats.arrayOperations.totalTime/totalProfiledTime*100).toFixed(1)}%)`);
  console.log(`  - Allocation: ${stats.arrayOperations.allocationTime.toFixed(2)}ms`);
  console.log(`  - Population: ${stats.arrayOperations.populationTime.toFixed(2)}ms`);
  console.log(`  - Elements: ${stats.arrayOperations.elementsProcessed.toLocaleString()}`);
  console.log(`Varint Operations: ${stats.varintOperations.totalTime.toFixed(2)}ms (${stats.varintOperations.calls} calls)\n`);
  
  // Calculate bottlenecks and optimization potential
  console.log('🚀 Optimization Analysis:');
  
  const bottlenecks = [
    { name: 'Array Processing', time: stats.arrayOperations.totalTime, percent: stats.arrayOperations.totalTime/totalProfiledTime*100 },
    { name: 'Value Decoding', time: stats.valueDecoding.totalTime, percent: stats.valueDecoding.totalTime/totalProfiledTime*100 },
    { name: 'Header Parsing', time: stats.headerParseTime, percent: stats.headerParseTime/totalProfiledTime*100 },
    { name: 'Varint Operations', time: stats.varintOperations.totalTime, percent: stats.varintOperations.totalTime/totalProfiledTime*100 }
  ].sort((a, b) => b.percent - a.percent);
  
  bottlenecks.forEach((bottleneck, i) => {
    console.log(`${i+1}. ${bottleneck.name}: ${bottleneck.percent.toFixed(1)}% (${bottleneck.time.toFixed(2)}ms)`);
  });
  
  // Performance gap analysis
  console.log('\n📈 Performance Gap Analysis:');
  const perfGap = jsonStats.opsPerSec / (1000 / avgDecodeTime);
  console.log(`JSON is ${perfGap.toFixed(1)}x faster than SSCJ`);
  console.log(`To match JSON, SSCJ needs ${((perfGap - 1) * 100).toFixed(0)}% improvement`);
  
  // Calculate required improvements
  const requiredSpeedup = perfGap;
  const arrayOptimizationPotential = stats.arrayOperations.totalTime * 0.5; // 50% improvement possible
  const valueOptimizationPotential = stats.valueDecoding.totalTime * 0.3; // 30% improvement possible
  const headerOptimizationPotential = stats.headerParseTime * 0.2; // 20% improvement possible
  
  const totalOptimizationPotential = arrayOptimizationPotential + valueOptimizationPotential + headerOptimizationPotential;
  const newTotalTime = totalProfiledTime - totalOptimizationPotential;
  const optimizedOpsPerSec = 1000 / (newTotalTime / 100);
  
  console.log('\n🎯 Optimization Potential:');
  console.log(`Current: ${(1000/avgDecodeTime).toFixed(0)} ops/sec`);
  console.log(`With optimizations: ${optimizedOpsPerSec.toFixed(0)} ops/sec`);
  console.log(`Improvement: ${((optimizedOpsPerSec / (1000/avgDecodeTime) - 1) * 100).toFixed(0)}%`);
  console.log(`Performance vs JSON: ${(optimizedOpsPerSec / jsonStats.opsPerSec * 100).toFixed(0)}%`);
  
  return {
    jsonStats,
    sscjStats: {
      avgTime: avgDecodeTime,
      opsPerSec: 1000 / avgDecodeTime,
      compressionRatio: encodedData.length / jsonString.length,
      detailed: stats
    },
    optimizationPotential: {
      currentOpsPerSec: 1000 / avgDecodeTime,
      optimizedOpsPerSec,
      improvementPercent: (optimizedOpsPerSec / (1000/avgDecodeTime) - 1) * 100,
      vsJsonPercent: optimizedOpsPerSec / jsonStats.opsPerSec * 100
    },
    bottlenecks
  };
}

// Main execution
if (require.main === module) {
  try {
    const results = analyzeESQLPerformance();
    
    // Save detailed results
    const fs = require('fs');
    fs.writeFileSync('esql-performance-analysis.json', JSON.stringify(results, null, 2));
    console.log('\n✅ Detailed analysis saved to esql-performance-analysis.json');
    
  } catch (error) {
    console.error('❌ ESQL performance analysis failed:', error);
    process.exit(1);
  }
}

module.exports = { ESQLProfiledSSCJ, analyzeESQLPerformance };