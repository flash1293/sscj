const axios = require('axios');
const { spawn } = require('child_process');
const SSCJ = require('./index');

describe('SSCJ Rust HTTP Integration Test', () => {
  let rustServerProcess;
  let sscj;

  beforeAll((done) => {
    rustServerProcess = spawn('cargo', ['run'], { cwd: './sscj_rust' });

    rustServerProcess.stdout.on('data', (data) => {
      console.log(`Rust Server: ${data}`);
      if (data.toString().includes('Rust SSCJ server listening')) {
        done();
      }
    });

    rustServerProcess.stderr.on('data', (data) => {
      console.error(`Rust Server Error: ${data}`);
    });

    sscj = new SSCJ();
  });

  afterAll(() => {
    rustServerProcess.kill();
  });

  test('should send and receive SSCJ encoded data via HTTP with Rust server', async () => {
    const data = { name: 'Rustacean', version: 1 };
    const encoded = sscj.encode(data);

    const response = await axios.post('http://localhost:3001', encoded, {
      headers: { 'Content-Type': 'application/octet-stream' },
      responseType: 'arraybuffer',
    });

    const decoded = sscj.decode(response.data);
    expect(decoded).toEqual(data);
  });
});
