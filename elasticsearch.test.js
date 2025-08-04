const SSCJ = require('./index');
const { generateElasticsearchData } = require('./elasticsearch-benchmark');

describe('Elasticsearch Data Shape Tests', () => {
  let sscj;
  let esData;

  beforeEach(() => {
    sscj = new SSCJ();
    esData = generateElasticsearchData();
  });

  describe('Discover Scenario (500 documents)', () => {
    test('should encode and decode discover response correctly', () => {
      const discoverData = esData.discover;
      
      // Verify the structure before encoding
      expect(discoverData).toHaveProperty('took');
      expect(discoverData).toHaveProperty('hits');
      expect(discoverData.hits).toHaveProperty('hits');
      expect(Array.isArray(discoverData.hits.hits)).toBe(true);
      expect(discoverData.hits.hits).toHaveLength(500);
      
      // Test a sample hit structure
      const sampleHit = discoverData.hits.hits[0];
      expect(sampleHit).toHaveProperty('_index');
      expect(sampleHit).toHaveProperty('_source');
      expect(sampleHit).toHaveProperty('fields');
      expect(sampleHit._source).toHaveProperty('@timestamp');
      expect(sampleHit._source).toHaveProperty('service');
      expect(sampleHit._source.service).toHaveProperty('name');
      
      // Encode and decode
      const encoded = sscj.encode(discoverData);
      const decoded = sscj.decode(encoded);
      
      // Verify the decoded structure
      expect(decoded).toEqual(discoverData);
      expect(decoded.hits.hits).toHaveLength(500);
      expect(decoded.hits.hits[0]._source['@timestamp']).toBe(discoverData.hits.hits[0]._source['@timestamp']);
    });

    test('should handle nested objects in _source correctly', () => {
      const hit = esData.discover.hits.hits[0];
      const nestedSource = {
        ...hit._source,
        deeply: {
          nested: {
            object: {
              with: {
                many: {
                  levels: 'test_value'
                }
              }
            }
          }
        }
      };
      
      const testData = { ...esData.discover };
      testData.hits.hits[0]._source = nestedSource;
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.hits.hits[0]._source.deeply.nested.object.with.many.levels).toBe('test_value');
    });

    test('should handle arrays in _source correctly', () => {
      const hit = esData.discover.hits.hits[0];
      const sourceWithArrays = {
        ...hit._source,
        tags: ['tag1', 'tag2', 'tag3'],
        numbers: [1, 2, 3, 4, 5],
        mixed: ['string', 42, true, null],
        nested_arrays: [
          { id: 1, values: [1, 2, 3] },
          { id: 2, values: [4, 5, 6] }
        ]
      };
      
      const testData = { ...esData.discover };
      testData.hits.hits[0]._source = sourceWithArrays;
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.hits.hits[0]._source.tags).toEqual(['tag1', 'tag2', 'tag3']);
      expect(decoded.hits.hits[0]._source.numbers).toEqual([1, 2, 3, 4, 5]);
      expect(decoded.hits.hits[0]._source.mixed).toEqual(['string', 42, true, null]);
      expect(decoded.hits.hits[0]._source.nested_arrays[0].values).toEqual([1, 2, 3]);
    });
  });

  describe('Aggregation Visualization Scenario (100x20 buckets)', () => {
    test('should encode and decode aggregation response correctly', () => {
      const aggData = esData.aggVisualization;
      
      // Verify the structure before encoding
      expect(aggData).toHaveProperty('aggregations');
      expect(aggData.aggregations).toHaveProperty('time_buckets');
      expect(aggData.aggregations.time_buckets).toHaveProperty('buckets');
      expect(Array.isArray(aggData.aggregations.time_buckets.buckets)).toBe(true);
      expect(aggData.aggregations.time_buckets.buckets).toHaveLength(100);
      
      // Test a sample bucket structure
      const sampleBucket = aggData.aggregations.time_buckets.buckets[0];
      expect(sampleBucket).toHaveProperty('key');
      expect(sampleBucket).toHaveProperty('doc_count');
      expect(sampleBucket).toHaveProperty('terms_agg');
      expect(sampleBucket.terms_agg).toHaveProperty('buckets');
      expect(Array.isArray(sampleBucket.terms_agg.buckets)).toBe(true);
      expect(sampleBucket.terms_agg.buckets).toHaveLength(20);
      
      // Test nested aggregation structure
      const sampleTermsBucket = sampleBucket.terms_agg.buckets[0];
      expect(sampleTermsBucket).toHaveProperty('key');
      expect(sampleTermsBucket).toHaveProperty('doc_count');
      expect(sampleTermsBucket).toHaveProperty('avg_metric');
      expect(sampleTermsBucket.avg_metric).toHaveProperty('value');
      
      // Encode and decode
      const encoded = sscj.encode(aggData);
      const decoded = sscj.decode(encoded);
      
      // Verify the decoded structure
      expect(decoded).toEqual(aggData);
      expect(decoded.aggregations.time_buckets.buckets).toHaveLength(100);
      expect(decoded.aggregations.time_buckets.buckets[0].terms_agg.buckets).toHaveLength(20);
      expect(decoded.aggregations.time_buckets.buckets[0].terms_agg.buckets[0].avg_metric.value)
        .toBe(aggData.aggregations.time_buckets.buckets[0].terms_agg.buckets[0].avg_metric.value);
    });

    test('should handle numeric aggregation values correctly', () => {
      const bucket = esData.aggVisualization.aggregations.time_buckets.buckets[0];
      const termsBucket = bucket.terms_agg.buckets[0];
      
      // Test various numeric types
      const testMetrics = {
        avg_metric: { value: 123.456 },
        max_metric: { value: 999.999 },
        min_metric: { value: 0.001 },
        sum_metric: { value: 50000 },
        count_metric: { value: 12345 },
        percentiles: {
          values: {
            "50.0": 250.5,
            "95.0": 900.95,
            "99.0": 999.99
          }
        }
      };
      
      const testData = { ...esData.aggVisualization };
      testData.aggregations.time_buckets.buckets[0].terms_agg.buckets[0] = {
        ...termsBucket,
        ...testMetrics
      };
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      const decodedBucket = decoded.aggregations.time_buckets.buckets[0].terms_agg.buckets[0];
      expect(decodedBucket.avg_metric.value).toBe(123.456);
      expect(decodedBucket.percentiles.values["95.0"]).toBe(900.95);
    });

    test('should handle date bucket keys correctly', () => {
      const testData = { ...esData.aggVisualization };
      const bucket = testData.aggregations.time_buckets.buckets[0];
      
      // Test with various date formats
      bucket.key_as_string = "2023-12-01T00:00:00.000Z";
      bucket.key = Date.parse(bucket.key_as_string);
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.aggregations.time_buckets.buckets[0].key_as_string).toBe("2023-12-01T00:00:00.000Z");
      expect(decoded.aggregations.time_buckets.buckets[0].key).toBe(Date.parse("2023-12-01T00:00:00.000Z"));
    });
  });

  describe('ESQL Scenario (10000 rows)', () => {
    test('should encode and decode ESQL response correctly', () => {
      const esqlData = esData.esql;
      
      // Verify the structure before encoding
      expect(esqlData).toHaveProperty('columns');
      expect(esqlData).toHaveProperty('values');
      expect(Array.isArray(esqlData.columns)).toBe(true);
      expect(Array.isArray(esqlData.values)).toBe(true);
      expect(esqlData.columns).toHaveLength(7);  // Updated for floating point columns
      expect(esqlData.values).toHaveLength(10000);
      
      // Test column structure
      const sampleColumn = esqlData.columns[0];
      expect(sampleColumn).toHaveProperty('name');
      expect(sampleColumn).toHaveProperty('type');
      
      // Test row structure
      const sampleRow = esqlData.values[0];
      expect(Array.isArray(sampleRow)).toBe(true);
      expect(sampleRow).toHaveLength(7);  // Updated for floating point columns
      
      // Encode and decode
      const encoded = sscj.encode(esqlData);
      const decoded = sscj.decode(encoded);
      
      // Verify the decoded structure
      expect(decoded).toEqual(esqlData);
      expect(decoded.columns).toHaveLength(7);  // Updated for floating point columns
      expect(decoded.values).toHaveLength(10000);
      expect(decoded.values[0]).toHaveLength(7);  // Updated for floating point columns
    });

    test('should handle mixed data types in ESQL rows correctly', () => {
      const testData = { ...esData.esql };
      
      // Create rows with various data types
      const mixedRows = [
        ["2023-12-01T10:00:00.000Z", "user_1", "login", 150, true],
        ["2023-12-01T10:01:00.000Z", "user_2", "view", 75, false],
        ["2023-12-01T10:02:00.000Z", "user_3", null, 0, null],
        [null, "user_4", "logout", -1, true]
      ];
      
      testData.values = mixedRows;
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.values).toEqual(mixedRows);
      expect(decoded.values[0][0]).toBe("2023-12-01T10:00:00.000Z");
      expect(decoded.values[0][3]).toBe(150);
      expect(decoded.values[0][4]).toBe(true);
      expect(decoded.values[2][2]).toBe(null);
      expect(decoded.values[3][0]).toBe(null);
    });

    test('should handle large numeric values in ESQL correctly', () => {
      const testData = { ...esData.esql };
      
      // Test with various numeric edge cases
      const numericTestRows = [
        ["2023-12-01T10:00:00.000Z", "user_1", "action", 0, true],
        ["2023-12-01T10:00:00.000Z", "user_2", "action", -1, true],
        ["2023-12-01T10:00:00.000Z", "user_3", "action", 2147483647, true], // max int32
        ["2023-12-01T10:00:00.000Z", "user_4", "action", 2147483648, true], // beyond int32
        ["2023-12-01T10:00:00.000Z", "user_5", "action", 9007199254740991, true], // max safe integer
        ["2023-12-01T10:00:00.000Z", "user_6", "action", 1.23456789, true], // float
      ];
      
      testData.values = numericTestRows;
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.values[0][3]).toBe(0);
      expect(decoded.values[1][3]).toBe(-1);
      expect(decoded.values[2][3]).toBe(2147483647);
      expect(decoded.values[3][3]).toBe(2147483648);
      expect(decoded.values[4][3]).toBe(9007199254740991);
      expect(decoded.values[5][3]).toBe(1.23456789);
    });
  });
  
  describe('ESQL Columnar scenario (10000 rows)', () => {
    test('should encode and decode ESQL columnar response correctly', () => {
      const esqlColData = esData.esql_columnar;
      // Verify the structure before encoding
      expect(esqlColData).toHaveProperty('columns');
      expect(esqlColData).toHaveProperty('values');
      expect(Array.isArray(esqlColData.columns)).toBe(true);
      expect(Array.isArray(esqlColData.values)).toBe(true);
      expect(esqlColData.columns).toHaveLength(7);
      expect(esqlColData.values).toHaveLength(7); // 7 columns
      expect(esqlColData.values[0]).toHaveLength(10000); // Each column has 10000 values

      // Test column structure
      const sampleColumn = esqlColData.columns[0];
      expect(sampleColumn).toHaveProperty('name');
      expect(sampleColumn).toHaveProperty('type');

      // Test columnar structure
      for (let i = 0; i < esqlColData.values.length; i++) {
        expect(Array.isArray(esqlColData.values[i])).toBe(true);
        expect(esqlColData.values[i]).toHaveLength(10000);
      }

      // Encode and decode
      const encoded = sscj.encode(esqlColData);
      const decoded = sscj.decode(encoded);

      // Verify the decoded structure
      expect(decoded).toEqual(esqlColData);
      expect(decoded.columns).toHaveLength(7);
      expect(decoded.values).toHaveLength(7);
      expect(decoded.values[0]).toHaveLength(10000);
    });

    test('should handle mixed data types in ESQL columnar columns correctly', () => {
      const testData = { ...esData.esql_columnar };
      // Replace with a small, known columnar set for test
      testData.values = [
        ["2023-12-01T10:00:00.000Z", "2023-12-01T10:01:00.000Z", "2023-12-01T10:02:00.000Z", null],
        ["user_1", "user_2", "user_3", "user_4"],
        ["login", "view", null, "logout"],
        [150, 75, 0, -1],
        [true, false, null, true],
        [123.45, 67.89, null, 0.0],
        [99.9, 88.8, 77.7, null]
      ];
      // Encode and decode
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      expect(decoded.values).toEqual(testData.values);
      expect(decoded.values[0][0]).toBe("2023-12-01T10:00:00.000Z");
      expect(decoded.values[3][1]).toBe(75);
      expect(decoded.values[4][2]).toBe(null);
      expect(decoded.values[6][3]).toBe(null);
    });

    test('should handle large numeric values in ESQL columnar correctly', () => {
      const testData = { ...esData.esql_columnar };
      testData.values = [
        ["2023-12-01T10:00:00.000Z", "2023-12-01T10:00:00.000Z", "2023-12-01T10:00:00.000Z", "2023-12-01T10:00:00.000Z", "2023-12-01T10:00:00.000Z", "2023-12-01T10:00:00.000Z"],
        ["user_1", "user_2", "user_3", "user_4", "user_5", "user_6"],
        ["action", "action", "action", "action", "action", "action"],
        [0, -1, 2147483647, 2147483648, 9007199254740991, 1.23456789],
        [true, true, true, true, true, true],
        [0.0, -1.1, 2147483647.5, 2147483648.5, 9007199254740991.0, 1.23456789],
        [0.0, -1.1, 2147483647.5, 2147483648.5, 9007199254740991.0, 1.23456789]
      ];
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      expect(decoded.values[3][0]).toBe(0);
      expect(decoded.values[3][1]).toBe(-1);
      expect(decoded.values[3][2]).toBe(2147483647);
      expect(decoded.values[3][3]).toBe(2147483648);
      expect(decoded.values[3][4]).toBe(9007199254740991);
      expect(decoded.values[3][5]).toBe(1.23456789);
    });
  });

  describe('Cross-scenario compatibility', () => {
    test('should handle multiple schemas in sequence', () => {
      const sscjReuse = new SSCJ();
      
      // Encode all three types in sequence to test schema management
      const encodedDiscover = sscjReuse.encode(esData.discover);
      const encodedAgg = sscjReuse.encode(esData.aggVisualization);
      const encodedESQL = sscjReuse.encode(esData.esql);
      
      // Decode in different order
      const decodedESQL = sscjReuse.decode(encodedESQL);
      const decodedDiscover = sscjReuse.decode(encodedDiscover);
      const decodedAgg = sscjReuse.decode(encodedAgg);
      
      expect(decodedDiscover).toEqual(esData.discover);
      expect(decodedAgg).toEqual(esData.aggVisualization);
      expect(decodedESQL).toEqual(esData.esql);
      
      // Verify schema reuse (should have multiple schemas cached)
      expect(sscjReuse.schemas.size).toBeGreaterThan(1);
    });

    test('should handle empty arrays and objects', () => {
      const testCases = [
        { empty_array: [] },
        { empty_object: {} },
        { mixed: { array: [], object: {}, value: "test" } },
        { nested_empty: { level1: { level2: { empty: [] } } } }
      ];
      
      testCases.forEach((testCase, index) => {
        const encoded = sscj.encode(testCase);
        const decoded = sscj.decode(encoded);
        expect(decoded).toEqual(testCase);
      });
    });

    test('should handle Unicode strings correctly', () => {
      const unicodeTest = {
        english: "Hello World",
        emoji: "🔍 📊 ⚡ 🚀",
        chinese: "你好世界",
        japanese: "こんにちは世界",
        arabic: "مرحبا بالعالم",
        special_chars: "!@#$%^&*()_+-={}[]|\\:;\"'<>?,./"
      };
      
      const encoded = sscj.encode(unicodeTest);
      const decoded = sscj.decode(encoded);
      
      expect(decoded).toEqual(unicodeTest);
      expect(decoded.emoji).toBe("🔍 📊 ⚡ 🚀");
      expect(decoded.chinese).toBe("你好世界");
    });
  });

  describe('Error handling and edge cases', () => {
    test('should handle very large objects', () => {
      // Create a large object similar to a big ES response
      const largeObject = {
        hits: {
          hits: Array.from({ length: 1000 }, (_, i) => ({
            _id: `doc_${i}`,
            _source: {
              id: i,
              name: `Document ${i}`,
              data: Array.from({ length: 50 }, (_, j) => `item_${j}`)
            }
          }))
        }
      };
      
      const encoded = sscj.encode(largeObject);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.hits.hits).toHaveLength(1000);
      expect(decoded.hits.hits[999]._source.data).toHaveLength(50);
      expect(decoded.hits.hits[999]._source.data[49]).toBe("item_49");
    });

    test('should handle null and undefined values', () => {
      const testData = {
        null_value: null,
        undefined_value: undefined,
        nested_null: {
          inner_null: null,
          inner_undefined: undefined
        },
        array_with_nulls: [1, null, undefined, "test", null]
      };
      
      const encoded = sscj.encode(testData);
      const decoded = sscj.decode(encoded);
      
      expect(decoded.null_value).toBe(null);
      expect(decoded.undefined_value).toBe(undefined); // undefined fields are not included in schema
      expect(decoded.nested_null.inner_null).toBe(null);
      expect(decoded.nested_null.inner_undefined).toBe(undefined); // undefined fields are not included
      expect(decoded.array_with_nulls[1]).toBe(null);
      expect(decoded.array_with_nulls[2]).toBe(null); // undefined in arrays becomes null
    });
  });
});