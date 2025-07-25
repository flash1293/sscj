package sscj

import (
	"encoding/json"
	"fmt"
	"testing"
)

// The data structure for our benchmark.
type BenchmarkRecord struct {
	ID       int32   `json:"id"`
	Name     string  `json:"name"`
	Email    string  `json:"email"`
	Score    float64 `json:"score"`
	IsActive bool    `json:"isActive"`
}

// Generates a slice of test data.
func generateTestData(count int) []BenchmarkRecord {
	records := make([]BenchmarkRecord, count)
	for i := 0; i < count; i++ {
		records[i] = BenchmarkRecord{
			ID:       int32(i + 1000),
			Name:     fmt.Sprintf("User Name %d", i),
			Email:    fmt.Sprintf("user.%d@example.com", i),
			Score:    float64(i) * 1.5,
			IsActive: i%2 == 0,
		}
	}
	return records
}

// Converts a slice of structs to a generic interface required by our SSCJ implementation.
func toInterfaceSlice(records []BenchmarkRecord) []interface{} {
	interfaceSlice := make([]interface{}, len(records))
	for i, r := range records {
		interfaceSlice[i] = map[string]interface{}{
			"id":       r.ID,
			"name":     r.Name,
			"email":    r.Email,
			"score":    r.Score,
			"isActive": r.IsActive,
		}
	}
	return interfaceSlice
}

const dataSize = 1000

var testDataStructs = generateTestData(dataSize)
var testDataInterfaces = toInterfaceSlice(testDataStructs)

// --- JSON Benchmark ---

func BenchmarkJSON_Roundtrip(b *testing.B) {
	var payload []byte
	var err error

	b.ReportAllocs()
	b.ResetTimer()

	for i := 0; i < b.N; i++ {
		// 1. Encode (Client)
		payload, err = json.Marshal(testDataStructs)
		if err != nil {
			b.Fatalf("JSON marshal failed: %v", err)
		}

		// 2. Decode (Server)
		var decodedData []BenchmarkRecord
		err = json.Unmarshal(payload, &decodedData)
		if err != nil {
			b.Fatalf("JSON unmarshal failed: %v", err)
		}
	}

	b.SetBytes(int64(len(payload)))
	b.ReportMetric(float64(len(payload))/1024, "size(KB)")
}

// --- SSCJ Benchmark ---

func BenchmarkSSCJ_Roundtrip(b *testing.B) {
	var firstPayload []byte
	var subsequentPayload []byte
	var err error

	// Simulate a client and server with their own stateful codecs for a "session"
	clientCodec := New()
	serverCodec := New()

	// ---- 1. First Request (Establish Schema) ----
	firstPayload, err = clientCodec.Encode(testDataInterfaces)
	if err != nil {
		b.Fatalf("SSCJ first encode failed: %v", err)
	}
	_, err = serverCodec.Decode(firstPayload)
	if err != nil {
		b.Fatalf("SSCJ first decode failed: %v", err)
	}

	// ---- 2. Subsequent Request (Benchmark this part) ----
	subsequentPayload, err = clientCodec.Encode(testDataInterfaces)
	if err != nil {
		b.Fatalf("SSCJ subsequent encode failed: %v", err)
	}

	b.ReportAllocs()
	b.ResetTimer()

	for i := 0; i < b.N; i++ {
		// 1. Encode (Client) - Schema is already known
		payload, err := clientCodec.Encode(testDataInterfaces)
		if err != nil {
			b.Fatalf("SSCJ encode failed: %v", err)
		}

		// 2. Decode (Server) - Schema is already known
		_, err = serverCodec.Decode(payload)
		if err != nil {
			b.Fatalf("SSCJ decode failed: %v", err)
		}
	}

	b.SetBytes(int64(len(subsequentPayload)))
	b.ReportMetric(float64(len(subsequentPayload))/1024, "size(KB)")

	// Add a final report to show the size difference
	b.Logf("\nPayload Size Comparison:\n"+
		"  JSON First Request: %.2f KB\n"+
		"  SSCJ First Request: %.2f KB (with schema)\n"+
		"  SSCJ Next Request:  %.2f KB (schema cached)\n",
		float64(getJsonSize())/1024,
		float64(len(firstPayload))/1024,
		float64(len(subsequentPayload))/1024,
	)
}

func getJsonSize() int {
	p, _ := json.Marshal(testDataStructs)
	return len(p)
}
