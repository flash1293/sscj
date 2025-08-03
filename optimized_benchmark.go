package main

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"runtime"
	"strings"
	"time"

	"github.com/fxamacker/cbor/v2"
)

// ElasticsearchData represents test data structures
type ElasticsearchData struct {
	Discover       map[string]interface{} `json:"discover"`
	AggViz         map[string]interface{} `json:"aggVisualization"`
	ESQL           map[string]interface{} `json:"esql"`
	ESQLColumnar   map[string]interface{} `json:"esql_columnar"`
}

// generateElasticsearchData creates realistic test datasets
func generateElasticsearchData() *ElasticsearchData {
	rand.Seed(42) // Fixed seed for consistent results

	// Helper functions
	randomString := func(n int) string {
		const letters = "abcdefghijklmnopqrstuvwxyz"
		b := make([]byte, n)
		for i := range b {
			b[i] = letters[rand.Intn(len(letters))]
		}
		return string(b)
	}

	randomDate := func() string {
		return time.Now().Add(-time.Duration(rand.Intn(365*24)) * time.Hour).Format(time.RFC3339)
	}

	// 1. Discover dataset - 500 documents
	discover := map[string]interface{}{
		"took":      45,
		"timed_out": false,
		"_shards": map[string]interface{}{
			"total":      5,
			"successful": 5,
			"skipped":    0,
			"failed":     0,
		},
		"hits": map[string]interface{}{
			"total": map[string]interface{}{
				"value":    10000,
				"relation": "gte",
			},
			"max_score": 1.0,
			"hits":      make([]interface{}, 500),
		},
	}

	hits := discover["hits"].(map[string]interface{})["hits"].([]interface{})
	for i := 0; i < 500; i++ {
		hits[i] = map[string]interface{}{
			"_index": "logs-2023.12",
			"_type":  "_doc",
			"_id":    fmt.Sprintf("doc_%d", i+1),
			"_score": 1.0 - float64(i)*0.001,
			"_source": map[string]interface{}{
				"@timestamp": randomDate(),
				"message":    fmt.Sprintf("Log message %d with detailed content", i+1),
				"level":      []string{"INFO", "WARN", "ERROR", "DEBUG"}[i%4],
				"service": map[string]interface{}{
					"name":        []string{"web-server", "auth-service", "database", "cache"}[i%4],
					"version":     "1.2.3",
					"environment": []string{"production", "staging", "development"}[i%3],
				},
				"user": map[string]interface{}{
					"id":    fmt.Sprintf("user_%d", i/10+1),
					"email": fmt.Sprintf("%s@%s.com", randomString(8), randomString(6)),
					"ip":    fmt.Sprintf("%d.%d.%d.%d", rand.Intn(255), rand.Intn(255), rand.Intn(255), rand.Intn(255)),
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

	// 2. Aggregation Visualization - 100x20 buckets
	aggViz := map[string]interface{}{
		"took":      123,
		"timed_out": false,
		"_shards": map[string]interface{}{
			"total":      5,
			"successful": 5,
			"skipped":    0,
			"failed":     0,
		},
		"hits": map[string]interface{}{
			"total":     map[string]interface{}{"value": 50000, "relation": "eq"},
			"max_score": nil,
			"hits":      []interface{}{},
		},
		"aggregations": map[string]interface{}{
			"time_buckets": map[string]interface{}{
				"buckets": make([]interface{}, 100),
			},
		},
	}

	timeBuckets := aggViz["aggregations"].(map[string]interface{})["time_buckets"].(map[string]interface{})["buckets"].([]interface{})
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

	// 3. ESQL Dataset - 3000 rows with 7 columns including floating point
	esql := map[string]interface{}{
		"columns": []interface{}{
			map[string]interface{}{"name": "timestamp", "type": "datetime"},
			map[string]interface{}{"name": "user_id", "type": "keyword"},
			map[string]interface{}{"name": "action", "type": "keyword"},
			map[string]interface{}{"name": "duration_ms", "type": "long"},
			map[string]interface{}{"name": "success", "type": "boolean"},
			map[string]interface{}{"name": "response_time", "type": "double"},
			map[string]interface{}{"name": "cpu_usage", "type": "double"},
		},
		"values":           make([]interface{}, 3000),
		"response_time_ms": 234,
		"took":             234,
	}

	esqlValues := esql["values"].([]interface{})
	actions := []string{"login", "logout", "view", "edit", "delete", "create"}
	for i := 0; i < 3000; i++ {
		esqlValues[i] = []interface{}{
			randomDate(),
			fmt.Sprintf("user_%d", i/20+1),
			actions[i%6],
			rand.Intn(5000) + 10,
			rand.Float64() > 0.1, // 90% success rate
			rand.Float64() * 1000.0, // response_time floating point
			rand.Float64() * 100.0,  // cpu_usage floating point
		}
	}

	// 4. ESQL Columnar Dataset
	esqlColumnar := map[string]interface{}{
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
			make([]interface{}, 3000), // timestamps
			make([]interface{}, 3000), // user_ids
			make([]interface{}, 3000), // actions
			make([]interface{}, 3000), // duration_ms
			make([]interface{}, 3000), // success
			make([]interface{}, 3000), // response_time
			make([]interface{}, 3000), // cpu_usage
		},
		"response_time_ms": 234,
		"took":             234,
	}

	columnarValues := esqlColumnar["values"].([]interface{})
	for i := 0; i < 3000; i++ {
		columnarValues[0].([]interface{})[i] = randomDate()
		columnarValues[1].([]interface{})[i] = fmt.Sprintf("user_%d", i/20+1)
		columnarValues[2].([]interface{})[i] = actions[i%6]
		columnarValues[3].([]interface{})[i] = rand.Intn(5000) + 10
		columnarValues[4].([]interface{})[i] = rand.Float64() > 0.1
		columnarValues[5].([]interface{})[i] = rand.Float64() * 1000.0
		columnarValues[6].([]interface{})[i] = rand.Float64() * 100.0
	}

	return &ElasticsearchData{
		Discover:     discover,
		AggViz:       aggViz,
		ESQL:         esql,
		ESQLColumnar: esqlColumnar,
	}
}

// BenchmarkResult holds performance metrics
type BenchmarkResult struct {
	Format        string
	Scenario      string
	PayloadSize   int
	EncodeOpsPerSec float64
	DecodeOpsPerSec float64
	EncodeAvgMS   float64
	DecodeAvgMS   float64
	MemoryUsageMB float64
	CompressionRatio float64
}

// runBenchmark performs comprehensive benchmarking
func runBenchmark(data map[string]interface{}, scenario string, iterations int) []BenchmarkResult {
	var results []BenchmarkResult
	
	// Initialize formats
	sscj := NewSSCJ()
	sscjReuse := NewSSCJ()
	
	// JSON
	jsonData, _ := json.Marshal(data)
	jsonResult := benchmarkFormat("JSON", scenario, data, jsonData, 
		func(d map[string]interface{}) ([]byte, error) { return json.Marshal(d) },
		func(b []byte) (map[string]interface{}, error) { 
			var result map[string]interface{}
			err := json.Unmarshal(b, &result)
			return result, err
		}, iterations)
	results = append(results, jsonResult)
	
	// CBOR
	cborData, _ := cbor.Marshal(data)
	cborResult := benchmarkFormat("CBOR", scenario, data, cborData,
		func(d map[string]interface{}) ([]byte, error) { return cbor.Marshal(d) },
		func(b []byte) (map[string]interface{}, error) {
			var result map[string]interface{}
			err := cbor.Unmarshal(b, &result)
			return result, err
		}, iterations)
	results = append(results, cborResult)
	
	// SSCJ
	sscjData, _ := sscj.Encode(data)
	sscjResult := benchmarkFormat("SSCJ", scenario, data, sscjData,
		func(d map[string]interface{}) ([]byte, error) {
			freshSSCJ := NewSSCJ()
			return freshSSCJ.Encode(d)
		},
		func(b []byte) (map[string]interface{}, error) {
			freshSSCJ := NewSSCJ()
			result, err := freshSSCJ.Decode(b)
			return result.(map[string]interface{}), err
		}, iterations)
	results = append(results, sscjResult)
	
	// SSCJ with reuse
	sscjReuseData, _ := sscjReuse.Encode(data)
	sscjReuseResult := benchmarkFormat("SSCJ-Reuse", scenario, data, sscjReuseData,
		func(d map[string]interface{}) ([]byte, error) { return sscjReuse.Encode(d) },
		func(b []byte) (map[string]interface{}, error) {
			result, err := sscjReuse.Decode(b)
			return result.(map[string]interface{}), err
		}, iterations)
	results = append(results, sscjReuseResult)
	
	return results
}

// benchmarkFormat performs detailed benchmarking for a specific format
func benchmarkFormat(
	formatName, scenario string,
	originalData map[string]interface{},
	encodedData []byte,
	encodeFn func(map[string]interface{}) ([]byte, error),
	decodeFn func([]byte) (map[string]interface{}, error),
	iterations int,
) BenchmarkResult {
	
	// Warmup
	for i := 0; i < 10; i++ {
		encodeFn(originalData)
		decodeFn(encodedData)
	}
	
	// Benchmark encoding
	runtime.GC()
	var m1 runtime.MemStats
	runtime.ReadMemStats(&m1)
	
	encodeStart := time.Now()
	for i := 0; i < iterations; i++ {
		encodeFn(originalData)
	}
	encodeDuration := time.Since(encodeStart)
	
	// Benchmark decoding
	runtime.GC()
	var m2 runtime.MemStats
	runtime.ReadMemStats(&m2)
	
	decodeStart := time.Now()
	for i := 0; i < iterations; i++ {
		decodeFn(encodedData)
	}
	decodeDuration := time.Since(decodeStart)
	
	runtime.GC()
	var m3 runtime.MemStats
	runtime.ReadMemStats(&m3)
	
	// Calculate metrics
	encodeOpsPerSec := float64(iterations) / encodeDuration.Seconds()
	decodeOpsPerSec := float64(iterations) / decodeDuration.Seconds()
	encodeAvgMS := encodeDuration.Seconds() * 1000 / float64(iterations)
	decodeAvgMS := decodeDuration.Seconds() * 1000 / float64(iterations)
	memoryUsageMB := float64(m3.Alloc-m1.Alloc) / 1024 / 1024
	
	// Get JSON size for compression ratio
	jsonData, _ := json.Marshal(originalData)
	compressionRatio := float64(len(encodedData)) / float64(len(jsonData))
	
	return BenchmarkResult{
		Format:           formatName,
		Scenario:         scenario,
		PayloadSize:      len(encodedData),
		EncodeOpsPerSec:  encodeOpsPerSec,
		DecodeOpsPerSec:  decodeOpsPerSec,
		EncodeAvgMS:      encodeAvgMS,
		DecodeAvgMS:      decodeAvgMS,
		MemoryUsageMB:    memoryUsageMB,
		CompressionRatio: compressionRatio,
	}
}

// printResults displays benchmark results
func printResults(results []BenchmarkResult) {
	fmt.Println("\n🚀 Optimized SSCJ Benchmark Results")
	fmt.Println("=====================================")
	
	scenarios := make(map[string][]BenchmarkResult)
	for _, result := range results {
		scenarios[result.Scenario] = append(scenarios[result.Scenario], result)
	}
	
	for scenario, scenarioResults := range scenarios {
		fmt.Printf("\n📊 %s Scenario\n", scenario)
		fmt.Println(fmt.Sprintf("%-12s %-12s %-15s %-15s %-12s %-12s %-12s", 
			"Format", "Size (B)", "Encode (ops/s)", "Decode (ops/s)", "Enc (ms)", "Dec (ms)", "Compress"))
		fmt.Println(strings.Repeat("-", 90))
		
		for _, result := range scenarioResults {
			fmt.Printf("%-12s %-12s %-15s %-15s %-12.2f %-12.2f %-12.1f%%\n",
				result.Format,
				formatNumber(result.PayloadSize),
				formatNumber(int(result.EncodeOpsPerSec)),
				formatNumber(int(result.DecodeOpsPerSec)),
				result.EncodeAvgMS,
				result.DecodeAvgMS,
				result.CompressionRatio*100)
		}
	}
	
	// Summary comparison
	fmt.Println("\n🎯 Performance Summary (Decode Performance)")
	fmt.Println("===========================================")
	fmt.Printf("%-15s %-12s %-12s %-12s %-12s\n", "Scenario", "JSON", "CBOR", "SSCJ", "SSCJ-Reuse")
	fmt.Println(strings.Repeat("-", 65))
	
	for scenario, scenarioResults := range scenarios {
		jsonOps := findResult(scenarioResults, "JSON").DecodeOpsPerSec
		cborOps := findResult(scenarioResults, "CBOR").DecodeOpsPerSec
		sscjOps := findResult(scenarioResults, "SSCJ").DecodeOpsPerSec
		sscjReuseOps := findResult(scenarioResults, "SSCJ-Reuse").DecodeOpsPerSec
		
		fmt.Printf("%-15s %-12s %-12s %-12s %-12s\n",
			scenario,
			formatNumber(int(jsonOps)),
			formatNumber(int(cborOps)),
			formatNumber(int(sscjOps)),
			formatNumber(int(sscjReuseOps)))
	}
	
	// Performance improvements
	fmt.Println("\n⚡ SSCJ vs JSON Performance Gains")
	fmt.Println("==================================")
	for scenario, scenarioResults := range scenarios {
		jsonOps := findResult(scenarioResults, "JSON").DecodeOpsPerSec
		sscjOps := findResult(scenarioResults, "SSCJ-Reuse").DecodeOpsPerSec
		improvement := ((sscjOps - jsonOps) / jsonOps) * 100
		
		fmt.Printf("%-15s: %+.1f%% (%s vs %s ops/sec)\n",
			scenario,
			improvement,
			formatNumber(int(sscjOps)),
			formatNumber(int(jsonOps)))
	}
}

// Helper functions
func findResult(results []BenchmarkResult, format string) BenchmarkResult {
	for _, result := range results {
		if result.Format == format {
			return result
		}
	}
	return BenchmarkResult{}
}

func formatNumber(n int) string {
	if n >= 1000000 {
		return fmt.Sprintf("%.1fM", float64(n)/1000000)
	} else if n >= 1000 {
		return fmt.Sprintf("%.1fK", float64(n)/1000)
	}
	return fmt.Sprintf("%d", n)
}


func main() {
	fmt.Println("🔍 Generating test data...")
	data := generateElasticsearchData()
	
	fmt.Println("🏃 Running optimized benchmarks...")
	
	var allResults []BenchmarkResult
	
	// Benchmark each scenario
	scenarios := map[string]map[string]interface{}{
		"Discover":     data.Discover,
		"AggViz":       data.AggViz,
		"ESQL":         data.ESQL,
		"ESQLColumnar": data.ESQLColumnar,
	}
	
	for name, dataset := range scenarios {
		fmt.Printf("   Running %s...\n", name)
		iterations := 100
		if name == "Discover" {
			iterations = 50 // Larger dataset
		}
		results := runBenchmark(dataset, name, iterations)
		allResults = append(allResults, results...)
	}
	
	printResults(allResults)
	
	fmt.Println("\n✅ Optimized benchmark complete!")
}