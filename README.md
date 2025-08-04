# SSCJ (Stateful Structure Compression for JSON)

This is an experimental wire format that aims to combine the advantages of JSON and schema-based formats like protobuf.
Consumers can send data as flexible as JSON and SSCJ will detect and reuse schemas in the payload.

Some benchmarks for various payloads that are typically sent from Elasticsearch to the Kibana client:


```
📊 Elasticsearch Payload Sizes (bytes):
Format      Discover    Agg Viz     ESQL       ESQL Columnar
-------------------------------------------------------------
json        402.422     473.308     942.067     922.254
cbor        337.510     337.071     639.232     629.248
sscj        150.573     142.504     501.213     531.223

📈 Compression Ratios (vs JSON):
Format      Discover    Agg Viz     ESQL       ESQL Columnar
-------------------------------------------------------------
json        100%        100%        100%        100%
cbor        84%         71%         68%         68%
sscj        37%         30%         53%         58%

📋 Detailed Performance Metrics:

--- DISCOVER Scenario ---
Format      Avg(ms)   P95(ms)   P99(ms)   Ops/sec     Mem(KB)
----------------------------------------------------------------
json        1.38      1.46      1.99      724         979.1
cbor        1.73      2.11      2.44      577         2163.3
sscj        0.94      1.19      1.31      1.065       2019.7

--- AGGVISUALIZATION Scenario ---
Format      Avg(ms)   P95(ms)   P99(ms)   Ops/sec     Mem(KB)
----------------------------------------------------------------
json        2.44      2.75      3.19      410         1082.5
cbor        1.90      2.24      2.36      526         1844.0
sscj        0.99      1.29      1.37      1.006       2330.6

--- ESQL Scenario ---
Format      Avg(ms)   P95(ms)   P99(ms)   Ops/sec     Mem(KB)
----------------------------------------------------------------
json        3.61      4.09      4.41      277         2381.2
cbor        2.24      2.92      3.10      447         3498.0
sscj        2.31      2.72      3.10      433         3712.3

--- ESQL_COLUMNAR Scenario ---
Format      Avg(ms)   P95(ms)   P99(ms)   Ops/sec     Mem(KB)
----------------------------------------------------------------
json        2.77      3.29      3.55      362         1992.4
cbor        1.86      2.21      2.34      539         3976.5
sscj        1.50      1.79      1.97      668         3526.1
```