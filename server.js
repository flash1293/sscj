const express = require('express');
const bodyParser = require('body-parser');
const SSCJ = require('./index');

const app = express();
const port = 10000;

const sscj = new SSCJ();

app.use(bodyParser.raw({ type: 'application/octet-stream' }));

app.post('/', (req, res) => {
  const encoded = req.body;
  const decoded = sscj.decode(encoded);
  const encodedResponse = sscj.encode(decoded);
  res.send(encodedResponse);
});

app.listen(port, () => {
  console.log(`SSCJ server listening at http://localhost:${port}`)
});
