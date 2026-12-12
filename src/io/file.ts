/**
 * Reading and writing setup files in a place the user chooses.
 * Chrome and Edge can keep a handle to the chosen file and write to it again, which autosave needs.
 * Other browsers can only read an uploaded file and download a new copy.
 */

type Handle = FileSystemFileHandle;

interface PickerOptions {
  suggestedName?: string;
  /** The browser opens the picker in the folder that was last used with the same id. */
  id?: string;
  /** A file whose folder the picker opens in; it wins over the folder remembered for the id. */
  startIn?: Handle;
  types: { description: string; accept: Record<string, string[]> }[];
}

/** The file pickers and permission calls are not in the TypeScript DOM types yet. */
interface PickerWindow {
  showOpenFilePicker?(options: PickerOptions): Promise<Handle[]>;
  showSaveFilePicker?(options: PickerOptions): Promise<Handle>;
}
interface PermissionHandle {
  queryPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
}

const win = (typeof window === 'undefined' ? {} : window) as PickerWindow;
const TYPES = [{ description: 'Setup file', accept: { 'application/json': ['.json'] } }];
/**
 * A page cannot name a folder for the picker, so it cannot point at the setups folder beside the app.
 * With this id the browser itself reopens the folder used last time, which is that folder once a setup was saved there.
 */
const FOLDER_ID = 'setups';

/** true when the browser can write to a file the user chose. */
export const canWriteFiles = typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function';

/** The user closing a picker is not an error. */
const cancelled = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/** Lets the user pick a setup file. Null when the picker was closed. */
export async function pickOpen(): Promise<{ handle: Handle; file: File } | null> {
  try {
    const [handle] = await win.showOpenFilePicker!({ types: TYPES, id: FOLDER_ID });
    return { handle, file: await handle.getFile() };
  } catch (err) {
    if (cancelled(err)) return null;
    throw err;
  }
}

/** Lets the user pick where to save, starting in the folder of the current file when there is one. Null when the picker was closed. */
export async function pickSave(suggestedName: string, current?: Handle | null): Promise<Handle | null> {
  try {
    return await win.showSaveFilePicker!({ suggestedName, types: TYPES, id: FOLDER_ID, ...(current ? { startIn: current } : {}) });
  } catch (err) {
    if (cancelled(err)) return null;
    throw err;
  }
}

export async function writeFile(handle: Handle, text: string): Promise<void> {
  const stream = await handle.createWritable();
  await stream.write(text);
  await stream.close();
}

/**
 * Whether the app may write to an opened file. With `ask` the browser shows its permission prompt,
 * which only works right after a click or a key press.
 */
export async function mayWrite(handle: Handle, ask: boolean): Promise<boolean> {
  const h = handle as Handle & PermissionHandle;
  try {
    if ((await h.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return ask ? (await h.requestPermission?.({ mode: 'readwrite' })) === 'granted' : false;
  } catch {
    return false;
  }
}
