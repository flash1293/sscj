package main

import (
	"fmt"
	"testing"
)

func TestStringBackreferences(t *testing.T) {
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
	
	encoded, err := sscj.Encode(testData)
	if err != nil {
		t.Fatalf("Encoding failed: %v", err)
	}
	
	fmt.Printf("Encoded size: %d bytes\n", len(encoded))
	fmt.Printf("String table size: %d\n", len(sscj.stringTable))
	
	// Print string table contents
	for str, id := range sscj.stringTable {
		fmt.Printf("String %d: %q\n", id, str)
	}
	
	// Decode
	decoded, err := sscj.Decode(encoded)
	if err != nil {
		t.Fatalf("Decoding failed: %v", err)
	}
	
	decodedMap := decoded.(map[string]interface{})
	
	// Verify all fields are present and correct
	if decodedMap["msg1"].(string) != "hello world" {
		t.Errorf("msg1 mismatch: got %q", decodedMap["msg1"])
	}
	if decodedMap["msg2"].(string) != "hello world" {
		t.Errorf("msg2 mismatch: got %q", decodedMap["msg2"])
	}
	if decodedMap["msg3"].(string) != "different message" {
		t.Errorf("msg3 mismatch: got %q", decodedMap["msg3"])
	}
	if decodedMap["msg4"].(string) != "hello world" {
		t.Errorf("msg4 mismatch: got %q", decodedMap["msg4"])
	}
	if decodedMap["msg5"].(string) != "hello world" {
		t.Errorf("msg5 mismatch: got %q", decodedMap["msg5"])
	}
	if decodedMap["msg6"].(string) != "hello world" {
		t.Errorf("msg6 mismatch: got %q", decodedMap["msg6"])
	}
	
	fmt.Println("String backreferences test passed!")
}

func TestStringBackreferencesManual(t *testing.T) {
	sscj := NewSSCJ()
	
	// Test manual string encoding
	fmt.Println("Manual string encoding test:")
	
	str1 := sscj.encodeString("test")
	fmt.Printf("First 'test': %x\n", str1)
	
	str2 := sscj.encodeString("test")
	fmt.Printf("Second 'test': %x\n", str2)
	
	str3 := sscj.encodeString("different")
	fmt.Printf("'different': %x\n", str3)
	
	// Reset and test decoding
	sscj = NewSSCJ()
	
	// Manually test decode
	testStr := "hello"
	encoded := sscj.encodeString(testStr)
	fmt.Printf("Encoded 'hello': %x\n", encoded)
	
	decoded, consumed := sscj.decodeString(encoded)
	fmt.Printf("Decoded: %q (consumed %d bytes)\n", decoded, consumed)
	
	if decoded != testStr {
		t.Errorf("String decode mismatch: expected %q, got %q", testStr, decoded)
	}
}

func main() {
	// Run tests manually for debugging
	t := &testing.T{}
	
	fmt.Println("=== String Backreferences Test ===")
	TestStringBackreferences(t)
	
	fmt.Println("\n=== Manual String Test ===")
	TestStringBackreferencesManual(t)
	
	if t.Failed() {
		fmt.Println("Tests failed!")
	} else {
		fmt.Println("All tests passed!")
	}
}