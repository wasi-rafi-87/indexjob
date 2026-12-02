/**
 * Copy the selected File objects before clearing an input.
 * HTMLInputElement.files is a live FileList; clearing input.value first empties it.
 */
export interface FileInputLike {
  files: ArrayLike<File> | null;
  value: string;
}

export function takeFileInputFiles(input: FileInputLike): File[] {
  const selected = Array.from(input.files ?? []);
  input.value = '';
  return selected;
}
