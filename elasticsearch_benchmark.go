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

// ElasticsearchData represents test datasets mimicking Elasticsearch responses
type ElasticsearchData struct {
	Discover        map[string]interface{} `json:"discover"`
	AggVisualization map[string]interface{} `json:"aggVisualization"`
	ESQL            map[string]interface{} `json:"esql"`
}

// GenerateElasticsearchData creates realistic Elasticsearch response data
func GenerateElasticsearchData() *ElasticsearchData {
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
				"metadata": map[string]interface{}{
					"trace_id":       randomString(32),
					"span_id":        randomString(16),
					"tags":           []interface{}{fmt.Sprintf("tag_%d", i%10), fmt.Sprintf("category_%d", i%5)},
					"custom_field_1": randomString(20),
					"custom_field_2": rand.Float64() * 1000,
					"custom_field_3": rand.Float64() > 0.5,
				},
			},
			"fields": map[string]interface{}{
				"@timestamp":          []interface{}{time.Now().Add(-time.Duration(i) * time.Hour).Format(time.RFC3339)},
				"service.name":        []interface{}{[]string{"web-server", "auth-service", "database", "cache"}[i%4]},
				"user.id":             []interface{}{fmt.Sprintf("user_%d", i/10+1)},
				"request.status_code": []interface{}{[]int{200, 201, 400, 404, 500}[i%5]},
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
				"max_metric": map[string]interface{}{
					"value": rand.Float64() * 2000,
				},
				"percentiles": map[string]interface{}{
					"values": map[string]interface{}{
						"50.0": rand.Float64() * 500,
						"95.0": rand.Float64() * 1500,
						"99.0": rand.Float64() * 1800,
					},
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

// randomString generates a random string of given length
func randomString(length int) string {
	const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	b := make([]byte, length)
	for i := range b {
		b[i] = charset[rand.Intn(len(charset))]
	}
	return string(b)
}

// BenchmarkResult represents performance measurement results
type BenchmarkResult struct {
	Format          string        `json:"format"`
	Scenario        string        `json:"scenario"`
	Operations      int           `json:"operations"`
	TotalTime       time.Duration `json:"total_time"`
	AvgTime         time.Duration `json:"avg_time"`
	MinTime         time.Duration `json:"min_time"`
	MaxTime         time.Duration `json:"max_time"`
	P95Time         time.Duration `json:"p95_time"`
	P99Time         time.Duration `json:"p99_time"`
	OpsPerSec       float64       `json:"ops_per_sec"`
	PayloadSize     int           `json:"payload_size"`
	MemoryUsed      int64         `json:"memory_used"`
	CompressionRatio float64      `json:"compression_ratio"`
}

// measureDecodePerformance measures decoding performance for a given format
func measureDecodePerformance(formatName, scenario string, data interface{}, iterations int) *BenchmarkResult {
	var times []time.Duration
	var totalMemory int64
	
	// Prepare encoded data
	var encoded []byte
	var payloadSize int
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
		// Prime with schema
		sscj.Encode(data.(map[string]interface{}))
		
		encodeFunc = func(data interface{}) ([]byte, error) {
			return sscj.Encode(data.(map[string]interface{}))
		}
		decodeFunc = func(data []byte) (interface{}, error) {
			return sscj.Decode(data)
		}
	default:
		panic(fmt.Sprintf("unknown format: %s", formatName))
	}
	
	// Encode once
	var err error
	encoded, err = encodeFunc(data)
	if err != nil {
		panic(fmt.Sprintf("encoding failed: %v", err))
	}
	payloadSize = len(encoded)
	
	// Get JSON size for compression ratio
	jsonData, _ := json.Marshal(data)
	compressionRatio := float64(payloadSize) / float64(len(jsonData))
	
	// Warm up
	for i := 0; i < 10; i++ {
		_, err := decodeFunc(encoded)
		if err != nil {
			panic(fmt.Sprintf("warmup decode failed: %v", err))
		}
	}
	
	// Force garbage collection
	runtime.GC()
	
	// Measure performance
	for i := 0; i < iterations; i++ {
		memBefore := getMemUsage()
		start := time.Now()
		
		decoded, err := decodeFunc(encoded)
		if err != nil {
			panic(fmt.Sprintf("decode failed: %v", err))
		}
		
		// Validate that decoded data matches original (first iteration only to avoid overhead)
		if i == 0 {
			if !validateDecodedData(data, decoded, formatName) {
				panic(fmt.Sprintf("decoded data doesn't match original for format %s", formatName))
			}
		}
		
		elapsed := time.Since(start)
		memAfter := getMemUsage()
		
		times = append(times, elapsed)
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
	
	return &BenchmarkResult{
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
		PayloadSize:      payloadSize,
		MemoryUsed:       totalMemory / int64(len(times)),
		CompressionRatio: compressionRatio,
	}
}

// getMemUsage returns current memory usage in bytes
func getMemUsage() int64 {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return int64(m.Alloc)
}

// validateDecodedData checks if decoded data matches original data
func validateDecodedData(original, decoded interface{}, formatName string) bool {
	// Convert both to JSON for comparison to handle type differences
	originalJSON, err1 := json.Marshal(original)
	decodedJSON, err2 := json.Marshal(decoded)
	
	if err1 != nil || err2 != nil {
		fmt.Printf("JSON marshal failed during validation: %v, %v\n", err1, err2)
		return false
	}
	
	// Parse both back to normalize types
	var originalData, decodedData interface{}
	err1 = json.Unmarshal(originalJSON, &originalData)
	err2 = json.Unmarshal(decodedJSON, &decodedData)
	
	if err1 != nil || err2 != nil {
		fmt.Printf("JSON unmarshal failed during validation: %v, %v\n", err1, err2)
		return false
	}
	
	// Use deep comparison
	isEqual := benchmarkDeepEqual(originalData, decodedData)
	if !isEqual {
		fmt.Printf("Validation failed for format %s\n", formatName)
		fmt.Printf("Original JSON length: %d\n", len(originalJSON))
		fmt.Printf("Decoded JSON length: %d\n", len(decodedJSON))
		if len(originalJSON) < 1000 && len(decodedJSON) < 1000 {
			fmt.Printf("Original: %s\n", string(originalJSON)[:min(500, len(originalJSON))])
			fmt.Printf("Decoded:  %s\n", string(decodedJSON)[:min(500, len(decodedJSON))])
		}
	}
	return isEqual
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// benchmarkDeepEqual performs deep comparison of two interfaces for benchmarking
func benchmarkDeepEqual(a, b interface{}) bool {
	aJSON, _ := json.Marshal(a)
	bJSON, _ := json.Marshal(b)
	return string(aJSON) == string(bJSON)
}

// RunElasticsearchBenchmarks runs comprehensive benchmarks
func RunElasticsearchBenchmarks() []*BenchmarkResult {
	fmt.Println("🚀 Go SSCJ vs JSON Elasticsearch Benchmark")
	fmt.Println("===========================================")
	
	// Generate test data
	esData := GenerateElasticsearchData()
	
	scenarios := []struct {
		name string
		data interface{}
		iterations int
	}{
		{"Discover", esData.Discover, 200},
		{"AggVisualization", esData.AggVisualization, 500},
		{"ESQL", esData.ESQL, 100},
	}
	
	formats := []string{"JSON", "SSCJ", "SSCJ-Reuse"}
	
	var results []*BenchmarkResult
	
	for _, scenario := range scenarios {
		fmt.Printf("\n📊 Testing %s scenario...\n", scenario.name)
		
		for _, format := range formats {
			fmt.Printf("  Benchmarking %s...", format)
			result := measureDecodePerformance(format, scenario.name, scenario.data, scenario.iterations)
			results = append(results, result)
			
			fmt.Printf(" %s ops/sec, %s payload\n", 
				formatNumber(int64(result.OpsPerSec)), 
				formatBytes(result.PayloadSize))
		}
	}
	
	return results
}

// PrintBenchmarkResults prints formatted benchmark results
func PrintBenchmarkResults(results []*BenchmarkResult) {
	fmt.Println("\n\n📈 BENCHMARK RESULTS SUMMARY")
	fmt.Println("============================")
	
	// Group by scenario
	scenarios := make(map[string][]*BenchmarkResult)
	for _, result := range results {
		scenarios[result.Scenario] = append(scenarios[result.Scenario], result)
	}
	
	// Print payload sizes
	fmt.Println("\n📦 Payload Sizes:")
	fmt.Printf("%-15s %-12s %-12s %-12s\n", "Format", "Discover", "AggViz", "ESQL")
	fmt.Println(strings.Repeat("-", 55))
	
	for _, format := range []string{"JSON", "SSCJ", "SSCJ-Reuse"} {
		fmt.Printf("%-15s ", format)
		for _, scenario := range []string{"Discover", "AggVisualization", "ESQL"} {
			for _, result := range results {
				if result.Format == format && result.Scenario == scenario {
					fmt.Printf("%-12s ", formatBytes(result.PayloadSize))
					break
				}
			}
		}
		fmt.Println()
	}
	
	// Print compression ratios
	fmt.Println("\n📈 Compression Ratios (vs JSON):")
	fmt.Printf("%-15s %-12s %-12s %-12s\n", "Format", "Discover", "AggViz", "ESQL")
	fmt.Println(strings.Repeat("-", 55))
	
	for _, format := range []string{"JSON", "SSCJ", "SSCJ-Reuse"} {
		fmt.Printf("%-15s ", format)
		for _, scenario := range []string{"Discover", "AggVisualization", "ESQL"} {
			for _, result := range results {
				if result.Format == format && result.Scenario == scenario {
					if format == "JSON" {
						fmt.Printf("%-12s ", "100%")
					} else {
						fmt.Printf("%-12s ", fmt.Sprintf("%.0f%%", result.CompressionRatio*100))
					}
					break
				}
			}
		}
		fmt.Println()
	}
	
	// Print performance
	fmt.Println("\n⚡ Decoding Performance (ops/sec):")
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
	
	// Detailed performance analysis
	fmt.Println("\n📋 Detailed Performance Metrics:")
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
	
	// Performance comparison
	fmt.Println("\n🎯 Performance vs JSON:")
	for scenario, scenarioResults := range scenarios {
		var jsonResult *BenchmarkResult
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

// main executes the Go SSCJ vs JSON benchmarks
func main() {
	fmt.Println("🚀 Go SSCJ vs JSON Elasticsearch Benchmark")
	fmt.Println("===========================================")
	fmt.Println("Testing SSCJ native implementation performance against Go JSON")
	fmt.Println()
	
	// Run benchmarks
	results := RunElasticsearchBenchmarks()
	
	// Print results
	PrintBenchmarkResults(results)
	
	fmt.Println("\n✅ Benchmark complete!")
	fmt.Println("📊 Results show Go native implementation performance comparison")
}