package main

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// RoundTripResult represents round-trip performance measurement results
type RoundTripResult struct {
	Format            string        `json:"format"`
	Scenario          string        `json:"scenario"`
	Operations        int           `json:"operations"`
	TotalTime         time.Duration `json:"total_time"`
	AvgTime           time.Duration `json:"avg_time"`
	MinTime           time.Duration `json:"min_time"`
	MaxTime           time.Duration `json:"max_time"`
	P95Time           time.Duration `json:"p95_time"`
	P99Time           time.Duration `json:"p99_time"`
	OpsPerSec         float64       `json:"ops_per_sec"`
	EncodeOpsPerSec   float64       `json:"encode_ops_per_sec"`
	DecodeOpsPerSec   float64       `json:"decode_ops_per_sec"`
	PayloadSize       int           `json:"payload_size"`
	MemoryUsed        int64         `json:"memory_used"`
	CompressionRatio  float64       `json:"compression_ratio"`
}

// measureRoundTripPerformance measures encoding + decoding performance for a given format
func measureRoundTripPerformance(formatName, scenario string, data interface{}, iterations int) *RoundTripResult {
	var times []time.Duration
	var encodeTimes []time.Duration
	var decodeTimes []time.Duration
	var totalMemory int64
	
	// Prepare encode/decode functions
	var encodeFunc func(interface{}) ([]byte, error)
	var decodeFunc func([]byte) (interface{}, error)
	
	switch formatName {
	case "JSON":
		encodeFunc = func(data interface{}) ([]byte, error) {
			return json.Marshal(data)
		}
		decodeFunc = func(data []byte) (interface{}, error) {
			var result interface{}
			err := json.Unmarshal(data, &result)
			return result, err
		}
	case "SSCJ":
		encodeFunc = func(data interface{}) ([]byte, error) {
			sscj := NewSSCJ()
			return sscj.Encode(data.(map[string]interface{}))
		}
		decodeFunc = func(data []byte) (interface{}, error) {
			sscj := NewSSCJ()
			return sscj.Decode(data)
		}
	case "SSCJ-Reuse":
		sscj := NewSSCJ()
		encodeFunc = func(data interface{}) ([]byte, error) {
			return sscj.Encode(data.(map[string]interface{}))
		}
		decodeFunc = func(data []byte) (interface{}, error) {
			return sscj.Decode(data)
		}
	default:
		panic(fmt.Sprintf("unknown format: %s", formatName))
	}
	
	// Get a sample encoding for payload size calculation
	sampleEncoded, err := encodeFunc(data)
	if err != nil {
		panic(fmt.Sprintf("sample encoding failed: %v", err))
	}
	payloadSize := len(sampleEncoded)
	
	// Get JSON size for compression ratio
	jsonData, _ := json.Marshal(data)
	compressionRatio := float64(payloadSize) / float64(len(jsonData))
	
	// Warm up
	for i := 0; i < 10; i++ {
		encoded, err := encodeFunc(data)
		if err != nil {
			panic(fmt.Sprintf("warmup encode failed: %v", err))
		}
		_, err = decodeFunc(encoded)
		if err != nil {
			panic(fmt.Sprintf("warmup decode failed: %v", err))
		}
	}
	
	// Force garbage collection
	runtime.GC()
	
	// Measure round-trip performance
	for i := 0; i < iterations; i++ {
		memBefore := getMemUsage()
		
		// Full round-trip timing
		roundTripStart := time.Now()
		
		// Encode
		encodeStart := time.Now()
		encoded, err := encodeFunc(data)
		if err != nil {
			panic(fmt.Sprintf("encode failed: %v", err))
		}
		encodeElapsed := time.Since(encodeStart)
		
		// Decode
		decodeStart := time.Now()
		decoded, err := decodeFunc(encoded)
		if err != nil {
			panic(fmt.Sprintf("decode failed: %v", err))
		}
		decodeElapsed := time.Since(decodeStart)
		
		roundTripElapsed := time.Since(roundTripStart)
		
		// Validate that decoded data matches original (first iteration only)
		if i == 0 {
			if !validateRoundTripData(data, decoded, formatName) {
				panic(fmt.Sprintf("round-trip validation failed for format %s", formatName))
			}
		}
		
		memAfter := getMemUsage()
		
		times = append(times, roundTripElapsed)
		encodeTimes = append(encodeTimes, encodeElapsed)
		decodeTimes = append(decodeTimes, decodeElapsed)
		totalMemory += memAfter - memBefore
	}
	
	// Calculate statistics
	totalTime := time.Duration(0)
	minTime := times[0]
	maxTime := times[0]
	
	for _, t := range times {
		totalTime += t
		if t < minTime {
			minTime = t
		}
		if t > maxTime {
			maxTime = t
		}
	}
	
	// Sort for percentiles
	sortedTimes := make([]time.Duration, len(times))
	copy(sortedTimes, times)
	
	// Simple insertion sort
	for i := 1; i < len(sortedTimes); i++ {
		key := sortedTimes[i]
		j := i - 1
		for j >= 0 && sortedTimes[j] > key {
			sortedTimes[j+1] = sortedTimes[j]
			j--
		}
		sortedTimes[j+1] = key
	}
	
	avgTime := totalTime / time.Duration(len(times))
	p95Time := sortedTimes[int(float64(len(sortedTimes))*0.95)]
	p99Time := sortedTimes[int(float64(len(sortedTimes))*0.99)]
	opsPerSec := float64(len(times)) / totalTime.Seconds()
	
	// Calculate encode/decode ops per second
	totalEncodeTime := time.Duration(0)
	totalDecodeTime := time.Duration(0)
	for i := 0; i < len(encodeTimes); i++ {
		totalEncodeTime += encodeTimes[i]
		totalDecodeTime += decodeTimes[i]
	}
	encodeOpsPerSec := float64(len(encodeTimes)) / totalEncodeTime.Seconds()
	decodeOpsPerSec := float64(len(decodeTimes)) / totalDecodeTime.Seconds()
	
	return &RoundTripResult{
		Format:           formatName,
		Scenario:         scenario,
		Operations:       len(times),
		TotalTime:        totalTime,
		AvgTime:          avgTime,
		MinTime:          minTime,
		MaxTime:          maxTime,
		P95Time:          p95Time,
		P99Time:          p99Time,
		OpsPerSec:        opsPerSec,
		EncodeOpsPerSec:  encodeOpsPerSec,
		DecodeOpsPerSec:  decodeOpsPerSec,
		PayloadSize:      payloadSize,
		MemoryUsed:       totalMemory / int64(len(times)),
		CompressionRatio: compressionRatio,
	}
}

// validateRoundTripData checks if round-trip data matches original data
func validateRoundTripData(original, decoded interface{}, formatName string) bool {
	// Convert both to JSON for comparison to handle type differences
	originalJSON, err1 := json.Marshal(original)
	decodedJSON, err2 := json.Marshal(decoded)
	
	if err1 != nil || err2 != nil {
		fmt.Printf("JSON marshal failed during round-trip validation: %v, %v\n", err1, err2)
		return false
	}
	
	// Parse both back to normalize types
	var originalData, decodedData interface{}
	err1 = json.Unmarshal(originalJSON, &originalData)
	err2 = json.Unmarshal(decodedJSON, &decodedData)
	
	if err1 != nil || err2 != nil {
		fmt.Printf("JSON unmarshal failed during round-trip validation: %v, %v\n", err1, err2)
		return false
	}
	
	// Use deep comparison
	return roundTripDeepEqual(originalData, decodedData)
}

// roundTripDeepEqual performs deep comparison of two interfaces for round-trip validation
func roundTripDeepEqual(a, b interface{}) bool {
	aJSON, _ := json.Marshal(a)
	bJSON, _ := json.Marshal(b)
	return string(aJSON) == string(bJSON)
}

// generateRoundTripData creates test data for round-trip benchmarks
func generateRoundTripData() *ElasticsearchData {
	rand.Seed(42) // Fixed seed for reproducible results
	
	data := &ElasticsearchData{}
	
	// 1. Discover: 500 documents with _source and fields
	hits := make([]interface{}, 500)
	for i := 0; i < 500; i++ {
		hits[i] = map[string]interface{}{
			"_index": "logs-2023.12",
			"_type":  "_doc",
			"_id":    fmt.Sprintf("doc_%d", i+1),
			"_score": 1.0 - (float64(i) * 0.001),
			"_source": map[string]interface{}{
				"@timestamp": time.Now().Add(-time.Duration(i) * time.Hour).Format(time.RFC3339),
				"message":    fmt.Sprintf("This is log message %d with some detailed content", i+1),
				"level":      []string{"INFO", "WARN", "ERROR", "DEBUG"}[i%4],
				"service": map[string]interface{}{
					"name":        []string{"web-server", "auth-service", "database", "cache"}[i%4],
					"version":     "1.2.3",
					"environment": []string{"production", "staging", "development"}[i%3],
				},
				"user": map[string]interface{}{
					"id":    fmt.Sprintf("user_%d", i/10+1),
					"email": fmt.Sprintf("user%d@example.com", i%100),
					"ip":    fmt.Sprintf("192.168.%d.%d", i%255, (i*7)%255),
				},
				"request": map[string]interface{}{
					"method":      []string{"GET", "POST", "PUT", "DELETE"}[i%4],
					"url":         fmt.Sprintf("/api/v1/endpoint_%d", i%20),
					"duration":    rand.Float64() * 1000,
					"status_code": []int{200, 201, 400, 404, 500}[i%5],
				},
			},
		}
	}
	
	data.Discover = map[string]interface{}{
		"took":      45,
		"timed_out": false,
		"_shards":   map[string]interface{}{"total": 5, "successful": 5, "skipped": 0, "failed": 0},
		"hits": map[string]interface{}{
			"total":     map[string]interface{}{"value": 10000, "relation": "gte"},
			"max_score": 1.0,
			"hits":      hits,
		},
	}
	
	// 2. Agg Visualization: 100 time buckets × 20 terms buckets
	timeBuckets := make([]interface{}, 100)
	for i := 0; i < 100; i++ {
		timestamp := time.Now().Add(-time.Duration(99-i) * time.Hour)
		
		termsBuckets := make([]interface{}, 20)
		for j := 0; j < 20; j++ {
			termsBuckets[j] = map[string]interface{}{
				"key":       fmt.Sprintf("term_%d_bucket_%d", j+1, i),
				"doc_count": rand.Intn(100) + 10,
				"avg_metric": map[string]interface{}{
					"value": rand.Float64() * 1000,
				},
			}
		}
		
		timeBuckets[i] = map[string]interface{}{
			"key_as_string": timestamp.Format(time.RFC3339),
			"key":           timestamp.Unix() * 1000,
			"doc_count":     rand.Intn(1000) + 100,
			"terms_agg": map[string]interface{}{
				"doc_count_error_upper_bound": 0,
				"sum_other_doc_count":         45,
				"buckets":                     termsBuckets,
			},
		}
	}
	
	data.AggVisualization = map[string]interface{}{
		"took":      123,
		"timed_out": false,
		"_shards":   map[string]interface{}{"total": 5, "successful": 5, "skipped": 0, "failed": 0},
		"hits":      map[string]interface{}{"total": map[string]interface{}{"value": 50000, "relation": "eq"}, "max_score": nil, "hits": []interface{}{}},
		"aggregations": map[string]interface{}{
			"time_buckets": map[string]interface{}{
				"buckets": timeBuckets,
			},
		},
	}
	
	// 3. ESQL: 3000 rows × 7 columns (including floating point columns)
	esqlValues := make([]interface{}, 3000)
	for i := 0; i < 3000; i++ {
		esqlValues[i] = []interface{}{
			time.Now().Add(-time.Duration(i) * time.Minute).Format(time.RFC3339),
			fmt.Sprintf("user_%d", i/20+1),
			[]string{"login", "logout", "view", "edit", "delete", "create"}[i%6],
			rand.Intn(5000) + 10,
			rand.Float64() > 0.1, // 90% success rate
			rand.Float64() * 1000.0, // response_time floating point
			rand.Float64() * 100.0,  // cpu_usage floating point
		}
	}
	
	data.ESQL = map[string]interface{}{
		"columns": []interface{}{
			map[string]interface{}{"name": "timestamp", "type": "datetime"},
			map[string]interface{}{"name": "user_id", "type": "keyword"},
			map[string]interface{}{"name": "action", "type": "keyword"},
			map[string]interface{}{"name": "duration_ms", "type": "long"},
			map[string]interface{}{"name": "success", "type": "boolean"},
			map[string]interface{}{"name": "response_time", "type": "double"},
			map[string]interface{}{"name": "cpu_usage", "type": "double"},
		},
		"values":           esqlValues,
		"response_time_ms": 234,
		"took":             234,
	}
	
	return data
}

// ElasticsearchData represents test datasets mimicking Elasticsearch responses
type ElasticsearchData struct {
	Discover        map[string]interface{} `json:"discover"`
	AggVisualization map[string]interface{} `json:"aggVisualization"`
	ESQL            map[string]interface{} `json:"esql"`
}

// RunRoundTripBenchmarks runs comprehensive round-trip benchmarks
func RunRoundTripBenchmarks() []*RoundTripResult {
	fmt.Println("🔄 Go SSCJ vs JSON Round-Trip Benchmark")
	fmt.Println("======================================")
	fmt.Println("Testing encode + decode performance for complete serialization cycle")
	fmt.Println()
	
	// Generate test data
	esData := generateRoundTripData()
	
	scenarios := []struct {
		name string
		data interface{}
		iterations int
	}{
		{"Discover", esData.Discover, 100},
		{"AggVisualization", esData.AggVisualization, 200},
		{"ESQL", esData.ESQL, 50},
	}
	
	formats := []string{"JSON", "SSCJ", "SSCJ-Reuse"}
	
	var results []*RoundTripResult
	
	for _, scenario := range scenarios {
		fmt.Printf("🔄 Testing %s round-trip scenario...\n", scenario.name)
		
		for _, format := range formats {
			fmt.Printf("  Benchmarking %s...", format)
			result := measureRoundTripPerformance(format, scenario.name, scenario.data, scenario.iterations)
			results = append(results, result)
			
			fmt.Printf(" %.0f round-trip ops/sec, %s payload\n", 
				result.OpsPerSec, 
				formatBytes(result.PayloadSize))
		}
	}
	
	return results
}

// PrintRoundTripResults prints formatted round-trip benchmark results
func PrintRoundTripResults(results []*RoundTripResult) {
	fmt.Println("\n\n📈 ROUND-TRIP BENCHMARK RESULTS")
	fmt.Println("===============================")
	
	// Group by scenario
	scenarios := make(map[string][]*RoundTripResult)
	for _, result := range results {
		scenarios[result.Scenario] = append(scenarios[result.Scenario], result)
	}
	
	// Print round-trip performance comparison
	fmt.Println("\n🔄 Round-Trip Performance (encode + decode ops/sec):")
	fmt.Printf("%-15s %-12s %-12s %-12s\n", "Format", "Discover", "AggViz", "ESQL")
	fmt.Println(strings.Repeat("-", 55))
	
	for _, format := range []string{"JSON", "SSCJ", "SSCJ-Reuse"} {
		fmt.Printf("%-15s ", format)
		for _, scenario := range []string{"Discover", "AggVisualization", "ESQL"} {
			for _, result := range results {
				if result.Format == format && result.Scenario == scenario {
					fmt.Printf("%-12s ", formatNumber(int64(result.OpsPerSec)))
					break
				}
			}
		}
		fmt.Println()
	}
	
	// Print encode vs decode breakdown
	fmt.Println("\n⚡ Encode vs Decode Performance Breakdown:")
	for scenario, scenarioResults := range scenarios {
		fmt.Printf("\n--- %s ---\n", scenario)
		fmt.Printf("%-15s %-12s %-12s %-12s\n", 
			"Format", "Encode/sec", "Decode/sec", "RoundTrip/sec")
		fmt.Println(strings.Repeat("-", 55))
		
		for _, result := range scenarioResults {
			fmt.Printf("%-15s %-12s %-12s %-12s\n",
				result.Format,
				formatNumber(int64(result.EncodeOpsPerSec)),
				formatNumber(int64(result.DecodeOpsPerSec)),
				formatNumber(int64(result.OpsPerSec)),
			)
		}
	}
	
	// Detailed performance analysis
	fmt.Println("\n📋 Detailed Round-Trip Metrics:")
	for scenario, scenarioResults := range scenarios {
		fmt.Printf("\n--- %s ---\n", scenario)
		fmt.Printf("%-15s %-10s %-10s %-10s %-12s %-10s\n", 
			"Format", "Avg(ms)", "P95(ms)", "P99(ms)", "Ops/sec", "Mem(KB)")
		fmt.Println(strings.Repeat("-", 70))
		
		for _, result := range scenarioResults {
			fmt.Printf("%-15s %-10.2f %-10.2f %-10.2f %-12s %-10.1f\n",
				result.Format,
				float64(result.AvgTime.Nanoseconds())/1e6,
				float64(result.P95Time.Nanoseconds())/1e6,
				float64(result.P99Time.Nanoseconds())/1e6,
				formatNumber(int64(result.OpsPerSec)),
				float64(result.MemoryUsed)/1024,
			)
		}
	}
	
	// Performance vs JSON comparison
	fmt.Println("\n🎯 Round-Trip Performance vs JSON:")
	for scenario, scenarioResults := range scenarios {
		var jsonResult *RoundTripResult
		for _, result := range scenarioResults {
			if result.Format == "JSON" {
				jsonResult = result
				break
			}
		}
		
		if jsonResult == nil {
			continue
		}
		
		fmt.Printf("\n%s:\n", scenario)
		for _, result := range scenarioResults {
			if result.Format != "JSON" {
				ratio := result.OpsPerSec / jsonResult.OpsPerSec
				if ratio > 1.0 {
					fmt.Printf("  %s: %.1f%% FASTER than JSON\n", result.Format, (ratio-1)*100)
				} else {
					fmt.Printf("  %s: %.1f%% of JSON performance\n", result.Format, ratio*100)
				}
			}
		}
	}
}

// getMemUsage returns current memory usage in bytes
func getMemUsage() int64 {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return int64(m.Alloc)
}

// formatNumber formats a number with thousand separators
func formatNumber(n int64) string {
	s := strconv.FormatInt(n, 10)
	if len(s) <= 3 {
		return s
	}
	
	var result string
	for i, digit := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			result += ","
		}
		result += string(digit)
	}
	return result
}

// formatBytes formats bytes with appropriate unit
func formatBytes(bytes int) string {
	if bytes < 1024 {
		return fmt.Sprintf("%dB", bytes)
	}
	if bytes < 1024*1024 {
		return fmt.Sprintf("%.1fKB", float64(bytes)/1024)
	}
	return fmt.Sprintf("%.1fMB", float64(bytes)/1024/1024)
}

// main executes the Go round-trip benchmarks
func main() {
	// Run round-trip benchmarks
	results := RunRoundTripBenchmarks()
	
	// Print results
	PrintRoundTripResults(results)
	
	fmt.Println("\n✅ Round-trip benchmark complete!")
	fmt.Println("📊 Results show complete serialization cycle performance")
}