const SSCJ = require('./index');
const { generateElasticsearchData } = require('./elasticsearch-benchmark');

function debugMarkerIssue() {
  console.log('=== Debug Marker Issue ===\n');
  
  // Get some real elasticsearch data
  const esData = generateElasticsearchData();
  
  // Try just the first hit to see if it works
  console.log('Test: Single Elasticsearch hit');
  try {
    const sscj = new SSCJ();
    const singleHit = {
      took: esData.discover.took,
      hits: {
        total: esData.discover.hits.total,
        hits: [esData.discover.hits.hits[0]] // Just first hit
      }
    };
    
    console.log('Encoding single hit...');
    const encoded = sscj.encode(singleHit);
    console.log('Encoded size:', encoded.length);
    console.log('Decoding...');
    const decoded = sscj.decode(encoded);
    console.log('Success: Single hit decoded');
    
  } catch (error) {
    console.log('Error with single hit:', error.message);
  }
  
  // Try with 2 hits
  console.log('\nTest: Two Elasticsearch hits');
  try {
    const sscj = new SSCJ();
    const twoHits = {
      took: esData.discover.took,
      hits: {
        total: esData.discover.hits.total,
        hits: esData.discover.hits.hits.slice(0, 2) // First two hits
      }
    };
    
    console.log('Encoding two hits...');
    const encoded = sscj.encode(twoHits);
    console.log('Encoded size:', encoded.length);
    console.log('Decoding...');
    const decoded = sscj.decode(encoded);
    console.log('Success: Two hits decoded');
    
  } catch (error) {
    console.log('Error with two hits:', error.message);
  }
  
  // Try with 10 hits to see when it breaks
  console.log('\nTest: Ten Elasticsearch hits');
  try {
    const sscj = new SSCJ();
    const tenHits = {
      took: esData.discover.took,
      hits: {
        total: esData.discover.hits.total,
        hits: esData.discover.hits.hits.slice(0, 10) // First ten hits
      }
    };
    
    console.log('Encoding ten hits...');
    const encoded = sscj.encode(tenHits);
    console.log('Encoded size:', encoded.length);
    console.log('Decoding...');
    const decoded = sscj.decode(encoded);
    console.log('Success: Ten hits decoded');
    
  } catch (error) {
    console.log('Error with ten hits:', error.message);
  }
}

if (require.main === module) {
  debugMarkerIssue();
}