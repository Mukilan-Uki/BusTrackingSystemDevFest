// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RequireRole from '../src/routes/RequireRole.jsx';
import { useAuth } from '../src/contexts/Auth.jsx';

vi.mock('../src/contexts/Auth.jsx', () => ({ useAuth: vi.fn() }));
afterEach(cleanup);

function openProtected(user) {
  vi.mocked(useAuth).mockReturnValue({ user });
  render(<MemoryRouter initialEntries={['/private']}><Routes>
    <Route element={<RequireRole roles={['admin']} />}><Route path="/private" element={<h1>Administration</h1>} /></Route>
    <Route path="/login" element={<h1>Sign in</h1>} />
    <Route path="/forbidden" element={<h1>Access denied</h1>} />
  </Routes></MemoryRouter>);
}

test('guests go to sign in', () => {
  openProtected(null);
  expect(screen.getByRole('heading').textContent).toBe('Sign in');
});
test('wrong roles go to access denied', () => {
  openProtected({ role: 'passenger' });
  expect(screen.getByRole('heading').textContent).toBe('Access denied');
});
test('authorized roles see the page', () => {
  openProtected({ role: 'admin' });
  expect(screen.getByRole('heading').textContent).toBe('Administration');
});
