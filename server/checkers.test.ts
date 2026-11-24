import test from 'node:test';
import assert from 'node:assert/strict';
import { checkKConnectedCity, checkGenBarcode, checkFractionalKnapsack } from './checkers';

const SAMPLE_GRAPH = `5 4 3
5 1
1 3
3 4
4 2
`;

test('checkKConnectedCity accepts any valid connected subset of size K in any order', () => {
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '1 3 4\n'), true);
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '4 2 3\n'), true);
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '5 1 3\n'), true);
});

test('checkKConnectedCity rejects disconnected, duplicate, wrong-size, or out-of-range outputs', () => {
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '5 4 2\n'), false); // disconnected
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '1 1 3\n'), false); // duplicate
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '1 3\n'), false); // wrong size
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '1 3 6\n'), false); // out of range
  assert.equal(checkKConnectedCity(SAMPLE_GRAPH, '\n'), false); // empty
});

test('checkGenBarcode accepts valid barcodes in any emission order', () => {
  const expected = '001\n010\n100\n';
  assert.equal(checkGenBarcode(expected, '100\n010\n001\n'), true);
  assert.equal(checkGenBarcode(expected, '010\n100\n001\n'), true);
  assert.equal(checkGenBarcode(expected, '001\n010\n100\n'), true);
});

test('checkGenBarcode rejects wrong count, duplicates, or mismatching barcodes', () => {
  const expected = '001\n010\n100\n';
  assert.equal(checkGenBarcode(expected, '001\n010\n'), false); // missing line
  assert.equal(checkGenBarcode(expected, '001\n010\n010\n'), false); // duplicate instead of 100
  assert.equal(checkGenBarcode(expected, '001\n010\n111\n'), false); // invalid barcode
});

test('checkFractionalKnapsack accepts answers within tolerance and rejects beyond', () => {
  assert.equal(checkFractionalKnapsack('2362.8753\n', '2362.8753\n'), true);
  assert.equal(checkFractionalKnapsack('2362.8753\n', '2362.87528\n'), true);
  assert.equal(checkFractionalKnapsack('2362.8753\n', '2362.87534\n'), true);
  assert.equal(checkFractionalKnapsack('2362.8753\n', '2362.8000\n'), false);
  assert.equal(checkFractionalKnapsack('2362.8753\n', 'not a number\n'), false);
});
