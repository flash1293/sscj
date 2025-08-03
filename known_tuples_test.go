package main

import (
	"encoding/json"
	"fmt"
	"testing"
)

func TestKnownTuples(t *testing.T) {
	// Test that small arrays use known tuples optimization
	sscj := NewSSCJ()
	
	testData := map[string]interface{}{
		"coordinates": []interface{}{42.3601, -71.0589}, // Boston coordinates
		"metadata": []interface{}{"user123", "active", true},
	}
	
	encoded, err := sscj.Encode(testData)
	if err != nil {
		t.Fatalf("Encoding failed: %v", err)
	}
	
	decoded, err := sscj.Decode(encoded)
	if err != nil {
		t.Fatalf("Decoding failed: %v", err)
	}
	
	decodedMap := decoded.(map[string]interface{})
	
	// Verify coordinates
	coords := decodedMap["coordinates"].([]interface{})
	if len(coords) != 2 {
		t.Errorf("Expected 2 coordinates, got %d", len(coords))
	}
	
	// Verify metadata  
	metadata := decodedMap["metadata"].([]interface{})
	if len(metadata) != 3 {
		t.Errorf("Expected 3 metadata items, got %d", len(metadata))
	}
	
	fmt.Printf("Known tuples created: %d\n", len(sscj.knownTuples))
	fmt.Printf("Encoded size: %d bytes\n", len(encoded))
	
	// Also test JSON for comparison
	jsonData, _ := json.Marshal(testData)
	fmt.Printf("JSON size: %d bytes (%.1f%% compression)\n", len(jsonData), 
		float64(len(encoded))/float64(len(jsonData))*100)
}

func BenchmarkKnownTuples(b *testing.B) {
	sscj := NewSSCJ()
	
	testData := map[string]interface{}{
		"coordinates": []interface{}{42.3601, -71.0589},
		"rgb": []interface{}{255, 128, 64},
		"metadata": []interface{}{"id", "timestamp", 123456, true},
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		encoded, _ := sscj.Encode(testData)
		sscj.Decode(encoded)
	}
}

func BenchmarkWithoutKnownTuples(b *testing.B) {
	// Simulate larger arrays that won't use known tuples
	sscj := NewSSCJ()
	
	testData := map[string]interface{}{
		"coordinates": []interface{}{1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, // 11 items > 10
		"rgb": []interface{}{255, 128, 64, 32, 16, 8, 4, 2, 1, 0, 100}, // 11 items > 10
	}
	
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		encoded, _ := sscj.Encode(testData)
		sscj.Decode(encoded)
	}
}