
const SSCJ = require('./sscj');

describe('SSCJ Comprehensive Test Suite', () => {
  let sscj;

  beforeEach(() => {
    // Reset SSCJ instance before each test to ensure schema isolation
    sscj = new SSCJ();
  });

  // Helper function for the encode/decode test cycle
  const runTest = (description, data) => {
    test(description, () => {
      const encoded = sscj.encode(data);
      const decoded = sscj.decode(encoded);
      expect(decoded).toEqual(data);
    });
  };

  // Basic Cases
  runTest('should handle a simple object', { name: 'Alice', age: 30 });
  runTest('should handle an object with various primitive types', {
    name: 'Bob',
    age: 45,
    height: 1.85,
    isStudent: false,
    courses: null,
    score: -100,
  });

  // Edge Cases
  runTest('should handle an empty object', {});
  runTest('should handle an object with an empty string', { key: '' });
  runTest('should handle an object with zero values', { int: 0, float: 0.0 });
  runTest('should handle strings with special characters', {
    text: 'こんにちは, world! 🚀',
  });

  // Nested Structures
  runTest('should handle a deeply nested object', {
    level1: {
      level2: {
        level3: {
          message: 'Deeply nested',
        },
      },
      anotherKey: true,
    },
  });

  // Arrays
  runTest('should handle an empty array', { data: [] });
  runTest('should handle a homogeneous array of integers', {
    scores: [10, 20, 30, -5],
  });
  runTest('should handle a homogeneous array of strings', {
    tags: ['a', 'b', 'c'],
  });
  runTest('should handle a mixed-type array', {
    data: [10, 'hello', true, null, 12.5],
  });
  runTest('should handle an array containing an empty object', { data: [{}] });
  runTest('should handle an array of objects with the same schema', {
    users: [
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
    ],
  });

  // Schema Handling
  test('should handle objects with the same schema but different key order', () => {
    const obj1 = { name: 'Charlie', age: 25 };
    const obj2 = { age: 25, name: 'Charlie' };

    const encoded1 = sscj.encode(obj1);
    const decoded1 = sscj.decode(encoded1);
    expect(decoded1).toEqual(obj1);

    // The second object should be encoded using the *same* schema
    const encoded2 = sscj.encode(obj2);
    const decoded2 = sscj.decode(encoded2);
    expect(decoded2).toEqual(obj2);

    // Verify that only one schema was created
    expect(sscj.schemas.size).toBe(1);
  });

  // Floating Point Array Handling (ESQL scenario)
  test('should handle floating point arrays correctly', () => {
    const testData = {
      mixed_array_with_floats: [
        "timestamp_1",
        "user_1", 
        "login",
        1234,
        true,
        123.456,  // response_time float
        78.9,     // cpu_usage float
      ],
      homogeneous_float_array: [
        123.456, 789.012, 345.678, 901.234
      ],
      esql_like_data: {
        columns: [
          { name: "timestamp", type: "datetime" },
          { name: "user_id", type: "keyword" },
          { name: "action", type: "keyword" },
          { name: "duration_ms", type: "long" },
          { name: "success", type: "boolean" },
          { name: "response_time", type: "double" },
          { name: "cpu_usage", type: "double" },
        ],
        values: [
          ["2023-01-01T00:00:00Z", "user_1", "login", 1234, true, 123.456, 78.9],
          ["2023-01-01T00:01:00Z", "user_2", "logout", 567, false, 456.789, 23.4],
          ["2023-01-01T00:02:00Z", "user_3", "view", 890, true, 789.012, 56.7],
        ],
      },
    };

    const encoded = sscj.encode(testData);
    const decoded = sscj.decode(encoded);
    expect(decoded).toEqual(testData);
  });
});
