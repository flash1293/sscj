const axios = require('axios');
const { spawn } = require('child_process');
const SSCJ = require('./index');

const TEST_DATA = { 
    id: 12345,
    name: "John Doe",
    email: "john.doe@example.com",
    isActive: true,
    balance: 1234.56,
    lastLogin: new Date().toISOString(),
    address: {
        street: "123 Main St",
        city: "Anytown",
        zip: "12345",
        coordinates: { lat: 34.0522, lng: -118.2437 }
    },
    roles: ["admin", "editor", "viewer"],
    preferences: {
        theme: "dark",
        notifications: {
            email: true,
            sms: false
        }
    }
};

const NUM_REQUESTS = 30;

async function runBenchmark(protocol, endpoint, encoder, decoder) {
    const sscj = new SSCJ();
    let totalEncodeTime = 0;
    let totalDecodeTime = 0;
    let totalRequestTime = 0;

    for (let i = 0; i < NUM_REQUESTS; i++) {
        // Encode
        const encodeStart = process.hrtime.bigint();
        const encodedData = encoder ? encoder(TEST_DATA) : JSON.stringify(TEST_DATA);
        
        totalEncodeTime += Number(process.hrtime.bigint() - encodeStart);

        // Request
        const requestStart = process.hrtime.bigint();
        const response = await axios.post(endpoint, encodedData, {
            headers: { 'Content-Type': protocol === 'sscj' ? 'application/octet-stream' : 'application/json' },
            responseType: 'arraybuffer',
        });
        totalRequestTime += Number(process.hrtime.bigint() - requestStart);

        // Decode
        const decodeStart = process.hrtime.bigint();
        decoder ? decoder(response.data) : JSON.parse(response.data.toString());
        totalDecodeTime += Number(process.hrtime.bigint() - decodeStart);
    }

    console.log(`\n--- ${protocol.toUpperCase()} Benchmark Results ---`);
    console.log(`Total Requests: ${NUM_REQUESTS}`);
    console.log(`Average Encode Time: ${totalEncodeTime / NUM_REQUESTS / 1_000_000} ms`);
    console.log(`Average Decode Time: ${totalDecodeTime / NUM_REQUESTS / 1_000_000} ms`);
    console.log(`Average Request Time: ${totalRequestTime / NUM_REQUESTS / 1_000_000} ms`);
    console.log(`Total Data Size (encoded): ${encoder ? encoder(TEST_DATA).length : Buffer.byteLength(JSON.stringify(TEST_DATA))} bytes`);
}

async function main() {
    let rustServerProcess;

    try {
        // Build the Rust project first
        const buildProcess = spawn('cargo', ['build'], { cwd: './sscj_rust' });
        await new Promise((resolve, reject) => {
            buildProcess.on('close', (code) => {
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`Rust build failed with code ${code}`));
                }
            });
            buildProcess.stderr.on('data', (data) => {
                console.error(`Rust Build Error: ${data}`);
            });
        });

        rustServerProcess = spawn('cargo', ['run'], { cwd: './sscj_rust' });

        await new Promise((resolve, reject) => {
            let serverReady = false;
            rustServerProcess.stdout.on('data', (data) => {
                console.log(`Rust Server: ${data}`);
                if (data.toString().includes('Rust SSCJ server listening')) {
                    serverReady = true;
                    resolve();
                }
            });
            
            rustServerProcess.on('exit', (code) => {
                if (!serverReady && code !== 0) {
                    reject(new Error(`Rust server exited with code ${code}`));
                }
            });
        });

        const sscjInstance = new SSCJ();
        const sscjEncoder = (data) => {
            return sscjInstance.encode(data);
        };
        const sscjDecoder = (data) => {
            return sscjInstance.decode(data);
        };

        await runBenchmark('sscj', 'http://localhost:3001/', sscjEncoder, sscjDecoder);
        await runBenchmark('json', 'http://localhost:3001/json', null, null);

    } catch (error) {
        
    } finally {
        if (rustServerProcess) {
            rustServerProcess.kill();
        }
    }
}

main();