package main

import (
	"encoding/json"
	"fmt"
	"testing"
)

// Test ESQL-like performance in Go
func BenchmarkESQLRows(b *testing.B) {
	sscj := NewSSCJ()
	
	// Create ESQL-like test data similar to JavaScript benchmark
	testData := map[string]interface{}{
		"values": make([]interface{}, 1000),
	}
	
	values := testData["values"].([]interface{})
	for i := 0; i < 1000; i++ {
		values[i] = []interface{}{
			fmt.Sprintf("2023-12-01T%02d:%02d:00.000Z", i%24, i%60),
			fmt.Sprintf("user_%d", i/20+1),
			[]string{"login", "logout", "view", "edit", "delete", "create"}[i%6],
			i*10 + 100,
			i%10 != 0, // 90% true
			float64(i) * 1.5,
			float64(i) * 0.8,
		}
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		encoded, _ := sscj.Encode(testData)
		sscj.Decode(encoded)
	}
}

func BenchmarkESQLRowsWithoutKnownTuples(b *testing.B) {
	sscj := NewSSCJ()
	
	// Create ESQL-like test data with longer arrays to bypass known tuples
	testData := map[string]interface{}{
		"values": make([]interface{}, 1000),
	}
	
	values := testData["values"].([]interface{})
	for i := 0; i < 1000; i++ {
		values[i] = []interface{}{
			fmt.Sprintf("2023-12-01T%02d:%02d:00.000Z", i%24, i%60),
			fmt.Sprintf("user_%d", i/20+1),
			[]string{"login", "logout", "view", "edit", "delete", "create"}[i%6],
			i*10 + 100,
			i%10 != 0,
			float64(i) * 1.5,
			float64(i) * 0.8,
			nil, nil, nil, nil, // Make it 11 elements to bypass known tuples
		}
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		encoded, _ := sscj.Encode(testData)
		sscj.Decode(encoded)
	}
}

func TestESQLPerformance(t *testing.T) {
	sscj := NewSSCJ()
	
	// Create test data
	testData := map[string]interface{}{
		"values": make([]interface{}, 100),
	}
	
	values := testData["values"].([]interface{})
	for i := 0; i < 100; i++ {
		values[i] = []interface{}{
			fmt.Sprintf("2023-12-01T%02d:%02d:00.000Z", i%24, i%60),
			fmt.Sprintf("user_%d", i/20+1),
			[]string{"login", "logout", "view"}[i%3],
			i*10 + 100, // Use int instead of int32
			i%10 != 0,
			float64(i) * 1.5,
			float64(i) * 0.8,
		}
	}
	
	// Test SSCJ
	encoded, err := sscj.Encode(testData)
	if err != nil {
		t.Fatalf("Encoding failed: %v", err)
	}
	
	decoded, err := sscj.Decode(encoded)
	if err != nil {
		t.Fatalf("Decoding failed: %v", err)
	}
	
	fmt.Printf("SSCJ Results:\n")
	fmt.Printf("  Encoded size: %d bytes\n", len(encoded))
	fmt.Printf("  Known tuples: %d\n", len(sscj.knownTuples))
	
	// Test JSON for comparison
	jsonData, _ := json.Marshal(testData)
	fmt.Printf("JSON size: %d bytes\n", len(jsonData))
	fmt.Printf("Compression ratio: %.1f%%\n", float64(len(encoded))/float64(len(jsonData))*100)
	
	// Verify decoding worked
	decodedMap := decoded.(map[string]interface{})
	decodedValues := decodedMap["values"].([]interface{})
	fmt.Printf("Decoded %d rows successfully\n", len(decodedValues))
}