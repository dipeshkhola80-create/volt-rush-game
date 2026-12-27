// Zero-dependency Firebase stub used ONLY in the Playgama build target
// so zero Firebase SDK code is bundled into dist/playgama/.
export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});
export const db = null;
export const auth = null;
export const signInAsGuest = async () => null;
export const signInWithVerifiedCustomToken = async () => null;
export const handleFirestoreError = () => {};
export const doc = () => null;
export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
export const setDoc = async () => {};
export const onAuthStateChanged = () => () => {};
