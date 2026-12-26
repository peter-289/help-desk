import { Outlet } from 'react-router-dom';
import { getEnv, type Env } from './config/env';
import { ConfigErrorPage } from './ConfigErrorPage';
import { AppProviders } from './providers/AppProviders';

export default function App() {
  let env: Env;
  try {
    env = getEnv();
  } catch (error) {
    return (
      <ConfigErrorPage
        message={error instanceof Error ? error.message : 'Unknown configuration error'}
      />
    );
  }
  return (
    <AppProviders env={env}>
      <Outlet />
    </AppProviders>
  );
}
