import { Outlet } from 'react-router-dom';
import { getEnv } from './config/env';
import { ConfigErrorPage } from './ConfigErrorPage';

export default function App() {
  try {
    getEnv();
  } catch (error) {
    return (
      <ConfigErrorPage
        message={error instanceof Error ? error.message : 'Unknown configuration error'}
      />
    );
  }
  return <Outlet />;
}
