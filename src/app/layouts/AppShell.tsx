import { Outlet } from 'react-router-dom';

export default function AppShell() {
  return (
    <div className="min-h-screen bg-canvas text-primary">
      <Outlet />
    </div>
  );
}
