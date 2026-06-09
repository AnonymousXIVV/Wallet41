import { render, screen } from '@testing-library/react';

jest.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }) => <div>{children}</div>,
  Routes: ({ children }) => <div>{children}</div>,
  Route: () => null,
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
}));

jest.mock('./user/contexts/DataContext', () => ({
  DataProvider: ({ children }) => <div>{children}</div>,
}));

jest.mock('./user/theme/PlatformThemeEffect', () => () => null);
jest.mock('./user/components/SessionExpiredToast', () => () => null);
jest.mock('./admin-app/App', () => () => <div>Admin App</div>);
jest.mock('./user/LandingPage', () => () => <div>Chain IQ Landing</div>);
jest.mock('./user/Dashboard', () => () => <div>Dashboard</div>);
jest.mock('./user/LoginPage', () => () => <div>Login</div>);

import App from './App';

test('renders without crashing', () => {
  render(<App />);
  expect(document.body).toBeTruthy();
});
