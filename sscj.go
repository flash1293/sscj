package main

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"math"
	"sort"
)

// Type codes for SSCJ values
const (
	TypeInt32   = 0x00
	TypeInt64   = 0x01
	TypeFloat32 = 0x02
	TypeFloat64 = 0x03
	TypeString  = 0x04
	TypeBool    = 0x05
	TypeNull    = 0x06
	TypeObject  = 0x07
	TypeArray   = 0x08
)

// Array type codes
const (
	ArrayHomogeneous = 0xA0
	ArrayKnownTuple  = 0xB0
	ArrayObject      = 0xA7
	ArrayMixed       = 0xAF
)

// SSCJ represents the main SSCJ encoder/decoder
type SSCJ struct {
	schemas      map[uint32]*Schema
	nextSchemaID uint32
	schemasSent  map[uint32]bool
	knownTuples  map[uint32]*TupleSchema
	nextTupleID  uint32
	tuplesSent   map[uint32]bool
	stringTable  map[string]uint32
	stringCounts map[string]int
	nextStringID uint32
}

// Schema represents a SSCJ schema definition
type Schema struct {
	ID     uint32
	Fields []Field
}

// Field represents a field in a schema
type Field struct {
	Key  string
	Type uint8
}

// TupleSchema represents a known tuple schema
type TupleSchema struct {
	ID     uint32
	Types  []uint8
	Length int
}

// Header represents the SSCJ header
type Header struct {
	Compression bool
	Schema      bool
	Dictionary  bool
	Delta       bool
	Version     uint8
}

// NewSSCJ creates a new SSCJ instance
func NewSSCJ() *SSCJ {
	return &SSCJ{
		schemas:      make(map[uint32]*Schema),
		nextSchemaID: 1,
		schemasSent:  make(map[uint32]bool),
		knownTuples:  make(map[uint32]*TupleSchema),
		nextTupleID:  1,
		tuplesSent:   make(map[uint32]bool),
		stringTable:  make(map[string]uint32),
		stringCounts: make(map[string]int),
		nextStringID: 0,
	}
}

// zigzagEncode applies zigzag encoding to signed integers
func zigzagEncode(n int32) uint32 {
	return uint32((n << 1) ^ (n >> 31))
}

// zigzagDecode applies zigzag decoding to get signed integers
func zigzagDecode(n uint32) int32 {
	return int32((n >> 1) ^ (-(n & 1)))
}

// zigzagEncode64 applies zigzag encoding to signed 64-bit integers
func zigzagEncode64(n int64) uint64 {
	return uint64((n << 1) ^ (n >> 63))
}

// zigzagDecode64 applies zigzag decoding to get signed 64-bit integers
func zigzagDecode64(n uint64) int64 {
	return int64((n >> 1) ^ (-(n & 1)))
}

// encodeVarint encodes an unsigned integer as varint
func encodeVarint(n uint32) []byte {
	var buf []byte
	for n >= 0x80 {
		buf = append(buf, byte(n)|0x80)
		n >>= 7
	}
	buf = append(buf, byte(n))
	return buf
}

// decodeVarint decodes a varint from bytes and returns value and bytes consumed
func decodeVarint(data []byte) (uint32, int) {
	var result uint32
	var shift uint
	var bytesRead int
	
	for _, b := range data {
		bytesRead++
		result |= uint32(b&0x7F) << shift
		if b&0x80 == 0 {
			break
		}
		shift += 7
		if shift >= 32 {
			panic("varint overflow")
		}
	}
	
	return result, bytesRead
}

// encodeVarint64 encodes an unsigned 64-bit integer as varint
func encodeVarint64(n uint64) []byte {
	var buf []byte
	for n >= 0x80 {
		buf = append(buf, byte(n)|0x80)
		n >>= 7
	}
	buf = append(buf, byte(n))
	return buf
}

// decodeVarint64 decodes a 64-bit varint from bytes and returns value and bytes consumed
func decodeVarint64(data []byte) (uint64, int) {
	var result uint64
	var shift uint
	var bytesRead int
	
	for _, b := range data {
		bytesRead++
		result |= uint64(b&0x7F) << shift
		if b&0x80 == 0 {
			break
		}
		shift += 7
		if shift >= 64 {
			panic("varint64 overflow")
		}
	}
	
	return result, bytesRead
}

// inferType determines the SSCJ type code for a value
func (s *SSCJ) inferType(value interface{}) uint8 {
	switch v := value.(type) {
	case nil:
		return TypeNull
	case bool:
		return TypeBool
	case int:
		if v >= math.MinInt32 && v <= math.MaxInt32 {
			return TypeInt32
		}
		return TypeInt64
	case int32:
		return TypeInt32
	case int64:
		return TypeInt64
	case float32:
		return TypeFloat32
	case float64:
		return TypeFloat64
	case string:
		return TypeString
	case []interface{}:
		return TypeArray
	case map[string]interface{}:
		return TypeObject
	default:
		panic(fmt.Sprintf("unsupported type: %T", value))
	}
}

// getSchemaID gets or creates a schema ID for an object
func (s *SSCJ) getSchemaID(obj map[string]interface{}) uint32 {
	// Sort keys for consistent schema matching
	var keys []string
	for k := range obj {
		// Include all keys - JavaScript implementation handles this in _buildValuePayload
		keys = append(keys, k)
	}
	sort.Strings(keys)
	
	// Create field list
	var fields []Field
	for _, key := range keys {
		fields = append(fields, Field{
			Key:  key,
			Type: s.inferType(obj[key]),
		})
	}
	
	// Check if schema already exists
	for id, schema := range s.schemas {
		if len(schema.Fields) == len(fields) {
			match := true
			for idx, field := range fields {
				if schema.Fields[idx].Key != field.Key || schema.Fields[idx].Type != field.Type {
					match = false
					break
				}
			}
			if match {
				return id
			}
		}
	}
	
	// Create new schema
	schemaID := s.nextSchemaID
	s.nextSchemaID++
	s.schemas[schemaID] = &Schema{
		ID:     schemaID,
		Fields: fields,
	}
	
	return schemaID
}

// getTupleSchemaID gets or creates a tuple schema ID for a short array
func (s *SSCJ) getTupleSchemaID(arr []interface{}) uint32 {
	// Create type signature for the array
	var types []uint8
	for _, item := range arr {
		types = append(types, s.inferType(item))
	}
	
	// Check if tuple schema already exists
	for id, tupleSchema := range s.knownTuples {
		if len(tupleSchema.Types) == len(types) {
			match := true
			for i, t := range types {
				if tupleSchema.Types[i] != t {
					match = false
					break
				}
			}
			if match {
				return id
			}
		}
	}
	
	// Create new tuple schema
	tupleID := s.nextTupleID
	s.nextTupleID++
	s.knownTuples[tupleID] = &TupleSchema{
		ID:     tupleID,
		Types:  types,
		Length: len(arr),
	}
	
	return tupleID
}

// encodeKnownTuple encodes a short array using tuple schema
func (s *SSCJ) encodeKnownTuple(arr []interface{}) []byte {
	var buf bytes.Buffer
	
	tupleID := s.getTupleSchemaID(arr)
	tupleSchema := s.knownTuples[tupleID]
	
	if s.tuplesSent[tupleID] {
		// Tuple schema already sent, only send tuple ID
		buf.WriteByte(ArrayKnownTuple)
		buf.Write(encodeVarint(tupleID))
	} else {
		// Send full tuple schema definition
		buf.WriteByte(ArrayKnownTuple | 0x08) // Schema flag
		buf.Write(s.buildTupleSchemaDef(tupleSchema))
		s.tuplesSent[tupleID] = true
	}
	
	// Encode values according to tuple schema
	for i, item := range arr {
		expectedType := tupleSchema.Types[i]
		buf.Write(s.encodeValue(item, expectedType))
	}
	
	return buf.Bytes()
}

// buildTupleSchemaDef creates the tuple schema definition bytes
func (s *SSCJ) buildTupleSchemaDef(tupleSchema *TupleSchema) []byte {
	var buf bytes.Buffer
	
	// Write tuple ID
	buf.Write(encodeVarint(tupleSchema.ID))
	
	// Write length
	buf.Write(encodeVarint(uint32(tupleSchema.Length)))
	
	// Write type codes
	for _, typeCode := range tupleSchema.Types {
		buf.WriteByte(typeCode)
	}
	
	return buf.Bytes()
}

// decodeKnownTuple decodes a known tuple from bytes
func (s *SSCJ) decodeKnownTuple(data []byte, offset int, hasSchema bool) ([]interface{}, int) {
	startOffset := offset
	offset++ // Skip array type code
	
	var tupleSchema *TupleSchema
	
	if hasSchema {
		// Parse tuple schema definition
		schema, consumed := s.parseTupleSchemaDef(data[offset:])
		tupleSchema = schema
		offset += consumed
		s.knownTuples[tupleSchema.ID] = tupleSchema
	} else {
		// Read tuple ID
		tupleID, consumed := decodeVarint(data[offset:])
		offset += consumed
		tupleSchema = s.knownTuples[tupleID]
	}
	
	// Decode values according to tuple schema
	arr := make([]interface{}, tupleSchema.Length)
	for i := 0; i < tupleSchema.Length; i++ {
		expectedType := tupleSchema.Types[i]
		value, consumed := s.decodeValue(data[offset:], expectedType)
		arr[i] = value
		offset += consumed
	}
	
	return arr, offset - startOffset
}

// parseTupleSchemaDef parses a tuple schema definition from bytes
func (s *SSCJ) parseTupleSchemaDef(data []byte) (*TupleSchema, int) {
	offset := 0
	
	// Read tuple ID
	tupleID, consumed := decodeVarint(data[offset:])
	offset += consumed
	
	// Read length
	length, consumed := decodeVarint(data[offset:])
	offset += consumed
	
	// Read type codes
	var types []uint8
	for i := 0; i < int(length); i++ {
		types = append(types, data[offset])
		offset++
	}
	
	tupleSchema := &TupleSchema{
		ID:     tupleID,
		Types:  types,
		Length: int(length),
	}
	
	return tupleSchema, offset
}

// buildHeader creates the SSCJ header byte
func (s *SSCJ) buildHeader(compression, schema, dictionary, delta bool, version uint8) byte {
	var header byte
	if compression {
		header |= 0x80
	}
	if schema {
		header |= 0x40
	}
	if dictionary {
		header |= 0x20
	}
	if delta {
		header |= 0x10
	}
	header |= version & 0x0F
	return header
}

// buildSchemaDef creates the schema definition bytes
func (s *SSCJ) buildSchemaDef(schema *Schema) []byte {
	var buf bytes.Buffer
	
	// Write schema ID
	buf.Write(encodeVarint(schema.ID))
	
	// Write field count
	buf.Write(encodeVarint(uint32(len(schema.Fields))))
	
	// Write fields
	for _, field := range schema.Fields {
		// Key with backreferences
		buf.Write(s.encodeString(field.Key))
		// Type code
		buf.WriteByte(field.Type)
	}
	
	return buf.Bytes()
}

// encodeValue encodes a single value according to its type
func (s *SSCJ) encodeValue(value interface{}, valueType uint8) []byte {
	var buf bytes.Buffer
	
	switch valueType {
	case TypeInt32:
		encoded := zigzagEncode(int32(value.(int)))
		buf.Write(encodeVarint(encoded))
	case TypeInt64:
		// Encode as 64-bit varint for large integers
		encoded := zigzagEncode64(value.(int64))
		buf.Write(encodeVarint64(encoded))
	case TypeFloat32:
		binary.Write(&buf, binary.BigEndian, value.(float32))
	case TypeFloat64:
		binary.Write(&buf, binary.BigEndian, value.(float64))
	case TypeBool:
		if value.(bool) {
			buf.WriteByte(1)
		} else {
			buf.WriteByte(0)
		}
	case TypeNull:
		// No payload for null
	case TypeString:
		str := value.(string)
		return s.encodeString(str)
	case TypeArray:
		return s.encodeArray(value.([]interface{}))
	case TypeObject:
		return s.encodeObject(value.(map[string]interface{}))
	default:
		panic(fmt.Sprintf("unsupported type code: %d", valueType))
	}
	
	return buf.Bytes()
}

// encodeString encodes a string with backreference support
func (s *SSCJ) encodeString(value string) []byte {
	var buf bytes.Buffer
	
	// Count occurrences
	currentCount := s.stringCounts[value] + 1
	s.stringCounts[value] = currentCount
	
	// Only use backreferences from the 4th occurrence onwards
	if currentCount >= 4 {
		if id, exists := s.stringTable[value]; exists {
			// String already in table, use backreference
			buf.WriteByte(0xF0) // back-ref marker
			buf.Write(encodeVarint(id))
		} else {
			// Fourth occurrence - start using backreferences, add to table
			id := s.nextStringID
			s.nextStringID++
			s.stringTable[value] = id
			
			buf.WriteByte(0xF1) // new string marker
			buf.Write(encodeVarint(id))
			buf.Write(encodeVarint(uint32(len(value))))
			buf.WriteString(value)
		}
	} else {
		// First 3 occurrences - encode normally without backreferences
		buf.Write(encodeVarint(uint32(len(value))))
		buf.WriteString(value)
	}
	
	return buf.Bytes()
}

// decodeString decodes a string with backreference support
func (s *SSCJ) decodeString(data []byte) (string, int) {
	offset := 0
	firstByte := data[offset]
	
	if firstByte == 0xF0 {
		// Backreference - existing string
		offset++
		id, consumed := decodeVarint(data[offset:])
		offset += consumed
		
		// Look up string by ID - need reverse map
		for str, strID := range s.stringTable {
			if strID == id {
				return str, offset
			}
		}
		panic(fmt.Sprintf("Unknown string ID: %d", id))
	} else if firstByte == 0xF1 {
		// New string with backreference - add to table
		offset++
		id, consumed := decodeVarint(data[offset:])
		offset += consumed
		
		length, consumed := decodeVarint(data[offset:])
		offset += consumed
		
		str := string(data[offset : offset+int(length)])
		offset += int(length)
		
		s.stringTable[str] = id
		return str, offset
	} else {
		// Old format - length-prefixed string (no backreference)
		length, consumed := decodeVarint(data[offset:])
		offset += consumed
		
		str := string(data[offset : offset+int(length)])
		offset += int(length)
		
		return str, offset
	}
}

// encodeArray encodes an array with homogeneous detection and bulk optimizations
func (s *SSCJ) encodeArray(arr []interface{}) []byte {
	var buf bytes.Buffer
	
	if len(arr) == 0 {
		buf.WriteByte(ArrayMixed)
		buf.WriteByte(0)
		return buf.Bytes()
	}
	
	// Known tuple optimization for short arrays
	if len(arr) < 10 {
		return s.encodeKnownTuple(arr)
	}
	
	// Check if homogeneous
	firstType := s.inferType(arr[0])
	isHomogeneous := true
	
	// Optimized homogeneous detection for numeric types
	if firstType == TypeInt32 || firstType == TypeFloat64 {
		if firstType == TypeInt32 {
			for i := 1; i < len(arr); i++ {
				if v, ok := arr[i].(int); !ok || v < math.MinInt32 || v > math.MaxInt32 {
					isHomogeneous = false
					break
				}
			}
		} else {
			for i := 1; i < len(arr); i++ {
				if _, ok := arr[i].(float64); !ok {
					isHomogeneous = false
					break
				}
			}
		}
	} else {
		// Use general approach for other types
		for i := 1; i < len(arr); i++ {
			if s.inferType(arr[i]) != firstType {
				isHomogeneous = false
				break
			}
		}
	}
	
	if isHomogeneous {
		// Homogeneous array
		buf.WriteByte(ArrayHomogeneous + firstType)
		buf.Write(encodeVarint(uint32(len(arr))))
		
		// Bulk encoding for large int32/float64 arrays
		if firstType == TypeInt32 && len(arr) > 10 {
			// Write all as 4-byte little-endian ints (no varint/zigzag)
			bulkBuf := make([]byte, len(arr)*4)
			for i, item := range arr {
				val := int32(item.(int))
				binary.LittleEndian.PutUint32(bulkBuf[i*4:], uint32(val))
			}
			buf.Write(bulkBuf)
		} else if firstType == TypeFloat64 && len(arr) > 10 {
			// Write all as 8-byte little-endian floats
			bulkBuf := make([]byte, len(arr)*8)
			for i, item := range arr {
				val := item.(float64)
				binary.LittleEndian.PutUint64(bulkBuf[i*8:], math.Float64bits(val))
			}
			buf.Write(bulkBuf)
		} else {
			// Fallback: per-element encode
			for _, item := range arr {
				buf.Write(s.encodeValue(item, firstType))
			}
		}
	} else {
		// Mixed array
		buf.WriteByte(ArrayMixed)
		buf.Write(encodeVarint(uint32(len(arr))))
		
		for _, item := range arr {
			itemType := s.inferType(item)
			buf.WriteByte(itemType)
			buf.Write(s.encodeValue(item, itemType))
		}
	}
	
	return buf.Bytes()
}

// encodeObject encodes an object with schema
func (s *SSCJ) encodeObject(obj map[string]interface{}) []byte {
	var buf bytes.Buffer
	
	schemaID := s.getSchemaID(obj)
	schema := s.schemas[schemaID]
	
	var header byte
	var schemaDef []byte
	
	if s.schemasSent[schemaID] {
		// Schema already sent
		header = s.buildHeader(false, false, false, false, 1)
		buf.WriteByte(header)
		buf.Write(encodeVarint(schemaID))
	} else {
		// Send schema definition
		header = s.buildHeader(false, true, false, false, 1)
		schemaDef = s.buildSchemaDef(schema)
		buf.WriteByte(header)
		buf.Write(schemaDef)
		s.schemasSent[schemaID] = true
	}
	
	// Encode values according to schema field order
	for _, field := range schema.Fields {
		value := obj[field.Key]
		buf.Write(s.encodeValue(value, field.Type))
	}
	
	return buf.Bytes()
}

// Encode encodes a Go value to SSCJ format
func (s *SSCJ) Encode(data interface{}) ([]byte, error) {
	// Reset string table and counts per message
	s.stringTable = make(map[string]uint32)
	s.stringCounts = make(map[string]int)
	s.nextStringID = 0
	
	switch v := data.(type) {
	case map[string]interface{}:
		return s.encodeObject(v), nil
	default:
		return nil, fmt.Errorf("unsupported root type: %T", data)
	}
}

// parseHeader parses the SSCJ header byte
func (s *SSCJ) parseHeader(headerByte byte) Header {
	return Header{
		Compression: (headerByte & 0x80) != 0,
		Schema:      (headerByte & 0x40) != 0,
		Dictionary:  (headerByte & 0x20) != 0,
		Delta:       (headerByte & 0x10) != 0,
		Version:     headerByte & 0x0F,
	}
}

// parseSchemaDef parses a schema definition from bytes
func (s *SSCJ) parseSchemaDef(data []byte) (*Schema, int) {
	offset := 0
	
	// Read schema ID
	schemaID, consumed := decodeVarint(data[offset:])
	offset += consumed
	
	// Read field count
	fieldCount, consumed := decodeVarint(data[offset:])
	offset += consumed
	
	// Read fields
	var fields []Field
	for i := 0; i < int(fieldCount); i++ {
		// Key with backreferences
		key, consumed := s.decodeString(data[offset:])
		offset += consumed
		
		// Type code
		typeCode := data[offset]
		offset++
		
		fields = append(fields, Field{
			Key:  key,
			Type: typeCode,
		})
	}
	
	schema := &Schema{
		ID:     schemaID,
		Fields: fields,
	}
	
	s.schemas[schemaID] = schema
	return schema, offset
}

// decodeValue decodes a single value according to its type
func (s *SSCJ) decodeValue(data []byte, valueType uint8) (interface{}, int) {
	offset := 0
	
	switch valueType {
	case TypeInt32:
		encoded, consumed := decodeVarint(data[offset:])
		offset += consumed
		return int(zigzagDecode(encoded)), offset
	case TypeInt64:
		encoded, consumed := decodeVarint64(data[offset:])
		offset += consumed
		return zigzagDecode64(encoded), offset
	case TypeFloat32:
		var value float32
		binary.Read(bytes.NewReader(data[offset:offset+4]), binary.BigEndian, &value)
		return value, offset + 4
	case TypeFloat64:
		var value float64
		binary.Read(bytes.NewReader(data[offset:offset+8]), binary.BigEndian, &value)
		return value, offset + 8
	case TypeBool:
		return data[offset] == 1, offset + 1
	case TypeNull:
		return nil, offset
	case TypeString:
		str, consumed := s.decodeString(data[offset:])
		return str, offset + consumed
	case TypeArray:
		return s.decodeArray(data[offset:])
	case TypeObject:
		return s.decodeObject(data[offset:])
	default:
		panic(fmt.Sprintf("unsupported type code: %d", valueType))
	}
}

// decodeArray decodes an array from bytes with bulk optimizations
func (s *SSCJ) decodeArray(data []byte) ([]interface{}, int) {
	offset := 0
	arrayTypeCode := data[offset]
	offset++
	
	// Handle known tuple
	if arrayTypeCode == ArrayKnownTuple || arrayTypeCode == (ArrayKnownTuple|0x08) {
		hasSchema := (arrayTypeCode & 0x08) != 0
		return s.decodeKnownTuple(data, offset-1, hasSchema)
	}
	
	length, consumed := decodeVarint(data[offset:])
	offset += consumed
	
	// Pre-allocate array for performance
	arr := make([]interface{}, int(length))
	
	if arrayTypeCode >= ArrayHomogeneous && arrayTypeCode < ArrayMixed {
		// Homogeneous array
		elemType := arrayTypeCode - ArrayHomogeneous
		
		// Bulk decoding for large int32/float64 arrays
		if elemType == TypeInt32 && length > 10 {
			// Bulk decode: read all as 4-byte little-endian ints
			byteLen := int(length) * 4
			bulkData := data[offset : offset+byteLen]
			for i := 0; i < int(length); i++ {
				val := binary.LittleEndian.Uint32(bulkData[i*4:])
				arr[i] = int(int32(val))
			}
			offset += byteLen
		} else if elemType == TypeFloat64 && length > 10 {
			// Bulk decode: read all as 8-byte little-endian floats
			byteLen := int(length) * 8
			bulkData := data[offset : offset+byteLen]
			for i := 0; i < int(length); i++ {
				bits := binary.LittleEndian.Uint64(bulkData[i*8:])
				arr[i] = math.Float64frombits(bits)
			}
			offset += byteLen
		} else {
			// Per-element decode
			for i := 0; i < int(length); i++ {
				value, consumed := s.decodeValue(data[offset:], elemType)
				arr[i] = value
				offset += consumed
			}
		}
	} else if arrayTypeCode == ArrayMixed {
		// Mixed array
		for i := 0; i < int(length); i++ {
			elemType := data[offset]
			offset++
			value, consumed := s.decodeValue(data[offset:], elemType)
			arr[i] = value
			offset += consumed
		}
	}
	
	return arr, offset
}

// decodeObject decodes an object from bytes
func (s *SSCJ) decodeObject(data []byte) (map[string]interface{}, int) {
	offset := 0
	
	// Parse header
	header := s.parseHeader(data[offset])
	offset++
	
	var schema *Schema
	if header.Schema {
		// Parse schema definition
		parsedSchema, consumed := s.parseSchemaDef(data[offset:])
		schema = parsedSchema
		offset += consumed
	} else {
		// Read schema ID
		schemaID, consumed := decodeVarint(data[offset:])
		offset += consumed
		schema = s.schemas[schemaID]
	}
	
	// Decode values according to schema
	obj := make(map[string]interface{})
	for _, field := range schema.Fields {
		value, consumed := s.decodeValue(data[offset:], field.Type)
		obj[field.Key] = value
		offset += consumed
	}
	
	return obj, offset
}

// Decode decodes SSCJ format to Go value
func (s *SSCJ) Decode(data []byte) (interface{}, error) {
	// Reset string table and counts per message
	s.stringTable = make(map[string]uint32)
	s.stringCounts = make(map[string]int)
	
	// Parse header
	header := s.parseHeader(data[0])
	offset := 1
	
	var schema *Schema
	if header.Schema {
		// Parse schema definition
		parsedSchema, consumed := s.parseSchemaDef(data[offset:])
		schema = parsedSchema
		offset += consumed
	} else {
		// Read schema ID
		schemaID, consumed := decodeVarint(data[offset:])
		offset += consumed
		schema = s.schemas[schemaID]
	}
	
	// Decode values according to schema
	obj := make(map[string]interface{})
	for _, field := range schema.Fields {
		value, consumed := s.decodeValue(data[offset:], field.Type)
		obj[field.Key] = value
		offset += consumed
	}
	
	return obj, nil
}