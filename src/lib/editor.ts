/** The name a link holder enters for the edit history, remembered on this device. */
const KEY = 'jci-invite-editor-name';
export function getEditorName() { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } }
export function saveEditorName(name: string) { try { localStorage.setItem(KEY, name.trim()); } catch { /* private mode */ } }
