import test from 'node:test';
import assert from 'node:assert/strict';
import { takeFileInputFiles, FileInputLike } from './file-input';

test('copies selected resume files before resetting the live file input', () => {
  const resume = { name: 'resume.pdf', size: 42000 } as File;
  const state: { files: File[]; value: string } = {
    files: [resume],
    value: 'C:\\fakepath\\resume.pdf'
  };
  const input = Object.defineProperties({}, {
    files: { get: () => state.files },
    value: {
      get: () => state.value,
      set: (value: string) => {
        state.value = value;
        if (value === '') state.files = [];
      }
    }
  }) as FileInputLike;

  const selected = takeFileInputFiles(input);

  assert.deepEqual(selected, [resume]);
  assert.equal(input.value, '');
  assert.equal(input.files?.length, 0);
});
