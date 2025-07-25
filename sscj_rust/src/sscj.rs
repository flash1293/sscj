use bytes::{Buf, Bytes};
use leb128;
use serde_json::Value;
use std::io::{Cursor, Read, Write};
use std::collections::HashMap;

#[derive(Debug, PartialEq, Clone)]
pub enum Type {
    Int32,
    Float32,
    Float64,
    String,
    Bool,
    Null,
    Object,
    Array,
}

impl Type {
    fn to_code(&self) -> u8 {
        match self {
            Type::Int32 => 0x00,
            Type::Float32 => 0x02,
            Type::Float64 => 0x03,
            Type::String => 0x04,
            Type::Bool => 0x05,
            Type::Null => 0x06,
            Type::Object => 0x07,
            Type::Array => 0x08,
        }
    }

    fn from_code(code: u8) -> Option<Self> {
        let result = match code {
            0x00 => Some(Type::Int32),
            0x02 => Some(Type::Float32),
            0x03 => Some(Type::Float64),
            0x04 => Some(Type::String),
            0x05 => Some(Type::Bool),
            0x06 => Some(Type::Null),
            0x07 => Some(Type::Object),
            0x08 => Some(Type::Array),
            _ => {
                eprintln!("Unknown type code: {}", code);
                None
            }
        };
        
        result
    }
}

#[derive(Debug, Clone)]
pub struct Field {
    key: String,
    r#type: Type,
}

#[derive(Debug, Clone)]
pub struct Schema {
    id: u32,
    fields: Vec<Field>,
}

use std::collections::HashSet;

pub struct SSCJ {
    schemas: HashMap<u32, Schema>,
    next_schema_id: u32,
    schemas_sent: HashSet<u32>,
}

impl SSCJ {
    pub fn new() -> Self {
        Self {
            schemas: HashMap::new(),
            next_schema_id: 1,
            schemas_sent: HashSet::new(),
        }
    }

    fn get_schema_id(&mut self, obj: &Value) -> u32 {
        let mut keys: Vec<String> = obj.as_object().unwrap().keys().cloned().collect();
        keys.sort();

        let mut current_fields: Vec<Field> = keys
            .iter()
            .map(|key| {
                let value = &obj[key];
                Field {
                    key: key.clone(),
                    r#type: self.infer_type(value),
                }
            })
            .collect();
        current_fields.sort_by(|a, b| a.key.cmp(&b.key));

        for (id, schema) in &self.schemas {
            if schema.fields.len() == current_fields.len() &&
               schema.fields.iter().zip(&current_fields).all(|(s_field, c_field)| {
                   s_field.key == c_field.key && s_field.r#type == c_field.r#type
               })
            {
                return *id;
            }
        }

        let new_id = self.next_schema_id;
        self.next_schema_id += 1;

        let schema = Schema { id: new_id, fields: current_fields };
        self.schemas.insert(new_id, schema);
        new_id
    }

    fn infer_type(&self, value: &Value) -> Type {
        if value.is_null() {
            Type::Null
        } else if value.is_boolean() {
            Type::Bool
        } else if value.is_i64() {
            Type::Int32
        } else if value.is_f64() {
            Type::Float64
        } else if value.is_string() {
            Type::String
        } else if value.is_object() {
            Type::Object
        } else if value.is_array() {
            Type::Array
        } else {
            // Simplified for now
            panic!("Unsupported type");
        }
    }

    pub fn encode(&mut self, obj: &Value) -> Bytes {
        self.schemas_sent.clear(); // Clear for each new encoding operation

        let schema_id = self.get_schema_id(obj);
        let schema = self.schemas.get(&schema_id).unwrap().clone();

        let mut buf_vec = Vec::new();
        let mut cursor = Cursor::new(&mut buf_vec);

        // Header: S=1, version=1
        cursor.write_all(&[0b01000001]).unwrap();

        // Schema Definition
        // Always send the top-level schema
        leb128::write::unsigned(&mut cursor, schema.id as u64).unwrap();
        leb128::write::unsigned(&mut cursor, schema.fields.len() as u64).unwrap();
        for field in &schema.fields {
            leb128::write::unsigned(&mut cursor, field.key.len() as u64).unwrap();
            cursor.write_all(field.key.as_bytes()).unwrap();
            cursor.write_all(&[field.r#type.to_code()]).unwrap();
        }
        self.schemas_sent.insert(schema.id);

        // Value Payload
        for field in &schema.fields {
            self.encode_value(&mut cursor, &obj[&field.key], &field.r#type);
        }

        Bytes::from(buf_vec)
    }

    fn encode_value(&mut self, cursor: &mut Cursor<&mut Vec<u8>>, value: &Value, r#type: &Type) {
        
        match r#type {
            Type::Int32 => {
                let val = value.as_i64().unwrap();
                leb128::write::signed(cursor, val).unwrap();
            }
            Type::Float32 => {
                let val = value.as_f64().unwrap() as f32;
                cursor.write_all(&val.to_be_bytes()).unwrap();
            }
            Type::Float64 => {
                let val = value.as_f64().unwrap();
                cursor.write_all(&val.to_be_bytes()).unwrap();
            }
            Type::String => {
                let s = value.as_str().unwrap();
                leb128::write::unsigned(cursor, s.len() as u64).unwrap();
                cursor.write_all(s.as_bytes()).unwrap();
            }
            Type::Bool => {
                cursor.write_all(&[if value.as_bool().unwrap() { 1 } else { 0 }]).unwrap();
            }
            Type::Null => {
                // No payload
            }
            Type::Object => {
                let inner_schema_id = self.get_schema_id(value);
                if self.schemas_sent.contains(&inner_schema_id) {
                    // Schema already sent, just write the ID
                    cursor.write_all(&[0b00000000]).unwrap(); // S=0, version=0 (placeholder for now)
                    leb128::write::unsigned(cursor, inner_schema_id as u64).unwrap();
                } else {
                    // Schema not sent, write full definition
                    cursor.write_all(&[0b01000001]).unwrap(); // S=1, version=1
                    let inner_schema = self.schemas.get(&inner_schema_id).unwrap().clone();
                    leb128::write::unsigned(cursor, inner_schema.id as u64).unwrap();
                    leb128::write::unsigned(cursor, inner_schema.fields.len() as u64).unwrap();
                    for field in &inner_schema.fields {
                        leb128::write::unsigned(cursor, field.key.len() as u64).unwrap();
                        cursor.write_all(field.key.as_bytes()).unwrap();
                        cursor.write_all(&[field.r#type.to_code()]).unwrap();
                    }
                    self.schemas_sent.insert(inner_schema_id);
                }
                let inner_schema = self.schemas.get(&inner_schema_id).unwrap().clone();
                for field in &inner_schema.fields {
                    self.encode_value(cursor, &value[&field.key], &field.r#type);
                }
            }
            Type::Array => {
                let arr = value.as_array().unwrap();
                if arr.is_empty() {
                    cursor.write_all(&[0xAF, 0x00]).unwrap(); // Mixed type, length 0
                } else {
                    let first_type = self.infer_type(&arr[0]);
                    let is_homogeneous = arr.iter().all(|item| self.infer_type(item) == first_type);

                    if is_homogeneous {
                        cursor.write_all(&[0xA0 + first_type.to_code()]).unwrap();
                        leb128::write::unsigned(cursor, arr.len() as u64).unwrap();
                        for item in arr {
                            self.encode_value(cursor, item, &first_type);
                        }
                    } else {
                        cursor.write_all(&[0xAF]).unwrap();
                        leb128::write::unsigned(cursor, arr.len() as u64).unwrap();
                        for item in arr {
                            let item_type = self.infer_type(item);
                            cursor.write_all(&[item_type.to_code()]).unwrap();
                            self.encode_value(cursor, item, &item_type);
                        }
                    }
                }
            }
        }
    }

    pub fn decode(&mut self, encoded_bytes: Bytes) -> Value {
        eprintln!("Decoding bytes: {:?}", &encoded_bytes);
        let mut cursor = Cursor::new(encoded_bytes);

        let header = cursor.get_u8();
        let schema_included = (header & 0b01000000) != 0;

        let schema = if schema_included {
            eprintln!("Schema included, reading definition");
            let id = leb128::read::unsigned(&mut cursor).unwrap() as u32;
            eprintln!("Read schema ID from stream: {}", id);
            let field_count = leb128::read::unsigned(&mut cursor).unwrap() as usize;
            eprintln!("Field count: {}", field_count);
            let mut fields = Vec::with_capacity(field_count);
            for _ in 0..field_count {
                let key_len = leb128::read::unsigned(&mut cursor).unwrap() as usize;
                let mut key_bytes = vec![0; key_len];
                cursor.read_exact(&mut key_bytes).unwrap();
                let key = String::from_utf8(key_bytes).unwrap();
                let type_code = cursor.get_u8();
                eprintln!("Type code from stream: {}", type_code);
                let r#type = Type::from_code(type_code).unwrap();
                fields.push(Field { key, r#type });
            }
            let schema = Schema { id, fields };
            self.schemas.insert(id, schema.clone());
            eprintln!("New schema added: {:?}", &schema);
            schema
        } else {
            let schema_id = leb128::read::unsigned(&mut cursor).unwrap() as u32;
            eprintln!("Schema not included, using existing schema ID: {}", schema_id);
            self.schemas.get(&schema_id).unwrap().clone()
        };

        self.decode_value(&mut cursor, &schema)
    }

    fn decode_value(&mut self, cursor: &mut Cursor<Bytes>, schema: &Schema) -> Value {
        let mut map = serde_json::Map::new();
        for field in &schema.fields {
            let value = self.decode_single_value(cursor, &field.r#type);
            map.insert(field.key.clone(), value);
        }
        Value::Object(map)
    }

    fn decode_single_value(&mut self, cursor: &mut Cursor<Bytes>, r#type: &Type) -> Value {
        eprintln!("decode_single_value: cursor position: {}, total len: {}", cursor.position(), cursor.get_ref().len());
        match r#type {
            Type::Int32 => {
                let val = leb128::read::signed(cursor).unwrap();
                eprintln!("Decoded Int32: {}", val);
                Value::from(val)
            }
            Type::Float32 => {
                let mut bytes = [0u8; 4];
                cursor.read_exact(&mut bytes).unwrap();
                eprintln!("Decoded Float32: {}", f32::from_be_bytes(bytes));
                Value::from(f32::from_be_bytes(bytes))
            }
            Type::Float64 => {
                let mut bytes = [0u8; 8];
                cursor.read_exact(&mut bytes).unwrap();
                eprintln!("Decoded Float64: {}", f64::from_be_bytes(bytes));
                Value::from(f64::from_be_bytes(bytes))
            }
            Type::String => {
                eprintln!("String: cursor position before len: {}, total len: {}", cursor.position(), cursor.get_ref().len());
                let len = leb128::read::unsigned(cursor).unwrap() as usize;
                eprintln!("String: cursor position after len: {}, total len: {}, len: {}", cursor.position(), cursor.get_ref().len(), len);
                let mut s_bytes = vec![0; len];
                cursor.read_exact(&mut s_bytes).unwrap();
                let s = String::from_utf8(s_bytes).unwrap();
                eprintln!("Decoded String: {}", &s);
                Value::from(s)
            }
            Type::Bool => {
                let b = cursor.get_u8() != 0;
                eprintln!("Decoded Bool: {}", b);
                Value::from(b)
            }
            Type::Null => {
                eprintln!("Decoded Null");
                Value::Null
            }
            Type::Object => {
                let header = cursor.get_u8();
                let schema_included = (header & 0b01000000) != 0;

                let inner_schema_id = leb128::read::unsigned(cursor).unwrap() as u32;
                let inner_schema = if schema_included {
                    let field_count = leb128::read::unsigned(cursor).unwrap() as usize;
                    let mut fields = Vec::with_capacity(field_count);
                    for _ in 0..field_count {
                        let key_len = leb128::read::unsigned(cursor).unwrap() as usize;
                        let mut key_bytes = vec![0; key_len];
                        cursor.read_exact(&mut key_bytes).unwrap();
                        let key = String::from_utf8(key_bytes).unwrap();
                        let type_code = cursor.get_u8();
                        let r#type = Type::from_code(type_code).unwrap();
                        fields.push(Field { key, r#type });
                    }
                    let schema = Schema { id: inner_schema_id, fields };
                    self.schemas.insert(inner_schema_id, schema.clone());
                    schema
                } else {
                    self.schemas.get(&inner_schema_id).unwrap().clone()
                };
                self.decode_value(cursor, &inner_schema)
            }
            Type::Array => {
                let array_type_code = cursor.get_u8();
                eprintln!("Array type code: {}", array_type_code);
                let len = leb128::read::unsigned(cursor).unwrap() as usize;
                
                let mut arr = Vec::with_capacity(len);

                // If it's a homogeneous array, the array_type_code is 0xA0 + item_type_code
                // If it's a mixed array, the array_type_code is 0xAF
                // In both cases, we need to read the item type code for each element
                for _ in 0..len {
                    let item_type_code = if array_type_code >= 0xA0 && array_type_code < 0xAF {
                        array_type_code - 0xA0
                    } else if array_type_code == 0xAF {
                        // For mixed arrays, the type code for each item is explicitly stored
                        cursor.get_u8()
                    } else {
                        panic!("Unsupported array type code");
                    };
                    
                    let item_type = Type::from_code(item_type_code).unwrap();
                    
                    arr.push(self.decode_single_value(cursor, &item_type));
                }
                Value::from(arr)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_simple_object() {
        let mut sscj = SSCJ::new();
        let obj = json!({ "name": "Alice", "age": 30 });
        let encoded = sscj.encode(&obj);
        let decoded = sscj.decode(encoded);
        assert_eq!(obj, decoded);
    }

    #[test]
    fn test_nested_object() {
        let mut sscj = SSCJ::new();
        let obj = json!({
            "user": {
                "name": "Bob",
                "id": 123
            },
            "active": true
        });
        let encoded = sscj.encode(&obj);
        let decoded = sscj.decode(encoded);
        assert_eq!(obj, decoded);
    }

    #[test]
    fn test_schema_reuse() {
        let mut sscj = SSCJ::new();
        let obj1 = json!({ "a": 1, "b": "hello" });
        let obj2 = json!({ "a": 2, "b": "world" });

        let encoded1 = sscj.encode(&obj1);
        let _decoded1 = sscj.decode(encoded1);

        // Manually create the second encoded message without the schema
        let schema_id = 1;
        let schema = sscj.schemas.get(&schema_id).unwrap().clone();
        let mut buf_vec = Vec::new();
        let mut cursor = Cursor::new(&mut buf_vec);
        cursor.write_all(&[0b00000001]).unwrap();
        leb128::write::unsigned(&mut cursor, schema_id as u64).unwrap();
        sscj.encode_value(&mut cursor, &obj2["a"], &schema.fields[0].r#type);
        sscj.encode_value(&mut cursor, &obj2["b"], &schema.fields[1].r#type);

        let decoded2 = sscj.decode(Bytes::from(buf_vec));
        assert_eq!(obj2, decoded2);
    }

    #[test]
    fn test_leb128_encoding_decoding() {
        let mut buf = Vec::new();
        let original_int = 12345;
        leb128::write::unsigned(&mut buf, original_int).unwrap();
        let mut cursor = Cursor::new(Bytes::from(buf));
        let decoded_int = leb128::read::unsigned(&mut cursor).unwrap();
        assert_eq!(original_int, decoded_int);

        let mut buf = Vec::new();
        let original_signed_int = -54321;
        leb128::write::signed(&mut buf, original_signed_int).unwrap();
        let mut cursor = Cursor::new(Bytes::from(buf));
        let decoded_signed_int = leb128::read::signed(&mut cursor).unwrap();
        assert_eq!(original_signed_int, decoded_signed_int);

        let mut buf = Vec::new();
        let original_string_len = 10;
        leb128::write::unsigned(&mut buf, original_string_len).unwrap();
        let mut cursor = Cursor::new(Bytes::from(buf));
        let decoded_string_len = leb128::read::unsigned(&mut cursor).unwrap();
        assert_eq!(original_string_len, decoded_string_len);
    }
}
