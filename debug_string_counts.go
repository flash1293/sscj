package main

import (
	"fmt"
)

func debugStringCounts() {
	sscj := NewSSCJ()
	
	fmt.Println("=== Debug String Counts ===")
	
	// Manually test string encoding to see counts
	fmt.Println("Testing manual string encoding:")
	
	str1 := sscj.encodeString("hello world")
	fmt.Printf("1st 'hello world': %x (count=%d)\n", str1, sscj.stringCounts["hello world"])
	
	str2 := sscj.encodeString("hello world")
	fmt.Printf("2nd 'hello world': %x (count=%d)\n", str2, sscj.stringCounts["hello world"])
	
	str3 := sscj.encodeString("hello world")
	fmt.Printf("3rd 'hello world': %x (count=%d)\n", str3, sscj.stringCounts["hello world"])
	
	str4 := sscj.encodeString("hello world")
	fmt.Printf("4th 'hello world': %x (count=%d)\n", str4, sscj.stringCounts["hello world"])
	
	str5 := sscj.encodeString("hello world")
	fmt.Printf("5th 'hello world': %x (count=%d)\n", str5, sscj.stringCounts["hello world"])
	
	fmt.Printf("String table: %+v\n", sscj.stringTable)
	
	// Now test with object encoding to see schema field impact
	fmt.Println("\nTesting with object encoding:")
	
	sscj2 := NewSSCJ()
	testData := map[string]interface{}{
		"msg1": "hello world",
		"msg2": "hello world",
		"msg3": "hello world", 
		"msg4": "hello world",
		"msg5": "hello world",
	}
	
	encoded, _ := sscj2.Encode(testData)
	fmt.Printf("After object encoding, string counts: %+v\n", sscj2.stringCounts)
	fmt.Printf("String table: %+v\n", sscj2.stringTable)
	fmt.Printf("Encoded: %x\n", encoded)
}

func main() {
	debugStringCounts()
}