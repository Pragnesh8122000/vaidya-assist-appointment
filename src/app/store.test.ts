import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeStore } from './store';
import { logout, exitGuestMode, enterGuestMode, getMe } from '../features/authSlice';
import { sendPatientChatMessage } from '../features/patientChatSlice';
import { getAppointments } from '../features/patientAppointmentSlice';
import { sendPatientMessage } from '../api/patientAgent';
import api from '../api/axios';

vi.mock('../api/patientAgent', () => ({ sendPatientMessage: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const get = vi.mocked(api.get);
const send = vi.mocked(sendPatientMessage) as unknown as ReturnType<typeof vi.fn>;

const reply = (content: string, extra: object = {}) => ({
  content, toolCalled: false, conversationState: { intent: 'x', slots: {} }, ...extra,
});

function signedIn() {
  const fresh = makeStore().getState() as any;
  return {
    auth: { ...fresh.auth, user: { _id: 'u1' }, isAuthenticated: true, profileComplete: false, error: 'old error' },
    patient: { ...fresh.patient, appointments: [{ _id: 'a1' }], profile: { name: 'Previous Patient' } },
    patientChat: {
      messages: [{ role: 'user', content: 'private' }],
      loading: false,
      error: null,
      isOpen: true,
      conversationState: { intent: 'x', slots: {} },
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe.each([
  ['logout', logout],
  ['guest exit', exitGuestMode],
])('store on %s', (_name, endSession) => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('drops the chat, appointments and profile', () => {
    const fresh = makeStore().getState() as any;
    const store = makeStore(signedIn());

    store.dispatch(endSession());

    const state = store.getState() as any;
    expect(state.patientChat).toEqual(fresh.patientChat);
    expect(state.patient).toEqual(fresh.patient);
    expect(state.auth).toEqual(fresh.auth);
  });

  it('keeps the screen preferences', () => {
    const store = makeStore({ ...signedIn(), ui: { darkMode: true, sidebarOpen: false } });

    store.dispatch(endSession());

    expect((store.getState() as any).ui).toEqual({ darkMode: true, sidebarOpen: false });
  });

  it('ignores a chat reply that arrives afterwards and does not refetch', async () => {
    const late = deferred<object>();
    send.mockReturnValueOnce(late.promise);
    const store = makeStore(signedIn());
    const pending = store.dispatch(sendPatientChatMessage({ message: 'book it' }) as any);

    store.dispatch(endSession());
    late.resolve(reply('Booked.', { toolCalled: true, toolName: 'patient_book_appointment' }));
    await pending;

    const state = store.getState() as any;
    expect(state.patientChat.messages).toEqual([]);
    expect(state.patientChat.conversationState).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('ignores appointments that arrive afterwards', async () => {
    const late = deferred<object>();
    get.mockReturnValueOnce(late.promise as never);
    const store = makeStore(signedIn());
    const pending = store.dispatch(getAppointments({}) as any);

    store.dispatch(endSession());
    late.resolve({ data: { data: [{ _id: 'a1' }] } });
    await pending;

    expect((store.getState() as any).patient).toEqual((makeStore().getState() as any).patient);
  });
});

describe('store when the saved session is rejected', () => {
  it('drops what was loaded', () => {
    const store = makeStore(signedIn());

    store.dispatch(getMe.rejected(null, 'request-1', undefined, 'Session expired'));

    const state = store.getState() as any;
    const fresh = makeStore().getState() as any;
    // The patient slice records any rejected request, so only `error` differs.
    expect(state.patient).toEqual({ ...fresh.patient, error: 'Session expired' });
    expect(state.patientChat).toEqual(fresh.patientChat);
    expect(state.auth.isAuthenticated).toBe(false);
  });
});

describe('store in the next session', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('still takes replies', async () => {
    send.mockResolvedValueOnce(reply('hello'));
    const store = makeStore(signedIn());
    store.dispatch(logout());
    store.dispatch(enterGuestMode());

    await store.dispatch(sendPatientChatMessage({ message: 'hi' }) as any);

    expect((store.getState() as any).patientChat.messages.map((m: { content: string }) => m.content))
      .toEqual(['hi', 'hello']);
  });
});
