package main

import (
	"fmt"
)

func debugDecodeIssue() {
	sscj := NewSSCJ()
	
	// Test data with repeated strings - now with threshold
	testData := map[string]interface{}{
		"msg1": "hello world",      // 1st occurrence - normal encoding
		"msg2": "hello world",      // 2nd occurrence - normal encoding  
		"msg3": "different message", // unique string
		"msg4": "hello world",      // 3rd occurrence - normal encoding
		"msg5": "hello world",      // 4th occurrence - add to table
		"msg6": "hello world",      // 5th occurrence - use backref
	}
	
	fmt.Println("=== Debug Decode Issue ===")
	encoded, err := sscj.Encode(testData)
	if err != nil {
		fmt.Printf("Encoding failed: %v\n", err)
		return
	}
	
	fmt.Printf("Encoded size: %d bytes\n", len(encoded))
	fmt.Printf("Encoded data: %x\n", encoded)
	
	// Manual inspection of the data
	fmt.Println("\nManual decode attempt:")
	offset := 0
	
	// Header
	header := sscj.parseHeader(encoded[offset])
	fmt.Printf("Header: %+v\n", header)
	offset++
	
	// Schema definition or ID
	if header.Schema {
		fmt.Printf("Has schema definition at offset %d\n", offset)
		schemaInfo, consumed := sscj.parseSchemaDef(encoded[offset:])
		fmt.Printf("Schema: %+v (consumed %d bytes)\n", schemaInfo, consumed)
		offset += consumed
	} else {
		schemaID, consumed := decodeVarint(encoded[offset:])
		fmt.Printf("Schema ID: %d (consumed %d bytes)\n", schemaID, consumed)
		offset += consumed
	}
	
	fmt.Printf("Value payload starts at offset %d\n", offset)
	fmt.Printf("Remaining data: %x\n", encoded[offset:])
}

func main() {
	debugDecodeIssue()
}