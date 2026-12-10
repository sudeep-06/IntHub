import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-8">
      <div className="w-full max-w-[760px]">
        <Outlet />
      </div>
    </div>
  );
}
