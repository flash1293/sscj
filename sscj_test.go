package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"testing"
)

// Helper function for encode/decode test cycle
func runTest(t *testing.T, description string, data map[string]interface{}) {
	t.Run(description, func(t *testing.T) {
		sscj := NewSSCJ()
		
		encoded, err := sscj.Encode(data)
		if err != nil {
			t.Fatalf("Encoding failed: %v", err)
		}
		
		decoded, err := sscj.Decode(encoded)
		if err != nil {
			t.Fatalf("Decoding failed: %v", err)
		}
		
		decodedMap := decoded.(map[string]interface{})
		
		if !deepEqual(decodedMap, data) {
			t.Errorf("Decoded data doesn't match original.\nExpected: %+v\nGot: %+v", data, decodedMap)
		}
	})
}

// deepEqual performs deep comparison of maps and arrays
func deepEqual(a, b interface{}) bool {
	return reflect.DeepEqual(a, b)
}

// Test basic functionality
func TestBasicCases(t *testing.T) {
	runTest(t, "simple object", map[string]interface{}{
		"name": "Alice",
		"age":  30,
	})
	
	runTest(t, "object with various primitive types", map[string]interface{}{
		"name":      "Bob",
		"age":       45,
		"height":    1.85,
		"isStudent": false,
		"courses":   nil,
		"score":     -100,
	})
}

// Test edge cases
func TestEdgeCases(t *testing.T) {
	runTest(t, "empty object", map[string]interface{}{})
	
	runTest(t, "object with empty string", map[string]interface{}{
		"key": "",
	})
	
	runTest(t, "object with zero values", map[string]interface{}{
		"int":   0,
		"float": 0.0,
	})
	
	runTest(t, "strings with special characters", map[string]interface{}{
		"text": "こんにちは, world! 🚀",
	})
}

// Test nested structures
func TestNestedStructures(t *testing.T) {
	runTest(t, "deeply nested object", map[string]interface{}{
		"level1": map[string]interface{}{
			"level2": map[string]interface{}{
				"level3": map[string]interface{}{
					"message": "Deeply nested",
				},
			},
			"anotherKey": true,
		},
	})
}

// Test arrays
func TestArrays(t *testing.T) {
	runTest(t, "empty array", map[string]interface{}{
		"data": []interface{}{},
	})
	
	runTest(t, "homogeneous array of integers", map[string]interface{}{
		"scores": []interface{}{10, 20, 30, -5},
	})
	
	runTest(t, "homogeneous array of strings", map[string]interface{}{
		"tags": []interface{}{"a", "b", "c"},
	})
	
	runTest(t, "mixed-type array", map[string]interface{}{
		"data": []interface{}{10, "hello", true, nil, 12.5},
	})
	
	runTest(t, "array containing an empty object", map[string]interface{}{
		"data": []interface{}{map[string]interface{}{}},
	})
	
	runTest(t, "array of objects with the same schema", map[string]interface{}{
		"users": []interface{}{
			map[string]interface{}{"id": 1, "name": "Alice"},
			map[string]interface{}{"id": 2, "name": "Bob"},
		},
	})
}

// Test schema handling
func TestSchemaHandling(t *testing.T) {
	t.Run("objects with same schema but different key order", func(t *testing.T) {
		sscj := NewSSCJ()
		
		obj1 := map[string]interface{}{"name": "Charlie", "age": 25}
		obj2 := map[string]interface{}{"age": 25, "name": "Charlie"}
		
		encoded1, err := sscj.Encode(obj1)
		if err != nil {
			t.Fatalf("Encoding obj1 failed: %v", err)
		}
		
		decoded1, err := sscj.Decode(encoded1)
		if err != nil {
			t.Fatalf("Decoding obj1 failed: %v", err)
		}
		
		if !deepEqual(decoded1.(map[string]interface{}), obj1) {
			t.Errorf("obj1 decode mismatch")
		}
		
		// Second object should use the same schema
		encoded2, err := sscj.Encode(obj2)
		if err != nil {
			t.Fatalf("Encoding obj2 failed: %v", err)
		}
		
		decoded2, err := sscj.Decode(encoded2)
		if err != nil {
			t.Fatalf("Decoding obj2 failed: %v", err)
		}
		
		if !deepEqual(decoded2.(map[string]interface{}), obj2) {
			t.Errorf("obj2 decode mismatch")
		}
		
		// Verify only one schema was created
		if len(sscj.schemas) != 1 {
			t.Errorf("Expected 1 schema, got %d", len(sscj.schemas))
		}
	})
}

// Test large data structures
func TestLargeObjects(t *testing.T) {
	// Create a large object similar to Elasticsearch response
	hits := make([]interface{}, 100)
	for i := 0; i < 100; i++ {
		hits[i] = map[string]interface{}{
			"_id": fmt.Sprintf("doc_%d", i),
			"_source": map[string]interface{}{
				"id":   i,
				"name": fmt.Sprintf("Document %d", i),
				"data": []interface{}{fmt.Sprintf("item_%d", i%10)},
			},
		}
	}
	
	largeObject := map[string]interface{}{
		"hits": map[string]interface{}{
			"hits": hits,
		},
	}
	
	runTest(t, "large object with repeated structure", largeObject)
}

// Test null and undefined handling
func TestNullHandling(t *testing.T) {
	testData := map[string]interface{}{
		"null_value": nil,
		"nested_null": map[string]interface{}{
			"inner_null": nil,
		},
		"array_with_nulls": []interface{}{1, nil, "test", nil},
	}
	
	runTest(t, "null values", testData)
}

// Test numeric edge cases
func TestNumericEdgeCases(t *testing.T) {
	testData := map[string]interface{}{
		"zero":              0,
		"negative":          -1,
		"max_int32":         2147483647,
		"min_int32":         -2147483648,
		"float_positive":    1.23456789,
		"float_negative":    -1.23456789,
		"float_zero":        0.0,
		"float_precision":   1.7976931348623157e+308, // Close to max float64
	}
	
	runTest(t, "numeric edge cases", testData)
}

// Test floating point arrays (ESQL scenario)
func TestFloatingPointArrays(t *testing.T) {
	testData := map[string]interface{}{
		"mixed_array_with_floats": []interface{}{
			"timestamp_1",
			"user_1", 
			"login",
			1234,
			true,
			123.456,  // response_time float
			78.9,     // cpu_usage float
		},
		"homogeneous_float_array": []interface{}{
			123.456, 789.012, 345.678, 901.234,
		},
		"esql_like_data": map[string]interface{}{
			"columns": []interface{}{
				map[string]interface{}{"name": "timestamp", "type": "datetime"},
				map[string]interface{}{"name": "user_id", "type": "keyword"},
				map[string]interface{}{"name": "action", "type": "keyword"},
				map[string]interface{}{"name": "duration_ms", "type": "long"},
				map[string]interface{}{"name": "success", "type": "boolean"},
				map[string]interface{}{"name": "response_time", "type": "double"},
				map[string]interface{}{"name": "cpu_usage", "type": "double"},
			},
			"values": []interface{}{
				[]interface{}{"2023-01-01T00:00:00Z", "user_1", "login", 1234, true, 123.456, 78.9},
				[]interface{}{"2023-01-01T00:01:00Z", "user_2", "logout", 567, false, 456.789, 23.4},
				[]interface{}{"2023-01-01T00:02:00Z", "user_3", "view", 890, true, 789.012, 56.7},
			},
		},
	}
	
	runTest(t, "floating point arrays", testData)
}

// Benchmark tests for performance comparison
func BenchmarkSSCJEncode(b *testing.B) {
	sscj := NewSSCJ()
	testData := map[string]interface{}{
		"id":      12345,
		"name":    "John Doe",
		"email":   "john.doe@example.com",
		"active":  true,
		"balance": 1234.56,
		"tags":    []interface{}{"admin", "editor", "viewer"},
		"profile": map[string]interface{}{
			"age":     30,
			"country": "US",
		},
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := sscj.Encode(testData)
		if err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkSSCJDecode(b *testing.B) {
	sscj := NewSSCJ()
	testData := map[string]interface{}{
		"id":      12345,
		"name":    "John Doe",
		"email":   "john.doe@example.com",
		"active":  true,
		"balance": 1234.56,
		"tags":    []interface{}{"admin", "editor", "viewer"},
		"profile": map[string]interface{}{
			"age":     30,
			"country": "US",
		},
	}
	
	encoded, err := sscj.Encode(testData)
	if err != nil {
		b.Fatal(err)
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := sscj.Decode(encoded)
		if err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkJSONEncode(b *testing.B) {
	testData := map[string]interface{}{
		"id":      12345,
		"name":    "John Doe",
		"email":   "john.doe@example.com",
		"active":  true,
		"balance": 1234.56,
		"tags":    []interface{}{"admin", "editor", "viewer"},
		"profile": map[string]interface{}{
			"age":     30,
			"country": "US",
		},
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_, err := json.Marshal(testData)
		if err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkJSONDecode(b *testing.B) {
	testData := map[string]interface{}{
		"id":      12345,
		"name":    "John Doe",
		"email":   "john.doe@example.com",
		"active":  true,
		"balance": 1234.56,
		"tags":    []interface{}{"admin", "editor", "viewer"},
		"profile": map[string]interface{}{
			"age":     30,
			"country": "US",
		},
	}
	
	jsonData, err := json.Marshal(testData)
	if err != nil {
		b.Fatal(err)
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		var result map[string]interface{}
		err := json.Unmarshal(jsonData, &result)
		if err != nil {
			b.Fatal(err)
		}
	}
}