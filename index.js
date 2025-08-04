const varint = require('varint');

// Fast string decoding - TextDecoder for long strings
let textDecoder;
try {
  textDecoder = new TextDecoder();
} catch(error) {
  // Node.js older versions or environments without TextDecoder
}

const TYPE_CODES = {
  int32: 0x00,
  
  float32: 0x02,
  float64: 0x03,
  string: 0x04,
  bool: 0x05,
  null: 0x06,
  object: 0x07,
  array: 0x08,
};

const ARRAY_TYPE_CODES = {
  homogeneous: 0xA0,
  known_tuple: 0xB0,  // Avoids conflict with homogeneous arrays (0xA0-0xA8) and schema flag (0xB0 & 0x08 = 0)
  repeated_tuple: 0xC0, // New: array of arrays with same tuple pattern
  object: 0xA7,
  mixed: 0xAF,
};

class SSCJ {
  _zigzagEncode(n) {
    return (n << 1) ^ (n >> 31);
  }

  _zigzagDecode(n) {
    return (n >>> 1) ^ -(n & 1);
  }

  constructor() {
    this.schemas = new Map();
    this.nextSchemaId = 1;
    this.schemasSent = new Set();
    this.knownTuples = new Map(); // For short array schemas
    this.nextTupleId = 1;
    this.tuplesSent = new Set();
    this.stringTable = new Map();
    this.stringCounts = new Map();
    this.stringIdToValue = new Map(); // Reverse lookup for performance
    this.nextStringId = 0;
  }

  encode(obj) {
    // Reset string table per message
    this.stringTable = new Map();
    this.stringCounts = new Map();
    this.stringIdToValue = new Map();
    this.nextStringId = 0;

    // Handle non-object root types directly
    if (Array.isArray(obj)) {
      // Direct array encoding - no schema needed
      const header = this._buildHeader(false, false, false, false, 1);
      const arrayData = this._encodeArray(obj);
      return Buffer.concat([header, arrayData]);
    } else if (obj === null || typeof obj !== 'object') {
      // Direct primitive encoding - no schema needed  
      const header = this._buildHeader(false, false, false, false, 1);
      const type = this._inferType(obj);
      const typeCode = Buffer.from([TYPE_CODES[type]]);
      const value = this._encodeValue(obj, type);
      return Buffer.concat([header, typeCode, value]);
    }

    // Object encoding with schema
    const schemaId = this._getSchemaId(obj);
    const schema = this.schemas.get(schemaId);

    let header;
    let schemaDef;

    if (this.schemasSent.has(schemaId)) {
      // Schema already sent, only send schema ID
      header = this._buildHeader(false, false, false, false, 1); // S=0
      schemaDef = Buffer.from(varint.encode(schemaId));
    } else {
      // Schema not sent, send full schema definition
      header = this._buildHeader(false, true, false, false, 1); // S=1
      schemaDef = this._buildSchemaDef(schema);
      this.schemasSent.add(schemaId);
    }

    const valuePayload = this._buildValuePayload(obj, schema);

    return Buffer.concat([header, schemaDef, valuePayload]);
  }

  decode(buffer) {
    // Reset string table per message
    this.stringTable = new Map();
    this.stringCounts = new Map();
    this.stringIdToValue = new Map();

    const header = this._parseHeader(buffer.readUInt8(0));
    let offset = 1;

    // Check if this is a direct array or primitive encoding (no schema)
    if (!header.schema && offset < buffer.length) {
      // Check first byte to determine if it's an array or primitive
      const firstByte = buffer.readUInt8(offset);
      
      // Array type codes (0xA0-0xBF range)
      if (firstByte >= 0xA0 && firstByte <= 0xBF) {
        // Direct array encoding
        const { value } = this._decodeArray(buffer, offset);
        return value;
      } else if (firstByte <= 0x08) {
        // Direct primitive encoding with type code (0x00-0x08 range)
        const typeCode = buffer.readUInt8(offset);
        const type = Object.keys(TYPE_CODES).find(key => TYPE_CODES[key] === typeCode);
        if (!type) {
          // This is not a direct primitive encoding, fall through to schema handling
        } else {
          offset++; // Only advance if we're handling primitive
          const { value } = this._decodeValue(buffer, offset, type);
          return value;
        }
      }
      // If we reach here, it's likely a schema ID for object decoding
    }

    // Traditional object encoding with schema
    let schema;
    if (header.schema) {
      const schemaInfo = this._parseSchemaDef(buffer, offset);
      schema = schemaInfo.schema;
      offset = schemaInfo.offset;
      this.schemas.set(schema.id, schema);
    } else {
      const schemaId = varint.decode(buffer, offset);
      offset += varint.decode.bytes;
      schema = this.schemas.get(schemaId);
      if (!schema) {
        throw new Error(`Schema not found for ID: ${schemaId}. Available schemas: ${Array.from(this.schemas.keys())}`);
      }
    }

    const obj = this._parseValuePayload(buffer, offset, schema);

    return obj;
  }

  _buildHeader(compression, schema, dictionary, delta, version) {
    const cBit = compression ? 0b10000000 : 0;
    const sBit = schema ? 0b01000000 : 0;
    const dBit = dictionary ? 0b00100000 : 0;
    const deltaBit = delta ? 0b00010000 : 0;
    const versionBits = version & 0b00001111;

    const header = Buffer.alloc(1);
    header.writeUInt8(cBit | sBit | dBit | deltaBit | versionBits, 0);
    return header;
  }

  _buildSchemaDef(schema) {
    const schemaId = Buffer.from(varint.encode(schema.id));
    const fieldCount = Buffer.from(varint.encode(schema.fields.length));

    const fieldDefs = schema.fields.map(field => {
      const keyEncoded = this._encodeString(field.key);
      const typeCode = Buffer.from([TYPE_CODES[field.type]]);
      return Buffer.concat([keyEncoded, typeCode]);
    });

    return Buffer.concat([schemaId, fieldCount, ...fieldDefs]);
  }

  _buildValuePayload(obj, schema) {
    const values = schema.fields.map(field => {
      const value = obj[field.key];
      return this._encodeValue(value, field.type);
    });

    return Buffer.concat(values);
  }

  _encodeValue(value, type) {
    switch (type) {
      case 'int32':
        return Buffer.from(varint.encode(this._zigzagEncode(value)));
      
      case 'float64':
        const floatBuf = Buffer.alloc(8);
        floatBuf.writeDoubleBE(value, 0);
        return floatBuf;
      case 'bool':
        const boolBuf = Buffer.alloc(1);
        boolBuf.writeUInt8(value ? 1 : 0, 0);
        return boolBuf;
      case 'null':
        return Buffer.alloc(0);
      case 'string':
        return this._encodeString(value);
      case 'object':
        const innerSchemaId = this._getSchemaId(value);
        const innerSchema = this.schemas.get(innerSchemaId);

        let innerHeader;
        let innerSchemaDef;

        if (this.schemasSent.has(innerSchemaId)) {
          innerHeader = this._buildHeader(false, false, false, false, 1); // S=0
          innerSchemaDef = Buffer.from(varint.encode(innerSchemaId));
        } else {
          innerHeader = this._buildHeader(false, true, false, false, 1); // S=1
          innerSchemaDef = this._buildSchemaDef(innerSchema);
          this.schemasSent.add(innerSchemaId);
        }

        const innerValuePayload = this._buildValuePayload(value, innerSchema);
        return Buffer.concat([innerHeader, innerSchemaDef, innerValuePayload]);
      case 'array':
        return this._encodeArray(value);
      default:
        throw new Error(`Unsupported type: ${type}`);
    }
  }

  _encodeString(value) {
    // Count occurrences
    const currentCount = (this.stringCounts.get(value) || 0) + 1;
    this.stringCounts.set(value, currentCount);
    
    // Only use backreferences from the 4th occurrence onwards
    if (currentCount >= 4 && this.stringTable.has(value)) {
      const id = this.stringTable.get(value);
      return Buffer.concat([
        Buffer.from([0xF0]), // back-ref marker
        Buffer.from(varint.encode(id))
      ]);
    } else if (currentCount === 4) {
      // Fourth occurrence - start using backreferences, add to table
      const id = this.nextStringId++;
      this.stringTable.set(value, id);
      this.stringIdToValue.set(id, value); // Reverse lookup for performance
      const strBuf = Buffer.from(value, 'utf-8');
      return Buffer.concat([
        Buffer.from([0xF1]), // new string marker
        Buffer.from(varint.encode(id)),
        Buffer.from(varint.encode(strBuf.length)),
        strBuf
      ]);
    } else {
      // First 3 occurrences - encode normally without backreferences
      const byteLength = Buffer.byteLength(value, 'utf-8');
      const strLen = Buffer.from(varint.encode(byteLength));
      const str = Buffer.from(value, 'utf-8');
      return Buffer.concat([strLen, str]);
    }
  }

  _encodeArray(arr) {
    if (arr.length === 0) {
      return Buffer.from([ARRAY_TYPE_CODES.mixed, 0]);
    }

    // Check for repeated tuple pattern - array of arrays with same tuple structure
    if (arr.length > 1 && Array.isArray(arr[0]) && arr[0].length < 10) {
      const firstTupleId = this._getTupleSchemaId(arr[0]);
      let allSameTuple = true;
      
      for (let i = 1; i < arr.length; i++) {
        if (!Array.isArray(arr[i]) || arr[i].length !== arr[0].length) {
          allSameTuple = false;
          break;
        }
        const tupleId = this._getTupleSchemaId(arr[i]);
        if (tupleId !== firstTupleId) {
          allSameTuple = false;
          break;
        }
      }
      
      if (allSameTuple) {
        return this._encodeRepeatedTuple(arr, firstTupleId);
      }
    }

    // Known tuple optimization for short arrays
    if (arr.length < 10) {
      return this._encodeKnownTuple(arr);
    }

    const firstType = this._inferType(arr[0]);
    let isHomogeneous = true;
    if (firstType === 'int32' || firstType === 'float64') {
      if (firstType === 'int32') {
        for (let i = 1; i < arr.length; i++) {
          if (typeof arr[i] !== 'number' || !Number.isInteger(arr[i]) || 
              arr[i] < -2147483648 || arr[i] > 2147483647) {
            isHomogeneous = false;
            break;
          }
        }
      } else {
        for (let i = 1; i < arr.length; i++) {
          if (typeof arr[i] !== 'number') {
            isHomogeneous = false;
            break;
          }
        }
      }
    } else {
      isHomogeneous = arr.every(item => this._inferType(item) === firstType);
    }

    if (isHomogeneous) {
      const typeCode = TYPE_CODES[firstType];
      const header = Buffer.from([ARRAY_TYPE_CODES.homogeneous + typeCode]);
      const length = Buffer.from(varint.encode(arr.length));

      // Bulk encoding for large int32/float64 arrays
      if (firstType === 'int32' && arr.length > 10) {
        // Write all as 4-byte big-endian ints (no varint/zigzag)
        const buf = Buffer.allocUnsafe(arr.length * 4);
        for (let i = 0; i < arr.length; i++) {
          buf.writeInt32LE(arr[i], i * 4);
        }
        return Buffer.concat([header, length, buf]);
      } else if (firstType === 'float64' && arr.length > 10) {
        // Write all as 8-byte big-endian floats
        const buf = Buffer.allocUnsafe(arr.length * 8);
        for (let i = 0; i < arr.length; i++) {
          buf.writeDoubleLE(arr[i], i * 8);
        }
        return Buffer.concat([header, length, buf]);
      } else {
        // Fallback: per-element encode
        const values = arr.map(item => this._encodeValue(item, firstType));
        return Buffer.concat([header, length, ...values]);
      }
    } else {
      const header = Buffer.from([ARRAY_TYPE_CODES.mixed]);
      const length = Buffer.from(varint.encode(arr.length));
      const values = arr.map(item => {
        const type = this._inferType(item);
        const typeCode = Buffer.from([TYPE_CODES[type]]);
        const value = this._encodeValue(item, type);
        return Buffer.concat([typeCode, value]);
      });
      return Buffer.concat([header, length, ...values]);
    }
  }

  _getSchemaId(obj) {
    const keys = Object.keys(obj).sort();
    const currentFields = keys
      .filter(key => obj[key] !== undefined)  // Skip undefined values
      .map(key => ({
        key,
        type: this._inferType(obj[key]),
      }));

    for (const [id, schema] of this.schemas.entries()) {
      if (schema.fields.length === currentFields.length &&
          schema.fields.every((sField, i) => sField.key === currentFields[i].key && sField.type === currentFields[i].type)) {
        return id;
      }
    }

    const newSchemaId = this.nextSchemaId++;
    this.schemas.set(newSchemaId, {
      id: newSchemaId,
      fields: currentFields,
    });

    return newSchemaId;
  }

  _getTupleSchemaId(arr) {
    // Create type signature for the array
    const typeSignature = arr.map(item => this._inferType(item));
    const signatureKey = typeSignature.join(',');
    
    // Check if tuple schema already exists
    for (const [id, tupleSchema] of this.knownTuples.entries()) {
      if (tupleSchema.signature === signatureKey) {
        return id;
      }
    }
    
    // Create new tuple schema
    const tupleId = this.nextTupleId++;
    this.knownTuples.set(tupleId, {
      id: tupleId,
      types: typeSignature,
      signature: signatureKey,
      length: arr.length
    });
    
    return tupleId;
  }

  _encodeKnownTuple(arr) {
    const tupleId = this._getTupleSchemaId(arr);
    const tupleSchema = this.knownTuples.get(tupleId);
    
    let header;
    let schemaDef;
    
    if (this.tuplesSent.has(tupleId)) {
      // Tuple schema already sent, only send tuple ID
      header = Buffer.from([ARRAY_TYPE_CODES.known_tuple]);
      schemaDef = Buffer.from(varint.encode(tupleId));
    } else {
      // Send full tuple schema definition
      header = Buffer.from([ARRAY_TYPE_CODES.known_tuple | 0x08]); // Schema flag
      schemaDef = this._buildTupleSchemaDef(tupleSchema);
      this.tuplesSent.add(tupleId);
    }
    
    // Encode values according to tuple schema
    const values = arr.map((item, index) => {
      const expectedType = tupleSchema.types[index];
      return this._encodeValue(item, expectedType);
    });
    
    return Buffer.concat([header, schemaDef, ...values]);
  }

  _encodeRepeatedTuple(arrayOfArrays, tupleId) {
    const tupleSchema = this.knownTuples.get(tupleId);
    
    let header;
    let schemaDef;
    
    if (this.tuplesSent.has(tupleId)) {
      // Tuple schema already sent, only send tuple ID
      header = Buffer.from([ARRAY_TYPE_CODES.repeated_tuple]);
      schemaDef = Buffer.from(varint.encode(tupleId));
    } else {
      // Send full tuple schema definition
      header = Buffer.from([ARRAY_TYPE_CODES.repeated_tuple | 0x08]); // Schema flag
      schemaDef = this._buildTupleSchemaDef(tupleSchema);
      this.tuplesSent.add(tupleId);
    }
    
    // Encode array count
    const arrayCount = Buffer.from(varint.encode(arrayOfArrays.length));
    
    // Encode all values in flattened order according to tuple schema
    const values = [];
    for (let i = 0; i < arrayOfArrays.length; i++) {
      for (let j = 0; j < tupleSchema.length; j++) {
        const expectedType = tupleSchema.types[j];
        values.push(this._encodeValue(arrayOfArrays[i][j], expectedType));
      }
    }
    
    return Buffer.concat([header, schemaDef, arrayCount, ...values]);
  }

  _buildTupleSchemaDef(tupleSchema) {
    const tupleId = Buffer.from(varint.encode(tupleSchema.id));
    const length = Buffer.from(varint.encode(tupleSchema.length));
    const typesCodes = tupleSchema.types.map(type => Buffer.from([TYPE_CODES[type]]));
    
    return Buffer.concat([tupleId, length, ...typesCodes]);
  }

  _decodeKnownTuple(buffer, offset, hasSchema) {
    offset++; // Skip array type code
    let bytesRead = 1;
    let tupleSchema;
    
    if (hasSchema) {
      // Parse tuple schema definition
      const tupleInfo = this._parseTupleSchemaDef(buffer, offset);
      tupleSchema = tupleInfo.schema;
      bytesRead += tupleInfo.offset - offset;
      offset = tupleInfo.offset;
      this.knownTuples.set(tupleSchema.id, tupleSchema);
    } else {
      // Read tuple ID
      const tupleId = varint.decode(buffer, offset);
      offset += varint.decode.bytes;
      bytesRead += varint.decode.bytes;
      tupleSchema = this.knownTuples.get(tupleId);
      
      if (!tupleSchema) {
        throw new Error(`Unknown tuple schema ID: ${tupleId}`);
      }
    }
    
    // Decode values according to tuple schema
    const arr = new Array(tupleSchema.length);
    for (let i = 0; i < tupleSchema.length; i++) {
      const expectedType = tupleSchema.types[i];
      if (!expectedType) {
        throw new Error(`Missing type for tuple element ${i}, schema has ${tupleSchema.types.length} types: ${JSON.stringify(tupleSchema.types)}`);
      }
      const { value, bytesRead: itemBytesRead } = this._decodeValue(buffer, offset, expectedType);
      arr[i] = value;
      offset += itemBytesRead;
      bytesRead += itemBytesRead;
    }
    
    return { value: arr, bytesRead };
  }

  _decodeRepeatedTuple(buffer, offset, hasSchema) {
    offset++; // Skip array type code
    let bytesRead = 1;
    let tupleSchema;
    
    if (hasSchema) {
      // Parse tuple schema definition
      const tupleInfo = this._parseTupleSchemaDef(buffer, offset);
      tupleSchema = tupleInfo.schema;
      bytesRead += tupleInfo.offset - offset;
      offset = tupleInfo.offset;
      this.knownTuples.set(tupleSchema.id, tupleSchema);
    } else {
      // Read tuple ID
      const tupleId = varint.decode(buffer, offset);
      offset += varint.decode.bytes;
      bytesRead += varint.decode.bytes;
      tupleSchema = this.knownTuples.get(tupleId);
      
      if (!tupleSchema) {
        throw new Error(`Unknown tuple schema ID: ${tupleId}`);
      }
    }
    
    // Read array count
    const arrayCount = varint.decode(buffer, offset);
    offset += varint.decode.bytes;
    bytesRead += varint.decode.bytes;
    
    // Decode values - we know the pattern and can decode efficiently
    const arrayOfArrays = new Array(arrayCount);
    for (let i = 0; i < arrayCount; i++) {
      const arr = new Array(tupleSchema.length);
      for (let j = 0; j < tupleSchema.length; j++) {
        const expectedType = tupleSchema.types[j];
        const { value, bytesRead: itemBytesRead } = this._decodeValue(buffer, offset, expectedType);
        arr[j] = value;
        offset += itemBytesRead;
        bytesRead += itemBytesRead;
      }
      arrayOfArrays[i] = arr;
    }
    
    return { value: arrayOfArrays, bytesRead };
  }

  _parseTupleSchemaDef(buffer, offset) {
    const startOffset = offset;
    
    // Read tuple ID
    const id = varint.decode(buffer, offset);
    offset += varint.decode.bytes;
    
    // Read length
    const length = varint.decode(buffer, offset);
    offset += varint.decode.bytes;
    
    // Read type codes
    const types = [];
    for (let i = 0; i < length; i++) {
      const typeCode = buffer.readUInt8(offset++);
      const type = Object.keys(TYPE_CODES).find(key => TYPE_CODES[key] === typeCode);
      if (!type) {
        throw new Error(`Unknown type code: ${typeCode}`);
      }
      types.push(type);
    }
    
    const schema = {
      id,
      types,
      length,
      signature: types.join(',')
    };
    
    return {
      schema,
      offset
    };
  }

  _inferType(value) {
    if (value === null || value === undefined) {
      return 'null';
    }
    if (typeof value === 'boolean') {
      return 'bool';
    }
    if (typeof value === 'number') {
      if (Number.isInteger(value)) {
        if (value >= -2147483648 && value <= 2147483647) { // 2^31 - 1
          return 'int32';
        } else {
          return 'float64';
        }
      } else {
        return 'float64';
      }
    }
    if (typeof value === 'string') {
      return 'string';
    }
    if (Array.isArray(value)) {
      return 'array';
    }
    if (typeof value === 'object') {
      return 'object';
    }
    throw new Error(`Could not infer type for value: ${value}`);
  }

  _parseHeader(byte) {
    return {
      compression: (byte & 0b10000000) !== 0,
      schema: (byte & 0b01000000) !== 0,
      dictionary: (byte & 0b00100000) !== 0,
      delta: (byte & 0b00010000) !== 0,
      version: byte & 0b00001111,
    };
  }

  _parseSchemaDef(buffer, offset) {
    const id = varint.decode(buffer, offset);
    offset += varint.decode.bytes;

    const fieldCount = varint.decode(buffer, offset);
    offset += varint.decode.bytes;

    const fields = [];
    for (let i = 0; i < fieldCount; i++) {
      const { value: key, bytesRead: keyBytesRead } = this._decodeString(buffer, offset);
      offset += keyBytesRead;

      const typeCode = buffer.readUInt8(offset++);
      const type = Object.keys(TYPE_CODES).find(key => TYPE_CODES[key] === typeCode);
      fields.push({ key, type });
    }

    return {
      schema: { id, fields, key: fields.map(f => f.key).sort().join(',') },
      offset,
    };
  }

  _parseValuePayload(buffer, offset, schema) {
    const obj = {};
    for (const field of schema.fields) {
      const { value, bytesRead } = this._decodeValue(buffer, offset, field.type);
      obj[field.key] = value;
      offset += bytesRead;
    }

    return obj;
  }

  _parseValuePayloadWithBytes(buffer, offset, schema) {
    const obj = {};
    let totalBytesRead = 0;

    for (const field of schema.fields) {
      const { value, bytesRead } = this._decodeValue(buffer, offset, field.type);
      obj[field.key] = value;
      offset += bytesRead;
      totalBytesRead += bytesRead;
    }

    return { obj, bytesRead: totalBytesRead };
  }

  _decodeValue(buffer, offset, type) {
    switch (type) {
      case 'int32':
        const intValue = varint.decode(buffer, offset);
        return { value: this._zigzagDecode(intValue), bytesRead: varint.decode.bytes };
      
      case 'float64':
        const floatValue = buffer.readDoubleBE(offset);
        return { value: floatValue, bytesRead: 8 };
      case 'bool':
        const boolValue = buffer.readUInt8(offset) === 1;
        return { value: boolValue, bytesRead: 1 };
      case 'null':
        return { value: null, bytesRead: 0 };
      case 'string':
        return this._decodeString(buffer, offset);
      case 'object':
        const objHeaderByte = buffer.readUInt8(offset++);
        const objHeader = this._parseHeader(objHeaderByte);
        let objSchema;
        let objBytesRead = 1; // For the header byte

        if (objHeader.schema) {
          const schemaInfo = this._parseSchemaDef(buffer, offset);
          objSchema = schemaInfo.schema;
          const schemaDefBytesRead = schemaInfo.offset - offset;
          offset = schemaInfo.offset;
          objBytesRead += schemaDefBytesRead;
          this.schemas.set(objSchema.id, objSchema);
        } else {
          const schemaId = varint.decode(buffer, offset);
          offset += varint.decode.bytes;
          objBytesRead += varint.decode.bytes;
          objSchema = this.schemas.get(schemaId);
        }

        const { obj, bytesRead } = this._parseValuePayloadWithBytes(buffer, offset, objSchema);
        return { value: obj, bytesRead: objBytesRead + bytesRead };
      case 'array':
        return this._decodeArray(buffer, offset);
      default:
        throw new Error(`Unsupported type: ${type}`);
    }
  }

  _decodeString(buffer, offset) {
    const firstByte = buffer.readUInt8(offset);
    
    if (firstByte === 0xF0) {
      // Backreference - existing string
      offset++;
      const id = varint.decode(buffer, offset);
      const idBytes = varint.decode.bytes;
      return { value: this.stringIdToValue.get(id), bytesRead: 1 + idBytes };
    } else if (firstByte === 0xF1) {
      // New string with backreference - add to table
      offset++;
      const id = varint.decode(buffer, offset);
      const idBytes = varint.decode.bytes;
      offset += idBytes;
      const len = varint.decode(buffer, offset);
      const lenBytes = varint.decode.bytes;
      offset += lenBytes;
      const str = fastDecodeString(buffer, offset, len);
      this.stringTable.set(str, id); // Keep forward lookup for encoding
      this.stringIdToValue.set(id, str); // Reverse lookup for decoding
      return { value: str, bytesRead: 1 + idBytes + lenBytes + len };
    } else {
      // Old format - length-prefixed string (no backreference)
      const len = varint.decode(buffer, offset);
      const lenBytes = varint.decode.bytes;
      offset += lenBytes;
      const str = fastDecodeString(buffer, offset, len);
      return { value: str, bytesRead: lenBytes + len };
    }
  }

  _decodeArray(buffer, offset) {
    const arrayTypeCode = buffer.readUInt8(offset++);
    let bytesRead = 1;
    let arr;
    
    // Handle known tuple first - they don't have a length varint
    if (arrayTypeCode === ARRAY_TYPE_CODES.known_tuple || arrayTypeCode === (ARRAY_TYPE_CODES.known_tuple | 0x08)) {
      const hasSchema = (arrayTypeCode & 0x08) !== 0;
      return this._decodeKnownTuple(buffer, offset - 1, hasSchema);
    }
    
    // Handle repeated tuple - array of arrays with same tuple pattern
    if (arrayTypeCode === ARRAY_TYPE_CODES.repeated_tuple || arrayTypeCode === (ARRAY_TYPE_CODES.repeated_tuple | 0x08)) {
      const hasSchema = (arrayTypeCode & 0x08) !== 0;
      return this._decodeRepeatedTuple(buffer, offset - 1, hasSchema);
    }
    
    const length = varint.decode(buffer, offset);
    offset += varint.decode.bytes;
    bytesRead += varint.decode.bytes;
    
    if (arrayTypeCode >= ARRAY_TYPE_CODES.homogeneous && arrayTypeCode < ARRAY_TYPE_CODES.mixed) {
      const typeCode = arrayTypeCode - ARRAY_TYPE_CODES.homogeneous;
      const type = Object.keys(TYPE_CODES).find(key => TYPE_CODES[key] === typeCode);
      
      if (!type) {
        throw new Error(`Unknown array type code: ${typeCode} from arrayTypeCode: ${arrayTypeCode}`);
      }

      if (type === 'int32' && length > 10) {
        // Bulk decode: read all as 4-byte little-endian ints
        const byteLen = length * 4;
        let int32Buf = buffer.subarray(offset, offset + byteLen);
        
        // Use typed array for faster processing
        if (int32Buf.byteOffset % 4 !== 0) {
          // Copy to aligned buffer for Int32Array view
          const tmp = Buffer.allocUnsafe(byteLen);
          int32Buf.copy(tmp, 0, 0, byteLen);
          int32Buf = tmp;
        }
        
        // Create Int32Array view and convert to regular array
        const int32View = new Int32Array(int32Buf.buffer, int32Buf.byteOffset, length);
        arr = new Array(length);
        for (let i = 0; i < length; i++) {
          arr[i] = int32View[i];
        }
        offset += byteLen;
        bytesRead += byteLen;
      } else if (type === 'float64' && length > 10) {
        // Bulk decode: read all as 8-byte little-endian floats
        const byteLen = length * 8;
        let floatBuf = buffer.subarray(offset, offset + byteLen);
        
        // Use typed array for faster processing
        if (floatBuf.byteOffset % 8 !== 0) {
          // Copy to aligned buffer for Float64Array view
          const tmp = Buffer.allocUnsafe(byteLen);
          floatBuf.copy(tmp, 0, 0, byteLen);
          floatBuf = tmp;
        }
        
        // Create Float64Array view and convert to regular array
        const float64View = new Float64Array(floatBuf.buffer, floatBuf.byteOffset, length);
        arr = new Array(length);
        for (let i = 0; i < length; i++) {
          arr[i] = float64View[i];
        }
        offset += byteLen;
        bytesRead += byteLen;
      } else {
        // Per-element decode
        arr = new Array(length);
        for (let i = 0; i < length; i++) {
          const { value, bytesRead: itemBytesRead } = this._decodeValue(buffer, offset, type);
          arr[i] = value;
          offset += itemBytesRead;
          bytesRead += itemBytesRead;
        }
      }
    } else if (arrayTypeCode === ARRAY_TYPE_CODES.mixed) {
      arr = new Array(length);
      for (let i = 0; i < length; i++) {
        const typeCode = buffer.readUInt8(offset++);
        const type = Object.keys(TYPE_CODES).find(key => TYPE_CODES[key] === typeCode);
        const { value, bytesRead: itemBytesRead } = this._decodeValue(buffer, offset, type);
        arr[i] = value;
        offset += itemBytesRead;
        bytesRead += 1 + itemBytesRead;
      }
    } else {
      arr = [];
    }
    return { value: arr, bytesRead };
  }
}

// Fast ASCII string decoding functions (inspired by CBOR-X)
function fastDecodeString(buffer, offset, length) {
  // Fast path for short ASCII strings
  if (length < 16) {
    const result = shortStringInJS(buffer, offset, length);
    if (result !== null) return result;
  }
  
  // Medium path for longer ASCII strings
  if (length < 32) {
    const result = longStringInJS(buffer, offset, length);
    if (result !== null) return result;
  }
  
  // Large strings - use native TextDecoder if available
  if (length > 64 && textDecoder) {
    return textDecoder.decode(buffer.subarray(offset, offset + length));
  }
  
  // Fallback to Buffer.toString for non-ASCII or when TextDecoder unavailable
  return buffer.toString('utf-8', offset, offset + length);
}

function shortStringInJS(buffer, offset, length) {
  if (length < 4) {
    if (length === 0) return '';
    if (length === 1) {
      const byte = buffer[offset];
      if (byte & 0x80) return null; // Non-ASCII, fallback
      return String.fromCharCode(byte);
    }
    if (length === 2) {
      const byte1 = buffer[offset];
      const byte2 = buffer[offset + 1];
      if ((byte1 | byte2) & 0x80) return null; // Non-ASCII, fallback
      return String.fromCharCode(byte1, byte2);
    }
    if (length === 3) {
      const byte1 = buffer[offset];
      const byte2 = buffer[offset + 1];
      const byte3 = buffer[offset + 2];
      if ((byte1 | byte2 | byte3) & 0x80) return null; // Non-ASCII, fallback
      return String.fromCharCode(byte1, byte2, byte3);
    }
  }
  
  // 4-15 character strings
  const bytes = new Array(length);
  for (let i = 0; i < length; i++) {
    const byte = buffer[offset + i];
    if (byte & 0x80) return null; // Non-ASCII, fallback
    bytes[i] = byte;
  }
  return String.fromCharCode(...bytes);
}

function longStringInJS(buffer, offset, length) {
  const bytes = new Array(length);
  for (let i = 0; i < length; i++) {
    const byte = buffer[offset + i];
    if (byte & 0x80) return null; // Non-ASCII, fallback
    bytes[i] = byte;
  }
  return String.fromCharCode(...bytes);
}

module.exports = SSCJ;
