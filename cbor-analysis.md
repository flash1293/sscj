# CBOR-X Performance Analysis

## Key Performance Advantages of CBOR-X

### 1. **Optimized String Decoding Strategy**
```javascript
// CBOR approach - optimized for different string lengths
if (token < 16) {
    string = shortStringInJS(token);  // Fast ASCII path
} else if (token < 32) {
    string = longStringInJS(token);   // Medium ASCII path  
} else if (token > 64 && decoder) {
    return decoder.decode(src.subarray(position, position += length)); // Native TextDecoder
}
```

**vs SSCJ approach:**
- Always calls `buffer.toString('utf-8', offset, offset + len)` 
- No length-based optimization
- No fast ASCII path

### 2. **Single-Function Decode Path**
```javascript
function read() {
    let token = src[position++];
    let majorType = token >> 5;
    switch (majorType) {
        case 0: return token;           // Integer - immediate return
        case 4: // Array - simple loop
            let array = new Array(token);
            for (let i = 0; i < token; i++) array[i] = read();
            return array;
    }
}
```

**vs SSCJ approach:**
- Multiple function calls: `_decodeValue()` → `_decodeArray()` → `_decodeValue()` 
- Type inference overhead
- Schema lookup overhead

### 3. **DataView for Number Parsing**
```javascript
// CBOR - direct binary reading
case 0x1a: // 32-bit float
    let value = dataView.getFloat32(position);
    position += 4;
    return value;
case 0x1b: // 64-bit float  
    let value = dataView.getFloat64(position);
    position += 8;
    return value;
```

**vs SSCJ approach:**
- `buffer.readDoubleBE(offset)` - similar but through Buffer API
- Varint decoding for integers (more overhead)

### 4. **Pre-allocated Arrays**
```javascript
// CBOR - pre-allocate exact size
let array = new Array(token);
for (let i = 0; i < token; i++) array[i] = read();
```

**vs SSCJ approach:**
- Uses `arr.map()` which creates intermediate arrays
- More function call overhead

## Potential SSCJ Optimizations

### High Impact:
1. **Fast String Paths**: Add ASCII-only fast paths for short strings
2. **Reduce Function Calls**: Inline common decode paths 
3. **DataView Usage**: Use DataView for number parsing
4. **Pre-allocated Arrays**: Avoid intermediate array creation

### Medium Impact:
1. **Switch-based Decoding**: Single decode function with type switches
2. **String Table Optimization**: Use arrays instead of Maps for lookups
3. **Bulk Number Processing**: Optimize varint decoding

### Lower Impact (Fundamental Design):
1. **Schema Overhead**: Inherent to SSCJ's design, necessary for compression
2. **Type Inference**: Required for mixed arrays, fundamental to format

## Analysis Summary

CBOR-X's performance comes from:
- **Simplicity**: Direct wire format → values, no schemas
- **Optimization**: Length-based string handling, DataView usage
- **Minimal Overhead**: Single function, minimal calls

SSCJ's trade-offs:
- **Better Compression**: Schema reuse, string backreferences (19% smaller than CBOR)
- **Performance Cost**: Schema lookups, type inference, function call overhead  
- **Remaining Gap**: ~18% slower, but significantly better compression

The performance gap is primarily due to CBOR's simpler format allowing more direct decoding paths, while SSCJ's complexity (schemas, type inference) provides compression benefits at the cost of decode speed.