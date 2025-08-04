package main

import (
	"fmt"
)

func testThreshold() {
	sscj := NewSSCJ()
	
	// Test with strings that hit the threshold
	testData := map[string]interface{}{
		"field1": "repeated",
		"field2": "unique1",
		"field3": "repeated", // 2nd occurrence
		"field4": "repeated", // 3rd occurrence
		"field5": "repeated", // 4th occurrence - should add to table
		"field6": "repeated", // 5th occurrence - should use backref
		"field7": "unique2",
	}
	
	fmt.Println("=== Threshold Go Test ===")
	encoded, err := sscj.Encode(testData)
	if err != nil {
		fmt.Printf("Encoding failed: %v\n", err)
		return
	}
	
	fmt.Printf("Encoded size: %d bytes\n", len(encoded))
	fmt.Printf("String table size: %d\n", len(sscj.stringTable))
	
	// Print string table contents
	fmt.Println("String table contents:")
	for str, id := range sscj.stringTable {
		fmt.Printf("  String %d: %q\n", id, str)
	}
	
	decoded, err := sscj.Decode(encoded)
	if err != nil {
		fmt.Printf("Decoding failed: %v\n", err)
		return
	}
	
	fmt.Printf("Decoded: %+v\n", decoded)
	
	// Verify the repeated string appears correctly
	decodedMap := decoded.(map[string]interface{})
	if decodedMap["field1"] != "repeated" || decodedMap["field6"] != "repeated" {
		fmt.Printf("ERROR: Repeated string not decoded correctly\n")
		return
	}
	
	fmt.Println("Success!")
}

func main() {
	testThreshold()
}