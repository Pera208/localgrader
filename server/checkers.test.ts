import test from 'node:test';
import assert from 'node:assert/strict';
import { checkKConnectedCity } from './checkers';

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
