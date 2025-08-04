const SSCJ = require('./index');
const { generateElasticsearchData } = require('./elasticsearch-benchmark');

// Profiler runner for SSCJ encode/decode scenarios
function runForProfiler() {
  console.log('Generating test data...');
  const esData = generateElasticsearchData();
  
  console.log('Starting SSCJ profiling scenarios...\n');
  
  // // Scenario 1: Discover
  // console.log('=== DISCOVER Scenario ===');
  // runScenario('discover', esData.discover, 100);
  
  // // Scenario 2: Agg Visualization  
  // console.log('=== AGG VISUALIZATION Scenario ===');
  // runScenario('aggVisualization', esData.aggVisualization, 100);
  
  // // Scenario 3: ESQL
  console.log('=== ESQL Scenario ===');
  runScenario('esql', esData.esql, 1000);
  
  // Scenario 4: ESQL Columnar
  // console.log('=== ESQL COLUMNAR Scenario ===');
  // runScenario('esql_columnar', esData.esql_columnar, 1000); // Fewer iterations for large data
  
  console.log('\nProfiling complete. Use Node.js profiler to analyze performance.');
}

function runScenario(name, data, iterations) {
  const sscj = new SSCJ();
  
  console.log(`Running ${iterations} iterations of ${name}...`);
  
  // Warmup
  for (let i = 0; i < 5; i++) {
    const encoded = sscj.encode(data);
    sscj.decode(encoded);
  }
  
  // Profiling runs
  const start = process.hrtime.bigint();
  
  for (let i = 0; i < iterations; i++) {
    // Encode
    const encoded = sscj.encode(data);
    
    // Decode  
    const decoded = sscj.decode(encoded);
    
    // Verify (optional, comment out for pure performance profiling)
    if (i === 0) {
      console.log(`  First iteration - encoded size: ${encoded.length} bytes`);
      console.log(`  Known tuples: ${sscj.knownTuples.size}, Schemas: ${sscj.schemas.size}`);
    }
  }
  
  const end = process.hrtime.bigint();
  const totalTimeMs = Number(end - start) / 1_000_000;
  const avgTimeMs = totalTimeMs / iterations;
  
  console.log(`  Total time: ${totalTimeMs.toFixed(2)}ms`);
  console.log(`  Average per iteration: ${avgTimeMs.toFixed(2)}ms`);
  console.log(`  Operations per second: ${(1000 / avgTimeMs).toFixed(0)}\n`);
}

// CPU-intensive scenario for detailed profiling
function runCPUIntensiveScenario() {
  console.log('=== CPU INTENSIVE SCENARIO (ESQL) ===');
  
  const esData = generateElasticsearchData();
  const sscj = new SSCJ();
  
  console.log('Running 1000 iterations for detailed CPU profiling...');
  
  // No warmup for profiler - we want to see everything
  const start = process.hrtime.bigint();
  
  for (let i = 0; i < 1000; i++) {
    const encoded = sscj.encode(esData.esql);
    const decoded = sscj.decode(encoded);
    
    // Force some GC pressure occasionally
    if (i % 100 === 0) {
      console.log(`  Completed ${i + 1}/1000 iterations`);
    }
  }
  
  const end = process.hrtime.bigint();
  const totalTimeMs = Number(end - start) / 1_000_000;
  
  console.log(`CPU intensive scenario completed in ${totalTimeMs.toFixed(2)}ms`);
  console.log(`Average per operation: ${(totalTimeMs / 1000).toFixed(2)}ms`);
}

// Memory profiling scenario
function runMemoryScenario() {
  console.log('=== MEMORY PROFILING SCENARIO ===');
  
  const esData = generateElasticsearchData();
  
  console.log('Creating multiple SSCJ instances to test memory usage...');
  
  const instances = [];
  
  for (let i = 0; i < 10; i++) {
    const sscj = new SSCJ();
    
    // Encode different data with each instance to build up schemas
    sscj.encode(esData.discover);
    sscj.encode(esData.aggVisualization); 
    sscj.encode(esData.esql);
    sscj.encode(esData.esql_columnar);
    
    instances.push(sscj);
    
    console.log(`  Instance ${i + 1}: ${sscj.schemas.size} schemas, ${sscj.knownTuples.size} tuples`);
  }
  
  // Perform operations with all instances
  console.log('Running operations across all instances...');
  
  for (let round = 0; round < 5; round++) {
    instances.forEach((sscj, index) => {
      const encoded = sscj.encode(esData.esql);
      const decoded = sscj.decode(encoded);
    });
    console.log(`  Completed round ${round + 1}/5`);
  }
  
  console.log('Memory scenario complete');
}

// Parse command line arguments
function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--cpu-intensive')) {
    runCPUIntensiveScenario();
  } else if (args.includes('--memory')) {
    runMemoryScenario();
  } else if (args.includes('--help')) {
    console.log('Usage: node run-for-profiler.js [options]');
    console.log('');
    console.log('Options:');
    console.log('  --cpu-intensive  Run CPU-intensive scenario (1000 iterations)');
    console.log('  --memory         Run memory profiling scenario');
    console.log('  --help           Show this help');
    console.log('');
    console.log('Default: Run all scenarios with moderate iterations');
    console.log('');
    console.log('Profiler Usage Examples:');
    console.log('  node --prof run-for-profiler.js');
    console.log('  node --prof-process-inline-sources v8.log');
    console.log('');
    console.log('  node --cpu-prof run-for-profiler.js --cpu-intensive');
    console.log('  node --inspect-brk run-for-profiler.js');
  } else {
    runForProfiler();
  }
}

if (require.main === module) {
  main();
}