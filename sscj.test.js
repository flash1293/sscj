
const SSCJ = require('./sscj');

const sscj = new SSCJ();

test('encodes and decodes a simple object', () => {
  const obj = { name: 'Alice', age: 30 };

  const encoded = sscj.encode(obj);
  const decoded = sscj.decode(encoded);

  expect(decoded).toEqual(obj);
});
