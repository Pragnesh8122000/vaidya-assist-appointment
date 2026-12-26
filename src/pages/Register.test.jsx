import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/authSlice';
import api from '../api/axios';
import Register from './Register';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));
vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

function renderPage() {
  const store = configureStore({ reducer: { auth: authReducer } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Register />
      </MemoryRouter>
    </Provider>,
  );
}

const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(label, { exact: false, selector: 'input' }), { target: { value } });

describe('Register: gender', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: { data: { user: {}, token: 't', refreshToken: 'r' } } });
  });

  it('is a list of exactly the values the backend accepts', async () => {
    renderPage();

    await userEvent.click(screen.getByRole('combobox', { name: /gender/i }));

    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Male', 'Female', 'Other']);
  });

  it.each(['Male', 'Female', 'Other'])('sends %s when chosen', async (gender) => {
    renderPage();
    type('Full Name', 'New Patient');
    type('Email', 'new@example.com');
    type('Password', 'secret123');
    type('Phone Number', '555');

    await userEvent.click(screen.getByRole('combobox', { name: /gender/i }));
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: gender }));
    await userEvent.click(screen.getByRole('button', { name: /register now/i }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][1]).toMatchObject({ gender });
  });
});
