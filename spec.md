📦 SSCJ: Binary Encoding Spec v1.0 (Byte-Level)

In modern client-server communication, RESTful APIs over HTTP using JSON are ubiquitous. While JSON provides human readability and ease of use, it’s inherently inefficient: keys are repeated verbosely, values are encoded as strings even when they're numeric or boolean, and the entire structure must be parsed and serialized repeatedly. General-purpose compression like GZIP or Brotli helps reduce payload size but doesn’t eliminate the overhead of parsing textual JSON into internal data structures, nor does it exploit the stability and repetition of JSON schemas over time.

This idea proposes a stateful, schema-aware binary serialization protocol—referred to here as SSCJ (Stateful Structural Compression for JSON)—that operates alongside or atop HTTP. Rather than transmitting full key-value JSON every time, the system learns and assigns compact structure IDs to recurring JSON schemas. Once a structure is known to both client and server, messages can be reduced to a structure ID followed by just the values, eliminating key repetition. Values are encoded in a compact binary format based on their type. The protocol supports features such as schema deltas for evolving payloads, dictionary compression for repeated strings, and optional compression for payloads. Over HTTP, SSCJ uses custom headers to negotiate capabilities and maintain session state, enabling compatibility with existing infrastructure while achieving orders-of-magnitude improvements in wire efficiency and decoding performance.

🗂️ Frame Format (per HTTP message body)
pgsql
Copy
Edit
+--------+------------+--------------+------------------+
| Header | Schema Def | Value Header | Encoded Payload  |
+--------+------------+--------------+------------------+
1. 🧾 Header (1 byte)
Bits	Name	Description
1	C (bit 7)	Compression used
1	S (bit 6)	Schema definition included
1	D (bit 5)	Value dictionary used
1	Δ (bit 4)	Schema delta instead of new schema
4	Version (v1)	Protocol version

Example:
0b01010001 → S=1, D=1, version=1

2. 🧱 Schema Definition Block (if S=1)
If Δ=0 (new schema):
less
Copy
Edit
[Structure ID: varint]
[Field Count: varint]
(Field Repeated:)
    [Key Length: varint][Key UTF-8 bytes][Type Code: byte]
If Δ=1 (delta):
less
Copy
Edit
[Structure ID: varint]
[Delta Field Count: varint]
(Delta Repeated:)
    [Key Length: varint][Key UTF-8 bytes][New Type Code: byte]
No field removal; optional fields are skipped in value payloads.

3. 🎛️ Value Header
Presence Bitmask (for optional fields)
Size: ⌈N/8⌉ bytes for N fields

Each bit: 1 = present, 0 = omitted

Only applies if structure has optional fields.

4. 🔢 Value Payload
Follows the field order defined in schema. Each field encoded only if marked present.

Primitive Type Encodings:
Type	Code	Encoding
int32	0x00	Zigzag-encoded varint
int64	0x01	Zigzag-encoded varint
float32	0x02	4 bytes IEEE 754
float64	0x03	8 bytes IEEE 754
string	0x04	[Length varint][UTF-8 bytes] or [0x80
bool	0x05	1 byte: 0x00 = false, 0x01 = true
null	0x06	No payload
object	0x07	[Structure ID: varint][Value Payload]
array	0x08	See below

5. 📚 Array Encoding
Homogeneous:
css
Copy
Edit
[0xA0 + Type Code][Length: varint][Values...]
Object Array:
css
Copy
Edit
[0xA7][Structure ID: varint][Length: varint][Object Values...]
Mixed Type:
css
Copy
Edit
[0xAF][Length: varint] ([Type Code][Value])*
6. 🔁 Value Dictionary (if D=1)
For strings:

If found in dictionary:

csharp
Copy
Edit
[0x80 | Index: varint]
Else:

css
Copy
Edit
[0x00][Length: varint][UTF-8 bytes]
Dictionary is per session, indexed by the receiver on first encounter.

7. 🧪 Compression (if C=1)
Payload (excluding header) is compressed using a shared method (e.g., Brotli or Zstd). Chosen via content negotiation.

🌐 HTTP Layer: Content Negotiation & Session Management
🔧 HTTP Headers
1. Client Request Header
http
Copy
Edit
Accept-Encoding: sscj, gzip, br
Optional negotiation for compression method:

http
Copy
Edit
X-SSCJ-Accept: version=1;compression=zstd;dictionary=yes
2. Server Response Header
http
Copy
Edit
Content-Encoding: sscj
Content-Type: application/octet-stream
X-SSCJ-Session: abc123
X-SSCJ-Version: 1
X-SSCJ-Compression: zstd
3. Subsequent Requests
Client attaches session ID:

http
Copy
Edit
X-SSCJ-Session: abc123
Allows server to maintain:

schema table

dictionary

structure history

🧬 Session Management
Client responsibilities:
Cache structure definitions by ID

Reuse structure IDs unless reset

Maintain value dictionary

Detect server-issued reset

Server responsibilities:
Track per-session structure/dict state

Evict old structures/dictionaries by LRU or TTL

Allow client reset request

Session Reset:
Client requests clean state:

http
Copy
Edit
X-SSCJ-Reset: true
Server replies:

http
Copy
Edit
X-SSCJ-Reset: confirmed
🚦 Fallbacks
If client/server does not support SSCJ:

Server responds with:

mathematica
Copy
Edit
406 Not Acceptable
Client retries with Accept: application/json

✅ Example Flow
1. Client sends first request:
http
Copy
Edit
GET /users HTTP/1.1
Accept-Encoding: sscj, gzip
X-SSCJ-Accept: version=1;compression=zstd;dictionary=yes
2. Server responds:
http
Copy
Edit
Content-Encoding: sscj
X-SSCJ-Session: sess123
X-SSCJ-Version: 1
Binary Body:

vbnet
Copy
Edit
Header:       0x70 (S=1, D=1, v=0)
Schema:       Struct ID 1, 2 fields: ["id": int32, "name": string]
Value Header: Presence bitmap: 0b11
Payload:      [1][0x00 0x02]["Alice"]
3. Subsequent request:
http
Copy
Edit
X-SSCJ-Session: sess123
→ client sends just:

pgsql
Copy
Edit
Header: 0x10 (S=0, D=1)
Value: Struct ID 1, values for id & name
