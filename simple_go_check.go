package main

import (
	"fmt"
)

func testSimple() {
	sscj := NewSSCJ()
	
	// Simple test with just a few strings
	testData := map[string]interface{}{
		"msg1": "hello",
		"msg2": "world", 
		"msg3": "hello", // Same as msg1
	}
	
	fmt.Println("=== Simple Go Test ===")
	encoded, err := sscj.Encode(testData)
	if err != nil {
		fmt.Printf("Encoding failed: %v\n", err)
		return
	}
	
	fmt.Printf("Encoded size: %d bytes\n", len(encoded))
	fmt.Printf("Encoded data: %x\n", encoded)
	
	decoded, err := sscj.Decode(encoded)
	if err != nil {
		fmt.Printf("Decoding failed: %v\n", err)
		return
	}
	
	fmt.Printf("Decoded: %+v\n", decoded)
	fmt.Println("Success!")
}

func main() {
	testSimple()
}