import { combineReducers, configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/authSlice';
import uiReducer from '../features/uiSlice';
import patientReducer from '../features/patientAppointmentSlice';
import patientChatReducer from '../features/patientChatSlice';
import { createStaleReplyFilter, withSessionReset } from './sessionReset';

const rootReducer = withSessionReset(combineReducers({
  auth: authReducer,
  ui: uiReducer,
  patient: patientReducer,
  patientChat: patientChatReducer,
}));

export const makeStore = (preloadedState?: object) => configureStore({
  reducer: rootReducer,
  preloadedState: preloadedState as never,
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false })
    .concat(createStaleReplyFilter()),
});

const store = makeStore();

export default store;

// Use the hand-crafted RootState from types/store.ts for full type safety
// (the inferred type would be `unknown` for JS slices).
export type { RootState } from '../types/store';
export type AppDispatch = typeof store.dispatch;