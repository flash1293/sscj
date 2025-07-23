
const varint = require('varint');

const TYPE_CODES = {
  int32: 0x00,
  int64: 0x01,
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
  object: 0xA7,
  mixed: 0xAF,
};

class SSCJ {
  constructor() {
    this.schemas = new Map();
    this.nextSchemaId = 1;
  }

  encode(obj) {
    const schemaId = this._getSchemaId(obj);
    const schema = this.schemas.get(schemaId);

    const header = this._buildHeader(false, true, false, false, 1);
    const schemaDef = this._buildSchemaDef(schema);
    const valuePayload = this._buildValuePayload(obj, schema);

    return Buffer.concat([header, schemaDef, valuePayload]);
  }

  decode(buffer) {
    const header = this._parseHeader(buffer.readUInt8(0));
    let offset = 1;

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
      const keyLength = Buffer.from(varint.encode(field.key.length));
      const key = Buffer.from(field.key, 'utf-8');
      const typeCode = Buffer.from([TYPE_CODES[field.type]]);
      return Buffer.concat([keyLength, key, typeCode]);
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
        return Buffer.from(varint.encode(value));
      case 'string':
        const strLen = Buffer.from(varint.encode(value.length));
        const str = Buffer.from(value, 'utf-8');
        return Buffer.concat([strLen, str]);
      default:
        throw new Error(`Unsupported type: ${type}`);
    }
  }

  _getSchemaId(obj) {
    const keys = Object.keys(obj).sort();
    const schemaKey = keys.join(',');

    for (const [id, schema] of this.schemas.entries()) {
      if (schema.key === schemaKey) {
        return id;
      }
    }

    const newSchemaId = this.nextSchemaId++;
    const fields = keys.map(key => ({
      key,
      type: this._inferType(obj[key]),
    }));

    this.schemas.set(newSchemaId, {
      id: newSchemaId,
      key: schemaKey,
      fields,
    });

    return newSchemaId;
  }

  _inferType(value) {
    if (value === null) {
      return 'null';
    }
    if (typeof value === 'boolean') {
      return 'bool';
    }
    if (typeof value === 'number') {
      if (Number.isInteger(value)) {
        // For simplicity, using int32 for all integers. A more robust
        // implementation could check ranges for int64.
        return 'int32';
      } else {
        // JS numbers are float64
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
      const keyLength = varint.decode(buffer, offset);
      offset += varint.decode.bytes;

      const key = buffer.toString('utf-8', offset, offset + keyLength);
      offset += keyLength;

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

  _decodeValue(buffer, offset, type) {
    switch (type) {
      case 'int32':
        const intValue = varint.decode(buffer, offset);
        return { value: intValue, bytesRead: varint.decode.bytes };
      case 'float64':
        const floatValue = buffer.readDoubleBE(offset);
        return { value: floatValue, bytesRead: 8 };
      case 'bool':
        const boolValue = buffer.readUInt8(offset) === 1;
        return { value: boolValue, bytesRead: 1 };
      case 'null':
        return { value: null, bytesRead: 0 };
      case 'string':
        const strLen = varint.decode(buffer, offset);
        const strOffset = offset + varint.decode.bytes;
        const strValue = buffer.toString('utf-8', strOffset, strOffset + strLen);
        return { value: strValue, bytesRead: varint.decode.bytes + strLen };
      case 'object':
        const schemaId = varint.decode(buffer, offset);
        const schema = this.schemas.get(schemaId);
        const obj = this._parseValuePayload(buffer, offset + varint.decode.bytes, schema);
        // This is a simplification. We need to calculate the actual bytes read.
        // For now, we'll re-encode to get the length.
        const encoded = this.encode(obj);
        return { value: obj, bytesRead: encoded.length - 1 }; // -1 for header
      case 'array':
        return this._decodeArray(buffer, offset);
      default:
        throw new Error(`Unsupported type: ${type}`);
    }
  }
}

module.exports = SSCJ;
