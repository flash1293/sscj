const axios = require('axios');
const { fork } = require('child_process');
const SSCJ = require('./index');

describe('SSCJ HTTP Integration Test', () => {
  let serverProcess;
  let sscj;

  beforeAll((done) => {
    serverProcess = fork('server.js', [], { silent: true });
    serverProcess.stdout.on('data', (data) => {
      if (data.toString().includes('SSCJ server listening')) {
        done();
      }
    });
    sscj = new SSCJ();
  });

  afterAll(() => {
    serverProcess.kill();
  });

  test('should send and receive SSCJ encoded data via HTTP', async () => {
    const data = { name: 'Alice', age: 30 };
    const encoded = sscj.encode(data);

    const response = await axios.post('http://localhost:10000', encoded, {
      headers: { 'Content-Type': 'application/octet-stream' },
      responseType: 'arraybuffer',
    });

    const decoded = sscj.decode(response.data);
    expect(decoded).toEqual(data);
  });
});
