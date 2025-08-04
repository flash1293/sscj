package main

import (
	"fmt"
)

func debugGoThreshold() {
	sscj := NewSSCJ()
	
	// Test manual string encoding with threshold
	fmt.Println("=== Debug Go Threshold Logic ===")
	
	// Test single string occurrence 
	str1 := sscj.encodeString("test")
	fmt.Printf("First 'test': %x\n", str1)
	
	str2 := sscj.encodeString("test")
	fmt.Printf("Second 'test': %x\n", str2)
	
	str3 := sscj.encodeString("test")
	fmt.Printf("Third 'test': %x\n", str3)
	
	str4 := sscj.encodeString("test") // This should add to table
	fmt.Printf("Fourth 'test': %x\n", str4)
	
	str5 := sscj.encodeString("test") // This should use backref
	fmt.Printf("Fifth 'test': %x\n", str5)
	
	// Test decode of simple string
	sscj2 := NewSSCJ()
	simple := sscj2.encodeString("hello")
	fmt.Printf("Simple 'hello': %x\n", simple)
	
	decoded, consumed := sscj2.decodeString(simple)
	fmt.Printf("Decoded: %q (consumed %d bytes)\n", decoded, consumed)
}

func main() {
	debugGoThreshold()
}