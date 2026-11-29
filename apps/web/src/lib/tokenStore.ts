const HOST_TOKEN_PREFIX = 'tet.hostToken.';
const PARTICIPANT_TOKEN_PREFIX = 'tet.participantToken.';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) */
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const hostTokenStore = {
  get: (roomCode: string) => safeGet(`${HOST_TOKEN_PREFIX}${roomCode}`),
  set: (roomCode: string, token: string) => safeSet(`${HOST_TOKEN_PREFIX}${roomCode}`, token),
  clear: (roomCode: string) => safeRemove(`${HOST_TOKEN_PREFIX}${roomCode}`),
};

export const participantTokenStore = {
  get: (roomCode: string) => safeGet(`${PARTICIPANT_TOKEN_PREFIX}${roomCode}`),
  set: (roomCode: string, token: string) =>
    safeSet(`${PARTICIPANT_TOKEN_PREFIX}${roomCode}`, token),
  clear: (roomCode: string) => safeRemove(`${PARTICIPANT_TOKEN_PREFIX}${roomCode}`),
};
