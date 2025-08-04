const SSCJ = require('./index.js');

function debugSchemaReuse() {
  console.log('=== Debug Schema Reuse ===\n');
  
  // Use SAME instance for both operations (like the test)
  const sscj = new SSCJ();
  
  const obj1 = { name: 'Charlie', age: 25 };
  const obj2 = { age: 25, name: 'Charlie' };
  
  console.log('Step 1: Encode obj1');
  const encoded1 = sscj.encode(obj1);
  console.log('Encoded1:', encoded1.toString('hex'));
  console.log('Schemas after encode obj1:', sscj.schemas.size);
  for (const [id, schema] of sscj.schemas.entries()) {
    console.log(`  Schema ${id}:`, schema.fields.map(f => `${f.key}:${f.type}`));
  }
  console.log('SchemasSent after encode obj1:', Array.from(sscj.schemasSent));
  
  console.log('\nStep 2: Decode obj1');
  const decoded1 = sscj.decode(encoded1);
  console.log('Decoded1:', decoded1);
  console.log('Schemas after decode obj1:', sscj.schemas.size);
  for (const [id, schema] of sscj.schemas.entries()) {
    console.log(`  Schema ${id}:`, schema.fields.map(f => `${f.key}:${f.type}`));
  }
  
  console.log('\nStep 3: Encode obj2 (should reuse schema)');
  const encoded2 = sscj.encode(obj2);
  console.log('Encoded2:', encoded2.toString('hex'));
  console.log('Schemas after encode obj2:', sscj.schemas.size);
  console.log('SchemasSent after encode obj2:', Array.from(sscj.schemasSent));
  
  console.log('\nStep 4: Decode obj2 (this should work)');
  try {
    const decoded2 = sscj.decode(encoded2);
    console.log('Decoded2:', decoded2);
    console.log('Success!');
  } catch (error) {
    console.error('Error decoding obj2:', error.message);
    
    // Debug the decode process
    console.log('\nDebugging decode process:');
    const header = sscj._parseHeader(encoded2[0]);
    console.log('Header:', header);
    
    if (!header.schema) {
      console.log('No schema in header, should read schema ID from byte 1');
      console.log('Schema ID byte:', encoded2[1]);
      
      // Try to manually parse schema ID
      const varint = require('varint');
      try {
        const schemaId = varint.decode(encoded2, 1);
        console.log('Parsed schema ID:', schemaId);
        console.log('Schema exists?', sscj.schemas.has(schemaId));
        if (sscj.schemas.has(schemaId)) {
          console.log('Schema content:', sscj.schemas.get(schemaId));
        }
      } catch (varintError) {
        console.log('Error parsing schema ID:', varintError.message);
      }
    }
  }
}

if (require.main === module) {
  debugSchemaReuse();
}

module.exports = { debugSchemaReuse };